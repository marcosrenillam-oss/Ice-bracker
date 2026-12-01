// Collectible resource drops: they burst out of broken ice, settle, then fly into the backpack.
import * as THREE from 'three';
import { RESOURCES } from '../data/resources.js';
import { resourceGeometry, resourceMaterial } from '../render/resourceModels.js';

const CAP = 40; // per resource type
const MAGNET = 3.6;

export class Pickups {
  constructor(scene, field, envMap) {
    this.scene = scene;
    this.field = field;
    this.items = [];
    this.meshes = {};
    for (const id in RESOURCES) {
      const m = new THREE.InstancedMesh(resourceGeometry(RESOURCES[id].shape), resourceMaterial(id, envMap), CAP);
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      this.meshes[id] = m;
    }
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._e = new THREE.Euler();
    this._n = { x: 0, y: 0, z: 0 };
    this.time = 0;
  }

  spawn(id, amount, pos, normal) {
    // cap per type: merge into the oldest pickup of that type
    const same = this.items.filter((i) => i.id === id);
    if (same.length >= CAP) { same[0].amount += amount; return; }
    this.items.push({
      id, amount,
      p: new THREE.Vector3(pos.x, pos.y, pos.z),
      v: new THREE.Vector3(normal.x * 2.2 + (Math.random() - 0.5) * 2.5, 2.6 + Math.random() * 2, normal.z * 2.2 + (Math.random() - 0.5) * 2.5),
      age: 0, rot: Math.random() * 6, settled: false, fly: false,
    });
  }

  // canCollect(id, amount) -> number accepted (0 if backpack full)
  update(dt, playerPos, canCollect, onCollect) {
    this.time += dt;
    const f = this.field;
    const target = this._s.set(playerPos.x, playerPos.y + 1.0, playerPos.z);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      const d = it.p.distanceTo(target);
      if (it.age > 0.45 && d < MAGNET && canCollect(it.id) > 0) it.fly = true;
      if (it.fly) {
        const k = Math.min(1, dt * (6 + 14 / Math.max(d, 0.3)));
        it.p.lerp(target, k);
        if (d < 0.55) {
          const taken = canCollect(it.id, it.amount);
          if (taken > 0) {
            onCollect(it.id, taken, it.p);
            it.amount -= taken;
          }
          if (it.amount <= 0) { this.items.splice(i, 1); continue; }
          it.fly = false;
        }
      } else {
        it.v.y -= 14 * dt;
        it.p.addScaledVector(it.v, dt);
        const s = f.sample(it.p.x, it.p.y - 0.1, it.p.z);
        if (s > 0) {
          f.normal(it.p.x, it.p.y, it.p.z, this._n);
          it.p.x += this._n.x * s; it.p.y += this._n.y * s + 0.02; it.p.z += this._n.z * s;
          it.v.multiplyScalar(0.3);
          if (it.v.y < 0) it.v.y = Math.abs(it.v.y) * 0.3;
        }
      }
    }
    // write instances
    const counts = {};
    for (const id in this.meshes) counts[id] = 0;
    for (const it of this.items) {
      const m = this.meshes[it.id];
      const n = counts[it.id]++;
      if (n >= CAP) continue;
      const hover = it.fly ? 0 : Math.sin(this.time * 3 + it.rot) * 0.05 + 0.12;
      this._e.set(0.3, this.time * 1.8 + it.rot, 0.2);
      this._q.setFromEuler(this._e);
      const sc = it.amount > 3 ? 1.35 : 1;
      const p = it.p;
      this._m.compose(new THREE.Vector3(p.x, p.y + hover, p.z), this._q, new THREE.Vector3(sc, sc, sc));
      m.setMatrixAt(n, this._m);
    }
    for (const id in this.meshes) {
      const m = this.meshes[id];
      m.count = Math.min(CAP, counts[id]);
      m.visible = m.count > 0;
      if (m.visible) m.instanceMatrix.needsUpdate = true;
    }
  }

  serialize() {
    return this.items.slice(0, 120).map((i) => [i.id, i.amount, +i.p.x.toFixed(2), +i.p.y.toFixed(2), +i.p.z.toFixed(2)]);
  }

  restore(arr) {
    if (!Array.isArray(arr)) return;
    for (const [id, amount, x, y, z] of arr) {
      if (!RESOURCES[id]) continue;
      this.items.push({ id, amount, p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(), age: 1, rot: Math.random() * 6, fly: false });
    }
  }
}
