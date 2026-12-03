// The hub: the truck parked on a cozy street at home while you customize it and plan the day.
// Drag sideways to spin the view around the truck.
import * as THREE from 'three';
import { Env, backdrop, animateBackdrop, building, stringLights } from './world.js';
import { signTex, groundTex } from './tex.js';
import { Customer } from './customer.js';
import { WARDROBE } from './data.js';

export class Garage {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 0.5, 0.1, 200);
    this.env = new Env(this.scene);
    this.env.setTime(0.3);
    this.lamps = [];
    const bd = backdrop('home', this.lamps, []);
    bd.position.z = 1.6; bd.rotation.y = Math.PI; this.scene.add(bd); this.bd = bd;
    const gt = groundTex('tiles').clone(); gt.needsUpdate = true; gt.repeat.set(14, 14);
    const street = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 }));
    street.rotation.x = -Math.PI / 2; street.position.y = -0.01; street.receiveShadow = true; this.scene.add(street);
    // the home garage behind the truck
    const home = building('#F4E3C8', 2, false, { w: 6, d: 3.2, roof: '#3A6B5A', awning: '#5FA33A' });
    home.position.set(-1, 0, 5.4); home.rotation.y = Math.PI; this.scene.add(home);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshStandardMaterial({ map: signTex('Base Wasabi', '#3A6B5A'), roughness: 0.6 }));
    sign.position.set(-1, 3.05, 3.78); sign.rotation.y = Math.PI; this.scene.add(sign);
    const sl = stringLights(7, this.lamps); sl.position.set(-1, 2.6, 3.6); this.scene.add(sl);
    // Kiri, the chef, waits beside the hatch
    const w = game.state.d.wear;
    this.chef = new Customer({ model: 'fox', hat: w.hat, outfit: WARDROBE.apron.find((a) => a.id === w.apron)?.color || '#2B4C7E', unique: true, apron: true, scale: 1.05 });
    this.chef.group.position.set(0.15, 0, -1.95); this.chef.faceYaw = Math.PI - 0.2; this.chef.group.rotation.y = this.chef.faceYaw;
    this.scene.add(this.chef.group); this.waveT = 2;
    this.yaw = -0.55; this.yawV = 0; this.t = 0; this.focus = 0;
    this.active = false;
  }
  start(truck) {
    this.truck = truck; this.scene.add(truck.group);
    truck.group.position.set(0, 0, 0); truck.group.rotation.set(0, 0, 0);
    truck.setNight(0.15);
    this.active = true;
    this.layout(this.game.w, this.game.h);
  }
  stop() { this.active = false; }
  dressChef() { const w = this.game.state.d.wear; this.chef.dress(w.hat, WARDROBE.apron.find((a) => a.id === w.apron)?.color); }
  previewChef(hat, apron) { this.chef.dress(hat, apron); this.chef.cheer(); }
  layout(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.w = w; this.h = h; }
  drag(dx) { this.yawV = 0; this.yaw += dx * 0.008; this.lastDrag = 0; }
  release(vx) { this.yawV = vx * 0.008; }
  update(dt) {
    if (!this.active) return;
    this.t += dt; this.lastDrag = (this.lastDrag || 0) + dt;
    this.yaw += this.yawV; this.yawV *= Math.pow(0.05, dt);
    if (this.lastDrag > 3) this.yaw += dt * 0.08; // gentle idle orbit
    this.yaw = THREE.MathUtils.clamp(this.yaw, -1.5, 0.6);
    // the truck sits in the upper half: the panels take the lower half of the screen
    const dist = 11.5 / Math.min(1, this.camera.aspect * 1.75);
    const tgt = new THREE.Vector3(-0.2, 1.3, 0);
    this.camera.position.set(tgt.x + Math.sin(this.yaw) * dist, 3.4 + dist * 0.12, tgt.z - Math.cos(this.yaw) * dist);
    this.camera.lookAt(tgt);
    // shift the image up so the truck sits above the bottom sheet
    const off = this.h * 0.2;
    this.camera.setViewOffset(this.w, this.h, 0, off, this.w, this.h);
    this.env.frame(new THREE.Vector3(0, 0, -1), 8);
    this.truck.update(dt, 0);
    this.waveT -= dt; if (this.waveT < 0) { if (Math.random() < 0.35) this.chef.dance(2); else this.chef.cheer(); this.waveT = 6 + Math.random() * 5; }
    const cp = this.chef.group.position; this.chef.faceYaw = Math.atan2(this.camera.position.x - cp.x, this.camera.position.z - cp.z); // Kiri keeps an eye on you
    this.chef.update(dt, 'idle');
    animateBackdrop(this.bd, this.t, dt);
    this.game.renderScene(this.scene, this.camera);
  }
}
