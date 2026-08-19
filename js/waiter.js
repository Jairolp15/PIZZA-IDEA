// ═══════════════════════════════════════════════════
//   QuickBite – Waiter App Logic v1.0
//   App de Mesero para Tablet – Pedidos en Salón
// ═══════════════════════════════════════════════════
'use strict';

// ── STATE ─────────────────────────────────────────
const W = {
  cart: [],
  selectedTable: null,
  activeProduct: null,
  activeModifiers: {},
  activeQty: 1,
  activeNotes: '',
  paymentMethod: 'efectivo',
  selectedDenom: null,
  lastOrder: null,
  products: [],
  categories: [],
  activeCategory: '',
  searchQuery: '',
  activeTables: new Set(),
  editingOrderId: null,   // id del pedido que se está editando (null = pedido nuevo)
  editingTable: null,     // mesa del pedido que se está editando
  dineType: 'local',      // 'local' (come en la mesa) o 'togo' (para llevar)
};

// ── SHORTCUTS ─────────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);
const qs = (sel, ctx = document) => ctx.querySelector(sel);

// ── TOAST ─────────────────────────────────────────
function wToast(msg, type = 'info', dur = 3000) {
  const container = $('waiter-toast-container') || (() => {
    const c = document.createElement('div');
    c.id = 'waiter-toast-container';
    document.body.appendChild(c);
    return c;
  })();
  const icons = { info: 'ℹ️', success: '✅', error: '❌', warning: '⚠️' };
  const t = document.createElement('div');
  t.className = `waiter-toast ${type}`;
  t.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${msg}</span>`;
  container.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, dur);
}

// ── INIT ──────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  // Init DB
  await initDB();

  // Init Firestore sync temprano para que la lista de meseros esté al día
  await FirestoreSync.init();
  updateSyncIndicator();

  const savedWaiter = (typeof Auth !== 'undefined') ? Auth.current() : null;
  if (savedWaiter && savedWaiter.role === 'waiter') {
    W.currentWaiter = savedWaiter;
    startWaiterApp();
  } else {
    renderWaiterLoginGate();
  }
});

function startWaiterApp() {
  if (window.BCV) window.BCV.mountWidget('bcv-rate-widget');
  updatePrintMethodBadge();
  updateCurrentWaiterBadge();

  // Load products
  loadProducts();

  // Show table selector on start
  showTableModal();

  // Llamados de mesa en tiempo real
  renderWaiterCalls();

  // Listen for real-time order updates → update occupied tables
  if (FirestoreSync.isReady()) {
    FirestoreSync.listenOrders(orders => {
      updateOccupiedTables(orders);
    }, { statuses: ['pending', 'preparing', 'ready'] });
  }

  // BroadcastChannel for same-device sync
  const handleSyncUpdate = (col) => {
    if (!col || col === 'products') {
      loadProducts();
    }
    if (!col || col === 'orders') {
      updateOccupiedTablesFromDB();
    }
    if (!col || col === 'waiter_calls') {
      renderWaiterCalls();
    }
  };

  try {
    const bc = new BroadcastChannel('qb_sync');
    bc.onmessage = (e) => {
      handleSyncUpdate(e.data?.col);
    };
  } catch {}

  // Local window event for same-tab sync (e.g. from FirestoreSync)
  window.addEventListener('qb_sync', (e) => {
    handleSyncUpdate(e.detail?.col);
  });

  // Respaldo por si algún evento de sync se pierde
  setInterval(renderWaiterCalls, 10000);
}

// ── LLAMADOS DE MESA EN TIEMPO REAL (desde el menú digital) ──
let _waiterCallAudioCtx = null;
let _knownPendingCallIds = null;

function _waiterCallBeep() {
  try {
    if (!_waiterCallAudioCtx) _waiterCallAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const ctx = _waiterCallAudioCtx;
    [0, 0.2].forEach((delay) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 988;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.2);
    });
  } catch (e) {}
}

function renderWaiterCalls() {
  const container = $('waiter-calls-container');
  if (!container) return;
  const calls = DB.all('waiter_calls').filter(c => c.status === 'pending').sort((a, b) => a.createdAt - b.createdAt);

  const pendingIds = new Set(calls.map(c => c.id));
  if (_knownPendingCallIds !== null) {
    const isNew = [...pendingIds].some(id => !_knownPendingCallIds.has(id));
    if (isNew) _waiterCallBeep();
  }
  _knownPendingCallIds = pendingIds;

  container.innerHTML = calls.map(c => `
    <div style="pointer-events:auto; background:linear-gradient(90deg,#C8102E,#7A0D1C); color:#fff; padding:10px 14px;
                display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:13px; font-weight:700;">
      <span>🛎️ Mesa ${c.tableNumber} está llamando al mesero</span>
      <button onclick="attendWaiterCall('${c.id}')"
        style="background:#fff; color:#7A0D1C; border:none; border-radius:8px; padding:6px 12px; font-size:12px; font-weight:800; cursor:pointer;">
        Voy en camino
      </button>
    </div>`).join('');
}

function attendWaiterCall(callId) {
  DB.update('waiter_calls', callId, {
    status: 'attended',
    attendedAt: Date.now(),
    attendedBy: W.currentWaiter?.name || null,
  });
  renderWaiterCalls();
}

// ── LOGIN DE MESERO (selección de nombre + PIN) ───
function renderWaiterLoginGate() {
  const gate = $('waiter-login-gate');
  if (!gate) return;
  const waiters = DB.all('users').filter(u => u.role === 'waiter' && u.active !== false).sort((a, b) => a.name.localeCompare(b.name));

  gate.innerHTML = `
  <div style="position:fixed;inset:0;z-index:5000;background:radial-gradient(ellipse at 50% 30%, #1a0d0a 0%, #0b0908 70%);
              display:flex;align-items:center;justify-content:center;padding:20px;">
    <div style="background:#1a1512;border-radius:20px;padding:32px;width:100%;max-width:400px;border:1px solid #332924;box-shadow:0 20px 60px rgba(0,0,0,.6);">
      <div style="text-align:center;margin-bottom:20px;">
        <img src="img/logo_pizzahouseclub.svg" style="width:64px;height:64px;border-radius:50%;box-shadow:0 0 0 3px #F59E0B;margin-bottom:10px;" />
        <h1 style="font-family:'Montserrat',sans-serif;font-size:18px;font-weight:900;letter-spacing:1px;color:#fdfaf6;margin:0;">PIZZA HOUSE CLUB</h1>
        <p style="color:#ab998a;font-size:12px;margin-top:4px;letter-spacing:1px;">¿QUIÉN ERES?</p>
      </div>
      <div id="waiter-pick-list" style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;">
        ${waiters.map(w => `
          <button onclick="selectWaiterForLogin('${w.id}','${w.name.replace(/'/g, "\\'")}')"
            style="background:#221b18;border:1.5px solid #332924;border-radius:12px;padding:16px 10px;color:#f5efe6;
                   font-family:'Outfit',sans-serif;font-size:13px;font-weight:700;cursor:pointer;text-align:center;">
            👤<br/>${w.name}
          </button>`).join('') || `<div style="grid-column:1/-1;color:#ab998a;font-size:13px;text-align:center;padding:14px;">
            No hay meseros creados todavía.<br/>Pide al administrador que te cree en Admin → Meseros.
          </div>`}
      </div>
    </div>
  </div>`;
}

function selectWaiterForLogin(userId, name) {
  const gate = $('waiter-login-gate');
  if (!gate) return;
  gate.innerHTML = `
  <div style="position:fixed;inset:0;z-index:5000;background:radial-gradient(ellipse at 50% 30%, #1a0d0a 0%, #0b0908 70%);
              display:flex;align-items:center;justify-content:center;padding:20px;">
    <div style="background:#1a1512;border-radius:20px;padding:32px;width:100%;max-width:340px;border:1px solid #332924;box-shadow:0 20px 60px rgba(0,0,0,.6);text-align:center;">
      <div style="font-size:40px;margin-bottom:6px;">👤</div>
      <h2 style="color:#f5efe6;font-family:'Cinzel',serif;font-size:17px;margin:0 0 4px;">${name}</h2>
      <p style="color:#ab998a;font-size:12px;margin:0 0 16px;">Ingresa tu PIN</p>
      <input id="waiter-pin-input" type="password" inputmode="numeric" maxlength="6" autofocus
        style="width:100%;text-align:center;letter-spacing:8px;font-size:22px;background:#221b18;border:1.5px solid #332924;
               border-radius:10px;padding:12px;color:#f5efe6;font-family:inherit;outline:none;box-sizing:border-box;margin-bottom:8px;" />
      <p id="waiter-pin-error" style="color:#C8102E;font-size:12px;display:none;margin:0 0 10px;"></p>
      <button onclick="submitWaiterPin('${userId}')"
        style="width:100%;background:linear-gradient(135deg,#C8102E,#7A0D1C);color:#fff;border:none;border-radius:10px;
               padding:13px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;margin-bottom:8px;">
        Entrar
      </button>
      <button onclick="renderWaiterLoginGate()"
        style="width:100%;background:transparent;color:#ab998a;border:none;font-size:12px;cursor:pointer;font-family:inherit;">
        ← Elegir otro mesero
      </button>
    </div>
  </div>`;
  const input = $('waiter-pin-input');
  if (input) {
    input.focus();
    input.addEventListener('keydown', e => { if (e.key === 'Enter') submitWaiterPin(userId); });
  }
}

async function submitWaiterPin(userId) {
  const pin = $('waiter-pin-input')?.value?.trim();
  const errEl = $('waiter-pin-error');
  try {
    const user = await Auth.loginWithPin(userId, pin);
    W.currentWaiter = user;
    $('waiter-login-gate').innerHTML = '';
    startWaiterApp();
  } catch (e) {
    if (errEl) { errEl.textContent = e.message; errEl.style.display = 'block'; }
  }
}

function updateCurrentWaiterBadge() {
  const badge = $('current-waiter-badge');
  if (!badge || !W.currentWaiter) return;
  badge.style.display = 'inline-flex';
  badge.textContent = `👤 ${W.currentWaiter.name}`;
}

function logoutWaiter() {
  if (!confirm('¿Cambiar de mesero? Se cerrará tu sesión en este dispositivo.')) return;
  Auth.logout();
  W.currentWaiter = null;
  location.reload();
}

// ── MÉTODO DE IMPRESIÓN (por dispositivo) ─────────
function togglePrintMethod() {
  if (!window.RawBT) return;
  const current = RawBT.getPrintMethod();
  const next = current === 'rawbt' ? 'browser' : 'rawbt';
  setPrintMethodWaiter(next);
}

function setPrintMethodWaiter(method) {
  if (!window.RawBT) return;
  RawBT.setPrintMethod(method);
  updatePrintMethodBadge();
  wToast(method === 'rawbt' ? '🖨️📶 Impresión directa RawBT activada' : '🖨️ Impresión normal activada', 'success');
}

function updatePrintMethodBadge() {
  const btn = $('print-method-btn');
  if (!btn || !window.RawBT) return;
  const isRawBT = RawBT.isRawBTEnabled();
  btn.textContent = isRawBT ? '🖨️📶 RawBT' : '🖨️ Normal';
  btn.title = isRawBT ? 'Imprimiendo directo por RawBT (toca para cambiar)' : 'Imprimiendo con ventana normal (toca para cambiar a RawBT)';
}

// ── SYNC INDICATOR ────────────────────────────────
function updateSyncIndicator() {
  const dot = $('sync-dot');
  const label = $('sync-label');
  if (!dot || !label) return;
  if (FirestoreSync.isReady()) {
    dot.className = 'sync-dot';
    label.textContent = 'En línea';
  } else {
    dot.className = 'sync-dot offline';
    label.textContent = 'Sin conexión';
  }
}

// ── LOAD PRODUCTS ─────────────────────────────────
function loadProducts() {
  let products = DB.find('products', p => p.active !== false);

  // Try Firestore if connected (already synced via listener)
  if (!products.length) {
    products = (typeof SEED_PRODUCTS !== 'undefined') ? SEED_PRODUCTS : [];
  }

  W.products = products.filter(p => p.active !== false);
  W.categories = [...new Set(W.products.map(p => p.cat))];
  if (!W.activeCategory || !W.categories.includes(W.activeCategory)) {
    W.activeCategory = W.categories[0] || '';
  }
  renderCategories();
  renderProducts();
}

// ── CATEGORIES ────────────────────────────────────
function renderCategories() {
  const bar = $('category-bar');
  if (!bar) return;
  const labels = { all: '🍽️ Todo' };
  bar.innerHTML = W.categories.map(c => `
    <button class="cat-tab ${W.activeCategory === c ? 'active' : ''}"
            onclick="setCategory('${c}')">
      ${labels[c] || c}
    </button>
  `).join('');
}

function setCategory(cat) {
  W.activeCategory = cat;
  renderCategories();
  renderProducts();
}

// ── SEARCH ────────────────────────────────────────
function onSearch(val) {
  W.searchQuery = val.toLowerCase().trim();
  renderProducts();
}

// ── PRODUCTS GRID ─────────────────────────────────
function renderProducts() {
  const grid = $('products-grid');
  if (!grid) return;

  console.log('[Waiter Debug] W.products:', W.products);
  console.log('[Waiter Debug] W.activeCategory:', W.activeCategory);

  let filtered = W.products;
  if (W.activeCategory !== 'all') {
    filtered = filtered.filter(p => p.cat === W.activeCategory);
  }
  if (W.searchQuery) {
    filtered = filtered.filter(p =>
      p.name.toLowerCase().includes(W.searchQuery) ||
      (p.desc || '').toLowerCase().includes(W.searchQuery)
    );
  }

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="no-products">
        <div class="np-icon">🔍</div>
        <p>No se encontraron productos</p>
      </div>`;
    return;
  }

  try {
    grid.innerHTML = filtered.map(p => {
      // Diagnostic check
      if (!p.name || p.price === undefined) {
        console.error('[Waiter Debug] Corrupted product object:', p);
      }
      return `
        <div class="product-card ${p.available === false ? 'unavailable' : ''}"
             onclick="${p.available !== false ? `openProductModal('${p.id}')` : ''}">
          <div class="product-emoji">${p.emoji || '🍕'}</div>
          <div class="product-body">
            <div class="product-name">${p.name || 'Sin Nombre'}</div>
            <div class="product-desc">${p.desc || ''}</div>
            <div class="product-price">$${Number(p.price || 0).toFixed(2)} <span class="price-bs">${window.BCV ? window.BCV.formatBs(p.price || 0) : ''}</span></div>
          </div>
          ${p.available === false
            ? `<div class="product-right"><span style="font-size:10px;color:var(--danger)">Agotado</span></div>`
            : ''
          }
        </div>`;
    }).join('');
  } catch (err) {
    console.error('[Waiter Debug] Error rendering products:', err);
    grid.innerHTML = `<div style="color:red;padding:20px;">Error al cargar productos: ${err.message}</div>`;
  }
}

// ── QUICK ADD (sin modal) ─────────────────────────
function quickAdd(productId) {
  const p = W.products.find(x => x.id === productId);
  if (!p) return;
  addToCart(p, {}, 1, '');
  wToast(`${p.emoji} ${p.name} agregado`, 'success', 1500);
}

// ── PRODUCT MODAL ─────────────────────────────────
function openProductModal(productId) {
  const p = W.products.find(x => x.id === productId);
  if (!p) return;

  W.activeProduct = p;
  W.activeModifiers = {};
  W.activeQty = 1;
  W.activeNotes = '';

  const modifiers = (typeof MODIFIERS_MAP !== 'undefined')
    ? (MODIFIERS_MAP[p.cat] || [])
    : [];

  const overlay = $('modal-overlay');
  overlay.innerHTML = `
    <div class="product-modal">
      <!-- Header -->
      <div class="product-modal-header">
        <div class="product-modal-emoji" style="font-size:32px;">${p.emoji || '🍕'}</div>
        <div class="product-modal-info">
          <div class="product-modal-name">${p.name}</div>
          <div class="product-modal-desc">${p.desc || ''}</div>
          <div class="product-modal-price" id="modal-price">$${Number(p.price).toFixed(2)} <span class="price-bs">${window.BCV ? window.BCV.formatBs(p.price) : ''}</span></div>
        </div>
        <button class="product-modal-close" onclick="closeModal()">✕</button>
      </div>

      <!-- Modifiers -->
      ${modifiers.map((mod, gi) => `
        <div class="modifier-group">
          <div class="modifier-group-title">${mod.group}</div>
          <div class="modifier-options">
            ${mod.options.map((opt, oi) => {
              const price = mod.prices[oi] || 0;
              const isCheckbox = mod.type === 'add' || mod.type === 'remove';
              return `
                <div class="modifier-option ${isCheckbox ? 'checkbox' : ''}"
                     id="mod-opt-${gi}-${oi}"
                     onclick="selectModifier(${gi}, ${oi}, ${isCheckbox})">
                  <div class="modifier-check"></div>
                  <span class="modifier-label">${opt}</span>
                  ${price > 0 ? `<span class="modifier-price">+$${price.toFixed(2)} <span class="price-bs">(+${window.BCV ? window.BCV.formatBs(price) : ''})</span></span>` : ''}
                </div>`;
            }).join('')}
          </div>
        </div>
      `).join('')}


      <!-- Notes -->
      <div>
        <div class="form-label">Notas especiales</div>
        <textarea class="notes-input" id="product-notes"
                  placeholder="Sin sal, extra picante, alergia a..."
                  oninput="W.activeNotes = this.value"></textarea>
      </div>

      <!-- Qty + Add -->
      <div class="modal-qty-row">
        <span class="modal-qty-label">Cantidad</span>
        <div class="modal-qty-control">
          <button class="modal-qty-btn" onclick="changeModalQty(-1)">−</button>
          <span class="modal-qty-val" id="modal-qty">1</span>
          <button class="modal-qty-btn" onclick="changeModalQty(1)">+</button>
        </div>
      </div>
      <button class="modal-add-btn" onclick="confirmAddToCart()">
        🛒 Agregar al pedido · <span id="modal-add-price">$${Number(p.price).toFixed(2)}</span> <span class="price-bs" id="modal-add-price-bs">${window.BCV ? window.BCV.formatBs(p.price) : ''}</span>
      </button>
    </div>
  `;
  overlay.classList.remove('hidden');
}

function closeModal() {
  $('modal-overlay').classList.add('hidden');
  W.activeProduct = null;
}

function selectModifier(groupIdx, optIdx, isCheckbox) {
  const mods = (typeof MODIFIERS_MAP !== 'undefined')
    ? (MODIFIERS_MAP[W.activeProduct.cat] || [])
    : [];
  const mod = mods[groupIdx];
  if (!mod) return;

  if (isCheckbox) {
    if (!W.activeModifiers[groupIdx]) W.activeModifiers[groupIdx] = new Set();
    if (W.activeModifiers[groupIdx].has(optIdx)) {
      W.activeModifiers[groupIdx].delete(optIdx);
      $(`mod-opt-${groupIdx}-${optIdx}`)?.classList.remove('selected');
    } else {
      W.activeModifiers[groupIdx].add(optIdx);
      $(`mod-opt-${groupIdx}-${optIdx}`)?.classList.add('selected');
    }
  } else {
    // Radio: deselect all in group
    const opts = mod.options.length;
    for (let i = 0; i < opts; i++) {
      $(`mod-opt-${groupIdx}-${i}`)?.classList.remove('selected');
    }
    W.activeModifiers[groupIdx] = optIdx;
    $(`mod-opt-${groupIdx}-${optIdx}`)?.classList.add('selected');
  }
  updateModalPrice();
}

function updateModalPrice() {
  if (!W.activeProduct) return;
  const mods = (typeof MODIFIERS_MAP !== 'undefined')
    ? (MODIFIERS_MAP[W.activeProduct.cat] || [])
    : [];
  let extra = 0;
  Object.entries(W.activeModifiers).forEach(([gi, val]) => {
    const mod = mods[gi];
    if (!mod) return;
    if (val instanceof Set) {
      val.forEach(oi => { extra += mod.prices[oi] || 0; });
    } else if (typeof val === 'number') {
      extra += mod.prices[val] || 0;
    }
  });
  const total = (W.activeProduct.price + extra) * W.activeQty;
  const priceEl = $('modal-add-price');
  if (priceEl) priceEl.textContent = `$${total.toFixed(2)}`;
  const priceBsEl = $('modal-add-price-bs');
  if (priceBsEl) priceBsEl.textContent = window.BCV ? window.BCV.formatBs(total) : '';
  const pEl = $('modal-price');
  if (pEl) pEl.textContent = `$${(W.activeProduct.price + extra).toFixed(2)}`;
}

function changeModalQty(delta) {
  W.activeQty = Math.max(1, W.activeQty + delta);
  const el = $('modal-qty');
  if (el) el.textContent = W.activeQty;
  updateModalPrice();
}

function confirmAddToCart() {
  if (!W.activeProduct) return;
  const mods = (typeof MODIFIERS_MAP !== 'undefined')
    ? (MODIFIERS_MAP[W.activeProduct.cat] || [])
    : [];

  // Build modifier labels
  const modLabels = [];
  let extra = 0;
  Object.entries(W.activeModifiers).forEach(([gi, val]) => {
    const mod = mods[gi];
    if (!mod) return;
    if (val instanceof Set) {
      val.forEach(oi => {
        modLabels.push(mod.options[oi]);
        extra += mod.prices[oi] || 0;
      });
    } else if (typeof val === 'number') {
      modLabels.push(mod.options[val]);
      extra += mod.prices[val] || 0;
    }
  });

  const prodEmoji = W.activeProduct.emoji || '🍽️';
  const prodName = W.activeProduct.name;
  const notesVal = document.getElementById('product-notes')?.value?.trim() || '';
  addToCart(W.activeProduct, { labels: modLabels, extra }, W.activeQty, notesVal);
  closeModal();
  wToast(`${prodEmoji} ${prodName} agregado`, 'success', 1500);
}

// ── CART MANAGEMENT ───────────────────────────────
function addToCart(product, modData, qty, notes) {
  const existing = W.cart.find(item =>
    item.productId === product.id &&
    JSON.stringify(item.modLabels) === JSON.stringify(modData.labels || []) &&
    item.notes === (notes || '')
  );

  if (existing) {
    existing.qty += qty;
    existing.subtotal = existing.price * existing.qty;
  } else {
    W.cart.push({
      cartId: Date.now() + Math.random().toString(36).slice(2),
      productId: product.id,
      name: product.name,
      emoji: product.emoji || '🍽️',
      price: product.price + (modData.extra || 0),
      qty,
      subtotal: (product.price + (modData.extra || 0)) * qty,
      modLabels: modData.labels || [],
      notes: notes || '',
    });
  }
  renderCart();
}

function updateCartQty(cartId, delta) {
  const item = W.cart.find(i => i.cartId === cartId);
  if (!item) return;
  item.qty = Math.max(1, item.qty + delta);
  item.subtotal = item.price * item.qty;
  renderCart();
}

function removeCartItem(cartId) {
  W.cart = W.cart.filter(i => i.cartId !== cartId);
  renderCart();
}

function clearCart() {
  if (!W.cart.length) return;
  if (!confirm('¿Limpiar todo el pedido?')) return;
  W.cart = [];
  renderCart();
}

function getCartTotal() {
  return W.cart.reduce((sum, i) => sum + i.subtotal, 0);
}

function getCartCount() {
  return W.cart.reduce((sum, i) => sum + i.qty, 0);
}

// ── CART DRAWER TOGGLE (mobile) ──────────────────
function toggleCartDrawer() {
  const drawer = $('cart-drawer');
  const header = $('cart-drawer-header');
  const totals = $('cart-totals-row');
  if (!drawer) return;
  const isOpen = drawer.classList.toggle('open');
  if (header) header.style.display = isOpen ? 'flex' : 'none';
  if (totals) totals.style.display = isOpen ? 'flex' : 'none';
}

// ── RENDER CART ───────────────────────────────────
function renderCart() {
  const itemsEl = $('cart-items');
  const countEl = $('cart-count');
  const countDrawerEl = $('cart-count-drawer');
  const totalEl = $('cart-total-amount');
  const subtotalEl = $('cart-subtotal');
  const checkoutBtn = $('checkout-btn');
  const itemsLabel = $('cart-items-label');

  const count = getCartCount();
  const total = getCartTotal();

  if (countEl) countEl.textContent = count;
  if (countDrawerEl) countDrawerEl.innerHTML = count ? `<span style="background:var(--primary);color:#fff;padding:1px 7px;border-radius:99px;font-size:11px;margin-left:6px">${count}</span>` : '';
  if (totalEl) totalEl.innerHTML = `$${total.toFixed(2)} <span class="price-bs">${window.BCV ? window.BCV.formatBs(total) : ''}</span>`;
  if (subtotalEl) subtotalEl.innerHTML = `$${total.toFixed(2)} <span class="price-bs">${window.BCV ? window.BCV.formatBs(total) : ''}</span>`;
  if (itemsLabel) itemsLabel.textContent = count ? `${count} producto${count !== 1 ? 's' : ''}` : 'Carrito vacío';

  const editing = !!W.editingOrderId;
  if (checkoutBtn) {
    checkoutBtn.disabled = editing ? false : (!W.cart.length || !W.selectedTable);
    checkoutBtn.textContent = editing ? '💾 Guardar Cambios' : '📝 Confirmar Pedido';
  }
  const banner = $('editing-order-banner');
  if (banner) {
    banner.style.display = editing ? 'flex' : 'none';
    const bannerText = $('editing-order-banner-text');
    if (bannerText) bannerText.textContent = `✏️ Editando pedido ${W.editingOrderId} · Mesa ${W.editingTable}`;
  }

  if (!itemsEl) return;

  if (!W.cart.length) {
    itemsEl.innerHTML = `
      <div class="cart-empty">
        <div class="cart-empty-icon">🛒</div>
        <div class="cart-empty-text">Agrega productos del menú</div>
      </div>`;
    return;
  }

  itemsEl.innerHTML = W.cart.map(item => `
    <div class="cart-item">
      <div class="cart-item-top">
        <div class="cart-item-emoji">${item.emoji}</div>
        <div class="cart-item-info">
          <div class="cart-item-name">${item.name}</div>
          ${item.modLabels.length ? `<div class="cart-item-mods">${item.modLabels.join(' · ')}</div>` : ''}
          ${item.notes ? `<div class="cart-item-mods">📝 ${item.notes}</div>` : ''}
        </div>
        <button class="cart-item-remove" onclick="removeCartItem('${item.cartId}')">🗑️</button>
      </div>
      <div class="cart-item-bottom">
        <div class="qty-control">
          <button class="qty-btn" onclick="updateCartQty('${item.cartId}', -1)">−</button>
          <span class="qty-val">${item.qty}</span>
          <button class="qty-btn" onclick="updateCartQty('${item.cartId}', 1)">+</button>
        </div>
        <span class="cart-item-price">$${item.subtotal.toFixed(2)} <span class="price-bs">${window.BCV ? window.BCV.formatBs(item.subtotal) : ''}</span></span>
      </div>
    </div>
  `).join('');
}

// ── TABLE MANAGEMENT ──────────────────────────────
function showTableModal() {
  updateOccupiedTablesFromDB();
  renderTableModal();
  $('table-modal-overlay').classList.remove('hidden');
}

function updateOccupiedTablesFromDB() {
  const activeOrders = DB.find('orders', o =>
    (o.orderType === 'dine_in' || o.orderType === 'dinein') &&
    o.status !== 'delivered' &&
    o.status !== 'cancelled'
  );
  W.activeTables = new Set(activeOrders.map(o => o.tableNumber || o.dineInTable).filter(Boolean));
  // Re-render table modal if open
  if ($('table-modal-overlay') && !$('table-modal-overlay').classList.contains('hidden')) {
    renderTableModal();
  }
}

function updateOccupiedTables(orders) {
  W.activeTables = new Set(
    orders.filter(o => (o.orderType === 'dine_in' || o.orderType === 'dinein') && o.status !== 'delivered' && o.status !== 'cancelled')
          .map(o => o.tableNumber || o.dineInTable).filter(Boolean)
  );
  // Re-render table modal if open
  if (!$('table-modal-overlay').classList.contains('hidden')) {
    renderTableModal();
  }
}

let _pendingTable = null;
function renderTableModal() {
  const grid = $('tables-grid');
  if (!grid) return;
  const tableCount = 20;
  grid.innerHTML = Array.from({ length: tableCount }, (_, i) => {
    const n = i + 1;
    const occupied = W.activeTables.has(n);
    const selected = _pendingTable === n;
    return `
      <button class="table-btn ${occupied ? 'occupied' : ''} ${selected ? 'selected' : ''}"
              onclick="selectTablePending(${n})"
              ${occupied ? 'title="Mesa con pedido activo"' : ''}>
        <span class="table-icon">${occupied ? '🔴' : '🟢'}</span>
        <span class="table-label">Mesa ${n}</span>
        <span class="table-status">${occupied ? 'Ocupada' : 'Libre'}</span>
      </button>`;
  }).join('');

  const confirmBtn = $('confirm-table-btn');
  if (confirmBtn) confirmBtn.disabled = !_pendingTable;
}

function _activeOrdersForTable(n) {
  return DB.find('orders', o =>
    o.tableNumber == n &&
    (o.orderType === 'dine_in' || o.orderType === 'dinein') &&
    o.status !== 'delivered' &&
    o.status !== 'cancelled'
  );
}

function selectTablePending(n) {
  const occupied = W.activeTables.has(n);
  if (occupied) {
    openTableActionModal(n);
    return;
  }
  _pendingTable = n;
  renderTableModal();
}

// ── TABLE ACTION MODAL (mesa ocupada → desocupar o editar pedido) ─
function openTableActionModal(n) {
  const modal = $('table-action-modal');
  const overlay = $('table-action-modal-overlay');
  if (!modal || !overlay) return;
  const orders = _activeOrdersForTable(n);
  const orderInfo = orders.length === 1
    ? `<p class="subtitle">Pedido ${orders[0].id} · $${(orders[0].total || 0).toFixed(2)}</p>`
    : orders.length > 1
      ? `<p class="subtitle">${orders.length} pedidos activos en esta mesa</p>`
      : '';
  modal.innerHTML = `
    <h2>🪑 Mesa ${n}</h2>
    ${orderInfo}
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">
      <button class="table-modal-confirm" style="background:var(--primary)"
              onclick="startEditOrderForTable(${n})">✏️ Editar Pedido</button>
      <button class="table-modal-confirm" style="background:var(--success,#38ef7d);color:#111"
              onclick="desocuparTable(${n})">✅ Desocupar Mesa</button>
      <button class="table-modal-confirm" style="background:var(--surface2);color:var(--text2)"
              onclick="closeTableActionModal()">Cancelar</button>
    </div>`;
  overlay.classList.remove('hidden');
}

function closeTableActionModal() {
  $('table-action-modal-overlay')?.classList.add('hidden');
}

function desocuparTable(n) {
  if (!confirm(`¿Deseas desocupar la Mesa ${n} y marcar su pedido como entregado?`)) return;
  _activeOrdersForTable(n).forEach(o => {
    DB.update('orders', o.id, { status: 'delivered' });
    if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
      FirestoreSync.updateOrder(o.id, { status: 'delivered' }).catch(err => console.warn(err));
    }
  });
  W.activeTables.delete(n);
  wToast(`Mesa ${n} desocupada`, 'success');
  closeTableActionModal();
  renderTableModal();
}

// ── EDIT EXISTING ORDER ───────────────────────────
function startEditOrderForTable(n) {
  const orders = _activeOrdersForTable(n)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  if (!orders.length) { wToast('No hay pedido activo en esta mesa', 'warning'); return; }
  if (orders.length > 1) {
    wToast('Hay más de un pedido activo en esta mesa: se editará el más reciente', 'warning');
  }
  const order = orders[0];

  // Cargar los items del pedido existente al carrito
  W.cart = (order.items || []).map(i => ({
    cartId: Date.now() + Math.random().toString(36).slice(2),
    productId: i.productId,
    name: i.name,
    emoji: i.emoji || '🍽️',
    price: i.price,
    qty: i.qty,
    subtotal: i.subtotal != null ? i.subtotal : i.price * i.qty,
    modLabels: i.modifiers || [],
    notes: i.notes || '',
  }));

  W.editingOrderId = order.id;
  W.editingTable = n;
  W.selectedTable = n;

  closeTableActionModal();
  $('table-modal-overlay')?.classList.add('hidden');
  updateTableBadge();
  renderCart();
  wToast(`Editando pedido ${order.id} · Mesa ${n}`, 'info', 2500);
}

function cancelEditOrder() {
  W.editingOrderId = null;
  W.editingTable = null;
  W.cart = [];
  renderCart();
  showTableModal();
}

function handleCheckoutClick() {
  if (W.editingOrderId) {
    saveOrderEdits();
  } else {
    openPaymentModal();
  }
}

async function saveOrderEdits() {
  if (!W.editingOrderId) return;
  if (!W.cart.length) {
    if (!confirm('El pedido quedaría sin productos. ¿Deseas continuar de todas formas?')) return;
  }

  const order = DB.byId('orders', W.editingOrderId);
  if (!order) { wToast('El pedido ya no existe', 'error'); cancelEditOrder(); return; }

  const items = W.cart.map(i => ({
    productId: i.productId,
    name: i.name,
    emoji: i.emoji,
    qty: i.qty,
    price: i.price,
    subtotal: i.subtotal,
    modifiers: i.modLabels,
    notes: i.notes,
  }));
  const total = getCartTotal();

  const updates = {
    items,
    subtotal: total,
    total,
    editedAt: Date.now(),
    editedBy: 'waiter',
  };

  DB.update('orders', order.id, updates); // DB.update ya sincroniza con Firestore internamente

  // Reflejar en cocina/caja que el pedido cambió, reimprimiendo el ticket actualizado
  const updatedOrder = { ...order, ...updates };
  printKitchenTicket(updatedOrder, true);

  wToast(`✏️ Pedido ${order.id} actualizado`, 'success');

  W.editingOrderId = null;
  W.editingTable = null;
  W.cart = [];
  renderCart();
  updateOccupiedTablesFromDB();
  showTableModal();
}

function confirmTableSelection() {
  if (!_pendingTable) return;
  W.selectedTable = _pendingTable;
  _pendingTable = null;
  $('table-modal-overlay').classList.add('hidden');
  updateTableBadge();
  renderCart();
  wToast(`Mesa ${W.selectedTable} seleccionada`, 'success', 2000);
}

function updateTableBadge() {
  const badge = $('current-table-badge');
  if (!badge) return;
  if (W.selectedTable) {
    badge.className = 'table-badge';
    badge.innerHTML = `🪑 Mesa ${W.selectedTable}`;
  } else {
    badge.className = 'table-badge no-table';
    badge.innerHTML = '🪑 Sin mesa';
  }
}

// ── PAYMENT MODAL ─────────────────────────────────
function openPaymentModal() {
  if (!W.cart.length) { wToast('El carrito está vacío', 'warning'); return; }
  if (!W.selectedTable) { wToast('Selecciona una mesa primero', 'warning'); return; }

  const total = getCartTotal();
  const overlay = $('payment-modal-overlay');
  overlay.innerHTML = `
    <div class="payment-modal">
      <div class="payment-modal-header">
        <div class="payment-modal-title">📋 Confirmar Pedido</div>
        <button class="product-modal-close" onclick="closePaymentModal()">✕</button>
      </div>

      <!-- Summary -->
      <div class="payment-order-summary">
        <h4 style="margin-bottom:12px;color:var(--primary)">🪑 Mesa ${W.selectedTable} · Resumen del Pedido</h4>
        <div style="max-height: 180px; overflow-y: auto; margin-bottom: 12px; padding-right: 4px;">
          ${W.cart.map(i => `
            <div class="payment-order-item" style="border-bottom:1px solid var(--border);padding:8px 0;display:flex;flex-direction:column;align-items:flex-start;gap:2px;">
              <div style="display:flex;justify-content:space-between;width:100%;font-weight:700;">
                <span>${i.qty}× ${i.emoji || '🍽️'} ${i.name}</span>
                <span>$${i.subtotal.toFixed(2)}</span>
              </div>
              ${i.modLabels?.length ? `<div style="font-size:11px;color:var(--text2);margin-left:14px;">➕ ${i.modLabels.join(', ')}</div>` : ''}
              ${i.notes ? `<div style="font-size:11px;color:var(--accent);margin-left:14px;">📝 ${i.notes}</div>` : ''}
            </div>`).join('')}
        </div>
        <div class="payment-order-item total" style="margin-top:10px;padding-top:10px;border-top:2px solid var(--border);display:flex;justify-content:space-between;font-weight:900;">
          <span>TOTAL</span>
          <span style="color:var(--primary);font-size:20px">$${total.toFixed(2)}</span>
        </div>
      </div>

      <!-- Datos del Cliente -->
      <div style="background:var(--surface2); padding:12px; border-radius:8px; border:1px solid var(--border); display:flex; flex-direction:column; gap:10px; margin-top:12px; text-align:left;">
        <h5 style="margin:0; color:#fff; font-size:12px;">👤 Información de Cliente (Opcional)</h5>
        <div style="display:flex; flex-direction:column; gap:8px;">
          <div>
            <label style="font-size:10px; color:#aaa; display:block; margin-bottom:4px;">Nombre del Cliente</label>
            <input id="waiter-cust-name" type="text" placeholder="Ej: Juan Pérez" style="width:100%; background:var(--surface); border:1px solid var(--border); padding:8px; border-radius:6px; color:#fff; font-size:12px; box-sizing:border-box;" />
          </div>
          <div>
            <label style="font-size:10px; color:#aaa; display:block; margin-bottom:4px;">Teléfono</label>
            <input id="waiter-cust-phone" type="text" placeholder="Ej: 0412-1234567" style="width:100%; background:var(--surface); border:1px solid var(--border); padding:8px; border-radius:6px; color:#fff; font-size:12px; box-sizing:border-box;" />
          </div>
        </div>
      </div>

      <!-- Para comer aquí o para llevar -->
      <div style="margin-top:12px;text-align:left">
        <label style="font-size:10px; color:#aaa; display:block; margin-bottom:6px;">¿Para comer en el local o para llevar?</label>
        <div style="display:flex;gap:8px">
          <button type="button" id="dine-type-local" onclick="setDineType('local')"
                  style="flex:1;padding:10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;
                         border:1.5px solid ${W.dineType === 'local' ? 'var(--primary)' : 'var(--border)'};
                         background:${W.dineType === 'local' ? 'var(--primary)' : 'var(--surface2)'};
                         color:${W.dineType === 'local' ? '#fff' : 'var(--text2)'}">
            🍽️ En el local
          </button>
          <button type="button" id="dine-type-togo" onclick="setDineType('togo')"
                  style="flex:1;padding:10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;
                         border:1.5px solid ${W.dineType === 'togo' ? 'var(--primary)' : 'var(--border)'};
                         background:${W.dineType === 'togo' ? 'var(--primary)' : 'var(--surface2)'};
                         color:${W.dineType === 'togo' ? '#fff' : 'var(--text2)'}">
            🥡 Para llevar
          </button>
        </div>
      </div>

      <button class="confirm-pay-btn" onclick="processPayment()" style="background:var(--primary);margin-top:15px;width:100%;border:none;color:white;font-weight:800;padding:12px;border-radius:8px;font-size:16px;cursor:pointer;">
        📝 Confirmar y Enviar Pedido
      </button>
    </div>
  `;
  overlay.classList.remove('hidden');
}

function closePaymentModal() {
  $('payment-modal-overlay').classList.add('hidden');
}

function setDineType(type) {
  W.dineType = type;
  // Conservar lo que el mesero ya escribió al repintar el modal
  const nameVal = $('waiter-cust-name')?.value || '';
  const phoneVal = $('waiter-cust-phone')?.value || '';
  openPaymentModal();
  const nameEl = $('waiter-cust-name');
  const phoneEl = $('waiter-cust-phone');
  if (nameEl) nameEl.value = nameVal;
  if (phoneEl) phoneEl.value = phoneVal;
}

function setPayMethod(method) {
  W.paymentMethod = method;
  $$('.pay-method-tab').forEach(t => t.classList.remove('active'));
  $(`tab-${method}`)?.classList.add('active');
  renderPaymentForm(method);
}

function renderPaymentForm(method) {
  const container = $('payment-form-container');
  if (!container) return;
  const biz = Payments.getBizInfo();
  const denoms = Payments.getDenominations();

  if (method === 'efectivo') {
    container.innerHTML = `
      <div class="payment-form">
        <div>
          <div class="form-label">Denominación recibida</div>
          <div class="denom-grid">
            ${denoms.map(d => `
              <button class="denom-btn ${W.selectedDenom === d ? 'selected' : ''}"
                      id="denom-${d.replace('$','')}"
                      onclick="selectDenom('${d}')">
                ${d}
              </button>`).join('')}
          </div>
        </div>
      </div>`;
  } else if (method === 'pago_movil') {
    container.innerHTML = `
      <div class="biz-info-box">
        <h5>Datos para Pago Móvil</h5>
        <div class="biz-info-row"><span>Banco</span><strong>${biz.pagoMovilBank}</strong></div>
        <div class="biz-info-row"><span>Teléfono</span><strong>${biz.pagoMovilPhone}</strong></div>
        <div class="biz-info-row"><span>Titular</span><strong>${biz.pagoMovilHolder}</strong></div>
        <div class="biz-info-row"><span>RIF/CI</span><strong>${biz.pagoMovilId}</strong></div>
      </div>
      <div class="payment-form">
        <div class="form-group">
          <div class="form-label">Banco del cliente</div>
          <select class="form-select" id="pm-bank">
            ${Payments.bankOptionsHTML('Selecciona banco...')}
          </select>
        </div>
        <div class="form-group">
          <div class="form-label">Teléfono del cliente</div>
          <input class="form-input" id="pm-phone" type="tel" placeholder="0412-0000000" maxlength="12">
        </div>
        <div class="form-group">
          <div class="form-label">Número de referencia</div>
          <input class="form-input" id="pm-ref" type="text" placeholder="Últimos 8 dígitos">
        </div>
      </div>`;
  } else if (method === 'transferencia') {
    container.innerHTML = `
      <div class="biz-info-box">
        <h5>Datos para Transferencia</h5>
        <div class="biz-info-row"><span>Banco</span><strong>${biz.transferBank}</strong></div>
        <div class="biz-info-row"><span>Cuenta</span><strong>${biz.transferAccount}</strong></div>
        <div class="biz-info-row"><span>Titular</span><strong>${biz.transferName}</strong></div>
        <div class="biz-info-row"><span>RIF</span><strong>${biz.transferRIF}</strong></div>
      </div>
      <div class="payment-form">
        <div class="form-group">
          <div class="form-label">Banco emisor</div>
          <select class="form-select" id="tr-bank">
            ${Payments.bankOptionsHTML('Selecciona banco...')}
          </select>
        </div>
        <div class="form-group">
          <div class="form-label">Número de comprobante</div>
          <input class="form-input" id="tr-ref" type="text" placeholder="Número de operación">
        </div>
      </div>`;
  }
}

function selectDenom(d) {
  W.selectedDenom = d;
  $$('.denom-btn').forEach(b => b.classList.remove('selected'));
  $(`denom-${d.replace('$','')}`)?.classList.add('selected');
}

// ── PROCESS PAYMENT ───────────────────────────────
async function processPayment() {
  // Build order
  const orderId = DB.nextOrderId();
  const total = getCartTotal();
  const s = DB.setting() || {};

  const custNameVal = $('waiter-cust-name')?.value.trim();
  const custPhoneVal = $('waiter-cust-phone')?.value.trim();

  const order = {
    id: orderId,
    userId: 'waiter',
    userName: custNameVal ? `${custNameVal} (Mesa ${W.selectedTable})` : `Mesa ${W.selectedTable}`,
    userPhone: custPhoneVal || s.phone || '',
    tableNumber: W.selectedTable,
    items: W.cart.map(i => ({
      productId: i.productId,
      name: i.name,
      emoji: i.emoji,
      qty: i.qty,
      price: i.price,
      subtotal: i.subtotal,
      modifiers: i.modLabels,
      notes: i.notes,
    })),
    subtotal: total,
    deliveryFee: 0,
    discount: 0,
    total,
    orderType: 'dine_in',
    consumptionType: W.dineType, // 'local' (come en la mesa) o 'togo' (para llevar)
    paymentMethod: 'dine_in_salon',
    paymentStatus: 'pending',
    paymentData: {},
    status: 'pending',
    loyaltyPointsEarned: 0,
    createdAt: Date.now(),
    source: 'waiter',
    waiterId: W.currentWaiter?.id || null,
    waiterName: W.currentWaiter?.name || null,
  };

  // Save locally
  DB.insert('orders', order);
  W.lastOrder = order;

  // Update soldToday for each product so admin inventory stays accurate
  order.items.forEach(item => {
    const p = DB.byId('products', item.productId);
    if (p) {
      const soldToday = (p.soldToday || 0) + item.qty;
      const available = p.stock <= 0 || soldToday < p.stock;
      DB.update('products', item.productId, { soldToday, available });
    }
  });

  // Save to Firestore
  if (FirestoreSync.isReady()) {
    FirestoreSync.saveOrder(order).catch(err => {
      console.warn('[Waiter] Error Firestore, guardado solo local:', err);
    });
  }

  // Update occupied tables
  W.activeTables.add(W.selectedTable);

  // Close payment modal
  closePaymentModal();

  // Clear cart
  W.cart = [];
  W.dineType = 'local';
  renderCart();

  // Automatic Dual Printing (Caja followed by Cocina)
  printCashierTicket();
  setTimeout(() => {
    printKitchenTicket();
  }, 1000);

  // Show success modal
  showSuccessModal(order);
}

// ── SUCCESS MODAL ─────────────────────────────────
function showSuccessModal(order) {
  const overlay = $('success-modal-overlay');
  overlay.innerHTML = `
    <div class="success-modal">
      <div class="success-icon">✅</div>
      <div class="success-title">¡Pedido Registrado!</div>
      <div class="success-subtitle">Mesa ${order.tableNumber} · El pedido fue enviado a cocina.</div>
      <div class="success-order-id">${order.id}</div>
      <div class="success-actions">
        <button class="print-cashier-btn" onclick="printCashierTicket()">
          🖨️ Ticket Caja
        </button>
        <button class="print-kitchen-btn" onclick="printKitchenTicket()">
          🍳 Ticket Cocina
        </button>
        <button class="new-order-btn" onclick="closeSuccessModal()">
          + Nuevo Pedido
        </button>
      </div>
    </div>
  `;
  overlay.classList.remove('hidden');
}

function closeSuccessModal() {
  $('success-modal-overlay').classList.add('hidden');
  W.lastOrder = null;
  // Optionally go back to table selection
  showTableModal();
}

// ── PRINT TICKETS (RawBT — impresión directa, sin diálogo ni PDF) ──
function printCashierTicketRawBT(order) {
  const R = window.RawBT;
  const s = DB.setting() || {};
  const methodLabel = {
    pago_movil: 'Pago Móvil', transferencia: 'Transferencia',
    efectivo: 'Efectivo', tarjeta: 'Tarjeta', dine_in_salon: 'Salón',
  };
  const statusLabel = { pending: 'Pendiente', approved: 'Aprobado' };
  const rawName = s.businessName || 'Pizza House Club';
  const displayName = rawName.replace(/\s*(ciudad\s+ojeda|zulia|maracaibo)\s*/gi, '').trim() || rawName;

  let t = '';
  t += R.center(R.bold(displayName));
  if (s.phone) t += R.center(s.phone);
  t += R.line();
  t += `Pedido: ${order.id}\n`;
  t += `Mesa: ${order.tableNumber}\n`;
  t += `Fecha: ${new Date(order.createdAt).toLocaleString('es-VE')}\n`;
  t += R.line();
  order.items.forEach(i => {
    t += R.row(`${i.qty}x ${i.name}`, `$${(i.price * i.qty).toFixed(2)}`);
    if (i.modifiers?.length) t += R.wrapText(i.modifiers.join(', '), 2);
    if (i.notes) t += R.wrapText('* ' + i.notes, 2);
  });
  t += R.line();
  t += R.bold(R.row('TOTAL:', `$${order.total.toFixed(2)}`));
  t += R.row('TOTAL Bs:', window.BCV ? window.BCV.formatBs(order.total) : '');
  t += R.line();
  t += `Pago: ${methodLabel[order.paymentMethod] || order.paymentMethod}\n`;
  t += `Estado: ${statusLabel[order.paymentStatus] || order.paymentStatus}\n`;
  if (order.paymentData?.reference) t += `Ref: ${order.paymentData.reference}\n`;
  t += R.line();
  t += R.center('¡Gracias por su preferencia!');
  R.printText(t);
}

function printKitchenTicketRawBT(order, isUpdate) {
  const R = window.RawBT;
  let t = '';
  t += R.center(R.bold(isUpdate ? 'PEDIDO ACTUALIZADO' : 'COCINA'));
  t += R.line('=');
  t += R.bold(R.row(order.id, `MESA ${order.tableNumber}`));
  t += `${new Date(order.createdAt).toLocaleString('es-VE')}\n`;
  t += R.line('=');
  order.items.forEach(i => {
    t += R.bold(`${i.qty}x ${i.name}\n`);
    if (i.modifiers?.length) t += R.wrapText('> ' + i.modifiers.join(' · '), 2);
    if (i.notes) t += R.wrapText('* ' + i.notes, 2);
  });
  t += R.line('=');
  t += R.center('— FIN DEL TICKET —');
  R.printText(t);
}

// ── PRINT TICKETS ─────────────────────────────────
function printCashierTicket() {
  const order = W.lastOrder;
  if (!order) return;

  if (window.RawBT && RawBT.isRawBTEnabled()) {
    printCashierTicketRawBT(order);
    return;
  }

  const s = DB.setting() || {};
  const methodLabel = {
    pago_movil: 'Pago Móvil',
    transferencia: 'Transferencia',
    efectivo: 'Efectivo',
    tarjeta: 'Tarjeta',
    dine_in_salon: 'Salón',
  };
  const statusLabel = { pending: 'Pendiente', approved: 'Aprobado' };

  // Use only the first part of businessName (before any city suffix)
  const rawName = s.businessName || 'Pizza House Club';
  const displayName = rawName.replace(/\s*(ciudad\s+ojeda|zulia|maracaibo)\s*/gi, '').trim() || rawName;

  // Resolve logo: use saved brandLogo if available, else fallback to local file
  const logoSrc = s.brandLogo || 'img/logo_pizzahouseclub.svg';

  const printArea = $('print-area');
  printArea.innerHTML = `
    <div style="text-align:center;margin-bottom:4px">
      <img src="${logoSrc}" alt="Logo" style="max-width:50px; max-height:40px; object-fit:contain;" onerror="this.style.display='none'">
    </div>
    <div style="text-align:center;font-weight:900;font-size:11pt;margin-bottom:2px">
      ${displayName}
    </div>
    <div style="text-align:center;font-size:7pt;margin-bottom:8px">${s.phone || ''}</div>
    <div style="border-top:1px dashed #000;margin:6px 0"></div>
    <div style="display:flex;justify-content:space-between"><span>Pedido:</span><strong>${order.id}</strong></div>
    <div style="display:flex;justify-content:space-between"><span>Mesa:</span><strong>Mesa ${order.tableNumber}</strong></div>
    <div style="display:flex;justify-content:space-between;font-size:7pt"><span>Fecha:</span><span>${new Date(order.createdAt).toLocaleString('es-VE')}</span></div>
    <div style="border-top:1px dashed #000;margin:6px 0"></div>
    ${order.items.map(i => `
      <div style="display:flex;justify-content:space-between">
        <span>${i.qty}× ${i.name}</span>
        <span>$${(i.price * i.qty).toFixed(2)}</span>
      </div>
      ${i.modifiers?.length ? `<div style="font-size:7pt;color:#555;margin-left:8px">${i.modifiers.join(', ')}</div>` : ''}
      ${i.notes ? `<div style="font-size:7pt;color:#555;margin-left:8px">📝 ${i.notes}</div>` : ''}
    `).join('')}
    <div style="border-top:1px dashed #000;margin:6px 0"></div>
    <div style="display:flex;justify-content:space-between;font-size:10pt;font-weight:900">
      <span>TOTAL</span><span>$${order.total.toFixed(2)}</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:8pt;font-weight:700;color:#333">
      <span>TOTAL Bs</span><span>${window.BCV ? window.BCV.formatBs(order.total) : ''}</span>
    </div>
    <div style="border-top:1px dashed #000;margin:6px 0"></div>
    <div style="display:flex;justify-content:space-between;font-size:7pt"><span>Pago:</span><span>${methodLabel[order.paymentMethod] || order.paymentMethod}</span></div>
    <div style="display:flex;justify-content:space-between;font-size:7pt"><span>Estado:</span><span>${statusLabel[order.paymentStatus] || order.paymentStatus}</span></div>
    ${order.paymentData?.reference ? `<div style="display:flex;justify-content:space-between;font-size:7pt"><span>Ref:</span><span>${order.paymentData.reference}</span></div>` : ''}
    <div style="border-top:1px dashed #000;margin:8px 0"></div>
    <div style="text-align:center;font-size:7pt">¡Gracias por su preferencia! 🙏</div>
  `;

  window.print();
}


function printKitchenTicket(orderArg, isUpdate) {
  const order = orderArg || W.lastOrder;
  if (!order) return;

  if (window.RawBT && RawBT.isRawBTEnabled()) {
    printKitchenTicketRawBT(order, isUpdate);
    return;
  }

  const printArea = $('print-area');
  printArea.innerHTML = `
    <div style="text-align:center;font-weight:900;font-size:12pt;margin-bottom:4px">${isUpdate ? '🔄 PEDIDO ACTUALIZADO' : '🍳 COCINA'}</div>
    <div style="border-top:2px solid #000;margin:6px 0"></div>
    <div style="display:flex;justify-content:space-between;font-size:9pt;font-weight:900">
      <span>${order.id}</span>
      <span>MESA ${order.tableNumber}</span>
    </div>
    <div style="font-size:7pt;margin-bottom:4px">${new Date(order.createdAt).toLocaleString('es-VE')}</div>
    <div style="border-top:2px solid #000;margin:6px 0"></div>
    ${order.items.map(i => `
      <div style="font-size:9pt;font-weight:900;margin:4px 0">
        ${i.qty}× ${i.name}
      </div>
      ${i.modifiers?.length
        ? `<div style="margin-left:8px;font-size:7pt">▸ ${i.modifiers.join(' · ')}</div>`
        : ''}
      ${i.notes
        ? `<div style="margin-left:8px;font-size:7pt;font-weight:700">📝 ${i.notes}</div>`
        : ''}
    `).join('')}
    <div style="border-top:2px solid #000;margin:8px 0"></div>
    <div style="text-align:center;font-size:7pt">— FIN DEL TICKET —</div>
  `;

  window.print();
}


// --- AUTO-ATTACH TO WINDOW FOR MODULE SUPPORT ---
if(typeof renderWaiterCalls !== 'undefined') window.renderWaiterCalls = renderWaiterCalls;
if(typeof attendWaiterCall !== 'undefined') window.attendWaiterCall = attendWaiterCall;
if(typeof startWaiterApp !== 'undefined') window.startWaiterApp = startWaiterApp;
if(typeof renderWaiterLoginGate !== 'undefined') window.renderWaiterLoginGate = renderWaiterLoginGate;
if(typeof selectWaiterForLogin !== 'undefined') window.selectWaiterForLogin = selectWaiterForLogin;
if(typeof submitWaiterPin !== 'undefined') window.submitWaiterPin = submitWaiterPin;
if(typeof updateCurrentWaiterBadge !== 'undefined') window.updateCurrentWaiterBadge = updateCurrentWaiterBadge;
if(typeof logoutWaiter !== 'undefined') window.logoutWaiter = logoutWaiter;
if(typeof wToast !== 'undefined') window.wToast = wToast;
if(typeof updateSyncIndicator !== 'undefined') window.updateSyncIndicator = updateSyncIndicator;
if(typeof loadProducts !== 'undefined') window.loadProducts = loadProducts;
if(typeof renderCategories !== 'undefined') window.renderCategories = renderCategories;
if(typeof setCategory !== 'undefined') window.setCategory = setCategory;
if(typeof onSearch !== 'undefined') window.onSearch = onSearch;
if(typeof renderProducts !== 'undefined') window.renderProducts = renderProducts;
if(typeof quickAdd !== 'undefined') window.quickAdd = quickAdd;
if(typeof openProductModal !== 'undefined') window.openProductModal = openProductModal;
if(typeof closeModal !== 'undefined') window.closeModal = closeModal;
if(typeof selectModifier !== 'undefined') window.selectModifier = selectModifier;
if(typeof updateModalPrice !== 'undefined') window.updateModalPrice = updateModalPrice;
if(typeof changeModalQty !== 'undefined') window.changeModalQty = changeModalQty;
if(typeof confirmAddToCart !== 'undefined') window.confirmAddToCart = confirmAddToCart;
if(typeof addToCart !== 'undefined') window.addToCart = addToCart;
if(typeof updateCartQty !== 'undefined') window.updateCartQty = updateCartQty;
if(typeof removeCartItem !== 'undefined') window.removeCartItem = removeCartItem;
if(typeof clearCart !== 'undefined') window.clearCart = clearCart;
if(typeof getCartTotal !== 'undefined') window.getCartTotal = getCartTotal;
if(typeof getCartCount !== 'undefined') window.getCartCount = getCartCount;
if(typeof toggleCartDrawer !== 'undefined') window.toggleCartDrawer = toggleCartDrawer;
if(typeof renderCart !== 'undefined') window.renderCart = renderCart;
if(typeof showTableModal !== 'undefined') window.showTableModal = showTableModal;
if(typeof updateOccupiedTablesFromDB !== 'undefined') window.updateOccupiedTablesFromDB = updateOccupiedTablesFromDB;
if(typeof updateOccupiedTables !== 'undefined') window.updateOccupiedTables = updateOccupiedTables;
if(typeof renderTableModal !== 'undefined') window.renderTableModal = renderTableModal;
if(typeof selectTablePending !== 'undefined') window.selectTablePending = selectTablePending;
if(typeof confirmTableSelection !== 'undefined') window.confirmTableSelection = confirmTableSelection;
if(typeof updateTableBadge !== 'undefined') window.updateTableBadge = updateTableBadge;
if(typeof openPaymentModal !== 'undefined') window.openPaymentModal = openPaymentModal;
if(typeof closePaymentModal !== 'undefined') window.closePaymentModal = closePaymentModal;
if(typeof setDineType !== 'undefined') window.setDineType = setDineType;
if(typeof setPayMethod !== 'undefined') window.setPayMethod = setPayMethod;
if(typeof renderPaymentForm !== 'undefined') window.renderPaymentForm = renderPaymentForm;
if(typeof selectDenom !== 'undefined') window.selectDenom = selectDenom;
if(typeof processPayment !== 'undefined') window.processPayment = processPayment;
if(typeof showSuccessModal !== 'undefined') window.showSuccessModal = showSuccessModal;
if(typeof closeSuccessModal !== 'undefined') window.closeSuccessModal = closeSuccessModal;
if(typeof printCashierTicket !== 'undefined') window.printCashierTicket = printCashierTicket;
if(typeof setPrintMethodWaiter !== 'undefined') window.setPrintMethodWaiter = setPrintMethodWaiter;
if(typeof togglePrintMethod !== 'undefined') window.togglePrintMethod = togglePrintMethod;
if(typeof printKitchenTicket !== 'undefined') window.printKitchenTicket = printKitchenTicket;
if(typeof openTableActionModal !== 'undefined') window.openTableActionModal = openTableActionModal;
if(typeof closeTableActionModal !== 'undefined') window.closeTableActionModal = closeTableActionModal;
if(typeof desocuparTable !== 'undefined') window.desocuparTable = desocuparTable;
if(typeof startEditOrderForTable !== 'undefined') window.startEditOrderForTable = startEditOrderForTable;
if(typeof cancelEditOrder !== 'undefined') window.cancelEditOrder = cancelEditOrder;
if(typeof handleCheckoutClick !== 'undefined') window.handleCheckoutClick = handleCheckoutClick;
if(typeof saveOrderEdits !== 'undefined') window.saveOrderEdits = saveOrderEdits;

if(typeof openTableActionModal !== 'undefined') window.openTableActionModal = openTableActionModal;
if(typeof closeTableActionModal !== 'undefined') window.closeTableActionModal = closeTableActionModal;
if(typeof desocuparTable !== 'undefined') window.desocuparTable = desocuparTable;
if(typeof startEditOrderForTable !== 'undefined') window.startEditOrderForTable = startEditOrderForTable;
if(typeof cancelEditOrder !== 'undefined') window.cancelEditOrder = cancelEditOrder;
if(typeof handleCheckoutClick !== 'undefined') window.handleCheckoutClick = handleCheckoutClick;
if(typeof saveOrderEdits !== 'undefined') window.saveOrderEdits = saveOrderEdits;


// --- AUTO-ATTACH TO WINDOW FOR MODULE SUPPORT ---
if(typeof qs !== 'undefined') window.qs = qs;
if(typeof renderWaiterCalls !== 'undefined') window.renderWaiterCalls = renderWaiterCalls;
if(typeof attendWaiterCall !== 'undefined') window.attendWaiterCall = attendWaiterCall;
if(typeof startWaiterApp !== 'undefined') window.startWaiterApp = startWaiterApp;
if(typeof renderWaiterLoginGate !== 'undefined') window.renderWaiterLoginGate = renderWaiterLoginGate;
if(typeof selectWaiterForLogin !== 'undefined') window.selectWaiterForLogin = selectWaiterForLogin;
if(typeof submitWaiterPin !== 'undefined') window.submitWaiterPin = submitWaiterPin;
if(typeof updateCurrentWaiterBadge !== 'undefined') window.updateCurrentWaiterBadge = updateCurrentWaiterBadge;
if(typeof logoutWaiter !== 'undefined') window.logoutWaiter = logoutWaiter;
if(typeof wToast !== 'undefined') window.wToast = wToast;
if(typeof updateSyncIndicator !== 'undefined') window.updateSyncIndicator = updateSyncIndicator;
if(typeof loadProducts !== 'undefined') window.loadProducts = loadProducts;
if(typeof renderCategories !== 'undefined') window.renderCategories = renderCategories;
if(typeof setCategory !== 'undefined') window.setCategory = setCategory;
if(typeof onSearch !== 'undefined') window.onSearch = onSearch;
if(typeof renderProducts !== 'undefined') window.renderProducts = renderProducts;
if(typeof quickAdd !== 'undefined') window.quickAdd = quickAdd;
if(typeof openProductModal !== 'undefined') window.openProductModal = openProductModal;
if(typeof closeModal !== 'undefined') window.closeModal = closeModal;
if(typeof selectModifier !== 'undefined') window.selectModifier = selectModifier;
if(typeof updateModalPrice !== 'undefined') window.updateModalPrice = updateModalPrice;
if(typeof changeModalQty !== 'undefined') window.changeModalQty = changeModalQty;
if(typeof confirmAddToCart !== 'undefined') window.confirmAddToCart = confirmAddToCart;
if(typeof addToCart !== 'undefined') window.addToCart = addToCart;
if(typeof updateCartQty !== 'undefined') window.updateCartQty = updateCartQty;
if(typeof removeCartItem !== 'undefined') window.removeCartItem = removeCartItem;
if(typeof clearCart !== 'undefined') window.clearCart = clearCart;
if(typeof getCartTotal !== 'undefined') window.getCartTotal = getCartTotal;
if(typeof getCartCount !== 'undefined') window.getCartCount = getCartCount;
if(typeof toggleCartDrawer !== 'undefined') window.toggleCartDrawer = toggleCartDrawer;
if(typeof renderCart !== 'undefined') window.renderCart = renderCart;
if(typeof showTableModal !== 'undefined') window.showTableModal = showTableModal;
if(typeof updateOccupiedTablesFromDB !== 'undefined') window.updateOccupiedTablesFromDB = updateOccupiedTablesFromDB;
if(typeof updateOccupiedTables !== 'undefined') window.updateOccupiedTables = updateOccupiedTables;
if(typeof renderTableModal !== 'undefined') window.renderTableModal = renderTableModal;
if(typeof selectTablePending !== 'undefined') window.selectTablePending = selectTablePending;
if(typeof confirmTableSelection !== 'undefined') window.confirmTableSelection = confirmTableSelection;
if(typeof updateTableBadge !== 'undefined') window.updateTableBadge = updateTableBadge;
if(typeof openPaymentModal !== 'undefined') window.openPaymentModal = openPaymentModal;
if(typeof closePaymentModal !== 'undefined') window.closePaymentModal = closePaymentModal;
if(typeof setDineType !== 'undefined') window.setDineType = setDineType;
if(typeof setPayMethod !== 'undefined') window.setPayMethod = setPayMethod;
if(typeof renderPaymentForm !== 'undefined') window.renderPaymentForm = renderPaymentForm;
if(typeof selectDenom !== 'undefined') window.selectDenom = selectDenom;
if(typeof processPayment !== 'undefined') window.processPayment = processPayment;
if(typeof showSuccessModal !== 'undefined') window.showSuccessModal = showSuccessModal;
if(typeof closeSuccessModal !== 'undefined') window.closeSuccessModal = closeSuccessModal;
if(typeof printCashierTicket !== 'undefined') window.printCashierTicket = printCashierTicket;
if(typeof setPrintMethodWaiter !== 'undefined') window.setPrintMethodWaiter = setPrintMethodWaiter;
if(typeof togglePrintMethod !== 'undefined') window.togglePrintMethod = togglePrintMethod;
if(typeof printKitchenTicket !== 'undefined') window.printKitchenTicket = printKitchenTicket;
if(typeof openTableActionModal !== 'undefined') window.openTableActionModal = openTableActionModal;
if(typeof closeTableActionModal !== 'undefined') window.closeTableActionModal = closeTableActionModal;
if(typeof desocuparTable !== 'undefined') window.desocuparTable = desocuparTable;
if(typeof startEditOrderForTable !== 'undefined') window.startEditOrderForTable = startEditOrderForTable;
if(typeof cancelEditOrder !== 'undefined') window.cancelEditOrder = cancelEditOrder;
if(typeof handleCheckoutClick !== 'undefined') window.handleCheckoutClick = handleCheckoutClick;
if(typeof saveOrderEdits !== 'undefined') window.saveOrderEdits = saveOrderEdits;

