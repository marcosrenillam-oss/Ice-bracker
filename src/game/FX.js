// Visual effects: pooled additive particles (bubbles, eat bursts, sparks), shockwave rings,
// DNA pickups that drift and get magnetised to the player, and ink clouds.
import * as THREE from 'three';
import { glowTexture } from './models.js';

const N = 900;

export class FX {
  constructor(scene) {
    this.scene = scene;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.size = new Float32Array(N); this.alpha = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.uScale = { value: 600 };
    const m = new THREE.ShaderMaterial({
      uniforms: { uScale: this.uScale, uMap: { value: glowTexture() } },
      vertexShader: `attribute float aSize; attribute float aAlpha; varying vec3 vC; varying float vA;
        uniform float uScale;
        void main(){ vC = color; vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = aAlpha > 0.0 ? aSize * uScale / -mv.z : 0.0; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vC; varying float vA;
        void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb * 1.6, t.a * vA); }`,
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.p = Array.from({ length: N }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, s: 1, r: 1, g: 1, b: 1, grav: 0, drag: 1, fade: 1 }));
    this.next = 0;
    this.rings = [];
    this.pickups = [];
    this.inks = [];
    this.c = new THREE.Color();
    this.dnaTex = dnaTexture();
  }

  emit(at, o = {}) {
    const n = o.count || 10, c = this.c.set(o.color ?? 0xffffff);
    for (let i = 0; i < n; i++) {
      const p = this.p[this.next]; this.next = (this.next + 1) % N;
      const a = Math.random() * Math.PI * 2, sp = (o.speed ?? 3) * (0.3 + Math.random() * 0.7);
      p.x = at.x + (Math.random() - 0.5) * (o.spread ?? 0.3); p.y = at.y + (Math.random() - 0.5) * (o.spread ?? 0.3); p.z = (at.z ?? 0) + 0.3 + (Math.random() - 0.5) * 0.4;
      p.vx = Math.cos(a) * sp + (o.vx || 0); p.vy = Math.sin(a) * sp + (o.vy || 0);
      p.life = p.max = (o.life ?? 0.8) * (0.6 + Math.random() * 0.6);
      p.s = (o.size ?? 0.4) * (0.6 + Math.random() * 0.8);
      const v = o.vary ?? 0.15;
      p.r = c.r * (1 - v + Math.random() * v * 2); p.g = c.g * (1 - v + Math.random() * v * 2); p.b = c.b * (1 - v + Math.random() * v * 2);
      p.grav = o.grav ?? 0; p.drag = o.drag ?? 2.5; p.fade = o.alpha ?? 1;
    }
  }

  bubbles(at, size, n = 1) { this.emit(at, { count: n, color: 0xbff4ff, speed: 0.6, spread: size, size: 0.12 + size * 0.12, life: 1.6, grav: 2.2, drag: 1.2, alpha: 0.6, vary: 0 }); }

  ring(at, color, maxR, dur = 0.8, width = 0.5) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), m);
    mesh.position.set(at.x, at.y, 0.2);
    this.scene.add(mesh);
    const r = { mesh, t: 0, dur, maxR, r: 0, x: at.x, y: at.y, width, hit: false };
    this.rings.push(r);
    return r;
  }

  dna(at, value, burst = 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dnaTex, color: value >= 5 ? 0xffe46a : 0x7dffb0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set(at.x, at.y, 0.4);
    const sc = 0.7 + Math.min(1.2, value * 0.08);
    s.scale.setScalar(sc);
    this.scene.add(s);
    const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 2.5 * burst;
    this.pickups.push({ s, value, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, sc });
  }

  ink(at, r = 6) {
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x000000, transparent: true, opacity: 0.0, depthWrite: false }));
      s.position.set(at.x + (Math.random() - 0.5) * r, at.y + (Math.random() - 0.5) * r, 0.8 + Math.random());
      s.scale.setScalar(r * (0.8 + Math.random() * 0.8));
      s.material.blending = THREE.NormalBlending;
      this.scene.add(s);
      this.inks.push({ s, t: 0, dur: 5 + Math.random() * 2, vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5 });
    }
  }

  clearPickups() { for (const p of this.pickups) this.scene.remove(p.s); this.pickups = []; }

  // collect: callback(value) when a pickup touches the player
  update(dt, player, collect) {
    const P = this.p;
    for (let i = 0; i < N; i++) {
      const p = P[i];
      if (p.life <= 0) { this.alpha[i] = 0; continue; }
      p.life -= dt;
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const f = Math.max(0, p.life / p.max);
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.col[i * 3] = p.r; this.col[i * 3 + 1] = p.g; this.col[i * 3 + 2] = p.b;
      this.size[i] = p.s * (0.5 + 0.5 * f);
      this.alpha[i] = f * p.fade;
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.color.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = true;

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      const k = r.t / r.dur;
      r.r = r.maxR * (1 - Math.pow(1 - Math.min(1, k), 2));
      r.mesh.scale.setScalar(Math.max(0.01, r.r));
      r.mesh.material.opacity = 0.9 * (1 - k);
      if (k >= 1) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); this.rings.splice(i, 1); }
    }

    const mag = 3 + player.size * 2 + (player.magnet || 0);
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const d = this.pickups[i];
      d.t += dt;
      const dx = player.pos.x - d.s.position.x, dy = player.pos.y - d.s.position.y, l = Math.hypot(dx, dy) || 1;
      if (l < mag && d.t > 0.35) { const pull = (1 - l / mag) * 40 + 6; d.vx += (dx / l) * pull * dt; d.vy += (dy / l) * pull * dt; }
      d.vx *= 1 - 2 * dt; d.vy *= 1 - 2 * dt;
      d.vy += Math.sin(d.t * 2 + i) * 0.3 * dt;
      d.s.position.x += d.vx * dt; d.s.position.y += d.vy * dt;
      d.s.material.rotation += dt * 2;
      d.s.scale.setScalar(d.sc * (1 + 0.15 * Math.sin(d.t * 6)));
      if ((l < player.size + 0.5 && d.t > 0.2) || d.t > 25) {
        if (d.t <= 25) { collect(d.value, d.s.position); this.emit(d.s.position, { count: 8, color: 0x7dffb0, speed: 3, size: 0.3, life: 0.5 }); }
        this.scene.remove(d.s); d.s.material.dispose(); this.pickups.splice(i, 1);
      }
    }

    for (let i = this.inks.length - 1; i >= 0; i--) {
      const k = this.inks[i];
      k.t += dt;
      k.s.position.x += k.vx * dt; k.s.position.y += k.vy * dt;
      k.s.material.opacity = Math.min(1, k.t * 3) * Math.max(0, 1 - k.t / k.dur) * 0.85;
      k.s.scale.multiplyScalar(1 + dt * 0.15);
      if (k.t > k.dur) { this.scene.remove(k.s); k.s.material.dispose(); this.inks.splice(i, 1); }
    }
  }
}

function dnaTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.lineWidth = 3.2; g.strokeStyle = '#fff'; g.lineCap = 'round';
  for (const ph of [0, Math.PI]) { g.beginPath(); for (let y = 12; y <= 52; y += 2) { const x = 32 + Math.sin(y * 0.16 + ph) * 9; if (y === 12) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
  g.lineWidth = 2;
  for (let y = 15; y <= 50; y += 6) { g.beginPath(); g.moveTo(32 + Math.sin(y * 0.16) * 9, y); g.lineTo(32 + Math.sin(y * 0.16 + Math.PI) * 9, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
