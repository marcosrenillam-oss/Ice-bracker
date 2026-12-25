// 3D food: raw ingredient pieces for the bins and the board, and finished dishes on their plates.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RECIPES, INGREDIENTS } from './data.js';
import { riceTex, noriTex, fishTex, crossTex, shisoTex, woodTex } from './tex.js';

const mats = new Map();
export function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o }));
  return mats.get(k);
}
const geos = new Map();
const G = (k, f) => { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); };
const rbox = (w, h, d, r = 0.02, s = 3) => G(`rb${w}${h}${d}${r}${s}`, () => new RoundedBoxGeometry(w, h, d, s, r));
const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };

const M = {
  rice: () => mat('#ffffff', { map: riceTex(), roughness: 0.85 }),
  nori: () => mat('#ffffff', { map: noriTex(), roughness: 0.7 }),
  fish: (t) => mat('#ffffff', { map: fishTex(t), roughness: t === 'eel' ? 0.25 : 0.38 }),
  sesame: () => mat('#3A2A1A', { roughness: 0.5 }),
};

function riceBlock(w = 0.2, h = 0.07, d = 0.1) {
  const m = mesh(rbox(w, h, d, Math.min(h, d) * 0.45), M.rice());
  return m;
}
function topping(type, w = 0.24, d = 0.11) {
  // a draped slice: thin rounded box bent along its length
  const geo = G('top' + w + d, () => {
    const g = new RoundedBoxGeometry(w, 0.03, d, 3, 0.014);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2); p.setY(i, p.getY(i) - x * x * 0.03); }
    g.computeVertexNormals(); return g;
  });
  return mesh(geo, M.fish(type));
}
function noriBand(w = 0.035, r = 0.062) {
  const geo = G('band' + w + r, () => new THREE.CylinderGeometry(r, r, w, 20, 1, true));
  const m = mesh(geo, M.nori()); m.material.side = THREE.DoubleSide; m.rotation.x = Math.PI / 2; m.scale.set(1.12, 1, 0.75); return m;
}

// ---------- raw pieces ----------
export function piece(id) {
  const g = new THREE.Group();
  switch (id) {
    case 'rice': { const m = mesh(G('ricemound', () => new THREE.SphereGeometry(0.1, 20, 12)), M.rice()); m.scale.set(1.2, 0.45, 0.9); g.add(m); break; }
    case 'nori': { g.add(mesh(rbox(0.3, 0.012, 0.22, 0.005, 1), M.nori())); break; }
    case 'salmon': case 'tuna': case 'eel': case 'octopus': { const t = topping(id, 0.18, 0.09); t.position.y = 0.03; g.add(t); break; }
    case 'tofu': g.add(inariPouch(0.8)); break;
    case 'scallop': {
      const sc = mesh(G('scal', () => new THREE.CylinderGeometry(0.045, 0.048, 0.04, 20)), M.fish('scallop'), 0, 0.02); g.add(sc);
      const s2 = sc.clone(); s2.position.set(0.07, 0.02, 0.02); s2.scale.setScalar(0.85); g.add(s2); break;
    }
    case 'mango': {
      const geo = G('mango', () => new RoundedBoxGeometry(0.16, 0.035, 0.05, 2, 0.012));
      for (let i = 0; i < 3; i++) { const m = mesh(geo, mat('#FFB12E', { roughness: 0.35 }), 0, 0.018 + i * 0.002, -0.05 + i * 0.05); m.rotation.y = (i - 1) * 0.12; g.add(m); }
      break;
    }
    case 'tamago': g.add(mesh(rbox(0.16, 0.06, 0.08, 0.012), M.fish('tamago'), 0, 0.03)); break;
    case 'cheese': g.add(mesh(rbox(0.13, 0.05, 0.08, 0.02), mat('#FFFDF6', { roughness: 0.4 }), 0, 0.025)); break;
    case 'crab': {
      const c = mesh(G('crab', () => new THREE.CylinderGeometry(0.025, 0.025, 0.18, 14)), M.fish('crab'), 0, 0.03); c.rotation.z = Math.PI / 2; g.add(c);
      const c2 = c.clone(); c2.position.z = 0.05; g.add(c2); break;
    }
    case 'cucumber': {
      const c = mesh(G('cuc', () => new THREE.CylinderGeometry(0.024, 0.024, 0.18, 6)), mat('#4E9E3A', { roughness: 0.45 }), 0, 0.025); c.rotation.z = Math.PI / 2; g.add(c);
      const c2 = c.clone(); c2.position.z = 0.05; g.add(c2); break;
    }
    case 'avocado': {
      const geo = G('avo', () => new THREE.CylinderGeometry(0.055, 0.055, 0.16, 16, 1, false, 0, Math.PI));
      const a = mesh(geo, mat('#C3DE6A', { roughness: 0.5 }), 0, 0.005); a.rotation.z = Math.PI / 2; a.rotation.y = 0; g.add(a);
      const skin = mesh(G('avos', () => new THREE.CylinderGeometry(0.058, 0.058, 0.158, 16, 1, true, 0, Math.PI)), mat('#2F5A1E', { roughness: 0.6, side: THREE.DoubleSide }), 0, 0.005);
      skin.rotation.z = Math.PI / 2; g.add(skin); break;
    }
    case 'shrimp': {
      const geo = G('ebi', () => new THREE.TorusGeometry(0.055, 0.024, 10, 20, Math.PI * 1.3));
      const s = mesh(geo, M.fish('shrimp'), 0, 0.03); s.rotation.x = -Math.PI / 2; g.add(s);
      const tail = mesh(G('tail', () => new THREE.ConeGeometry(0.03, 0.05, 4)), mat('#FF5A3C', { roughness: 0.4 }), 0.055, 0.03, 0.02); tail.rotation.z = -1.2; g.add(tail);
      break;
    }
    case 'ikura': {
      const geo = G('ikr', () => new THREE.SphereGeometry(0.018, 10, 8));
      const m = mat('#FF6A1A', { roughness: 0.15, transparent: true, opacity: 0.92, emissive: '#5A1800' });
      for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.012 * Math.sqrt(i) * 2.2; g.add(mesh(geo, m, Math.cos(a) * r, 0.018 + (i % 3) * 0.008, Math.sin(a) * r)); }
      break;
    }
    default: g.add(mesh(rbox(0.1, 0.05, 0.1), mat(INGREDIENTS[id]?.color || '#ccc'))); break;
  }
  return g;
}

// a golden fried-tofu pouch (inari): rounded and a little wrinkled
function inariPouch(s = 1) {
  const geo = G('inari', () => {
    const g = new THREE.SphereGeometry(0.08, 20, 14); g.scale(1.25, 0.62, 0.8);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setY(i, y + Math.sin(x * 70) * Math.sin(z * 60) * 0.004 + (y > 0 ? -x * x * 1.2 : 0)); }
    g.computeVertexNormals(); return g;
  });
  const m = mesh(geo, mat('#D9963E', { roughness: 0.55 }), 0, 0.05 * s); m.scale.setScalar(s); return m;
}

// ---------- plates ----------
function plate(kind = 'geta') {
  const g = new THREE.Group();
  if (kind === 'geta') {
    g.add(mesh(rbox(0.46, 0.035, 0.26, 0.012), mat('#ffffff', { map: woodTex('#D9A86C', 'geta'), roughness: 0.7 }), 0, 0.0175));
    for (const x of [-0.16, 0.16]) g.add(mesh(rbox(0.05, 0.03, 0.24, 0.01), mat('#B98552'), x, -0.012));
  } else if (kind === 'round') {
    const p = mesh(G('plate', () => new THREE.CylinderGeometry(0.2, 0.16, 0.035, 32)), mat('#F4F1E8', { roughness: 0.25 }), 0, 0.0175); g.add(p);
    const rim = mesh(G('rim', () => new THREE.TorusGeometry(0.19, 0.012, 8, 40)), mat('#3A7CA5', { roughness: 0.25 }), 0, 0.035); rim.rotation.x = Math.PI / 2; g.add(rim);
  } else if (kind === 'slate') {
    g.add(mesh(rbox(0.46, 0.025, 0.28, 0.01), mat('#3B3F45', { roughness: 0.85 }), 0, 0.0125));
  }
  return g;
}

function nigiri(top, band = false) {
  const g = new THREE.Group();
  const r = riceBlock(0.17, 0.065, 0.085); r.position.y = 0.035; g.add(r);
  const t = topping(top, 0.2, 0.095); t.position.y = 0.08; g.add(t);
  if (band) { const b = noriBand(0.03, 0.058); b.position.y = 0.06; g.add(b); }
  return g;
}

function makiPiece(recipeId, ura) {
  const g = new THREE.Group();
  const r = 0.055, h = 0.07;
  const side = ura ? mat('#ffffff', { map: riceTex(), roughness: 0.85 }) : M.nori();
  const cap = mat('#ffffff', { map: crossTex(recipeId), roughness: 0.6 });
  const m = mesh(G('maki' + r, () => new THREE.CylinderGeometry(r, r, h, 28)), [side, cap, cap]);
  m.position.y = h / 2; g.add(m);
  if (ura && recipeId !== 'dragon') { // sesame sprinkles
    const sg = G('ses', () => new THREE.SphereGeometry(0.006, 5, 4));
    for (let i = 0; i < 14; i++) { const a = i * 2.3, y = 0.01 + ((i * 37) % 10) / 10 * (h - 0.02); const s = mesh(sg, M.sesame(), Math.cos(a) * r, y, Math.sin(a) * r); s.scale.set(1.4, 0.8, 1); g.add(s); }
  }
  return g;
}

// ---------- dishes ----------
export function dish(recipeId) {
  const R = RECIPES[recipeId];
  const g = new THREE.Group(); g.name = 'dish:' + recipeId;
  if (recipeId === 'tea') {
    const cup = mesh(G('cup', () => new THREE.CylinderGeometry(0.075, 0.06, 0.12, 24)), mat('#5E8F6A', { roughness: 0.35 }), 0, 0.06); g.add(cup);
    const liq = mesh(G('liq', () => new THREE.CylinderGeometry(0.066, 0.066, 0.01, 24)), mat('#B9D46A', { roughness: 0.1 }), 0, 0.112); g.add(liq);
    const band = mesh(G('cupb', () => new THREE.CylinderGeometry(0.0765, 0.0765, 0.02, 24, 1, true)), mat('#E8DCC2', { roughness: 0.35 }), 0, 0.085); g.add(band);
    return g;
  }
  if (recipeId === 'miso') {
    const bowl = mesh(G('bowl', () => new THREE.SphereGeometry(0.11, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), mat('#9C2B2B', { roughness: 0.3, side: THREE.DoubleSide }), 0, 0.11);
    g.add(bowl);
    const soup = mesh(G('soup', () => new THREE.CircleGeometry(0.1, 24)), mat('#C98A3E', { roughness: 0.2 }), 0, 0.095); soup.rotation.x = -Math.PI / 2; g.add(soup);
    for (let i = 0; i < 4; i++) g.add(mesh(rbox(0.025, 0.02, 0.025, 0.005), mat('#FFF8EA'), Math.cos(i * 1.7) * 0.05, 0.1, Math.sin(i * 1.7) * 0.05));
    for (let i = 0; i < 6; i++) { const o = mesh(G('onion', () => new THREE.TorusGeometry(0.008, 0.003, 4, 8)), mat('#5DB34A'), Math.cos(i * 2.6) * 0.06, 0.1, Math.sin(i * 2.6) * 0.04); o.rotation.x = Math.PI / 2; g.add(o); }
    return g;
  }
  const kind = R.kind;
  if (recipeId === 'sashimi') {
    g.add(plate('slate'));
    const leaf = mesh(G('leaf', () => new THREE.PlaneGeometry(0.14, 0.14)), mat('#ffffff', { map: shisoTex(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }), -0.11, 0.03, 0);
    leaf.rotation.x = -Math.PI / 2; leaf.rotation.z = 0.6; g.add(leaf);
    const daikon = mesh(G('dai', () => new THREE.SphereGeometry(0.05, 12, 8)), mat('#FFFFFF', { roughness: 0.9 }), 0.16, 0.035, 0.06); daikon.scale.y = 0.6; g.add(daikon);
    ['salmon', 'tuna'].forEach((t, j) => {
      for (let i = 0; i < 3; i++) {
        const s = mesh(rbox(0.13, 0.035, 0.07, 0.012), M.fish(t), -0.08 + i * 0.05 + j * 0.06, 0.05 + i * 0.008, -0.06 + j * 0.11);
        s.rotation.z = -0.35; s.rotation.y = 0.2; g.add(s);
      }
    });
    const w = mesh(G('wasabi', () => new THREE.SphereGeometry(0.022, 10, 8)), mat('#9ACD32', { roughness: 0.7 }), 0.17, 0.04, -0.07); w.scale.y = 0.7; g.add(w);
    return g;
  }
  if (recipeId === 'onigiri') {
    g.add(plate('round'));
    const tri = G('oni', () => {
      const s = new THREE.Shape(); const r = 0.03;
      s.moveTo(0, 0.13); s.quadraticCurveTo(r, 0.13, 0.1, -0.02); s.quadraticCurveTo(0.12, -0.06, 0.06, -0.06); s.lineTo(-0.06, -0.06);
      s.quadraticCurveTo(-0.12, -0.06, -0.1, -0.02); s.quadraticCurveTo(-r, 0.13, 0, 0.13);
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.022, bevelSegments: 4, curveSegments: 10 });
      geo.translate(0, 0, -0.03); return geo;
    });
    const o = mesh(tri, M.rice(), 0, 0.1, 0); g.add(o);
    const band = mesh(rbox(0.1, 0.07, 0.115, 0.01), M.nori(), 0, 0.07, 0); g.add(band);
    return g;
  }
  if (recipeId === 'temaki') {
    g.add(plate('round'));
    const cone = mesh(G('temaki', () => new THREE.ConeGeometry(0.085, 0.26, 24, 1, true)), mat('#ffffff', { map: noriTex(), side: THREE.DoubleSide, roughness: 0.7 }), 0, 0.12, 0);
    cone.rotation.z = Math.PI * 0.62; cone.rotation.y = 0.3; g.add(cone);
    const top = new THREE.Group(); top.position.set(-0.1, 0.17, 0.03); g.add(top);
    const rice = mesh(G('trice', () => new THREE.SphereGeometry(0.075, 16, 10)), M.rice()); rice.scale.set(1, 0.8, 1); top.add(rice);
    const s = topping('salmon', 0.12, 0.06); s.position.set(0.0, 0.05, -0.02); s.rotation.z = 0.9; top.add(s);
    const av = piece('avocado'); av.scale.setScalar(0.7); av.position.set(0.02, 0.04, 0.035); av.rotation.z = 0.8; top.add(av);
    return g;
  }
  if (recipeId === 'gunkan') {
    g.add(plate('geta'));
    for (const x of [-0.09, 0.09]) {
      const p = new THREE.Group(); p.position.x = x; g.add(p);
      const wall = mesh(G('gunw', () => new THREE.CylinderGeometry(0.06, 0.06, 0.08, 24, 1, true)), mat('#ffffff', { map: noriTex(), side: THREE.DoubleSide, roughness: 0.7 }), 0, 0.075);
      wall.scale.set(1.25, 1, 0.9); p.add(wall);
      const r = riceBlock(0.13, 0.05, 0.09); r.position.y = 0.06; p.add(r);
      const ik = piece('ikura'); ik.position.y = 0.085; ik.scale.setScalar(1.3); p.add(ik);
    }
    return g;
  }
  if (recipeId === 'inari') {
    g.add(plate('round'));
    for (const [x, z, r] of [[-0.075, 0.02, 0.2], [0.075, -0.02, -0.2]]) {
      const p = inariPouch(1); p.position.set(x, 0.07, z); p.rotation.y = r + Math.PI / 2; g.add(p);
      const rice = mesh(G('inr', () => new THREE.SphereGeometry(0.05, 14, 8)), M.rice(), x, 0.1, z); rice.scale.set(1.2, 0.35, 0.8); rice.rotation.y = r + Math.PI / 2; g.add(rice);
    }
    for (let i = 0; i < 5; i++) g.add(mesh(G('ses2', () => new THREE.SphereGeometry(0.006, 5, 4)), mat('#F4EBD8'), -0.1 + i * 0.05, 0.12, (i % 2 ? 1 : -1) * 0.012));
    return g;
  }
  if (recipeId === 'hotate') {
    g.add(plate('geta'));
    for (const x of [-0.1, 0.1]) {
      const n = new THREE.Group(); n.position.x = x; n.rotation.y = Math.PI / 2; n.scale.setScalar(0.95); g.add(n);
      const r = riceBlock(0.17, 0.065, 0.085); r.position.y = 0.035; n.add(r);
      const sc = mesh(G('hot', () => new THREE.CylinderGeometry(0.05, 0.055, 0.045, 22)), M.fish('scallop'), 0, 0.09); sc.scale.set(1.45, 1, 1); n.add(sc);
      const dot = mesh(G('yuzu', () => new THREE.SphereGeometry(0.01, 8, 6)), mat('#F2C14E', { roughness: 0.3 }), 0.02, 0.115, 0); n.add(dot);
    }
    return g;
  }
  if (recipeId === 'rainbow') {
    g.add(plate('slate'));
    const cols = [M.fish('salmon'), M.fish('tuna'), mat('#B5D65A', { roughness: 0.4 }), M.fish('salmon'), M.fish('tuna'), mat('#B5D65A', { roughness: 0.4 })];
    for (let i = 0; i < 6; i++) {
      const p = makiPiece(recipeId, true); p.position.set(-0.13 + (i % 3) * 0.13, 0.03, -0.055 + Math.floor(i / 3) * 0.11); g.add(p);
      const top = mesh(rbox(0.12, 0.018, 0.07, 0.008), cols[i], p.position.x, 0.108, p.position.z); top.rotation.y = 0.5; g.add(top);
    }
    return g;
  }
  if (kind === 'form') {
    g.add(plate('geta'));
    const map = { nigiri_salmon: ['salmon'], nigiri_tuna: ['tuna'], nigiri_tamago: ['tamago', true], nigiri_ebi: ['shrimp'], unagi: ['eel', true], tako: ['octopus', true] };
    const [top, band] = map[recipeId] || ['salmon'];
    for (const x of [-0.1, 0.1]) {
      const n = recipeId === 'nigiri_tamago' ? (() => {
        const q = new THREE.Group(); const r = riceBlock(0.17, 0.06, 0.085); r.position.y = 0.032; q.add(r);
        q.add(mesh(rbox(0.19, 0.045, 0.095, 0.012), M.fish('tamago'), 0, 0.085)); const b = noriBand(0.03, 0.06); b.position.y = 0.068; q.add(b); return q;
      })() : recipeId === 'nigiri_ebi' ? (() => {
        const q = nigiri('shrimp'); const tail = mesh(G('tail2', () => new THREE.ConeGeometry(0.035, 0.06, 4)), mat('#FF5A3C', { roughness: 0.4 }), 0.115, 0.08, 0); tail.rotation.z = -1.4; q.add(tail); return q;
      })() : nigiri(top, band);
      n.position.x = x; n.rotation.y = Math.PI / 2; n.scale.setScalar(0.95); g.add(n);
    }
    return g;
  }
  // rolls: six pieces in two rows of three on a long plate
  g.add(plate(R.ura ? 'slate' : 'geta'));
  for (let i = 0; i < 6; i++) {
    const p = makiPiece(recipeId, R.ura);
    p.position.set(-0.13 + (i % 3) * 0.13, 0.03, -0.055 + Math.floor(i / 3) * 0.11);
    g.add(p);
    if (recipeId === 'dragon') {
      const av = mesh(G('avoslice', () => new THREE.CylinderGeometry(0.058, 0.058, 0.012, 20, 1, false, 0, Math.PI)), mat('#B5D65A', { roughness: 0.4 }), p.position.x, 0.105, p.position.z);
      av.rotation.y = i; g.add(av);
    }
    if (recipeId === 'spicy_tuna' || recipeId === 'mango_roll') {
      const d = mesh(G('spicy', () => new THREE.SphereGeometry(0.03, 12, 8)), mat(recipeId === 'spicy_tuna' ? '#F26B3A' : '#FFB12E', { roughness: 0.3 }), p.position.x, 0.1, p.position.z); d.scale.y = 0.4; g.add(d);
    }
    if (recipeId === 'philly' || recipeId === 'dragon' || recipeId === 'ebi_roll') {
      const d = mesh(G('drizzle', () => new THREE.TorusGeometry(0.03, 0.006, 6, 16)), mat(recipeId === 'philly' ? '#FFFDF6' : '#4A2410', { roughness: 0.2 }), p.position.x, recipeId === 'dragon' ? 0.113 : 0.102, p.position.z);
      d.rotation.x = Math.PI / 2; g.add(d);
    }
  }
  return g;
}

// The roll before slicing: a long log on the mat.
export function rollLog(recipeId) {
  const R = RECIPES[recipeId];
  const g = new THREE.Group();
  const side = R.ura ? mat('#ffffff', { map: riceTex(), roughness: 0.85 }) : M.nori();
  const cap = mat('#ffffff', { map: crossTex(recipeId), roughness: 0.6 });
  const log = mesh(G('log', () => new THREE.CylinderGeometry(0.06, 0.06, 0.5, 28)), [side, cap, cap]);
  log.rotation.z = Math.PI / 2; log.position.y = 0.06; g.add(log);
  return g;
}
// Board version of a sashimi block before slicing
export function fishBlock() {
  const g = new THREE.Group();
  g.add(mesh(rbox(0.22, 0.06, 0.1, 0.015), M.fish('salmon'), -0.06, 0.03, 0));
  g.add(mesh(rbox(0.22, 0.06, 0.1, 0.015), M.fish('tuna'), 0.06, 0.03, 0.03));
  return g;
}
