// ═══════════════════════════════════════════════════
//   QuickBite – Tasa BCV (Bolívar/Dólar)
//   Obtiene y cachea la tasa oficial del BCV, con
//   auto-actualización periódica y widget en el topbar.
// ═══════════════════════════════════════════════════
'use strict';

const BCV = (() => {
  const STORAGE_KEY = 'qb_bcv_rate_cache';
  const REFRESH_MS = 60 * 60 * 1000; // 1 hora
  const FALLBACK_RATE = 772.54; // usado SOLO si nunca se ha podido consultar ni hay caché (ref. BCV Fecha Valor 17/08/2026; se corrige solo apenas haya conexión)

  let rate = null;
  let lastUpdate = null;
  let manual = false;
  let _timer = null;
  let _widgetIds = [];

  // ── Persistencia local ────────────────────────────
  function _loadCache() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && typeof data.rate === 'number' && data.rate > 0) {
        rate = data.rate;
        lastUpdate = data.lastUpdate || null;
        manual = !!data.manual;
      }
    } catch {}
  }

  function _saveCache() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ rate, lastUpdate, manual }));
    } catch {}
  }

  // Fija la tasa manualmente. Queda "congelada" (no la sobrescribe el
  // auto-refresh) hasta que el usuario pulse 🔄 para volver a modo automático.
  function setRate(value) {
    const v = Number(value);
    if (!v || v <= 0) return false;
    rate = v;
    lastUpdate = Date.now();
    manual = true;
    _saveCache();
    _renderAllWidgets();
    return true;
  }

  function isManual() {
    return manual;
  }

  // ── Fuentes de la tasa (con respaldo) ─────────────
  // Fuente 1: DolarAPI Venezuela (tasa oficial BCV)
  async function _fetchDolarApi() {
    const res = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', { cache: 'no-store' });
    if (!res.ok) throw new Error('dolarapi status ' + res.status);
    const json = await res.json();
    const value = Number(json.promedio ?? json.venta ?? json.compra);
    if (!value || value <= 0) throw new Error('dolarapi: valor inválido');
    return value;
  }

  // Fuente 2 (respaldo): pydolarve.org – también refleja la tasa oficial BCV
  async function _fetchPyDolar() {
    const res = await fetch('https://pydolarve.org/api/v1/dollar?page=bcv', { cache: 'no-store' });
    if (!res.ok) throw new Error('pydolarve status ' + res.status);
    const json = await res.json();
    const value = Number(json?.monitors?.bcv?.price ?? json?.price);
    if (!value || value <= 0) throw new Error('pydolarve: valor inválido');
    return value;
  }

  async function refresh(force) {
    // Si el usuario fijó la tasa manualmente, el auto-refresh periódico no la
    // pisa. Un refresh explícito (botón 🔄) sí puede volver a modo automático.
    if (manual && !force) return rate;
    if (force) manual = false;

    let newRate = null;
    try {
      newRate = await _fetchDolarApi();
    } catch (e1) {
      console.warn('[BCV] Falló fuente principal (dolarapi):', e1.message);
      try {
        newRate = await _fetchPyDolar();
      } catch (e2) {
        console.warn('[BCV] Falló fuente de respaldo (pydolarve):', e2.message);
      }
    }

    if (newRate && newRate > 0) {
      rate = newRate;
      lastUpdate = Date.now();
      _saveCache();
    } else if (rate == null) {
      // Nunca se pudo obtener ni hay caché: usar valor de emergencia
      rate = FALLBACK_RATE;
      lastUpdate = null;
    }

    _renderAllWidgets();
    return rate;
  }

  // ── Conversión / formato ──────────────────────────
  function toBs(usd) {
    const r = rate || FALLBACK_RATE;
    return (Number(usd) || 0) * r;
  }

  function formatBs(usd) {
    const bs = toBs(usd);
    return bs.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' Bs';
  }

  // Devuelve el HTML pequeño "(Bs X.XXX,XX)" listo para insertar junto a un precio en $
  function bsLine(usd) {
    return `<span class="bcv-bs-line">${formatBs(usd)}</span>`;
  }

  // ── Widget de topbar ───────────────────────────────
  function _timeAgoLabel() {
    if (!lastUpdate) return 'sin conexión';
    const mins = Math.floor((Date.now() - lastUpdate) / 60000);
    if (mins < 1) return 'justo ahora';
    if (mins < 60) return `hace ${mins} min`;
    const hrs = Math.floor(mins / 60);
    return `hace ${hrs} h`;
  }

  function _widgetHTML() {
    const rateStr = (rate || FALLBACK_RATE).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const manualTag = manual ? '<span style="opacity:.6;font-size:11px;" title="Tasa fijada manualmente">✍️ manual</span>' : '';
    return `
      <span style="display:inline-flex;align-items:center;gap:6px;">
        💵 <strong>BCV:</strong> ${rateStr} Bs/$
        <span style="opacity:.6;font-size:11px;" title="Última actualización">(${_timeAgoLabel()})</span>
        ${manualTag}
        <button type="button" title="Editar tasa manualmente" onclick="BCV.promptSetRate()"
          style="background:none;border:none;cursor:pointer;color:inherit;opacity:.7;font-size:13px;padding:0 2px;">✏️</button>
        <button type="button" title="Volver a tasa automática" onclick="BCV.refresh(true)"
          style="background:none;border:none;cursor:pointer;color:inherit;opacity:.7;font-size:13px;padding:0 2px;">🔄</button>
      </span>`;
  }

  function promptSetRate() {
    const current = rate || FALLBACK_RATE;

    // Si el panel admin tiene su modal estilizado (adminPrompt), lo usamos
    // en vez del prompt() feo del navegador. Si no está disponible (p. ej.
    // en la app del Mesero), caemos al prompt nativo.
    if (typeof window.adminPrompt === 'function') {
      window.adminPrompt(
        'Ingresa la tasa BCV (bolívares por dólar):',
        (value) => {
          if (value === '' || value === null) return;
          const ok = setRate(String(value).replace(',', '.'));
          if (!ok && typeof window.showAdminToast === 'function') {
            window.showAdminToast('Valor inválido, debe ser un número mayor a 0', 'error');
          } else if (!ok) {
            window.alert('Valor inválido. Ingresa un número mayor a 0.');
          }
        },
        { icon: '💵', confirmLabel: 'Guardar tasa', type: 'number', defaultValue: current.toFixed(2), placeholder: 'Ej: 772.54' }
      );
      return;
    }

    const input = window.prompt('Tasa BCV manual (Bs por $):', current.toFixed(2));
    if (input === null) return;
    const ok = setRate(input.replace(',', '.'));
    if (!ok) window.alert('Valor inválido. Ingresa un número mayor a 0.');
  }

  function _renderAllWidgets() {
    _widgetIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = _widgetHTML();
    });
  }

  function mountWidget(elId) {
    if (!_widgetIds.includes(elId)) _widgetIds.push(elId);
    const el = document.getElementById(elId);
    if (el) el.innerHTML = _widgetHTML();
  }

  // ── Init ───────────────────────────────────────────
  async function init() {
    _loadCache();
    _renderAllWidgets();
    await refresh();
    if (_timer) clearInterval(_timer);
    _timer = setInterval(() => refresh(), REFRESH_MS);
  }

  function getRate() {
    return rate || FALLBACK_RATE;
  }

  return { init, refresh, toBs, formatBs, bsLine, mountWidget, getRate, setRate, isManual, promptSetRate };
})();

window.BCV = BCV;

// Auto-inicializar apenas cargue el módulo
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => BCV.init());
} else {
  BCV.init();
}
