// ═══════════════════════════════════════════════════
//   Pizza House Club – Stitch Edition Frontend Logic
//   @pizzahouseclub · Ciudad Ojeda, Zulia
// ═══════════════════════════════════════════════════
'use strict';

const $ = id => document.getElementById(id);
let activeCategory = 'Pizzas Especiales PHC';
let cart = [];
let selectedProductForModal = null;
let bcvRate = 0;

// ── INITIALIZATION ──────────────────────────────────
async function initApp() {
  initBCVWidget();
  renderCategories();
  renderProducts();
  loadCartFromStorage();
  updateDesktopOrderPanel();
  setupEventListeners();
  console.log('🍕 Pizza House Club (Stitch Brutalist-Luxury) inicializada con éxito.');
}

function initBCVWidget() {
  try {
    if (window.BCV) {
      window.BCV.init().then(() => {
        bcvRate = window.BCV.getRate();
        updateBCVDisplay();
      }).catch(() => {
        bcvRate = window.DB?.setting('bcvRate') || 36.00;
        updateBCVDisplay();
      });
    }
  } catch (e) {
    bcvRate = window.DB?.setting('bcvRate') || 36.00;
    updateBCVDisplay();
  }
}

function updateBCVDisplay() {
  const el = $('hero-bcv-badge');
  if (el && bcvRate > 0) {
    el.innerHTML = `🇻🇪 BCV: <strong>Bs. ${bcvRate.toFixed(2)}</strong>`;
  }
  renderProducts();
  renderCartDrawer();
  updateDesktopOrderPanel();
}

// ── CATEGORIES & PRODUCTS RENDERING ─────────────────
function renderCategories() {
  const products = DB.all('products').filter(p => p.active !== false);
  const rawCats = [...new Set(products.map(p => p.cat))];
  const container = $('categories-bar');
  if (!container) return;

  container.innerHTML = rawCats.map(cat => `
    <button class="px-6 py-3 font-label-md text-label-md uppercase tracking-widest transition-all ${cat === activeCategory ? 'bg-primary text-on-primary shadow-md font-bold' : 'bg-transparent border border-surface-variant text-on-surface hover:bg-surface-container'}" onclick="setCategory('${cat.replace(/'/g, "\\'")}')">
      ${cat.replace('Pizzas Especiales PHC', 'Pizzas Especiales').replace('Pizzas Tradicionales', 'Tradicionales')}
    </button>
  `).join('');
}

function setCategory(cat) {
  activeCategory = cat;
  const label = $('section-title-label');
  if (label) {
    label.textContent = cat.replace('Pizzas Especiales PHC', 'Especiales').replace('Pizzas Tradicionales', 'Tradicionales');
  }
  renderCategories();
  renderProducts();
}

function renderProducts() {
  const query = ($('search-input')?.value || '').toLowerCase().trim();
  let products = DB.all('products').filter(p => p.active !== false && p.available !== false);

  if (query) {
    products = products.filter(p => 
      p.name.toLowerCase().includes(query) || 
      (p.desc || '').toLowerCase().includes(query) ||
      (p.cat || '').toLowerCase().includes(query)
    );
  } else if (activeCategory) {
    products = products.filter(p => p.cat === activeCategory);
  }

  const container = $('products-grid');
  if (!container) return;

  if (products.length === 0) {
    container.innerHTML = `
      <div class="col-span-full text-center py-16 text-on-surface-variant">
        <span class="material-symbols-outlined text-5xl mb-3 text-primary">local_pizza</span>
        <h3 class="font-headline-sm text-headline-sm text-on-surface">No encontramos platos</h3>
        <p class="font-body-md text-body-md mt-1">Intenta con otra búsqueda o categoría.</p>
      </div>
    `;
    return;
  }

  const rate = bcvRate || window.DB?.setting('bcvRate') || 0;

  container.innerHTML = products.map(p => {
    const priceBs = rate > 0 ? `<div class="font-label-sm text-label-sm text-on-surface-variant mt-1">Bs. ${(p.price * rate).toFixed(2)}</div>` : '';
    const popularTag = p.popular ? `<div class="absolute top-4 left-4 bg-surface-container-high/90 backdrop-blur-md border border-primary/50 text-primary text-[10px] uppercase font-bold tracking-widest px-3 py-1 z-20">⭐ Popular</div>` : '';

    return `
      <div class="group cursor-pointer" onclick="openProductModal('${p.id}')">
        <div class="w-full aspect-[4/3] bg-surface-container overflow-hidden relative mb-6 border border-outline-variant/10">
          <img class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 relative z-10" loading="lazy" src="${p.image || 'img/logo_pizzahouseclub.svg'}" alt="${p.name}" />
          ${popularTag}
          <div class="absolute inset-0 border border-primary/0 group-hover:border-primary/30 transition-colors duration-300 z-20 pointer-events-none"></div>
        </div>
        <div class="flex items-end justify-between mb-2">
          <h3 class="font-headline-sm text-headline-sm text-on-surface m-0 pr-4 bg-background z-10 relative">${p.name}</h3>
          <div class="flex-1 border-b border-dotted border-outline-variant/50 relative top-[-6px] mx-2"></div>
          <div class="text-right pl-4 bg-background z-10 relative">
            <div class="font-label-md text-label-md text-primary font-bold">$${p.price.toFixed(2)}</div>
            ${priceBs}
          </div>
        </div>
        <p class="font-body-md text-body-md text-on-surface-variant pr-4 leading-relaxed">${p.desc || ''}</p>
        <button class="mt-4 flex items-center gap-2 text-primary font-label-md text-label-md uppercase tracking-wider hover:text-primary-container transition-colors" onclick="event.stopPropagation(); openProductModal('${p.id}')">
          <span class="material-symbols-outlined text-[18px]">add_circle</span> Add to order
        </button>
      </div>
    `;
  }).join('');
}

// ── PRODUCT MODAL & CUSTOMIZATION ───────────────────
function openProductModal(productId) {
  const p = DB.byId('products', productId);
  if (!p) return;
  selectedProductForModal = p;

  const modal = $('product-modal');
  const overlay = $('modal-overlay');
  if (!modal || !overlay) return;

  const rate = bcvRate || window.DB?.setting('bcvRate') || 0;
  const priceBs = rate > 0 ? `(Bs. ${(p.price * rate).toFixed(2)})` : '';
  const modifiers = (window.MODIFIERS_MAP && window.MODIFIERS_MAP[p.cat]) || [];

  let modsHTML = '';
  if (modifiers.length > 0) {
    modsHTML = `
      <div class="flex flex-col gap-4 border-t border-outline-variant/20 pt-6 my-4">
        <h4 class="font-label-md text-label-md text-primary uppercase tracking-widest font-bold">Personaliza tu orden:</h4>
        ${modifiers.map((group, gIdx) => `
          <div class="flex flex-col gap-2">
            <div class="text-xs uppercase tracking-wider text-on-surface-variant font-bold">${group.group}</div>
            <div class="flex flex-col gap-2">
              ${group.options.map((opt, oIdx) => {
                const price = group.prices[oIdx] || 0;
                const isRadio = group.type === 'remove' && group.group.toLowerCase().includes('término');
                const inputType = isRadio ? 'radio' : 'checkbox';
                const inputName = isRadio ? `mod_radio_${gIdx}` : `mod_${gIdx}_${oIdx}`;
                return `
                  <label class="flex items-center justify-between p-3 bg-surface border border-outline-variant/30 text-xs font-bold text-on-surface cursor-pointer hover:border-primary">
                    <span class="flex items-center gap-2">
                      <input type="${inputType}" name="${inputName}" data-name="${opt}" data-price="${price}" class="accent-[#ffb77b]" />
                      <span>${opt}</span>
                    </span>
                    ${price > 0 ? `<span class="text-primary">+$${price.toFixed(2)}</span>` : ''}
                  </label>
                `;
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  modal.innerHTML = `
    <div class="flex flex-col gap-4">
      <div class="flex justify-between items-start">
        <div>
          <span class="font-label-sm text-label-sm text-primary uppercase tracking-widest">${p.cat}</span>
          <h2 class="font-headline-md text-headline-md text-on-surface mt-1">${p.name}</h2>
        </div>
        <button class="text-on-surface-variant hover:text-primary text-2xl" onclick="closeProductModal()">✕</button>
      </div>

      <div class="w-full aspect-[16/9] overflow-hidden bg-surface-container border border-outline-variant/20">
        <img src="${p.image || 'img/logo_pizzahouseclub.svg'}" alt="${p.name}" class="w-full h-full object-cover" />
      </div>

      <p class="font-body-md text-body-md text-on-surface-variant">${p.desc || ''}</p>

      <div class="flex items-baseline gap-3">
        <span class="font-headline-md text-headline-md text-primary font-bold">$${p.price.toFixed(2)}</span>
        <span class="text-sm text-on-surface-variant font-bold">${priceBs}</span>
      </div>

      ${modsHTML}

      <div class="flex flex-col gap-1">
        <label class="text-xs uppercase tracking-widest text-on-surface-variant font-bold">Notas para cocina:</label>
        <input id="modal-item-notes" type="text" placeholder="Ej. Masa tostada, sin orégano..." class="w-full bg-surface border border-outline-variant/30 p-3 text-sm text-on-surface focus:border-primary outline-none" />
      </div>

      <div class="flex gap-4 items-center mt-4">
        <div class="flex items-center bg-surface border border-outline-variant/30">
          <button class="px-4 py-3 text-primary text-lg font-bold" onclick="changeModalQty(-1)">-</button>
          <span id="modal-qty" class="px-4 text-on-surface font-bold">1</span>
          <button class="px-4 py-3 text-primary text-lg font-bold" onclick="changeModalQty(1)">+</button>
        </div>
        <button class="flex-1 py-4 bg-primary text-on-primary font-label-md text-label-md uppercase tracking-widest font-bold hover:bg-inverse-primary transition-all flex items-center justify-between px-6" onclick="confirmAddToCart()">
          <span>Agregar al Pedido</span>
          <span id="modal-total-btn">$${p.price.toFixed(2)}</span>
        </button>
      </div>
    </div>
  `;

  overlay.classList.add('active');
  modal.classList.add('active');
  document.body.style.overflow = 'hidden';

  modal.querySelectorAll('input[data-price]').forEach(input => {
    input.addEventListener('change', updateModalPrice);
  });
}

function updateModalPrice() {
  if (!selectedProductForModal) return;
  const modal = $('product-modal');
  if (!modal) return;

  const qty = parseInt($('modal-qty')?.textContent || '1', 10);
  let extraPrice = 0;

  modal.querySelectorAll('input[data-price]:checked').forEach(input => {
    extraPrice += parseFloat(input.dataset.price || '0');
  });

  const basePrice = selectedProductForModal.price;
  const total = (basePrice + extraPrice) * qty;

  const totalBtn = $('modal-total-btn');
  if (totalBtn) totalBtn.textContent = `$${total.toFixed(2)}`;
}

function changeModalQty(delta) {
  const qtyEl = $('modal-qty');
  if (!qtyEl) return;
  let current = parseInt(qtyEl.textContent || '1', 10);
  current = Math.max(1, current + delta);
  qtyEl.textContent = current;
  updateModalPrice();
}

function closeProductModal() {
  const modal = $('product-modal');
  const overlay = $('modal-overlay');
  if (modal) modal.classList.remove('active');
  if (overlay) overlay.classList.remove('active');
  document.body.style.overflow = '';
  selectedProductForModal = null;
}

function confirmAddToCart() {
  if (!selectedProductForModal) return;
  const modal = $('product-modal');
  const qty = parseInt($('modal-qty')?.textContent || '1', 10);
  const notes = ($('modal-item-notes')?.value || '').trim();

  const selectedMods = [];
  let extraTotal = 0;

  modal.querySelectorAll('input[data-price]:checked').forEach(input => {
    selectedMods.push(input.dataset.name);
    extraTotal += parseFloat(input.dataset.price || '0');
  });

  const itemUnitPrice = selectedProductForModal.price + extraTotal;

  cart.push({
    id: selectedProductForModal.id,
    name: selectedProductForModal.name,
    basePrice: selectedProductForModal.price,
    price: itemUnitPrice,
    qty: qty,
    modifiers: selectedMods,
    modifierText: selectedMods.join(', '),
    notes: notes,
    image: selectedProductForModal.image,
    cat: selectedProductForModal.cat,
    emoji: selectedProductForModal.emoji || '🍕'
  });

  saveCartToStorage();
  updateDesktopOrderPanel();
  closeProductModal();
}

// ── DESKTOP ORDER PANEL SYNC ────────────────────────
function updateDesktopOrderPanel() {
  const list = $('panel-cart-items');
  const subtotalEl = $('panel-subtotal');
  const totalEl = $('panel-total-usd');
  const totalBsEl = $('panel-total-bs');
  if (!list) return;

  if (cart.length === 0) {
    list.innerHTML = `
      <p class="text-on-surface-variant text-sm text-center py-8">Tu orden está vacía. Selecciona una pizza para agregar.</p>
    `;
    if (subtotalEl) subtotalEl.textContent = '$0.00';
    if (totalEl) totalEl.textContent = '$0.00';
    if (totalBsEl) totalBsEl.textContent = 'Bs. 0.00';
    return;
  }

  const subtotal = cart.reduce((acc, i) => acc + (i.price * i.qty), 0);
  const rate = bcvRate || window.DB?.setting('bcvRate') || 0;

  list.innerHTML = cart.map((item, idx) => `
    <div class="flex justify-between items-start text-sm border-b border-outline-variant/10 pb-2">
      <div class="flex-1 pr-2">
        <div class="font-bold text-on-surface">${item.qty}x ${item.name}</div>
        ${item.modifiers?.length ? `<div class="text-[11px] text-primary">➕ ${item.modifiers.join(', ')}</div>` : ''}
        ${item.notes ? `<div class="text-[11px] text-on-surface-variant">📝 ${item.notes}</div>` : ''}
      </div>
      <div class="font-bold text-primary">$${(item.price * item.qty).toFixed(2)}</div>
    </div>
  `).join('');

  if (subtotalEl) subtotalEl.textContent = `$${subtotal.toFixed(2)}`;
  if (totalEl) totalEl.textContent = `$${subtotal.toFixed(2)}`;
  if (totalBsEl && rate > 0) totalBsEl.textContent = `Bs. ${(subtotal * rate).toFixed(2)}`;
}

// ── CART DRAWER SYSTEM ──────────────────────────────
function saveCartToStorage() {
  try {
    localStorage.setItem('phc_cart', JSON.stringify(cart));
  } catch (e) {}
}

function loadCartFromStorage() {
  try {
    const raw = localStorage.getItem('phc_cart');
    if (raw) cart = JSON.parse(raw);
  } catch (e) {
    cart = [];
  }
}

function openCartDrawer() {
  renderCartDrawer();
  $('cart-drawer')?.classList.add('open');
  $('cart-overlay')?.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeCartDrawer() {
  $('cart-drawer')?.classList.remove('open');
  $('cart-overlay')?.classList.remove('active');
  document.body.style.overflow = '';
}

function renderCartDrawer() {
  const container = $('cart-items-container');
  const subtotalEl = $('cart-subtotal');
  const totalEl = $('cart-total-usd');
  const totalBsEl = $('cart-total-bs');
  if (!container) return;

  if (cart.length === 0) {
    container.innerHTML = `
      <div class="text-center py-12 text-on-surface-variant">
        <span class="material-symbols-outlined text-5xl mb-2 text-primary">shopping_bag</span>
        <h3 class="font-headline-sm text-headline-sm text-on-surface">Tu pedido está vacío</h3>
        <p class="text-sm mt-1">Agrega tus pizzas y platos favoritos.</p>
      </div>
    `;
    if (subtotalEl) subtotalEl.textContent = '$0.00';
    if (totalEl) totalEl.textContent = '$0.00';
    if (totalBsEl) totalBsEl.textContent = 'Bs. 0.00';
    return;
  }

  const subtotal = cart.reduce((acc, i) => acc + (i.price * i.qty), 0);
  const deliveryType = document.querySelector('input[name="orderType"]:checked')?.value || 'delivery';
  const s = DB.setting() || {};
  const deliveryFee = (deliveryType === 'delivery') ? (s.deliveryFee || 2.50) : 0;
  const grandTotal = subtotal + deliveryFee;
  const rate = bcvRate || window.DB?.setting('bcvRate') || 0;

  container.innerHTML = cart.map((item, idx) => `
    <div class="p-4 bg-surface border border-outline-variant/30 flex justify-between items-center">
      <div class="flex-1 pr-2">
        <div class="font-bold text-on-surface text-sm">${item.name}</div>
        ${item.modifiers?.length ? `<div class="text-xs text-primary mt-1">➕ ${item.modifiers.join(', ')}</div>` : ''}
        ${item.notes ? `<div class="text-xs text-on-surface-variant mt-1">📝 ${item.notes}</div>` : ''}
        <div class="text-sm font-bold text-primary mt-2">$${(item.price * item.qty).toFixed(2)}</div>
      </div>
      <div class="flex items-center gap-3">
        <div class="flex items-center bg-surface-container border border-outline-variant/30">
          <button class="px-2 py-1 text-primary font-bold" onclick="updateCartItemQty(${idx}, -1)">-</button>
          <span class="px-2 text-xs font-bold text-on-surface">${item.qty}</span>
          <button class="px-2 py-1 text-primary font-bold" onclick="updateCartItemQty(${idx}, 1)">+</button>
        </div>
        <button class="text-error text-lg" onclick="removeCartItem(${idx})" title="Eliminar">🗑️</button>
      </div>
    </div>
  `).join('');

  if (subtotalEl) subtotalEl.textContent = `$${subtotal.toFixed(2)}`;
  if (totalEl) totalEl.textContent = `$${grandTotal.toFixed(2)}`;
  if (totalBsEl && rate > 0) totalBsEl.textContent = `Bs. ${(grandTotal * rate).toFixed(2)}`;
}

function updateCartItemQty(idx, delta) {
  if (!cart[idx]) return;
  cart[idx].qty += delta;
  if (cart[idx].qty <= 0) cart.splice(idx, 1);
  saveCartToStorage();
  updateDesktopOrderPanel();
  renderCartDrawer();
}

function removeCartItem(idx) {
  cart.splice(idx, 1);
  saveCartToStorage();
  updateDesktopOrderPanel();
  renderCartDrawer();
}

function clearCart() {
  cart = [];
  saveCartToStorage();
  updateDesktopOrderPanel();
  renderCartDrawer();
}

// ── SEND ORDER TO WHATSAPP & DB ─────────────────────
function submitOrder() {
  if (cart.length === 0) {
    alert('Tu pedido está vacío. Agrega platos antes de continuar.');
    return;
  }

  const name = ($('checkout-name')?.value || '').trim();
  const phone = ($('checkout-phone')?.value || '').trim();
  const address = ($('checkout-address')?.value || '').trim();
  const orderType = document.querySelector('input[name="orderType"]:checked')?.value || 'delivery';
  const tableNum = ($('checkout-table')?.value || '').trim();
  const paymentMethod = $('checkout-payment')?.value || 'pago_movil';
  const notes = ($('checkout-general-notes')?.value || '').trim();

  if (!name) {
    alert('Por favor ingresa tu nombre para el pedido.');
    $('checkout-name')?.focus();
    return;
  }

  if (orderType === 'delivery' && !address) {
    alert('Por favor ingresa la dirección de entrega en Ciudad Ojeda.');
    $('checkout-address')?.focus();
    return;
  }

  if (orderType === 'dine_in' && !tableNum) {
    alert('Por favor indica el número de mesa.');
    $('checkout-table')?.focus();
    return;
  }

  const s = DB.setting() || {};
  const subtotal = cart.reduce((acc, i) => acc + (i.price * i.qty), 0);
  const deliveryFee = (orderType === 'delivery') ? (s.deliveryFee || 2.50) : 0;
  const total = subtotal + deliveryFee;
  const rate = bcvRate || window.DB?.setting('bcvRate') || 0;

  const orderId = 'PHC-' + Math.floor(1000 + Math.random() * 9000);

  const newOrder = {
    id: orderId,
    orderType: orderType,
    dineInTable: orderType === 'dine_in' ? tableNum : null,
    tableNumber: orderType === 'dine_in' ? tableNum : null,
    userName: name,
    userPhone: phone || '0412-0000000',
    deliveryAddress: orderType === 'delivery' ? { address } : null,
    items: cart.map(item => ({
      id: item.id,
      name: item.name,
      price: item.price,
      qty: item.qty,
      modifiers: item.modifiers || [],
      modifierText: item.modifierText || '',
      notes: item.notes || ''
    })),
    subtotal: subtotal,
    deliveryFee: deliveryFee,
    discount: 0,
    total: total,
    paymentMethod: paymentMethod,
    paymentStatus: 'pending',
    status: 'pending',
    notes: notes,
    createdAt: Date.now()
  };

  DB.insert('orders', newOrder);

  const methodNames = {
    pago_movil: 'Pago Móvil Banesco',
    transferencia: 'Transferencia Bancaria',
    efectivo: 'Efectivo ($ / Bs.)',
    zelle: 'Zelle',
    punto: 'Punto de Venta'
  };

  const typeNames = {
    delivery: '🛵 Delivery a Domicilio',
    pickup: '🛍️ Para Llevar (Pick-up)',
    dine_in: `🪑 En Mesa #${tableNum}`
  };

  let msg = `🍕 *NUEVO PEDIDO · PIZZA HOUSE CLUB* 🍕\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `📋 *Pedido:* #${orderId}\n`;
  msg += `👤 *Cliente:* ${name}\n`;
  if (phone) msg += `📞 *Teléfono:* ${phone}\n`;
  msg += `📍 *Tipo:* ${typeNames[orderType] || orderType}\n`;
  if (orderType === 'delivery') msg += `🏠 *Dirección:* ${address}\n`;
  msg += `💳 *Método de Pago:* ${methodNames[paymentMethod] || paymentMethod}\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `🛒 *DETALLE DEL PEDIDO:*\n`;

  cart.forEach(i => {
    msg += `\n▪️ *${i.qty}x ${i.name}* — $${(i.price * i.qty).toFixed(2)}\n`;
    if (i.modifiers?.length) msg += `   ➕ ${i.modifiers.join(', ')}\n`;
    if (i.notes) msg += `   📝 _${i.notes}_\n`;
  });

  msg += `\n━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `💵 *Subtotal:* $${subtotal.toFixed(2)}\n`;
  if (deliveryFee > 0) msg += `🛵 *Delivery:* $${deliveryFee.toFixed(2)}\n`;
  msg += `🔥 *TOTAL A PAGAR:* *$${total.toFixed(2)}*`;
  if (rate > 0) msg += ` _(Bs. ${(total * rate).toFixed(2)})_\n`;
  if (notes) msg += `\n💬 *Observación:* ${notes}\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `✨ _Enviado desde Pizza House Club Web_`;

  clearCart();
  closeCartDrawer();

  const officialPhone = '584121648273';
  const encoded = encodeURIComponent(msg);
  const waUrl = `https://wa.me/${officialPhone}?text=${encoded}`;

  setTimeout(() => {
    window.open(waUrl, '_blank');
  }, 400);
}

function setupEventListeners() {
  $('search-input')?.addEventListener('input', () => {
    renderProducts();
  });

  $('modal-overlay')?.addEventListener('click', (e) => {
    if (e.target === $('modal-overlay')) closeProductModal();
  });

  document.querySelectorAll('input[name="orderType"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      const type = e.target.value;
      const addrWrap = $('address-field-wrap');
      const tableWrap = $('table-field-wrap');
      if (addrWrap) addrWrap.style.display = (type === 'delivery') ? 'block' : 'none';
      if (tableWrap) tableWrap.style.display = (type === 'dine_in') ? 'block' : 'none';
      renderCartDrawer();
    });
  });
}

// Expose globals
window.setCategory = setCategory;
window.openProductModal = openProductModal;
window.closeProductModal = closeProductModal;
window.changeModalQty = changeModalQty;
window.confirmAddToCart = confirmAddToCart;
window.openCartDrawer = openCartDrawer;
window.closeCartDrawer = closeCartDrawer;
window.updateCartItemQty = updateCartItemQty;
window.removeCartItem = removeCartItem;
window.clearCart = clearCart;
window.submitOrder = submitOrder;
window.initApp = initApp;
