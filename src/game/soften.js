// Softens Kenney's Cube Pets: the chamfered body cube and the leg blocks become rounded,
// bean-like shapes. Faces, ears and snouts glued to the body ride along with the new surface,
// so nothing floats or sinks. Runs once per model at load; every clone shares the result.
import * as THREE from 'three';

// the body every pet shares (body node space): a 1.25 cube centred at y = 0.625 with edges rounded by R0
const H = 0.625, R0 = 0.3125, CY = 0.625;
// the new shape: a superellipsoid, between a cube (big E) and a ball (E = 2), a touch bigger to keep the volume
const E = 2.45, A = new THREE.Vector3(0.67, 0.665, 0.67);

// signed distance to the original rounded body (negative inside) and its outward normal
function rbox(x, y, z, out) {
  const q = H - R0, vx = Math.abs(x) - q, vy = Math.abs(y) - q, vz = Math.abs(z) - q;
  const ox = Math.max(vx, 0), oy = Math.max(vy, 0), oz = Math.max(vz, 0), ol = Math.hypot(ox, oy, oz);
  if (ol > 1e-6) out.set(Math.sign(x) * ox / ol, Math.sign(y) * oy / ol, Math.sign(z) * oz / ol);
  else if (vx >= vy && vx >= vz) out.set(Math.sign(x) || 1, 0, 0);
  else if (vy >= vz) out.set(0, Math.sign(y) || 1, 0);
  else out.set(0, 0, Math.sign(z) || 1);
  return ol + Math.min(Math.max(vx, vy, vz), 0) - R0;
}

// a point (relative to the centre) -> straight out/in onto the superellipsoid, with its normal
function superPoint(p, n, a, e) {
  const l = p.length(); if (l < 1e-6) return false;
  const dx = p.x / l, dy = p.y / l, dz = p.z / l;
  const t = Math.pow(Math.pow(Math.abs(dx / a.x), e) + Math.pow(Math.abs(dy / a.y), e) + Math.pow(Math.abs(dz / a.z), e), -1 / e);
  p.set(dx * t, dy * t, dz * t);
  n.set(Math.sign(p.x) * Math.pow(Math.abs(p.x / a.x), e - 1) / a.x, Math.sign(p.y) * Math.pow(Math.abs(p.y / a.y), e - 1) / a.y, Math.sign(p.z) * Math.pow(Math.abs(p.z / a.z), e - 1) / a.z).normalize();
  return true;
}

const _n = new THREE.Vector3(), _g = new THREE.Vector3(), _s = new THREE.Vector3();

// moves a body-space point on (or near) the old body onto the new one, keeping its height above the skin
function bodyPoint(p, outN) {
  const y = p.y - CY;
  const sd = rbox(p.x, y, p.z, _g);
  const w = THREE.MathUtils.clamp(1 - Math.abs(sd) / 0.2, 0, 1); if (w <= 0) return false;
  _s.set(p.x - _g.x * sd, y - _g.y * sd, p.z - _g.z * sd); // the matching point on the old skin
  if (!superPoint(_s, _n, A, E)) return false;
  _s.addScaledVector(_n, sd);
  _s.y += CY;
  const k = w * w * (3 - 2 * w);
  p.lerp(_s, k);
  if (outN) outN.copy(_n);
  return true;
}

// splits a triangle into 4^depth smaller ones (positions, normals, uvs as flat arrays)
function subdivide(a, b, c, depth, emit) {
  if (depth === 0) { emit(a, b, c); return; }
  const mid = (u, v) => ({ p: u.p.clone().add(v.p).multiplyScalar(0.5), uv: u.uv.clone().add(v.uv).multiplyScalar(0.5) });
  const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
  subdivide(a, ab, ca, depth - 1, emit); subdivide(ab, b, bc, depth - 1, emit);
  subdivide(ca, bc, c, depth - 1, emit); subdivide(ab, bc, ca, depth - 1, emit);
}

function read(g) {
  const src = g.index ? g.toNonIndexed() : g;
  return { pos: src.attributes.position, nor: src.attributes.normal, uv: src.attributes.uv };
}
function build(P, N, U) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  if (U.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
const vert = (A, i) => new THREE.Vector3().fromBufferAttribute(A, i);
const uvOf = (A, i) => (A ? new THREE.Vector2().fromBufferAttribute(A, i) : new THREE.Vector2());

function softenBody(mesh) {
  const { pos, nor, uv } = read(mesh.geometry);
  const P = [], N = [], U = [];
  const tmp = new THREE.Vector3(), nn = new THREE.Vector3();
  const onShell = (p) => Math.abs(rbox(p.x, p.y - CY, p.z, tmp)) < 0.004;
  const push = (p, n, t) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); U.push(t.x, t.y); };
  for (let i = 0; i < pos.count; i += 3) {
    const v = [vert(pos, i), vert(pos, i + 1), vert(pos, i + 2)];
    const cen = v[0].clone().add(v[1]).add(v[2]).multiplyScalar(1 / 3);
    if (v.every(onShell) && onShell(cen)) {
      // a piece of the cube: subdivide it and lay it on the rounded body
      const big = Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0]));
      const depth = big > 0.5 ? 3 : big > 0.22 ? 2 : big > 0.1 ? 1 : 0;
      subdivide({ p: v[0], uv: uvOf(uv, i) }, { p: v[1], uv: uvOf(uv, i + 1) }, { p: v[2], uv: uvOf(uv, i + 2) }, depth, (a, b, c) => {
        for (const q of [a, b, c]) { const p = q.p.clone(); bodyPoint(p, nn); push(p, nn, q.uv); }
      });
    } else {
      // a face part, an ear, a snout: follow the surface it is stuck to
      for (let k = 0; k < 3; k++) { const p = v[k].clone(); bodyPoint(p, null); push(p, vert(nor, i + k), uvOf(uv, i + k)); }
    }
  }
  mesh.geometry = build(P, N, U);
}

// legs (and other small blocks): round the whole box
function softenBlock(mesh, roundness = 2.6) {
  const g0 = mesh.geometry; g0.computeBoundingBox();
  const bb = g0.boundingBox, c = bb.getCenter(new THREE.Vector3()), h = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const ax = h.clone().multiplyScalar(1.04);
  const { pos, uv } = read(g0);
  const P = [], N = [], U = [], nn = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    subdivide({ p: vert(pos, i), uv: uvOf(uv, i) }, { p: vert(pos, i + 1), uv: uvOf(uv, i + 1) }, { p: vert(pos, i + 2), uv: uvOf(uv, i + 2) }, 2, (a, b, cc) => {
      for (const q of [a, b, cc]) {
        const p = q.p.clone().sub(c);
        if (!superPoint(p, nn, ax, roundness)) nn.set(0, 1, 0);
        p.add(c); P.push(p.x, p.y, p.z); N.push(nn.x, nn.y, nn.z); U.push(q.uv.x, q.uv.y);
      }
    });
  }
  mesh.geometry = build(P, N, U);
}

// bits glued to the body that live in their own node (whiskers, masks): move them in body space
function followBody(mesh, body) {
  const m = new THREE.Matrix4().copy(body.matrixWorld).invert().multiply(mesh.matrixWorld), inv = m.clone().invert();
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const pos = g.attributes.position, p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(m); bodyPoint(p, null); p.applyMatrix4(inv); pos.setXYZ(i, p.x, p.y, p.z); }
  g.deleteAttribute('tangent'); g.computeBoundingSphere();
  mesh.geometry = g;
}

export function softenPet(scene) {
  scene.updateMatrixWorld(true);
  const body = scene.getObjectByName('body');
  if (!body?.isMesh) return;
  const others = [];
  scene.traverse((o) => { if (o.isMesh && o !== body) others.push(o); });
  for (const o of others) {
    if (o.name.startsWith('leg')) softenBlock(o, 2.6);
    else if (o.name !== 'tail') followBody(o, body);
  }
  softenBody(body);
}

// hats, scarves and costumes were laid out on the old cube: bend whatever touches the body onto the new one
// (parts far from the skin, like a hat's crown or a unicorn horn, stay as they are)
const conformed = new Map();
export function conformWear(body, root) {
  body.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert(), p = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || o.userData.conformed) return;
    const m = inv.clone().multiply(o.matrixWorld);
    const key = o.geometry.uuid + '|' + m.elements.map((v) => v.toFixed(3)).join(',');
    let g = conformed.get(key);
    if (!g) {
      g = o.geometry.clone();
      const pos = g.attributes.position, mi = m.clone().invert();
      for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(m); bodyPoint(p, null); p.applyMatrix4(mi); pos.setXYZ(i, p.x, p.y, p.z); }
      g.computeBoundingSphere();
      conformed.set(key, g);
    }
    o.geometry = g; o.userData.conformed = true;
  });
}

// a point on the new body at height y (body space), in the horizontal direction (dx, dz), with its normal
export function bodySurface(dx, y, dz, outP, outN) {
  const yr = y - CY, k = Math.max(0.02, 1 - Math.pow(Math.abs(yr / A.y), E));
  const l = Math.hypot(dx, dz) || 1, cx = dx / l, cz = dz / l;
  const t = Math.pow(k / (Math.pow(Math.abs(cx / A.x), E) + Math.pow(Math.abs(cz / A.z), E)), 1 / E);
  outP.set(cx * t, yr, cz * t);
  outN.set(Math.sign(outP.x) * Math.pow(Math.abs(outP.x / A.x), E - 1) / A.x, Math.sign(outP.y) * Math.pow(Math.abs(outP.y / A.y), E - 1) / A.y, Math.sign(outP.z) * Math.pow(Math.abs(outP.z / A.z), E - 1) / A.z).normalize();
  outP.y += CY;
}

// a soft band of cloth hugging the body between two heights (a scarf, a belt)
const bands = new Map();
export function bodyBand(y0, y1, thick = 0.045) {
  const key = [y0, y1, thick].join();
  if (bands.has(key)) return bands.get(key);
  const SEG = 72, RING = 7, P = [], idx = [], p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let j = 0; j <= RING; j++) {
    const s = j / RING, y = y0 + (y1 - y0) * s, off = 0.006 + thick * Math.sqrt(Math.sin(Math.PI * s));
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      bodySurface(Math.sin(a), y, Math.cos(a), p, n);
      p.addScaledVector(n, off); P.push(p.x, p.y, p.z);
    }
  }
  for (let j = 0; j < RING; j++) for (let i = 0; i < SEG; i++) {
    const a = j * (SEG + 1) + i, b = a + SEG + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals();
  bands.set(key, g);
  return g;
}
