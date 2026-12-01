// Naive Surface Nets mesher over the global field, one chunk at a time.
// Produces smooth, seamless geometry with per-vertex material blending and cheap AO.
import { CHUNK } from './VoxelField.js';
import { MATERIALS } from '../data/materials.js';

const N = CHUNK + 2; // vertex grid covers cells [-1, CHUNK]
const vertIndex = new Int32Array(N * N * N);
const CORNERS = [
  [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
];
const EDGES = [
  [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
];

let pos = new Float32Array(30000), nor = new Float32Array(30000), col = new Float32Array(30000), mat = new Float32Array(40000);
let idx = new Uint32Array(60000);
function grow() {
  const g = (a, k) => { const b = new a.constructor(a.length * k); b.set(a); return b; };
  pos = g(pos, 2); nor = g(nor, 2); col = g(col, 2); mat = g(mat, 2);
}

const tmpN = { x: 0, y: 0, z: 0 };
const vals = new Float32Array(8);
const mats = new Uint8Array(8);

export function meshChunk(field, cx, cy, cz) {
  const x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;
  // Quick reject: chunk fully solid or fully air (with 1 voxel margin)
  let pos0 = false, neg0 = false;
  outer: for (let z = z0 - 1; z <= z0 + CHUNK + 1; z += 1) for (let y = y0 - 1; y <= y0 + CHUNK + 1; y += 1) for (let x = x0 - 1; x <= x0 + CHUNK + 1; x += 1) {
    const v = field.get(x, y, z);
    if (v > 0) pos0 = true; else neg0 = true;
    if (pos0 && neg0) break outer;
  }
  if (!(pos0 && neg0)) return null;

  let vc = 0;
  vertIndex.fill(-1);
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = x0 + i - 1, y = y0 + j - 1, z = z0 + k - 1;
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      const C = CORNERS[c];
      const v = field.get(x + C[0], y + C[1], z + C[2]);
      vals[c] = v;
      mats[c] = field.getMat(x + C[0], y + C[1], z + C[2]);
      if (v > 0) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let px = 0, py = 0, pz = 0, cnt = 0;
    for (let e = 0; e < 12; e++) {
      const a = EDGES[e][0], b = EDGES[e][1];
      const va = vals[a], vb = vals[b];
      if ((va > 0) === (vb > 0)) continue;
      const t = va / (va - vb);
      const A = CORNERS[a], B = CORNERS[b];
      px += A[0] + (B[0] - A[0]) * t;
      py += A[1] + (B[1] - A[1]) * t;
      pz += A[2] + (B[2] - A[2]) * t;
      cnt++;
    }
    px = x + px / cnt; py = y + py / cnt; pz = z + pz / cnt;
    if ((vc + 1) * 3 >= pos.length) grow();
    const o = vc * 3;
    pos[o] = px; pos[o + 1] = py; pos[o + 2] = pz;
    field.normal(px, py, pz, tmpN);
    nor[o] = tmpN.x; nor[o + 1] = tmpN.y; nor[o + 2] = tmpN.z;
    // material blend weighted by solidity
    let r = 0, g = 0, bl = 0, wi = 0, ws = 0, wg = 0, wsum = 0;
    for (let c = 0; c < 8; c++) {
      const w = vals[c] > 0 ? vals[c] + 0.05 : 0;
      if (w === 0) continue;
      const M = MATERIALS[mats[c]] || MATERIALS[2];
      r += M.color[0] * w; g += M.color[1] * w; bl += M.color[2] * w;
      wi += M.w[0] * w; ws += M.w[1] * w; wg += M.w[2] * w;
      wsum += w;
    }
    // ambient occlusion from open space along the normal
    const o1 = -field.sample(px + tmpN.x * 1.3, py + tmpN.y * 1.3, pz + tmpN.z * 1.3);
    const o2 = -field.sample(px + tmpN.x * 3.2, py + tmpN.y * 3.2, pz + tmpN.z * 3.2);
    let ao = Math.min(1, Math.max(0, o1 / 1.3)) * 0.6 + Math.min(1, Math.max(0, o2 / 3.2)) * 0.4;
    ao = 0.35 + 0.65 * ao;
    col[o] = r / wsum; col[o + 1] = g / wsum; col[o + 2] = bl / wsum;
    const m4 = vc * 4;
    if (m4 + 4 > mat.length) grow();
    mat[m4] = wi / wsum; mat[m4 + 1] = ws / wsum; mat[m4 + 2] = wg / wsum; mat[m4 + 3] = ao;
    vertIndex[i + N * (j + N * k)] = vc++;
  }

  // Quads: for each edge whose base sample is inside the chunk, connect the 4 cells around it.
  let ic = 0;
  const V = (i, j, k) => vertIndex[i + N * (j + N * k)];
  for (let k = 1; k < N - 1; k++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
    const x = x0 + i - 1, y = y0 + j - 1, z = z0 + k - 1;
    const v0 = field.get(x, y, z) > 0;
    // three edges from this sample: +x, +y, +z
    for (let axis = 0; axis < 3; axis++) {
      const v1 = (axis === 0 ? field.get(x + 1, y, z) : axis === 1 ? field.get(x, y + 1, z) : field.get(x, y, z + 1)) > 0;
      if (v0 === v1) continue;
      let a, b, c, d;
      if (axis === 0) { a = V(i, j - 1, k - 1); b = V(i, j, k - 1); c = V(i, j, k); d = V(i, j - 1, k); }
      else if (axis === 1) { a = V(i - 1, j, k - 1); b = V(i - 1, j, k); c = V(i, j, k); d = V(i, j, k - 1); }
      else { a = V(i - 1, j - 1, k); b = V(i, j - 1, k); c = V(i, j, k); d = V(i - 1, j, k); }
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;
      if (ic + 6 > idx.length) { const nb = new Uint32Array(idx.length * 2); nb.set(idx); idx = nb; }
      if (v0) { idx[ic++] = a; idx[ic++] = b; idx[ic++] = c; idx[ic++] = a; idx[ic++] = c; idx[ic++] = d; }
      else { idx[ic++] = a; idx[ic++] = c; idx[ic++] = b; idx[ic++] = a; idx[ic++] = d; idx[ic++] = c; }
    }
  }
  if (ic === 0) return null;
  return {
    position: pos.slice(0, vc * 3),
    normal: nor.slice(0, vc * 3),
    color: col.slice(0, vc * 3),
    mat: mat.slice(0, vc * 4),
    index: vc < 65535 ? new Uint16Array(idx.subarray(0, ic)) : idx.slice(0, ic),
  };
}
