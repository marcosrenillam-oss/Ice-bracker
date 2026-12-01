// Drivable vehicles: terrain-following arcade physics, collisions, tilt, chase camera and per-type tools.
import * as THREE from 'three';
import { buildCharacter } from '../base/WorkerAgents.js';
import { applySurface } from '../render/materials.js';

// requires: building levels and/or research ids. dig: excavation tool used with the mine button.
export const VEHICLES = {
  snowmobile: {
    cost: { coins: 1500, mineral: 25, pure_ice: 10 }, requires: { workshop: 1 },
    speed: [12, 15, 19], cargo: [60, 110, 180],
    upgrades: [null, { coins: 3500, mineral: 40, ice_block: 20 }, { coins: 9000, metal_ingot: 12, gold: 6 }],
  },
  crawler: {
    cost: { coins: 6000, metal_ingot: 10, crystal_frag: 30 }, requires: { garage: 1, research: 'xp3' },
    speed: [13, 16], cargo: [90, 150], scanner: true,
    upgrades: [null, { coins: 12000, crystal_component: 4, metal_ingot: 15 }],
  },
  cargo_truck: {
    cost: { coins: 8000, metal_ingot: 15, ice_block: 40 }, requires: { garage: 1, research: 'xp3' },
    speed: [9, 11], cargo: [280, 420],
    upgrades: [null, { coins: 14000, metal_ingot: 25, compressed_ice: 20 }],
  },
  excavator: {
    cost: { coins: 15000, metal_ingot: 25, gold: 8 }, requires: { garage: 2, research: 'ex5' },
    speed: [5.5, 7], cargo: [160, 260], dig: { kind: 'bucket', r: 1.7, every: 0.45, yield: 1.2 },
    upgrades: [null, { coins: 25000, metal_ingot: 40, crystal_component: 8 }],
  },
  drill_rig: {
    cost: { coins: 18000, metal_ingot: 30, rare_crystal: 10 }, requires: { garage: 2, research: 'ex3' },
    speed: [5, 6.5], cargo: [130, 220], dig: { kind: 'drill', r: 1.25, every: 0.18, yield: 1.35 },
    upgrades: [null, { coins: 28000, crystal_component: 10, metal_ingot: 30 }],
  },
  industrial_truck: {
    cost: { coins: 30000, metal_ingot: 50, compressed_ice: 40 }, requires: { garage: 3, research: 'in5' },
    speed: [8, 10], cargo: [650, 1000],
    upgrades: [null, { coins: 45000, crystal_component: 15, metal_ingot: 60 }],
  },
};
export const VEHICLE_ORDER = ['snowmobile', 'crawler', 'cargo_truck', 'excavator', 'drill_rig', 'industrial_truck'];

const MAT = {};
function mats() {
  if (MAT.orange) return MAT;
  Object.assign(MAT, {
    orange: new THREE.MeshStandardMaterial({ color: 0xe8741e, roughness: 0.35, metalness: 0.3 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xf0b030, roughness: 0.4, metalness: 0.3 }),
    navy: new THREE.MeshStandardMaterial({ color: 0x2b3f60, roughness: 0.45, metalness: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.7 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xaab4be, roughness: 0.3, metalness: 0.85 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.05, transparent: true, opacity: 0.5, metalness: 0.2 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffe0a0, emissiveIntensity: 3 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x7a5236, roughness: 0.8 }),
    cyan: new THREE.MeshStandardMaterial({ color: 0x6fe3ff, emissive: 0x2fb8ff, emissiveIntensity: 2 }),
  });
  for (const [k, kind] of [['orange', 'paint'], ['yellow', 'paint'], ['navy', 'paint'], ['dark', 'metal'], ['wood', 'wood']]) applySurface(MAT[k], kind);
  return MAT;
}

function buildModel(type) {
  const M = mats();
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m; };
  const wheels = (xs, zs, r, w) => { for (const x of xs) for (const z of zs) { add(new THREE.CylinderGeometry(r, r, w, 14), M.dark, x, r, z, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 10), M.steel, x, r, z, 0, 0, Math.PI / 2); } };
  const tracks = (x, len, h) => { for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.55, h, len), M.dark, s * x, h / 2, 0); for (let i = 0; i < Math.floor(len / 0.3); i++) add(new THREE.BoxGeometry(0.57, 0.05, 0.08), M.steel, s * x, 0.03, -len / 2 + 0.15 + i * 0.3); } };
  let seat = new THREE.Vector3(0, 0.32, -0.45), cam = { dist: 5.2, h: 2.1 };
  if (type === 'snowmobile') {
    add(new THREE.BoxGeometry(0.9, 0.42, 1.7), M.orange, 0, 0.62, 0.15);
    add(new THREE.BoxGeometry(0.8, 0.36, 0.9), M.orange, 0, 0.62, 1.1, 0.35);
    add(new THREE.BoxGeometry(0.62, 0.22, 1.1), M.dark, 0, 0.92, -0.45);
    add(new THREE.BoxGeometry(0.7, 0.5, 0.06), M.glass, 0, 1.05, 0.62, -0.5);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), M.steel, 0, 1.02, 0.45, 0, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(0.22, 0.12, 0.05), M.lamp, 0, 0.75, 1.5, 0.35);
    add(new THREE.BoxGeometry(0.6, 0.3, 1.8), M.dark, 0, 0.3, -0.45);
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.62, 0.04, 0.06), M.steel, 0, 0.16, -1.25 + i * 0.27);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.12, 0.04, 1.4), M.steel, s * 0.48, 0.06, 1.0);
      add(new THREE.BoxGeometry(0.12, 0.04, 0.3), M.steel, s * 0.48, 0.12, 1.75, -0.6);
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), M.dark, s * 0.42, 0.32, 1.0, 0, 0, s * 0.3);
    }
    add(new THREE.BoxGeometry(0.8, 0.06, 0.6), M.steel, 0, 0.98, -1.05);
    add(new THREE.BoxGeometry(0.5, 0.3, 0.4), M.wood, 0, 1.16, -1.05);
  } else if (type === 'cargo_truck' || type === 'industrial_truck') {
    const big = type === 'industrial_truck' ? 1.35 : 1;
    const body = type === 'industrial_truck' ? M.yellow : M.orange;
    add(new THREE.BoxGeometry(2.2 * big, 1.6, 1.8), body, 0, 1.55, 1.9 * big);
    add(new THREE.BoxGeometry(2.0 * big, 0.7, 0.05), M.glass, 0, 1.95, 1.9 * big + 0.92);
    add(new THREE.BoxGeometry(2.3 * big, 0.3, 4.8 * big), M.dark, 0, 0.85, -0.3);
    if (type === 'industrial_truck') add(new THREE.BoxGeometry(2.8, 2.3, 4.6), M.navy, 0, 2.15, -1.3);
    else { add(new THREE.BoxGeometry(2.3, 0.7, 3.2), body, 0, 1.35, -1.4); for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.7, 0.6, 0.7), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.15, emissive: 0x0e3450 }), -0.6 + i * 0.6, 1.95, -1.4 + (i % 2) * 0.6); }
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.25, 0.14, 0.05), M.lamp, s * 0.75 * big, 1.1, 2.85 * big);
    wheels([-1.15 * big, 1.15 * big], [1.9 * big, -0.6, -2.0 * big], 0.55 * big, 0.45);
    seat = new THREE.Vector3(-0.45, 1.0, 1.9 * big); cam = { dist: 9 * big, h: 3.6 };
  } else if (type === 'crawler') {
    tracks(0.95, 3.4, 0.7);
    add(new THREE.CapsuleGeometry(0.85, 1.8, 4, 12), M.navy, 0, 1.4, 0, Math.PI / 2);
    add(new THREE.BoxGeometry(1.3, 0.6, 0.06), M.glass, 0, 1.65, 1.6, -0.4);
    add(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), M.steel, 0.5, 2.6, -0.8);
    const dish = add(new THREE.SphereGeometry(0.45, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3), M.steel, 0.5, 3.4, -0.8, -0.6);
    dish.userData.spin = true;
    add(new THREE.SphereGeometry(0.08, 8, 6), M.cyan, 0.5, 3.5, -0.8);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.25, 0.14, 0.05), M.lamp, s * 0.45, 1.3, 1.85);
    seat = new THREE.Vector3(0, 0.95, 0.6); cam = { dist: 7, h: 3 };
  } else if (type === 'excavator') {
    tracks(1.1, 3.6, 0.8);
    const turret = new THREE.Group(); turret.position.y = 0.9; g.add(turret);
    add(new THREE.BoxGeometry(2.4, 1.0, 2.6), M.yellow, 0, 0.5, -0.3, 0, 0, 0, turret);
    add(new THREE.BoxGeometry(1.1, 1.3, 1.2), M.yellow, -0.6, 1.6, 0.4, 0, 0, 0, turret);
    add(new THREE.BoxGeometry(1.0, 0.9, 0.05), M.glass, -0.6, 1.7, 1.02, 0, 0, 0, turret);
    const boom = new THREE.Group(); boom.position.set(0.5, 1.1, 0.8); turret.add(boom);
    add(new THREE.BoxGeometry(0.35, 0.35, 3.2), M.yellow, 0, 0.6, 1.4, -0.4, 0, 0, boom);
    const arm = new THREE.Group(); arm.position.set(0, 1.25, 2.9); boom.add(arm);
    add(new THREE.BoxGeometry(0.3, 0.3, 2.0), M.yellow, 0, -0.5, 0.8, 0.6, 0, 0, arm);
    add(new THREE.BoxGeometry(0.9, 0.55, 0.6), M.dark, 0, -1.15, 1.55, 0.3, 0, 0, arm);
    g.userData.boom = boom; g.userData.arm = arm;
    seat = new THREE.Vector3(-0.6, 1.5, 0.4); cam = { dist: 8.5, h: 4 };
  } else if (type === 'drill_rig') {
    add(new THREE.BoxGeometry(2.2, 1.4, 1.6), M.orange, 0, 1.4, 2.0);
    add(new THREE.BoxGeometry(2.0, 0.6, 0.05), M.glass, 0, 1.8, 2.82);
    add(new THREE.BoxGeometry(2.4, 0.4, 4.6), M.dark, 0, 0.9, -0.4);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.12, 4.2, 0.12), M.steel, s * 0.5, 3.2, 0.2);
    add(new THREE.BoxGeometry(1.2, 0.2, 0.4), M.orange, 0, 5.3, 0.2);
    const bit = new THREE.Group(); bit.position.set(0, 2.4, 0.2); g.add(bit);
    add(new THREE.CylinderGeometry(0.12, 0.12, 3.6, 8), M.steel, 0, 0, 0, 0, 0, 0, bit);
    for (let i = 0; i < 8; i++) add(new THREE.BoxGeometry(0.42, 0.05, 0.1), M.steel, 0, -1.6 + i * 0.4, 0, 0, i * 0.8, 0, bit);
    add(new THREE.ConeGeometry(0.22, 0.5, 8), M.steel, 0, -2.0, 0, Math.PI, 0, 0, bit);
    g.userData.bit = bit;
    wheels([-1.2, 1.2], [2.0, -1.6], 0.55, 0.45);
    seat = new THREE.Vector3(-0.45, 1.0, 2.0); cam = { dist: 9, h: 4 };
  }
  g.userData.seat = seat; g.userData.cam = cam;
  return g;
}

export class Vehicle {
  constructor(scene, field, type = 'snowmobile') {
    this.type = type;
    this.field = field;
    this.obj = buildModel(type);
    this.obj.visible = false;
    scene.add(this.obj);
    this.headlight = new THREE.SpotLight(0xfff0d0, 0, 30, 0.6, 0.5, 1.2);
    this.obj.add(this.headlight);
    this.headlight.position.set(0, 1.2, 2);
    this.headlight.target.position.set(0, 0, 10);
    this.obj.add(this.headlight.target);
    this.rider = buildCharacter({ jacket: 0x1d2c44, skin: 0xf1c9a5, helmet: 0xe07a26, job: 'explorer' });
    const ud = this.rider.userData;
    ud.legs.forEach((l) => { l.rotation.x = -1.25; });
    ud.arms.forEach((a) => { a.rotation.x = -1.1; });
    if (ud.prop) ud.prop.visible = false;
    this.rider.position.copy(this.obj.userData.seat);
    this.rider.visible = false;
    this.obj.add(this.rider);
    this.pos = new THREE.Vector3();
    this.yaw = 0; this.v = 0; this.vy = 0;
    this.camYaw = 0; this.camPitch = -0.18;
    this.tilt = new THREE.Quaternion();
    this._n = { x: 0, y: 0, z: 0 };
    this.colliders = [];
    this.digging = 0;
    this.radius = type === 'snowmobile' ? 0.9 : type === 'crawler' ? 1.3 : 1.7;
  }

  place(x, y, z, yaw) { this.pos.set(x, y, z); this.yaw = yaw; this.v = 0; this.vy = 0; this.tilt.identity(); this.sync(1); }

  ground(x, y, z) {
    const f = this.field;
    for (let t = -1.6; t < 8; t += 0.2) if (f.sample(x, y - t, z) > 0) {
      let a = y - t + 0.2, b = y - t;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (f.sample(x, m, z) > 0) b = m; else a = m; }
      return a;
    }
    return -Infinity;
  }

  forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  update(dt, input, speedMax) {
    const thr = input.move.y, steer = input.move.x;
    const fwd = this.forward();
    const accel = speedMax > 10 ? 10 : 6;
    if (thr > 0.05) this.v += thr * accel * dt;
    else if (thr < -0.05) this.v += thr * (this.v > 0.5 ? 16 : 5) * dt;
    else this.v *= Math.max(0, 1 - 0.9 * dt);
    this.v = Math.max(-4, Math.min(speedMax, this.v));
    const grip = Math.min(1, Math.abs(this.v) / 3);
    this.yaw -= steer * (speedMax > 10 ? 1.9 : 1.2) * dt * Math.max(grip, this.type === 'excavator' || this.type === 'crawler' ? 0.6 : 0) * Math.sign(this.v || 1);
    this.camYaw -= input.look.x; this.camPitch = Math.max(-0.7, Math.min(0.25, this.camPitch - input.look.y));
    this.camYaw *= Math.max(0, 1 - dt * (Math.abs(this.v) > 2 ? 1.2 : 0.1));

    const dir = Math.sign(this.v || 1);
    const nx = this.pos.x + fwd.x * this.v * dt, nz = this.pos.z + fwd.z * this.v * dt;
    const reach = this.radius + 0.5;
    const front = this.field.sample(nx + fwd.x * reach * dir, this.pos.y + 0.8, nz + fwd.z * reach * dir);
    const gy = this.ground(nx, this.pos.y + 1.2, nz);
    let blocked = front > 0 || gy - this.pos.y > 1.1;
    for (const c of this.colliders) {
      if (!c.cyl || this.pos.y + 1 < c.y0 || this.pos.y > c.y1) continue;
      if (Math.hypot(nx - c.x, nz - c.z) < c.r + this.radius) { blocked = true; break; }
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
      } else { this.vy -= 20 * dt; this.pos.y += this.vy * dt; }
    }
    // animate tools
    const ud = this.obj.userData;
    if (ud.bit) { ud.bit.rotation.y += dt * (this.digging > 0 ? 25 : 1); ud.bit.position.y = 2.4 - (this.digging > 0 ? 1.1 + Math.sin(performance.now() / 40) * 0.05 : 0); }
    if (ud.boom) { const k = this.digging > 0 ? Math.sin(performance.now() / 180) : 0; ud.boom.rotation.x = 0.35 + k * 0.25; ud.arm.rotation.x = 0.3 - k * 0.4; }
    this.obj.traverse((o) => { if (o.userData.spin) o.rotation.y += dt * 1.5; });
    this.digging = Math.max(0, this.digging - dt);
    this.sync(dt);
  }

  // Where the vehicle's tool bites into the ice.
  digPoint() {
    const f = this.forward();
    if (this.type === 'drill_rig') return this.pos.clone().add(new THREE.Vector3(f.x * 0.2, -0.6, f.z * 0.2)).addScaledVector(f, 0.2);
    return this.pos.clone().addScaledVector(f, 4.6).add(new THREE.Vector3(0, 0.5, 0));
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
    const C = this.obj.userData.cam;
    const a = this.yaw + Math.PI + this.camYaw;
    const h = C.h - this.camPitch * 3;
    const target = this.pos.clone().add(new THREE.Vector3(0, 1.3, 0));
    const want = target.clone().add(new THREE.Vector3(Math.sin(a) * C.dist, h, Math.cos(a) * C.dist));
    if (this.field.sample(want.x, want.y, want.z) > -0.3) want.y = Math.max(want.y, this.ground(want.x, want.y + 3, want.z) + 1.2);
    cam.position.lerp(want, 0.25);
    cam.lookAt(target.x - Math.sin(a) * 2, target.y, target.z - Math.cos(a) * 2);
  }
}
