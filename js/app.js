// ═══════════════════════════════════════════════════
//   QuickBite – Main App Logic v3.1
//   Full-featured food delivery PWA
// ═══════════════════════════════════════════════════
'use strict';

// ── STATE ────────────────────────────────────────
let S = {
  cart: [],
  orderType: 'delivery',
  activeCategory: null,
  selectedProduct: null,
  selectedModifiers: {},
  selectedQty: 1,
  selectedReward: null,
  promoDiscount: 0,
  useLoyaltyPts: false,
  currentScreen: 'screen-home',
  prevScreen: null,
  deliveryAddress: null,
  deliveryLL: null,
  deliveryFee: 0,
  eta: 0,
  pendingOrder: null,
  orderCounter: 0,
  carouselIdx: 0,
  pushIdx: 0,
  mapInitialized: false,
  scheduledTime: null,
  _schedType: 'asap',
  groupCartId: null,
};

// ── SHORTCUTS ─────────────────────────────────────
const $  = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);
const qs = (sel, ctx = document) => ctx.querySelector(sel);

// ── TOAST ─────────────────────────────────────────
function toast(msg, type = 'info', dur = 3000) {
  const t = document.createElement('div');
  t.className = `qb-toast toast-${type}`;
  const icons = { info:'ℹ️', success:'✅', error:'❌', warning:'⚠️' };
  t.innerHTML = `<span>${icons[type] || 'ℹ️'}</span> <span>${msg}</span>`;
  const container = $('toast-container') || (() => {
    const c = document.createElement('div');
    c.id = 'toast-container';
    document.body.appendChild(c);
    return c;
  })();
  container.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, dur);
}

// ── SCREEN NAVIGATION ─────────────────────────────
function showScreen(id, addToHistory = true) {
  if (S.currentScreen === id) return;
  $$('.screen').forEach(s => s.classList.remove('active'));
  const next = $(id);
  if (!next) { console.warn('Screen not found:', id); return; }
  S.prevScreen = S.currentScreen;
  S.currentScreen = id;
  next.classList.add('active');
  // Update bottom nav
  $$('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.screen === id));
  // Scroll to top
  next.scrollTop = 0;
  // Tab-specific inits
  if (id === 'screen-orders') renderOrders();
  if (id === 'screen-loyalty') renderLoyalty();
  if (id === 'screen-profile') renderProfile();
  if (id === 'screen-cart') renderCart();
  if (id === 'screen-menu') {
    buildCategoryTabs();
    renderProducts();
  }

  if (typeof updateFloatingCart === 'function') updateFloatingCart();

  // Show PWA install banner only on screen-auth
  const banner = $('pwa-banner');
  if (banner) {
    if (id === 'screen-auth' && window._installPrompt) {
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }
}

function goBack() {
  if (S.prevScreen) showScreen(S.prevScreen, false);
  else showScreen('screen-home');
}

// ── INIT ──────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  // DB + Seed
  try {
    await initDB();
  } catch (dbErr) {
    console.error('Error inicializando base de datos:', dbErr);
  }

  // Splash
  const splash = $('splash-screen');
  if (splash) {
    setTimeout(() => {
      splash.style.opacity = '0';
      splash.style.transition = 'opacity 0.5s';
      setTimeout(() => {
        splash.remove();
        $('app')?.classList.remove('hidden');
        afterSplash();
      }, 500);
    }, 600);
  } else {
    $('app')?.classList.remove('hidden');
    afterSplash();
  }

  // Register service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/js/sw.js').catch(() => {});
  }

  // PWA install prompt
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    window._installPrompt = e;
    
    const banner = $('pwa-banner');
    if (banner && S.currentScreen === 'screen-auth') {
      banner.classList.remove('hidden');
    }
    
    const btn = $('pwa-install-btn');
    if (btn) {
      btn.classList.remove('hidden');
      btn.onclick = async () => {
        if (window._installPrompt) {
          window._installPrompt.prompt();
          const { outcome } = await window._installPrompt.userChoice;
          console.log(`[PWA] User choice: ${outcome}`);
          if (outcome === 'accepted') {
            if (banner) banner.classList.add('hidden');
          }
          window._installPrompt = null;
        }
      };
    }
  });

  // Google Auth
  const googleClientId = DB.setting('googleClientId');
  if (googleClientId && window.google?.accounts) {
    Auth.initGoogle(googleClientId,
      user => { onLoginSuccess(user); },
      err  => toast(err.message, 'error')
    );
  }
});

function afterSplash() {
  // Check if tenant is suspended
  const tenantRecord = DB.findOne('tenants', { id: window.ACTIVE_TENANT });
  if (tenantRecord && tenantRecord.status === 'suspended') {
    document.body.innerHTML = `
      <div style="background:#0a0a0a; color:#f0f0f0; font-family:'Outfit',sans-serif; display:flex; flex-direction:column; align-items:center; justify-content:center; height:100vh; padding:20px; text-align:center; box-sizing:border-box;">
        <span style="font-size:64px; margin-bottom:20px;">⚠️</span>
        <h1 style="font-weight:900; margin:0 0 10px; font-size:24px;">Servicio Temporalmente Suspendido</h1>
        <p style="color:#999; max-width:400px; line-height:1.5; font-size:14px; margin:0 0 20px;">
          La aplicación de <strong>${tenantRecord.name}</strong> se encuentra fuera de servicio temporalmente debido a mantenimiento de suscripción.
        </p>
        <div style="font-size:11px; color:#555;">Si eres el dueño del negocio, por favor ponte en contacto con soporte técnico de QuickBite SaaS.</div>
      </div>
    `;
    return;
  }

  buildCategoryTabs();
  renderProducts();
  renderFeatured();
  renderBranches();
  renderOrders();
  updateCartBadge();
  updateAuthHeader();
  startCarousel();
  // startPushDemo(); // Desactivado para usar solo notificaciones vinculadas en tiempo real con el admin

  // Check if business is open
  const isOpen = DB.setting('isOpen');
  const closedBanner = $('closed-banner');
  if (closedBanner) closedBanner.style.display = isOpen ? 'none' : 'flex';

  // Load dynamic settings texts
  const splashTagline = DB.setting('splashTagline') || 'El sabor que amas, cuando quieras';
  const welcomeGreeting = DB.setting('welcomeGreeting') || '¡Bienvenido!';
  const homeTitle = DB.setting('homeTitle') || '¡Explora Todo Nuestro Menú!';
  const homeSubtitle = DB.setting('homeSubtitle') || 'Pide a delivery o retira en sucursal en minutos';

  // Load dynamic branding settings
  const brandName = DB.setting('brandName') || 'QuickBite';
  const brandLogo = DB.setting('brandLogo') || '⚡';
  const brandPrimary = DB.setting('brandPrimaryColor') || '#FF416C';
  const brandSecondary = DB.setting('brandSecondaryColor') || '#FF4B2B';

  document.title = brandName;
  document.documentElement.style.setProperty('--primary', brandPrimary);
  document.documentElement.style.setProperty('--secondary', brandSecondary);
  
  // Set logo and title in DOM
  
  // Splash Screen Branding
  const splashLogoEl = $('splash-brand-logo');
  if (splashLogoEl) splashLogoEl.textContent = brandLogo;
  const splashNameEl = $('splash-brand-name');
  if (splashNameEl) splashNameEl.textContent = brandName;
  const splashSloganEl = $('splash-brand-slogan');
  if (splashSloganEl) splashSloganEl.textContent = splashTagline;

  // Header Branding
  const headerLogoEl = $('header-brand-logo');
  if (headerLogoEl) headerLogoEl.textContent = brandLogo;

  // Auth Screen Branding
  const authLogoEl = $('auth-brand-logo');
  if (authLogoEl) authLogoEl.textContent = brandLogo;
  const authNameEl = $('auth-brand-name');
  if (authNameEl) authNameEl.textContent = brandName;
  const authSloganEl = $('auth-brand-slogan');
  if (authSloganEl) authSloganEl.textContent = splashTagline;

  const welcomeEl = $('header-greeting');
  if (welcomeEl && !Auth.isLoggedIn()) {
    welcomeEl.textContent = `${welcomeGreeting} 👋`;
  }

  const menuTitleEl = $('menu-banner-title');
  if (menuTitleEl) menuTitleEl.textContent = homeTitle;

  const menuSubEl = $('menu-banner-sub');
  if (menuSubEl) menuSubEl.textContent = homeSubtitle;

  if (typeof checkGroupCartParam === 'function') checkGroupCartParam();

  // Force login if not authenticated
  if (!Auth.isLoggedIn()) {
    showScreen('screen-auth');
    const nav = document.querySelector('.bottom-nav');
    if (nav) nav.style.display = 'none';
    const header = document.querySelector('.app-header');
    if (header) header.style.display = 'none';
  } else {
    // Populate orderStatuses cache at startup
    const currentUser = Auth.current();
    if (currentUser) {
      S.orderStatuses = {};
      const myOrders = DB.find('orders', { userId: currentUser.id });
      myOrders.forEach(o => {
        S.orderStatuses[o.id] = o.status;
      });
    }
    
    const nav = document.querySelector('.bottom-nav');
    if (nav) nav.style.display = 'flex';
    const header = document.querySelector('.app-header');
    if (header) header.style.display = 'flex';
  }
}

// ── AUTH HEADER ───────────────────────────────────
function updateAuthHeader() {
  const user = Auth.current();
  const loggedIn = !!user;
  const greet = $('header-greeting');
  const avatar = $('header-avatar');
  const authBtns = $('header-auth-btns');

  if (greet) {
    greet.textContent = loggedIn
      ? `¡Hola, ${user.name.split(' ')[0]}! 👋`
      : '¡Bienvenido! 👋';
  }
  if (avatar) {
    avatar.style.display = loggedIn ? 'flex' : 'none';
    if (loggedIn && user.avatar) {
      avatar.style.backgroundImage = `url(${user.avatar})`;
      avatar.style.backgroundSize = 'cover';
    }
    avatar.innerHTML = loggedIn && !user.avatar
      ? `<span>${(user.name[0] || 'U').toUpperCase()}</span>` : '';
    avatar.onclick = () => showScreen('screen-profile');
  }
  if (authBtns) authBtns.style.display = loggedIn ? 'none' : 'flex';
}

// ── CAROUSEL ──────────────────────────────────────
function getPromos() {
  return DB.setting('promos') || [
    { bg:'linear-gradient(135deg,#FF416C,#FF4B2B)', emoji:'🍔', title:'¡Promo del Día!', sub:'Classic Burger + Papas por solo $5.99', code:'PROMO599' },
    { bg:'linear-gradient(135deg,#7F00FF,#E100FF)', emoji:'🛵', title:'Delivery Gratis', sub:'En pedidos mayores a $10 hoy. ¡Aprovecha!', code:'FREEDELIVERY' },
    { bg:'linear-gradient(135deg,#00b09b,#96c93d)', emoji:'⭐', title:'Doble Puntos', sub:'Gana el doble de puntos en tu próximo pedido', code:'DBLPTS' }
  ];
}

function startCarousel() {
  const track = $('carousel-track');
  if (!track) return;
  
  const promos = getPromos();
  track.innerHTML = '';
  
  promos.forEach((p, i) => {
    const slide = document.createElement('div');
    slide.className = 'carousel-slide';
    slide.style.background = p.bg || 'linear-gradient(135deg,#FF416C,#FF4B2B)';
    slide.innerHTML = `
      <div class="promo-content">
        <span class="promo-emoji">${p.emoji || '🍔'}</span>
        <div><h3>${p.title}</h3><p>${p.sub}</p></div>
      </div>
      <button class="promo-cta" onclick="applyPromo('${p.code}')">Aplicar</button>`;
    track.appendChild(slide);
  });
  
  if (window.carouselInterval) clearInterval(window.carouselInterval);
  window.carouselInterval = setInterval(() => {
    const activePromos = getPromos();
    if (activePromos.length === 0) return;
    S.carouselIdx = (S.carouselIdx + 1) % activePromos.length;
    track.style.transform = `translateX(-${S.carouselIdx * 100}%)`;
    $$('.carousel-dot').forEach((d, i) => d.classList.toggle('active', i === S.carouselIdx));
  }, 4000);
  
  // Dots
  const dotsEl = $('carousel-dots');
  if (dotsEl) {
    dotsEl.innerHTML = promos.map((_, i) =>
      `<div class="carousel-dot${i === 0 ? ' active' : ''}"></div>`).join('');
  }
}

function applyPromo(code) {
  if (code === 'PROMO599') {
    const burger = DB.byId('products', 'p01');
    const papas = DB.byId('products', 'p08');
    if (burger && papas) {
      // Normal: $4.50 + $2.00 = $6.50. Combo: $5.99 -> Discount: $0.51
      // Check if already in cart to avoid duplicates
      S.cart = S.cart.filter(i => i.productId !== 'p01' && i.productId !== 'p08');
      S.cart.push({ productId: 'p01', name: 'Classic Burger', emoji: '🍔', price: 4.50, qty: 1, modifiers: {} });
      S.cart.push({ productId: 'p08', name: 'Papas Fritas', emoji: '🍟', price: 2.00, qty: 1, modifiers: {} });
      S.promoDiscount = 0.51;
      updateCartBadge();
      toast('🍔🍟 ¡Combo Promo $5.99 agregado al carrito!', 'success');
      showScreen('screen-cart');
    } else {
      toast('Los productos de la promo no están disponibles', 'error');
    }
  } else if (code === 'FREEDELIVERY') {
    S.deliveryFee = 0;
    toast('🛵 ¡Envío Gratis aplicado!', 'success');
    showScreen('screen-cart');
  } else if (code === 'DBLPTS') {
    S._doublePoints = true;
    toast('⭐ ¡Doble puntos activado para esta compra!', 'success');
    showScreen('screen-cart');
  }
}

// ── PRODUCTS ──────────────────────────────────────
function buildCategoryTabs() {
  const products = DB.all('products').filter(p => p.active !== false);
  const cats = [...new Set(products.map(p => p.cat))];
  S.activeCategory = cats[0] || 'Hamburguesas';
  const tabsEl = $('category-tabs');
  if (!tabsEl) return;
  tabsEl.innerHTML = cats.map((cat, i) =>
    `<button class="cat-tab${i === 0 ? ' active' : ''}" onclick="filterCategory('${cat}')">${cat}</button>`
  ).join('');
}

function filterCategory(cat) {
  S.activeCategory = cat;
  $$('.cat-tab').forEach(b => b.classList.toggle('active', b.textContent === cat));
  renderProducts();
}

function renderProducts() {
  const el = $('products-grid');
  if (!el) return;
  const products = DB.all('products')
    .filter(p => p.active !== false && (!S.activeCategory || p.cat === S.activeCategory))
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  if (!products.length) {
    el.innerHTML = '<div class="empty-state">No hay productos en esta categoría</div>';
    return;
  }

  el.innerHTML = products.map(p => productCard(p)).join('');
}

function productCard(p) {
  const soldOut = !p.available || (p.stock > 0 && p.soldToday >= p.stock);
  const heartHTML = (!soldOut && typeof isLiked === 'function')
    ? `<button class="heart-btn ${isLiked(p.id) ? 'liked' : ''}" data-fav-id="${p.id}" onclick="toggleFavorite('${p.id}',this);event.stopPropagation()" style="width:24px; height:24px; font-size:12px; top:6px; right:6px;"></button>`
    : '';
  return `
  <div class="product-card${soldOut ? ' sold-out' : ''}" onclick="${soldOut ? '' : `openProduct('${p.id}')`}" style="position:relative;">
    <div class="product-emoji-wrap">
      <span class="product-emoji">${p.emoji}</span>
      ${soldOut ? '<div class="sold-out-badge">Agotado</div>' : ''}
      ${p.popular && !soldOut ? '<div class="popular-badge">🔥 Popular</div>' : ''}
      ${heartHTML}
    </div>
    <div class="product-info">
      <h4>${p.name}</h4>
      <p class="product-desc">${p.desc}</p>
      <div class="product-meta">
        <span class="product-price">$${p.price.toFixed(2)}</span>
        <span class="product-rating">⭐ ${p.rating}</span>
        <span class="product-cal">${p.calories} cal</span>
      </div>
      <div class="product-pts">+${p.pts} pts</div>
    </div>
    ${!soldOut ? `<button class="add-btn" onclick="event.stopPropagation();openProduct('${p.id}')">+</button>` : ''}
  </div>`;
}

function renderFeatured() {
  const el = $('featured-grid');
  if (!el) return;
  const featured = DB.find('products', p => p.popular && p.active !== false).slice(0, 4);
  el.innerHTML = featured.map(p => {
    const soldOut = !p.available || (p.stock > 0 && p.soldToday >= p.stock);
    return `<div class="featured-card${soldOut ? ' sold-out' : ''}" onclick="${soldOut ? '' : `openProduct('${p.id}')`}">
      <div class="featured-emoji">${p.emoji}</div>
      <div class="featured-name">${p.name}</div>
      <div class="featured-price">$${p.price.toFixed(2)}</div>
      ${soldOut ? '<div class="featured-sold-out">Agotado</div>' : ''}
    </div>`;
  }).join('');
}

function renderBranches() {
  const el = $('branches-list');
  if (!el) return;
  const branches = DB.all('branches').length ? DB.all('branches') : BRANCHES;
  el.innerHTML = branches.map(b => `
  <div class="branch-card">
    <div class="branch-header">
      <span class="branch-icon">${b.open ? '🟢' : '🔴'}</span>
      <div>
        <h4>${b.name}</h4>
        <p>${b.address}</p>
      </div>
    </div>
    <div class="branch-meta">
      <span>📍 ${b.dist} km</span>
      <span>⏱️ ${b.wait}</span>
      <span class="${b.open ? 'open-label' : 'closed-label'}">${b.open ? 'Abierto' : 'Cerrado'}</span>
    </div>
  </div>`).join('');
}

// ── PRODUCT DETAIL / MODAL ────────────────────────
function openProduct(productId) {
  try {
    const p = DB.byId('products', productId);
    if (!p) return;
    const soldOut = !p.available || (p.stock > 0 && p.soldToday >= p.stock);
    if (soldOut) { toast('Este producto está agotado por hoy', 'warning'); return; }

    S.selectedProduct = p;
    S.selectedModifiers = {};
    S.selectedQty = 1;

    const modal = $('product-modal');
    if (!modal) return;

    const mods = MODIFIERS_MAP[p.cat] || [];
    modal.innerHTML = `
    <div class="modal-backdrop" onclick="closeModal()"></div>
    <div class="modal-sheet">
      <div class="modal-handle"></div>
      <button class="modal-close" onclick="closeModal()">✕</button>
      <div class="modal-hero">${p.emoji}</div>
      <div class="modal-body">
        <h2>${p.name}</h2>
        <p class="modal-desc">${p.desc}</p>
        <div class="modal-meta">
          <span>⭐ ${p.rating}</span>
          <span>🔥 ${p.calories} cal</span>
          <span>🏅 +${p.pts} pts</span>
        </div>
        ${mods.map((g, gi) => `
          <div class="mod-group">
            <h5>${g.group} ${g.type === 'add' ? '(Opcionales)' : g.type === 'remove' ? '(Sin ingredientes)' : '(Elige uno)'}</h5>
            <div class="mod-options">
              ${g.options.map((opt, oi) => `
                <label class="mod-option">
                  <input type="${g.type === 'choice' ? 'radio' : 'checkbox'}"
                    name="mod-${gi}" value="${oi}"
                    onchange="handleModifier(${gi}, ${oi}, ${g.prices[oi]}, '${g.type}', '${opt}')">
                  <span>${opt}${g.prices[oi] > 0 ? ` <em>+$${g.prices[oi].toFixed(2)}</em>` : ''}</span>
                </label>`).join('')}
            </div>
          </div>`).join('')}
        <div class="qty-row">
          <button class="qty-btn" onclick="changeQty(-1)">−</button>
          <span id="modal-qty">1</span>
          <button class="qty-btn" onclick="changeQty(1)">+</button>
        </div>
        <div class="form-group" style="margin-top:16px">
          <label style="font-size:11px;color:var(--text2);font-weight:600;text-transform:uppercase;letter-spacing:.5px;display:block;margin-bottom:6px">Observaciones extras (opcional)</label>
          <textarea id="modal-notes" placeholder="Ej: Sin condimentos, término bien cocido, pan tostado..." 
            style="width:100%;background:var(--surface2);border:1.5px solid var(--border2);border-radius:var(--radius-sm);padding:10px 12px;color:var(--text);font-family:var(--font);font-size:13px;outline:none;resize:vertical;min-height:60px;"></textarea>
        </div>
        <div class="modal-total" style="margin-top:16px">
          <span>Total:</span>
          <span id="modal-total">$${p.price.toFixed(2)}</span>
        </div>
        <button class="btn-primary w-full" onclick="addToCartFromModal()">
          🛒 Agregar al Carrito
        </button>
      </div>
    </div>`;
    modal.classList.add('open');
  } catch (err) {
    console.error('Error abriendo modal del producto:', err);
    toast('No se pudo abrir la personalización del producto', 'error');
  }
}

function closeModal() {
  const modal = $('product-modal');
  if (modal) modal.classList.remove('open');
}

function handleModifier(groupIdx, optIdx, price, type, label) {
  if (!S.selectedModifiers[groupIdx]) S.selectedModifiers[groupIdx] = {};
  if (type === 'choice') {
    S.selectedModifiers[groupIdx] = { [optIdx]: { price, label } };
  } else {
    if (S.selectedModifiers[groupIdx][optIdx]) {
      delete S.selectedModifiers[groupIdx][optIdx];
    } else {
      S.selectedModifiers[groupIdx][optIdx] = { price, label };
    }
  }
  updateModalTotal();
}

function changeQty(delta) {
  S.selectedQty = Math.max(1, Math.min(10, S.selectedQty + delta));
  const el = $('modal-qty');
  if (el) el.textContent = S.selectedQty;
  updateModalTotal();
}

function updateModalTotal() {
  const p = S.selectedProduct;
  if (!p) return;
  let extra = 0;
  Object.values(S.selectedModifiers).forEach(grp =>
    Object.values(grp).forEach(opt => extra += opt.price));
  const total = ((p.price + extra) * S.selectedQty).toFixed(2);
  const el = $('modal-total');
  if (el) el.textContent = `$${total}`;
}

function quickAddToCart(productId) {
  const p = DB.byId('products', productId);
  if (!p) return;

  if (S.groupCartId) {
    addToGroupCart(p, 1, {}, '');
    return;
  }

  const existing = S.cart.find(i => i.productId === productId && !Object.keys(i.modifiers || {}).length);
  if (existing) existing.qty++;
  else S.cart.push({ productId, name: p.name, emoji: p.emoji, price: p.price, qty: 1, modifiers: {} });
  updateCartBadge();
  toast(`${p.emoji} ${p.name} agregado`, 'success');
}

function addToCartFromModal() {
  const p = S.selectedProduct;
  if (!p) return;
  let modifierPrice = 0;
  const modifierLabels = [];
  Object.values(S.selectedModifiers).forEach(grp =>
    Object.values(grp).forEach(opt => {
      modifierPrice += opt.price;
      modifierLabels.push(opt.label);
    }));

  const notes = $('modal-notes')?.value?.trim() || '';
  if (notes) {
    modifierLabels.push(`Nota: "${notes}"`);
  }

  const finalPrice = p.price + modifierPrice;
  const modifierText = modifierLabels.join(', ');

  if (S.groupCartId) {
    addToGroupCart(p, S.selectedQty, S.selectedModifiers, modifierText, finalPrice);
    closeModal();
    return;
  }

  const item = {
    productId: p.id, name: p.name, emoji: p.emoji,
    price: finalPrice, qty: S.selectedQty,
    modifiers: S.selectedModifiers,
    notes: notes,
    modifierText: modifierText,
  };
  S.cart.push(item);
  updateCartBadge();
  closeModal();
  toast(`${p.emoji} ${p.name} × ${S.selectedQty} agregado al carrito`, 'success');

  if (typeof updateFloatingCart === 'function') updateFloatingCart();
  if (typeof showUpsell === 'function') setTimeout(() => showUpsell(p), 700);
}

// ── CART ──────────────────────────────────────────
function updateCartBadge() {
  const total = S.cart.reduce((a, i) => a + i.qty, 0);
  $$('.cart-badge').forEach(b => {
    b.textContent = total;
    b.style.display = total > 0 ? 'flex' : 'none';
  });
}

// ── REST OF THE FILE ──
function renderCart() {
  const el = $('cart-items');
  const emptyEl = $('cart-empty');
  const footerEl = $('cart-footer');

  if (!el) return;

  if (typeof updateGroupCartUI === 'function') updateGroupCartUI();

  if (!S.cart.length) {
    el.innerHTML = '';
    if (emptyEl) emptyEl.style.display = 'flex';
    if (footerEl) footerEl.style.display = 'none';
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';
  if (footerEl) footerEl.style.display = 'block';

  el.innerHTML = S.cart.map((item, idx) => `
  <div class="cart-item">
    <div class="cart-emoji">${item.emoji}</div>
    <div class="cart-item-info">
      <h4>${item.name}</h4>
      ${item.modifierText ? `<p class="modifier-text">${item.modifierText}</p>` : ''}
      ${item.addedBy ? `<p class="modifier-text" style="color: var(--info); font-weight: 600; font-size: 11px;">👤 Agregado por: ${item.addedBy}</p>` : ''}
      <div class="cart-item-meta">
        <div class="qty-controls">
          <button onclick="cartQty(${idx}, -1)">−</button>
          <span>${item.qty}</span>
          <button onclick="cartQty(${idx}, 1)">+</button>
        </div>
        <span class="item-total">$${(item.price * item.qty).toFixed(2)}</span>
      </div>
    </div>
    <button class="cart-remove" onclick="removeFromCart(${idx})">🗑️</button>
  </div>`).join('');

  renderCartTotals();

  if (typeof updateCalorieBar === 'function') updateCalorieBar();
  if (typeof updateFloatingCart === 'function') updateFloatingCart();
  if (typeof renderCartUpsell === 'function') renderCartUpsell();
}

function renderCartTotals() {
  const user = Auth.current();
  const subtotal = S.cart.reduce((a, i) => a + i.price * i.qty, 0);
  const userTier = user ? getUserTierDetails(user.id) : null;
  const isFreeDelivery = (userTier ? userTier.freeDelivery : false) || S.freeDeliveryReward;
  const deliveryFee = S.orderType === 'delivery' ? (isFreeDelivery ? 0 : (S.deliveryFee || DB.setting('deliveryFee') || 2.50)) : 0;
  
  let discount = 0;
  let couponDiscount = 0;
  if (S.appliedCoupon) {
    couponDiscount = subtotal * (S.appliedCoupon.discountPct / 100);
    discount += couponDiscount;
  }

  // Loyalty points redemption
  let ptsDiscount = 0;
  if (S.useLoyaltyPts && user) {
    const rate = DB.setting('ptsRedemptionRate') || 100;
    ptsDiscount = Math.min(Math.floor((user.points || 0) / rate), Math.max(0, subtotal - couponDiscount));
    discount += ptsDiscount;
  }

  const total = Math.max(0, subtotal + deliveryFee - discount);

  const html = `
    <div class="totals-row"><span>Subtotal</span><span>$${subtotal.toFixed(2)}</span></div>
    ${S.orderType === 'delivery' ? `<div class="totals-row"><span>🛵 Delivery</span><span>${isFreeDelivery ? '<span style="color:#38ef7d;font-weight:700">GRATIS 🎉</span>' : '$' + deliveryFee.toFixed(2)}</span></div>` : ''}
    ${couponDiscount > 0 ? `<div class="totals-row discount"><span>🏷️ Cupón (-${S.appliedCoupon.discountPct}%)</span><span>-$${couponDiscount.toFixed(2)}</span></div>` : ''}
    ${ptsDiscount > 0 ? `<div class="totals-row discount"><span>⭐ Puntos Canjeados</span><span>-$${ptsDiscount.toFixed(2)}</span></div>` : ''}
    <div class="totals-row total-row"><span><strong>Total</strong></span><span><strong>$${total.toFixed(2)}</strong></span></div>
    ${user ? `
    <div class="loyalty-toggle">
      <label>
        <input type="checkbox" ${S.useLoyaltyPts ? 'checked' : ''} onchange="toggleLoyaltyPts(this.checked)">
        Usar ${user.points || 0} puntos (-$${Math.floor((user.points||0)/100).toFixed(2)})
      </label>
    </div>` : ''}`;

  const el = $('cart-totals');
  if (el) el.innerHTML = html;

  const orderTypeEl = $('order-type-display');
  if (orderTypeEl) {
    orderTypeEl.innerHTML = `
      <button class="ot-btn${S.orderType==='delivery'?' active':''}" onclick="setOrderType('delivery')">🛵 Delivery</button>
      <button class="ot-btn${S.orderType==='pickup'?' active':''}" onclick="setOrderType('pickup')">🏪 Pick-up</button>
      <button class="ot-btn${S.orderType==='dinein'?' active':''}" onclick="setOrderType('dinein')">🍽️ En Local</button>`;
  }

  const addrEl = $('delivery-address-display');
  if (addrEl) {
    if (S.orderType === 'delivery') {
      addrEl.style.display = 'block';
      addrEl.innerHTML = S.deliveryAddress
        ? `<div class="addr-set" onclick="openDeliveryMap()">📍 ${S.deliveryAddress} <span>✏️</span></div>`
        : `<div class="addr-needed" onclick="openDeliveryMap()">📍 Agrega tu dirección de entrega</div>`;
    } else if (S.orderType === 'dinein') {
      addrEl.style.display = 'block';
      const currentTable = S.dineInTable || '';
      addrEl.innerHTML = `
        <div style="background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:12px; display:flex; align-items:center; justify-content:space-between; gap:10px; margin-top:8px;">
          <span style="font-weight:700; color:#fff; font-size:13px;">🍽️ Número de Mesa:</span>
          <select id="dinein-table-select" onchange="setDineInTable(this.value)" style="background:var(--bg2); border:1px solid var(--border); color:#fff; border-radius:8px; padding:6px 12px; outline:none; font-family:inherit; font-weight:700; cursor:pointer;">
            <option value="" disabled ${!currentTable ? 'selected' : ''}>Selecciona...</option>
            ${Array.from({length: 25}, (_, i) => i + 1).map(t => `<option value="${t}" ${currentTable == t ? 'selected' : ''}>Mesa ${t}</option>`).join('')}
          </select>
        </div>
      `;
    } else {
      addrEl.style.display = 'none';
    }
  }
}

function cartQty(idx, delta) {
  if (S.groupCartId) {
    const group = DB.byId('group_carts', S.groupCartId);
    if (group) {
      const items = group.items || [];
      if (items[idx]) {
        items[idx].qty = Math.max(1, items[idx].qty + delta);
        DB.update('group_carts', S.groupCartId, { items });
        S.cart = items;
      }
    }
  } else {
    S.cart[idx].qty = Math.max(1, S.cart[idx].qty + delta);
  }
  renderCart();
  updateCartBadge();
}

function removeFromCart(idx) {
  if (S.groupCartId) {
    const group = DB.byId('group_carts', S.groupCartId);
    if (group) {
      const items = group.items || [];
      items.splice(idx, 1);
      DB.update('group_carts', S.groupCartId, { items });
      S.cart = items;
    }
  } else {
    S.cart.splice(idx, 1);
  }
  renderCart();
  updateCartBadge();
}

function setOrderType(type) {
  S.orderType = type;
  renderCartTotals();
}

function toggleLoyaltyPts(checked) {
  S.useLoyaltyPts = checked;
  renderCartTotals();
}

// ── DELIVERY MAP ──────────────────────────────────
function openDeliveryMap() {
  const modal = $('map-modal');
  if (!modal) return;
  modal.classList.add('open');
  setTimeout(() => {
    Maps.initDeliveryMap('delivery-map', (ll, addr) => {
      S.deliveryLL = ll;
      S.deliveryAddress = addr;
      S.deliveryFee = Maps.deliveryFeeForDistance(
        Maps.distance(Maps.RESTAURANT, ll));
      S.eta = Maps.etaMinutes(Maps.distance(Maps.RESTAURANT, ll));
      const el = $('map-address-display');
      if (el) el.textContent = addr;
    });
    // Address search
    const searchInput = $('map-search-input');
    const searchResults = $('map-search-results');
    if (searchInput && searchResults) {
      searchInput.addEventListener('input', async () => {
        const results = await Maps.searchAddress(searchInput.value);
        searchResults.innerHTML = results.map(r =>
          `<div class="search-result" onclick="selectMapAddress(${r.lat}, ${r.lng}, '${r.label.replace(/'/g,"\\'")}')">
            📍 ${r.label}</div>`).join('');
        searchResults.style.display = results.length ? 'block' : 'none';
      });
    }
  }, 200);
}

function selectMapAddress(lat, lng, label) {
  Maps.setDeliveryPin([lat, lng]);
  S.deliveryLL = [lat, lng];
  S.deliveryAddress = label;
  const el = $('map-address-display');
  if (el) el.textContent = label;
  const results = $('map-search-results');
  if (results) results.style.display = 'none';
  const input = $('map-search-input');
  if (input) input.value = label;
}

function confirmDeliveryAddress() {
  if (!S.deliveryAddress) { toast('Selecciona una dirección', 'warning'); return; }
  $('map-modal').classList.remove('open');
  renderCartTotals();
  toast('Dirección confirmada', 'success');
}

// ── CHECKOUT / PAYMENT ────────────────────────────
function proceedToCheckout() {
  const user = Auth.current();
  if (!user) {
    toast('Inicia sesión para continuar', 'warning');
    showScreen('screen-auth');
    return;
  }
  if (!S.cart.length) { toast('Tu carrito está vacío', 'warning'); return; }
  if (S.orderType === 'delivery' && !S.deliveryAddress) {
    toast('Agrega tu dirección de entrega', 'warning');
    openDeliveryMap();
    return;
  }
  showPaymentModal();
}

function showPaymentModal() {
  const modal = $('payment-modal');
  if (!modal) return;
  const biz = Payments.getBizInfo();
  const subtotal = S.cart.reduce((a, i) => a + i.price * i.qty, 0);
  const deliveryFee = S.orderType === 'delivery' ? (S.deliveryFee || DB.setting('deliveryFee') || 2.50) : 0;
  const discount = S.promoDiscount || 0;
  const total = Math.max(0, subtotal + deliveryFee - discount);

  modal.innerHTML = `
  <div class="modal-backdrop" onclick="closePaymentModal()"></div>
  <div class="payment-sheet">
    <div class="modal-handle"></div>
    <h3>💳 Método de Pago</h3>
    <div class="payment-total">Total a pagar: <strong>$${total.toFixed(2)}</strong></div>
    
    <div class="payment-tabs">
      <button class="pay-tab active" onclick="switchPayTab(this,'pago_movil')">📱 Pago Móvil</button>
      <button class="pay-tab" onclick="switchPayTab(this,'transferencia')">🏦 Transferencia</button>
      <button class="pay-tab" onclick="switchPayTab(this,'efectivo')">💵 Efectivo</button>
    </div>

    <!-- PAGO MÓVIL -->
    <div id="tab-pago_movil" class="pay-content active">
      <div class="biz-info-box">
        <p>📤 <strong>Realiza el pago a:</strong></p>
        <div class="biz-detail"><span>Banco</span><strong>${biz.pagoMovilBank}</strong></div>
        <div class="biz-detail"><span>Teléfono</span><strong>${biz.pagoMovilPhone}</strong></div>
        <div class="biz-detail"><span>Titular</span><strong>${biz.pagoMovilHolder}</strong></div>
        <div class="biz-detail"><span>Cédula/RIF</span><strong>${biz.pagoMovilId}</strong></div>
        <div class="biz-detail"><span>Monto</span><strong>$${total.toFixed(2)}</strong></div>
      </div>
      <div class="pay-form">
        <label>Tu banco emisor</label>
        <select id="pm-bank">${Payments.bankOptionsHTML('Selecciona tu banco')}</select>
        <label>Tu teléfono (ej: 04241234567)</label>
        <input id="pm-phone" type="tel" placeholder="0424-1234567" maxlength="12">
        <label>Número de referencia</label>
        <input id="pm-ref" type="text" placeholder="Ingresa los dígitos de la referencia">
      </div>
    </div>

    <!-- TRANSFERENCIA -->
    <div id="tab-transferencia" class="pay-content">
      <div class="biz-info-box">
        <p>📤 <strong>Realiza la transferencia a:</strong></p>
        <div class="biz-detail"><span>Banco</span><strong>${biz.transferBank}</strong></div>
        <div class="biz-detail"><span>Cuenta</span><strong>${biz.transferAccount}</strong></div>
        <div class="biz-detail"><span>Titular</span><strong>${biz.transferName}</strong></div>
        <div class="biz-detail"><span>RIF</span><strong>${biz.transferRIF}</strong></div>
        <div class="biz-detail"><span>Monto</span><strong>$${total.toFixed(2)}</strong></div>
      </div>
      <div class="pay-form">
        <label>Tu banco emisor</label>
        <select id="tr-bank">${Payments.bankOptionsHTML('Selecciona tu banco')}</select>
        <label>Número de comprobante/referencia</label>
        <input id="tr-ref" type="text" placeholder="Número de comprobante">
      </div>
    </div>

    <!-- EFECTIVO -->
    <div id="tab-efectivo" class="pay-content">
      <div class="efectivo-info">
        <p>💵 Paga al recibir tu pedido o en el local.</p>
        <p>Indica con qué billete pagarás para preparar el vuelto:</p>
      </div>
      <div class="denomination-grid">
        ${Payments.getDenominations().map(d =>
          `<button class="denom-btn" onclick="selectDenom(this,'${d}')">${d}</button>`
        ).join('')}
      </div>
      <p id="denom-selected" class="denom-note"></p>
    </div>

    <!-- HORA DE ENTREGA (SCHEDULED) -->
    <div class="scheduled-time-section" style="margin-top: 16px; margin-bottom: 16px; background: var(--bg2); border: 1px solid var(--border); border-radius: 12px; padding: 12px; text-align: left;">
      <h4 style="font-size: 13px; font-weight: 700; color: #fff; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">🕒 Programar Entrega</h4>
      <div style="display: flex; gap: 8px; margin-bottom: 10px;">
        <button id="sched-asap" class="pay-tab active" onclick="switchSchedType('asap')" style="flex: 1; padding: 8px 0; font-size: 12px; border-radius: 8px; cursor: pointer;">ASAP (Inmediato)</button>
        <button id="sched-later" class="pay-tab" onclick="switchSchedType('later')" style="flex: 1; padding: 8px 0; font-size: 12px; border-radius: 8px; cursor: pointer;">Programar</button>
      </div>
      <div id="sched-select-wrap" style="display: none;">
        <label style="font-size: 11px; color: var(--text2); display: block; margin-bottom: 4px;">Selecciona el horario:</label>
        <select id="sched-time" onchange="S.scheduledTime = this.value" style="width: 100%; background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 8px 12px; color: #fff; font-size: 13px; font-family: var(--font); outline: none;">
          ${(typeof getScheduledTimeSlots === 'function' ? getScheduledTimeSlots() : []).map(slot => `<option value="${slot}">${slot}</option>`).join('') || '<option value="">No hay horarios disponibles hoy</option>'}
        </select>
      </div>
    </div>

    <button class="btn-primary w-full" onclick="submitPayment(${total.toFixed(2)})">
      ✅ Confirmar Pedido
    </button>
  </div>`;

  modal.classList.add('open');
}

function closePaymentModal() {
  const modal = $('payment-modal');
  if (modal) modal.classList.remove('open');
}

function switchPayTab(btn, tab) {
  $$('.pay-tab').forEach(b => b.classList.remove('active'));
  $$('.pay-content').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
  const content = $(`tab-${tab}`);
  if (content) content.classList.add('active');
  S._payMethod = tab;
}

function selectDenom(btn, val) {
  $$('.denom-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  S._denomination = val;
  const el = $('denom-selected');
  if (el) el.textContent = `Pagarás con ${val}`;
}

function setDineInTable(val) {
  S.dineInTable = parseInt(val);
}

async function submitPayment(total) {
  if (S.orderType === 'dinein' && !S.dineInTable) {
    toast('Selecciona tu número de mesa para continuar 🍽️', 'warning');
    return;
  }
  const method = S._payMethod || 'pago_movil';

  // Interceptar si no hay conexión a internet
  if (!navigator.onLine) {
    if (typeof queueOfflineOrder === 'function') {
      queueOfflineOrder(total, method);
    } else {
      toast('Sin conexión a internet. No se pudo procesar el pedido.', 'error');
    }
    return;
  }

  let paymentResult;
  try {
    if (method === 'pago_movil') {
      paymentResult = Payments.process('pago_movil', {
        bank: $('pm-bank')?.value,
        phone: $('pm-phone')?.value,
        reference: $('pm-ref')?.value,
      });
    } else if (method === 'transferencia') {
      paymentResult = Payments.process('transferencia', {
        bank: $('tr-bank')?.value,
        reference: $('tr-ref')?.value,
      });
    } else {
      paymentResult = Payments.process('efectivo', { denomination: S._denomination });
    }
  } catch (e) {
    toast(e.message, 'error');
    return;
  }

  const user = Auth.current();
  const orderId = DB.nextOrderId();
  const subtotal = S.cart.reduce((a, i) => a + i.price * i.qty, 0);
  const deliveryFee = S.orderType === 'delivery' ? (S.deliveryFee || 2.50) : 0;
  const couponDiscount = S.appliedCoupon ? subtotal * (S.appliedCoupon.discountPct / 100) : 0;
  const discount = (S.promoDiscount || 0) + couponDiscount;
  
  const userTier = getUserTierDetails(user.id);
  let loyaltyEarned = Math.floor(total * (DB.setting('loyaltyPtsPerDollar') || 10) * userTier.multiplier);
  if (S._doublePoints) {
    loyaltyEarned *= 2;
  }

  const order = DB.insert('orders', {
    id: orderId,
    userId: user.id,
    userName: user.name,
    userPhone: user.phone,
    items: S.cart.map(i => ({
      productId: i.productId, name: i.name, emoji: i.emoji,
      qty: i.qty, price: i.price, subtotal: i.price * i.qty,
      addedBy: i.addedBy || null
    })),
    subtotal, deliveryFee, discount, total: parseFloat(total),
    orderType: S.orderType,
    deliveryAddress: S.orderType === 'delivery'
      ? { address: S.deliveryAddress, lat: S.deliveryLL?.[0], lng: S.deliveryLL?.[1] }
      : null,
    dineInTable: S.orderType === 'dinein' ? S.dineInTable : null,
    paymentMethod: paymentResult.method,
    paymentStatus: paymentResult.status,
    paymentData: paymentResult.data,
    status: 'pending',
    loyaltyPointsEarned: loyaltyEarned,
    scheduledTime: S._schedType === 'later' ? (S.scheduledTime || document.getElementById('sched-time')?.value || null) : null,
  });

  // Update product sold counts
  S.cart.forEach(item => {
    const p = DB.byId('products', item.productId);
    if (p) {
      const soldToday = (p.soldToday || 0) + item.qty;
      const available = p.stock <= 0 || soldToday < p.stock;
      DB.update('products', item.productId, { soldToday, available });
    }
  });

  // Add loyalty points (only if payment is approved or cash)
  if (paymentResult.status === 'approved' || paymentResult.method === 'efectivo') {
    Auth.addPoints(user.id, loyaltyEarned, `Pedido #${orderId} (${userTier.tier} ${userTier.multiplier}x)`);
  }

  // If there's a group cart active, clear it
  if (S.groupCartId) {
    DB.remove('group_carts', S.groupCartId);
    const url = new URL(window.location.href);
    url.searchParams.delete('groupCart');
    window.history.replaceState({}, '', url);
    S.groupCartId = null;
  }

  S.pendingOrder = order;
  S.cart = [];
  S.promoDiscount = 0;
  S.useLoyaltyPts = false;
  S._doublePoints = false;
  S.freeDeliveryReward = false;
  S.appliedCoupon = null;
  updateCartBadge();

  closePaymentModal();
  showOrderConfirmation(order);

  if (typeof showActiveOrderBar === 'function') {
    setTimeout(() => showActiveOrderBar(order.id), 4000);
  }
  if (typeof openRatingModal === 'function') {
    setTimeout(() => { if (!IMP.ratingShown) openRatingModal(order); }, 35000);
  }
}

// ── ORDER CONFIRMATION ────────────────────────────
function showOrderConfirmation(order) {
  const modal = $('confirm-modal');
  if (!modal) return;

  const methodIcon = { pago_movil: '📱', transferencia: '🏦', efectivo: '💵' };
  const methodName = { pago_movil: 'Pago Móvil', transferencia: 'Transferencia', efectivo: 'Efectivo' };

  modal.innerHTML = `
  <div class="confirm-sheet">
    <div class="confirm-icon">✅</div>
    <h2>¡Pedido Confirmado!</h2>
    <p class="confirm-id">#${order.id}</p>
    <div class="confirm-details">
      <div class="confirm-row"><span>Total</span><strong>$${order.total.toFixed(2)}</strong></div>
      <div class="confirm-row"><span>Tipo</span><strong>${order.orderType === 'delivery' ? '🛵 Delivery' : '🏪 Pick-up'}</strong></div>
      <div class="confirm-row"><span>Pago</span><strong>${methodIcon[order.paymentMethod]} ${methodName[order.paymentMethod]}</strong></div>
      <div class="confirm-row"><span>Estado</span>
        <strong class="${order.paymentStatus === 'approved' ? 'status-approved' : 'status-pending'}">
          ${order.paymentStatus === 'approved' ? '✅ Aprobado' : '⏳ Pendiente verificación'}
        </strong>
      </div>
      ${order.orderType === 'delivery' ? `<div class="confirm-row"><span>ETA</span><strong>~${S.eta || 25} min</strong></div>` : ''}
      <div class="confirm-row"><span>Puntos ganados</span><strong>+${order.loyaltyPointsEarned} pts</strong></div>
    </div>
    ${order.paymentStatus === 'pending' ? `
    <div class="pending-notice">
      <p>⏳ Tu pago está siendo verificado. Te notificaremos cuando sea aprobado.</p>
    </div>` : ''}
    <div class="confirm-actions">
      ${order.orderType === 'delivery' ? `<button class="btn-secondary" onclick="openTrackingMap('${order.id}')">🗺️ Rastrear Pedido</button>` : ''}
      <button class="btn-outline" onclick="Payments.printReceipt(DB.byId('orders','${order.id}'))">🧾 Ver Recibo</button>
      <button class="btn-primary" onclick="closeConfirmModal()">Seguir Comprando</button>
    </div>
  </div>`;

  modal.classList.add('open');
}

function closeConfirmModal() {
  const modal = $('confirm-modal');
  if (modal) modal.classList.remove('open');
  showScreen('screen-home');
  renderProducts();
  renderFeatured();
}

function openTrackingMap(orderId) {
  const order = DB.byId('orders', orderId);
  const modal = $('tracking-modal');
  if (!modal || !order) return;

  const driverLL = (order.driverLat && order.driverLng) ? [order.driverLat, order.driverLng] : null;
  const showMap = order.status === 'on_way' && driverLL;

  modal.innerHTML = `
  <div class="modal-backdrop" onclick="closeTrackingModal()"></div>
  <div class="tracking-sheet" style="padding-bottom: 24px;">
    <button class="modal-close" onclick="closeTrackingModal()">✕</button>
    <h3>🛵 Rastreando #${order.id}</h3>
    
    ${showMap 
      ? `<div id="tracking-map" style="height:260px;border-radius:16px;overflow:hidden;margin:12px 0"></div>`
      : `<div style="background:var(--surface2); border:1px dashed var(--border2); border-radius:16px; padding:24px 16px; text-align:center; margin:12px 0; font-size:12px; color:var(--text2); line-height:1.4;">
          <span style="font-size:24px; display:block; margin-bottom:8px;">📍</span>
          <strong>Tu repartidor va en camino a tu dirección.</strong><br>
          <span style="font-size:10px; color:var(--text3);">(El mapa en vivo no se activa porque el repartidor no comparte GPS)</span>
         </div>`
    }
    
    <div class="tracking-status">
      <div class="track-step done">✅ Pedido recibido</div>
      <div class="track-step${order.status !== 'pending' ? ' done' : ' active'}">🍳 En preparación</div>
      <div class="track-step${order.status === 'on_way' || order.status === 'delivered' ? ' done' : ''}">🛵 En camino</div>
      <div class="track-step${order.status === 'delivered' ? ' done' : ''}">🏠 Entregado</div>
    </div>
    <p style="text-align:center;color:#aaa;font-size:12px;margin-top:8px;margin-bottom:12px;">
      ETA estimado: ~${order.status === 'pending' ? '25' : order.status === 'preparing' ? '20' : order.status === 'on_way' ? '10' : '0'} minutos
    </p>

    <!-- CHAT CON EL REPARTIDOR -->
    <div style="border-top: 1px solid var(--border); padding-top: 12px; text-align: left;">
      <h4 style="font-size: 13px; font-weight: 700; color: #fff; margin-bottom: 6px;">💬 Chat con el Repartidor</h4>
      <div id="driver-chat-messages" style="height: 100px; overflow-y: auto; background: var(--bg2); border: 1px solid var(--border); border-radius: 10px; padding: 10px; display: flex; flex-direction: column; gap: 8px; font-size: 12px;">
        <!-- Messages -->
      </div>
      <div style="display: flex; gap: 8px; margin-top: 8px;">
        <input id="driver-chat-input" type="text" placeholder="Escribe al repartidor..." onkeydown="if(event.key==='Enter') sendDriverChatMessage('${order.id}')" style="flex: 1; background: var(--bg2); border: 1px solid var(--border); border-radius: 8px; padding: 8px 12px; color: #fff; font-size: 12px; font-family: var(--font); outline: none;" />
        <button onclick="sendDriverChatMessage('${order.id}')" style="background: var(--primary); border: none; border-radius: 8px; padding: 0 14px; color: #fff; font-size: 12px; font-weight: 700; cursor: pointer;">Enviar</button>
      </div>
    </div>
  </div>`;
  modal.classList.add('open');

  const destLL = order.deliveryAddress
    ? [order.deliveryAddress.lat, order.deliveryAddress.lng]
    : Maps.CENTER;
  setTimeout(() => {
    if (showMap) {
      Maps.initTrackingMap('tracking-map', destLL, order.status, driverLL);
    }
    if (typeof renderDriverChat === 'function') renderDriverChat(orderId);
  }, 200);
}

function closeTrackingModal() {
  $('tracking-modal')?.classList.remove('open');
}

// ── ORDERS HISTORY ────────────────────────────────
function renderOrders() {
  const user = Auth.current();
  const el = $('orders-list');
  if (!el) return;

  if (!user) {
    el.innerHTML = `<div class="empty-state">
      <p>Inicia sesión para ver tus pedidos</p>
      <button class="btn-primary" onclick="showScreen('screen-auth')">Iniciar Sesión</button>
    </div>`;
    return;
  }

  const orders = DB.find('orders', o => o.userId === user.id)
    .sort((a, b) => b.createdAt - a.createdAt);

  if (!orders.length) {
    el.innerHTML = `<div class="empty-state">
      <p>¡Aún no tienes pedidos! Haz tu primer pedido ahora.</p>
      <button class="btn-primary" onclick="showScreen('screen-home')">Ver Menú</button>
    </div>`;
    return;
  }

  const statusLabels = {
    pending: '⏳ Pendiente', preparing: '🍳 Preparando',
    on_way: '🛵 En camino', delivered: '✅ Entregado', cancelled: '❌ Cancelado',
  };
  const statusColors = {
    pending: '#FFB347', preparing: '#4fc3f7',
    on_way: '#FF416C', delivered: '#38ef7d', cancelled: '#ef5350',
  };

  el.innerHTML = orders.map(o => `
  <div class="order-card">
    <div class="order-header">
      <span class="order-id">#${o.id}</span>
      <span class="order-status" style="color:${statusColors[o.status] || '#aaa'}">${statusLabels[o.status] || o.status}</span>
    </div>
    <div class="order-items">${(o.items || []).map(i => `${i.qty}x ${i.name}`).join(' · ')}</div>
    <div class="order-footer">
      <span class="order-total">$${o.total.toFixed(2)}</span>
      <span class="order-date">${new Date(o.createdAt).toLocaleDateString('es-VE')}</span>
      ${o.paymentStatus === 'pending' ? '<span class="pay-pending-badge">⏳ Verificando pago</span>' : ''}
    </div>
    <div class="occ-actions" style="display:flex; gap:8px; margin-top:10px; flex-wrap:wrap;">
      ${o.orderType === 'delivery' && o.status === 'on_way'
        ? `<button class="btn-secondary" onclick="openTrackingMap('${o.id}')" style="flex:1; margin:0; border-radius:10px; font-size:12px; font-weight:700;">🗺️ Rastrear</button>` : ''}
      ${o.status !== 'cancelled'
        ? `<button onclick="printOrderReceipt('${o.id}')" style="flex:1; margin:0; border-radius:10px; padding:8px 12px; font-size:12px; font-weight:700; background:var(--surface); border:1px solid var(--border); color:#fff; cursor:pointer;">📄 Recibo</button>` : ''}
      <button onclick="reorder('${o.id}')" style="flex:1; margin:0; border-radius:10px; padding:8px 12px; font-size:12px; font-weight:700; background:var(--surface); border:1px solid var(--border); color:#fff; cursor:pointer;">🔁 Repetir</button>
    </div>
  </div>`).join('');
}

function reorder(orderId) {
  const order = DB.byId('orders', orderId);
  if (!order) return;
  
  // Clear the existing cart before repeating a past order
  S.cart = [];
  
  order.items.forEach(item => {
    const p = DB.byId('products', item.productId);
    if (!p) return;
    const soldOut = !p.available || (p.stock > 0 && p.soldToday >= p.stock);
    if (!soldOut) {
      S.cart.push({
        productId: item.productId,
        name: item.name,
        emoji: item.emoji || p.emoji || '🍔',
        price: item.price,
        qty: item.qty,
        modifierText: item.modifierText || '',
        modifiers: item.modifiers || {}
      });
    }
  });
  updateCartBadge();
  showScreen('screen-cart');
  renderCart();
  toast('Pedido repetido. ¡Revisa tu carrito!', 'success');
}

// ── LOYALTY ───────────────────────────────────────
function renderLoyalty() {
  const user = Auth.current();
  const el = $('loyalty-content');
  if (!el) return;
  if (!user) {
    el.innerHTML = `<div class="empty-state"><p>Inicia sesión para ver tus puntos</p>
      <button class="btn-primary" onclick="showScreen('screen-auth')">Iniciar Sesión</button></div>`;
    return;
  }
  const ptsToNext = { Bronce: 800, Plata: 2000, Oro: 5000, Diamante: Infinity };
  const tierColors = { Bronce: '#cd7f32', Plata: '#c0c0c0', Oro: '#FFD700', Diamante: '#b9f2ff', Admin: '#FF416C' };
  const nextTierPts = ptsToNext[user.tier] || 800;
  const progress = Math.min(100, ((user.points || 0) / nextTierPts) * 100);

  el.innerHTML = `
  <div class="loyalty-hero">
    <div class="tier-badge" style="background:${tierColors[user.tier] || '#cd7f32'}">
      ${user.tier}
    </div>
    <div class="points-display">
      <span class="points-number">${(user.points || 0).toLocaleString()}</span>
      <span class="points-label">puntos</span>
    </div>
    <div class="points-bar-wrap">
      <div class="points-bar" style="width:${progress}%"></div>
    </div>
    <p class="pts-to-next">${nextTierPts === Infinity ? '¡Nivel máximo alcanzado!' : `${nextTierPts - (user.points||0)} pts para el siguiente nivel`}</p>
  </div>
  <h3 style="margin:20px 16px 8px">🎁 Canjear Recompensas</h3>
  <div class="rewards-grid">
    ${REWARDS.map(r => `
    <div class="reward-card${(user.points||0) >= r.ptsReq ? '' : ' reward-locked'}">
      <span class="reward-icon">${r.icon}</span>
      <h4>${r.name}</h4>
      <p>${r.desc}</p>
      <div class="reward-cost">${r.ptsReq} pts</div>
      ${(user.points||0) >= r.ptsReq
        ? `<button class="btn-primary-sm" onclick="redeemReward('${r.id}')">Canjear</button>`
        : `<div class="reward-lock">🔒 Necesitas ${r.ptsReq - (user.points||0)} pts más</div>`}
    </div>`).join('')}
  </div>
  <h3 style="margin:20px 16px 8px">📜 Historial</h3>
  <div class="loyalty-history">
    ${DB.find('loyalty', h => h.userId === user.id)
      .sort((a, b) => b.createdAt - a.createdAt).slice(0, 20)
      .map(h => `<div class="history-item">
        <span class="history-icon">${h.icon}</span>
        <div class="history-info">
          <span>${h.desc}</span>
          <span class="history-date">${h.date || new Date(h.createdAt).toLocaleDateString('es-VE')}</span>
        </div>
        <span class="history-pts ${h.type === 'earn' ? 'earn' : 'spend'}">${h.type === 'earn' ? '+' : ''}${h.pts}</span>
      </div>`).join('') || '<p style="text-align:center;color:#aaa">Sin movimientos aún</p>'}
  </div>`;
}

function redeemReward(rewardId) {
  const user = Auth.current();
  const reward = REWARDS.find(r => r.id === rewardId);
  if (!user || !reward) return;
  if ((user.points || 0) < reward.ptsReq) {
    toast('No tienes suficientes puntos', 'warning'); return;
  }
  if (!confirm(`¿Canjear "${reward.name}" por ${reward.ptsReq} puntos?`)) return;
  
  Auth.spendPoints(user.id, reward.ptsReq, `Canje: ${reward.name}`);
  
  if (reward.type === 'free_product') {
    // Add reward product to cart at $0
    S.cart.push({
      productId: reward.id,
      name: reward.name + ' (Canje)',
      emoji: reward.icon,
      price: 0,
      qty: 1,
      modifiers: {},
      isReward: true
    });
    updateCartBadge();
    updateFloatingCart();
    toast(`🎁 ¡${reward.name} añadido a tu carrito!`, 'success');
  } else if (reward.type === 'discount_pct') {
    // Apply 15% discount coupon
    S.appliedCoupon = { code: 'CANJE15%', discountPct: 15 };
    toast(`🏷️ ¡Cupón de 15% de descuento aplicado!`, 'success');
  } else if (reward.type === 'free_delivery') {
    // Flag free delivery reward
    S.freeDeliveryReward = true;
    toast(`🛵 ¡Envío Gratis aplicado para este pedido!`, 'success');
  }

  renderLoyalty();
  renderProfile();
  if (typeof renderCart === 'function') renderCart();
}

function getUserTierDetails(userId) {
  if (userId === 'admin-001') {
    return { tier: 'Admin', multiplier: 1.0, totalSpent: 0, nextTier: 'Ninguno', progress: 100, freeDelivery: false };
  }
  const orders = DB.find('orders', o => o.userId === userId && o.status === 'delivered');
  const totalSpent = orders.reduce((sum, o) => sum + o.total, 0);
  
  let tier = 'Bronce';
  let multiplier = 1.0;
  let nextTier = 'Plata';
  let progress = Math.min(100, (totalSpent / 50) * 100);
  let freeDelivery = false;

  if (totalSpent >= 150) {
    tier = 'Oro';
    multiplier = 1.25;
    nextTier = 'Máximo';
    progress = 100;
    freeDelivery = true;
  } else if (totalSpent >= 50) {
    tier = 'Plata';
    multiplier = 1.1;
    nextTier = 'Oro';
    progress = Math.min(100, ((totalSpent - 50) / 100) * 100);
  }

  // Update DB user tier for consistency
  const u = DB.byId('users', userId);
  if (u && u.tier !== tier) {
    DB.update('users', userId, { tier });
  }

  return { tier, multiplier, totalSpent, nextTier, progress, freeDelivery };
}

// ── PROFILE ───────────────────────────────────────
function renderProfile() {
  const user = Auth.current();
  const el = $('profile-content');
  if (!el) return;

  if (!user) {
    el.innerHTML = `<div class="empty-state">
      <div style="font-size:64px;margin-bottom:16px">👤</div>
      <h3>¡Hola! Inicia sesión para disfrutar todos los beneficios</h3>
      <button class="btn-primary" onclick="showScreen('screen-auth')">Iniciar Sesión</button>
      <button class="btn-outline" onclick="showRegister()">Crear Cuenta</button>
    </div>`;
    return;
  }

  const tierDetails = getUserTierDetails(user.id);
  const tierColors = { Bronce:'#cd7f32', Plata:'#c0c0c0', Oro:'#FFD700', Diamante:'#b9f2ff', Admin:'#FF416C' };
  el.innerHTML = `
  <div class="profile-hero">
    <div class="profile-avatar" style="${user.avatar ? `background-image:url(${user.avatar});background-size:cover` : ''}">
      ${user.avatar ? '' : (user.name[0] || '?').toUpperCase()}
    </div>
    <h2>${user.name}</h2>
    <p>${user.email}</p>
    <span class="tier-pill" style="background:${tierColors[tierDetails.tier]||'#cd7f32'}">${tierDetails.tier}</span>
    <p class="profile-pts">${(user.points || 0).toLocaleString()} puntos</p>

    <!-- Rango Progress Bar Card -->
    <div style="background:var(--bg2); width:100%; border-radius:12px; padding:12px; margin-top:14px; text-align:left; border:1px solid var(--border);">
      <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:700; color:#fff; margin-bottom:6px;">
        <span>Progreso a rango ${tierDetails.nextTier}</span>
        <span>$${tierDetails.totalSpent.toFixed(2)} / ${tierDetails.tier === 'Bronce' ? '$50' : tierDetails.tier === 'Plata' ? '$150' : 'Max'}</span>
      </div>
      <div style="height:8px; background:var(--bg); border-radius:4px; overflow:hidden;">
        <div style="width:${tierDetails.progress}%; height:100%; background:linear-gradient(90deg, var(--primary), var(--secondary)); border-radius:4px; transition:width 0.3s;"></div>
      </div>
      <p style="font-size:10px; color:#aaa; margin-top:6px; line-height:1.3;">
        ${tierDetails.tier === 'Bronce' ? '👉 Compra $50 en total para subir a rango Plata y ganar +10% puntos extra.' : tierDetails.tier === 'Plata' ? '👉 Compra $150 en total para subir a rango Oro y tener Delivery GRATIS.' : '🎉 ¡Eres rango Oro! Tienes Delivery GRATIS en todos tus pedidos.'}
      </p>
    </div>
  </div>
  
  <div class="profile-sections">
    <div class="profile-section">
      <h4>📋 Mis Datos</h4>
      <div class="profile-field"><span>Nombre</span><span>${user.name}</span></div>
      <div class="profile-field"><span>Email</span><span>${user.email}</span></div>
      <div class="profile-field"><span>Teléfono</span><span>${user.phone || 'No agregado'}</span></div>
    </div>
    <div class="profile-section">
      <h4>📍 Mis Direcciones</h4>
      ${(user.addresses || []).map(a => `
      <div class="addr-item">
        <span>📍 ${a.label || a.address}</span>
        <button onclick="Auth.removeAddress('${a.id}');renderProfile()">🗑️</button>
      </div>`).join('') || '<p class="text-muted">Sin direcciones guardadas</p>'}
      <button class="btn-outline-sm" onclick="openDeliveryMap()">+ Agregar dirección</button>
    </div>
    <div class="profile-section">
      <h4>📊 Mis Estadísticas</h4>
      ${(() => {
        const orders = DB.find('orders', o => o.userId === user.id && o.status === 'delivered');
        const spent = orders.reduce((a, o) => a + o.total, 0);
        return `
        <div class="profile-field"><span>Pedidos completados</span><span>${orders.length}</span></div>
        <div class="profile-field"><span>Total gastado</span><span>$${spent.toFixed(2)}</span></div>
        <div class="profile-field"><span>Puntos acumulados</span><span>${user.points || 0}</span></div>`;
      })()}
    </div>
    
    <div class="profile-section" style="background:rgba(56,239,125,0.05); border:1px dashed rgba(56,239,125,0.3); border-radius:12px; padding:16px;">
      <h4 style="margin:0; color:#38ef7d; display:flex; align-items:center; gap:8px;">🎟️ Invita y Gana 200 Puntos</h4>
      <p style="font-size:11px; color:#aaa; margin:6px 0 12px; line-height:1.4;">
        Comparte tu código de referido con un amigo. En cuanto complete su primer pedido, ¡ambos recibirán <strong>200 puntos gratis</strong>!
      </p>
      <div style="display:flex; gap:8px; align-items:center;">
        <input readonly value="${((user.name || '').split(' ')[0] + '-' + (user.id || '').slice(-3)).toUpperCase()}" id="share-ref-code" style="background:var(--bg2); border:1px solid var(--border); border-radius:8px; padding:8px 12px; color:#fff; font-size:13px; font-weight:700; flex:1; outline:none; text-align:center;" />
        <button onclick="copyReferralCode()" style="background:#38ef7d; color:#111; border:none; border-radius:8px; padding:8px 16px; font-size:12px; font-weight:700; cursor:pointer;">Copiar</button>
      </div>
    </div>
    <div class="profile-section" onclick="showScreen('screen-loyalty')" style="cursor:pointer; background:rgba(255,179,71,0.05); border:1px dashed rgba(255,179,71,0.3); border-radius:12px; padding:14px; margin-bottom:16px; transition:transform 0.2s;">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <h4 style="margin:0; color:#FFB347; font-weight:700;">⭐ Club de Puntos y Recompensas</h4>
        <span style="color:#FFB347; font-weight:700; font-size:13px;">Ver Catálogo →</span>
      </div>
      <p style="margin:6px 0 0; font-size:11px; color:#aaa; line-height:1.4;">Canjea tus puntos por comida gratis y consulta tu historial.</p>
    </div>
    <div class="profile-section">
      <h4>⚙️ Ajustes de la Aplicación</h4>
      <div class="profile-field" style="display:flex; justify-content:space-between; align-items:center;">
        <span>🌓 Tema</span>
        <button class="btn-outline-sm" onclick="toggleTheme()" id="theme-btn-profile" style="min-width:100px;">
          ${(typeof IMP !== 'undefined' && IMP.theme === 'light') ? '☀️ Claro' : '🌙 Oscuro'}
        </button>
      </div>
      <div class="profile-field" style="display:flex; justify-content:space-between; align-items:center; margin-top:12px;">
        <span>🌐 Idioma</span>
        <div style="display:flex; gap:6px;">
          <button class="btn-outline-sm lang-opt ${(typeof IMP !== 'undefined' && IMP.lang === 'es') ? 'active' : ''}" onclick="switchLang('es')" style="padding:4px 8px; font-size:12px;">ES</button>
          <button class="btn-outline-sm lang-opt ${(typeof IMP !== 'undefined' && IMP.lang === 'en') ? 'active' : ''}" onclick="switchLang('en')" style="padding:4px 8px; font-size:12px;">EN</button>
        </div>
      </div>
    </div>
    ${user.role === 'admin' ? `
    <div class="profile-section admin-section">
      <h4>⚙️ Administración</h4>
      <a href="admin.html" class="btn-primary w-full" style="display:block;text-align:center;text-decoration:none">
        🎛️ Panel Admin
      </a>
    </div>` : ''}
    <button class="btn-danger w-full" onclick="logoutUser()">🚪 Cerrar Sesión</button>
  </div>`;
}

function logoutUser() {
  if (!confirm('¿Cerrar sesión?')) return;
  Auth.logout();
  updateAuthHeader();
  
  // Hide header and navigation on logout
  const nav = document.querySelector('.bottom-nav');
  if (nav) nav.style.display = 'none';
  const header = document.querySelector('.app-header');
  if (header) header.style.display = 'none';

  showScreen('screen-auth');
  toast('Sesión cerrada', 'info');
}

// ── AUTH FORMS ────────────────────────────────────
function showRegister() {
  const tabLogin = $('tab-login');
  const tabRegister = $('tab-register');
  const formLogin = $('form-login');
  const formRegister = $('form-register');
  if (tabLogin) tabLogin.classList.remove('active');
  if (tabRegister) tabRegister.classList.add('active');
  if (formLogin) formLogin.classList.remove('active');
  if (formRegister) formRegister.classList.add('active');
  showScreen('screen-auth');
}

function showRecoverForm(e) {
  e?.preventDefault();
  const formLogin = $('form-login');
  const formRegister = $('form-register');
  const formRecover = $('form-recover');
  if (formLogin) formLogin.style.setProperty('display', 'none', 'important');
  if (formRegister) formRegister.style.setProperty('display', 'none', 'important');
  if (formRecover) formRecover.style.setProperty('display', 'block', 'important');
  $$('.auth-tab').forEach(t => t.classList.remove('active'));
}

function showLoginForm(e) {
  e?.preventDefault();
  const formLogin = $('form-login');
  const formRegister = $('form-register');
  const formRecover = $('form-recover');
  if (formRecover) formRecover.style.setProperty('display', 'none', 'important');
  if (formRegister) formRegister.style.setProperty('display', 'none', 'important');
  if (formLogin) formLogin.style.setProperty('display', 'block', 'important');
  $$('.auth-tab').forEach(t => t.classList.remove('active'));
  $('tab-login')?.classList.add('active');
}

function switchTab(tab) {
  const formLogin = $('form-login');
  const formRegister = $('form-register');
  const formRecover = $('form-recover');
  if (formRecover) formRecover.style.setProperty('display', 'none', 'important');
  if (formLogin) formLogin.style.setProperty('display', tab === 'login' ? 'block' : 'none', 'important');
  if (formRegister) formRegister.style.setProperty('display', tab === 'register' ? 'block' : 'none', 'important');
  $$('.auth-tab').forEach(t => t.classList.remove('active'));
  $('tab-' + tab)?.classList.add('active');
}

async function doRecover(e) {
  e?.preventDefault();
  const email = $('recover-email')?.value?.trim()?.toLowerCase();
  const btn = $('recover-btn');
  if (btn) btn.disabled = true;

  try {
    const user = DB.findOne('users', u => u.email.toLowerCase() === email);
    if (!user) {
      throw new Error('No existe ninguna cuenta registrada con este correo electrónico.');
    }

    const tempPassword = 'QuickBite' + Math.floor(1000 + Math.random() * 9000);
    const hashPwd = async (str) => {
      if (window.crypto?.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str + 'qb_salt_2026'));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      }
      let h = 5381;
      for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
      return (h >>> 0).toString(16);
    };

    const passwordHash = await hashPwd(tempPassword);
    DB.update('users', user.id, { passwordHash });

    toast(`🔑 Enlace enviado. Contraseña temporal de acceso: ${tempPassword}`, 'success', 8000);
    showLoginForm();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function formatPhoneInput(input) {
  let val = input.value.replace(/\D/g, ''); // Keep only numbers
  if (val.length > 4) {
    input.value = val.slice(0, 4) + '-' + val.slice(4, 11);
  } else {
    input.value = val;
  }
}

async function doLogin(e) {
  e?.preventDefault();
  const email = $('login-email')?.value;
  const password = $('login-password')?.value;
  const btn = $('login-btn');
  if (btn) btn.disabled = true;
  try {
    const user = await Auth.login({ email, password });
    onLoginSuccess(user);
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function doRegister(e) {
  e?.preventDefault();
  const name = $('reg-name')?.value;
  const email = $('reg-email')?.value;
  const phone = $('reg-phone')?.value;
  const password = $('reg-password')?.value;
  const referralInput = $('reg-referral')?.value?.trim()?.toUpperCase();
  const btn = $('reg-btn');
  if (btn) btn.disabled = true;
  try {
    let referredBy = null;
    if (referralInput) {
      const referrer = DB.findOne('users', u => {
        const code = ((u.name || '').split(' ')[0] + '-' + (u.id || '').slice(-3)).toUpperCase();
        return code === referralInput;
      });
      if (referrer) {
        referredBy = referrer.id;
      } else {
        toast('Código de referido no válido (se ignorará)', 'warning');
      }
    }

    const user = await Auth.register({ name, email, phone, password, referredBy });
    onLoginSuccess(user);
    toast(`¡Bienvenido, ${user.name.split(' ')[0]}! Tienes 150 puntos de bienvenida 🎉`, 'success', 4000);
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}


function onLoginSuccess(user) {
  updateAuthHeader();
  
  // Populate orderStatuses cache
  S.orderStatuses = {};
  const myOrders = DB.find('orders', { userId: user.id });
  myOrders.forEach(o => {
    S.orderStatuses[o.id] = o.status;
  });
  
  // Show header and navigation on login
  const nav = document.querySelector('.bottom-nav');
  if (nav) nav.style.display = 'flex';
  const header = document.querySelector('.app-header');
  if (header) header.style.display = 'flex';

  showScreen('screen-home');
  renderOrders();
  renderProfile();
}

// ── PUSH NOTIFICATIONS ────────────────────────────
function startPushDemo() {
  let idx = 0;
  setTimeout(() => {
    const show = () => {
      showPush(PUSH_MESSAGES[idx % PUSH_MESSAGES.length]);
      idx++;
      setTimeout(show, 18000);
    };
    show();
  }, 5000);
}

function showPush({ icon, title, text }) {
  const el = $('push-notification');
  if (!el) return;

  // Play a soft, premium notification sound using Web Audio API
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
    osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.08); // G5
    osc.frequency.setValueAtTime(1046.50, ctx.currentTime + 0.16); // C6
    
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch (audioErr) {
    console.warn('[Push] Audio context error:', audioErr);
  }

  el.innerHTML = `
    <span class="push-icon">${icon}</span>
    <div class="push-body"><strong>${title}</strong><p>${text}</p></div>
    <button class="push-close" onclick="event.stopPropagation(); closePush();">✕</button>`;
  
  // Interactive click handler to navigate to the relevant section
  el.onclick = () => {
    closePush();
    const lowerTitle = title.toLowerCase();
    const lowerText = text.toLowerCase();
    
    if (lowerTitle.includes('pedido') || lowerTitle.includes('preparación') || lowerTitle.includes('camino') || lowerTitle.includes('recibido') || lowerTitle.includes('entregado')) {
      showScreen('screen-orders');
    } else if (lowerTitle.includes('oferta') || lowerTitle.includes('descuento') || lowerTitle.includes('promo') || lowerText.includes('off') || lowerText.includes('descuento')) {
      showScreen('screen-menu');
    } else if (lowerTitle.includes('puntos') || lowerTitle.includes('canjear') || lowerTitle.includes('loyalty') || lowerText.includes('puntos')) {
      showScreen('screen-loyalty');
    } else {
      showScreen('screen-home');
    }
  };

  el.classList.add('show');
  
  // Clear any existing timeout to avoid overlap
  if (window.pushTimeout) clearTimeout(window.pushTimeout);
  window.pushTimeout = setTimeout(() => {
    el.classList.remove('show');
  }, 6000);
}

function closePush() {
  $('push-notification')?.classList.remove('show');
}

// ── PWA ───────────────────────────────────────────
function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}

// ── REAL-TIME DATABASE SYNC ────────────────────────
try {
  const syncChannel = new BroadcastChannel('qb_sync');
  syncChannel.onmessage = (e) => {
    const col = e.data?.col;
    console.log('[Sync] Colección modificada:', col);

    if (col === 'group_carts' && S.groupCartId) {
      const group = DB.byId('group_carts', S.groupCartId);
      if (group) {
        S.cart = group.items || [];
        renderCart();
        updateCartBadge();
        if (typeof updateFloatingCart === 'function') updateFloatingCart();
      }
    }
    
    if (col === 'orders') {
      if (S.currentScreen === 'screen-orders') {
        renderOrders();
      }

      // Real-time notifications for status changes
      const currentUser = Auth.current();
      if (currentUser) {
        if (!S.orderStatuses) S.orderStatuses = {};
        const myOrders = DB.find('orders', { userId: currentUser.id });
        myOrders.forEach(o => {
          const prev = S.orderStatuses[o.id];
          if (prev && prev !== o.status) {
            if (o.status === 'preparing') {
              showPush({ icon: '🍳', title: 'En preparación', text: `Tu pedido #${o.id} está siendo preparado con cariño 👨‍🍳` });
            } else if (o.status === 'on_way') {
              showPush({ icon: '🛵', title: '¡En camino!', text: `Tu repartidor ya viene para el pedido #${o.id}. ETA: ~15 min 🚀` });
            } else if (o.status === 'delivered') {
              showPush({ icon: '✅', title: '¡Pedido Entregado! ⭐', text: `Tu pedido #${o.id} ha sido entregado. ¡Que lo disfrutes!` });
            }
          }
          S.orderStatuses[o.id] = o.status;
        });
      }

      const trackingModal = $('tracking-modal');
      if (trackingModal && trackingModal.classList.contains('open')) {
        const headerEl = trackingModal.querySelector('h3');
        if (headerEl) {
          const match = headerEl.textContent.match(/#([A-Za-z0-9-]+)/);
          if (match && match[1]) {
            const orderId = match[1];
            const order = DB.byId('orders', orderId);
            if (order) {
              const steps = trackingModal.querySelectorAll('.track-step');
              if (steps.length === 4) {
                steps[1].className = `track-step${order.status !== 'pending' ? ' done' : ' active'}`;
                steps[2].className = `track-step${order.status === 'on_way' || order.status === 'delivered' ? ' done' : ''}`;
                steps[3].className = `track-step${order.status === 'delivered' ? ' done' : ''}`;
              }
              // Update ETA text
              const etaEl = trackingModal.querySelector('p');
              if (etaEl) {
                const etaVal = order.status === 'pending' ? '25' : order.status === 'preparing' ? '20' : order.status === 'on_way' ? '10' : '0';
                etaEl.textContent = `ETA estimado: ~${etaVal} minutos`;
              }
              // Update Map with status
              const destLL = order.deliveryAddress
                ? [order.deliveryAddress.lat, order.deliveryAddress.lng]
                : Maps.CENTER;
              const driverLL = (order.driverLat && order.driverLng) ? [order.driverLat, order.driverLng] : null;
              if (order.status === 'on_way' && driverLL) {
                Maps.updateRiderPosition(driverLL[0], driverLL[1]);
              } else {
                Maps.initTrackingMap('tracking-map', destLL, order.status, driverLL);
              }
            }
          }
        }
      }
    }
    
    if (col === 'products') {
      renderProducts();
      renderFeatured();
    }
    
    if (col === 'settings') {
      const isOpen = DB.setting('isOpen');
      const closedBanner = $('closed-banner');
      if (closedBanner) closedBanner.style.display = isOpen ? 'none' : 'flex';

      // Load dynamic settings texts
      const splashTagline = DB.setting('splashTagline') || 'El sabor que amas, cuando quieras';
      const welcomeGreeting = DB.setting('welcomeGreeting') || '¡Bienvenido!';
      const homeTitle = DB.setting('homeTitle') || '¡Explora Todo Nuestro Menú!';
      const homeSubtitle = DB.setting('homeSubtitle') || 'Pide a delivery o retira en sucursal en minutos';

      const taglineEl = document.querySelector('.splash-tagline');
      if (taglineEl) taglineEl.textContent = splashTagline;

      const welcomeEl = $('header-greeting');
      if (welcomeEl && !Auth.isLoggedIn()) {
        welcomeEl.textContent = `${welcomeGreeting} 👋`;
      }

      const menuTitleEl = $('menu-banner-title');
      if (menuTitleEl) menuTitleEl.textContent = homeTitle;

      const menuSubEl = $('menu-banner-sub');
      if (menuSubEl) menuSubEl.textContent = homeSubtitle;

      startCarousel();
    }
    
    if (col === 'broadcasts') {
      const broadcasts = DB.all('broadcasts');
      if (broadcasts.length) {
        const lastBroadcast = broadcasts[broadcasts.length - 1];
        showPush({ icon: '📢', title: lastBroadcast.title, text: lastBroadcast.text });
      }
    }
    
    if (col === 'support_messages') {
      if (typeof renderSupportMessages === 'function') {
        renderSupportMessages();
        // Play notification sound and show badge if message was sent by admin and chat is closed
        const messages = DB.all('support_messages');
        if (messages.length) {
          const lastMsg = messages[messages.length - 1];
          if (lastMsg.sender === 'admin') {
            if (typeof playMessageSound === 'function') playMessageSound();
            const badge = document.getElementById('chat-support-badge');
            if (badge && (typeof _chatOpen === 'undefined' || !_chatOpen)) {
              badge.style.display = 'block';
            }
          }
        }
      }
    }

    if (col === 'order_chats') {
      const trackingModal = $('tracking-modal');
      if (trackingModal && trackingModal.classList.contains('open')) {
        const headerEl = trackingModal.querySelector('h3');
        if (headerEl) {
          const match = headerEl.textContent.match(/#([A-Za-z0-9-]+)/);
          if (match && match[1]) {
            if (typeof renderDriverChat === 'function') renderDriverChat(match[1]);
          }
        }
      }
    }
  };
} catch (err) {
  console.warn('[Sync] BroadcastChannel no soportado:', err);
}

