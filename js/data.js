// ═══════════════════════════════════════════════════
//   QuickBite – Seed Data & DB Initialization v3.0
// ═══════════════════════════════════════════════════
'use strict';

const SEED_PRODUCTS = [
  // ── BURGUER MENÚ ────────────────────────────────
  { id:'p01', cat:'Burguer Menú', name:'Clásica Carne', desc:'100grs de carne, queso de mano, jamón ahumado, tomate, lechuga y papas ralladas.', price:4.50, cost:1.80, emoji:'🍔', rating:4.8, pts:45, popular:true, calories:540, stock:30, soldToday:0, available:true, active:true, order:1 },
  { id:'p02', cat:'Burguer Menú', name:'Doble Carne', desc:'200grs de carne, doble cheddar, doble tocineta, tomate, lechuga y papas ralladas.', price:7.50, cost:3.00, emoji:'🥩', rating:4.9, pts:75, popular:true, calories:820, stock:20, soldToday:0, available:true, active:true, order:2 },
  { id:'p03', cat:'Burguer Menú', name:'Clásica Pollo', desc:'150grs de pollo, queso cebú, jamón ahumado, tocineta, tomate, lechuga y papas ralladas.', price:7.00, cost:2.50, emoji:'🍔', rating:4.7, pts:70, popular:false, calories:620, stock:25, soldToday:0, available:true, active:true, order:3 },
  { id:'p04', cat:'Burguer Menú', name:'Doble Pollo', desc:'300grs de pollo, rueda completa de queso de mano, jamón ahumado, tocineta, tomate, lechuga y papas ralladas.', price:9.00, cost:3.50, emoji:'🍔', rating:4.8, pts:90, popular:false, calories:780, stock:20, soldToday:0, available:true, active:true, order:4 },
  { id:'p05', cat:'Burguer Menú', name:'Mixta', desc:'150grs de pollo, 100grs de carne, queso cebú, jamón ahumado, tocineta, tomate, lechuga y papas ralladas.', price:8.50, cost:3.20, emoji:'🍔', rating:4.8, pts:85, popular:false, calories:710, stock:20, soldToday:0, available:true, active:true, order:5 },
  { id:'p06', cat:'Burguer Menú', name:'Lomipollo', desc:'150grs de pollo, 150grs de lomito, rueda completa de queso de mano, jamón ahumado, tomate, lechuga y papas ralladas.', price:10.00, cost:4.00, emoji:'🍔', rating:4.9, pts:100, popular:true, calories:850, stock:15, soldToday:0, available:true, active:true, order:6 },
  { id:'p07', cat:'Burguer Menú', name:'Especial', desc:'300grs de pollo, 120gr de carne, rueda completa de queso de mano, jamón ahumado, tomate, lechuga y papas ralladas.', price:10.00, cost:4.00, emoji:'🍔', rating:4.8, pts:100, popular:false, calories:890, stock:15, soldToday:0, available:true, active:true, order:7 },
  { id:'p08', cat:'Burguer Menú', name:'La Trifásica', desc:'200grs de pollo, 200gr de lomito, 120gr de carne, queso cebú, jamón ahumado, tomate, lechuga, tocineta y papas ralladas.', price:13.00, cost:5.00, emoji:'🍔', rating:4.9, pts:130, popular:true, calories:1050, stock:10, soldToday:0, available:true, active:true, order:8 },
  { id:'p09', cat:'Burguer Menú', name:'Crispy', desc:'200grs de pollo crispy, mayonesa, queso de mano, jamón ahumado, tocineta, lechuga, tomate y papas ralladas. Incluye papas fritas.', price:10.00, cost:4.00, emoji:'🍔', rating:4.9, pts:100, popular:true, calories:920, stock:15, soldToday:0, available:true, active:true, order:9 },
  { id:'p10', cat:'Burguer Menú', name:'Sombrero', desc:'500grs de carne, 600grs de pollo, 4 ruedas de queso de mano, jamón ahumado, lechuga y papas ralladas. Incluye papas familiares y bebida 1.5lts.', price:38.00, cost:15.00, emoji:'🤠', rating:5.0, pts:380, popular:true, calories:2200, stock:5, soldToday:0, available:true, active:true, order:10 },

  // ── SMASH BURGER ────────────────────────────────
  { id:'p11', cat:'Smash Burger', name:'Smash Clásica', desc:'Pan de papa, 120grs de carne, cheddar kraft, tocineta, cebolla, pepinillos y salsa tasty. Incluye papas fritas.', price:7.00, cost:2.80, emoji:'🍔', rating:4.8, pts:70, popular:true, calories:610, stock:25, soldToday:0, available:true, active:true, order:11 },
  { id:'p12', cat:'Smash Burger', name:'Smash Doble Cheese', desc:'Pan de papa, doble carne, doble cheddar kraft, doble tocineta, cebolla, pepinillos y salsa tasty. Incluye papas fritas.', price:9.00, cost:3.60, emoji:'🍔', rating:4.9, pts:90, popular:true, calories:890, stock:20, soldToday:0, available:true, active:true, order:12 },
  { id:'p13', cat:'Smash Burger', name:'Smash Crispy', desc:'Pan de papa, 200gr de pollo crispy, cheddar kraft, tocineta, cebolla, pepinillos y salsa tasty. Incluye papas fritas.', price:10.00, cost:4.00, emoji:'🍔', rating:4.7, pts:100, popular:false, calories:780, stock:15, soldToday:0, available:true, active:true, order:13 },
  { id:'p14', cat:'Smash Burger', name:'Smash Golden', desc:'Pan de papa, 150grs de pollo, 1 chuleta ahumada, cheddar kraft, tocineta, cebolla, pepinillos y salsa tasty. Incluye papas fritas.', price:10.00, cost:4.00, emoji:'🍔', rating:4.8, pts:100, popular:false, calories:820, stock:15, soldToday:0, available:true, active:true, order:14 },

  // ── PATACONES ──────────────────────────────────
  { id:'p15', cat:'Patacones', name:'Patacón de Carne', desc:'Doble patacón, 150grs de carne mechada, 1/2 rueda de queso de mano, jamón ahumado, huevo, queso de año, vegetales y salsa.', price:7.00, cost:2.80, emoji:'🍌', rating:4.8, pts:70, popular:true, calories:710, stock:20, soldToday:0, available:true, active:true, order:15 },
  { id:'p16', cat:'Patacones', name:'Patacón de Pollo', desc:'Doble patacón, 200grs de pollo, 1/2 rueda de queso de mano, jamón ahumado, huevo, queso de año, vegetales y salsa.', price:8.00, cost:3.20, emoji:'🍌', rating:4.7, pts:80, popular:false, calories:690, stock:20, soldToday:0, available:true, active:true, order:16 },
  { id:'p17', cat:'Patacones', name:'Patacón Mixto', desc:'Doble patacón, 150grs de pollo, 150grs de carne mechada, 1/2 rueda de queso de mano, jamón ahumado, tocineta, huevo, queso de año, vegetales y salsa.', price:10.00, cost:4.00, emoji:'🍌', rating:4.9, pts:100, popular:true, calories:880, stock:15, soldToday:0, available:true, active:true, order:17 },
  { id:'p18', cat:'Patacones', name:'Patacón de Lomipollo', desc:'Doble patacón, 150grs de lomito, 150grs de pollo, 1/2 rueda de queso de mano, jamón ahumado, tocineta, huevo, queso de año, vegetales y salsa.', price:11.00, cost:4.50, emoji:'🍌', rating:4.9, pts:110, popular:true, calories:920, stock:15, soldToday:0, available:true, active:true, order:18 },

  // ── AREPAS CABIMERAS ────────────────────────────
  { id:'p19', cat:'Arepas Cabimeras', name:'Arepa de Carne', desc:'Arepa frita, 150gr de carne mechada, queso de mano, jamón ahumado, queso de año, huevo, ensalada y salsas.', price:7.00, cost:2.80, emoji:'🫓', rating:4.8, pts:70, popular:true, calories:680, stock:25, soldToday:0, available:true, active:true, order:19 },
  { id:'p20', cat:'Arepas Cabimeras', name:'Arepa de Pollo', desc:'Arepa frita, 150grs de pollo a la plancha, queso de mano, jamón ahumado, queso de año, huevo, ensalada y salsas.', price:7.00, cost:2.80, emoji:'🫓', rating:4.7, pts:70, popular:false, calories:640, stock:25, soldToday:0, available:true, active:true, order:20 },
  { id:'p21', cat:'Arepas Cabimeras', name:'Arepón Lomipollo', desc:'Doble arepa frita, 150grs de pollo, 150grs de lomito, 1/2 rueda de queso de mano, jamón ahumado, tocineta, queso de año, huevo, ensalada y salsas.', price:15.00, cost:6.00, emoji:'🫓', rating:5.0, pts:150, popular:true, calories:1100, stock:10, soldToday:0, available:true, active:true, order:21 },

  // ── SALCHIPAPAS ────────────────────────────────
  { id:'p22', cat:'Salchipapas', name:'Salchipapa Clásica', desc:'200grs de papa fritas, salchichas, queso de mano. Vegetales opcionales.', price:5.00, cost:2.00, emoji:'🍟', rating:4.7, pts:50, popular:false, calories:580, stock:30, soldToday:0, available:true, active:true, order:22 },
  { id:'p23', cat:'Salchipapas', name:'Salchipollo', desc:'200grs de papa fritas, 150grs de pollo, salchichas, queso de mano. Vegetales opcionales.', price:7.00, cost:2.80, emoji:'🍟', rating:4.8, pts:70, popular:true, calories:790, stock:25, soldToday:0, available:true, active:true, order:23 },
  { id:'p24', cat:'Salchipapas', name:'Salchicarne', desc:'200grs de papa fritas, 150grs de carne mechada, salchichas, queso de mano. Vegetales opcionales.', price:7.00, cost:2.80, emoji:'🍟', rating:4.8, pts:70, popular:false, calories:810, stock:25, soldToday:0, available:true, active:true, order:24 },
  { id:'p25', cat:'Salchipapas', name:'Salchi Lomipollo XL', desc:'350grs de papa fritas, 2 salchichas, 150grs de pollo, 150grs de lomito, 2 ruedas de queso cebú. Vegetales opcionales.', price:15.00, cost:6.00, emoji:'🍟', rating:4.9, pts:150, popular:true, calories:1250, stock:15, soldToday:0, available:true, active:true, order:25 },

  // ── TACOS ──────────────────────────────────────
  { id:'p26', cat:'Tacos', name:'Taco Pollo', desc:'Pan árabe, 250grs de pollo, 1/2 rueda de queso de mano, jamón ahumado, tocineta, vegetales, papas ralladas y salsas.', price:8.00, cost:3.20, emoji:'🌮', rating:4.7, pts:80, popular:false, calories:650, stock:20, soldToday:0, available:true, active:true, order:26 },
  { id:'p27', cat:'Tacos', name:'Taco Lomipollo', desc:'Pan árabe, 150grs de pollo, 150grs de lomito, 1/2 rueda de queso de mano, jamón ahumado, tocineta, vegetales, papas ralladas y salsas.', price:12.00, cost:4.80, emoji:'🌮', rating:4.9, pts:120, popular:true, calories:820, stock:15, soldToday:0, available:true, active:true, order:27 },

  // ── DOG MENÚ ───────────────────────────────────
  { id:'p28', cat:'Dog Menú', name:'Perro Clásico', desc:'Salchicha, queso de año, repollo, cebolla y papas ralladas.', price:3.00, cost:1.10, emoji:'🌭', rating:4.6, pts:30, popular:false, calories:380, stock:40, soldToday:0, available:true, active:true, order:28 },
  { id:'p29', cat:'Dog Menú', name:'Perro Especial', desc:'Salchicha, queso cebú, tocineta, repollo, cebolla y papas ralladas.', price:4.50, cost:1.80, emoji:'🌭', rating:4.7, pts:45, popular:true, calories:490, stock:35, soldToday:0, available:true, active:true, order:29 },
  { id:'p30', cat:'Dog Menú', name:'Perro con Pollo', desc:'Salchicha, 120grs de pollo, tocineta, queso de mano, queso de año, repollo, cebolla y papas ralladas.', price:6.50, cost:2.60, emoji:'🌭', rating:4.8, pts:65, popular:true, calories:680, stock:25, soldToday:0, available:true, active:true, order:30 },
  { id:'p31', cat:'Dog Menú', name:'Perro Polaco', desc:'Salchicha polaca, queso cebú, tocineta, repollo, cebolla y papas ralladas.', price:5.50, cost:2.20, emoji:'🌭', rating:4.8, pts:55, popular:false, calories:550, stock:25, soldToday:0, available:true, active:true, order:31 },
  { id:'p32', cat:'Dog Menú', name:'El Extasiado', desc:'Salchicha FRANKFURT, 120grs de pollo, tocineta, queso de año, repollo, cebolla y papas ralladas.', price:7.50, cost:3.00, emoji:'🌭', rating:4.9, pts:75, popular:true, calories:710, stock:20, soldToday:0, available:true, active:true, order:32 },
  { id:'p33', cat:'Dog Menú', name:'La Perra (Nuevo)', desc:'Pan de papa, salchicha, chuleta ahumada, cebolla caramelizada, repollo, zanahoria, papitas, queso de año y queso amarillo.', price:6.00, cost:2.40, emoji:'🌭', rating:5.0, pts:60, popular:true, calories:690, stock:20, soldToday:0, available:true, active:true, order:33 },

  // ── KIDS MENÚ / SNACKS ─────────────────────────
  { id:'p34', cat:'Kids Menú', name:'Servicio de Tequeños', desc:'5 unidades de tequeños acompañados con salsa.', price:4.00, cost:1.50, emoji:'🧀', rating:4.8, pts:40, popular:true, calories:410, stock:30, soldToday:0, available:true, active:true, order:34 },
  { id:'p35', cat:'Kids Menú', name:'Servicio de Tenders', desc:'150grs de tenders de pollo crujientes + 150grs de papas fritas.', price:6.00, cost:2.50, emoji:'🍗', rating:4.9, pts:60, popular:true, calories:680, stock:20, soldToday:0, available:true, active:true, order:35 },
  { id:'p36', cat:'Kids Menú', name:'Papas Fritas', desc:'Papas fritas clásicas, doradas y crujientes.', price:1.50, cost:0.50, emoji:'🍟', rating:4.7, pts:15, popular:false, calories:320, stock:50, soldToday:0, available:true, active:true, order:36 },

  // ── COMBOS ─────────────────────────────────────
  { id:'p37', cat:'Combos', name:'Combo Carne', desc:'4 hamburguesas sencillas con pan premium + 1 refresco retornable 1.25lts.', price:18.00, cost:8.00, emoji:'📦', rating:4.8, pts:180, popular:true, calories:2380, stock:15, soldToday:0, available:true, active:true, order:37 },
  { id:'p38', cat:'Combos', name:'Combo Pollo', desc:'4 hamburguesas de pollo sencillas con pan premium + 1 refresco retornable 1.25lts.', price:28.00, cost:12.00, emoji:'📦', rating:4.8, pts:280, popular:true, calories:2450, stock:15, soldToday:0, available:true, active:true, order:38 },
  { id:'p39', cat:'Combos', name:'Combo Perros', desc:'5 perros clásicos + 1 refresco retornable 1.25lts.', price:15.00, cost:6.00, emoji:'📦', rating:4.7, pts:150, popular:true, calories:2100, stock:20, soldToday:0, available:true, active:true, order:39 },

  // ── BEBIDAS ────────────────────────────────────
  { id:'p40', cat:'Bebidas', name:'Retornable 1.25lts', desc:'Refresco retornable 1.25 litros.', price:2.00, cost:0.80, emoji:'🥤', rating:4.6, pts:20, popular:false, calories:400, stock:50, soldToday:0, available:true, active:true, order:40 },
  { id:'p41', cat:'Bebidas', name:'Coca Cola 1.5lts', desc:'Refresco Coca Cola 1.5 litros.', price:3.00, cost:1.20, emoji:'🥤', rating:4.8, pts:30, popular:true, calories:580, stock:40, soldToday:0, available:true, active:true, order:41 },
  { id:'p42', cat:'Bebidas', name:'Coca Cola 2lts', desc:'Refresco Coca Cola 2.0 litros.', price:3.50, cost:1.40, emoji:'🥤', rating:4.9, pts:35, popular:true, calories:800, stock:40, soldToday:0, available:true, active:true, order:42 },
  { id:'p43', cat:'Bebidas', name:'Nestea 22oz', desc:'Nestea de limón helado en vaso de 22oz.', price:3.00, cost:0.90, emoji:'🥤', rating:4.9, pts:30, popular:true, calories:280, stock:30, soldToday:0, available:true, active:true, order:43 },
  { id:'p44', cat:'Bebidas', name:'Refresco 350ml', desc:'Refresco en lata o vaso de 350ml.', price:1.00, cost:0.40, emoji:'🥤', rating:4.5, pts:10, popular:false, calories:140, stock:60, soldToday:0, available:true, active:true, order:44 },
];

const SEED_SETTINGS = {
  businessName:    'Bocados Ciudad Ojeda',
  brandName:       'BOCADOS BURGUERS',
  brandLogo:       'logo_bocados.jpg',
  phone:           '0412-1643950',
  address:         'Av. Intercomunal, Ciudad Ojeda, Zulia',
  pagoMovilBank:   'Banesco (0134)',
  pagoMovilPhone:  '0412-1643950',
  pagoMovilHolder: 'BOCADOS BURGUERS',
  pagoMovilId:     'J-000000000',
  transferBank:    'Banesco',
  transferAccount: '01340000000000000000',
  transferName:    'BOCADOS BURGUERS',
  transferRIF:     'J-000000000',
  deliveryFee:     2.50,
  minOrderDelivery: 5.00,
  isOpen:          true,
  openHours:       '11:00 – 22:00',
  orderCounter:    4600,
  googleClientId:  '',
  loyaltyPtsPerDollar: 10,
  ptsRedemptionRate:   100,
};

const SEED_MODIFIERS = {
  'Burguer Menú': [
    { group:'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50','Cebolla Caramelizada +$0.50','Pepinillos +$0.50'],  prices:[1.0,0.5,0.5,0.5] },
    { group:'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin pepinillo','Sin lechuga','Sin salsas'],  prices:[0,0,0,0] },
  ],
  'Smash Burger': [
    { group:'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50','Cebolla Caramelizada +$0.50','Pepinillos +$0.50'],  prices:[1.0,0.5,0.5,0.5] },
    { group:'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin pepinillo','Sin lechuga','Sin salsas'],  prices:[0,0,0,0] },
  ],
  'Patacones': [
    { group:'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50'],  prices:[1.0,0.5] },
    { group:'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin lechuga','Sin salsas','Sin vegetales'],  prices:[0,0,0,0] },
  ],
  'Arepas Cabimeras': [
    { group:'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50'],  prices:[1.0,0.5] },
    { group:'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin lechuga','Sin salsas','Sin vegetales'],  prices:[0,0,0,0] },
  ],
  'Tacos': [
    { group:'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50'],  prices:[1.0,0.5] },
    { group:'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin lechuga','Sin salsas','Sin vegetales'],  prices:[0,0,0,0] },
  ],
  'Salchipapas': [
    { group:'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50'],  prices:[1.0,0.5] },
    { group:'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin lechuga','Sin salsas','Sin vegetales'],  prices:[0,0,0,0] },
  ],
  'Dog Menú': [
    { group:'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50','Cebolla Caramelizada +$0.50'],  prices:[1.0,0.5,0.5] },
    { group:'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin repollo','Sin salsas'],  prices:[0,0,0] },
  ],
};

const SEED_BRANCHES = [
  { id:'b1', name:'Las Morochas',   address:'Av. Intercomunal, Sector Las Morochas, Ciudad Ojeda', lat:10.2241, lng:-71.3068, dist:0.8,  wait:'15–20 min', open:true  },
  { id:'b2', name:'El Pozón',       address:'Av. Alonso de Ojeda, Sector El Pozón, Ciudad Ojeda',  lat:10.2189, lng:-71.3120, dist:2.2,  wait:'20–30 min', open:true  },
  { id:'b3', name:'Las Delicias',   address:'Av. Bolívar, Las Delicias, Ciudad Ojeda',             lat:10.2310, lng:-71.3005, dist:3.0,  wait:'25–35 min', open:false },
];

async function initDB() {
  // Always ensure settings have correct brand details and contact phone
  DB.setSetting({
    brandName: 'BOCADOS BURGUERS',
    brandLogo: 'logo_bocados.jpg',
    pagoMovilHolder: 'BOCADOS BURGUERS',
    transferName: 'BOCADOS BURGUERS',
    phone: '0412-1643950',
    pagoMovilPhone: '0412-1643950'
  });

  if (DB.isSeeded()) return;

  // Clear any legacy data from previous versions to avoid duplication
  DB.nuke();

  // Products
  SEED_PRODUCTS.forEach(p => DB.insert('products', p));

  // Branches
  SEED_BRANCHES.forEach(b => DB.upsert('branches', { id: b.id }, b));

  // Settings
  DB.setSetting(SEED_SETTINGS);

  // Admin user
  const h = async (s) => {
    try {
      if (window.crypto?.subtle) {
        const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s + 'qb_salt_2026'));
        return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2,'0')).join('');
      }
    } catch (e) {
      console.warn('[Auth] Error con crypto.subtle, usando fallback hash:', e);
    }
    let n = 5381;
    for (let i = 0; i < s.length; i++) n = ((n << 5) + n) ^ s.charCodeAt(i);
    return (n >>> 0).toString(16);
  };
  const adminHash = await h('Admin123!');

  DB.insert('users', {
    id: 'admin-001', name: 'Administrador', email: 'admin@quickbite.ve',
    phone: '0424-0000000', passwordHash: adminHash,
    role: 'admin', points: 0, tier: 'Admin',
    addresses: [], avatar: null, googleId: null, active: true,
  });

  // Seeding of mock orders and expenses disabled as requested to start with a clean database.
  // const T = Date.now();
  // const demoOrders = [...];
  // demoOrders.forEach(o => DB.insert('orders', o));
  // const expenses = [...];
  // expenses.forEach(e => DB.insert('expenses', e));

  // Seed default coupons
  const defaultCoupons = [
    { code: 'DESCUENTO10', discountPct: 10, minOrder: 5, active: true },
    { code: 'PROMO20', discountPct: 20, minOrder: 10, active: true },
    { code: 'FREE_SHIP', discountPct: 15, minOrder: 0, active: true }
  ];
  defaultCoupons.forEach(c => DB.insert('coupons', c));

  DB.markSeeded();
  console.log('✅ QuickBite DB v3 initialized');
}

// CATEGORIES and MODIFIERS for app.js use
const CATEGORIES = [...new Set(SEED_PRODUCTS.map(p => p.cat))];
const MODIFIERS_MAP = SEED_MODIFIERS;
const BRANCHES = SEED_BRANCHES;

const REWARDS = [
  { id:'r1', icon:'🥤', name:'Bebida Gratis',   desc:'Refresco o agua de tu elección completamente gratis.', ptsReq:300,  type:'free_product'  },
  { id:'r2', icon:'🍟', name:'Papas Gratis',    desc:'Papas fritas tamaño regular sin costo adicional.',     ptsReq:250,  type:'free_product'  },
  { id:'r3', icon:'💸', name:'15% OFF',         desc:'15% de descuento en tu próximo pedido.',               ptsReq:200,  type:'discount_pct'  },
  { id:'r4', icon:'🚗', name:'Envío Gratis',    desc:'Delivery sin costo en tu próximo pedido.',             ptsReq:150,  type:'free_delivery' },
  { id:'r5', icon:'🍔', name:'Burger Gratis',   desc:'Classic Burger totalmente gratis.',                    ptsReq:700,  type:'free_product'  },
  { id:'r6', icon:'🎂', name:'Postre Especial', desc:'Postre a elegir con tu próxima compra.',               ptsReq:500,  type:'free_product'  },
];

const PUSH_MESSAGES = [
  { icon:'🍔', title:'¡Pedido Recibido! ✅', text:'Tu pedido está siendo procesado.' },
  { icon:'🍳', title:'En preparación',       text:'Tu comida está siendo preparada con cariño 👨‍🍳' },
  { icon:'🛵', title:'¡En camino!',          text:'Tu repartidor ya viene. ETA: ~20 min 🚀' },
  { icon:'🔥', title:'Oferta Especial',      text:'¡20% OFF en tu próximo pedido hoy!' },
  { icon:'⭐', title:'¡Puntos por vencer!',  text:'Tus puntos expiran en 3 días. ¡Canjéalos!' },
];
