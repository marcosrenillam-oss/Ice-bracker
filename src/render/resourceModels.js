// Procedural 3D models for resources (pickups, icons) and discoveries (museum-quality relics).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RESOURCES } from '../data/resources.js';

const geoCache = {};
export function resourceGeometry(shape) {
  if (geoCache[shape]) return geoCache[shape];
  let g;
  switch (shape) {
    case 'cube': g = new THREE.BoxGeometry(0.22, 0.22, 0.22); break;
    case 'brick': g = new THREE.BoxGeometry(0.3, 0.16, 0.2); break;
    case 'shard': {
      const a = new THREE.OctahedronGeometry(0.12, 0); a.scale(0.8, 1.9, 0.8);
      const b = new THREE.OctahedronGeometry(0.08, 0); b.scale(0.8, 1.6, 0.8); b.rotateZ(0.6); b.translate(0.08, -0.04, 0);
      g = mergeGeometries([a, b]); break;
    }
    case 'cluster': {
      const parts = [];
      for (let i = 0; i < 4; i++) {
        const c = new THREE.OctahedronGeometry(0.09, 0); c.scale(0.8, 2.1 - i * 0.3, 0.8);
        c.rotateZ((i - 1.5) * 0.4); c.translate((i - 1.5) * 0.06, 0, (i % 2) * 0.05);
        parts.push(c);
      }
      g = mergeGeometries(parts); break;
    }
    case 'rock': g = new THREE.DodecahedronGeometry(0.13, 0); g.scale(1.2, 0.85, 1); break;
    case 'nugget': g = new THREE.IcosahedronGeometry(0.1, 0); g.scale(1.3, 0.8, 1); break;
    case 'bone': {
      const s = new THREE.CylinderGeometry(0.035, 0.035, 0.28, 6); s.rotateZ(Math.PI / 2);
      const e1 = new THREE.SphereGeometry(0.06, 6, 5); e1.translate(0.15, 0.02, 0);
      const e2 = new THREE.SphereGeometry(0.06, 6, 5); e2.translate(-0.15, -0.02, 0);
      g = mergeGeometries([s, e1, e2]); break;
    }
    case 'gem': g = new THREE.OctahedronGeometry(0.15, 0); g.scale(1, 1.3, 1); break;
    case 'ingot': {
      g = new THREE.CylinderGeometry(0.1, 0.14, 0.09, 4, 1); g.rotateY(Math.PI / 4); g.scale(1.6, 1, 0.8); break;
    }
    default: g = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  }
  g = g.index ? g.toNonIndexed() : g;
  g.computeVertexNormals();
  geoCache[shape] = g;
  return g;
}

const matCache = {};
export function resourceMaterial(id, envMap) {
  if (matCache[id]) return matCache[id];
  const R = RESOURCES[id];
  const m = new THREE.MeshStandardMaterial({
    color: R.color,
    emissive: R.emissive,
    emissiveIntensity: 1.1,
    roughness: R.metal ? 0.3 : R.shape === 'rock' || R.shape === 'bone' ? 0.8 : 0.08,
    metalness: R.metal ? 0.9 : 0,
    flatShading: true,
    envMap,
    transparent: R.shape === 'cube',
    opacity: R.shape === 'cube' ? 0.92 : 1,
  });
  matCache[id] = m;
  return m;
}

// ---------------------------------------------------------------------------- Discoveries
export function buildDiscoveryModel(id) {
  const g = new THREE.Group();
  const bone = new THREE.MeshStandardMaterial({ color: 0xe6d6b4, roughness: 0.7 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc8963c, roughness: 0.35, metalness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xcfefff, roughness: 0.05, transparent: true, opacity: 0.5, emissive: 0x1a4a6a });
  const dark = new THREE.MeshStandardMaterial({ color: 0x252a33, roughness: 0.6, metalness: 0.4 });
  switch (id) {
    case 'mammoth_tusk': {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.5, 0.25, 0), new THREE.Vector3(0.95, 0.75, 0.1), new THREE.Vector3(1.05, 1.25, 0.3),
      ]);
      const tube = new THREE.TubeGeometry(curve, 24, 0.11, 8, false);
      // taper towards the tip
      const p = tube.attributes.position;
      const c = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        const seg = Math.floor(i / 9) / 24;
        curve.getPointAt(Math.min(1, seg), c);
        const k = 1 - seg * 0.85;
        p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k);
      }
      tube.computeVertexNormals();
      g.add(new THREE.Mesh(tube, bone));
      g.position.set(-0.5, -0.3, 0);
      break;
    }
    case 'ammonite': {
      const shell = new THREE.Group();
      for (let i = 0; i < 26; i++) {
        const a = i * 0.42, r = 0.03 + i * 0.012;
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.02 + i * 0.006, 8, 6), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xb88a5a : 0xd2a874, roughness: 0.6 }));
        s.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        s.scale.set(1, 1, 0.6);
        shell.add(s);
      }
      g.add(shell);
      break;
    }
    case 'frozen_beetle': {
      const ice = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.3), glass);
      g.add(ice);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1f6a4a, metalness: 0.7, roughness: 0.25 }));
      body.scale.set(1, 0.6, 1.5);
      g.add(body);
      break;
    }
    case 'violet_geode': {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), new THREE.MeshStandardMaterial({ color: 0x5a4a44, roughness: 0.9, side: THREE.DoubleSide }));
      shell.rotation.x = Math.PI;
      g.add(shell);
      for (let i = 0; i < 14; i++) {
        const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshStandardMaterial({ color: 0xa070ff, emissive: 0x5a1cc8, emissiveIntensity: 1.2, roughness: 0.1 }));
        const a = (i / 14) * Math.PI * 2;
        c.position.set(Math.cos(a) * 0.15, -0.05 - (i % 3) * 0.04, Math.sin(a) * 0.15);
        c.scale.set(0.7, 1.6, 0.7);
        c.lookAt(0, -0.1, 0);
        g.add(c);
      }
      break;
    }
    case 'ten_thousand_ice': {
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), new THREE.MeshStandardMaterial({ color: 0x1a5f9a, emissive: 0x0f5fa0, emissiveIntensity: 1.4, roughness: 0.02, transparent: true, opacity: 0.85, flatShading: true }));
      g.add(core);
      for (let i = 0; i < 10; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 4), glass);
        b.position.set((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3);
        g.add(b);
      }
      break;
    }
    case 'expedition_compass': {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 20), brass);
      g.add(body);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.052, 20), new THREE.MeshStandardMaterial({ color: 0xf1e8d0, roughness: 0.6 }));
      g.add(face);
      const needle = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.22, 4), new THREE.MeshStandardMaterial({ color: 0xc0392b }));
      needle.rotation.x = Math.PI / 2;
      needle.position.y = 0.035;
      g.add(needle);
      g.rotation.x = -0.6;
      break;
    }
    case 'old_lantern': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.04, 10), dark);
      base.position.y = -0.16;
      g.add(base);
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xff9a3a, emissiveIntensity: 0.8, transparent: true, opacity: 0.7 }));
      g.add(gl);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 10), dark);
      top.position.y = 0.16;
      g.add(top);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 6, 12), dark);
      ring.position.y = 0.24;
      g.add(ring);
      break;
    }
    case 'metal_plate': {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.04), new THREE.MeshStandardMaterial({ color: 0x3b4450, metalness: 0.95, roughness: 0.25 }));
      g.add(plate);
      const glyphMat = new THREE.MeshStandardMaterial({ color: 0x67e8ff, emissive: 0x2fd0ff, emissiveIntensity: 2 });
      for (let i = 0; i < 9; i++) {
        const gl = new THREE.Mesh(new THREE.BoxGeometry(0.04 + (i % 3) * 0.03, 0.02, 0.01), glyphMat);
        gl.position.set(-0.24 + (i % 3) * 0.2, 0.12 - Math.floor(i / 3) * 0.12, 0.025);
        g.add(gl);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 24), glyphMat);
      ring.position.set(0.22, -0.12, 0.025);
      g.add(ring);
      g.rotation.set(-0.3, 0.4, 0.2);
      break;
    }

    case 'crystal_heart': case 'luminous_geode': case 'singing_ice': case 'blue_ice_core': {
      const col = { crystal_heart: [0xff5fa8, 0xd0206a], luminous_geode: [0x7fffd0, 0x20c090], singing_ice: [0xb090ff, 0x6040e0], blue_ice_core: [0x3a8fe0, 0x1050a0] }[id];
      const core = new THREE.Mesh(id === 'blue_ice_core' ? new THREE.CylinderGeometry(0.1, 0.1, 0.7, 10) : new THREE.OctahedronGeometry(0.2, id === 'luminous_geode' ? 1 : 0),
        new THREE.MeshStandardMaterial({ color: col[0], emissive: col[1], emissiveIntensity: 1.6, roughness: 0.05, transparent: true, opacity: 0.9, flatShading: true }));
      if (id === 'crystal_heart') core.scale.set(1, 1.4, 1);
      if (id === 'blue_ice_core') core.rotation.z = 0.5;
      g.add(core);
      for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 4), glass); b.position.set((Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.25); g.add(b); }
      break;
    }
    case 'miner_helmet': {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), brass); g.add(h);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 16), brass); g.add(brim);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffc060, emissiveIntensity: 1 }));
      lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 0.12, 0.2); g.add(lamp);
      break;
    }
    case 'sabertooth_skull': {
      const sk = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bone); sk.scale.set(1, 0.8, 1.3); g.add(sk);
      for (const s2 of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.38, 6), bone); f.position.set(s2 * 0.09, -0.24, 0.2); f.rotation.x = Math.PI + 0.2; g.add(f); }
      for (const s2 of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), dark); e.position.set(s2 * 0.1, 0.05, 0.22); g.add(e); }
      break;
    }
    case 'ancient_seed': {
      const sd = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.8 })); sd.scale.set(1, 1.5, 1); g.add(sd);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.2, 6), new THREE.MeshStandardMaterial({ color: 0x5fd18a, emissive: 0x1a6a30 })); sp.position.y = 0.25; g.add(sp);
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.4), glass));
      break;
    }
    case 'expedition_flag': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 6), dark); g.add(pole);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.01), new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.8 })); fl.position.set(0.2, 0.3, 0); g.add(fl);
      break;
    }
    case 'brass_gear': {
      const gear = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 6, 12), brass); g.add(gear);
      for (let i = 0; i < 10; i++) { const tth = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.06), brass); const a = (i / 10) * Math.PI * 2; tth.position.set(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0); tth.rotation.z = a; g.add(tth); }
      break;
    }
    case 'station_logbook': {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.44), new THREE.MeshStandardMaterial({ color: 0x5a2a1a, roughness: 0.8 })); g.add(b);
      const pg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.42), new THREE.MeshStandardMaterial({ color: 0xefe6cf })); pg.position.y = 0.005; pg.position.x = 0.01; g.add(pg);
      g.rotation.set(0.5, 0.3, 0);
      break;
    }
    case 'meteor_iron': {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), new THREE.MeshStandardMaterial({ color: 0x4a4440, metalness: 0.9, roughness: 0.35, emissive: 0x401808, flatShading: true })); g.add(m);
      break;
    }
    case 'abyss_glyph': case 'core_fragment': {
      const glyphMat = new THREE.MeshStandardMaterial({ color: 0xc8a0ff, emissive: 0x9a50ff, emissiveIntensity: 2.2 });
      const body = new THREE.Mesh(id === 'abyss_glyph' ? new THREE.BoxGeometry(0.5, 0.5, 0.06) : new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: 0x14101e, metalness: 0.9, roughness: 0.2, flatShading: true }));
      g.add(body);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(id === 'abyss_glyph' ? 0.15 : 0.3, 0.012, 6, 28), glyphMat);
      ring.position.z = id === 'abyss_glyph' ? 0.035 : 0; g.add(ring);
      if (id === 'core_fragment') { const r2 = ring.clone(); r2.rotation.x = Math.PI / 2; g.add(r2); }
      break;
    }
    default:
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), brass));
  }
  return g;
}
