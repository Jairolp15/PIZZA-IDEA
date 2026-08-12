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

  const _read = (col) => {
    const key = (col === 'tenants') ? 'qb_global_' + col : P + col;
    try { return JSON.parse(localStorage.getItem(key) || '[]'); }
    catch { return []; }
  };
  const _write = (col, data) => {
    const key = (col === 'tenants') ? 'qb_global_' + col : P + col;
    try {
      localStorage.setItem(key, JSON.stringify(data));
      try {
        const ch = new BroadcastChannel('qb_sync');
        ch.postMessage({ col, ts: ts() });
        ch.close();
      } catch {}
    } catch (e) { console.error('[DB] write error:', col, e); }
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

  const insert = (col, data) => {
    const rows = _read(col);
    // If the data already carries an explicit id, check for duplicates first
    if (data.id) {
      const existing = rows.findIndex(r => r.id === data.id);
      if (existing >= 0) {
        // Already exists – update in place instead of inserting a duplicate
        rows[existing] = { ...rows[existing], ...data, updatedAt: ts() };
        _write(col, rows);
        return rows[existing];
      }
    }
    const row = { id: uid(), createdAt: ts(), ...data };
    rows.push(row);
    _write(col, rows);
    return row;
  };

  const update = (col, id, data) => {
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

    if (col === 'orders' && oldStatus !== 'delivered' && rows[i].status === 'delivered') {
      setTimeout(() => {
        if (typeof checkReferralReward === 'function') {
          checkReferralReward(id);
        }
      }, 100);
    }
    return rows[i];
  };

  const upsert = (col, matchFn, data) => {
    const rows = _read(col);
    const i = typeof matchFn === 'function'
      ? rows.findIndex(matchFn)
      : rows.findIndex(r => Object.keys(matchFn).every(k => r[k] === matchFn[k]));
    if (i < 0) return insert(col, data);
    rows[i] = { ...rows[i], ...data, updatedAt: ts() };
    _write(col, rows);
    return rows[i];
  };

  const remove = (col, id) => {
    _write(col, _read(col).filter(r => r.id !== id));
    return true;
  };

  const replace = (col, id, data) => {
    const rows = _read(col);
    const i = rows.findIndex(r => r.id === id);
    if (i < 0) return null;
    rows[i] = { id, createdAt: rows[i].createdAt, ...data, updatedAt: ts() };
    _write(col, rows);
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
    try {
      const s = JSON.parse(localStorage.getItem(P + 'settings') || '{}');
      return key !== undefined ? (s[key] !== undefined ? s[key] : null) : s;
    } catch { return key ? null : {}; }
  };

  const setSetting = (keyOrObj, val) => {
    const s = setting() || {};
    if (typeof keyOrObj === 'object') Object.assign(s, keyOrObj);
    else s[keyOrObj] = val;
    localStorage.setItem(P + 'settings', JSON.stringify(s));
  };

  // ── ORDER COUNTER ────────────────────────────
  const nextOrderId = () => {
    // If orderCounter is still using the old range (e.g. 4600+), reset or map it to a fresh 1-based index or just increment.
    // Let's check if we have a counter. If it is 4600, let's start at 1. Or if it's already customized, let's increment it.
    let n = setting('orderCounter');
    if (!n || typeof n !== 'number') {
      n = 0;
    }
    // If they were at 4600 range, we can clean/reset it to a sequential number starting from the count of total orders + 1,
    // or just let it increment. Let's start sequential from 1 if it's the first time, or increment.
    n += 1;
    setSetting('orderCounter', n);
    // Pad to 4 digits: BCDS-0001, BCDS-0002
    const padded = String(n).padStart(4, '0');
    return 'BCDS-' + padded;
  };

  // ── SEED FLAG ────────────────────────────────
  const isSeeded = () => !!localStorage.getItem(P + '__seeded_v9__');
  const markSeeded = () => localStorage.setItem(P + '__seeded_v9__', '1');

  const nuke = () => {
    Object.keys(localStorage).filter(k => k.startsWith(P))
      .forEach(k => localStorage.removeItem(k));
    localStorage.removeItem(P + '__seeded_v9__');
  };

  return {
    uid, ts,
    all, find, findOne, byId, insert, update, upsert, remove, replace,
    count, sum, sortBy,
    startOfDay, startOfWeek, startOfMonth, findToday,
    setting, setSetting, nextOrderId,
    isSeeded, markSeeded, nuke,
  };
})();
