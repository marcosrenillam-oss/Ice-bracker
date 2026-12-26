// The food truck: a rounded kei-style van that grows into a bigger truck. Built from a size tier, with a
// side hatch and awning, an editable roof sign, paint and trim colours, side stickers, string lights,
// swappable wheels and a roof decoration. apply(look) rebuilds only what changed.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COSMETICS, TRUCK_TIERS } from './data.js';
import { awningTex, signTex, woodTex, decalTex } from './tex.js';
import { mat, piece, dish } from './food.js';
import { mergeStatic } from './batch.js';

const rb = (w, h, d, r, s = 4) => new RoundedBoxGeometry(w, h, d, s, r);
const M = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };
const find = (cat, id) => COSMETICS[cat].find((c) => c.id === id) || COSMETICS[cat][0];

export class Truck {
  constructor(tier = 0) {
    this.group = new THREE.Group();
    this.paint = new THREE.MeshStandardMaterial({ color: '#8FD9C2', roughness: 0.42, metalness: 0.05 });
    this.paintDark = new THREE.MeshStandardMaterial({ color: '#6FB9A2', roughness: 0.5 });
    this.trimMat = new THREE.MeshStandardMaterial({ color: '#FFF9F0', roughness: 0.5 });
    this.awnMat = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide });
    this.rimMat = new THREE.MeshStandardMaterial({ color: '#F4F1E8', roughness: 0.3, metalness: 0.3 });
    this.roofMat = new THREE.MeshStandardMaterial({ color: '#F1EADC', roughness: 0.85 });
    this.signMat = new THREE.MeshStandardMaterial({ roughness: 0.5 });
    this.decalMat = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    this.lanternMat = new THREE.MeshStandardMaterial({ color: '#E8455B', emissive: '#FF6A3D', emissiveIntensity: 0.2, roughness: 0.6 });
    this.t = 0; this.wheelSpin = 0; this.night = 0;
    this.equip = {};
    this.build(tier);
  }

  // ---------------- body ----------------
  build(tier) {
    this.tierIdx = tier;
    const T = (this.dims = TRUCK_TIERS[tier] || TRUCK_TIERS[0]);
    this.group.clear();
    this.body = new THREE.Group(); this.group.add(this.body);
    const { boxL, boxH, cabL, W } = T;
    const L = boxL + cabL + 0.05;
    const boxX = -L / 2 + boxL / 2, cabX = L / 2 - cabL / 2, bot = 0.63, top = bot + boxH;
    Object.assign(this, { L, boxX, cabX, boxTop: top, W });
    const dark = mat('#2C3236', { roughness: 0.7 });
    const glass = new THREE.MeshStandardMaterial({ color: '#BFE3F2', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.75 });
    const chrome = mat('#D8DDE0', { roughness: 0.2, metalness: 0.8 });
    const hz = -W / 2 - 0.01;

    this.body.add(M(rb(L, 0.32, W - 0.12, 0.12), dark, 0, 0.5, 0)); // chassis
    this.body.add(M(rb(boxL, boxH, W, 0.22, 5), this.paint, boxX, bot + boxH / 2, 0));
    this.body.add(M(rb(cabL, 1.45, W - 0.08, 0.3, 5), this.paint, cabX, 1.33, 0));
    this.body.add(M(rb(L - 0.14, 0.16, W + 0.04, 0.07), this.trimMat, 0.02, 0.92, 0)); // belt line
    // roof cap: sits clearly above the body's top face (coplanar faces flickered) and is matte so the sun
    // doesn't push it into the bloom
    this.body.add(M(rb(boxL - 0.1, 0.08, W + 0.03, 0.04), this.roofMat, boxX, top - 0.025, 0));
    // cab: windshield, side windows, headlights, grille, bumpers, mirrors
    const fx = L / 2;
    const ws = M(rb(0.08, 0.62, W - 0.36, 0.04), glass, fx - 0.04, 1.62, 0); ws.rotation.z = -0.12; this.body.add(ws);
    for (const z of [-1, 1]) this.body.add(M(rb(0.62, 0.5, 0.04, 0.03), glass, cabX + 0.06, 1.66, z * (W / 2 - 0.03)));
    this.lights = [];
    for (const z of [-0.55, 0.55]) {
      const hl = M(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 24), chrome, fx - 0.02, 0.95, z * W / 1.78); hl.rotation.z = Math.PI / 2; this.body.add(hl);
      const lm = new THREE.MeshStandardMaterial({ color: '#FFF6D0', emissive: '#FFE7A0', emissiveIntensity: 0.4, roughness: 0.1 });
      const lens = M(new THREE.CylinderGeometry(0.12, 0.12, 0.09, 24), lm, fx + 0.01, 0.95, z * W / 1.78); lens.rotation.z = Math.PI / 2; this.body.add(lens); this.lights.push(lm);
    }
    const grille = M(new THREE.TorusGeometry(0.22, 0.035, 8, 20, Math.PI), chrome, fx - 0.01, 0.78, 0); grille.rotation.set(0, Math.PI / 2, Math.PI); this.body.add(grille);
    this.body.add(M(rb(0.16, 0.16, W - 0.04, 0.06), this.trimMat, fx - 0.03, 0.52, 0));
    this.body.add(M(rb(0.16, 0.14, W - 0.04, 0.06), this.trimMat, -fx + 0.03, 0.52, 0));
    for (const z of [-1, 1]) { this.body.add(M(new THREE.CylinderGeometry(0.012, 0.012, 0.25), dark, cabX + 0.38, 1.55, z * (W / 2 + 0.06))); this.body.add(M(rb(0.06, 0.16, 0.12, 0.03), this.paint, cabX + 0.36, 1.7, z * (W / 2 + 0.12))); }
    for (const z of [-0.65, 0.65]) this.body.add(M(rb(0.05, 0.2, 0.14, 0.03), mat('#E8455B', { emissive: '#6A0010' }), -fx + 0.04, 0.95, z * W / 1.78));
    // back door with a little window
    this.body.add(M(rb(0.04, boxH * 0.62, W * 0.5, 0.03), this.paintDark, -fx + 0.01, bot + boxH * 0.42, 0));
    this.body.add(M(rb(0.05, 0.3, W * 0.3, 0.03), glass, -fx, bot + boxH * 0.6, 0));

    // ---- serving hatch on the -z side ----
    const hw = boxL * 0.8, cy = bot + 0.7, ht = top - 0.26, hy = (cy + ht) / 2, hh = ht - cy;
    this.hatch = { x: boxX, w: hw, y: hy };
    this.body.add(M(new THREE.BoxGeometry(hw - 0.1, hh, 0.05), mat('#3B2A22', { roughness: 0.9 }), boxX, hy, hz + 0.18));
    this.body.add(M(rb(hw + 0.1, 0.1, 0.12, 0.04), this.trimMat, boxX, ht, hz));
    for (const s of [-1, 1]) this.body.add(M(rb(0.1, hh + 0.08, 0.12, 0.04), this.trimMat, boxX + s * hw / 2, hy, hz));
    const shelf = M(rb(hw + 0.15, 0.07, 0.36, 0.03), mat('#ffffff', { map: woodTex('#C98B55'), roughness: 0.6 }), boxX, cy, hz - 0.12); this.body.add(shelf);
    // glimpses of the kitchen: warm lamp, a shelf of jars and two plates on the counter
    const lamp = M(new THREE.SphereGeometry(0.08, 16, 8), new THREE.MeshStandardMaterial({ color: '#FFE2A0', emissive: '#FFB860', emissiveIntensity: 1.4 }), boxX, ht - 0.15, hz + 0.12);
    this.body.add(lamp); this.lamp = lamp.material;
    const plates = tier === 0 ? [['nigiri_salmon', -0.5], ['maki_cucumber', 0.25]] : tier === 1 ? [['nigiri_salmon', -0.9], ['maki_cucumber', -0.1], ['onigiri', 0.7]] : [['nigiri_salmon', -1.3], ['maki_cucumber', -0.45], ['onigiri', 0.4], ['tea', 1.2]];
    for (const [id, x] of plates) { const d = dish(id); d.scale.setScalar(0.9); d.position.set(boxX + x, cy + 0.04, hz - 0.12); this.body.add(d); }
    this.body.add(M(rb(hw - 0.2, 0.04, 0.12, 0.02), mat('#B98552'), boxX, ht - 0.32, hz + 0.12));
    const nj = Math.round(hw / 0.27);
    for (let i = 0; i < nj; i++) this.body.add(M(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12), mat(['#E8455B', '#F2C14E', '#3A7CA5', '#5FA33A', '#FFF9F0'][i % 5]), boxX - (nj - 1) * 0.135 + i * 0.27, ht - 0.23, hz + 0.12));

    // awning: a tilted striped flap with a scalloped edge
    const aw = hw + 0.25;
    this.awning = new THREE.Group(); this.awning.position.set(boxX, ht + 0.11, hz - 0.04); this.body.add(this.awning);
    const flap = M(new THREE.PlaneGeometry(aw, 0.75, 1, 1), this.awnMat, 0, 0, -0.33); flap.rotation.x = -Math.PI / 2 - 0.42; this.awning.add(flap);
    const ns = Math.max(7, Math.round(aw / 0.233)), sw = aw / ns;
    for (let i = 0; i < ns; i++) this.awning.add(M(new THREE.CircleGeometry(sw / 2, 16, Math.PI, Math.PI), this.awnMat, -aw / 2 + sw / 2 + i * sw, -0.155, -0.675));
    this.awnRepeat = Math.max(2, Math.round(aw)); this.awnW = aw;
    // string lights hang just under the awning's edge
    this.bulbs = new THREE.Group(); this.awning.add(this.bulbs); this.bulbMats = [];

    // roof sign
    this.sign = new THREE.Group(); this.sign.position.set(boxX, top + 0.28, -0.2); this.body.add(this.sign);
    const sw2 = Math.min(2.4, boxL * 0.84);
    this.signBack = M(rb(sw2 + 0.06, 0.5, 0.08, 0.06), mat('#1E3B34'), 0, 0, 0); this.sign.add(this.signBack);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(sw2, 0.46), this.signMat); p.position.z = s * 0.045; p.rotation.y = s < 0 ? Math.PI : 0; this.sign.add(p); }
    for (const x of [-sw2 * 0.4, sw2 * 0.4]) this.sign.add(M(new THREE.CylinderGeometry(0.03, 0.03, 0.3), dark, x, -0.23, 0));

    // stickers: the whole far side, and a strip under the hatch
    const d1 = new THREE.Mesh(new THREE.PlaneGeometry(boxL * 0.86, boxH * 0.62), this.decalMat); d1.position.set(boxX, bot + boxH * 0.52, W / 2 + 0.012); this.body.add(d1);
    const d2 = new THREE.Mesh(new THREE.PlaneGeometry(hw, 0.34), this.decalMat); d2.position.set(boxX, bot + 0.28, -W / 2 - 0.012); d2.rotation.y = Math.PI; this.body.add(d2);
    const d3 = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.8, boxH * 0.4), this.decalMat); d3.position.set(-fx - 0.012, bot + boxH * 0.2, 0); d3.rotation.y = -Math.PI / 2; this.body.add(d3);
    this.decals = [d1, d2, d3];

    // paper lantern hanging at the awning corner
    const lantern = new THREE.Group(); lantern.position.set(boxX + hw / 2 + 0.07, ht - 0.27, hz - 0.62); this.body.add(lantern);
    const lb = M(new THREE.SphereGeometry(0.12, 16, 12), this.lanternMat); lb.scale.y = 1.25; lantern.add(lb);
    for (const y of [-0.15, 0.15]) lantern.add(M(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), dark, 0, y, 0));
    lantern.add(M(new THREE.CylinderGeometry(0.006, 0.006, 0.3), dark, 0, 0.3, 0));
    this.lantern = lantern;

    // wheels: front axle under the cab, one or two at the back
    this.wheels = [];
    const tireGeo = new THREE.TorusGeometry(0.27, 0.13, 14, 28), rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.22, 24), capGeo = new THREE.SphereGeometry(0.07, 12, 8);
    const tireMat = mat('#2A2C30', { roughness: 0.9 });
    const rear = boxX - boxL * 0.27;
    const axles = T.axles === 3 ? [cabX - 0.05, rear - 0.34, rear + 0.34] : [cabX - 0.05, rear];
    const wz = W / 2 - 0.07;
    for (const x of axles) for (const s of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(x, 0.4, s * wz);
      w.add(M(tireGeo, tireMat));
      const rim = M(rimGeo, this.rimMat); rim.rotation.x = Math.PI / 2; w.add(rim);
      w.add(M(capGeo, chrome, 0, 0, s * 0.1));
      for (let k = 0; k < 5; k++) w.add(M(new THREE.SphereGeometry(0.025, 6, 4), chrome, Math.cos(k * 1.256) * 0.12, Math.sin(k * 1.256) * 0.12, s * 0.11));
      this.group.add(w); this.wheels.push(w);
      this.body.add(M(new THREE.TorusGeometry(0.46, 0.07, 8, 20, Math.PI), this.paintDark, x, 0.42, s * (wz + 0.02)));
    }
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.7, W + 0.6), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.01; this.group.add(sh);

    this.roof = new THREE.Group(); this.roof.position.set(boxX, top + 0.03, 0.35); this.body.add(this.roof);
    // ~100 little parts → a couple of dozen draw calls; what moves or gets swapped stays separate
    mergeStatic(this.body, { skip: [this.awning, this.lantern, this.sign, this.roof, ...this.decals] });
    mergeStatic(this.awning, { skip: [this.bulbs] });
    for (const w of this.wheels) mergeStatic(w);
    const prev = this.equip; this.equip = {};
    if (Object.keys(prev).length) this.apply(prev);
  }

  apply(look) {
    const e = { ...this.equip, ...look };
    if ((e.tier ?? 0) !== this.tierIdx) { this.equip = {}; this.build(e.tier ?? 0); }
    const paint = find('paint', e.paint);
    this.paint.color.set(paint.color); this.paintDark.color.set(paint.color).multiplyScalar(0.78);
    this.trimMat.color.set(find('trim', e.trim).color);
    const aw = find('awning', e.awning);
    const at = awningTex(aw.a, aw.b, aw.pat).clone(); at.needsUpdate = true; at.repeat.set(aw.pat === 'stripe' ? this.awnRepeat : this.awnRepeat * 1.5, 1);
    this.awnMat.map = at; this.awnMat.needsUpdate = true;
    this.rimMat.color.set(find('wheels', e.wheels).color);
    const sg = find('sign', e.sign);
    this.sign.visible = sg.id !== 'off';
    if (this.sign.visible) {
      this.signMat.map = signTex(e.signText || 'Wasabi Wagon', sg.bg, sg.fg, sg.accent, !!sg.glow);
      this.signMat.emissive = new THREE.Color(sg.glow ? '#ffffff' : '#000000'); this.signMat.emissiveMap = sg.glow ? this.signMat.map : null; this.signMat.emissiveIntensity = sg.glow ? 0.6 : 0;
      this.signMat.needsUpdate = true; this.signBack.material = mat(sg.bg);
    }
    const dc = find('decal', e.decal);
    for (const d of this.decals) d.visible = dc.id !== 'none';
    if (dc.id !== 'none') { this.decalMat.map = decalTex(dc.id, dc.a, dc.b); this.decalMat.needsUpdate = true; }
    if (e.lights !== this.equip.lights || !this.bulbMats.length) this.buildBulbs(find('lights', e.lights));
    if (e.roof !== this.equip.roof) this.buildRoof(e.roof);
    this.equip = e;
    this.setNight(this.night);
  }

  buildBulbs(L) {
    this.bulbs.clear(); this.bulbMats = [];
    if (!L.colors) return;
    const n = Math.round(this.awnW / 0.22), geo = new THREE.SphereGeometry(0.045, 10, 8), wire = mat('#2C3236');
    for (let i = 0; i < n; i++) {
      const x = -this.awnW / 2 + (i + 0.5) * this.awnW / n, sag = Math.sin(((i + 0.5) / n) * Math.PI * 3) * 0.03;
      const c = L.colors[i % L.colors.length];
      const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3, roughness: 0.3 });
      const b = new THREE.Mesh(geo, m); b.position.set(x, -0.28 - Math.abs(sag), -0.68); b.scale.y = 1.2; this.bulbs.add(b); this.bulbMats.push(m);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12), wire); w.position.set(x, -0.2, -0.68); this.bulbs.add(w);
    }
    mergeStatic(this.bulbs);
  }

  buildRoof(id) {
    this.roof.clear(); this.koi = null; this.roofLanterns = []; this.catPaw = null;
    const big = this.dims.boxL / 2.25;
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
      const cols = ['#E8455B', '#FFF9F0', '#F2C14E'], n = Math.round(7 * big), span = 2.0 * big;
      for (let i = 0; i < n; i++) {
        const m = new THREE.MeshStandardMaterial({ color: cols[i % 3], emissive: cols[i % 3], emissiveIntensity: 0.15, roughness: 0.6 });
        const l = M(new THREE.SphereGeometry(0.1, 12, 10), m, -span / 2 + i * span / (n - 1), 0.15 - Math.sin((i / (n - 1)) * Math.PI) * 0.1, -1.0); l.scale.y = 1.2; this.roof.add(l); this.roofLanterns.push(m);
      }
      for (const x of [-span / 2 - 0.05, span / 2 + 0.05]) this.roof.add(M(new THREE.CylinderGeometry(0.025, 0.025, 0.5), mat('#2C3236'), x, 0.2, -1.0));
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
    mergeStatic(this.roof, { skip: [this.koi, this.catPaw].filter(Boolean) });
  }

  setNight(k) {
    this.night = k;
    this.lamp.emissiveIntensity = 0.8 + k * 1.6;
    this.lanternMat.emissiveIntensity = 0.2 + k * 2.2;
    for (const l of this.lights) l.emissiveIntensity = 0.3 + k * 2;
    for (const m of this.roofLanterns || []) m.emissiveIntensity = 0.15 + k * 1.8;
    for (const m of this.bulbMats || []) m.emissiveIntensity = 0.35 + k * 2.2;
  }

  update(dt, speed = 0) {
    this.t += dt;
    this.wheelSpin += speed * dt / 0.4;
    for (const w of this.wheels) w.rotation.z = -this.wheelSpin;
    const bob = speed > 0.1 ? Math.sin(this.t * 14) * 0.012 + Math.sin(this.t * 5.3) * 0.01 : Math.sin(this.t * 1.6) * 0.004;
    this.body.position.y = bob; this.body.rotation.x = speed > 0.1 ? Math.sin(this.t * 3.1) * 0.008 : 0;
    this.lantern.rotation.z = Math.sin(this.t * 2.2) * 0.12 + (speed > 0.1 ? 0.15 : 0);
    this.bulbs.rotation.x = Math.sin(this.t * 1.7) * 0.03;
    if (this.koi) {
      this.koi.rotation.y = Math.sin(this.t * 0.7) * 0.5 + (speed > 0.1 ? 0 : 0.3);
      this.koiSegs.forEach((s, i) => { s.position.z = Math.sin(this.t * 4 - i * 0.8) * 0.05 * i; s.position.y = Math.sin(this.t * 3 - i) * 0.03 * i - (speed > 0.1 ? 0 : i * 0.05); });
    }
    if (this.catPaw) this.catPaw.rotation.z = -0.3 + Math.sin(this.t * 3) * 0.35;
  }
}
