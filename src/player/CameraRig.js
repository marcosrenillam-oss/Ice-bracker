// Tycoon-style follow camera: orbits a focus point from above, with drag-to-rotate, pinch/wheel zoom,
// smooth follow and terrain collision so the view never ends up inside the ice.
import * as THREE from 'three';

export class CameraRig {
  constructor(field) {
    this.field = field;
    this.yaw = 0;           // camera azimuth (camera sits at focus + (sin yaw, cos yaw) * horizontal distance)
    this.pitch = 0.88;      // elevation angle (fixed diagonal tycoon view)
    this.dist = 17;
    this.minDist = 9;
    this.maxDist = 34;
    this.focus = new THREE.Vector3();
    this.lastManual = -10;
    this.time = 0;
    this._p = new THREE.Vector3();
  }

  setField(f) { this.field = f; }

  snap(pos) { this.focus.copy(pos); }

  input(look, zoom) {
    if (look.x || look.y) this.lastManual = this.time;
    this.yaw -= look.x * 1.15;
    this.pitch = Math.max(0.42, Math.min(1.3, this.pitch + look.y * 0.8));
    if (zoom !== 1) this.dist = Math.max(this.minDist, Math.min(this.maxDist, this.dist / zoom));
  }

  // Optionally swing behind a moving vehicle when the player is not steering the camera.
  follow(yawTarget, dt) {
    if (this.time - this.lastManual < 2.5) return;
    let d = yawTarget - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * 1.6);
  }

  update(dt, target, cam, shake) {
    this.time += dt;
    this.focus.lerp(target, Math.min(1, dt * 9));
    // portrait screens are narrow: pull back so the same area of the world stays visible
    const dist = this.dist * (cam.aspect < 1 ? 1.4 : 1);
    const h = Math.cos(this.pitch) * dist, v = Math.sin(this.pitch) * dist;
    const look = this._p.copy(this.focus); look.y += 1.1;
    const want = new THREE.Vector3(look.x + Math.sin(this.yaw) * h, look.y + v, look.z + Math.cos(this.yaw) * h);
    // pull the camera in front of any ice between it and the player
    const f = this.field;
    if (f) {
      const dir = want.clone().sub(look);
      const len = dir.length(); dir.divideScalar(len);
      for (let t = 1.5; t < len; t += 0.5) {
        if (f.sample(look.x + dir.x * t, look.y + dir.y * t, look.z + dir.z * t) > -0.4) {
          want.copy(look).addScaledVector(dir, Math.max(2.5, t - 0.6));
          want.y += 0.8;
          break;
        }
      }
    }
    cam.position.lerp(want, Math.min(1, dt * 12));
    cam.lookAt(look);
    if (shake) { cam.rotation.x += shake.y * 0.6; cam.rotation.y += shake.x * 0.6; }
  }

  // Camera-relative joystick: converts a world direction into joystick axes for this yaw.
  toStick(dx, dz) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return { x: c * dx - s * dz, y: -s * dx - c * dz };
  }
}
