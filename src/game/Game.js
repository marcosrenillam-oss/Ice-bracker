// Owns the renderer, the three scenes (garage, drive, service), input routing and the day loop.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Audio } from '../engine/audio.js';
import { loadSettings, saveSettings } from '../engine/save.js';
import { onViewport } from '../engine/viewport.js';
import { State } from './state.js';
import { RECIPES, INGREDIENTS, districtById } from './data.js';
import { Truck } from './truck.js';
import { dish, piece } from './food.js';
import { Home } from './home.js';
import { Drive } from './drive.js';
import { Service } from './service.js';
import { loadPets } from './customer.js';
import { loadAssets } from './assets.js';
import { haptic } from '../engine/haptics.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.settings = loadSettings();
    this.state = new State();
    this.audio = new Audio();
    this.audio.setVolumes(this.settings);
    this.mode = 'boot';
    this.icons = {};
  }

  async init(progress) {
    progress(0.1, 'Afilando cuchillos…');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const pmrem = new THREE.PMREMGenerator(r);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.composer = new EffectComposer(r);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.45, 1.02);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    await this.frame();
    progress(0.2, 'Llamando a los clientes…');
    await Promise.all([loadPets((k) => progress(0.2 + k * 0.1, 'Llamando a los clientes…')), loadAssets()]);
    progress(0.35, 'Lavando el arroz…');
    this.truck = new Truck(this.state.d.tier || 0); this.truck.apply(this.state.look());
    this.garage = this.home = new Home(this); this.home.scene.environment = this.envMap; this.home.scene.environmentIntensity = 0.35; this.home.env.envBase = 0.35; this.home.env.k = -1; this.home.env.setTime(0.22);
    this.home.interior.scene.environment = this.envMap; this.home.interior.scene.environmentIntensity = 0.4;
    await this.frame();
    progress(0.5, 'Cortando pescado…');
    this.drive = new Drive(this); this.drive.scene.environment = this.envMap; this.drive.scene.environmentIntensity = 0.3; this.drive.env.envBase = 0.3; this.drive.env.k = -1;
    this.service = new Service(this); this.service.scene.environment = this.envMap; this.service.scene.environmentIntensity = 0.35; this.service.env.envBase = 0.35; this.service.env.k = -1;
    await this.frame();
    progress(0.7, 'Emplatando…');
    this.makeIcons();
    await this.frame();
    progress(0.9, 'Abriendo la persiana…');
    onViewport((w, h) => this.resize(w, h));
    this.bindInput();
    this.clock = new THREE.Timer();
    r.setAnimationLoop(() => this.tick());
    // warm up shaders for each scene once
    this.goGarage(true);
    for (const s of [this.service, this.drive, this.home.interior]) { try { r.compile(s.scene, s.camera); } catch { /* fine */ } }
    progress(1, '¡Listo!');
  }
  frame() { return new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0))); }

  // Render every dish and ingredient once to a small picture for the UI.
  makeIcons() {
    const size = 160, r = this.renderer;
    const rt = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace });
    const scene = new THREE.Scene(); scene.environment = this.envMap; scene.environmentIntensity = 0.6;
    scene.add(new THREE.HemisphereLight('#ffffff', '#c9b8a0', 1.6));
    const sun = new THREE.DirectionalLight('#fff6e8', 2.4); sun.position.set(2, 4, 3); scene.add(sun);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
    const buf = new Uint8Array(size * size * 4);
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d');
    const img = g.createImageData(size, size);
    const shoot = (obj, key, tilt = 0.75) => {
      scene.add(obj);
      const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
      const rad = Math.max(sz.x, sz.y, sz.z) * 0.62;
      const d = rad / Math.tan(THREE.MathUtils.degToRad(15));
      cam.position.set(c.x, c.y + Math.sin(tilt) * d, c.z + Math.cos(tilt) * d); cam.lookAt(c);
      r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, cam);
      r.readRenderTargetPixels(rt, 0, 0, size, size, buf);
      for (let y = 0; y < size; y++) img.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      g.putImageData(img, 0, 0);
      this.icons[key] = cv.toDataURL('image/png');
      scene.remove(obj);
    };
    for (const id of Object.keys(RECIPES)) shoot(dish(id), id, RECIPES[id].kind === 'station' ? 0.6 : 0.85);
    for (const id of Object.keys(INGREDIENTS)) { const p = piece(id); if (id === 'rice') p.scale.set(1, 1.6, 1); shoot(p, id, 0.9); }
    r.setRenderTarget(null); r.setClearColor(0x000000, 1);
    rt.dispose();
  }

  resize(w, h) {
    this.w = w; this.h = h;
    const q = this.settings.quality;
    const cap = q === 'low' ? 1 : q === 'medium' ? 1.5 : q === 'high' ? 2.5 : Math.min(2, window.devicePixelRatio > 2.5 ? 1.75 : 2);
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.composer.setPixelRatio(dpr); this.composer.setSize(w, h);
    this.renderer.shadowMap.enabled = q !== 'low';
    this.bloomOn = q !== 'low';
    for (const s of [this.garage, this.drive, this.service]) s?.layout(w, h);
    if (this.ui?.tab) requestAnimationFrame(() => this.ui.applyFocus()); // the panel changed shape: reframe
  }

  renderScene(scene, camera) {
    if (this.bloomOn) { this.renderPass.scene = scene; this.renderPass.camera = camera; this.composer.render(); }
    else this.renderer.render(scene, camera);
  }

  tick() {
    this.clock.update(); const dt = Math.min(0.05, this.clock.getDelta());
    this.step(dt);
  }
  step(dt) {
    if (this.mode === 'garage') this.garage.update(dt);
    else if (this.mode === 'drive') this.drive.update(dt);
    else if (this.mode === 'service') this.service.update(dt);
    this.ui?.update(dt);
  }

  vibrate(ms) { if (this.settings.vibrate) haptic(ms); }
  setSettings(s) {
    Object.assign(this.settings, s); saveSettings(this.settings); this.audio.setVolumes(this.settings);
    if (s.quality) this.resize(this.w, this.h);
  }
  applyPaint(m) { m.color.copy(this.truck.paint.color); }

  // ---------------- flow ----------------
  setMode(m) {
    for (const [k, s] of [['garage', this.garage], ['drive', this.drive], ['service', this.service]]) if (k !== m && this.mode === k) s.stop();
    this.mode = m;
    this.ui?.setMode(m);
  }
  goGarage(first) {
    this.setMode('garage'); this.garage.start(this.truck);
    this.bloom.strength = 0.25;
  }
  // Pay fuel, then drive to the district.
  startDay(districtId) {
    const d = districtById(districtId);
    if (!this.state.unlocked(d)) { this.ui.toast('Ese barrio no está abierto hoy'); return; }
    if (d.fuel && !this.state.spend(d.fuel)) { this.ui.toast('No te llega para la gasolina'); return; }
    this.state.d.district = d.id;
    if (this.state.buff() === 'fish' && this.state.d.fishBuffDay !== this.state.d.day) {
      this.state.d.fishBuffDay = this.state.d.day;
      const fish = this.state.neededIngredients().filter((i) => ['salmon', 'tuna', 'eel', 'shrimp'].includes(i));
      for (let i = 0; i < 4 && fish.length; i++) { const f = fish[i % fish.length]; this.state.d.stock[f] = Math.min(this.state.cap(), (this.state.d.stock[f] || 0) + 1); }
    }
    this.state.save();
    this.audio.play('honk');
    this.ui.fade(() => {
      this.setMode('drive');
      this.bloom.strength = d.night ? 0.6 : 0.18;
      this.drive.start(d, this.truck, (res) => this.arrive(d, res));
    });
  }
  skipDrive() { this.drive.skip(); }
  arrive(d, res) {
    this.state.earn(res.coins);
    for (const id of res.crates) this.state.d.stock[id] = Math.min(this.state.cap(), (this.state.d.stock[id] || 0) + 2);
    this.state.save();
    this.driveResult = res;
    this.ui.fade(() => {
      this.setMode('service');
      this.bloom.strength = d.night ? 0.6 : 0.2;
      this.service.start(d.id);
    });
  }
  endDay(stats) {
    const st = this.state;
    stats.nolost = stats.lost === 0 && stats.served > 0 ? 1 : 0;
    const goals = (st.d.goals || []).map((g) => ({ ...g, done: (stats[g.t] || 0) >= g.n }));
    let bonus = 0; for (const g of goals) if (g.done) bonus += g.reward;
    st.earn(bonus);
    stats.goals = goals; stats.bonus = bonus; stats.drive = this.driveResult;
    const ratio = stats.served / Math.max(1, stats.served + stats.lost);
    stats.stars = stats.served === 0 ? 0 : ratio >= 0.95 && stats.perfect >= stats.served * 0.5 ? 3 : ratio >= 0.75 ? 2 : 1;
    st.d.day++; st.d.tutorial = false; st.rollGoals(); st.save();
    this.audio.play(stats.stars >= 2 ? 'win' : 'goal');
    this.ui.summary(stats);
  }
  backToGarage() {
    this.ui.fade(() => { this.service.stop(); this.goGarage(); this.ui.showHub(); });
  }

  // ---------------- input ----------------
  bindInput() {
    const c = this.canvas;
    let start = null;
    c.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (start) return;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: e.timeStamp, vx: 0 };
      try { c.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    c.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.lx, dy = e.clientY - start.ly; start.vx = dx; start.lx = e.clientX; start.ly = e.clientY;
      if (this.mode === 'garage' && (start.dragging || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10)) { if (!start.dragging) { start.dragging = true; this.home.dragStart(start.x, start.y); } this.home.drag(dx, dy, e.clientX, e.clientY); }
      // a swipe on the board fires as soon as it is long enough, so cutting feels immediate
      if (this.mode === 'service' && !start.fired) {
        const ddx = e.clientX - start.x, ddy = e.clientY - start.y;
        if (Math.hypot(ddx, ddy) > 42) { start.fired = true; this.service.swipe(ddx, ddy, start.x, start.y); }
      }
      if (this.mode === 'drive' && !start.fired) {
        const ddx = e.clientX - start.x;
        if (Math.abs(ddx) > 30) { start.fired = true; this.drive.swipe(ddx, e.clientY - start.y); }
      }
    });
    const end = (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y, dist = Math.hypot(dx, dy), dur = e.timeStamp - start.t;
      const s = start; start = null;
      if (this.mode === 'garage') { if (!s.dragging && dist < 14 && dur < 600) this.home.tap(e.clientX, e.clientY); else this.home.release(); return; }
      if (s.fired) return;
      if (dist < 14 && dur < 450) {
        if (this.mode === 'service') this.service.tap(e.clientX, e.clientY);
        else if (this.mode === 'drive') this.drive.tap(e.clientX);
      } else if (dist >= 14) {
        if (this.mode === 'service') this.service.swipe(dx, dy, s.x, s.y);
        else if (this.mode === 'drive') this.drive.swipe(dx, dy);
      }
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', (e) => { if (start && e.pointerId === start.id) { start = null; if (this.mode === 'garage') this.home.release(); } });
    // keyboard on a laptop: arrows / WASD walk Kiri around at home
    this.keys = {};
    const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };
    addEventListener('keydown', (e) => {
      if (e.target?.closest?.('input, textarea')) return;
      if (this.mode === 'drive') { if (e.key === 'ArrowLeft') this.drive.steer(-1); if (e.key === 'ArrowRight') this.drive.steer(1); }
      if (KEYS[e.key]) { this.keys[KEYS[e.key]] = true; if (this.mode === 'garage' && e.key.startsWith('Arrow')) e.preventDefault(); }
    });
    addEventListener('keyup', (e) => { if (KEYS[e.key]) this.keys[KEYS[e.key]] = false; });
    addEventListener('blur', () => { this.keys = {}; });
  }
}
