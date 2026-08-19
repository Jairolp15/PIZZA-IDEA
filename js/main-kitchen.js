import './firebase-config.js';
import { initFirebase } from './firebase-init.js';
import './db.js';
import './auth.js';
import './payments.js';
import './data.js';
import './inventory.js';
import './firestore-sync.js';
import './bcv.js';
import './kitchen.js';

async function bootstrap() {
  await initFirebase();

  if (typeof initDB === 'function') {
    await initDB();
  }

  if (window.InventoryEngine) {
    try { InventoryEngine.seed(); } catch (e) { console.warn('[Inventory] Error al sembrar datos:', e); }
  }

  // kitchen.js exports renderKitchen() - call it after DB is ready
  if (typeof renderKitchen === 'function') {
    renderKitchen();
  }

  if (window.FirestoreSync) {
    await window.FirestoreSync.init();
    if (window.DB && typeof window.DB.retryPendingDeletes === 'function') window.DB.retryPendingDeletes();
    await window.FirestoreSync.initCache(['orders', 'products', 'users']);

    window.FirestoreSync.listenOrders?.(() => {
      if (typeof renderKitchen === 'function') renderKitchen();
    });

    window.addEventListener('online', () => {
      if (window.DB && typeof window.DB.retryPendingDeletes === 'function') window.DB.retryPendingDeletes();
    });
    setInterval(() => {
      if (window.DB && typeof window.DB.retryPendingDeletes === 'function') window.DB.retryPendingDeletes();
    }, 3 * 60 * 1000);
  }

  console.log('[Kitchen] Pantalla de cocina iniciada con Vite & Firebase v10.');
}

bootstrap();
