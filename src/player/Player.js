// First-person character: movement, gravity and collision against the ice field + static colliders.
import * as THREE from 'three';

const SPHERES = [0.38, 0.95, 1.45]; // sphere centre heights above the feet
const R = 0.36;
export const EYE = 1.62;

export class Player {
  constructor(field) {
    this.field = field;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.colliders = []; // { cyl: true, x, z, r, y0, y1 } | { box: true, min: Vector3, max: Vector3 }
    this.bob = 0;
    this.bobAmp = 0;
    this.walkSpeed = 4.3;
    this.runSpeed = 6.8;
    this.frozen = false;
    this._n = { x: 0, y: 0, z: 0 };
    this.stepDistance = 0;
    this.onStep = null;
    this.landImpact = 0;
    this.bounds = { x0: 3, z0: 3, x1: field.sx - 3, z1: field.sz - 3 };
  }

  setPose(x, y, z, yaw = 0, pitch = 0) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = pitch;
  }

  update(dt, input) {
    if (!this.tycoon) {
      this.yaw -= input.look.x;
      this.pitch -= input.look.y;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
    }
    if (this.frozen) return;

    const speed = input.sprint ? this.runSpeed : this.walkSpeed;
    // tycoon: the stick moves relative to the camera, and the character turns to face where it walks
    const moveYaw = this.tycoon ? input.camYaw : this.yaw;
    const sin = Math.sin(moveYaw), cos = Math.cos(moveYaw);
    // forward = (-sin, -cos); right = (cos, -sin)
    const wx = (-sin * input.move.y + cos * input.move.x) * speed;
    const wz = (-cos * input.move.y - sin * input.move.x) * speed;
    const accel = this.onGround ? 14 : 4;
    this.vel.x += (wx - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (wz - this.vel.z) * Math.min(1, accel * dt);
    if (input.pressed.has('jump') && this.onGround) {
      this.vel.y = 6.6;
      this.onGround = false;
    }
    this.vel.y -= 20 * dt;
    if (this.vel.y < -30) this.vel.y = -30;

    const steps = 3;
    const sdt = dt / steps;
    const wasGround = this.onGround;
    const vyBefore = this.vel.y;
    this.onGround = false;
    for (let s = 0; s < steps; s++) {
      this.pos.x += this.vel.x * sdt;
      this.pos.y += this.vel.y * sdt;
      this.pos.z += this.vel.z * sdt;
      this.resolve();
    }
    if (!wasGround && this.onGround && vyBefore < -6) this.landImpact = Math.min(1, -vyBefore / 16);
    // ground stick when walking down slopes
    if (wasGround && !this.onGround && this.vel.y <= 0) {
      const below = this.field.sample(this.pos.x, this.pos.y - 0.25, this.pos.z);
      if (below > -0.3) { this.pos.y -= 0.12; this.resolve(); }
    }

    if (this.tycoon) {
      const hs2 = Math.hypot(this.vel.x, this.vel.z);
      const want = this.faceTarget !== null && this.faceTarget !== undefined ? this.faceTarget : hs2 > 0.6 ? Math.atan2(-this.vel.x, -this.vel.z) : this.yaw;
      let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 12);
    }
    const b = this.bounds;
    this.pos.x = Math.max(b.x0, Math.min(b.x1, this.pos.x));
    this.pos.z = Math.max(b.z0, Math.min(b.z1, this.pos.z));

    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 0.5) {
      this.bob += dt * hs * 1.9;
      this.bobAmp += (1 - this.bobAmp) * Math.min(1, dt * 6);
      this.stepDistance += hs * dt;
      if (this.stepDistance > (input.sprint ? 2.1 : 1.65)) { this.stepDistance = 0; this.onStep?.(); }
    } else {
      this.bobAmp += (0 - this.bobAmp) * Math.min(1, dt * 6);
    }
  }

  resolve() {
    const f = this.field, n = this._n;
    for (let iter = 0; iter < 2; iter++) {
      for (let k = 0; k < SPHERES.length; k++) {
        const cx = this.pos.x, cy = this.pos.y + SPHERES[k], cz = this.pos.z;
        const s = -f.sample(cx, cy, cz); // distance to surface (positive in air)
        if (s < R) {
          f.normal(cx, cy, cz, n);
          const push = Math.min(R - s, 0.6);
          // Feet: prefer pushing up so we walk over bumps instead of sliding.
          if (k === 0 && n.y > 0.45) {
            this.pos.y += push / Math.max(n.y, 0.6);
          } else {
            this.pos.x += n.x * push; this.pos.y += n.y * push; this.pos.z += n.z * push;
          }
          const vn = this.vel.x * n.x + this.vel.y * n.y + this.vel.z * n.z;
          if (vn < 0) { this.vel.x -= n.x * vn; this.vel.y -= n.y * vn; this.vel.z -= n.z * vn; }
          if (n.y > 0.55) { this.onGround = true; if (this.vel.y < 0) this.vel.y = 0; }
        }
      }
    }
    for (const c of this.colliders) {
      if (c.cyl) {
        if (this.pos.y + 1.7 < c.y0 || this.pos.y > c.y1) continue;
        const dx = this.pos.x - c.x, dz = this.pos.z - c.z;
        const d = Math.hypot(dx, dz);
        const min = c.r + R;
        if (d < min && d > 1e-4) {
          // standing on top?
          if (this.pos.y > c.y1 - 0.35 && this.vel.y <= 0) { this.pos.y = c.y1; this.vel.y = 0; this.onGround = true; continue; }
          this.pos.x += (dx / d) * (min - d); this.pos.z += (dz / d) * (min - d);
        }
      } else if (c.box) {
        const { min, max } = c;
        if (this.pos.y + 1.75 < min.y || this.pos.y > max.y) continue;
        const px = Math.max(min.x, Math.min(this.pos.x, max.x));
        const pz = Math.max(min.z, Math.min(this.pos.z, max.z));
        const dx = this.pos.x - px, dz = this.pos.z - pz;
        const d = Math.hypot(dx, dz);
        if (d < R) {
          if (this.pos.y > max.y - 0.4 && this.vel.y <= 0) { this.pos.y = max.y; this.vel.y = 0; this.onGround = true; continue; }
          if (d > 1e-4) { this.pos.x += (dx / d) * (R - d); this.pos.z += (dz / d) * (R - d); }
          else {
            // inside the box: push out along the shallowest axis
            const ox = Math.min(this.pos.x - min.x, max.x - this.pos.x), oz = Math.min(this.pos.z - min.z, max.z - this.pos.z);
            if (ox < oz) this.pos.x = this.pos.x - min.x < max.x - this.pos.x ? min.x - R : max.x + R;
            else this.pos.z = this.pos.z - min.z < max.z - this.pos.z ? min.z - R : max.z + R;
          }
        }
      }
    }
  }

  applyCamera(cam, shake) {
    const bobY = Math.sin(this.bob * 2) * 0.045 * this.bobAmp;
    const bobX = Math.cos(this.bob) * 0.03 * this.bobAmp;
    cam.position.set(this.pos.x, this.pos.y + EYE + bobY - this.landImpact * 0.15, this.pos.z);
    cam.rotation.set(this.pitch + shake.y, this.yaw + shake.x, bobX * 0.15 + shake.z);
    cam.position.x += Math.cos(this.yaw) * bobX;
    cam.position.z -= Math.sin(this.yaw) * bobX;
    this.landImpact *= 0.85;
  }

  forward(out) {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }
}
