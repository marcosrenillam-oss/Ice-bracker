// Procedural generation for the Frozen Valley region.
import { Noise, mulberry32, smoothstep, clamp, lerp } from '../core/noise.js';
import { VoxelField } from './VoxelField.js';
import { MAT } from '../data/materials.js';

export const VALLEY = {
  sx: 160, sy: 64, sz: 160,
  base: { x: 80, z: 82, y: 26.4, r: 27 },
  lake: { x: 120, z: 46, r: 17, y: 22.3 },
};

// Smooth min for capsule unions.
function capsuleDist(px, py, pz, ax, ay, az, bx, by, bz) {
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h);
}

export function generateValley(seed = 1337) {
  const { sx, sy, sz, base, lake } = VALLEY;
  const n = new Noise(seed);
  const n2 = new Noise(seed + 101);
  const field = new VoxelField(sx, sy, sz);

  // --- 2D height map -------------------------------------------------------
  const H = new Float32Array(sx * sz);
  const rockMask = new Float32Array(sx * sz);
  const lakeMask = new Float32Array(sx * sz);
  const baseMask = new Float32Array(sx * sz);
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const dx = (x - 80) / 80, dz = (z - 80) / 80;
    const e = Math.pow(Math.pow(Math.abs(dx), 4) + Math.pow(Math.abs(dz), 4), 0.25);
    const ridge = n.ridge2(x * 0.03, z * 0.03, 4);
    let h = 25 + n.fbm2(x / 46, z / 46, 4) * 5.2 + n2.fbm2(x / 13, z / 13, 2) * 0.8;
    const rim = smoothstep(0.6, 0.93, e);
    h += rim * (20 + ridge * 14);
    // ice pinnacles and mesas scattered in the valley
    const spire = Math.max(0, n2.ridge2(x / 16, z / 16, 3) - 0.8) * 55 * (1 - rim) ;
    const bd = Math.hypot(x - base.x, z - base.z);
    const bm = 1 - smoothstep(base.r - 3, base.r + 7, bd);
    const ld = Math.hypot(x - lake.x, z - lake.z);
    const lm = 1 - smoothstep(lake.r - 4, lake.r + 2, ld);
    h += spire * (1 - bm) * (1 - lm) * smoothstep(0, 0.3, e);
    h = lerp(h, base.y, bm);
    h = lerp(h, lake.y, lm);
    const i = x + sx * z;
    H[i] = h;
    baseMask[i] = bm;
    lakeMask[i] = lm;
    rockMask[i] = rim * smoothstep(0.1, 0.4, n2.noise2(x / 21, z / 21) + rim * 0.3);
  }
  const Hs = (x, z) => H[clamp(Math.round(x), 0, sx - 1) + sx * clamp(Math.round(z), 0, sz - 1)];

  // --- Crystal chamber (hidden cave inside the north cliff) ----------------
  const ent = { x: 70, z: 33 };
  const h0 = Hs(ent.x, ent.z);
  const tunnel = [
    [ent.x + 3, h0 + 1.4, ent.z + 4],
    [ent.x, h0 + 1.2, ent.z],
    [ent.x - 6, h0 + 0.6, ent.z - 9],
    [ent.x - 15, h0 - 0.5, ent.z - 16],
  ];
  const chamber = { x: ent.x - 19, y: h0 + 0.8, z: ent.z - 20, r: 7.5 };
  // Second deep cave pocket with ancient ice under the pinnacle field
  const grotto = { x: 104, y: 14, z: 118, r: 5.5 };

  // --- 3D field --------------------------------------------------------------
  for (let z = 0; z < sz; z++) for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) {
    const i2 = x + sx * z;
    const h = H[i2];
    let f = h - y;
    const rm = rockMask[i2];
    const cliff = smoothstep(0.55, 0.9, Math.pow(Math.pow(Math.abs(x - 80) / 80, 4) + Math.pow(Math.abs(z - 80) / 80, 4), 0.25));
    if (cliff > 0 && f > -8 && f < 8) f += n.fbm3(x / 9, y / 7, z / 9, 2) * 4 * cliff;
    const depth = h - y;
    // natural worm caves
    if (y > 5 && depth > 2 && f > -2) {
      const c = Math.abs(n2.noise3(x / 24, y / 13, z / 24));
      const c2 = Math.abs(n.noise3(x / 30 + 40, y / 18, z / 30));
      let cave = Math.max(c, c2 * 0.8) - 0.075;
      cave *= 22;
      cave += smoothstep(5, 1, depth) * 4 * (1 - smoothstep(0.25, 0.4, n.noise2(x / 30, z / 30)));
      cave += baseMask[i2] * 10 + lakeMask[i2] * 10;
      if (cave < f) f = cave;
    }
    // crystal chamber + tunnel
    let tun = Infinity;
    for (let k = 0; k < tunnel.length - 1; k++) {
      const a = tunnel[k], b = tunnel[k + 1];
      tun = Math.min(tun, capsuleDist(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2]) - 2.3);
    }
    const ch = Math.hypot((x - chamber.x), (y - chamber.y) * 1.35, (z - chamber.z)) - chamber.r;
    const gr = Math.hypot(x - grotto.x, (y - grotto.y) * 1.4, z - grotto.z) - grotto.r;
    const hollow = Math.min(tun, ch, gr) + n.noise3(x / 4, y / 4, z / 4) * 0.9;
    if (hollow < f) f = hollow;
    if (y < 2) f = 6;

    // --- material ---
    let mat;
    const gx = Hs(x + 1, z) - Hs(x - 1, z), gz = Hs(x, z + 1) - Hs(x, z - 1);
    const slope = Math.hypot(gx, gz) * 0.5;
    if (y < 2) mat = MAT.BEDROCK;
    else if (baseMask[i2] > 0.55 && depth < 2.6 && depth > -1) mat = MAT.FOUNDATION;
    else if (lakeMask[i2] > 0.5 && depth < 5) mat = MAT.ICE;
    else if (depth < 1.0 && slope < 1.25 && f < 1.2) mat = MAT.SNOW;
    else {
      mat = depth < 7 ? MAT.ICE : MAT.COMPACT;
      if (y < 11) mat = MAT.ANCIENT;
      if (rm > 0.5 && depth < 14 && n.noise3(x / 11, y / 9, z / 11) > -0.1) mat = MAT.ROCK;
      const v1 = n.noise3(x / 7 + 13, y / 6, z / 7);
      const v2 = n2.noise3(x / 6 + 70, y / 6, z / 6);
      if (v1 > 0.6 - (depth > 8 ? 0.06 : 0)) mat = MAT.CRYSTAL;
      else if (v2 > 0.63) mat = MAT.MINERAL;
      if (ch < 2.2 && ch > -1) mat = n.noise3(x / 3, y / 3, z / 3) > -0.25 ? MAT.CRYSTAL : MAT.COMPACT;
      if (gr < 2 && gr > -1) mat = MAT.ANCIENT;
    }
    field.set(x, y, z, f, mat);
  }

  // --- placements ---------------------------------------------------------------
  const rand = mulberry32(seed * 7 + 3);
  const props = [];
  const trees = [];
  const okSurface = (x, z, minBase = 6) => {
    const i = Math.round(x) + sx * Math.round(z);
    if (x < 14 || z < 14 || x > sx - 14 || z > sz - 14) return false;
    if (Math.hypot(x - base.x, z - base.z) < base.r + minBase) return false;
    if (lakeMask[i] > 0.1) return false;
    return true;
  };
  const surfaceY = (x, z) => field.heightAt(x, z);
  const place = (type, count, filter, extra = {}) => {
    let tries = 0, placed = 0;
    while (placed < count && tries++ < count * 40) {
      const x = 10 + rand() * (sx - 20), z = 10 + rand() * (sz - 20);
      if (!okSurface(x, z) || (filter && !filter(x, z))) continue;
      const y = surfaceY(x, z);
      if (y < 4) continue;
      const nn = { x: 0, y: 0, z: 0 };
      field.normal(x, y + 0.1, z, nn);
      if (nn.y < 0.75) continue;
      props.push({ type, x, y: y - 0.15, z, rot: rand() * Math.PI * 2, s: 0.8 + rand() * 0.6, ...extra });
      placed++;
    }
  };
  const valleyE = (x, z) => Math.pow(Math.pow(Math.abs(x - 80) / 80, 4) + Math.pow(Math.abs(z - 80) / 80, 4), 0.25);
  // Resource zones (tycoon): nodes are grouped in named areas instead of scattered everywhere.
  const zones = [];
  const placeIn = (zone, type, count, cx, cz, r) => {
    let done = 0, tries = 0;
    while (done < count && tries++ < count * 60) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (!okSurface(x, z, 3)) continue;
      if (props.some((p) => Math.hypot(p.x - x, p.z - z) < 2.4)) continue;
      const y = surfaceY(x, z);
      if (y < 4) continue;
      const nn = { x: 0, y: 0, z: 0 };
      field.normal(x, y + 0.1, z, nn);
      if (nn.y < 0.7) continue;
      props.push({ type, x, y: y - 0.15, z, rot: rand() * Math.PI * 2, s: 0.85 + rand() * 0.5, zone });
      done++;
    }
  };
  const Z = (id, cx, cz, r, list) => {
    for (const [type, n] of list) placeIn(id, type, n, cx, cz, r);
    zones.push({ id, x: cx, z: cz, y: surfaceY(cx, cz) });
  };
  Z('ice_field', base.x + 2, base.z + 39, 9, [['ice_boulder', 16]]);
  Z('crystal_grove', 62, 44, 8, [['crystal_cluster', 10], ['ice_boulder', 3]]);
  Z('quarry', base.x - 37, base.z + 4, 8, [['mineral_rock', 12], ['ice_boulder', 3]]);
  Z('pinnacles', 112, 122, 10, [['ice_boulder', 8], ['crystal_cluster', 4], ['mineral_rock', 3]]);
  Z('north_ice', base.x + 36, base.z + 2, 8, [['ice_boulder', 10], ['crystal_cluster', 3], ['mineral_rock', 2]]);
  // lake ice slabs
  zones.push({ id: 'frozen_lake', x: lake.x, z: lake.z, y: lake.y });
  for (let k = 0; k < 10; k++) {
    const a = rand() * Math.PI * 2, r = rand() * (lake.r - 5);
    props.push({ type: 'ice_boulder', x: lake.x + Math.cos(a) * r, y: lake.y - 0.2, z: lake.z + Math.sin(a) * r, rot: rand() * 6.28, s: 1.1 + rand() * 0.5 });
  }
  // crystals inside the chamber, on its floor
  for (let k = 0; k < 16; k++) {
    const a = rand() * Math.PI * 2, r = 1.5 + rand() * (chamber.r - 2.5);
    const x = chamber.x + Math.cos(a) * r, z = chamber.z + Math.sin(a) * r;
    const hit = field.raycast(x, chamber.y + 2, z, 0, -1, 0, 9);
    if (hit) props.push({ type: 'crystal_cluster', x, y: hit.y - 0.1, z, rot: rand() * 6.28, s: 0.9 + rand() * 0.9, glow: 1 });
  }
  // crystals inside the deep grotto
  for (let k = 0; k < 6; k++) {
    const a = rand() * Math.PI * 2, r = rand() * (grotto.r - 2);
    const x = grotto.x + Math.cos(a) * r, z = grotto.z + Math.sin(a) * r;
    const hit = field.raycast(x, grotto.y + 2, z, 0, -1, 0, 8);
    if (hit) props.push({ type: k % 2 ? 'crystal_cluster' : 'violet_cluster', x, y: hit.y - 0.1, z, rot: rand() * 6.28, s: 0.9 + rand() * 0.6, glow: 1 });
  }

  // trees around the valley slopes
  let tt = 0;
  while (trees.length < 90 && tt++ < 4000) {
    const x = 8 + rand() * (sx - 16), z = 8 + rand() * (sz - 16);
    const e = valleyE(x, z);
    if (e < 0.32 || e > 0.7) continue;
    if (!okSurface(x, z, 10)) continue;
    const y = surfaceY(x, z);
    const nn = { x: 0, y: 0, z: 0 };
    field.normal(x, y + 0.1, z, nn);
    if (nn.y < 0.8) continue;
    if (Math.hypot(x - ent.x, z - ent.z) < 8) continue;
    trees.push({ x, y: y - 0.3, z, s: 0.8 + rand() * 0.9, rot: rand() * 6.28 });
  }

  // Buried discoveries: an id from the collection catalogue + world position inside solid ice.
  const buried = [];
  const bury = (id, x, z, depth, yAbs) => {
    const y = yAbs !== undefined ? yAbs : surfaceY(x, z) - depth;
    buried.push({ id, x, y, z });
  };
  bury('mammoth_tusk', 36, 70, 3.2);
  bury('ammonite', 58, 112, 2.4);
  bury('expedition_compass', 114, 98, 1.8);
  bury('violet_geode', chamber.x + chamber.r + 0.9, chamber.z - 1.5, 0, chamber.y + 1.2);
  bury('ten_thousand_ice', grotto.x - grotto.r - 0.8, grotto.z + 1, 0, grotto.y + 0.5);
  bury('frozen_beetle', 122, 104, 2.2);
  bury('old_lantern', 96, 30, 1.6);
  bury('metal_plate', 46, 46, 5.0);
  // Make sure each discovery sits inside solid material (not in a cave).
  for (const b of buried) {
    const v = field.sample(b.x, b.y, b.z);
    if (v < 0.6) b.y -= 1.2;
  }

  const spawn = { x: base.x, y: base.y + 1.8, z: base.z + 5, yaw: 0 };
  return { field, props, trees, buried, spawn, base, lake, chamber, grotto, zones, entrance: { x: ent.x, y: h0, z: ent.z } };
}
