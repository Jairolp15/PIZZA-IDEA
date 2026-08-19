// ═══════════════════════════════════════════════════
//   Pizza House Club – Kitchen Display System (KDS)
//   Stitch Brutalist-Luxury Edition
// ═══════════════════════════════════════════════════
'use strict';

const $k = id => document.getElementById(id);
let _currentStation = 'all';
let _soundEnabled = true;
let _audioCtx = null;
let _knownPendingIds = null;

function _elapsedMins(createdAt) {
  const secs = Math.max(0, Math.floor((Date.now() - createdAt) / 1000));
  return Math.floor(secs / 60);
}

function _orderTypeLabel(o) {
  if (o.orderType === 'delivery') return 'Delivery';
  const isDineIn = o.orderType === 'dinein' || o.orderType === 'dine_in';
  if (isDineIn) {
    const table = o.dineInTable || o.tableNumber || '?';
    return `Dine In • Tbl ${table}`;
  }
  return 'Takeaway / Pick-up';
}

function _itemsHTML(items) {
  if (!items || !items.length) return '<div class="text-xs text-on-surface-variant">Sin items</div>';
  return items.map(item => `
    <div class="flex flex-row justify-between items-start">
      <div class="flex items-start gap-3">
        <span class="font-label-md text-label-md text-primary mt-1">${item.qty}x</span>
        <div>
          <span class="font-body-md text-body-md text-on-surface font-semibold block">${item.name}</span>
          ${item.modifiers?.length ? `<span class="font-label-sm text-label-sm text-primary uppercase block mt-1 tracking-wider">➕ ${item.modifiers.join(', ')}</span>` : ''}
          ${item.notes ? `<span class="font-label-sm text-label-sm text-error uppercase block mt-1 tracking-wider">📝 ${item.notes}</span>` : ''}
        </div>
      </div>
      <button class="w-8 h-8 flex items-center justify-center border border-outline-variant/40 hover:bg-primary/20 hover:border-primary transition-colors" onclick="this.classList.toggle('bg-primary/30')">
        <span class="material-symbols-outlined text-sm text-on-surface">check</span>
      </button>
    </div>
    <div class="w-full h-px bg-outline-variant/10"></div>
  `).join('');
}

function _orderCard(o, stage) {
  const mins = _elapsedMins(o.createdAt);
  const urgent = mins >= 15;
  const typeLabel = _orderTypeLabel(o);
  const shortId = (o.id || '').replace(/^PHC-/, '');

  let actionBtn = '';
  if (stage === 'pending') {
    actionBtn = `
      <button onclick="startPreparing('${o.id}')" class="w-full py-3 bg-surface border border-outline-variant/40 font-label-md text-label-md text-on-surface uppercase tracking-widest hover:bg-primary hover:text-on-primary transition-colors duration-300">
        Start Prep
      </button>
    `;
  } else if (stage === 'preparing') {
    actionBtn = `
      <button onclick="markReady('${o.id}')" class="w-full py-3 bg-primary text-on-primary font-label-md text-label-md uppercase tracking-widest hover:bg-inverse-primary transition-colors duration-300 font-bold">
        Mark Ready ✔
      </button>
    `;
  } else if (stage === 'ready') {
    actionBtn = `
      <button onclick="finishOrder('${o.id}')" class="w-full py-3 bg-tertiary-fixed text-on-tertiary-fixed font-label-md text-label-md uppercase tracking-widest hover:brightness-110 transition-colors duration-300 font-bold">
        Despachar / Entregar
      </button>
    `;
  }

  const borderClass = urgent ? 'border-2 border-error/70' : 'border border-outline-variant/20';

  return `
    <div class="bg-surface-container-high ${borderClass} flex flex-col hover:-translate-y-1 transition-transform duration-300 relative">
      ${urgent ? `<div class="absolute top-0 right-0 bg-error text-on-error font-label-sm text-[10px] px-2 py-0.5 uppercase tracking-widest z-10">Rush</div>` : ''}
      <div class="p-6 border-b border-outline-variant/10 flex justify-between items-start bg-surface-container">
        <div>
          <span class="font-headline-sm text-headline-sm ${urgent ? 'text-error' : 'text-primary'}">#${shortId}</span>
          <p class="font-label-sm text-label-sm text-on-surface-variant uppercase mt-1">${typeLabel}</p>
        </div>
        <div class="flex flex-col items-end">
          <span class="font-headline-md text-headline-md ${urgent ? 'text-error' : 'text-on-surface'}">${mins}m</span>
          <span class="font-label-sm text-label-sm ${urgent ? 'text-error' : 'text-tertiary'} uppercase">${urgent ? 'Overdue' : 'Wait'}</span>
        </div>
      </div>
      <div class="p-6 flex flex-col gap-4">
        ${_itemsHTML(o.items)}
        ${o.notes ? `<div class="text-xs text-primary bg-surface p-2 border border-outline-variant/20">💬 ${o.notes}</div>` : ''}
      </div>
      <div class="p-4 border-t border-outline-variant/10 mt-auto">
        ${actionBtn}
      </div>
    </div>
  `;
}

function _beep() {
  if (!_soundEnabled) return;
  try {
    if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.18, 0.36].forEach((delay, i) => {
      const osc = _audioCtx.createOscillator();
      const gain = _audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = i === 2 ? 1046 : 880;
      gain.gain.setValueAtTime(0.0001, _audioCtx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.35, _audioCtx.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, _audioCtx.currentTime + delay + 0.16);
      osc.connect(gain).connect(_audioCtx.destination);
      osc.start(_audioCtx.currentTime + delay);
      osc.stop(_audioCtx.currentTime + delay + 0.18);
    });
  } catch (e) {}
}

function toggleKitchenSound() {
  _soundEnabled = !_soundEnabled;
  const btn = $k('sound-btn');
  if (btn) {
    btn.innerHTML = _soundEnabled ? 
      `<span class="material-symbols-outlined">volume_up</span> <span>Audio ON</span>` : 
      `<span class="material-symbols-outlined">volume_off</span> <span>Audio OFF</span>`;
  }
}

function setKitchenStation(station) {
  _currentStation = station;
  const labelMap = { all: 'All Stations', pizza: 'Pizza Oven', prep: 'Prep', bar: 'Bar' };
  const label = $k('active-station-label');
  if (label) label.textContent = labelMap[station] || station;

  ['all', 'pizza', 'prep', 'bar'].forEach(s => {
    const btn = $k(`station-btn-${s}`);
    if (btn) {
      if (s === station) {
        btn.className = "px-6 py-3 font-label-md text-label-md uppercase tracking-wider text-on-primary bg-primary transition-colors border-r border-outline-variant/30";
      } else {
        btn.className = "px-6 py-3 font-label-md text-label-md uppercase tracking-wider text-on-surface hover:bg-surface-container-high transition-colors border-r border-outline-variant/30";
      }
    }
  });

  renderKitchen();
}

function renderKitchen() {
  let orders = DB.all('orders').filter(o => ['pending', 'preparing', 'ready'].includes(o.status))
    .sort((a, b) => a.createdAt - b.createdAt);

  if (_currentStation === 'pizza') {
    orders = orders.filter(o => (o.items || []).some(i => (i.name || '').toLowerCase().includes('pizza') || (i.name || '').toLowerCase().includes('calzone')));
  } else if (_currentStation === 'prep') {
    orders = orders.filter(o => (o.items || []).some(i => (i.name || '').toLowerCase().includes('burger') || (i.name || '').toLowerCase().includes('club') || (i.name || '').toLowerCase().includes('alitas') || (i.name || '').toLowerCase().includes('ribs') || (i.name || '').toLowerCase().includes('pasta') || (i.name || '').toLowerCase().includes('tequeño')));
  } else if (_currentStation === 'bar') {
    orders = orders.filter(o => (o.items || []).some(i => (i.name || '').toLowerCase().includes('coca') || (i.name || '').toLowerCase().includes('cerveza') || (i.name || '').toLowerCase().includes('nestea') || (i.name || '').toLowerCase().includes('brownie') || (i.name || '').toLowerCase().includes('marquesa')));
  }

  const pending = orders.filter(o => o.status === 'pending');
  const preparing = orders.filter(o => o.status === 'preparing');
  const ready = orders.filter(o => o.status === 'ready');

  const pendingIds = new Set(pending.map(o => o.id));
  if (_knownPendingIds !== null) {
    const isNew = [...pendingIds].some(id => !_knownPendingIds.has(id));
    if (isNew) _beep();
  }
  _knownPendingIds = pendingIds;

  const colPending = $k('kds-pending-cards');
  const colPreparing = $k('kds-preparing-cards');
  const colReady = $k('kds-ready-cards');

  if (colPending) colPending.innerHTML = pending.map(o => _orderCard(o, 'pending')).join('') || '<div class="text-center py-12 text-on-surface-variant text-sm">Sin tickets pendientes</div>';
  if (colPreparing) colPreparing.innerHTML = preparing.map(o => _orderCard(o, 'preparing')).join('') || '<div class="text-center py-12 text-on-surface-variant text-sm">Nada en preparación</div>';
  if (colReady) colReady.innerHTML = ready.map(o => _orderCard(o, 'ready')).join('') || '<div class="text-center py-12 text-on-surface-variant text-sm">Nada listo todavía</div>';

  if ($k('count-pending')) $k('count-pending').textContent = `${pending.length} Tckts`;
  if ($k('count-preparing')) $k('count-preparing').textContent = `${preparing.length} Tckts`;
  if ($k('count-ready')) $k('count-ready').textContent = `${ready.length} Tckts`;
  if ($k('total-tickets-count')) $k('total-tickets-count').textContent = orders.length;
}

function startPreparing(orderId) {
  DB.update('orders', orderId, { status: 'preparing', preparingAt: Date.now() });
  renderKitchen();
}

function markReady(orderId) {
  DB.update('orders', orderId, { status: 'ready', readyAt: Date.now() });
  renderKitchen();
}

function finishOrder(orderId) {
  DB.update('orders', orderId, { status: 'delivered', deliveredAt: Date.now() });
  renderKitchen();
}

// Global Exports
window.setKitchenStation = setKitchenStation;
window.startPreparing = startPreparing;
window.markReady = markReady;
window.finishOrder = finishOrder;
window.toggleKitchenSound = toggleKitchenSound;
window.renderKitchen = renderKitchen;

// Auto-refresh interval
setInterval(renderKitchen, 5000);
document.addEventListener('DOMContentLoaded', renderKitchen);
