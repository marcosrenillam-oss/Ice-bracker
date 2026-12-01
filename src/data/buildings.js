// Base buildings. Positions are relative to the base centre. `levels[i]` is the cost to reach level i+1.
export const BUILDINGS = {
  cabin: {
    pos: [-13, 8], rot: 0.5, size: [6, 5], prebuilt: true,
    levels: [null, { coins: 250, common_ice: 30 }, { coins: 1200, pure_ice: 25, mineral: 20 }, { coins: 5000, crystal_frag: 40, metal_ingot: 8 }],
    // backpack capacity per level
    effect: [80, 140, 240, 400],
  },
  sales: {
    pos: [12, 9], rot: -0.5, size: [5, 4], prebuilt: true,
    levels: [null, { coins: 900, pure_ice: 20 }, { coins: 4500, crystal_frag: 30, gold: 4 }],
    effect: [1.0, 1.12, 1.25], // price multiplier
  },
  storage: {
    pos: [0, -14], rot: 0, size: [8, 6],
    levels: [{ coins: 120 }, { coins: 900, common_ice: 80 }, { coins: 3500, mineral: 40, ice_block: 30 }, { coins: 12000, metal_ingot: 20 }],
    effect: [600, 2000, 6000, 20000],
  },
  workshop: {
    pos: [15, -2], rot: -Math.PI / 2, size: [6, 5],
    levels: [{ coins: 300, common_ice: 20 }, { coins: 2600, mineral: 30, pure_ice: 15 }, { coins: 9000, gold: 15, metal_ingot: 12 }],
    effect: [1, 2, 3],
  },
  barracks: {
    pos: [-9, 17], rot: 0, size: [6, 4], requires: { storage: 1 },
    levels: [{ coins: 500, common_ice: 60 }, { coins: 2600, ice_block: 30, mineral: 30 }, { coins: 9000, metal_ingot: 15, premium_ice: 10 }],
    effect: [2, 4, 7], // worker capacity
  },
  crusher: {
    pos: [-10, -12], rot: 0, size: [4, 4], requires: { storage: 1 },
    levels: [{ coins: 700, mineral: 20 }, { coins: 2400, mineral: 35, ice_block: 20 }, { coins: 7000, metal_ingot: 10 }],
    recipe: { in: { common_ice: 4 }, out: { ice_block: 1 } },
    effect: [7, 4.5, 2.8], // seconds per cycle
    conveyorTo: [-4.2, -13.2],
  },
  purifier: {
    pos: [10, -12], rot: 0, size: [4, 4], requires: { storage: 1, crusher: 1 },
    levels: [{ coins: 2200, crystal_frag: 30, mineral: 20 }, { coins: 6000, crystal_frag: 50, gold: 5 }, { coins: 15000, rare_crystal: 10 }],
    recipe: { in: { pure_ice: 3 }, out: { premium_ice: 1 } },
    effect: [12, 8, 5],
    conveyorTo: [4.2, -13.2],
  },
  smelter: {
    pos: [-16, -3], rot: Math.PI / 2, size: [4, 4], requires: { storage: 1, workshop: 1 },
    levels: [{ coins: 3500, mineral: 50, gold: 3 }, { coins: 8000, mineral: 80, ice_block: 40 }, { coins: 18000, premium_ice: 20 }],
    recipe: { in: { mineral: 3 }, out: { metal_ingot: 1 } },
    effect: [14, 9, 6],
    conveyorTo: [-4.2, -11.2],
  },
  generator: {
    pos: [-24, -13], size: [5, 4], requires: { storage: 1 },
    levels: [{ coins: 1800, mineral: 30, ice_block: 10 }, { coins: 6000, metal_ingot: 10, mineral: 40 }, { coins: 16000, metal_ingot: 25, crystal_component: 4 }],
    effect: [60, 140, 260], // kW produced
  },
  sorter: {
    pos: [0, -25], size: [4, 4], requires: { storage: 1, research: 'in2' },
    levels: [{ coins: 2500, mineral: 20, metal_ingot: 3 }, { coins: 7000, metal_ingot: 10 }, { coins: 15000, crystal_component: 4 }],
    recipe: { in: { common_ice: 6 }, out: { pure_ice: 1 } }, effect: [5, 3.2, 2],
  },
  compactor: {
    pos: [-19, -22], size: [4, 4], requires: { storage: 1, research: 'in3' },
    levels: [{ coins: 4000, metal_ingot: 8, ice_block: 20 }, { coins: 9000, metal_ingot: 15 }, { coins: 20000, crystal_component: 6 }],
    recipe: { in: { ice_block: 3 }, out: { compressed_ice: 1 } }, effect: [10, 6.5, 4],
  },
  separator: {
    pos: [19, -22], size: [4, 4], requires: { storage: 1, research: 'in4' },
    levels: [{ coins: 7000, metal_ingot: 12, rare_crystal: 3 }, { coins: 14000, metal_ingot: 20, gold: 8 }, { coins: 30000, compressed_ice: 30 }],
    recipe: { in: { crystal_frag: 4 }, out: { crystal_component: 1 } }, effect: [16, 10, 6],
  },
  lab: {
    pos: [25, 8], size: [6, 5], requires: { storage: 1 },
    levels: [{ coins: 1500, crystal_frag: 15, pure_ice: 15 }, { coins: 6000, rare_crystal: 4, metal_ingot: 8 }, { coins: 16000, crystal_component: 6 }],
    effect: [1, 1.5, 2], // research speed
  },
  garage: {
    pos: [21, 20], size: [8, 6], requires: { workshop: 1 },
    levels: [{ coins: 3000, metal_ingot: 6, mineral: 30 }, { coins: 10000, metal_ingot: 20, gold: 5 }, { coins: 25000, crystal_component: 6, compressed_ice: 20 }],
    effect: [1, 2, 3], // vehicle tier
  },
  expedition: {
    pos: [-24, 10], size: [6, 5], requires: { barracks: 1 },
    levels: [{ coins: 2500, ice_block: 20, mineral: 20 }, { coins: 9000, metal_ingot: 12 }, { coins: 22000, crystal_component: 5 }],
    effect: [1, 2, 3], // simultaneous expeditions
  },
  museum: {
    pos: [-26, -1], size: [7, 5],
    levels: [{ coins: 2000, pure_ice: 30, ice_block: 10 }, { coins: 9000, premium_ice: 10, gold: 5 }],
    effect: [1, 1.5], // collection reward multiplier
  },
  great_drill: {
    pos: [23, -12], size: [7, 7], project: true, requires: { generator: 1 },
    levels: [{ coins: 10000, metal_ingot: 30, ice_block: 60 }, { coins: 20000, compressed_ice: 40, gold: 12 }, { coins: 35000, crystal_component: 15, metal_ingot: 50 }, { coins: 60000, crystal_component: 30, rare_crystal: 30 }],
    output: { ancient_ice: 40, rare_crystal: 6, fossil_frag: 8 }, // per hour once complete
  },
  export_port: {
    pos: [8, 26], size: [7, 5], project: true, requires: { sales: 2 },
    levels: [{ coins: 8000, ice_block: 80 }, { coins: 18000, premium_ice: 30, metal_ingot: 20 }, { coins: 40000, compressed_ice: 60, crystal_component: 10 }],
    effect: [1.15], // sale price multiplier once complete
  },
};
export const BUILDING_ORDER = ['cabin', 'sales', 'storage', 'workshop', 'barracks', 'crusher', 'purifier', 'smelter', 'generator', 'sorter', 'compactor', 'separator', 'lab', 'garage', 'expedition', 'museum', 'great_drill', 'export_port'];
export const PRODUCERS = ['crusher', 'purifier', 'smelter', 'sorter', 'compactor', 'separator'];
export const POWER_USE = { crusher: 10, purifier: 15, smelter: 20, sorter: 10, compactor: 15, separator: 25 };
export const BASE_GRID = 30; // kW available without a generator
