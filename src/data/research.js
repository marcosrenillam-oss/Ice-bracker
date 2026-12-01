// Technology tree. effect: numeric bonuses summed per key; unlock: flags checked by other systems.
export const RESEARCH = {
  // ---- Extraction
  ex1: { branch: 'extraction', req: [], time: 60, cost: { coins: 800, mineral: 20 }, effect: { power: 0.15 } },
  ex2: { branch: 'extraction', req: ['ex1'], time: 120, cost: { coins: 2500, fossil_frag: 6, pure_ice: 30 }, effect: { yield: 0.2 } },
  ex3: { branch: 'extraction', req: ['ex2'], time: 180, cost: { coins: 6000, ancient_ice: 25, metal_ingot: 10 }, unlock: 'drill_rig' },
  ex4: { branch: 'extraction', req: ['ex2'], time: 180, cost: { coins: 7000, rare_crystal: 6, gold: 6 }, effect: { power: 0.25 } },
  ex5: { branch: 'extraction', req: ['ex3', 'ex4'], time: 300, cost: { coins: 15000, crystal_component: 6, metal_ingot: 20 }, unlock: 'excavator', effect: { yield: 0.2 } },
  // ---- Industry
  in1: { branch: 'industry', req: [], time: 60, cost: { coins: 1200, ice_block: 15 }, unlock: 'conveyors' },
  in2: { branch: 'industry', req: ['in1'], time: 90, cost: { coins: 2000, pure_ice: 20, mineral: 15 }, unlock: 'sorter' },
  in3: { branch: 'industry', req: ['in1'], time: 120, cost: { coins: 3500, ice_block: 40, metal_ingot: 5 }, unlock: 'compactor' },
  in4: { branch: 'industry', req: ['in2'], time: 180, cost: { coins: 6000, crystal_frag: 50, rare_crystal: 4 }, unlock: 'separator' },
  in6: { branch: 'industry', req: ['in3'], time: 150, cost: { coins: 5000, metal_ingot: 12, gold: 4 }, effect: { grid: 0.3 } },
  in5: { branch: 'industry', req: ['in4', 'in6'], time: 300, cost: { coins: 18000, compressed_ice: 25, crystal_component: 8 }, effect: { machines: 0.25, storage: 0.5 }, unlock: 'industrial_truck' },
  // ---- Exploration
  xp1: { branch: 'exploration', req: [], time: 60, cost: { coins: 1000, crystal_frag: 10 }, unlock: 'scanner' },
  xp2: { branch: 'exploration', req: ['xp1'], time: 120, cost: { coins: 3000, ancient_ice: 10, fossil_frag: 4 }, unlock: 'glacier_route' },
  xp3: { branch: 'exploration', req: ['xp1'], time: 150, cost: { coins: 4000, metal_ingot: 8, mineral: 30 }, unlock: 'offroad', effect: { vehicle: 0.1 } },
  xp4: { branch: 'exploration', req: ['xp2', 'xp3'], time: 200, cost: { coins: 8000, fossil_frag: 10, rare_crystal: 5 }, effect: { expedition: 0.25, slots: 1 } },
  xp5: { branch: 'exploration', req: ['xp4'], time: 360, cost: { coins: 20000, crystal_component: 10, ancient_ice: 60 }, unlock: 'abyss_descent', effect: { vehicle: 0.1 } },
};
export const BRANCHES = ['extraction', 'industry', 'exploration'];
