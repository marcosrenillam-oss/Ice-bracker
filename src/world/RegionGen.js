// Procedural generation for the outer regions: Crystal Caves, Ancient Glacier, Frozen Industrial, The Abyss.
import { Noise, mulberry32, smoothstep, clamp } from '../core/noise.js';
import { VoxelField } from './VoxelField.js';
import { MAT } from '../data/materials.js';
import { REGIONS } from '../data/regions.js';
import { generateValley } from './TerrainGen.js';

function capsule(px, py, pz, a, b) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h);
}

export function generateRegion(id) {
  if (id === 'valley') return { ...generateValley(REGIONS.valley.seed), id };
  const D = REGIONS[id];
  const [sx, sy, sz] = D.size;
  const n = new Noise(D.seed), n2 = new Noise(D.seed + 77);
  const rand = mulberry32(D.seed * 3 + 1);
  const field = new VoxelField(sx, sy, sz);
  const cx = sx / 2, cz = sz / 2;
  const out = { id, field, props: [], trees: [], buried: [], places: [], structures: [], base: null };
  const H = new Float32Array(sx * sz);

  // ---------------------------------------------------------------- per-region shapes
  let chambers = [], tunnels = [];
  if (id === 'caves') {
    chambers = [{ x: cx, y: 22, z: cz, r: 11 }, { x: 100, y: 19, z: 28, r: 9, id: 'geode_hall' }, { x: 26, y: 26, z: 30, r: 7 }, { x: 30, y: 18, z: 100, r: 8 }, { x: 98, y: 28, z: 98, r: 7 }, { x: 64, y: 34, z: 110, r: 6 }];
    for (let i = 1; i < chambers.length; i++) tunnels.push([[chambers[0].x, chambers[0].y - 4, chambers[0].z], [chambers[i].x, chambers[i].y - 3, chambers[i].z]]);
    tunnels.push([[26, 23, 30], [30, 15, 100]], [[100, 16, 28], [98, 25, 98]]);
  }
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const dx = (x - cx) / cx, dz = (z - cz) / cz;
    const e = Math.pow(dx ** 4 + dz ** 4, 0.25);
    const rim = smoothstep(0.7, 0.98, e) * 26;
    let h;
    if (id === 'caves') h = 58;
    else if (id === 'glacier') {
      h = 24 + n.fbm2(x / 40, z / 40, 4) * 9 + n2.ridge2(x / 22, z / 22, 3) * 6 + rim;
      const crev = Math.abs(n.noise2(x / 55 + 3, z / 70));
      if (crev < 0.05 && e < 0.8) h -= (1 - crev / 0.05) * 16; // deep crevasses
    } else if (id === 'industrial') h = 24 + n.fbm2(x / 50, z / 50, 3) * 2.5 + rim;
    else { // abyss: rim plateau and a terraced pit
      const r = Math.hypot(x - cx, z - cz);
      const t = smoothstep(14, 46, r);
      h = 6 + t * 38 + Math.round(t * 6) * 0.0 + n.fbm2(x / 20, z / 20, 3) * 3 * t + rim * 0.5;
      h -= (Math.sin(r * 0.55) * 0.5 + 0.5) * 1.6 * (1 - t) * t * 4; // terraces
    }
    H[x + sx * z] = h;
  }
  const Hs = (x, z) => H[clamp(Math.round(x), 0, sx - 1) + sx * clamp(Math.round(z), 0, sz - 1)];

  for (let z = 0; z < sz; z++) for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) {
    const h = H[x + sx * z];
    let f = h - y;
    const depth = h - y;
    if (id === 'caves') {
      let hol = (Math.abs(n2.noise3(x / 20, y / 12, z / 20)) - 0.09) * 20 + smoothstep(50, 58, y) * 10;
      for (const c of chambers) hol = Math.min(hol, Math.hypot(x - c.x, (y - c.y) * 1.3, z - c.z) - c.r);
      for (const [a, b] of tunnels) hol = Math.min(hol, capsule(x, y, z, a, b) - 2.8);
      hol += n.noise3(x / 5, y / 5, z / 5) * 1.2;
      if (y > 3 && hol < f) f = hol;
    } else if (id === 'glacier' && f > -6 && f < 6) {
      f += n.fbm3(x / 10, y / 8, z / 10, 2) * 2.5 * smoothstep(0.6, 0.9, Math.pow(((x - cx) / cx) ** 4 + ((z - cz) / cz) ** 4, 0.25));
    }
    if (y < 2) f = 6;
    let mat;
    if (y < 2) mat = MAT.BEDROCK;
    else if (id === 'caves') {
      mat = y < 12 ? MAT.ANCIENT : MAT.COMPACT;
      const v = n.noise3(x / 6 + 9, y / 6, z / 6);
      if (v > 0.32) mat = MAT.CRYSTAL; else if (n2.noise3(x / 5, y / 5, z / 5 + 40) > 0.55) mat = MAT.MINERAL;
      if (Math.hypot(x - 100, (y - 19) * 1.3, z - 28) < 11.5 && n.noise3(x / 3, y / 3, z / 3) > -0.1) mat = MAT.VIOLET;
    } else if (id === 'glacier') {
      mat = depth < 0.9 ? MAT.SNOW : depth < 4 ? MAT.COMPACT : MAT.ANCIENT;
      if (y < 20 && depth >= 0.9) mat = MAT.ANCIENT;
      if (n2.noise3(x / 7, y / 7, z / 7) > 0.62) mat = MAT.MINERAL;
      if (n.noise3(x / 8 + 5, y / 8, z / 8) > 0.66) mat = MAT.CRYSTAL;
    } else if (id === 'industrial') {
      mat = depth < 0.7 ? MAT.SNOW : depth < 6 ? MAT.ICE : MAT.COMPACT;
      if (depth >= 0.7 && n2.noise3(x / 6, y / 6, z / 6) > 0.42) mat = MAT.MINERAL;
      if (depth > 3 && n.noise3(x / 9, y / 9, z / 9) > 0.5) mat = MAT.ROCK;
    } else {
      mat = depth < 0.6 && h > 40 ? MAT.SNOW : y < 16 ? MAT.ANCIENT : MAT.COMPACT;
      const v = n.noise3(x / 6, y / 6, z / 6 + 3);
      if (v > 0.45 - (h < 30 ? 0.12 : 0)) mat = MAT.VIOLET; else if (v < -0.6) mat = MAT.CRYSTAL;
    }
    field.set(x, y, z, f, mat);
  }

  // ---------------------------------------------------------------- placements
  const ground = (x, z, yStart) => { const hit = field.raycast(x, yStart, z, 0, -1, 0, yStart); return hit ? hit.y : -1; };
  const flat = (x, y, z) => { const nn = { x: 0, y: 0, z: 0 }; field.normal(x, y + 0.1, z, nn); return nn.y > 0.72; };
  const place = (type, count, test, yFrom = sy - 3, extra = {}) => {
    let tries = 0, done = 0;
    while (done < count && tries++ < count * 50) {
      const x = 8 + rand() * (sx - 16), z = 8 + rand() * (sz - 16);
      if (test && !test(x, z)) continue;
      const yy = typeof yFrom === 'function' ? yFrom(x, z) : yFrom;
      const y = ground(x, yy, z);
      if (y < 3 || !flat(x, y, z)) continue;
      out.props.push({ type, x, y: y - 0.15, z, rot: rand() * 6.28, s: 0.8 + rand() * 0.6, ...extra });
      done++;
    }
  };
  if (id === 'caves') {
    for (const c of chambers) {
      for (let k = 0; k < (c.id ? 14 : 9); k++) {
        const a = rand() * 6.28, r = rand() * (c.r - 1.5);
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        const y = ground(x, c.y + 2, z);
        if (y > 0 && flat(x, y, z)) out.props.push({ type: c.id ? 'violet_cluster' : rand() < 0.75 ? 'crystal_cluster' : 'mineral_rock', x, y: y - 0.1, z, rot: rand() * 6.28, s: 0.9 + rand() * 0.9 });
      }
    }
    const c0 = chambers[0];
    out.spawn = { x: c0.x + 2, y: ground(c0.x + 2, c0.y, c0.z + 3) + 0.1, z: c0.z + 3, yaw: 0 };
    out.places.push({ id: 'geode_hall', x: 100, y: 19, z: 28, r: 8 });
    out.buried.push({ id: 'crystal_heart', x: 100 + 9.6, y: 19, z: 28 });
    out.buried.push({ id: 'luminous_geode', x: 30, y: 18 - 7.4, z: 100 });
    out.buried.push({ id: 'miner_helmet', x: 98, y: 28, z: 98 + 7.8 });
  } else if (id === 'glacier') {
    place('ice_boulder', 34);
    place('fossil_block', 22);
    place('crystal_cluster', 8);
    place('mineral_rock', 10);
    for (let i = 0; i < 26; i++) { const x = 10 + rand() * 108, z = 10 + rand() * 108; const y = ground(x, 60, z); if (y > 20 && flat(x, y, z)) out.trees.push({ x, y: y - 0.3, z, s: 0.7 + rand() * 0.6, rot: rand() * 6 }); }
    // deepest crevasse point near the centre
    let best = { x: cx, z: cz, h: 99 };
    for (let i = 0; i < 400; i++) { const x = 20 + rand() * 88, z = 20 + rand() * 88; const h = Hs(x, z); if (h < best.h) best = { x, z, h }; }
    out.places.push({ id: 'crevasse', x: best.x, y: best.h + 2, z: best.z, r: 6 });
    out.buried.push({ id: 'sabertooth_skull', x: best.x + 2, y: best.h - 1.6, z: best.z });
    out.buried.push({ id: 'ancient_seed', x: 30, y: Hs(30, 90) - 3, z: 90 });
    out.buried.push({ id: 'blue_ice_core', x: 96, y: Hs(96, 40) - 4.5, z: 40 });
    out.buried.push({ id: 'expedition_flag', x: 52, y: Hs(52, 30) - 1.4, z: 30 });
    out.spawn = { x: cx, y: Hs(cx, cz + 30) + 1, z: cz + 30, yaw: 0 };
  } else if (id === 'industrial') {
    place('scrap_heap', 26);
    place('mineral_rock', 16);
    place('ice_boulder', 14);
    const sites = [[cx, cz, 'station'], [36, 40, 'tank'], [92, 36, 'crane'], [34, 92, 'tank'], [96, 94, 'pipes'], [64, 30, 'pipes'], [66, 100, 'crane']];
    for (const [x, z, kind] of sites) out.structures.push({ kind, x, y: Hs(x, z) - 0.2, z, rot: rand() * 6.28 });
    out.places.push({ id: 'old_station', x: cx, y: Hs(cx, cz) + 1.5, z: cz, r: 9 });
    out.buried.push({ id: 'brass_gear', x: 40, y: Hs(40, 44) - 1.5, z: 44 });
    out.buried.push({ id: 'station_logbook', x: cx + 4, y: Hs(cx, cz) - 2.4, z: cz - 3 });
    out.buried.push({ id: 'meteor_iron', x: 100, y: Hs(100, 70) - 5, z: 70 });
    out.spawn = { x: cx, y: Hs(cx, cz + 26) + 1, z: cz + 26, yaw: 0 };
  } else {
    place('violet_cluster', 22, (x, z) => Math.hypot(x - cx, z - cz) < 44);
    place('crystal_cluster', 12);
    place('mineral_rock', 8);
    out.structures.push({ kind: 'monolith', x: cx, y: Hs(cx, cz) - 0.5, z: cz, rot: 0.4 });
    out.places.push({ id: 'monolith', x: cx, y: Hs(cx, cz) + 3, z: cz, r: 10 });
    out.buried.push({ id: 'abyss_glyph', x: cx + 8, y: Hs(cx + 8, cz) - 1.4, z: cz });
    out.buried.push({ id: 'singing_ice', x: cx - 24, y: Hs(cx - 24, cz + 10) - 2.5, z: cz + 10 });
    out.buried.push({ id: 'core_fragment', x: cx, y: 4, z: cz + 6 });
    out.spawn = { x: cx, y: Hs(cx, cz + 52) + 1, z: cz + 52, yaw: 0 };
  }
  for (const b of out.buried) if (field.sample(b.x, b.y, b.z) < 0.5) b.y -= 1.2;
  out.outpost = { x: out.spawn.x + 2.5, y: out.spawn.y - 1, z: out.spawn.z + 1.5 };
  out.outpost.y = ground(out.outpost.x, out.spawn.y + 2, out.outpost.z);
  out.spawn.y += 0.2;
  return out;
}
