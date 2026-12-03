// CC0 props from Kenney (nature-kit trees and bushes, car-kit traffic), loaded once and cloned on demand.
// Materials are recoloured per use (sakura pink, autumn maple, park green) and cached so clones share them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const LIST = {
  nature: ['tree_default', 'tree_fat', 'tree_oak', 'tree_detailed', 'tree_simple', 'tree_palmTall', 'tree_palmBend', 'tree_pineRoundA', 'tree_pineTallA', 'plant_bushLarge', 'plant_bushDetailed', 'plant_bush', 'flower_redA', 'flower_yellowA', 'flower_purpleA'],
  cars: ['sedan', 'taxi', 'van', 'suv', 'hatchback-sports', 'delivery', 'cone'],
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

const tints = {};
// A clone of a loaded model; `colors` maps material names to replacement colours.
export function model(key, colors = null, scale = 1) {
  const src = cache[key];
  if (!src) return new THREE.Group();
  const o = src.clone(true);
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
