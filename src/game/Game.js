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
import { Net } from '../engine/net.js';
import { Looks, LOOKS } from './looks.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.settings = loadSettings();
    this.state = new State();
    this.audio = new Audio();
    this.audio.setVolumes(this.settings);
    this.mode = 'boot';
    this.icons = {};
    this.net = new Net(this);
    this.state.onSave = () => this.net.pushState();
    this.bindNet();
  }

  async init(progress) {
    progress(0.1, 'Afilando cuchillos…');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    const pmrem = new THREE.PMREMGenerator(r);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    // the composer draws with anti-aliasing and keeps the scene's depth, which the styles trace outlines from
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
    rt.depthTexture = new THREE.DepthTexture(1, 1); rt.depthTexture.type = THREE.FloatType;
    this.composer = new EffectComposer(r, rt);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.45, 1.02);
    this.composer.addPass(this.bloom);
    this.outputPass = new OutputPass(); this.composer.addPass(this.outputPass);
    this.looks = new Looks(this);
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
    this.looks.apply(this.settings.look);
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
    this.applyRes();
    for (const s of [this.garage, this.drive, this.service]) s?.layout(w, h);
    if (this.ui?.tab) requestAnimationFrame(() => this.ui.applyFocus()); // the panel changed shape: reframe
  }

  // pixel density, anti-aliasing and effects for the quality setting (and, on 'auto', the measured frame rate)
  applyRes() {
    const { w, h } = this; if (!w) return;
    const q = this.settings.quality, max = this.dprMax();
    // phones start at 1.5× (sharp, and far lighter than 2× or 3×); 'auto' then adapts
    if (q === 'auto') { if (this.dyn == null) this.dyn = Math.min(max, matchMedia('(pointer: coarse)').matches ? 1.5 : 2); }
    const dpr = q === 'auto' ? Math.min(this.dyn, max) : max;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    // multisampling: dense screens need less of it (the ink outlines hide the rest)
    const samples = q === 'low' ? 0 : q === 'high' ? 4 : dpr >= 1.2 ? 2 : 4;
    for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) if (t.samples !== samples) { t.samples = samples; t.dispose(); }
    this.composer.setPixelRatio(dpr); this.composer.setSize(w, h);
    this.renderer.shadowMap.enabled = q !== 'low';
    this.bloomOn = q !== 'low';
    this.looks?.resize(w, h, dpr);
  }

  renderScene(scene, camera) {
    this.last = [scene, camera];
    // bloom only where it shows (night streets, neon); by day it costs a fifth of the frame for almost nothing
    const bloom = this.bloomOn && (this.settings.quality === 'high' || this.bloom.strength >= 0.4);
    this.bloom.enabled = bloom;
    if (bloom || this.looks.needsComposer) { this.looks.frame(scene, camera, this.clock?.getElapsed?.() || 0); this.composer.render(); }
    else this.renderer.render(scene, camera);
  }
  setLook(id) { this.looks.apply(id); this.setSettings({ look: this.looks.id }); }
  // a small picture of what's on screen in every style, for the picker
  lookShots() {
    if (!this.last) return {};
    const cur = this.looks.id, out = {}, c = document.createElement('canvas'), ctx = c.getContext('2d');
    c.width = 320; c.height = Math.round(320 * this.h / this.w);
    for (const id of LOOKS.map((l) => l.id)) {
      this.looks.apply(id); this.renderScene(...this.last);
      // the middle of the screen, closer, so the style shows
      const cw = this.canvas.width, ch = this.canvas.height;
      ctx.drawImage(this.canvas, cw * 0.22, ch * 0.2, cw * 0.56, ch * 0.56, 0, 0, c.width, c.height);
      out[id] = c.toDataURL('image/jpeg', 0.82);
    }
    this.looks.apply(cur); this.renderScene(...this.last);
    return out;
  }

  tick() {
    const now = performance.now(), raw = this.lastRaf ? now - this.lastRaf : 16.7; this.lastRaf = now;
    // learn the screen's refresh rate; on 120 Hz screens draw at a steady 60 (half the heat, no stutter when the phone warms up)
    if ((this.rafN = (this.rafN || 0) + 1) <= 90) { (this.rafS ||= []).push(raw); if (this.rafN === 90) { const v = this.rafS.slice(15).sort((a, b) => a - b); this.cap60 = v[v.length >> 1] < 10; } }
    if (this.cap60 && this.lastDraw && now - this.lastDraw < 12.5) return;
    const frameMs = this.lastDraw ? now - this.lastDraw : 16.7; this.lastDraw = now;
    this.clock.update(); const dt = Math.min(0.05, this.clock.getDelta());
    this.step(dt);
    this.watchPerf(frameMs);
  }
  // 'auto' quality: the resolution follows the frame rate. Too slow for a second → render fewer pixels;
  // steady 60 for a while → try a few more (waiting longer each time it had to step down, so it settles).
  watchPerf(ms) {
    if (this.settings.quality !== 'auto' || document.hidden || !this.w) return;
    const P = (this.perf ||= { acc: 0, n: 0, good: 0, wait: 3, settle: 2500 });
    if (P.settle > 0) { P.settle -= ms; return; } // just changed, or a new scene compiling its shaders
    if (ms > 150) return; // a hitch (loading, switching apps): not the steady cost
    P.acc += ms; P.n++;
    if (P.acc < 1000) return;
    const avg = P.acc / P.n; P.acc = 0; P.n = 0;
    const max = this.dprMax(), min = Math.max(Math.min(1, max), P.floor || 0);
    // did the last step down help? If not, the phone is capping the frame rate (battery saver), not
    // struggling with pixels: put the sharpness back and don't go below it again
    if (P.tried) { const t = P.tried; P.tried = null; if (avg > t.avg * 0.88) { P.floor = t.dyn; this.setDyn(t.dyn); return; } }
    if (avg > 20 && this.dyn > min + 0.01) { P.tried = { dyn: this.dyn, avg }; this.setDyn(Math.max(min, this.dyn - (avg > 28 ? 0.35 : 0.2))); P.good = 0; P.wait = Math.min(P.wait * 2, 60); }
    else if (avg < 17.6 && this.dyn < max - 0.01) { if (++P.good >= P.wait) { P.good = 0; this.setDyn(Math.min(max, this.dyn + 0.125)); } }
    else P.good = 0;
  }
  setDyn(d) { this.dyn = Math.round(d * 1000) / 1000; if (this.perf) this.perf.settle = 1500; this.applyRes(); }
  dprMax() {
    const q = this.settings.quality, dev = window.devicePixelRatio || 1;
    return q === 'low' ? 1 : q === 'medium' ? Math.min(dev, 1.5) : q === 'high' ? Math.min(dev, 2.5) : Math.min(dev, 2);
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
    if (this.perf) this.perf.settle = 2500; // the new scene compiles shaders: don't judge its first moments
    this.audio.setTrack?.(m === 'drive' ? 'drive' : m === 'service' ? (this.service.district?.festival ? 'festival' : this.service.district?.night ? 'night' : 'service') : this.home?.inHouse ? 'house' : 'home');
    this.ui?.setMode(m);
  }
  goGarage(first) {
    this.setMode('garage'); this.garage.start(this.truck);
    this.bloom.strength = 0.25;
  }
  // Pay fuel, then drive to the district.
  startDay(districtId, remote = false) {
    const d = districtById(districtId);
    if (this.mode !== 'garage') return;
    if (!remote) {
      if (!this.state.unlocked(d)) { this.ui.toast('Ese barrio no está abierto hoy'); return; }
      if (d.fuel && !this.state.spend(d.fuel)) { this.ui.toast('No te llega para la gasolina'); return; }
      // playing together: the other phone comes along
      if (this.net.on) this.net.send('go', { id: d.id });
    } else { this.ui.closePanel(); this.ui.close(); this.ui.toast(this.net.isGuest ? '¡Kiri arranca! Nos vamos' : `¡${this.state.d.p2.name} arranca! Nos vamos`); }
    this.guestArrived = null; this.hostArrive = null; this.waitSvc = false; this.raceFirst = null;
    this.state.d.district = d.id;
    if (!remote && this.state.buff() === 'fish' && this.state.d.fishBuffDay !== this.state.d.day) {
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
    if (this.net.on) {
      // both phones drive; the kitchen opens when both have arrived (the host waits for the partner)
      if (this.net.isGuest) { this.net.send('arrived', res); this.waitSvc = true; this.driveResult = res; this.ui.toast('Esperando a Kiri…'); return; }
      this.hostArrive = { d, res }; clearTimeout(this.beginT);
      if (!this.guestArrived) { this.ui.toast(`Esperando a ${this.state.d.p2.name}…`); this.beginT = setTimeout(() => this.beginService(true), 25000); }
      this.beginService();
      return;
    }
    this.openKitchen(d, res);
  }
  beginService(force) {
    const h = this.hostArrive; if (!h || (!this.guestArrived && !force && this.net.on)) return;
    clearTimeout(this.beginT); this.hostArrive = null;
    const g = this.guestArrived; this.guestArrived = null;
    const res = { ...h.res, coins: h.res.coins + (g?.coins || 0), crates: [...h.res.crates, ...(g?.crates || [])] };
    this.raceWin = this.net.on ? this.raceFirst : null;
    this.openKitchen(h.d, res, () => { this.net.pushState(true); this.net.send('svc', { id: h.d.id, res, race: this.raceWin }); });
  }
  openKitchen(d, res, beforeStart) {
    this.state.earn(res.coins);
    for (const id of res.crates) this.state.d.stock[id] = Math.min(this.state.cap(), (this.state.d.stock[id] || 0) + 2);
    this.state.save();
    this.driveResult = res;
    beforeStart?.();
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
    if (this.net.isHost) { this.net.pushState(true); this.net.send('summary', stats); }
    this.audio.play(stats.duel && stats.duel.winner >= 0 ? 'fanfare' : stats.stars >= 2 ? 'win' : 'goal');
    this.ui.summary(stats);
  }
  backToGarage() {
    this.ui.fade(() => { this.service.stop(); this.goGarage(); this.ui.showHub(); });
  }

  // ---------------- playing on two phones ----------------
  bindNet() {
    const n = this.net, st = this.state;
    n.handle('hello', (m) => {
      this.partnerName = m.name;
      if (n.role !== 'host') return;
      // the save that has gone further becomes the shared one
      const mine = JSON.parse(JSON.stringify(st.d));
      if (n.progress(m.save) > n.progress(st.d)) n.adopt(m.save);
      // the partner's chef is whoever's choice was most recent
      st.mergePartner(m.save); st.mergePartner(mine); st.save();
      this.refreshFromState();
      n.send('state', { d: st.d, hello: true });
      this.ui?.netJoined();
    });
    n.handle('state', (m) => {
      if (this.mode === 'service' && !m.force && this.service.active && !m.hello) return;
      n.adopt(m.d);
      if (m.hello) this.ui?.netJoined();
    });
    n.handle('pos', (m) => { if (this.home) this.home.remote = m; });
    n.handle('go', (m) => { if (this.mode === 'garage') this.startDay(m.id, true); });
    n.handle('arrived', (m) => { this.guestArrived = m; this.beginService(); });
    n.handle('drv', (m) => { if (this.mode === 'drive') this.drive.partner(m); });
    n.handle('fin', () => this.raceFinish(1));
    n.handle('svc', (m) => {
      const d = districtById(m.id); this.waitSvc = false; this.driveResult = m.res; this.raceWin = m.race ?? null;
      if (m.race === 1) this.ui.toast('¡Llegaste primero!'); else if (m.race === 0) this.ui.toast('Kiri llegó primero');
      this.ui.fade(() => { this.setMode('service'); this.bloom.strength = d.night ? 0.6 : 0.2; this.service.start(d.id); });
    });
    n.handle('act', (a) => { if (this.mode === 'service') this.service.run(a); });
    n.handle('ev', (e) => { if (this.mode === 'service') this.service.apply(e); });
    n.handle('summary', (stats) => { this.service.ended = true; this.audio.play(stats.duel && stats.duel.winner >= 0 ? 'fanfare' : stats.stars >= 2 ? 'win' : 'goal'); this.ui.summary(stats); });
  }
  // the race to the district: the host's phone decides who got there first
  raceFinish(who) {
    const n = this.net;
    if (n.isGuest && who === 1) { n.send('fin'); return; }
    if (!n.isHost || this.raceFirst != null) return;
    this.raceFirst = who;
    this.ui.driveToast(who === 0 ? '¡Llegas primero!' : `${this.state.d.p2.name} llegó primero`);
  }
  // the shared save changed on the other phone: show it here
  refreshFromState() {
    if (!this.home) return;
    this.truck.apply(this.state.look()); this.home.placeTruck(); this.home.interior.refresh(); this.home.houses?.forEach((h) => h.refresh());
    if (this.home.bao && this.home.ch[1].c.model !== this.state.d.p2.model) this.home.setPartnerModel(this.state.d.p2.model);
    this.home.dressChef();
    this.ui?.refreshTop(); this.ui?.refreshDuo();
    if (this.ui?.tab && !this.ui.preview) this.ui.rerender();
  }
  onNetLost(role) {
    this.ui?.toast(role === 'host' ? `${this.state.d.p2.name} se ha desconectado` : 'Se perdió la conexión con Kiri');
    this.ui?.refreshDuo();
    if (this.hostArrive) this.beginService(true);
    // the partner's phone can't run the kitchen on its own: back home with the shared save
    if (role === 'guest' && (this.mode === 'service' || this.waitSvc)) { this.waitSvc = false; this.ui.close(); this.backToGarage(); }
  }

  // ---------------- input ----------------
  bindInput() {
    const c = this.canvas;
    // every finger is tracked on its own, so two people can play on one screen at the same time
    const P = (this.pointers = new Map());
    // which player a finger belongs to: in two-player mode the left half is Kiri, the right half the partner
    const side = (x) => (this.net.on ? this.net.me : this.settings.coop && x > this.w / 2 ? 1 : 0);
    c.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (P.has(e.pointerId)) return;
      const st = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: e.timeStamp, who: side(e.clientX), first: P.size === 0 };
      P.set(e.pointerId, st);
      try { c.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      // in the kitchen, everything but the board answers the moment a finger lands (the board waits: it can be a swipe)
      if (this.mode === 'service') {
        const h = this.service.hit(e.clientX, e.clientY);
        if (h && h.k !== 'board' && !this.service.expectsSwipe(e.clientX, e.clientY)) { st.fired = true; this.service.tap(e.clientX, e.clientY); }
      }
    });
    c.addEventListener('pointermove', (e) => {
      const s = P.get(e.pointerId); if (!s) return;
      const dx = e.clientX - s.lx, dy = e.clientY - s.ly; s.lx = e.clientX; s.ly = e.clientY;
      if (this.mode === 'garage' && (s.dragging || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10)) { if (!s.dragging) { s.dragging = true; this.home.dragStart(s.x, s.y, s.who, s.first); } this.home.drag(dx, dy, e.clientX, e.clientY, s.who, s.first); }
      // a swipe on the board fires as soon as it is long enough, so cutting feels immediate
      if (this.mode === 'service' && !s.fired) {
        const ddx = e.clientX - s.x, ddy = e.clientY - s.y;
        if (Math.hypot(ddx, ddy) > 42) { s.fired = true; this.service.swipe(ddx, ddy, s.x, s.y); }
      }
      if (this.mode === 'drive' && !s.fired) {
        const ddx = e.clientX - s.x;
        if (Math.abs(ddx) > 30) { s.fired = true; this.drive.swipe(ddx, e.clientY - s.y); }
      }
    });
    const end = (e) => {
      const s = P.get(e.pointerId); if (!s) return;
      P.delete(e.pointerId);
      const dx = e.clientX - s.x, dy = e.clientY - s.y, dist = Math.hypot(dx, dy), dur = e.timeStamp - s.t;
      if (this.mode === 'garage') { if (!s.dragging && dist < 14 && dur < 600) this.home.tap(e.clientX, e.clientY, s.who); else this.home.release(s.who); return; }
      if (s.fired) return;
      if (dist < 18 && (dur < 450 || this.mode === 'service')) {
        if (this.mode === 'service') this.service.tap(s.x, s.y);
        else if (this.mode === 'drive') this.drive.tap(e.clientX);
      } else if (dist >= 18) {
        if (this.mode === 'service') this.service.swipe(dx, dy, s.x, s.y);
        else if (this.mode === 'drive') this.drive.swipe(dx, dy);
      }
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', (e) => { const s = P.get(e.pointerId); if (s) { P.delete(e.pointerId); if (this.mode === 'garage') this.home.release(s.who); } });
    // keyboard on a laptop: arrows / WASD walk Kiri around at home
    this.keys = {};
    // in two-player mode WASD walks Kiri and the arrows walk the partner; alone, both walk Kiri
    this.keys2 = {};
    const KEYS = { a: 'left', A: 'left', d: 'right', D: 'right', w: 'up', W: 'up', s: 'down', S: 'down' };
    const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    addEventListener('keydown', (e) => {
      if (e.target?.closest?.('input, textarea')) return;
      if (this.mode === 'drive') { if (e.key === 'ArrowLeft') this.drive.steer(-1); if (e.key === 'ArrowRight') this.drive.steer(1); }
      if (KEYS[e.key]) this.keys[KEYS[e.key]] = true;
      if (ARROWS[e.key]) { (this.settings.coop ? this.keys2 : this.keys)[ARROWS[e.key]] = true; if (this.mode === 'garage') e.preventDefault(); }
    });
    addEventListener('keyup', (e) => { if (KEYS[e.key]) this.keys[KEYS[e.key]] = false; if (ARROWS[e.key]) { this.keys[ARROWS[e.key]] = false; this.keys2[ARROWS[e.key]] = false; } });
    addEventListener('blur', () => { this.keys = {}; this.keys2 = {}; });
  }
}
