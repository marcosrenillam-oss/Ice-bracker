// CC0 props from Kenney (nature-kit trees and bushes, car-kit traffic, food, furniture, fantasy-town and suburban kits), loaded once and cloned on demand.
// Materials are recoloured per use (sakura pink, autumn maple, park green) and cached so clones share them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const LIST = {
  nature: ['tree_default', 'tree_fat', 'tree_oak', 'tree_detailed', 'tree_simple', 'tree_palmTall', 'tree_palmBend', 'tree_pineRoundA', 'tree_pineTallA', 'plant_bushLarge', 'plant_bushDetailed', 'plant_bush', 'flower_redA', 'flower_yellowA', 'flower_purpleA'],
  cars: ['sedan', 'taxi', 'van', 'suv', 'hatchback-sports', 'delivery', 'cone'],
  food: ['advocado-half', 'avocado', 'bottle-oil', 'bowl', 'bowl-broth', 'bowl-soup', 'celery-stick', 'cheese', 'cheese-cut', 'chinese', 'chopstick', 'cooking-knife-chopping', 'cup-tea', 'cutting-board', 'cutting-board-japanese', 'dim-sum', 'egg', 'egg-half', 'fish', 'knife-block', 'leek', 'lemon-half', 'maki-roe', 'maki-salmon', 'maki-vegetable', 'meat-raw', 'mug', 'mussel', 'pan', 'plate', 'plate-dinner', 'plate-rectangle', 'pot', 'pot-lid', 'rice-ball', 'shaker-salt', 'soy', 'steamer', 'sushi-egg', 'sushi-salmon', 'whisk'],
  furn: ['bench', 'bookcaseOpenLow', 'books', 'cardboardBoxClosed', 'cardboardBoxOpen', 'hoodModern', 'kitchenBar', 'kitchenBlender', 'kitchenCabinet', 'kitchenCabinetDrawer', 'kitchenCabinetUpper', 'kitchenCabinetUpperDouble', 'kitchenCoffeeMachine', 'kitchenFridge', 'kitchenFridgeLarge', 'kitchenFridgeSmall', 'kitchenMicrowave', 'kitchenSink', 'kitchenStove', 'lampRoundTable', 'lampSquareCeiling', 'lampWall', 'plantSmall1', 'plantSmall2', 'plantSmall3', 'pottedPlant', 'radio', 'rugRectangle', 'rugRound', 'rugRounded', 'speaker', 'speakerSmall', 'stoolBar', 'stoolBarSquare', 'tableRound', 'televisionVintage', 'toaster', 'trashcan'],
  town: ['banner-green', 'banner-red', 'cart', 'cart-high', 'fence', 'fountain-round', 'hedge', 'hedge-large', 'lantern', 'rock-large', 'rock-small', 'stall', 'stall-bench', 'stall-green', 'stall-red', 'stall-stool', 'tree', 'tree-high-round'],
  city: ['building-type-a', 'building-type-b', 'building-type-c', 'building-type-d', 'building-type-e', 'building-type-f', 'building-type-g', 'building-type-h', 'driveway-long', 'fence-1x3', 'path-long', 'path-stones-long', 'planter', 'tree-large', 'tree-small'],
};
const cache = {};

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  const all = Object.entries(LIST).flatMap(([dir, names]) => names.map((n) => `${dir}/${n}`));
  let done = 0;
  await Promise.all(all.map(async (key) => {
    const gl = await loader.loadAsync(`models/${key}.glb`);
    gl.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { o.material.metalness = 0; o.material.roughness = Math.max(0.6, o.material.roughness ?? 0.8); } } });
    cache[key] = gl.scene;
    onProgress?.(++done / all.length);
  }));
}

// load more models later (the house furniture is only needed once you walk into a house)
const pending = {};
export function ensureModels(keys) {
  const loader = new GLTFLoader();
  return Promise.all(keys.filter((k) => !cache[k]).map((key) => (pending[key] ||= loader.loadAsync(`models/${key}.glb`).then((gl) => {
    gl.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.material) { o.material.metalness = 0; o.material.roughness = Math.max(0.6, o.material.roughness ?? 0.8); } } });
    cache[key] = gl.scene;
  }).catch((e) => console.warn('model', key, e)))));
}

const tints = {};
const offsets = {};
// Furniture and a few town pieces have their pivot on a corner: centre them on the floor so they place like the rest.
const centred = (key) => key.startsWith('furn/') || /^town\/(hedge|banner)/.test(key);
export const hasModel = (key) => !!cache[key];
// A clone of a loaded model; `colors` maps material names to replacement colours.
export function model(key, colors = null, scale = 1) {
  const src = cache[key];
  if (!src) return new THREE.Group();
  const o = src.clone(true);
  if (centred(key)) {
    offsets[key] ||= (() => { const b = new THREE.Box3().setFromObject(src), c = b.getCenter(new THREE.Vector3()); return new THREE.Vector3(-c.x, 0, -c.z); })();
    o.position.copy(offsets[key]).multiplyScalar(scale);
  }
  if (colors) o.traverse((m) => {
    if (!m.isMesh || !colors[m.material.name]) return;
    const c = colors[m.material.name], k = m.material.name + c;
    tints[k] ||= Object.assign(m.material.clone(), { color: new THREE.Color(c) });
    m.material = tints[k];
  });
  o.scale.setScalar(scale);
  const g = new THREE.Group(); g.add(o);
  return g;
}
