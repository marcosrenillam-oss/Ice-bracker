// The water column: depth-driven colour/fog/light, rocky side walls, zone decor (instanced), god rays,
// the surface seen from below, marine snow, vent bubbles and the zone gates.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ZONES, WORLD_HALF_W } from './data.js';
import { glowTexture, shared } from './models.js';

const BOTTOM = ZONES[ZONES.length - 1].bottom;
const rnd = (() => { let s = 12345; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const noise1 = (y, k) => Math.sin(y * 0.07 + k) * 2.2 + Math.sin(y * 0.19 + k * 2.1) * 1.1 + Math.sin(y * 0.53 + k * 3.7) * 0.45;

export function wallX(y, side) { return side * (WORLD_HALF_W + 1.2 + noise1(y, side > 0 ? 1.3 : 4.1) + (zoneAt(y).id === 'reef' ? 0.6 : 0)); }
export function zoneIndexAt(y) { for (let i = 0; i < ZONES.length; i++) if (y > ZONES[i].bottom) return i; return ZONES.length - 1; }
export function zoneAt(y) { return ZONES[zoneIndexAt(y)]; }

export class Ocean {
  constructor(scene) {
    this.scene = scene;
    this.fog = new THREE.FogExp2(0x1a9cc4, 0.02);
    scene.fog = this.fog;
    scene.background = new THREE.Color(0x1a9cc4);
    this.hemi = new THREE.HemisphereLight(0xbff4ff, 0x0a2030, 1.0);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xe8fbff, 1.2);
    this.sun.position.set(3, 20, 8);
    scene.add(this.sun); scene.add(this.sun.target);
    this.buildWalls();
    this.buildDecor();
    this.buildRays();
    this.buildSurface();
    this.buildSnow();
    this.gates = [];
    this._c = new THREE.Color(); this._c2 = new THREE.Color();
  }

  // ---------------------------------------------------------------- walls
  buildWalls() {
    const top = 6, bot = BOTTOM - 30, rows = 460, cols = 7;
    for (const side of [-1, 1]) {
      const pos = [], col = [], idx = [];
      for (let r = 0; r <= rows; r++) {
        const y = top + (bot - top) * (r / rows);
        const zi = zoneIndexAt(y), Z = ZONES[zi];
        const ca = new THREE.Color(Z.wall[0]), cb = new THREE.Color(Z.wall[1]);
        for (let c = 0; c <= cols; c++) {
          const z = -10 + c * 2.4;
          const bump = noise1(y * 1.7 + c * 3, c) * 0.35 + Math.sin(c * 1.9 + y * 0.9) * 0.4;
          const x = wallX(y, side) + side * (Math.abs(z - 1) * 0.35 + bump);
          pos.push(x, y, z);
          const k = 0.5 + 0.5 * Math.sin(y * 0.8 + c * 2.3 + noise1(y, 7));
          const cc = ca.clone().lerp(cb, k);
          col.push(cc.r, cc.g, cc.b);
        }
      }
      const W = cols + 1;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const a = r * W + c, b = a + 1, d = a + W, e = d + 1;
        if (side > 0) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d);
      }
      // outer cap so the rock looks solid
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      const ng = g.toNonIndexed(); ng.computeVertexNormals();
      const mesh = new THREE.Mesh(ng, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
      this.scene.add(mesh);
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(30, top - bot), new THREE.MeshBasicMaterial({ color: 0x000000 }));
      fill.position.set(side * (WORLD_HALF_W + 19), (top + bot) / 2, -2);
      fill.material.fog = true;
      this.scene.add(fill);
    }
    // the sea floor at the very bottom of the trench
    const floor = new THREE.Mesh(new THREE.BoxGeometry(80, 6, 30), new THREE.MeshStandardMaterial({ color: 0x1a0c2a, roughness: 1 }));
    floor.position.set(0, BOTTOM - 3, -3);
    this.scene.add(floor);
  }

  // ---------------------------------------------------------------- decor (instanced, with sway)
  swayMaterial(opts, swayK = 1) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, ...opts });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = shared.time;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float hk = max(0.0, position.y);
          vec4 ip = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          transformed.x += sin(uTime * 1.3 + ip.x * 0.7 + ip.y * 0.31 + position.y * 0.6) * 0.08 * hk * ${swayK.toFixed(2)};
          transformed.z += cos(uTime * 1.1 + ip.y * 0.5 + position.y * 0.4) * 0.05 * hk * ${swayK.toFixed(2)};`);
    };
    m.customProgramCacheKey = () => 'sway' + swayK;
    return m;
  }

  colored(geo, color, glow = false) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    void glow;
    return g;
  }

  decorGeo(type) {
    const L = [];
    switch (type) {
      case 'coral': {
        const branch = (x, y, a, len, r, d) => {
          const g = new THREE.CylinderGeometry(r * 0.7, r, len, 6).translate(0, len / 2, 0).rotateZ(a).translate(x, y, 0);
          L.push(this.colored(g, 0xffffff));
          if (d > 0) { const ex = x - Math.sin(a) * len, ey = y + Math.cos(a) * len; branch(ex, ey, a + 0.45, len * 0.75, r * 0.7, d - 1); branch(ex, ey, a - 0.5, len * 0.7, r * 0.7, d - 1); }
          else L.push(this.colored(new THREE.SphereGeometry(r * 1.3, 6, 5).translate(x - Math.sin(a) * len, y + Math.cos(a) * len, 0), 0xffffff));
        };
        branch(0, 0, 0, 1, 0.16, 3);
        return mergeGeometries(L);
      }
      case 'anemone': {
        L.push(this.colored(new THREE.CylinderGeometry(0.35, 0.45, 0.5, 8).translate(0, 0.25, 0), 0xffffff));
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, rr = 0.25; L.push(this.colored(new THREE.CylinderGeometry(0.02, 0.05, 1.0, 4).translate(0, 0.5, 0).rotateZ(Math.cos(a) * 0.5).rotateX(Math.sin(a) * 0.5).translate(Math.cos(a) * rr, 0.45, Math.sin(a) * rr), 0xffffff)); }
        return mergeGeometries(L);
      }
      case 'kelp': {
        for (let i = 0; i < 12; i++) L.push(this.colored(new THREE.BoxGeometry(0.12, 1.2, 0.5).translate(Math.sin(i * 0.8) * 0.15, i * 1.15 + 0.6, 0), 0xffffff));
        for (let i = 0; i < 10; i++) L.push(this.colored(new THREE.SphereGeometry(0.12, 6, 5).translate(0.2, i * 1.3 + 1, 0.2), 0xffffff));
        return mergeGeometries(L);
      }
      case 'rock': return this.colored(new THREE.DodecahedronGeometry(1, 0).scale(1.3, 0.8, 1), 0xffffff);
      case 'tubes': {
        for (let i = 0; i < 6; i++) { const h = 0.8 + (i * 0.37) % 1.2; L.push(this.colored(new THREE.CylinderGeometry(0.07, 0.09, h, 6).translate((i % 3) * 0.22 - 0.22, h / 2, Math.floor(i / 3) * 0.2), 0xffffff)); }
        return mergeGeometries(L);
      }
      case 'tubeworms': {
        for (let i = 0; i < 8; i++) { const h = 1.2 + (i * 0.53) % 1.6; const x = (i % 4) * 0.25 - 0.4, z = Math.floor(i / 4) * 0.25; L.push(this.colored(new THREE.CylinderGeometry(0.08, 0.1, h, 6).translate(x, h / 2, z), 0xf0e8e0)); L.push(this.colored(new THREE.SphereGeometry(0.14, 6, 5).scale(1, 1.6, 1).translate(x, h + 0.1, z), 0xff3020)); }
        return mergeGeometries(L);
      }
      case 'vent': {
        L.push(this.colored(new THREE.CylinderGeometry(0.4, 1.1, 3, 8).translate(0, 1.5, 0), 0xffffff));
        L.push(this.colored(new THREE.CylinderGeometry(0.25, 0.35, 0.3, 8).translate(0, 3.1, 0), 0x2a0a00));
        return mergeGeometries(L);
      }
      case 'crystal': {
        for (let i = 0; i < 5; i++) { const h = 1 + i * 0.4; L.push(this.colored(new THREE.OctahedronGeometry(0.35, 0).scale(0.6, h, 0.6).translate(0, h * 0.35, 0).rotateZ((i - 2) * 0.35).translate((i - 2) * 0.18, 0, (i % 2) * 0.2), 0xffffff)); }
        return mergeGeometries(L);
      }
      case 'glowmoss': {
        for (let i = 0; i < 9; i++) L.push(this.colored(new THREE.SphereGeometry(0.08 + (i % 3) * 0.04, 6, 5).translate(Math.cos(i * 2.4) * 0.5, Math.abs(Math.sin(i)) * 0.3, Math.sin(i * 2.4) * 0.4), 0xffffff));
        return mergeGeometries(L);
      }
      case 'bones': {
        for (let i = 0; i < 6; i++) L.push(this.colored(new THREE.TorusGeometry(1.2 - i * 0.08, 0.07, 5, 12, Math.PI).rotateY(Math.PI / 2).translate(i * 0.45, 0, 0), 0xffffff));
        L.push(this.colored(new THREE.CylinderGeometry(0.1, 0.1, 3, 6).rotateZ(Math.PI / 2).translate(1.1, 0, 0), 0xffffff));
        return mergeGeometries(L);
      }
      case 'jellydecor': return this.colored(new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff);
      default: return this.colored(new THREE.BoxGeometry(1, 1, 1), 0xffffff);
    }
  }

  buildDecor() {
    const types = {
      coral: { colors: [0xff5a8a, 0xff9a3a, 0xc86aff, 0xffd24a, 0x4affd2], glow: 0.35, sway: 0.25, scale: [0.9, 2.2] },
      anemone: { colors: [0xff7ab0, 0x9a7aff, 0x6affc8, 0xffb06a], glow: 0.5, sway: 1.4, scale: [0.6, 1.3] },
      kelp: { colors: [0x5a8a2a, 0x3a7a3a, 0x7a9a3a], glow: 0, sway: 1.0, scale: [1.0, 2.0], tall: true },
      rock: { colors: [0x6a6a70, 0x4a4a55, 0x5a5048], glow: 0, sway: 0, scale: [0.8, 2.6] },
      tubes: { colors: [0x8ab8ff, 0xd8b0ff, 0x6af0ff], glow: 0.6, sway: 0.6, scale: [0.8, 1.6] },
      tubeworms: { colors: [0xffffff], glow: 0.25, sway: 0.5, scale: [1.0, 1.8] },
      vent: { colors: [0x3a2a26, 0x2a1e1a], glow: 0, sway: 0, scale: [1.0, 2.0] },
      crystal: { colors: [0xb07aff, 0x7a5aff, 0xff7ae0, 0x6ae0ff], glow: 1.4, sway: 0, scale: [0.8, 2.2] },
      glowmoss: { colors: [0x6affd0, 0x7ab0ff, 0xd07aff], glow: 2.0, sway: 0.3, scale: [0.8, 1.5] },
      bones: { colors: [0xd8d0c0], glow: 0, sway: 0, scale: [1.0, 2.2] },
      jellydecor: { colors: [0xc08aff, 0x6ae0ff], glow: 1.2, sway: 0.4, scale: [0.6, 1.2] },
    };
    // collect placements per type
    const place = {};
    for (const k in types) place[k] = [];
    this.vents = [];
    for (const Z of ZONES) {
      for (let y = Z.top - 2; y > Z.bottom; y -= 1.1) {
        for (const side of [-1, 1]) {
          if (rnd() < 0.55) continue;
          const type = Z.decor[Math.floor(rnd() * Z.decor.length)];
          if (type === 'jellydecor') continue;
          const wx = wallX(y, side) - side * (0.3 + rnd() * 0.6);
          const s = types[type].scale[0] + rnd() * (types[type].scale[1] - types[type].scale[0]);
          // decor grows from the wall towards the water (rotated so "up" points inward)
          const rot = side > 0 ? Math.PI / 2 + (rnd() - 0.5) * 0.6 : -Math.PI / 2 + (rnd() - 0.5) * 0.6;
          const up = type === 'kelp' || type === 'vent' || type === 'tubeworms' ? 0 : rot;
          place[type].push({ x: wx, y, z: -1.5 - rnd() * 6, s, rot: up, ry: rnd() * 6, side });
          if (type === 'vent') this.vents.push({ x: wx, y: y + 3 * s, z: -2 });
        }
      }
      // floating bioluminescent jellies in the background
      if (Z.decor.includes('jellydecor')) for (let i = 0; i < 26; i++) place.jellydecor.push({ x: (rnd() - 0.5) * 26, y: Z.top - rnd() * (Z.top - Z.bottom), z: -6 - rnd() * 8, s: 0.6 + rnd(), rot: 0, ry: 0 });
    }
    // kelp grows up from the walls' feet: put tall kelp along the full zone, rooted near the walls
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    this.decor = [];
    for (const type in types) {
      const list = place[type];
      if (!list.length) continue;
      const T = types[type];
      const mat = this.swayMaterial({ emissiveIntensity: 0 }, T.sway);
      const mesh = new THREE.InstancedMesh(this.decorGeo(type), mat, list.length);
      const col = new THREE.Color();
      list.forEach((p, i) => {
        e.set(0, p.ry, p.rot); q.setFromEuler(e); sc.setScalar(p.s * (T.tall ? 1.6 : 1)); v.set(p.x, p.y, p.z);
        m4.compose(v, q, sc); mesh.setMatrixAt(i, m4);
        col.set(T.colors[i % T.colors.length]); mesh.setColorAt(i, col);
      });
      if (T.glow) { mat.emissive = new THREE.Color(0xffffff); mat.emissiveIntensity = T.glow; mat.onBeforeCompile = ((orig) => (sh) => { orig(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;'); })(mat.onBeforeCompile); mat.customProgramCacheKey = () => 'swayglow' + T.sway; }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.decor.push(mesh);
    }
    // vent glows
    for (const vt of this.vents) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff5a20, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.position.set(vt.x, vt.y, vt.z + 0.5); s.scale.setScalar(5);
      this.scene.add(s);
    }
  }

  // ---------------------------------------------------------------- light rays + surface
  buildRays() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
    const hg = g.getImageData(0, 0, 64, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) { const k = Math.pow(Math.sin((x / 63) * Math.PI), 2); hg.data[(y * 64 + x) * 4 + 3] *= k; }
    g.putImageData(hg, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    this.rays = [];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2 + rnd() * 3, 70), new THREE.MeshBasicMaterial({ map: tex, color: 0xc8f8ff, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      m.position.set((rnd() - 0.5) * 30, -30, -4 - rnd() * 6);
      m.rotation.z = 0.25 + (rnd() - 0.5) * 0.15;
      m.userData.phase = rnd() * 6;
      this.scene.add(m);
      this.rays.push(m);
    }
  }

  buildSurface() {
    const g = new THREE.PlaneGeometry(90, 40, 40, 16);
    const m = new THREE.MeshBasicMaterial({ color: 0xbff8ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, fog: false });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = shared.time;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sin(position.x * 0.5 + uTime * 1.2) * 0.4 + cos(position.y * 0.6 + uTime) * 0.3;');
    };
    this.surface = new THREE.Mesh(g, m);
    this.surface.rotation.x = Math.PI / 2;
    this.surface.position.set(0, 2.5, -5);
    this.scene.add(this.surface);
    const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sunGlow.scale.set(40, 14, 1); sunGlow.position.set(4, 3, -12);
    this.scene.add(sunGlow);
    this.sunGlow = sunGlow;
  }

  buildSnow() {
    const n = 900, p = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) p[i] = Math.random();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: shared.time, uCam: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color(0xffffff) }, uPx: { value: devicePixelRatio } },
      vertexShader: `uniform float uTime; uniform vec3 uCam; uniform float uPx; varying float vA;
        void main(){ vec3 box = vec3(40.0, 50.0, 18.0); vec3 p = position * box;
          p.y -= uTime * (0.25 + position.x * 0.3); p.x += sin(uTime * 0.3 + position.z * 30.0) * 0.6;
          vec3 w = mod(p - uCam + box * 0.5, box) - box * 0.5 + uCam; w.z = position.z * box.z - 12.0;
          vec4 mv = modelViewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;
          float d = -mv.z; vA = smoothstep(42.0, 8.0, d); gl_PointSize = uPx * (1.2 + position.y * 2.2) * (14.0 / d); }`,
      fragmentShader: `uniform vec3 uColor; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)) * vA * 0.55; gl_FragColor = vec4(uColor, a); }`,
    });
    this.snow = new THREE.Points(g, m);
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  // ---------------------------------------------------------------- gates between zones
  // Each zone's floor is sealed by rock until its boss falls; then a pressure curtain remains until
  // the creature's "Cuerpo abisal" mutation is high enough for the next zone.
  buildGates(state) {
    for (const gt of this.gates) this.scene.remove(gt.mesh);
    this.gates = [];
    ZONES.forEach((Z, i) => {
      if (i === ZONES.length - 1) return;
      const bossDone = !!state.bosses[Z.boss];
      const pressureOk = (state.mut.pressure || 0) >= ZONES[i + 1].pressure;
      if (bossDone && pressureOk) return;
      const kind = bossDone ? 'pressure' : 'rock';
      let mesh;
      if (kind === 'rock') {
        const L = [];
        for (let k = 0; k < 18; k++) L.push(new THREE.DodecahedronGeometry(1.6 + rnd() * 1.4, 0).translate(-WORLD_HALF_W - 2 + k * 2.1, (rnd() - 0.5) * 1.2, -1 + (rnd() - 0.5) * 3));
        mesh = new THREE.Mesh(mergeGeometries(L), new THREE.MeshStandardMaterial({ color: new THREE.Color(Z.wall[1]).multiplyScalar(0.8), roughness: 1, flatShading: true }));
      } else {
        mesh = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_HALF_W * 2 + 6, 3), new THREE.MeshBasicMaterial({ color: 0x6ad8ff, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      }
      mesh.position.set(0, Z.bottom, 0);
      this.scene.add(mesh);
      this.gates.push({ y: Z.bottom, kind, zone: i, mesh });
    });
  }

  // Deepest y the creature may reach right now.
  floorY() {
    let f = ZONES[ZONES.length - 1].bottom + 3;
    for (const g of this.gates) f = Math.max(f, g.y + 1.2);
    return f;
  }

  // ---------------------------------------------------------------- per-frame look
  update(dt, camY, camPos) {
    const zi = zoneIndexAt(camY), Z = ZONES[zi], N = ZONES[Math.min(ZONES.length - 1, zi + 1)];
    const k = THREE.MathUtils.clamp((Z.top - camY) / (Z.top - Z.bottom), 0, 1);
    const blend = THREE.MathUtils.smoothstep(k, 0.7, 1);
    const water = this._c.set(Z.water).lerp(this._c2.set(Z.deep), k).lerp(this._c2.set(N.water), blend * 0.6);
    this.scene.background.copy(water);
    this.fog.color.copy(water);
    this.fog.density = THREE.MathUtils.lerp(Z.fog, N.fog, blend);
    const light = THREE.MathUtils.lerp(Z.light, N.light, blend);
    this.hemi.intensity = 0.25 + light * 1.1;
    this.hemi.color.copy(water).lerp(this._c2.set(0xffffff), 0.55);
    this.sun.intensity = THREE.MathUtils.lerp(Z.sun, N.sun, blend) * 1.4;
    this.sun.position.set(camPos.x + 3, camY + 20, 8);
    this.sun.target.position.set(camPos.x, camY, 0);
    const rayK = THREE.MathUtils.lerp(Z.rays, N.rays, blend);
    for (const r of this.rays) {
      r.position.y = Math.max(camY, -60) - 10;
      r.material.opacity = (0.1 + 0.08 * Math.sin(shared.time.value * 0.4 + r.userData.phase)) * rayK;
      r.visible = rayK > 0.01;
    }
    this.surface.visible = this.sunGlow.visible = camY > -45;
    const sm = this.snow.material.uniforms;
    sm.uCam.value.copy(camPos);
    sm.uColor.value.set(zi >= 3 ? 0x9fd8ff : 0xffffff);
    for (const g of this.gates) if (g.kind === 'pressure') g.mesh.material.opacity = 0.18 + 0.1 * Math.sin(shared.time.value * 3);
    return { zone: zi, light };
  }
}
