// ═══════════════════════════════════════════════════
//   Pizza House Club – Mobile Digital Menu Controller
//   Stitch Brutalist-Luxury Edition
// ═══════════════════════════════════════════════════
'use strict';

const $d = id => document.getElementById(id);
let DM_ACTIVE_CAT = 'Todos';

function dmInit() {
  try {
    const rate = window.BCV?.rate || window.DB?.setting('bcvRate') || 0;
    const bcvVal = $d('mobile-bcv-rate');
    if (bcvVal && rate > 0) {
      bcvVal.textContent = `BCV: Bs. ${rate.toFixed(2)}`;
    }
  } catch (e) {}

  dmRenderCategories();
  dmRender();
}

function dmRenderCategories() {
  const products = DB.all('products').filter(p => p.active !== false);
  const cats = ['Todos', ...new Set(products.map(p => p.cat))];
  const el = $d('mobile-cat-tabs');
  if (!el) return;

  el.innerHTML = cats.map(c => `
    <button class="px-6 py-2 font-label-md text-label-md uppercase tracking-widest whitespace-nowrap transition-all ${c === DM_ACTIVE_CAT ? 'bg-primary text-on-primary font-bold' : 'border border-inverse-surface/20 text-on-surface'}" onclick="dmSetCategory('${c.replace(/'/g, "\\'")}')">
      ${c.replace('Pizzas Especiales PHC', 'Pizzas').replace('Pizzas Tradicionales', 'Tradicionales')}
    </button>
  `).join('');
}

function dmSetCategory(cat) {
  DM_ACTIVE_CAT = cat;
  dmRenderCategories();
  dmRender();
}

function dmRender() {
  let products = DB.all('products').filter(p => p.active !== false && p.available !== false);
  if (DM_ACTIVE_CAT !== 'Todos') products = products.filter(p => p.cat === DM_ACTIVE_CAT);

  const el = $d('mobile-products-list');
  if (!el) return;

  if (products.length === 0) {
    el.innerHTML = '<div class="text-center py-12 text-on-surface-variant">🍕 No hay platos en esta categoría.</div>';
    return;
  }

  const rate = window.BCV?.rate || window.DB?.setting('bcvRate') || 0;

  el.innerHTML = products.map(p => {
    const priceBs = (rate > 0) ? `<span class="text-xs text-on-surface-variant">(Bs. ${(p.price * rate).toFixed(2)})</span>` : '';

    return `
      <div class="flex flex-col border-b border-inverse-surface/10 pb-6">
        <div class="flex items-baseline justify-between mb-2">
          <h3 class="font-headline-sm text-headline-sm text-on-surface tracking-tight">${p.name}</h3>
          <div class="flex items-baseline gap-2">
            <span class="font-headline-sm text-headline-sm text-primary font-bold">$${p.price.toFixed(2)}</span>
            ${priceBs}
          </div>
        </div>
        <div class="h-[1px] w-full border-t border-dotted border-inverse-surface/20 mb-3"></div>
        <p class="font-body-md text-body-md text-on-surface-variant mb-4">${p.desc || ''}</p>
        <button onclick="window.location.href='index.html'" class="w-full py-3 bg-surface-container border border-primary/20 text-primary font-label-md text-label-md uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-surface-container-high transition-colors">
          <span class="material-symbols-outlined text-[20px]">add</span> Pedir / Personalizar
        </button>
      </div>
    `;
  }).join('');
}

window.dmSetCategory = dmSetCategory;
window.dmRender = dmRender;
window.dmInit = dmInit;
