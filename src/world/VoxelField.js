// Signed solidity field for a region. f > 0 is solid, f <= 0 is air.
// Values approximate a signed distance (metres) so they can also be used for collision.
import { MAT, MATERIALS } from '../data/materials.js';

export const CHUNK = 16;
const CLAMP = 6;

export class VoxelField {
  constructor(sx, sy, sz) {
    this.sx = sx; this.sy = sy; this.sz = sz;
    this.f = new Float32Array(sx * sy * sz);
    this.m = new Uint8Array(sx * sy * sz);
    this.cx = Math.ceil(sx / CHUNK);
    this.cy = Math.ceil(sy / CHUNK);
    this.cz = Math.ceil(sz / CHUNK);
  }

  idx(x, y, z) { return x + this.sx * (y + this.sy * z); }

  get(x, y, z) {
    if (y < 0) return CLAMP;
    if (y >= this.sy) return -CLAMP;
    if (x < 0 || z < 0 || x >= this.sx || z >= this.sz) return y < this.sy - 4 ? CLAMP : -CLAMP;
    return this.f[x + this.sx * (y + this.sy * z)];
  }

  getMat(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz) return MAT.ROCK;
    return this.m[x + this.sx * (y + this.sy * z)];
  }

  set(x, y, z, v, mat) {
    const i = this.idx(x, y, z);
    this.f[i] = v < -CLAMP ? -CLAMP : v > CLAMP ? CLAMP : v;
    if (mat !== undefined) this.m[i] = mat;
  }

  // Trilinear sample of the field.
  sample(x, y, z) {
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
    const fx = x - x0, fy = y - y0, fz = z - z0;
    const c000 = this.get(x0, y0, z0), c100 = this.get(x0 + 1, y0, z0);
    const c010 = this.get(x0, y0 + 1, z0), c110 = this.get(x0 + 1, y0 + 1, z0);
    const c001 = this.get(x0, y0, z0 + 1), c101 = this.get(x0 + 1, y0, z0 + 1);
    const c011 = this.get(x0, y0 + 1, z0 + 1), c111 = this.get(x0 + 1, y0 + 1, z0 + 1);
    const a = c000 + (c100 - c000) * fx, b = c010 + (c110 - c010) * fx;
    const c = c001 + (c101 - c001) * fx, d = c011 + (c111 - c011) * fx;
    const e = a + (b - a) * fy, g = c + (d - c) * fy;
    return e + (g - e) * fz;
  }

  // Outward surface normal (points from solid into air).
  normal(x, y, z, out) {
    const h = 0.35;
    let nx = this.sample(x - h, y, z) - this.sample(x + h, y, z);
    let ny = this.sample(x, y - h, z) - this.sample(x, y + h, z);
    let nz = this.sample(x, y, z - h) - this.sample(x, y, z + h);
    const l = Math.hypot(nx, ny, nz) || 1;
    out.x = nx / l; out.y = ny / l; out.z = nz / l;
    return out;
  }

  // Material of the most solid corner around a point.
  materialAt(x, y, z) {
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
    let best = -Infinity, mat = MAT.AIR;
    for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const v = this.get(x0 + i, y0 + j, z0 + k);
      if (v > best) { best = v; mat = this.getMat(x0 + i, y0 + j, z0 + k); }
    }
    return mat;
  }

  // Ray-march into the field. Returns hit info or null.
  raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    const step = 0.06;
    let prevT = 0;
    let prev = this.sample(ox, oy, oz);
    if (prev > 0) return { x: ox, y: oy, z: oz, t: 0 };
    for (let t = step; t <= maxDist; t += step) {
      const v = this.sample(ox + dx * t, oy + dy * t, oz + dz * t);
      if (v > 0) {
        let a = prevT, b = t;
        for (let i = 0; i < 8; i++) {
          const m = (a + b) * 0.5;
          if (this.sample(ox + dx * m, oy + dy * m, oz + dz * m) > 0) b = m; else a = m;
        }
        return { x: ox + dx * b, y: oy + dy * b, z: oz + dz * b, t: b };
      }
      prev = v; prevT = t;
    }
    return null;
  }

  // Subtract a sphere. Indestructible materials are preserved.
  // Returns { removed: Float32Array(per material volume), chunks: Set of dirty chunk keys }.
  carve(cx, cy, cz, r, removed) {
    const x0 = Math.max(0, Math.floor(cx - r - 1)), x1 = Math.min(this.sx - 1, Math.ceil(cx + r + 1));
    const y0 = Math.max(0, Math.floor(cy - r - 1)), y1 = Math.min(this.sy - 1, Math.ceil(cy + r + 1));
    const z0 = Math.max(0, Math.floor(cz - r - 1)), z1 = Math.min(this.sz - 1, Math.ceil(cz + r + 1));
    let any = false;
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = x + this.sx * (y + this.sy * z);
      const mat = this.m[i];
      if (MATERIALS[mat] && MATERIALS[mat].hardness === Infinity) continue;
      const d = Math.hypot(x - cx, y - cy, z - cz) - r;
      const old = this.f[i];
      if (d < old) {
        const nv = d < -CLAMP ? -CLAMP : d;
        if (removed) {
          const before = old > 0.5 ? 1 : old < -0.5 ? 0 : old + 0.5;
          const after = nv > 0.5 ? 1 : nv < -0.5 ? 0 : nv + 0.5;
          removed[mat] += before - after;
        }
        this.f[i] = nv;
        any = true;
      }
    }
    return any ? this.chunksInBox(x0 - 1, y0 - 1, z0 - 1, x1 + 1, y1 + 1, z1 + 1) : [];
  }

  chunksInBox(x0, y0, z0, x1, y1, z1) {
    const out = [];
    const a = Math.max(0, Math.floor(x0 / CHUNK)), b = Math.min(this.cx - 1, Math.floor(x1 / CHUNK));
    const c = Math.max(0, Math.floor(y0 / CHUNK)), d = Math.min(this.cy - 1, Math.floor(y1 / CHUNK));
    const e = Math.max(0, Math.floor(z0 / CHUNK)), g = Math.min(this.cz - 1, Math.floor(z1 / CHUNK));
    for (let k = e; k <= g; k++) for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) out.push(i + this.cx * (j + this.cy * k));
    return out;
  }

  // Highest solid point at (x,z), or -1.
  heightAt(x, z) {
    for (let y = this.sy - 2; y >= 0; y -= 0.25) if (this.sample(x, y, z) > 0) return y;
    return -1;
  }
}
