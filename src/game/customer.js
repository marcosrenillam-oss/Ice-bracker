// Chibi animal customers: bean body, big round head with a painted face, species ears, outfit and hat.
import * as THREE from 'three';
import { SPECIES, OUTFITS, HATS } from './data.js';
import { faceTex } from './tex.js';
import { mat } from './food.js';

const geo = {};
const G = (k, f) => (geo[k] ||= f());
const M = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function bodyGeo() {
  return G('body', () => {
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, y = t * 0.62;
      const r = 0.05 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.92) * 0.26 * (1 - t * 0.25);
      pts.push(new THREE.Vector2(Math.max(0.001, i === 0 ? 0.001 : r), y));
    }
    pts.push(new THREE.Vector2(0.001, 0.63));
    return new THREE.LatheGeometry(pts, 28);
  });
}
const HEAD_R = 0.3;

export class Customer {
  constructor(opts = {}) {
    const spId = opts.species || pick(Object.keys(SPECIES));
    const sp = SPECIES[spId];
    this.species = spId;
    this.fur = opts.fur || pick(sp.fur);
    this.outfit = opts.outfit || pick(OUTFITS);
    this.hat = opts.hat || pick(HATS);
    this.variant = ['penguin', 'panda', 'fox', 'redpanda'].includes(spId) ? spId : '';
    this.group = new THREE.Group();
    this.root = new THREE.Group(); this.group.add(this.root);
    const furM = mat(this.fur, { roughness: 0.75 });
    const outM = opts.unique ? new THREE.MeshStandardMaterial({ color: this.outfit, roughness: 0.7 }) : mat(this.outfit, { roughness: 0.7 });

    // body + belly patch
    const body = M(bodyGeo(), outM); this.root.add(body);
    if (spId === 'penguin') { const belly = M(G('belly', () => new THREE.SphereGeometry(0.2, 16, 12)), mat('#FFFFFF', { roughness: 0.7 }), 0, 0.3, 0.12); belly.scale.set(1, 1.2, 0.6); this.root.add(belly); }
    // collar / scarf stripe
    const collar = M(G('collar', () => new THREE.TorusGeometry(0.17, 0.035, 8, 24)), mat('#FFF9F0', { roughness: 0.6 }), 0, 0.58, 0); collar.rotation.x = Math.PI / 2; this.root.add(collar);
    // arms
    this.arms = [];
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set(s * 0.22, 0.48, 0); this.root.add(pivot);
      const arm = M(G('arm', () => new THREE.CapsuleGeometry(0.06, 0.16, 4, 10)), spId === 'penguin' ? furM : outM, 0, -0.1, 0); pivot.add(arm);
      const paw = M(G('paw', () => new THREE.SphereGeometry(0.065, 12, 8)), furM, 0, -0.2, 0); pivot.add(paw);
      pivot.rotation.z = s * 0.35; this.arms.push(pivot);
    }
    // feet
    for (const s of [-1, 1]) { const f = M(G('foot', () => new THREE.SphereGeometry(0.08, 12, 8)), spId === 'penguin' ? mat('#FF9A3C') : furM, s * 0.11, 0.03, 0.04); f.scale.set(1, 0.6, 1.3); this.root.add(f); }

    // head
    this.head = new THREE.Group(); this.head.position.y = 0.88; this.root.add(this.head);
    const skull = M(G('head', () => new THREE.SphereGeometry(HEAD_R, 32, 20)), furM); skull.scale.set(1.08, 0.95, 1); this.head.add(skull);
    this.faceMat = new THREE.MeshStandardMaterial({ map: faceTex('idle', this.variant), transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const L = 1.9;
    const face = new THREE.Mesh(G('face', () => new THREE.SphereGeometry(HEAD_R * 1.005, 32, 20, Math.PI / 2 - L / 2, L, Math.PI / 2 - 0.72, 1.44)), this.faceMat);
    face.scale.copy(skull.scale); face.rotation.y = 0; face.renderOrder = 2; this.head.add(face);
    // nose
    if (spId !== 'penguin') this.head.add(M(G('nose', () => new THREE.SphereGeometry(0.03, 10, 8)), mat(spId === 'rabbit' || spId === 'cat' ? '#FF8FA3' : '#3A2A26', { roughness: 0.3 }), 0, -0.04, HEAD_R * 1.0));
    else { const beak = M(G('beak', () => new THREE.ConeGeometry(0.05, 0.11, 10)), mat('#FF9A3C', { roughness: 0.4 }), 0, -0.04, HEAD_R + 0.03); beak.rotation.x = Math.PI / 2; this.head.add(beak); }
    // ears
    const earM = spId === 'panda' ? mat('#2B2B30', { roughness: 0.8 }) : furM;
    const inner = mat('#FFB3C1', { roughness: 0.8 });
    if (sp.ears === 'cat' || sp.ears === 'fox') {
      for (const s of [-1, 1]) {
        const e = M(G('ecat', () => new THREE.ConeGeometry(0.1, 0.18, 4, 1)), earM, s * 0.19, 0.24, 0); e.rotation.set(0, Math.PI / 4, -s * 0.35); this.head.add(e);
        const i2 = M(G('ecati', () => new THREE.ConeGeometry(0.055, 0.1, 4, 1)), sp.ears === 'fox' ? mat('#2A1E1B') : inner, s * 0.2, 0.25, 0.035); i2.rotation.set(0, Math.PI / 4, -s * 0.35); this.head.add(i2);
      }
    } else if (sp.ears === 'round' || sp.ears === 'panda') {
      for (const s of [-1, 1]) { const e = M(G('eround', () => new THREE.SphereGeometry(0.09, 14, 10)), earM, s * 0.22, 0.22, -0.02); e.scale.z = 0.6; this.head.add(e); }
    } else if (sp.ears === 'long') {
      this.longEars = [];
      for (const s of [-1, 1]) {
        const p = new THREE.Group(); p.position.set(s * 0.1, 0.24, 0); p.rotation.z = -s * 0.15; this.head.add(p);
        const e = M(G('elong', () => new THREE.CapsuleGeometry(0.06, 0.26, 4, 10)), earM, 0, 0.17, 0); e.scale.z = 0.55; p.add(e);
        const i2 = M(G('elongi', () => new THREE.CapsuleGeometry(0.032, 0.2, 4, 8)), inner, 0, 0.17, 0.03); i2.scale.z = 0.4; p.add(i2);
        this.longEars.push(p);
      }
    }
    // tail
    if (sp.tail) {
      this.tail = new THREE.Group(); this.tail.position.set(0, 0.15, -0.2); this.root.add(this.tail);
      const t = M(G('tail' + spId, () => spId === 'fox' ? new THREE.ConeGeometry(0.1, 0.36, 10) : spId === 'redpanda' ? new THREE.CapsuleGeometry(0.085, 0.3, 4, 10) : new THREE.CapsuleGeometry(0.04, 0.3, 4, 8)), furM, 0, 0.15, -0.05);
      t.rotation.x = -0.7; this.tail.add(t);
      if (spId === 'redpanda') for (const y of [0.08, 0.2]) { const r = M(G('ring', () => new THREE.TorusGeometry(0.083, 0.03, 6, 16)), mat('#7A2E14'), 0, 0.15 + y * 0.77, -0.05 - y * 0.64); r.rotation.x = Math.PI / 2 - 0.7; this.tail.add(r); }
      if (spId === 'fox') { const tip = M(G('foxtip', () => new THREE.SphereGeometry(0.06, 10, 8)), mat('#FFF6EA'), 0, 0.31, -0.18); this.tail.add(tip); }
    }
    this.outM = outM; this.hatGroup = new THREE.Group(); this.head.add(this.hatGroup);
    this.addHat(this.hat, outM);

    this.expr = 'idle'; this.exprT = 0; this.blinkT = 1 + Math.random() * 3;
    this.t = Math.random() * 10; this.hop = 0; this.wave = 0; this.walking = false;
    this.target = null; this.speed = 1.6; this.onArrive = null;
    this.scale = opts.scale || 0.95 + Math.random() * 0.1;
    this.group.scale.setScalar(this.scale);
  }

  // re-dress: used by the chef when the player changes hat or apron
  dress(hat, outfit) {
    if (outfit) this.outM.color.set(outfit);
    this.hatGroup.clear(); this.hat = hat; this.addHat(hat, this.outM);
  }
  addHat(h, outM) {
    const H = this.hatGroup, accent = mat(pick(['#FFF9F0', '#2F3437', '#F2C14E', '#E8455B', '#3A7CA5']), { roughness: 0.6 });
    if (h === 'cap') {
      const c = M(G('cap', () => new THREE.SphereGeometry(0.29, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), outM, 0, 0.08, 0); c.scale.set(1.08, 0.8, 1); c.rotation.x = -0.15; H.add(c);
      const b = M(G('brim', () => new THREE.CylinderGeometry(0.16, 0.16, 0.025, 20, 1, false, -Math.PI / 2, Math.PI)), accent, 0, 0.12, 0.2); b.rotation.x = 0.1; H.add(b);
    } else if (h === 'beanie') {
      const c = M(G('beanie', () => new THREE.SphereGeometry(0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), accent, 0, 0.05, 0); c.scale.set(1.1, 0.95, 1.04); H.add(c);
      H.add(M(G('pom', () => new THREE.SphereGeometry(0.07, 12, 8)), outM, 0, 0.36, 0));
      const rim = M(G('brimb', () => new THREE.TorusGeometry(0.305, 0.04, 8, 28)), outM, 0, 0.07, 0); rim.rotation.x = Math.PI / 2; rim.scale.set(1.08, 1, 1); H.add(rim);
    } else if (h === 'flower') {
      const f = new THREE.Group(); f.position.set(0.2, 0.2, 0.12); H.add(f);
      for (let i = 0; i < 5; i++) { const p = M(G('petal', () => new THREE.SphereGeometry(0.045, 10, 8)), mat('#FFB3C7'), Math.cos(i * 1.256) * 0.05, Math.sin(i * 1.256) * 0.05, 0); p.scale.z = 0.5; f.add(p); }
      f.add(M(G('fc', () => new THREE.SphereGeometry(0.03, 8, 6)), mat('#F2C14E'), 0, 0, 0.02));
    } else if (h === 'bow') {
      const b = new THREE.Group(); b.position.set(0, 0.27, 0.02); H.add(b);
      for (const s of [-1, 1]) { const c = M(G('bowc', () => new THREE.ConeGeometry(0.07, 0.13, 10)), mat('#E8455B'), s * 0.07, 0, 0); c.rotation.z = s * Math.PI / 2; b.add(c); }
      b.add(M(G('bowk', () => new THREE.SphereGeometry(0.035, 8, 6)), mat('#E8455B'), 0, 0, 0));
    } else if (h === 'glasses') {
      const m = mat('#2F3437', { roughness: 0.3 });
      for (const s of [-1, 1]) { const r = M(G('lens', () => new THREE.TorusGeometry(0.06, 0.012, 6, 20)), m, s * 0.09, 0.03, 0.28); H.add(r); }
      H.add(M(G('bridge', () => new THREE.BoxGeometry(0.06, 0.012, 0.012)), m, 0, 0.04, 0.29));
    } else if (h === 'chef') {
      const base = M(G('chefb', () => new THREE.CylinderGeometry(0.22, 0.22, 0.14, 20)), mat('#FFFFFF', { roughness: 0.8 }), 0, 0.3, 0); H.add(base);
      for (let i = 0; i < 5; i++) { const puff = M(G('puff', () => new THREE.SphereGeometry(0.13, 14, 10)), mat('#FFFFFF', { roughness: 0.85 }), Math.cos(i * 1.256) * 0.1, 0.44, Math.sin(i * 1.256) * 0.1); H.add(puff); }
      H.add(M(G('puffc', () => new THREE.SphereGeometry(0.15, 14, 10)), mat('#FFFFFF', { roughness: 0.85 }), 0, 0.5, 0));
    } else if (h === 'headband' || h === 'band') {
      const r = M(G('hb', () => new THREE.TorusGeometry(0.3, 0.03, 8, 28)), mat('#FFF9F0'), 0, 0.12, 0); r.rotation.x = Math.PI / 2 - 0.25; r.scale.set(1.08, 1, 1); H.add(r);
      H.add(M(G('hbd', () => new THREE.SphereGeometry(0.04, 10, 8)), mat('#E8455B'), 0, 0.15, 0.3));
    }
  }

  setExpr(e, hold = 0) { if (this.expr === e && !hold) return; this.expr = e; this.exprT = hold; this.faceMat.map = faceTex(e, this.variant); }
  bounce(k = 1) { this.hop = Math.max(this.hop, k); }
  cheer() { this.wave = 1.6; this.bounce(1); }

  walkTo(x, z, cb) { this.target = new THREE.Vector3(x, 0, z); this.onArrive = cb || null; this.walking = true; }

  update(dt, mood = 'idle') {
    this.t += dt;
    const g = this.group;
    if (this.walking && this.target) {
      const d = this.target.clone().sub(g.position); d.y = 0;
      const dist = d.length();
      if (dist < 0.05) { this.walking = false; g.position.x = this.target.x; g.position.z = this.target.z; const cb = this.onArrive; this.onArrive = null; cb?.(); }
      else {
        d.normalize(); g.position.addScaledVector(d, Math.min(dist, this.speed * dt));
        const yaw = Math.atan2(d.x, d.z);
        g.rotation.y += (yaw - g.rotation.y) * Math.min(1, dt * 10);
      }
    } else {
      g.rotation.y += ((this.faceYaw || 0) - g.rotation.y) * Math.min(1, dt * 6);
    }
    // body motion
    const walkPh = this.t * 11;
    if (this.walking) {
      this.root.position.y = Math.abs(Math.sin(walkPh)) * 0.07;
      this.root.rotation.z = Math.sin(walkPh) * 0.08;
      this.arms[0].rotation.x = Math.sin(walkPh) * 0.6; this.arms[1].rotation.x = -Math.sin(walkPh) * 0.6;
    } else {
      this.hop = Math.max(0, this.hop - dt * 2.5);
      const h = Math.sin((1 - this.hop) * Math.PI) * this.hop * 0.25;
      const breathe = Math.sin(this.t * 2.2) * 0.02;
      this.root.position.y = h;
      this.root.scale.set(1 + breathe * 0.5, 1 - breathe * 0.5 + h * 0.4, 1 + breathe * 0.5);
      this.root.rotation.z = mood === 'angry' ? Math.sin(this.t * 30) * 0.03 : Math.sin(this.t * 0.9) * 0.03;
      this.arms[0].rotation.x = this.arms[1].rotation.x = 0;
    }
    if (this.wave > 0) { this.wave -= dt; this.arms[1].rotation.z = 2.4 + Math.sin(this.t * 14) * 0.4; this.arms[0].rotation.z = -2.4 - Math.sin(this.t * 14) * 0.4; }
    else { this.arms[0].rotation.z = -0.35; this.arms[1].rotation.z = 0.35; if (mood === 'angry') { this.arms[0].rotation.z = -0.9; this.arms[1].rotation.z = 0.9; } }
    this.head.rotation.z = Math.sin(this.t * 0.7) * 0.06;
    this.head.rotation.x = mood === 'sad' ? 0.15 : 0;
    if (this.tail) this.tail.rotation.y = Math.sin(this.t * 3) * 0.5;
    if (this.longEars) this.longEars.forEach((e, i) => { e.rotation.x = Math.sin(this.t * 2 + i) * 0.08 + (mood === 'sad' ? 0.5 : 0); });
    // expressions: held expressions win, otherwise follow mood with blinking
    if (this.exprT > 0) { this.exprT -= dt; if (this.exprT <= 0) this.setExpr(mood === 'angry' ? 'angry' : 'idle'); }
    else {
      const base = mood === 'angry' ? 'angry' : mood === 'sad' ? 'sad' : 'idle';
      this.blinkT -= dt;
      if (this.blinkT < 0) { this.setExpr('blink'); if (this.blinkT < -0.12) { this.blinkT = 2 + Math.random() * 3; this.setExpr(base); } }
      else if (this.expr !== base) this.setExpr(base);
    }
  }
}
