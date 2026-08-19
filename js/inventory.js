// ═══════════════════════════════════════════════════
//   Gran Muralla – Inventory Engine v1.0
//   Ingredientes · Recetas (BOM) · Proveedores · Compras
//   Mermas · Descuento automático · Rentabilidad real
// ═══════════════════════════════════════════════════
'use strict';

// ── CATÁLOGO DE INSUMOS (INGREDIENTES) ────────────────
// unit: 'kg' | 'L' | 'und' | 'paq'
// ── CATÁLOGO DE INSUMOS (INGREDIENTES PIZZA HOUSE CLUB) ────────────────
// unit: 'kg' | 'L' | 'und' | 'paq'
const SEED_SUPPLIERS = [
  { id: 's1', name: 'Distribuidora Lácteos & Quesos Zulia', category: 'Lácteos y Mozzarella', phone: '0412-1648001', active: true },
  { id: 's2', name: 'Carnes & Charcutería Ojeda C.A.',      category: 'Carnes, Pepperoni y Tocineta', phone: '0412-1648002', active: true },
  { id: 's3', name: 'Importadora Tomates & Harinas C.A.',   category: 'Harinas y Tomates San Marzano', phone: '0412-1648003', active: true },
  { id: 's4', name: 'Avícola San Francisco',                category: 'Pollo y Alitas', phone: '0412-1648004', active: true },
  { id: 's5', name: 'Empaques & Descartables Venezuela',    category: 'Cajas de Pizza y Vasos', phone: '0412-1648005', active: true },
];

const SEED_INGREDIENTS = [
  { id: 'i01', name: 'Queso Mozzarella Rallado',  unit: 'kg',  cost: 4.80, stock: 60,  minStock: 15, supplierId: 's1' },
  { id: 'i02', name: 'Harina de Trigo Fuerza',    unit: 'kg',  cost: 1.20, stock: 100, minStock: 25, supplierId: 's3' },
  { id: 'i03', name: 'Salsa Tomate San Marzano',  unit: 'L',   cost: 2.20, stock: 45,  minStock: 12, supplierId: 's3' },
  { id: 'i04', name: 'Pepperoni Rebanado',       unit: 'kg',  cost: 7.50, stock: 25,  minStock: 8,  supplierId: 's2' },
  { id: 'i05', name: 'Tocineta Ahumada Crispy',  unit: 'kg',  cost: 6.80, stock: 20,  minStock: 6,  supplierId: 's2' },
  { id: 'i06', name: 'Jamón Cocido Superior',    unit: 'kg',  cost: 4.50, stock: 25,  minStock: 8,  supplierId: 's2' },
  { id: 'i07', name: 'Burrata Artesanal 150g',   unit: 'und', cost: 2.80, stock: 30,  minStock: 8,  supplierId: 's1' },
  { id: 'i08', name: 'Carne Molida Smash Burger',unit: 'kg',  cost: 5.20, stock: 35,  minStock: 10, supplierId: 's2' },
  { id: 'i09', name: 'Pechuga de Pollo Filete',  unit: 'kg',  cost: 3.50, stock: 30,  minStock: 8,  supplierId: 's4' },
  { id: 'i10', name: 'Alitas de Pollo Jumbo',    unit: 'kg',  cost: 3.20, stock: 40,  minStock: 12, supplierId: 's4' },
  { id: 'i11', name: 'Costillas de Cerdo BBQ',   unit: 'kg',  cost: 5.80, stock: 20,  minStock: 6,  supplierId: 's2' },
  { id: 'i12', name: 'Salsa BBQ Ahumada',        unit: 'L',   cost: 3.00, stock: 15,  minStock: 4,  supplierId: 's3' },
  { id: 'i13', name: 'Salsa Buffalo Picante',    unit: 'L',   cost: 3.20, stock: 15,  minStock: 4,  supplierId: 's3' },
  { id: 'i14', name: 'Queso Cheddar Fundido',    unit: 'kg',  cost: 5.50, stock: 18,  minStock: 5,  supplierId: 's1' },
  { id: 'i15', name: 'Papas Francesas Corte 9mm',unit: 'kg',  cost: 1.60, stock: 50,  minStock: 15, supplierId: 's3' },
  { id: 'i16', name: 'Masa Tequeños con Queso',  unit: 'paq', cost: 3.50, stock: 30,  minStock: 10, supplierId: 's1' },
  { id: 'i17', name: 'Queso Parmesano Reggiano', unit: 'kg',  cost: 9.50, stock: 10,  minStock: 3,  supplierId: 's1' },
  { id: 'i18', name: 'Pasta Fettuccine / Penne', unit: 'kg',  cost: 1.80, stock: 25,  minStock: 8,  supplierId: 's3' },
  { id: 'i19', name: 'Nutella Ferrero Original', unit: 'kg',  cost: 8.50, stock: 12,  minStock: 3,  supplierId: 's3' },
  { id: 'i20', name: 'Fresas Frescas',           unit: 'kg',  cost: 3.50, stock: 10,  minStock: 3,  supplierId: 's3' },
  { id: 'i21', name: 'Caja Pizza Mediana (35cm)',unit: 'und', cost: 0.40, stock: 200, minStock: 50, supplierId: 's5' },
  { id: 'i22', name: 'Caja Pizza Familiar (45cm)',unit: 'und',cost: 0.50, stock: 200, minStock: 50, supplierId: 's5' },
];

const _CATEGORY_BASE = {
  'Pizzas Especiales PHC': [{ id: 'i01', qty: 0.25 }, { id: 'i02', qty: 0.28 }, { id: 'i03', qty: 0.12 }, { id: 'i21', qty: 1 }],
  'Pizzas Tradicionales':  [{ id: 'i01', qty: 0.22 }, { id: 'i02', qty: 0.28 }, { id: 'i03', qty: 0.12 }, { id: 'i21', qty: 1 }],
  'Club House & Burgers':  [{ id: 'i08', qty: 0.18 }, { id: 'i14', qty: 0.05 }, { id: 'i15', qty: 0.15 }],
  'Alitas & Ribs BBQ':     [{ id: 'i10', qty: 0.40 }, { id: 'i12', qty: 0.08 }, { id: 'i15', qty: 0.15 }],
  'Entradas & Calzones':   [{ id: 'i16', qty: 1 }, { id: 'i01', qty: 0.10 }],
  'Pastas & Lasagnas':     [{ id: 'i18', qty: 0.18 }, { id: 'i03', qty: 0.12 }, { id: 'i17', qty: 0.03 }],
  'Postres':               [{ id: 'i19', qty: 0.08 }, { id: 'i20', qty: 0.08 }],
};

// Overrides puntuales para platos cuya receta depende de más de un ingrediente
// específico (dim sum, tequeños, cazuelas de mariscos, fuentes compartidas, etc.)
const _RECIPE_OVERRIDES = {
  'Tequeños (10 und)':                 [{ id: 'i25', qty: 0.20 }, { id: 'i21', qty: 0.15 }, { id: 'i14', qty: 0.05 }],
  'Camarón Tempura':                   [{ id: 'i04', qty: 0.14 }, { id: 'i27', qty: 0.08 }, { id: 'i14', qty: 0.10 }],
  'Gyozas':                            [{ id: 'i26', qty: 0.30 }, { id: 'i03', qty: 0.08 }, { id: 'i20', qty: 0.02 }],
  'Wanton al Vapor':                   [{ id: 'i26', qty: 0.30 }, { id: 'i03', qty: 0.08 }],
  'Wanton Frito':                      [{ id: 'i26', qty: 0.30 }, { id: 'i03', qty: 0.08 }, { id: 'i14', qty: 0.08 }],
  'Mini Lumpias (3 und)':              [{ id: 'i26', qty: 0.15 }, { id: 'i31', qty: 0.10 }, { id: 'i14', qty: 0.06 }],
  'Lumpias (2 und)':                   [{ id: 'i26', qty: 0.15 }, { id: 'i31', qty: 0.10 }, { id: 'i14', qty: 0.06 }],
  'Tostones con Queso':                [{ id: 'i24', qty: 0.25 }, { id: 'i21', qty: 0.10 }, { id: 'i14', qty: 0.08 }],
  'Papas con Queso Frito':             [{ id: 'i23', qty: 0.25 }, { id: 'i22', qty: 0.10 }, { id: 'i14', qty: 0.08 }],
  'Palmitos Gratinados':               [{ id: 'i32', qty: 0.20 }, { id: 'i22', qty: 0.08 }],
  'Berenjenas a la Parmesana':         [{ id: 'i33', qty: 0.22 }, { id: 'i22', qty: 0.06 }],
  'Ceviche de Pescado':                [{ id: 'i07', qty: 0.20 }, { id: 'i30', qty: 0.08 }, { id: 'i15', qty: 0.03 }],
  'Ceviche Mixto de Camarón':          [{ id: 'i07', qty: 0.12 }, { id: 'i04', qty: 0.12 }, { id: 'i30', qty: 0.08 }],
  'Pollo con Jojoticos':               [{ id: 'i01', qty: 0.22 }, { id: 'i19', qty: 0.10 }, { id: 'i17', qty: 0.05 }],
  'Lomito con Jojoticos':              [{ id: 'i02', qty: 0.22 }, { id: 'i19', qty: 0.10 }, { id: 'i17', qty: 0.05 }],
  'Parrilla Mixta':                    [{ id: 'i02', qty: 0.15 }, { id: 'i01', qty: 0.15 }, { id: 'i21', qty: 0.10 }],
  'Cazuela de Mariscos':               [{ id: 'i04', qty: 0.10 }, { id: 'i05', qty: 0.08 }, { id: 'i06', qty: 0.08 }, { id: 'i17', qty: 0.05 }],
  'Cazuela de Mariscos Gratinada':     [{ id: 'i04', qty: 0.10 }, { id: 'i05', qty: 0.08 }, { id: 'i06', qty: 0.08 }, { id: 'i22', qty: 0.08 }],
  'Cazuela de Pescado Gratinado':      [{ id: 'i07', qty: 0.20 }, { id: 'i22', qty: 0.08 }],
  'Canoa de Mariscos Pequeña':         [{ id: 'i04', qty: 0.20 }, { id: 'i05', qty: 0.15 }, { id: 'i06', qty: 0.15 }, { id: 'i07', qty: 0.15 }],
  'Canoa de Mariscos Grande':          [{ id: 'i04', qty: 0.40 }, { id: 'i05', qty: 0.30 }, { id: 'i06', qty: 0.30 }, { id: 'i07', qty: 0.30 }],
  'Fuente Especial (6 personas)':      [{ id: 'i02', qty: 0.30 }, { id: 'i03', qty: 0.25 }, { id: 'i04', qty: 0.25 }, { id: 'i01', qty: 0.30 }],
  'Pasapalo (para compartir)':         [{ id: 'i01', qty: 0.20 }, { id: 'i02', qty: 0.20 }, { id: 'i22', qty: 0.15 }, { id: 'i23', qty: 0.25 }],
  '1/2 Pasapalo':                      [{ id: 'i01', qty: 0.10 }, { id: 'i02', qty: 0.10 }, { id: 'i22', qty: 0.08 }, { id: 'i23', qty: 0.15 }],
};

// Construye SEED_RECIPES a partir de SEED_PRODUCTS (definido en data.js, cargado antes).
function _buildSeedRecipes() {
  const products = (typeof SEED_PRODUCTS !== 'undefined') ? SEED_PRODUCTS : (window.SEED_PRODUCTS || []);
  return products.map(p => {
    let items = _RECIPE_OVERRIDES[p.name];
    if (!items) {
      const base = _CATEGORY_BASE[p.cat] || [];
      const protein = _guessProtein(p.name);
      items = protein ? [...base, protein] : [...base];
    }
    // Todo plato lleva un empaque si se vende para llevar; se descuenta solo en pedidos delivery/pickup (ver consumeForOrder).
    return { productId: p.id, productName: p.name, items };
  });
}

// ── INVENTORY ENGINE ──────────────────────────────────
const InventoryEngine = (() => {

  function seed() {
    if (DB.setting('inventoryProSeeded')) return;
    SEED_SUPPLIERS.forEach(s => DB.upsert('suppliers', { id: s.id }, s, false));
    SEED_INGREDIENTS.forEach(i => DB.upsert('ingredients', { id: i.id }, i, false));
    _buildSeedRecipes().forEach(r => DB.upsert('recipes', { productId: r.productId }, r, false));
    DB.setSetting('inventoryProSeeded', true, false);
  }

  function getRecipe(productId) {
    return DB.findOne('recipes', { productId });
  }

  function saveRecipe(productId, productName, items) {
    return DB.upsert('recipes', { productId }, { productId, productName, items }, false);
  }

  function dishCost(productId) {
    const recipe = getRecipe(productId);
    if (!recipe || !recipe.items || !recipe.items.length) return 0;
    return recipe.items.reduce((sum, it) => {
      const ing = DB.byId('ingredients', it.id);
      return sum + (ing ? ing.cost * it.qty : 0);
    }, 0);
  }

  function lowStockIngredients() {
    return DB.all('ingredients').filter(i => i.active !== false && i.stock <= i.minStock);
  }

  function _logMovement(ingredientId, type, qty, reason, meta) {
    DB.insert('stock_movements', {
      ingredientId, type, qty, reason: reason || '',
      orderId: meta?.orderId || null, productId: meta?.productId || null,
    }, false);
  }

  // Descuenta ingredientes de cada plato del pedido según su receta.
  // Se llama automáticamente al crear un pedido (ver hook en db.js).
  function consumeForOrder(order) {
    if (!order || !Array.isArray(order.items) || order._inventoryConsumed) return;
    order.items.forEach(item => {
      const recipe = getRecipe(item.productId || item.id);
      if (!recipe || !recipe.items) return;
      recipe.items.forEach(ri => {
        const ing = DB.byId('ingredients', ri.id);
        if (!ing) return;
        const consumeQty = ri.qty * (item.qty || item.quantity || 1);
        DB.update('ingredients', ing.id, { stock: Math.max(0, +(ing.stock - consumeQty).toFixed(3)) }, false);
        _logMovement(ing.id, 'sale', -consumeQty, `Venta: ${recipe.productName || ''}`, { orderId: order.id, productId: item.productId || item.id });
      });
    });
    DB.update('orders', order.id, { _inventoryConsumed: true }, false);
  }

  // Revierte el consumo si un pedido se cancela después de haber descontado stock.
  function restockForOrder(order) {
    if (!order || !Array.isArray(order.items) || !order._inventoryConsumed) return;
    order.items.forEach(item => {
      const recipe = getRecipe(item.productId || item.id);
      if (!recipe || !recipe.items) return;
      recipe.items.forEach(ri => {
        const ing = DB.byId('ingredients', ri.id);
        if (!ing) return;
        const restoreQty = ri.qty * (item.qty || item.quantity || 1);
        DB.update('ingredients', ing.id, { stock: +(ing.stock + restoreQty).toFixed(3) }, false);
        _logMovement(ing.id, 'adjustment', restoreQty, `Cancelación: ${recipe.productName || ''}`, { orderId: order.id, productId: item.productId || item.id });
      });
    });
    DB.update('orders', order.id, { _inventoryConsumed: false }, false);
  }

  function registerPurchase(ingredientId, qty, unitCost, supplierId, note) {
    const ing = DB.byId('ingredients', ingredientId);
    if (!ing || qty <= 0) return null;
    // Costo promedio ponderado
    const newTotalQty = ing.stock + qty;
    const newAvgCost = newTotalQty > 0
      ? ((ing.stock * ing.cost) + (qty * unitCost)) / newTotalQty
      : unitCost;
    DB.update('ingredients', ingredientId, { stock: +newTotalQty.toFixed(3), cost: +newAvgCost.toFixed(4) }, false);
    _logMovement(ingredientId, 'purchase', qty, note || 'Compra a proveedor', {});
    return DB.insert('purchase_orders', {
      ingredientId, ingredientName: ing.name, qty, unitCost, total: +(qty * unitCost).toFixed(2),
      supplierId: supplierId || ing.supplierId, note: note || '',
    }, false);
  }

  function registerWaste(ingredientId, qty, reason) {
    const ing = DB.byId('ingredients', ingredientId);
    if (!ing || qty <= 0) return null;
    DB.update('ingredients', ingredientId, { stock: Math.max(0, +(ing.stock - qty).toFixed(3)) }, false);
    _logMovement(ingredientId, 'waste', -qty, reason || 'Merma', {});
    return true;
  }

  function adjustStock(ingredientId, newStock, reason) {
    const ing = DB.byId('ingredients', ingredientId);
    if (!ing) return null;
    const diff = newStock - ing.stock;
    DB.update('ingredients', ingredientId, { stock: +newStock.toFixed(3) }, false);
    _logMovement(ingredientId, 'adjustment', diff, reason || 'Conteo físico (ajuste manual)', {});
    return true;
  }

  // Rentabilidad real por plato: precio - costo teórico de receta.
  function profitabilityReport() {
    const products = DB.all('products');
    return products.map(p => {
      const cost = dishCost(p.id);
      const margin = p.price - cost;
      const marginPct = p.price > 0 ? (margin / p.price) * 100 : 0;
      return { id: p.id, name: p.name, price: p.price, theoreticalCost: +cost.toFixed(2), margin: +margin.toFixed(2), marginPct: +marginPct.toFixed(1) };
    }).sort((a, b) => a.marginPct - b.marginPct);
  }

  return {
    seed, getRecipe, saveRecipe, dishCost, lowStockIngredients,
    consumeForOrder, restockForOrder, registerPurchase, registerWaste,
    adjustStock, profitabilityReport,
  };
})();

window.InventoryEngine = InventoryEngine;
if (typeof SEED_INGREDIENTS !== 'undefined') window.SEED_INGREDIENTS = SEED_INGREDIENTS;
if (typeof SEED_SUPPLIERS !== 'undefined') window.SEED_SUPPLIERS = SEED_SUPPLIERS;
