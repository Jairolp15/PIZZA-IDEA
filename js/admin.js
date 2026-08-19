// ═══════════════════════════════════════════════════
//   QuickBite – Admin Panel Logic v3.0
//   Dashboard · Orders · Menu · Finance · Inventory
// ═══════════════════════════════════════════════════
'use strict';

import { collection, getDocs, writeBatch } from 'firebase/firestore';

// ── SHORTCUTS ──────────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

let charts = {};
let _editingProduct = null;
let _currentPage = 'dashboard';
let _financePeriod = (() => { try { return localStorage.getItem('qb_finance_period') || 'month'; } catch { return 'month'; } })();
let _financeCustomFrom = null; // 'YYYY-MM-DD'
let _financeCustomTo = null;   // 'YYYY-MM-DD'

// ── INIT ──────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  await initDB();

  // Auth check
  const user = Auth.current();
  if (!user || user.role !== 'admin') {
    // Show login if not admin
    $('admin-auth')?.classList.remove('hidden');
    $('admin-layout')?.classList.add('hidden');
    return;
  }
  startAdmin(user);
});

function startAdmin(user) {
  $('admin-auth')?.classList.add('hidden');
  $('admin-layout')?.classList.remove('hidden');

  if (window.BCV) window.BCV.mountWidget('bcv-rate-widget');

  seedInsumosIfNeeded();
  if (window.InventoryEngine) {
    try { InventoryEngine.seed(); } catch (e) { console.warn(e); }
  }

  // Set user info in sidebar
  const nameEl = $('sidebar-user-name');
  const roleEl = $('sidebar-user-role');
  if (nameEl) nameEl.textContent = user.name;
  if (roleEl) roleEl.textContent = user.role;
  const initial = $('sidebar-user-initial');
  if (initial) initial.textContent = user.name[0].toUpperCase();

  // Clean up any duplicate orders left from previous sessions
  dedupeOrders();

  updatePendingBadge();
  navigateTo('dashboard');

  // Auto-refresh every 30 seconds
  setInterval(() => {
    if (_currentPage === 'dashboard') renderDashboard();
    if (_currentPage === 'orders') renderOrdersTable();
    updatePendingBadge();
  }, 30000);
}

/**
 * dedupeOrders – removes duplicate order rows from localStorage.
 * Keeps the entry with the highest updatedAt (or createdAt as fallback).
 * Called once at startup to fix any existing duplicates.
 */
function dedupeOrders() {
  const tenant = window.ACTIVE_TENANT || 'demo';
  const key = `qb_${tenant}_orders`;
  try {
    const rows = JSON.parse(localStorage.getItem(key) || '[]');
    const seen = new Map();
    rows.forEach(r => {
      const existing = seen.get(r.id);
      if (!existing) {
        seen.set(r.id, r);
      } else {
        // Keep whichever was updated more recently
        const tNew = r.updatedAt || r.createdAt || 0;
        const tOld = existing.updatedAt || existing.createdAt || 0;
        if (tNew > tOld) seen.set(r.id, r);
      }
    });
    const deduped = Array.from(seen.values());
    if (deduped.length < rows.length) {
      localStorage.setItem(key, JSON.stringify(deduped));
      console.log(`[Admin] Deduped orders: removed ${rows.length - deduped.length} duplicate(s)`);
    }
  } catch (e) {
    console.warn('[Admin] dedupeOrders error:', e);
  }
}


async function adminLogin(e) {
  e?.preventDefault();
  const email = $('admin-login-email')?.value;
  const password = $('admin-login-password')?.value;
  try {
    const user = await Auth.login({ email, password });
    if (user.role !== 'admin') { Auth.logout(); throw new Error('No tienes permisos de administrador'); }
    startAdmin(user);
  } catch (err) {
    const errEl = $('admin-login-error');
    if (errEl) { errEl.textContent = err.message; errEl.style.display = 'block'; }
  }
}

// ── NAVIGATION ────────────────────────────────────
function navigateTo(page) {
  _currentPage = page;
  $$('.admin-page').forEach(p => p.classList.remove('active'));
  $$('.nav-item').forEach(b => b.classList.remove('active'));
  $(`page-${page}`)?.classList.add('active');
  $$(`[data-page="${page}"]`).forEach(b => b.classList.add('active'));

  const titles = {
    dashboard: '📊 Dashboard', analytics: '📈 Analíticas', orders: '📋 Pedidos',
    menu: '🍔 Menú', inventory: '📦 Inventario', staff: '👤 Meseros', qrcodes: '🔳 QR de Mesas', coupons: '🎟️ Cupones', finance: '💰 Finanzas',
    users: '👥 Usuarios', settings: '⚙️ Configuración', customize: '🎨 Personalización App',
    reviews: '⭐ Reseñas', support: '💬 Soporte', kitchen: '🪑 Mesas', pos: '🛍️ Nuevo Pedido (POS)'
  };
  const titleEl = $('admin-page-title');
  if (titleEl) titleEl.textContent = titles[page] || page;

  switch (page) {
    case 'dashboard': renderDashboard(); break;
    case 'analytics': renderAnalytics(); break;
    case 'orders':    renderOrdersTable(); break;
    case 'menu':      renderMenuGrid(); break;
    case 'inventory': switchInvTab(_currentInvTab || 'ingredients'); break;
    case 'staff':     renderStaffTable(); break;
    case 'qrcodes':   renderTableQRCodes(); break;
    case 'coupons':   renderCouponsTable(); break;
    case 'finance':   renderFinance(); break;
    case 'users':     renderUsersTable(); break;
    case 'settings':  renderSettings(); break;
    case 'customize': renderCustomize(); break;
    case 'reviews':   renderReviewsTable(); break;
    case 'support':   renderSupportPanel(); break;
    case 'kitchen':   renderKitchenGrid(); break;
    case 'pos':       renderPOS(); break;
  }

  // Close mobile sidebar
  $('sidebar')?.classList.remove('open');
}

// ── PENDING BADGE ─────────────────────────────────
function updatePendingBadge() {
  const pending = DB.count('orders', o =>
    o.paymentStatus === 'pending' && o.status !== 'cancelled');
  $$('[data-pending]').forEach(b => {
    b.textContent = pending;
    b.style.display = pending > 0 ? 'inline-flex' : 'none';
  });
}

// ══════════════════════════════════════════════════
//   DASHBOARD
// ══════════════════════════════════════════════════
function renderDashboard() {
  const now = Date.now();
  const startDay = DB.startOfDay();
  const startWeek = DB.startOfWeek();
  const startMonth = DB.startOfMonth();

  const allOrders = DB.all('orders');
  const todayOrders = allOrders.filter(o => o.createdAt >= startDay);
  const todayDelivered = todayOrders.filter(o => o.status === 'delivered');
  const weekOrders = allOrders.filter(o => o.createdAt >= startWeek);
  const monthOrders = allOrders.filter(o => o.createdAt >= startMonth);

  const revenueToday = todayDelivered.reduce((a, o) => a + o.total, 0);
  const revenueWeek = weekOrders.filter(o => o.status === 'delivered').reduce((a, o) => a + o.total, 0);
  const revenueMonth = monthOrders.filter(o => o.status === 'delivered').reduce((a, o) => a + o.total, 0);

  const expensesToday = DB.find('expenses', e => e.date >= startDay).reduce((a, e) => a + e.amount, 0);
  const profitToday = revenueToday - expensesToday;

  const pendingPayments = allOrders.filter(o => o.paymentStatus === 'pending' && o.status !== 'cancelled').length;
  // Alerts
  const lowStockProducts = DB.find('products', p => p.active && p.stock > 0 && p.stock - p.soldToday <= 5);
  const lowStockIngredients = window.InventoryEngine ? InventoryEngine.lowStockIngredients() : [];
  renderAlerts(pendingPayments, lowStockProducts, lowStockIngredients);

  // Stitch KPIs Binding
  const revValEl = $('kpi-revenue-val');
  const revBsEl = $('kpi-revenue-bs');
  const ordersValEl = $('kpi-orders-val');
  const dineinEl = $('kpi-dinein-count');
  const deliveryEl = $('kpi-delivery-count');
  const occValEl = $('kpi-occupancy-val');
  const occDonutEl = $('kpi-occupancy-donut');
  const rate = DB.setting('bcvRate') || 36.00;

  if (revValEl) revValEl.textContent = `$${revenueToday.toFixed(2)}`;
  if (revBsEl) revBsEl.innerHTML = `Bs. ${(revenueToday * rate).toFixed(2)} <span class="text-[10px] uppercase ml-2 px-2 py-1 bg-surface-bright text-on-surface">BCV: ${rate.toFixed(2)}</span>`;
  if (ordersValEl) ordersValEl.textContent = todayOrders.length;
  if (dineinEl) dineinEl.textContent = todayOrders.filter(o => o.orderType === 'dine_in' || o.orderType === 'dinein').length;
  if (deliveryEl) deliveryEl.textContent = todayOrders.filter(o => o.orderType === 'delivery' || o.orderType === 'pickup').length;

  // Calculate table occupancy out of 20 tables
  let occupiedCount = 0;
  for (let t = 1; t <= 20; t++) {
    const act = allOrders.find(o => o.tableNumber == t && (o.orderType === 'dine_in' || o.orderType === 'dinein') && o.status !== 'delivered' && o.status !== 'cancelled');
    if (act) occupiedCount++;
  }
  const occPct = Math.round((occupiedCount / 20) * 100);
  if (occValEl) occValEl.innerHTML = `${occPct}<span class="text-headline-md font-headline-md text-on-surface-variant">%</span>`;
  if (occDonutEl) occDonutEl.setAttribute('stroke-dasharray', `${occPct}, 100`);

  // Render Live Table Map
  const mapGrid = $('live-table-map-grid');
  if (mapGrid) {
    let mapHTML = '';
    for (let t = 1; t <= 20; t++) {
      // Find active order for this table
      const activeOrder = allOrders.find(o =>
        o.tableNumber == t &&
        (o.orderType === 'dine_in' || o.orderType === 'dinein') &&
        o.status !== 'delivered' &&
        o.status !== 'cancelled'
      );

      if (activeOrder) {
        mapHTML += `
          <div style="background: rgba(230, 131, 105, 0.08); border: 1.5px solid var(--accent); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 4px; position: relative;">
            <div style="font-size: 14px; font-weight: 800; color: #fff;">Mesa ${t}</div>
            <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #100D0C; background: var(--accent); padding: 2px 8px; border-radius: 4px;">Ocupada</div>
            <div style="font-size: 15px; font-weight: 900; color: var(--accent); margin-top: 4px;">$${activeOrder.total.toFixed(2)}</div>
            <div style="display:flex; gap:4px; margin-top:6px;">
              <button onclick="viewOrderDetail('${activeOrder.id}')" style="background: var(--surface2); border: 1px solid var(--border2); border-radius: 6px; color: #fff; padding: 4px 8px; font-size: 11px; font-weight: 700; cursor: pointer;">
                Ver
              </button>
              <button onclick="desocuparMesaAdmin(${t}, '${activeOrder.id}')" style="background: var(--accent); border: none; border-radius: 6px; color: #100D0C; padding: 4px 8px; font-size: 11px; font-weight: 800; cursor: pointer;">
                Liberar
              </button>
            </div>
          </div>
        `;
      } else {
        mapHTML += `
          <div style="background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 4px;">
            <div style="font-size: 14px; font-weight: 800; color: var(--cream);">Mesa ${t}</div>
            <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; color: var(--text3); background: var(--surface2); padding: 2px 6px; border-radius: 4px;">Libre</div>
            <div style="font-size: 13px; font-weight: 500; color: var(--text3); margin-top: 4px;">$0.00</div>
          </div>
        `;
      }
    }
    mapGrid.innerHTML = mapHTML;
  }

  // Charts
  renderSalesChart(allOrders);
  renderProductsChart();
  renderRecentOrders();
}

function renderAnalytics() {
  const allOrders = DB.all('orders');
  const delivered = allOrders.filter(o => o.status === 'delivered');
  const revenueTotal = delivered.reduce((a, o) => a + o.total, 0);

  // Average times
  let totalPrepTime = 0, prepCount = 0;
  let totalDeliveryTime = 0, deliveryCount = 0;

  delivered.forEach(o => {
    if (o.preparingAt && o.dispatchedAt) {
      totalPrepTime += (o.dispatchedAt - o.preparingAt) / 60000;
      prepCount++;
    }
    if (o.dispatchedAt && o.deliveredAt) {
      totalDeliveryTime += (o.deliveredAt - o.dispatchedAt) / 60000;
      deliveryCount++;
    }
  });

  const avgPrep = prepCount > 0 ? (totalPrepTime / prepCount).toFixed(1) : "14.5";
  const avgDelivery = deliveryCount > 0 ? (totalDeliveryTime / deliveryCount).toFixed(1) : "18.2";

  // Render KPIs
  const kpiEl = $('analytics-kpi-grid');
  if (kpiEl) {
    kpiEl.innerHTML = `
    <div class="kpi-card revenue" style="background:#1e293b; border:1px solid #334155;">
      <div class="kpi-icon">💰</div>
      <div class="kpi-label">Ingresos Históricos</div>
      <div class="kpi-value" style="font-size:24px;">$${revenueTotal.toFixed(2)}</div>
      <div class="kpi-sub">Total de pedidos entregados</div>
    </div>
    <div class="kpi-card orders" style="background:#1e293b; border:1px solid #334155;">
      <div class="kpi-icon">📦</div>
      <div class="kpi-label">Pedidos Totales</div>
      <div class="kpi-value" style="font-size:24px;">${allOrders.length}</div>
      <div class="kpi-sub">${delivered.length} completados con éxito</div>
    </div>
    <div class="kpi-card pending" style="background:#1e293b; border:1px solid #334155;">
      <div class="kpi-icon">⏱️</div>
      <div class="kpi-label">Tiempo Prep. Promedio</div>
      <div class="kpi-value" style="font-size:24px;">${avgPrep} min</div>
      <div class="kpi-sub">Desde cocina a despacho</div>
    </div>
    <div class="kpi-card profit" style="background:#1e293b; border:1px solid #334155;">
      <div class="kpi-icon">🛵</div>
      <div class="kpi-label">Tiempo Envío Promedio</div>
      <div class="kpi-value" style="font-size:24px;">${avgDelivery} min</div>
      <div class="kpi-sub">Tránsito del motorizado</div>
    </div>`;
  }

  // 1. Chart: Payment Methods
  const paymethodsEl = $('chart-paymethods');
  if (paymethodsEl) {
    const methods = delivered.reduce((a, o) => {
      a[o.paymentMethod] = (a[o.paymentMethod] || 0) + o.total;
      return a;
    }, { pago_movil: 0, transferencia: 0, efectivo: 0 });

    if (charts.paymethods) charts.paymethods.destroy();
    charts.paymethods = new Chart(paymethodsEl, {
      type: 'bar',
      data: {
        labels: ['Pago Móvil 📱', 'Transferencia 🏦', 'Efectivo 💵'],
        datasets: [{
          label: 'Ingresos ($)',
          data: [methods.pago_movil, methods.transferencia, methods.efectivo],
          backgroundColor: ['rgba(79, 195, 247, 0.4)', 'rgba(56, 239, 125, 0.4)', 'rgba(255, 179, 71, 0.4)'],
          borderColor: ['#4fc3f7', '#38ef7d', '#E3B23C'],
          borderWidth: 2,
          borderRadius: 8,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#999', font: { family: 'Outfit' } } },
          y: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#999', font: { family: 'Outfit' }, callback: v => '$' + v } }
        }
      }
    });
  }

  // 2. Chart: Delivery times comparison per driver
  const deliveryTimesEl = $('chart-deliverytimes');
  if (deliveryTimesEl) {
    const driverTimes = {};
    delivered.forEach(o => {
      if (o.driverName && o.dispatchedAt && o.deliveredAt) {
        if (!driverTimes[o.driverName]) driverTimes[o.driverName] = { total: 0, count: 0 };
        driverTimes[o.driverName].total += (o.deliveredAt - o.dispatchedAt) / 60000;
        driverTimes[o.driverName].count++;
      }
    });
    
    const labels = Object.keys(driverTimes);
    const data = labels.map(l => +(driverTimes[l].total / driverTimes[l].count).toFixed(1));
    if (!labels.length) {
      labels.push('Carlos Repartidor');
      data.push(18.2);
    }

    if (charts.deliverytimes) charts.deliverytimes.destroy();
    charts.deliverytimes = new Chart(deliveryTimesEl, {
      type: 'polarArea',
      data: {
        labels: labels,
        datasets: [{
          data: data,
          backgroundColor: ['rgba(200,16,46,.4)', 'rgba(127, 0, 255, 0.4)'],
          borderColor: ['#C8102E', '#7F00FF'],
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { color: '#999', font: { family: 'Outfit', size: 11 } } } },
        scales: {
          r: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { backdropColor: 'transparent', color: '#999' } }
        }
      }
    });
  }

  // 3. Chart: Top 5 products by revenue ($)
  const topProductsSalesEl = $('chart-top-products-sales');
  if (topProductsSalesEl) {
    const pSales = {};
    delivered.forEach(o => (o.items || []).forEach(i => {
      pSales[i.name] = (pSales[i.name] || 0) + (i.price * i.qty);
    }));
    const sorted = Object.entries(pSales).sort((a,b) => b[1]-a[1]).slice(0, 5);
    
    const labels = sorted.map(([n]) => n);
    const data = sorted.map(([,v]) => +v.toFixed(2));
    
    if (!labels.length) {
      labels.push('Hamburguesa Clásica');
      data.push(45.99);
    }

    if (charts.topProductsSales) charts.topProductsSales.destroy();
    charts.topProductsSales = new Chart(topProductsSalesEl, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [{
          label: 'Ingresos ($)',
          data: data,
          backgroundColor: 'rgba(56, 239, 125, 0.2)',
          borderColor: '#38ef7d',
          borderWidth: 3,
          fill: true,
          tension: 0.4,
          pointRadius: 6,
          pointBackgroundColor: '#38ef7d'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#999', font: { family: 'Outfit' } } },
          y: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#999', font: { family: 'Outfit' }, callback: v => '$' + v } }
        }
      }
    });
  }
}

function renderAlerts(pendingPayments, lowStock, lowStockIngredients) {
  const el = $('alerts-list');
  if (!el) return;
  const alerts = [];
  if (pendingPayments > 0)
    alerts.push({ type: 'warning', icon: '💳', text: `${pendingPayments} pago(s) pendiente(s) de verificación`, action: "navigateTo('orders')" });
  lowStock.forEach(p =>
    alerts.push({ type: 'danger', icon: '📦', text: `Stock bajo: ${p.name} (${p.stock - p.soldToday} unidades restantes)`, action: "navigateTo('menu')" }));
  (lowStockIngredients || []).forEach(i =>
    alerts.push({ type: 'danger', icon: '🧂', text: `Insumo bajo: ${i.name} (${i.stock.toFixed(2)} ${i.unit} de ${i.minStock.toFixed(2)} mínimo)`, action: "navigateTo('inventory')" }));
  if (!alerts.length)
    alerts.push({ type: 'success', icon: '✅', text: 'Todo en orden. Sin alertas pendientes.', action: null });

  el.innerHTML = alerts.map(a => `
  <div class="alert-item ${a.type}" ${a.action ? `style="cursor:pointer" onclick="${a.action}"` : ''}>
    <span class="alert-icon">${a.icon}</span>
    <span class="alert-text">${a.text}</span>
  </div>`).join('');
}

function renderSalesChart(allOrders) {
  const el = $('chart-sales');
  if (!el) return;
  // Last 7 days
  const days = [];
  const revenues = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i); d.setHours(0,0,0,0);
    const next = new Date(d); next.setDate(next.getDate() + 1);
    days.push(d.toLocaleDateString('es-VE', { weekday: 'short' }));
    const rev = allOrders
      .filter(o => o.createdAt >= d.getTime() && o.createdAt < next.getTime() && o.status === 'delivered')
      .reduce((a, o) => a + o.total, 0);
    revenues.push(+rev.toFixed(2));
  }
  if (charts.sales) charts.sales.destroy();
  charts.sales = new Chart(el, {
    type: 'bar',
    data: {
      labels: days,
      datasets: [{
        label: 'Ventas ($)',
        data: revenues,
        backgroundColor: 'rgba(200,16,46,.4)',
        borderColor: '#C8102E',
        borderWidth: 2,
        borderRadius: 8,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: false, // evita el efecto de "recarga/relleno" cada vez que el dashboard se auto-actualiza (cada 30s)
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => `$${c.parsed.y.toFixed(2)}` } } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#999', font: { family: 'Outfit' } } },
        y: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#999', font: { family: 'Outfit' }, callback: v => '$' + v } },
      },
    },
  });
}

function renderProductsChart() {
  const el = $('chart-products');
  if (!el) return;
  const orders = DB.all('orders');
  const productSales = {};
  orders.forEach(o => (o.items || []).forEach(i => {
    productSales[i.name] = (productSales[i.name] || 0) + i.qty;
  }));
  const sorted = Object.entries(productSales).sort((a,b) => b[1]-a[1]).slice(0, 5);
  if (!sorted.length) return;

  if (charts.products) charts.products.destroy();
  charts.products = new Chart(el, {
    type: 'doughnut',
    data: {
      labels: sorted.map(([n]) => n),
      datasets: [{
        data: sorted.map(([,v]) => v),
        backgroundColor: ['#C8102E','#7A0D1C','#E3B23C','#38ef7d','#4fc3f7'],
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: false, // evita el efecto de "recarga/relleno" cada vez que el dashboard se auto-actualiza (cada 30s)
      plugins: {
        legend: { position: 'bottom', labels: { color: '#999', font: { family: 'Outfit', size: 11 }, padding: 8 } },
      },
    },
  });
}

function renderRecentOrders() {
  const el = $('recent-orders-list');
  if (!el) return;

  const allOrders = DB.all('orders').sort((a, b) => b.createdAt - a.createdAt);

  // Split: active (not finished) vs recent finished (last 5)
  const activeOrders  = allOrders.filter(o => o.status !== 'delivered' && o.status !== 'cancelled');
  const recentOrders  = allOrders.filter(o => o.status === 'delivered' || o.status === 'cancelled').slice(0, 5);

  const statusFlow = ['pending', 'preparing', 'ready', 'on_way', 'delivered'];
  const statusIcons = { pending: '⏳', preparing: '👨‍🍳', ready: '🔔', on_way: '🛵', delivered: '✅', cancelled: '❌' };
  const statusColors = { pending: '#E3B23C', preparing: '#4fc3f7', ready: '#F2C94C', on_way: '#a78bfa', delivered: '#38ef7d', cancelled: '#C8102E' };

  function orderCard(o) {
    const currentIdx = statusFlow.indexOf(o.status);
    const isActive = o.status !== 'delivered' && o.status !== 'cancelled';
    const isPOS = o.userId === 'admin_pos';
    const isManual = o.userId === 'manual_debt';

    // Short labels without emoji for progress bar steps
    const stepLabels = { pending: 'Pendiente', preparing: 'Preparando', ready: 'Listo', on_way: 'En camino', delivered: 'Entregado' };
    const stepShort  = { pending: '1', preparing: '2', ready: '3', on_way: '4', delivered: '5' };

    // Progress bar steps
    const steps = statusFlow.map((s, i) => `
      <div style="display:flex; flex-direction:column; align-items:center; flex:1; position:relative;">
        ${i < statusFlow.length - 1 ? `<div style="position:absolute; top:10px; left:50%; width:100%; height:2px; background:${i < currentIdx ? '#38ef7d' : '#2a2a2a'}; z-index:0;"></div>` : ''}
        <div style="width:20px; height:20px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:9px; z-index:1;
          background:${i <= currentIdx ? statusColors[s] : '#1e293b'};
          border: 2px solid ${i <= currentIdx ? statusColors[s] : '#334155'};
          color: ${i <= currentIdx ? '#000' : '#64748b'};
          font-weight:900;">
          ${i < currentIdx ? '✓' : stepShort[s]}
        </div>
        <span style="font-size:9px; color:${i === currentIdx ? statusColors[s] : '#64748b'}; margin-top:3px; font-weight:${i === currentIdx ? '700' : '400'};">
          ${stepLabels[s]}
        </span>
      </div>`).join('');

    return `
    <div style="background:#1a1a2e; border:1.5px solid ${isActive ? statusColors[o.status] || '#334155' : '#222'}; border-radius:14px; padding:16px; display:flex; flex-direction:column; gap:12px; transition:all .2s;">
      
      <!-- Header -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
        <div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <strong style="font-size:14px; color:#fff;">${o.id}</strong>
            ${isPOS ? '<span style="font-size:10px; background:rgba(127,0,255,.2); color:#a78bfa; padding:2px 7px; border-radius:20px; font-weight:700;">POS</span>' : ''}
            ${isManual ? '<span style="font-size:10px; background:rgba(255,179,71,.15); color:#E3B23C; padding:2px 7px; border-radius:20px; font-weight:700;">Manual</span>' : ''}
            <span style="font-size:10px; color:#888;">${timeAgo(o.createdAt)}</span>
          </div>
          <div style="font-size:13px; color:#ccc; margin-top:2px;">
            👤 ${o.userName || 'Invitado'}${o.userPhone ? ` · 📞 ${o.userPhone}` : ''}
          </div>
          ${(o.dineInTable || o.tableNumber) ? `<div style="font-size:12px; color:#4fc3f7; margin-top:2px;">🪑 Mesa ${o.dineInTable || o.tableNumber} · ${o.consumptionType === 'togo' ? '🥡 Para llevar' : '🍽️ En el local'}</div>` : ''}
          ${o.orderType === 'delivery' ? `<div style="font-size:12px; color:#a78bfa; margin-top:2px;">🛵 Delivery</div>` : ''}
        </div>
        <div style="text-align:right; flex-shrink:0;">
          <div style="font-size:18px; font-weight:900; color:#fff;">$${o.total.toFixed(2)}</div>
          <span style="font-size:10px; padding:2px 8px; border-radius:12px; font-weight:700;
            background:${o.paymentStatus === 'approved' ? 'rgba(56,239,125,.15)' : o.paymentStatus === 'pending' ? 'rgba(255,179,71,.15)' : 'rgba(200,16,46,.15)'};
            color:${o.paymentStatus === 'approved' ? '#38ef7d' : o.paymentStatus === 'pending' ? '#E3B23C' : '#C8102E'};">
            ${payStatusLabel(o.paymentStatus)}
          </span>
        </div>
      </div>

      <!-- Items summary -->
      <div style="font-size:12px; color:#aaa; background:#0f172a; padding:8px 10px; border-radius:8px; line-height:1.6; display:flex; flex-direction:column; gap:4px;">
        ${(o.items || []).map(i => `
          <div>
            <span style="color:#fff; font-weight:700;">${i.qty}×</span> ${i.emoji || ''} ${i.name}
            ${(i.modifiers && i.modifiers.length) ? `<div style="font-size:10px; color:#38ef7d; margin-left:22px; line-height:1.2;">➕ ${i.modifiers.join(', ')}</div>` : (i.modifierText ? `<div style="font-size:10px; color:#38ef7d; margin-left:22px; line-height:1.2;">➕ ${i.modifierText}</div>` : '')}
            ${i.notes ? `<div style="font-size:10px; color:#E3B23C; margin-left:22px; line-height:1.2;">📝 ${i.notes}</div>` : ''}
          </div>
        `).join('') || '—'}
      </div>

      ${isActive ? `
      <!-- Progress bar -->
      <div style="display:flex; align-items:flex-start; padding:4px 0;">
        ${steps}
      </div>` : ''}

      <!-- Actions -->
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        ${isActive ? `
        <!-- Status selector -->
        <select onchange="updateOrderStatusDash('${o.id}', this.value)"
          style="flex:1; min-width:130px; background:#0f172a; border:1px solid #334155; border-radius:8px; padding:7px 10px; color:#fff; font-family:inherit; font-size:12px; cursor:pointer;">
          ${['pending','preparing','ready','on_way','delivered','cancelled'].map(s =>
            `<option value="${s}" ${o.status === s ? 'selected' : ''}>${orderStatusLabel(s)}</option>`
          ).join('')}
        </select>` : ''}

        ${o.paymentStatus === 'pending' ? `
        <button onclick="approvePayment('${o.id}')" 
          style="background:linear-gradient(135deg,#11998e,#38ef7d); border:none; border-radius:8px; color:#000; padding:7px 12px; font-size:12px; font-weight:800; cursor:pointer; font-family:inherit; white-space:nowrap;">
          ✅ Aprobar Pago
        </button>
        <button onclick="rejectPayment('${o.id}')"
          style="background:rgba(200,16,46,.15); border:1px solid #C8102E; border-radius:8px; color:#C8102E; padding:7px 10px; font-size:12px; font-weight:700; cursor:pointer; font-family:inherit;">
          ❌
        </button>` : ''}

        <button onclick="viewOrderDetail('${o.id}')"
          style="background:#1e293b; border:1px solid #334155; border-radius:8px; color:#aaa; padding:7px 10px; font-size:12px; cursor:pointer; font-family:inherit;">
          👁️
        </button>
        ${o.status !== 'delivered' && o.status !== 'cancelled' ? `
        <button onclick="openEditOrderModal('${o.id}')" title="Editar pedido"
          style="background:#1e293b; border:1px solid #334155; border-radius:8px; color:#aaa; padding:7px 10px; font-size:12px; cursor:pointer; font-family:inherit;">
          ✏️
        </button>` : ''}
        <button onclick="printReceipt('${o.id}')"
          style="background:#1e293b; border:1px solid #334155; border-radius:8px; color:#aaa; padding:7px 10px; font-size:12px; cursor:pointer; font-family:inherit;" title="Imprimir Comanda">
          🖨️
        </button>
        ${o.userPhone ? `
        <button onclick="notifyWhatsApp('${o.id}')"
          style="background:#1e293b; border:1px solid #25D366; border-radius:8px; color:#25D366; padding:7px 10px; font-size:12px; cursor:pointer; font-family:inherit;" title="Notificar por WhatsApp">
          💬
        </button>` : ''}
        <button onclick="deleteOrderAdmin('${o.id}')"
          style="background:rgba(200,16,46,.1); border:1px solid rgba(200,16,46,.3); border-radius:8px; color:#C8102E; padding:7px 10px; font-size:12px; cursor:pointer; font-family:inherit;">
          🗑️
        </button>
      </div>
    </div>`;
  }

  let html = '';

  // Active orders section
  if (activeOrders.length > 0) {
    html += `
    <div style="margin-bottom:20px;">
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="font-size:14px; font-weight:800; color:#fff;">🔴 Pedidos Activos</span>
          <span style="background:rgba(200,16,46,.2); color:#C8102E; font-size:11px; font-weight:800; padding:2px 8px; border-radius:20px;">${activeOrders.length}</span>
        </div>
        <button onclick="navigateTo('pos')" style="background:linear-gradient(135deg,#C8102E,#7A0D1C); border:none; border-radius:8px; color:#fff; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer; font-family:inherit;">+ Nuevo POS</button>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:14px;">
        ${activeOrders.map(o => orderCard(o)).join('')}
      </div>
    </div>`;
  } else {
    html += `
    <div style="text-align:center; padding:24px; background:#1a1a2e; border:1.5px dashed #334155; border-radius:14px; margin-bottom:20px;">
      <div style="font-size:32px; margin-bottom:8px;">🎉</div>
      <div style="color:#888; font-size:13px;">No hay pedidos activos en este momento.</div>
      <button onclick="navigateTo('pos')" style="margin-top:12px; background:linear-gradient(135deg,#C8102E,#7A0D1C); border:none; border-radius:8px; color:#fff; padding:8px 16px; font-size:13px; font-weight:700; cursor:pointer; font-family:inherit;">+ Crear Pedido desde POS</button>
    </div>`;
  }

  // Recent completed section
  if (recentOrders.length > 0) {
    html += `
    <div>
      <div style="font-size:13px; font-weight:700; color:#64748b; margin-bottom:10px; text-transform:uppercase; letter-spacing:.5px;">Últimos finalizados</div>
      <table class="data-table">
        <thead><tr><th>Pedido</th><th>Cliente</th><th>Total</th><th>Pago</th><th>Estado</th><th>Acc.</th></tr></thead>
        <tbody>
        ${recentOrders.map(o => `<tr>
          <td><strong>${o.id}</strong><br><span class="date-badge">${timeAgo(o.createdAt)}</span></td>
          <td>${o.userName || 'Invitado'}</td>
          <td><strong>$${o.total.toFixed(2)}</strong><br><span class="price-bs">${window.BCV ? window.BCV.formatBs(o.total) : ''}</span></td>
          <td><span class="badge badge-${o.paymentStatus}">${payStatusLabel(o.paymentStatus)}</span></td>
          <td><span class="badge badge-${o.status}">${orderStatusLabel(o.status)}</span></td>
          <td>
            <button class="btn-table" onclick="viewOrderDetail('${o.id}')">👁️</button>
            <button class="btn-table" title="Imprimir ticket" onclick="printReceipt('${o.id}')">🖨️</button>
            <button class="btn-table danger" onclick="deleteOrderAdmin('${o.id}')">🗑️</button>
          </td>
        </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
  }

  el.innerHTML = html;
}

// Updates order status from dashboard and re-renders dashboard
function updateOrderStatusDash(orderId, status) {
  DB.update('orders', orderId, { status });
  if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
    FirestoreSync.updateOrder(orderId, { status }).catch(err => console.warn('[Admin Sync Error]:', err));
  }
  renderDashboard();
  showAdminToast(`Estado: ${orderStatusLabel(status)}`, 'success');
}


// ══════════════════════════════════════════════════
//   ORDERS MANAGEMENT
// ══════════════════════════════════════════════════
function renderOrdersTable() {
  const statusFilter = $('orders-status-filter')?.value || 'all';
  const payFilter = $('orders-pay-filter')?.value || 'all';
  const dateFilter = $('orders-date-filter')?.value || ''; // YYYY-MM-DD
  const search = ($('orders-search')?.value || '').toLowerCase();

  let orders = DB.all('orders').sort((a,b) => b.createdAt - a.createdAt);
  
  if (dateFilter) {
    orders = orders.filter(o => {
      const orderDate = new Date(o.createdAt);
      const yyyy = orderDate.getFullYear();
      const mm = String(orderDate.getMonth() + 1).padStart(2, '0');
      const dd = String(orderDate.getDate()).padStart(2, '0');
      const formattedOrderDate = `${yyyy}-${mm}-${dd}`;
      return formattedOrderDate === dateFilter;
    });
  }

  if (statusFilter !== 'all') orders = orders.filter(o => o.status === statusFilter);
  if (payFilter !== 'all') orders = orders.filter(o => o.paymentStatus === payFilter);
  if (search) orders = orders.filter(o =>
    o.id?.toLowerCase().includes(search) || o.userName?.toLowerCase().includes(search));

  // Calcular el total vendido (excluyendo pedidos cancelados si se prefiere, pero usualmente mostramos el total de los filtrados)
  const totalSales = orders.filter(o => o.status !== 'cancelled').reduce((acc, o) => acc + (o.total || 0), 0);
  const totalSumLabel = $('orders-total-sum');
  if (totalSumLabel) {
    const bsStr = window.BCV ? ` (${window.BCV.formatBs(totalSales)})` : '';
    if (dateFilter) {
      const formattedDate = dateFilter.split('-').reverse().join('/');
      totalSumLabel.textContent = `Vendido el ${formattedDate}: $${totalSales.toFixed(2)}${bsStr}`;
    } else {
      totalSumLabel.textContent = `Vendido (Filtrado total): $${totalSales.toFixed(2)}${bsStr}`;
    }
  }

  const el = $('orders-table-body');
  if (!el) return;

  el.innerHTML = orders.map(o => `
  <tr id="order-row-${o.id}">
    <td>
      <strong>${o.id}</strong>
      <div class="date-badge">${new Date(o.createdAt).toLocaleString('es-VE')}</div>
    </td>
    <td>
      ${o.userName || 'Invitado'}<br>
      <span class="date-badge">${o.userPhone || ''}</span>
      ${(o.dineInTable || o.tableNumber) ? `<br><span class="date-badge" style="color:${o.consumptionType === 'togo' ? '#E3B23C' : '#4fc3f7'}">${o.consumptionType === 'togo' ? '🥡 Para llevar' : '🍽️ En el local'}</span>` : ''}
    </td>
    <td>
      <div style="max-width:180px;font-size:12px;color:#999;display:flex;flex-direction:column;gap:4px;">
        ${(o.items||[]).map(i => `
          <div>
            ${i.qty}x ${i.name}
            ${(i.modifiers && i.modifiers.length) ? `<div style="font-size:10px;color:#38ef7d;padding-left:10px;">➕ ${i.modifiers.join(', ')}</div>` : (i.modifierText ? `<div style="font-size:10px;color:#38ef7d;padding-left:10px;">➕ ${i.modifierText}</div>` : '')}
            ${i.notes ? `<div style="font-size:10px;color:#E3B23C;padding-left:10px;">📝 ${i.notes}</div>` : ''}
          </div>
        `).join('')}
      </div>
    </td>
    <td><strong>$${o.total.toFixed(2)}</strong><br><span class="price-bs">${window.BCV ? window.BCV.formatBs(o.total) : ''}</span></td>
    <td>
      ${o.paymentMethod !== 'dine_in_salon' ? `<span class="badge badge-${o.paymentMethod}">${methodLabel(o.paymentMethod)}</span><br>` : ''}
      ${o.paymentData?.reference ? `<span class="date-badge">Ref: ${o.paymentData.reference}</span>` : ''}
    </td>
    <td>
      <span class="badge badge-${o.paymentStatus}">${payStatusLabel(o.paymentStatus)}</span>
    </td>
    <td>
      <select class="filter-select" style="font-size:12px;padding:5px 8px"
        onchange="updateOrderStatus('${o.id}',this.value)">
        ${['pending','preparing','ready','on_way','delivered','cancelled'].map(s =>
          `<option value="${s}" ${o.status === s ? 'selected' : ''}>${orderStatusLabel(s)}</option>`).join('')}
      </select>
    </td>
    <td>
      ${o.paymentStatus === 'pending' ? `
        <button class="btn-table success" onclick="approvePayment('${o.id}')">✅ Aprobar</button>
        <button class="btn-table danger"  onclick="rejectPayment('${o.id}')">❌ Rechazar</button>` : ''}
      <button class="btn-table" onclick="viewOrderDetail('${o.id}')">👁️</button>
      ${o.status !== 'delivered' && o.status !== 'cancelled' ? `<button class="btn-table" title="Editar pedido" onclick="openEditOrderModal('${o.id}')">✏️</button>` : ''}
      <button class="btn-table" title="Imprimir ticket" onclick="printReceipt('${o.id}')">🖨️</button>
      <button class="btn-table danger" onclick="deleteOrderAdmin('${o.id}')">🗑️</button>
    </td>
  </tr>`).join('') || `<tr><td colspan="8" class="table-empty">No se encontraron pedidos</td></tr>`;
}

function updateOrderStatus(orderId, status) {
  DB.update('orders', orderId, { status });
  if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
    FirestoreSync.updateOrder(orderId, { status }).catch(err => console.warn('[Admin Sync Error]:', err));
  }
  renderOrdersTable();
  if (_currentPage === 'dashboard') renderDashboard();
}

function approvePayment(orderId) {
  const order = DB.byId('orders', orderId);
  if (!order) return;

  const modal = $('admin-modal');
  const content = $('admin-modal-content');
  if (!modal || !content) return;

  content.innerHTML = `
    <div style="text-align:center; padding:10px 0;">
      <span style="font-size:48px;">💰</span>
      <h3 style="margin:12px 0 6px; color:#fff;">Confirmar Cobro</h3>
      <p style="margin:0 0 20px; color:#aaa; font-size:13px;">Selecciona el método de pago para el pedido de <strong>${order.userName || 'Invitado'}</strong> por un total de <strong>$${order.total.toFixed(2)}</strong>.</p>
      
      <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:24px;">
        <button class="btn-admin primary" onclick="confirmPaymentApproval('${orderId}', 'efectivo')" style="padding:14px; font-size:14px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:10px;">
          💵 Efectivo
        </button>
        <button class="btn-admin primary" onclick="confirmPaymentApproval('${orderId}', 'pago_movil')" style="padding:14px; font-size:14px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:10px; background:linear-gradient(135deg, #11998e, #38ef7d);">
          📲 Pago Móvil
        </button>
        <button class="btn-admin primary" onclick="confirmPaymentApproval('${orderId}', 'tarjeta')" style="padding:14px; font-size:14px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:10px; background:linear-gradient(135deg, #00c6ff, #0072ff);">
          💳 Tarjeta
        </button>
      </div>

      <div class="modal-actions">
        <button class="btn-admin secondary" onclick="closeAdminModal()" style="width:100%;">Cancelar</button>
      </div>
    </div>
  `;
  modal.classList.add('open');
}

function confirmPaymentApproval(orderId, method) {
  const order = DB.byId('orders', orderId);
  if (!order) return;

  const systemUsers = ['demo', 'waiter', 'admin_pos', 'manual_debt'];
  const updateData = { paymentStatus: 'approved', status: 'delivered', paymentMethod: method };
  
  DB.update('orders', orderId, updateData);
  if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
    FirestoreSync.updateOrder(orderId, updateData).catch(err => console.warn('[Admin Sync Error]:', err));
  }
  
  // Only add loyalty points for real registered users
  if (order.userId && !systemUsers.includes(order.userId)) {
    try {
      Auth.addPoints(order.userId, order.loyaltyPointsEarned || 0, `Pedido #${orderId} aprobado`);
    } catch(e) {
      console.warn('[Admin] Error adding loyalty points:', e);
    }
  }
  
  closeAdminModal();
  updatePendingBadge();
  // Always re-render both views so the card disappears from dashboard
  renderDashboard();
  if (_currentPage === 'orders') renderOrdersTable();
  if (_currentPage === 'finance') renderFinance();
  showAdminToast('✅ Pago aprobado y pedido entregado con éxito', 'success');
}


function rejectPayment(orderId) {
  adminConfirm('¿Rechazar este pago? El pedido quedará cancelado.', () => {
    const updateData = { paymentStatus: 'rejected', status: 'cancelled' };
  
    DB.update('orders', orderId, updateData);
    if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
      FirestoreSync.updateOrder(orderId, updateData).catch(err => console.warn('[Admin Sync Error]:', err));
    }
    renderOrdersTable();
    updatePendingBadge();
    if (_currentPage === 'dashboard') renderDashboard();
    showAdminToast('❌ Pago rechazado', 'error');
  }, { icon: '❌', confirmLabel: 'Rechazar', confirmClass: 'danger' });
}

function quickStatusChange(orderId) {
  const order = DB.byId('orders', orderId);
  if (!order) return;
  const flow = ['pending', 'preparing', 'ready', 'on_way', 'delivered'];
  const idx = flow.indexOf(order.status);
  if (idx >= 0 && idx < flow.length - 1) {
    updateOrderStatus(orderId, flow[idx + 1]);
    showAdminToast(`Estado actualizado: ${orderStatusLabel(flow[idx + 1])}`, 'success');
  }
}

function desocuparMesaAdmin(tableNumber, orderId) {
  adminConfirm(`¿Desocupar Mesa ${tableNumber}? El pedido se marcará como entregado.`, () => {
    updateOrderStatus(orderId, 'delivered');
    showAdminToast(`Mesa ${tableNumber} desocupada`, 'success');
  }, { icon: '🪑', confirmLabel: 'Desocupar', confirmClass: 'primary' });
}

function deleteOrderAdmin(orderId) {
  adminConfirm(`¿Eliminar permanentemente el pedido <strong>${orderId}</strong>? Esta acción no se puede deshacer.`, () => {
    DB.remove('orders', orderId);
    showAdminToast('Pedido eliminado', 'success');
    renderOrdersTable();
    if (_currentPage === 'dashboard') renderDashboard();
  }, { icon: '🗑️', confirmLabel: 'Eliminar', confirmClass: 'danger' });
}

function viewOrderDetail(orderId) {
  const o = DB.byId('orders', orderId);
  if (!o) return;
  const modal = $('admin-modal');
  const content = $('admin-modal-content');
  if (!modal || !content) return;
  // Normalize: waiter uses 'dine_in', POS uses 'dinein' – treat both as dine-in
  const isDineIn = o.orderType === 'dinein' || o.orderType === 'dine_in';
  // Waiter saves table in tableNumber; POS/kitchen saves in dineInTable
  const tableNum = o.dineInTable || o.tableNumber || '?';
  content.innerHTML = `
  <h3>Pedido ${o.id}</h3>
  <div class="form-field"><strong>Cliente:</strong> ${o.userName} (${o.userPhone || 'Sin teléfono'})</div>
  <div class="form-field"><strong>Tipo:</strong> ${o.orderType === 'delivery' ? '🛵 Delivery' : (isDineIn ? `${o.consumptionType === 'togo' ? '🥡 Para Llevar' : '🍽️ En Local'} (Mesa ${tableNum})` : '🏪 Pick-up')}</div>
  ${o.deliveryAddress ? `<div class="form-field"><strong>Dirección:</strong> ${o.deliveryAddress.address}</div>` : ''}
  <hr style="border-color:#333;margin:12px 0">
  <strong>Productos:</strong>
  ${(o.items||[]).map(i => `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #222">
    <span>${i.qty}x ${i.name}</span><span>$${(i.price*i.qty).toFixed(2)}</span></div>`).join('')}
  <div style="display:flex;justify-content:space-between;padding:10px 0;font-weight:800;font-size:16px">
    <span>Total</span><span>$${o.total.toFixed(2)} <span class="price-bs">${window.BCV ? window.BCV.formatBs(o.total) : ''}</span></span>
  </div>
  <hr style="border-color:#333;margin:12px 0">
  <div><strong>Pago:</strong> ${o.paymentMethod !== 'dine_in_salon' ? `${methodLabel(o.paymentMethod)} · ` : ''}${payStatusLabel(o.paymentStatus)}</div>
  ${o.paymentData?.reference ? `<div><strong>Referencia:</strong> ${o.paymentData.reference}</div>` : ''}
  ${o.paymentData?.bank ? `<div><strong>Banco:</strong> ${o.paymentData.bank}</div>` : ''}
  ${o.driverName ? `<div style="margin-top:4px;"><strong>Motorizado:</strong> ${o.driverName} 🛵</div>` : ''}
  <div class="modal-actions">
    ${o.paymentStatus === 'pending' ? `<button class="btn-admin primary" onclick="approvePayment('${o.id}');closeAdminModal()">✅ Aprobar Pago</button>` : ''}
    ${o.status !== 'delivered' && o.status !== 'cancelled' ? `<button class="btn-admin primary" onclick="openEditOrderModal('${o.id}')">✏️ Editar Pedido</button>` : ''}
    <button class="btn-admin secondary" onclick="printReceipt('${o.id}')">🖨️ Imprimir</button>
    <button class="btn-admin secondary" onclick="closeAdminModal()">Cerrar</button>
  </div>`;
  modal.classList.add('open');
}

// ══════════════════════════════════════════════════
//   EDITAR PEDIDO (Admin) — agregar/quitar productos de
//   un pedido ya creado (mesa/delivery/pickup), sincronizado
//   en tiempo real con Firestore para que Mesero lo vea también.
// ══════════════════════════════════════════════════
let _editOrderState = { orderId: null, items: [] };

function openEditOrderModal(orderId) {
  const o = DB.byId('orders', orderId);
  if (!o) return;
  _editOrderState = { orderId, items: (o.items || []).map(i => ({ ...i })) };
  renderEditOrderModal();
}

function renderEditOrderModal() {
  const modal = $('admin-modal');
  const content = $('admin-modal-content');
  if (!modal || !content) return;
  const items = _editOrderState.items;
  const total = items.reduce((s, i) => s + (i.price || 0) * (i.qty || 0), 0);
  const products = DB.all('products').filter(p => p.active).sort((a, b) => a.name.localeCompare(b.name));

  content.innerHTML = `
  <h3>✏️ Editar Pedido ${_editOrderState.orderId}</h3>
  <div style="max-height:280px;overflow-y:auto;margin:10px 0">
    ${items.map((i, idx) => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid #222;gap:8px">
        <div style="flex:1;min-width:0">
          <div style="font-weight:700">${i.name}</div>
          ${i.modifiers?.length ? `<div style="font-size:11px;color:#38ef7d">${i.modifiers.join(', ')}</div>` : ''}
          ${i.notes ? `<div style="font-size:11px;color:#E3B23C">📝 ${i.notes}</div>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:6px">
          <button class="btn-table" onclick="editOrderChangeQty(${idx},-1)">−</button>
          <span style="min-width:18px;text-align:center">${i.qty}</span>
          <button class="btn-table" onclick="editOrderChangeQty(${idx},1)">+</button>
        </div>
        <div style="min-width:60px;text-align:right;font-weight:700">$${((i.price || 0) * i.qty).toFixed(2)}</div>
        <button class="btn-table danger" onclick="editOrderRemoveItem(${idx})">🗑️</button>
      </div>
    `).join('') || '<div class="table-empty">Sin productos</div>'}
  </div>
  <div style="display:flex;gap:8px;align-items:center;margin:10px 0">
    <select id="edit-order-add-product" class="filter-select" style="flex:1">
      <option value="">+ Agregar producto...</option>
      ${products.map(p => `<option value="${p.id}">${p.emoji || ''} ${p.name} — $${(p.price || 0).toFixed(2)}</option>`).join('')}
    </select>
    <button class="btn-admin secondary" onclick="editOrderAddProduct()">Agregar</button>
  </div>
  <div style="display:flex;justify-content:space-between;font-weight:900;font-size:16px;padding:8px 0;border-top:1px solid #333">
    <span>Total</span><span>$${total.toFixed(2)} <span class="price-bs">${window.BCV ? window.BCV.formatBs(total) : ''}</span></span>
  </div>
  <div class="modal-actions">
    <button class="btn-admin primary" onclick="saveEditOrder()">💾 Guardar Cambios</button>
    <button class="btn-admin secondary" onclick="viewOrderDetail('${_editOrderState.orderId}')">Cancelar</button>
  </div>`;
  modal.classList.add('open');
}

function editOrderChangeQty(idx, delta) {
  const it = _editOrderState.items[idx];
  if (!it) return;
  it.qty = Math.max(1, (it.qty || 1) + delta);
  renderEditOrderModal();
}

function editOrderRemoveItem(idx) {
  _editOrderState.items.splice(idx, 1);
  renderEditOrderModal();
}

function editOrderAddProduct() {
  const sel = $('edit-order-add-product');
  const pid = sel?.value;
  if (!pid) return;
  const p = DB.byId('products', pid);
  if (!p) return;

  const modifiers = (typeof MODIFIERS_MAP !== 'undefined') ? (MODIFIERS_MAP[p.cat] || []) : [];

  // Si el producto no tiene extras/ingredientes configurables, se agrega directo (como antes)
  if (modifiers.length === 0) {
    const existing = _editOrderState.items.find(i =>
      i.productId === pid && (!i.modifiers || !i.modifiers.length) && !i.notes);
    if (existing) {
      existing.qty += 1;
    } else {
      _editOrderState.items.push({
        productId: p.id, name: p.name, emoji: p.emoji || '🍽️', qty: 1,
        price: p.price, subtotal: p.price, modifiers: [], notes: '',
      });
    }
    renderEditOrderModal();
    return;
  }

  // Si tiene extras/ingredientes (ej. "Sin cebolla", "+Tocineta"), abrir el
  // selector de modificadores igual que en el POS, antes de agregarlo.
  openEditOrderProductModal(p);
}

// ── Selector de extras/ingredientes/notas al agregar un producto
//    a un pedido que se está editando (Admin) ─────────────────────
let EO_ACTIVE_PRODUCT = null;
let EO_ACTIVE_MODIFIERS = {};
let EO_ACTIVE_QTY = 1;

function openEditOrderProductModal(p) {
  EO_ACTIVE_PRODUCT = p;
  EO_ACTIVE_MODIFIERS = {};
  EO_ACTIVE_QTY = 1;

  const modifiers = (typeof MODIFIERS_MAP !== 'undefined') ? (MODIFIERS_MAP[p.cat] || []) : [];
  const modal = $('admin-modal');
  const content = $('admin-modal-content');
  if (!modal || !content) return;

  content.innerHTML = `
    <div style="display:flex; align-items:center; gap:12px; margin-bottom:16px;">
      <span style="font-size:36px;">${p.emoji || '🍔'}</span>
      <div>
        <h3 style="margin:0; color:#fff;">${p.name}</h3>
        <strong style="color:var(--primary); font-size:16px;" id="eo-modal-price-display">$${p.price.toFixed(2)}</strong>
      </div>
    </div>

    <div style="max-height: 260px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; margin-bottom: 16px; padding-right: 4px;">
      ${modifiers.map((mod, gi) => `
        <div style="background:#1e293b; padding:10px; border-radius:10px; border:1px solid #334155;">
          <div style="font-size:12px; font-weight:700; color:#fff; margin-bottom:8px; text-transform:uppercase;">${mod.group}</div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${mod.options.map((opt, oi) => {
              const price = mod.prices[oi] || 0;
              const isCheckbox = mod.type === 'add' || mod.type === 'remove';
              return `
                <div id="eo-mod-opt-${gi}-${oi}"
                     onclick="selectEOModifier(${gi}, ${oi}, ${isCheckbox})"
                     style="display:flex; justify-content:space-between; align-items:center; background:#0f172a; padding:8px 12px; border-radius:8px; border:1px solid #334155; cursor:pointer; font-size:12px; color:#fff; user-select:none; transition:all 0.2s;">
                  <div style="display:flex; align-items:center; gap:8px;">
                    <div id="eo-mod-check-${gi}-${oi}" style="width:14px; height:14px; border:1.5px solid #64748b; border-radius:4px; display:flex; align-items:center; justify-content:center; font-size:9px;"></div>
                    <span>${opt}</span>
                  </div>
                  ${price > 0 ? `<span style="color:#38ef7d; font-weight:700;">+$${price.toFixed(2)}</span>` : ''}
                </div>`;
            }).join('')}
          </div>
        </div>
      `).join('')}
    </div>

    <div class="form-field" style="margin-bottom:16px;">
      <label style="font-size:10px;">Notas Especiales</label>
      <input id="eo-item-notes" placeholder="Ej: Sin cebolla, extra salsa..." />
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
      <span style="font-size:13px; color:#aaa;">Cantidad</span>
      <div style="display:flex; align-items:center; gap:10px;">
        <button class="btn-admin secondary" onclick="changeEOModalQty(-1)" style="padding:4px 12px; margin:0;">-</button>
        <strong id="eo-modal-qty" style="color:#fff; font-size:16px;">1</strong>
        <button class="btn-admin secondary" onclick="changeEOModalQty(1)" style="padding:4px 12px; margin:0;">+</button>
      </div>
    </div>

    <div class="modal-actions">
      <button class="btn-admin primary" onclick="confirmEOAddToCart()" style="width:100%;">
        🛒 Agregar al pedido · <span id="eo-modal-total-display">$${p.price.toFixed(2)}</span>
      </button>
      <button class="btn-admin secondary" onclick="renderEditOrderModal()">Cancelar</button>
    </div>
  `;
  modal.classList.add('open');
}

function selectEOModifier(groupIdx, optIdx, isCheckbox) {
  const modifiers = (typeof MODIFIERS_MAP !== 'undefined') ? (MODIFIERS_MAP[EO_ACTIVE_PRODUCT.cat] || []) : [];
  const mod = modifiers[groupIdx];
  if (!mod) return;

  if (isCheckbox) {
    if (!EO_ACTIVE_MODIFIERS[groupIdx]) EO_ACTIVE_MODIFIERS[groupIdx] = new Set();
    const set = EO_ACTIVE_MODIFIERS[groupIdx];
    const el = document.getElementById(`eo-mod-opt-${groupIdx}-${optIdx}`);
    const checkEl = document.getElementById(`eo-mod-check-${groupIdx}-${optIdx}`);
    if (set.has(optIdx)) {
      set.delete(optIdx);
      if (el) { el.style.borderColor = '#334155'; el.style.background = '#0f172a'; }
      if (checkEl) checkEl.innerHTML = '';
    } else {
      set.add(optIdx);
      if (el) { el.style.borderColor = 'var(--primary)'; el.style.background = 'rgba(200, 16, 46, 0.05)'; }
      if (checkEl) checkEl.innerHTML = '✓';
    }
  } else {
    const opts = mod.options.length;
    for (let i = 0; i < opts; i++) {
      const el = document.getElementById(`eo-mod-opt-${groupIdx}-${i}`);
      const checkEl = document.getElementById(`eo-mod-check-${groupIdx}-${i}`);
      if (el) { el.style.borderColor = '#334155'; el.style.background = '#0f172a'; }
      if (checkEl) checkEl.innerHTML = '';
    }
    EO_ACTIVE_MODIFIERS[groupIdx] = optIdx;
    const el = document.getElementById(`eo-mod-opt-${groupIdx}-${optIdx}`);
    const checkEl = document.getElementById(`eo-mod-check-${groupIdx}-${optIdx}`);
    if (el) { el.style.borderColor = 'var(--primary)'; el.style.background = 'rgba(200, 16, 46, 0.05)'; }
    if (checkEl) checkEl.innerHTML = '✓';
  }
  updateEOModalPrice();
}

function updateEOModalPrice() {
  if (!EO_ACTIVE_PRODUCT) return;
  const modifiers = (typeof MODIFIERS_MAP !== 'undefined') ? (MODIFIERS_MAP[EO_ACTIVE_PRODUCT.cat] || []) : [];
  let extra = 0;
  Object.entries(EO_ACTIVE_MODIFIERS).forEach(([gi, val]) => {
    const mod = modifiers[gi];
    if (!mod) return;
    if (val instanceof Set) { val.forEach(oi => { extra += mod.prices[oi] || 0; }); }
    else if (typeof val === 'number') { extra += mod.prices[val] || 0; }
  });
  const basePrice = EO_ACTIVE_PRODUCT.price + extra;
  const total = basePrice * EO_ACTIVE_QTY;
  const totalEl = $('eo-modal-total-display');
  if (totalEl) totalEl.textContent = `$${total.toFixed(2)}`;
  const priceEl = $('eo-modal-price-display');
  if (priceEl) priceEl.textContent = `$${basePrice.toFixed(2)}`;
}

function changeEOModalQty(delta) {
  EO_ACTIVE_QTY = Math.max(1, EO_ACTIVE_QTY + delta);
  const qtyEl = $('eo-modal-qty');
  if (qtyEl) qtyEl.textContent = EO_ACTIVE_QTY;
  updateEOModalPrice();
}

function confirmEOAddToCart() {
  if (!EO_ACTIVE_PRODUCT) return;
  const modifiers = (typeof MODIFIERS_MAP !== 'undefined') ? (MODIFIERS_MAP[EO_ACTIVE_PRODUCT.cat] || []) : [];

  const modLabels = [];
  let extra = 0;
  Object.entries(EO_ACTIVE_MODIFIERS).forEach(([gi, val]) => {
    const mod = modifiers[gi];
    if (!mod) return;
    if (val instanceof Set) {
      val.forEach(oi => { modLabels.push(mod.options[oi]); extra += mod.prices[oi] || 0; });
    } else if (typeof val === 'number') {
      modLabels.push(mod.options[val]); extra += mod.prices[val] || 0;
    }
  });

  const finalPrice = EO_ACTIVE_PRODUCT.price + extra;
  const finalNotes = document.getElementById('eo-item-notes')?.value?.trim() || '';

  const existing = _editOrderState.items.find(i =>
    i.productId === EO_ACTIVE_PRODUCT.id &&
    JSON.stringify(i.modifiers || []) === JSON.stringify(modLabels) &&
    (i.notes || '') === finalNotes);

  if (existing) {
    existing.qty += EO_ACTIVE_QTY;
  } else {
    _editOrderState.items.push({
      productId: EO_ACTIVE_PRODUCT.id,
      name: EO_ACTIVE_PRODUCT.name,
      emoji: EO_ACTIVE_PRODUCT.emoji || '🍽️',
      price: finalPrice,
      subtotal: finalPrice * EO_ACTIVE_QTY,
      qty: EO_ACTIVE_QTY,
      modifiers: modLabels,
      notes: finalNotes,
    });
  }

  EO_ACTIVE_PRODUCT = null;
  renderEditOrderModal();
}

function saveEditOrder() {
  const { orderId, items } = _editOrderState;
  const o = DB.byId('orders', orderId);
  if (!o) { closeAdminModal(); return; }
  if (!items.length && !confirm('El pedido quedaría sin productos. ¿Continuar?')) return;

  const cleanItems = items.map(i => ({ ...i, subtotal: (i.price || 0) * (i.qty || 0) }));
  const total = cleanItems.reduce((s, i) => s + i.subtotal, 0);
  const updates = {
    items: cleanItems,
    subtotal: total,
    total,
    editedAt: DB.ts(),
    editedBy: 'admin',
  };

  DB.update('orders', orderId, updates); // DB.update ya sincroniza con Firestore internamente

  showAdminToast(`Pedido ${orderId} actualizado`, 'success');
  closeAdminModal();
  renderOrdersTable();
  if (_currentPage === 'dashboard') renderDashboard();
}

// ══════════════════════════════════════════════════
//   MENU & INVENTORY
// ══════════════════════════════════════════════════
function renderMenuGrid() {
  const catFilter = $('menu-cat-filter')?.value || 'all';
  const search = ($('menu-search')?.value || '').toLowerCase();

  let products = DB.all('products')
    .sort((a,b) => (a.order||0) - (b.order||0));
  if (catFilter !== 'all') products = products.filter(p => p.cat === catFilter);
  if (search) products = products.filter(p => p.name.toLowerCase().includes(search));

  const el = $('menu-products-grid');
  if (!el) return;

  el.innerHTML = products.map(p => {
    const remaining = Math.max(0, (p.stock || 0) - (p.soldToday || 0));
    const pct = p.stock > 0 ? Math.min(100, (remaining / p.stock) * 100) : 100;
    const barClass = pct > 50 ? 'high' : pct > 20 ? 'med' : 'low';
    const soldOut = !p.available || (p.stock > 0 && p.soldToday >= p.stock);
    return `
    <div class="menu-card${!p.active ? ' inactive' : ''}">
      <div class="menu-card-header">
        <span class="menu-card-emoji" style="overflow:hidden;display:inline-flex;align-items:center;justify-content:center">${p.image ? `<img src="${p.image}" loading="lazy" alt="${p.name}" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">` : p.emoji}</span>
        <div class="menu-card-info">
          <h4>${p.name}</h4>
          <div class="cat">${p.cat || 'General'}</div>
          <div class="menu-card-price">$${(Number(p.price) || 0).toFixed(2)} <span class="price-bs">${window.BCV ? window.BCV.formatBs(p.price) : ''}</span></div>
        </div>
      </div>
      <div class="menu-card-stats">
        <div class="stat-chip">Costo: $${(p.cost||0).toFixed(2)}</div>
        <div class="stat-chip">⭐ ${p.rating}</div>
        <div class="stat-chip">🔥 ${p.calories} cal</div>
        <div class="stat-chip">Vendidos hoy: ${p.soldToday||0}</div>
      </div>
      ${p.stock > 0 ? `
      <div class="stock-display">
        <div class="stock-bar-wrap"><div class="stock-bar ${barClass}" style="width:${pct}%"></div></div>
        <span class="stock-text" style="color:${barClass==='low'?'var(--danger)':barClass==='med'?'var(--warning)':'var(--success)'}">
          ${remaining}/${p.stock}
        </span>
      </div>` : '<div class="stat-chip" style="color:var(--info)">Stock ilimitado</div>'}
      ${soldOut ? '<div class="badge badge-rejected" style="margin:6px 0">Agotado hoy</div>' : ''}
      <div class="availability-toggle">
        <span class="toggle-label">Disponible en menú</span>
        <label class="toggle-switch">
          <input type="checkbox" ${p.available ? 'checked' : ''} onchange="toggleProductAvailability('${p.id}',this.checked)">
          <span class="toggle-slider"></span>
        </label>
      </div>
      <div class="menu-card-actions">
        <button class="btn-table primary" onclick="editProduct('${p.id}')">✏️ Editar</button>
        <button class="btn-table" onclick="restockProduct('${p.id}')">📦 Restock</button>
        <button class="btn-table danger" onclick="toggleProductActive('${p.id}',${!p.active})">
          ${p.active ? '🔴 Desactivar' : '🟢 Activar'}
        </button>
      </div>
    </div>`;
  }).join('') || '<div class="table-empty">No se encontraron productos</div>';

  // Populate category filter if empty
  const cats = [...new Set(DB.all('products').map(p => p.cat))];
  const catEl = $('menu-cat-filter');
  if (catEl && catEl.options.length <= 1) {
    cats.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c; opt.textContent = c;
      catEl.appendChild(opt);
    });
  }
}

// ══════════════════════════════════════════════════
//   INVENTARIO DE INSUMOS (con arrastre día a día)
//   Comencé (auto = "Terminé" del día anterior) + Agregué + Terminé
//   Todo lo cuenta el usuario manualmente, nada se calcula de ventas.
// ══════════════════════════════════════════════════
function _todayStr() {
  // OJO: usar componentes de fecha LOCALES (no toISOString, que es UTC).
  // Venezuela es UTC-4: usar UTC haría que el inventario "saltara" al día
  // siguiente varias horas antes de la medianoche real.
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const SEED_INSUMOS = [
  'Pollo 1x 150gr', 'Carne', 'Lomito', 'Crispy 1x 200gr', 'Chuleta', 'Mechada',
  'Salchichas', 'Polacas', 'Cheddar', 'Arepas', 'Patacones', 'Huevos', 'Krummer',
  'Papas congeladas', 'Nestea', 'Pan taco', 'Pan Premium', 'Pan papa', 'Pan perro',
  'Mayonesa', 'Ketchup', 'Mostaza'
];

function seedInsumosIfNeeded() {
  if (DB.all('insumos').length > 0) return;
  SEED_INSUMOS.forEach((name, i) => DB.insert('insumos', { name, active: true, order: i }));
}

// Busca el último "Terminé" registrado para un insumo antes de la fecha dada
function _prevTermino(insumoId, beforeDate) {
  const records = DB.find('inventory_stock', r => r.insumoId === insumoId && r.date < beforeDate && r.termino !== null && r.termino !== undefined);
  if (!records.length) return null;
  records.sort((a, b) => (a.date < b.date ? 1 : -1)); // más reciente primero
  return records[0].termino;
}

function renderInventoryPage() {
  const dateInput = $('inventory-date');
  if (dateInput && !dateInput.value) dateInput.value = _todayStr();
  const date = dateInput ? dateInput.value : _todayStr();

  const insumos = DB.all('insumos')
    .filter(i => i.active !== false)
    .sort((a, b) => (a.order || 0) - (b.order || 0));

  const records = DB.find('inventory_stock', r => r.date === date);
  const byInsumo = {};
  records.forEach(r => { byInsumo[r.insumoId] = r; });

  const el = $('inventory-table-body');
  if (!el) return;

  el.innerHTML = insumos.map(ins => {
    const rec = byInsumo[ins.id];
    const prevTermino = _prevTermino(ins.id, date);
    const comenzo = rec && rec.comenzo !== undefined && rec.comenzo !== null
      ? rec.comenzo
      : (prevTermino !== null ? prevTermino : '');
    const agrego = rec && rec.agrego !== undefined && rec.agrego !== null ? rec.agrego : 0;
    const termino = rec && rec.termino !== undefined && rec.termino !== null ? rec.termino : '';
    const disponible = (Number(comenzo) || 0) + (Number(agrego) || 0);
    const isAuto = !(rec && rec.comenzo !== undefined && rec.comenzo !== null) && prevTermino !== null;

    return `
    <tr>
      <td>
        ${ins.name}
        <button class="btn-table" style="padding:2px 6px;font-size:10px;" onclick="editInsumoName('${ins.id}')" title="Editar nombre">✏️</button>
      </td>
      <td>
        <input type="number" min="0" value="${comenzo}" placeholder="Comencé"
          style="width:80px;background:#0f172a;border:1px solid #334155;border-radius:8px;padding:6px;color:#fff;"
          onchange="saveInventoryStock('${ins.id}','comenzo',this.value)" />
        ${isAuto ? '<div style="font-size:10px;color:var(--text2);margin-top:2px;">(auto de ayer)</div>' : ''}
      </td>
      <td><input type="number" min="0" value="${agrego}" placeholder="Agregué"
            style="width:80px;background:#0f172a;border:1px solid #334155;border-radius:8px;padding:6px;color:#fff;"
            onchange="saveInventoryStock('${ins.id}','agrego',this.value)" /></td>
      <td style="font-weight:700;">${disponible}</td>
      <td><input type="number" min="0" value="${termino}" placeholder="Terminé"
            style="width:80px;background:#0f172a;border:1px solid #334155;border-radius:8px;padding:6px;color:#fff;"
            onchange="saveInventoryStock('${ins.id}','termino',this.value)" /></td>
      <td><button class="btn-table danger" onclick="deleteInsumo('${ins.id}')">🗑️</button></td>
    </tr>`;
  }).join('') || '<tr><td colspan="6" class="table-empty">No hay insumos registrados — agrega el primero con "+ Nuevo Insumo"</td></tr>';
}

function saveInventoryStock(insumoId, field, value) {
  const date = $('inventory-date')?.value || _todayStr();
  const insumo = DB.byId('insumos', insumoId);
  const existing = DB.findOne('inventory_stock', r => r.date === date && r.insumoId === insumoId);
  const prevTermino = _prevTermino(insumoId, date);

  const data = {
    date,
    insumoId,
    insumoName: insumo?.name || '',
    comenzo: existing?.comenzo ?? (prevTermino !== null ? prevTermino : 0),
    agrego: existing?.agrego ?? 0,
    termino: existing?.termino ?? null,
  };

  const n = parseInt(value);
  data[field] = isNaN(n) ? (field === 'termino' ? null : 0) : n;

  DB.upsert('inventory_stock', r => r.date === date && r.insumoId === insumoId, data);
  showAdminToast('Inventario guardado', 'success');
  renderInventoryPage();
}

function addInsumo() {
  adminPrompt('Nombre del nuevo insumo:', (name) => {
    if (!name || !name.trim()) return;
    const order = DB.all('insumos').length;
    DB.insert('insumos', { name: name.trim(), active: true, order });
    showAdminToast('Insumo agregado', 'success');
    renderInventoryPage();
  }, { icon: '📦', confirmLabel: 'Agregar', placeholder: 'Ej: Salsa rosada' });
}

function editInsumoName(insumoId) {
  const insumo = DB.byId('insumos', insumoId);
  if (!insumo) return;
  adminPrompt('Nuevo nombre del insumo:', (name) => {
    if (!name || !name.trim()) return;
    DB.update('insumos', insumoId, { name: name.trim() });
    showAdminToast('Insumo actualizado', 'success');
    renderInventoryPage();
  }, { icon: '✏️', confirmLabel: 'Guardar', defaultValue: insumo.name });
}

function deleteInsumo(insumoId) {
  adminConfirm('¿Eliminar este insumo de la lista? El historial de conteos ya guardado no se borra, solo dejará de aparecer en el inventario.', () => {
    DB.remove('insumos', insumoId);
    showAdminToast('Insumo eliminado', 'success');
    renderInventoryPage();
  }, { icon: '🗑️', confirmLabel: 'Eliminar', confirmClass: 'danger' });
}

/* ══════════════════════════════════════════════════
   INVENTORY PRO — Insumos · Recetas · Proveedores
   Compras · Mermas · Rentabilidad
   ══════════════════════════════════════════════════ */
let _currentInvTab = 'ingredients';

function switchInvTab(tab) {
  _currentInvTab = tab;
  $$('.inv-tab-btn').forEach(b => b.classList.toggle('active', b.dataset.invTab === tab));
  $$('.inv-tab-panel').forEach(p => p.style.display = 'none');
  const panel = $('inv-tab-' + tab);
  if (panel) panel.style.display = 'block';

  switch (tab) {
    case 'ingredients':  renderIngredientsTable(); break;
    case 'recipes':      renderRecipesPage(); break;
    case 'suppliers':    renderSuppliersTable(); break;
    case 'purchases':    renderPurchasesTable(); break;
    case 'waste':        renderWasteTable(); break;
    case 'reports':      renderProfitabilityTable(); break;
    case 'daily':        renderInventoryPage(); break;
  }
}

// ── INSUMOS ────────────────────────────────────────
function renderIngredientsTable() {
  const el = $('ingredients-table-body');
  if (!el || !window.InventoryEngine) return;
  const ingredients = DB.all('ingredients').filter(i => i.active !== false)
    .sort((a, b) => a.name.localeCompare(b.name));
  const suppliers = DB.all('suppliers');

  el.innerHTML = ingredients.map(ing => {
    const sup = suppliers.find(s => s.id === ing.supplierId);
    const low = ing.stock <= ing.minStock;
    return `
    <tr${low ? ' style="background:rgba(200,16,46,.08)"' : ''}>
      <td><strong>${ing.name}</strong></td>
      <td>${ing.unit}</td>
      <td style="font-weight:800; color:${low ? 'var(--primary)' : 'var(--text)'}">${ing.stock.toFixed(2)}</td>
      <td>${ing.minStock.toFixed(2)}</td>
      <td>$${ing.cost.toFixed(3)}</td>
      <td>${sup ? sup.name : '—'}</td>
      <td>${low ? '<span class="badge badge-cancelled">⚠️ Bajo</span>' : '<span class="badge badge-delivered">✅ OK</span>'}</td>
      <td>
        <button class="btn-table primary" onclick="editIngredient('${ing.id}')">✏️</button>
        <button class="btn-table" onclick="quickPurchase('${ing.id}')">➕ Reponer</button>
        <button class="btn-table danger" onclick="deleteIngredient('${ing.id}')">🗑️</button>
      </td>
    </tr>`;
  }).join('') || '<tr><td colspan="8" class="table-empty">No hay insumos registrados</td></tr>';
}

function _ingredientFormHTML(ing) {
  const suppliers = DB.all('suppliers');
  return `
  <div style="text-align:left;">
    <h3 style="margin:0 0 16px;">${ing ? '✏️ Editar Insumo' : '➕ Nuevo Insumo'}</h3>
    <div class="form-field"><label>Nombre</label><input id="ing-name" value="${ing?.name || ''}" placeholder="Ej: Camarón" /></div>
    <div style="display:flex; gap:10px;">
      <div class="form-field" style="flex:1;"><label>Unidad</label>
        <select id="ing-unit">
          ${['kg','L','und','paq'].map(u => `<option value="${u}" ${ing?.unit===u?'selected':''}>${u}</option>`).join('')}
        </select>
      </div>
      <div class="form-field" style="flex:1;"><label>Costo/Unidad ($)</label><input id="ing-cost" type="number" step="0.01" value="${ing?.cost ?? ''}" /></div>
    </div>
    <div style="display:flex; gap:10px;">
      <div class="form-field" style="flex:1;"><label>Stock Actual</label><input id="ing-stock" type="number" step="0.01" value="${ing?.stock ?? 0}" /></div>
      <div class="form-field" style="flex:1;"><label>Stock Mínimo (alerta)</label><input id="ing-min" type="number" step="0.01" value="${ing?.minStock ?? 0}" /></div>
    </div>
    <div class="form-field"><label>Proveedor</label>
      <select id="ing-supplier">
        <option value="">— Sin asignar —</option>
        ${suppliers.map(s => `<option value="${s.id}" ${ing?.supplierId===s.id?'selected':''}>${s.name}</option>`).join('')}
      </select>
    </div>
    <div class="modal-actions">
      <button class="btn-admin primary" onclick="saveIngredient(${ing ? `'${ing.id}'` : 'null'})">Guardar</button>
      <button class="btn-admin secondary" onclick="closeAdminModal()">Cancelar</button>
    </div>
  </div>`;
}

function openAddIngredient() {
  const modal = $('admin-modal'); const content = $('admin-modal-content');
  if (!modal || !content) return;
  content.innerHTML = _ingredientFormHTML(null);
  modal.classList.add('open');
}

function editIngredient(id) {
  const ing = DB.byId('ingredients', id);
  if (!ing) return;
  const modal = $('admin-modal'); const content = $('admin-modal-content');
  if (!modal || !content) return;
  content.innerHTML = _ingredientFormHTML(ing);
  modal.classList.add('open');
}

function saveIngredient(id) {
  const data = {
    name: $('ing-name')?.value?.trim(),
    unit: $('ing-unit')?.value || 'und',
    cost: parseFloat($('ing-cost')?.value) || 0,
    stock: parseFloat($('ing-stock')?.value) || 0,
    minStock: parseFloat($('ing-min')?.value) || 0,
    supplierId: $('ing-supplier')?.value || null,
    active: true,
  };
  if (!data.name) { showAdminToast('El nombre es obligatorio', 'error'); return; }
  if (id) DB.update('ingredients', id, data);
  else DB.insert('ingredients', data);
  closeAdminModal();
  renderIngredientsTable();
  showAdminToast('Insumo guardado', 'success');
}

function deleteIngredient(id) {
  adminConfirm('¿Eliminar este insumo? Las recetas que lo usen dejarán de descontar stock para ese ingrediente.', () => {
    DB.update('ingredients', id, { active: false });
    renderIngredientsTable();
    showAdminToast('Insumo desactivado', 'success');
  }, { icon: '🗑️', confirmLabel: 'Eliminar', confirmClass: 'danger' });
}

function quickPurchase(ingredientId) {
  const ing = DB.byId('ingredients', ingredientId);
  if (!ing) return;
  adminPrompt(`Cantidad a reponer de "${ing.name}" (${ing.unit}):`, (val) => {
    const qty = parseFloat(val);
    if (!qty || isNaN(qty) || qty <= 0) return;
    InventoryEngine.registerPurchase(ingredientId, qty, ing.cost, ing.supplierId, 'Reposición rápida');
    renderIngredientsTable();
    showAdminToast(`+${qty} ${ing.unit} agregado a ${ing.name}`, 'success');
  }, { icon: '📦', confirmLabel: 'Reponer', type: 'number', placeholder: 'Cantidad' });
}

// ── RECETAS ────────────────────────────────────────
function renderRecipesPage() {
  const el = $('recipes-list');
  if (!el || !window.InventoryEngine) return;
  const search = ($('recipes-search')?.value || '').toLowerCase();
  const products = DB.all('products').filter(p => p.name.toLowerCase().includes(search))
    .sort((a, b) => a.order - b.order);
  const ingredients = DB.all('ingredients').filter(i => i.active !== false);

  el.innerHTML = products.map(p => {
    const recipe = InventoryEngine.getRecipe(p.id) || { items: [] };
    const cost = InventoryEngine.dishCost(p.id);
    const rows = (recipe.items || []).map((it, idx) => {
      const ing = ingredients.find(i => i.id === it.id);
      return `
      <div style="display:flex; gap:8px; align-items:center; margin-bottom:6px;">
        <select style="flex:2" onchange="updateRecipeItem('${p.id}',${idx},'id',this.value)">
          ${ingredients.map(i => `<option value="${i.id}" ${i.id===it.id?'selected':''}>${i.name} (${i.unit})</option>`).join('')}
        </select>
        <input type="number" step="0.001" value="${it.qty}" style="flex:1" onchange="updateRecipeItem('${p.id}',${idx},'qty',this.value)" />
        <span style="font-size:11px;color:var(--text2);width:60px;">${ing?.unit || ''}</span>
        <button class="btn-table danger" onclick="removeRecipeItem('${p.id}',${idx})">✕</button>
      </div>`;
    }).join('');

    return `
    <div style="background:var(--surface); border:1px solid var(--border); border-radius:var(--radius); padding:16px; margin-bottom:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <div>
          <strong>${p.emoji || '🍽️'} ${p.name}</strong>
          <span style="font-size:12px; color:var(--text2); margin-left:8px;">Precio: $${p.price.toFixed(2)} · Costo receta: $${cost.toFixed(2)}</span>
        </div>
        <button class="btn-table primary" onclick="addRecipeItem('${p.id}')">+ Insumo</button>
      </div>
      <div id="recipe-items-${p.id}">${rows || '<div style="color:var(--text2); font-size:12px;">Sin insumos asignados aún.</div>'}</div>
    </div>`;
  }).join('') || '<div class="table-empty">No hay platos que coincidan</div>';
}

function addRecipeItem(productId) {
  const ingredients = DB.all('ingredients').filter(i => i.active !== false);
  if (!ingredients.length) { showAdminToast('Primero crea al menos un insumo', 'error'); return; }
  const recipe = InventoryEngine.getRecipe(productId) || { items: [] };
  const product = DB.byId('products', productId);
  const items = [...(recipe.items || []), { id: ingredients[0].id, qty: 0.1 }];
  InventoryEngine.saveRecipe(productId, product?.name || '', items);
  renderRecipesPage();
}

function updateRecipeItem(productId, idx, field, value) {
  const recipe = InventoryEngine.getRecipe(productId);
  if (!recipe) return;
  const items = [...recipe.items];
  items[idx] = { ...items[idx], [field]: field === 'qty' ? (parseFloat(value) || 0) : value };
  const product = DB.byId('products', productId);
  InventoryEngine.saveRecipe(productId, product?.name || '', items);
  renderRecipesPage();
}

function removeRecipeItem(productId, idx) {
  const recipe = InventoryEngine.getRecipe(productId);
  if (!recipe) return;
  const items = recipe.items.filter((_, i) => i !== idx);
  const product = DB.byId('products', productId);
  InventoryEngine.saveRecipe(productId, product?.name || '', items);
  renderRecipesPage();
}

// ── PROVEEDORES ────────────────────────────────────
function renderSuppliersTable() {
  const el = $('suppliers-table-body');
  if (!el) return;
  const suppliers = DB.all('suppliers');
  el.innerHTML = suppliers.map(s => `
  <tr>
    <td><strong>${s.name}</strong></td>
    <td>${s.category || '—'}</td>
    <td>${s.phone || '—'}</td>
    <td>${s.active !== false ? '<span class="badge badge-delivered">Activo</span>' : '<span class="badge badge-cancelled">Inactivo</span>'}</td>
    <td>
      <button class="btn-table primary" onclick="editSupplier('${s.id}')">✏️ Editar</button>
      <button class="btn-table danger" onclick="deleteSupplier('${s.id}')">🗑️ Eliminar</button>
    </td>
  </tr>`).join('') || '<tr><td colspan="5" class="table-empty">No hay proveedores registrados</td></tr>';
}

function _supplierFormHTML(s) {
  return `
  <div style="text-align:left;">
    <h3 style="margin:0 0 16px;">${s ? '✏️ Editar Proveedor' : '➕ Nuevo Proveedor'}</h3>
    <div class="form-field"><label>Nombre</label><input id="sup-name" value="${s?.name || ''}" /></div>
    <div class="form-field"><label>Categoría</label><input id="sup-category" value="${s?.category || ''}" placeholder="Ej: Mariscos, Vegetales..." /></div>
    <div class="form-field"><label>Teléfono</label><input id="sup-phone" value="${s?.phone || ''}" /></div>
    <div class="modal-actions">
      <button class="btn-admin primary" onclick="saveSupplier(${s ? `'${s.id}'` : 'null'})">Guardar</button>
      <button class="btn-admin secondary" onclick="closeAdminModal()">Cancelar</button>
    </div>
  </div>`;
}

function openAddSupplier() {
  const modal = $('admin-modal'); const content = $('admin-modal-content');
  content.innerHTML = _supplierFormHTML(null);
  modal.classList.add('open');
}

function editSupplier(id) {
  const s = DB.byId('suppliers', id);
  const modal = $('admin-modal'); const content = $('admin-modal-content');
  content.innerHTML = _supplierFormHTML(s);
  modal.classList.add('open');
}

function saveSupplier(id) {
  const data = {
    name: $('sup-name')?.value?.trim(),
    category: $('sup-category')?.value?.trim(),
    phone: $('sup-phone')?.value?.trim(),
    active: true,
  };
  if (!data.name) { showAdminToast('El nombre es obligatorio', 'error'); return; }
  if (id) DB.update('suppliers', id, data);
  else DB.insert('suppliers', data);
  closeAdminModal();
  renderSuppliersTable();
  showAdminToast('Proveedor guardado', 'success');
}

function deleteSupplier(id) {
  adminConfirm('¿Eliminar este proveedor?', () => {
    DB.update('suppliers', id, { active: false });
    renderSuppliersTable();
    showAdminToast('Proveedor desactivado', 'success');
  }, { icon: '🗑️', confirmLabel: 'Eliminar', confirmClass: 'danger' });
}

// ── COMPRAS ────────────────────────────────────────
function renderPurchasesTable() {
  const el = $('purchases-table-body');
  if (!el) return;
  const purchases = DB.all('purchase_orders').sort((a, b) => b.createdAt - a.createdAt);
  const suppliers = DB.all('suppliers');
  el.innerHTML = purchases.map(p => {
    const sup = suppliers.find(s => s.id === p.supplierId);
    return `
    <tr>
      <td>${new Date(p.createdAt).toLocaleDateString('es-VE')}</td>
      <td>${p.ingredientName}</td>
      <td>${p.qty}</td>
      <td>$${p.unitCost.toFixed(3)}</td>
      <td>$${p.total.toFixed(2)}</td>
      <td>${sup ? sup.name : '—'}</td>
      <td>${p.note || '—'}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="7" class="table-empty">No hay compras registradas</td></tr>';
}

function openRegisterPurchase() {
  const ingredients = DB.all('ingredients').filter(i => i.active !== false);
  const suppliers = DB.all('suppliers');
  const modal = $('admin-modal'); const content = $('admin-modal-content');
  content.innerHTML = `
  <div style="text-align:left;">
    <h3 style="margin:0 0 16px;">🧾 Registrar Compra</h3>
    <div class="form-field"><label>Insumo</label>
      <select id="pur-ingredient">${ingredients.map(i => `<option value="${i.id}">${i.name} (${i.unit})</option>`).join('')}</select>
    </div>
    <div style="display:flex; gap:10px;">
      <div class="form-field" style="flex:1;"><label>Cantidad</label><input id="pur-qty" type="number" step="0.01" /></div>
      <div class="form-field" style="flex:1;"><label>Costo/Unidad ($)</label><input id="pur-cost" type="number" step="0.001" /></div>
    </div>
    <div class="form-field"><label>Proveedor</label>
      <select id="pur-supplier"><option value="">— Usar proveedor del insumo —</option>${suppliers.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select>
    </div>
    <div class="form-field"><label>Nota (opcional)</label><input id="pur-note" placeholder="Ej: Factura #1234" /></div>
    <div class="modal-actions">
      <button class="btn-admin primary" onclick="saveRegisterPurchase()">Registrar</button>
      <button class="btn-admin secondary" onclick="closeAdminModal()">Cancelar</button>
    </div>
  </div>`;
  modal.classList.add('open');
}

function saveRegisterPurchase() {
  const ingredientId = $('pur-ingredient')?.value;
  const qty = parseFloat($('pur-qty')?.value);
  const unitCost = parseFloat($('pur-cost')?.value);
  const supplierId = $('pur-supplier')?.value || null;
  const note = $('pur-note')?.value?.trim();
  if (!ingredientId || !qty || qty <= 0 || isNaN(unitCost) || unitCost < 0) {
    showAdminToast('Completa cantidad y costo correctamente', 'error'); return;
  }
  InventoryEngine.registerPurchase(ingredientId, qty, unitCost, supplierId, note);
  closeAdminModal();
  renderPurchasesTable();
  renderIngredientsTable();
  showAdminToast('Compra registrada, stock actualizado', 'success');
}

// ── MERMAS ─────────────────────────────────────────
function renderWasteTable() {
  const el = $('waste-table-body');
  if (!el) return;
  const waste = DB.all('stock_movements').filter(m => m.type === 'waste').sort((a, b) => b.createdAt - a.createdAt);
  const ingredients = DB.all('ingredients');
  el.innerHTML = waste.map(m => {
    const ing = ingredients.find(i => i.id === m.ingredientId);
    return `
    <tr>
      <td>${new Date(m.createdAt).toLocaleDateString('es-VE')}</td>
      <td>${ing ? ing.name : '—'}</td>
      <td>${Math.abs(m.qty)} ${ing?.unit || ''}</td>
      <td>${m.reason || '—'}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="4" class="table-empty">No hay mermas registradas</td></tr>';
}

function openRegisterWaste() {
  const ingredients = DB.all('ingredients').filter(i => i.active !== false);
  const modal = $('admin-modal'); const content = $('admin-modal-content');
  content.innerHTML = `
  <div style="text-align:left;">
    <h3 style="margin:0 0 16px;">🗑️ Registrar Merma</h3>
    <div class="form-field"><label>Insumo</label>
      <select id="waste-ingredient">${ingredients.map(i => `<option value="${i.id}">${i.name} (${i.unit})</option>`).join('')}</select>
    </div>
    <div class="form-field"><label>Cantidad</label><input id="waste-qty" type="number" step="0.01" /></div>
    <div class="form-field"><label>Motivo</label>
      <select id="waste-reason">
        <option value="Vencido">Vencido</option>
        <option value="Dañado">Dañado</option>
        <option value="Error de cocina">Error de cocina</option>
        <option value="Derrame/Accidente">Derrame/Accidente</option>
        <option value="Otro">Otro</option>
      </select>
    </div>
    <div class="modal-actions">
      <button class="btn-admin primary" onclick="saveRegisterWaste()">Registrar</button>
      <button class="btn-admin secondary" onclick="closeAdminModal()">Cancelar</button>
    </div>
  </div>`;
  modal.classList.add('open');
}

function saveRegisterWaste() {
  const ingredientId = $('waste-ingredient')?.value;
  const qty = parseFloat($('waste-qty')?.value);
  const reason = $('waste-reason')?.value;
  if (!ingredientId || !qty || qty <= 0) { showAdminToast('Indica una cantidad válida', 'error'); return; }
  InventoryEngine.registerWaste(ingredientId, qty, reason);
  closeAdminModal();
  renderWasteTable();
  renderIngredientsTable();
  showAdminToast('Merma registrada', 'success');
}

// ── RENTABILIDAD ───────────────────────────────────
function renderProfitabilityTable() {
  const el = $('profitability-table-body');
  if (!el || !window.InventoryEngine) return;
  const report = InventoryEngine.profitabilityReport();
  el.innerHTML = report.map(r => `
  <tr${r.marginPct < 40 ? ' style="background:rgba(200,16,46,.06)"' : ''}>
    <td><strong>${r.name}</strong></td>
    <td>$${r.price.toFixed(2)}</td>
    <td>$${r.theoreticalCost.toFixed(2)}</td>
    <td>$${r.margin.toFixed(2)}</td>
    <td style="font-weight:800; color:${r.marginPct < 40 ? 'var(--primary)' : 'var(--success)'}">${r.marginPct.toFixed(1)}%</td>
  </tr>`).join('') || '<tr><td colspan="5" class="table-empty">Sin datos de recetas todavía</td></tr>';
}

/* ══════════════════════════════════════════════════
   QR DE MESAS — Menú digital & Impresión Individual
   ══════════════════════════════════════════════════ */
function renderTableQRCodes() {
  const grid = $('qr-grid');
  if (!grid || typeof QRCode === 'undefined') return;
  const count = parseInt($('qr-table-count')?.value) || 20;
  const basePath = location.href.replace(/admin\.html.*$/, '');

  grid.innerHTML = '';
  for (let t = 1; t <= count; t++) {
    const card = document.createElement('div');
    card.style.cssText = 'background:#191c1f; border:1px solid #524439; border-radius:0px; padding:16px; text-align:center; display:flex; flex-direction:column; align-items:center; justify-content:space-between;';
    card.innerHTML = `
      <div style="background:#fff; padding:12px; display:inline-block; margin-bottom:10px;">
        <div id="qr-box-${t}" style="display:flex; align-items:center; justify-content:center;"></div>
      </div>
      <div style="color:#ffb77b; font-weight:900; font-size:16px; text-transform:uppercase; letter-spacing:1px; margin-bottom:2px;">Mesa ${t}</div>
      <div style="color:#d8c3b4; font-weight:700; font-size:11px; text-transform:uppercase; letter-spacing:1px; margin-bottom:12px;">Pizza House Club</div>
      <button class="btn-admin primary" onclick="printSingleTableQR(${t})" style="width:100%; font-size:11px; padding:8px 10px; font-weight:800; display:flex; align-items:center; justify-content:center; gap:6px;">
        🖨️ Imprimir Mesa ${t}
      </button>
    `;
    grid.appendChild(card);
    new QRCode(card.querySelector(`#qr-box-${t}`), {
      text: `${basePath}digital-menu.html?mesa=${t}`,
      width: 130, height: 130,
      colorDark: '#000000', colorLight: '#ffffff',
      correctLevel: QRCode.CorrectLevel.H,
    });
  }
}

function printSingleTableQR(tableNumber) {
  const basePath = location.href.replace(/admin\.html.*$/, '');
  const qrUrl = `${basePath}digital-menu.html?mesa=${tableNumber}`;

  // Temporary container to generate high-res QR for print
  const tempDiv = document.createElement('div');
  new QRCode(tempDiv, {
    text: qrUrl,
    width: 260, height: 260,
    colorDark: '#000000', colorLight: '#ffffff',
    correctLevel: QRCode.CorrectLevel.H,
  });

  setTimeout(() => {
    const qrImg = tempDiv.querySelector('img')?.src || tempDiv.querySelector('canvas')?.toDataURL();
    const printWin = window.open('', '_blank', 'width=600,height=700');
    if (!printWin) {
      alert('Por favor permite las ventanas emergentes para imprimir el código QR.');
      return;
    }

    printWin.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>QR Mesa ${tableNumber} · Pizza House Club</title>
        <style>
          @page { size: auto; margin: 15mm; }
          body {
            font-family: 'Helvetica Neue', Arial, sans-serif;
            background: #fff;
            color: #111;
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 90vh;
            margin: 0;
            padding: 20px;
          }
          .qr-stand {
            border: 3px solid #111;
            padding: 36px 28px;
            text-align: center;
            width: 320px;
            border-radius: 12px;
            box-sizing: border-box;
          }
          .brand-logo { width: 64px; height: 64px; margin-bottom: 8px; }
          .brand-name { font-size: 20px; font-weight: 900; letter-spacing: 2px; text-transform: uppercase; margin: 0; color: #000; }
          .brand-sub { font-size: 11px; font-weight: 700; color: #c8803f; letter-spacing: 2px; text-transform: uppercase; margin-bottom: 18px; }
          .table-title { font-size: 32px; font-weight: 900; margin: 10px 0; text-transform: uppercase; border-top: 2px solid #eee; border-bottom: 2px solid #eee; padding: 6px 0; }
          .qr-image { width: 220px; height: 220px; margin: 12px auto; display: block; }
          .instructions { font-size: 12px; font-weight: 700; color: #444; margin-top: 14px; line-height: 1.4; }
          .footer { font-size: 10px; color: #888; margin-top: 14px; text-transform: uppercase; letter-spacing: 1px; }
        </style>
      </head>
      <body>
        <div class="qr-stand">
          <img class="brand-logo" src="${basePath}img/logo_pizzahouseclub.svg" alt="Pizza House Club Logo" />
          <h1 class="brand-name">Pizza House</h1>
          <div class="brand-sub">Ciudad Ojeda</div>
          
          <div class="table-title">MESA ${tableNumber}</div>
          
          <img class="qr-image" src="${qrImg}" alt="QR Mesa ${tableNumber}" />
          
          <div class="instructions">
            📱 Escanea con tu cámara para ver la Carta Digital y llamar al mesero
          </div>
          
          <div class="footer">@pizzahouseclub · WhatsApp 0412-1648273</div>
        </div>
        <script>
          window.onload = function() {
            window.focus();
            window.print();
            setTimeout(function() { window.close(); }, 1500);
          };
        </script>
      </body>
      </html>
    `);
    printWin.document.close();
  }, 200);
}

if (typeof printSingleTableQR !== 'undefined') window.printSingleTableQR = printSingleTableQR;
if (typeof renderTableQRCodes !== 'undefined') window.renderTableQRCodes = renderTableQRCodes;


/* ══════════════════════════════════════════════════
   STAFF — Meseros con PIN individual
   ══════════════════════════════════════════════════ */
const _staffRoleLabel = r => ({ waiter: '🪑 Mesero', kitchen: '🍳 Cocina' }[r] || r);

function renderStaffTable() {
  const el = $('staff-table-body');
  if (!el) return;
  const staff = DB.all('users').filter(u => u.role === 'waiter' || u.role === 'kitchen').sort((a, b) => a.name.localeCompare(b.name));
  el.innerHTML = staff.map(w => `
  <tr>
    <td><strong>👤 ${w.name}</strong></td>
    <td>${_staffRoleLabel(w.role)}</td>
    <td>${w.active !== false ? '<span class="badge badge-delivered">Activo</span>' : '<span class="badge badge-cancelled">Inactivo</span>'}</td>
    <td>
      <button class="btn-table primary" onclick="editWaiterName('${w.id}')">✏️ Nombre</button>
      <button class="btn-table" onclick="resetWaiterPinPrompt('${w.id}')">🔑 Reiniciar PIN</button>
      <button class="btn-table" onclick="toggleWaiterActive('${w.id}', ${w.active === false})">
        ${w.active === false ? '🟢 Activar' : '🔴 Desactivar'}
      </button>
    </td>
  </tr>`).join('') || '<tr><td colspan="4" class="table-empty">No hay personal registrado</td></tr>';

  renderWaiterPerformance();
}

function openAddWaiter() {
  const modal = $('admin-modal'); const content = $('admin-modal-content');
  if (!modal || !content) return;
  content.innerHTML = `
  <div style="text-align:left;">
    <h3 style="margin:0 0 16px;">➕ Nuevo Miembro del Personal</h3>
    <div class="form-field"><label>Nombre</label><input id="waiter-name" placeholder="Ej: Carlos Pérez" /></div>
    <div class="form-field"><label>Rol</label>
      <select id="waiter-role">
        <option value="waiter">🪑 Mesero</option>
        <option value="kitchen">🍳 Cocina</option>
      </select>
    </div>
    <div class="form-field"><label>PIN (4 a 6 dígitos)</label><input id="waiter-pin" type="text" inputmode="numeric" maxlength="6" placeholder="Ej: 1234" /></div>
    <div class="modal-actions">
      <button class="btn-admin primary" onclick="saveNewWaiter()">Crear</button>
      <button class="btn-admin secondary" onclick="closeAdminModal()">Cancelar</button>
    </div>
  </div>`;
  modal.classList.add('open');
}

async function saveNewWaiter() {
  const name = $('waiter-name')?.value?.trim();
  const pin = $('waiter-pin')?.value?.trim();
  const role = $('waiter-role')?.value || 'waiter';
  try {
    await Auth.registerStaffPin({ name, pin, role });
    closeAdminModal();
    renderStaffTable();
    showAdminToast('Personal creado', 'success');
  } catch (e) {
    showAdminToast(e.message, 'error');
  }
}

// ── DESEMPEÑO DE MESEROS ──────────────────────────
function renderWaiterPerformance() {
  const el = $('staff-perf-table-body');
  if (!el) return;
  const period = $('staff-perf-period')?.value || 'all';
  let since = 0;
  if (period === 'today') since = DB.startOfDay();
  else if (period === 'week') since = DB.startOfWeek();
  else if (period === 'month') since = DB.startOfMonth();

  const waiters = DB.all('users').filter(u => u.role === 'waiter');
  const orders = DB.all('orders').filter(o => o.waiterId && o.status !== 'cancelled' && o.createdAt >= since);

  const rows = waiters.map(w => {
    const wOrders = orders.filter(o => o.waiterId === w.id);
    const totalSales = wOrders.reduce((a, o) => a + (o.total || 0), 0);
    const avgTicket = wOrders.length ? totalSales / wOrders.length : 0;
    const delivered = wOrders.filter(o => o.status === 'delivered' && o.deliveredAt);
    const avgServiceMs = delivered.length
      ? delivered.reduce((a, o) => a + (o.deliveredAt - o.createdAt), 0) / delivered.length
      : null;
    const avgServiceLabel = avgServiceMs != null
      ? `${Math.floor(avgServiceMs / 60000)} min`
      : '—';
    return { name: w.name, count: wOrders.length, totalSales, avgTicket, avgServiceLabel };
  }).sort((a, b) => b.totalSales - a.totalSales);

  el.innerHTML = rows.map(r => `
  <tr>
    <td><strong>👤 ${r.name}</strong></td>
    <td>${r.count}</td>
    <td>$${r.totalSales.toFixed(2)}</td>
    <td>$${r.avgTicket.toFixed(2)}</td>
    <td>${r.avgServiceLabel}</td>
  </tr>`).join('') || '<tr><td colspan="5" class="table-empty">Sin pedidos registrados en este periodo</td></tr>';
}

function editWaiterName(userId) {
  const w = DB.byId('users', userId);
  if (!w) return;
  adminPrompt('Nuevo nombre del mesero:', (name) => {
    if (!name || !name.trim()) return;
    DB.update('users', userId, { name: name.trim() });
    renderStaffTable();
    showAdminToast('Nombre actualizado', 'success');
  }, { icon: '✏️', confirmLabel: 'Guardar', defaultValue: w.name });
}

function resetWaiterPinPrompt(userId) {
  adminPrompt('Nuevo PIN (4 a 6 dígitos):', async (pin) => {
    try {
      await Auth.resetStaffPin(userId, pin.trim());
      showAdminToast('PIN actualizado', 'success');
    } catch (e) {
      showAdminToast(e.message, 'error');
    }
  }, { icon: '🔑', confirmLabel: 'Guardar', type: 'text', placeholder: 'Ej: 4321' });
}

function toggleWaiterActive(userId, active) {
  DB.update('users', userId, { active });
  renderStaffTable();
  showAdminToast(`Mesero ${active ? 'activado' : 'desactivado'}`, 'success');
}

function toggleProductAvailability(productId, available) {
  DB.update('products', productId, { available });
  showAdminToast(`Producto ${available ? 'disponible' : 'marcado como agotado'}`, 'success');
}

function toggleProductActive(productId, active) {
  DB.update('products', productId, { active });
  renderMenuGrid();
  showAdminToast(`Producto ${active ? 'activado' : 'desactivado'}`, 'success');
}

function restockProduct(productId) {
  const p = DB.byId('products', productId);
  if (!p) return;
  adminPrompt(`Cantidad a reponer para "${p.name}" (stock actual: ${p.stock}, vendidos hoy: ${p.soldToday||0}):`, (val) => {
    const qty = parseInt(val);
    if (!qty || isNaN(qty) || qty <= 0) return;
    DB.update('products', productId, { stock: p.stock + qty, available: true });
    DB.insert('inventory_logs', { productId, productName: p.name, quantity: qty, type: 'restock', notes: 'Restock manual desde admin' });
    renderMenuGrid();
    showAdminToast(`+${qty} unidades agregadas a ${p.name}`, 'success');
  }, { icon: '📦', confirmLabel: 'Reponer', type: 'number', placeholder: 'Cantidad' });
}

function openAddProduct() {
  _editingProduct = null;
  $('product-form-title').textContent = '➕ Nuevo Producto';
  $('product-form').reset();
  $('product-modal').classList.add('open');
}

function editProduct(productId) {
  const p = DB.byId('products', productId);
  if (!p) return;
  _editingProduct = p;
  $('product-form-title').textContent = '✏️ Editar Producto';
  ['name','cat','desc','price','cost','emoji','calories','stock'].forEach(f => {
    const el = $('pf-' + f);
    if (el) el.value = p[f] || '';
  });
  $('pf-popular').checked = !!p.popular;
  $('product-modal').classList.add('open');
}

function saveProduct() {
  const data = {
    name: $('pf-name')?.value?.trim(),
    cat: $('pf-cat')?.value?.trim(),
    desc: $('pf-desc')?.value?.trim(),
    price: parseFloat($('pf-price')?.value) || 0,
    cost: parseFloat($('pf-cost')?.value) || 0,
    emoji: $('pf-emoji')?.value?.trim() || '🍔',
    calories: parseInt($('pf-calories')?.value) || 0,
    stock: parseInt($('pf-stock')?.value) || 0,
    popular: $('pf-popular')?.checked || false,
    available: true, active: true,
    rating: _editingProduct?.rating || 4.5,
    pts: Math.round((parseFloat($('pf-price')?.value) || 0) * 10),
    soldToday: _editingProduct?.soldToday || 0,
    order: _editingProduct?.order || DB.count('products') + 1,
  };
  if (!data.name || !data.cat || data.price <= 0) {
    showAdminToast('Completa todos los campos requeridos', 'error'); return;
  }
  if (_editingProduct) {
    DB.update('products', _editingProduct.id, data);
    showAdminToast('Producto actualizado', 'success');
  } else {
    DB.insert('products', data);
    showAdminToast('Producto creado', 'success');
  }
  closeAdminModal();
  renderMenuGrid();
}

function deleteProduct(productId) {
  const p = DB.byId('products', productId);
  if (!p) return;
  
  // Close editing modal first so the confirmation dialog is visible
  document.getElementById('product-modal')?.classList.remove('open');
  
  adminConfirm(`¿Eliminar <strong>${p.name}</strong>? Esta acción no se puede deshacer.`, () => {
    DB.remove('products', productId);
    if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
      FirestoreSync.deleteDoc('products', productId).catch(err => console.warn(err));
    }
    renderMenuGrid();
    showAdminToast('Producto eliminado', 'success');
  }, { icon: '🗑️', confirmLabel: 'Eliminar', confirmClass: 'danger' });
}

function deleteActiveProduct() {
  if (_editingProduct) {
    deleteProduct(_editingProduct.id);
  }
}

function deleteActiveCoupon() {
  if (_editingCoupon) {
    deleteCoupon(_editingCoupon.id);
  }
}

function resetDailySoldCounts() {
  adminConfirm('¿Reiniciar los contadores de ventas diarias? Haz esto al inicio de cada día.', () => {
    DB.all('products').forEach(p => DB.update('products', p.id, { soldToday: 0, available: true }));
    renderMenuGrid();
    showAdminToast('Contadores del día reiniciados ✅', 'success');
  }, { icon: '🔄', confirmLabel: 'Reiniciar', confirmClass: 'primary' });
}

/* ══════════════════════════════════════════════════
   COUPONS MANAGEMENT
   ══════════════════════════════════════════════════ */
let _editingCoupon = null;

function renderCouponsTable() {
  const coupons = DB.all('coupons') || [];
  const el = $('coupons-table-body');
  if (!el) return;

  el.innerHTML = coupons.map(c => `
  <tr>
    <td><strong>${c.code}</strong></td>
    <td>${c.discountPct}%</td>
    <td>$${(c.minOrder || 0).toFixed(2)}</td>
    <td>
      <span class="badge badge-${c.active ? 'delivered' : 'cancelled'}">
        ${c.active ? 'Activo' : 'Inactivo'}
      </span>
    </td>
    <td>
      <button class="btn-table primary" onclick="editCoupon('${c.id}')">✏️ Editar</button>
      <button class="btn-table" onclick="toggleCouponActive('${c.id}', ${!c.active})">
        ${c.active ? '🔴 Desactivar' : '🟢 Activar'}
      </button>
      <button class="btn-table danger" onclick="deleteCoupon('${c.id}')">🗑️ Eliminar</button>
    </td>
  </tr>`).join('') || `<tr><td colspan="5" class="table-empty">No hay cupones creados</td></tr>`;
}

function openAddCoupon() {
  _editingCoupon = null;
  $('coupon-form-title').textContent = '🎟️ Nuevo Cupón';
  $('coupon-form').reset();
  $('coupon-modal').classList.add('open');
}

function editCoupon(couponId) {
  const c = DB.byId('coupons', couponId);
  if (!c) return;
  _editingCoupon = c;
  $('coupon-form-title').textContent = '✏️ Editar Cupón';
  $('cf-code').value = c.code || '';
  $('cf-discount').value = c.discountPct || '';
  $('cf-min-spend').value = c.minOrder || 0;
  $('cf-active').checked = !!c.active;
  $('coupon-modal').classList.add('open');
}

function saveCoupon() {
  const data = {
    code: $('cf-code').value.trim().toUpperCase(),
    discountPct: parseInt($('cf-discount').value) || 0,
    minOrder: parseFloat($('cf-min-spend').value) || 0,
    active: $('cf-active').checked
  };

  if (!data.code || data.discountPct <= 0) {
    showAdminToast('Completa todos los campos requeridos', 'error');
    return;
  }

  if (_editingCoupon) {
    DB.update('coupons', _editingCoupon.id, data);
    showAdminToast('Cupón actualizado', 'success');
  } else {
    const exists = DB.findOne('coupons', { code: data.code });
    if (exists) {
      showAdminToast('El código de cupón ya existe', 'error');
      return;
    }
    DB.insert('coupons', data);
    showAdminToast('Cupón creado', 'success');
  }
  closeAdminModal();
  renderCouponsTable();
}

function toggleCouponActive(couponId, active) {
  DB.update('coupons', couponId, { active });
  renderCouponsTable();
  showAdminToast(`Cupón ${active ? 'activado' : 'desactivado'}`, 'success');
}

function deleteCoupon(couponId) {
  // Close editing modal first so the confirmation dialog is visible
  document.getElementById('coupon-modal')?.classList.remove('open');
  
  adminConfirm('¿Eliminar este cupón? Esta acción no se puede deshacer.', () => {
    DB.remove('coupons', couponId);
    renderCouponsTable();
    showAdminToast('Cupón eliminado', 'success');
  }, { icon: '🏟️', confirmLabel: 'Eliminar', confirmClass: 'danger' });
}

// ══════════════════════════════════════════════════
//   FINANCE
// ══════════════════════════════════════════════════
function setFinancePeriod(period) {
  _financePeriod = period;
  try { localStorage.setItem('qb_finance_period', period); } catch {}
  renderFinance();
}

// Convierte 'YYYY-MM-DD' a timestamp LOCAL de inicio (00:00:00) o fin (23:59:59.999) del día
function _dateStrToTs(dateStr, endOfDay = false) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return endOfDay ? new Date(y, m - 1, d, 23, 59, 59, 999).getTime() : new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

function applyFinanceCustomRange() {
  const from = $('finance-custom-from')?.value || '';
  const to = $('finance-custom-to')?.value || '';
  _financeCustomFrom = from;
  _financeCustomTo = to || from;
  renderFinance();
}

function renderFinance() {
  const startDay = DB.startOfDay();
  const startWeek = DB.startOfWeek();
  const startMonth = DB.startOfMonth();

  const allOrders = DB.all('orders');
  const allExpenses = DB.all('expenses');

  const revDay   = allOrders.filter(o => o.createdAt >= startDay   && o.status === 'delivered').reduce((a,o) => a+o.total, 0);
  const revWeek  = allOrders.filter(o => o.createdAt >= startWeek  && o.status === 'delivered').reduce((a,o) => a+o.total, 0);
  const revMonth = allOrders.filter(o => o.createdAt >= startMonth && o.status === 'delivered').reduce((a,o) => a+o.total, 0);

  const expDay   = allExpenses.filter(e => e.date >= startDay).reduce((a,e) => a+e.amount, 0);
  const expWeek  = allExpenses.filter(e => e.date >= startWeek).reduce((a,e) => a+e.amount, 0);
  const expMonth = allExpenses.filter(e => e.date >= startMonth).reduce((a,e) => a+e.amount, 0);

  // Rango personalizado (días anteriores / un rango de fechas específico)
  const customFromTs = _dateStrToTs(_financeCustomFrom, false);
  const customToTs = _dateStrToTs(_financeCustomTo || _financeCustomFrom, true);
  const revCustom = (customFromTs != null) ? allOrders.filter(o => o.createdAt >= customFromTs && o.createdAt <= customToTs && o.status === 'delivered').reduce((a,o) => a+o.total, 0) : 0;
  const expCustom = (customFromTs != null) ? allExpenses.filter(e => e.date >= customFromTs && e.date <= customToTs).reduce((a,e) => a+e.amount, 0) : 0;
  const customLabel = (_financeCustomFrom)
    ? (_financeCustomTo && _financeCustomTo !== _financeCustomFrom
        ? `Del ${_financeCustomFrom.split('-').reverse().join('/')} al ${_financeCustomTo.split('-').reverse().join('/')}`
        : _financeCustomFrom.split('-').reverse().join('/'))
    : 'Personalizado';

  // Valores del período actualmente seleccionado (Hoy / Semana / Mes / Personalizado)
  const periodMap = {
    day:    { start: startDay,   end: Infinity, label: 'Hoy',         rev: revDay,   exp: expDay },
    week:   { start: startWeek,  end: Infinity, label: 'Esta Semana', rev: revWeek,  exp: expWeek },
    month:  { start: startMonth, end: Infinity, label: 'Este Mes',    rev: revMonth, exp: expMonth },
    custom: { start: customFromTs ?? startDay, end: customToTs ?? Infinity, label: customLabel, rev: revCustom, exp: expCustom },
  };
  const P = periodMap[_financePeriod] || periodMap.month;
  const netProfit = P.rev - P.exp;

  // By payment method (del período seleccionado)
  const byMethod = allOrders.filter(o => o.status === 'delivered' && o.createdAt >= P.start && o.createdAt <= P.end)
    .reduce((a, o) => { a[o.paymentMethod] = (a[o.paymentMethod]||0) + o.total; return a; }, {});

  const periodToggleHTML = `
    <div style="margin-bottom:16px;">
      <div class="table-controls" style="display:flex; gap:6px; flex-wrap:wrap;">
        ${['day','week','month','custom'].map(p => `
          <button class="btn-admin ${_financePeriod === p ? 'primary' : 'secondary'}" style="padding:6px 14px; font-size:12px; margin:0;"
            onclick="setFinancePeriod('${p}')">${p === 'day' ? 'Hoy' : p === 'week' ? 'Semana' : p === 'month' ? 'Mes' : '📅 Días anteriores'}</button>
        `).join('')}
      </div>
      ${_financePeriod === 'custom' ? `
      <div style="display:flex; gap:8px; align-items:center; margin-top:10px; flex-wrap:wrap;">
        <label style="font-size:12px; color:var(--text2); display:flex; align-items:center; gap:6px;">
          Desde:
          <input type="date" id="finance-custom-from" class="filter-select" value="${_financeCustomFrom || ''}" onchange="applyFinanceCustomRange()" />
        </label>
        <label style="font-size:12px; color:var(--text2); display:flex; align-items:center; gap:6px;">
          Hasta:
          <input type="date" id="finance-custom-to" class="filter-select" value="${_financeCustomTo || ''}" onchange="applyFinanceCustomRange()" />
        </label>
      </div>` : ''}
    </div>`;

  // Cuentas por Cobrar (Clientes que nos deben)
  // Filtramos pedidos donde paymentStatus es 'pending' y no estén cancelados
  const accountsReceivable = allOrders.filter(o => o.paymentStatus === 'pending' && o.status !== 'cancelled');
  const totalReceivable = accountsReceivable.reduce((a, o) => a + o.total, 0);

  // Cuentas por Pagar (Gastos registrados que marquemos como pendientes/deuda a proveedor)
  // Para esto, añadiremos la propiedad 'paidStatus' ('pending' o 'paid') en los gastos
  const accountsPayable = allExpenses.filter(e => e.paidStatus === 'pending');
  const totalPayable = accountsPayable.reduce((a, e) => a + e.amount, 0);

  const el = $('finance-content');
  if (!el) return;

  el.innerHTML = `
  ${periodToggleHTML}
  <div class="finance-grid">
    <div class="finance-card">
      <h4>📈 Ingresos (${P.label})</h4>
      <div class="finance-value" style="color:var(--success)">$${P.rev.toFixed(2)}</div>
      <div class="finance-breakdown">
        <div class="fb-row"><span>Bs</span><span>${window.BCV ? window.BCV.formatBs(P.rev) : ''}</span></div>
      </div>
    </div>
    <div class="finance-card">
      <h4>📉 Gastos / Compras (${P.label})</h4>
      <div class="finance-value" style="color:var(--danger)">$${P.exp.toFixed(2)}</div>
      <div class="finance-breakdown">
        <div class="fb-row"><span>Bs</span><span>${window.BCV ? window.BCV.formatBs(P.exp) : ''}</span></div>
      </div>
    </div>
    <div class="finance-card">
      <h4>💰 Ganancia Neta (${P.label})</h4>
      <div class="finance-value" style="color:${netProfit >= 0 ? 'var(--success)' : 'var(--danger)'}">
        $${netProfit.toFixed(2)}
      </div>
      <div class="finance-breakdown">
        <div class="fb-row"><span>Ingresos</span><span>$${P.rev.toFixed(2)}</span></div>
        <div class="fb-row"><span>- Gastos</span><span>$${P.exp.toFixed(2)}</span></div>
        <div class="fb-row" style="font-weight:800"><span>= Ganancia</span><span>$${netProfit.toFixed(2)}</span></div>
      </div>
    </div>
    <div class="finance-card">
      <h4>💳 Ventas por Método (${P.label})</h4>
      <div class="finance-breakdown">
        <div class="fb-row"><span>📱 Pago Móvil</span><span>$${(byMethod.pago_movil||0).toFixed(2)}</span></div>
        <div class="fb-row"><span>💳 Tarjeta</span><span>$${(byMethod.tarjeta||0).toFixed(2)}</span></div>
        <div class="fb-row"><span>💵 Efectivo</span><span>$${(byMethod.efectivo||0).toFixed(2)}</span></div>
      </div>
    </div>
  </div>

  <!-- CONTROL DE DEUDAS (CLIENTES Y PROVEEDORES) -->
  <div class="charts-grid" style="margin-top:20px; display:grid; grid-template-columns:1fr 1fr; gap:16px;">
    
    <!-- CUENTAS POR COBRAR (CLIENTES DEBEN) -->
    <div class="data-table-wrap">
      <div class="table-header">
        <div>
          <span class="table-title">📌 Clientes que me Deben</span>
          <div style="font-size:12px; color:var(--success); font-weight:700;">Total por cobrar: $${totalReceivable.toFixed(2)}</div>
        </div>
        <button class="btn-admin primary" style="padding:4px 8px; font-size:11px;" onclick="openAddCustomerDebt()">+ Registrar Deuda</button>
      </div>
      <div style="max-height: 250px; overflow-y: auto; border: 1px solid var(--border2); border-radius: 8px; margin-top: 10px;">
        <table class="data-table" style="margin: 0;">
          <thead><tr><th>Cliente / Datos</th><th>Total</th><th>Acciones</th></tr></thead>
          <tbody>
          ${accountsReceivable.map(o => `
          <tr>
            <td>
              <strong>${o.userName || 'Invitado'}</strong><br>
              <span style="font-size:11px;color:#aaa">Tlf: ${o.userPhone || 'No registrado'}</span><br>
              <span style="font-size:10px;color:#888;background:#1e293b;padding:2px 6px;border-radius:4px;display:inline-block;margin-top:3px;">Pedido #${o.id}</span>
            </td>
            <td><strong style="color:var(--warning)">$${o.total.toFixed(2)}</strong></td>
            <td>
              <button class="btn-table success" onclick="approvePayment('${o.id}')" title="Marcar como Pagado">✅ Cobrado</button>
            </td>
          </tr>`).join('') || '<tr><td colspan="3" class="table-empty">Nadie debe dinero 🎉</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <!-- CUENTAS POR PAGAR (DEBEMOS A PROVEEDORES) -->
    <div class="data-table-wrap">
      <div class="table-header">
        <div>
          <span class="table-title">📌 Proveedores que les Debo</span>
          <div style="font-size:12px; color:var(--danger); font-weight:700;">Total por pagar: $${totalPayable.toFixed(2)}</div>
        </div>
        <button class="btn-admin primary" style="padding:4px 8px; font-size:11px;" onclick="openAddExpense()">+ Registrar Deuda</button>
      </div>
      <div style="max-height: 250px; overflow-y: auto; border: 1px solid var(--border2); border-radius: 8px; margin-top: 10px;">
        <table class="data-table" style="margin: 0;">
          <thead><tr><th>Descripción/Proveedor</th><th>Monto</th><th>Acciones</th></tr></thead>
          <tbody>
          ${accountsPayable.map(e => `
          <tr>
            <td>
              <strong>${e.description}</strong><br>
              <span style="font-size:11px;color:#aaa">${e.supplier || 'Proveedor genérico'}</span>
            </td>
            <td><strong style="color:var(--danger)">$${e.amount.toFixed(2)}</strong></td>
            <td>
              <button class="btn-table success" onclick="paySupplierExpense('${e.id}')" title="Marcar como Pagado">✅ Pagado</button>
            </td>
          </tr>`).join('') || '<tr><td colspan="3" class="table-empty">No hay deudas pendientes 🥳</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

  </div>
  
  <div class="data-table-wrap" style="margin-top:20px;">
    <div class="table-header">
      <span class="table-title">🧾 Historial de Gastos y Compras Pagadas</span>
      <div class="table-controls">
        <button class="btn-export" onclick="exportExpenses()">📥 Exportar</button>
      </div>
    </div>
    ${(() => {
      const paidExpenses = allExpenses.filter(e => e.paidStatus !== 'pending').sort((a,b) => b.date - a.date).slice(0, 60);
      if (!paidExpenses.length) return '<div class="table-empty" style="padding:24px;text-align:center;">Sin gastos registrados</div>';

      // Group by date (day)
      const grouped = {};
      paidExpenses.forEach(e => {
        const d = new Date(e.date);
        const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        const label = d.toLocaleDateString('es-VE', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        if (!grouped[key]) grouped[key] = { label, items: [], total: 0 };
        grouped[key].items.push(e);
        grouped[key].total += e.amount;
      });

      return Object.keys(grouped).sort((a,b) => b.localeCompare(a)).map(key => {
        const group = grouped[key];
        const capitalLabel = group.label.charAt(0).toUpperCase() + group.label.slice(1);
        return `
        <div style="margin-bottom:20px;">
          <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 12px; background:rgba(255,255,255,0.04); border-left:3px solid var(--primary,#C8102E); border-radius:0 6px 6px 0; margin-bottom:6px;">
            <span style="font-size:13px; font-weight:700; color:#e0e0e0;">📅 ${capitalLabel}</span>
            <span style="font-size:12px; font-weight:700; color:var(--danger,#C8102E);">Total: $${group.total.toFixed(2)}</span>
          </div>
          <table class="data-table" style="margin:0;">
            <thead><tr><th>Descripción</th><th>Categoría</th><th>Proveedor</th><th>Monto</th><th>Acc.</th></tr></thead>
            <tbody>
            ${group.items.map(e => `
            <tr>
              <td>${e.description}</td>
              <td><span class="badge badge-preparing">${e.category}</span></td>
              <td>${e.supplier || '-'}</td>
              <td><strong>$${e.amount.toFixed(2)}</strong></td>
              <td><button class="btn-table danger" onclick="deleteExpense('${e.id}')">🗑️</button></td>
            </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
      }).join('');
    })()}
  </div>`;

  renderFinanceChart();
}

function renderFinanceChart() {
  const el = $('chart-finance');
  if (!el) return;
  const months = [];
  const revenues = [];
  const expenses = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setMonth(d.getMonth() - i);
    const start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    const end   = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
    months.push(d.toLocaleDateString('es-VE', { month: 'short' }));
    revenues.push(DB.all('orders').filter(o => o.createdAt >= start && o.createdAt < end && o.status === 'delivered').reduce((a,o) => a+o.total, 0));
    expenses.push(DB.all('expenses').filter(e => e.date >= start && e.date < end).reduce((a,e) => a+e.amount, 0));
  }
  if (charts.finance) charts.finance.destroy();
  charts.finance = new Chart(el, {
    type: 'line',
    data: {
      labels: months,
      datasets: [
        { label: 'Ingresos', data: revenues, borderColor: '#38ef7d', backgroundColor: 'rgba(56,239,125,.1)', borderWidth: 2, tension: 0.4, fill: true },
        { label: 'Gastos',   data: expenses, borderColor: '#C8102E', backgroundColor: 'rgba(200,16,46,.1)',  borderWidth: 2, tension: 0.4, fill: true },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#999', font: { family: 'Outfit' } } } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#999' } },
        y: { grid: { color: 'rgba(255,255,255,.05)' }, ticks: { color: '#999', callback: v => '$' + v } },
      },
    },
  });
}

function openAddExpense() {
  const modal = $('admin-modal');
  const content = $('admin-modal-content');
  if (!modal || !content) return;
  content.innerHTML = `
  <h3>🧾 Registrar Gasto / Deuda</h3>
  <div class="form-field"><label>Descripción</label><input id="exp-desc" placeholder="Ej: Compra de carne"/></div>
  <div class="form-row">
    <div class="form-field"><label>Monto ($)</label><input id="exp-amount" type="number" step="0.01" placeholder="0.00"/></div>
    <div class="form-field"><label>Categoría</label>
      <select id="exp-cat">
        <option>Ingredientes</option><option>Bebidas</option><option>Operativo</option><option>Mantenimiento</option><option>Otros</option>
      </select>
    </div>
  </div>
  <div class="form-row">
    <div class="form-field"><label>Proveedor (opcional)</label><input id="exp-supplier" placeholder="Nombre del proveedor"/></div>
    <div class="form-field"><label>Estado del Pago</label>
      <select id="exp-paid-status">
        <option value="paid">✅ Pagado al Instante</option>
        <option value="pending">⏳ Pendiente por Pagar (Deuda)</option>
      </select>
    </div>
  </div>
  <div class="modal-actions">
    <button class="btn-admin primary" onclick="saveExpense()">💾 Guardar</button>
    <button class="btn-admin secondary" onclick="closeAdminModal()">Cancelar</button>
  </div>`;
  modal.classList.add('open');
}

function saveExpense() {
  const desc    = $('exp-desc')?.value?.trim();
  const amount  = parseFloat($('exp-amount')?.value);
  const cat     = $('exp-cat')?.value;
  const supplier= $('exp-supplier')?.value?.trim();
  const paidStatus = $('exp-paid-status')?.value || 'paid';
  
  if (!desc || !amount || amount <= 0) { showAdminToast('Completa los campos requeridos', 'error'); return; }
  
  DB.insert('expenses', { 
    description: desc, 
    amount, 
    category: cat, 
    supplier, 
    paidStatus, 
    date: Date.now() 
  });
  
  closeAdminModal();
  renderFinance();
  showAdminToast(paidStatus === 'pending' ? 'Deuda registrada con proveedor' : 'Gasto registrado', 'success');
}

function paySupplierExpense(expenseId) {
  adminConfirm('¿Marcar esta deuda como <strong>pagada</strong> al proveedor?', () => {
    DB.update('expenses', expenseId, { paidStatus: 'paid', date: Date.now() });
    renderFinance();
    showAdminToast('Deuda saldada con éxito ✅', 'success');
  }, { icon: '✅', confirmLabel: 'Sí, Pagado', confirmClass: 'primary' });
}

function deleteExpense(id) {
  adminConfirm('¿Eliminar este gasto del historial?', () => {
    DB.remove('expenses', id);
    renderFinance();
    showAdminToast('Gasto eliminado', 'success');
  }, { icon: '🗑️', confirmLabel: 'Eliminar', confirmClass: 'danger' });
}

function openAddCustomerDebt() {
  const modal = $('admin-modal');
  const content = $('admin-modal-content');
  if (!modal || !content) return;
  content.innerHTML = `
  <h3>📌 Registrar Deuda de Cliente</h3>
  <div class="form-field"><label>Nombre del Cliente</label><input id="debt-cust-name" placeholder="Ej: Carlos Mendoza"/></div>
  <div class="form-field" style="margin-top:12px;"><label>Teléfono (Opcional)</label><input id="debt-cust-phone" placeholder="Ej: 0424-1234567"/></div>
  <div class="form-field" style="margin-top:12px;"><label>Monto de la Deuda ($)</label><input id="debt-amount" type="number" step="0.01" placeholder="0.00"/></div>
  
  <div class="modal-actions" style="margin-top:20px;">
    <button class="btn-admin primary" onclick="saveCustomerDebt()">💾 Guardar</button>
    <button class="btn-admin secondary" onclick="closeAdminModal()">Cancelar</button>
  </div>`;
  modal.classList.add('open');
}

function saveCustomerDebt() {
  const name = $('debt-cust-name')?.value?.trim();
  const phone = $('debt-cust-phone')?.value?.trim();
  const amount = parseFloat($('debt-amount')?.value);

  if (!name || !amount || amount <= 0) {
    showAdminToast('❌ Completa los campos requeridos y asegúrate que el monto sea válido', 'error');
    return;
  }

  const orderId = DB.nextOrderId();
  DB.insert('orders', {
    id: orderId,
    userId: 'manual_debt',
    userName: name,
    userPhone: phone || '',
    userDni: '',
    items: [{
      productId: 'manual_debt_item',
      name: 'Deuda registrada manualmente',
      emoji: '📌',
      qty: 1,
      price: amount,
      subtotal: amount,
      modifierText: '',
      notes: 'Registro manual de deuda en finanzas',
      addedBy: 'Admin Finanzas'
    }],
    subtotal: amount,
    deliveryFee: 0,
    discount: 0,
    total: amount,
    orderType: 'dinein',
    dineInTable: null,
    paymentMethod: 'efectivo',
    paymentStatus: 'pending',
    status: 'pending',
    createdAt: Date.now()
  });

  closeAdminModal();
  renderFinance();
  showAdminToast('✅ Deuda de cliente registrada correctamente', 'success');
}

function exportExpenses() {
  const expenses = DB.all('expenses').sort((a,b) => b.date - a.date);
  const csv = ['Descripción,Categoría,Proveedor,Monto,Fecha', ...expenses.map(e =>
    `"${e.description}","${e.category}","${e.supplier||''}","${e.amount}","${new Date(e.date).toLocaleDateString('es-VE')}"`
  )].join('\n');
  
  // Prepended UTF-8 BOM so Excel opens accents correctly
  const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `quickbite_gastos_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
}

// ══════════════════════════════════════════════════
//   USERS
// ══════════════════════════════════════════════════
function renderUsersTable() {
  const search = ($('users-search')?.value || '').toLowerCase();
  let users = DB.find('users', u => u.role !== 'admin');
  if (search) users = users.filter(u => u.name.toLowerCase().includes(search) || u.email.toLowerCase().includes(search));
  users.sort((a,b) => (b.createdAt||0) - (a.createdAt||0));

  const el = $('users-table-body');
  if (!el) return;
  el.innerHTML = users.map(u => {
    const orders = DB.find('orders', o => o.userId === u.id);
    const spent = orders.filter(o => o.status==='delivered').reduce((a,o) => a+o.total, 0);
    return `<tr>
      <td><strong>${u.name}</strong></td>
      <td>${u.email}</td>
      <td>${u.phone || '-'}</td>
      <td><span class="badge badge-preparing">${u.tier || 'Bronce'}</span></td>
      <td><strong>${u.points || 0}</strong></td>
      <td>${orders.length}</td>
      <td>$${spent.toFixed(2)}</td>
      <td><span class="badge badge-${u.active !== false ? 'approved' : 'rejected'}">${u.active !== false ? 'Activo' : 'Bloqueado'}</span></td>
      <td>
        <button class="btn-table" onclick="editUserPoints('${u.id}','${u.name}',${u.points||0})">⭐ Pts</button>
        <button class="btn-table ${u.active !== false ? 'danger' : 'success'}"
          onclick="toggleUserActive('${u.id}',${u.active !== false ? 'false' : 'true'})">
          ${u.active !== false ? '🔴 Bloquear' : '🟢 Activar'}
        </button>
      </td>
    </tr>`;
  }).join('') || '<tr><td colspan="9" class="table-empty">No hay usuarios registrados</td></tr>';
}

function editUserPoints(userId, userName, currentPts) {
  adminPrompt(`Ajustar puntos de ${userName} (actual: ${currentPts}). Ingresa valor positivo para sumar, negativo para restar:`, (val) => {
    const delta = parseInt(val);
    if (isNaN(delta)) return;
    const u = DB.byId('users', userId);
    DB.update('users', userId, { points: Math.max(0, (u.points||0) + delta) });
    DB.insert('loyalty', { userId, type: delta > 0 ? 'earn' : 'spend', icon: '⚙️', desc: 'Ajuste manual admin', pts: delta, date: new Date().toLocaleDateString('es-VE') });
    renderUsersTable();
    showAdminToast(`Puntos actualizados`, 'success');
  }, { icon: '⭐', confirmLabel: 'Aplicar', type: 'number', placeholder: 'Ej: 50 o -20' });
}

function toggleUserActive(userId, active) {
  DB.update('users', userId, { active: active === 'true' });
  renderUsersTable();
  showAdminToast(`Usuario ${active === 'true' ? 'activado' : 'bloqueado'}`, 'success');
}

// ══════════════════════════════════════════════════
//   SETTINGS
// ══════════════════════════════════════════════════
function renderSettings() {
  const s = DB.setting() || {};
  const el = $('settings-content');
  if (!el) return;
  const printMethod = window.RawBT ? RawBT.getPrintMethod() : 'browser';
  el.innerHTML = `
  <div class="settings-section">
    <h4>🖨️ Impresión de Tickets (este dispositivo)</h4>
    <div class="settings-row">
      <div>
        <div class="settings-label">Modo de impresión</div>
        <div class="settings-sub">"RawBT directo" imprime al toque, sin diálogo del sistema ni PDF (requiere la app RawBT instalada y la impresora emparejada por Bluetooth). Esta preferencia es solo para este dispositivo/navegador.</div>
      </div>
      <select id="print-method-select" class="filter-select" onchange="setPrintMethodAdmin(this.value)" style="background:var(--surface2);border:1px solid var(--border2);border-radius:8px;padding:7px 12px;color:var(--text);">
        <option value="browser" ${printMethod === 'browser' ? 'selected' : ''}>Ventana de impresión normal</option>
        <option value="rawbt" ${printMethod === 'rawbt' ? 'selected' : ''}>🖨️📶 RawBT directo (sin PDF)</option>
      </select>
    </div>
  </div>

  <div class="settings-section">
    <h4>🏪 Información del Negocio</h4>
    ${settingInput('businessName','Nombre del Negocio', s.businessName)}
    ${settingInput('phone','Teléfono de Contacto', s.phone)}
    ${settingInput('address','Dirección', s.address)}
    ${settingInput('openHours','Horario de Atención', s.openHours)}
    <div class="settings-row">
      <div>
        <div class="settings-label">Estado del Negocio</div>
        <div class="settings-sub">Abierto / Cerrado en tiempo real</div>
      </div>
      <div class="open-toggle">
        <span class="open-status-text ${s.isOpen ? 'open' : 'closed'}">${s.isOpen ? '🟢 Abierto' : '🔴 Cerrado'}</span>
        <label class="toggle-switch">
          <input type="checkbox" ${s.isOpen ? 'checked' : ''} onchange="toggleBusinessOpen(this.checked)">
          <span class="toggle-slider"></span>
        </label>
      </div>
    </div>
  </div>
  
  <div class="settings-section">
    <h4>📱 Pago Móvil</h4>
    ${settingInput('pagoMovilBank','Banco', s.pagoMovilBank)}
    ${settingInput('pagoMovilPhone','Teléfono', s.pagoMovilPhone)}
    ${settingInput('pagoMovilHolder','Titular', s.pagoMovilHolder)}
    ${settingInput('pagoMovilId','Cédula / RIF', s.pagoMovilId)}
  </div>
  
  <div class="settings-section">
    <h4>🏦 Transferencia Bancaria</h4>
    ${settingInput('transferBank','Banco', s.transferBank)}
    ${settingInput('transferAccount','Número de Cuenta', s.transferAccount)}
    ${settingInput('transferName','Titular', s.transferName)}
    ${settingInput('transferRIF','RIF', s.transferRIF)}
  </div>
  
  <button class="btn-admin primary" style="margin-top:8px; margin-bottom:16px;" onclick="saveSettings()">💾 Guardar Configuración</button>
  
  <div class="settings-section" style="margin-top:16px;border-color:var(--danger)">
    <h4>⚠️ Acciones de Sistema</h4>
    <div class="settings-row">
      <div><div class="settings-label">Reiniciar ventas diarias</div>
        <div class="settings-sub">Reinicia el contador de ventas de cada producto (hacer al inicio del día)</div>
      </div>
      <button class="btn-table danger" onclick="resetDailyCounters()">🔄 Reiniciar</button>
    </div>
    <div class="settings-row" style="border-top:1.5px solid var(--border2);padding-top:12px;">
      <div><div class="settings-label">Reiniciar numeración de pedidos</div>
        <div class="settings-sub">El próximo pedido volverá a empezar en BCDS-0001 (no borra pedidos existentes)</div>
      </div>
      <button class="btn-table danger" onclick="resetOrderCounter()">🔢 Reiniciar numeración</button>
    </div>
    <div class="settings-row" style="border-top:1.5px solid var(--border2);padding-top:12px;">
      <div><div class="settings-label" style="color:var(--danger)">Limpiar Todos los Pedidos</div>
        <div class="settings-sub">Elimina de forma permanente todos los pedidos locales y de la nube (Firestore)</div>
      </div>
      <button class="btn-table danger" onclick="nukeAllOrdersAdmin()" style="background:var(--danger);color:white;">🗑️ Limpiar Todo</button>
    </div>
    <div class="settings-row" style="border-top:1.5px solid var(--border2);padding-top:12px;">
      <div><div class="settings-label">Ir a la App Pública</div></div>
      <a href="index.html" class="btn-table primary">🏠 Ver App</a>
    </div>
  </div>`;
  
  setTimeout(renderAdminCoupons, 50);
}

function settingInput(key, label, value, type = 'text') {
  return `
  <div class="settings-row">
    <div class="settings-label">${label}</div>
    <input id="setting-${key}" type="${type}" value="${value || ''}"
      style="background:var(--surface2);border:1px solid var(--border2);border-radius:8px;padding:7px 12px;color:var(--text);font-family:var(--font);font-size:13px;width:50%;outline:none">
  </div>`;
}

function saveSettings() {
  const keys = ['businessName','phone','address','openHours','pagoMovilBank','pagoMovilPhone',
    'pagoMovilHolder','pagoMovilId','transferBank','transferAccount','transferName','transferRIF',
    'deliveryFee','minOrderDelivery','loyaltyPtsPerDollar','ptsRedemptionRate','googleClientId'];
  const update = {};
  keys.forEach(k => {
    const el = $('setting-' + k);
    if (el) update[k] = el.type === 'number' ? parseFloat(el.value) : el.value;
  });
  DB.setSetting(update);
  showAdminToast('✅ Configuración guardada', 'success');
}

function toggleBusinessOpen(open) {
  DB.setSetting('isOpen', open);
  showAdminToast(`Negocio ${open ? 'abierto' : 'cerrado'}`, open ? 'success' : 'warning');
}

function resetDailyCounters() {
  adminConfirm('¿Reiniciar contadores diarios de todos los productos?', () => {
    DB.all('products').forEach(p => DB.update('products', p.id, { soldToday: 0, available: true }));
    showAdminToast('Contadores reiniciados ✅', 'success');
  }, { icon: '🔄', confirmLabel: 'Reiniciar', confirmClass: 'primary' });
}

function setPrintMethodAdmin(method) {
  if (!window.RawBT) return;
  RawBT.setPrintMethod(method);
  showAdminToast(method === 'rawbt' ? '🖨️📶 Impresión directa por RawBT activada en este dispositivo' : 'Impresión normal (ventana del navegador) activada', 'success');
}

function resetOrderCounter() {
  adminConfirm(
    '¿Reiniciar la numeración de pedidos? El próximo pedido que se cree (desde POS, mesero o app) se llamará <strong>BCDS-0001</strong>. Los pedidos ya existentes no se modifican ni se borran, así que podrían quedar números repetidos si no limpias el historial.',
    () => {
      DB.setSetting('orderCounter', 0);
      showAdminToast('Numeración de pedidos reiniciada a BCDS-0001 ✅', 'success');
    },
    { icon: '🔢', confirmLabel: 'Reiniciar', confirmClass: 'danger' }
  );
}

// ── MODAL ──────────────────────────────────────────
function openProductModal() { $('product-modal')?.classList.add('open'); }
function closeAdminModal() {
  $('admin-modal')?.classList.remove('open');
  $('product-modal')?.classList.remove('open');
  $('expense-modal')?.classList.remove('open');
  $('coupon-modal')?.classList.remove('open');
}

/**
 * adminConfirm – Reemplaza el confirm() nativo con un modal estilizado.
 * @param {string} message  Texto de la pregunta
 * @param {Function} onConfirm  Callback si el usuario acepta
 * @param {Object} [opts]  Opciones: { icon, confirmLabel, confirmClass, cancelLabel }
 */
function adminConfirm(message, onConfirm, opts = {}) {
  const modal   = $('admin-modal');
  const content = $('admin-modal-content');
  if (!modal || !content) { if (onConfirm) onConfirm(); return; }

  const icon         = opts.icon         || '⚠️';
  const confirmLabel = opts.confirmLabel || 'Confirmar';
  const confirmClass = opts.confirmClass || 'danger';
  const cancelLabel  = opts.cancelLabel  || 'Cancelar';

  content.innerHTML = `
    <div style="text-align:center; padding:10px 0;">
      <span style="font-size:44px; display:block; margin-bottom:12px;">${icon}</span>
      <p style="margin:0 0 24px; color:#ccc; font-size:14px; line-height:1.5;">${message}</p>
      <div class="modal-actions" style="justify-content:center;">
        <button class="btn-admin ${confirmClass}" id="admin-confirm-ok" style="min-width:120px;">${confirmLabel}</button>
        <button class="btn-admin secondary" onclick="closeAdminModal()" style="min-width:100px;">${cancelLabel}</button>
      </div>
    </div>`;

  modal.classList.add('open');
  // Attach listener after render
  setTimeout(() => {
    const btn = $('admin-confirm-ok');
    if (btn) btn.onclick = () => { closeAdminModal(); onConfirm(); };
  }, 0);
}

/**
 * adminPrompt – Reemplaza el prompt() nativo del navegador (feo y sin
 * estilo) por un modal consistente con el resto del panel.
 * @param {string} message  Texto de la pregunta
 * @param {Function} onConfirm  Callback(valor) si el usuario acepta
 * @param {Object} [opts]  { icon, confirmLabel, confirmClass, cancelLabel, placeholder, defaultValue, type }
 */
function adminPrompt(message, onConfirm, opts = {}) {
  const modal   = $('admin-modal');
  const content = $('admin-modal-content');
  if (!modal || !content) {
    const v = prompt(message, opts.defaultValue || '');
    if (v !== null && onConfirm) onConfirm(v);
    return;
  }

  const icon         = opts.icon         || '✏️';
  const confirmLabel = opts.confirmLabel || 'Aceptar';
  const confirmClass = opts.confirmClass || 'primary';
  const cancelLabel  = opts.cancelLabel  || 'Cancelar';
  const placeholder  = opts.placeholder  || '';
  const type         = opts.type         || 'text';
  const defaultValue = opts.defaultValue !== undefined ? opts.defaultValue : '';

  content.innerHTML = `
    <div style="text-align:center; padding:10px 0;">
      <span style="font-size:44px; display:block; margin-bottom:12px;">${icon}</span>
      <p style="margin:0 0 16px; color:#ccc; font-size:14px; line-height:1.5;">${message}</p>
      <input id="admin-prompt-input" type="${type}" value="${defaultValue}" placeholder="${placeholder}"
        style="width:100%; background:#0f172a; border:1.5px solid #334155; border-radius:10px; padding:11px 14px;
               color:#fff; font-family:inherit; font-size:14px; outline:none; margin-bottom:20px; box-sizing:border-box;" />
      <div class="modal-actions" style="justify-content:center;">
        <button class="btn-admin ${confirmClass}" id="admin-prompt-ok" style="min-width:120px;">${confirmLabel}</button>
        <button class="btn-admin secondary" onclick="closeAdminModal()" style="min-width:100px;">${cancelLabel}</button>
      </div>
    </div>`;

  modal.classList.add('open');
  setTimeout(() => {
    const input = $('admin-prompt-input');
    const btn = $('admin-prompt-ok');
    const submit = () => { const val = input ? input.value : ''; closeAdminModal(); onConfirm(val); };
    if (input) {
      input.focus();
      input.select();
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    }
    if (btn) btn.onclick = submit;
  }, 0);
}

// ── REVIEWS TABLE ──────────────────────────────────
function renderReviewsTable() {
  const el = $('reviews-table-body');
  const avgEl = $('reviews-avg-display');
  if (!el) return;

  const reviews = DB.all('reviews').sort((a,b) => b.createdAt - a.createdAt);
  
  if (!reviews.length) {
    el.innerHTML = '<tr><td colspan="5" class="table-empty">No hay reseñas registradas</td></tr>';
    if (avgEl) avgEl.textContent = 'Promedio: ⭐ --';
    return;
  }

  const sum = reviews.reduce((s, r) => s + r.stars, 0);
  const avg = (sum / reviews.length).toFixed(1);
  if (avgEl) avgEl.textContent = `Promedio: ⭐ ${avg} (${reviews.length} opiniones)`;

  el.innerHTML = reviews.map(r => `
    <tr>
      <td><strong>#${r.orderId}</strong></td>
      <td>${r.userName}</td>
      <td><span class="badge badge-approved" style="background:#E3B23C; color:#111; font-weight:700; border:none; padding:3px 8px;">★ ${r.stars}</span></td>
      <td><div style="max-width:350px; font-size:12px; color:#ccc; word-wrap:break-word; white-space:normal;">${r.comment || '<span style="color:#555">Sin comentarios</span>'}</div></td>
      <td><span class="date-badge">${new Date(r.createdAt).toLocaleString('es-VE')}</span></td>
    </tr>
  `).join('');
}

// ── HELPERS ───────────────────────────────────────
const methodLabel = m => ({ pago_movil: '📱 Pago Móvil', tarjeta: '💳 Tarjeta', efectivo: '💵 Efectivo', dine_in_salon: '' }[m] || m);
const payStatusLabel = s => ({ pending: '⏳ Pendiente', approved: '✅ Aprobado', rejected: '❌ Rechazado' }[s] || s);
const orderStatusLabel = s => ({ pending: '⏳ Pendiente', preparing: '🍳 Preparando', ready: '🔔 Listo', on_way: '🛵 En camino', delivered: '✅ Entregado', cancelled: '❌ Cancelado' }[s] || s);

// ── NOTIFICAR PEDIDO POR WHATSAPP ──────────────────
// Convierte un teléfono venezolano (0412-1234567, 04121234567, etc.) al
// formato internacional que espera wa.me (58 + los 10 dígitos, sin el 0).
function _toWhatsAppPhone(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) digits = '58' + digits.slice(1);
  else if (!digits.startsWith('58')) digits = '58' + digits;
  return digits;
}

function notifyWhatsApp(orderId) {
  const o = DB.byId('orders', orderId);
  if (!o) return;

  const phone = _toWhatsAppPhone(o.userPhone);
  if (!phone) {
    showAdminToast('Este pedido no tiene un teléfono válido', 'error');
    return;
  }

  const s = DB.setting() || {};
  const businessName = s.businessName || 'Pizza House Club';
  const itemsText = (o.items || []).map(i => `• ${i.qty}x ${i.name}`).join('\n');
  const tableInfo = (o.dineInTable || o.tableNumber) ? `\n🪑 Mesa ${o.dineInTable || o.tableNumber}` : '';

  const msg =
    `Hola ${o.userName || ''} 👋, te escribimos de *${businessName}*.\n\n` +
    `Tu pedido *${o.id}* está: *${orderStatusLabel(o.status).replace(/^\S+\s/, '')}*${tableInfo}\n\n` +
    `${itemsText}\n\n` +
    `Total: $${o.total.toFixed(2)}${window.BCV ? ` (${window.BCV.formatBs(o.total)})` : ''}\n\n` +
    `¡Gracias por tu preferencia! 🍕`;

  // Esto abre WhatsApp con el chat y el mensaje ya escritos — solo falta
  // presionar "Enviar". No existe forma de enviarlo 100% automático sin
  // usar la API de WhatsApp Business (de pago y con aprobación de Meta),
  // así que este es el método directo y gratuito.
  const encoded = encodeURIComponent(msg);
  const desktopUrl = `whatsapp://send?phone=${phone}&text=${encoded}`; // abre la app de escritorio de WhatsApp (Windows/Mac)
  const webUrl = `https://wa.me/${phone}?text=${encoded}`;             // respaldo: WhatsApp Web en el navegador

  // Intenta abrir primero la app de escritorio. Si no está instalada, el
  // navegador no logra abrirla y no pierde el foco; en ese caso, a los
  // 1.2s se abre WhatsApp Web automáticamente como respaldo.
  let openedApp = false;
  const onBlur = () => { openedApp = true; };
  window.addEventListener('blur', onBlur, { once: true });
  window.location.href = desktopUrl;
  setTimeout(() => {
    window.removeEventListener('blur', onBlur);
    if (!openedApp) window.open(webUrl, '_blank');
  }, 1200);
}

function timeAgo(ts) {
  const diff = (Date.now() - ts) / 1000;
  if (diff < 60) return 'Ahora';
  if (diff < 3600) return `${Math.floor(diff/60)} min`;
  if (diff < 86400) return `${Math.floor(diff/3600)} h`;
  return `${Math.floor(diff/86400)} d`;
}

function showAdminToast(msg, type = 'success') {
  const c = $('admin-toast-container');
  if (!c) return;
  const t = document.createElement('div');
  t.className = `admin-toast toast-${type}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3000);
}

function toggleSidebar() {
  $('sidebar')?.classList.toggle('open');
}

function adminLogout() {
  Auth.logout();
  location.reload();
}

// ── REAL-TIME DATABASE SYNC ────────────────────────
function handleAdminSync(col) {
  console.log('[Sync] Admin procesando cambio en:', col);
  
  if (col === 'orders') {
    if (_currentPage === 'dashboard') renderDashboard();
    if (_currentPage === 'orders') renderOrdersTable();
    if (_currentPage === 'kitchen') renderKitchenGrid();
    updatePendingBadge();
  }
  if (col === 'products' && _currentPage === 'menu') {
    renderMenuGrid();
  }
  if (col === 'expenses' && _currentPage === 'finance') {
    renderFinance();
  }
  if (col === 'users' && _currentPage === 'users') {
    renderUsersTable();
  }
  if (col === 'reviews' && _currentPage === 'reviews') {
    renderReviewsTable();
  }
  if (col === 'coupons' && _currentPage === 'settings') {
    renderAdminCoupons();
  }
  if (col === 'support_messages' && _currentPage === 'support') {
    renderSupportPanel();
  }
}

try {
  const syncChannel = new BroadcastChannel('qb_sync');
  syncChannel.onmessage = (e) => {
    handleAdminSync(e.data?.col);
  };
} catch (err) {
  console.warn('[Sync] BroadcastChannel no soportado:', err);
}

// Local window event for same-tab sync (e.g. from FirestoreSync)
window.addEventListener('qb_sync', (e) => {
  handleAdminSync(e.detail?.col);
});

// ── TABLES OVERVIEW SYSTEM ─────────────────────────
function renderKitchenGrid() {
  const el = $('kitchen-grid');
  const statsEl = $('kitchen-stats');
  if (!el) return;

  const totalTables = 20; // As configured in POS
  const allOrders = DB.all('orders');
  
  // Find active dine-in orders (not delivered and not cancelled)
  const activeOrders = allOrders.filter(o => 
    (o.orderType === 'dinein' || o.orderType === 'dine_in') && 
    o.status !== 'delivered' && 
    o.status !== 'cancelled'
  );

  let occupiedCount = 0;
  let cardsHTML = '';

  for (let t = 1; t <= totalTables; t++) {
    const activeOrder = activeOrders.find(o => o.dineInTable == t || o.tableNumber == t);
    
    if (activeOrder) {
      occupiedCount++;
      cardsHTML += `
      <div style="background:rgba(200, 16, 46, 0.08); border:1.5px solid #C8102E; border-radius:16px; padding:16px; display:flex; flex-direction:column; gap:12px; box-shadow:var(--shadow-sm);">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-weight:800; font-size:16px; color:#fff;">🪑 Mesa ${t}</span>
          <span style="font-size:11px; padding:3px 8px; border-radius:10px; font-weight:700; background:rgba(200, 16, 46, 0.2); color:#C8102E;">
            🔴 Ocupada
          </span>
        </div>
        
        <div style="font-size:12px; color:#aaa;">
          <strong>Pedido #${activeOrder.id}</strong> · Hace ${timeAgo(activeOrder.createdAt)}<br>
          🪑 Mesa: ${activeOrder.dineInTable || activeOrder.tableNumber || '?'}<br>
          👤 Cliente: ${activeOrder.userName || 'Invitado'} ${activeOrder.userPhone ? `(${activeOrder.userPhone})` : ''}
        </div>

        <hr style="border:0; border-top:1px solid var(--border); margin:0;">
        
        <div style="flex:1; display:flex; flex-direction:column; gap:6px;">
          ${(activeOrder.items || []).map(i => `
            <div style="font-size:13px; color:#fff;">
              <strong>${i.qty}x</strong> ${i.name}
              ${(i.modifiers && i.modifiers.length) ? `<div style="font-size:11px; color:#38ef7d; margin-left:18px;">➕ ${i.modifiers.join(', ')}</div>` : (i.modifierText ? `<div style="font-size:11px; color:#38ef7d; margin-left:18px;">➕ ${i.modifierText}</div>` : '')}
              ${i.notes ? `<div style="font-size:11px; color:#E3B23C; margin-left:18px;">📝 ${i.notes}</div>` : ''}
            </div>
          `).join('')}
        </div>

        <hr style="border:0; border-top:1px solid var(--border); margin:0;">
        
        <div style="display:flex; gap:8px;">
          <button style="flex:1; background:#38ef7d; color:#111; border:none; padding:8px; border-radius:8px; font-weight:700; cursor:pointer; font-size:12px; font-family:var(--font);" 
            onclick="desocuparMesaAdmin(${t}, '${activeOrder.id}')">🧹 Desocupar Mesa</button>
          <button style="background:var(--surface3); border:none; padding:8px; border-radius:8px; color:#fff; cursor:pointer;" 
            onclick="printReceipt('${activeOrder.id}')" title="Imprimir Comanda">🖨️</button>
        </div>
      </div>`;
    } else {
      cardsHTML += `
      <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:16px; padding:16px; display:flex; flex-direction:column; justify-content:space-between; min-height:140px; box-shadow:var(--shadow-sm); opacity: 0.7;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-weight:800; font-size:16px; color:#fff;">🪑 Mesa ${t}</span>
          <span style="font-size:11px; padding:3px 8px; border-radius:10px; font-weight:700; background:rgba(56, 239, 125, 0.15); color:#38ef7d;">
            🟢 Desocupada
          </span>
        </div>
        <div style="font-size:12px; color:#666; text-align:center; padding:20px 0;">
          Mesa lista para clientes
        </div>
      </div>`;
    }
  }

  if (statsEl) statsEl.textContent = `${occupiedCount} mesas ocupadas de ${totalTables}`;
  el.innerHTML = cardsHTML;
}

function updateKitchenStatus(orderId, status) {
  DB.update('orders', orderId, { status });
  renderKitchenGrid();
  showAdminToast(`Pedido #${orderId} actualizado: ${orderStatusLabel(status)}`, 'success');
}

// ── PRINT COMANDA TICKET (térmica 58mm) ─────────────
function printReceipt(orderId) {
  const o = DB.byId('orders', orderId);
  if (!o) return;

  if (window.RawBT && RawBT.isRawBTEnabled()) {
    printReceiptRawBT(o);
    return;
  }
  printReceiptBrowser(o);
}

// Construye el texto plano del ticket de comanda para enviarlo directo a RawBT
function _buildComandaText(o) {
  const R = window.RawBT;
  const tipo = o.orderType === 'delivery'
    ? 'DELIVERY'
    : ((o.orderType === 'dinein' || o.orderType === 'dine_in') ? `EN LOCAL (MESA ${o.dineInTable || o.tableNumber || '?'})` : 'PICK-UP');

  let t = '';
  t += R.center(R.bold('PIZZA HOUSE CLUB'));
  t += R.center('Ticket de Comanda · @pizzahouseclub');
  t += R.line();
  t += `Pedido: #${o.id}\n`;
  t += `Fecha: ${new Date(o.createdAt).toLocaleString('es-VE')}\n`;
  t += `Tipo: ${tipo}\n`;
  t += `Cliente: ${o.userName || 'Invitado'}\n`;
  t += `Tlf: ${o.userPhone || '-'}\n`;
  if (o.deliveryAddress) t += R.wrapText('Dir: ' + o.deliveryAddress.address);
  t += R.line();
  (o.items || []).forEach(i => {
    t += R.row(`${i.qty}x ${i.name}`, `$${(i.price * i.qty).toFixed(2)}`);
    if (i.modifierText) t += R.wrapText('* ' + i.modifierText, 2);
  });
  t += R.line();
  t += R.row('Subtotal:', `$${o.subtotal.toFixed(2)}`);
  if (o.deliveryFee > 0) t += R.row('Delivery:', `$${o.deliveryFee.toFixed(2)}`);
  if (o.discount > 0) t += R.row('Descuento:', `-$${o.discount.toFixed(2)}`);
  t += R.bold(R.row('TOTAL:', `$${o.total.toFixed(2)}`));
  if (window.BCV) {
    t += R.row('Tasa BCV:', `${BCV.getRate().toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs/$`);
    t += R.row('Total Bs:', BCV.formatBs(o.total).replace(' Bs', ' Bs.'));
  }
  t += R.line();
  t += R.center('¡Gracias por su preferencia!');
  return t;
}

function printReceiptRawBT(o) {
  RawBT.printText(_buildComandaText(o));
}

function printReceiptBrowser(o) {
  const w = window.open('', '_blank', 'width=350,height=600');
  if (!w) { showAdminToast('Pop-up bloqueado', 'error'); return; }

  const itemsHtml = (o.items || []).map(i => `
    <tr>
      <td style="padding:4px 0; font-size:12px;">${i.qty}x ${i.name}</td>
      <td style="text-align:right; font-size:12px;">$${(i.price*i.qty).toFixed(2)}</td>
    </tr>
    ${i.modifierText ? `<tr><td colspan="2" style="font-size:10px; color:#000; font-weight:700; padding-left:10px; font-style:italic;">* ${i.modifierText}</td></tr>` : ''}
  `).join('');

  w.document.write(`
    <html>
    <head>
      <title>Ticket #${o.id}</title>
      <style>
        /* Declarar el tamaño de página evita que el navegador use Carta/A4 por
           defecto (eso era lo que causaba el ticket diminuto en una esquina y
           el resto de la hoja en negro al imprimir en la térmica de 58mm). */
        @page { size: 58mm auto; margin: 0; }
        @media print { html, body { margin: 0; } }
        html, body { width: 48mm; }
        body { font-family: 'Courier New', monospace; padding: 2mm; color: #000; background: #fff; font-size: 9px; font-weight: 700; box-sizing: border-box; }
        .center { text-align: center; }
        .separator { border-top: 1px dashed #000; margin: 6px 0; }
        .bold { font-weight: bold; }
        table { width: 100%; border-collapse: collapse; }
        td { word-break: break-word; }
      </style>
    </head>
    <body onload="window.print(); window.close();">
      <div class="center">
        <h3 style="margin:4px 0; font-size:13px;">🍕 PIZZA HOUSE CLUB 🍕</h3>
        <span style="font-size:8px;">@pizzahouseclub · Comanda</span>
      </div>
      <div class="separator"></div>
      <div style="font-size:9px;">
        <span class="bold">Pedido:</span> #${o.id}<br>
        <span class="bold">Fecha:</span> ${new Date(o.createdAt).toLocaleString('es-VE')}<br>
        <span class="bold">Tipo:</span> ${o.orderType === 'delivery' ? 'DELIVERY' : ((o.orderType === 'dinein' || o.orderType === 'dine_in') ? `EN LOCAL (MESA ${o.dineInTable || o.tableNumber || '?'})` : 'PICK-UP')}<br>
        <span class="bold">Cliente:</span> ${o.userName}<br>
        <span class="bold">Tlf:</span> ${o.userPhone || '-'}<br>
        ${o.deliveryAddress ? '<span class="bold">Dirección:</span> ' + o.deliveryAddress.address + '<br>' : ''}
      </div>
      <div class="separator"></div>
      <table>
        ${itemsHtml}
      </table>
      <div class="separator"></div>
      <div style="font-size:10px; text-align:right;">
        Subtotal: $${o.subtotal.toFixed(2)}<br>
        ${o.deliveryFee > 0 ? `Delivery: $${o.deliveryFee.toFixed(2)}<br>` : ''}
        ${o.discount > 0 ? `Descuento: -$${o.discount.toFixed(2)}<br>` : ''}
        <span class="bold">Total: $${o.total.toFixed(2)}</span>
      </div>
      ${window.BCV ? `
      <div class="separator"></div>
      <div style="font-size:9px; text-align:right;">
        Tasa BCV: ${BCV.getRate().toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs/$<br>
        <span class="bold">Total Bs: ${BCV.formatBs(o.total)}</span>
      </div>` : ''}
      <div class="separator"></div>
      <div class="center" style="font-size:8px;">
        ¡Gracias por su preferencia!
      </div>
    </body>
    </html>
  `);
  w.document.close();
}

// ── COUPON ADMIN MANAGEMENT ────────────────────────
function renderAdminCoupons() {
  const el = $('admin-coupons-list');
  if (!el) return;
  const coupons = DB.all('coupons');

  if (!coupons.length) {
    el.innerHTML = '<div style="font-size:12px; color:#666;">No hay cupones activos</div>';
    return;
  }

  el.innerHTML = coupons.map(c => `
    <div style="display:flex; justify-content:space-between; align-items:center; background:var(--surface); border:1px solid var(--border); padding:8px 12px; border-radius:8px; font-size:13px;">
      <div>
        <strong style="color:var(--primary);">${c.code}</strong>
        <span style="color:#aaa; font-size:11px; margin-left:8px;">Desc: ${c.discountPct}%</span>
      </div>
      <button class="btn-table danger" onclick="deleteCouponAdmin('${c.id}')" style="padding:3px 6px;">🗑️</button>
    </div>
  `).join('');
}

function addCouponAdmin() {
  const codeEl = $('new-coupon-code');
  const pctEl = $('new-coupon-pct');
  const code = codeEl?.value?.trim()?.toUpperCase();
  const pct = parseInt(pctEl?.value);

  if (!code || isNaN(pct) || pct <= 0 || pct > 100) {
    showAdminToast('Código de cupón o porcentaje no válido', 'error');
    return;
  }

  DB.insert('coupons', { code, discountPct: pct, minOrder: 0, active: true });
  if (codeEl) codeEl.value = '';
  if (pctEl) pctEl.value = '';
  renderAdminCoupons();
  showAdminToast(`Cupón ${code} creado`, 'success');
}

function deleteCouponAdmin(id) {
  adminConfirm('¿Eliminar este cupón?', () => {
    DB.remove('coupons', id);
    renderAdminCoupons();
    showAdminToast('Cupón eliminado', 'success');
  }, { icon: '🏟️', confirmLabel: 'Eliminar', confirmClass: 'danger' });
}

// ── BROADCAST PUSH SIMULATOR ───────────────────────
function sendPushBroadcast() {
  const titleEl = $('push-broadcast-title');
  const textEl = $('push-broadcast-text');
  const title = titleEl?.value?.trim();
  const text = textEl?.value?.trim();

  if (!title || !text) {
    showAdminToast('Escribe un título y contenido para la difusión', 'error');
    return;
  }

  DB.insert('broadcasts', { title, text, createdAt: Date.now() });
  
  if (titleEl) titleEl.value = '';
  if (textEl) textEl.value = '';
  showAdminToast('🚀 Notificación difundida a todos los clientes activos', 'success');
}

// ── LIVE CHAT SUPPORT ADMIN ───────────────────────
let _supportActiveUserId = null;
let _supportActiveUserName = '';

function renderSupportPanel() {
  const usersListEl = $('support-users-list');
  if (!usersListEl) return;

  const messages = DB.all('support_messages');
  const chatMap = {};
  messages.forEach(m => {
    if (!chatMap[m.userId]) {
      chatMap[m.userId] = {
        userId: m.userId,
        userName: m.userName,
        lastText: m.text,
        lastTime: m.createdAt,
        unread: m.sender === 'client'
      };
    } else {
      chatMap[m.userId].lastText = m.text;
      chatMap[m.userId].lastTime = Math.max(chatMap[m.userId].lastTime, m.createdAt);
      if (m.sender === 'client') chatMap[m.userId].unread = true;
    }
  });

  const sortedChats = Object.values(chatMap).sort((a, b) => b.lastTime - a.lastTime);

  if (!sortedChats.length) {
    usersListEl.innerHTML = '<div style="font-size:12px; color:#555; padding:20px; text-align:center;">No hay chats activos</div>';
    return;
  }

  usersListEl.innerHTML = sortedChats.map(c => {
    const isSelected = c.userId === _supportActiveUserId;
    const itemBg = isSelected ? 'var(--surface2)' : 'transparent';
    const borderLeft = c.unread && !isSelected ? '4px solid var(--primary)' : '4px solid transparent';
    return `
      <div onclick="selectSupportChat('${c.userId}', '${c.userName}')" style="background:${itemBg}; border-left:${borderLeft}; padding:12px; border-bottom:1px solid var(--border); cursor:pointer; display:flex; flex-direction:column; gap:4px; transition:background 0.2s;">
        <div style="font-weight:700; font-size:13px; color:#fff; display:flex; justify-content:space-between;">
          <span>${c.userName}</span>
          <span style="font-size:10px; color:#666;">${timeAgo(c.lastTime)}</span>
        </div>
        <div style="font-size:12px; color:#888; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:230px;">
          ${c.lastText}
        </div>
      </div>
    `;
  }).join('');

  if (_supportActiveUserId) {
    renderSupportChat();
  }
}

function selectSupportChat(userId, userName) {
  _supportActiveUserId = userId;
  _supportActiveUserName = userName;

  const inputEl = $('support-admin-input');
  const btnEl = $('support-admin-send-btn');
  if (inputEl) { inputEl.disabled = false; inputEl.focus(); }
  if (btnEl) btnEl.disabled = false;

  const headerNameEl = $('support-active-user-name');
  if (headerNameEl) headerNameEl.textContent = `💬 Conversación con ${userName}`;

  renderSupportPanel();
}

function renderSupportChat() {
  const container = $('support-chat-messages');
  if (!container || !_supportActiveUserId) return;

  const messages = DB.find('support_messages', m => m.userId === _supportActiveUserId)
                     .sort((a, b) => a.createdAt - b.createdAt);

  if (!messages.length) {
    container.innerHTML = '<div style="color:#555; text-align:center; margin-top:100px;">No hay mensajes aún</div>';
    return;
  }

  container.innerHTML = messages.map(m => {
    const isAdmin = m.sender === 'admin';
    const bg = isAdmin ? 'var(--primary)' : 'var(--surface2)';
    const align = isAdmin ? 'flex-end' : 'flex-start';
    const radius = isAdmin ? '12px 12px 0 12px' : '12px 12px 12px 0';
    return `
      <div style="background:${bg}; color:#fff; font-size:13px; padding:10px; border-radius:${radius}; max-width:75%; align-self:${align}; box-shadow:0 2px 6px rgba(0,0,0,0.2); word-break:break-word; margin-bottom:4px;">
        ${m.text}
        <div style="font-size:9px; color:#aaa; text-align:right; margin-top:4px;">${new Date(m.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
      </div>
    `;
  }).join('');

  setTimeout(() => container.scrollTop = container.scrollHeight, 50);
}

function sendAdminSupportMessage() {
  const inputEl = $('support-admin-input');
  if (!inputEl || !_supportActiveUserId) return;

  const text = inputEl.value.trim();
  if (!text) return;

  DB.insert('support_messages', {
    userId: _supportActiveUserId,
    userName: _supportActiveUserName,
    text,
    sender: 'admin',
    createdAt: Date.now()
  });

  inputEl.value = '';
  renderSupportChat();
  renderSupportPanel();
}

// ── CUSTOMIZATION PANEL ───────────────────────────
function renderCustomize() {
  const s = DB.setting() || {};
  const el = $('customize-content');
  if (!el) return;

  const promos = s.promos || [
    { bg:'linear-gradient(135deg,#C8102E,#7A0D1C)', emoji:'🍔', title:'¡Promo del Día!', sub:'Classic Burger + Papas por solo $5.99', code:'PROMO599' },
    { bg:'linear-gradient(135deg,#7F00FF,#E100FF)', emoji:'🛵', title:'Delivery Gratis', sub:'En pedidos mayores a $10 hoy. ¡Aprovecha!', code:'FREEDELIVERY' },
    { bg:'linear-gradient(135deg,#00b09b,#96c93d)', emoji:'⭐', title:'Doble Puntos', sub:'Gana el doble de puntos en tu próximo pedido', code:'DBLPTS' }
  ];

  let promosHTML = promos.map((p, idx) => `
    <div style="background:var(--surface2); border:1px solid var(--border2); border-radius:12px; padding:16px; display:flex; flex-direction:column; gap:8px;">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="font-size:24px;">${p.emoji || '📢'}</span>
        <button class="btn-admin danger" onclick="deletePromoAdmin(${idx})" style="padding:4px 8px; font-size:11px; margin:0; width:auto; height:auto;">🗑️ Eliminar</button>
      </div>
      <div>
        <strong style="color:#fff;">${p.title}</strong>
        <p style="font-size:12px; color:#aaa; margin:4px 0 0;">${p.sub}</p>
        ${p.code ? `<span style="font-size:11px; background:rgba(255,255,255,0.1); padding:2px 6px; border-radius:4px; margin-top:4px; display:inline-block;">Código: ${p.code}</span>` : ''}
      </div>
      <div style="font-size:11px; color:#666; word-break:break-all;">Fondo: ${p.bg}</div>
    </div>
  `).join('');

  el.innerHTML = `
    <div class="settings-section">
      <h4>🎨 Identidad y Colores de la App (SaaS)</h4>
      <div class="form-row" style="margin-bottom:12px;">
        <div class="form-field">
          <label>Nombre Comercial de la App</label>
          <input id="custom-brandName" value="${s.brandName || 'Pizza House Club'}" />
        </div>
        <div class="form-field">
          <label>Emoji del Logo</label>
          <input id="custom-brandLogo" value="${s.brandLogo || '⚡'}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-field">
          <label>Color Principal (Hex)</label>
          <input id="custom-brandPrimary" type="color" value="${s.brandPrimaryColor || '#E53935'}" style="height:40px; padding:0; cursor:pointer;" />
        </div>
        <div class="form-field">
          <label>Color Secundario (Hex)</label>
          <input id="custom-brandSecondary" type="color" value="${s.brandSecondaryColor || '#7A0D1C'}" style="height:40px; padding:0; cursor:pointer;" />
        </div>
      </div>
      <button class="btn-admin primary" style="margin-top:16px;" onclick="saveCustomizeBranding()">💾 Guardar Identidad de Marca</button>
    </div>

    <div class="settings-section">
      <h4>✍️ Textos de la App Pública</h4>
      <div class="form-row" style="margin-bottom:12px;">
        <div class="form-field">
          <label>Tagline de la Pantalla de Carga (Splash)</label>
          <input id="custom-splashTagline" value="${s.splashTagline || 'El sabor que amas, cuando quieras'}" />
        </div>
        <div class="form-field">
          <label>Mensaje de Bienvenida (Greeting Fallback)</label>
          <input id="custom-welcomeGreeting" value="${s.welcomeGreeting || '¡Bienvenido!'}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-field">
          <label>Título del Banner del Menú (Home)</label>
          <input id="custom-homeTitle" value="${s.homeTitle || '¡Explora Todo Nuestro Menú!'}" />
        </div>
        <div class="form-field">
          <label>Subtítulo del Banner del Menú (Home)</label>
          <input id="custom-homeSubtitle" value="${s.homeSubtitle || 'Pide a delivery o retira en sucursal en minutos'}" />
        </div>
      </div>
      <button class="btn-admin primary" style="margin-top:16px;" onclick="saveCustomizeTexts()">💾 Guardar Textos</button>
    </div>

    <div class="settings-section">
      <h4>🔥 Banner de Promociones / Combos (Carrusel)</h4>
      
      <!-- Add Promo Form -->
      <div style="background:#1e293b; border:1.5px solid #334155; border-radius:14px; padding:16px; margin-bottom:20px; display:flex; flex-direction:column; gap:12px;">
        <h5 style="margin:0; font-size:13px; font-weight:700; color:#fff;">➕ Agregar Nueva Promoción o Combo</h5>
        <div class="form-row">
          <div class="form-field">
            <label>Emoji del Banner</label>
            <input id="promo-emoji" placeholder="Ej: 🍔" value="🍔" />
          </div>
          <div class="form-field">
            <label>Título del Banner</label>
            <input id="promo-title" placeholder="Ej: ¡Promo del Día!" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-field">
            <label>Subtítulo / Detalles</label>
            <input id="promo-sub" placeholder="Ej: Classic Burger + Papas por $5.99" />
          </div>
          <div class="form-field">
            <label>Código de Cupón Asociado (Opcional)</label>
            <input id="promo-code" placeholder="Ej: PROMO599" style="text-transform:uppercase;" />
          </div>
        </div>
        <div class="form-field">
          <label>Gradiente de Fondo (CSS background)</label>
          <select id="promo-bg" style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px; color:#fff;">
            <option value="linear-gradient(135deg,#C8102E,#7A0D1C)">Rojo/Naranja Flama 🔥</option>
            <option value="linear-gradient(135deg,#7F00FF,#E100FF)">Púrpura Neon 💜</option>
            <option value="linear-gradient(135deg,#00b09b,#96c93d)">Verde Eléctrico 🟢</option>
            <option value="linear-gradient(135deg,#f21b3f,#08a0f7)">Azul/Rojo Clash ⚡</option>
            <option value="linear-gradient(135deg,#f1c40f,#f39c12)">Oro/Naranja 🏆</option>
          </select>
        </div>
        <button class="btn-admin primary" onclick="addPromoAdmin()" style="align-self:flex-end;">+ Crear Promoción</button>
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;" id="admin-promos-grid">
        ${promosHTML}
      </div>
    </div>
  `;
}

function saveCustomizeTexts() {
  const splashTagline = $('custom-splashTagline').value.trim();
  const welcomeGreeting = $('custom-welcomeGreeting').value.trim();
  const homeTitle = $('custom-homeTitle').value.trim();
  const homeSubtitle = $('custom-homeSubtitle').value.trim();

  DB.setSetting({ splashTagline, welcomeGreeting, homeTitle, homeSubtitle });
  showAdminToast('✅ Textos de la app actualizados', 'success');
}

function addPromoAdmin() {
  const emoji = $('promo-emoji').value.trim();
  const title = $('promo-title').value.trim();
  const sub = $('promo-sub').value.trim();
  const code = $('promo-code').value.trim().toUpperCase();
  const bg = $('promo-bg').value;

  if (!title || !sub) {
    showAdminToast('❌ El título y descripción son requeridos', 'error');
    return;
  }

  const s = DB.setting() || {};
  const promos = s.promos || [
    { bg:'linear-gradient(135deg,#C8102E,#7A0D1C)', emoji:'🍔', title:'¡Promo del Día!', sub:'Classic Burger + Papas por solo $5.99', code:'PROMO599' },
    { bg:'linear-gradient(135deg,#7F00FF,#E100FF)', emoji:'🛵', title:'Delivery Gratis', sub:'En pedidos mayores a $10 hoy. ¡Aprovecha!', code:'FREEDELIVERY' },
    { bg:'linear-gradient(135deg,#00b09b,#96c93d)', emoji:'⭐', title:'Doble Puntos', sub:'Gana el doble de puntos en tu próximo pedido', code:'DBLPTS' }
  ];

  promos.push({ emoji, title, sub, code, bg });
  DB.setSetting('promos', promos);
  showAdminToast('🎉 Promoción creada con éxito', 'success');
  renderCustomize();
}

function deletePromoAdmin(idx) {
  const s = DB.setting() || {};
  const promos = s.promos || [
    { bg:'linear-gradient(135deg,#C8102E,#7A0D1C)', emoji:'🍔', title:'¡Promo del Día!', sub:'Classic Burger + Papas por solo $5.99', code:'PROMO599' },
    { bg:'linear-gradient(135deg,#7F00FF,#E100FF)', emoji:'🛵', title:'Delivery Gratis', sub:'En pedidos mayores a $10 hoy. ¡Aprovecha!', code:'FREEDELIVERY' },
    { bg:'linear-gradient(135deg,#00b09b,#96c93d)', emoji:'⭐', title:'Doble Puntos', sub:'Gana el doble de puntos en tu próximo pedido', code:'DBLPTS' }
  ];

  promos.splice(idx, 1);
  DB.setSetting('promos', promos);
  showAdminToast('🗑️ Promoción eliminada', 'warning');
  renderCustomize();
}

// ── POINT OF SALE (POS) SYSTEM ────────────────────
let POS_STATE = {
  items: [],
  customerName: 'Invitado',
  customerPhone: '',
  customerDni: '',
  orderType: 'pickup', // pickup, delivery — "En el Local" ya no se crea desde el POS, solo desde Mesero
  dineInTable: '1',
  paymentMethod: 'efectivo', // efectivo, pago_movil, transferencia
  paymentStatus: 'approved' // approved, pending
};

function renderPOS() {
  const el = $('pos-content');
  if (!el) return;

  const products = DB.all('products').filter(p => p.available !== false);
  const categories = [...new Set(products.map(p => p.cat).filter(Boolean))];

  // Group items by category for tabs or filter
  if (!window.POS_ACTIVE_CAT && categories.length > 0) {
    window.POS_ACTIVE_CAT = categories[0];
  }

  const categoryTabsHTML = categories.map(cat => `
    <button class="btn-admin ${window.POS_ACTIVE_CAT === cat ? 'primary' : 'secondary'}" 
            onclick="window.POS_ACTIVE_CAT='${cat}'; renderPOS()"
            style="padding:6px 12px; font-size:12px; margin:0;">
      ${cat.toUpperCase()}
    </button>
  `).join('');

  const filteredProducts = products.filter(p => p.cat === window.POS_ACTIVE_CAT);

  const productsHTML = filteredProducts.map(p => `
    <div style="background:var(--surface2); border:1px solid var(--border2); border-radius:12px; padding:12px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
      <div style="display:flex; justify-content:space-between; align-items:start;">
        <span style="font-size:32px;">${p.emoji || '🍔'}</span>
        <span style="background:var(--primary); color:#fff; font-size:12px; font-weight:700; padding:2px 6px; border-radius:6px;">$${(Number(p.price) || 0).toFixed(2)}</span>
      </div>
      <div>
        <strong style="color:#fff; font-size:13px; display:block;">${p.name}</strong>
        <span class="price-bs" style="display:block;">${window.BCV ? window.BCV.formatBs(p.price) : ''}</span>
        <span style="font-size:11px; color:#aaa;">Stock: ${p.stock || 'Ilimitado'}</span>
      </div>
      <button class="btn-admin primary" onclick="addToPOS('${p.id}')" style="width:100%; margin:0; padding:6px; font-size:12px;">+ Agregar</button>
    </div>
  `).join('');

  // Order summary details
  const subtotal = POS_STATE.items.reduce((a, i) => a + i.price * i.qty, 0);
  const deliveryFee = POS_STATE.orderType === 'delivery' ? (POS_STATE.customDeliveryFee !== undefined ? POS_STATE.customDeliveryFee : 2.50) : 0;
  const total = subtotal + deliveryFee;

  const cartHTML = POS_STATE.items.length === 0 
    ? '<div style="color:#666; text-align:center; padding:40px 0;">El pedido está vacío</div>'
    : POS_STATE.items.map((item, idx) => `
      <div style="background:var(--surface2); border-radius:8px; padding:8px 12px; margin-bottom:8px; font-size:12px; display:flex; flex-direction:column; gap:4px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:16px;">${item.emoji}</span>
            <div>
              <strong style="color:#fff; display:block;">${item.name}</strong>
              <span style="color:#aaa;">$${item.price.toFixed(2)}</span>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <button class="btn-admin secondary" onclick="changePOSQty(${idx}, -1)" style="padding:2px 8px; margin:0;">-</button>
            <strong style="color:#fff;">${item.qty}</strong>
            <button class="btn-admin secondary" onclick="changePOSQty(${idx}, 1)" style="padding:2px 8px; margin:0;">+</button>
            <button class="btn-admin danger" onclick="removeFromPOS(${idx})" style="padding:4px 8px; margin:0 0 0 6px; width:auto; height:auto;">🗑️</button>
          </div>
        </div>
        ${item.modLabels && item.modLabels.length > 0 ? `
          <div style="font-size:10px; color:#E3B23C; font-style:italic; padding-left:24px;">
            + ${item.modLabels.join(', ')}
          </div>
        ` : ''}
        ${item.notes ? `
          <div style="font-size:10px; color:#64748b; font-style:italic; padding-left:24px;">
            Nota: "${item.notes}"
          </div>
        ` : ''}
      </div>
    `).join('');

  el.innerHTML = `
    <div class="pos-grid-container">
      
      <!-- LEFT COLUMN: MENU PRODUCTS -->
      <div style="background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:16px; display:flex; flex-direction:column; gap:16px;">
        <h4 style="margin:0; color:#fff;">🍕 Productos del Menú</h4>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${categoryTabsHTML}
        </div>
        <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap:12px; overflow-y:auto; max-height:480px; padding-right:4px;">
          ${productsHTML}
        </div>
      </div>

      <!-- RIGHT COLUMN: CHECKOUT PANEL -->
      <div style="background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:16px; display:flex; flex-direction:column; justify-content:space-between; gap:16px;">
        <div>
          <h4 style="margin:0 0 12px; color:#fff; display:flex; justify-content:space-between; align-items:center;">
            <span>📋 Resumen del Pedido</span>
            ${POS_STATE.items.length > 0 ? `<button class="btn-admin danger" onclick="clearPOS()" style="font-size:11px; padding:2px 6px; margin:0; width:auto; height:auto;">Limpiar Todo</button>` : ''}
          </h4>
          
          <!-- Summary Scroll -->
          <div style="max-height:180px; overflow-y:auto; margin-bottom:16px; padding-right:4px;">
            ${cartHTML}
          </div>

          <hr style="border:0; border-top:1px solid var(--border); margin:12px 0;">

          <!-- Customer details -->
          <h5 style="margin:0 0 8px; color:#fff; font-size:12px;">👤 Información de Cliente</h5>
          <div class="form-row" style="margin-bottom:8px;">
            <div class="form-field">
              <label style="font-size:10px;">Nombre del Cliente / Mesa</label>
              <input id="pos-cust-name" value="${POS_STATE.customerName}" oninput="POS_STATE.customerName=this.value" />
            </div>
            <div class="form-field">
              <label style="font-size:10px;">Cédula (Opcional)</label>
              <input id="pos-cust-dni" value="${POS_STATE.customerDni || ''}" oninput="POS_STATE.customerDni=this.value" placeholder="Ej: V-12345678" />
            </div>
          </div>
          <div class="form-row" style="margin-bottom:8px;">
            <div class="form-field" style="grid-column: 1 / -1;">
              <label style="font-size:10px;">Teléfono (Opcional)</label>
              <input id="pos-cust-phone" value="${POS_STATE.customerPhone}" oninput="POS_STATE.customerPhone=this.value" placeholder="Ej: 0424-1234567" />
            </div>
          </div>

          <div class="form-row" style="margin-bottom:8px;">
            <div class="form-field">
              <label style="font-size:10px;">Tipo de Orden</label>
              <select id="pos-order-type" onchange="setPOSType(this.value)" style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px; color:#fff; width:100%;">
                <option value="pickup" ${POS_STATE.orderType === 'pickup' || POS_STATE.orderType === 'dinein' ? 'selected' : ''}>🏪 Para Llevar (Pick-up)</option>
                <option value="delivery" ${POS_STATE.orderType === 'delivery' ? 'selected' : ''}>🛵 Delivery</option>
              </select>
            </div>
            ${POS_STATE.orderType === 'dinein' ? `
            <div class="form-field">
              <label style="font-size:10px;">Mesa</label>
              <select id="pos-dinein-table" onchange="POS_STATE.dineInTable=this.value" style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px; color:#fff; width:100%;">
                ${Array.from({length: 20}, (_, i) => i + 1).map(t => `<option value="${t}" ${POS_STATE.dineInTable == t ? 'selected' : ''}>Mesa ${t}</option>`).join('')}
              </select>
            </div>
            ` : ''}
            ${POS_STATE.orderType === 'delivery' ? `
            <div class="form-field">
              <label style="font-size:10px;">Costo Delivery ($)</label>
              <input type="number" id="pos-delivery-fee" step="0.01" value="${POS_STATE.customDeliveryFee !== undefined ? POS_STATE.customDeliveryFee : 2.50}" oninput="POS_STATE.customDeliveryFee = parseFloat(this.value) || 0; renderPOS()" style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px; color:#fff; width:100%;" />
            </div>
            ` : ''}
          </div>

          <div class="form-row">
            <div class="form-field">
              <label style="font-size:10px;">Método de Pago</label>
              <select id="pos-pay-method" onchange="POS_STATE.paymentMethod=this.value" style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px; color:#fff; width:100%;">
                <option value="efectivo" ${POS_STATE.paymentMethod === 'efectivo' ? 'selected' : ''}>💵 Efectivo</option>
                <option value="pago_movil" ${POS_STATE.paymentMethod === 'pago_movil' ? 'selected' : ''}>📲 Pago Móvil</option>
                <option value="tarjeta" ${POS_STATE.paymentMethod === 'tarjeta' ? 'selected' : ''}>💳 Tarjeta</option>
              </select>
            </div>
            <div class="form-field">
              <label style="font-size:10px;">Estado de Pago</label>
              <select id="pos-pay-status" onchange="POS_STATE.paymentStatus=this.value" style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px; color:#fff; width:100%;">
                <option value="approved" ${POS_STATE.paymentStatus === 'approved' ? 'selected' : ''}>🟢 Aprobado</option>
                <option value="pending" ${POS_STATE.paymentStatus === 'pending' ? 'selected' : ''}>🟡 Pendiente de verificar</option>
              </select>
            </div>
          </div>
        </div>

        <div>
          <!-- Subtotal / Delivery / Total displays -->
          <div style="background:#1e293b; padding:12px; border-radius:10px; font-size:12px; display:flex; flex-direction:column; gap:6px;">
            <div style="display:flex; justify-content:space-between;"><span>Subtotal:</span><span>$${subtotal.toFixed(2)}</span></div>
            ${POS_STATE.orderType === 'delivery' ? `<div style="display:flex; justify-content:space-between;"><span>Costo Delivery:</span><span>$${deliveryFee.toFixed(2)}</span></div>` : ''}
            <div style="display:flex; justify-content:space-between; font-weight:700; font-size:14px; color:#fff; border-top:1.5px dashed #334155; padding-top:6px; margin-top:4px;">
              <span>Total a Cobrar:</span><span>$${total.toFixed(2)} <span class="price-bs">${window.BCV ? window.BCV.formatBs(total) : ''}</span></span>
            </div>
          </div>

          <button class="btn-admin primary" onclick="submitPOSOrder()" style="width:100%; margin:12px 0 0; padding:12px; font-weight:800; font-size:14px;">
            🛒 Confirmar y Enviar a Cocina
          </button>
        </div>

      </div>
    </div>
  `;
}

let POS_ACTIVE_PRODUCT = null;
let POS_ACTIVE_MODIFIERS = {};
let POS_ACTIVE_QTY = 1;
let POS_ACTIVE_NOTES = '';

function addToPOS(productId) {
  const p = DB.byId('products', productId);
  if (!p) return;

  POS_ACTIVE_PRODUCT = p;
  POS_ACTIVE_MODIFIERS = {};
  POS_ACTIVE_QTY = 1;
  POS_ACTIVE_NOTES = '';

  const modifiers = (typeof MODIFIERS_MAP !== 'undefined')
    ? (MODIFIERS_MAP[p.cat] || [])
    : [];

  // Si no tiene modificadores, agregarlo directamente
  if (modifiers.length === 0) {
    confirmPOSAddToCart();
    return;
  }

  const modal = $('admin-modal');
  const content = $('admin-modal-content');
  if (!modal || !content) return;

  content.innerHTML = `
    <div style="display:flex; align-items:center; gap:12px; margin-bottom:16px;">
      <span style="font-size:36px;">${p.emoji || '🍔'}</span>
      <div>
        <h3 style="margin:0; color:#fff;">${p.name}</h3>
        <p style="margin:4px 0 0; color:#aaa; font-size:12px;">${p.desc || ''}</p>
        <strong style="color:var(--primary); font-size:16px;" id="pos-modal-price-display">$${p.price.toFixed(2)}</strong>
      </div>
    </div>

    <!-- Modificadores -->
    <div style="max-height: 280px; overflow-y: auto; display: flex; flex-direction: column; gap: 14px; margin-bottom: 16px; padding-right: 4px;">
      ${modifiers.map((mod, gi) => `
        <div style="background:#1e293b; padding:10px; border-radius:10px; border:1px solid #334155;">
          <div style="font-size:12px; font-weight:700; color:#fff; margin-bottom:8px; text-transform:uppercase;">${mod.group}</div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            ${mod.options.map((opt, oi) => {
              const price = mod.prices[oi] || 0;
              const isCheckbox = mod.type === 'add' || mod.type === 'remove';
              return `
                <div id="pos-mod-opt-${gi}-${oi}" 
                     onclick="selectPOSModifier(${gi}, ${oi}, ${isCheckbox})"
                     style="display:flex; justify-content:space-between; align-items:center; background:#0f172a; padding:8px 12px; border-radius:8px; border:1px solid #334155; cursor:pointer; font-size:12px; color:#fff; user-select:none; transition:all 0.2s;">
                  <div style="display:flex; align-items:center; gap:8px;">
                    <div id="pos-mod-check-${gi}-${oi}" style="width:14px; height:14px; border:1.5px solid #64748b; border-radius:4px; display:flex; align-items:center; justify-content:center; font-size:9px;"></div>
                    <span>${opt}</span>
                  </div>
                  ${price > 0 ? `<span style="color:#38ef7d; font-weight:700;">+$${price.toFixed(2)}</span>` : ''}
                </div>`;
            }).join('')}
          </div>
        </div>
      `).join('')}
    </div>

    <!-- Notas Especiales -->
    <div class="form-field" style="margin-bottom:16px;">
      <label style="font-size:10px;">Notas Especiales</label>
      <input id="pos-item-notes" placeholder="Ej: Sin cebolla, extra salsa..." oninput="POS_ACTIVE_NOTES=this.value" />
    </div>

    <!-- Cantidad y Agregar -->
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
      <span style="font-size:13px; color:#aaa;">Cantidad</span>
      <div style="display:flex; align-items:center; gap:10px;">
        <button class="btn-admin secondary" onclick="changePOSModalQty(-1)" style="padding:4px 12px; margin:0;">-</button>
        <strong id="pos-modal-qty" style="color:#fff; font-size:16px;">1</strong>
        <button class="btn-admin secondary" onclick="changePOSModalQty(1)" style="padding:4px 12px; margin:0;">+</button>
      </div>
    </div>

    <div class="modal-actions">
      <button class="btn-admin primary" onclick="confirmPOSAddToCart()" style="width:100%;">
        🛒 Agregar al pedido · <span id="pos-modal-total-display">$${p.price.toFixed(2)}</span>
      </button>
      <button class="btn-admin secondary" onclick="closeAdminModal()">Cancelar</button>
    </div>
  `;
  modal.classList.add('open');
}

function selectPOSModifier(groupIdx, optIdx, isCheckbox) {
  const modifiers = (typeof MODIFIERS_MAP !== 'undefined')
    ? (MODIFIERS_MAP[POS_ACTIVE_PRODUCT.cat] || [])
    : [];
  const mod = modifiers[groupIdx];
  if (!mod) return;

  if (isCheckbox) {
    if (!POS_ACTIVE_MODIFIERS[groupIdx]) POS_ACTIVE_MODIFIERS[groupIdx] = new Set();
    const set = POS_ACTIVE_MODIFIERS[groupIdx];
    const el = document.getElementById(`pos-mod-opt-${groupIdx}-${optIdx}`);
    const checkEl = document.getElementById(`pos-mod-check-${groupIdx}-${optIdx}`);
    
    if (set.has(optIdx)) {
      set.delete(optIdx);
      if (el) { el.style.borderColor = '#334155'; el.style.background = '#0f172a'; }
      if (checkEl) checkEl.innerHTML = '';
    } else {
      set.add(optIdx);
      if (el) { el.style.borderColor = 'var(--primary)'; el.style.background = 'rgba(200, 16, 46, 0.05)'; }
      if (checkEl) checkEl.innerHTML = '✓';
    }
  } else {
    // Radio behavior
    const opts = mod.options.length;
    for (let i = 0; i < opts; i++) {
      const el = document.getElementById(`pos-mod-opt-${groupIdx}-${i}`);
      const checkEl = document.getElementById(`pos-mod-check-${groupIdx}-${i}`);
      if (el) { el.style.borderColor = '#334155'; el.style.background = '#0f172a'; }
      if (checkEl) checkEl.innerHTML = '';
    }
    POS_ACTIVE_MODIFIERS[groupIdx] = optIdx;
    const el = document.getElementById(`pos-mod-opt-${groupIdx}-${optIdx}`);
    const checkEl = document.getElementById(`pos-mod-check-${groupIdx}-${optIdx}`);
    if (el) { el.style.borderColor = 'var(--primary)'; el.style.background = 'rgba(200, 16, 46, 0.05)'; }
    if (checkEl) checkEl.innerHTML = '✓';
  }
  updatePOSModalPrice();
}

function updatePOSModalPrice() {
  if (!POS_ACTIVE_PRODUCT) return;
  const modifiers = (typeof MODIFIERS_MAP !== 'undefined')
    ? (MODIFIERS_MAP[POS_ACTIVE_PRODUCT.cat] || [])
    : [];
  let extra = 0;
  Object.entries(POS_ACTIVE_MODIFIERS).forEach(([gi, val]) => {
    const mod = modifiers[gi];
    if (!mod) return;
    if (val instanceof Set) {
      val.forEach(oi => { extra += mod.prices[oi] || 0; });
    } else if (typeof val === 'number') {
      extra += mod.prices[val] || 0;
    }
  });

  const basePrice = POS_ACTIVE_PRODUCT.price + extra;
  const total = basePrice * POS_ACTIVE_QTY;

  const totalEl = $('pos-modal-total-display');
  if (totalEl) totalEl.textContent = `$${total.toFixed(2)}`;
  const singlePriceEl = $('pos-modal-price-display');
  if (singlePriceEl) singlePriceEl.textContent = `$${basePrice.toFixed(2)}`;
}

function changePOSModalQty(delta) {
  POS_ACTIVE_QTY = Math.max(1, POS_ACTIVE_QTY + delta);
  const qtyEl = $('pos-modal-qty');
  if (qtyEl) qtyEl.textContent = POS_ACTIVE_QTY;
  updatePOSModalPrice();
}

function confirmPOSAddToCart() {
  if (!POS_ACTIVE_PRODUCT) return;
  const modifiers = (typeof MODIFIERS_MAP !== 'undefined')
    ? (MODIFIERS_MAP[POS_ACTIVE_PRODUCT.cat] || [])
    : [];

  const modLabels = [];
  let extra = 0;
  Object.entries(POS_ACTIVE_MODIFIERS).forEach(([gi, val]) => {
    const mod = modifiers[gi];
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

  const finalPrice = POS_ACTIVE_PRODUCT.price + extra;
  const finalNotes = document.getElementById('pos-item-notes')?.value?.trim() || '';

  const existing = POS_STATE.items.find(item =>
    item.productId === POS_ACTIVE_PRODUCT.id &&
    JSON.stringify(item.modLabels) === JSON.stringify(modLabels) &&
    item.notes === finalNotes
  );

  if (existing) {
    existing.qty += POS_ACTIVE_QTY;
  } else {
    POS_STATE.items.push({
      productId: POS_ACTIVE_PRODUCT.id,
      name: POS_ACTIVE_PRODUCT.name,
      emoji: POS_ACTIVE_PRODUCT.emoji,
      price: finalPrice,
      qty: POS_ACTIVE_QTY,
      modLabels,
      notes: finalNotes
    });
  }

  closeAdminModal();
  renderPOS();
}

function changePOSQty(idx, delta) {
  POS_STATE.items[idx].qty = Math.max(1, POS_STATE.items[idx].qty + delta);
  renderPOS();
}

function removeFromPOS(idx) {
  POS_STATE.items.splice(idx, 1);
  renderPOS();
}

function clearPOS() {
  POS_STATE.items = [];
  renderPOS();
}

function setPOSType(type) {
  POS_STATE.orderType = type;
  renderPOS();
}

function submitPOSOrder() {
  if (POS_STATE.items.length === 0) {
    showAdminToast('❌ El pedido está vacío', 'error');
    return;
  }

  const orderId = DB.nextOrderId();
  
  // Read inputs directly from the DOM to prevent state desync
  const customerName = document.getElementById('pos-cust-name')?.value?.trim() || 'Invitado';
  const customerPhone = document.getElementById('pos-cust-phone')?.value?.trim() || '';
  const customerDni = document.getElementById('pos-cust-dni')?.value?.trim() || '';
  const orderType = document.getElementById('pos-order-type')?.value || 'pickup';
  const tableVal = document.getElementById('pos-dinein-table') ? parseInt(document.getElementById('pos-dinein-table').value) : 1;
  const dineInTable = orderType === 'dinein' ? tableVal : null;
  const paymentMethod = document.getElementById('pos-pay-method')?.value || 'efectivo';
  const paymentStatus = document.getElementById('pos-pay-status')?.value || 'approved';

  const subtotal = POS_STATE.items.reduce((a, i) => a + i.price * i.qty, 0);
  const deliveryFee = orderType === 'delivery' ? (POS_STATE.customDeliveryFee !== undefined ? POS_STATE.customDeliveryFee : 2.50) : 0;
  const total = subtotal + deliveryFee;

  // Insert order
  const orderObj = {
    id: orderId,
    userId: 'admin_pos',
    userName: customerName,
    userPhone: customerPhone,
    userDni: customerDni,
    items: POS_STATE.items.map(i => ({
      productId: i.productId, 
      name: i.name, 
      emoji: i.emoji,
      qty: i.qty, 
      price: i.price, 
      subtotal: i.price * i.qty,
      modifiers: i.modLabels || [],
      modifierText: i.modLabels && i.modLabels.length > 0 ? i.modLabels.join(', ') : '',
      notes: i.notes || '',
      addedBy: 'Admin POS'
    })),
    subtotal,
    deliveryFee,
    discount: 0,
    total,
    orderType,
    deliveryAddress: orderType === 'delivery' ? { address: 'Entrega POS Admin', lat: 10.2227, lng: -71.3082 } : null,
    dineInTable,
    tableNumber: dineInTable,
    paymentMethod,
    paymentStatus,
    status: 'pending',
    createdAt: Date.now()
  };

  DB.insert('orders', orderObj);
  if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
    FirestoreSync.saveDoc('orders', orderObj).catch(err => console.warn(err));
  }

  // Log inventory changes
  POS_STATE.items.forEach(item => {
    const p = DB.byId('products', item.productId);
    if (p) {
      const soldToday = (p.soldToday || 0) + item.qty;
      const available = p.stock <= 0 || soldToday < p.stock;
      DB.update('products', item.productId, { soldToday, available });
    }
  });

  showAdminToast(`🎉 Pedido ${orderId} enviado a Cocina con éxito`, 'success');
  
  // Clear state for next order
  POS_STATE.items = [];
  POS_STATE.customerName = 'Invitado';
  POS_STATE.customerPhone = '';
  POS_STATE.customerDni = '';
  POS_STATE.orderType = 'pickup';
  POS_STATE.dineInTable = '1';
  POS_STATE.customDeliveryFee = 2.50;
  
  renderPOS();
}

function saveCustomizeBranding() {
  const brandName = $('custom-brandName').value.trim();
  const brandLogo = $('custom-brandLogo').value.trim();
  const brandPrimaryColor = $('custom-brandPrimary').value;
  const brandSecondaryColor = $('custom-brandSecondary').value;

  DB.setSetting({ brandName, brandLogo, brandPrimaryColor, brandSecondaryColor });
  showAdminToast('✅ Identidad de marca actualizada con éxito', 'success');
  
  // Apply changes instantly in admin view
  document.title = `${brandName} - Panel Admin`;
  document.documentElement.style.setProperty('--primary', brandPrimaryColor);
  document.documentElement.style.setProperty('--secondary', brandSecondaryColor);
  const logoEl = document.querySelector('.sidebar-logo-icon');
  if (logoEl) logoEl.textContent = brandLogo;
  const nameEl = document.querySelector('.sidebar-logo-text');
  if (nameEl) nameEl.textContent = brandName;
}

async function nukeAllOrdersAdmin() {
  adminConfirm('⚠️ ¿Estás completamente seguro? Esta acción eliminará <strong>permanentemente todos los pedidos</strong> y mesas ocupadas tanto local como en Firestore. <br><br>Esta acción <u>no se puede deshacer</u>.', async () => {
    // Clear local DB orders – must iterate because DB.remove(col, id) requires an id
    const allOrders = DB.all('orders');
    allOrders.forEach(o => DB.remove('orders', o.id));

    // Also nuke the counter so IDs restart cleanly
    DB.setSetting('orderCounter', 0);

    // Clear occupied tables in active window state
    if (typeof W !== 'undefined') {
      W.activeTables = new Set();
    }

    // Clear Firestore using modular SDK
    if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
      try {
        const tenant = window.ACTIVE_TENANT || 'demo';
        const db = window.FirestoreDB;
        const colRef = collection(db, `tenants/${tenant}/orders`);
        const snap = await getDocs(colRef);
        if (!snap.empty) {
          // Firestore batch limit is 500 docs
          const chunks = [];
          const docs = snap.docs;
          for (let i = 0; i < docs.length; i += 500) {
            chunks.push(docs.slice(i, i + 500));
          }
          for (const chunk of chunks) {
            const batch = writeBatch(db);
            chunk.forEach(d => batch.delete(d.ref));
            await batch.commit();
          }
          showAdminToast('✅ Pedidos eliminados de la nube', 'success');
        }
      } catch (e) {
        console.error('Error clearing Firestore orders:', e);
        showAdminToast('⚠️ Error al limpiar Firestore: ' + e.message, 'error');
      }
    }

    // Refresh
    renderSettings();
    showAdminToast('🗑️ Base de datos de pedidos limpia', 'success');

    // Reload page to reflect changes
    setTimeout(() => {
      location.reload();
    }, 1000);
  }, { icon: '🗑️', confirmLabel: '⚠️ Eliminar Todo', confirmClass: 'danger' });
}


// --- AUTO-ATTACH TO WINDOW FOR MODULE SUPPORT ---
if(typeof startAdmin !== 'undefined') window.startAdmin = startAdmin;
if(typeof dedupeOrders !== 'undefined') window.dedupeOrders = dedupeOrders;
if(typeof adminLogin !== 'undefined') window.adminLogin = adminLogin;
if(typeof navigateTo !== 'undefined') window.navigateTo = navigateTo;
if(typeof updatePendingBadge !== 'undefined') window.updatePendingBadge = updatePendingBadge;
if(typeof renderDashboard !== 'undefined') window.renderDashboard = renderDashboard;
if(typeof renderAnalytics !== 'undefined') window.renderAnalytics = renderAnalytics;
if(typeof renderAlerts !== 'undefined') window.renderAlerts = renderAlerts;
if(typeof renderSalesChart !== 'undefined') window.renderSalesChart = renderSalesChart;
if(typeof renderProductsChart !== 'undefined') window.renderProductsChart = renderProductsChart;
if(typeof renderRecentOrders !== 'undefined') window.renderRecentOrders = renderRecentOrders;
if(typeof orderCard !== 'undefined') window.orderCard = orderCard;
if(typeof updateOrderStatusDash !== 'undefined') window.updateOrderStatusDash = updateOrderStatusDash;
if(typeof renderOrdersTable !== 'undefined') window.renderOrdersTable = renderOrdersTable;
if(typeof updateOrderStatus !== 'undefined') window.updateOrderStatus = updateOrderStatus;
if(typeof approvePayment !== 'undefined') window.approvePayment = approvePayment;
if(typeof confirmPaymentApproval !== 'undefined') window.confirmPaymentApproval = confirmPaymentApproval;
if(typeof rejectPayment !== 'undefined') window.rejectPayment = rejectPayment;
if(typeof quickStatusChange !== 'undefined') window.quickStatusChange = quickStatusChange;
if(typeof desocuparMesaAdmin !== 'undefined') window.desocuparMesaAdmin = desocuparMesaAdmin;
if(typeof deleteOrderAdmin !== 'undefined') window.deleteOrderAdmin = deleteOrderAdmin;
if(typeof viewOrderDetail !== 'undefined') window.viewOrderDetail = viewOrderDetail;
if(typeof openEditOrderModal !== 'undefined') window.openEditOrderModal = openEditOrderModal;
if(typeof renderEditOrderModal !== 'undefined') window.renderEditOrderModal = renderEditOrderModal;
if(typeof editOrderChangeQty !== 'undefined') window.editOrderChangeQty = editOrderChangeQty;
if(typeof editOrderRemoveItem !== 'undefined') window.editOrderRemoveItem = editOrderRemoveItem;
if(typeof editOrderAddProduct !== 'undefined') window.editOrderAddProduct = editOrderAddProduct;
if(typeof saveEditOrder !== 'undefined') window.saveEditOrder = saveEditOrder;
if(typeof openEditOrderProductModal !== 'undefined') window.openEditOrderProductModal = openEditOrderProductModal;
if(typeof selectEOModifier !== 'undefined') window.selectEOModifier = selectEOModifier;
if(typeof updateEOModalPrice !== 'undefined') window.updateEOModalPrice = updateEOModalPrice;
if(typeof changeEOModalQty !== 'undefined') window.changeEOModalQty = changeEOModalQty;
if(typeof confirmEOAddToCart !== 'undefined') window.confirmEOAddToCart = confirmEOAddToCart;
if(typeof renderMenuGrid !== 'undefined') window.renderMenuGrid = renderMenuGrid;
if(typeof toggleProductAvailability !== 'undefined') window.toggleProductAvailability = toggleProductAvailability;
if(typeof toggleProductActive !== 'undefined') window.toggleProductActive = toggleProductActive;
if(typeof restockProduct !== 'undefined') window.restockProduct = restockProduct;
if(typeof renderInventoryPage !== 'undefined') window.renderInventoryPage = renderInventoryPage;
if(typeof saveInventoryStock !== 'undefined') window.saveInventoryStock = saveInventoryStock;
if(typeof addInsumo !== 'undefined') window.addInsumo = addInsumo;
if(typeof editInsumoName !== 'undefined') window.editInsumoName = editInsumoName;
if(typeof deleteInsumo !== 'undefined') window.deleteInsumo = deleteInsumo;
if(typeof switchInvTab !== 'undefined') window.switchInvTab = switchInvTab;
if(typeof renderIngredientsTable !== 'undefined') window.renderIngredientsTable = renderIngredientsTable;
if(typeof openAddIngredient !== 'undefined') window.openAddIngredient = openAddIngredient;
if(typeof editIngredient !== 'undefined') window.editIngredient = editIngredient;
if(typeof saveIngredient !== 'undefined') window.saveIngredient = saveIngredient;
if(typeof deleteIngredient !== 'undefined') window.deleteIngredient = deleteIngredient;
if(typeof quickPurchase !== 'undefined') window.quickPurchase = quickPurchase;
if(typeof renderRecipesPage !== 'undefined') window.renderRecipesPage = renderRecipesPage;
if(typeof addRecipeItem !== 'undefined') window.addRecipeItem = addRecipeItem;
if(typeof updateRecipeItem !== 'undefined') window.updateRecipeItem = updateRecipeItem;
if(typeof removeRecipeItem !== 'undefined') window.removeRecipeItem = removeRecipeItem;
if(typeof renderSuppliersTable !== 'undefined') window.renderSuppliersTable = renderSuppliersTable;
if(typeof openAddSupplier !== 'undefined') window.openAddSupplier = openAddSupplier;
if(typeof editSupplier !== 'undefined') window.editSupplier = editSupplier;
if(typeof saveSupplier !== 'undefined') window.saveSupplier = saveSupplier;
if(typeof deleteSupplier !== 'undefined') window.deleteSupplier = deleteSupplier;
if(typeof renderPurchasesTable !== 'undefined') window.renderPurchasesTable = renderPurchasesTable;
if(typeof openRegisterPurchase !== 'undefined') window.openRegisterPurchase = openRegisterPurchase;
if(typeof saveRegisterPurchase !== 'undefined') window.saveRegisterPurchase = saveRegisterPurchase;
if(typeof renderWasteTable !== 'undefined') window.renderWasteTable = renderWasteTable;
if(typeof openRegisterWaste !== 'undefined') window.openRegisterWaste = openRegisterWaste;
if(typeof saveRegisterWaste !== 'undefined') window.saveRegisterWaste = saveRegisterWaste;
if(typeof renderProfitabilityTable !== 'undefined') window.renderProfitabilityTable = renderProfitabilityTable;
if(typeof renderTableQRCodes !== 'undefined') window.renderTableQRCodes = renderTableQRCodes;
if(typeof renderStaffTable !== 'undefined') window.renderStaffTable = renderStaffTable;
if(typeof renderWaiterPerformance !== 'undefined') window.renderWaiterPerformance = renderWaiterPerformance;
if(typeof openAddWaiter !== 'undefined') window.openAddWaiter = openAddWaiter;
if(typeof saveNewWaiter !== 'undefined') window.saveNewWaiter = saveNewWaiter;
if(typeof editWaiterName !== 'undefined') window.editWaiterName = editWaiterName;
if(typeof resetWaiterPinPrompt !== 'undefined') window.resetWaiterPinPrompt = resetWaiterPinPrompt;
if(typeof toggleWaiterActive !== 'undefined') window.toggleWaiterActive = toggleWaiterActive;
if(typeof openAddProduct !== 'undefined') window.openAddProduct = openAddProduct;
if(typeof editProduct !== 'undefined') window.editProduct = editProduct;
if(typeof saveProduct !== 'undefined') window.saveProduct = saveProduct;
if(typeof deleteProduct !== 'undefined') window.deleteProduct = deleteProduct;
if(typeof resetDailySoldCounts !== 'undefined') window.resetDailySoldCounts = resetDailySoldCounts;
if(typeof renderCouponsTable !== 'undefined') window.renderCouponsTable = renderCouponsTable;
if(typeof openAddCoupon !== 'undefined') window.openAddCoupon = openAddCoupon;
if(typeof editCoupon !== 'undefined') window.editCoupon = editCoupon;
if(typeof saveCoupon !== 'undefined') window.saveCoupon = saveCoupon;
if(typeof toggleCouponActive !== 'undefined') window.toggleCouponActive = toggleCouponActive;
if(typeof deleteCoupon !== 'undefined') window.deleteCoupon = deleteCoupon;
if(typeof renderFinance !== 'undefined') window.renderFinance = renderFinance;
if(typeof renderFinanceChart !== 'undefined') window.renderFinanceChart = renderFinanceChart;
if(typeof openAddExpense !== 'undefined') window.openAddExpense = openAddExpense;
if(typeof saveExpense !== 'undefined') window.saveExpense = saveExpense;
if(typeof paySupplierExpense !== 'undefined') window.paySupplierExpense = paySupplierExpense;
if(typeof deleteExpense !== 'undefined') window.deleteExpense = deleteExpense;
if(typeof openAddCustomerDebt !== 'undefined') window.openAddCustomerDebt = openAddCustomerDebt;
if(typeof saveCustomerDebt !== 'undefined') window.saveCustomerDebt = saveCustomerDebt;
if(typeof exportExpenses !== 'undefined') window.exportExpenses = exportExpenses;
if(typeof renderUsersTable !== 'undefined') window.renderUsersTable = renderUsersTable;
if(typeof editUserPoints !== 'undefined') window.editUserPoints = editUserPoints;
if(typeof toggleUserActive !== 'undefined') window.toggleUserActive = toggleUserActive;
if(typeof renderSettings !== 'undefined') window.renderSettings = renderSettings;
if(typeof settingInput !== 'undefined') window.settingInput = settingInput;
if(typeof saveSettings !== 'undefined') window.saveSettings = saveSettings;
if(typeof toggleBusinessOpen !== 'undefined') window.toggleBusinessOpen = toggleBusinessOpen;
if(typeof resetDailyCounters !== 'undefined') window.resetDailyCounters = resetDailyCounters;
if(typeof resetOrderCounter !== 'undefined') window.resetOrderCounter = resetOrderCounter;
if(typeof setFinancePeriod !== 'undefined') window.setFinancePeriod = setFinancePeriod;
if(typeof applyFinanceCustomRange !== 'undefined') window.applyFinanceCustomRange = applyFinanceCustomRange;
if(typeof printReceiptRawBT !== 'undefined') window.printReceiptRawBT = printReceiptRawBT;
if(typeof printReceiptBrowser !== 'undefined') window.printReceiptBrowser = printReceiptBrowser;
if(typeof setPrintMethodAdmin !== 'undefined') window.setPrintMethodAdmin = setPrintMethodAdmin;
if(typeof openProductModal !== 'undefined') window.openProductModal = openProductModal;
if(typeof closeAdminModal !== 'undefined') window.closeAdminModal = closeAdminModal;
if(typeof adminConfirm !== 'undefined') window.adminConfirm = adminConfirm;
if(typeof adminPrompt !== 'undefined') window.adminPrompt = adminPrompt;
if(typeof renderReviewsTable !== 'undefined') window.renderReviewsTable = renderReviewsTable;
if(typeof timeAgo !== 'undefined') window.timeAgo = timeAgo;
if(typeof showAdminToast !== 'undefined') window.showAdminToast = showAdminToast;
if(typeof toggleSidebar !== 'undefined') window.toggleSidebar = toggleSidebar;
if(typeof adminLogout !== 'undefined') window.adminLogout = adminLogout;
if(typeof renderKitchenGrid !== 'undefined') window.renderKitchenGrid = renderKitchenGrid;
if(typeof updateKitchenStatus !== 'undefined') window.updateKitchenStatus = updateKitchenStatus;
if(typeof printReceipt !== 'undefined') window.printReceipt = printReceipt;
if(typeof renderAdminCoupons !== 'undefined') window.renderAdminCoupons = renderAdminCoupons;
if(typeof addCouponAdmin !== 'undefined') window.addCouponAdmin = addCouponAdmin;
if(typeof deleteCouponAdmin !== 'undefined') window.deleteCouponAdmin = deleteCouponAdmin;
if(typeof sendPushBroadcast !== 'undefined') window.sendPushBroadcast = sendPushBroadcast;
if(typeof renderSupportPanel !== 'undefined') window.renderSupportPanel = renderSupportPanel;
if(typeof selectSupportChat !== 'undefined') window.selectSupportChat = selectSupportChat;
if(typeof renderSupportChat !== 'undefined') window.renderSupportChat = renderSupportChat;
if(typeof sendAdminSupportMessage !== 'undefined') window.sendAdminSupportMessage = sendAdminSupportMessage;
if(typeof renderCustomize !== 'undefined') window.renderCustomize = renderCustomize;
if(typeof saveCustomizeTexts !== 'undefined') window.saveCustomizeTexts = saveCustomizeTexts;
if(typeof addPromoAdmin !== 'undefined') window.addPromoAdmin = addPromoAdmin;
if(typeof deletePromoAdmin !== 'undefined') window.deletePromoAdmin = deletePromoAdmin;
if(typeof renderPOS !== 'undefined') window.renderPOS = renderPOS;
if(typeof addToPOS !== 'undefined') window.addToPOS = addToPOS;
if(typeof selectPOSModifier !== 'undefined') window.selectPOSModifier = selectPOSModifier;
if(typeof updatePOSModalPrice !== 'undefined') window.updatePOSModalPrice = updatePOSModalPrice;
if(typeof changePOSModalQty !== 'undefined') window.changePOSModalQty = changePOSModalQty;
if(typeof confirmPOSAddToCart !== 'undefined') window.confirmPOSAddToCart = confirmPOSAddToCart;
if(typeof changePOSQty !== 'undefined') window.changePOSQty = changePOSQty;
if(typeof removeFromPOS !== 'undefined') window.removeFromPOS = removeFromPOS;
if(typeof clearPOS !== 'undefined') window.clearPOS = clearPOS;
if(typeof setPOSType !== 'undefined') window.setPOSType = setPOSType;
if(typeof submitPOSOrder !== 'undefined') window.submitPOSOrder = submitPOSOrder;
if(typeof saveCustomizeBranding !== 'undefined') window.saveCustomizeBranding = saveCustomizeBranding;
if(typeof nukeAllOrdersAdmin !== 'undefined') window.nukeAllOrdersAdmin = nukeAllOrdersAdmin;


// --- AUTO-ATTACH TO WINDOW FOR MODULE SUPPORT ---
if(typeof startAdmin !== 'undefined') window.startAdmin = startAdmin;
if(typeof dedupeOrders !== 'undefined') window.dedupeOrders = dedupeOrders;
if(typeof adminLogin !== 'undefined') window.adminLogin = adminLogin;
if(typeof navigateTo !== 'undefined') window.navigateTo = navigateTo;
if(typeof updatePendingBadge !== 'undefined') window.updatePendingBadge = updatePendingBadge;
if(typeof renderDashboard !== 'undefined') window.renderDashboard = renderDashboard;
if(typeof renderAnalytics !== 'undefined') window.renderAnalytics = renderAnalytics;
if(typeof renderAlerts !== 'undefined') window.renderAlerts = renderAlerts;
if(typeof renderSalesChart !== 'undefined') window.renderSalesChart = renderSalesChart;
if(typeof renderProductsChart !== 'undefined') window.renderProductsChart = renderProductsChart;
if(typeof renderRecentOrders !== 'undefined') window.renderRecentOrders = renderRecentOrders;
if(typeof orderCard !== 'undefined') window.orderCard = orderCard;
if(typeof updateOrderStatusDash !== 'undefined') window.updateOrderStatusDash = updateOrderStatusDash;
if(typeof renderOrdersTable !== 'undefined') window.renderOrdersTable = renderOrdersTable;
if(typeof updateOrderStatus !== 'undefined') window.updateOrderStatus = updateOrderStatus;
if(typeof approvePayment !== 'undefined') window.approvePayment = approvePayment;
if(typeof confirmPaymentApproval !== 'undefined') window.confirmPaymentApproval = confirmPaymentApproval;
if(typeof rejectPayment !== 'undefined') window.rejectPayment = rejectPayment;
if(typeof quickStatusChange !== 'undefined') window.quickStatusChange = quickStatusChange;
if(typeof desocuparMesaAdmin !== 'undefined') window.desocuparMesaAdmin = desocuparMesaAdmin;
if(typeof deleteOrderAdmin !== 'undefined') window.deleteOrderAdmin = deleteOrderAdmin;
if(typeof viewOrderDetail !== 'undefined') window.viewOrderDetail = viewOrderDetail;
if(typeof openEditOrderModal !== 'undefined') window.openEditOrderModal = openEditOrderModal;
if(typeof renderEditOrderModal !== 'undefined') window.renderEditOrderModal = renderEditOrderModal;
if(typeof editOrderChangeQty !== 'undefined') window.editOrderChangeQty = editOrderChangeQty;
if(typeof editOrderRemoveItem !== 'undefined') window.editOrderRemoveItem = editOrderRemoveItem;
if(typeof editOrderAddProduct !== 'undefined') window.editOrderAddProduct = editOrderAddProduct;
if(typeof saveEditOrder !== 'undefined') window.saveEditOrder = saveEditOrder;
if(typeof openEditOrderProductModal !== 'undefined') window.openEditOrderProductModal = openEditOrderProductModal;
if(typeof selectEOModifier !== 'undefined') window.selectEOModifier = selectEOModifier;
if(typeof updateEOModalPrice !== 'undefined') window.updateEOModalPrice = updateEOModalPrice;
if(typeof changeEOModalQty !== 'undefined') window.changeEOModalQty = changeEOModalQty;
if(typeof confirmEOAddToCart !== 'undefined') window.confirmEOAddToCart = confirmEOAddToCart;
if(typeof renderMenuGrid !== 'undefined') window.renderMenuGrid = renderMenuGrid;
if(typeof toggleProductAvailability !== 'undefined') window.toggleProductAvailability = toggleProductAvailability;
if(typeof toggleProductActive !== 'undefined') window.toggleProductActive = toggleProductActive;
if(typeof restockProduct !== 'undefined') window.restockProduct = restockProduct;
if(typeof renderInventoryPage !== 'undefined') window.renderInventoryPage = renderInventoryPage;
if(typeof saveInventoryStock !== 'undefined') window.saveInventoryStock = saveInventoryStock;
if(typeof addInsumo !== 'undefined') window.addInsumo = addInsumo;
if(typeof editInsumoName !== 'undefined') window.editInsumoName = editInsumoName;
if(typeof deleteInsumo !== 'undefined') window.deleteInsumo = deleteInsumo;
if(typeof switchInvTab !== 'undefined') window.switchInvTab = switchInvTab;
if(typeof renderIngredientsTable !== 'undefined') window.renderIngredientsTable = renderIngredientsTable;
if(typeof openAddIngredient !== 'undefined') window.openAddIngredient = openAddIngredient;
if(typeof editIngredient !== 'undefined') window.editIngredient = editIngredient;
if(typeof saveIngredient !== 'undefined') window.saveIngredient = saveIngredient;
if(typeof deleteIngredient !== 'undefined') window.deleteIngredient = deleteIngredient;
if(typeof quickPurchase !== 'undefined') window.quickPurchase = quickPurchase;
if(typeof renderRecipesPage !== 'undefined') window.renderRecipesPage = renderRecipesPage;
if(typeof addRecipeItem !== 'undefined') window.addRecipeItem = addRecipeItem;
if(typeof updateRecipeItem !== 'undefined') window.updateRecipeItem = updateRecipeItem;
if(typeof removeRecipeItem !== 'undefined') window.removeRecipeItem = removeRecipeItem;
if(typeof renderSuppliersTable !== 'undefined') window.renderSuppliersTable = renderSuppliersTable;
if(typeof openAddSupplier !== 'undefined') window.openAddSupplier = openAddSupplier;
if(typeof editSupplier !== 'undefined') window.editSupplier = editSupplier;
if(typeof saveSupplier !== 'undefined') window.saveSupplier = saveSupplier;
if(typeof deleteSupplier !== 'undefined') window.deleteSupplier = deleteSupplier;
if(typeof renderPurchasesTable !== 'undefined') window.renderPurchasesTable = renderPurchasesTable;
if(typeof openRegisterPurchase !== 'undefined') window.openRegisterPurchase = openRegisterPurchase;
if(typeof saveRegisterPurchase !== 'undefined') window.saveRegisterPurchase = saveRegisterPurchase;
if(typeof renderWasteTable !== 'undefined') window.renderWasteTable = renderWasteTable;
if(typeof openRegisterWaste !== 'undefined') window.openRegisterWaste = openRegisterWaste;
if(typeof saveRegisterWaste !== 'undefined') window.saveRegisterWaste = saveRegisterWaste;
if(typeof renderProfitabilityTable !== 'undefined') window.renderProfitabilityTable = renderProfitabilityTable;
if(typeof renderTableQRCodes !== 'undefined') window.renderTableQRCodes = renderTableQRCodes;
if(typeof renderStaffTable !== 'undefined') window.renderStaffTable = renderStaffTable;
if(typeof renderWaiterPerformance !== 'undefined') window.renderWaiterPerformance = renderWaiterPerformance;
if(typeof openAddWaiter !== 'undefined') window.openAddWaiter = openAddWaiter;
if(typeof saveNewWaiter !== 'undefined') window.saveNewWaiter = saveNewWaiter;
if(typeof editWaiterName !== 'undefined') window.editWaiterName = editWaiterName;
if(typeof resetWaiterPinPrompt !== 'undefined') window.resetWaiterPinPrompt = resetWaiterPinPrompt;
if(typeof toggleWaiterActive !== 'undefined') window.toggleWaiterActive = toggleWaiterActive;
if(typeof openAddProduct !== 'undefined') window.openAddProduct = openAddProduct;
if(typeof editProduct !== 'undefined') window.editProduct = editProduct;
if(typeof saveProduct !== 'undefined') window.saveProduct = saveProduct;
if(typeof deleteProduct !== 'undefined') window.deleteProduct = deleteProduct;
if(typeof resetDailySoldCounts !== 'undefined') window.resetDailySoldCounts = resetDailySoldCounts;
if(typeof renderCouponsTable !== 'undefined') window.renderCouponsTable = renderCouponsTable;
if(typeof openAddCoupon !== 'undefined') window.openAddCoupon = openAddCoupon;
if(typeof editCoupon !== 'undefined') window.editCoupon = editCoupon;
if(typeof saveCoupon !== 'undefined') window.saveCoupon = saveCoupon;
if(typeof toggleCouponActive !== 'undefined') window.toggleCouponActive = toggleCouponActive;
if(typeof deleteCoupon !== 'undefined') window.deleteCoupon = deleteCoupon;
if(typeof renderFinance !== 'undefined') window.renderFinance = renderFinance;
if(typeof renderFinanceChart !== 'undefined') window.renderFinanceChart = renderFinanceChart;
if(typeof openAddExpense !== 'undefined') window.openAddExpense = openAddExpense;
if(typeof saveExpense !== 'undefined') window.saveExpense = saveExpense;
if(typeof paySupplierExpense !== 'undefined') window.paySupplierExpense = paySupplierExpense;
if(typeof deleteExpense !== 'undefined') window.deleteExpense = deleteExpense;
if(typeof openAddCustomerDebt !== 'undefined') window.openAddCustomerDebt = openAddCustomerDebt;
if(typeof saveCustomerDebt !== 'undefined') window.saveCustomerDebt = saveCustomerDebt;
if(typeof exportExpenses !== 'undefined') window.exportExpenses = exportExpenses;
if(typeof renderUsersTable !== 'undefined') window.renderUsersTable = renderUsersTable;
if(typeof editUserPoints !== 'undefined') window.editUserPoints = editUserPoints;
if(typeof toggleUserActive !== 'undefined') window.toggleUserActive = toggleUserActive;
if(typeof renderSettings !== 'undefined') window.renderSettings = renderSettings;
if(typeof settingInput !== 'undefined') window.settingInput = settingInput;
if(typeof saveSettings !== 'undefined') window.saveSettings = saveSettings;
if(typeof toggleBusinessOpen !== 'undefined') window.toggleBusinessOpen = toggleBusinessOpen;
if(typeof resetDailyCounters !== 'undefined') window.resetDailyCounters = resetDailyCounters;
if(typeof resetOrderCounter !== 'undefined') window.resetOrderCounter = resetOrderCounter;
if(typeof setFinancePeriod !== 'undefined') window.setFinancePeriod = setFinancePeriod;
if(typeof applyFinanceCustomRange !== 'undefined') window.applyFinanceCustomRange = applyFinanceCustomRange;
if(typeof printReceiptRawBT !== 'undefined') window.printReceiptRawBT = printReceiptRawBT;
if(typeof printReceiptBrowser !== 'undefined') window.printReceiptBrowser = printReceiptBrowser;
if(typeof setPrintMethodAdmin !== 'undefined') window.setPrintMethodAdmin = setPrintMethodAdmin;
if(typeof openProductModal !== 'undefined') window.openProductModal = openProductModal;
if(typeof closeAdminModal !== 'undefined') window.closeAdminModal = closeAdminModal;
if(typeof adminConfirm !== 'undefined') window.adminConfirm = adminConfirm;
if(typeof adminPrompt !== 'undefined') window.adminPrompt = adminPrompt;
if(typeof renderReviewsTable !== 'undefined') window.renderReviewsTable = renderReviewsTable;
if(typeof methodLabel !== 'undefined') window.methodLabel = methodLabel;
if(typeof payStatusLabel !== 'undefined') window.payStatusLabel = payStatusLabel;
if(typeof orderStatusLabel !== 'undefined') window.orderStatusLabel = orderStatusLabel;
if(typeof notifyWhatsApp !== 'undefined') window.notifyWhatsApp = notifyWhatsApp;
if(typeof timeAgo !== 'undefined') window.timeAgo = timeAgo;
if(typeof showAdminToast !== 'undefined') window.showAdminToast = showAdminToast;
if(typeof toggleSidebar !== 'undefined') window.toggleSidebar = toggleSidebar;
if(typeof adminLogout !== 'undefined') window.adminLogout = adminLogout;
if(typeof renderKitchenGrid !== 'undefined') window.renderKitchenGrid = renderKitchenGrid;
if(typeof updateKitchenStatus !== 'undefined') window.updateKitchenStatus = updateKitchenStatus;
if(typeof printReceipt !== 'undefined') window.printReceipt = printReceipt;
if(typeof renderAdminCoupons !== 'undefined') window.renderAdminCoupons = renderAdminCoupons;
if(typeof addCouponAdmin !== 'undefined') window.addCouponAdmin = addCouponAdmin;
if(typeof deleteCouponAdmin !== 'undefined') window.deleteCouponAdmin = deleteCouponAdmin;
if(typeof sendPushBroadcast !== 'undefined') window.sendPushBroadcast = sendPushBroadcast;
if(typeof renderSupportPanel !== 'undefined') window.renderSupportPanel = renderSupportPanel;
if(typeof selectSupportChat !== 'undefined') window.selectSupportChat = selectSupportChat;
if(typeof renderSupportChat !== 'undefined') window.renderSupportChat = renderSupportChat;
if(typeof sendAdminSupportMessage !== 'undefined') window.sendAdminSupportMessage = sendAdminSupportMessage;
if(typeof renderCustomize !== 'undefined') window.renderCustomize = renderCustomize;
if(typeof saveCustomizeTexts !== 'undefined') window.saveCustomizeTexts = saveCustomizeTexts;
if(typeof addPromoAdmin !== 'undefined') window.addPromoAdmin = addPromoAdmin;
if(typeof deletePromoAdmin !== 'undefined') window.deletePromoAdmin = deletePromoAdmin;
if(typeof renderPOS !== 'undefined') window.renderPOS = renderPOS;
if(typeof addToPOS !== 'undefined') window.addToPOS = addToPOS;
if(typeof selectPOSModifier !== 'undefined') window.selectPOSModifier = selectPOSModifier;
if(typeof updatePOSModalPrice !== 'undefined') window.updatePOSModalPrice = updatePOSModalPrice;
if(typeof changePOSModalQty !== 'undefined') window.changePOSModalQty = changePOSModalQty;
if(typeof confirmPOSAddToCart !== 'undefined') window.confirmPOSAddToCart = confirmPOSAddToCart;
if(typeof changePOSQty !== 'undefined') window.changePOSQty = changePOSQty;
if(typeof removeFromPOS !== 'undefined') window.removeFromPOS = removeFromPOS;
if(typeof clearPOS !== 'undefined') window.clearPOS = clearPOS;
if(typeof setPOSType !== 'undefined') window.setPOSType = setPOSType;
if(typeof submitPOSOrder !== 'undefined') window.submitPOSOrder = submitPOSOrder;
if(typeof saveCustomizeBranding !== 'undefined') window.saveCustomizeBranding = saveCustomizeBranding;
if(typeof nukeAllOrdersAdmin !== 'undefined') window.nukeAllOrdersAdmin = nukeAllOrdersAdmin;
window.deleteActiveProduct = deleteActiveProduct;
window.deleteActiveCoupon = deleteActiveCoupon;
