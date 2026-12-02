// Destructible surface formations (ice boulders, crystal clusters, mineral rocks) rendered with
// instancing. Each instance has its own damage value that drives a crack shader.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPropMaterial, makeGlowTexture } from '../render/materials.js';
import { PROPS } from '../data/collection.js';
import { mulberry32 } from '../core/noise.js';

// Seconds for a depleted node to grow back (tycoon resource nodes).
const RESPAWN_S = { ice_boulder: 45, crystal_cluster: 90, violet_cluster: 150, mineral_rock: 100, fossil_block: 120, scrap_heap: 110 };

function jitter(geo, amt, seed) {
  const r = mulberry32(seed);
  const p = geo.attributes.position;
  const map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!map.has(k)) map.set(k, [(r() - 0.5) * amt, (r() - 0.5) * amt, (r() - 0.5) * amt]);
    const d = map.get(k);
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

function crystalGeometry(seed) {
  const r = mulberry32(seed);
  const parts = [];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const h = i === 0 ? 1.3 : 0.5 + r() * 0.7;
    const w = i === 0 ? 0.17 : 0.07 + r() * 0.08;
    const body = new THREE.CylinderGeometry(w, w * 1.1, h, 6, 1);
    body.translate(0, h / 2, 0);
    const tip = new THREE.ConeGeometry(w, w * 2.2, 6, 1);
    tip.translate(0, h + w * 1.1, 0);
    const g = mergeGeometries([body.toNonIndexed(), tip.toNonIndexed()]);
    const tilt = i === 0 ? 0.05 : 0.35 + r() * 0.45;
    const a = r() * Math.PI * 2;
    g.rotateX(tilt);
    g.rotateY(a);
    if (i > 0) g.translate(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12);
    parts.push(g);
  }
  const base = new THREE.DodecahedronGeometry(0.3, 0);
  base.scale(1.2, 0.45, 1.2);
  parts.push(base.toNonIndexed());
  const out = mergeGeometries(parts);
  out.computeVertexNormals();
  return out;
}

export class Props {
  constructor(scene, envMap) {
    this.scene = scene;
    this.list = [];
    this.meshes = {};
    this.glows = {};
    const glowTex = makeGlowTexture(64);
    this.geos = {
      ice_boulder: jitter(new THREE.IcosahedronGeometry(1, 1).scale(1.15, 0.85, 1.0).translate(0, 0.62, 0), 0.32, 4),
      crystal_cluster: crystalGeometry(11),
      violet_cluster: crystalGeometry(23),
      mineral_rock: jitter(new THREE.DodecahedronGeometry(0.85, 1).scale(1.1, 0.75, 1).translate(0, 0.45, 0), 0.28, 7),
      fossil_block: (() => {
        const ice = jitter(new THREE.BoxGeometry(1.5, 1.1, 1.2, 2, 2, 2).translate(0, 0.55, 0), 0.18, 13).toNonIndexed();
        const bone = new THREE.CapsuleGeometry(0.08, 0.9, 3, 6).rotateZ(1.2).translate(0, 0.55, 0).toNonIndexed();
        const rib = new THREE.TorusGeometry(0.28, 0.04, 5, 10, Math.PI).rotateY(0.6).translate(0.15, 0.5, 0.1).toNonIndexed();
        for (const g of [ice, bone, rib]) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
        const m = mergeGeometries([ice, bone, rib]); m.computeVertexNormals(); return m;
      })(),
      scrap_heap: (() => {
        const parts = [];
        const r = mulberry32(31);
        for (let i = 0; i < 7; i++) {
          const g = (i % 3 === 0 ? new THREE.CylinderGeometry(0.18, 0.18, 1.2, 8) : new THREE.BoxGeometry(0.3 + r() * 0.6, 0.12 + r() * 0.3, 0.3 + r() * 0.7)).toNonIndexed();
          g.rotateX(r() * 2); g.rotateY(r() * 6); g.translate((r() - 0.5) * 1.2, 0.25 + r() * 0.5, (r() - 0.5) * 1.2);
          for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
          parts.push(g);
        }
        const m = mergeGeometries(parts); m.computeVertexNormals(); return m;
      })(),
    };
    this.mats = {
      ice_boulder: createPropMaterial({ color: 0x8cc9ee, roughness: 0.05, opacity: 0.93, envMap, envMapIntensity: 1.4, inner: [0.08, 0.26, 0.48] }),
      crystal_cluster: createPropMaterial({ color: 0x5ad8ff, roughness: 0.12, envMap, emissive: 0x0b6ea6, emissiveIntensity: 1.2, inner: [0.25, 0.7, 1.0] }),
      violet_cluster: createPropMaterial({ color: 0xa47cff, roughness: 0.12, envMap, emissive: 0x4a1ab0, emissiveIntensity: 1.3, inner: [0.5, 0.3, 1.0] }),
      mineral_rock: createPropMaterial({ color: 0x4d4440, roughness: 0.85, envMap, envMapIntensity: 0.3, inner: [0.02, 0.02, 0.03], veins: [1.4, 0.55, 0.12] }),
      fossil_block: createPropMaterial({ color: 0x7fb4dc, roughness: 0.1, envMap, envMapIntensity: 1.2, inner: [0.06, 0.18, 0.3], veins: [0.5, 0.45, 0.3] }),
      scrap_heap: createPropMaterial({ color: 0x7a5a44, roughness: 0.6, metalness: 0.6, envMap, envMapIntensity: 0.6, inner: [0.02, 0.01, 0.0], veins: [0.6, 0.25, 0.05] }),
    };
    this.glowTex = glowTex;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this.wobble = new Map();
  }

  build(defs, saved = {}) {
    // defs from terrain generation; saved = { [id]: { dead, t, dmg } }
    const byType = {};
    defs.forEach((d, i) => {
      const P = PROPS[d.type];
      const st = saved[i] || {};
      const p = { id: i, ...d, hp: P.hp, dmg: st.dmg || 0, dead: !!st.dead, deadAt: st.t || 0, idx: 0 };
      (byType[d.type] ||= []).push(p);
      this.list.push(p);
    });
    for (const type in byType) {
      const arr = byType[type];
      const mesh = new THREE.InstancedMesh(this.geos[type], this.mats[type], arr.length);
      const dmg = new THREE.InstancedBufferAttribute(new Float32Array(arr.length), 1);
      mesh.geometry = mesh.geometry.clone();
      mesh.geometry.setAttribute('aDamage', dmg);
      mesh.castShadow = type !== 'ice_boulder';
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.userData.dmg = dmg;
      arr.forEach((p, i) => { p.idx = i; p.mesh = mesh; });
      this.meshes[type] = { mesh, arr };
      this.scene.add(mesh);
      if (type === 'crystal_cluster' || type === 'violet_cluster') {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(arr.length * 3), 3));
        const pm = new THREE.PointsMaterial({
          map: this.glowTex, size: 3.2, sizeAttenuation: true, transparent: true, depthWrite: false,
          blending: THREE.AdditiveBlending, color: type === 'violet_cluster' ? 0x8a5cff : 0x3fc8ff, opacity: 0.55,
        });
        const pts = new THREE.Points(g, pm);
        this.glows[type] = pts;
        this.scene.add(pts);
      }
      arr.forEach((p) => this.writeInstance(p));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  writeInstance(p, wob = 0) {
    const { mesh } = this.meshes[p.type];
    this._q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.rot);
    // depleted nodes leave a small remnant that visibly grows back
    const grow = p.dead ? Math.min(1, (Date.now() - p.deadAt) / (RESPAWN_S[p.type] * 1000)) : 1;
    const s = p.dead ? p.s * (0.16 + 0.34 * grow) : p.s * (1 + wob);
    this._s.set(s, s * (1 - wob * 0.5), s);
    this._p.set(p.x, p.y, p.z);
    this._m.compose(this._p, this._q, this._s);
    mesh.setMatrixAt(p.idx, this._m);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.userData.dmg.setX(p.idx, p.dead ? 0 : Math.min(1, p.dmg / p.hp));
    mesh.userData.dmg.needsUpdate = true;
    const glow = this.glows[p.type];
    if (glow) {
      const a = glow.geometry.attributes.position;
      if (p.dead) a.setXYZ(p.idx, 0, -999, 0);
      else a.setXYZ(p.idx, p.x, p.y + 0.8 * p.s, p.z);
      a.needsUpdate = true;
    }
  }

  // Ray-sphere test against live props. Returns { prop, t } or null.
  raycast(o, d, maxT) {
    let best = null, bt = maxT;
    for (const p of this.list) {
      if (p.dead) continue;
      const P = PROPS[p.type];
      const r = P.r * p.s;
      const cx = p.x - o.x, cy = p.y + P.h * 0.5 * p.s - o.y, cz = p.z - o.z;
      const b = cx * d.x + cy * d.y + cz * d.z;
      if (b < 0) continue;
      const c = cx * cx + cy * cy + cz * cz - r * r;
      const disc = b * b - c;
      if (disc < 0) continue;
      const t = b - Math.sqrt(disc);
      if (t < bt && t > -r) { bt = Math.max(0, t); best = p; }
    }
    return best ? { prop: best, t: bt } : null;
  }

  damage(p, amount) {
    p.dmg += amount;
    this.wobble.set(p, 1);
    if (p.dmg >= p.hp) {
      p.dead = true;
      p.deadAt = Date.now();
      p.dmg = 0;
      this.wobble.delete(p);
      this.writeInstance(p);
      return true;
    }
    this.writeInstance(p, 0.06);
    return false;
  }

  colliders() {
    return this.list.filter((p) => !p.dead).map((p) => {
      const P = PROPS[p.type];
      return { cyl: true, x: p.x, z: p.z, r: P.r * p.s * 0.8, y0: p.y, y1: p.y + P.h * p.s * 0.9, prop: p };
    });
  }

  update(dt) {
    for (const [p, w] of this.wobble) {
      const nw = w - dt * 6;
      if (nw <= 0) { this.wobble.delete(p); this.writeInstance(p, 0); }
      else this.writeInstance(p, Math.sin(nw * 20) * 0.04 * nw);
    }
  }

  // Regrow formations so old regions never run dry. Returns true if colliders changed.
  respawnTick(now) {
    let changed = false;
    for (const p of this.list) {
      if (!p.dead) continue;
      if (now - p.deadAt > RESPAWN_S[p.type] * 1000) { p.dead = false; p.dmg = 0; this.writeInstance(p); changed = true; this.onRespawn?.(p); }
      else this.writeInstance(p);
    }
    return changed;
  }
  respawnLeft(p, now = Date.now()) { return Math.max(0, RESPAWN_S[p.type] - (now - p.deadAt) / 1000); }


  serialize() {
    const out = {};
    for (const p of this.list) if (p.dead || p.dmg > 0) out[p.id] = { dead: p.dead, t: p.deadAt, dmg: p.dmg };
    return out;
  }
}
