// Unique discoveries. These live in the Collection inventory and can never be sold.
// Only items that can actually be found in the current build are listed.
export const COLLECTION_CATEGORIES = ['prehistory', 'minerals', 'relics', 'ice', 'great'];

export const COLLECTION = {
  mammoth_tusk:       { cat: 'prehistory', rarity: 'rare',      region: 'valley', reward: 600 },
  ammonite:           { cat: 'prehistory', rarity: 'common',    region: 'valley', reward: 250 },
  frozen_beetle:      { cat: 'prehistory', rarity: 'uncommon',  region: 'valley', reward: 350 },
  violet_geode:       { cat: 'minerals',   rarity: 'epic',      region: 'valley', reward: 900 },
  ten_thousand_ice:   { cat: 'ice',        rarity: 'epic',      region: 'valley', reward: 900 },
  expedition_compass: { cat: 'relics',     rarity: 'uncommon',  region: 'valley', reward: 400 },
  old_lantern:        { cat: 'relics',     rarity: 'common',    region: 'valley', reward: 300 },
  metal_plate:        { cat: 'great',      rarity: 'legendary', region: 'valley', reward: 2000 },
};

export const RARITY_COLOR = {
  common: '#9fb4c8', uncommon: '#5fd18a', rare: '#4fb3ff', epic: '#b07bff', legendary: '#ffb340',
};

// Prop catalogue for destructible surface formations.
export const PROPS = {
  ice_boulder:     { hp: 5,  r: 1.0, h: 1.1, sound: 'ice',     yields: [['common_ice', 4, 7], ['pure_ice', 2, 4]], frag: 0xbfe6ff },
  crystal_cluster: { hp: 7,  r: 0.8, h: 1.3, sound: 'crystal', yields: [['crystal_frag', 3, 6], ['rare_crystal', 0, 1, 0.18]], frag: 0x6fe3ff },
  violet_cluster:  { hp: 10, r: 0.8, h: 1.3, sound: 'crystal', yields: [['rare_crystal', 2, 3], ['crystal_frag', 2, 4]], frag: 0xb48cff },
  mineral_rock:    { hp: 9,  r: 0.9, h: 0.9, sound: 'rock',    yields: [['mineral', 3, 6], ['gold', 1, 2, 0.28]], frag: 0x6e5a4c },
};
