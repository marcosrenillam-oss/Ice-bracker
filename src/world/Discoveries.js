// Buried unique discoveries + named hidden places. Objects sit inside the ice and become reachable
// once the surrounding material is excavated. A faint shimmer leaks to the nearest open air as a hint.
import * as THREE from 'three';
import { buildDiscoveryModel } from '../render/resourceModels.js';
import { makeGlowTexture } from '../render/materials.js';
import { bus } from '../core/events.js';

export class Discoveries {
  constructor(scene, field, state) {
    this.scene = scene;
    this.field = field;
    this.state = state;
    this.items = [];
    this.places = [];
    this.time = 0;
    this.hintTex = makeGlowTexture(64);
  }

  wstate() { return this.ws || this.state.world; }

  build(buried, places) {
    const moundMat = new THREE.MeshStandardMaterial({ color: 0xa8dcff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.55, emissive: 0x1a4a70, emissiveIntensity: 0.6, flatShading: true });
    for (const b of buried) {
      if (this.state.collection[b.id]) continue;
      // tycoon: the find rests on the surface inside a glittering ice mound
      let p = new THREE.Vector3(b.x, b.y, b.z);
      if (this.field.sample(p.x, p.y, p.z) > -0.2) { const air = this.findAir(p.x, p.y, p.z); if (air) p = air; }
      const hit = this.field.raycast(p.x, p.y + 0.5, p.z, 0, -1, 0, 30);
      if (hit) p.y = hit.y;
      const model = buildDiscoveryModel(b.id);
      model.position.set(p.x, p.y + 0.55, p.z);
      model.scale.setScalar(0.85);
      model.userData.baseRot = model.rotation.clone();
      model.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      this.scene.add(model);
      const mound = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), moundMat);
      mound.scale.set(1, 0.8, 1);
      mound.position.set(p.x, p.y + 0.45, p.z);
      mound.castShadow = true;
      this.scene.add(mound);
      const sm = new THREE.SpriteMaterial({ map: this.hintTex, color: 0xffd27a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
      const sp = new THREE.Sprite(sm);
      sp.scale.setScalar(1.4);
      sp.position.set(p.x, p.y + 1.3, p.z);
      this.scene.add(sp);
      this.items.push({ ...b, x: p.x, y: p.y + 0.55, z: p.z, model, mound, hint: sp, r: 0.85, done: false, revealed: true });
    }
    this.places = places.map((p) => ({ ...p, found: !!this.wstate().places[p.id] }));
  }

  findAir(x, y, z) {
    const f = this.field;
    let best = null, bd = Infinity;
    const dirs = [];
    for (let i = 0; i < 26; i++) {
      const dx = (i % 3) - 1, dy = (Math.floor(i / 3) % 3) - 1, dz = Math.floor(i / 9) - 1;
      if (dx || dy || dz) dirs.push(new THREE.Vector3(dx, dy, dz).normalize());
    }
    dirs.push(new THREE.Vector3(0, 1, 0));
    for (const d of dirs) {
      for (let t = 0.5; t < 7; t += 0.25) {
        if (f.sample(x + d.x * t, y + d.y * t, z + d.z * t) < -0.3) {
          if (t < bd) { bd = t; best = new THREE.Vector3(x + d.x * (t + 0.2), y + d.y * (t + 0.2), z + d.z * (t + 0.2)); }
          break;
        }
      }
    }
    return best;
  }

  // Only exposed objects can be hit: the ray must reach them before the ice does.
  raycast(o, d, maxT) {
    let best = null, bt = maxT;
    for (const it of this.items) {
      if (it.done) continue;
      const cx = it.x - o.x, cy = it.y - o.y, cz = it.z - o.z;
      const b = cx * d.x + cy * d.y + cz * d.z;
      if (b < 0) continue;
      const c = cx * cx + cy * cy + cz * cz - it.r * it.r;
      const disc = b * b - c;
      if (disc < 0) continue;
      const t = b - Math.sqrt(disc);
      if (t < bt) { bt = t; best = it; }
    }
    return best ? { item: best, t: bt } : null;
  }

  // Exposure: fraction of directions around the object that are open air.
  exposure(it) {
    const f = this.field;
    let open = 0;
    const s = 0.75;
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const [dx, dy, dz] of dirs) if (f.sample(it.x + dx * s, it.y + dy * s, it.z + dz * s) < 0) open++;
    return open / 6;
  }

  onExcavate(x, y, z, r) {
    for (const it of this.items) {
      if (it.done) continue;
      const d = Math.hypot(it.x - x, it.y - y, it.z - z);
      if (d < r + 2.5) {
        const h = this.findAir(it.x, it.y, it.z);
        if (h) { it.hint.position.copy(h); it.hint.visible = true; }
        if (!it.revealed && this.exposure(it) > 0) { it.revealed = true; bus.emit('revealed', it.id); }
      }
    }
  }

  collect(it) {
    if (it.done) return;
    it.done = true;
    it.lift = 0;
    bus.emit('discovered', it.id);
  }

  update(dt, playerPos) {
    this.time += dt;
    for (const it of this.items) {
      if (it.done) {
        if (it.model.visible) {
          it.lift += dt;
          it.model.position.y += dt * 1.4;
          it.model.rotation.y += dt * 6;
          it.model.scale.setScalar(Math.max(0.01, 1 - it.lift * 1.2));
          it.hint.visible = false;
          if (it.mound) it.mound.visible = false;
          if (it.lift > 0.85) { it.model.visible = false; }
        }
        continue;
      }
      it.hint.material.opacity = 0.55 + 0.35 * Math.sin(this.time * 2.4 + it.x);
      it.hint.scale.setScalar(0.6 + 0.25 * Math.sin(this.time * 1.7 + it.z));
      if (it.revealed) it.model.rotation.y = it.model.userData.baseRot.y + Math.sin(this.time) * 0.08;
    }
    for (const p of this.places) {
      if (p.found) continue;
      const d = Math.hypot(playerPos.x - p.x, (playerPos.y - p.y) * 1.3, playerPos.z - p.z);
      if (d < p.r) {
        p.found = true;
        this.wstate().places[p.id] = Date.now();
        bus.emit('place', p.id);
      }
    }
  }
}
