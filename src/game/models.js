// Procedural sea-creature models. Every species is one merged geometry with vertex colours plus two
// attributes: aBody (0 at the head → 1 at the tail, drives the swimming wave) and aGlow (bioluminescent
// parts). One shared material per species; per-creature phase/amplitude are set right before drawing.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const shared = { time: { value: 0 } };

let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

// ---------------------------------------------------------------- geometry helpers
const C = new THREE.Color();
function part(geo, color, glow = 0, opts = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3), gl = new Float32Array(n), body = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = g.attributes.position.getX(i), y = g.attributes.position.getY(i);
    C.set(typeof color === 'function' ? color(x, y) : color);
    col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b;
    gl[i] = typeof glow === 'function' ? glow(x, y) : glow;
    body[i] = opts.body !== undefined ? opts.body : NaN;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1));
  g.setAttribute('aBody', new THREE.BufferAttribute(body, 1));
  return g;
}
const sph = (r, sx, sy, sz, x = 0, y = 0, z = 0, seg = 14) => new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.6 | 0)).scale(sx, sy, sz).translate(x, y, z);
const cone = (r, h, seg, rz, x, y, z) => { const g = new THREE.ConeGeometry(r, h, seg); g.rotateZ(rz); g.translate(x, y, z); return g; };
function fin(points, z = 0) {
  const s = new THREE.Shape(); s.moveTo(points[0][0], points[0][1]); for (const p of points.slice(1)) s.lineTo(p[0], p[1]); s.closePath();
  const g = new THREE.ShapeGeometry(s); g.translate(0, 0, z); return g;
}
function eyes(x, y, z, r, list, glow = 0) {
  for (const s of [-1, 1]) {
    list.push(part(sph(r, 1, 1, 0.7, x, y, s * z, 10), 0xf6fbff, glow));
    list.push(part(sph(r * 0.55, 1, 1, 0.6, x + r * 0.15, y, s * (z + r * 0.45), 8), 0x05070c, 0));
  }
}
// Fill aBody from x: head (maxX) = 0 → tail (minX) = 1.
function finish(list, wiggleFrom = 0.25) {
  const g = mergeGeometries(list);
  g.computeBoundingBox();
  const b = g.boundingBox, len = b.max.x - b.min.x || 1;
  const p = g.attributes.position, a = g.attributes.aBody;
  for (let i = 0; i < p.count; i++) if (Number.isNaN(a.getX(i))) a.setX(i, Math.max(0, ((b.max.x - p.getX(i)) / len - wiggleFrom) / (1 - wiggleFrom)));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// ---------------------------------------------------------------- shapes (unit size ≈ radius 1, head toward +x)
export function buildShape(shape, sp) {
  const L = [], col = sp.color, belly = sp.belly || new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.55).getHex(), glow = sp.glow ? 1 : 0;
  const shade = (x, y) => (y < -0.05 ? belly : col);
  switch (shape) {
    case 'orb':
      L.push(part(new THREE.IcosahedronGeometry(0.8, 1), col, 1));
      L.push(part(new THREE.IcosahedronGeometry(1.0, 1), 0xffffff, 0.6, { body: 0 }));
      break;
    case 'fish': case 'hatchet': {
      const tall = shape === 'hatchet' ? 1.6 : 1;
      L.push(part(sph(1, 1.15, 0.62 * tall, 0.42), sp.stripe ? (x, y) => (Math.abs(Math.sin(x * 4.2)) > 0.86 ? sp.stripe : shade(x, y)) : shade, shape === 'hatchet' && glow ? (x, y) => (y < -0.4 ? 1 : 0) : 0));
      L.push(part(fin([[-0.9, 0], [-1.85, 0.6 * tall], [-1.6, 0], [-1.85, -0.6 * tall]]), col));
      L.push(part(fin([[-0.2, 0.5 * tall], [0.3, 0.55 * tall], [-0.1, 0.95 * tall], [-0.55, 0.75 * tall]]), col));
      L.push(part(fin([[0.2, -0.25], [-0.25, -0.65], [-0.05, -0.2]], 0.3), col));
      eyes(0.7, 0.18, 0.28, 0.17, L, sp.glow && shape === 'fish' ? 0.4 : 0);
      if (glow && shape === 'fish') for (let i = 0; i < 5; i++) L.push(part(sph(0.07, 1, 1, 1, 0.4 - i * 0.28, -0.28, 0.38, 6), sp.glow, 1));
      break;
    }
    case 'long': {
      L.push(part(sph(1, 1.9, 0.34, 0.3), shade, 0));
      L.push(part(fin([[-1.7, 0], [-2.4, 0.45], [-2.2, 0], [-2.4, -0.45]]), col));
      L.push(part(fin([[-0.4, 0.3], [0.2, 0.32], [-0.2, 0.6]]), col));
      L.push(part(cone(0.16, 0.5, 6, -Math.PI / 2, 2.0, -0.05, 0), col));
      eyes(1.35, 0.12, 0.22, 0.12, L, glow ? 0.6 : 0);
      if (glow) { for (let i = 0; i < 8; i++) L.push(part(sph(0.06, 1, 1, 1, 1.2 - i * 0.32, -0.18, 0.28, 6), sp.glow, 1)); L.push(part(sph(0.13, 1, 1, 1, 1.5, -0.55, 0, 8), sp.glow, 1)); L.push(part(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 4).translate(1.5, -0.35, 0), col, 0)); }
      break;
    }
    case 'shark': case 'sword': {
      L.push(part(sph(1, 1.6, 0.58, 0.48), shade, 0));
      L.push(part(fin([[-1.3, 0.05], [-2.3, 0.95], [-1.9, 0.0], [-2.2, -0.6]]), col));
      L.push(part(fin([[-0.1, 0.5], [0.35, 0.5], [-0.35, 1.25]]), col));
      L.push(part(fin([[0.3, -0.35], [-0.5, -0.95], [-0.1, -0.3]], 0.4), col));
      L.push(part(fin([[0.3, -0.35], [-0.5, -0.95], [-0.1, -0.3]], -0.4), col));
      if (shape === 'sword') L.push(part(cone(0.1, 2.2, 6, -Math.PI / 2, 2.6, 0.05, 0), 0xdde8f0, sp.glow ? 0.3 : 0));
      eyes(1.05, 0.15, 0.36, 0.13, L, glow ? 0.5 : 0);
      for (let i = 0; i < 4; i++) L.push(part(new THREE.BoxGeometry(0.02, 0.25, 0.05).translate(0.55 - i * 0.12, 0.0, 0.45), 0x1a2430, 0));
      break;
    }
    case 'shrimp': {
      for (let i = 0; i < 6; i++) { const a = i * 0.28; L.push(part(sph(0.42 - i * 0.04, 1, 1, 0.8, 0.6 - Math.sin(a) * 1.0 - i * 0.12, -Math.cos(a) * 0.25 + 0.25 - i * 0.05, 0, 10), col, glow && i % 2 ? 0.8 : 0)); }
      L.push(part(fin([[-1.0, -0.4], [-1.5, -0.1], [-1.4, -0.75]]), col));
      for (const s of [-1, 1]) L.push(part(new THREE.CylinderGeometry(0.015, 0.01, 1.6, 4).rotateZ(-1.1).translate(1.2, 0.35, s * 0.12), col, 0, { body: 0.1 }));
      for (let i = 0; i < 4; i++) L.push(part(new THREE.CylinderGeometry(0.02, 0.01, 0.45, 4).translate(0.4 - i * 0.2, -0.45, 0.1), col, 0));
      eyes(0.85, 0.25, 0.18, 0.1, L, glow ? 0.8 : 0);
      break;
    }
    case 'puffer': {
      L.push(part(sph(1, 1, 0.92, 0.9), shade, 0));
      for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, b = ((i * 7) % 26) / 26 * Math.PI - Math.PI / 2; const d = new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)); const g = new THREE.ConeGeometry(0.07, 0.35, 4); g.lookAt(d); g.rotateX(Math.PI / 2); g.translate(d.x * 0.95, d.y * 0.88, d.z * 0.85); L.push(part(g, 0xe8d8a0, 0)); }
      L.push(part(fin([[-0.8, 0], [-1.3, 0.35], [-1.25, -0.35]]), col));
      eyes(0.65, 0.3, 0.5, 0.18, L);
      break;
    }
    case 'seahorse': {
      for (let i = 0; i < 9; i++) { const a = i * 0.42; L.push(part(sph(0.34 - i * 0.025, 1, 1, 0.8, Math.sin(a) * 0.35 * (i / 9), 0.9 - i * 0.24, 0, 10), col, 0)); }
      L.push(part(sph(0.28, 1.2, 0.8, 0.7, 0.35, 1.05, 0, 10), col, 0));
      L.push(part(new THREE.CylinderGeometry(0.07, 0.09, 0.5, 6).rotateZ(-1.3).translate(0.75, 1.0, 0), col, 0));
      L.push(part(fin([[-0.25, 0.3], [-0.6, 0.55], [-0.6, 0.05]]), 0xffe08a, 0));
      eyes(0.45, 1.15, 0.2, 0.08, L);
      break;
    }
    case 'ray': {
      const g = sph(1, 0.9, 0.12, 1.5); L.push(part(g, sp.spots ? (x, y) => (Math.sin(x * 9) * Math.sin(y * 31) > 0.85 ? sp.spots : col) : col, 0));
      L.push(part(new THREE.CylinderGeometry(0.03, 0.01, 2.0, 4).rotateZ(Math.PI / 2).translate(-1.6, 0, 0), col, 0));
      eyes(0.6, 0.12, 0.25, 0.1, L);
      break;
    }
    case 'jelly': {
      const bell = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
      L.push(part(bell, col, 0.75, { body: 0 }));
      L.push(part(new THREE.SphereGeometry(0.62, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, -0.12, 0), sp.glow || col, 1, { body: 0 }));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, len = 1.6 + (i % 3) * 0.6;
        const t = new THREE.CylinderGeometry(0.03, 0.012, len, 4).translate(Math.cos(a) * 0.55, -0.2 - len / 2, Math.sin(a) * 0.55);
        L.push(part(t, sp.glow || col, 0.9));
      }
      const g = mergeGeometries(L);
      // jelly wave runs down the tentacles (aBody by depth below the bell)
      const p = g.attributes.position, ab = g.attributes.aBody;
      for (let i = 0; i < p.count; i++) if (Number.isNaN(ab.getX(i))) ab.setX(i, Math.min(1, Math.max(0, -p.getY(i) / 2.6)));
      g.computeVertexNormals(); g.computeBoundingSphere();
      g.userData.jelly = true;
      return g;
    }
    case 'angler': {
      L.push(part(sph(1, 1.0, 0.85, 0.75), col, 0));
      L.push(part(sph(0.55, 1.2, 0.55, 0.85, 0.65, -0.35, 0), 0x0a0608, 0));
      for (let i = 0; i < 9; i++) { const x = 0.3 + i * 0.12; L.push(part(cone(0.04, 0.24, 4, Math.PI, x, -0.12, 0.4), 0xf0f0e0, 0)); L.push(part(cone(0.04, 0.24, 4, 0, x, -0.6, 0.4), 0xf0f0e0, 0)); }
      L.push(part(fin([[-0.8, 0], [-1.5, 0.55], [-1.35, 0], [-1.5, -0.5]]), col));
      const stalk = new THREE.CylinderGeometry(0.03, 0.04, 1.3, 5).rotateZ(-0.7).translate(0.75, 1.05, 0);
      L.push(part(stalk, col, 0, { body: 0 }));
      L.push(part(sph(0.17, 1, 1, 1, 1.25, 1.5, 0, 10), sp.glow || 0xffe46a, 1, { body: 0 }));
      eyes(0.55, 0.42, 0.5, 0.11, L, 0.2);
      break;
    }
    case 'gulper': {
      L.push(part(sph(1, 1.0, 0.75, 0.6), col, 0));
      L.push(part(sph(0.85, 1.1, 0.4, 0.55, 0.45, -0.45, 0), 0x08040a, 0));
      for (let i = 0; i < 10; i++) L.push(part(sph(0.22 - i * 0.017, 1, 1, 1, -0.9 - i * 0.38, 0.05, 0, 8), col, 0));
      L.push(part(sph(0.12, 1, 1, 1, -4.8, 0.05, 0, 8), sp.glow || 0xff6ad0, 1));
      eyes(0.8, 0.35, 0.35, 0.07, L);
      break;
    }
    case 'squid': {
      L.push(part(sph(1, 1.3, 0.62, 0.62, 0.9, 0, 0), shade, glow ? (x) => (Math.sin(x * 11) > 0.8 ? 0.8 : 0) : 0));
      L.push(part(fin([[1.9, 0], [2.4, 0.55], [2.6, 0], [2.4, -0.55]]), col));
      L.push(part(sph(0.5, 1, 1, 1, -0.4, 0, 0), col, 0));
      for (let i = 0; i < 8; i++) { const off = (i - 3.5) * 0.09, len = i === 3 || i === 4 ? 3.2 : 2.0; L.push(part(new THREE.CylinderGeometry(0.07, 0.02, len, 5).rotateZ(Math.PI / 2).translate(-0.7 - len / 2, off, (i % 2 ? 1 : -1) * 0.12), col, 0)); }
      eyes(-0.2, 0.15, 0.42, 0.2, L, glow ? 0.6 : 0.15);
      const g = finish(L, 0);
      // squids swim mantle-first: wave only along the arms (x < -0.6)
      const p = g.attributes.position, ab = g.attributes.aBody;
      for (let i = 0; i < p.count; i++) ab.setX(i, Math.max(0, Math.min(1, (-0.6 - p.getX(i)) / 3)));
      return g;
    }
    case 'isopod': {
      for (let i = 0; i < 7; i++) L.push(part(sph(0.95 - Math.abs(i - 3) * 0.1, 0.3, 0.55, 0.8, 1.0 - i * 0.32, 0.1, 0, 12), (i % 2 ? col : new THREE.Color(col).multiplyScalar(0.8).getHex()), 0, { body: 0 }));
      for (let i = 0; i < 7; i++) L.push(part(new THREE.CylinderGeometry(0.04, 0.03, 0.45, 4).translate(1.0 - i * 0.32, -0.55, 0.45), col, 0, { body: 0 }));
      for (const s of [-1, 1]) L.push(part(new THREE.CylinderGeometry(0.02, 0.015, 1.0, 4).rotateZ(-0.9).translate(1.55, 0.2, s * 0.2), col, 0, { body: 0 }));
      eyes(1.25, 0.25, 0.3, 0.1, L);
      break;
    }
    case 'eel': {
      for (let i = 0; i < 14; i++) L.push(part(sph(0.42 - i * 0.022, 1.25, 1, 0.85, 1.2 - i * 0.42, 0, 0, 10), shade, glow ? (x, y) => (y > 0.25 ? 0.6 : 0) : 0));
      L.push(part(fin([[0.8, 0.3], [-4.5, 0.25], [-4.8, 0.55], [0.2, 0.62]]), col, glow ? 0.25 : 0));
      L.push(part(fin([[-4.6, 0], [-5.7, 0.5], [-5.4, 0], [-5.7, -0.45]]), col, glow ? 0.4 : 0));
      L.push(part(sph(0.36, 1.3, 0.55, 0.8, 1.55, -0.1, 0), col, 0));
      eyes(1.55, 0.18, 0.28, 0.1, L, glow ? 0.6 : 0.2);
      return finish(L, 0.05);
    }
    default:
      L.push(part(sph(1, 1, 1, 1), col, glow));
  }
  return finish(L);
}

// ---------------------------------------------------------------- material with swim wave + glow mask
export function creatureMaterial(sp) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.45, metalness: 0.05,
    emissive: new THREE.Color(sp.glow || 0x000000), emissiveIntensity: sp.glow ? 2.2 : 0,
    transparent: sp.shape === 'jelly' || sp.shape === 'orb', opacity: sp.shape === 'jelly' ? 0.82 : sp.shape === 'orb' ? 0.9 : 1,
    depthWrite: !(sp.shape === 'jelly' || sp.shape === 'orb'),
  });
  const u = { uPhase: { value: 0 }, uAmp: { value: 0.18 }, uFreq: { value: 6 }, uFlash: { value: 0 }, uTime: shared.time };
  m.userData.u = u;
  const jelly = sp.shape === 'jelly';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBody; attribute float aGlow; varying float vGlow; uniform float uTime, uPhase, uAmp, uFreq;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGlow = aGlow;
        float w = sin(uTime * uFreq + uPhase - aBody * 3.2);
        ${jelly
          ? 'float pulse = sin(uTime * 2.6 + uPhase); transformed.xz *= 1.0 + 0.12 * pulse * (1.0 - aBody); transformed.y *= 1.0 - 0.08 * pulse * (1.0 - aBody); transformed.x += w * uAmp * aBody * 0.8; transformed.z += cos(uTime * 2.0 + uPhase + aBody * 4.0) * uAmp * aBody;'
          : 'transformed.z += w * uAmp * aBody * aBody * 1.6; transformed.y += w * uAmp * 0.35 * aBody;'}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow; uniform float uFlash;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGlow;\ntotalEmissiveRadiance += vec3(1.0, 0.92, 0.85) * uFlash;');
  };
  m.customProgramCacheKey = () => 'creature-' + (jelly ? 'j' : 'f');
  return m;
}

// Each creature gets its own material instance (same compiled program) so phase/amplitude differ.
export function creatureMesh(geo, sp) {
  const mat = creatureMaterial(sp);
  const mesh = new THREE.Mesh(geo, mat);
  const u = mat.userData.u;
  u.uPhase.value = Math.random() * 10;
  mesh.userData.u = u;
  return mesh;
}
