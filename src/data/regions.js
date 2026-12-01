// Explorable regions. The valley holds the headquarters; the others are reached from the World Map.
export const REGIONS = {
  valley: {
    pos: [50, 55], seed: 1337, size: [160, 64, 160],
    resources: ['common_ice', 'pure_ice', 'crystal_frag', 'mineral'],
    mood: { fog: 0x8eaad0, density: 0.0085, hemi: 0.95, sun: 2.4, sky: true },
  },
  caves: {
    pos: [28, 30], seed: 2207, size: [128, 64, 128],
    unlock: { coins: 2500, mineral: 30 }, requires: { place: 'chamber' },
    resources: ['crystal_frag', 'rare_crystal', 'pure_ice', 'gold'],
    mood: { fog: 0x0d2340, density: 0.022, hemi: 0.45, sun: 0.0, sky: false, cave: true },
    place: 'geode_hall',
    items: ['crystal_heart', 'luminous_geode', 'miner_helmet'],
  },
  glacier: {
    pos: [76, 26], seed: 3301, size: [128, 64, 128],
    unlock: { coins: 6000, pure_ice: 40, crystal_frag: 30 }, requires: { research: 'xp2' },
    resources: ['ancient_ice', 'fossil_frag', 'pure_ice', 'mineral'],
    mood: { fog: 0xa9bfd8, density: 0.011, hemi: 1.0, sun: 2.1, sky: true },
    place: 'crevasse',
    items: ['sabertooth_skull', 'ancient_seed', 'blue_ice_core', 'expedition_flag'],
  },
  industrial: {
    pos: [22, 74], seed: 4409, size: [128, 64, 128],
    unlock: { coins: 12000, ice_block: 40, metal_ingot: 8 }, requires: { workshop: 2 },
    resources: ['mineral', 'metal_ingot', 'gold', 'common_ice'],
    mood: { fog: 0x9aa3ad, density: 0.012, hemi: 0.85, sun: 1.7, sky: true },
    place: 'old_station',
    items: ['brass_gear', 'station_logbook', 'meteor_iron'],
  },
  abyss: {
    pos: [78, 76], seed: 5501, size: [128, 64, 128],
    unlock: { coins: 40000, rare_crystal: 25, crystal_component: 10 }, requires: { research: 'xp5' },
    resources: ['rare_crystal', 'ancient_ice', 'gold', 'crystal_frag'],
    mood: { fog: 0x1a0f33, density: 0.018, hemi: 0.5, sun: 0.6, sky: true, violet: true },
    place: 'monolith',
    items: ['abyss_glyph', 'singing_ice', 'core_fragment'],
  },
};
export const REGION_ORDER = ['valley', 'caves', 'glacier', 'industrial', 'abyss'];
