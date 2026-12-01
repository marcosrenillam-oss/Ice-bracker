// Voxel materials of the ice terrain. Each defines durability, look and yield.
// look: albedo rgb + surface weights (ice, snow, glow, rock) consumed by the terrain shader.
export const MAT = {
  AIR: 0, SNOW: 1, ICE: 2, COMPACT: 3, CRYSTAL: 4, MINERAL: 5, ANCIENT: 6, ROCK: 7, BEDROCK: 8, FOUNDATION: 9, VIOLET: 10,
};

export const MATERIALS = [
  null,
  { id: 1, key: 'snow', hardness: 1.0, color: [0.93, 0.96, 1.0], w: [0, 1, 0, 0], sound: 'snow',
    yields: [] },
  { id: 2, key: 'ice', hardness: 2.6, color: [0.27, 0.53, 0.84], w: [1, 0, 0, 0], sound: 'ice',
    yields: [{ res: 'common_ice', per: 1.6 }, { res: 'pure_ice', chance: 0.06, n: 1 }] },
  { id: 3, key: 'compact', hardness: 4.2, color: [0.16, 0.36, 0.7], w: [1, 0, 0, 0.15], sound: 'ice',
    yields: [{ res: 'common_ice', per: 1.0 }, { res: 'pure_ice', chance: 0.35, n: 1 }] },
  { id: 4, key: 'crystal', hardness: 5.0, color: [0.38, 0.86, 1.0], w: [0.8, 0, 1, 0], sound: 'crystal',
    yields: [{ res: 'crystal_frag', per: 1.0 }, { res: 'pure_ice', per: 0.4 }, { res: 'rare_crystal', chance: 0.07, n: 1 }] },
  { id: 5, key: 'mineral', hardness: 6.0, color: [0.55, 0.42, 0.33], w: [0.35, 0, 0.25, 0.7], sound: 'rock',
    yields: [{ res: 'mineral', per: 1.0 }, { res: 'gold', chance: 0.09, n: 1 }] },
  { id: 6, key: 'ancient', hardness: 8.5, color: [0.07, 0.22, 0.4], w: [1, 0, 0.12, 0.1], sound: 'crystal',
    yields: [{ res: 'ancient_ice', per: 0.7 }, { res: 'fossil_frag', chance: 0.12, n: 1 }] },
  { id: 7, key: 'rock', hardness: 11.0, color: [0.3, 0.32, 0.36], w: [0, 0, 0, 1], sound: 'rock',
    yields: [{ res: 'mineral', per: 0.25 }] },
  { id: 8, key: 'bedrock', hardness: Infinity, color: [0.12, 0.13, 0.16], w: [0, 0, 0, 1], sound: 'rock', yields: [] },
  { id: 9, key: 'foundation', hardness: Infinity, color: [0.82, 0.86, 0.92], w: [0, 0.8, 0, 0.2], sound: 'snow', yields: [] },
  { id: 10, key: 'violet', hardness: 7.0, color: [0.55, 0.34, 0.95], w: [0.7, 0, 1, 0], sound: 'crystal',
    yields: [{ res: 'rare_crystal', per: 0.35 }, { res: 'crystal_frag', per: 0.6 }, { res: 'gold', chance: 0.05, n: 1 }] },
];
