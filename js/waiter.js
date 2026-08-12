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

  // Init Firestore sync
  await FirestoreSync.init();
  updateSyncIndicator();

  // Load products
  loadProducts();

  // Show table selector on start
  showTableModal();

  // Listen for real-time order updates → update occupied tables
  if (FirestoreSync.isReady()) {
    FirestoreSync.listenOrders(orders => {
      updateOccupiedTables(orders);
    }, { statuses: ['pending', 'preparing', 'ready'] });
  }

  // BroadcastChannel for same-device sync
  try {
    const bc = new BroadcastChannel('qb_sync');
    bc.onmessage = () => {
      loadProducts();
      updateOccupiedTablesFromDB();
    };
  } catch {}
});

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
             onclick="${p.available !== false ? (p.cat === 'Bebidas' ? `quickAdd('${p.id}')` : `openProductModal('${p.id}')`) : ''}">
          ${p.popular ? '<span class="product-badge">Popular</span>' : ''}
          <div class="product-emoji">${p.emoji || '🍽️'}</div>
          <div class="product-body">
            <div class="product-name">${p.name || 'Sin Nombre'}</div>
            <div class="product-desc">${p.desc || ''}</div>
            <div class="product-price">$${Number(p.price || 0).toFixed(2)}</div>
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
        <div class="product-modal-emoji">${p.emoji || '🍽️'}</div>
        <div class="product-modal-info">
          <div class="product-modal-name">${p.name}</div>
          <div class="product-modal-desc">${p.desc || ''}</div>
          <div class="product-modal-price" id="modal-price">$${Number(p.price).toFixed(2)}</div>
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
                  ${price > 0 ? `<span class="modifier-price">+$${price.toFixed(2)}</span>` : ''}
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
        🛒 Agregar al pedido · <span id="modal-add-price">$${Number(p.price).toFixed(2)}</span>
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

  addToCart(W.activeProduct, { labels: modLabels, extra }, W.activeQty, W.activeNotes);
  closeModal();
  wToast(`${W.activeProduct.emoji} ${W.activeProduct.name} agregado`, 'success', 1500);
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
  if (totalEl) totalEl.textContent = `$${total.toFixed(2)}`;
  if (subtotalEl) subtotalEl.textContent = `$${total.toFixed(2)}`;
  if (itemsLabel) itemsLabel.textContent = count ? `${count} producto${count !== 1 ? 's' : ''}` : 'Carrito vacío';
  if (checkoutBtn) checkoutBtn.disabled = !W.cart.length || !W.selectedTable;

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
        <span class="cart-item-price">$${item.subtotal.toFixed(2)}</span>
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
  const tableCount = 9;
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

function selectTablePending(n) {
  const occupied = W.activeTables.has(n);
  if (occupied) {
    if (confirm(`La Mesa ${n} está ocupada. ¿Deseas desocupar esta mesa y marcar su pedido como entregado?`)) {
      const activeOrders = DB.find('orders', o =>
        o.tableNumber == n &&
        (o.orderType === 'dine_in' || o.orderType === 'dinein') &&
        o.status !== 'delivered' &&
        o.status !== 'cancelled'
      );
      activeOrders.forEach(o => {
        DB.update('orders', o.id, { status: 'delivered' });
        if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
          FirestoreSync.updateOrder(o.id, { status: 'delivered' }).catch(err => console.warn(err));
        }
      });
      W.activeTables.delete(n);
      wToast(`Mesa ${n} desocupada`, 'success');
      updateOccupiedTablesFromDB();
      renderTableModal();
      return;
    }
  }
  _pendingTable = n;
  renderTableModal();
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
    paymentMethod: 'dine_in_salon',
    paymentStatus: 'pending',
    paymentData: {},
    status: 'preparing',
    loyaltyPointsEarned: 0,
    createdAt: Date.now(),
    source: 'waiter',
  };

  // Save locally
  DB.insert('orders', order);
  W.lastOrder = order;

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

// ── PRINT TICKETS ─────────────────────────────────
function printCashierTicket() {
  const order = W.lastOrder;
  if (!order) return;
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
  const rawName = s.businessName || 'Bocados';
  const displayName = rawName.replace(/\s*(ciudad\s+ojeda|zulia|maracaibo)\s*/gi, '').trim() || rawName;

  // Resolve logo: use saved brandLogo if available, else fallback to local file
  const logoSrc = s.brandLogo || 'logo_bocados.jpg';

  const printArea = $('print-area');
  printArea.innerHTML = `
    <div style="text-align:center;margin-bottom:4px">
      <img src="${logoSrc}" alt="Logo" style="max-width:80px; max-height:60px; object-fit:contain;" onerror="this.style.display='none'">
    </div>
    <div style="text-align:center;font-weight:900;font-size:16pt;margin-bottom:2px">
      ${displayName}
    </div>
    <div style="text-align:center;font-size:9pt;margin-bottom:8px">${s.phone || ''}</div>
    <div style="border-top:1px dashed #000;margin:6px 0"></div>
    <div style="display:flex;justify-content:space-between"><span>Pedido:</span><strong>${order.id}</strong></div>
    <div style="display:flex;justify-content:space-between"><span>Mesa:</span><strong>Mesa ${order.tableNumber}</strong></div>
    <div style="display:flex;justify-content:space-between"><span>Fecha:</span><span>${new Date(order.createdAt).toLocaleString('es-VE')}</span></div>
    <div style="border-top:1px dashed #000;margin:6px 0"></div>
    ${order.items.map(i => `
      <div style="display:flex;justify-content:space-between">
        <span>${i.qty}× ${i.name}</span>
        <span>$${(i.price * i.qty).toFixed(2)}</span>
      </div>
      ${i.modifiers?.length ? `<div style="font-size:9pt;color:#555;margin-left:10px">${i.modifiers.join(', ')}</div>` : ''}
      ${i.notes ? `<div style="font-size:9pt;color:#555;margin-left:10px">📝 ${i.notes}</div>` : ''}
    `).join('')}
    <div style="border-top:1px dashed #000;margin:6px 0"></div>
    <div style="display:flex;justify-content:space-between;font-size:14pt;font-weight:900">
      <span>TOTAL</span><span>$${order.total.toFixed(2)}</span>
    </div>
    <div style="border-top:1px dashed #000;margin:6px 0"></div>
    <div style="display:flex;justify-content:space-between"><span>Pago:</span><span>${methodLabel[order.paymentMethod] || order.paymentMethod}</span></div>
    <div style="display:flex;justify-content:space-between"><span>Estado:</span><span>${statusLabel[order.paymentStatus] || order.paymentStatus}</span></div>
    ${order.paymentData?.reference ? `<div style="display:flex;justify-content:space-between"><span>Ref:</span><span>${order.paymentData.reference}</span></div>` : ''}
    <div style="border-top:1px dashed #000;margin:8px 0"></div>
    <div style="text-align:center;font-size:9pt">¡Gracias por su preferencia! 🙏</div>
  `;

  window.print();
}


function printKitchenTicket() {
  const order = W.lastOrder;
  if (!order) return;

  const printArea = $('print-area');
  printArea.innerHTML = `
    <div style="text-align:center;font-weight:900;font-size:18pt;margin-bottom:4px">🍳 COCINA</div>
    <div style="border-top:2px solid #000;margin:6px 0"></div>
    <div style="display:flex;justify-content:space-between;font-size:13pt;font-weight:900">
      <span>${order.id}</span>
      <span>MESA ${order.tableNumber}</span>
    </div>
    <div style="font-size:9pt;margin-bottom:4px">${new Date(order.createdAt).toLocaleString('es-VE')}</div>
    <div style="border-top:2px solid #000;margin:6px 0"></div>
    ${order.items.map(i => `
      <div style="font-size:13pt;font-weight:900;margin:4px 0">
        ${i.qty}× ${i.name}
      </div>
      ${i.modifiers?.length
        ? `<div style="margin-left:12px;font-size:10pt">▸ ${i.modifiers.join(' · ')}</div>`
        : ''}
      ${i.notes
        ? `<div style="margin-left:12px;font-size:10pt;font-weight:700">📝 ${i.notes}</div>`
        : ''}
    `).join('')}
    <div style="border-top:2px solid #000;margin:8px 0"></div>
    <div style="text-align:center;font-size:10pt">— FIN DEL TICKET —</div>
  `;

  window.print();
}
