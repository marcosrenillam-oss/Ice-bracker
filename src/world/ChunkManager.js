// Terrain meshes. The field is meshed per 16³ chunk (only touched chunks are re-meshed after digging),
// but chunks are drawn in 32×64×32 m column groups so the whole valley costs ~25 draw calls.
import * as THREE from 'three';
import { CHUNK } from './VoxelField.js';
import { meshChunk } from './SurfaceNets.js';

const GROUP = 2; // chunks per group along x and z

export class ChunkManager {
  constructor(scene, field, material) {
    this.scene = scene;
    this.field = field;
    this.material = material;
    this.data = new Map(); // chunk key -> mesh data | null
    this.meshes = new Map(); // group key -> Mesh
    this.dirty = new Set(); // chunk keys
    this.group = new THREE.Group();
    this.group.name = 'terrain';
    scene.add(this.group);
    this.drawDistance = 140;
    this.gx = Math.ceil(field.cx / GROUP);
  }

  chunkCoords(key) {
    const f = this.field;
    return [key % f.cx, Math.floor(key / f.cx) % f.cy, Math.floor(key / (f.cx * f.cy))];
  }
  groupOf(key) { const [i, , k] = this.chunkCoords(key); return Math.floor(i / GROUP) + this.gx * Math.floor(k / GROUP); }

  buildAll() {
    const f = this.field;
    for (let k = 0; k < f.cz; k++) for (let j = 0; j < f.cy; j++) for (let i = 0; i < f.cx; i++) {
      const key = i + f.cx * (j + f.cy * k);
      this.data.set(key, meshChunk(f, i, j, k));
    }
    const groups = new Set();
    for (const key of this.data.keys()) groups.add(this.groupOf(key));
    for (const g of groups) this.buildGroup(g);
  }

  markDirty(keys) { for (const k of keys) this.dirty.add(k); }

  // Re-mesh dirty chunks immediately (mining feedback must be instant), then rebuild their groups.
  flush() {
    if (!this.dirty.size) return;
    const f = this.field;
    const groups = new Set();
    for (const key of this.dirty) {
      const [i, j, k] = this.chunkCoords(key);
      this.data.set(key, meshChunk(f, i, j, k));
      groups.add(this.groupOf(key));
    }
    this.dirty.clear();
    for (const g of groups) this.buildGroup(g);
  }

  buildGroup(gkey) {
    const f = this.field;
    const gi = gkey % this.gx, gk = Math.floor(gkey / this.gx);
    const parts = [];
    let nv = 0, ni = 0;
    for (let k = gk * GROUP; k < Math.min(f.cz, gk * GROUP + GROUP); k++)
      for (let j = 0; j < f.cy; j++)
        for (let i = gi * GROUP; i < Math.min(f.cx, gi * GROUP + GROUP); i++) {
          const d = this.data.get(i + f.cx * (j + f.cy * k));
          if (d) { parts.push(d); nv += d.position.length / 3; ni += d.index.length; }
        }
    let mesh = this.meshes.get(gkey);
    if (!parts.length) {
      if (mesh) { this.group.remove(mesh); mesh.geometry.dispose(); this.meshes.delete(gkey); }
      return;
    }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), mat = new Float32Array(nv * 4);
    const idx = nv < 65535 ? new Uint16Array(ni) : new Uint32Array(ni);
    let vo = 0, io = 0;
    for (const d of parts) {
      pos.set(d.position, vo * 3); nor.set(d.normal, vo * 3); col.set(d.color, vo * 3); mat.set(d.mat, vo * 4);
      for (let t = 0; t < d.index.length; t++) idx[io + t] = d.index[t] + vo;
      vo += d.position.length / 3; io += d.index.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    if (mesh) { mesh.geometry.dispose(); mesh.geometry = g; }
    else {
      mesh = new THREE.Mesh(g, this.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.center = new THREE.Vector3((gi + 0.5) * CHUNK * GROUP, f.sy / 2, (gk + 0.5) * CHUNK * GROUP);
      this.meshes.set(gkey, mesh);
      this.group.add(mesh);
    }
  }

  updateVisibility(camPos) {
    const d = this.drawDistance + CHUNK * GROUP * 0.7;
    const d2 = d * d;
    for (const mesh of this.meshes.values()) {
      const c = mesh.userData.center;
      const dx = c.x - camPos.x, dz = c.z - camPos.z;
      mesh.visible = dx * dx + dz * dz < d2;
    }
  }

  dispose() {
    for (const m of this.meshes.values()) m.geometry.dispose();
    this.meshes.clear();
    this.data.clear();
    this.scene.remove(this.group);
  }
}
