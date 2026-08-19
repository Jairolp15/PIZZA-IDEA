import './firebase-config.js';
import { initFirebase } from './firebase-init.js';
import './db.js';
import './auth.js';
import './payments.js';
import './data.js';
import './inventory.js';
import './firestore-sync.js';
import './bcv.js';
import './rawbt.js';
import './waiter.js';

async function bootstrap() {
  await initFirebase();

  // Sembrar catálogo de insumos, proveedores y recetas si aún no existe
  if (window.InventoryEngine) {
    try { InventoryEngine.seed(); } catch (e) { console.warn('[Inventory] Error al sembrar datos:', e); }
  }

  if (window.FirestoreSync) {
    await window.FirestoreSync.init();
    if (window.DB && typeof window.DB.retryPendingDeletes === 'function') window.DB.retryPendingDeletes();
    await window.FirestoreSync.initCache(['orders', 'products', 'users', 'expenses', 'coupons', 'tenants', 'inventory_logs']);

    // Igual que en Admin: reintentar borrados pendientes al recuperar
    // conexión y cada pocos minutos, no solo al cargar la página.
    window.addEventListener('online', () => {
      if (window.DB && typeof window.DB.retryPendingDeletes === 'function') window.DB.retryPendingDeletes();
    });
    setInterval(() => {
      if (window.DB && typeof window.DB.retryPendingDeletes === 'function') window.DB.retryPendingDeletes();
    }, 3 * 60 * 1000);
  }
  console.log('[Waiter] Aplicación iniciada con Vite & Firebase v10.');
}

bootstrap();
