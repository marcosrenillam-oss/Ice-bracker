// The player's creature: a chain of body segments that follows the head, so it swims like a real fish.
// Every mutation adds visible anatomy (jaws, fins, tail, eyes, photophores, shell, spikes, tentacles).
import * as THREE from 'three';
import { glowTexture } from './models.js';

const SEG = 7, RINGS = 30, RAD = 16;

export class Creature {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.points = [];
    this.dirs = [];
    this.size = 0.5;
    this.bite = 0;
    this.t = 0;
    this.light = new THREE.PointLight(0x9fe8ff, 0, 10, 1.6);
    scene.add(this.light);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x6ff0ff, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(this.halo);
  }

  // Rebuild all meshes for the current size, skin and mutation levels.
  build(size, skin, m) {
    this.size = size; this.skin = skin; this.m = m;
    for (const o of [...this.group.children]) { this.group.remove(o); o.traverse((c) => { if (c.geometry) c.geometry.dispose(); }); }
    this.tentacles = [];
    const body = new THREE.Color(skin.body), belly = new THREE.Color(skin.belly), glow = new THREE.Color(skin.glow);
    const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1, emissive: glow, emissiveIntensity: 0.12 + 0.05 * m.glow });
    const finMat = new THREE.MeshStandardMaterial({ color: body.clone().lerp(glow, 0.35), roughness: 0.3, transparent: true, opacity: 0.85, side: THREE.DoubleSide, emissive: glow, emissiveIntensity: 0.12 + m.glow * 0.08 });
    const glowMat = new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 2.5 });
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xf2ecdc, roughness: 0.4 });
    const shellMat = new THREE.MeshStandardMaterial({ color: body.clone().multiplyScalar(0.55).lerp(new THREE.Color(0x8aa0b8), 0.3), roughness: 0.25, metalness: 0.35 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: glow, emissiveIntensity: m.eyes >= 3 ? 1.4 : 0.05, roughness: 0.1 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x020306, roughness: 0.1 });
    const tentMat = new THREE.MeshStandardMaterial({ color: belly.clone().lerp(glow, 0.5), emissive: glow, emissiveIntensity: 0.5, transparent: true, opacity: 0.8 });
    this.mats = { bodyMat, finMat, glowMat };

    this.segs = [];
    this.buildTube(body, belly, bodyMat);
    for (let i = 0; i <= SEG; i++) {
      const head = i === 0;
      const r = [1, 0.96, 0.9, 0.82, 0.72, 0.6, 0.48, 0.36][i];
      // segments are anchors for anatomy; the skin itself is one continuous tube (see buildTube)
      const mesh = new THREE.Group();
      mesh.userData.r = r;
      this.group.add(mesh);
      this.segs.push(mesh);
      // pressure: dark armoured ridges along the spine
      if (m.pressure && !head && i < SEG) for (let k = 0; k < Math.min(m.pressure, 3); k++) {
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.6), shellMat);
        ridge.position.set(-0.2 + k * 0.18, 0.8, 0); mesh.add(ridge);
      }
      // shell plates
      if (m.shell && !head && i <= 1 + m.shell) {
        const plate = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1.05, 0.7, 0.9), shellMat);
        plate.position.y = 0.08; mesh.add(plate);
      }
      // spikes
      if (m.spikes && !head && i <= m.spikes + 2) for (const s of [1, -1]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55 + m.spikes * 0.12, 6), boneMat);
        sp.position.set(-0.1, s * 0.85, 0); if (s < 0) sp.rotation.z = Math.PI; mesh.add(sp);
      }
      // photophores
      if (m.glow && !head && i <= m.glow + 2) for (const z of [0.68, -0.68]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.11 + m.glow * 0.015, 8, 6), glowMat);
        dot.position.set(0, -0.25, z); mesh.add(dot);
      }
    }
    const head = this.segs[0];
    // eyes
    const eyeR = 0.2 + m.eyes * 0.04;
    const eyeList = m.eyes >= 5 ? [[0.55, 0.35], [0.15, 0.48]] : [[0.5, 0.3]];
    for (const [ex, ey] of eyeList) for (const z of [0.6, -0.6]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(eyeR, 12, 10), eyeMat); e.position.set(ex, ey, z); head.add(e);
      const p = new THREE.Mesh(new THREE.SphereGeometry(eyeR * 0.55, 10, 8), pupilMat); p.position.set(ex + eyeR * 0.25, ey, z + Math.sign(z) * eyeR * 0.6); head.add(p);
    }
    // jaws
    this.jaws = [];
    const jl = 0.45 + m.jaws * 0.12;
    for (const s of [1, -1]) {
      const jaw = new THREE.Group(); jaw.position.set(0.95, s * 0.12, 0); head.add(jaw);
      const j = new THREE.Mesh(new THREE.ConeGeometry(0.22 + m.jaws * 0.03, jl, 8).rotateZ(-Math.PI / 2).translate(jl / 2, 0, 0), bodyMat); jaw.add(j);
      for (let k = 0; k < 1 + m.jaws; k++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16 + m.jaws * 0.02, 4), boneMat);
        tooth.position.set(0.12 + (k / (1 + m.jaws)) * jl * 0.85, -s * 0.12, 0); if (s > 0) tooth.rotation.z = Math.PI; jaw.add(tooth);
      }
      this.jaws.push(jaw);
    }
    // fins
    const fs = 0.8 + m.fins * 0.24;
    const finShape = (pts) => { const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) sh.lineTo(q[0], q[1]); sh.closePath(); return new THREE.ShapeGeometry(sh); };
    this.pecs = [];
    for (const z of [0.55, -0.55]) {
      const f = new THREE.Mesh(finShape([[0, 0], [-0.9 * fs, -0.8 * fs], [-0.3 * fs, -0.15 * fs]]), this.mats.finMat);
      f.position.set(-0.1, -0.35, z); this.segs[1].add(f); this.pecs.push(f);
    }
    { const k = m.fins >= 2 ? 1 : 0.6; const d = new THREE.Mesh(finShape([[0.5, 0], [-0.5 * fs * k, 0.95 * fs * k], [-0.9 * fs * k, 0]]), this.mats.finMat); d.position.y = 0.72; this.segs[2].add(d); }
    if (m.fins >= 4) { const d = new THREE.Mesh(finShape([[0.3, 0], [-0.5 * fs, -0.8 * fs], [-0.7 * fs, 0]]), this.mats.finMat); d.position.y = -0.7; this.segs[3].add(d); }
    // tail
    const ts = 0.8 + m.tail * 0.28;
    const tail = new THREE.Mesh(finShape(m.tail >= 3
      ? [[0.2, 0], [-1.3 * ts, 1.1 * ts], [-0.8 * ts, 0], [-1.3 * ts, -1.1 * ts]]
      : [[0.2, 0], [-1.1 * ts, 0.75 * ts], [-0.9 * ts, 0], [-1.1 * ts, -0.75 * ts]]), this.mats.finMat);
    tail.position.x = -0.7; tail.scale.setScalar(1.35); this.segs[SEG].add(tail);
    this.tail = tail;
    if (m.tail >= 4) for (const s of [1, -1]) { const g = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), glowMat); g.position.set(-1.2 * ts, s * 1.0 * ts, 0); tail.add(g); }
    // tentacles: free chains that trail behind the head
    for (let k = 0; k < m.tentacles * 2; k++) {
      const chain = [];
      for (let q = 0; q < 6; q++) {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), q === 5 ? glowMat : tentMat);
        this.group.add(mesh); chain.push({ mesh, p: new THREE.Vector3() });
      }
      this.tentacles.push({ chain, side: k % 2 ? 1 : -1, off: (k >> 1) * 0.25 });
    }
    // light: eyes widen the visible radius, photophores make it bright
    this.light.color.set(skin.glow);
    this.halo.material.color.set(skin.glow);
    this.visionR = 6 + m.eyes * 3 + m.glow * 2;
    this.lightI = 0.5 + m.glow * 1.4 + m.eyes * 0.4;
    this.applyScale();
  }

  // A smooth tapered body (nose to tail) whose rings follow the spine every frame.
  buildTube(body, belly, mat) {
    const n = RINGS * (RAD + 1) + 2;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [];
    const tmp = new THREE.Color(), dark = body.clone().multiplyScalar(0.62);
    for (let k = 0; k < RINGS; k++) for (let j = 0; j <= RAD; j++) {
      const c = Math.cos((j / RAD) * Math.PI * 2);
      tmp.copy(body).lerp(belly, THREE.MathUtils.smoothstep(-c, -0.15, 0.75));
      if (c > 0.55) tmp.lerp(dark, (c - 0.55) * 1.6);
      col.set([tmp.r, tmp.g, tmp.b], (k * (RAD + 1) + j) * 3);
    }
    const nose = n - 2, tail = n - 1;
    col.set([body.r, body.g, body.b], nose * 3); col.set([dark.r, dark.g, dark.b], tail * 3);
    for (let k = 0; k < RINGS - 1; k++) for (let j = 0; j < RAD; j++) {
      const a = k * (RAD + 1) + j, b = a + RAD + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    for (let j = 0; j < RAD; j++) { idx.push(nose, j + 1, j); const L = (RINGS - 1) * (RAD + 1); idx.push(tail, L + j, L + j + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    this.tube = new THREE.Mesh(g, mat);
    this.tube.frustumCulled = false;
    this.group.add(this.tube);
  }

  updateTube(flip) {
    const P = this.points, s = this.size, pos = this.tube.geometry.attributes.position.array;
    const d0 = this.dirs[0], hx = Math.cos(d0), hy = Math.sin(d0);
    const u0 = 1 / (SEG + 1);
    let cx = 0, cy = 0, tx = 1, ty = 0, fx = hx, fy = hy, ex = 0, ey = 0;
    for (let k = 0; k < RINGS; k++) {
      const u = k / (RINGS - 1), f = u * (SEG + 1) - 1;
      if (f < 0) { const q = -f; cx = P[0].x + hx * s * 1.2 * q; cy = P[0].y + hy * s * 1.2 * q; tx = hx; ty = hy; }
      else {
        const i = Math.min(SEG - 1, Math.floor(f)), r = f - i, A = P[i], B = P[i + 1];
        cx = A.x + (B.x - A.x) * r; cy = A.y + (B.y - A.y) * r;
        tx = A.x - B.x; ty = A.y - B.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        if (i === 0 && r < 0.5) { const w = r * 2; tx = hx * (1 - w) + tx * w; ty = hy * (1 - w) + ty * w; const l2 = Math.hypot(tx, ty) || 1; tx /= l2; ty /= l2; }
      }
      if (k === 0) { fx = tx; fy = ty; }
      ex = tx; ey = ty;
      const R = s * (u < u0 ? 0.32 + 0.68 * Math.sin((u / u0) * Math.PI / 2) : 1 - 0.8 * Math.pow((u - u0) / (1 - u0), 1.25));
      const nx = -ty * flip, ny = tx * flip;
      for (let j = 0; j <= RAD; j++) {
        const th = (j / RAD) * Math.PI * 2, o = (k * (RAD + 1) + j) * 3;
        const a = Math.cos(th) * R * 0.88, z = -flip * Math.sin(th) * R * 0.76;
        pos[o] = cx + nx * a; pos[o + 1] = cy + ny * a; pos[o + 2] = z;
      }
    }
    const nose = (RINGS * (RAD + 1)) * 3, tail = nose + 3;
    pos[nose] = P[0].x + hx * s * 1.2 + fx * s * 0.18; pos[nose + 1] = P[0].y + hy * s * 1.2 + fy * s * 0.18; pos[nose + 2] = 0;
    pos[tail] = cx - ex * s * 0.12; pos[tail + 1] = cy - ey * s * 0.12; pos[tail + 2] = 0;
    const g = this.tube.geometry;
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
  }

  applyScale() {
    const s = this.size;
    this.segs.forEach((m) => m.scale.setScalar(s * m.userData.r));
    for (const t of this.tentacles) t.chain.forEach((c, q) => c.mesh.scale.setScalar(s * (0.1 - q * 0.012)));
    this.halo.scale.setScalar(s * 7);
  }

  reset(pos) {
    this.points = []; this.dirs = [];
    for (let i = 0; i <= SEG; i++) { this.points.push(new THREE.Vector3(pos.x - i * this.size * 0.7, pos.y, 0)); this.dirs.push(0); }
    for (const t of this.tentacles || []) for (const c of t.chain) c.p.copy(pos);
  }

  update(dt, pos, vel, opts = {}) {
    if (!this.points.length) this.reset(pos);
    this.t += dt;
    const s = this.size, sp = s * 0.5;
    this.points[0].copy(pos);
    const speed = vel.length();
    const wave = Math.min(1, speed / 4 + 0.25);
    for (let i = 1; i <= SEG; i++) {
      const a = this.points[i - 1], b = this.points[i];
      const d = b.distanceTo(a);
      if (d > sp) b.lerp(a, (d - sp) / d);
      // lateral undulation travelling down the body
      b.y += Math.sin(this.t * (6 + speed) - i * 0.9) * s * 0.025 * wave * i * 0.3;
    }
    const heading = speed > 0.2 ? Math.atan2(vel.y, vel.x) : this.dirs[0];
    this.dirs[0] = lerpAngle(this.dirs[0], heading, Math.min(1, dt * 10));
    const flip = Math.cos(this.dirs[0]) < 0 ? -1 : 1;
    for (let i = 0; i <= SEG; i++) {
      const m = this.segs[i];
      m.position.copy(this.points[i]);
      const ang = i === 0 ? this.dirs[0] : Math.atan2(this.points[i - 1].y - this.points[i].y, this.points[i - 1].x - this.points[i].x);
      m.rotation.set(0, 0, ang);
      m.scale.y = Math.abs(m.scale.y) * flip;
    }
    this.updateTube(flip);
    // bite animation (jaws snap open then shut)
    this.bite = Math.max(0, this.bite - dt * 4);
    const open = Math.sin(Math.min(1, this.bite) * Math.PI) * 0.7 + (opts.hungry ? 0.12 : 0.05) * (1 + Math.sin(this.t * 3));
    if (this.jaws) { this.jaws[0].rotation.z = open; this.jaws[1].rotation.z = -open; }
    if (this.pecs) this.pecs.forEach((f, k) => { f.rotation.x = Math.sin(this.t * (5 + speed * 2) + k) * 0.5; });
    if (this.tail) this.tail.rotation.y = Math.sin(this.t * (7 + speed * 2)) * 0.5;
    // tentacles
    for (const t of this.tentacles) {
      let prev = this.points[1].clone(); prev.y += -t.side * s * 0.4; prev.x -= t.off * s;
      t.chain.forEach((c, q) => {
        const tgt = prev.clone();
        const d = c.p.distanceTo(tgt);
        const L = s * 0.32;
        if (d > L) c.p.lerp(tgt, (d - L) / d);
        c.p.y += Math.sin(this.t * 3 + q + t.side) * 0.01 * s - dt * 0.4 * s;
        c.mesh.position.copy(c.p);
        prev = c.p;
      });
    }
    this.light.position.set(pos.x, pos.y, 2 + s);
    this.light.intensity = this.lightI * (opts.lightK ?? 1);
    this.light.distance = this.visionR * (opts.lightK ?? 1) + s * 2;
    this.halo.position.set(pos.x, pos.y, -0.5);
    this.halo.material.opacity = 0.12 + this.m.glow * 0.05 + (opts.flash || 0);
    this.mats.bodyMat.emissiveIntensity = 0.06 + 0.04 * this.m.glow + (opts.flash || 0) * 2;
  }

  snap() { this.bite = 1; }
}

function lerpAngle(a, b, t) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * t; }
