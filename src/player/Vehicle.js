// Drivable snowmobile: terrain-following arcade physics, collisions, tilt and a chase camera.
import * as THREE from 'three';
import { buildCharacter } from '../base/WorkerAgents.js';

export const VEHICLES = {
  snowmobile: {
    cost: { coins: 1500, mineral: 25, pure_ice: 10 }, requires: { workshop: 1 },
    speed: [12, 15, 19], cargo: [60, 110, 180],
    upgrades: [null, { coins: 3500, mineral: 40, ice_block: 20 }, { coins: 9000, metal_ingot: 12, gold: 6 }],
  },
};

function buildSnowmobile() {
  const g = new THREE.Group();
  const orange = new THREE.MeshStandardMaterial({ color: 0xe8741e, roughness: 0.35, metalness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.7 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xaab4be, roughness: 0.3, metalness: 0.85 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.05, transparent: true, opacity: 0.45 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffe0a0, emissiveIntensity: 3 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
  // body (front +z)
  add(new THREE.BoxGeometry(0.9, 0.42, 1.7), orange, 0, 0.62, 0.15);
  add(new THREE.BoxGeometry(0.8, 0.36, 0.9), orange, 0, 0.62, 1.1, 0.35, 0, 0);
  add(new THREE.BoxGeometry(0.62, 0.22, 1.1), dark, 0, 0.92, -0.45);
  add(new THREE.BoxGeometry(0.7, 0.5, 0.06), glass, 0, 1.05, 0.62, -0.5, 0, 0);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), steel, 0, 1.02, 0.45, 0, 0, Math.PI / 2);
  add(new THREE.BoxGeometry(0.22, 0.12, 0.05), lamp, 0, 0.75, 1.5, 0.35, 0, 0);
  // track
  add(new THREE.BoxGeometry(0.6, 0.3, 1.8), dark, 0, 0.3, -0.45);
  for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.62, 0.04, 0.06), steel, 0, 0.16, -1.25 + i * 0.27);
  // skis
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.12, 0.04, 1.4), steel, s * 0.48, 0.06, 1.0);
    add(new THREE.BoxGeometry(0.12, 0.04, 0.3), steel, s * 0.48, 0.12, 1.75, -0.6, 0, 0);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), dark, s * 0.42, 0.32, 1.0, 0, 0, s * 0.3);
  }
  // cargo rack
  add(new THREE.BoxGeometry(0.8, 0.06, 0.6), steel, 0, 0.98, -1.05);
  const crate = add(new THREE.BoxGeometry(0.5, 0.3, 0.4), new THREE.MeshStandardMaterial({ color: 0x7a5236, roughness: 0.8 }), 0, 1.16, -1.05);
  g.userData.crate = crate;
  return g;
}

export class Vehicle {
  constructor(scene, field) {
    this.field = field;
    this.obj = buildSnowmobile();
    this.obj.visible = false;
    scene.add(this.obj);
    // the player's avatar, seated (only shown while riding)
    this.rider = buildCharacter({ jacket: 0x1d2c44, skin: 0xf1c9a5, helmet: 0xe07a26, job: 'explorer' });
    const ud = this.rider.userData;
    ud.legs.forEach((l) => { l.rotation.x = -1.25; });
    ud.arms.forEach((a) => { a.rotation.x = -1.1; });
    if (ud.prop) ud.prop.visible = false;
    this.rider.position.set(0, 0.32, -0.45);
    this.rider.visible = false;
    this.obj.add(this.rider);
    this.headlight = new THREE.SpotLight(0xfff0d0, 0, 26, 0.55, 0.5, 1.2);
    this.obj.add(this.headlight);
    this.headlight.position.set(0, 0.8, 1.5);
    this.headlight.target.position.set(0, 0, 9);
    this.obj.add(this.headlight.target);
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.v = 0;
    this.vy = 0;
    this.camYaw = 0;
    this.camPitch = -0.18;
    this.level = 1;
    this.tilt = new THREE.Quaternion();
    this._n = { x: 0, y: 0, z: 0 };
    this.colliders = [];
  }

  place(x, y, z, yaw) { this.pos.set(x, y, z); this.yaw = yaw; this.v = 0; this.vy = 0; this.sync(1); }

  ground(x, y, z) {
    const f = this.field;
    for (let t = -1.6; t < 8; t += 0.2) if (f.sample(x, y - t, z) > 0) {
      let a = y - t + 0.2, b = y - t;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (f.sample(x, m, z) > 0) b = m; else a = m; }
      return a;
    }
    return -Infinity;
  }

  update(dt, input, speedMax) {
    const thr = input.move.y, steer = input.move.x;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (thr > 0.05) this.v += thr * 10 * dt;
    else if (thr < -0.05) this.v += thr * (this.v > 0.5 ? 16 : 6) * dt;
    else this.v *= Math.max(0, 1 - 0.9 * dt);
    this.v = Math.max(-4, Math.min(speedMax, this.v));
    const grip = Math.min(1, Math.abs(this.v) / 3);
    this.yaw -= steer * 1.9 * dt * grip * Math.sign(this.v || 1);
    // look input orbits the chase camera
    this.camYaw -= input.look.x; this.camPitch = Math.max(-0.7, Math.min(0.25, this.camPitch - input.look.y));
    this.camYaw *= Math.max(0, 1 - dt * (Math.abs(this.v) > 2 ? 1.2 : 0.1));

    const nx = this.pos.x + fwd.x * this.v * dt, nz = this.pos.z + fwd.z * this.v * dt;
    const front = this.field.sample(nx + fwd.x * 1.4 * Math.sign(this.v || 1), this.pos.y + 0.7, nz + fwd.z * 1.4 * Math.sign(this.v || 1));
    const gy = this.ground(nx, this.pos.y + 1.2, nz);
    let blocked = front > 0 || gy - this.pos.y > 1.1;
    for (const c of this.colliders) {
      if (!c.cyl || this.pos.y + 1 < c.y0 || this.pos.y > c.y1) continue;
      if (Math.hypot(nx - c.x, nz - c.z) < c.r + 0.9) { blocked = true; break; }
    }
    if (blocked) {
      if (Math.abs(this.v) > 6) this.onBump?.(Math.abs(this.v));
      this.v *= -0.25;
    } else {
      this.pos.x = Math.max(4, Math.min(this.field.sx - 4, nx));
      this.pos.z = Math.max(4, Math.min(this.field.sz - 4, nz));
      if (gy > -Infinity) {
        if (this.pos.y > gy + 0.15) { this.vy -= 20 * dt; this.pos.y += this.vy * dt; if (this.pos.y < gy) { this.pos.y = gy; this.vy = 0; } }
        else { this.pos.y = gy; this.vy = Math.max(0, this.vy); }
      }
    }
    this.sync(dt);
  }

  sync(dt) {
    this.field.normal(this.pos.x, this.pos.y + 0.05, this.pos.z, this._n);
    const up = new THREE.Vector3(this._n.x, Math.max(0.5, this._n.y), this._n.z).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw));
    this.tilt.slerp(q, Math.min(1, dt * 8));
    this.obj.quaternion.copy(this.tilt);
    this.obj.position.copy(this.pos);
  }

  applyCamera(cam) {
    const a = this.yaw + Math.PI + this.camYaw;
    const dist = 5.2, h = 2.1 - this.camPitch * 3;
    const target = this.pos.clone().add(new THREE.Vector3(0, 1.3, 0));
    const want = target.clone().add(new THREE.Vector3(Math.sin(a) * dist, h, Math.cos(a) * dist));
    // keep the camera out of the ice
    if (this.field.sample(want.x, want.y, want.z) > -0.3) want.y = Math.max(want.y, this.ground(want.x, want.y + 3, want.z) + 1.2);
    cam.position.lerp(want, 0.25);
    cam.lookAt(target.x - Math.sin(a) * 2, target.y, target.z - Math.cos(a) * 2);
  }
}
