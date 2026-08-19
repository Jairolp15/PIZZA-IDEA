// ═══════════════════════════════════════════
//  QuickBite – improvements.js (Adapted)
//  All 18 enhancements adapted for Root PWA
// ═══════════════════════════════════════════

/* ══════ STATE EXTENSIONS ══════ */
const IMP = {
    lang: 'es',
    theme: 'dark',
    favorites: (() => {
        try {
            return new Set(JSON.parse(localStorage.getItem('qb_fav') || '[]'));
        } catch (e) {
            console.warn('[Sync] qb_fav no es JSON válido, usando Set vacío:', e);
            return new Set();
        }
    })(),
    ratingOrder: null,
    deferredInstall: null,
    menuPage: 0,
    menuPageSize: 6,
    menuFilter: 'all',
    flashEnd: null,
    visibleProducts: [],
    upsellTimer: null,
    ratingShown: false,
};

/* ══════ i18n STRINGS ══════ */
const STRINGS = {
    es: {
        home: 'Inicio', menu: 'Menú', cart: 'Carrito', orders: 'Pedidos', profile: 'Perfil',
        search: 'Busca tu favorito...', categories: 'Categorías', seeAll: 'Ver todo →',
        reorder: '🔄 Reordenar', popular: '⭐ Más populares', nearby: '📍 Sucursales cercanas',
        confirmOrder: 'Confirmar Pedido', subtotal: 'Subtotal', tax: 'Impuestos (16%)',
        delivery: 'Costo de envío', discount: 'Descuento', total: 'Total',
        emptyCart: 'Tu carrito está vacío', flashDeals: '⚡ Ofertas Flash', favorites: '❤️ Mis Favoritos',
        pickUp: 'Recoger', deliveryMode: 'Delivery', share: 'Compartir por WhatsApp',
        addToCart: 'Añadir al carrito', calories: 'Calorías est.', lightMode: 'Modo claro',
        darkMode: 'Modo oscuro', language: 'Idioma',
    },
    en: {
        home: 'Home', menu: 'Menu', cart: 'Cart', orders: 'Orders', profile: 'Profile',
        search: 'Search your favorite...', categories: 'Categories', seeAll: 'See all →',
        reorder: '🔄 Reorder', popular: '⭐ Most popular', nearby: '📍 Nearby branches',
        confirmOrder: 'Confirm Order', subtotal: 'Subtotal', tax: 'Taxes (16%)',
        delivery: 'Delivery fee', discount: 'Discount', total: 'Total',
        emptyCart: 'Your cart is empty', flashDeals: '⚡ Flash Deals', favorites: '❤️ My Favorites',
        pickUp: 'Pick-up', deliveryMode: 'Delivery', share: 'Share via WhatsApp',
        addToCart: 'Add to cart', calories: 'Est. Calories', lightMode: 'Light mode',
        darkMode: 'Dark mode', language: 'Language',
    }
};
function t(key) { return STRINGS[IMP.lang][key] || key; }

/* ══════ #11 SERVICE WORKER ══════ */
function registerSW() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/js/sw.js').then(reg => {
            console.log('SW registered:', reg.scope);
        }).catch(() => { });
    }
}

/* ══════ #13 PWA INSTALL PROMPT ══════ */
function initPWAInstall() {
    window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        IMP.deferredInstall = e;
        const prompt = document.getElementById('install-prompt');
        if (prompt && !localStorage.getItem('qb_install_dismissed')) {
            setTimeout(() => prompt.classList.add('show'), 12000);
        }
    });
    const installBtn = document.getElementById('pwa-install-btn-opt');
    if (installBtn) installBtn.onclick = async () => {
        if (!IMP.deferredInstall) return;
        IMP.deferredInstall.prompt();
        const { outcome } = await IMP.deferredInstall.userChoice;
        if (outcome === 'accepted') document.getElementById('install-prompt').classList.remove('show');
        IMP.deferredInstall = null;
    };
    const dismissBtn = document.getElementById('pwa-dismiss-btn');
    if (dismissBtn) dismissBtn.onclick = () => {
        document.getElementById('install-prompt').classList.remove('show');
        localStorage.setItem('qb_install_dismissed', '1');
    };
}

/* ══════ #8 DARK / LIGHT MODE ══════ */
function initTheme() {
    const saved = localStorage.getItem('qb_theme') || 'dark';
    setTheme(saved);
}
function setTheme(theme) {
    IMP.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('qb_theme', theme);
    const icon = document.getElementById('theme-icon');
    if (icon) icon.textContent = theme === 'dark' ? '🌙' : '☀️';
}
function toggleTheme() {
    setTheme(IMP.theme === 'dark' ? 'light' : 'dark');
    toast(IMP.theme === 'dark' ? '🌙 Modo oscuro' : '☀️ Modo claro', 'info');
    if (typeof renderProfile === 'function') renderProfile();
}

/* ══════ #16 i18n ══════ */
function initI18n() {
    let saved = localStorage.getItem('qb_lang') || 'es';
    if (saved !== 'es' && saved !== 'en') saved = 'es';
    setLang(saved);
}
function setLang(lang) {
    IMP.lang = lang;
    localStorage.setItem('qb_lang', lang);
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (STRINGS[lang][key]) el.textContent = STRINGS[lang][key];
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(el => {
        const key = el.getAttribute('data-i18n-ph');
        if (STRINGS[lang][key]) el.placeholder = STRINGS[lang][key];
    });
    document.querySelectorAll('.lang-opt').forEach(el => {
        el.classList.toggle('active', el.dataset.lang === lang);
    });
}
function switchLang(lang) {
    setLang(lang);
    toast(lang === 'es' ? '🇪🇸 Español activado' : '🇺🇸 English activated', 'success');
    if (typeof renderProfile === 'function') renderProfile();
}

/* ══════ #1 SKELETON LOADERS ══════ */
function showSkeletons(containerId, count = 6) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = '';
    for (let i = 0; i < count; i++) {
        el.innerHTML += `
      <div class="skeleton-card stagger-item">
        <div class="sk-img skeleton"></div>
        <div class="sk-body">
          <div class="sk-title skeleton"></div>
          <div class="sk-row"><div class="sk-price skeleton"></div><div class="sk-btn skeleton"></div></div>
        </div>
      </div>`;
    }
}

/* ══════ #2 LIVE SEARCH DROPDOWN ══════ */
function initLiveSearch() {
    setupInputSearch('menu-search', 'search-dropdown');
    setupInputSearch('menu-search-page', 'search-dropdown-page');
}
function setupInputSearch(inputId, dropdownId) {
    const input = document.getElementById(inputId);
    const dropdown = document.getElementById(dropdownId);
    if (!input || !dropdown) return;

    input.addEventListener('input', () => {
        const q = input.value.trim().toLowerCase();
        if (!q) { dropdown.classList.remove('open'); return; }
        const products = DB.all('products');
        const results = products.filter(p =>
            p.active !== false && (p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q))
        ).slice(0, 6);
        if (!results.length) {
            dropdown.innerHTML = `<div class="sd-empty">Sin resultados para "${input.value}"</div>`;
        } else {
            dropdown.innerHTML = results.map(p => `
        <div class="sd-item" onclick="openProduct('${p.id}'); closeSearchDropdowns()">
          <div class="sd-emoji">${p.emoji}</div>
          <div class="sd-info">
            <div class="sd-name">${p.name}</div>
            <div class="sd-cat">${p.cat} · ⭐${p.rating}</div>
          </div>
          <div class="sd-price">$${p.price.toFixed(2)}</div>
        </div>`).join('');
        }
        dropdown.classList.add('open');
    });

    document.addEventListener('click', e => {
        if (!e.target.closest('.search-wrapper')) closeSearchDropdowns();
    });
}
function closeSearchDropdowns() {
    const dd1 = document.getElementById('search-dropdown');
    if (dd1) dd1.classList.remove('open');
    const dd2 = document.getElementById('search-dropdown-page');
    if (dd2) dd2.classList.remove('open');
}

/* ══════ #3 UPSELL POPUP ══════ */
function showUpsell(addedProduct) {
    clearTimeout(IMP.upsellTimer);
    const popup = document.getElementById('upsell-popup');
    if (!popup) return;
    const products = DB.all('products');
    const candidates = products.filter(p =>
        p.active !== false &&
        p.id !== addedProduct.id &&
        (p.cat === 'Bebidas' || p.cat === 'Snacks') &&
        p.price < 6
    ).slice(0, 4);
    if (!candidates.length) return;

    popup.querySelector('.upsell-title').textContent = `¿Le añades algo más? 🤔`;
    const grid = popup.querySelector('.upsell-grid');
    grid.innerHTML = candidates.map(p => `
    <div class="upsell-item" onclick="quickAddToCart('${p.id}'); closeUpsell()">
      <span class="upsell-item-emoji">${p.emoji}</span>
      <div class="upsell-item-name">${p.name}</div>
      <div class="upsell-item-price">+$${p.price.toFixed(2)}</div>
    </div>`).join('');

    popup.classList.add('show');
    IMP.upsellTimer = setTimeout(closeUpsell, 6000);
}
function closeUpsell() {
    const popup = document.getElementById('upsell-popup');
    if (popup) popup.classList.remove('show');
}
function quickAddToCart(id) {
    const p = DB.byId('products', id);
    if (!p) return;
    const existing = S.cart.find(i => i.productId === id && !Object.keys(i.modifiers || {}).length);
    if (existing) existing.qty++;
    else S.cart.push({ productId: id, name: p.name, emoji: p.emoji, price: p.price, qty: 1, modifiers: {} });
    updateCartBadge();
    updateFloatingCart();
    toast(`${p.emoji} ${p.name} agregado`, 'success');
}

/* ══════ CART CHECKOUT SLIDER (UPSELL) ══════ */
function renderCartUpsell() {
    const wrap = document.getElementById('cart-upsell-wrap');
    const row = document.getElementById('cart-upsell-row');
    if (!wrap || !row) return;

    if (!S.cart.length) {
        wrap.style.display = 'none';
        return;
    }

    const products = DB.all('products');
    const alreadyInCart = new Set(S.cart.map(i => i.productId));
    const recommendations = products.filter(p =>
        p.active !== false &&
        !alreadyInCart.has(p.id) &&
        (p.cat === 'Bebidas' || p.cat === 'Snacks')
    ).slice(0, 5);

    if (!recommendations.length) {
        wrap.style.display = 'none';
        return;
    }

    row.innerHTML = recommendations.map(p => `
    <div class="flash-deal-card" style="flex:0 0 130px; padding:8px; margin:0;" onclick="quickAddToCart('${p.id}'); renderCart()">
      <div style="font-size:28px; text-align:center;">${p.emoji}</div>
      <div style="font-size:12px; font-weight:600; text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin:4px 0;">${p.name}</div>
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="color:var(--primary); font-weight:700; font-size:12px;">$${p.price.toFixed(2)}</span>
        <button style="background:var(--primary); border:none; border-radius:50%; width:20px; height:20px; color:#fff; cursor:pointer; font-size:12px; display:flex; justify-content:center; align-items:center; padding:0;">+</button>
      </div>
    </div>`).join('');
    wrap.style.display = 'block';
}

/* ══════ #6 FLOATING CART ══════ */
function updateFloatingCart() {
    const fc = document.getElementById('floating-cart');
    if (!fc) return;
    const count = S.cart.reduce((s, i) => s + i.qty, 0);
    const total = S.cart.reduce((s, i) => s + i.price * i.qty, 0);
    if (count > 0 && S.currentScreen !== 'screen-cart') {
        fc.querySelector('.fc-badge').textContent = count;
        fc.querySelector('.fc-price').textContent = '$' + total.toFixed(2);
        const items = S.cart.slice(0, 2).map(i => i.emoji).join('');
        fc.querySelector('.fc-text').textContent = items + ' ' + count + (count === 1 ? ' producto' : ' productos');
        fc.classList.add('visible');
    } else {
        fc.classList.remove('visible');
    }
}

/* ══════ #4 ACTIVE ORDER BAR ══════ */
function showActiveOrderBar(orderNum) {
    const bar = document.getElementById('active-order-bar');
    if (!bar) return;
    bar.querySelector('.aob-title').textContent = '🛵 Tu pedido #' + orderNum + ' está en camino';
    bar.querySelector('.aob-sub').textContent = 'Toca para rastrear en el mapa';
    bar.classList.add('show');
    bar.onclick = () => {
        bar.classList.remove('show');
        openTrackingMap(orderNum);
    };
    setTimeout(() => bar.classList.remove('show'), 30000);
}

/* ══════ #14 FLASH DEALS ══════ */
function initFlashDeals() {
    const section = document.getElementById('flash-deals-section');
    if (!section) return;
    const now = new Date();
    IMP.flashEnd = new Date(now);
    IMP.flashEnd.setHours(23, 59, 59, 0);

    const deals = [
        { ...DB.byId('products', 'p01'), discount: 0.30 },
        { ...DB.byId('products', 'p03'), discount: 0.25 },
        { ...DB.byId('products', 'p02'), discount: 0.20 },
        { ...DB.byId('products', 'p08'), discount: 0.35 },
    ].filter(d => d.id);

    const row = document.getElementById('flash-deals-row');
    if (row) {
        row.innerHTML = deals.map(d => {
            const oldP = d.price; const newP = d.price * (1 - d.discount);
            const pct = Math.floor(d.discount * 100);
            const stock = d.stock || 20;
            const used = Math.floor(stock * 0.4);
            return `
        <div class="flash-deal-card stagger-item" onclick="openProduct('${d.id}')">
          <div class="flash-deal-img">${d.emoji}</div>
          <div class="flash-deal-badge">-${pct}%</div>
          <div class="flash-deal-body">
            <div class="flash-deal-name">${d.name}</div>
            <div class="flash-deal-prices">
              <span class="flash-deal-new">$${newP.toFixed(2)}</span>
              <span class="flash-deal-old">$${oldP.toFixed(2)}</span>
            </div>
            <div class="flash-deal-bar"><div class="flash-deal-fill" style="width:${Math.round(used / stock * 100)}%"></div></div>
            <div class="flash-deal-stock">${stock - used} disponibles</div>
          </div>
        </div>`;
        }).join('');
    }

    function tick() {
        const diff = IMP.flashEnd - new Date();
        if (diff <= 0) return;
        const h = String(Math.floor(diff / 3600000)).padStart(2, '0');
        const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
        const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
        const els = section.querySelectorAll('.flash-num');
        if (els[0]) els[0].textContent = h;
        if (els[1]) els[1].textContent = m;
        if (els[2]) els[2].textContent = s;
    }
    tick();
    setInterval(tick, 1000);
}

/* ══════ #15 FAVORITES / WISHLIST ══════ */
function toggleFavorite(productId, btn) {
    if (IMP.favorites.has(productId)) {
        IMP.favorites.delete(productId);
        btn.classList.remove('liked');
        toast('Eliminado de favoritos', 'info');
    } else {
        IMP.favorites.add(productId);
        btn.classList.add('liked');
        btn.style.transform = 'scale(1.4)';
        setTimeout(() => btn.style.transform = '', 300);
        toast('❤️ Añadido a favoritos', 'success');
    }
    localStorage.setItem('qb_fav', JSON.stringify([...IMP.favorites]));
    updateFavIcon(productId);
}
function updateFavIcon(id) {
    document.querySelectorAll(`[data-fav-id="${id}"]`).forEach(btn => {
        btn.classList.toggle('liked', IMP.favorites.has(id));
    });
}
function isLiked(id) { return IMP.favorites.has(id); }
function renderFavorites() {
    const favProductIds = [...IMP.favorites];
    const products = DB.all('products').filter(p => favProductIds.includes(p.id));
    const grid = document.getElementById('favorites-grid');
    if (!grid) return;
    if (!products.length) {
        grid.innerHTML = `<div class="favorites-empty"><span class="fe-emoji">❤️</span><p>Aún no tienes favoritos.<br/>Toca ❤️ en cualquier producto.</p></div>`;
        return;
    }
    grid.innerHTML = '';
    products.forEach(p => { const card = createProductCardWithFav(p); grid.appendChild(card); });
}
function createProductCardWithFav(p) {
    const wrap = document.createElement('div');
    wrap.className = 'product-card-wrap stagger-item';
    wrap.innerHTML = `
    <div class="pop-card">
      <div class="pop-card-img" style="position:relative; font-size: 40px; text-align: center; padding: 12px 0;">
        ${p.emoji}
        <button class="heart-btn ${isLiked(p.id) ? 'liked' : ''}" data-fav-id="${p.id}" onclick="toggleFavorite('${p.id}',this);event.stopPropagation()"></button>
      </div>
      <div class="pop-card-body">
        <div class="pop-card-name" style="font-weight: 600; margin-bottom: 4px;">${p.name}</div>
        <div class="pop-card-row" style="display: flex; justify-content: space-between; align-items: center;">
          <div class="pop-card-price" style="color: var(--primary); font-weight:700;">$${p.price.toFixed(2)}</div>
          <button class="pop-card-plus" onclick="openProduct('${p.id}',event)" style="background: var(--primary); border: none; border-radius: 50%; color: white; width:28px; height:28px; cursor: pointer;">+</button>
        </div>
      </div>
    </div>`;
    wrap.querySelector('.pop-card').onclick = () => openProduct(p.id);
    return wrap;
}

/* ══════ #10 STAR RATING ══════ */
function openRatingModal(order) {
    IMP.ratingOrder = order;
    IMP.ratingShown = true;
    const modal = document.getElementById('rating-modal');
    if (!modal) return;
    const headerEl = modal.querySelector('.rating-order-info');
    if (headerEl) {
        headerEl.textContent = `Pedido #${order?.id || 'reciente'} · ${(order?.items || []).map(i => i.name).join(', ')}`;
    }
    modal.querySelectorAll('.star-btn').forEach(s => s.classList.remove('active'));
    const commentEl = modal.querySelector('.rating-comment');
    if (commentEl) commentEl.value = '';
    modal.querySelectorAll('.rq-chip').forEach(c => c.classList.remove('selected'));
    modal.classList.add('open');
}
function setRating(stars) {
    document.querySelectorAll('.star-btn').forEach((s, i) => {
        s.classList.toggle('active', i < stars);
    });
}
function toggleRatingChip(chip) {
    chip.classList.toggle('selected');
}
function submitRating() {
    const stars = document.querySelectorAll('.star-btn.active').length;
    if (!stars) { toast('Selecciona una puntuación', 'warning'); return; }
    
    const commentEl = document.querySelector('.rating-comment');
    const comment = commentEl ? commentEl.value.trim() : '';
    
    const modal = document.getElementById('rating-modal');
    modal.classList.remove('open');
    
    const user = Auth.current();
    
    // Save to reviews collection
    DB.insert('reviews', {
        orderId: IMP.ratingOrder?.id || 'invitado',
        userName: user ? user.name : 'Invitado',
        userId: user ? user.id : 'demo',
        stars: stars,
        comment: comment,
        createdAt: Date.now()
    });

    if (user) {
        Auth.addPoints(user.id, 15, `Valoración pedido #${IMP.ratingOrder?.id || ''}`);
        toast(`⭐ ¡Gracias! +15 pts por tu reseña`, 'success');
    } else {
        toast(`⭐ ¡Gracias por calificar tu pedido!`, 'success');
    }
}

/* ══════ #12 INFINITE SCROLL ══════ */
function initInfiniteScroll() {
    const scrollEl = document.getElementById('screen-home');
    if (!scrollEl) return;
    scrollEl.addEventListener('scroll', () => {
        const { scrollTop, scrollHeight, clientHeight } = scrollEl;
        if (scrollTop + clientHeight >= scrollHeight - 60) loadMoreProducts();
    });
}
function loadMoreProducts() {
    if (IMP.loading) return;
    IMP.loading = true;
    const spinner = document.getElementById('load-more-spinner');
    if (spinner) spinner.style.display = 'flex';
    setTimeout(() => {
        IMP.menuPage++;
        const products = DB.all('products');
        const allInCat = IMP.menuFilter === 'favorites'
            ? products.filter(p => p.active !== false && IMP.favorites.has(p.id))
            : products.filter(p => p.active !== false && (!S.activeCategory || p.cat === S.activeCategory));
        const start = IMP.menuPage * IMP.menuPageSize;
        const more = allInCat.slice(start, start + IMP.menuPageSize);
        const grid = document.getElementById('products-grid');
        if (grid && more.length) {
            more.forEach(p => {
                const card = createProductCardWithFav(p);
                grid.appendChild(card);
            });
        }
        if (spinner) spinner.style.display = 'none';
        IMP.loading = false;
    }, 800);
}

/* ══════ #17 CALORIE CALCULATOR ══════ */
function updateCalorieBar() {
    const bar = document.getElementById('cal-bar');
    const totalEl = document.getElementById('cal-total');
    const fillEl = document.getElementById('cal-fill');
    const labelEl = document.getElementById('cal-label-txt');
    if (!bar) return;
    const totalCal = S.cart.reduce((sum, item) => {
        const p = DB.byId('products', item.productId);
        return sum + ((p?.calories || 350) * item.qty);
    }, 0);
    const dailyReq = 2000;
    const pct = Math.min(100, Math.round((totalCal / dailyReq) * 100));
    if (totalEl) totalEl.textContent = totalCal + ' kcal';
    if (fillEl) fillEl.style.width = pct + '%';
    if (labelEl) labelEl.textContent = `${pct}% del requerimiento diario (${dailyReq} kcal)`;
    if (fillEl) {
        fillEl.style.background = pct < 40 ? 'linear-gradient(90deg, #38ef7d, #11998e)'
            : pct < 70 ? 'linear-gradient(90deg, #ffb347, #f07f17)'
                : 'linear-gradient(90deg, #ff416c, #c0392b)';
    }
}

/* ══════ #18 SHARE ══════ */
function shareOrder(orderId, items, total) {
    const msg = `🍔 *QuickBite* – ¡Acabo de pedir!\n📦 Pedido #${orderId}\n🛒 ${items}\n💰 Total: $${total?.toFixed(2) || '--'}\n\n¡Descarga la app! 👉 http://localhost:8080`;
    const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    if (navigator.share) {
        navigator.share({ title: 'Mi pedido en QuickBite', text: msg });
    } else {
        window.open(url, '_blank');
    }
}
function shareCurrentOrder() {
    if (!S.pendingOrder) { toast('No hay pedido para compartir', 'warning'); return; }
    const o = S.pendingOrder;
    const itemNames = (o.items || []).map(i => `${i.qty}x ${i.name}`).join(' + ');
    shareOrder(o.id, itemNames, o.total);
}

/* ══════ #5 ONE-TAP REORDER ══════ */
function oneTapReorder() {
    const user = Auth.current();
    if (!user) { toast('Inicia sesión para reordenar', 'warning'); return; }
    const orders = DB.find('orders', o => o.userId === user.id && o.status === 'delivered');
    if (!orders.length) { toast('No tienes pedidos anteriores entregados', 'info'); return; }
    const lastOrder = orders[0];
    
    lastOrder.items.forEach(item => {
        const p = DB.byId('products', item.productId);
        if (p && p.active !== false) {
            S.cart.push({ productId: item.productId, name: item.name, emoji: item.emoji, price: item.price, qty: item.qty, modifiers: {} });
        }
    });
    updateCartBadge();
    updateFloatingCart();
    toast('✅ Pedido anterior cargado en el carrito', 'success');
    showScreen('screen-cart');
}

/* ══════ FILTER BUTTONS ══════ */
function setMenuFilter(filter, btn) {
    IMP.menuFilter = filter;
    document.querySelectorAll('.menu-sort-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    
    const grid = document.getElementById('products-grid');
    if (!grid) return;
    
    const products = DB.all('products').filter(p => p.active !== false);
    if (filter === 'favorites') {
        const favs = products.filter(p => IMP.favorites.has(p.id));
        grid.innerHTML = favs.map(p => productCard(p)).join('');
    } else if (filter === 'popular') {
        grid.innerHTML = products.filter(p => p.popular).map(p => productCard(p)).join('');
    } else {
        renderProducts();
    }
}

/* ══════ CLIENT SIDE COUPONS ══════ */
function applyCouponCode() {
    const input = document.getElementById('coupon-input');
    if (!input) return;
    const code = input.value.trim().toUpperCase();
    if (!code) {
        toast('Ingresa un código de cupón', 'warning');
        return;
    }
    
    // Find coupon in DB
    const coupons = DB.all('coupons');
    const c = coupons.find(x => x.code === code && x.active !== false);
    if (!c) {
        toast('Cupón no válido o expirado ❌', 'error');
        return;
    }
    
    // Calculate discount
    const subtotal = S.cart.reduce((a, i) => a + i.price * i.qty, 0);
    const minOrder = c.minOrder || 0;
    if (subtotal < minOrder) {
        toast(`Compra mínima para este cupón: $${minOrder.toFixed(2)}`, 'warning');
        return;
    }
    
    S.appliedCoupon = c;
    renderCartTotals();
    toast(`🎉 Cupón ${code} aplicado (-${c.discountPct}%)`, 'success');
}

/* ══════ BOOT ══════ */
document.addEventListener('DOMContentLoaded', () => {
    // Ensure default coupons exist
    try {
        if (!DB.all('coupons').length) {
            const defaultCoupons = [
                { code: 'DESCUENTO10', discountPct: 10, minOrder: 5, active: true },
                { code: 'PROMO20', discountPct: 20, minOrder: 10, active: true },
                { code: 'FREE_SHIP', discountPct: 15, minOrder: 0, active: true }
            ];
            defaultCoupons.forEach(c => DB.insert('coupons', c));
        }
    } catch (e) {
        console.warn('Error seeding coupons on boot:', e);
    }

    initTheme();
    initI18n();
    registerSW();
    initPWAInstall();
    initLiveSearch();
    initFlashDeals();
    initInfiniteScroll();
    renderFavorites();
    renderSupportMessages();
});

/* ══════ CLIENT SIDE LIVE CHAT SUPPORT ══════ */
let _chatOpen = false;

function playMessageSound() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(659.25, ctx.currentTime); // E5
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1); // A5
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
    } catch {}
}

function toggleSupportChat() {
    const panel = document.getElementById('chat-support-panel');
    if (!panel) return;
    _chatOpen = !_chatOpen;
    panel.style.display = _chatOpen ? 'flex' : 'none';
    if (_chatOpen) {
        document.getElementById('chat-support-badge').style.display = 'none';
        renderSupportMessages();
        setTimeout(() => {
            const list = document.getElementById('chat-support-messages');
            if (list) list.scrollTop = list.scrollHeight;
        }, 100);
    }
}

function sendSupportMessage() {
    const input = document.getElementById('chat-support-input');
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;

    const user = Auth.current();
    const userId = user ? user.id : 'demo';
    const userName = user ? user.name : 'Invitado';

    DB.insert('support_messages', {
        userId,
        userName,
        text,
        sender: 'client',
        createdAt: Date.now()
    });

    input.value = '';
    renderSupportMessages();
    
    const list = document.getElementById('chat-support-messages');
    if (list) list.scrollTop = list.scrollHeight;
}

function renderSupportMessages() {
    const list = document.getElementById('chat-support-messages');
    if (!list) return;

    const user = Auth.current();
    const userId = user ? user.id : 'demo';

    const messages = DB.find('support_messages', m => m.userId === userId)
                       .sort((a, b) => a.createdAt - b.createdAt);

    let html = `
    <div style="background:#222; color:#ccc; font-size:12px; padding:10px; border-radius:12px; max-width:85%; align-self:flex-start; margin-bottom:4px;">
      ¡Hola! 👋 ¿En qué podemos ayudarte con tu orden hoy?
    </div>`;

    html += messages.map(m => {
        const isClient = m.sender === 'client';
        const bg = isClient ? 'var(--primary)' : '#262626';
        const color = '#fff';
        const align = isClient ? 'flex-end' : 'flex-start';
        const radius = isClient ? '12px 12px 0 12px' : '12px 12px 12px 0';
        return `
        <div style="background:${bg}; color:${color}; font-size:13px; padding:10px; border-radius:${radius}; max-width:85%; align-self:${align}; box-shadow:0 2px 6px rgba(0,0,0,0.15); word-break:break-word; margin-bottom:4px;">
          ${m.text}
        </div>
        `;
      }).join('');

    list.innerHTML = html;
}

/* ══════ REFERRAL SYSTEM HELPERS ══════ */
function copyReferralCode() {
    const input = document.getElementById('share-ref-code');
    if (!input) return;
    input.select();
    input.setSelectionRange(0, 99999);
    try {
        navigator.clipboard.writeText(input.value);
        toast('📋 ¡Código copiado al portapapeles!', 'success');
    } catch (err) {
        document.execCommand('copy');
        toast('📋 ¡Código copiado!', 'success');
    }
}

function checkReferralReward(orderId) {
    try {
        const order = DB.byId('orders', orderId);
        if (!order || !order.userId) return;

        const completedOrders = DB.find('orders', o => o.userId === order.userId && o.status === 'delivered');
        if (completedOrders.length === 1) {
            const user = DB.byId('users', order.userId);
            if (user && user.referredBy) {
                const referrer = DB.byId('users', user.referredBy);
                if (referrer) {
                    Auth.addPoints(referrer.id, 200, `Referido ${user.name} primer pedido`);
                    Auth.addPoints(user.id, 200, `Código de referido de ${referrer.name}`);
                }
            }
        }
    } catch (e) {
        console.error('Error processing referral rewards:', e);
    }
}

/* ══════ SCHEDULED ORDERS HELPERS ══════ */
function getScheduledTimeSlots() {
    const slots = [];
    const now = new Date();
    let current = new Date(now.getTime() + 30 * 60 * 1000);
    const mins = current.getMinutes();
    if (mins > 0 && mins <= 30) {
        current.setMinutes(30, 0, 0);
    } else if (mins > 30) {
        current.setHours(current.getHours() + 1, 0, 0, 0);
    }
    const end = new Date(now);
    end.setHours(23, 30, 0, 0);
    while (current <= end) {
        const startStr = current.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', hour12: true });
        const next = new Date(current.getTime() + 30 * 60 * 1000);
        const endStr = next.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', hour12: true });
        slots.push(`${startStr} - ${endStr}`);
        current.setTime(next.getTime());
    }
    return slots;
}

function switchSchedType(type) {
    S._schedType = type;
    const asapBtn = document.getElementById('sched-asap');
    const laterBtn = document.getElementById('sched-later');
    const selectWrap = document.getElementById('sched-select-wrap');
    if (!asapBtn || !laterBtn || !selectWrap) return;
    if (type === 'asap') {
        asapBtn.classList.add('active');
        laterBtn.classList.remove('active');
        selectWrap.style.display = 'none';
        S.scheduledTime = null;
    } else {
        asapBtn.classList.remove('active');
        laterBtn.classList.add('active');
        selectWrap.style.display = 'block';
        S.scheduledTime = document.getElementById('sched-time')?.value || null;
    }
}

/* ══════ GROUP CART HELPERS ══════ */
function startGroupCart() {
    const user = Auth.current();
    if (!user) {
        toast('Inicia sesión para crear un pedido grupal', 'warning');
        showScreen('screen-auth');
        return;
    }
    const code = 'GC-' + Math.random().toString(36).substring(2, 6).toUpperCase();
    S.groupCartId = code;
    DB.insert('group_carts', {
        id: code,
        hostId: user.id,
        hostName: user.name,
        items: S.cart.map(i => ({ ...i, addedBy: user.name }))
    });
    const url = new URL(window.location.href);
    url.searchParams.set('groupCart', code);
    window.history.replaceState({}, '', url);
    updateGroupCartUI();
    const link = url.href;
    try {
        navigator.clipboard.writeText(link);
        toast(`👥 Pedido Grupal ${code} creado. ¡Enlace copiado al portapapeles!`, 'success', 4000);
    } catch (e) {
        toast(`👥 Pedido Grupal ${code} creado. Enlace: ${link}`, 'success', 5000);
    }
}

function checkGroupCartParam() {
    const params = new URLSearchParams(window.location.search);
    const gc = params.get('groupCart');
    if (gc) {
        S.groupCartId = gc;
        const group = DB.byId('group_carts', gc);
        if (group) {
            const user = Auth.current();
            let memberName = user ? user.name : localStorage.getItem('qb_group_user_name');
            if (!memberName) {
                memberName = prompt('Ingresa tu nombre para unirte al pedido grupal de ' + group.hostName + ':') || 'Invitado';
                localStorage.setItem('qb_group_user_name', memberName);
            }
            toast(`👥 Te has unido al pedido grupal de ${group.hostName}`, 'success');
            S.cart = group.items || [];
            updateGroupCartUI();
            if (S.currentScreen === 'screen-cart') renderCart();
        } else {
            toast('El pedido grupal especificado ya no existe o es inválido', 'warning');
            S.groupCartId = null;
            const url = new URL(window.location.href);
            url.searchParams.delete('groupCart');
            window.history.replaceState({}, '', url);
            updateGroupCartUI();
        }
    }
}

function updateGroupCartUI() {
    const banner = document.getElementById('group-cart-banner');
    const startBtnWrap = document.getElementById('group-cart-start-btn-wrap');
    const desc = document.getElementById('group-cart-desc');
    if (S.groupCartId) {
        const group = DB.byId('group_carts', S.groupCartId);
        if (group) {
            if (banner) banner.style.display = 'block';
            if (startBtnWrap) startBtnWrap.style.display = 'none';
            if (desc) desc.textContent = `Código: ${S.groupCartId} · Anfitrión: ${group.hostName}`;
        }
    } else {
        if (banner) banner.style.display = 'none';
        if (startBtnWrap) startBtnWrap.style.display = 'block';
    }
}

function addToGroupCart(product, qty, modifiers, modifierText, price) {
    const user = Auth.current();
    const memberName = user ? user.name : (localStorage.getItem('qb_group_user_name') || 'Invitado');
    const group = DB.byId('group_carts', S.groupCartId);
    if (!group) {
        toast('El pedido grupal ya no está activo', 'error');
        leaveGroupCart();
        return;
    }
    const items = group.items || [];
    const existing = items.find(i => i.productId === product.id && i.addedBy === memberName && JSON.stringify(i.modifiers) === JSON.stringify(modifiers));
    if (existing) {
        existing.qty += qty;
    } else {
        items.push({
            productId: product.id,
            name: product.name,
            emoji: product.emoji,
            price: price || product.price,
            qty: qty,
            modifiers: modifiers,
            modifierText: modifierText,
            addedBy: memberName
        });
    }
    DB.update('group_carts', S.groupCartId, { items });
    S.cart = items;
    updateCartBadge();
    toast(`${product.emoji} ${product.name} agregado al pedido grupal`, 'success');
    if (typeof updateFloatingCart === 'function') updateFloatingCart();
}

function leaveGroupCart() {
    S.groupCartId = null;
    const url = new URL(window.location.href);
    url.searchParams.delete('groupCart');
    window.history.replaceState({}, '', url);
    S.cart = [];
    updateGroupCartUI();
    renderCart();
    toast('Saliste del pedido grupal', 'info');
}

/* ══════ ORDER CHAT HELPERS (CLIENT-DRIVER) ══════ */
function sendDriverChatMessage(orderId) {
    const input = document.getElementById('driver-chat-input');
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;
    const user = Auth.current();
    DB.insert('order_chats', {
        orderId: orderId,
        sender: 'client',
        senderName: user ? user.name : 'Cliente',
        text: text
    });
    input.value = '';
    renderDriverChat(orderId);
}

function renderDriverChat(orderId) {
    const el = document.getElementById('driver-chat-messages');
    if (!el) return;
    const messages = DB.find('order_chats', { orderId: orderId });
    el.innerHTML = messages.map(m => {
        const isClient = m.sender === 'client';
        const bg = isClient ? 'var(--primary)' : '#262626';
        const align = isClient ? 'flex-end' : 'flex-start';
        const color = '#fff';
        const radius = isClient ? '10px 10px 0 10px' : '10px 10px 10px 0';
        return `<div style="background:${bg}; color:${color}; font-size:11px; padding:6px 10px; border-radius:${radius}; max-width:85%; align-self:${align}; word-break:break-word; box-shadow:0 1px 3px rgba(0,0,0,0.2);">
            <strong>${isClient ? 'Tú' : 'Repartidor'}:</strong> ${m.text}
        </div>`;
    }).join('') || '<div style="color:#666; text-align:center; padding-top:20px; font-size:11px; width:100%;">Escribe un mensaje para iniciar el chat...</div>';
    el.scrollTop = el.scrollHeight;
}

/* ══════ DIGITAL RECEIPT & QR HELPERS ══════ */
function generateQRDataURL(text) {
    return new Promise((resolve) => {
        const temp = document.createElement('div');
        temp.style.display = 'none';
        document.body.appendChild(temp);
        
        try {
            new QRCode(temp, {
                text: text,
                width: 128,
                height: 128,
                colorDark: "#000000",
                colorLight: "#ffffff",
                correctLevel: QRCode.CorrectLevel.M
            });
            setTimeout(() => {
                const canvas = temp.querySelector('canvas');
                const dataUrl = canvas ? canvas.toDataURL('image/png') : '';
                temp.remove();
                resolve(dataUrl);
            }, 150);
        } catch (e) {
            console.error('Error generating QR code:', e);
            temp.remove();
            resolve('');
        }
    });
}

async function printOrderReceipt(orderId) {
    const order = DB.byId('orders', orderId);
    if (!order) return;
    
    toast('Generando recibo...', 'info');
    
    const qrText = `https://quickbite.ve/orders/verify?id=${order.id}&total=${order.total.toFixed(2)}`;
    const qrImageSrc = await generateQRDataURL(qrText);
    
    const methodLabel = { pago_movil: 'Pago Móvil', transferencia: 'Transferencia', efectivo: 'Efectivo' };
    const statusLabel = { pending: 'Pendiente verificación', approved: 'Aprobado', rejected: 'Rechazado' };
    
    const receiptHTML = `
    <html>
    <head>
      <title>Factura #${order.id}</title>
      <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;700;800&display=swap" rel="stylesheet" />
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          font-family: 'Outfit', sans-serif;
          background: #f8fafc;
          color: #1e293b;
          padding: 30px;
          max-width: 480px;
          margin: 0 auto;
        }
        .invoice-box {
          background: #fff;
          border-radius: 16px;
          padding: 24px;
          box-shadow: 0 4px 20px rgba(0,0,0,0.05);
          border: 1px solid #e2e8f0;
        }
        .header {
          text-align: center;
          margin-bottom: 20px;
        }
        .logo {
          font-size: 28px;
          font-weight: 800;
          color: #C8102E;
          display: inline-block;
          margin-bottom: 4px;
        }
        .title {
          font-size: 14px;
          color: #64748b;
          text-transform: uppercase;
          letter-spacing: 1px;
        }
        .divider {
          border-top: 1.5px dashed #e2e8f0;
          margin: 16px 0;
        }
        .row {
          display: flex;
          justify-content: space-between;
          font-size: 13px;
          margin-bottom: 8px;
          color: #475569;
        }
        .row strong {
          color: #0f172a;
        }
        .item-row {
          display: flex;
          justify-content: space-between;
          font-size: 14px;
          margin-bottom: 6px;
        }
        .item-name {
          font-weight: 600;
          color: #1e293b;
        }
        .total-row {
          display: flex;
          justify-content: space-between;
          font-size: 18px;
          font-weight: 800;
          color: #0f172a;
          margin-top: 10px;
        }
        .qr-container {
          text-align: center;
          margin-top: 20px;
        }
        .qr-container img {
          border: 1px solid #e2e8f0;
          padding: 6px;
          border-radius: 8px;
          background: #fff;
          width: 120px;
          height: 120px;
        }
        .footer {
          text-align: center;
          font-size: 12px;
          color: #94a3b8;
          margin-top: 20px;
          line-height: 1.5;
        }
        .badge {
          font-size: 11px;
          font-weight: 700;
          padding: 3px 8px;
          border-radius: 6px;
          text-transform: uppercase;
        }
        .badge-approved { background: #dcfce7; color: #166534; }
        .badge-pending { background: #fef9c3; color: #854d0e; }
        .badge-rejected { background: #fee2e2; color: #991b1b; }
      </style>
    </head>
    <body onload="window.print(); window.close();">
      <div class="invoice-box">
        <div class="header">
          <span class="logo">⚡ QUICKBITE</span>
          <div class="title">Factura Comercial Simplificada</div>
        </div>
        
        <div class="row"><span>Código de Factura:</span><strong>#${order.id}</strong></div>
        <div class="row"><span>Fecha de Emisión:</span><span>${new Date(order.createdAt).toLocaleString('es-VE')}</span></div>
        <div class="row"><span>Cliente:</span><span>${order.userName}</span></div>
        <div class="row"><span>Tipo de Pedido:</span><span>${order.orderType === 'delivery' ? '🛵 Delivery' : '🏪 Pick-up'}</span></div>
        
        <div class="divider"></div>
        
        <div style="margin-bottom: 12px; font-weight: 700; font-size: 12px; color: #64748b; text-transform: uppercase;">Detalle de Consumo</div>
        ${(order.items || []).map(i => `
        <div class="item-row">
          <span>${i.qty}x <span class="item-name">${i.name}</span></span>
          <strong>$${(i.price * i.qty).toFixed(2)}</strong>
        </div>`).join('')}
        
        <div class="divider"></div>
        
        <div class="row"><span>Subtotal:</span><span>$${order.subtotal.toFixed(2)}</span></div>
        ${order.deliveryFee > 0 ? `<div class="row"><span>Envío:</span><span>$${order.deliveryFee.toFixed(2)}</span></div>` : ''}
        ${order.discount > 0 ? `<div class="row"><span>Descuento:</span><span style="color:#ef4444;">-$${order.discount.toFixed(2)}</span></div>` : ''}
        
        <div class="divider"></div>
        
        <div class="total-row">
          <span>Total Pagado:</span>
          <span style="color:#C8102E;">$${order.total.toFixed(2)}</span>
        </div>
        
        <div class="divider"></div>
        
        <div class="row"><span>Método de Pago:</span><strong>${methodLabel[order.paymentMethod] || order.paymentMethod}</strong></div>
        <div class="row">
          <span>Estado del Pago:</span>
          <span class="badge badge-${order.paymentStatus}">${statusLabel[order.paymentStatus] || order.paymentStatus}</span>
        </div>
        
        ${qrImageSrc ? `
        <div class="qr-container">
          <img src="${qrImageSrc}" alt="Verificación QR" />
          <div style="font-size: 10px; color: #94a3b8; margin-top: 6px;">Escanea para verificar la autenticidad</div>
        </div>` : ''}
        
        <div class="footer">
          <strong>¡Muchas gracias por su compra!</strong><br />
          QuickBite – El sabor que amas, cuando quieras.<br />
          www.quickbite.ve
        </div>
      </div>
    </body>
    </html>`;
    
    const w = window.open('', '_blank', 'width=540,height=720');
    if (w) {
      w.document.write(receiptHTML);
      w.document.close();
    }
}

/* ══════ OFFLINE QUEUE & SYNC HELPERS ══════ */
function queueOfflineOrder(total, method) {
    const user = Auth.current();
    const orderId = 'QOB-' + (DB.setting('orderCounter') || 4600 + Math.floor(Math.random() * 100));
    const subtotal = S.cart.reduce((a, i) => a + i.price * i.qty, 0);
    const deliveryFee = S.orderType === 'delivery' ? (S.deliveryFee || 2.50) : 0;
    const discount = S.promoDiscount || 0;

    const queuedOrder = {
        id: orderId,
        userId: user ? user.id : 'demo',
        userName: user ? user.name : 'Invitado',
        userPhone: user ? user.phone : '',
        items: S.cart.map(i => ({
            productId: i.productId,
            name: i.name,
            emoji: i.emoji,
            qty: i.qty,
            price: i.price,
            subtotal: i.price * i.qty,
            addedBy: i.addedBy || null
        })),
        subtotal,
        deliveryFee,
        discount,
        total: parseFloat(total),
        orderType: S.orderType,
        deliveryAddress: S.orderType === 'delivery' ? S.deliveryAddress : null,
        paymentMethod: method,
        status: 'offline_pending',
        createdAt: Date.now()
    };

    DB.insert('queued_orders', queuedOrder);

    // Clear cart and state
    S.cart = [];
    S.promoDiscount = 0;
    S.useLoyaltyPts = false;
    S.freeDeliveryReward = false;
    updateCartBadge();
    closePaymentModal();
    
    showOfflineSuccessModal(queuedOrder);
}

function showOfflineSuccessModal(order) {
    const modal = document.getElementById('confirm-modal');
    if (!modal) return;
    modal.innerHTML = `
    <div class="modal-backdrop" onclick="closeConfirmModal()"></div>
    <div class="confirm-sheet" style="text-align:center; padding:30px; border-radius:24px; background:#1a1a1a; border:1px solid #333; max-width:400px; margin:20px auto; position:relative; z-index:1001; box-shadow:0 10px 30px rgba(0,0,0,0.5);">
      <span style="font-size:56px; display:block; margin-bottom:12px;">📶</span>
      <h3 style="color:#E3B23C; font-size:20px; font-weight:800; margin-bottom:10px;">Pedido Guardado en Cola</h3>
      <p style="font-size:13px; color:#ccc; margin-top:10px; line-height:1.5; margin-bottom:15px;">
        Actualmente estás <strong>sin conexión a internet</strong>.<br/>
        Hemos guardado tu pedido de forma segura en tu dispositivo. Se enviará automáticamente a la cocina cuando recuperes la conexión.
      </p>
      <div style="background:#222; border-radius:12px; padding:12px; margin:16px 0; text-align:left; font-size:12px; color:#aaa; border:1px solid #2d2d2d; line-height:1.5;">
        <strong>Pedido temporal:</strong> #${order.id}<br/>
        <strong>Total:</strong> $${order.total.toFixed(2)}<br/>
        <strong>Productos:</strong> ${order.items.map(i => `${i.qty}x ${i.name}`).join(', ')}
      </div>
      <button class="btn-primary w-full" onclick="closeConfirmModal()" style="border-radius:12px; padding:12px; font-weight:700; background:linear-gradient(135deg,#C8102E,#7A0D1C); color:#fff; border:none; cursor:pointer; font-family:'Outfit';">Entendido</button>
    </div>`;
    modal.classList.add('open');
}

function closeConfirmModal() {
    const modal = document.getElementById('confirm-modal');
    if (modal) modal.classList.remove('open');
    showScreen('screen-orders');
}

async function syncQueuedOrders() {
    const queued = DB.all('queued_orders');
    if (!queued.length) return;
    
    toast('📶 ¡Conexión restaurada! Sincronizando pedidos en cola...', 'info', 4000);
    
    for (const qo of queued) {
        const realOrderId = DB.nextOrderId();
        
        DB.insert('orders', {
            id: realOrderId,
            userId: qo.userId,
            userName: qo.userName,
            userPhone: qo.userPhone,
            items: qo.items,
            subtotal: qo.subtotal,
            deliveryFee: qo.deliveryFee,
            discount: qo.discount,
            total: qo.total,
            orderType: qo.orderType,
            deliveryAddress: qo.deliveryAddress ? { address: qo.deliveryAddress } : null,
            paymentMethod: qo.paymentMethod,
            paymentStatus: qo.paymentMethod === 'efectivo' ? 'approved' : 'pending',
            status: 'pending',
            createdAt: Date.now()
        });
        
        DB.remove('queued_orders', qo.id);
        
        toast(`✅ Pedido #${realOrderId} enviado con éxito a cocina`, 'success', 5000);
    }
    
    if (S.currentScreen === 'screen-orders') renderOrders();
}

window.addEventListener('online', syncQueuedOrders);
