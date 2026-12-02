// The visible player character for the tycoon camera: orange expedition suit, helmet with lamp,
// the equipped tool in hand, walk cycle and a strike animation synced to the mining timing.
import * as THREE from 'three';
import { buildCharacter } from '../base/WorkerAgents.js';
import { buildTool } from './ViewModel.js';
import { TOOLS } from '../data/tools.js';

export class Avatar {
  constructor(scene) {
    this.obj = buildCharacter({ jacket: 0xe0702a, skin: 0xf1c9a5, helmet: 0xf2f6ff, job: 'miner' });
    const ud = this.obj.userData;
    if (ud.prop) ud.arms[1].remove(ud.prop);
    this.obj.scale.setScalar(1.25);
    // soft blob shadow keeps the character grounded even on Low quality
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0x0a1a33, transparent: true, opacity: 0.28, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03; blob.renderOrder = 1;
    this.obj.add(blob);
    // a little ring that shows where the player is in busy scenes
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 32), new THREE.MeshBasicMaterial({ color: 0xffb547, transparent: true, opacity: 0.55, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
    this.obj.add(ring);
    this.ring = ring;
    scene.add(this.obj);
    this.toolId = null;
    this.phase = 0;
  }

  setTool(id) {
    if (this.toolId === id) return;
    this.toolId = id;
    const arm = this.obj.userData.arms[1];
    if (this.tool) arm.remove(this.tool);
    const t = buildTool(id);
    t.scale.setScalar(0.95);
    t.position.set(0, -0.52, 0.02);
    const held = TOOLS[id].anim === 'jack' || TOOLS[id].anim === 'drill';
    t.rotation.set(held ? -Math.PI / 2 : Math.PI / 2, 0, 0);
    if (held) t.position.set(0, -0.62, 0.05);
    t.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = true; } });
    arm.add(t);
    this.tool = t;
  }

  update(dt, pos, yaw, speed, swingT, anim) {
    const o = this.obj, ud = o.userData;
    o.position.copy(pos);
    // player forward is (-sin yaw, -cos yaw); the model's front is +z
    o.rotation.y = yaw + Math.PI;
    this.phase += dt * (2 + speed * 2.2);
    const walk = Math.min(1, speed / 4);
    const sw = Math.sin(this.phase) * 0.7 * walk;
    ud.legs[0].rotation.x = sw; ud.legs[1].rotation.x = -sw;
    ud.arms[0].rotation.x = -sw * 0.8;
    let a = sw * 0.6;
    if (swingT >= 0) {
      const t = Math.min(1, swingT);
      if (anim === 'swing' || anim === 'heavy') {
        // raise overhead, then strike down and forward
        a = t < 0.4 ? -2.9 * (t / 0.4) : t < 0.55 ? -2.9 + 2.5 * ((t - 0.4) / 0.15) : -0.4 + 0.4 * ((t - 0.55) / 0.45);
      } else {
        a = -1.25 + Math.sin(t * Math.PI) * 0.15; // jackhammer / drill held forward
      }
      ud.arms[0].rotation.x = a * 0.85;
    } else if (anim === 'jack' || anim === 'drill') a = Math.min(a, -0.2);
    ud.arms[1].rotation.x = a;
    this.ring.material.opacity = 0.35 + Math.sin(this.phase * 0.5) * 0.15;
  }

  setVisible(v) { this.obj.visible = v; }
}
