// Static landmark structures: abandoned industrial ruins and the Abyss monolith. Decor + colliders.
import * as THREE from 'three';
import { mergeStatic, glowSprite } from '../base/BuildingModels.js';

const rust = new THREE.MeshStandardMaterial({ color: 0x7a4a30, roughness: 0.75, metalness: 0.5 });
const rust2 = new THREE.MeshStandardMaterial({ color: 0x5a3a2a, roughness: 0.8, metalness: 0.4 });
const snow = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.9 });
const obsidian = new THREE.MeshStandardMaterial({ color: 0x0e0a16, roughness: 0.15, metalness: 0.9 });
const glyph = new THREE.MeshStandardMaterial({ color: 0xc8a0ff, emissive: 0x9a50ff, emissiveIntensity: 2.6 });

function m(g, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; }

export function buildStructure(s) {
  const g = new THREE.Group();
  const col = [];
  if (s.kind === 'tank') {
    m(g, new THREE.CylinderGeometry(3, 3, 6, 18), rust, 0, 3, 0);
    m(g, new THREE.CylinderGeometry(3.05, 3.05, 0.2, 18), snow, 0, 6.05, 0);
    m(g, new THREE.BoxGeometry(0.2, 6.5, 0.2), rust2, 3.1, 3.2, 0, 0, 0, 0.1);
    for (let i = 0; i < 6; i++) m(g, new THREE.BoxGeometry(0.6, 0.05, 0.05), rust2, 3.3, 0.8 + i, 0);
    col.push({ r: 3.1, h: 6.2 });
  } else if (s.kind === 'crane') {
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m(g, new THREE.BoxGeometry(0.25, 12, 0.25), rust, x, 6, z, x * 0.03, 0, z * 0.03);
    m(g, new THREE.BoxGeometry(14, 0.6, 0.6), rust, 4, 12.2, 0);
    m(g, new THREE.BoxGeometry(2.2, 1.6, 2.2), rust2, 0, 11.6, 0);
    m(g, new THREE.BoxGeometry(14, 0.12, 0.7), snow, 4, 12.55, 0);
    m(g, new THREE.CylinderGeometry(0.03, 0.03, 8, 4), rust2, 9, 8, 0);
    m(g, new THREE.BoxGeometry(1, 0.6, 1), rust, 9, 4, 0, 0.3, 0, 0.2);
    col.push({ r: 1.4, h: 12 });
  } else if (s.kind === 'pipes') {
    for (let i = 0; i < 3; i++) m(g, new THREE.CylinderGeometry(0.45, 0.45, 14, 12), rust, 0, 0.6 + i * 1.0, i * 1.1 - 1.1, 0, 0, Math.PI / 2);
    for (const x of [-5, 0, 5]) m(g, new THREE.BoxGeometry(0.3, 3.4, 3.4), rust2, x, 1.2, 0);
    m(g, new THREE.BoxGeometry(14, 0.12, 1.0), snow, 0, 3.2, 1.1);
    col.push({ r: 2.2, h: 3, dx: -4.5 }, { r: 2.2, h: 3 }, { r: 2.2, h: 3, dx: 4.5 });
  } else if (s.kind === 'station') {
    m(g, new THREE.BoxGeometry(12, 5, 8), rust2, 0, 2.5, 0);
    m(g, new THREE.BoxGeometry(12.4, 0.3, 8.4), snow, 0, 5.15, 0);
    m(g, new THREE.BoxGeometry(4, 3.5, 0.2), new THREE.MeshStandardMaterial({ color: 0x14161c }), 0, 1.75, 4.05);
    m(g, new THREE.CylinderGeometry(0.5, 0.6, 9, 10), rust, 4.5, 7, -2.5);
    for (let i = 0; i < 4; i++) m(g, new THREE.BoxGeometry(1.1, 0.8, 0.1), new THREE.MeshStandardMaterial({ color: 0x223040, emissive: 0x112030 }), -4.5 + i * 3, 3.4, 4.05);
    col.push({ r: 5.6, h: 5.2 });
  } else if (s.kind === 'monolith') {
    m(g, new THREE.BoxGeometry(3.2, 14, 1.4), obsidian, 0, 7, 0, 0.05, 0, 0.04);
    for (let i = 0; i < 14; i++) m(g, new THREE.BoxGeometry(0.3 + (i % 3) * 0.4, 0.15, 0.05), glyph, -0.8 + (i % 3) * 0.6, 1.5 + i * 0.85, 0.72);
    const ring = m(g, new THREE.TorusGeometry(4.5, 0.12, 8, 48), glyph, 0, 0.6, 0, Math.PI / 2, 0, 0);
    ring.userData.dynamic = true;
    const gl = glowSprite(0x9a50ff, 16, 0.6); gl.position.y = 8; g.add(gl);
    g.userData.ring = ring;
    col.push({ r: 2.0, h: 14 });
  }
  g.position.set(s.x, s.y, s.z);
  g.rotation.y = s.rot;
  mergeStatic(g);
  const colliders = col.map((c) => {
    const dx = (c.dx || 0) * Math.cos(s.rot), dz = -(c.dx || 0) * Math.sin(s.rot);
    return { cyl: true, x: s.x + dx, z: s.z + dz, r: c.r, y0: s.y - 1, y1: s.y + c.h };
  });
  return { obj: g, colliders };
}
