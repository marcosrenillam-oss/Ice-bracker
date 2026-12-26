// Lighting with a time-of-day cycle, plus prop factories and backdrops for every district.
import * as THREE from 'three';
import { model } from './assets.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat } from './food.js';
import { groundTex, windowsTex, neonTex, awningTex, signTex, radialTex } from './tex.js';

const M = (g, m, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o; };
const geo = {};
const G = (k, f) => (geo[k] ||= f());
let seedV = 1;
export const srand = () => { seedV = (seedV * 16807) % 2147483647; return (seedV - 1) / 2147483646; };
export const seed = (s) => { seedV = s; };

// ---------------- lighting & sky ----------------
const SKY = {
  day:    { top: '#79C3F0', mid: '#BFE4F5', bot: '#FFF0D2', sun: '#FFF3DC', sunI: 2.6, hemiS: '#CFE9FF', hemiG: '#9C8A6A', hemiI: 1.15, fog: '#CFE6EE' },
  sunset: { top: '#6F78D8', mid: '#F6A49C', bot: '#FFD39A', sun: '#FFB27A', sunI: 2.0, hemiS: '#B7A6F0', hemiG: '#8A6A5A', hemiI: 0.95, fog: '#E8B9A8' },
  night:  { top: '#151A42', mid: '#33306A', bot: '#6E4A86', sun: '#8DA2FF', sunI: 0.55, hemiS: '#5A62B8', hemiG: '#2E2440', hemiI: 0.6, fog: '#3A3466' },
};
const UP = new THREE.Vector3(0, 1, 0);
const lerpC = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

export class Env {
  constructor(scene) {
    this.scene = scene;
    this.hemi = new THREE.HemisphereLight('#CFE9FF', '#9C8A6A', 1.1); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#FFF3DC', 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 4;
    scene.add(this.sun); scene.add(this.sun.target);
    this.canvas = document.createElement('canvas'); this.canvas.width = 4; this.canvas.height = 256;
    this.skyTex = new THREE.CanvasTexture(this.canvas); this.skyTex.colorSpace = THREE.SRGBColorSpace;
    scene.background = this.skyTex;
    scene.fog = new THREE.Fog('#CFE6EE', 18, 60);
    this.k = -1; this.setTime(0);
  }
  // Frame the shadow camera around a point. The centre moves in whole shadow-map texels (in the light's own
  // axes) so shadows don't shimmer while the camera follows someone around.
  frame(center, size = 10, dir = new THREE.Vector3(-0.5, 1, 0.6)) {
    dir = dir.clone().normalize();
    const texel = (2 * size) / this.sun.shadow.mapSize.x;
    const x = new THREE.Vector3().crossVectors(UP, dir).normalize(), y = new THREE.Vector3().crossVectors(dir, x);
    const cx = Math.round(center.dot(x) / texel) * texel, cy = Math.round(center.dot(y) / texel) * texel;
    center = x.multiplyScalar(cx).addScaledVector(y, cy).addScaledVector(dir, center.dot(dir));
    this.sun.target.position.copy(center);
    this.sun.position.copy(center).addScaledVector(dir, 20);
    const c = this.sun.shadow.camera; c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 1; c.far = 50; c.updateProjectionMatrix();
  }
  // k: 0 afternoon, 0.5 sunset, 1 night
  setTime(k) {
    if (Math.abs(k - this.k) < 0.004) return;
    this.k = k;
    const [a, b, t] = k < 0.5 ? [SKY.day, SKY.sunset, k / 0.5] : [SKY.sunset, SKY.night, (k - 0.5) / 0.5];
    const top = lerpC(a.top, b.top, t), mid = lerpC(a.mid, b.mid, t), bot = lerpC(a.bot, b.bot, t);
    const g = this.canvas.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(0.55, '#' + mid.getHexString()); gr.addColorStop(1, '#' + bot.getHexString());
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256); this.skyTex.needsUpdate = true;
    this.sun.color.copy(lerpC(a.sun, b.sun, t)); this.sun.intensity = THREE.MathUtils.lerp(a.sunI, b.sunI, t);
    this.hemi.color.copy(lerpC(a.hemiS, b.hemiS, t)); this.hemi.groundColor.copy(lerpC(a.hemiG, b.hemiG, t)); this.hemi.intensity = THREE.MathUtils.lerp(a.hemiI, b.hemiI, t);
    this.scene.fog.color.copy(lerpC(a.fog, b.fog, t));
    // the studio reflections fade at night so lanterns and neon carry the light
    const n = Math.max(0, (k - 0.5) / 0.5);
    this.scene.environmentIntensity = (this.envBase ?? 0.35) * (1 - 0.75 * n);
  }
}

// ---------------- props ----------------
const rb = (w, h, d, r, s = 3) => G(`rb${w}${h}${d}${r}${s}`, () => new RoundedBoxGeometry(w, h, d, s, r));
const blob = (r, detail = 1) => G('ico' + r + detail, () => new THREE.IcosahedronGeometry(r, detail));

// Trees and bushes are Kenney nature-kit models, recoloured per district (sakura, maple, park green).
const LEAVES = { sakura: ['#FFB7CB', '#FFC9D7', '#FF9FB8', '#FFD1DD'], maple: ['#F29B4B', '#E8743B', '#F2C14E'], green: ['#7DBE5A', '#93CC69', '#5FA33A'] };
export function tree(kind = 'sakura') {
  const names = kind === 'sakura' ? ['tree_default', 'tree_fat', 'tree_detailed', 'tree_oak'] : kind === 'maple' ? ['tree_oak', 'tree_detailed', 'tree_default'] : ['tree_default', 'tree_fat', 'tree_oak', 'tree_simple'];
  const pal = LEAVES[kind] || LEAVES.green;
  const g = model('nature/' + names[Math.floor(srand() * names.length)], { leafsGreen: pal[Math.floor(srand() * pal.length)], woodBark: '#8A5A3C' }, 1.7 + srand() * 0.5);
  g.children[0].rotation.y = srand() * Math.PI * 2;
  g.userData.sway = srand() * 6;
  return g;
}
export function bush(color = '#6DB34E') {
  const g = model('nature/' + (srand() < 0.5 ? 'plant_bushLarge' : 'plant_bushDetailed'), { grass: color, leafsGreen: color }, 2.6 + srand() * 0.6);
  g.children[0].rotation.y = srand() * Math.PI * 2;
  if (srand() < 0.6) for (let i = 0; i < 2; i++) { const f = model('nature/' + ['flower_redA', 'flower_yellowA', 'flower_purpleA'][Math.floor(srand() * 3)], null, 1.6); f.position.set((srand() - 0.5) * 0.9, 0, 0.35 + srand() * 0.2); g.add(f); }
  return g;
}
export function bench() {
  const g = new THREE.Group(), w = mat('#C98B55', { roughness: 0.7 }), iron = mat('#3A3F44', { roughness: 0.5 });
  for (let i = 0; i < 3; i++) g.add(M(rb(1.4, 0.05, 0.14, 0.02), w, 0, 0.45, -0.12 + i * 0.15));
  for (let i = 0; i < 2; i++) { const b = M(rb(1.4, 0.05, 0.14, 0.02), w, 0, 0.62 + i * 0.16, -0.24); b.rotation.x = -0.15; g.add(b); }
  for (const x of [-0.6, 0.6]) g.add(M(rb(0.06, 0.45, 0.4, 0.02), iron, x, 0.22, 0));
  return g;
}
export function stoneLantern(lamps) {
  const g = new THREE.Group(), s = mat('#B9B4AA', { roughness: 0.95 });
  g.add(M(G('sl1', () => new THREE.CylinderGeometry(0.22, 0.28, 0.15, 8)), s, 0, 0.07, 0));
  g.add(M(G('sl2', () => new THREE.CylinderGeometry(0.07, 0.09, 0.6, 8)), s, 0, 0.45, 0));
  const lm = new THREE.MeshStandardMaterial({ color: '#FFE2A0', emissive: '#FFB860', emissiveIntensity: 0.1 }); lamps?.push(lm);
  g.add(M(rb(0.3, 0.24, 0.3, 0.03), lm, 0, 0.86, 0));
  g.add(M(G('sl3', () => new THREE.ConeGeometry(0.34, 0.24, 4)), s, 0, 1.1, 0)).rotation.y = Math.PI / 4;
  return g;
}
export function lampPost(lamps, color = '#2F3437') {
  const g = new THREE.Group(), m = mat(color, { roughness: 0.5, metalness: 0.3 });
  g.add(M(G('lp1', () => new THREE.CylinderGeometry(0.05, 0.07, 2.6, 8)), m, 0, 1.3, 0));
  g.add(M(G('lp2', () => new THREE.TorusGeometry(0.25, 0.03, 6, 12, Math.PI)), m, 0.25, 2.6, 0));
  const lm = new THREE.MeshStandardMaterial({ color: '#FFF1C9', emissive: '#FFC870', emissiveIntensity: 0.1 }); lamps?.push(lm);
  g.add(M(G('lp3', () => new THREE.SphereGeometry(0.16, 12, 8)), lm, 0.5, 2.45, 0));
  return g;
}
export function building(wall, floors = 2, night = false, opts = {}) {
  const g = new THREE.Group();
  const w = opts.w || 3 + srand() * 1.5, d = opts.d || 3, h = floors * 1.25 + 0.6;
  const tex = windowsTex(wall, opts.lit || '#FFD98A', night); tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(Math.max(1, Math.round(w / 1.4)), 1);
  const body = M(new THREE.BoxGeometry(w, h, d), [mat(wall, { roughness: 0.85 }), mat(wall, { roughness: 0.85 }), mat(wall), mat(wall), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: night ? '#ffffff' : '#000000', emissiveMap: night ? tex : null, emissiveIntensity: night ? 0.55 : 0 }), mat(wall)], 0, h / 2, 0);
  g.add(body);
  g.add(M(rb(w + 0.3, 0.25, d + 0.3, 0.06), mat(opts.roof || '#6B5B53', { roughness: 0.8 }), 0, h + 0.1, 0));
  if (opts.awning) { const a = M(new THREE.BoxGeometry(w * 0.8, 0.05, 0.8), new THREE.MeshStandardMaterial({ map: awningTex(opts.awning, '#FFF9F0', 'stripe'), roughness: 0.8 }), 0, 1.5, d / 2 + 0.4); a.rotation.x = 0.25; g.add(a); }
  return g;
}
export function crate(color = '#C98B55') {
  const g = new THREE.Group();
  g.add(M(rb(0.6, 0.45, 0.45, 0.03), mat(color, { roughness: 0.85 }), 0, 0.225, 0));
  for (const y of [0.12, 0.33]) g.add(M(rb(0.62, 0.05, 0.47, 0.01), mat('#8F6440'), 0, y, 0));
  return g;
}
export function barrel() {
  const g = new THREE.Group();
  g.add(M(G('barrel', () => new THREE.CylinderGeometry(0.26, 0.26, 0.7, 14)), mat('#4F7FA8', { roughness: 0.6 }), 0, 0.35, 0));
  for (const y of [0.12, 0.58]) { const r = M(G('bring', () => new THREE.TorusGeometry(0.265, 0.02, 6, 20)), mat('#2F3437'), 0, y, 0); r.rotation.x = Math.PI / 2; g.add(r); }
  return g;
}
export function bollard() { const g = new THREE.Group(); g.add(M(G('boll', () => new THREE.CapsuleGeometry(0.14, 0.3, 4, 10)), mat('#2F3437', { roughness: 0.5 }), 0, 0.3, 0)); return g; }
export function boat(color = '#E8455B') {
  const g = new THREE.Group();
  const hull = M(rb(3.2, 0.7, 1.3, 0.3, 4), mat(color, { roughness: 0.5 }), 0, 0.25, 0); g.add(hull);
  g.add(M(rb(3.25, 0.12, 1.35, 0.05), mat('#FFF9F0'), 0, 0.55, 0));
  g.add(M(rb(1.1, 0.8, 0.9, 0.12), mat('#FFF9F0', { roughness: 0.6 }), 0.4, 0.95, 0));
  g.add(M(rb(1.15, 0.1, 0.95, 0.04), mat('#3A7CA5'), 0.4, 1.38, 0));
  g.add(M(G('mast', () => new THREE.CylinderGeometry(0.03, 0.03, 1.6)), mat('#B98552'), -0.6, 1.3, 0));
  return g;
}
export function palm() {
  const g = model('nature/' + (srand() < 0.5 ? 'tree_palmTall' : 'tree_palmBend'), { leafsGreen: '#4FA33A', woodBark: '#A57A4E' }, 2.3 + srand() * 0.5);
  g.children[0].rotation.y = srand() * Math.PI * 2;
  return g;
}
export function umbrella(a = '#E8455B', b = '#FFF9F0') {
  const g = new THREE.Group();
  g.add(M(G('upole', () => new THREE.CylinderGeometry(0.03, 0.03, 2.1)), mat('#FFF9F0'), 0, 1.05, 0));
  const t = awningTex(a, b, 'stripe');
  const top = M(G('utop', () => new THREE.ConeGeometry(1.1, 0.45, 12, 1, true)), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.7 }), 0, 2.05, 0); g.add(top);
  g.rotation.z = (srand() - 0.5) * 0.2;
  return g;
}
export function surfboard() {
  const g = new THREE.Group();
  const b = M(G('surf', () => new THREE.CapsuleGeometry(0.22, 1.2, 4, 12)), mat(['#F2C14E', '#3A7CA5', '#FF8FA3', '#8FD9C2'][Math.floor(srand() * 4)], { roughness: 0.3 }), 0, 0.75, 0);
  b.scale.z = 0.15; b.rotation.z = 0.15; g.add(b); return g;
}
export function bamboo() {
  const g = new THREE.Group(), m = mat('#7CB342', { roughness: 0.6 }), ring = mat('#5B8F2E');
  for (let i = 0; i < 5; i++) {
    const h = 2.5 + srand() * 2, x = (srand() - 0.5) * 0.8, z = (srand() - 0.5) * 0.8;
    g.add(M(G('bam', () => new THREE.CylinderGeometry(0.06, 0.07, 1, 8)), m, x, h / 2, z)).scale.y = h;
    for (let y = 0.5; y < h; y += 0.55) g.add(M(G('bamr', () => new THREE.CylinderGeometry(0.075, 0.075, 0.04, 8)), ring, x, y, z, false));
    for (let k = 0; k < 3; k++) { const l = M(G('baml', () => new THREE.ConeGeometry(0.08, 0.5, 3)), mat('#8BC34A', { flatShading: true }), x + 0.15, h - k * 0.4, z); l.rotation.z = -1.2; l.rotation.y = srand() * 6; g.add(l); }
  }
  return g;
}
export function vending(lamps) {
  const g = new THREE.Group();
  g.add(M(rb(0.9, 1.8, 0.7, 0.06), mat(['#E8455B', '#3A7CA5', '#FFF9F0'][Math.floor(srand() * 3)], { roughness: 0.4 }), 0, 0.9, 0));
  const lm = new THREE.MeshStandardMaterial({ color: '#E6F7FF', emissive: '#BFEAFF', emissiveIntensity: 0.6 }); lamps?.push(lm);
  g.add(M(rb(0.7, 0.9, 0.05, 0.02), lm, 0, 1.15, 0.34));
  return g;
}
export function neonSign(text, color, glow) {
  const t = neonTex(text, color);
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 1.4, roughness: 0.5 }); glow?.push(m);
  const p = new THREE.Mesh(G('neonp', () => new THREE.PlaneGeometry(2.4, 0.75)), m);
  return p;
}
export function cloud() {
  const g = new THREE.Group(), m = mat('#FFFFFF', { roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.25, flatShading: true });
  for (let i = 0; i < 5; i++) g.add(M(blob(0.8 + srand() * 0.6), m, (i - 2) * 1.1, srand() * 0.4, srand() * 0.4, false));
  g.scale.set(1.6, 0.8, 1);
  return g;
}
export function water(w, d, color = '#4FA9D9') {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 });
  const p = M(new THREE.PlaneGeometry(w, d, 24, 12), m, 0, 0, 0, false); p.rotation.x = -Math.PI / 2; p.userData.water = true;
  return p;
}
export function petals(count = 60, area = 14) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { pos[i * 3] = (srand() - 0.5) * area; pos[i * 3 + 1] = srand() * 5; pos[i * 3 + 2] = -srand() * area; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: '#FFC2D4', size: 0.09, map: radialTex('petal', 'rgba(255,255,255,1)'), transparent: true, depthWrite: false }));
  p.userData.petals = { area };
  return p;
}
export function stringLights(len, lamps, cols = ['#FFD98A', '#FF8FA3', '#8FD9C2']) {
  const g = new THREE.Group();
  const n = Math.round(len / 0.45);
  // one material per colour (they all glow together), so the bulbs can be drawn in a single batch each
  const mats = cols.map((c) => { const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3 }); lamps?.push(m); return m; });
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = -len / 2 + t * len, y = -Math.sin(t * Math.PI) * 0.35;
    const m = mats[i % mats.length];
    g.add(M(G('bulb', () => new THREE.SphereGeometry(0.06, 8, 6)), m, x, y, 0, false));
  }
  return g;
}

// A seaside Japanese house: plaster walls, dark timber beams and a hipped tile roof.
export function jpHouse(wall = '#F4EBDD', roof = '#4A5868') {
  const g = new THREE.Group();
  const w = 3 + srand() * 1.4, d = 2.6, h = 1.7 + (srand() < 0.5 ? 1.2 : 0);
  const tex = windowsTex(wall, '#FFD98A', false); tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(Math.max(1, Math.round(w / 1.5)), 1);
  const wm = mat(wall, { roughness: 0.9 });
  g.add(M(new THREE.BoxGeometry(w, h, d), [wm, wm, wm, wm, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }), wm], 0, h / 2, 0));
  const beam = mat('#5A3A26', { roughness: 0.8 });
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) g.add(M(G('beamv' + h, () => new THREE.BoxGeometry(0.1, h, 0.1)), beam, x, h / 2, d / 2 + 0.01));
  g.add(M(new THREE.BoxGeometry(w, 0.1, 0.1), beam, 0, h - 0.05, d / 2 + 0.01));
  const roofM = mat(roof, { roughness: 0.6, flatShading: true });
  const r = M(G('hip4', () => new THREE.ConeGeometry(Math.SQRT1_2, 0.55, 4, 1)), roofM, 0, h + 0.27, 0);
  r.rotation.y = Math.PI / 4; r.scale.set((w + 0.7), 1.6, (d + 0.7)); g.add(r);
  // little eave over the door
  const e = M(new THREE.BoxGeometry(1.2, 0.06, 0.5), roofM, -w * 0.2, 1.25, d / 2 + 0.25); e.rotation.x = 0.3; g.add(e);
  return g;
}
export function utilityPole() {
  const g = new THREE.Group(), m = mat('#8E8A82', { roughness: 0.8 });
  g.add(M(G('pole', () => new THREE.CylinderGeometry(0.07, 0.09, 5, 8)), m, 0, 2.5, 0));
  g.add(M(G('cross', () => new THREE.BoxGeometry(1.2, 0.08, 0.08)), m, 0, 4.6, 0));
  g.add(M(G('trans', () => new THREE.CylinderGeometry(0.16, 0.16, 0.45, 10)), mat('#9AA3A8'), 0.22, 3.9, 0));
  return g;
}
// Sag a set of wires between consecutive poles (positions in the same group space)
export function wires(points, color = '#3A3F44') {
  const g = new THREE.Group(), m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7 });
  for (const off of [-0.5, 0.5]) for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1], pts = [];
    for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector3(a.x + (b.x - a.x) * t + off, 4.6 - Math.sin(t * Math.PI) * 0.45, a.z + (b.z - a.z) * t)); }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m));
  }
  return g;
}
// A festival food stall: wooden booth, cloth roof and a noren curtain.
export function yatai(color = '#E8455B', lamps) {
  const g = new THREE.Group(), w = mat('#B98552', { roughness: 0.7 });
  g.add(M(rb(1.8, 0.9, 0.9, 0.05), w, 0, 0.45, 0));
  for (const x of [-0.85, 0.85]) g.add(M(G('ypost', () => new THREE.CylinderGeometry(0.04, 0.04, 1.4)), w, x, 1.6, 0.35));
  const roof = M(new THREE.BoxGeometry(2.1, 0.08, 1.2), new THREE.MeshStandardMaterial({ map: awningTex(color, '#FFF9F0', 'stripe'), roughness: 0.8 }), 0, 2.3, 0.1); roof.rotation.x = 0.15; g.add(roof);
  for (let i = 0; i < 4; i++) g.add(M(G('noren', () => new THREE.BoxGeometry(0.38, 0.4, 0.02)), mat(color, { roughness: 0.9 }), -0.6 + i * 0.4, 2.0, 0.62, false));
  const lm = new THREE.MeshStandardMaterial({ color: '#FFF1C9', emissive: '#FFB860', emissiveIntensity: 1 }); lamps?.push(lm);
  for (const x of [-0.85, 0.85]) { const l = M(G('ylamp', () => new THREE.SphereGeometry(0.12, 12, 10)), lm, x, 1.95, 0.7); l.scale.y = 1.3; g.add(l); }
  return g;
}
// A vermilion torii gate.
export function torii(color = '#D2432E') {
  const g = new THREE.Group(), m = mat(color, { roughness: 0.55 }), k = mat('#2A2422', { roughness: 0.6 });
  for (const x of [-1.1, 1.1]) { g.add(M(G('tpost', () => new THREE.CylinderGeometry(0.11, 0.13, 3.2, 12)), m, x, 1.6, 0)); g.add(M(G('tfoot', () => new THREE.CylinderGeometry(0.15, 0.15, 0.25, 12)), k, x, 0.12, 0)); }
  g.add(M(rb(2.7, 0.16, 0.22, 0.03), m, 0, 2.6, 0));
  const top = M(G('ttop', () => { const b = new RoundedBoxGeometry(3.3, 0.2, 0.3, 2, 0.04); const p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 1.65; p.setY(i, p.getY(i) + x * x * 0.16); } b.computeVertexNormals(); return b; }), k, 0, 3.25, 0); g.add(top);
  g.add(M(rb(3.1, 0.12, 0.26, 0.03), m, 0, 3.08, 0));
  g.add(M(rb(0.2, 0.5, 0.06, 0.02), m, 0, 2.85, 0.1));
  return g;
}
// A small three-roof pagoda.
export function pagoda(wall = '#F4EBDD', roof = '#3E4A52') {
  const g = new THREE.Group(), wm = mat(wall, { roughness: 0.9 }), rm = mat(roof, { roughness: 0.6, flatShading: true }), red = mat('#C8402E', { roughness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const s = 1 - i * 0.22, y = i * 1.35;
    g.add(M(new THREE.BoxGeometry(2 * s, 1.1, 2 * s), wm, 0, y + 0.55, 0));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(M(G('pgp', () => new THREE.BoxGeometry(0.12, 1.1, 0.12)), red, x * s * 0.95, y + 0.55, z * s * 0.95));
    const r = M(G('pgr', () => new THREE.ConeGeometry(Math.SQRT1_2, 0.5, 4, 1)), rm, 0, y + 1.32, 0); r.rotation.y = Math.PI / 4; r.scale.set(3.2 * s, 1, 3.2 * s); g.add(r);
  }
  g.add(M(G('pgs', () => new THREE.CylinderGeometry(0.04, 0.06, 1.4, 6)), mat('#B89A4E', { metalness: 0.5, roughness: 0.4 }), 0, 4.6, 0));
  return g;
}
// A soft low-poly mountain for skylines.
export function mountain(color = '#7E9A86', snow = true) {
  const g = new THREE.Group();
  const m = M(new THREE.ConeGeometry(6 + srand() * 3, 7 + srand() * 4, 7, 1), mat(color, { roughness: 1, flatShading: true }), 0, 3.5, 0, false); m.rotation.y = srand() * 3; g.add(m);
  if (snow) { const c = M(new THREE.ConeGeometry(2.1, 2.3, 7, 1), mat('#F7F4EE', { roughness: 0.9, flatShading: true }), 0, 3.5 + m.geometry.parameters.height / 2 - 1.1, 0, false); c.rotation.y = m.rotation.y; c.scale.setScalar(m.geometry.parameters.radius / 7); c.position.y = m.geometry.parameters.height - 1.1 * c.scale.y; g.add(c); }
  return g;
}
// Rising steam puffs (animated).
export function steam(count = 26, area = 4) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { pos[i * 3] = (srand() - 0.5) * area; pos[i * 3 + 1] = srand() * 2.5; pos[i * 3 + 2] = (srand() - 0.5) * area * 0.5; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#FFFFFF', size: 0.9, map: radialTex('steam', 'rgba(255,255,255,1)'), transparent: true, opacity: 0.35, depthWrite: false }));
  p.userData.steam = { area }; return p;
}
export function rock(s = 1) { const m = model('town/' + (srand() < 0.5 ? 'rock-large' : 'rock-small'), null, 1.6 * s); m.children[0].rotation.y = srand() * 6; return m; }
// A fish stall at the morning market: crates of ice and fish under a striped awning.
export function fishStall(color = '#3A7CA5', lamps) {
  const g = yatai(color, lamps);
  const ice = mat('#DDF1F7', { roughness: 0.2 });
  for (let i = 0; i < 3; i++) {
    g.add(M(rb(0.5, 0.08, 0.42, 0.02), ice, -0.6 + i * 0.6, 0.94, 0.05));
    for (let k = 0; k < 3; k++) { const f = M(G('sfish', () => new THREE.CapsuleGeometry(0.05, 0.2, 4, 8)), mat(['#9FB4C4', '#FF8E5E', '#D93A4E'][(i + k) % 3], { roughness: 0.35 }), -0.6 + i * 0.6, 1.0, -0.1 + k * 0.12); f.rotation.z = Math.PI / 2; g.add(f); }
  }
  return g;
}

// Fireworks: bursts of glowing points that bloom picks up.
export function fireworks() {
  const g = new THREE.Group(); g.userData.fireworks = { t: 1.5, bursts: [] };
  return g;
}
function burstFirework(g) {
  const n = 70, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1), sp = 3 + Math.random() * 1.2; vel.push(new THREE.Vector3(Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp * 0.4)); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const col = ['#FF7AA8', '#FFD35F', '#7AE1FF', '#B8FF7A', '#FF9A5F'][Math.floor(Math.random() * 5)];
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: col, size: 0.35, map: radialTex('fw', 'rgba(255,255,255,1)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  p.position.set((Math.random() - 0.5) * 22, 9 + Math.random() * 5, -16 - Math.random() * 8);
  p.userData.vel = vel; p.userData.age = 0; g.add(p); g.userData.fireworks.bursts.push(p);
}

// ---------------- district backdrops (seen from the truck window) ----------------
export function backdrop(theme, lamps, glow) {
  const g = new THREE.Group();
  seed(theme.length * 101 + 7);
  const groundKind = { sakura: 'grass', harbor: 'planks', campus: 'tiles', beach: 'sand', neon: 'neon', home: 'tiles', festival: 'planks', onsen: 'grass', market: 'planks', temple: 'tiles' }[theme] || 'grass';
  const gt = groundTex(groundKind); gt.repeat.set(16, 16);
  const ground = M(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 }), 0, 0, -20, false); ground.rotation.x = -Math.PI / 2; g.add(ground);
  // the pavement in front of the truck where customers queue
  const pt = groundTex(theme === 'beach' ? 'planks' : 'tiles'); pt.repeat.set(10, 1.2);
  const pav = M(new THREE.PlaneGeometry(40, 4.5), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.9 }), 0, 0.005, -2.4, false); pav.rotation.x = -Math.PI / 2; g.add(pav);

  const place = (o, x, z, s = 1, ry = 0) => { o.position.set(x, 0, z); o.scale.multiplyScalar(s); o.rotation.y += ry; g.add(o); return o; };
  const sides = (fn, n, zMin, zMax, xMin = 2.5, xMax = 13) => { for (let i = 0; i < n; i++) { const s = srand() < 0.5 ? -1 : 1; place(fn(), s * (xMin + srand() * (xMax - xMin)), -(zMin + srand() * (zMax - zMin)), 0.9 + srand() * 0.3, srand() * 6); } };

  if (theme === 'home') {
    const sea = water(90, 30, '#5FB3DA'); sea.position.set(0, -0.2, -34); g.add(sea);
    for (let i = 0; i < 6; i++) place(jpHouse(['#F4EBDD', '#EADBC5', '#F7F1E6', '#E3D3BC'][i % 4], ['#4A5868', '#3E4E5E', '#6B4A3A'][i % 3]), -15 + i * 5.6 + srand(), -9 - srand() * 2, 1, srand() * 0.2 - 0.1);
    const poles = []; for (let i = 0; i < 5; i++) { const pl = place(utilityPole(), -12 + i * 6, -5.6); poles.push(pl.position.clone()); }
    g.add(wires(poles));
    for (let i = 0; i < 4; i++) place(tree(i % 2 ? 'sakura' : 'green'), -13 + i * 8 + srand() * 2, -13 - srand() * 3, 1.2);
    for (let i = 0; i < 5; i++) place(bush(), -10 + i * 5 + srand(), -6.8, 0.8);
    place(vending(lamps), 6.5, -6.4, 1, 0);
    { const pe = petals(40, 16); pe.position.z = -1; g.add(pe); }
  } else if (theme === 'sakura') {
    for (let i = 0; i < 9; i++) place(tree(i % 4 === 3 ? 'green' : 'sakura'), -12 + i * 3 + srand(), -7 - srand() * 4, 1 + srand() * 0.3);
    for (let i = 0; i < 6; i++) place(tree(i % 3 ? 'sakura' : 'green'), -14 + i * 5.5, -14 - srand() * 4, 1.3);
    place(bench(), -2.5, -5.2); place(bench(), 3.2, -5.4, 1, 0.1);
    place(stoneLantern(lamps), -5, -5); place(stoneLantern(lamps), 5.5, -4.8);
    for (let i = 0; i < 6; i++) place(bush(), -10 + i * 4 + srand(), -4.6 - srand(), 0.9);
    place(lampPost(lamps), -7.5, -4.4); place(lampPost(lamps), 8, -4.4, 1, Math.PI);
    const pond = water(5, 2.2, '#6EC1E4'); pond.position.set(1, 0.02, -8.5); g.add(pond);
    { const pe = petals(80, 16); pe.position.z = -1; g.add(pe); }
    const sl = stringLights(9, lamps); sl.position.set(0, 3.2, -4.3); g.add(sl);
  } else if (theme === 'harbor') {
    const sea = water(80, 40, '#3F8FC0'); sea.position.set(0, -0.3, -30); g.add(sea);
    ground.scale.set(1, 0.3, 1); ground.position.z = -6;
    place(boat('#E8455B'), -5, -11, 1.2, 0.3); place(boat('#3A7CA5'), 5, -13, 1.3, -0.4); place(boat('#F2C14E'), 0.5, -18, 1.5, 0.1);
    for (let i = 0; i < 8; i++) place(srand() < 0.5 ? crate(['#C98B55', '#7FA0B8', '#B9785A'][i % 3]) : barrel(), -9 + i * 2.6 + srand(), -4.8 - srand() * 1.5, 1, srand());
    for (let i = 0; i < 7; i++) place(bollard(), -9 + i * 3, -8.2);
    place(lampPost(lamps), -6.5, -4.4); place(lampPost(lamps), 6.5, -4.4, 1, Math.PI);
    for (let i = 0; i < 4; i++) place(building(['#F2D0A4', '#B7D3E3', '#F4F1E8', '#E9B9A6'][i], 2, false, { awning: '#3A7CA5' }), -16 + i * 4 + (i > 1 ? 18 : 0), -6.5, 1, 0);
    const sl = stringLights(12, lamps, ['#FFD98A', '#FFF9F0']); sl.position.set(0, 3.4, -4.3); g.add(sl);
  } else if (theme === 'campus') {
    for (let i = 0; i < 4; i++) place(building(['#C96F53', '#D98C6A', '#B9785A', '#E3A587'][i], 3, false, { roof: '#5E4A44', w: 4.5 }), -11 + i * 5.5, -11 - srand() * 2, 1);
    for (let i = 0; i < 6; i++) place(bamboo(), -10 + i * 4 + srand(), -6.5 - srand() * 1.5, 0.9);
    place(bench(), -3, -5.2); place(bench(), 3, -5.2);
    for (let i = 0; i < 5; i++) place(tree('maple'), -12 + i * 6, -8 - srand(), 1);
    place(lampPost(lamps), -6, -4.4); place(lampPost(lamps), 6, -4.4, 1, Math.PI);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.7), new THREE.MeshStandardMaterial({ map: signTex('Campus Bambú', '#2B4C7E'), roughness: 0.6 }));
    banner.position.set(0.5, 3.6, -9.4); g.add(banner);
  } else if (theme === 'beach') {
    const sea = water(80, 40, '#38B6D6'); sea.position.set(0, -0.15, -30); g.add(sea);
    ground.scale.set(1, 0.45, 1); ground.position.z = -8;
    for (let i = 0; i < 7; i++) place(palm(), -13 + i * 4.3 + srand(), -6 - srand() * 4, 1 + srand() * 0.3);
    place(umbrella('#E8455B'), -4, -7.5); place(umbrella('#3A7CA5'), 3.5, -8.5); place(umbrella('#F2C14E', '#3A7CA5'), 8, -7);
    for (let i = 0; i < 4; i++) place(surfboard(), -7 + i * 1.1, -5.2, 1, -0.1);
    const sl = stringLights(10, lamps); sl.position.set(0, 3.3, -4.3); g.add(sl);
  } else if (theme === 'festival') {
    const sea = water(90, 40, '#1E3E6E'); sea.position.set(0, -0.2, -30); g.add(sea);
    ground.scale.set(1, 0.4, 1); ground.position.z = -7;
    const cols = ['#E8455B', '#3A7CA5', '#F2C14E', '#5FA33A', '#8E6CCF'];
    [-11, -7.4, -3.6, 3.6, 7.4, 11].forEach((x, i) => place(yatai(cols[i % 5], lamps), x, -5.6 - srand() * 0.6, 1, (srand() - 0.5) * 0.25));
    for (let r = 0; r < 3; r++) { const sl = stringLights(26, lamps, ['#FF5A4E', '#FFD35F', '#FFF1C9']); sl.position.set(0, 1.85 + r * 0.35, -3.4 - r * 2.4); g.add(sl); }
    for (let i = 0; i < 4; i++) place(jpHouse('#3A3550', '#22283A'), -16 + i * 10, -13, 1.1);
    g.add(fireworks());
  } else if (theme === 'onsen') {
    for (let i = 0; i < 5; i++) { const m = mountain(['#7E9A86', '#6E8C7A', '#8AA592'][i % 3]); m.position.set(-30 + i * 15 + srand() * 4, 0, -40 - srand() * 6); g.add(m); }
    const pool = water(7, 2.6, '#8FD3D6'); pool.position.set(-1, 0.05, -8.6); g.add(pool);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; place(rock(0.7), -1 + Math.cos(a) * 3.8, -8.6 + Math.sin(a) * 1.6, 1); }
    { const st = steam(34, 6); st.position.set(-1, 0.3, -8.6); g.add(st); }
    place(jpHouse('#E9DCC6', '#4A3A2E'), -9, -11, 1.25, 0.1); place(jpHouse('#F1E6D2', '#4A3A2E'), 8.5, -12, 1.3, -0.15);
    for (let i = 0; i < 7; i++) place(bamboo(), -13 + i * 4.2 + srand(), -6.4 - srand() * 1.2, 0.95);
    for (let i = 0; i < 5; i++) place(tree(i % 2 ? 'maple' : 'green'), -14 + i * 7, -14 - srand() * 3, 1.25);
    place(stoneLantern(lamps), -5.2, -5); place(stoneLantern(lamps), 5.2, -5);
    const noren = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.7), new THREE.MeshStandardMaterial({ map: signTex('Onsen ♨', '#2B4C7E'), roughness: 0.6 }));
    noren.position.set(-9, 3.6, -9.6); g.add(noren);
    const sl = stringLights(10, lamps, ['#FFD98A', '#FFF1C9']); sl.position.set(0, 3.2, -4.3); g.add(sl);
  } else if (theme === 'market') {
    const sea = water(90, 40, '#7FB8D8'); sea.position.set(0, -0.25, -32); g.add(sea);
    ground.scale.set(1, 0.4, 1); ground.position.z = -7;
    const cols = ['#3A7CA5', '#E8455B', '#F2C14E', '#5FA33A'];
    [-10.5, -6.6, -2.7, 2.7, 6.6, 10.5].forEach((x, i) => place(fishStall(cols[i % 4], lamps), x, -6 - srand() * 0.5, 1, (srand() - 0.5) * 0.2));
    for (let i = 0; i < 10; i++) place(srand() < 0.6 ? crate(['#7FA0B8', '#C98B55', '#9FB4C4'][i % 3]) : barrel(), -12 + i * 2.6 + srand(), -9.2 - srand(), 1, srand());
    place(boat('#3A7CA5'), -7, -15, 1.3, 0.2); place(boat('#E8455B'), 6, -16, 1.4, -0.3);
    for (let i = 0; i < 3; i++) place(building(['#B7D3E3', '#F4F1E8', '#E9B9A6'][i], 2, false, { awning: '#3A7CA5', w: 5 }), -14 + i * 14, -12.5, 1, 0);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.7), new THREE.MeshStandardMaterial({ map: signTex('Lonja del Alba', '#2B4C7E'), roughness: 0.6 }));
    banner.position.set(0, 3.6, -9.6); g.add(banner);
  } else if (theme === 'temple') {
    for (let i = 0; i < 4; i++) { const m = mountain(['#6E8C7A', '#7E9A86'][i % 2], false); m.position.set(-28 + i * 18, 0, -44); m.scale.setScalar(1.2); g.add(m); }
    // stone steps climbing to the pagoda, toriis along the way
    const stone = mat('#B9B4AA', { roughness: 0.95 });
    for (let i = 0; i < 8; i++) g.add(M(new THREE.BoxGeometry(3.4, 0.25, 0.9), stone, 0, 0.12 + i * 0.25, -7 - i * 0.9));
    place(torii(), 0, -6.4, 1.1); place(torii(), 0, -10, 1); place(torii(), 0, -13.2, 0.95);
    { const pg = pagoda(); pg.position.set(0, 2, -16.5); pg.scale.setScalar(1.25); g.add(pg); }
    for (let i = 0; i < 6; i++) { const x = (i % 2 ? 1 : -1) * 2.6; place(stoneLantern(lamps), x, -6.2 - Math.floor(i / 2) * 2.6, 1); }
    for (let i = 0; i < 8; i++) place(tree(i % 3 ? 'maple' : 'sakura'), (i % 2 ? 1 : -1) * (5 + srand() * 7), -7 - srand() * 9, 1.3);
    for (let i = 0; i < 6; i++) place(bush('#8BA65A'), -11 + i * 4.4, -5 - srand(), 0.9);
    const sl = stringLights(12, lamps, ['#FF5A4E', '#FFD35F', '#FFF1C9']); sl.position.set(0, 3.3, -4.3); g.add(sl);
  } else if (theme === 'neon') {
    const signs = [['SUSHI', '#FF5FA2'], ['RAMEN', '#5FE1FF'], ['KARAOKE', '#C77DFF'], ['24H', '#A6FF5F'], ['ARCADE', '#FFD35F']];
    for (let i = 0; i < 7; i++) {
      const b = building(['#3B3552', '#2E3A55', '#4A3A5E', '#2F2F45'][i % 4], 4 + Math.floor(srand() * 4), true, { lit: ['#FFD98A', '#9BE8FF', '#FFB3D9'][i % 3], roof: '#1E1B2E', w: 3.6 });
      place(b, -14 + i * 4.6, -9 - srand() * 3);
      const [t, c] = signs[i % signs.length];
      const s = neonSign(t, c, glow); s.position.set(b.position.x, 2.6 + srand() * 2, b.position.z + 1.6); g.add(s);
    }
    place(vending(lamps), -4.5, -5); place(vending(lamps), 4.8, -5.2);
    for (let i = 0; i < 4; i++) place(lampPost(lamps, '#5A4E7A'), -9 + i * 6, -4.4, 1, i % 2 ? Math.PI : 0);
    const sl = stringLights(12, lamps, ['#FF5FA2', '#5FE1FF', '#FFD35F']); sl.position.set(0, 3.4, -4.3); g.add(sl);
  }
  if (theme !== 'neon' && theme !== 'festival') for (let i = 0; i < 6; i++) { const c = cloud(); c.position.set(-25 + i * 10 + srand() * 4, 9 + srand() * 5, -32 - srand() * 6); g.add(c); }
  return g;
}

// Animate whatever moves in a backdrop: swaying trees, rippling water, falling petals.
export function animateBackdrop(g, t, dt) {
  if (!g.userData.anim) { g.userData.anim = []; g.traverse((o) => { if (o.userData.sway !== undefined || o.userData.water || o.userData.petals || o.userData.fireworks || o.userData.steam) g.userData.anim.push(o); }); }
  g.userData.anim.forEach((o) => {
    if (o.userData.steam) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.5; if (y > 2.6) y = 0; p.setY(i, y); } p.needsUpdate = true; }
    if (o.userData.sway !== undefined) o.rotation.z = Math.sin(t * 1.1 + o.userData.sway) * 0.025;
    if (o.userData.water) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.7 + t * 1.6) * 0.05 + Math.cos(p.getY(i) * 0.9 + t * 1.2) * 0.05); p.needsUpdate = true; }
    if (o.userData.fireworks) {
      const F = o.userData.fireworks; F.t -= dt;
      if (F.t <= 0) { burstFirework(o); F.t = 1.2 + Math.random() * 2.2; }
      for (const b of [...F.bursts]) {
        b.userData.age += dt; const a = b.userData.age, p = b.geometry.attributes.position;
        b.userData.vel.forEach((v, i) => { p.setXYZ(i, v.x * a, v.y * a - 1.6 * a * a, v.z * a); });
        p.needsUpdate = true; b.material.opacity = Math.max(0, 1 - a / 1.8);
        if (a > 1.8) { o.remove(b); b.geometry.dispose(); b.material.dispose(); F.bursts.splice(F.bursts.indexOf(b), 1); }
      }
    }
    if (o.userData.petals) {
      const p = o.geometry.attributes.position, A = o.userData.petals.area;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) - dt * 0.5, x = p.getX(i) + Math.sin(t + i) * dt * 0.4;
        if (y < 0) { y = 5; x = (Math.random() - 0.5) * A; }
        p.setXY(i, x, y);
      }
      p.needsUpdate = true;
    }
  });
}
