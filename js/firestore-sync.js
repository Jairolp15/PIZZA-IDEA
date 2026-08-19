// ═══════════════════════════════════════════════════
//   QuickBite – Firestore Sync Layer v2.0
//   Sincronización en tiempo real entre dispositivos
// ═══════════════════════════════════════════════════
'use strict';

import { collection, doc, setDoc, deleteDoc as firestoreDeleteDoc, onSnapshot } from 'firebase/firestore';

const FirestoreSync = (() => {
  let db = null;
  let _tenant = 'demo';
  let _listeners = [];
  let _initialized = false;

  const colRef = (name) => collection(db, `tenants/${_tenant}/${name}`);
  const docRef = (name, id) => doc(db, `tenants/${_tenant}/${name}`, id);

  // ── INIT ─────────────────────────────────────────
  async function init() {
    if (_initialized) return true;
    try {
      if (window.FirestoreDB) {
        db = window.FirestoreDB;
      } else {
        console.warn('[FirestoreSync] window.FirestoreDB no disponible.');
        return false;
      }

      _tenant = window.ACTIVE_TENANT || 'demo';
      _initialized = true;
      console.log('[FirestoreSync] ✅ Conectado a Firestore – tenant:', _tenant);
      return true;
    } catch (err) {
      console.error('[FirestoreSync] Error al inicializar:', err);
      return false;
    }
  }

  // ── GENERIC CRUD ─────────────────────────────────
  async function saveDoc(collectionName, docData) {
    if (!db) return null;
    try {
      await setDoc(docRef(collectionName, docData.id), {
        ...docData,
        _syncedAt: Date.now()
      }, { merge: true });
      return true;
    } catch (err) {
      console.error(`[FirestoreSync] Error guardando en ${collectionName}:`, err);
      return null;
    }
  }

  async function updateDoc(collectionName, docId, data) {
    if (!db) return null;
    try {
      await setDoc(docRef(collectionName, docId), {
        ...data,
        _syncedAt: Date.now()
      }, { merge: true });
      return true;
    } catch (err) {
      console.error(`[FirestoreSync] Error actualizando en ${collectionName}:`, err);
      return null;
    }
  }

  async function deleteDoc(collectionName, docId) {
    if (!db) return null;
    try {
      await firestoreDeleteDoc(docRef(collectionName, docId));
      return true;
    } catch (err) {
      console.error(`[FirestoreSync] Error eliminando en ${collectionName}:`, err);
      return null;
    }
  }

  function listenCollection(collectionName, callback, errorCallback) {
    if (!db) return () => {};
    const q = colRef(collectionName);
    const unsub = onSnapshot(q, snap => {
      const docs = snap.docs.map(d => d.data());
      callback(collectionName, docs);
    }, err => {
      console.error(`[FirestoreSync] Listener error en ${collectionName}:`, err);
      if (typeof errorCallback === 'function') errorCallback(err);
    });
    _listeners.push(unsub);
    return unsub;
  }

  function stopAll() {
    _listeners.forEach(u => u());
    _listeners = [];
  }

  // ── INIT CACHE (Waits for initial snapshots) ─────
  async function initCache(collectionsToSync) {
    if (!db) return;
    const promises = collectionsToSync.map(collectionName => {
      return new Promise((resolve) => {
        let isFirstLoad = true;
        listenCollection(collectionName, (cName, docs) => {
          const cleanDocs = docs.filter(d => {
            // Si este documento fue borrado localmente (p.ej. un pedido eliminado
            // desde el admin) pero todavía aparece en Firestore, lo ocultamos y
            // reintentamos el borrado remoto en vez de dejar que "reaparezca".
            if (window.DB && typeof window.DB.isDeleted === 'function' && window.DB.isDeleted(cName, d.id)) {
              deleteDoc(cName, d.id).catch(() => {});
              return false;
            }
            if (cName === 'products' && (!d.name || d.name === 'undefined' || d.price === undefined)) {
              console.warn('[Sync] Eliminando producto corrupto de Firestore:', d.id);
              deleteDoc(cName, d.id).catch(() => {});
              return false;
            }
            return true;
          });
          // If collection is empty in Firestore, automatically seed it from local DB first to prevent wiping user data
          if (cleanDocs.length === 0) {
            const localDocs = (window.DB && typeof window.DB.all === 'function') ? window.DB.all(cName) : [];
            if (localDocs && localDocs.length > 0) {
              console.log(`[Sync] Firestore vacío para "${cName}". Subiendo datos locales de localStorage...`);
              localDocs.forEach(d => saveDoc(cName, d));
            } else if (cName === 'products') {
              console.log('[Sync] Firestore vacío. Sembrando productos por defecto...');
              const seed = window.SEED_PRODUCTS;
              if (seed) {
                seed.forEach(p => saveDoc('products', p));
              }
            }
          }

          if (cName === 'users') {
            const hasAdmin = cleanDocs.some(u => u.role === 'admin' || (u.email && u.email.toLowerCase() === 'admin'));
            if (!hasAdmin) {
              const localAdmin = window.DB?.byId?.('users', 'admin-001') || window.DB?.findOne?.('users', u => u.role === 'admin' || (u.email && u.email.toLowerCase() === 'admin'));
              if (localAdmin) {
                cleanDocs.push(localAdmin);
              }
            }
          }
          // Send to DB memory directly
          if (window.DB && typeof window.DB._setMemory === 'function') {
             window.DB._setMemory(cName, cleanDocs);
          }
          if (isFirstLoad) {
            isFirstLoad = false;
            resolve();
          }
        }, (err) => {
          if (isFirstLoad) {
            isFirstLoad = false;
            resolve();
          }
        });
      });
    });
    await Promise.all(promises);
    console.log('[FirestoreSync] Caché inicial cargada para:', collectionsToSync);
  }

  function listenOrders(callback) {
    return listenCollection('orders', (col, docs) => {
      callback(docs);
    });
  }

  return {
    init,
    saveDoc,
    updateDoc,
    deleteDoc,
    listenCollection,
    listenOrders,
    initCache,
    stopAll,
    saveSettings: (settings) => saveDoc('settings', { id: 'general', ...settings }),
    saveOrder: (order) => saveDoc('orders', order),
    updateOrder: (orderId, data) => updateDoc('orders', orderId, data),
    isReady: () => _initialized && !!db,
  };
})();
window.FirestoreSync = FirestoreSync;