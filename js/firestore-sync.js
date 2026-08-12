// ═══════════════════════════════════════════════════
//   QuickBite – Firestore Sync Layer v1.0
//   Sincronización en tiempo real entre dispositivos
// ═══════════════════════════════════════════════════
'use strict';

const FirestoreSync = (() => {
  let db = null;
  let _tenant = 'demo';
  let _listeners = [];
  let _initialized = false;

  // ── INIT ─────────────────────────────────────────
  async function init() {
    if (_initialized) return true;
    try {
      const cfg = window.FirebaseConfig;
      if (!cfg || !cfg.apiKey || cfg.apiKey === '') {
        console.warn('[FirestoreSync] Sin credenciales Firebase. Modo local activado.');
        return false;
      }

      // Load Firebase SDKs dynamically
      if (!window.firebase) {
        await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
        await loadScript('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js');
      }

      if (!firebase.apps.length) {
        firebase.initializeApp(cfg);
      }

      db = firebase.firestore();
      _tenant = window.ACTIVE_TENANT || 'demo';
      _initialized = true;
      console.log('[FirestoreSync] ✅ Conectado a Firestore – tenant:', _tenant);
      return true;
    } catch (err) {
      console.error('[FirestoreSync] Error al inicializar:', err);
      return false;
    }
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  // ── COLLECTION REF ────────────────────────────────
  const col = (name) => db.collection(`tenants/${_tenant}/${name}`);

  // ── ORDERS ───────────────────────────────────────
  async function saveOrder(order) {
    if (!db) return null;
    try {
      await col('orders').doc(order.id).set({
        ...order,
        _syncedAt: Date.now(),
        _source: 'waiter',
      });
      console.log('[FirestoreSync] Pedido guardado:', order.id);
      return order;
    } catch (err) {
      console.error('[FirestoreSync] Error guardando pedido:', err);
      return null;
    }
  }

  async function updateOrder(orderId, data) {
    if (!db) return null;
    try {
      await col('orders').doc(orderId).update({
        ...data,
        _syncedAt: Date.now(),
      });
      return true;
    } catch (err) {
      console.error('[FirestoreSync] Error actualizando pedido:', err);
      return null;
    }
  }

  // ── PRODUCTS ─────────────────────────────────────
  async function saveProducts(products) {
    if (!db) return;
    try {
      const batch = db.batch();
      products.forEach(p => {
        batch.set(col('products').doc(p.id), p);
      });
      await batch.commit();
      console.log('[FirestoreSync] Productos sincronizados:', products.length);
    } catch (err) {
      console.error('[FirestoreSync] Error guardando productos:', err);
    }
  }

  async function getProducts() {
    if (!db) return null;
    try {
      const snap = await col('products').get();
      return snap.docs.map(d => d.data());
    } catch (err) {
      console.error('[FirestoreSync] Error cargando productos:', err);
      return null;
    }
  }

  // ── SETTINGS ─────────────────────────────────────
  async function saveSettings(settings) {
    if (!db) return;
    try {
      await db.collection('tenants').doc(_tenant).set({ settings }, { merge: true });
    } catch (err) {
      console.error('[FirestoreSync] Error guardando settings:', err);
    }
  }

  async function getSettings() {
    if (!db) return null;
    try {
      const doc = await db.collection('tenants').doc(_tenant).get();
      return doc.exists ? (doc.data().settings || null) : null;
    } catch (err) {
      return null;
    }
  }

  // ── REAL-TIME LISTENERS ───────────────────────────
  function listenOrders(callback, filter = {}) {
    if (!db) return () => {};
    let query = col('orders').orderBy('createdAt', 'desc').limit(100);

    if (filter.statuses) {
      query = col('orders').where('status', 'in', filter.statuses)
                           .orderBy('createdAt', 'desc');
    }

    const unsub = query.onSnapshot(snap => {
      const orders = snap.docs.map(d => d.data());
      // Sync to localStorage – insert() now deduplicates by id automatically
      orders.forEach(o => {
        const existing = DB.byId('orders', o.id);
        if (!existing) {
          DB.insert('orders', o);
        } else if ((o._syncedAt || 0) > (existing._syncedAt || 0)) {
          DB.update('orders', o.id, o);
        }
        // If o._syncedAt is not newer, keep local version (local changes win)
      });
      callback(orders);
    }, err => {
      console.error('[FirestoreSync] Listener error:', err);
    });

    _listeners.push(unsub);
    return unsub;
  }

  function listenProducts(callback) {
    if (!db) return () => {};
    const unsub = col('products').onSnapshot(snap => {
      const products = snap.docs.map(d => d.data());
      callback(products);
    });
    _listeners.push(unsub);
    return unsub;
  }

  function stopAll() {
    _listeners.forEach(u => u());
    _listeners = [];
  }

  // ── TABLES ───────────────────────────────────────
  async function getActiveTables() {
    if (!db) return [];
    try {
      const snap = await col('orders')
        .where('status', 'in', ['pending', 'preparing'])
        .where('orderType', '==', 'dine_in')
        .get();
      return snap.docs.map(d => d.data().tableNumber).filter(Boolean);
    } catch (err) {
      return [];
    }
  }

  async function deleteOrder(orderId) {
    if (!db) return null;
    try {
      await col('orders').doc(orderId).delete();
      return true;
    } catch (err) {
      console.error('[FirestoreSync] Error eliminando pedido:', err);
      return null;
    }
  }

  return {
    init,
    saveOrder,
    updateOrder,
    deleteOrder,
    saveProducts,
    getProducts,
    saveSettings,
    getSettings,
    listenOrders,
    listenProducts,
    getActiveTables,
    stopAll,
    isReady: () => _initialized && !!db,
  };
})();
