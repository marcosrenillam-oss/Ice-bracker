// The food truck: a rounded little kei-style van with a kitchen box, a side hatch with awning,
// a name sign and swappable paint, awning, wheels and roof decoration.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COSMETICS } from './data.js';
import { awningTex, signTex, woodTex } from './tex.js';
import { mat, piece, dish } from './food.js';

const rb = (w, h, d, r, s = 4) => new RoundedBoxGeometry(w, h, d, s, r);
const M = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };

export class Truck {
  constructor() {
    this.group = new THREE.Group();
    this.body = new THREE.Group(); this.group.add(this.body); // bobs on the suspension
    this.paint = new THREE.MeshStandardMaterial({ color: '#8FD9C2', roughness: 0.42, metalness: 0.05 });
    this.paintDark = new THREE.MeshStandardMaterial({ color: '#6FB9A2', roughness: 0.5 });
    const cream = mat('#FFF9F0', { roughness: 0.5 });
    const dark = mat('#2C3236', { roughness: 0.7 });
    const glass = new THREE.MeshStandardMaterial({ color: '#BFE3F2', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.75 });
    const chrome = mat('#D8DDE0', { roughness: 0.2, metalness: 0.8 });
    this.t = 0; this.wheelSpin = 0;

    // chassis + skirt
    this.body.add(M(rb(3.5, 0.32, 1.66, 0.12), dark, 0, 0.5, 0));
    // kitchen box (rear) and cab (front, +x)
    const box = M(rb(2.25, 1.9, 1.78, 0.22, 5), this.paint, -0.55, 1.58, 0); this.body.add(box);
    const cab = M(rb(1.2, 1.45, 1.7, 0.3, 5), this.paint, 1.12, 1.33, 0); this.body.add(cab);
    // cream belt line all around
    this.body.add(M(rb(3.36, 0.16, 1.82, 0.07), cream, 0.02, 0.92, 0));
    // windshield and side windows
    const ws = M(rb(0.08, 0.62, 1.42, 0.04), glass, 1.71, 1.62, 0); ws.rotation.z = -0.12; this.body.add(ws);
    for (const z of [-0.86, 0.86]) this.body.add(M(rb(0.62, 0.5, 0.04, 0.03), glass, 1.18, 1.66, z));
    // headlights with a happy little grille
    for (const z of [-0.55, 0.55]) {
      const hl = M(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 24), chrome, 1.73, 0.95, z); hl.rotation.z = Math.PI / 2; this.body.add(hl);
      const lens = M(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 24), new THREE.MeshStandardMaterial({ color: '#FFF6D0', emissive: '#FFE7A0', emissiveIntensity: 0.4, roughness: 0.1 }), 1.76, 0.95, z);
      lens.rotation.z = Math.PI / 2; this.body.add(lens); (this.lights ||= []).push(lens.material);
    }
    const grille = M(new THREE.TorusGeometry(0.22, 0.035, 8, 20, Math.PI), chrome, 1.74, 0.78, 0); grille.rotation.set(0, Math.PI / 2, Math.PI); this.body.add(grille);
    this.body.add(M(rb(0.16, 0.16, 1.74, 0.06), chrome, 1.72, 0.52, 0)); // bumper
    this.body.add(M(rb(0.16, 0.14, 1.74, 0.06), chrome, -1.72, 0.52, 0));
    // mirrors
    for (const z of [-0.95, 0.95]) { this.body.add(M(new THREE.CylinderGeometry(0.012, 0.012, 0.25), dark, 1.5, 1.55, z)); this.body.add(M(rb(0.06, 0.16, 0.12, 0.03), this.paint, 1.48, 1.7, z * 1.07)); }
    // tail lights
    for (const z of [-0.65, 0.65]) this.body.add(M(rb(0.05, 0.2, 0.14, 0.03), mat('#E8455B', { emissive: '#6A0010' }), -1.68, 0.95, z));

    // ---- serving hatch on the -z side ----
    const hz = -0.9;
    const inside = M(new THREE.BoxGeometry(1.7, 0.92, 0.05), mat('#3B2A22', { roughness: 0.9 }), -0.55, 1.78, hz + 0.18); this.body.add(inside);
    const frame = mat('#FFF9F0', { roughness: 0.5 });
    this.body.add(M(rb(1.86, 0.1, 0.12, 0.04), frame, -0.55, 2.27, hz));
    this.body.add(M(rb(0.1, 1.0, 0.12, 0.04), frame, -1.45, 1.8, hz));
    this.body.add(M(rb(0.1, 1.0, 0.12, 0.04), frame, 0.35, 1.8, hz));
    // counter shelf sticking out
    this.body.add(M(rb(1.95, 0.07, 0.36, 0.03), mat('#ffffff', { map: woodTex('#C98B55'), roughness: 0.6 }), -0.55, 1.33, hz - 0.12));
    // interior hints: warm lamp, shelves, a couple of dishes on the counter
    const lamp = M(new THREE.SphereGeometry(0.08, 16, 8), new THREE.MeshStandardMaterial({ color: '#FFE2A0', emissive: '#FFB860', emissiveIntensity: 1.4 }), -0.55, 2.12, hz + 0.12);
    this.body.add(lamp); this.lamp = lamp.material;
    for (const [x, id] of [[-1.05, 'nigiri_salmon'], [-0.3, 'maki_cucumber']]) { const d = dish(id); d.scale.setScalar(0.9); d.position.set(x, 1.37, hz - 0.12); this.body.add(d); }
    const shelf = M(rb(1.5, 0.04, 0.12, 0.02), mat('#B98552'), -0.55, 1.95, hz + 0.12); this.body.add(shelf);
    for (let i = 0; i < 5; i++) this.body.add(M(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12), mat(['#E8455B', '#F2C14E', '#3A7CA5', '#5FA33A', '#FFF9F0'][i]), -1.1 + i * 0.27, 2.04, hz + 0.12));

    // awning: a tilted striped flap with a scalloped edge
    this.awning = new THREE.Group(); this.awning.position.set(-0.55, 2.38, hz - 0.04); this.body.add(this.awning);
    this.awnMat = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide });
    const flap = M(new THREE.PlaneGeometry(2.1, 0.75, 1, 1), this.awnMat, 0, 0, -0.33); flap.rotation.x = -Math.PI / 2 - 0.42; this.awning.add(flap);
    this.scallops = [];
    for (let i = 0; i < 9; i++) {
      const s = M(new THREE.CircleGeometry(0.12, 16, Math.PI, Math.PI), this.awnMat, -1.05 + 0.117 + i * 0.2333, -0.155, -0.675);
      s.rotation.x = 0; this.awning.add(s); this.scallops.push(s);
    }
    // name sign on the roof
    this.signMat = new THREE.MeshStandardMaterial({ map: signTex('Wasabi Wagon'), roughness: 0.5 });
    const signBack = M(rb(1.9, 0.5, 0.08, 0.06), mat('#1E3B34'), -0.55, 2.78, -0.5); this.body.add(signBack);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.84, 0.46), this.signMat); sign.position.set(-0.55, 2.78, -0.545); sign.rotation.y = Math.PI; this.body.add(sign);
    const sign2 = sign.clone(); sign2.position.z = -0.455; sign2.rotation.y = 0; this.body.add(sign2);
    for (const x of [-1.3, 0.2]) this.body.add(M(new THREE.CylinderGeometry(0.03, 0.03, 0.3), dark, x, 2.55, -0.5));
    // paper lantern hanging at the awning corner
    const lantern = new THREE.Group(); lantern.position.set(0.42, 2.0, hz - 0.62); this.body.add(lantern);
    this.lanternMat = new THREE.MeshStandardMaterial({ color: '#E8455B', emissive: '#FF6A3D', emissiveIntensity: 0.2, roughness: 0.6 });
    const lb = M(new THREE.SphereGeometry(0.12, 16, 12), this.lanternMat); lb.scale.y = 1.25; lantern.add(lb);
    for (const y of [-0.15, 0.15]) lantern.add(M(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), dark, 0, y, 0));
    lantern.add(M(new THREE.CylinderGeometry(0.006, 0.006, 0.3), dark, 0, 0.3, 0));
    this.lantern = lantern;

    // wheels
    this.wheels = [];
    this.rimMat = new THREE.MeshStandardMaterial({ color: '#F4F1E8', roughness: 0.3, metalness: 0.3 });
    const tireGeo = new THREE.TorusGeometry(0.27, 0.13, 14, 28), rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.22, 24), capGeo = new THREE.SphereGeometry(0.07, 12, 8);
    const tireMat = mat('#2A2C30', { roughness: 0.9 });
    for (const [x, z] of [[1.1, -0.82], [1.1, 0.82], [-1.15, -0.82], [-1.15, 0.82]]) {
      const w = new THREE.Group(); w.position.set(x, 0.4, z);
      const tire = M(tireGeo, tireMat); w.add(tire);
      const rim = M(rimGeo, this.rimMat); rim.rotation.x = Math.PI / 2; w.add(rim);
      const cap = M(capGeo, chrome, 0, 0, Math.sign(z) * 0.1); w.add(cap);
      for (let k = 0; k < 5; k++) { const b = M(new THREE.SphereGeometry(0.025, 6, 4), chrome, Math.cos(k * 1.256) * 0.12, Math.sin(k * 1.256) * 0.12, Math.sign(z) * 0.11); w.add(b); }
      this.group.add(w); this.wheels.push(w);
    }
    // wheel arches
    for (const [x, z] of [[1.1, -0.84], [1.1, 0.84], [-1.15, -0.84], [-1.15, 0.84]]) {
      const arch = M(new THREE.TorusGeometry(0.46, 0.07, 8, 20, Math.PI), this.paintDark, x, 0.42, z); this.body.add(arch);
    }
    // soft blob shadow for cheap grounding
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.4), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.01; this.group.add(sh);

    this.roof = new THREE.Group(); this.roof.position.set(-0.55, 2.53, 0.2); this.body.add(this.roof);
    this.equip = {};
  }

  apply(equip) {
    const e = { ...this.equip, ...equip };
    const paint = COSMETICS.paint.find((p) => p.id === e.paint) || COSMETICS.paint[0];
    this.paint.color.set(paint.color); this.paintDark.color.set(paint.color).multiplyScalar(0.78);
    const aw = COSMETICS.awning.find((a) => a.id === e.awning) || COSMETICS.awning[0];
    const at = awningTex(aw.a, aw.b, aw.pat); at.repeat.set(aw.pat === 'stripe' ? 2 : 3, 1); this.awnMat.map = at; this.awnMat.needsUpdate = true;
    const wh = COSMETICS.wheels.find((w) => w.id === e.wheels) || COSMETICS.wheels[0];
    this.rimMat.color.set(wh.color);
    if (e.roof !== this.equip.roof) this.buildRoof(e.roof);
    this.equip = e;
  }

  buildRoof(id) {
    this.roof.clear(); this.koi = null; this.roofLanterns = [];
    if (id === 'nigiri') { const n = dish('nigiri_salmon').children[2] || piece('salmon'); n.scale.setScalar(5); n.rotation.y = 0.2; this.roof.add(n); }
    else if (id === 'maki') { const m = dish('maki_salmon').children[2]; m.scale.setScalar(6); m.position.y = -0.15; this.roof.add(m); }
    else if (id === 'cat') {
      const w = mat('#FFFFFF', { roughness: 0.4 }), red = mat('#E8455B'), gold = mat('#F2C14E', { metalness: 0.6, roughness: 0.3 });
      const g = new THREE.Group(); g.scale.setScalar(0.9); this.roof.add(g);
      const body = M(new THREE.SphereGeometry(0.35, 24, 16), w, 0, 0.3, 0); body.scale.set(1, 1.05, 0.9); g.add(body);
      const head = M(new THREE.SphereGeometry(0.3, 24, 16), w, 0, 0.78, 0); head.scale.set(1.15, 1, 1); g.add(head);
      for (const s of [-1, 1]) { const ear = M(new THREE.ConeGeometry(0.1, 0.18, 4), w, s * 0.2, 1.05, 0); ear.rotation.z = -s * 0.3; g.add(ear); }
      const collar = M(new THREE.TorusGeometry(0.24, 0.04, 8, 24), red, 0, 0.55, 0); collar.rotation.x = Math.PI / 2; g.add(collar);
      g.add(M(new THREE.SphereGeometry(0.06, 12, 8), gold, 0, 0.5, -0.25));
      this.catPaw = M(new THREE.CapsuleGeometry(0.07, 0.22, 4, 8), w, 0.33, 0.85, -0.05); this.catPaw.rotation.z = -0.3; g.add(this.catPaw);
      for (const s of [-1, 1]) g.add(M(new THREE.SphereGeometry(0.035, 8, 6), mat('#2A1E1B'), s * 0.11, 0.82, -0.27));
      g.add(M(new THREE.SphereGeometry(0.025, 8, 6), mat('#FF8FA3'), 0, 0.74, -0.29));
      g.rotation.y = Math.PI + 0.3;
    } else if (id === 'lanterns') {
      const cols = ['#E8455B', '#FFF9F0', '#F2C14E'];
      for (let i = 0; i < 7; i++) {
        const m = new THREE.MeshStandardMaterial({ color: cols[i % 3], emissive: cols[i % 3], emissiveIntensity: 0.15, roughness: 0.6 });
        const l = M(new THREE.SphereGeometry(0.1, 12, 10), m, -1.0 + i * 0.33, 0.15 - Math.sin((i / 6) * Math.PI) * 0.1, -0.85); l.scale.y = 1.2; this.roof.add(l); this.roofLanterns.push(m);
      }
      for (const x of [-1.05, 1.05]) this.roof.add(M(new THREE.CylinderGeometry(0.025, 0.025, 0.5), mat('#2C3236'), x, 0.2, -0.85));
    } else if (id === 'koi') {
      const pole = M(new THREE.CylinderGeometry(0.03, 0.03, 1.6), mat('#B98552'), 0.6, 0.8, 0); this.roof.add(pole);
      this.roof.add(M(new THREE.SphereGeometry(0.07, 10, 8), mat('#F2C14E', { metalness: 0.5, roughness: 0.3 }), 0.6, 1.62, 0));
      const koi = new THREE.Group(); koi.position.set(0.6, 1.4, 0); this.roof.add(koi); this.koi = koi;
      const segs = [];
      for (let i = 0; i < 5; i++) {
        const r = 0.2 - i * 0.03;
        const s = M(new THREE.CylinderGeometry(r, r - 0.03, 0.32, 16, 1, true), new THREE.MeshStandardMaterial({ color: i % 2 ? '#FFF9F0' : '#E8455B', side: THREE.DoubleSide, roughness: 0.7 }), -0.18 - i * 0.3, 0, 0);
        s.rotation.z = Math.PI / 2; koi.add(s); segs.push(s);
      }
      for (const z of [-0.17, 0.17]) koi.add(M(new THREE.SphereGeometry(0.05, 10, 8), mat('#FFF9F0'), -0.08, 0.06, z));
      const tail = M(new THREE.ConeGeometry(0.16, 0.3, 3), mat('#E8455B', { side: THREE.DoubleSide }), -1.75, 0, 0); tail.rotation.z = -Math.PI / 2; koi.add(tail); segs.push(tail);
      this.koiSegs = segs;
    }
  }

  setNight(k) {
    this.lamp.emissiveIntensity = 0.8 + k * 1.6;
    this.lanternMat.emissiveIntensity = 0.2 + k * 2.2;
    for (const l of this.lights) l.emissiveIntensity = 0.3 + k * 2;
    for (const m of this.roofLanterns || []) m.emissiveIntensity = 0.15 + k * 1.8;
  }

  update(dt, speed = 0) {
    this.t += dt;
    this.wheelSpin += speed * dt / 0.4;
    for (const w of this.wheels) w.rotation.z = -this.wheelSpin;
    const bob = speed > 0.1 ? Math.sin(this.t * 14) * 0.012 + Math.sin(this.t * 5.3) * 0.01 : Math.sin(this.t * 1.6) * 0.004;
    this.body.position.y = bob; this.body.rotation.x = speed > 0.1 ? Math.sin(this.t * 3.1) * 0.008 : 0;
    this.lantern.rotation.z = Math.sin(this.t * 2.2) * 0.12 + (speed > 0.1 ? 0.15 : 0);
    if (this.koi) {
      this.koi.rotation.y = Math.sin(this.t * 0.7) * 0.5 + (speed > 0.1 ? 0 : 0.3);
      this.koiSegs.forEach((s, i) => { s.position.z = Math.sin(this.t * 4 - i * 0.8) * 0.05 * i; s.position.y = Math.sin(this.t * 3 - i) * 0.03 * i - (speed > 0.1 ? 0 : i * 0.05); });
    }
    if (this.catPaw) this.catPaw.rotation.z = -0.3 + Math.sin(this.t * 3) * 0.35;
  }
}
