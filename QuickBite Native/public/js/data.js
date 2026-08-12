// ═══════════════════════════════════════════
//   QuickBite – Mock Data
// ═══════════════════════════════════════════

const CATEGORIES = ['Burguer Menú','Smash Burger','Patacones','Arepas Cabimeras','Salchipapas','Tacos','Dog Menú','Kids Menú','Combos','Bebidas'];

const PRODUCTS = [
  // Burguer Menú
  { id:1, cat:'Burguer Menú', name:'Clásica Carne', desc:'100grs de carne, queso de mano, jamón ahumado, tomate, lechuga y papas ralladas.', price:4.50, emoji:'🍔', rating:4.8, pts:45, popular:true },
  { id:2, cat:'Burguer Menú', name:'Doble Carne', desc:'200grs de carne, doble cheddar, doble tocineta, tomate, lechuga y papas ralladas.', price:7.50, emoji:'🥩', rating:4.9, pts:75, popular:true },
  { id:3, cat:'Burguer Menú', name:'Clásica Pollo', desc:'150grs de pollo, queso cebú, jamón ahumado, tocineta, tomate, lechuga y papas ralladas.', price:7.00, emoji:'🍔', rating:4.7, pts:70, popular:false },
  { id:4, cat:'Burguer Menú', name:'Doble Pollo', desc:'300grs de pollo, rueda completa de queso de mano, jamón ahumado, tocineta, tomate, lechuga y papas ralladas.', price:9.00, emoji:'🍔', rating:4.8, pts:90, popular:false },
  { id:5, cat:'Burguer Menú', name:'Mixta', desc:'150grs de pollo, 100grs de carne, queso cebú, jamón ahumado, tocineta, tomate, lechuga y papas ralladas.', price:8.50, emoji:'🍔', rating:4.8, pts:85, popular:false },
  { id:6, cat:'Burguer Menú', name:'Lomipollo', desc:'150grs de pollo, 150grs de lomito, rueda completa de queso de mano, jamón ahumado, tomate, lechuga y papas ralladas.', price:10.00, emoji:'🍔', rating:4.9, pts:100, popular:true },
  { id:7, cat:'Burguer Menú', name:'Especial', desc:'300grs de pollo, 120gr de carne, rueda completa de queso de mano, jamón ahumado, tomate, lechuga y papas ralladas.', price:10.00, emoji:'🍔', rating:4.8, pts:100, popular:false },
  { id:8, cat:'Burguer Menú', name:'La Trifásica', desc:'200grs de pollo, 200gr de lomito, 120gr de carne, queso cebú, jamón ahumado, tomate, lechuga, tocineta y papas ralladas.', price:13.00, emoji:'🍔', rating:4.9, pts:130, popular:true },
  { id:9, cat:'Burguer Menú', name:'Crispy', desc:'200grs de pollo crispy, mayonesa, queso de mano, jamón ahumado, tocineta, lechuga, tomate y papas ralladas. Incluye papas fritas.', price:10.00, emoji:'🍔', rating:4.9, pts:100, popular:true },
  { id:10, cat:'Burguer Menú', name:'Sombrero', desc:'500grs de carne, 600grs de pollo, 4 ruedas de queso de mano, jamón ahumado, lechuga y papas ralladas. Incluye papas familiares y bebida 1.5lts.', price:38.00, emoji:'🤠', rating:5.0, pts:380, popular:true },

  // Smash Burger
  { id:11, cat:'Smash Burger', name:'Smash Clásica', desc:'Pan de papa, 120grs de carne, cheddar kraft, tocineta, cebolla, pepinillos y salsa tasty. Incluye papas fritas.', price:7.00, emoji:'🍔', rating:4.8, pts:70, popular:true },
  { id:12, cat:'Smash Burger', name:'Smash Doble Cheese', desc:'Pan de papa, doble carne, doble cheddar kraft, doble tocineta, cebolla, pepinillos y salsa tasty. Incluye papas fritas.', price:9.00, emoji:'🍔', rating:4.9, pts:90, popular:true },
  { id:13, cat:'Smash Burger', name:'Smash Crispy', desc:'Pan de papa, 200gr de pollo crispy, cheddar kraft, tocineta, cebolla, pepinillos y salsa tasty. Incluye papas fritas.', price:10.00, emoji:'🍔', rating:4.7, pts:100, popular:false },
  { id:14, cat:'Smash Burger', name:'Smash Golden', desc:'Pan de papa, 150grs de pollo, 1 chuleta ahumada, cheddar kraft, tocineta, cebolla, pepinillos y salsa tasty. Incluye papas fritas.', price:10.00, emoji:'🍔', rating:4.8, pts:100, popular:false },

  // Patacones
  { id:15, cat:'Patacones', name:'Patacón de Carne', desc:'Doble patacón, 150grs de carne mechada, 1/2 rueda de queso de mano, jamón ahumado, huevo, queso de año, vegetales y salsa.', price:7.00, emoji:'🍌', rating:4.8, pts:70, popular:true },
  { id:16, cat:'Patacones', name:'Patacón de Pollo', desc:'Doble patacón, 200grs de pollo, 1/2 rueda de queso de mano, jamón ahumado, huevo, queso de año, vegetales y salsa.', price:8.00, emoji:'🍌', rating:4.7, pts:80, popular:false },
  { id:17, cat:'Patacones', name:'Patacón Mixto', desc:'Doble patacón, 150grs de pollo, 150grs de carne mechada, 1/2 rueda de queso de mano, jamón ahumado, tocineta, huevo, queso de año, vegetales y salsa.', price:10.00, emoji:'🍌', rating:4.9, pts:100, popular:true },
  { id:18, cat:'Patacones', name:'Patacón de Lomipollo', desc:'Doble patacón, 150grs de lomito, 150grs de pollo, 1/2 rueda de queso de mano, jamón ahumado, tocineta, huevo, queso de año, vegetales y salsa.', price:11.00, emoji:'🍌', rating:4.9, pts:110, popular:true },

  // Arepas Cabimeras
  { id:19, cat:'Arepas Cabimeras', name:'Arepa de Carne', desc:'Arepa frita, 150gr de carne mechada, queso de mano, jamón ahumado, queso de año, huevo, ensalada y salsas.', price:7.00, emoji:'🫓', rating:4.8, pts:70, popular:true },
  { id:20, cat:'Arepas Cabimeras', name:'Arepa de Pollo', desc:'Arepa frita, 150grs de pollo a la plancha, queso de mano, jamón ahumado, queso de año, huevo, ensalada y salsas.', price:7.00, emoji:'🫓', rating:4.7, pts:70, popular:false },
  { id:21, cat:'Arepas Cabimeras', name:'Arepón Lomipollo', desc:'Doble arepa frita, 150grs de pollo, 150grs de lomito, 1/2 rueda de queso de mano, jamón ahumado, tocineta, queso de año, huevo, ensalada y salsas.', price:15.00, emoji:'🫓', rating:5.0, pts:150, popular:true },

  // Salchipapas
  { id:22, cat:'Salchipapas', name:'Salchipapa Clásica', desc:'200grs de papa fritas, salchichas, queso de mano. Vegetales opcionales.', price:5.00, emoji:'🍟', rating:4.7, pts:50, popular:false },
  { id:23, cat:'Salchipapas', name:'Salchipollo', desc:'200grs de papa fritas, 150grs de pollo, salchichas, queso de mano. Vegetales opcionales.', price:7.00, emoji:'🍟', rating:4.8, pts:70, popular:true },
  { id:24, cat:'Salchipapas', name:'Salchicarne', desc:'200grs de papa fritas, 150grs de carne mechada, salchichas, queso de mano. Vegetales opcionales.', price:7.00, emoji:'🍟', rating:4.8, pts:70, popular:false },
  { id:25, cat:'Salchipapas', name:'Salchi Lomipollo XL', desc:'350grs de papa fritas, 2 salchichas, 150grs de pollo, 150grs de lomito, 2 ruedas de queso cebú. Vegetales opcionales.', price:15.00, emoji:'🍟', rating:4.9, pts:150, popular:true },

  // Tacos
  { id:26, cat:'Tacos', name:'Taco Pollo', desc:'Pan árabe, 250grs de pollo, 1/2 rueda de queso de mano, jamón ahumado, tocineta, vegetales, papas ralladas y salsas.', price:8.00, emoji:'🌮', rating:4.7, pts:80, popular:false },
  { id:27, cat:'Tacos', name:'Taco Lomipollo', desc:'Pan árabe, 150grs de pollo, 150grs de lomito, 1/2 rueda de queso de mano, jamón ahumado, tocineta, vegetales, papas ralladas y salsas.', price:12.00, emoji:'🌮', rating:4.9, pts:120, popular:true },

  // Dog Menú
  { id:28, cat:'Dog Menú', name:'Perro Clásico', desc:'Salchicha, queso de año, repollo, cebolla y papas ralladas.', price:3.00, emoji:'🌭', rating:4.6, pts:30, popular:false },
  { id:29, cat:'Dog Menú', name:'Perro Especial', desc:'Salchicha, queso cebú, tocineta, repollo, cebolla y papas ralladas.', price:4.50, emoji:'🌭', rating:4.7, pts:45, popular:true },
  { id:30, cat:'Dog Menú', name:'Perro con Pollo', desc:'Salchicha, 120grs de pollo, tocineta, queso de mano, queso de año, repollo, cebolla y papas ralladas.', price:6.50, emoji:'🌭', rating:4.8, pts:65, popular:true },
  { id:31, cat:'Dog Menú', name:'Perro Polaco', desc:'Salchicha polaca, queso cebú, tocineta, repollo, cebolla y papas ralladas.', price:5.50, emoji:'🌭', rating:4.8, pts:55, popular:false },
  { id:32, cat:'Dog Menú', name:'El Extasiado', desc:'Salchicha FRANKFURT, 120grs de pollo, tocineta, queso de año, repollo, cebolla y papas ralladas.', price:7.50, emoji:'🌭', rating:4.9, pts:75, popular:true },
  { id:33, cat:'Dog Menú', name:'La Perra (Nuevo)', desc:'Pan de papa, salchicha, chuleta ahumada, cebolla caramelizada, repollo, zanahoria, papitas, queso de año y queso amarillo.', price:6.00, emoji:'🌭', rating:5.0, pts:60, popular:true },

  // Kids Menú
  { id:34, cat:'Kids Menú', name:'Servicio de Tequeños', desc:'5 unidades de tequeños acompañados con salsa.', price:4.00, emoji:'🧀', rating:4.8, pts:40, popular:true },
  { id:35, cat:'Kids Menú', name:'Servicio de Tenders', desc:'150grs de tenders de pollo crujientes + 150grs de papas fritas.', price:6.00, emoji:'🍗', rating:4.9, pts:60, popular:true },
  { id:36, cat:'Kids Menú', name:'Papas Fritas', desc:'Papas fritas clásicas, doradas y crujientes.', price:1.50, emoji:'🍟', rating:4.7, pts:15, popular:false },

  // Combos
  { id:37, cat:'Combos', name:'Combo Carne', desc:'4 hamburguesas sencillas con pan premium + 1 refresco retornable 1.25lts.', price:18.00, emoji:'📦', rating:4.8, pts:180, popular:true },
  { id:38, cat:'Combos', name:'Combo Pollo', desc:'4 hamburguesas de pollo sencillas con pan premium + 1 refresco retornable 1.25lts.', price:28.00, emoji:'📦', rating:4.8, pts:280, popular:true },
  { id:39, cat:'Combos', name:'Combo Perros', desc:'5 perros clásicos + 1 refresco retornable 1.25lts.', price:15.00, emoji:'📦', rating:4.7, pts:150, popular:true },

  // Bebidas
  { id:40, cat:'Bebidas', name:'Retornable 1.25lts', desc:'Refresco retornable 1.25 litros.', price:2.00, emoji:'🥤', rating:4.6, pts:20, popular:false },
  { id:41, cat:'Bebidas', name:'Coca Cola 1.5lts', desc:'Refresco Coca Cola 1.5 litros.', price:3.00, emoji:'🥤', rating:4.8, pts:30, popular:true },
  { id:42, cat:'Bebidas', name:'Coca Cola 2lts', desc:'Refresco Coca Cola 2.0 litros.', price:3.50, emoji:'🥤', rating:4.9, pts:35, popular:true },
  { id:43, cat:'Bebidas', name:'Nestea 22oz', desc:'Nestea de limón helado en vaso de 22oz.', price:3.00, emoji:'🥤', rating:4.9, pts:30, popular:true },
  { id:44, cat:'Bebidas', name:'Refresco 350ml', desc:'Refresco en lata o vaso de 350ml.', price:1.00, emoji:'🥤', rating:4.5, pts:10, popular:false },
];

const MODIFIERS_MAP = {
  'Burguer Menú': [
    { group: 'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50','Cebolla Caramelizada +$0.50','Pepinillos +$0.50'], prices:[1.0,0.5,0.5,0.5] },
    { group: 'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin pepinillo','Sin lechuga','Sin salsas'],  prices:[0,0,0,0] },
  ],
  'Smash Burger': [
    { group: 'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50','Cebolla Caramelizada +$0.50','Pepinillos +$0.50'], prices:[1.0,0.5,0.5,0.5] },
    { group: 'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin pepinillo','Sin lechuga','Sin salsas'],  prices:[0,0,0,0] },
  ],
  'Patacones': [
    { group: 'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50'], prices:[1.0,0.5] },
    { group: 'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin lechuga','Sin salsas','Sin vegetales'], prices:[0,0,0,0] },
  ],
  'Arepas Cabimeras': [
    { group: 'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50'], prices:[1.0,0.5] },
    { group: 'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin lechuga','Sin salsas','Sin vegetales'], prices:[0,0,0,0] },
  ],
  'Tacos': [
    { group: 'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50'], prices:[1.0,0.5] },
    { group: 'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin lechuga','Sin salsas','Sin vegetales'], prices:[0,0,0,0] },
  ],
  'Salchipapas': [
    { group: 'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50'], prices:[1.0,0.5] },
    { group: 'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin lechuga','Sin salsas','Sin vegetales'], prices:[0,0,0,0] },
  ],
  'Dog Menú': [
    { group: 'Extras',           type:'add',    options:['Queso de mano +$1.00','Tocineta +$0.50','Cebolla Caramelizada +$0.50'], prices:[1.0,0.5,0.5] },
    { group: 'Sin ingredientes', type:'remove', options:['Sin cebolla','Sin repollo','Sin salsas'], prices:[0,0,0] },
  ],
};

const REWARDS = [
  { id:'r1', icon:'🥤', name:'Bebida Gratis', desc:'Refresco o agua de tu elección completamente gratis.', ptsReq:500, type:'free_product' },
  { id:'r2', icon:'🍟', name:'Papas Gratis', desc:'Papas fritas tamaño regular sin costo adicional.', ptsReq:400, type:'free_product' },
  { id:'r3', icon:'💸', name:'15% OFF', desc:'15% de descuento en tu próximo pedido, sin límite de compra.', ptsReq:300, type:'discount_pct' },
  { id:'r4', icon:'🍔', name:'Burger Gratis', desc:'Classic Burger totalmente gratis en tu siguiente visita.', ptsReq:900, type:'free_product' },
  { id:'r5', icon:'🚗', name:'Envío Gratis', desc:'Delivery sin costo en tu próximo pedido.', ptsReq:200, type:'free_delivery' },
  { id:'r6', icon:'🎂', name:'Postre Gratis', desc:'Sundae o postre a elegir con tu compra.', ptsReq:600, type:'free_product' },
];

const BRANCHES = [
  { id:'b1', name:'Sector Las Morochas', address:'Av. Intercomunal, Sector Las Morochas', dist:0.8, wait:'15–20 min', open:true },
  { id:'b2', name:'El Pozón', address:'Av. Alonso de Ojeda, Sector El Pozón', dist:2.4, wait:'20–30 min', open:true },
  { id:'b3', name:'Las Delicias', address:'Av. Bolívar, Las Delicias', dist:3.1, wait:'25–35 min', open:true },
];

const PAST_ORDERS = [
  { id:'QB-4521', items:'Classic Burger + Papas + Refresco', total:14.90, emoji:'🍔', status:'delivered', date:'28 Feb 2026', pts:149 },
  { id:'QB-4389', items:'Combo BBQ Doble + Sundae', total:24.40, emoji:'🥩', status:'delivered', date:'22 Feb 2026', pts:244 },
  { id:'QB-4201', items:'Nuggets x8 + Malteada x2', total:18.30, emoji:'🐔', status:'delivered', date:'15 Feb 2026', pts:183 },
];

const LOYALTY_HISTORY = [
  { type:'earn', icon:'🍔', desc:'Pedido #QB-4521', date:'28 Feb', pts:+149 },
  { type:'earn', icon:'🍔', desc:'Pedido #QB-4389', date:'22 Feb', pts:+244 },
  { type:'spend', icon:'🎁', desc:'Canje: 15% OFF', date:'20 Feb', pts:-300 },
  { type:'earn', icon:'🍔', desc:'Pedido #QB-4201', date:'15 Feb', pts:+183 },
  { type:'earn', icon:'⭐', desc:'Bono bienvenida', date:'01 Feb', pts:+150 },
];

const PUSH_MESSAGES = [
  { icon:'🍔', title:'¡Pedido Recibido! ✅', text:'Tu pedido #QB-4588 está siendo procesado.' },
  { icon:'🍳', title:'En preparación', text:'Tu comida está siendo preparada con amor 👨‍🍳' },
  { icon:'🛵', title:'¡En camino!', text:'Carlos ya viene con tu pedido. ETA: 18 min 🚀' },
  { icon:'🔥', title:'Oferta cerca de ti', text:'Estás a 200m del local. ¡20% OFF ahora!' },
  { icon:'⭐', title:'¡Puntos por vencer!', text:'Tus 500 puntos expiran en 3 días. ¡Canjéalos!' },
];
