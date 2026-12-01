// Resource catalogue. `value` = base sale price in coins. `category` drives inventory grouping.
// `shape` and `color` drive the procedural 3D icon and the in-world pickup model.
export const RESOURCES = {
  common_ice:   { value: 2,   shape: 'cube',    color: 0x8fc6f0, emissive: 0x0a2236, tier: 0 },
  pure_ice:     { value: 9,   shape: 'cube',    color: 0xbfe9ff, emissive: 0x1a5a88, tier: 1 },
  crystal_frag: { value: 16,  shape: 'shard',   color: 0x58dcff, emissive: 0x0b84b8, tier: 1 },
  rare_crystal: { value: 70,  shape: 'cluster', color: 0xa070ff, emissive: 0x5a1cc8, tier: 3 },
  mineral:      { value: 11,  shape: 'rock',    color: 0x8a6a52, emissive: 0x000000, tier: 1 },
  gold:         { value: 48,  shape: 'nugget',  color: 0xf2b636, emissive: 0x4a2a00, tier: 2, metal: true },
  ancient_ice:  { value: 28,  shape: 'cube',    color: 0x2e7fb8, emissive: 0x08304f, tier: 2 },
  fossil_frag:  { value: 38,  shape: 'bone',    color: 0xd9c9a8, emissive: 0x000000, tier: 2 },
  ice_block:    { value: 11,  shape: 'brick',   color: 0xd5f1ff, emissive: 0x16405e, tier: 1, processed: true },
  premium_ice:  { value: 48,  shape: 'gem',     color: 0xe8fbff, emissive: 0x3aa8e8, tier: 2, processed: true },
  compressed_ice: { value: 46, shape: 'brick', color: 0x7fc4f5, emissive: 0x0e3a66, tier: 2, processed: true },
  crystal_component: { value: 110, shape: 'gem', color: 0x3fe0ff, emissive: 0x0aa0d8, tier: 3, processed: true },
  metal_ingot:  { value: 60,  shape: 'ingot',   color: 0xb8c0c8, emissive: 0x000000, tier: 2, processed: true, metal: true },
};
export const RESOURCE_ORDER = Object.keys(RESOURCES);
