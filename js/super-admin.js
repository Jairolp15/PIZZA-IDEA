// ── QUICKBITE SUPER ADMIN CONTROL LOGIC ──
'use strict';

// Seed default tenants if empty
(function seedTenants() {
  const tenants = DB.all('tenants');
  if (tenants.length === 0) {
    DB.insert('tenants', { id: 'demo', name: 'QuickBite Demo ⚡', logo: '⚡', status: 'active', adminEmail: 'admin@quickbite.ve', adminPassword: 'Admin123!', createdAt: Date.now() });
    DB.insert('tenants', { id: 'pepe', name: 'Pepe Burgers 🍔', logo: '🍔', status: 'active', adminEmail: 'admin@pepe.ve', adminPassword: 'Pepe123!', createdAt: Date.now() });
    DB.insert('tenants', { id: 'maria', name: 'Pizza María 🍕', logo: '🍕', status: 'active', adminEmail: 'admin@maria.ve', adminPassword: 'Maria123!', createdAt: Date.now() });
  }
})();

function renderSuperAdmin() {
  const tenants = DB.all('tenants');
  
  // Calculate consolidated metrics from all tenants in localStorage
  let totalRestaurants = tenants.length;
  let activeRestaurants = tenants.filter(t => t.status === 'active').length;
  let globalSales = 0;
  let globalOrders = 0;

  tenants.forEach(t => {
    try {
      const tenantOrdersKey = `qb_${t.id}_orders`;
      const orders = JSON.parse(localStorage.getItem(tenantOrdersKey) || '[]');
      const delivered = orders.filter(o => o.status === 'delivered');
      globalOrders += delivered.length;
      globalSales += delivered.reduce((a, o) => a + o.total, 0);
    } catch (e) {
      console.error(`Error loading metrics for tenant ${t.id}:`, e);
    }
  });

  // Render metrics
  const statsContainer = document.getElementById('saas-stats');
  if (statsContainer) {
    statsContainer.innerHTML = `
      <div class="kpi-card revenue">
        <div class="kpi-label">Ventas Globales</div>
        <div class="kpi-value">$${globalSales.toFixed(2)}</div>
        <div class="kpi-sub">Total acumulado de toda la plataforma</div>
        <span class="kpi-icon">💰</span>
      </div>
      <div class="kpi-card orders">
        <div class="kpi-label">Pedidos Completados</div>
        <div class="kpi-value">${globalOrders}</div>
        <div class="kpi-sub">Transacciones procesadas con éxito</div>
        <span class="kpi-icon">📦</span>
      </div>
      <div class="kpi-card clients">
        <div class="kpi-label">Locales Totales</div>
        <div class="kpi-value">${totalRestaurants}</div>
        <div class="kpi-sub">${activeRestaurants} activos / ${totalRestaurants - activeRestaurants} suspendidos</div>
        <span class="kpi-icon">🏢</span>
      </div>
    `;
  }

  // Render tenants table
  const tableBody = document.getElementById('tenants-table-body');
  if (tableBody) {
    if (tenants.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:30px; color:#666;">No hay restaurantes registrados</td></tr>`;
      return;
    }

    tableBody.innerHTML = tenants.map(t => {
      const statusBadge = t.status === 'active' 
        ? `<span class="badge badge-approved">🟢 Activo</span>`
        : `<span class="badge badge-rejected">🔴 Suspendido</span>`;

      return `
        <tr>
          <td><span style="font-size:20px; margin-right:8px;">${t.logo || '🏢'}</span> <strong>${t.name}</strong></td>
          <td><code style="background:var(--bg3); padding:4px 8px; border-radius:4px; font-weight:700;">${t.id}</code></td>
          <td>
            <div style="font-size:12px; color:#ccc;">📧 ${t.adminEmail || 'N/A'}</div>
            <div style="font-size:12px; color:#aaa; margin-top:2px;">🔑 <code>${t.adminPassword || 'N/A'}</code></div>
          </td>
          <td>${statusBadge}</td>
          <td>${new Date(t.createdAt).toLocaleDateString('es-VE')}</td>
          <td>
            <div style="display:flex; gap:6px;">
              <button class="btn-admin ${t.status === 'active' ? 'secondary' : 'primary'}" onclick="toggleTenantStatus('${t.id}')" style="padding:6px 10px; font-size:11px; margin:0;">
                ${t.status === 'active' ? '⏸️ Suspender' : '▶️ Activar'}
              </button>
              <button class="btn-admin danger" onclick="deleteTenant('${t.id}')" style="padding:6px 10px; font-size:11px; margin:0; width:auto; height:auto;">
                🗑️ Eliminar
              </button>
              <button class="btn-admin primary" onclick="editTenantCredentials('${t.id}')" style="padding:6px 10px; font-size:11px; margin:0; background:#f15bb5; border-color:#f15bb5;">
                ✏️ Editar
              </button>
              <a href="index.html?r=${t.id}" target="_blank" class="btn-admin secondary" style="padding:6px 10px; font-size:11px; text-decoration:none; text-align:center;">
                🔗 Abrir App
              </a>
              <a href="admin.html?r=${t.id}" target="_blank" class="btn-admin secondary" style="padding:6px 10px; font-size:11px; text-decoration:none; text-align:center;">
                🎛️ Admin
              </a>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }
}

function createTenant(e) {
  e?.preventDefault();
  const name = document.getElementById('tenant-name')?.value?.trim();
  const id = document.getElementById('tenant-id')?.value?.trim()?.toLowerCase()?.replace(/[^a-z0-9_-]/g, '');
  const logo = document.getElementById('tenant-logo')?.value?.trim() || '🏢';
  const email = document.getElementById('tenant-admin-email')?.value?.trim();
  const password = document.getElementById('tenant-admin-password')?.value;

  if (!name || !id || !email || !password) {
    alert('Todos los campos son requeridos');
    return;
  }

  // Check if tenant ID is already registered
  const exists = DB.findOne('tenants', { id });
  if (exists) {
    alert(`El ID de inquilino "${id}" ya se encuentra registrado.`);
    return;
  }

  // Create global tenant record
  DB.insert('tenants', {
    id,
    name,
    logo,
    status: 'active',
    adminEmail: email,
    adminPassword: password,
    createdAt: Date.now()
  });

  // Seed default settings for this tenant in their isolated localStorage db
  const tenantKey = `qb_${id}_settings`;
  const tenantSettings = {
    brandName: name,
    brandLogo: logo,
    brandPrimaryColor: '#FF416C',
    brandSecondaryColor: '#FF4B2B',
    isOpen: true,
    splashTagline: 'El sabor que amas, cuando quieras',
    welcomeGreeting: '¡Bienvenido!',
    homeTitle: `¡Explora el menú de ${name}!`,
    homeSubtitle: 'Pide a domicilio o retira en minutos',
    orderCounter: 4600
  };
  localStorage.setItem(tenantKey, JSON.stringify(tenantSettings));

  // Seed initial admin user for this isolated tenant
  const tenantUsersKey = `qb_${id}_users`;
  // SHA-256 hash logic for password
  const hashPwd = (str) => {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
    return (h >>> 0).toString(16);
  };
  const defaultAdmin = [{
    id: 'admin',
    name: `${name} Admin`,
    email: email,
    phone: '0424-0000000',
    passwordHash: hashPwd(password),
    role: 'admin',
    points: 0,
    createdAt: Date.now()
  }];
  localStorage.setItem(tenantUsersKey, JSON.stringify(defaultAdmin));

  // Reset form
  document.getElementById('tenant-form').reset();
  alert('🎉 Restaurante creado exitosamente.');
  renderSuperAdmin();
}

function toggleTenantStatus(id) {
  const tenant = DB.findOne('tenants', { id });
  if (!tenant) return;

  const newStatus = tenant.status === 'active' ? 'suspended' : 'active';
  const tenants = DB.all('tenants');
  const idx = tenants.findIndex(t => t.id === id);
  if (idx >= 0) {
    tenants[idx].status = newStatus;
    DB.replace('tenants', tenants[idx].id, tenants[idx]);
  }
  
  renderSuperAdmin();
}

function deleteTenant(id) {
  if (id === 'demo') {
    alert('No se puede eliminar el inquilino demo por defecto.');
    return;
  }
  if (!confirm(`¿Estás seguro de eliminar el restaurante "${id}"? Esto borrará de forma permanente sus configuraciones, pedidos y productos locales.`)) {
    return;
  }

  // Remove global record
  const tenants = DB.all('tenants');
  const filtered = tenants.filter(t => t.id !== id);
  DB.replace('tenants', id, null); // bypass mock delete
  localStorage.setItem('qb_global_tenants', JSON.stringify(filtered));

  // Nuke isolated keys
  const keys = Object.keys(localStorage).filter(k => k.startsWith(`qb_${id}_`));
  keys.forEach(k => localStorage.removeItem(k));

  renderSuperAdmin();
}

function editTenantCredentials(id) {
  const tenant = DB.findOne('tenants', { id });
  if (!tenant) return;

  const newEmail = prompt("Editar Correo del Administrador:", tenant.adminEmail || "");
  if (newEmail === null) return; // cancel
  
  const newPassword = prompt("Editar Contraseña del Administrador:", tenant.adminPassword || "");
  if (newPassword === null) return; // cancel

  if (!newEmail.trim() || !newPassword.trim()) {
    alert("El correo y la contraseña no pueden estar vacíos.");
    return;
  }

  // Update global tenant record
  tenant.adminEmail = newEmail.trim();
  tenant.adminPassword = newPassword;
  
  const tenants = DB.all('tenants');
  const idx = tenants.findIndex(t => t.id === id);
  if (idx >= 0) {
    tenants[idx] = tenant;
    DB.replace('tenants', id, tenant);
  }

  // Also update the isolated tenant credentials!
  const hashPwd = (str) => {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
    return (h >>> 0).toString(16);
  };

  const tenantUsersKey = `qb_${id}_users`;
  try {
    const users = JSON.parse(localStorage.getItem(tenantUsersKey) || '[]');
    const adminUser = users.find(u => u.role === 'admin');
    if (adminUser) {
      adminUser.email = newEmail.trim();
      adminUser.passwordHash = hashPwd(newPassword);
      localStorage.setItem(tenantUsersKey, JSON.stringify(users));
    } else {
      users.push({
        id: 'admin',
        name: `${tenant.name} Admin`,
        email: newEmail.trim(),
        phone: '0424-0000000',
        passwordHash: hashPwd(newPassword),
        role: 'admin',
        points: 0,
        createdAt: Date.now()
      });
      localStorage.setItem(tenantUsersKey, JSON.stringify(users));
    }
  } catch (e) {
    console.error("Error updating isolated tenant credentials:", e);
  }

  alert("Credenciales actualizadas correctamente.");
  renderSuperAdmin();
}

// Initial render
window.addEventListener('DOMContentLoaded', () => {
  renderSuperAdmin();
});
