// ═══════════════════════════════════════════════════
//   QuickBite – Database Engine v2.0
//   localStorage-based ORM for offline-first PWA
// ═══════════════════════════════════════════════════
'use strict';

const DB = (() => {
  const tenant = window.ACTIVE_TENANT || 'demo';
  const P = `qb_${tenant}_`;

  // ── UTILS ─────────────────────────────────────
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const ts = () => Date.now();

  // ── LOCALSTORAGE-BACKED CACHE ───
  let _memoryCache = {};

  const _read = (col) => {
    if (!_memoryCache[col]) {
      try {
        const stored = localStorage.getItem(P + col);
        if (stored) {
          _memoryCache[col] = JSON.parse(stored);
        } else {
          _memoryCache[col] = col === 'settings' ? {} : [];
        }
      } catch (e) {
        _memoryCache[col] = col === 'settings' ? {} : [];
      }
    }
    return _memoryCache[col];
  };

  const _write = (col, data) => {
    _memoryCache[col] = data;
    try {
      localStorage.setItem(P + col, JSON.stringify(data));
    } catch (e) {
      console.warn('[DB] Error writing to localStorage:', e);
    }
    try {
      const ch = new BroadcastChannel('qb_sync');
      ch.postMessage({ col, ts: ts() });
      ch.close();
    } catch {}
    window.dispatchEvent(new CustomEvent('qb_sync', { detail: { col, ts: ts() } }));
  };

  // ── TOMBSTONES ─────────────────────────────────
  // Evita que un pedido/documento borrado "reaparezca" si el borrado
  // remoto en Firestore falla o llega tarde (offline, permisos, etc.)
  //
  // Antes el tombstone expiraba a las 24h pase lo que pase. Si el borrado
  // remoto seguía fallando después de eso (p. ej. no hay firestore.rules
  // que permitan "delete"), el documento volvía a aparecer una y otra vez
  // sin importar cuántas veces se intentara borrar. Ahora el tombstone NO
  // expira solo — se limpia únicamente cuando Firestore confirma el
  // borrado (_clearTombstone se llama desde remove()/retryPendingDeletes()
  // solo si la respuesta fue exitosa). Así, borrado localmente es
  // definitivo en este dispositivo aunque la nube nunca lo confirme.
  const TOMBSTONE_KEY = P + 'tombstones';

  const _readTombstones = () => {
    try {
      const raw = localStorage.getItem(TOMBSTONE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  };
  const _writeTombstones = (t) => {
    try { localStorage.setItem(TOMBSTONE_KEY, JSON.stringify(t)); } catch {}
  };
  const _markDeleted = (col, id) => {
    const t = _readTombstones();
    if (!t[col]) t[col] = {};
    t[col][id] = Date.now();
    _writeTombstones(t);
  };
  const _clearTombstone = (col, id) => {
    const t = _readTombstones();
    if (t[col] && t[col][id]) { delete t[col][id]; _writeTombstones(t); }
  };
  const isDeleted = (col, id) => {
    const t = _readTombstones();
    return !!(t[col] && t[col][id]);
  };
  // Reintenta el borrado remoto de cualquier documento que quedó pendiente
  // (por ejemplo, se borró sin conexión). Se debe llamar cuando Firestore
  // esté listo.
  const retryPendingDeletes = () => {
    if (!(window.FirestoreSync && FirestoreSync.isReady())) return;
    const t = _readTombstones();
    Object.keys(t).forEach(col => {
      Object.keys(t[col] || {}).forEach(id => {
        FirestoreSync.deleteDoc(col, id)
          .then(ok => { if (ok) _clearTombstone(col, id); })
          .catch(() => {});
      });
    });
  };

  const _setMemory = (col, data) => {
    // Red de seguridad: pase lo que pase con el filtrado en el llamador
    // (FirestoreSync), un documento marcado como borrado localmente jamás
    // debe volver a entrar en memoria/localStorage.
    const cleaned = Array.isArray(data) ? data.filter(r => !isDeleted(col, r.id)) : data;
    _memoryCache[col] = cleaned;
    try {
      localStorage.setItem(P + col, JSON.stringify(cleaned));
    } catch (e) {}
    try {
      const ch = new BroadcastChannel('qb_sync');
      ch.postMessage({ col, ts: ts() });
      ch.close();
    } catch {}
    window.dispatchEvent(new CustomEvent('qb_sync', { detail: { col, ts: ts() } }));
  };

  // ── COLLECTION CRUD ───────────────────────────
  const all = (col) => _read(col);

  const find = (col, predOrObj) => {
    const rows = _read(col);
    if (!predOrObj) return rows;
    if (typeof predOrObj === 'function') return rows.filter(predOrObj);
    return rows.filter(r => Object.keys(predOrObj).every(k => r[k] === predOrObj[k]));
  };

  const findOne = (col, predOrObj) => find(col, predOrObj)[0] || null;
  const byId = (col, id) => _read(col).find(r => r.id === id) || null;

  const insert = (col, data, syncToFirestore = true) => {
    const rows = _read(col);
    if (data.id) {
      const existing = rows.findIndex(r => r.id === data.id);
      if (existing >= 0) {
        rows[existing] = { ...rows[existing], ...data, updatedAt: ts() };
        _write(col, rows);
        if (syncToFirestore && window.FirestoreSync && FirestoreSync.isReady()) FirestoreSync.updateDoc(col, data.id, rows[existing]);
        return rows[existing];
      }
    }
    const row = { id: uid(), createdAt: ts(), ...data };
    rows.push(row);
    _write(col, rows);
    if (syncToFirestore && window.FirestoreSync && FirestoreSync.isReady()) FirestoreSync.saveDoc(col, row);
    if (col === 'orders' && window.InventoryEngine && row.status !== 'cancelled') {
      try { InventoryEngine.consumeForOrder(row); } catch (e) { console.warn('[Inventory] Error al descontar stock:', e); }
    }
    return row;
  };

  const update = (col, id, data, syncToFirestore = true) => {
    const rows = _read(col);
    const i = rows.findIndex(r => r.id === id);
    if (i < 0) return null;
    const oldStatus = rows[i].status;
    
    let stampedData = { ...data };
    if (col === 'orders' && data.status && data.status !== oldStatus) {
      if (data.status === 'preparing') stampedData.preparingAt = ts();
      else if (data.status === 'on_way') stampedData.dispatchedAt = ts();
      else if (data.status === 'delivered') stampedData.deliveredAt = ts();
    }

    rows[i] = { ...rows[i], ...stampedData, updatedAt: ts() };
    _write(col, rows);
    if (syncToFirestore && window.FirestoreSync && FirestoreSync.isReady()) FirestoreSync.updateDoc(col, id, stampedData);

    if (col === 'orders' && oldStatus !== 'delivered' && rows[i].status === 'delivered') {
      setTimeout(() => {
        if (typeof checkReferralReward === 'function') {
          checkReferralReward(id);
        }
      }, 100);
    }
    if (col === 'orders' && window.InventoryEngine && oldStatus !== 'cancelled' && rows[i].status === 'cancelled') {
      try { InventoryEngine.restockForOrder(rows[i]); } catch (e) { console.warn('[Inventory] Error al reponer stock:', e); }
    }
    return rows[i];
  };

  const upsert = (col, matchFn, data, syncToFirestore = true) => {
    const rows = _read(col);
    const i = typeof matchFn === 'function'
      ? rows.findIndex(matchFn)
      : rows.findIndex(r => Object.keys(matchFn).every(k => r[k] === matchFn[k]));
    if (i < 0) return insert(col, data, syncToFirestore);
    
    rows[i] = { ...rows[i], ...data, updatedAt: ts() };
    _write(col, rows);
    if (syncToFirestore && window.FirestoreSync && FirestoreSync.isReady()) FirestoreSync.updateDoc(col, rows[i].id, data);
    return rows[i];
  };

  const remove = (col, id, syncToFirestore = true) => {
    // Marca el documento como borrado ANTES de escribir, así si el
    // listener de Firestore dispara mientras el delete remoto está en
    // vuelo, el doc se sigue filtrando y no "reaparece" en pantalla.
    _markDeleted(col, id);
    _write(col, _read(col).filter(r => r.id !== id));
    if (syncToFirestore && window.FirestoreSync && FirestoreSync.isReady()) {
      FirestoreSync.deleteDoc(col, id)
        .then(ok => {
          if (ok) {
            _clearTombstone(col, id);
          } else {
            console.warn(`[DB] Borrado remoto no confirmado para ${col}/${id}; se reintentará.`);
          }
        })
        .catch(() => {
          console.warn(`[DB] Error borrando ${col}/${id} en Firestore; se reintentará.`);
        });
    }
    return true;
  };

  const replace = (col, id, data, syncToFirestore = true) => {
    const rows = _read(col);
    const i = rows.findIndex(r => r.id === id);
    if (i < 0) return null;
    rows[i] = { id, createdAt: rows[i].createdAt, ...data, updatedAt: ts() };
    _write(col, rows);
    if (syncToFirestore && window.FirestoreSync && FirestoreSync.isReady()) FirestoreSync.saveDoc(col, rows[i]);
    return rows[i];
  };

  // ── AGGREGATES ────────────────────────────────
  const count = (col, predOrObj) => find(col, predOrObj).length;

  const sum = (col, field, predOrObj) =>
    find(col, predOrObj).reduce((a, r) => a + (Number(r[field]) || 0), 0);

  const sortBy = (col, field, dir = 'asc') => {
    const rows = _read(col);
    return rows.sort((a, b) => dir === 'asc'
      ? (a[field] || 0) - (b[field] || 0)
      : (b[field] || 0) - (a[field] || 0));
  };

  // ── DATE HELPERS ──────────────────────────────
  const startOfDay = (d = new Date()) => {
    const x = new Date(d); x.setHours(0,0,0,0); return x.getTime();
  };
  const startOfWeek = () => {
    const d = new Date(); d.setDate(d.getDate() - d.getDay()); d.setHours(0,0,0,0); return d.getTime();
  };
  const startOfMonth = () => {
    const d = new Date(); d.setDate(1); d.setHours(0,0,0,0); return d.getTime();
  };

  const findToday = (col, predOrObj) =>
    find(col, predOrObj).filter(r => r.createdAt >= startOfDay());

  // ── SETTINGS ─────────────────────────────────
  const setting = (key) => {
    const s = _read('settings') || {};
    return key !== undefined ? (s[key] !== undefined ? s[key] : null) : s;
  };

  const setSetting = (keyOrObj, val, syncToFirestore = true) => {
    const s = { ...(_read('settings') || {}) };
    if (typeof keyOrObj === 'object') Object.assign(s, keyOrObj);
    else s[keyOrObj] = val;
    _write('settings', s);
    if (syncToFirestore && window.FirestoreSync && FirestoreSync.isReady()) {
       FirestoreSync.saveSettings(s);
    }
  };

  // ── ORDER COUNTER ────────────────────────────
  const nextOrderId = () => {
    let n = setting('orderCounter');
    if (!n || typeof n !== 'number') n = 0;
    n += 1;
    setSetting('orderCounter', n);
    const padded = String(n).padStart(4, '0');
    return 'BCDS-' + padded;
  };

  // ── SEED FLAG ────────────────────────────────
  const isSeeded = () => localStorage.getItem(P + 'seeded') === 'true';
  const markSeeded = () => localStorage.setItem(P + 'seeded', 'true');

  const nuke = () => {
    _memoryCache = {};
    try {
      localStorage.removeItem(P + 'seeded');
      const collections = ['products', 'branches', 'settings', 'users', 'coupons', 'orders', 'expenses', 'inventory_logs'];
      collections.forEach(col => localStorage.removeItem(P + col));
    } catch (e) {}
  };

  return {
    uid, ts,
    _setMemory, // EXPOSED FOR FIRESTORE INITIAL SYNC
    all, find, findOne, byId, insert, update, upsert, remove, delete: remove, replace,
    count, sum, sortBy,
    startOfDay, startOfWeek, startOfMonth, findToday,
    setting, setSetting, nextOrderId,
    isSeeded, markSeeded, nuke,
    isDeleted, retryPendingDeletes,
  };
})();
window.DB = DB;