// Owns terrain chunk meshes: initial build, incremental remeshing after excavation, distance culling.
import * as THREE from 'three';
import { CHUNK } from './VoxelField.js';
import { meshChunk } from './SurfaceNets.js';

export class ChunkManager {
  constructor(scene, field, material) {
    this.scene = scene;
    this.field = field;
    this.material = material;
    this.meshes = new Map();
    this.dirty = new Set();
    this.group = new THREE.Group();
    this.group.name = 'terrain';
    scene.add(this.group);
    this.drawDistance = 140;
  }

  buildAll() {
    const f = this.field;
    for (let k = 0; k < f.cz; k++) for (let j = 0; j < f.cy; j++) for (let i = 0; i < f.cx; i++) this.rebuild(i + f.cx * (j + f.cy * k));
  }

  markDirty(keys) { for (const k of keys) this.dirty.add(k); }

  // Remesh dirty chunks immediately (mining feedback must be instant).
  flush(max = 8) {
    let n = 0;
    for (const k of this.dirty) {
      this.dirty.delete(k);
      this.rebuild(k);
      if (++n >= max) break;
    }
  }

  rebuild(key) {
    const f = this.field;
    const i = key % f.cx, j = Math.floor(key / f.cx) % f.cy, k = Math.floor(key / (f.cx * f.cy));
    const data = meshChunk(f, i, j, k);
    let mesh = this.meshes.get(key);
    if (!data) {
      if (mesh) { this.group.remove(mesh); mesh.geometry.dispose(); this.meshes.delete(key); }
      return;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(data.color, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(data.mat, 4));
    g.setIndex(new THREE.BufferAttribute(data.index, 1));
    g.computeBoundingSphere();
    if (mesh) { mesh.geometry.dispose(); mesh.geometry = g; }
    else {
      mesh = new THREE.Mesh(g, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.center = new THREE.Vector3((i + 0.5) * CHUNK, (j + 0.5) * CHUNK, (k + 0.5) * CHUNK);
      this.meshes.set(key, mesh);
      this.group.add(mesh);
    }
  }

  updateVisibility(camPos) {
    const d2 = this.drawDistance * this.drawDistance;
    for (const mesh of this.meshes.values()) {
      const c = mesh.userData.center;
      const dx = c.x - camPos.x, dz = c.z - camPos.z;
      mesh.visible = dx * dx + dz * dz < d2;
    }
  }

  dispose() {
    for (const m of this.meshes.values()) m.geometry.dispose();
    this.meshes.clear();
    this.scene.remove(this.group);
  }
}
