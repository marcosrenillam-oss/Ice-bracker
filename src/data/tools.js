// Mining tools. power = damage per hit, cooldown = seconds between hits, radius = break radius (m),
// reach = metres, yieldMul multiplies resources. anim drives the view-model animation style.
export const TOOLS = {
  basic_pickaxe: {
    power: 1.0, cooldown: 0.52, reach: 3.0, radius: 0.78, yieldMul: 1.0, anim: 'swing', sound: 'pick',
    cost: null, model: 'pickaxe', tint: 0x8a8f96, handle: 0x6b4a2e,
  },
  reinforced_pickaxe: {
    power: 1.9, cooldown: 0.46, reach: 3.3, radius: 0.88, yieldMul: 1.15, anim: 'swing', sound: 'pick',
    cost: { coins: 450, mineral: 15 }, requires: { workshop: 1 }, model: 'pickaxe2', tint: 0xc9d2dc, handle: 0x2b2f36,
  },
  heavy_hammer: {
    power: 3.8, cooldown: 0.85, reach: 3.1, radius: 1.25, yieldMul: 1.25, anim: 'heavy', sound: 'hammer',
    cost: { coins: 1600, mineral: 40, crystal_frag: 12 }, requires: { workshop: 1 }, model: 'hammer', tint: 0x5c636b, handle: 0x3a2a1e,
  },
  pneumatic_hammer: {
    power: 1.5, cooldown: 0.11, reach: 3.0, radius: 1.0, yieldMul: 1.3, anim: 'jack', sound: 'pneumatic', auto: true,
    cost: { coins: 4800, mineral: 70, gold: 6 }, requires: { workshop: 2 }, model: 'jackhammer', tint: 0xe2862a, handle: 0x2a2d33,
  },
  industrial_drill: {
    power: 2.7, cooldown: 0.085, reach: 4.0, radius: 1.45, yieldMul: 1.45, anim: 'drill', sound: 'drill', auto: true,
    cost: { coins: 14000, gold: 22, rare_crystal: 8, metal_ingot: 10 }, requires: { workshop: 3 }, model: 'drill', tint: 0xf09a2a, handle: 0x30343a,
  },
};
export const TOOL_ORDER = Object.keys(TOOLS);
