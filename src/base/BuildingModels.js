// Procedural models for the base: buildings, machines, plots, lamps, decor. Front of each model faces +Z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeGlowTexture, applySurface } from '../render/materials.js';

const M = {};
function mats() {
  if (M.ready) return M;
  const s = (color, rough = 0.7, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  Object.assign(M, {
    ready: true,
    wood: s(0x4b3122, 0.85), woodL: s(0x7a5236, 0.8), logEnd: s(0x9a7450, 0.8),
    navy: s(0x2b3f5e, 0.55, 0.15), steel: s(0x7a8594, 0.4, 0.55), dark: s(0x262c36, 0.6, 0.2),
    orange: s(0xe0772a, 0.55, 0.3), yellow: s(0xf0b030, 0.5, 0.2), concrete: s(0x8b939f, 0.9),
    snow: s(0xf2f6ff, 0.9), stone: s(0x5b5f66, 0.95), brick: s(0x5a3a32, 0.9),
    win: s(0xffc27a, 0.4, 0, { emissive: 0xff9a3c, emissiveIntensity: 1.6 }),
    winCold: s(0x9fe6ff, 0.2, 0, { emissive: 0x3fc4ff, emissiveIntensity: 1.5 }),
    glow: s(0xffb060, 0.4, 0, { emissive: 0xff8a2a, emissiveIntensity: 3 }),
    red: s(0xff3030, 0.4, 0, { emissive: 0xff2020, emissiveIntensity: 3 }),
    belt: s(0x22262d, 0.9), glass: s(0xbfe9ff, 0.05, 0, { transparent: true, opacity: 0.45, emissive: 0x2a8acc, emissiveIntensity: 0.8 }),
    fluid: s(0x6fe0ff, 0.1, 0, { emissive: 0x2fb8ff, emissiveIntensity: 2.2 }),
    lava: s(0xffa040, 0.5, 0, { emissive: 0xff6010, emissiveIntensity: 3.2 }),
  });
  M.glowTex = makeGlowTexture(128);
  for (const [k, kind] of [['wood', 'wood'], ['woodL', 'wood'], ['navy', 'metal'], ['steel', 'metal'], ['dark', 'metal'], ['concrete', 'concrete'], ['stone', 'concrete'], ['brick', 'brick'], ['orange', 'paint'], ['yellow', 'paint']]) applySurface(M[k], kind);
  return M;
}

function box(g, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true;
  g.add(m); return m;
}
function cyl(g, rt, rb, h, mat, x, y, z, seg = 12, rx = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rx, 0, rz);
  m.castShadow = true; m.receiveShadow = true;
  g.add(m); return m;
}
export function glowSprite(color = 0xffa040, size = 2, opacity = 0.8) {
  mats();
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glowTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity }));
  sp.scale.setScalar(size);
  return sp;
}

export function textSprite(lines, opts = {}) {
  const { width = 512, height = 160, accent = '#e8862a', scale = 2.6 } = opts;
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  const g = c.getContext('2d');
  const draw = (ls) => {
    g.clearRect(0, 0, width, height);
    g.fillStyle = 'rgba(10,22,42,0.86)';
    roundRect(g, 4, 4, width - 8, height - 8, 22); g.fill();
    g.strokeStyle = 'rgba(120,200,255,0.55)'; g.lineWidth = 3;
    roundRect(g, 4, 4, width - 8, height - 8, 22); g.stroke();
    g.fillStyle = accent; g.fillRect(24, 22, 8, height - 44);
    g.textBaseline = 'middle';
    const n = ls.length;
    ls.forEach((l, i) => {
      g.font = i === 0 ? '700 54px "Barlow Condensed", sans-serif' : '500 38px "Barlow Condensed", sans-serif';
      g.fillStyle = i === 0 ? '#ffffff' : '#a9d4ff';
      g.fillText(l, 52, height / 2 + (i - (n - 1) / 2) * 52);
    });
    tex.needsUpdate = true;
  };
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  draw(lines);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(scale, (scale * height) / width, 1);
  sp.userData.redraw = draw;
  return sp;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function snowCap(g, w, d, x, y, z, rx = 0, rz = 0) { return box(g, w, 0.12, d, M.snow, x, y, z, rx, 0, rz); }

// ------------------------------------------------------------------ buildings
export function buildModel(id, level = 1) {
  mats();
  const g = new THREE.Group();
  g.userData.anim = [];
  g.userData.lights = [];
  switch (id) {
    case 'cabin': cabin(g, level); break;
    case 'sales': sales(g, level); break;
    case 'storage': storage(g, level); break;
    case 'workshop': workshop(g, level); break;
    case 'crusher': crusher(g, level); break;
    case 'purifier': purifier(g, level); break;
    case 'smelter': smelter(g, level); break;
    case 'barracks': barracks(g, level); break;
    case 'generator': generator(g, level); break;
    case 'sorter': sorter(g, level); break;
    case 'compactor': compactor(g, level); break;
    case 'separator': separator(g, level); break;
    case 'lab': lab(g, level); break;
    case 'garage': garage(g, level); break;
    case 'expedition': expedition(g, level); break;
    case 'museum': museum(g, level); break;
    case 'great_drill': greatDrill(g, level); break;
    case 'export_port': exportPort(g, level); break;
    default: box(g, 3, 3, 3, M.concrete, 0, 1.5, 0);
  }
  return mergeStatic(g);
}

// Merge every static mesh of a model into one mesh per material (draw-call reduction for mobile).
// Meshes flagged userData.dynamic (animated transforms / visibility) and their children stay separate.
export function mergeStatic(g) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const buckets = new Map();
  const remove = [];
  const isDynamic = (o) => { for (let p = o; p && p !== g; p = p.parent) if (p.userData.dynamic) return true; return false; };
  g.traverse((o) => {
    if (!o.isMesh || o === g || isDynamic(o) || o.children.length) return;
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const key = o.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [], shadow: o.castShadow });
    buckets.get(key).geos.push(geo);
    remove.push(o);
  });
  for (const o of remove) o.parent.remove(o);
  for (const { mat, geos, shadow } of buckets.values()) {
    const merged = new THREE.Mesh(mergeGeometries(geos), mat);
    merged.castShadow = shadow; merged.receiveShadow = true;
    g.add(merged);
    geos.forEach((x) => x.dispose());
  }
  return g;
}

function cabin(g, level) {
  const W = 5.4, D = 4.4, H = 2.6;
  box(g, W + 0.4, 0.4, D + 0.4, M.stone, 0, 0.2, 0);
  // log walls
  for (let i = 0; i < 7; i++) {
    const y = 0.55 + i * 0.34;
    const l1 = cyl(g, 0.18, 0.18, W + 0.5, i % 2 ? M.wood : M.woodL, 0, y, D / 2, 8, 0, Math.PI / 2);
    l1.scale.set(1, 1, 1);
    cyl(g, 0.18, 0.18, W + 0.5, i % 2 ? M.woodL : M.wood, 0, y, -D / 2, 8, 0, Math.PI / 2);
    cyl(g, 0.18, 0.18, D + 0.5, i % 2 ? M.wood : M.woodL, W / 2, y + 0.17, 0, 8, Math.PI / 2, 0);
    cyl(g, 0.18, 0.18, D + 0.5, i % 2 ? M.woodL : M.wood, -W / 2, y + 0.17, 0, 8, Math.PI / 2, 0);
  }
  box(g, W - 0.2, H, D - 0.2, M.wood, 0, 0.4 + H / 2, 0);
  // gable roof
  const rw = D / 2 + 0.8, ang = 0.62;
  for (const s of [-1, 1]) {
    const r = box(g, W + 1.2, 0.18, rw / Math.cos(ang) * 1.05, M.navy, 0, H + 0.4 + Math.tan(ang) * rw / 2 - 0.05, s * rw / 2, s * ang, 0, 0);
    r.rotation.x = s * ang;
    const sc = snowCap(g, W + 1.25, rw / Math.cos(ang) * 1.05, 0, r.position.y + 0.14, s * rw / 2 - s * 0.04);
    sc.rotation.x = s * ang;
  }
  // gable triangles
  const tri = new THREE.Shape();
  tri.moveTo(-D / 2 - 0.1, 0); tri.lineTo(D / 2 + 0.1, 0); tri.lineTo(0, Math.tan(ang) * (D / 2 + 0.7)); tri.closePath();
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false }), M.woodL);
    m.rotation.y = Math.PI / 2; m.position.set(s * (W / 2 - 0.05) - 0.1, H + 0.4, 0);
    m.castShadow = true; g.add(m);
  }
  // chimney
  box(g, 0.7, 2.4, 0.7, M.stone, W / 2 - 1.1, H + 1.6, -0.6);
  snowCap(g, 0.8, 0.8, W / 2 - 1.1, H + 2.85, -0.6);
  g.userData.smoke = new THREE.Vector3(W / 2 - 1.1, H + 3.1, -0.6);
  // door + windows
  box(g, 1.0, 1.9, 0.12, M.woodL, -0.6, 1.35, D / 2 + 0.2);
  box(g, 1.2, 0.08, 0.3, M.dark, -0.6, 2.35, D / 2 + 0.3);
  for (const x of [1.1, -2.0]) {
    if (x < -1.9 && level < 2) continue;
    box(g, 0.9, 0.8, 0.08, M.win, x + 0.3, 1.7, D / 2 + 0.22);
    box(g, 1.05, 0.08, 0.15, M.woodL, x + 0.3, 2.15, D / 2 + 0.25);
    box(g, 0.08, 0.8, 0.12, M.woodL, x + 0.3, 1.7, D / 2 + 0.26);
  }
  box(g, 0.08, 0.7, 0.9, M.win, W / 2 + 0.22, 1.7, 0.6);
  // porch lamp
  const lamp = box(g, 0.2, 0.25, 0.2, M.glow, -0.6, 2.6, D / 2 + 0.45);
  const gl = glowSprite(0xffa040, 2.4, 0.9); gl.position.copy(lamp.position); g.add(gl);
  g.userData.lights.push({ pos: new THREE.Vector3(-0.6, 2.6, D / 2 + 1.0), color: 0xffa050, intensity: 9, dist: 12 });
  // firewood + snow
  for (let i = 0; i < 6; i++) cyl(g, 0.12, 0.12, 0.9, M.woodL, W / 2 + 0.6, 0.15 + Math.floor(i / 3) * 0.24, -1 + (i % 3) * 0.26, 7, Math.PI / 2, 0);
  if (level >= 3) { const ant = cyl(g, 0.03, 0.03, 2.4, M.steel, -W / 2 + 0.6, H + 2.6, -1, 6); ant.castShadow = false; }
}

function sales(g, level) {
  const W = 4.6, D = 3.0, H = 2.7;
  box(g, W + 0.6, 0.2, D + 1.6, M.concrete, 0, 0.1, 0.5);
  box(g, W, H, D, M.navy, 0, 0.2 + H / 2, 0);
  for (let i = 0; i < 12; i++) box(g, 0.06, H - 0.2, 0.06, M.dark, -W / 2 + 0.25 + i * (W - 0.5) / 11, 0.2 + H / 2, -D / 2 - 0.02);
  box(g, W + 0.2, 0.15, D + 0.2, M.dark, 0, 0.2 + H + 0.07, 0);
  snowCap(g, W + 0.1, D + 0.1, 0, 0.2 + H + 0.2, 0);
  // serving window + awning
  box(g, W - 1.0, 1.0, 0.08, M.win, 0, 1.65, D / 2 + 0.02);
  box(g, W - 0.6, 0.12, 0.7, M.woodL, 0, 1.05, D / 2 + 0.35);
  const aw = box(g, W + 0.4, 0.08, 1.3, M.orange, 0, 2.6, D / 2 + 0.55, 0.25, 0, 0);
  for (let i = 0; i < 6; i++) box(g, 0.32, 0.09, 1.31, M.snow, -W / 2 + 0.2 + i * 0.86, aw.position.y + 0.005, aw.position.z, 0.25, 0, 0);
  const sign = textSprite(['VENTAS · SALES'], { scale: 2.3, height: 110 });
  sign.position.set(0, 3.5, D / 2 + 0.2); g.add(sign);
  // contract board
  box(g, 0.1, 1.9, 0.1, M.woodL, W / 2 + 0.9, 0.95, D / 2 + 0.3);
  box(g, 0.1, 1.9, 0.1, M.woodL, W / 2 + 2.1, 0.95, D / 2 + 0.3);
  box(g, 1.4, 1.0, 0.08, M.wood, W / 2 + 1.5, 1.5, D / 2 + 0.3);
  for (let i = 0; i < 4; i++) box(g, 0.32, 0.4, 0.02, M.snow, W / 2 + 1.0 + (i % 2) * 0.6 + (i > 1 ? 0.15 : 0), 1.72 - Math.floor(i / 2) * 0.48, D / 2 + 0.36, 0, 0, (i - 1.5) * 0.06);
  // crates
  box(g, 0.9, 0.9, 0.9, M.woodL, -W / 2 - 0.8, 0.55, 1.2, 0, 0.3, 0);
  box(g, 0.7, 0.7, 0.7, M.woodL, -W / 2 - 0.7, 1.35, 1.1, 0, -0.2, 0);
  const gl = glowSprite(0xffa040, 2.6, 0.8); gl.position.set(0, 2.4, D / 2 + 0.8); g.add(gl);
  g.userData.lights.push({ pos: new THREE.Vector3(0, 2.3, D / 2 + 1.2), color: 0xffa050, intensity: 8, dist: 11 });
  if (level >= 2) { const s2 = glowSprite(0x6fd0ff, 1.5, 0.9); s2.position.set(-W / 2 + 0.3, 3.2, D / 2); g.add(s2); }
}

function storage(g, level) {
  const W = 7.6, D = 5.6, H = 3.4 + (level - 1) * 0.3;
  box(g, W + 1.2, 0.25, D + 2.5, M.concrete, 0, 0.12, 0.8);
  box(g, W, H, D, M.steel, 0, 0.25 + H / 2, 0);
  for (let i = 0; i < 16; i++) box(g, 0.08, H, 0.08, M.navy, -W / 2 + i * (W / 15), 0.25 + H / 2, D / 2 + 0.03);
  // curved roof
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(D / 2 + 0.3, D / 2 + 0.3, W + 0.4, 18, 1, false, -Math.PI / 2, Math.PI), M.navy);
  roof.rotation.z = Math.PI / 2; roof.scale.set(0.42, 1, 1);
  roof.position.y = 0.25 + H; roof.castShadow = true; g.add(roof);
  const sroof = new THREE.Mesh(new THREE.CylinderGeometry(D / 2 + 0.36, D / 2 + 0.36, W + 0.3, 18, 1, false, -Math.PI / 2 + 0.5, Math.PI - 1.0), M.snow);
  sroof.rotation.z = Math.PI / 2; sroof.scale.set(0.42, 1, 1); sroof.position.y = 0.27 + H; g.add(sroof);
  // big door
  box(g, 3.6, 2.8, 0.1, M.dark, 0, 1.65, D / 2 + 0.06);
  for (let i = 0; i < 9; i++) box(g, 3.5, 0.05, 0.12, M.steel, 0, 0.4 + i * 0.3, D / 2 + 0.1);
  box(g, 4.0, 0.25, 0.2, M.orange, 0, 3.15, D / 2 + 0.1);
  for (const x of [-2.1, 2.1]) for (let i = 0; i < 5; i++) box(g, 0.2, 0.35, 0.12, i % 2 ? M.dark : M.yellow, x, 0.45 + i * 0.6, D / 2 + 0.1);
  const sign = textSprite(['ALMACÉN · STORAGE'], { scale: 2.4, height: 110 });
  sign.position.set(0, H + 1.2, D / 2 + 0.3); g.add(sign);
  for (const x of [-2.6, 2.6]) {
    const l = box(g, 0.3, 0.18, 0.25, M.glow, x, 3.4, D / 2 + 0.2);
    const gl = glowSprite(0xffa040, 2.2, 0.85); gl.position.copy(l.position); g.add(gl);
  }
  g.userData.lights.push({ pos: new THREE.Vector3(0, 3.3, D / 2 + 1.5), color: 0xffa050, intensity: 10, dist: 13 });
  g.userData.stockpile = { x: W / 2 + 1.3, z: 1.5 };
}

function workshop(g, level) {
  const W = 5.8, D = 4.8, H = 3.2;
  box(g, W + 0.8, 0.22, D + 1.6, M.concrete, 0, 0.11, 0.5);
  box(g, W, H, D, M.brick, 0, 0.2 + H / 2, 0);
  // sawtooth roof
  for (let i = 0; i < 3; i++) {
    const r = box(g, W / 3 + 0.1, 0.15, D + 0.4, M.navy, -W / 3 + i * (W / 3), H + 0.55, 0, 0, 0, 0.35);
    snowCap(g, W / 3, D + 0.3, r.position.x - 0.03, r.position.y + 0.13, 0).rotation.z = 0.35;
    box(g, 0.08, 0.7, D, M.winCold, r.position.x + W / 6 - 0.05, H + 0.55, 0);
  }
  // open garage with warm interior
  box(g, 3.0, 2.4, 0.1, M.dark, -0.6, 1.4, D / 2 - 0.4);
  box(g, 2.8, 2.2, 0.05, M.win, -0.6, 1.3, D / 2 - 0.46);
  box(g, 3.3, 0.22, 0.25, M.orange, -0.6, 2.7, D / 2 + 0.05);
  // anvil & bench outside
  box(g, 0.6, 0.5, 0.35, M.dark, 1.9, 0.45, D / 2 + 0.8);
  box(g, 0.8, 0.18, 0.4, M.steel, 1.9, 0.78, D / 2 + 0.8);
  box(g, 1.6, 0.1, 0.6, M.woodL, 1.9, 0.95, -D / 2 - 0.6);
  // tool rack
  for (let i = 0; i < 4; i++) box(g, 0.05, 1.0, 0.05, M.woodL, W / 2 + 0.1, 1.2, -1 + i * 0.4, 0, 0, 0.15);
  const sign = textSprite([`TALLER · WORKSHOP  ${'I'.repeat(level)}`], { scale: 2.4, height: 110 });
  sign.position.set(0, H + 1.6, D / 2 + 0.2); g.add(sign);
  const gl = glowSprite(0xffa040, 3.5, 0.6); gl.position.set(-0.6, 1.4, D / 2); g.add(gl);
  g.userData.lights.push({ pos: new THREE.Vector3(-0.6, 2.2, D / 2 + 1.4), color: 0xff9a40, intensity: 9, dist: 12 });
  g.userData.sparks = new THREE.Vector3(1.9, 0.9, D / 2 + 0.8);
}

function crusher(g, level) {
  box(g, 4.2, 0.2, 4.2, M.concrete, 0, 0.1, 0);
  for (const [x, z] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) box(g, 0.2, 2.4, 0.2, M.steel, x, 1.3, z);
  box(g, 2.8, 0.25, 2.8, M.orange, 0, 2.5, 0);
  // hopper
  const hop = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 0.6, 1.4, 4, 1, true), M.steel);
  hop.rotation.y = Math.PI / 4; hop.position.y = 3.35; hop.castShadow = true;
  hop.material = M.steel; g.add(hop);
  const ice = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 0.7, 0.3, 4), new THREE.MeshStandardMaterial({ color: 0xaad8f5, roughness: 0.2, emissive: 0x0c3050 }));
  ice.rotation.y = Math.PI / 4; ice.position.y = 3.85; ice.userData.dynamic = true; g.add(ice);
  g.userData.fill = ice;
  // rollers
  const rollers = [];
  for (const x of [-0.35, 0.35]) {
    const r = cyl(g, 0.3, 0.3, 1.6, M.dark, x, 1.9, 0, 10, Math.PI / 2, 0);
    r.userData.dynamic = true;
    for (let i = 0; i < 6; i++) { const t = box(g, 0.08, 0.68, 0.08, M.steel, 0, 0, 0); r.add(t); t.position.set(0, -0.7 + i * 0.28, 0); t.rotation.y = i; t.scale.set(1, 0.2, 9); }
    rollers.push(r);
  }
  g.userData.anim.push((dt, on) => { if (on) { rollers[0].rotation.y += dt * 5; rollers[1].rotation.y -= dt * 5; } });
  // motor
  box(g, 0.9, 0.7, 0.9, M.navy, 1.7, 1.0, -0.9);
  cyl(g, 0.3, 0.3, 0.8, M.steel, 1.7, 1.0, -0.2, 10, Math.PI / 2, 0);
  box(g, 0.15, 0.15, 0.1, M.red, 1.7, 1.5, -0.45);
  const sign = textSprite([`TRITURADORA  ${'I'.repeat(level)}`], { scale: 2.1, height: 110 });
  sign.position.set(0, 5.0, 0); g.add(sign);
  g.userData.output = new THREE.Vector3(0, 0.9, 1.6);
  const gl = glowSprite(0xffa040, 2.2, 0.7); gl.position.set(0, 2.2, 1.5); g.add(gl);
  g.userData.lights.push({ pos: new THREE.Vector3(0, 2.4, 2.0), color: 0xff9a40, intensity: 6, dist: 9 });
}

function purifier(g, level) {
  box(g, 4.4, 0.2, 4.4, M.concrete, 0, 0.1, 0);
  const tanks = [];
  for (const x of [-1.1, 1.1]) {
    cyl(g, 0.85, 0.85, 3.2, M.steel, x, 1.8, -0.5, 16);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.steel);
    dome.position.set(x, 3.4, -0.5); dome.castShadow = true; g.add(dome);
    const sc = new THREE.Mesh(new THREE.SphereGeometry(0.87, 16, 6, 0, Math.PI * 2, 0, Math.PI / 4), M.snow);
    sc.position.set(x, 3.42, -0.5); g.add(sc);
    const win = cyl(g, 0.86, 0.86, 1.4, M.glass, x, 1.8, -0.5, 16);
    win.castShadow = false;
    const fl = cyl(g, 0.7, 0.7, 1.2, M.fluid, x, 1.6, -0.5, 16);
    fl.userData.dynamic = true;
    tanks.push(fl);
    box(g, 1.9, 0.12, 0.2, M.orange, x, 0.8, 0.4);
  }
  // pipes
  cyl(g, 0.12, 0.12, 2.4, M.orange, 0, 3.0, -0.5, 8, 0, Math.PI / 2);
  cyl(g, 0.12, 0.12, 1.8, M.steel, 0, 2.1, 0.6, 8);
  const tube = cyl(g, 0.15, 0.15, 2.2, M.fluid, 0, 1.1, 1.1, 10, 0, Math.PI / 2);
  g.userData.anim.push((dt, on, t) => {
    const k = on ? 1 : 0.3;
    tanks.forEach((f, i) => { f.scale.y = 0.85 + Math.sin(t * 1.5 + i) * 0.1 * k; });
    tube.material.emissiveIntensity = 1.5 + Math.sin(t * 4) * 0.8 * k;
  });
  const sign = textSprite([`PURIFICADORA  ${'I'.repeat(level)}`], { scale: 2.1, height: 110 });
  sign.position.set(0, 4.9, 0); g.add(sign);
  g.userData.output = new THREE.Vector3(0, 0.9, 1.8);
  const gl = glowSprite(0x4fc8ff, 3, 0.7); gl.position.set(0, 1.6, 0.5); g.add(gl);
  g.userData.lights.push({ pos: new THREE.Vector3(0, 2, 1.6), color: 0x5fc8ff, intensity: 6, dist: 9 });
}

function smelter(g, level) {
  box(g, 4.4, 0.2, 4.4, M.concrete, 0, 0.1, 0);
  box(g, 3.2, 2.6, 2.6, M.brick, 0, 1.5, -0.3);
  box(g, 3.4, 0.2, 2.8, M.dark, 0, 2.85, -0.3);
  snowCap(g, 3.3, 2.7, 0, 3.0, -0.3);
  const mouth = box(g, 1.2, 0.8, 0.1, M.lava, 0, 1.2, 1.02);
  box(g, 1.5, 0.15, 0.3, M.dark, 0, 1.7, 1.05);
  cyl(g, 0.4, 0.5, 4.5, M.brick, 1.0, 4.8, -1.0, 10);
  cyl(g, 0.45, 0.45, 0.3, M.dark, 1.0, 7.1, -1.0, 10);
  g.userData.smoke = new THREE.Vector3(1.0, 7.4, -1.0);
  const gl = glowSprite(0xff7020, 3.2, 0.85); gl.position.set(0, 1.2, 1.3); g.add(gl);
  g.userData.anim.push((dt, on, t) => { mouth.material.emissiveIntensity = on ? 2.6 + Math.sin(t * 7) * 0.6 + Math.random() * 0.4 : 0.6; gl.material.opacity = on ? 0.85 : 0.25; });
  const sign = textSprite([`FUNDICIÓN  ${'I'.repeat(level)}`], { scale: 2.1, height: 110 });
  sign.position.set(0, 4.3, 0.6); g.add(sign);
  g.userData.output = new THREE.Vector3(0, 0.9, 1.9);
  g.userData.lights.push({ pos: new THREE.Vector3(0, 1.4, 2.2), color: 0xff6a20, intensity: 8, dist: 10 });
}

function barracks(g, level) {
  const W = 5.8, D = 3.6, H = 2.5;
  box(g, W + 0.6, 0.25, D + 1.4, M.concrete, 0, 0.12, 0.4);
  // insulated modular units
  box(g, W, H, D, M.navy, 0, 0.25 + H / 2, 0);
  for (let i = 0; i < 3; i++) box(g, 0.08, H, D + 0.04, M.dark, -W / 2 + (i + 1) * (W / 4), 0.25 + H / 2, 0);
  box(g, W + 0.3, 0.2, D + 0.4, M.steel, 0, 0.25 + H + 0.1, 0);
  snowCap(g, W + 0.2, D + 0.3, 0, 0.25 + H + 0.26, 0);
  for (const x of [-2.1, -0.7, 0.7, 2.1]) {
    if (x > 1.5 && level < 2) continue;
    box(g, 0.7, 0.55, 0.06, M.win, x, 1.7, D / 2 + 0.03);
  }
  box(g, 0.9, 1.9, 0.08, M.orange, -2.1 + (level >= 2 ? 0 : 1.4), 1.2, D / 2 + 0.05).position.x = 1.4;
  box(g, 1.4, 0.1, 0.9, M.dark, 1.4, 2.35, D / 2 + 0.45);
  // stairs + rail
  box(g, 1.2, 0.18, 0.5, M.steel, 1.4, 0.3, D / 2 + 0.55);
  // pipes and vent units on the roof
  box(g, 0.8, 0.5, 0.6, M.steel, -1.6, H + 0.65, -0.4);
  cyl(g, 0.08, 0.08, 1.2, M.steel, 2.2, H + 0.9, -1, 8);
  const sign = textSprite([`ALOJAMIENTO · CREW  ${'I'.repeat(level)}`], { scale: 2.4, height: 110 });
  sign.position.set(0, H + 1.4, D / 2 + 0.2); g.add(sign);
  const gl = glowSprite(0xffa040, 2.2, 0.8); gl.position.set(1.4, 2.5, D / 2 + 0.6); g.add(gl);
  g.userData.lights.push({ pos: new THREE.Vector3(1.4, 2.4, D / 2 + 1.2), color: 0xffa050, intensity: 7, dist: 10 });
  g.userData.smoke = new THREE.Vector3(2.2, H + 1.6, -1);
}

function signFor(g, text, y, z = 0, scale = 2.2) { const sg = textSprite([text], { scale, height: 110 }); sg.position.set(0, y, z); g.add(sg); }
function lightAt(g, x, y, z, color = 0xffa050, intensity = 7) {
  const gl = glowSprite(color, 2.2, 0.8); gl.position.set(x, y, z); g.add(gl);
  g.userData.lights.push({ pos: new THREE.Vector3(x, y, z + 0.6), color, intensity, dist: 10 });
}

function generator(g, level) {
  box(g, 5.4, 0.25, 4.4, M.concrete, 0, 0.12, 0);
  box(g, 3.2, 2.4, 2.6, M.navy, -0.8, 1.45, -0.3);
  snowCap(g, 3.3, 2.7, -0.8, 2.72, -0.3);
  cyl(g, 0.35, 0.45, 4.2, M.steel, 1.4, 2.2, -0.9, 10);
  g.userData.smoke = new THREE.Vector3(1.4, 4.5, -0.9);
  // transformer with coils
  box(g, 1.2, 1.4, 1.2, M.dark, 1.6, 0.95, 1.0);
  for (let i = 0; i < 3; i++) { const c = cyl(g, 0.09, 0.09, 0.7, M.winCold, 1.25 + i * 0.35, 2.0, 1.0, 8); c.castShadow = false; }
  // turbine fans on the roof
  const fans = [];
  for (const x of [-1.6, 0.0]) {
    cyl(g, 0.55, 0.55, 0.2, M.dark, x, 2.85, -0.3, 14);
    const f = box(g, 1.0, 0.04, 0.15, M.steel, x, 3.0, -0.3); f.userData.dynamic = true; fans.push(f);
  }
  g.userData.anim.push((dt, on) => fans.forEach((f) => { f.rotation.y += dt * 12; }));
  lightAt(g, -0.8, 2.2, 1.0, 0x6fd0ff, 6);
  signFor(g, `CENTRAL ELÉCTRICA · POWER  ${'I'.repeat(level)}`, 4.8, 0.5);
}

function sorter(g, level) {
  box(g, 4.2, 0.2, 4.2, M.concrete, 0, 0.1, 0);
  for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) box(g, 0.18, 2.0, 0.18, M.steel, x, 1.1, z);
  const drum = cyl(g, 0.9, 0.9, 2.6, M.orange, 0, 2.2, 0, 14, 0, Math.PI / 2); drum.userData.dynamic = true;
  for (let i = 0; i < 6; i++) { const r = cyl(g, 0.92, 0.92, 0.06, M.dark, -1.0 + i * 0.4, 2.2, 0, 14, 0, Math.PI / 2); r.userData.dynamic = true; r.userData.drum = true; }
  box(g, 3.4, 0.1, 0.8, M.belt, 0, 1.0, 1.4);
  box(g, 0.8, 0.6, 0.8, M.navy, 1.6, 0.4, -1.6);
  g.userData.anim.push((dt, on) => { if (on) { drum.rotation.x += dt * 3; } });
  g.userData.output = new THREE.Vector3(0, 0.9, 2.0);
  lightAt(g, 0, 1.6, 1.8);
  signFor(g, `CLASIFICADORA  ${'I'.repeat(level)}`, 4.0);
}

function compactor(g, level) {
  box(g, 4.2, 0.2, 4.2, M.concrete, 0, 0.1, 0);
  box(g, 3.0, 0.8, 2.6, M.dark, 0, 0.6, 0);
  for (const x of [-1.2, 1.2]) box(g, 0.35, 3.6, 0.35, M.orange, x, 2.6, 0);
  box(g, 3.0, 0.5, 0.8, M.orange, 0, 4.4, 0);
  const piston = box(g, 1.6, 0.5, 1.6, M.steel, 0, 3.2, 0); piston.userData.dynamic = true;
  const rod = cyl(g, 0.15, 0.15, 1.2, M.steel, 0, 3.9, 0, 8); rod.userData.dynamic = true;
  const block = box(g, 1.1, 0.4, 1.1, new THREE.MeshStandardMaterial({ color: 0x7fc4f5, roughness: 0.1, emissive: 0x0e3a66 }), 0, 1.2, 0); block.userData.dynamic = true;
  g.userData.anim.push((dt, on, t) => {
    const k = on ? Math.max(0, Math.sin(t * 2.4)) : 0;
    piston.position.y = 3.2 - k * 1.5; rod.position.y = 3.9 - k * 1.5; rod.scale.y = 1 + k * 1.2;
    block.scale.y = 1 - k * 0.45; block.visible = on;
  });
  g.userData.output = new THREE.Vector3(0, 0.9, 2.0);
  lightAt(g, 0, 2, 1.6);
  signFor(g, `PRENSA · COMPACTOR  ${'I'.repeat(level)}`, 5.4);
}

function separator(g, level) {
  box(g, 4.4, 0.2, 4.4, M.concrete, 0, 0.1, 0);
  cyl(g, 1.4, 1.6, 0.8, M.navy, 0, 0.6, 0, 18);
  const spin = new THREE.Group(); spin.position.y = 1.0; spin.userData.dynamic = true; g.add(spin);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 2.0, 16), M.glass); core.position.y = 1.0; spin.add(core);
  const glowCore = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.8, 12), M.fluid); glowCore.position.y = 1.0; spin.add(glowCore);
  for (let i = 0; i < 4; i++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 0.9), M.steel); fin.position.set(0, 1.0, 0); fin.rotation.y = i * Math.PI / 4; spin.add(fin); }
  cyl(g, 1.2, 1.2, 0.3, M.orange, 0, 3.15, 0, 18);
  cyl(g, 0.1, 0.1, 2.2, M.steel, 1.5, 2.0, 0, 8, 0, 0.4);
  g.userData.anim.push((dt, on) => { spin.rotation.y += dt * (on ? 9 : 0.4); });
  g.userData.output = new THREE.Vector3(0, 0.9, 2.0);
  lightAt(g, 0, 2.2, 1.6, 0x5fd8ff, 6);
  signFor(g, `SEPARADORA  ${'I'.repeat(level)}`, 4.4);
}

function lab(g, level) {
  box(g, 6.4, 0.25, 5.4, M.concrete, 0, 0.12, 0);
  box(g, 5.6, 2.6, 4.4, M.steel, 0, 1.55, 0);
  for (let i = 0; i < 4; i++) box(g, 0.9, 0.7, 0.06, M.winCold, -2.1 + i * 1.4, 1.9, 2.23);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.8, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.navy);
  dome.position.set(-0.8, 2.85, -0.4); dome.castShadow = true; g.add(dome);
  const snowDome = new THREE.Mesh(new THREE.SphereGeometry(1.83, 18, 6, 0, Math.PI * 2, 0, Math.PI / 5), M.snow);
  snowDome.position.copy(dome.position); g.add(snowDome);
  const slit = box(g, 0.4, 1.4, 0.2, M.winCold, -0.8, 3.6, 1.2, -0.7, 0, 0);
  slit.castShadow = false;
  cyl(g, 0.04, 0.04, 3.4, M.steel, 2.2, 4.3, -1.4, 6);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3), M.steel);
  dish.position.set(2.2, 6.0, -1.4); dish.rotation.x = -1.0; dish.userData.dynamic = true; g.add(dish);
  g.userData.anim.push((dt) => { dish.rotation.z += dt * 0.4; });
  lightAt(g, 0, 2.6, 2.4, 0x6fd0ff, 6);
  signFor(g, `LABORATORIO · LAB  ${'I'.repeat(level)}`, 5.2, 0.6);
}

function garage(g, level) {
  box(g, 8.4, 0.25, 7.6, M.concrete, 0, 0.12, 0.6);
  box(g, 7.8, 3.6, 5.8, M.navy, 0, 2.05, 0);
  box(g, 8.2, 0.3, 6.2, M.dark, 0, 4.0, 0);
  snowCap(g, 8.1, 6.1, 0, 4.2, 0);
  for (const x of [-2, 2]) {
    box(g, 3.2, 2.9, 0.1, M.dark, x, 1.7, 2.92);
    for (let i = 0; i < 8; i++) box(g, 3.1, 0.05, 0.12, M.steel, x, 0.5 + i * 0.34, 2.97);
    box(g, 3.4, 0.25, 0.2, M.orange, x, 3.3, 2.98);
  }
  for (const x of [-3.9, 3.9]) for (let i = 0; i < 5; i++) box(g, 0.2, 0.35, 0.12, i % 2 ? M.dark : M.yellow, x, 0.45 + i * 0.6, 2.98);
  lightAt(g, -2, 3.7, 3.1); lightAt(g, 2, 3.7, 3.1);
  signFor(g, `GARAJE · GARAGE  ${'I'.repeat(level)}`, 5.2, 2.8, 2.6);
}

function expedition(g, level) {
  box(g, 6.4, 0.25, 5.4, M.concrete, 0, 0.12, 0);
  // insulated dome tent
  const tent = new THREE.Mesh(new THREE.SphereGeometry(2.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.orange);
  tent.scale.set(1.3, 1, 1); tent.position.set(-0.6, 0.25, -0.4); tent.castShadow = true; g.add(tent);
  box(g, 1.2, 1.6, 0.1, M.dark, -0.6, 1.0, 1.85);
  // radio mast and map board
  cyl(g, 0.06, 0.08, 6, M.steel, 2.3, 3.2, -1.6, 6);
  const tip = box(g, 0.2, 0.2, 0.2, M.red, 2.3, 6.3, -1.6); tip.userData.dynamic = true;
  box(g, 1.8, 1.2, 0.1, M.woodL, 2.0, 1.4, 1.6);
  box(g, 1.6, 1.0, 0.02, new THREE.MeshStandardMaterial({ color: 0xd8e6f0 }), 2.0, 1.4, 1.66);
  for (let i = 0; i < 3; i++) { box(g, 0.04, 1.6, 0.04, M.dark, -2.8 + i * 0.5, 0.95, 2.2); box(g, 0.4, 0.25, 0.02, [M.orange, M.winCold, M.yellow][i], -2.6 + i * 0.5, 1.6, 2.2); }
  for (let i = 0; i < 3; i++) box(g, 0.7, 0.5, 0.5, M.woodL, 2.6, 0.5 + i * 0.5, 0.3, 0, i * 0.3, 0);
  g.userData.anim.push((dt, on, t) => { tip.visible = Math.sin(t * 4) > 0; });
  lightAt(g, -0.6, 2.2, 2.0);
  signFor(g, `EXPEDICIONES  ${'I'.repeat(level)}`, 4.2, 0.8);
}

function museum(g, level) {
  box(g, 7.6, 0.4, 5.8, M.stone, 0, 0.2, 0);
  box(g, 7.0, 0.3, 5.2, M.concrete, 0, 0.5, 0);
  box(g, 6.6, 3.0, 3.2, M.concrete, 0, 2.15, -1.0);
  for (let i = 0; i < 6; i++) cyl(g, 0.18, 0.2, 3.0, M.snow, -2.8 + i * 1.12, 2.15, 1.2, 10);
  box(g, 7.2, 0.4, 5.0, M.navy, 0, 3.85, -0.1);
  const tri = new THREE.Shape(); tri.moveTo(-3.6, 0); tri.lineTo(3.6, 0); tri.lineTo(0, 1.2); tri.closePath();
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false }), M.concrete);
  ped.position.set(0, 4.05, 2.1); ped.castShadow = true; g.add(ped);
  box(g, 2.0, 2.4, 0.1, M.win, 0, 1.8, 0.62);
  lightAt(g, 0, 3.2, 1.6, 0xffd090, 8);
  signFor(g, `MUSEO DE DESCUBRIMIENTOS`, 5.8, 1.5, 2.6);
  g.userData.display = { x0: -3.2, z: 3.4, step: 0.9 };
}

function greatDrill(g, level) {
  box(g, 7.4, 0.4, 7.4, M.concrete, 0, 0.2, 0);
  if (level === 0) return;
  // stage 1: reinforced drilling pad + pumps
  box(g, 6.0, 0.6, 6.0, M.dark, 0, 0.7, 0);
  for (const [x, z] of [[-2.5, -2.5], [2.5, -2.5], [2.5, 2.5], [-2.5, 2.5]]) cyl(g, 0.45, 0.5, 1.4, M.orange, x, 1.4, z, 10);
  if (level >= 2) { // stage 2: tower frame
    for (const [x, z] of [[-1.6, -1.6], [1.6, -1.6], [1.6, 1.6], [-1.6, 1.6]]) box(g, 0.3, 12, 0.3, M.orange, x * 0.8, 7, z * 0.8, -z * 0.02, 0, x * 0.02);
    for (let i = 0; i < 6; i++) { const y = 2 + i * 2; for (const r of [0, Math.PI / 2]) box(g, 2.6, 0.12, 0.12, M.steel, 0, y, 0, 0, r, 0).position.set(Math.sin(r) * 1.28, y, Math.cos(r) * 1.28); }
  }
  if (level >= 3) { // stage 3: drill string and head
    const bit = new THREE.Group(); bit.userData.dynamic = true; g.add(bit);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 12, 10), M.steel); shaft.position.y = 6; bit.add(shaft);
    for (let i = 0; i < 10; i++) { const fl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.25), M.steel); fl.position.y = 1 + i * 1.1; fl.rotation.y = i * 0.7; bit.add(fl); }
    g.userData.anim.push((dt, on) => { bit.rotation.y += dt * (on ? 3 : 0.6); });
    box(g, 3.2, 1.4, 3.2, M.navy, 0, 13.4, 0);
  }
  if (level >= 4) { // stage 4: crown, cables, glow
    box(g, 4.2, 0.3, 0.6, M.orange, 1.2, 14.3, 0);
    const g2 = glowSprite(0x6fd8ff, 10, 0.5); g2.position.set(0, 1.5, 0); g.add(g2);
    const top = box(g, 0.3, 0.3, 0.3, M.red, 0, 14.5, 0); top.userData.dynamic = true;
    g.userData.lights.push({ pos: new THREE.Vector3(0, 3, 3), color: 0x6fd8ff, intensity: 14, dist: 16 });
  }
  signFor(g, `GRAN PERFORADORA  ${level}/4`, level >= 3 ? 16 : 3.2, 0, 2.6);
}

function exportPort(g, level) {
  box(g, 7.4, 0.3, 5.4, M.concrete, 0, 0.15, 0);
  if (level === 0) return;
  box(g, 7.0, 1.0, 3.0, M.dark, 0, 0.8, -0.8); // loading dock
  for (let i = 0; i < 4; i++) box(g, 0.8, 0.6, 0.12, M.yellow, -2.6 + i * 1.7, 1.0, 0.72);
  if (level >= 2) { // gantry crane
    for (const x of [-3, 3]) box(g, 0.35, 7, 0.35, M.orange, x, 3.8, -0.8);
    box(g, 6.8, 0.5, 0.5, M.orange, 0, 7.3, -0.8);
    const trolley = box(g, 0.9, 0.6, 0.9, M.navy, 0, 6.8, -0.8); trolley.userData.dynamic = true;
    g.userData.anim.push((dt, on, t) => { trolley.position.x = Math.sin(t * 0.4) * 2.5; });
  }
  if (level >= 3) { // container stacks ready to ship
    const cols = [M.orange, M.navy, M.red, M.winCold, M.yellow];
    for (let i = 0; i < 8; i++) box(g, 2.2, 1.0, 1.0, cols[i % cols.length], -2.4 + (i % 3) * 2.4, 1.8 + Math.floor(i / 3) * 1.0, -1.9).castShadow = true;
    lightAt(g, 0, 7.6, 0.2, 0xffa050, 10);
  }
  signFor(g, `PUERTO DE EXPORTACIÓN  ${level}/3`, level >= 2 ? 9 : 3, 0.5, 2.6);
}

// ------------------------------------------------------------------ plot
export function buildPlot(w, d) {
  mats();
  const g = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), new THREE.MeshStandardMaterial({ color: 0x6f7884, roughness: 0.95 }));
  slab.position.y = 0.06; slab.receiveShadow = true; g.add(slab);
  const edge = new THREE.MeshStandardMaterial({ color: 0xf0b030, emissive: 0x6a3a00, roughness: 0.6 });
  for (const [x, z, ww, dd] of [[0, d / 2, w, 0.12], [0, -d / 2, w, 0.12], [w / 2, 0, 0.12, d], [-w / 2, 0, 0.12, d]]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.16, dd), edge); e.position.set(x, 0.1, z); g.add(e);
  }
  for (const [x, z] of [[w / 2, d / 2], [-w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]]) {
    box(g, 0.14, 1.1, 0.14, M.dark, x, 0.55, z);
    const cap = box(g, 0.2, 0.15, 0.2, M.glow, x, 1.15, z);
    const s = glowSprite(0xffa040, 1.0, 0.8); s.position.copy(cap.position); g.add(s);
  }
  return mergeStatic(g);
}

// ------------------------------------------------------------------ decor
export function lampPost() {
  mats();
  const g = new THREE.Group();
  cyl(g, 0.07, 0.1, 4.2, M.dark, 0, 2.1, 0, 8);
  box(g, 0.9, 0.08, 0.08, M.dark, 0.4, 4.15, 0);
  const head = box(g, 0.35, 0.16, 0.25, M.glow, 0.8, 4.05, 0);
  const s = glowSprite(0xffa848, 3.2, 0.85); s.position.copy(head.position); s.position.y -= 0.1; g.add(s);
  return mergeStatic(g);
}

export function radioTower() {
  mats();
  const g = new THREE.Group();
  const h = 18;
  for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]) {
    const leg = cyl(g, 0.06, 0.08, h, M.orange, x * 0.5, h / 2, z * 0.5, 6);
    leg.rotation.set(-z * 0.05, 0, x * 0.05);
  }
  for (let i = 0; i < 9; i++) {
    const y = 1 + i * 1.9, k = 1 - y / h * 0.55;
    box(g, 1.7 * k, 0.05, 0.05, M.steel, 0, y, 0.85 * k);
    box(g, 1.7 * k, 0.05, 0.05, M.steel, 0, y, -0.85 * k);
    box(g, 0.05, 0.05, 1.7 * k, M.steel, 0.85 * k, y, 0);
    box(g, 0.05, 0.05, 1.7 * k, M.steel, -0.85 * k, y, 0);
  }
  const top = box(g, 0.25, 0.25, 0.25, M.red, 0, h + 0.2, 0);
  const s = glowSprite(0xff2a2a, 3.5, 1); s.position.copy(top.position); g.add(s);
  g.userData.blink = [top, s];
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8, 0, Math.PI * 2, 0, Math.PI / 3), M.steel);
  dish.position.set(0.5, h - 3, 0.5); dish.rotation.set(-1.2, 0.6, 0); g.add(dish);
  top.userData.dynamic = true;
  return mergeStatic(g);
}

export function crate(s = 1) { mats(); const g = new THREE.Group(); box(g, 0.9 * s, 0.9 * s, 0.9 * s, M.woodL, 0, 0.45 * s, 0); box(g, 0.95 * s, 0.1 * s, 0.95 * s, M.snow, 0, 0.92 * s, 0); return g; }
export function barrel() { mats(); const g = new THREE.Group(); cyl(g, 0.32, 0.32, 0.9, M.orange, 0, 0.45, 0, 12); cyl(g, 0.33, 0.33, 0.06, M.dark, 0, 0.25, 0, 12); cyl(g, 0.33, 0.33, 0.06, M.dark, 0, 0.7, 0, 12); return g; }
export function fence(len) {
  mats(); const g = new THREE.Group();
  const n = Math.max(2, Math.round(len / 1.6));
  for (let i = 0; i <= n; i++) box(g, 0.1, 1.0, 0.1, M.woodL, -len / 2 + (i * len) / n, 0.5, 0);
  box(g, len, 0.08, 0.05, M.woodL, 0, 0.75, 0);
  box(g, len, 0.08, 0.05, M.woodL, 0, 0.4, 0);
  return g;
}

export function getMats() { return mats(); }
