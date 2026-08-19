// ═══════════════════════════════════════════════════
//   Pizza House Club – Seed Data & DB Initialization v5.0
//   @pizzahouseclub · Pizzería Artesanal · Ciudad Ojeda, Zulia
// ═══════════════════════════════════════════════════
'use strict';

// Sube este número cada vez que se actualice SEED_PRODUCTS (nuevo menú,
// precios, categorías, etc). Los dispositivos que ya tenían datos guardados
// en el navegador detectan el cambio de versión y actualizan su catálogo de
// platos automáticamente, sin borrar pedidos, inventario ni configuración.
const PRODUCTS_SEED_VERSION = 10;

const SEED_PRODUCTS = [
  // ── PIZZAS ESPECIALES PHC ──────────────────────────────
  {
    id: 'phc01',
    image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Especiales PHC',
    name: 'Pizza House Club Especial',
    desc: 'Nuestra pizza insignia: salsa secreta de la casa, abundante mozzarella fundida, tocineta crujiente, jamón de pierna, queso amarillo, huevo, maíz dulce y lluvia de salsa especial PHC.',
    price: 15.00,
    cost: 5.20,
    emoji: '👑',
    rating: 5.0,
    pts: 150,
    popular: true,
    calories: 820,
    stock: 50,
    soldToday: 0,
    available: true,
    active: true,
    order: 1
  },
  {
    id: 'phc02',
    image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Especiales PHC',
    name: 'Pizza Pomodoro Pesto & Burrata',
    desc: 'Salsa pomodoro artesanal, mozzarella fresca fior di latte, tomates cherry confitados al romero, pesto genovés de albahaca fresca y toque cremoso de burrata.',
    price: 16.00,
    cost: 5.80,
    emoji: '🍅',
    rating: 4.9,
    pts: 160,
    popular: true,
    calories: 740,
    stock: 35,
    soldToday: 0,
    available: true,
    active: true,
    order: 2
  },
  {
    id: 'phc03',
    image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Especiales PHC',
    name: 'Pizza Zianinna Especial',
    desc: 'Auténtica salchicha italiana especiada, champiñones frescos salteados al ajillo, mozzarella fundida, cebolla caramelizada y orégano silvestre.',
    price: 14.50,
    cost: 4.90,
    emoji: '🍄',
    rating: 4.9,
    pts: 145,
    popular: true,
    calories: 780,
    stock: 40,
    soldToday: 0,
    available: true,
    active: true,
    order: 3
  },
  {
    id: 'phc04',
    image: 'https://images.unsplash.com/photo-1593560708920-61dd98c46a4e?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Especiales PHC',
    name: 'Pizza BBQ Bacon Burger',
    desc: 'Carne jugosa sazonada a la parrilla, tocineta ahumada crujiente, queso cheddar fundido, mozzarella dorada y reducción de salsa BBQ artesanal ahumada.',
    price: 15.00,
    cost: 5.30,
    emoji: '🥓',
    rating: 4.9,
    pts: 150,
    popular: true,
    calories: 890,
    stock: 40,
    soldToday: 0,
    available: true,
    active: true,
    order: 4
  },
  {
    id: 'phc05',
    image: 'https://images.unsplash.com/photo-1541745537411-b8046dc6d66c?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Especiales PHC',
    name: 'Pizza Carnívora Suprema',
    desc: 'Para amantes de la carne: jamón premium, pepperoni crocante, tocineta ahumada, salchicha italiana y carne molida sazonada sobre mozzarella fundida.',
    price: 16.50,
    cost: 6.00,
    emoji: '🥩',
    rating: 4.9,
    pts: 165,
    popular: true,
    calories: 920,
    stock: 35,
    soldToday: 0,
    available: true,
    active: true,
    order: 5
  },
  {
    id: 'phc06',
    image: 'https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Especiales PHC',
    name: 'Pizza Pollo Crispy & Cheddar',
    desc: 'Bocados de pechuga de pollo crispy empanizada, tocineta crujiente, baño de salsa cheddar suave, maíz dulce y toque de salsa de ajo PHC.',
    price: 14.00,
    cost: 4.80,
    emoji: '🍗',
    rating: 4.8,
    pts: 140,
    popular: false,
    calories: 830,
    stock: 35,
    soldToday: 0,
    available: true,
    active: true,
    order: 6
  },
  {
    id: 'phc07',
    image: 'https://images.unsplash.com/photo-1573821663912-569905455b1c?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Especiales PHC',
    name: 'Pizza 4 Quesos Trufada',
    desc: 'Exquisita combinación de Queso Mozzarella, Parmesano Reggiano curado, Queso Gorgonzola y Queso Gouda holandés con un toque de aceite de trufa blanca.',
    price: 15.50,
    cost: 5.50,
    emoji: '🧀',
    rating: 4.8,
    pts: 155,
    popular: false,
    calories: 790,
    stock: 30,
    soldToday: 0,
    available: true,
    active: true,
    order: 7
  },

  // ── PIZZAS TRADICIONALES ─────────────────────────────
  {
    id: 'phc08',
    image: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Tradicionales',
    name: 'Pepperoni Crunch Tradicional',
    desc: 'Doble capa de pepperoni americano crujiente horneado a la perfección, salsa de tomate natural y abundante queso mozzarella fundido.',
    price: 12.00,
    cost: 3.80,
    emoji: '🍕',
    rating: 4.9,
    pts: 120,
    popular: true,
    calories: 760,
    stock: 60,
    soldToday: 0,
    available: true,
    active: true,
    order: 8
  },
  {
    id: 'phc09',
    image: 'https://images.unsplash.com/photo-1604382354936-07c5d9983bd3?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Tradicionales',
    name: 'Margarita Clásica Napolitana',
    desc: 'Salsa de tomates madurados al sol con albahaca fresca, queso mozzarella fundido, aceite de oliva virgen extra y orégano.',
    price: 9.50,
    cost: 2.90,
    emoji: '🌿',
    rating: 4.8,
    pts: 95,
    popular: true,
    calories: 620,
    stock: 50,
    soldToday: 0,
    available: true,
    active: true,
    order: 9
  },
  {
    id: 'phc10',
    image: 'https://images.unsplash.com/photo-1534308983496-4fabb1a015ee?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Tradicionales',
    name: 'Jamón & Queso Tradicional',
    desc: 'Base de salsa de tomate de la casa, finas lonchas de jamón cocido seleccionado y doble queso mozzarella fundido.',
    price: 10.50,
    cost: 3.20,
    emoji: '🍕',
    rating: 4.7,
    pts: 105,
    popular: false,
    calories: 680,
    stock: 50,
    soldToday: 0,
    available: true,
    active: true,
    order: 10
  },
  {
    id: 'phc11',
    image: 'https://images.unsplash.com/photo-1594007654729-407eedc4be65?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Tradicionales',
    name: 'Fugazzeta Especial',
    desc: 'Generosa base de mozzarella, abundante cebolla salteada y caramelizada al orégano con toque de queso parmesano.',
    price: 11.00,
    cost: 3.40,
    emoji: '🧅',
    rating: 4.7,
    pts: 110,
    popular: false,
    calories: 700,
    stock: 40,
    soldToday: 0,
    available: true,
    active: true,
    order: 11
  },
  {
    id: 'phc12',
    image: 'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Tradicionales',
    name: 'Hawaiana Tropical Club',
    desc: 'Salsa de tomate casera, queso mozzarella fundido, jamón de pierna y trozos de piña caramelizada al horno.',
    price: 12.00,
    cost: 3.60,
    emoji: '🍍',
    rating: 4.6,
    pts: 120,
    popular: false,
    calories: 690,
    stock: 35,
    soldToday: 0,
    available: true,
    active: true,
    order: 12
  },
  {
    id: 'phc13',
    image: 'https://images.unsplash.com/photo-1576458088443-04a19bb13da6?w=600&auto=format&fit=crop&q=80',
    cat: 'Pizzas Tradicionales',
    name: 'Vegetariana Rústica',
    desc: 'Pimientos asados, champiñones frescos, maíz dulce, cebolla morada en aros, aceitunas negras, mozzarella y orégano.',
    price: 11.50,
    cost: 3.50,
    emoji: '🫑',
    rating: 4.7,
    pts: 115,
    popular: false,
    calories: 590,
    stock: 30,
    soldToday: 0,
    available: true,
    active: true,
    order: 13
  },

  // ── CLUB HOUSE & BURGERS ─────────────────────────────
  {
    id: 'phc14',
    image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=600&auto=format&fit=crop&q=80',
    cat: 'Club House & Burgers',
    name: 'Club House PHC Clásico',
    desc: 'Triple piso de pan brioche tostado con pechuga de pollo marinada a la plancha, jamón, queso amarillo derretido, tocineta crujiente, huevo frito, lechuga fresca, tomate y salsas de la casa. Servido con papas rústicas.',
    price: 11.00,
    cost: 3.90,
    emoji: '🥪',
    rating: 4.9,
    pts: 110,
    popular: true,
    calories: 880,
    stock: 40,
    soldToday: 0,
    available: true,
    active: true,
    order: 14
  },
  {
    id: 'phc15',
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80',
    cat: 'Club House & Burgers',
    name: 'Burger House Doble Smash',
    desc: 'Doble carne de res smash (180g) con costra dorada, doble queso cheddar fundido, tocineta crocante ahumada, pepinillos dulces y salsa secreta PHC en pan brioche artesanal con papas fritas.',
    price: 10.00,
    cost: 3.60,
    emoji: '🍔',
    rating: 4.9,
    pts: 100,
    popular: true,
    calories: 940,
    stock: 45,
    soldToday: 0,
    available: true,
    active: true,
    order: 15
  },
  {
    id: 'phc16',
    image: 'https://images.unsplash.com/photo-1625813506062-0aeb1d7a094b?w=600&auto=format&fit=crop&q=80',
    cat: 'Club House & Burgers',
    name: 'Crispy Chicken Club Burger',
    desc: 'Pechuga de pollo extra crujiente marinada, queso cheddar, tocineta ahumada, ensalada coleslaw fresca y salsa Honey Mustard en pan brioche con papas fritas.',
    price: 9.50,
    cost: 3.30,
    emoji: '🍔',
    rating: 4.8,
    pts: 95,
    popular: false,
    calories: 860,
    stock: 35,
    soldToday: 0,
    available: true,
    active: true,
    order: 16
  },

  // ── ALITAS & RIBS BBQ ────────────────────────────────
  {
    id: 'phc17',
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=600&auto=format&fit=crop&q=80',
    cat: 'Alitas & Ribs BBQ',
    name: 'BBQ Ribs Glaseadas (Costillas BBQ)',
    desc: 'Tiernas costillas de cerdo horneadas a fuego lento y caramelizadas con nuestra salsa BBQ especial ahumada. Acompañadas de papas rústicas y crema agria de queso.',
    price: 14.00,
    cost: 5.40,
    emoji: '🍖',
    rating: 4.9,
    pts: 140,
    popular: true,
    calories: 960,
    stock: 25,
    soldToday: 0,
    available: true,
    active: true,
    order: 17
  },
  {
    id: 'phc18',
    image: 'https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=600&auto=format&fit=crop&q=80',
    cat: 'Alitas & Ribs BBQ',
    name: 'Buffalo Wings Crispy (10 und)',
    desc: '10 alitas jugosas y extra crujientes bañadas en clásica salsa buffalo picante de la casa, servidas con bastones de apio y salsa blue cheese/ranch.',
    price: 9.00,
    cost: 3.20,
    emoji: '🍗',
    rating: 4.9,
    pts: 90,
    popular: true,
    calories: 680,
    stock: 40,
    soldToday: 0,
    available: true,
    active: true,
    order: 18
  },
  {
    id: 'phc19',
    image: 'https://images.unsplash.com/photo-1527477378408-1bc85d26e107?w=600&auto=format&fit=crop&q=80',
    cat: 'Alitas & Ribs BBQ',
    name: 'Honey Mustard Wings (10 und)',
    desc: '10 alitas crujientes glaseadas en deliciosa salsa de miel y mostaza dijon con sésamo tostado.',
    price: 9.00,
    cost: 3.20,
    emoji: '🍗',
    rating: 4.8,
    pts: 90,
    popular: false,
    calories: 710,
    stock: 30,
    soldToday: 0,
    available: true,
    active: true,
    order: 19
  },
  {
    id: 'phc20',
    image: 'https://images.unsplash.com/photo-1588767763782-b7b51a029ee8?w=600&auto=format&fit=crop&q=80',
    cat: 'Alitas & Ribs BBQ',
    name: 'Garlic Parmesan Wings (10 und)',
    desc: '10 alitas crujientes salteadas en mantequilla de ajo asado y bañadas con abundante queso parmesano rallado y perejil fresco.',
    price: 9.50,
    cost: 3.40,
    emoji: '🍗',
    rating: 4.9,
    pts: 95,
    popular: true,
    calories: 740,
    stock: 30,
    soldToday: 0,
    available: true,
    active: true,
    order: 20
  },

  // ── ENTRADAS, CALZONES & TEQUEÑOS ────────────────────
  {
    id: 'phc21',
    image: 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?w=600&auto=format&fit=crop&q=80',
    cat: 'Entradas & Calzones',
    name: 'Tequeños Gourmet PHC (8 und)',
    desc: '8 tequeños dorados y crujientes de masa hojaldrada rellenos de queso semiduro fundente con salsa tártara y dip de ajo casero.',
    price: 6.50,
    cost: 2.20,
    emoji: '🧀',
    rating: 4.9,
    pts: 65,
    popular: true,
    calories: 460,
    stock: 50,
    soldToday: 0,
    available: true,
    active: true,
    order: 21
  },
  {
    id: 'phc22',
    image: 'https://images.unsplash.com/photo-1585109649139-366815a0d713?w=600&auto=format&fit=crop&q=80',
    cat: 'Entradas & Calzones',
    name: 'Papas Rústicas PHC Especiales',
    desc: 'Canasta de papas fritas rústicas con piel, bañadas en salsa de queso cheddar fundido, tocineta crujiente picada y cebollín fresco.',
    price: 6.00,
    cost: 1.90,
    emoji: '🍟',
    rating: 4.8,
    pts: 60,
    popular: true,
    calories: 580,
    stock: 50,
    soldToday: 0,
    available: true,
    active: true,
    order: 22
  },
  {
    id: 'phc23',
    image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=80',
    cat: 'Entradas & Calzones',
    name: 'Calzone House Supremo',
    desc: 'Masa de pizza doblada y horneada a la leña rellena de queso mozzarella derretido, jamón, pepperoni, champiñones salteados y salsa pomodoro.',
    price: 11.00,
    cost: 3.80,
    emoji: '🥟',
    rating: 4.8,
    pts: 110,
    popular: true,
    calories: 780,
    stock: 30,
    soldToday: 0,
    available: true,
    active: true,
    order: 23
  },
  {
    id: 'phc24',
    image: 'https://images.unsplash.com/photo-1619860860774-1e2e17343432?w=600&auto=format&fit=crop&q=80',
    cat: 'Entradas & Calzones',
    name: 'Pan de Ajo Gratinado con Mozzarella',
    desc: 'Baguette artesanal tostada con mantequilla de ajo asado, perejil y gratinada con abundante queso mozzarella derretido.',
    price: 5.00,
    cost: 1.50,
    emoji: '🥖',
    rating: 4.7,
    pts: 50,
    popular: false,
    calories: 420,
    stock: 40,
    soldToday: 0,
    available: true,
    active: true,
    order: 24
  },
  {
    id: 'phc25',
    image: 'https://images.unsplash.com/photo-1531749668029-2db88e4276c7?w=600&auto=format&fit=crop&q=80',
    cat: 'Entradas & Calzones',
    name: 'Dedos de Mozzarella Crocantes (6 und)',
    desc: '6 bastones de queso mozzarella empanizados en panko crujiente, servidos calientes con salsa pomodoro marinara para sumergir.',
    price: 6.00,
    cost: 2.10,
    emoji: '🧀',
    rating: 4.8,
    pts: 60,
    popular: false,
    calories: 480,
    stock: 35,
    soldToday: 0,
    available: true,
    active: true,
    order: 25
  },

  // ── PASTAS & LASAGNAS ────────────────────────────────
  {
    id: 'phc26',
    image: 'https://images.unsplash.com/photo-1574894709920-11b28e7367e3?w=600&auto=format&fit=crop&q=80',
    cat: 'Pastas & Lasagnas',
    name: 'Lasagna Bolognese Tradicional Gratinada',
    desc: 'Capas de pasta artesanal intercaladas con abundante salsa bolognese de carne, salsa bechamel sedosa y gratinada con queso mozzarella y parmesano.',
    price: 11.50,
    cost: 4.10,
    emoji: '🍝',
    rating: 4.9,
    pts: 115,
    popular: true,
    calories: 780,
    stock: 30,
    soldToday: 0,
    available: true,
    active: true,
    order: 26
  },
  {
    id: 'phc27',
    image: 'https://images.unsplash.com/photo-1645112411341-6c4fd023714a?w=600&auto=format&fit=crop&q=80',
    cat: 'Pastas & Lasagnas',
    name: 'Fettuccine Alfredo con Pollo Grill',
    desc: 'Pasta fettuccine al dente en cremosa salsa Alfredo a base de crema de leche y queso parmesano, coronada con pechuga de pollo marinada a la plancha.',
    price: 11.00,
    cost: 3.80,
    emoji: '🍝',
    rating: 4.8,
    pts: 110,
    popular: false,
    calories: 740,
    stock: 25,
    soldToday: 0,
    available: true,
    active: true,
    order: 27
  },
  {
    id: 'phc28',
    image: 'https://images.unsplash.com/photo-1621996346565-e3d5d6281691?w=600&auto=format&fit=crop&q=80',
    cat: 'Pastas & Lasagnas',
    name: 'Penne 4 Quesos & Pomodoro',
    desc: 'Pasta corta penne con una mezcla fundente de 4 quesos selectos, un toque de salsa pomodoro y orégano fresco.',
    price: 10.50,
    cost: 3.50,
    emoji: '🧀',
    rating: 4.7,
    pts: 105,
    popular: false,
    calories: 690,
    stock: 25,
    soldToday: 0,
    available: true,
    active: true,
    order: 28
  },

  // ── COMBOS & PROMOCIONES ─────────────────────────────
  {
    id: 'phc29',
    image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600&auto=format&fit=crop&q=80',
    cat: 'Combos & Promos',
    name: 'Combo Club Pareja PHC',
    desc: '1 Pizza Mediana Especial (a elección) + 1 Ración de Tequeños Gourmet (6 und) + 2 Bebidas frías a elección.',
    price: 18.00,
    cost: 6.80,
    emoji: '🔥',
    rating: 5.0,
    pts: 180,
    popular: true,
    calories: 1400,
    stock: 30,
    soldToday: 0,
    available: true,
    active: true,
    order: 29
  },
  {
    id: 'phc30',
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=600&auto=format&fit=crop&q=80',
    cat: 'Combos & Promos',
    name: 'Combo Mega Familiar Club',
    desc: '2 Pizzas Grandes Tradicionales (Pepperoni o Jamón & Queso) + 1 Ración de Buffalo Wings (8 und) + 1 Refresco familiar 1.5L.',
    price: 28.00,
    cost: 10.50,
    emoji: '👑',
    rating: 5.0,
    pts: 280,
    popular: true,
    calories: 2300,
    stock: 20,
    soldToday: 0,
    available: true,
    active: true,
    order: 30
  },
  {
    id: 'phc31',
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600&auto=format&fit=crop&q=80',
    cat: 'Combos & Promos',
    name: 'Combo Burger & Pizza Solo',
    desc: '1 Pizza Personal Pepperoni + 1 Burger Smash Simple con Queso Cheddar + Papas Fritas Rústicas + 1 Refresco en lata.',
    price: 13.50,
    cost: 4.80,
    emoji: '🍔',
    rating: 4.9,
    pts: 135,
    popular: true,
    calories: 1180,
    stock: 25,
    soldToday: 0,
    available: true,
    active: true,
    order: 31
  },

  // ── BEBIDAS & CERVEZAS ───────────────────────────────
  {
    id: 'phc32',
    image: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&auto=format&fit=crop&q=80',
    cat: 'Bebidas & Cervezas',
    name: 'Coca-Cola 1.5 Litros',
    desc: 'Refresco familiar bien frío.',
    price: 3.00,
    cost: 1.40,
    emoji: '🥤',
    rating: 4.8,
    pts: 30,
    popular: true,
    calories: 210,
    stock: 60,
    soldToday: 0,
    available: true,
    active: true,
    order: 32
  },
  {
    id: 'phc33',
    image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=600&auto=format&fit=crop&q=80',
    cat: 'Bebidas & Cervezas',
    name: 'Nestea Durazno / Limón (Vaso 500ml)',
    desc: 'Té frío refrescante con hielo y rodaja de limón.',
    price: 2.00,
    cost: 0.60,
    emoji: '🍹',
    rating: 4.8,
    pts: 20,
    popular: true,
    calories: 120,
    stock: 80,
    soldToday: 0,
    available: true,
    active: true,
    order: 33
  },
  {
    id: 'phc34',
    image: 'https://images.unsplash.com/photo-1608270199920-f1c50e24177b?w=600&auto=format&fit=crop&q=80',
    cat: 'Bebidas & Cervezas',
    name: 'Cerveza Polar Light / Pilsen',
    desc: 'Botella de cerveza nacional bien fría vestida de novia.',
    price: 1.75,
    cost: 0.90,
    emoji: '🍺',
    rating: 4.9,
    pts: 18,
    popular: true,
    calories: 140,
    stock: 120,
    soldToday: 0,
    available: true,
    active: true,
    order: 34
  },
  {
    id: 'phc35',
    image: 'https://images.unsplash.com/photo-1618886614638-80e3c15009eb?w=600&auto=format&fit=crop&q=80',
    cat: 'Bebidas & Cervezas',
    name: 'Cerveza Solera Premium (Verde / Kriek)',
    desc: 'Botella de cerveza Solera premium extra fría.',
    price: 2.25,
    cost: 1.20,
    emoji: '🍻',
    rating: 4.9,
    pts: 22,
    popular: false,
    calories: 160,
    stock: 80,
    soldToday: 0,
    available: true,
    active: true,
    order: 35
  },
  {
    id: 'phc36',
    image: 'https://images.unsplash.com/photo-1613478223719-2ab802602423?w=600&auto=format&fit=crop&q=80',
    cat: 'Bebidas & Cervezas',
    name: 'Jugo Natural (Parchita / Fresa)',
    desc: 'Jugo natural de fruta fresca batido al momento.',
    price: 2.50,
    cost: 0.80,
    emoji: '🥤',
    rating: 4.8,
    pts: 25,
    popular: false,
    calories: 130,
    stock: 50,
    soldToday: 0,
    available: true,
    active: true,
    order: 36
  },
  {
    id: 'phc37',
    image: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=600&auto=format&fit=crop&q=80',
    cat: 'Bebidas & Cervezas',
    name: 'Agua Mineral 600ml',
    desc: 'Botella de agua mineral pura.',
    price: 1.00,
    cost: 0.35,
    emoji: '💧',
    rating: 4.5,
    pts: 10,
    popular: false,
    calories: 0,
    stock: 100,
    soldToday: 0,
    available: true,
    active: true,
    order: 37
  },

  // ── POSTRES ──────────────────────────────────────────
  {
    id: 'phc38',
    image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=600&auto=format&fit=crop&q=80',
    cat: 'Postres',
    name: 'Pizza Sweet Nutella & Fresas',
    desc: 'Masa dulce artesanal horneada, cubierta de abundante Nutella caliente, fresas frescas rebanadas y azúcar glas.',
    price: 8.50,
    cost: 2.80,
    emoji: '🍓',
    rating: 5.0,
    pts: 85,
    popular: true,
    calories: 680,
    stock: 25,
    soldToday: 0,
    available: true,
    active: true,
    order: 38
  },
  {
    id: 'phc39',
    image: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=600&auto=format&fit=crop&q=80',
    cat: 'Postres',
    name: 'Brownie con Helado & Fudge',
    desc: 'Brownie de chocolate caliente recién horneado con bola de helado de vainilla y sirope de chocolate oscuro.',
    price: 5.50,
    cost: 1.80,
    emoji: '🍫',
    rating: 4.9,
    pts: 55,
    popular: true,
    calories: 520,
    stock: 30,
    soldToday: 0,
    available: true,
    active: true,
    order: 39
  },
  {
    id: 'phc40',
    image: 'https://images.unsplash.com/photo-1587314168485-3236d6710814?w=600&auto=format&fit=crop&q=80',
    cat: 'Postres',
    name: 'Marquesa de Chocolate PHC',
    desc: 'Tradicional postre venezolano con capas de galleta María y suave crema de chocolate oscuro artesanal.',
    price: 4.50,
    cost: 1.40,
    emoji: '🍰',
    rating: 4.9,
    pts: 45,
    popular: false,
    calories: 440,
    stock: 30,
    soldToday: 0,
    available: true,
    active: true,
    order: 40
  }
];

const SEED_SETTINGS = {
  businessName:    'Pizza House Club',
  brandName:       'PIZZA HOUSE CLUB',
  brandLogo:       'img/logo_pizzahouseclub.svg',
  phone:           '0412-1648273',
  address:         'Ciudad Ojeda, Zulia, Venezuela',
  instagram:       '@pizzahouseclub',
  instagramUrl:    'https://www.instagram.com/pizzahouseclub/',
  pagoMovilBank:   'Banesco (0134)',
  pagoMovilPhone:  '0412-1648273',
  pagoMovilHolder: 'PIZZA HOUSE CLUB',
  pagoMovilId:     'J-501234567',
  transferBank:    'Banesco',
  transferAccount: '01340987654321098765',
  transferName:    'PIZZA HOUSE CLUB',
  transferRIF:     'J-501234567',
  deliveryFee:     2.50,
  minOrderDelivery: 6.00,
  isOpen:          true,
  openHours:       '12:00 – 23:30',
  orderCounter:    100,
  googleClientId:  '',
  loyaltyPtsPerDollar: 10,
  ptsRedemptionRate:   100,
};

const SEED_MODIFIERS = {
  'Pizzas Especiales PHC': [
    { group:'Borde Relleno', type:'add', options:['Borde relleno de Queso +$2.50', 'Borde relleno de Jamón y Queso +$3.00'], prices:[2.5, 3.0] },
    { group:'Extras', type:'add', options:['Extra Mozzarella +$1.50', 'Extra Tocineta +$1.50', 'Extra Pepperoni +$1.50', 'Salsa de Ajo PHC +$0.50'], prices:[1.5, 1.5, 1.5, 0.5] },
    { group:'Preferencias', type:'remove', options:['Sin cebolla', 'Sin orégano', 'Sin maíz', 'Masa extra tostada'], prices:[0, 0, 0, 0] },
  ],
  'Pizzas Tradicionales': [
    { group:'Borde Relleno', type:'add', options:['Borde relleno de Queso +$2.50', 'Borde relleno de Jamón y Queso +$3.00'], prices:[2.5, 3.0] },
    { group:'Extras', type:'add', options:['Extra Mozzarella +$1.50', 'Extra Pepperoni +$1.50', 'Champiñones +$1.00', 'Salsa de Ajo PHC +$0.50'], prices:[1.5, 1.5, 1.0, 0.5] },
    { group:'Preferencias', type:'remove', options:['Sin orégano', 'Sin cebolla', 'Masa delgada'], prices:[0, 0, 0] },
  ],
  'Club House & Burgers': [
    { group:'Extras', type:'add', options:['Extra Tocineta +$1.00', 'Extra Queso Cheddar +$1.00', 'Huevo frito extra +$0.80', 'Doble porción papas +$2.00'], prices:[1.0, 1.0, 0.8, 2.0] },
    { group:'Preferencias', type:'remove', options:['Sin pepinillos', 'Sin cebolla', 'Sin salsas'], prices:[0, 0, 0] },
  ],
  'Alitas & Ribs BBQ': [
    { group:'Salsas & Dips', type:'add', options:['Dip Blue Cheese Extra +$0.80', 'Salsa BBQ Ahumada Extra +$0.50', 'Salsa Buffalo Extra +$0.50', 'Salsa Tártara +$0.50'], prices:[0.8, 0.5, 0.5, 0.5] },
    { group:'Nivel de Picante', type:'remove', options:['Picante suave', 'Picante medio', 'Extra picante 🔥'], prices:[0, 0, 0] },
  ],
  'Entradas & Calzones': [
    { group:'Dips & Salsas', type:'add', options:['Salsa Tártara extra +$0.50', 'Salsa de Ajo PHC +$0.50', 'Queso Cheddar fundido +$1.00'], prices:[0.5, 0.5, 1.0] },
  ],
  'Pastas & Lasagnas': [
    { group:'Extras', type:'add', options:['Extra Queso Parmesano +$1.00', 'Pollo Grill Extra +$2.50', 'Pan con Ajo extra +$1.50'], prices:[1.0, 2.5, 1.5] },
  ],
  'Bebidas & Cervezas': [
    { group:'Sabor / Tipo', type:'remove', options:['Coca-Cola Original', 'Coca-Cola Zero', 'Pepsi', 'Nestea Durazno', 'Nestea Limón', 'Chinotto / 7Up', 'Kolita', 'Polar Light', 'Polar Pilsen', 'Solera Verde', 'Jugo Parchita', 'Jugo Fresa'], prices:[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
    { group:'Servicio', type:'remove', options:['Con hielo y limón 🍋', 'Vaso con hielo', 'Bien fría (sin vaso/hielo)', 'Al clima'], prices:[0, 0, 0, 0] },
  ],
  'Postres': [
    { group:'Adicionales', type:'add', options:['Extra Bola de Helado +$1.50', 'Extra Nutella caliente +$1.50', 'Extra Fresas frescas +$1.00', 'Lluvia de Maní tostado +$0.50'], prices:[1.5, 1.5, 1.0, 0.5] },
  ],
  'Combos & Promos': [
    { group:'Bebida del Combo', type:'remove', options:['Coca-Cola', 'Pepsi', 'Nestea Durazno', 'Nestea Limón', '7Up'], prices:[0, 0, 0, 0, 0] },
  ]
};

const SEED_BRANCHES = [
  { id:'b1', name:'Pizza House Club', address:'Av. 41 con Calle Vargas, Ciudad Ojeda, Zulia', lat:10.2241, lng:-71.3068, dist:0.0, wait:'20–30 min', open:true },
];

async function initDB() {
  // Always ensure settings have correct brand details and contact phone
  DB.setSetting({
    brandName:       'PIZZA HOUSE CLUB',
    businessName:    'Pizza House Club',
    brandLogo:       'img/logo_pizzahouseclub.svg',
    pagoMovilHolder: 'PIZZA HOUSE CLUB',
    transferName:    'PIZZA HOUSE CLUB',
    instagramUrl:    'https://www.instagram.com/pizzahouseclub/',
    address:         'Ciudad Ojeda, Zulia, Venezuela'
  });

  const currentProds = DB.all('products');
  const hasOldProds = currentProds.some(p => p.id && !p.id.startsWith('phc'));
  const needsReSeed = !DB.isSeeded() || currentProds.length === 0 || hasOldProds;

  if (needsReSeed) {
    // Clear any legacy data from previous versions
    DB.nuke();

    // Products (seed locally only, do not sync to Firestore on startup)
    SEED_PRODUCTS.forEach(p => DB.insert('products', p, false));

    // Branches
    SEED_BRANCHES.forEach(b => DB.upsert('branches', { id: b.id }, b, false));

    // Settings
    DB.setSetting(SEED_SETTINGS, false);
  }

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
  const adminHash = await h('123456');

  // Ensure clean users table
  const allUsers = DB.all('users') || [];
  allUsers.forEach(u => DB.remove('users', u.id, false));

  DB.insert('users', {
    id: 'admin-001', name: 'Administrador PHC', email: 'admin',
    phone: '0412-1648273', passwordHash: adminHash,
    role: 'admin', points: 0, tier: 'Admin',
    addresses: [], avatar: null, googleId: null, active: true,
  }, false);

  // Exact 1 Waiter and 1 Cook
  if (window.Auth && typeof Auth.registerStaffPin === 'function') {
    try { await Auth.registerStaffPin({ name: 'Mesero PHC', pin: '1234', role: 'waiter' }); } catch (e) {}
    try { await Auth.registerStaffPin({ name: 'Chef Pizzaiolo', pin: '5678', role: 'kitchen' }); } catch (e) {}
  }

  DB.setSetting('productsSeedVersion', PRODUCTS_SEED_VERSION, false);
  DB.markSeeded();
  console.log('🍕 Pizza House Club DB initialized with exact staff.');
}

(async () => {
  try {
    // Always update branding to Pizza House Club
    DB.setSetting({
      brandName:       'PIZZA HOUSE CLUB',
      businessName:    'Pizza House Club',
      brandLogo:       'img/logo_pizzahouseclub.svg',
      pagoMovilHolder: 'PIZZA HOUSE CLUB',
      transferName:    'PIZZA HOUSE CLUB',
      phone:           '0412-1648273',
      pagoMovilPhone:  '0412-1648273',
      instagram:       '@pizzahouseclub',
      instagramUrl:    'https://www.instagram.com/pizzahouseclub/',
      address:         'Ciudad Ojeda, Zulia, Venezuela'
    });

    const currentProductsVersion = DB.setting('productsSeedVersion');
    if (currentProductsVersion !== PRODUCTS_SEED_VERSION) {
      // Clean legacy products and update with fresh Pizza House Club catalog
      const oldProducts = DB.findAll('products') || [];
      oldProducts.forEach(p => {
        if (!SEED_PRODUCTS.some(sp => sp.id === p.id)) {
          DB.delete('products', p.id, false);
        }
      });
      SEED_PRODUCTS.forEach(p => DB.upsert('products', { id: p.id }, p, false));
      DB.setSetting('productsSeedVersion', PRODUCTS_SEED_VERSION, false);
      console.log(`🍕 Menú de Pizza House Club actualizado a la versión ${PRODUCTS_SEED_VERSION}`);
    }
  } catch (err) {
    console.warn('[Data Init Error]:', err);
  }
})();

// CATEGORIES and MODIFIERS for app use
const CATEGORIES = [...new Set(SEED_PRODUCTS.map(p => p.cat))];
const MODIFIERS_MAP = SEED_MODIFIERS;
const BRANCHES = SEED_BRANCHES;

const REWARDS = [
  { id:'r1', icon:'🥤', name:'Refresco 1.5L Gratis',  desc:'Refresco familiar gratis con tu próximo pedido.',      ptsReq:200,  type:'free_product'  },
  { id:'r2', icon:'🧀', name:'Tequeños Gratis',       desc:'Ración de tequeños gourmet gratis.',                   ptsReq:250,  type:'free_product'  },
  { id:'r3', icon:'💸', name:'15% Descuento',          desc:'15% de descuento en cualquier pizza especial.',        ptsReq:200,  type:'discount_pct'  },
  { id:'r4', icon:'🛵', name:'Delivery Gratis',        desc:'Envío gratis a toda Ciudad Ojeda.',                    ptsReq:150,  type:'free_delivery' },
  { id:'r5', icon:'🍕', name:'Pizza Pepperoni Gratis', desc:'1 Pizza Mediana Pepperoni Crunch totalmente gratis.',  ptsReq:650,  type:'free_product'  },
  { id:'r6', icon:'🍓', name:'Pizza Nutella Gratis',   desc:'Pizza Sweet Nutella & Fresas sin costo.',              ptsReq:450,  type:'free_product'  },
];

const PUSH_MESSAGES = [
  { icon:'🍕', title:'¡Pedido en el Horno! 🍕', text:'Tu pizza artesanal está entrando al horno de leña.' },
  { icon:'👨‍🍳', title:'Preparando con Pasión',  text:'Tus ingredientes frescos se están horneando.' },
  { icon:'🛵', title:'¡El repartidor va volando!', text:'Tu pedido de Pizza House Club va en camino caliente 🚀' },
  { icon:'🔥', title:'Promo del Club',          text:'¡15% OFF en pizzas especiales hoy!' },
  { icon:'⭐', title:'¡Puntos del Club!',        text:'Canjea tus puntos por pizzas y tequeños gratis.' },
];

if(typeof initDB !== 'undefined') window.initDB = initDB;
if(typeof MODIFIERS_MAP !== 'undefined') window.MODIFIERS_MAP = MODIFIERS_MAP;
if(typeof SEED_PRODUCTS !== 'undefined') window.SEED_PRODUCTS = SEED_PRODUCTS;
