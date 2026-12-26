// Kiri's costumes: low-poly outfits built from simple shapes around the Cube Pet's body cube, in the same
// chunky style as the hats. Each builder adds meshes to the wear group and can register moving parts
// (capes sway, wings flap, tails wag) that Customer.update animates.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat } from './food.js';
import { bodyBand } from './soften.js';

const geos = new Map();
const G = (k, f) => { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); };
const rbox = (w, h, d, r) => G(`rb${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 2, r));
const sph = (r, ws = 14, hs = 10) => G(`sp${r}|${ws}`, () => new THREE.SphereGeometry(r, ws, hs));
const cyl = (rt, rb, h, s = 20) => G(`cy${rt}|${rb}|${h}|${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
const cone = (r, h, s = 12) => G(`co${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s));
const tor = (r, t, arc = Math.PI * 2) => G(`to${r}|${t}|${arc}`, () => new THREE.TorusGeometry(r, t, 8, 24, arc));
const oct = (r) => G(`oc${r}`, () => new THREE.OctahedronGeometry(r));

function put(parent, geo, color, x = 0, y = 0, z = 0, o) {
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color, o) : color);
  m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}

// Cube Pet body: centre x 0, z 0.24, 0.92 wide and deep, 1.02 tall, face at z 0.70, back at z -0.22
const C = { cx: 0, cz: 0.24, w: 0.92, d: 0.92, top: 1.02, front: 0.7, back: -0.22, eye: 0.6 };

// a cape hanging from the top of the back; sways
function cape(W, anim, color, trim) {
  const p = new THREE.Group(); p.position.set(C.cx, C.top - 0.08, C.back - 0.05); W.add(p);
  put(p, rbox(0.86, 0.98, 0.04, 0.02), color, 0, -0.47, -0.02);
  if (trim) put(p, rbox(0.9, 0.1, 0.06, 0.03), trim, 0, -0.95, -0.02);
  put(p, rbox(0.96, 0.08, 0.1, 0.03), color, 0, 0.02, 0.04);
  anim.push({ o: p, k: 'cape' });
  return p;
}
// a band right around the cube at height y
// (built in body space so it hugs the rounded body, then placed back inside the fitted group)
const band = (W, y, h, color, grow = 1.06, o) => {
  const y0 = Math.max(0.02, (y - h / 2) * FIT.sy), y1 = Math.min(1.25, (y + h / 2) * FIT.sy);
  const m = put(W, bodyBand(+y0.toFixed(3), +y1.toFixed(3), +Math.max(0.025, (grow - 1) * 0.65).toFixed(3)), color, C.cx, 0, C.cz, o);
  m.scale.set(1 / FIT.sx, 1 / FIT.sy, 1 / FIT.sx); m.userData.conformed = true;
  return m;
};

const BUILD = {
  pirata(W) {
    // tricorne with a skull, eye patch, gold earring, red sash
    const hat = new THREE.Group(); hat.position.set(C.cx, C.top + 0.03, C.cz); W.add(hat);
    const brim = put(hat, cyl(0.62, 0.62, 0.05, 3), '#24262B', 0, 0, 0); brim.rotation.y = Math.PI / 2;
    put(hat, rbox(0.58, 0.28, 0.5, 0.1), '#24262B', 0, 0.15, -0.02);
    put(hat, rbox(0.6, 0.05, 0.52, 0.02), '#F2C14E', 0, 0.04, -0.02);
    put(hat, sph(0.07), '#FFF9F0', 0, 0.17, 0.24);
    for (const s of [-1, 1]) put(hat, rbox(0.035, 0.035, 0.08, 0.01), '#FFF9F0', s * 0.04, 0.09, 0.25).rotation.z = s * 0.7;
    const patch = put(W, cyl(0.11, 0.11, 0.03, 16), '#1A1C20', C.cx + 0.2, C.eye, C.front + 0.02); patch.rotation.x = Math.PI / 2;
    put(W, rbox(C.w * 1.04, 0.035, C.d * 1.04, 0.015), '#1A1C20', C.cx, C.eye + 0.1, C.cz).rotation.z = -0.25;
    put(W, tor(0.05, 0.012), '#F2C14E', C.cx - C.w / 2 - 0.02, C.eye - 0.18, C.cz + 0.1).rotation.y = Math.PI / 2;
    band(W, 0.12, 0.16, '#E8455B', 1.05);
    put(W, rbox(0.14, 0.2, 0.06, 0.03), '#E8455B', C.cx + 0.3, 0.02, C.front + 0.02).rotation.z = 0.3;
  },
  astronauta(W, anim) {
    band(W, 0.2, 0.42, '#F4F4F2', 1.08);
    put(W, rbox(0.34, 0.2, 0.05, 0.03), '#D9DEE2', C.cx, 0.24, C.front + 0.05);
    ['#E8455B', '#F2C14E', '#5FA33A'].forEach((c, i) => put(W, sph(0.03, 8, 6), c, C.cx - 0.09 + i * 0.09, 0.26, C.front + 0.08));
    put(W, tor(0.56, 0.06), '#F4F4F2', C.cx, 0.43, C.cz).rotation.x = Math.PI / 2;
    put(W, sph(0.78, 24, 16), new THREE.MeshStandardMaterial({ color: '#CFEFFF', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false }), C.cx, 0.66, C.cz).castShadow = false;
    put(W, rbox(0.6, 0.62, 0.24, 0.06), '#E4E7EA', C.cx, 0.42, C.back - 0.16);
    put(W, cyl(0.012, 0.012, 0.4, 6), '#9AA3AA', C.cx + 0.22, 0.92, C.back - 0.16);
    const tip = put(W, sph(0.04, 8, 6), '#E8455B', C.cx + 0.22, 1.13, C.back - 0.16, { emissive: '#E8455B', emissiveIntensity: 0.6 });
    anim.push({ o: tip, k: 'blink' });
  },
  samurai(W) {
    put(W, rbox(C.w * 1.1, 0.22, C.d * 1.1, 0.08), '#2B3A55', C.cx, C.top + 0.02, C.cz);
    put(W, rbox(C.w * 1.18, 0.16, C.d * 1.18, 0.05), '#B8323F', C.cx, C.top - 0.14, C.cz);
    put(W, rbox(C.w * 1.12, 0.05, C.d * 1.12, 0.02), '#F2C14E', C.cx, C.top - 0.06, C.cz);
    for (const s of [-1, 1]) { const h = put(W, cone(0.06, 0.42, 6), '#F2C14E', C.cx + s * 0.16, C.top + 0.28, C.front - 0.02, { metalness: 0.4, roughness: 0.35 }); h.rotation.z = -s * 0.5; }
    put(W, sph(0.07, 10, 8), '#F2C14E', C.cx, C.top + 0.08, C.front + 0.02, { metalness: 0.4, roughness: 0.35 });
    for (const s of [-1, 1]) { const sh = put(W, rbox(0.12, 0.3, 0.5, 0.04), '#B8323F', C.cx + s * (C.w / 2 + 0.06), 0.3, C.cz); sh.rotation.z = s * 0.15; put(W, rbox(0.13, 0.04, 0.52, 0.015), '#2B3A55', C.cx + s * (C.w / 2 + 0.07), 0.3, C.cz).rotation.z = s * 0.15; }
    band(W, 0.1, 0.14, '#2B3A55', 1.06);
  },
  ninja(W, anim) {
    band(W, C.top - 0.13, 0.3, '#24262B', 1.06);
    band(W, 0.22, 0.46, '#24262B', 1.06);
    band(W, C.top - 0.27, 0.07, '#E8455B', 1.08);
    const tails = new THREE.Group(); tails.position.set(C.cx + 0.12, C.top - 0.27, C.back - 0.04); W.add(tails);
    for (const s of [-1, 1]) { const t = put(tails, rbox(0.07, 0.03, 0.32, 0.012), '#E8455B', s * 0.05, -0.04, -0.15); t.rotation.set(-0.5, s * 0.3, 0); }
    anim.push({ o: tails, k: 'wag', amp: 0.35, speed: 5 });
    put(W, oct(0.08), '#9AA3AA', C.cx - 0.36, 0.25, C.front + 0.04, { metalness: 0.7, roughness: 0.3 }).scale.set(1, 1, 0.3);
  },
  mago(W, anim) {
    put(W, cyl(0.62, 0.62, 0.05, 28), '#3B4FA8', C.cx, C.top + 0.02, C.cz);
    const c = put(W, cone(0.42, 0.95, 18), '#3B4FA8', C.cx, C.top + 0.5, C.cz - 0.04); c.rotation.x = -0.12;
    put(W, cyl(0.43, 0.45, 0.08, 18), '#F2C14E', C.cx, C.top + 0.08, C.cz);
    [[0.2, 0.28, 0.2], [-0.15, 0.45, 0.16], [0.06, 0.7, 0.1]].forEach(([x, y, z]) => put(W, oct(0.06), '#F2C14E', C.cx + x, C.top + y, C.cz + z, { emissive: '#F2C14E', emissiveIntensity: 0.4 }));
    cape(W, anim, '#6B4FB8', '#F2C14E');
  },
  heroe(W, anim) {
    band(W, C.eye + 0.02, 0.15, '#24262B', 1.05);
    band(W, 0.2, 0.42, '#3A6FD8', 1.06);
    band(W, 0.06, 0.08, '#F2C14E', 1.08);
    const em = new THREE.Group(); em.position.set(C.cx, 0.26, C.front + 0.06); W.add(em);
    put(em, rbox(0.3, 0.26, 0.04, 0.05), '#F2C14E', 0, 0, 0).rotation.z = Math.PI / 4;
    put(em, rbox(0.17, 0.15, 0.05, 0.03), '#E8455B', 0, 0, 0.01).rotation.z = Math.PI / 4;
    cape(W, anim, '#E8455B');
  },
  dino(W, anim) {
    band(W, C.top - 0.08, 0.26, '#5FA33A', 1.1);
    for (let i = 0; i < 6; i++) put(W, cone(0.03, 0.08, 5), '#FFF9F0', C.cx - 0.3 + i * 0.12, C.top - 0.24, C.front + 0.05).rotation.x = Math.PI;
    for (let i = 0; i < 4; i++) put(W, cone(0.1 - i * 0.012, 0.22, 4), '#F2A13A', C.cx, C.top + 0.12 - i * 0.07, C.front - 0.12 - i * 0.26).rotation.x = -0.25;
    band(W, 0.2, 0.4, '#5FA33A', 1.08);
    put(W, rbox(0.5, 0.32, 0.05, 0.06), '#C9E68A', C.cx, 0.22, C.front + 0.06);
    const tail = new THREE.Group(); tail.position.set(C.cx, 0.2, C.back - 0.02); W.add(tail);
    let z = 0; [0.2, 0.15, 0.1].forEach((r, i) => { const s = put(tail, sph(r, 10, 8), '#5FA33A', 0, -i * 0.04, z - r * 0.7); s.scale.z = 1.4; z -= r * 1.5; });
    put(tail, cone(0.06, 0.15, 4), '#F2A13A', 0, 0.1, -0.2).rotation.x = -0.3;
    anim.push({ o: tail, k: 'wag', amp: 0.3, speed: 3 });
  },
  rey(W, anim) {
    const cr = new THREE.Group(); cr.position.set(C.cx, C.top + 0.08, C.cz); W.add(cr);
    const gold = { metalness: 0.55, roughness: 0.3 };
    put(cr, cyl(0.36, 0.36, 0.16, 20), '#F2C14E', 0, 0, 0, gold);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; put(cr, cone(0.07, 0.18, 4), '#F2C14E', Math.sin(a) * 0.33, 0.16, Math.cos(a) * 0.33, gold); put(cr, sph(0.03, 8, 6), '#FFF9F0', Math.sin(a) * 0.33, 0.27, Math.cos(a) * 0.33); }
    ['#E8455B', '#3A7CA5', '#5FA33A'].forEach((c, i) => put(cr, sph(0.045, 8, 6), c, (i - 1) * 0.15, 0, 0.35, { roughness: 0.2 }));
    const p = cape(W, anim, '#B8323F', '#FFF9F0');
    for (let i = 0; i < 5; i++) put(p, sph(0.022, 6, 4), '#24262B', -0.36 + i * 0.18, -0.95, -0.06);
    put(W, rbox(C.w * 1.08, 0.1, C.d * 1.08, 0.04), '#FFF9F0', C.cx, 0.04, C.cz);
  },
  bombero(W) {
    const h = put(W, sph(0.52, 20, 12), '#D8343F', C.cx, C.top - 0.05, C.cz); h.scale.y = 0.5;
    const br = put(W, cyl(0.62, 0.62, 0.04, 24), '#D8343F', C.cx, C.top - 0.04, C.cz - 0.06); br.scale.z = 1.2;
    put(W, rbox(0.06, 0.08, 0.6, 0.02), '#B02A33', C.cx, C.top + 0.2, C.cz);
    put(W, rbox(0.2, 0.22, 0.05, 0.04), '#F2C14E', C.cx, C.top + 0.08, C.front - 0.08, { metalness: 0.5, roughness: 0.3 });
    band(W, 0.22, 0.46, '#2F3A44', 1.07);
    band(W, 0.1, 0.06, '#E6F04A', 1.09);
    band(W, 0.34, 0.06, '#E6F04A', 1.09);
  },
  vaquero(W) {
    const br = put(W, cyl(0.72, 0.72, 0.05, 24), '#8A5A33', C.cx, C.top + 0.02, C.cz); br.scale.x = 0.95;
    for (const s of [-1, 1]) { const e = put(W, rbox(0.2, 0.05, 0.9, 0.02), '#8A5A33', C.cx + s * 0.64, C.top + 0.08, C.cz); e.rotation.z = -s * 0.7; }
    put(W, rbox(0.5, 0.3, 0.46, 0.12), '#8A5A33', C.cx, C.top + 0.18, C.cz);
    put(W, rbox(0.52, 0.06, 0.48, 0.02), '#3B2A22', C.cx, C.top + 0.08, C.cz);
    band(W, 0.12, 0.12, '#D8343F', 1.06);
    const t = put(W, cone(0.2, 0.26, 3), '#D8343F', C.cx, 0.02, C.front + 0.03); t.rotation.set(Math.PI, 0, 0); t.scale.z = 0.3;
    put(W, oct(0.08), '#F2C14E', C.cx - 0.3, 0.3, C.front + 0.04, { metalness: 0.6, roughness: 0.3 }).scale.set(1, 1, 0.3);
  },
  abeja(W, anim) {
    [0.06, 0.3].forEach((y) => band(W, y, 0.12, '#24262B', 1.07));
    [0.18, 0.42].forEach((y) => band(W, y, 0.12, '#F2C14E', 1.07));
    for (const s of [-1, 1]) {
      const a = new THREE.Group(); a.position.set(C.cx + s * 0.18, C.top, C.front - 0.15); a.rotation.z = -s * 0.3; W.add(a);
      put(a, cyl(0.012, 0.012, 0.3, 6), '#24262B', 0, 0.15, 0);
      put(a, sph(0.05, 8, 6), '#24262B', 0, 0.31, 0);
      const wg = new THREE.Group(); wg.position.set(C.cx + s * 0.1, 0.6, C.back - 0.04); W.add(wg);
      const m = put(wg, sph(0.26, 14, 8), new THREE.MeshStandardMaterial({ color: '#EAF6FF', transparent: true, opacity: 0.6, roughness: 0.2 }), s * 0.22, 0.06, -0.06);
      m.scale.set(1, 0.6, 0.12); m.rotation.z = s * 0.4; m.castShadow = false;
      anim.push({ o: wg, k: 'flap', s });
    }
    put(W, cone(0.05, 0.14, 8), '#24262B', C.cx, 0.12, C.back - 0.08).rotation.x = -Math.PI / 2;
  },
  fantasma(W, anim) {
    const sheet = new THREE.Group(); W.add(sheet);
    put(sheet, rbox(C.w * 1.14, 1.1, C.d * 1.14, 0.22), '#FBFAF7', C.cx, 0.53, C.cz, { roughness: 0.9 });
    for (let i = 0; i < 6; i++) for (const z of [C.front + 0.02, C.back - 0.02]) put(sheet, sph(0.09, 8, 6), '#FBFAF7', C.cx - 0.42 + i * 0.168, -0.02, z, { roughness: 0.9 });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) put(sheet, sph(0.09, 8, 6), '#FBFAF7', C.cx + s * (C.w * 0.57), -0.02, C.back + i * 0.168, { roughness: 0.9 });
    for (const s of [-1, 1]) { const e = put(sheet, sph(0.075, 10, 8), '#24262B', C.cx + s * 0.18, C.eye, C.front + 0.05); e.scale.set(0.8, 1.2, 0.3); }
    const mo = put(sheet, sph(0.07, 10, 8), '#24262B', C.cx, C.eye - 0.22, C.front + 0.05); mo.scale.set(1, 1.3, 0.3);
    anim.push({ o: sheet, k: 'float' });
  },
  vikingo(W, anim) {
    const h = put(W, sph(0.5, 20, 12), '#9AA3AA', C.cx, C.top - 0.04, C.cz, { metalness: 0.5, roughness: 0.35 }); h.scale.y = 0.55;
    put(W, rbox(C.w * 1.04, 0.07, C.d * 1.04, 0.03), '#7A5636', C.cx, C.top - 0.06, C.cz);
    put(W, rbox(0.07, 0.24, 0.05, 0.02), '#9AA3AA', C.cx, C.top - 0.12, C.front + 0.03, { metalness: 0.5, roughness: 0.35 });
    for (const s of [-1, 1]) {
      const horn = new THREE.Group(); horn.position.set(C.cx + s * 0.44, C.top + 0.06, C.cz); horn.rotation.z = -s * 1.0; W.add(horn);
      put(horn, cone(0.08, 0.34, 10), '#F3E7CF', 0, 0.17, 0).rotation.z = s * 0.35;
    }
    const p = cape(W, anim, '#8A6142');
    put(p, rbox(1.0, 0.16, 0.14, 0.07), '#C9A27A', 0, 0.0, 0.03);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(W, sph(0.05, 8, 6), '#E08A3C', C.cx + s * 0.22, 0.2 - i * 0.08, C.front + 0.04);
  },
  unicornio(W, anim) {
    const horn = put(W, cone(0.09, 0.45, 12), '#F2D46B', C.cx, C.top + 0.2, C.front - 0.16, { metalness: 0.3, roughness: 0.3 }); horn.rotation.x = 0.3;
    for (let i = 0; i < 3; i++) put(W, tor(0.075 - i * 0.017, 0.014), '#FFF9F0', C.cx, C.top + 0.08 + i * 0.1, C.front - 0.16 + i * 0.03).rotation.x = Math.PI / 2 + 0.3;
    const cols = ['#FF8FA3', '#F2A13A', '#F2D46B', '#7BD389', '#6FB8E8', '#B08BE0'];
    cols.forEach((c, i) => put(W, sph(0.1, 10, 8), c, C.cx, C.top + 0.02 - (i > 2 ? (i - 2) * 0.16 : 0), C.front - 0.42 - Math.min(i, 2) * 0.17));
    const tail = new THREE.Group(); tail.position.set(C.cx, 0.35, C.back - 0.03); W.add(tail);
    cols.slice(0, 4).forEach((c, i) => { const s = put(tail, sph(0.09, 10, 8), c, (i % 2 ? 0.05 : -0.05), -i * 0.08, -0.06 - i * 0.05); s.scale.z = 1.3; });
    anim.push({ o: tail, k: 'wag', amp: 0.4, speed: 3 });
    band(W, 0.12, 0.14, '#FF8FA3', 1.06);
  },
  nigiri(W) {
    // Kiri as a giant salmon nigiri: a rice body, a slab of salmon draped on top, a nori belt
    band(W, 0.28, 0.58, '#FBF8F0', 1.1, { roughness: 0.95 });
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.5; const g = put(W, sph(0.045, 6, 4), '#FFFFFF', C.cx + Math.cos(a) * r * 0.92, 0.1 + (i % 4) * 0.12, C.cz + Math.sin(a) * r * 0.92, { roughness: 0.95 }); g.scale.set(1, 0.6, 0.6); }
    const slab = new THREE.Group(); slab.position.set(C.cx, C.top + 0.02, C.cz); W.add(slab);
    put(slab, rbox(C.w * 1.18, 0.16, C.d * 1.22, 0.07), '#F47B4D', 0, 0, 0, { roughness: 0.45 });
    for (let i = 0; i < 4; i++) { const st = put(slab, rbox(0.06, 0.02, C.d * 1.2, 0.01), '#FFE1CF', -0.36 + i * 0.24, 0.085, 0); st.rotation.y = 0.5; }
    for (const s of [-1, 1]) put(slab, rbox(0.1, 0.24, C.d * 1.2, 0.04), '#F47B4D', s * C.w * 0.6, -0.12, 0, { roughness: 0.45 });
    band(W, 0.42, 0.14, '#24302A', 1.12);
  },
};

export const COSTUME_IDS = Object.keys(BUILD);

// build a costume into the wear group; returns the parts to animate
// The pieces are laid out on a nominal 0.92-wide cube (C above); the real Cube Pet body is 1.26 wide and deep,
// 1.18 tall and centred on z 0, so the whole costume is stretched onto it in one go.
const FIT = { sx: 1.26 / 0.92, sy: 1.18 / 1.02 };
export function buildCostume(id, W) {
  const anim = [];
  const g = new THREE.Group(); g.scale.set(FIT.sx, FIT.sy, FIT.sx); g.position.z = -C.cz * FIT.sx; W.add(g);
  BUILD[id]?.(g, anim);
  return anim;
}

// move the animated parts; walking makes capes fly a little higher
export function animateCostume(anim, t, walking) {
  for (const a of anim) {
    if (a.k === 'cape') a.o.rotation.x = (walking ? 0.35 : 0.1) + Math.sin(t * (walking ? 9 : 2)) * (walking ? 0.08 : 0.04);
    else if (a.k === 'wag') a.o.rotation.y = Math.sin(t * a.speed) * a.amp;
    else if (a.k === 'flap') a.o.rotation.y = a.s * (0.2 + Math.sin(t * 22) * 0.35);
    else if (a.k === 'float') a.o.position.y = Math.sin(t * 2.2) * 0.025;
    else if (a.k === 'blink') a.o.visible = Math.sin(t * 4) > -0.3;
  }
}
