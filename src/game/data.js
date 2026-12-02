// ABISAL game data: depth zones, species, bosses and mutations.
// World units: 1 unit = 10 m of depth on the HUD. The water column spans x in [-W, W].
export const WORLD_HALF_W = 15;

// Each zone: depth range (y, negative is deeper), palette, light, fog and the species that live there.
export const ZONES = [
  { id: 'reef', name: 'Arrecife de Luz', top: 0, bottom: -150, water: 0x1a9cc4, deep: 0x0d6f9a, fog: 0.018, light: 1.0, sun: 1.0, rays: 1.0, wall: [0xd8c28a, 0x7aa0a8],
    pressure: 0, decor: ['coral', 'anemone', 'rock'],
    fauna: [['plankton', 30], ['shrimp', 16], ['minnow', 14], ['clownfish', 9], ['puffer', 4], ['barracuda', 3]],
    boss: 'moray', desc: 'Aguas cálidas y luminosas. Plancton, gambas y peces pequeños.' },
  { id: 'kelp', name: 'Bosque de Kelp', top: -150, bottom: -300, water: 0x167f7a, deep: 0x0b5a5c, fog: 0.024, light: 0.75, sun: 0.7, rays: 0.6, wall: [0x6b7a4a, 0x3d5a46],
    pressure: 1, decor: ['kelp', 'rock', 'anemone'],
    fauna: [['plankton', 20], ['minnow', 12], ['seahorse', 9], ['ray', 7], ['barracuda', 7], ['tunafish', 5]],
    boss: 'swordfish', desc: 'Columnas de kelp gigante que se mecen. Aquí empiezan los cazadores.' },
  { id: 'twilight', name: 'Zona Crepuscular', top: -300, bottom: -450, water: 0x0d3f78, deep: 0x082b5a, fog: 0.03, light: 0.45, sun: 0.3, rays: 0.2, wall: [0x3a4a6a, 0x25304a],
    pressure: 2, decor: ['rock', 'tubes', 'jellydecor'],
    fauna: [['krill', 22], ['jelly', 12], ['lanternfish', 12], ['hatchet', 8], ['shark', 5], ['tunafish', 3]],
    boss: 'crownjelly', desc: 'La luz se apaga. Medusas y peces que brillan por sí mismos.' },
  { id: 'midnight', name: 'Medianoche', top: -450, bottom: -600, water: 0x061a3d, deep: 0x030d24, fog: 0.04, light: 0.16, sun: 0.0, rays: 0, wall: [0x22283a, 0x14182a],
    pressure: 3, decor: ['rock', 'tubes', 'glowmoss'],
    fauna: [['krill', 16], ['lanternfish', 12], ['dragonfish', 10], ['jelly', 8], ['angler', 6], ['gulper', 4]],
    boss: 'angler_queen', desc: 'Oscuridad casi total. Solo tus ojos y tu luz te salvan.' },
  { id: 'abyss', name: 'El Abismo', top: -600, bottom: -750, water: 0x0a0c1f, deep: 0x05050f, fog: 0.045, light: 0.1, sun: 0, rays: 0, wall: [0x2a1a1a, 0x140c0c],
    pressure: 4, decor: ['vent', 'tubeworms', 'rock'],
    fauna: [['shrimp_red', 16], ['dragonfish', 10], ['gulper', 8], ['vampire', 8], ['squid', 6], ['angler', 5]],
    boss: 'colossal', desc: 'Fumarolas ardientes y gusanos gigantes. El calamar colosal acecha.' },
  { id: 'trench', name: 'La Fosa', top: -750, bottom: -900, water: 0x14062a, deep: 0x08020f, fog: 0.04, light: 0.12, sun: 0, rays: 0, wall: [0x2a1446, 0x120624],
    pressure: 5, decor: ['crystal', 'rock', 'bones'],
    fauna: [['ghostorb', 14], ['vampire', 10], ['squid', 8], ['isopod', 8], ['leviathan_jr', 5], ['gulper', 5]],
    boss: 'leviathan', desc: 'El fondo del mundo. Cristales vivos y algo antiguo que despierta.' },
];

// Species. size = body radius (units). hp scales with size. behaviour drives the AI.
// glow: bioluminescent colour (null = none). dna: chance to drop genetic material.
export const SPECIES = {
  plankton:   { name: 'Plancton luminoso', shape: 'orb', size: 0.18, speed: 0.4, behaviour: 'drift', color: 0x9ff7ff, glow: 0x6ff0ff, mass: 1, dna: 0.01 },
  krill:      { name: 'Kril', shape: 'shrimp', size: 0.25, speed: 1.6, behaviour: 'school', color: 0xff9a7a, glow: 0x66ccff, mass: 2, dna: 0.02 },
  shrimp:     { name: 'Gamba de arrecife', shape: 'shrimp', size: 0.3, speed: 1.8, behaviour: 'flee', color: 0xff8a6a, glow: null, mass: 3, dna: 0.03 },
  minnow:     { name: 'Pececillo plateado', shape: 'fish', size: 0.35, speed: 2.6, behaviour: 'school', color: 0xbfe3f0, glow: null, mass: 4, dna: 0.03 },
  clownfish:  { name: 'Pez payaso', shape: 'fish', size: 0.45, speed: 2.2, behaviour: 'flee', color: 0xff7a1a, stripe: 0xffffff, glow: null, mass: 6, dna: 0.05 },
  puffer:     { name: 'Pez globo', shape: 'puffer', size: 0.7, speed: 1.2, behaviour: 'spiky', color: 0xf0d070, glow: null, mass: 12, dna: 0.12, damage: 6 },
  barracuda:  { name: 'Barracuda', shape: 'long', size: 1.0, speed: 4.0, behaviour: 'hunter', color: 0x9db0c0, glow: null, mass: 20, dna: 0.15, damage: 8 },
  seahorse:   { name: 'Caballito de mar', shape: 'seahorse', size: 0.5, speed: 1.0, behaviour: 'drift', color: 0xffc24a, glow: null, mass: 8, dna: 0.1 },
  ray:        { name: 'Raya águila', shape: 'ray', size: 1.2, speed: 2.4, behaviour: 'wander', color: 0x4a6a8a, spots: 0xffffff, glow: null, mass: 22, dna: 0.12 },
  tunafish:   { name: 'Atún', shape: 'fish', size: 1.4, speed: 4.4, behaviour: 'hunter', color: 0x3a5a9a, glow: null, mass: 30, dna: 0.15, damage: 10 },
  jelly:      { name: 'Medusa de cristal', shape: 'jelly', size: 0.9, speed: 0.6, behaviour: 'jelly', color: 0xb98cff, glow: 0xc58cff, mass: 14, dna: 0.12, damage: 5 },
  lanternfish:{ name: 'Pez linterna', shape: 'fish', size: 0.55, speed: 2.4, behaviour: 'school', color: 0x2a3a5a, glow: 0x4ff0ff, mass: 9, dna: 0.06 },
  hatchet:    { name: 'Pez hacha', shape: 'hatchet', size: 0.7, speed: 2.0, behaviour: 'flee', color: 0xc0d0e0, glow: 0x7ab8ff, mass: 12, dna: 0.08 },
  shark:      { name: 'Tiburón sombra', shape: 'shark', size: 2.2, speed: 4.6, behaviour: 'hunter', color: 0x46566a, glow: null, mass: 60, dna: 0.3, damage: 16 },
  dragonfish: { name: 'Pez dragón', shape: 'long', size: 1.4, speed: 3.6, behaviour: 'hunter', color: 0x161a24, glow: 0xff3a6a, mass: 34, dna: 0.25, damage: 14 },
  angler:     { name: 'Rape abisal', shape: 'angler', size: 1.8, speed: 1.6, behaviour: 'lurker', color: 0x2a2026, glow: 0xffe46a, mass: 50, dna: 0.35, damage: 20 },
  gulper:     { name: 'Anguila pelícano', shape: 'gulper', size: 2.6, speed: 3.0, behaviour: 'hunter', color: 0x1a141c, glow: 0xff6ad0, mass: 80, dna: 0.4, damage: 22 },
  shrimp_red: { name: 'Gamba abisal', shape: 'shrimp', size: 0.6, speed: 2.0, behaviour: 'school', color: 0xd02a1a, glow: 0x4fd8ff, mass: 14, dna: 0.06 },
  vampire:    { name: 'Calamar vampiro', shape: 'squid', size: 1.6, speed: 2.6, behaviour: 'wander', color: 0x5a1020, glow: 0x5ad0ff, mass: 46, dna: 0.25, damage: 12 },
  squid:      { name: 'Calamar gigante', shape: 'squid', size: 3.0, speed: 3.4, behaviour: 'hunter', color: 0xa02a2a, glow: null, mass: 120, dna: 0.5, damage: 28 },
  ghostorb:   { name: 'Espora fantasma', shape: 'orb', size: 0.6, speed: 0.6, behaviour: 'drift', color: 0xd8b0ff, glow: 0xc88aff, mass: 16, dna: 0.1 },
  isopod:     { name: 'Isópodo titán', shape: 'isopod', size: 2.2, speed: 1.4, behaviour: 'armored', color: 0xb8a8c8, glow: null, mass: 90, dna: 0.35, damage: 18 },
  leviathan_jr: { name: 'Cría de leviatán', shape: 'eel', size: 3.4, speed: 4.0, behaviour: 'hunter', color: 0x2a3a5a, glow: 0x8aa0ff, mass: 160, dna: 0.6, damage: 30 },
};

// Bosses guard the bottom of each zone. Defeat them to open the way down.
export const BOSSES = {
  moray:        { name: 'Morena Reina', shape: 'eel', size: 2.6, hp: 900, speed: 4.2, damage: 11, color: 0x5a7a2a, glow: 0xd8ff6a, dna: 25, mass: 120, attacks: ['lunge', 'summon'] },
  swordfish:    { name: 'Pez Lanza', shape: 'sword', size: 3.0, hp: 1800, speed: 6.5, damage: 20, color: 0x3a5a8a, glow: 0x9ad8ff, dna: 40, mass: 220, attacks: ['charge', 'charge', 'summon'] },
  crownjelly:   { name: 'Medusa Corona', shape: 'jelly', size: 4.0, hp: 3000, speed: 1.6, damage: 18, color: 0xc08aff, glow: 0xe8a8ff, dna: 60, mass: 360, attacks: ['pulse', 'summon', 'pulse'] },
  angler_queen: { name: 'Reina Rape', shape: 'angler', size: 4.6, hp: 4500, speed: 3.2, damage: 32, color: 0x2a1a22, glow: 0xffe46a, dna: 90, mass: 600, attacks: ['lure', 'lunge', 'summon'] },
  colossal:     { name: 'Calamar Colosal', shape: 'squid', size: 6.0, hp: 7000, speed: 4.0, damage: 40, color: 0xb02a2a, glow: 0xff7a5a, dna: 140, mass: 1000, attacks: ['ink', 'lunge', 'summon', 'charge'] },
  leviathan:    { name: 'Leviatán Primigenio', shape: 'eel', size: 8.0, hp: 11000, speed: 4.6, damage: 55, color: 0x1a2a4a, glow: 0x9a7aff, dna: 300, mass: 2000, attacks: ['charge', 'pulse', 'lunge', 'summon', 'ink'] },
};

// Mutations: every level is visible on the creature. cost[i] = DNA for level i+1.
export const MUTATIONS = {
  jaws:     { name: 'Mandíbulas', icon: 'jaws', max: 6, cost: [4, 8, 14, 24, 38, 60], desc: 'Más fuerza de mordisco y comes presas más grandes.' },
  fins:     { name: 'Aletas', icon: 'fins', max: 6, cost: [4, 8, 14, 24, 38, 60], desc: 'Nadas más rápido.' },
  tail:     { name: 'Cola propulsora', icon: 'tail', max: 5, cost: [6, 12, 20, 34, 54], desc: 'Embestidas más potentes y frecuentes.' },
  eyes:     { name: 'Ojos abisales', icon: 'eyes', max: 5, cost: [5, 10, 18, 30, 48], desc: 'Ves más lejos en la oscuridad.' },
  glow:     { name: 'Fotóforos', icon: 'glow', max: 5, cost: [6, 12, 20, 34, 54], desc: 'Tu cuerpo brilla, ilumina y atrae a las presas pequeñas.' },
  shell:    { name: 'Caparazón', icon: 'shell', max: 5, cost: [8, 14, 24, 38, 60], desc: 'Placas duras que reducen el daño recibido.' },
  spikes:   { name: 'Espinas', icon: 'spikes', max: 4, cost: [8, 16, 28, 46], desc: 'Quien te muerde, se hiere.' },
  tentacles:{ name: 'Tentáculos', icon: 'tentacles', max: 4, cost: [10, 18, 30, 50], desc: 'Atrapan solos a las presas pequeñas cercanas.' },
  pressure: { name: 'Cuerpo abisal', icon: 'pressure', max: 5, cost: [6, 14, 26, 44, 70], desc: 'Resiste la presión: cada nivel te deja bajar a una zona más profunda.' },
  regen:    { name: 'Regeneración', icon: 'regen', max: 4, cost: [8, 16, 28, 46], desc: 'Recuperas vida con el tiempo.' },
};
export const MUTATION_ORDER = ['jaws', 'fins', 'pressure', 'eyes', 'glow', 'tail', 'shell', 'spikes', 'tentacles', 'regen'];

// Body colour palettes the player unlocks by eating enough of a zone's life.
export const SKINS = [
  { id: 'abyss', name: 'Abisal', body: 0x2f8ad0, belly: 0xd8f6ff, glow: 0x4ff0ff, need: null },
  { id: 'coral', name: 'Coral', body: 0xff6a4a, belly: 0xffe0c0, glow: 0xffb04a, need: { zone: 'reef', eaten: 120 } },
  { id: 'kelp', name: 'Esmeralda', body: 0x2a9a5a, belly: 0xd8ffd0, glow: 0x7aff8a, need: { zone: 'kelp', eaten: 150 } },
  { id: 'twilight', name: 'Amatista', body: 0x6a3aba, belly: 0xe8d8ff, glow: 0xc88aff, need: { zone: 'twilight', eaten: 150 } },
  { id: 'midnight', name: 'Eclipse', body: 0x101626, belly: 0x3a4a6a, glow: 0xff3a6a, need: { zone: 'midnight', eaten: 150 } },
  { id: 'abyss2', name: 'Magma', body: 0x5a1010, belly: 0xffb080, glow: 0xff6a20, need: { zone: 'abyss', eaten: 150 } },
  { id: 'void', name: 'Primigenio', body: 0x1a0a3a, belly: 0x8a6aff, glow: 0xffffff, need: { zone: 'trench', eaten: 150 } },
];

export const levelSize = (lvl) => 0.42 * Math.pow(1 + (lvl - 1) * 0.18, 0.85);
export const levelNeed = (lvl) => Math.round(6 * Math.pow(1.13, lvl - 1) + 4 * lvl);
export const levelHp = (lvl) => 30 + 7 * (lvl - 1);
