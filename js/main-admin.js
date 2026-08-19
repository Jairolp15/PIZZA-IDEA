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
import './admin.js';

// Inicializar la aplicación una vez que Firebase esté listo
async function bootstrap() {
  await initFirebase();
  
  // Lanzar la UI del admin de forma inmediata usando la caché local
  if (typeof initAdmin === 'function') {
    initAdmin();
  }

  // Sembrar catálogo de insumos, proveedores y recetas si aún no existe
  if (window.InventoryEngine) {
    try { InventoryEngine.seed(); } catch (e) { console.warn('[Inventory] Error al sembrar datos:', e); }
  }
  
  if (window.FirestoreSync) {
    // Inicializar la conexión de FirestoreSync
    await window.FirestoreSync.init();
    // Reintentar cualquier borrado (p.ej. pedidos eliminados) que haya quedado pendiente
    if (window.DB && typeof window.DB.retryPendingDeletes === 'function') window.DB.retryPendingDeletes();
    // Cargar y sincronizar la caché de Firestore en segundo plano
    window.FirestoreSync.initCache(['orders', 'products', 'users', 'expenses', 'coupons', 'tenants', 'inventory_logs', 'insumos', 'inventory_stock']);

    // Reintentar borrados pendientes también al recuperar conexión y cada
    // pocos minutos mientras la pestaña sigue abierta, no solo al cargar la
    // página. Esto evita que un pedido borrado se quede "colgado" en
    // Firestore (y por lo tanto pueda reaparecer en otro dispositivo) si el
    // borrado remoto falló justo en el momento de eliminarlo.
    window.addEventListener('online', () => {
      if (window.DB && typeof window.DB.retryPendingDeletes === 'function') window.DB.retryPendingDeletes();
    });
    setInterval(() => {
      if (window.DB && typeof window.DB.retryPendingDeletes === 'function') window.DB.retryPendingDeletes();
    }, 3 * 60 * 1000);
  }

  console.log('[Admin] Aplicación iniciada con Vite & Firebase v10.');
}

bootstrap();
