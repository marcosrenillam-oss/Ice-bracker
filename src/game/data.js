// All game content: ingredients, recipes, districts, truck upgrades and cosmetics, customers and goals.

// Rice and nori are unlimited staples; everything else is bought at the market.
export const INGREDIENTS = {
  rice:     { name: 'Arroz',       color: '#FFF9F0', cost: 0, staple: true },
  nori:     { name: 'Alga nori',   color: '#24412F', cost: 0, staple: true },
  salmon:   { name: 'Salmón',      color: '#FF8E5E', cost: 3 },
  cucumber: { name: 'Pepino',      color: '#5DB34A', cost: 1 },
  tuna:     { name: 'Atún',        color: '#D93A4E', cost: 4 },
  tamago:   { name: 'Tamago',      color: '#FFD447', cost: 2 },
  shrimp:   { name: 'Gamba',       color: '#FF9C7A', cost: 3 },
  avocado:  { name: 'Aguacate',    color: '#B5D65A', cost: 2 },
  crab:     { name: 'Surimi',      color: '#F25C54', cost: 2 },
  cheese:   { name: 'Queso crema', color: '#FFFDF6', cost: 2 },
  ikura:    { name: 'Huevas',      color: '#FF6A1A', cost: 5 },
  eel:      { name: 'Anguila',     color: '#7A3E1D', cost: 6 },
};
export const BIN_ORDER = ['salmon', 'cucumber', 'tuna', 'tamago', 'shrimp', 'avocado', 'crab', 'cheese', 'ikura', 'eel'];

// kind: form = tap the board, roll = swipe up then slice, slice = slice only, station = poured at a station
export const RECIPES = {
  onigiri:       { name: 'Onigiri',             kind: 'form',  ing: ['rice', 'nori'], price: 6, learn: 0 },
  nigiri_salmon: { name: 'Nigiri de salmón',    kind: 'form',  ing: ['rice', 'salmon'], price: 10, learn: 0 },
  maki_cucumber: { name: 'Maki de pepino',      kind: 'roll',  ing: ['nori', 'rice', 'cucumber'], price: 9, learn: 0 },
  tea:           { name: 'Té verde',            kind: 'station', station: 'tea', ing: [], price: 4, learn: 0 },
  maki_salmon:   { name: 'Maki de salmón',      kind: 'roll',  ing: ['nori', 'rice', 'salmon'], price: 12, learn: 30, rep: 0 },
  nigiri_tuna:   { name: 'Nigiri de atún',      kind: 'form',  ing: ['rice', 'tuna'], price: 12, learn: 50, rep: 0 },
  nigiri_tamago: { name: 'Nigiri de tamago',    kind: 'form',  ing: ['rice', 'tamago', 'nori'], price: 9, learn: 40, rep: 5 },
  miso:          { name: 'Sopa de miso',        kind: 'station', station: 'miso', ing: [], price: 6, learn: 60, rep: 8 },
  nigiri_ebi:    { name: 'Nigiri de gamba',     kind: 'form',  ing: ['rice', 'shrimp'], price: 11, learn: 70, rep: 12 },
  sashimi:       { name: 'Sashimi variado',     kind: 'slice', ing: ['salmon', 'tuna'], price: 16, learn: 100, rep: 18 },
  temaki:        { name: 'Temaki de salmón',    kind: 'form',  ing: ['nori', 'rice', 'salmon', 'avocado'], price: 15, learn: 110, rep: 25 },
  california:    { name: 'California roll',     kind: 'roll',  ing: ['nori', 'rice', 'crab', 'avocado', 'cucumber'], price: 18, learn: 140, rep: 32, ura: true },
  philly:        { name: 'Philadelphia roll',   kind: 'roll',  ing: ['nori', 'rice', 'salmon', 'cheese'], price: 16, learn: 130, rep: 40, ura: true },
  gunkan:        { name: 'Gunkan de huevas',    kind: 'form',  ing: ['rice', 'nori', 'ikura'], price: 17, learn: 170, rep: 55 },
  ebi_roll:      { name: 'Ebi tempura roll',    kind: 'roll',  ing: ['nori', 'rice', 'shrimp', 'avocado'], price: 17, learn: 160, rep: 70, ura: true },
  unagi:         { name: 'Nigiri de anguila',   kind: 'form',  ing: ['rice', 'eel', 'nori'], price: 18, learn: 220, rep: 90 },
  dragon:        { name: 'Dragon roll',         kind: 'roll',  ing: ['nori', 'rice', 'shrimp', 'cucumber', 'eel', 'avocado'], price: 28, learn: 300, rep: 120, ura: true },
};
export const STARTER_RECIPES = ['onigiri', 'nigiri_salmon', 'maki_cucumber', 'tea'];

const key = (arr) => [...arr].sort().join('+');
const BY_KEY = {};
for (const [id, r] of Object.entries(RECIPES)) if (r.ing.length) BY_KEY[key(r.ing)] = id;
// Which recipe (if any) a pile of ingredients on the board makes, ignoring order.
export function matchRecipe(items) { return BY_KEY[key(items)] || null; }
// Could more ingredients still turn this pile into the given recipe?
export function isPartialOf(items, recipeId) {
  const need = [...RECIPES[recipeId].ing];
  for (const it of items) { const i = need.indexOf(it); if (i < 0) return false; need.splice(i, 1); }
  return true;
}

export const DISTRICTS = [
  { id: 'parque', name: 'Parque Sakura', rep: 0, fuel: 0, tip: 1, rate: 1, drive: 14, theme: 'sakura',
    blurb: 'Paseantes tranquilos bajo los cerezos. Pedidos sencillos.', species: ['cat', 'bear', 'rabbit', 'panda', 'dog', 'deer', 'bird'],
    fav: ['onigiri', 'nigiri_salmon', 'maki_cucumber', 'tea', 'nigiri_tamago', 'miso'] },
  { id: 'puerto', name: 'Puerto Kaigan', rep: 15, fuel: 12, tip: 1.25, rate: 1.05, drive: 17, theme: 'harbor',
    blurb: 'Marineros con hambre de pescado. Aman el atún y el sashimi.', species: ['penguin', 'cat', 'bear', 'fox', 'pig', 'big'],
    fav: ['nigiri_tuna', 'sashimi', 'maki_salmon', 'miso', 'nigiri_ebi', 'unagi'] },
  { id: 'campus', name: 'Campus Bambú', rep: 35, fuel: 10, tip: 0.95, rate: 1.4, drive: 16, theme: 'campus',
    blurb: 'Estudiantes con prisa: muchos clientes, propinas justas.', species: ['rabbit', 'panda', 'fox', 'cat', 'monkey', 'dog', 'deer'],
    fav: ['onigiri', 'maki_cucumber', 'maki_salmon', 'california', 'temaki', 'tea'] },
  { id: 'playa', name: 'Playa Coral', rep: 65, fuel: 18, tip: 1.35, rate: 1.15, drive: 20, theme: 'beach',
    blurb: 'Surfistas al atardecer. Temakis, gunkan y bebidas frías.', species: ['fox', 'penguin', 'rabbit', 'bear', 'monkey', 'bird', 'bigcat'],
    fav: ['temaki', 'gunkan', 'california', 'tea', 'ebi_roll', 'nigiri_ebi'] },
  { id: 'festival', name: 'Festival de Faroles', rep: 15, fuel: 15, tip: 1.5, rate: 1.5, drive: 15, theme: 'festival', night: true, festival: true,
    blurb: 'Noche de festival junto al mar. Un camión rival compite por la clientela: véndele más que él.', species: ['cat', 'rabbit', 'fox', 'panda', 'bear', 'penguin', 'pig', 'bigcat', 'big', 'dog'],
    fav: ['onigiri', 'nigiri_salmon', 'maki_salmon', 'tea', 'temaki', 'california', 'miso'] },
  { id: 'neon', name: 'Barrio Neón', rep: 110, fuel: 25, tip: 1.7, rate: 1.2, drive: 22, theme: 'neon', night: true,
    blurb: 'Noche de letreros y clientes exigentes que pagan muy bien.', species: ['cat', 'fox', 'panda', 'penguin', 'bigcat', 'monkey'],
    fav: ['dragon', 'philly', 'unagi', 'gunkan', 'sashimi', 'ebi_roll'] },
];
export const isFestivalDay = (day) => day >= 3 && day % 4 === 3;
export const districtById = (id) => DISTRICTS.find((d) => d.id === id) || DISTRICTS[0];

export const UPGRADES = {
  knife:   { name: 'Cuchillo yanagiba',  desc: ['4 cortes por rollo', '3 cortes por rollo', '2 cortes por rollo'], cost: [90, 220], icon: 'knife' },
  tray:    { name: 'Barra de pase',      desc: ['2 platos listos', '3 platos listos', '4 platos listos'], cost: [110, 280], icon: 'tray' },
  speaker: { name: 'Radio lo-fi',        desc: ['Paciencia normal', 'Paciencia +15%', 'Paciencia +30%'], cost: [100, 240], icon: 'radio' },
  fridge:  { name: 'Nevera',             desc: ['Hasta 15 de cada', 'Hasta 30 de cada', 'Hasta 50 de cada'], cost: [80, 200], icon: 'fridge' },
  lantern: { name: 'Farolillos',         desc: ['Propinas normales', 'Propinas +12%', 'Propinas +25%'], cost: [130, 320], icon: 'lantern' },
  sign:    { name: 'Cartel luminoso',    desc: ['Clientes normales', 'Más clientes +15%', 'Más clientes +30%'], cost: [120, 300], icon: 'sign' },
};
export const upg = {
  cuts: (l) => [4, 3, 2][l],
  tray: (l) => [2, 3, 4][l],
  patience: (l) => [1, 1.15, 1.3][l],
  cap: (l) => [15, 30, 50][l],
  tip: (l) => [1, 1.12, 1.25][l],
  rate: (l) => [1, 1.15, 1.3][l],
};

// Cosmetics. Each equipped item adds charm, which brings slightly more and slightly calmer customers.
export const COSMETICS = {
  paint: [
    { id: 'mint',    name: 'Menta',       color: '#8FD9C2', cost: 0, charm: 0 },
    { id: 'butter',  name: 'Mantequilla', color: '#FFD98A', cost: 60, charm: 1 },
    { id: 'sakura',  name: 'Sakura',      color: '#FFB3C7', cost: 80, charm: 1 },
    { id: 'sky',     name: 'Cielo',       color: '#8FC6FF', cost: 80, charm: 1 },
    { id: 'wasabi',  name: 'Wasabi',      color: '#A6D13A', cost: 100, charm: 2 },
    { id: 'maguro',  name: 'Maguro',      color: '#E8455B', cost: 140, charm: 2 },
    { id: 'goma',    name: 'Sésamo negro', color: '#2F3437', cost: 180, charm: 3 },
  ],
  awning: [
    { id: 'red',     name: 'Rayas rojas',   a: '#E8455B', b: '#FFF9F0', pat: 'stripe', cost: 0, charm: 0 },
    { id: 'green',   name: 'Rayas wasabi',  a: '#5FA33A', b: '#FFF9F0', pat: 'stripe', cost: 50, charm: 1 },
    { id: 'navy',    name: 'Marinero',      a: '#2B4C7E', b: '#FFF9F0', pat: 'stripe', cost: 70, charm: 1 },
    { id: 'wave',    name: 'Olas seigaiha', a: '#3A7CA5', b: '#DDEFF7', pat: 'wave', cost: 120, charm: 2 },
    { id: 'dots',    name: 'Lunares',       a: '#FFB3C7', b: '#E8455B', pat: 'dots', cost: 110, charm: 2 },
    { id: 'check',   name: 'Ichimatsu',     a: '#1E3B34', b: '#A6D13A', pat: 'check', cost: 150, charm: 2 },
  ],
  roof: [
    { id: 'none',    name: 'Nada',            cost: 0, charm: 0 },
    { id: 'nigiri',  name: 'Nigiri gigante',  cost: 120, charm: 2 },
    { id: 'lanterns', name: 'Guirnalda de farolillos', cost: 150, charm: 2 },
    { id: 'cat',     name: 'Gato de la suerte', cost: 200, charm: 3 },
    { id: 'koi',     name: 'Carpa koinobori', cost: 220, charm: 3 },
    { id: 'maki',    name: 'Maki gigante',    cost: 260, charm: 4 },
  ],
  wheels: [
    { id: 'white',   name: 'Llanta blanca', color: '#F4F1E8', cost: 0, charm: 0 },
    { id: 'gold',    name: 'Llanta dorada', color: '#F2C14E', cost: 90, charm: 1 },
    { id: 'red',     name: 'Llanta roja',   color: '#E8455B', cost: 70, charm: 1 },
    { id: 'mint',    name: 'Llanta menta',  color: '#8FD9C2', cost: 70, charm: 1 },
  ],
};
export const COSMETIC_TABS = [
  { id: 'paint', name: 'Pintura' }, { id: 'awning', name: 'Toldo' }, { id: 'roof', name: 'Techo' }, { id: 'wheels', name: 'Ruedas' },
];

export const SPECIES = {
  cat:      { name: 'gato',     models: ['cat'] },
  bear:     { name: 'oso',      models: ['polar', 'koala', 'beaver'] },
  rabbit:   { name: 'conejo',   models: ['bunny'] },
  panda:    { name: 'panda',    models: ['panda'] },
  penguin:  { name: 'pingüino', models: ['penguin'] },
  fox:      { name: 'zorro',    models: ['fox'] },
  dog:      { name: 'perro',    models: ['dog'] },
  pig:      { name: 'cerdito',  models: ['pig', 'hog'] },
  monkey:   { name: 'mono',     models: ['monkey'] },
  bird:     { name: 'pájaro',   models: ['chick', 'parrot'] },
  deer:     { name: 'ciervo',   models: ['deer'] },
  bigcat:   { name: 'felino',   models: ['tiger', 'lion'] },
  big:      { name: 'grandote', models: ['elephant', 'giraffe', 'cow'] },
};
export const OUTFITS = ['#E8455B', '#3A7CA5', '#5FA33A', '#F2C14E', '#8E6CCF', '#FF8FA3', '#2F3437', '#F4F1E8', '#FF9A3C'];
export const HATS = ['none', 'none', 'none', 'cap', 'beanie', 'flower', 'bow', 'glasses', 'headband'];

export const VIPS = [
  { id: 'ume',   name: 'Abuela Ume',    species: 'rabbit',  fur: '#F6F1EA', outfit: '#8E6CCF', hat: 'flower', district: 'parque', fav: 'onigiri',
    line: 'Como los que hacía mi madre…' },
  { id: 'kuro',  name: 'Capitán Kuro',  species: 'penguin', fur: '#2E3A4F', outfit: '#2B4C7E', hat: 'cap', district: 'puerto', fav: 'sashimi',
    line: '¡Fresco como el mar de la mañana!' },
  { id: 'mochi', name: 'Mochi',         species: 'panda',   fur: '#F7F5F0', outfit: '#F2C14E', hat: 'headband', district: 'campus', fav: 'california',
    line: 'Combustible para estudiar toda la noche.' },
  { id: 'kai',   name: 'Kai el surfista', species: 'fox',   fur: '#F08A3C', outfit: '#3A7CA5', hat: 'glasses', district: 'playa', fav: 'temaki',
    line: '¡Ola perfecta, temaki perfecto!' },
  { id: 'neko',  name: 'DJ Neko',       species: 'cat',     fur: '#4A4A52', outfit: '#FF8FA3', hat: 'beanie', district: 'neon', fav: 'dragon',
    line: 'Este dragon roll tiene ritmo.' },
];
export const VIP_GIFTS = { 3: { money: 80 }, 6: { money: 180 }, 10: { money: 400 } };

// Daily goals. `t` is the stat checked at day's end, `n` the target, `r` the reward.
export const GOAL_POOL = [
  { id: 'serve', t: 'served', n: [6, 9, 12, 16], text: (n) => `Atiende a ${n} clientes` },
  { id: 'combo', t: 'bestCombo', n: [3, 5, 7, 9], text: (n) => `Consigue un combo x${n}` },
  { id: 'earn', t: 'earned', n: [80, 150, 250, 400], text: (n) => `Gana ${n} monedas` },
  { id: 'rolls', t: 'rolls', n: [3, 5, 8, 12], text: (n) => `Prepara ${n} rollos` },
  { id: 'nigiri', t: 'forms', n: [4, 6, 9, 12], text: (n) => `Forma ${n} nigiris u onigiris` },
  { id: 'perfect', t: 'perfect', n: [3, 5, 7, 10], text: (n) => `${n} clientes encantados` },
  { id: 'nolost', t: 'nolost', n: [1, 1, 1, 1], text: () => 'Que no se vaya nadie enfadado' },
  { id: 'drinks', t: 'drinks', n: [2, 4, 6, 8], text: (n) => `Sirve ${n} bebidas o sopas` },
];

export const DAY_SECONDS = 150;

// Chef wardrobe (worn by Kiri, the fox who inherited the truck)
export const WARDROBE = {
  hat: [
    { id: 'band', name: 'Hachimaki', cost: 0 },
    { id: 'chef', name: 'Gorro de chef', cost: 90 },
    { id: 'cap', name: 'Gorra', cost: 60 },
    { id: 'beanie', name: 'Gorro de lana', cost: 70 },
    { id: 'flower', name: 'Flor de cerezo', cost: 80 },
    { id: 'glasses', name: 'Gafas redondas', cost: 110 },
  ],
  apron: [
    { id: 'indigo', name: 'Delantal índigo', color: '#2B4C7E', cost: 0 },
    { id: 'red', name: 'Delantal rojo', color: '#E8455B', cost: 50 },
    { id: 'mint', name: 'Delantal menta', color: '#8FD9C2', cost: 50 },
    { id: 'gold', name: 'Delantal mostaza', color: '#F2C14E', cost: 60 },
    { id: 'black', name: 'Delantal sésamo', color: '#2F3437', cost: 80 },
  ],
};

// Tips from the neighbouring vendors: pick one each day before driving out.
export const BUFFS = [
  { id: 'tips', name: 'Sonríe al cobrar', desc: 'Propinas +20% hoy', who: 'Yuzu, la del puesto de taiyaki' },
  { id: 'calm', name: 'Música de olas', desc: 'Clientes un 25% más pacientes', who: 'Don Tako, el del takoyaki' },
  { id: 'crowd', name: 'Cartel nuevo', desc: 'Llegan más clientes hoy', who: 'Mei, la de los helados' },
  { id: 'fish', name: 'Sobras del puerto', desc: '+4 de pescado gratis al salir', who: 'el viejo Gen, pescador' },
  { id: 'dance', name: 'Paso de baile', desc: 'El baile se recarga el doble de rápido', who: 'Rina, la de los crepes' },
];

// The long goal: grandma Hana's dream of a real restaurant, in steps.
export const STORY = [
  { rep: 0, money: 0, title: 'La furgoneta de la abuela', text: 'La abuela Hana te dejó su furgoneta y su libreta de recetas. Primer paso: que el barrio vuelva a probar su sushi.' },
  { rep: 20, money: 0, title: 'El barrio te conoce', text: 'Los vecinos ya preguntan por la furgoneta verde. Es hora de salir a otros pueblos de la costa.' },
  { rep: 60, money: 600, title: 'Nombre propio', text: 'Te invitan a los festivales. Ahorra para el local: la abuela soñaba con una barra de madera junto al puerto.' },
  { rep: 120, money: 1500, title: 'El local del puerto', text: 'El dueño del viejo almacén del puerto te lo alquilaría. Sigue ganando fama.' },
  { rep: 200, money: 3000, title: 'Restaurante Hana', text: '¡Lo has conseguido! El Restaurante Hana abre sus puertas, y la furgoneta sigue rodando los fines de semana.' },
];
