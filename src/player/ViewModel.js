// First-person hands and tools: procedural models + per-tool animation styles.
import * as THREE from 'three';
import { TOOLS } from '../data/tools.js';

const glove = new THREE.MeshStandardMaterial({ color: 0xd8641c, roughness: 0.75 });
const gloveDark = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.8 });
const sleeve = new THREE.MeshStandardMaterial({ color: 0x1d2c44, roughness: 0.85 });
const reflect = new THREE.MeshStandardMaterial({ color: 0xc9d3d8, roughness: 0.35, metalness: 0.6 });

function steel(tint) { return new THREE.MeshStandardMaterial({ color: tint, roughness: 0.3, metalness: 0.75, envMapIntensity: 1.3 }); }

function buildArm() {
  const g = new THREE.Group();
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.5, 10), sleeve);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0, 0, 0.27);
  g.add(arm);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0765, 0.0785, 0.035, 10), reflect);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.set(0, 0, 0.12);
  g.add(stripe);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.078, 0.07, 10), gloveDark);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, 0, 0.02);
  g.add(cuff);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.1), glove);
  palm.position.set(0, 0, -0.04);
  g.add(palm);
  // fingers curled around the handle
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.05, 3, 6), glove);
    f.position.set(-0.035 + i * 0.024, 0.05, -0.09);
    f.rotation.x = 0.9;
    g.add(f);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.05, 3, 6), glove);
  thumb.position.set(0.055, -0.01, -0.09);
  thumb.rotation.set(0.6, 0, -0.6);
  g.add(thumb);
  return g;
}

export function buildTool(id) {
  const T = TOOLS[id];
  const g = new THREE.Group();
  const head = steel(T.tint);
  const handleMat = new THREE.MeshStandardMaterial({ color: T.handle, roughness: 0.7 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xe8862a, roughness: 0.5, metalness: 0.2 });
  g.userData.spin = null;
  if (T.model === 'pickaxe' || T.model === 'pickaxe2') {
    const big = T.model === 'pickaxe2' ? 1.12 : 1;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.82, 8), handleMat);
    handle.position.y = 0.3;
    g.add(handle);
    if (T.model === 'pickaxe2') {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), orange);
      grip.position.y = 0.02;
      g.add(grip);
    }
    const sock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.07), head);
    sock.position.y = 0.7;
    g.add(sock);
    // pick: long tapered spike on one side, flat adze on the other, both slightly drooping
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.036 * big, 0.3 * big, 6), head);
    spike.rotation.z = -Math.PI / 2 - 0.42;
    spike.position.set(0.15 * big, 0.64, 0);
    g.add(spike);
    const adze = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.036 * big, 0.2 * big, 4), head);
    adze.rotation.z = Math.PI / 2 + 0.25;
    adze.rotation.x = Math.PI / 4;
    adze.position.set(-0.12 * big, 0.68, 0);
    adze.scale.set(1.6, 1, 0.6);
    g.add(adze);
    g.userData.tip = new THREE.Vector3(0.32, 0.64, 0);
  } else if (T.model === 'hammer') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.9, 8), handleMat);
    handle.position.y = 0.32;
    g.add(handle);
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.15), head);
    hd.position.y = 0.76;
    g.add(hd);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.16), orange);
    band.position.y = 0.76;
    g.add(band);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.03, 10), steel(0xdfe5ea));
    face.rotation.z = Math.PI / 2;
    face.position.set(0.16, 0.76, 0);
    g.add(face);
    g.userData.tip = new THREE.Vector3(0.17, 0.76, 0);
  } else if (T.model === 'jackhammer' || T.model === 'drill') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.36, 12), orange);
    body.rotation.x = Math.PI / 2;
    body.position.z = -0.12;
    g.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12), gloveDark);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = 0.07;
    g.add(cap);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.06), gloveDark);
    grip.position.set(0, -0.11, 0.0);
    g.add(grip);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, 0.2), gloveDark);
    vent.position.set(0, 0.075, -0.12);
    g.add(vent);
    if (T.model === 'jackhammer') {
      const chisel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.026, 0.3, 8), head);
      chisel.rotation.x = -Math.PI / 2;
      chisel.position.z = -0.45;
      g.add(chisel);
      g.userData.spin = null;
      g.userData.bit = chisel;
      g.userData.tip = new THREE.Vector3(0, 0, -0.6);
    } else {
      const bit = new THREE.Group();
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.035, 0.38, 10), head);
      core.rotation.x = -Math.PI / 2;
      bit.add(core);
      for (let i = 0; i < 10; i++) {
        const fl = new THREE.Mesh(new THREE.BoxGeometry(0.06 - i * 0.004, 0.008, 0.03), head);
        fl.position.z = 0.16 - i * 0.034;
        fl.rotation.z = i * 0.7;
        bit.add(fl);
      }
      bit.position.z = -0.48;
      g.add(bit);
      g.userData.spin = bit;
      g.userData.tip = new THREE.Vector3(0, 0, -0.68);
    }
  }
  g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return g;
}

export class ViewModel {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    scene.add(new THREE.HemisphereLight(0xb8d4ff, 0x3a3048, 1.6));
    const key = new THREE.DirectionalLight(0xffcfa8, 2.2);
    key.position.set(-0.5, 0.8, 0.3);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7fb6ff, 1.2);
    rim.position.set(0.8, 0.2, -0.6);
    scene.add(rim);

    this.arm = buildArm();
    this.holder = new THREE.Group();
    this.root.add(this.holder);
    this.tools = {};
    this.current = null;
    this.toolId = null;
    this.swingT = -1; // -1 idle, else 0..1 progress
    this.swingDur = 0.5;
    this.onImpact = null;
    this.impactFired = false;
    this.switchT = 0;
    this.sway = new THREE.Vector2();
    this.time = 0;
    this.continuous = false; // held continuous tools (jack/drill)
    this.active = false;
  }

  setTool(id) {
    if (this.toolId === id) return;
    this.toolId = id;
    if (!this.tools[id]) this.tools[id] = buildTool(id);
    this.holder.clear();
    const T = TOOLS[id];
    const tool = this.tools[id];
    const rig = new THREE.Group();
    rig.add(this.arm);
    if (T.anim === 'swing' || T.anim === 'heavy') {
      // hand grips the handle near its base; tool rises up and forward
      this.arm.position.set(0, 0.0, 0.02);
      this.arm.rotation.set(1.15, 0.15, 0);
      tool.position.set(0, -0.12, -0.05);
      tool.rotation.set(0, 0.0, 0);
    } else {
      this.arm.position.set(0, -0.12, 0.07);
      this.arm.rotation.set(0.05, 0, 0);
      tool.position.set(0, 0, 0);
      tool.rotation.set(0, 0, 0);
    }
    rig.add(tool);
    this.holder.add(rig);
    this.rig = rig;
    this.current = tool;
    this.switchT = 1;
    this.swingT = -1;
  }

  // Starts a strike animation; onImpact fires at the contact frame.
  swing(duration) {
    if (this.swingT >= 0) return false;
    this.swingT = 0;
    this.swingDur = duration;
    this.impactFired = false;
    return true;
  }

  update(dt, lookDelta, bobPhase, bobAmp, moving) {
    this.time += dt;
    const T = TOOLS[this.toolId];
    if (!T) return;
    // sway lags behind camera rotation
    this.sway.x += (-lookDelta.x * 6 - this.sway.x) * Math.min(1, dt * 8);
    this.sway.y += (lookDelta.y * 6 - this.sway.y) * Math.min(1, dt * 8);
    this.sway.clampScalar(-0.12, 0.12);
    this.switchT = Math.max(0, this.switchT - dt * 3.5);
    const bobX = Math.cos(bobPhase) * 0.018 * bobAmp;
    const bobY = Math.abs(Math.sin(bobPhase)) * 0.022 * bobAmp;
    const breathe = Math.sin(this.time * 1.6) * 0.004;
    const base = T.anim === 'swing' || T.anim === 'heavy'
      ? { x: 0.3, y: -0.3, z: -0.46, rx: -0.85, ry: -0.25, rz: -0.32 }
      : { x: 0.24, y: -0.26, z: -0.42, rx: 0.0, ry: -0.08, rz: 0.0 };
    let rx = base.rx, ry = base.ry, rz = base.rz, px = base.x, py = base.y, pz = base.z;

    if (this.swingT >= 0) {
      this.swingT += dt / this.swingDur;
      const t = Math.min(1, this.swingT);
      if (T.anim === 'swing' || T.anim === 'heavy') {
        const heavy = T.anim === 'heavy' ? 1.35 : 1;
        // phases: windup 0..0.35, strike 0.35..0.5 (impact at 0.5), recover 0.5..1
        let a;
        if (t < 0.35) a = -easeOut(t / 0.35) * 0.9 * heavy;
        else if (t < 0.5) a = -0.9 * heavy + easeIn((t - 0.35) / 0.15) * (0.9 * heavy + 1.05);
        else a = 1.05 - easeInOut((t - 0.5) / 0.5) * 1.05;
        rx -= a * 0.95;
        rz -= a * 0.12;
        py += Math.max(0, -a) * 0.06 - Math.max(0, a) * 0.04;
        pz -= Math.max(0, a) * 0.1;
        if (!this.impactFired && t >= 0.5) { this.impactFired = true; this.onImpact?.(); }
      } else {
        // jack / drill: short forward thrust per hit
        const k = Math.sin(t * Math.PI);
        pz -= k * 0.035;
        if (!this.impactFired && t >= 0.4) { this.impactFired = true; this.onImpact?.(); }
      }
      if (this.swingT >= 1) this.swingT = -1;
    }
    if (this.active && (T.anim === 'jack' || T.anim === 'drill')) {
      px += (Math.random() - 0.5) * 0.008;
      py += (Math.random() - 0.5) * 0.008;
      if (this.current.userData.bit) this.current.userData.bit.position.z = -0.45 - Math.abs(Math.sin(this.time * 60)) * 0.03;
    }
    if (this.current.userData.spin) this.current.userData.spin.rotation.z += dt * (this.active ? 40 : 1.5);

    py -= this.switchT * 0.45;
    rx -= this.switchT * 0.6;
    this.holder.position.set(px + bobX + this.sway.x * 0.4, py - bobY + breathe + this.sway.y * 0.3, pz);
    this.holder.rotation.set(rx + this.sway.y, ry + this.sway.x, rz);
  }
}

const easeOut = (t) => 1 - (1 - t) * (1 - t);
const easeIn = (t) => t * t;
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
