// ═══════════════════════════════════════════════════
//   QuickBite – Admin Panel Logic v3.0
//   Dashboard · Orders · Menu · Finance · Inventory
// ═══════════════════════════════════════════════════
'use strict';

// ── SHORTCUTS ──────────────────────────────────────
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

let charts = {};
let _editingProduct = null;
let _currentPage = 'dashboard';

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
    menu: '🍔 Menú & Inventario', coupons: '🎟️ Cupones', finance: '💰 Finanzas',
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
  const activeUsers = DB.count('users', u => u.role !== 'admin' && u.active !== false);

  // Alerts
  const lowStockProducts = DB.find('products', p => p.active && p.stock > 0 && p.stock - p.soldToday <= 5);
  renderAlerts(pendingPayments, lowStockProducts);

  // KPIs
  const kpiEl = $('kpi-grid');
  if (kpiEl) {
    kpiEl.innerHTML = `
    <div class="kpi-card revenue">
      <div class="kpi-icon">💰</div>
      <div class="kpi-label">Ventas del Día</div>
      <div class="kpi-value">$${revenueToday.toFixed(2)}</div>
      <div class="kpi-sub"><span class="kpi-up">📅</span> Esta semana: $${revenueWeek.toFixed(2)}</div>
    </div>
    <div class="kpi-card orders">
      <div class="kpi-icon">📋</div>
      <div class="kpi-label">Pedidos Hoy</div>
      <div class="kpi-value">${todayOrders.length}</div>
      <div class="kpi-sub">${todayDelivered.length} entregados · ${todayOrders.filter(o=>o.status==='preparing').length} en prep.</div>
    </div>
    <div class="kpi-card pending">
      <div class="kpi-icon">⏳</div>
      <div class="kpi-label">Pagos Pendientes</div>
      <div class="kpi-value">${pendingPayments}</div>
      <div class="kpi-sub ${pendingPayments > 0 ? 'kpi-down' : 'kpi-up'}">${pendingPayments > 0 ? '⚠️ Requieren verificación' : '✅ Todo al día'}</div>
    </div>
    <div class="kpi-card profit">
      <div class="kpi-icon">📈</div>
      <div class="kpi-label">Ganancia Neta Hoy</div>
      <div class="kpi-value ${profitToday >= 0 ? '' : 'kpi-down'}">$${profitToday.toFixed(2)}</div>
      <div class="kpi-sub">Ingresos - Gastos del día</div>
    </div>
    <div class="kpi-card clients">
      <div class="kpi-icon">👥</div>
      <div class="kpi-label">Clientes Registrados</div>
      <div class="kpi-value">${activeUsers}</div>
      <div class="kpi-sub">Total en la plataforma</div>
    </div>
    <div class="kpi-card expense">
      <div class="kpi-icon">🧾</div>
      <div class="kpi-label">Gastos del Mes</div>
      <div class="kpi-value">$${DB.find('expenses', e => e.date >= startMonth).reduce((a,e) => a+e.amount, 0).toFixed(2)}</div>
      <div class="kpi-sub">Compras y operativos</div>
    </div>`;
  }

  // Render Live Table Map
  const mapGrid = $('live-table-map-grid');
  if (mapGrid) {
    let mapHTML = '';
    for (let t = 1; t <= 9; t++) {
      // Find active order for this table
      const activeOrder = allOrders.find(o =>
        o.tableNumber == t &&
        (o.orderType === 'dine_in' || o.orderType === 'dinein') &&
        o.status !== 'delivered' &&
        o.status !== 'cancelled'
      );

      if (activeOrder) {
        mapHTML += `
          <div style="background: rgba(255, 65, 108, 0.08); border: 1.5px solid #FF416C; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 4px; position: relative;">
            <div style="font-size: 14px; font-weight: 800; color: #f0f0f0;">Mesa ${t}</div>
            <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; color: #FF416C; background: rgba(255, 65, 108, 0.15); padding: 2px 6px; border-radius: 4px;">Ocupada</div>
            <div style="font-size: 15px; font-weight: 900; color: #FF416C; margin-top: 4px;">$${activeOrder.total.toFixed(2)}</div>
            <button onclick="viewOrderDetail('${activeOrder.id}')" style="margin-top: 6px; background: #FF416C; border: none; border-radius: 6px; color: white; padding: 4px 10px; font-size: 11px; font-weight: 700; cursor: pointer; font-family: inherit;">
              Ver Pedido
            </button>
            <button onclick="desocuparMesaAdmin(${t}, '${activeOrder.id}')" style="margin-top: 4px; background: #2ed573; border: none; border-radius: 6px; color: white; padding: 4px 10px; font-size: 11px; font-weight: 700; cursor: pointer; font-family: inherit;">
              Desocupar
            </button>
          </div>
        `;
      } else {
        mapHTML += `
          <div style="background: rgba(46, 213, 115, 0.05); border: 1.5px solid #2ed573; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 4px;">
            <div style="font-size: 14px; font-weight: 800; color: #f0f0f0;">Mesa ${t}</div>
            <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; color: #2ed573; background: rgba(46, 213, 115, 0.12); padding: 2px 6px; border-radius: 4px;">Libre</div>
            <div style="font-size: 13px; font-weight: 500; color: #888; margin-top: 4px;">$0.00</div>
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
          borderColor: ['#4fc3f7', '#38ef7d', '#FFB347'],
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
          backgroundColor: ['rgba(255,65,108,.4)', 'rgba(127, 0, 255, 0.4)'],
          borderColor: ['#FF416C', '#7F00FF'],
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

function renderAlerts(pendingPayments, lowStock) {
  const el = $('alerts-list');
  if (!el) return;
  const alerts = [];
  if (pendingPayments > 0)
    alerts.push({ type: 'warning', icon: '💳', text: `${pendingPayments} pago(s) pendiente(s) de verificación`, action: "navigateTo('orders')" });
  lowStock.forEach(p =>
    alerts.push({ type: 'danger', icon: '📦', text: `Stock bajo: ${p.name} (${p.stock - p.soldToday} unidades restantes)`, action: "navigateTo('menu')" }));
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
        backgroundColor: 'rgba(255,65,108,.4)',
        borderColor: '#FF416C',
        borderWidth: 2,
        borderRadius: 8,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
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
        backgroundColor: ['#FF416C','#FF4B2B','#FFB347','#38ef7d','#4fc3f7'],
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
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

  const statusFlow = ['pending', 'preparing', 'on_way', 'delivered'];
  const statusIcons = { pending: '⏳', preparing: '👨‍🍳', on_way: '🛵', delivered: '✅', cancelled: '❌' };
  const statusColors = { pending: '#FFB347', preparing: '#4fc3f7', on_way: '#a78bfa', delivered: '#38ef7d', cancelled: '#FF416C' };

  function orderCard(o) {
    const currentIdx = statusFlow.indexOf(o.status);
    const isActive = o.status !== 'delivered' && o.status !== 'cancelled';
    const isPOS = o.userId === 'admin_pos';
    const isManual = o.userId === 'manual_debt';

    // Short labels without emoji for progress bar steps
    const stepLabels = { pending: 'Pendiente', preparing: 'Preparando', on_way: 'En camino', delivered: 'Entregado' };
    const stepShort  = { pending: '1', preparing: '2', on_way: '3', delivered: '4' };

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
            ${isManual ? '<span style="font-size:10px; background:rgba(255,179,71,.15); color:#FFB347; padding:2px 7px; border-radius:20px; font-weight:700;">Manual</span>' : ''}
            <span style="font-size:10px; color:#888;">${timeAgo(o.createdAt)}</span>
          </div>
          <div style="font-size:13px; color:#ccc; margin-top:2px;">
            👤 ${o.userName || 'Invitado'}${o.userPhone ? ` · 📞 ${o.userPhone}` : ''}
          </div>
          ${o.dineInTable ? `<div style="font-size:12px; color:#4fc3f7; margin-top:2px;">🪑 Mesa ${o.dineInTable}</div>` : ''}
          ${o.orderType === 'delivery' ? `<div style="font-size:12px; color:#a78bfa; margin-top:2px;">🛵 Delivery</div>` : ''}
        </div>
        <div style="text-align:right; flex-shrink:0;">
          <div style="font-size:18px; font-weight:900; color:#fff;">$${o.total.toFixed(2)}</div>
          <span style="font-size:10px; padding:2px 8px; border-radius:12px; font-weight:700;
            background:${o.paymentStatus === 'approved' ? 'rgba(56,239,125,.15)' : o.paymentStatus === 'pending' ? 'rgba(255,179,71,.15)' : 'rgba(255,65,108,.15)'};
            color:${o.paymentStatus === 'approved' ? '#38ef7d' : o.paymentStatus === 'pending' ? '#FFB347' : '#FF416C'};">
            ${payStatusLabel(o.paymentStatus)}
          </span>
        </div>
      </div>

      <!-- Items summary -->
      <div style="font-size:12px; color:#aaa; background:#0f172a; padding:8px 10px; border-radius:8px; line-height:1.6;">
        ${(o.items || []).map(i => `${i.qty}× ${i.emoji || ''} ${i.name}`).join(' &nbsp;·&nbsp; ') || '—'}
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
          ${['pending','preparing','on_way','delivered','cancelled'].map(s =>
            `<option value="${s}" ${o.status === s ? 'selected' : ''}>${orderStatusLabel(s)}</option>`
          ).join('')}
        </select>` : ''}

        ${o.paymentStatus === 'pending' ? `
        <button onclick="approvePayment('${o.id}')" 
          style="background:linear-gradient(135deg,#11998e,#38ef7d); border:none; border-radius:8px; color:#000; padding:7px 12px; font-size:12px; font-weight:800; cursor:pointer; font-family:inherit; white-space:nowrap;">
          ✅ Aprobar Pago
        </button>
        <button onclick="rejectPayment('${o.id}')"
          style="background:rgba(255,65,108,.15); border:1px solid #FF416C; border-radius:8px; color:#FF416C; padding:7px 10px; font-size:12px; font-weight:700; cursor:pointer; font-family:inherit;">
          ❌
        </button>` : ''}

        <button onclick="viewOrderDetail('${o.id}')"
          style="background:#1e293b; border:1px solid #334155; border-radius:8px; color:#aaa; padding:7px 10px; font-size:12px; cursor:pointer; font-family:inherit;">
          👁️
        </button>
        <button onclick="deleteOrderAdmin('${o.id}')"
          style="background:rgba(255,65,108,.1); border:1px solid rgba(255,65,108,.3); border-radius:8px; color:#FF416C; padding:7px 10px; font-size:12px; cursor:pointer; font-family:inherit;">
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
          <span style="background:rgba(255,65,108,.2); color:#FF416C; font-size:11px; font-weight:800; padding:2px 8px; border-radius:20px;">${activeOrders.length}</span>
        </div>
        <button onclick="navigateTo('pos')" style="background:linear-gradient(135deg,#FF416C,#FF4B2B); border:none; border-radius:8px; color:#fff; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer; font-family:inherit;">+ Nuevo POS</button>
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
      <button onclick="navigateTo('pos')" style="margin-top:12px; background:linear-gradient(135deg,#FF416C,#FF4B2B); border:none; border-radius:8px; color:#fff; padding:8px 16px; font-size:13px; font-weight:700; cursor:pointer; font-family:inherit;">+ Crear Pedido desde POS</button>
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
          <td><strong>$${o.total.toFixed(2)}</strong></td>
          <td><span class="badge badge-${o.paymentStatus}">${payStatusLabel(o.paymentStatus)}</span></td>
          <td><span class="badge badge-${o.status}">${orderStatusLabel(o.status)}</span></td>
          <td>
            <button class="btn-table" onclick="viewOrderDetail('${o.id}')">👁️</button>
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
    if (dateFilter) {
      const formattedDate = dateFilter.split('-').reverse().join('/');
      totalSumLabel.textContent = `Vendido el ${formattedDate}: $${totalSales.toFixed(2)}`;
    } else {
      totalSumLabel.textContent = `Vendido (Filtrado total): $${totalSales.toFixed(2)}`;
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
    </td>
    <td>
      <div style="max-width:180px;font-size:12px;color:#999">
        ${(o.items||[]).map(i => `${i.qty}x ${i.name}`).join(', ')}
      </div>
    </td>
    <td><strong>$${o.total.toFixed(2)}</strong></td>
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
        ${['pending','preparing','on_way','delivered','cancelled'].map(s =>
          `<option value="${s}" ${o.status === s ? 'selected' : ''}>${orderStatusLabel(s)}</option>`).join('')}
      </select>
    </td>
    <td>
      ${o.paymentStatus === 'pending' ? `
        <button class="btn-table success" onclick="approvePayment('${o.id}')">✅ Aprobar</button>
        <button class="btn-table danger"  onclick="rejectPayment('${o.id}')">❌ Rechazar</button>` : ''}
      <button class="btn-table" onclick="viewOrderDetail('${o.id}')">👁️</button>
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
  const flow = ['pending', 'preparing', 'on_way', 'delivered'];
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
    if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
      FirestoreSync.deleteOrder(orderId).catch(err => console.warn(err));
    }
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
  content.innerHTML = `
  <h3>Pedido ${o.id}</h3>
  <div class="form-field"><strong>Cliente:</strong> ${o.userName} (${o.userPhone || 'Sin teléfono'})</div>
  <div class="form-field"><strong>Tipo:</strong> ${o.orderType === 'delivery' ? '🛵 Delivery' : (o.orderType === 'dinein' ? `🍽️ En Local (Mesa ${o.dineInTable || '?'})` : '🏪 Pick-up')}</div>
  ${o.deliveryAddress ? `<div class="form-field"><strong>Dirección:</strong> ${o.deliveryAddress.address}</div>` : ''}
  <hr style="border-color:#333;margin:12px 0">
  <strong>Productos:</strong>
  ${(o.items||[]).map(i => `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #222">
    <span>${i.qty}x ${i.name}</span><span>$${(i.price*i.qty).toFixed(2)}</span></div>`).join('')}
  <div style="display:flex;justify-content:space-between;padding:10px 0;font-weight:800;font-size:16px">
    <span>Total</span><span>$${o.total.toFixed(2)}</span>
  </div>
  <hr style="border-color:#333;margin:12px 0">
  <div><strong>Pago:</strong> ${o.paymentMethod !== 'dine_in_salon' ? `${methodLabel(o.paymentMethod)} · ` : ''}${payStatusLabel(o.paymentStatus)}</div>
  ${o.paymentData?.reference ? `<div><strong>Referencia:</strong> ${o.paymentData.reference}</div>` : ''}
  ${o.paymentData?.bank ? `<div><strong>Banco:</strong> ${o.paymentData.bank}</div>` : ''}
  ${o.driverName ? `<div style="margin-top:4px;"><strong>Motorizado:</strong> ${o.driverName} 🛵</div>` : ''}
  <div class="modal-actions">
    ${o.paymentStatus === 'pending' ? `<button class="btn-admin primary" onclick="approvePayment('${o.id}');closeAdminModal()">✅ Aprobar Pago</button>` : ''}
    <button class="btn-admin secondary" onclick="closeAdminModal()">Cerrar</button>
  </div>`;
  modal.classList.add('open');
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
        <span class="menu-card-emoji">${p.emoji}</span>
        <div class="menu-card-info">
          <h4>${p.name}</h4>
          <div class="cat">${p.cat}</div>
          <div class="menu-card-price">$${p.price.toFixed(2)}</div>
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
  const qty = parseInt(prompt(`Cantidad a reponer para "${p.name}" (stock actual: ${p.stock}, vendidos hoy: ${p.soldToday||0}):`));
  if (!qty || isNaN(qty) || qty <= 0) return;
  DB.update('products', productId, { stock: p.stock + qty, available: true });
  DB.insert('inventory_logs', { productId, productName: p.name, quantity: qty, type: 'restock', notes: 'Restock manual desde admin' });
  renderMenuGrid();
  showAdminToast(`+${qty} unidades agregadas a ${p.name}`, 'success');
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
  adminConfirm(`¿Eliminar <strong>${p.name}</strong>? Esta acción no se puede deshacer.`, () => {
    DB.remove('products', productId);
    renderMenuGrid();
    showAdminToast('Producto eliminado', 'success');
  }, { icon: '🗑️', confirmLabel: 'Eliminar', confirmClass: 'danger' });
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
  adminConfirm('¿Eliminar este cupón? Esta acción no se puede deshacer.', () => {
    DB.remove('coupons', couponId);
    renderCouponsTable();
    showAdminToast('Cupón eliminado', 'success');
  }, { icon: '🏟️', confirmLabel: 'Eliminar', confirmClass: 'danger' });
}

// ══════════════════════════════════════════════════
//   FINANCE
// ══════════════════════════════════════════════════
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

  // By payment method
  const byMethod = allOrders.filter(o => o.status === 'delivered' && o.createdAt >= startMonth)
    .reduce((a, o) => { a[o.paymentMethod] = (a[o.paymentMethod]||0) + o.total; return a; }, {});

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
  <div class="finance-grid">
    <div class="finance-card">
      <h4>📈 Ingresos (Entregados)</h4>
      <div class="finance-value" style="color:var(--success)">$${revMonth.toFixed(2)}</div>
      <div class="finance-breakdown">
        <div class="fb-row"><span>Hoy</span><span>$${revDay.toFixed(2)}</span></div>
        <div class="fb-row"><span>Esta semana</span><span>$${revWeek.toFixed(2)}</span></div>
        <div class="fb-row"><span>Este mes</span><span>$${revMonth.toFixed(2)}</span></div>
      </div>
    </div>
    <div class="finance-card">
      <h4>📉 Gastos / Compras</h4>
      <div class="finance-value" style="color:var(--danger)">$${expMonth.toFixed(2)}</div>
      <div class="finance-breakdown">
        <div class="fb-row"><span>Hoy</span><span>$${expDay.toFixed(2)}</span></div>
        <div class="fb-row"><span>Esta semana</span><span>$${expWeek.toFixed(2)}</span></div>
        <div class="fb-row"><span>Este mes</span><span>$${expMonth.toFixed(2)}</span></div>
      </div>
    </div>
    <div class="finance-card">
      <h4>💰 Ganancia Neta (Mes)</h4>
      <div class="finance-value" style="color:${revMonth-expMonth >= 0 ? 'var(--success)' : 'var(--danger)'}">
        $${(revMonth - expMonth).toFixed(2)}
      </div>
      <div class="finance-breakdown">
        <div class="fb-row"><span>Ingresos</span><span>$${revMonth.toFixed(2)}</span></div>
        <div class="fb-row"><span>- Gastos</span><span>$${expMonth.toFixed(2)}</span></div>
        <div class="fb-row" style="font-weight:800"><span>= Ganancia</span><span>$${(revMonth-expMonth).toFixed(2)}</span></div>
      </div>
    </div>
    <div class="finance-card">
      <h4>💳 Ventas por Método (Mes)</h4>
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
      <table class="data-table">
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

    <!-- CUENTAS POR PAGAR (DEBEMOS A PROVEEDORES) -->
    <div class="data-table-wrap">
      <div class="table-header">
        <div>
          <span class="table-title">📌 Proveedores que les Debo</span>
          <div style="font-size:12px; color:var(--danger); font-weight:700;">Total por pagar: $${totalPayable.toFixed(2)}</div>
        </div>
        <button class="btn-admin primary" style="padding:4px 8px; font-size:11px;" onclick="openAddExpense()">+ Registrar Deuda</button>
      </div>
      <table class="data-table">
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
          <div style="display:flex; align-items:center; justify-content:space-between; padding:8px 12px; background:rgba(255,255,255,0.04); border-left:3px solid var(--primary,#FF416C); border-radius:0 6px 6px 0; margin-bottom:6px;">
            <span style="font-size:13px; font-weight:700; color:#e0e0e0;">📅 ${capitalLabel}</span>
            <span style="font-size:12px; font-weight:700; color:var(--danger,#FF416C);">Total: $${group.total.toFixed(2)}</span>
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
        { label: 'Gastos',   data: expenses, borderColor: '#FF416C', backgroundColor: 'rgba(255,65,108,.1)',  borderWidth: 2, tension: 0.4, fill: true },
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
  const delta = parseInt(prompt(`Ajustar puntos de ${userName} (actual: ${currentPts})\nIngresa valor positivo para sumar, negativo para restar:`));
  if (isNaN(delta)) return;
  const u = DB.byId('users', userId);
  DB.update('users', userId, { points: Math.max(0, (u.points||0) + delta) });
  DB.insert('loyalty', { userId, type: delta > 0 ? 'earn' : 'spend', icon: '⚙️', desc: 'Ajuste manual admin', pts: delta, date: new Date().toLocaleDateString('es-VE') });
  renderUsersTable();
  showAdminToast(`Puntos actualizados`, 'success');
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
  el.innerHTML = `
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
      <td><span class="badge badge-approved" style="background:#FFB347; color:#111; font-weight:700; border:none; padding:3px 8px;">★ ${r.stars}</span></td>
      <td><div style="max-width:350px; font-size:12px; color:#ccc; word-wrap:break-word; white-space:normal;">${r.comment || '<span style="color:#555">Sin comentarios</span>'}</div></td>
      <td><span class="date-badge">${new Date(r.createdAt).toLocaleString('es-VE')}</span></td>
    </tr>
  `).join('');
}

// ── HELPERS ───────────────────────────────────────
const methodLabel = m => ({ pago_movil: '📱 Pago Móvil', tarjeta: '💳 Tarjeta', efectivo: '💵 Efectivo', dine_in_salon: '' }[m] || m);
const payStatusLabel = s => ({ pending: '⏳ Pendiente', approved: '✅ Aprobado', rejected: '❌ Rechazado' }[s] || s);
const orderStatusLabel = s => ({ pending: '⏳ Pendiente', preparing: '🍳 Preparando', on_way: '🛵 En camino', delivered: '✅ Entregado', cancelled: '❌ Cancelado' }[s] || s);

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
try {
  const syncChannel = new BroadcastChannel('qb_sync');
  syncChannel.onmessage = (e) => {
    const col = e.data?.col;
    console.log('[Sync] Admin recibió cambio en:', col);
    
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
  };
} catch (err) {
  console.warn('[Sync] BroadcastChannel no soportado:', err);
}

// ── TABLES OVERVIEW SYSTEM ─────────────────────────
function renderKitchenGrid() {
  const el = $('kitchen-grid');
  const statsEl = $('kitchen-stats');
  if (!el) return;

  const totalTables = 9; // As configured in POS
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
      <div style="background:rgba(255, 65, 108, 0.08); border:1.5px solid #FF416C; border-radius:16px; padding:16px; display:flex; flex-direction:column; gap:12px; box-shadow:var(--shadow-sm);">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-weight:800; font-size:16px; color:#fff;">🪑 Mesa ${t}</span>
          <span style="font-size:11px; padding:3px 8px; border-radius:10px; font-weight:700; background:rgba(255, 65, 108, 0.2); color:#FF416C;">
            🔴 Ocupada
          </span>
        </div>
        
        <div style="font-size:12px; color:#aaa;">
          <strong>Pedido #${activeOrder.id}</strong> · Hace ${timeAgo(activeOrder.createdAt)}<br>
          👤 Cliente: ${activeOrder.userName || 'Invitado'} ${activeOrder.userPhone ? `(${activeOrder.userPhone})` : ''}
        </div>

        <hr style="border:0; border-top:1px solid var(--border); margin:0;">
        
        <div style="flex:1; display:flex; flex-direction:column; gap:6px;">
          ${(activeOrder.items || []).map(i => `
            <div style="font-size:13px; color:#fff;">
              <strong>${i.qty}x</strong> ${i.name}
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

// ── PRINT COMANDA TICKET (80mm Thermal Printer) ─────
function printReceipt(orderId) {
  const o = DB.byId('orders', orderId);
  if (!o) return;

  const w = window.open('', '_blank', 'width=350,height=600');
  if (!w) { showAdminToast('Pop-up bloqueado', 'error'); return; }

  const itemsHtml = (o.items || []).map(i => `
    <tr>
      <td style="padding:4px 0; font-size:12px;">${i.qty}x ${i.name}</td>
      <td style="text-align:right; font-size:12px;">$${(i.price*i.qty).toFixed(2)}</td>
    </tr>
    ${i.modifierText ? `<tr><td colspan="2" style="font-size:10px; color:#555; padding-left:10px; font-style:italic;">* ${i.modifierText}</td></tr>` : ''}
  `).join('');

  w.document.write(`
    <html>
    <head>
      <title>Ticket #${o.id}</title>
      <style>
        @media print { body { margin: 0; } }
        body { font-family: 'Courier New', monospace; width: 280px; padding: 10px; color: #000; background: #fff; }
        .center { text-align: center; }
        .separator { border-top: 1px dashed #000; margin: 8px 0; }
        .bold { font-weight: bold; }
        table { width: 100%; border-collapse: collapse; }
      </style>
    </head>
    <body onload="window.print(); window.close();">
      <div class="center">
        <h3 style="margin:4px 0;">⚡ QUICKBITE ⚡</h3>
        <span style="font-size:10px;">Ticket de Comanda</span>
      </div>
      <div class="separator"></div>
      <div style="font-size:11px;">
        <span class="bold">Pedido:</span> #${o.id}<br>
        <span class="bold">Fecha:</span> ${new Date(o.createdAt).toLocaleString('es-VE')}<br>
        <span class="bold">Tipo:</span> ${o.orderType === 'delivery' ? 'DELIVERY' : (o.orderType === 'dinein' ? `EN LOCAL (MESA ${o.dineInTable || '?'})` : 'PICK-UP')}<br>
        <span class="bold">Cliente:</span> ${o.userName}<br>
        <span class="bold">Tlf:</span> ${o.userPhone || '-'}<br>
        ${o.deliveryAddress ? '<span class="bold">Dirección:</span> ' + o.deliveryAddress.address + '<br>' : ''}
      </div>
      <div class="separator"></div>
      <table>
        ${itemsHtml}
      </table>
      <div class="separator"></div>
      <div style="font-size:12px; text-align:right;">
        Subtotal: $${o.subtotal.toFixed(2)}<br>
        ${o.deliveryFee > 0 ? `Delivery: $${o.deliveryFee.toFixed(2)}<br>` : ''}
        ${o.discount > 0 ? `Descuento: -$${o.discount.toFixed(2)}<br>` : ''}
        <span class="bold">Total: $${o.total.toFixed(2)}</span>
      </div>
      <div class="separator"></div>
      <div class="center" style="font-size:10px;">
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
    { bg:'linear-gradient(135deg,#FF416C,#FF4B2B)', emoji:'🍔', title:'¡Promo del Día!', sub:'Classic Burger + Papas por solo $5.99', code:'PROMO599' },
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
          <input id="custom-brandName" value="${s.brandName || 'QuickBite'}" />
        </div>
        <div class="form-field">
          <label>Emoji del Logo</label>
          <input id="custom-brandLogo" value="${s.brandLogo || '⚡'}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-field">
          <label>Color Principal (Hex)</label>
          <input id="custom-brandPrimary" type="color" value="${s.brandPrimaryColor || '#FF416C'}" style="height:40px; padding:0; cursor:pointer;" />
        </div>
        <div class="form-field">
          <label>Color Secundario (Hex)</label>
          <input id="custom-brandSecondary" type="color" value="${s.brandSecondaryColor || '#FF4B2B'}" style="height:40px; padding:0; cursor:pointer;" />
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
            <option value="linear-gradient(135deg,#FF416C,#FF4B2B)">Rojo/Naranja Flama 🔥</option>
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
    { bg:'linear-gradient(135deg,#FF416C,#FF4B2B)', emoji:'🍔', title:'¡Promo del Día!', sub:'Classic Burger + Papas por solo $5.99', code:'PROMO599' },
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
    { bg:'linear-gradient(135deg,#FF416C,#FF4B2B)', emoji:'🍔', title:'¡Promo del Día!', sub:'Classic Burger + Papas por solo $5.99', code:'PROMO599' },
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
  orderType: 'dinein', // dinein, pickup, delivery
  dineInTable: '1',
  paymentMethod: 'efectivo', // efectivo, pago_movil, transferencia
  paymentStatus: 'approved' // approved, pending
};

function renderPOS() {
  const el = $('pos-content');
  if (!el) return;

  const products = DB.all('products').filter(p => p.available !== false);
  const categories = [...new Set(products.map(p => p.cat))];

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
        <span style="background:var(--primary); color:#fff; font-size:12px; font-weight:700; padding:2px 6px; border-radius:6px;">$${p.price.toFixed(2)}</span>
      </div>
      <div>
        <strong style="color:#fff; font-size:13px; display:block;">${p.name}</strong>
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
          <div style="font-size:10px; color:#FFB347; font-style:italic; padding-left:24px;">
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
                <option value="dinein" ${POS_STATE.orderType === 'dinein' ? 'selected' : ''}>🍽️ En el Local</option>
                <option value="pickup" ${POS_STATE.orderType === 'pickup' ? 'selected' : ''}>🏪 Para Llevar (Pick-up)</option>
                <option value="delivery" ${POS_STATE.orderType === 'delivery' ? 'selected' : ''}>🛵 Delivery</option>
              </select>
            </div>
            ${POS_STATE.orderType === 'dinein' ? `
            <div class="form-field">
              <label style="font-size:10px;">Mesa</label>
              <select id="pos-dinein-table" onchange="POS_STATE.dineInTable=this.value" style="background:#0f172a; border:1px solid #334155; border-radius:8px; padding:8px; color:#fff; width:100%;">
                ${Array.from({length: 9}, (_, i) => i + 1).map(t => `<option value="${t}" ${POS_STATE.dineInTable == t ? 'selected' : ''}>Mesa ${t}</option>`).join('')}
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
              <span>Total a Cobrar:</span><span>$${total.toFixed(2)}</span>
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
      if (el) { el.style.borderColor = 'var(--primary)'; el.style.background = 'rgba(255, 65, 108, 0.05)'; }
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
    if (el) { el.style.borderColor = 'var(--primary)'; el.style.background = 'rgba(255, 65, 108, 0.05)'; }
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

  const existing = POS_STATE.items.find(item =>
    item.productId === POS_ACTIVE_PRODUCT.id &&
    JSON.stringify(item.modLabels) === JSON.stringify(modLabels) &&
    item.notes === (POS_ACTIVE_NOTES || '')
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
      notes: POS_ACTIVE_NOTES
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
  const subtotal = POS_STATE.items.reduce((a, i) => a + i.price * i.qty, 0);
  const deliveryFee = POS_STATE.orderType === 'delivery' ? (POS_STATE.customDeliveryFee !== undefined ? POS_STATE.customDeliveryFee : 2.50) : 0;
  const total = subtotal + deliveryFee;

  // Insert order
  DB.insert('orders', {
    id: orderId,
    userId: 'admin_pos',
    userName: POS_STATE.customerName,
    userPhone: POS_STATE.customerPhone,
    userDni: POS_STATE.customerDni || '',
    items: POS_STATE.items.map(i => ({
      productId: i.productId, 
      name: i.name, 
      emoji: i.emoji,
      qty: i.qty, 
      price: i.price, 
      subtotal: i.price * i.qty,
      modifierText: i.modLabels && i.modLabels.length > 0 ? i.modLabels.join(', ') : '',
      notes: i.notes || '',
      addedBy: 'Admin POS'
    })),
    subtotal,
    deliveryFee,
    discount: 0,
    total,
    orderType: POS_STATE.orderType,
    deliveryAddress: POS_STATE.orderType === 'delivery' ? { address: 'Entrega POS Admin', lat: 10.2227, lng: -71.3082 } : null,
    dineInTable: POS_STATE.orderType === 'dinein' ? parseInt(POS_STATE.dineInTable) : null,
    paymentMethod: POS_STATE.paymentMethod,
    paymentStatus: POS_STATE.paymentStatus,
    status: 'pending',
    createdAt: Date.now()
  });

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
  POS_STATE.orderType = 'dinein';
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
    // Clear local DB orders
    DB.remove('orders');
    
    // Clear occupied tables in active window state
    if (typeof W !== 'undefined') {
      W.activeTables = new Set();
    }

    // Clear Firestore
    if (typeof FirestoreSync !== 'undefined' && FirestoreSync.isReady()) {
      try {
        const snap = await firebase.firestore().collection(`tenants/${window.ACTIVE_TENANT || 'demo'}/orders`).get();
        const batch = firebase.firestore().batch();
        snap.docs.forEach(doc => {
          batch.delete(doc.ref);
        });
        await batch.commit();
        showAdminToast('✅ Pedidos eliminados de la nube', 'success');
      } catch (e) {
        console.error('Error clearing Firestore orders:', e);
        showAdminToast('⚠️ Error al limpiar Firestore', 'error');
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
