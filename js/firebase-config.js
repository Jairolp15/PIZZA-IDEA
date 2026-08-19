// ── CONFIGURACIÓN DE FIREBASE – Pizza House Club ──
window.FirebaseConfig = {
  apiKey:            "AIzaSyA-3l51jS4ael_wl56hPShjcCFQ6D4nhmw",
  authDomain:        "quickbite-b8d95.firebaseapp.com",
  projectId:         "quickbite-b8d95",
  storageBucket:     "quickbite-b8d95.firebasestorage.app",
  messagingSenderId: "170895540918",
  appId:             "1:170895540918:web:0d7ddaca34dfbdea75f417"
};

// Determinar inquilino activo (Pizza House Club)
function getActiveTenant() {
  const params = new URLSearchParams(window.location.search);
  let tenant = params.get('r') || params.get('tenant') || localStorage.getItem('qb_active_tenant') || 'pizzahouseclub';
  if (tenant === 'demo' || tenant === 'granmuralla' || tenant === 'muralla') {
    tenant = 'pizzahouseclub';
  }
  tenant = tenant.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  localStorage.setItem('qb_active_tenant', tenant);
  return tenant;
}

window.ACTIVE_TENANT = getActiveTenant();
console.log(`[SaaS] Inquilino activo: ${window.ACTIVE_TENANT}`);
