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
};
export const BUILDING_ORDER = ['cabin', 'sales', 'storage', 'workshop', 'barracks', 'crusher', 'purifier', 'smelter'];
export const PRODUCERS = ['crusher', 'purifier', 'smelter'];
