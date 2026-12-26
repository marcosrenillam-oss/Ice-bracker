// Static batching: scenery that never moves is merged into one mesh per material (and per patch of ground,
// so off-screen patches are still skipped). Hundreds of draw calls become a few dozen, which is what makes
// a phone's GPU breathe. Materials are kept, not copied: lamps that glow at night still glow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// things that move, animate or are tapped stay as they are
const lively = (o) => { const u = o.userData; return u.sway !== undefined || u.water || u.petals || u.fireworks || u.steam || u.spin || u.poi !== undefined || u.dynamic; };

const ATTRS = ['position', 'normal', 'uv'];
function bake(src, m) {
  const g = new THREE.BufferGeometry(), n = src.attributes.position.count;
  for (const a of ATTRS) {
    const s = src.attributes[a]; if (!s) continue;
    const out = new Float32Array(n * s.itemSize);
    for (let i = 0; i < n; i++) for (let k = 0; k < s.itemSize; k++) out[i * s.itemSize + k] = s.getComponent(i, k);
    g.setAttribute(a, new THREE.BufferAttribute(out, s.itemSize));
  }
  let idx = src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i);
  if (m.determinant() < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } // mirrored: keep faces facing out
  g.setIndex(idx);
  g.applyMatrix4(m);
  return g;
}

// merged results that recur (the same outfit on many customers) are made once and shared
const shared = new Map();

// Merge the still meshes under `root` into it (in its own space). `skip`: objects to leave alone with all
// their children; `cell`: size of the ground patches (0 = one patch); `cache`: share identical results
// (for things built over and over, which then must not dispose them).
export function mergeStatic(root, { skip = [], cell = 0, min = 2, cache = false } = {}) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), skipSet = new Set(skip);
  const buckets = new Map(), c = new THREE.Vector3();
  const visit = (o) => {
    if (skipSet.has(o) || lively(o) || !o.visible) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.children.length && !Array.isArray(o.material) && !o.material.transparent && !o.morphTargetInfluences && o.geometry.attributes.position) {
      const g = o.geometry, sig = ATTRS.filter((a) => g.attributes[a]).join(',');
      let key = `${o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${sig}|${o.renderOrder}`;
      if (cell) { if (!g.boundingSphere) g.computeBoundingSphere(); c.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld); key += `|${Math.floor(c.x / cell)},${Math.floor(c.z / cell)}`; }
      let b = buckets.get(key); if (!b) buckets.set(key, (b = []));
      b.push(o);
      return;
    }
    for (const ch of o.children) visit(ch);
  };
  for (const ch of root.children) visit(ch);
  let merged = 0;
  for (const list of buckets.values()) {
    if (list.length < min) continue;
    const mats = list.map((o) => new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    let geo, key;
    if (cache) { key = list.map((o, i) => o.geometry.uuid + mats[i].elements.map((e) => e.toFixed(4)).join(',')).join(';'); geo = shared.get(key); }
    if (!geo) { geo = mergeGeometries(list.map((o, i) => bake(o.geometry, mats[i])), false); if (!geo) continue; if (cache) shared.set(key, geo); }
    const a = list[0], out = new THREE.Mesh(geo, a.material);
    out.castShadow = a.castShadow; out.receiveShadow = a.receiveShadow; out.renderOrder = a.renderOrder; out.name = cache ? 'batch-shared' : 'batch';
    for (const o of list) o.removeFromParent();
    root.add(out); merged += list.length;
  }
  // drop the groups left empty
  const prune = (o) => { for (const ch of [...o.children]) prune(ch); if (o !== root && !o.children.length && !o.isMesh && !o.isLight && !o.isCamera && !o.isSprite && !o.isPoints && !o.isLine && !skipSet.has(o) && !lively(o)) o.removeFromParent(); };
  prune(root);
  return merged;
}

// merged geometry belongs to its scene alone: free it when the scenery is thrown away
export function disposeBatches(root) { root.traverse((o) => { if (o.name === 'batch') o.geometry.dispose(); }); }
