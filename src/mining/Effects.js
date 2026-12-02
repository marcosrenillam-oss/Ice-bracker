// Pooled visual effects: ice fragments with simple physics, chip/dust particles and crack decals.
import * as THREE from 'three';
import { makeCrackTextures, makeGlowTexture } from '../render/materials.js';

const MAX_FRAG = 160;
const MAX_PART = 700;
const MAX_DECAL = 28;

export class Effects {
  constructor(scene, field, envMap) {
    this.scene = scene;
    this.field = field;
    // --- fragments
    const fg = new THREE.IcosahedronGeometry(1, 0);
    const fm = new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0, flatShading: true, envMap, envMapIntensity: 1.2 });
    this.frag = new THREE.InstancedMesh(fg, fm, MAX_FRAG);
    this.frag.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.frag.frustumCulled = false;
    this.frag.castShadow = false;
    this.fragData = [];
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_FRAG; i++) {
      this.frag.setMatrixAt(i, m);
      this.frag.setColorAt(i, new THREE.Color(1, 1, 1));
      this.fragData.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 0.1, max: 1 });
    }
    scene.add(this.frag);
    this.fragHead = 0;

    // --- particles (chips, powder, sparks)
    const pg = new THREE.BufferGeometry();
    this.pPos = new Float32Array(MAX_PART * 3);
    this.pCol = new Float32Array(MAX_PART * 4);
    this.pSize = new Float32Array(MAX_PART);
    for (let i = 0; i < MAX_PART; i++) this.pPos[i * 3 + 1] = -999;
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aColor', new THREE.BufferAttribute(this.pCol, 4).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage));
    const pm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTex: { value: makeGlowTexture(64) }, uScale: { value: window.innerHeight * 0.5 } },
      vertexShader: /* glsl */ `
        attribute vec4 aColor; attribute float aSize; varying vec4 vC; uniform float uScale;
        void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uScale / max(-mv.z, 0.1); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; varying vec4 vC;
        void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vC.rgb, vC.a * t.a); }`,
    });
    this.points = new THREE.Points(pg, pm);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.parts = [];
    for (let i = 0; i < MAX_PART; i++) this.parts.push({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), c: [1, 1, 1], s: 0.1, g: 1, drag: 1 });
    this.partHead = 0;

    // --- crack decals
    this.crackTex = makeCrackTextures();
    this.decals = [];
    const dg = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < MAX_DECAL; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, opacity: 0.9, fog: true,
      });
      const d = new THREE.Mesh(dg, mat);
      d.visible = false;
      d.renderOrder = 2;
      scene.add(d);
      this.decals.push({ mesh: d, life: 0, fade: 0 });
    }
    this.decalHead = 0;
    this._c = new THREE.Color();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._n = { x: 0, y: 0, z: 0 };
  }

  resize() { this.points.material.uniforms.uScale.value = (window.visualViewport ? window.visualViewport.height : window.innerHeight) * 0.5; }

  spawnFragments(pos, normal, color, count, size = 0.09, speed = 4) {
    for (let i = 0; i < count; i++) {
      const f = this.fragData[this.fragHead];
      const idx = this.fragHead;
      this.fragHead = (this.fragHead + 1) % MAX_FRAG;
      f.life = f.max = 1.6 + Math.random() * 1.2;
      f.p.set(pos.x + (Math.random() - 0.5) * 0.4, pos.y + (Math.random() - 0.5) * 0.4, pos.z + (Math.random() - 0.5) * 0.4);
      f.v.set(normal.x + (Math.random() - 0.5) * 1.6, normal.y + Math.random() * 1.2, normal.z + (Math.random() - 0.5) * 1.6).multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      f.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      f.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      f.s = size * (0.5 + Math.random() * 1.0);
      this._c.set(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
      this.frag.setColorAt(idx, this._c);
    }
    this.frag.instanceColor.needsUpdate = true;
  }

  spawnParticles(pos, normal, color, count, opts = {}) {
    const { speed = 2.5, size = 0.06, life = 0.8, gravity = 1, spread = 1.2, drag = 2.5, alpha = 0.9 } = opts;
    this._c.set(color);
    for (let i = 0; i < count; i++) {
      const p = this.parts[this.partHead];
      this.partHead = (this.partHead + 1) % MAX_PART;
      p.life = p.max = life * (0.6 + Math.random() * 0.8);
      p.p.set(pos.x, pos.y, pos.z);
      p.v.set(normal.x + (Math.random() - 0.5) * spread, normal.y + (Math.random() - 0.3) * spread, normal.z + (Math.random() - 0.5) * spread)
        .multiplyScalar(speed * (0.3 + Math.random()));
      p.c = [this._c.r, this._c.g, this._c.b, alpha];
      p.s = size * (0.6 + Math.random() * 0.9);
      p.g = gravity; p.drag = drag;
    }
  }

  // Crack decal at a hit point; stage 0..2 picks the crack texture.
  crack(pos, normal, stage, size) {
    // reuse a decal near the same spot
    let d = this.decals.find((x) => x.life > 0 && x.mesh.position.distanceToSquared(pos) < 0.09);
    if (!d) { d = this.decals[this.decalHead]; this.decalHead = (this.decalHead + 1) % MAX_DECAL; }
    const m = d.mesh;
    m.visible = true;
    m.position.set(pos.x + normal.x * 0.02, pos.y + normal.y * 0.02, pos.z + normal.z * 0.02);
    this._v.set(normal.x, normal.y, normal.z);
    m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP.clone().set(0, 0, 1), this._v);
    if (!d.spin) d.spin = Math.random() * 6.28;
    m.rotateZ(d.spin);
    m.scale.setScalar(size);
    m.material.map = this.crackTex[Math.min(2, stage)];
    m.material.opacity = 0.95;
    d.life = 40;
    d.fade = 0;
  }

  clearCracks(pos, radius) {
    const r2 = radius * radius;
    for (const d of this.decals) if (d.life > 0 && d.mesh.position.distanceToSquared(pos) < r2) { d.life = 0.25; d.fade = 0.25; d.spin = 0; }
  }

  update(dt) {
    const f = this.field;
    // fragments
    let any = false;
    for (let i = 0; i < MAX_FRAG; i++) {
      const d = this.fragData[i];
      if (d.life <= 0) continue;
      any = true;
      d.life -= dt;
      d.v.y -= 16 * dt;
      d.p.addScaledVector(d.v, dt);
      if (f.sample(d.p.x, d.p.y, d.p.z) > -d.s * 0.5) {
        f.normal(d.p.x, d.p.y, d.p.z, this._n);
        const vn = d.v.x * this._n.x + d.v.y * this._n.y + d.v.z * this._n.z;
        if (vn < 0) {
          d.v.x -= 1.5 * vn * this._n.x; d.v.y -= 1.5 * vn * this._n.y; d.v.z -= 1.5 * vn * this._n.z;
          d.v.multiplyScalar(0.45);
          d.w.multiplyScalar(0.5);
        }
        d.p.x += this._n.x * 0.02; d.p.y += this._n.y * 0.02; d.p.z += this._n.z * 0.02;
      }
      d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
      const k = d.life <= 0 ? 0 : Math.min(1, d.life / 0.5);
      this._q.setFromEuler(d.r);
      this._v.setScalar(d.s * k);
      this._m.compose(d.p, this._q, this._v);
      this.frag.setMatrixAt(i, this._m);
    }
    if (any) this.frag.instanceMatrix.needsUpdate = true;

    // particles
    const P = this.pPos, C = this.pCol, S = this.pSize;
    for (let i = 0; i < MAX_PART; i++) {
      const p = this.parts[i];
      if (p.life <= 0) { if (S[i] !== 0) { S[i] = 0; P[i * 3 + 1] = -999; } continue; }
      p.life -= dt;
      p.v.y -= 9 * p.g * dt;
      p.v.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.p.addScaledVector(p.v, dt);
      P[i * 3] = p.p.x; P[i * 3 + 1] = p.p.y; P[i * 3 + 2] = p.p.z;
      const k = Math.max(0, p.life / p.max);
      C[i * 4] = p.c[0]; C[i * 4 + 1] = p.c[1]; C[i * 4 + 2] = p.c[2]; C[i * 4 + 3] = p.c[3] * Math.min(1, k * 2);
      S[i] = p.s * (0.6 + 0.4 * k);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;

    for (const d of this.decals) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.fade > 0 || d.life < 1) d.mesh.material.opacity = Math.max(0, Math.min(d.life, 1)) * 0.95;
      if (d.life <= 0) { d.mesh.visible = false; d.spin = 0; }
    }
  }
}
