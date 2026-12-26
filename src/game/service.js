// The service: the chef's view from inside the truck. Counter with ingredient bins, rice cooker, nori,
// tea and miso stations, the bamboo board, the pass with finished plates, and customers at the window.
// The counter is laid out in screen space so it fits any phone; hits are tested against screen rects.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RECIPES, INGREDIENTS, DAY_SECONDS, districtById, upg, VIPS, VIP_GIFTS, matchRecipe, isPartialOf, BUFFS, SPECIES, OUTFITS, HATS } from './data.js';
import { Truck } from './truck.js';
import { mat, piece, dish, rollLog, fishBlock } from './food.js';
import { woodTex, bambooTex, radialTex } from './tex.js';
import { Env, backdrop, animateBackdrop } from './world.js';
import { mergeStatic, disposeBatches } from './batch.js';
import { Customer } from './customer.js';
import { model } from './assets.js';
import { HAPTIC } from '../engine/haptics.js';

const CY = 0.62;          // counter height (outside ground is y = 0)
const CAM_H = 0.72;       // camera height above the counter
const STEP = 0.28;        // customers stand on a raised kerb so their shoulders clear the counter
const FOV = 60;
const M = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };
const rb = (w, h, d, r, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);
const ease = (k) => 1 - Math.pow(1 - k, 3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const LEARN_TIMES = 2; // guided makes before a recipe has to be cooked from memory
const PEEK_SECS = 2.6;

export class Service {
  constructor(game) {
    this.game = game; this.state = game.state; this.audio = game.audio;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 0.5, 0.05, 120);
    this.camera.position.set(0, CY + CAM_H, 0.9);
    this.camera.rotation.set(-0.3, 0, 0, 'YXZ');
    this.env = new Env(this.scene);
    this.tweens = [];
    this.lamps = []; this.glow = [];
    this.buildCounter();
    this.buildDom();
    this.active = false;
  }

  // ---------------- static pieces ----------------
  buildCounter() {
    const s = this.scene;
    const wood = new THREE.MeshStandardMaterial({ map: woodTex('#C98B55'), roughness: 0.65 }); wood.map.repeat.set(3, 3);
    this.counter = M(new THREE.PlaneGeometry(8, 3.6), wood, 0, CY, -0.2); this.counter.rotation.x = -Math.PI / 2; this.counter.castShadow = false; s.add(this.counter);
    // front edge so the counter has thickness where it meets the window
    this.sill = M(rb(8, 0.08, 0.14, 0.03), mat('#A8703F', { roughness: 0.6 }), 0, CY + 0.02, -2); s.add(this.sill);
    this.wall = M(new THREE.BoxGeometry(8, 0.8, 0.1), this.game.truckPaint || mat('#8FD9C2', { roughness: 0.5 }), 0, CY - 0.4, -2); s.add(this.wall);
    const post = rb(0.16, 2.4, 0.16, 0.05);
    this.posts = [M(post, mat('#FFF9F0', { roughness: 0.5 })), M(post, mat('#FFF9F0', { roughness: 0.5 }))]; 

    // the truck's awning seen from inside: a striped flap with a scalloped edge along the top of the view
    this.awn = new THREE.Group(); s.add(this.awn);
    this.awnMat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.45, fog: false });
    const flap = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), this.awnMat); flap.position.y = 0.25; this.awn.add(flap);
    for (let i = 0; i < 12; i++) { const sc = new THREE.Mesh(new THREE.CircleGeometry(1 / 24, 16, Math.PI, Math.PI), this.awnMat); sc.position.set(-0.5 + (i + 0.5) / 12, 0, 0); this.awn.add(sc); }
    this.awnTrim = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.025, 0.02), mat('#FFF9F0')); this.awnTrim.position.y = 0.012; this.awn.add(this.awnTrim);
    // stations: Kenney low-poly kitchenware where it exists, flat-shaded simple shapes where it doesn't
    const flat = (c, o = {}) => mat(c, { flatShading: true, ...o });
    const kb = (key, sc, rot = 0) => { const o = model(key, null, sc); o.rotation.y = rot; o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
    // one cooking station per player: board, rice pot and nori. Alone you use the first; two players get one each.
    this.boardBase = 0.9; this.riceBase = 0.41; this.noriBase = 0.38;
    this.stations = [this.buildStation(0, kb, flat), this.buildStation(1, kb, flat)];
    this.S = this.stations[0];

    // green tea: a low-poly iron pot and two cups
    this.tea = new THREE.Group(); s.add(this.tea);
    const iron = flat('#3A3F44', { roughness: 0.45, metalness: 0.3 });
    const pot = M(new THREE.SphereGeometry(0.11, 8, 6), iron, 0, 0.1, 0); pot.scale.y = 0.85; this.tea.add(pot);
    const spout = M(new THREE.CylinderGeometry(0.015, 0.03, 0.12, 6), iron, 0.12, 0.13, 0); spout.rotation.z = -0.9; this.tea.add(spout);
    const handle = M(new THREE.TorusGeometry(0.08, 0.009, 4, 10, Math.PI), flat('#B98552'), 0, 0.18, 0); this.tea.add(handle);
    this.tea.add(M(new THREE.SphereGeometry(0.025, 6, 4), iron, 0, 0.2, 0));
    for (let i = 0; i < 2; i++) { const c = kb('food/cup-tea', 0.42, i * 0.6); c.position.set(-0.15 + i * 0.07, 0, 0.1 - i * 0.05); this.tea.add(c); }
    this.teaBase = 0.36;

    // miso: a big soup bowl with a ladle
    this.miso = new THREE.Group(); s.add(this.miso);
    this.miso.add(kb('food/bowl-soup', 0.62));
    const ladle = M(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 5), flat('#B98552'), 0.06, 0.2, 0); ladle.rotation.z = 0.5; this.miso.add(ladle);
    this.misoBase = 0.32;

    // steam puffs over rice cooker and miso
    this.steam = [];
    const sm = new THREE.SpriteMaterial({ map: radialTex('steam', 'rgba(255,255,255,0.9)'), transparent: true, opacity: 0.3, depthWrite: false });
    for (let i = 0; i < 12; i++) { const p = new THREE.Sprite(sm.clone()); p.userData.t = i / 12; p.userData.host = ['rice0', 'miso', 'rice1'][i % 3]; s.add(p); this.steam.push(p); }

    // little gold sparks for finished dishes and happy customers
    this.sparks = [];
    const spm = new THREE.SpriteMaterial({ map: radialTex('spark', 'rgba(255,236,160,1)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let i = 0; i < 40; i++) { const p = new THREE.Sprite(spm.clone()); p.visible = false; p.userData = { life: 0, v: new THREE.Vector3() }; s.add(p); this.sparks.push(p); }

    // the pass: a raised shelf where finished plates wait
    this.pass = M(rb(1, 0.06, 0.2, 0.02), new THREE.MeshStandardMaterial({ map: woodTex('#B98552', 'pass'), roughness: 0.6 }), 0, 0, 0); s.add(this.pass);
    this.passBase = 1;

    this.dishGroup = new THREE.Group(); s.add(this.dishGroup);
    this.custGroup = new THREE.Group(); s.add(this.custGroup);
  }

  buildStation(i, kb, flat) {
    const s = this.scene, S = { i, items: [], made: null, stage: 'assemble', cuts: 0, needCuts: 3, log: null, bins: [], rects: {}, dishes: 0, claim: null };
    S.board = new THREE.Group(); s.add(S.board);
    const bw = 0.9, bs = bw / 0.84; // the Japanese board, turned long side across
    S.board.add(kb('food/cutting-board-japanese', bs, Math.PI / 2));
    const bTop = 0.08 * bs;
    S.mat = new THREE.Group(); S.mat.position.y = bTop; S.board.add(S.mat);
    const bt = bambooTex(); bt.repeat.set(1, 1);
    S.mat.add(M(rb(0.62, 0.012, 0.4, 0.005, 1), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.7 }), 0, 0.006, 0));
    S.content = new THREE.Group(); S.content.position.y = bTop + 0.013; S.board.add(S.content);
    S.knife = new THREE.Group(); S.board.add(S.knife);
    const cleaver = kb('food/cooking-knife-chopping', 0.8); cleaver.rotation.set(-Math.PI / 2, 0, 0); cleaver.position.x = 0.04; S.knife.add(cleaver);
    // the knife rests on the outer side of the board
    S.knifeRest = new THREE.Vector3(i ? -0.36 : 0.36, bTop + 0.02, 0.02); S.knifeRot = new THREE.Euler(-Math.PI / 2, 0, i ? -Math.PI / 2 : Math.PI / 2); S.knife.position.copy(S.knifeRest); S.knife.rotation.copy(S.knifeRot);
    // rice: a pot of steaming rice with a paddle
    S.rice = new THREE.Group(); s.add(S.rice);
    S.rice.add(kb('food/pot', 0.5, Math.PI / 2));
    const mound = M(new THREE.SphereGeometry(0.145, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), flat('#FFFDF6', { roughness: 0.8 }), 0, 0.15, 0); mound.scale.y = 0.42; S.rice.add(mound);
    const paddle = new THREE.Group(); paddle.position.set(0.07, 0.17, 0.02); paddle.rotation.z = -0.7; S.rice.add(paddle);
    paddle.add(M(new THREE.BoxGeometry(0.03, 0.2, 0.012), flat('#E2BE84'), 0, 0.1, 0));
    paddle.add(M(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 7), flat('#E2BE84'), 0, 0, 0));
    S.rice.add(M(new THREE.SphereGeometry(0.014, 6, 4), mat('#A6D13A', { emissive: '#A6D13A', emissiveIntensity: 0.8 }), 0, 0.09, 0.17));
    // nori sheets stacked on a wooden plate
    S.nori = new THREE.Group(); s.add(S.nori);
    S.nori.add(kb('food/plate-rectangle', 0.44));
    for (let k = 0; k < 6; k++) { const n = piece('nori'); n.position.y = 0.05 + k * 0.012; n.rotation.y = (k % 2 ? 1 : -1) * 0.05; S.nori.add(n); }
    return S;
  }
  // run fn with S as the station the cooking code works on
  on(S, fn) { const prev = this.S; this.S = S; try { return fn(); } finally { this.S = prev; } }
  dirtyGuides() { for (const S of this.stations) S.guideKey = null; }

  setupBins() {
    for (const S of this.stations) { for (const b of S.bins) this.scene.remove(b.obj); S.bins = []; }
    const ids = this.state.neededIngredients();
    for (const S of this.act) for (const id of ids) {
      const g = new THREE.Group();
      // a wooden masu box: rim, darker floor, three pieces piled up
      const wood = mat('#D9A86C', { flatShading: true, roughness: 0.7 }), inner = mat('#B98552', { flatShading: true, roughness: 0.8 });
      g.add(M(new THREE.BoxGeometry(0.34, 0.03, 0.26), wood, 0, 0.015, 0));
      for (const [x, z, w, d] of [[0, -0.12, 0.34, 0.02], [0, 0.12, 0.34, 0.02], [-0.16, 0, 0.02, 0.26], [0.16, 0, 0.02, 0.26]]) g.add(M(new THREE.BoxGeometry(w, 0.07, d), wood, x, 0.05, z));
      g.add(M(new THREE.BoxGeometry(0.3, 0.005, 0.22), inner, 0, 0.032, 0));
      const fill = new THREE.Group(); g.add(fill);
      for (let i = 0; i < 3; i++) { const p = piece(id); p.position.set(-0.075 + i * 0.075, 0.045 + (i % 2) * 0.014, (i - 1) * 0.035); p.rotation.y = (i - 1) * 0.3; p.scale.setScalar(1.05); fill.add(p); }
      this.scene.add(g);
      S.bins.push({ id, obj: g, fill, base: 0.34 });
    }
  }

  // ---------------- DOM overlay ----------------
  buildDom() {
    const d = (this.dom = document.createElement('div')); d.className = 'svc hidden';
    d.innerHTML = `
      <div class="svc-top">
        <div class="pill money"><i class="coin"></i><b>0</b></div>
        <div class="clock"><span>17:00</span><div class="clockbar"><i></i></div><div class="rival hidden" aria-label="Tus ventas contra las del camión rival"><b class="you">0</b><div class="vs"><i class="a"></i><i class="b"></i></div><b class="them">0</b></div></div>
        <button class="pill icon pause" aria-label="Pausa"><svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg></button>
      </div>
      <div class="duel hidden" aria-label="Puntos de cada uno"><b class="p0"><span class="nm">Kiri</span><em>0</em></b><div class="dbar"><i class="a"></i><i class="b"></i></div><b class="p1"><em>0</em><span class="nm">Bao</span></b></div>
      ${[0, 1].map((i) => `<button class="turbo tb${i} hidden" aria-label="Activar turbo"><svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg><span>Turbo</span><i class="tm"></i></button>`).join('')}
      <div class="combo hidden"><b>x2</b><span>combo</span></div>
      <div class="layer bubbles"></div>
      <div class="layer badges"></div>
      ${[0, 1].map((i) => `<div class="guide g${i} hidden"></div><div class="hint h${i} hidden"></div>
      <button class="trash t${i} hidden" aria-label="Tirar lo que hay en la tabla"><svg viewBox="0 0 24 24"><path d="M5 7h14l-1.2 12.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7zm3-3h8l1 2H7l1-2z"/></svg></button>`).join('')}
      <button class="dance" aria-label="Bailar para animar a los clientes"><svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.8" fill="currentColor"/><circle cx="16.5" cy="16" r="2.8" fill="currentColor"/></svg><span>Bailar</span><i class="cd"></i></button>
      <div class="layer floaters"></div>
      <div class="banner hidden"></div>`;
    document.getElementById('ui').appendChild(d);
    this.$ = (q) => d.querySelector(q);
    this.$('.pause').addEventListener('click', () => { this.audio.play('tap'); this.game.ui.pauseMenu(); });
    for (const S of this.stations) {
      S.guideEl = this.$('.g' + S.i); S.hintEl = this.$('.h' + S.i); S.trashEl = this.$('.t' + S.i);
      S.trashEl.addEventListener('click', () => this.perform({ t: 'trash', s: S.i }));
    }
    this.$('.dance').addEventListener('click', () => this.perform({ t: 'dance' }));
    for (const i of [0, 1]) this.$('.tb' + i).addEventListener('click', (e) => { e.stopPropagation(); this.perform({ t: 'turbo', by: i }); });
  }

  // ---------------- day lifecycle ----------------
  start(districtId) {
    const st = this.state.d;
    this.district = districtById(districtId);
    if (this.backdrop) { this.scene.remove(this.backdrop); disposeBatches(this.backdrop); }
    this.lamps = []; this.glow = [];
    this.backdrop = backdrop(this.district.theme, this.lamps, this.glow);
    mergeStatic(this.backdrop, { cell: 10 });
    this.scene.add(this.backdrop);
    this.game.applyPaint(this.wall.material);
    this.awnMat.map = this.game.truck.awnMat.map; this.awnMat.emissiveMap = this.awnMat.map; this.awnMat.needsUpdate = true;
    // two players: a second board, rice and nori, and a few more customers
    this.coop = !!this.game.settings.coop || this.game.net.on;
    this.custSeq = 0; this.pourSeq = 0; this.syncT = 0;
    this.act = this.coop ? this.stations : [this.stations[0]];
    for (const S of this.stations) {
      const on = this.act.includes(S);
      S.board.visible = S.rice.visible = S.nori.visible = on;
      S.items = []; S.made = null; S.stage = 'assemble'; S.cuts = 0; S.log = null; S.dishes = 0; S.seq = 0; S.claim = null; S.content.clear(); S.guideKey = null;
      if (!on) { S.guideEl.classList.add('hidden'); S.hintEl.classList.add('hidden'); S.trashEl.classList.add('hidden'); }
    }
    this.dom.classList.toggle('coop', this.coop);
    const net = this.game.net;
    this.dom.classList.toggle('online', net.on); this.dom.classList.toggle('me1', net.on && net.me === 1);
    if (net.on) setTimeout(() => this.game.ui.toast(`Tu tabla es la de la ${net.me ? 'derecha' : 'izquierda'}. La barra del centro es de los dos`), 700);
    this.setupBins();
    this.miso.visible = this.state.knows('miso');
    // day state
    this.time = 0; this.closing = false; this.ended = false;
    this.customers = []; this.slots = [null, null, null];
    this.spawnT = 1.2;
    this.tray = []; this.trayMax = upg.tray(this.state.level('tray'));
    this.combo = 0;
    this.stats = { served: 0, lost: 0, earned: 0, tips: 0, bestCombo: 0, rolls: 0, forms: 0, perfect: 0, drinks: 0, rep: 0, vip: null };
    this.vipToday = this.pickVip();
    // playing together it's also a race: points for every dish you cook, a turbo to charge, golden customers
    this.duel = this.coop;
    this.pts = [0, 0]; this.meter = [0, 0]; this.turboT = [0, 0];
    if (this.duel && this.game.raceWin != null) { this.meter[this.game.raceWin] = 0.5; const w = this.game.raceWin; setTimeout(() => this.toast(`${this.nameOf(w)} llegó primero: empieza con medio turbo`), 1600); }
    this.game.raceWin = null;
    this.$('.duel').classList.toggle('hidden', !this.duel);
    this.$('.duel .p0 .nm').textContent = 'Kiri'; this.$('.duel .p1 .nm').textContent = this.state.d.p2.name;
    this.refreshDuel();
    this.buff = this.state.buff();
    this.danceCd = 0; this.danceMax = this.buff === 'dance' ? 16 : 32; this.stats.dances = 0;
    this.festival = !!this.district.festival;
    this.rivalScore = 0; this.rivalGoal = Math.round(170 + this.state.d.rep * 2);
    this.$('.rival').classList.toggle('hidden', !this.festival); this.$('.clockbar').classList.toggle('hidden', this.festival);
    if (this.festival) {
      if (!this.rival) { this.rival = new Truck(); this.rival.apply({ paint: 'maguro', awning: 'navy', roof: 'lanterns', wheels: 'gold', signText: 'Rival Roll', sign: 'navy', lights: 'warm' }); this.scene.add(this.rival.group); }
      this.rival.group.visible = true; this.rival.setNight(1);
    } else if (this.rival) this.rival.group.visible = false;
    this.tutorial = st.tutorial && st.day <= 1;
    this.dishGroup.clear(); this.custGroup.clear();
    this.$('.bubbles').innerHTML = ''; this.$('.floaters').innerHTML = '';
    this.dom.classList.remove('hidden');
    this.active = true; this.paused = false;
    this.audio.setMood(this.district.night ? 'night' : 'day');
    this.layout(this.game.w, this.game.h);
    this.renderBadges(); for (const S of this.act) this.on(S, () => this.refreshBoard()); this.updateHud(true);
    const bf = BUFFS.find((b) => b.id === this.buff);
    this.banner(this.district.name, this.festival ? '¡Véndele más que el camión rojo!' : bf ? bf.desc : '¡Puesto abierto!');
    this.audio.play('gong');
  }
  stop() { this.active = false; this.dom.classList.add('hidden'); }

  pickVip() {
    const v = VIPS.find((x) => x.district === this.district.id);
    if (!v || !this.state.knows(v.fav)) return null;
    return Math.random() < 0.6 ? v : null;
  }

  // ---------------- layout ----------------
  layout(w, h) {
    if (!w || !this.district) return;
    // Two layouts. Portrait: stations stacked under the window. Landscape (laptops, phones on their side):
    // a narrower lens, the window higher, the stations in one row and the boxes in a row under them.
    // Everything is measured in `u`, a unit in pixels: the width of a phone, or what the height allows on
    // tablets and laptops, so the kitchen keeps its proportions on any screen.
    const land = w / h > 1.05; this.land = land;
    const cam = this.camera; cam.aspect = w / h; cam.fov = land ? 42 : FOV;
    // landscape: the eye sits a bit higher and looks flatter, so the customers' heads stay below the
    // top bar with room for their order bubbles
    cam.position.y = CY + (land ? 0.95 : CAM_H);
    cam.rotation.set(land ? -0.24 : -0.3, 0, 0, 'YXZ'); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.w = w; this.h = h; this.topY = 0;
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), tanH = tanV * cam.aspect;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const onCounter = (nx, ny, y = CY) => {
      const v = new THREE.Vector3(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
      const t = (y - cam.position.y) / v.y; return cam.position.clone().addScaledVector(v, t);
    };
    const widthAt = (p, frac) => frac * 2 * p.clone().sub(cam.position).dot(fwd) * tanH;
    const halfWidthAt = (z) => new THREE.Vector3(0, CY, z).sub(cam.position).dot(fwd) * tanH;
    const u = land ? Math.min(h * 0.95, w / 2.1) : Math.min(w, h * 0.52);
    this.u = u;
    const N = (xu) => (xu * u * 2) / w; // offset from the centre in u → NDC
    const put = (obj, xu, ny, su, base) => { const p = onCounter(N(xu), ny); obj.position.copy(p); const s = widthAt(p, (su * u) / w) / base; obj.scale.setScalar(s); return { p, s }; };
    const rect = (xu, ny, wu, hu) => ({ x: w / 2 + xu * u, y: (1 - ny) / 2 * h, w: wu * u, h: hu * u });
    this.rects = {};
    const L = land ? {
      passY: -0.02, plate: 0.17, plateGap: 0.21,
      tea: [-0.74, -0.35, 0.22], miso: [0.74, -0.35, 0.21], board: [0, -0.41, 0.56], rice: [-0.45, -0.43, 0.25], nori: [0.45, -0.44, 0.24],
      bins: (n) => n > 10 ? { rows: [-0.63, -0.85], size: 0.16, gap: 0.19 } : n > 7 ? { rows: [-0.62, -0.85], size: 0.19, gap: 0.23 } : { rows: [-0.76], size: n > 5 ? 0.21 : 0.24, gap: n > 5 ? 0.25 : 0.29 },
      trash: [0.33, -0.22], guide: [0.66, -0.8],
    } : {
      passY: -0.02, plate: 0.23, plateGap: 0.25,
      tea: [-0.37, -0.15, 0.25], miso: [0.37, -0.15, 0.23], board: [0, -0.36, 0.5], rice: [-0.375, -0.38, 0.24], nori: [0.375, -0.39, 0.235],
      bins: (n) => n > 5 ? { rows: [-0.6, -0.84], size: n > 8 ? 0.17 : 0.2, gap: n > 8 ? 0.19 : 0.23 } : { rows: [-0.69], size: n > 3 ? 0.21 : 0.28, gap: n > 3 ? 0.235 : 0.32 },
      trash: [0.31, -0.2],
    };
    // two players: each gets a side of the counter (board, rice, nori and their own boxes); tea, miso and the pass are shared
    const C = this.coop ? (land ? {
      tea: [0, -0.27, 0.17], miso: [0, -0.56, 0.17],
      st: (sx) => ({ board: [0.5 * sx, -0.38, 0.44], rice: [0.93 * sx, -0.22, 0.18], nori: [0.93 * sx, -0.47, 0.18], trash: [0.24 * sx, -0.19], cx: 0.5 * sx }),
      bins: (n) => n > 10 ? { rows: [-0.69, -0.88], cols: Math.ceil(n / 2), size: 0.112, gap: 0.12 } : n > 5 ? { rows: [-0.66, -0.88], cols: Math.ceil(n / 2), size: 0.15, gap: 0.17 } : { rows: [-0.75], cols: n, size: 0.16, gap: 0.18 },
    } : {
      tea: [-0.09, -0.13, 0.15], miso: [0.09, -0.13, 0.15],
      st: (sx) => ({ board: [0.235 * sx, -0.31, 0.4], rice: [0.37 * sx, -0.5, 0.16], nori: [0.12 * sx, -0.5, 0.16], trash: [0.43 * sx, -0.2], cx: 0.235 * sx }),
      bins: (n) => { const cols = n > 6 ? 4 : 3, rows = Math.ceil(n / cols), size = cols > 3 ? 0.1 : 0.135; return { rows: rows === 1 ? [-0.7] : [-0.64, -0.775, -0.91].slice(0, rows), cols, size, gap: size + 0.02 }; },
    }) : null;

    // pass, sill, wall, posts and customers line up behind it
    const passY = L.passY; this.passNy = passY;
    const pp = put(this.pass, 0, passY, 1.2, this.passBase); this.pass.position.y = CY + 0.03 * pp.s;
    this.pass.scale.x = pp.s * (w / u); // full width, but only as deep and thick as on a phone
    const sillZ = pp.p.z - 0.15 * pp.s;
    { // the counter top ends at the window, otherwise it hides the customers on wide screens
      const near = cam.position.z + 0.4, depth = near - sillZ;
      this.counter.scale.set(Math.max(1, (halfWidthAt(sillZ) * 2.2) / 8), depth / 3.6, 1); this.counter.position.z = (near + sillZ) / 2;
    }
    this.sill.position.set(0, CY + 0.01, sillZ); this.wall.position.set(0, CY - 0.41, sillZ - 0.02);
    const dS = new THREE.Vector3(0, CY, sillZ).sub(cam.position).dot(fwd);
    const halfS = dS * tanH;
    this.posts[0].position.set(-halfS * 0.99, CY + 1.2, sillZ); this.posts[1].position.set(halfS * 0.99, CY + 1.2, sillZ);
    this.backdrop.position.z = sillZ; this.backdrop.position.y = STEP;
    { // awning: bottom edge near the top of the screen, at the window's depth
      const ny = land ? 0.84 : 0.8, v = new THREE.Vector3(0, ny, 0.5).unproject(cam).sub(cam.position).normalize();
      const t = (sillZ - 0.6 - cam.position.z) / v.z, p = cam.position.clone().addScaledVector(v, t);
      const wv = 2.2 * (p.clone().sub(cam.position).dot(fwd)) * tanH;
      this.awn.position.copy(p); this.awn.scale.set(wv, wv, wv); this.awn.rotation.x = -0.25;
    }
    // customers: in portrait three fit across the screen; in landscape they stand close together in the
    // middle and are sized by the height, so they don't turn into giants on a wide screen
    const fwdZ = -fwd.z;
    let dWant, halfC;
    if (land) {
      dWant = Math.max(dS + 0.9, 2.5);
      halfC = dWant * tanH;
      // a little larger than life so their faces read well above the counter
      this.custScale = 1.28;
      const sp = Math.min(0.66 * halfC, 1.45);
      this.slotX = [-sp, 0, sp];
    } else {
      dWant = Math.max(dS + 0.9, 1.2 / tanH, 4.2); // tablets: keep the customers from looming
      halfC = dWant * tanH;
      this.slotX = [-0.64 * halfC, 0, 0.64 * halfC];
      this.custScale = clamp(halfC / 1.55, 0.7, 0.92);
    }
    this.custZ = cam.position.z - dWant / fwdZ;
    this.offX = halfC + 1.2;
    this.env.frame(new THREE.Vector3(0, CY, sillZ - 1), 6);
    if (this.rival) { this.rival.group.position.set(-Math.min(halfC, 3) * 1.7 - 2.2, STEP, this.custZ - 4.5); this.rival.group.rotation.set(0, 0.5, 0); }
    // plate slots on the pass
    this.traySlots = [];
    const n = this.trayMax;
    for (let i = 0; i < n; i++) {
      const xu = (i - (n - 1) / 2) * L.plateGap * (n > 3 ? 0.9 : 1);
      const p = onCounter(N(xu), passY + 0.03, CY + 0.06 * pp.s);
      this.traySlots.push({ p, s: widthAt(p, (L.plate * u) / w) / 0.46, nx: N(xu), ny: passY + 0.03 });
      this.rects['tray' + i] = rect(xu, passY + 0.1, L.plate + 0.02, 0.2);
    }
    // stations
    const st = (obj, spec, base, hu) => { put(obj, spec[0], spec[1], spec[2], base); return rect(spec[0], spec[1] + 0.03, spec[2] + 0.02, hu); };
    const tea = C ? C.tea : L.tea, miso = C ? C.miso : L.miso;
    this.rects.tea = st(this.tea, tea, this.teaBase, 0.24);
    if (this.miso.visible) this.rects.miso = st(this.miso, miso, this.misoBase, 0.24); else delete this.rects.miso;
    for (const S of this.act) {
      const sp = C ? C.st(this.act.length > 1 && S.i === 0 ? -1 : 1) : { board: L.board, rice: L.rice, nori: L.nori, trash: L.trash, cx: 0 };
      S.rects = {};
      const bp = put(S.board, sp.board[0], sp.board[1], sp.board[2], this.boardBase); S.boardScale = bp.s;
      S.rects.board = rect(sp.board[0], sp.board[1] + 0.02, sp.board[2] + 0.03, sp.board[2] * 0.62);
      S.rects.rice = st(S.rice, sp.rice, this.riceBase, 0.3 * sp.rice[2] / 0.24);
      S.rects.nori = st(S.nori, sp.nori, this.noriBase, 0.26 * sp.nori[2] / 0.235);
      // ingredient boxes, centred rows under the station
      const nb = S.bins.length, B = C ? C.bins(nb) : L.bins(nb), perRow = B.cols || Math.ceil(nb / B.rows.length);
      S.bins.forEach((b, i) => {
        const row = Math.floor(i / perRow), col = i % perRow, inRow = Math.min(perRow, nb - row * perRow);
        const xu = sp.cx + (col - (inRow - 1) / 2) * B.gap, ny = B.rows[row];
        put(b.obj, xu, ny, B.size, b.base);
        b.nx = N(xu); b.ny = ny;
        S.rects['bin' + i] = rect(xu, ny + 0.02, B.size + 0.02, B.size * 0.78);
      });
      const tx = rect(sp.trash[0], sp.trash[1], 0, 0); S.trashEl.style.transform = `translate(${tx.x}px, ${tx.y}px)`;
      S.guideAt = !C && L.guide ? rect(L.guide[0], L.guide[1], 0, 0) : null;
    }
    this.dom.classList.toggle('land', land);
    this.dom.style.setProperty('--u', u + 'px');
    // reposition customers already in place
    this.customers?.forEach((c) => { if (c.slot != null && !c.leaving && !c.cust.walking) c.cust.group.position.set(this.slotX[c.slot], STEP, this.custZ); c.cust.group.scale.setScalar(c.cust.scale * this.custScale); });
    // dishes on the tray
    this.tray?.forEach((t, i) => { const sl = this.traySlots[i]; if (sl && !t.moving) { t.obj.position.copy(sl.p); t.obj.scale.setScalar(sl.s); } });
    this.renderBadges();
    for (const S of this.act) this.on(S, () => this.placeGuide());
  }

  // ---------------- HUD ----------------
  renderBadges() {
    if (!this.rects || !this.act) return;
    const html = this.act.map((S) => S.bins.map((b, i) => {
      const r = S.rects['bin' + i], n = this.state.stockOf(b.id); if (!r) return '';
      return `<div class="badge s${S.i} ${n === 0 ? 'out' : n < 4 ? 'low' : n >= 8 ? 'ok' : ''}" data-i="${i}" style="transform:translate(${r.x}px,${r.y + r.h * 0.42}px)"><b>${n}</b></div>`;
    }).join('')).join('');
    this.$('.badges').innerHTML = html;
    for (const S of this.act) this.on(S, () => this.highlight());
  }
  updateHud(force) {
    // the money number rolls towards the real amount (coins in flight land first)
    if (force || this.moneyShown == null) { this.moneyShown = this.moneyTarget = Math.floor(this.state.money); this.$('.money b').textContent = this.moneyShown; }
    else if (!this.$('.flycoin')) this.moneyTarget = Math.floor(this.state.money);
    const p = clamp(this.time / DAY_SECONDS, 0, 1);
    const start = this.district.night ? 20 : this.district.dawn ? 5 : 16, span = this.district.night ? 5 : 6;
    const hh = start + p * span, hhI = Math.floor(hh) % 24, mm = Math.floor((hh % 1) * 60 / 10) * 10;
    this.$('.clock span').textContent = this.closing ? 'Cerrando' : `${String(hhI).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    this.$('.clockbar i').style.width = (p * 100).toFixed(1) + '%';
    if (this.festival) {
      const you = this.stats.earned, them = Math.floor(this.rivalScore), tot = Math.max(1, you + them);
      this.$('.rival .you').textContent = you; this.$('.rival .them').textContent = them;
      this.$('.rival .a').style.width = (you / tot * 100).toFixed(1) + '%'; this.$('.rival .b').style.width = (them / tot * 100).toFixed(1) + '%';
    }
    const cb = this.$('.combo');
    if (this.combo >= 2) { cb.classList.remove('hidden'); cb.querySelector('b').textContent = 'x' + this.combo; } else cb.classList.add('hidden');
  }
  banner(title, sub, dur = 2.2) {
    const b = this.$('.banner'); b.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`;
    b.classList.remove('hidden'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.add('hidden'), dur * 1000);
  }
  // a puff of sparks at a point in the world, sized to the kitchen's scale
  burst(at, n = 10, size = 1, color = null) {
    let k = 0;
    for (const p of this.sparks) {
      if (p.visible) continue;
      p.visible = true; p.position.copy(at); p.userData.life = 0; p.userData.max = 0.45 + Math.random() * 0.35;
      const a = Math.random() * Math.PI * 2, up = 0.5 + Math.random() * 0.8, sp = (0.25 + Math.random() * 0.35) * size;
      p.userData.v.set(Math.cos(a) * sp, up * size, Math.sin(a) * sp * 0.4); p.userData.s = (0.04 + Math.random() * 0.04) * size;
      p.material.color.set(color || (Math.random() < 0.3 ? '#FFFFFF' : '#FFD45E'));
      if (++k >= n) break;
    }
  }
  // coins fly from where they were earned into the money pill, which then counts up
  coinRain(x, y, n) {
    const pill = this.$('.money'), r = pill.getBoundingClientRect(), tx = r.left + 18, ty = r.top + r.height / 2;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('i'); c.className = 'coin flycoin'; this.$('.floaters').appendChild(c);
      const dx = (Math.random() - 0.5) * 60, dy = -20 - Math.random() * 40, d = 520 + i * 45;
      const anim = c.animate([
        { transform: `translate(${x}px, ${y}px) scale(.6)`, opacity: 0 },
        { transform: `translate(${x + dx}px, ${y + dy}px) scale(1.15)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${tx}px, ${ty}px) scale(.8)`, opacity: 1 },
      ], { duration: d, delay: i * 35, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'both' });
      anim.onfinish = () => {
        c.remove();
        if (i === n - 1 || i % 3 === 0) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); this.audio.play('coin', { n: i }); this.buzz(HAPTIC.coin); }
        if (i === n - 1) this.moneyTarget = Math.floor(this.state.money);
      };
    }
  }
  floater(x, y, text, cls = '') {
    const f = document.createElement('div'); f.className = 'floater ' + cls; f.textContent = text;
    f.style.transform = `translate(${x}px, ${y}px)`; this.$('.floaters').appendChild(f);
    setTimeout(() => f.remove(), 1300);
  }
  hint(text) {
    const h = this.S.hintEl;
    if (!text) { h.classList.add('hidden'); return; }
    if (h.textContent !== text) h.textContent = text;
    h.classList.remove('hidden');
    const r = this.S.rects?.board; if (r) h.style.transform = `translate(${r.x}px, ${r.y + r.h * (this.coop ? -0.62 : 0.68)}px)`;
  }

  // Which dish should the player work on next? The most urgent order item not already on the pass.
  targetDish() {
    const onTray = this.tray.map((t) => t.id);
    const list = this.customers.filter((c) => !c.leaving && c.arrived).sort((a, b) => a.patience / a.maxP - b.patience / b.maxP);
    const wanted = [];
    for (const c of list) for (const it of c.order) if (!it.done) {
      const i = onTray.indexOf(it.id); if (i >= 0) { onTray.splice(i, 1); continue; }
      wanted.push(it.id);
    }
    // two players: leave out the dish the other cook has already started
    for (const o of this.act) if (o !== this.S && o.items.length && o.claim) { const i = wanted.indexOf(o.claim); if (i >= 0) wanted.splice(i, 1); }
    // keep guiding the dish already started on the board, so the guide never jumps mid-recipe
    if (this.items.length) { const cont = wanted.find((id) => RECIPES[id].kind !== 'station' && isPartialOf(this.items, id) && this.canMake(id)); if (cont) return cont; }
    return wanted.find((id) => this.canMake(id)) || wanted[0] || null;
  }
  // enough stock for what is still missing on the board?
  canMake(id) {
    const left = [...RECIPES[id].ing];
    for (const it of this.items) { const i = left.indexOf(it); if (i >= 0) left.splice(i, 1); }
    const n = {}; for (const it of left) n[it] = (n[it] || 0) + 1;
    return Object.entries(n).every(([it, k]) => this.state.stockOf(it) >= k);
  }
  placeGuide() {
    const S = this.S, g = S.guideEl, r = S.rects?.board; if (!r) return;
    // portrait: just under the pass; landscape: beside the ingredient boxes, where the counter is free;
    // two players: each one's guide sits just above the pass, over their own board
    if (S.guideAt) { g.style.transform = `translate(${S.guideAt.x}px, ${S.guideAt.y}px) translateY(-50%)`; return; }
    const passY = (1 - (this.passNy ?? 0)) / 2 * this.h;
    g.style.transform = this.coop ? `translate(${r.x}px, ${passY - 8}px) translateY(-100%)` : `translate(${r.x}px, ${passY + 10}px)`;
  }
  updateGuide() {
    const t = this.targetDish();
    const id = this.stage === 'assemble' || (this.stage.startsWith('ready') && t && t !== this.made && isPartialOf(this.items, t)) ? (t || this.made) : null;
    const g = this.S.guideEl;
    this.S.claim = this.items.length ? (id || this.made) : null;
    const key = id + '|' + this.items.join(',');
    if (key === this.guideKey) return;
    this.guideKey = key;
    if (!id || RECIPES[id].kind === 'station') { g.classList.add('hidden'); this.need = null; this.S.guideOn = false; this.highlight(); return; }
    const R = RECIPES[id];
    // once a recipe is known by heart there's no guide: you cook from memory (or peek at the order, for a price)
    this.S.guideOn = this.learning(id);
    const have = [...this.items];
    const chips = R.ing.map((ing) => { const i = have.indexOf(ing); const ok = i >= 0; if (ok) have.splice(i, 1); return `<i class="${ok ? 'ok' : ''}"><img src="${this.game.icons[ing]}" alt="${INGREDIENTS[ing].name}"></i>`; }).join('');
    g.innerHTML = `<img class="dishic" src="${this.game.icons[id]}" alt=""><span>${R.name}</span><div class="chips">${chips}</div>`;
    g.classList.toggle('hidden', !this.S.guideOn);
    this.need = isPartialOf(this.items, id) ? R.ing.filter((x, i, a) => { const h = this.items.filter((y) => y === x).length, need = a.filter((y) => y === x).length; return h < need; }) : [];
    this.highlight();
  }
  // still learning this recipe? the first couple of times it's guided, then it's up to your memory
  learning(id) {
    if (this.tutorial || this.game.settings.guides === 'always') return true;
    return (this.state.d.mastery?.[id] || 0) < LEARN_TIMES;
  }
  highlight() {
    const S = this.S, c = 's' + S.i, need = new Set(S.guideOn ? S.need || [] : []), box = this.$('.badges');
    if (!S.guideOn && S.need && !this.game.settings.memoryTold && this.active && !this.tutorial) {
      this.game.setSettings({ memoryTold: true }); this.paused = !this.online;
      this.game.ui.modal(`<h1>De memoria</h1><p class="lead">Esta receta ya la has hecho: ahora no hay guía. Recuerda los ingredientes y prepárala tú.</p><p class="note">¿Se te ha olvidado? Toca el bocadillo del cliente para ver la receta un momento, pero ese cliente dejará media propina y no sumará al combo. Las recetas están en el Recetario.</p><button class="cta" data-a="ok">Entendido</button>`, () => { this.game.ui.close(); this.paused = false; });
    }
    box.querySelectorAll('.badge.' + c).forEach((el) => el.classList.toggle('need', need.has(S.bins[+el.dataset.i]?.id)));
    // rice and nori get a soft ring too
    const mk = (cls, r) => { const e = document.createElement('div'); e.className = 'ring ' + cls; e.style.transform = `translate(${r.x}px,${r.y}px)`; e.style.width = r.w + 'px'; e.style.height = r.h + 'px'; box.appendChild(e); return e; };
    if (!box.querySelector('.ring-rice.' + c) && S.rects?.rice) { mk('ring-rice ' + c, S.rects.rice); mk('ring-nori ' + c, S.rects.nori); }
    box.querySelector('.ring-rice.' + c)?.classList.toggle('on', need.has('rice'));
    box.querySelector('.ring-nori.' + c)?.classList.toggle('on', need.has('nori'));
    box.querySelectorAll('.binring.' + c).forEach((e) => e.remove());
    S.bins.forEach((b, i) => { const r = S.rects['bin' + i]; if (r && need.has(b.id)) mk('binring on ' + c, { x: r.x, y: r.y - r.h * 0.05, w: r.w, h: r.h }); });
  }

  // ---------------- input ----------------
  // what is under a point: a shared thing (plates, tea, miso, a customer) or a thing on one player's station
  hit(x, y) {
    // where hit areas overlap (small boxes in co-op, the board's edge), the one whose centre is closest wins
    const depth = (r) => (r && r.w > 0 && r.h > 0 ? Math.max(Math.abs(x - r.x) / (r.w / 2), Math.abs(y - r.y) / (r.h / 2)) : 9);
    let best = null, bd = 1;
    for (const [k, r] of Object.entries(this.rects || {})) { const d = depth(r); if (d < bd) { bd = d; best = { k }; } }
    for (const S of this.act || []) for (const [k, r] of Object.entries(S.rects)) { const d = depth(r); if (d < bd) { bd = d; best = { k, S }; } }
    if (best) return best;
    // an order bubble: peek at the recipes
    for (const c of this.customers) {
      if (c.leaving || !c.arrived || !c.el) continue;
      const b = c.el.getBoundingClientRect();
      if (x > b.left - 6 && x < b.right + 6 && y > b.top - 6 && y < b.bottom + 4) return { k: 'peek:' + this.customers.indexOf(c) };
    }
    // customers: test around their projected body
    for (const c of this.customers) {
      if (c.leaving || !c.arrived) continue;
      const p = c.cust.group.position.clone(); p.y = STEP + 0.75 * this.custScale; p.project(this.camera);
      const sx = (p.x + 1) / 2 * this.w, sy = (1 - p.y) / 2 * this.h;
      if (Math.abs(x - sx) < this.w * (this.coop && !this.land ? 0.12 : 0.15) && Math.abs(y - sy) < this.h * 0.12) return { k: 'cust:' + this.customers.indexOf(c) };
    }
    return null;
  }
  tap(x, y) {
    if (!this.active || this.paused) return;
    const hit = this.hit(x, y);
    if (!hit) return;
    const h = hit.k, S = hit.S;
    const by = this.online ? this.game.net.me : S ? S.i : this.coop && x > this.w / 2 ? 1 : 0;
    // online, each phone cooks on its own board (the other one is your partner's)
    if (S && !this.mine(S)) { this.audio.play('tap'); this.wiggleBoard(S); return; }
    if (h.startsWith('bin')) return this.perform({ t: 'add', s: S.i, id: S.bins[+h.slice(3)].id, r: h });
    if (h === 'rice' || h === 'nori') return this.perform({ t: 'add', s: S.i, id: h, r: h });
    if (h === 'tea' || h === 'miso') return this.perform({ t: 'pour', id: h, by });
    if (h.startsWith('peek:')) {
      const c = this.customers[+h.slice(5)]; if (!c) return;
      // holding something they ordered? a tap on their bubble serves it
      if (this.tray.some((x) => !x.moving && c.order.some((o) => !o.done && o.id === x.id))) return this.perform({ t: 'cust', c: c.id, by });
      // a cheat sheet that costs tip needs a second tap, so a stray touch never costs money
      const free = c.peeked || c.order.every((o) => o.done || !RECIPES[o.id].ing.length || this.learning(o.id)), now = performance.now();
      if (!free && !(c.peekArm && now - c.peekArm < 2500)) { c.peekArm = now; this.audio.play('tap'); this.wiggleEl?.(c.el); this.toast('¿Ver la chuleta? Toca otra vez (este cliente dará media propina)'); return; }
      c.peekArm = 0; this.perform({ t: 'peek', c: c.id, by }); return;
    }
    if (h === 'board') return this.perform({ t: 'board', s: S.i });
    if (h.startsWith('tray')) { const t = this.tray[+h.slice(4)]; if (t) this.perform({ t: 'tray', p: t.pid, by }); return; }
    if (h.startsWith('cust:')) { const c = this.customers[+h.slice(5)]; if (c) this.perform({ t: 'cust', c: c.id, by }); }
  }
  // is a board waiting for a swipe (roll or cut) that could start here? then a touch waits until it lifts
  expectsSwipe(x, y) {
    return (this.act || []).some((o) => {
      const r = o.rects?.board; if (!r || !this.mine(o) || !['ready-roll', 'rolled', 'ready-slice'].includes(o.stage)) return false;
      return y > r.y - r.h * 2 && y < r.y + r.h * 1.6 && (!this.coop || Math.abs(x - r.x) < r.w * 0.9);
    });
  }
  swipe(dx, dy, x0, y0) {
    if (!this.active || this.paused) return;
    // the swipe belongs to the board it started on (or the nearest one)
    let S = null, best = Infinity;
    for (const o of this.act) {
      const r = o.rects.board; if (!r || !this.mine(o)) continue;
      if (!(y0 > r.y - r.h * 2 && y0 < r.y + r.h * 1.6)) continue;
      const d = Math.abs(x0 - r.x); if (this.coop && d > r.w * 0.9) continue;
      if (d < best) { best = d; S = o; }
    }
    if (!S) return;
    if (S.stage === 'ready-roll' && dy < -30 && Math.abs(dy) > Math.abs(dx) * 0.8) return this.perform({ t: 'roll', s: S.i });
    if ((S.stage === 'rolled' || S.stage === 'ready-slice') && Math.abs(dx) > 30) return this.perform({ t: 'cut', s: S.i });
    if (S.stage === 'ready-form') return this.perform({ t: 'form', s: S.i });
  }

  // ---------------- two phones ----------------
  // Every player action goes through act(). Alone it simply happens. Online, the host's phone runs it and
  // tells the other phone what happened (in order), so both kitchens stay the same.
  get online() { return this.game.net.on; }
  get guest() { return this.game.net.isGuest; }
  mine(S) { return !this.online || S.i === this.game.net.me; }
  buzz(p) { if (!this.remote) this.game.vibrate(p); }
  perform(a) {
    if (!this.active || this.paused) return;
    const n = this.game.net;
    if (!n.on) return this.run(a);
    a.by = n.me;
    if (n.isHost) this.run(a); else n.send('act', a);
  }
  // host (or alone): turn a request into what happens
  run(a) {
    if (!this.active) return;
    if (a.t === 'tray') {
      const t = this.tray.find((x) => x.pid === a.p); if (!t || t.moving) return;
      const c = this.wantsPlate(t);
      if (c) return this.emit({ t: 'deliver', p: t.pid, c: c.id, by: a.by, g: this.duel ? this.scoreFor(t, c) : null });
      const now = performance.now(), local = !this.online || a.by === this.game.net.me;
      if (t.arm && now - t.arm < 2500) return this.emit({ t: 'discard', p: t.pid, by: a.by });
      t.arm = now; if (local) { this.audio.play('error'); this.toast('Nadie lo pide ahora. Toca otra vez para tirarlo'); this.shake(t.obj); }
      return;
    }
    if (a.t === 'cust') {
      const c = this.custById(a.c); if (!c || c.leaving || !c.arrived) return;
      const t = this.tray.find((x) => !x.moving && c.order.some((o) => !o.done && o.id === x.id));
      if (!t) { this.audio.play('tap'); c.cust.bounce(0.5); return; }
      return this.emit({ t: 'deliver', p: t.pid, c: c.id, by: a.by, g: this.duel ? this.scoreFor(t, c) : null });
    }
    this.emit(a);
  }
  emit(e) { this.apply(e); if (this.game.net.isHost) this.game.net.send('ev', e); }
  // both phones: make it happen
  apply(e) {
    if (!this.active) return;
    const S = this.stations[e.s ?? 0];
    this.remote = this.online && e.by != null && e.by !== this.game.net.me;
    this.curBy = e.by ?? e.s ?? 0;
    try {
      this.on(S, () => {
        switch (e.t) {
          case 'add': return this.addIngredient(e.id, S.rects[e.r] || S.rects.board);
          case 'board': return this.boardTap();
          case 'roll': return this.doRoll();
          case 'cut': return this.doCut();
          case 'form': return this.doForm();
          case 'pour': return this.pour(e.id);
          case 'trash': return this.trash();
          case 'dance': return this.dance();
          case 'turbo': return this.startTurbo(e.by ?? 0);
          case 'deliver': { const t = this.plate(e.p), c = this.custById(e.c); if (!t || !c || t.moving) return this.later(e); return this.deliver(t, c, e.g); }
          case 'discard': { const t = this.plate(e.p); if (!t) return this.later(e); return this.discard(t); }
          case 'spawn': return this.spawnFrom(e.def);
          case 'peek': { const c = this.custById(e.c); if (c && !c.leaving) this.peek(c); return; }
          case 'lost': { const c = this.custById(e.c); if (c && !c.leaving) this.loseCustomer(c); return; }
          case 'closing': return this.startClosing();
          case 'time': this.time = e.v; this.state.d.money = e.m; this.rivalScore = e.r || this.rivalScore; if (e.pts) { this.pts = e.pts; this.meter = e.mt; this.turboT = e.tt; this.refreshDuel(); } return;
        }
      });
    } finally { this.remote = false; }
  }
  nameOf(i) { return i ? this.state.d.p2.name : 'Kiri'; }
  // points for a dish, for whoever cooked it: price, faster is better, double in turbo, half if peeked, gold bonus
  scoreFor(t, c) {
    const frac = c.patience / c.maxP, by = t.by || 0;
    let p = RECIPES[t.id].price * (0.6 + 0.6 * frac) * (this.turboT[by] > 0 ? 2 : 1) * (c.peeked ? 0.5 : 1);
    if (c.gold) p += 15;
    const m = c.peeked ? 0.05 : 0.16 + 0.14 * frac + (c.gold ? 0.2 : 0);
    return { by, pts: Math.round(p), m };
  }
  award(g, at) {
    if (!this.duel || !g) return;
    this.pts[g.by] += g.pts;
    if (this.turboT[g.by] <= 0) this.meter[g.by] = Math.min(1, this.meter[g.by] + g.m);
    if (at) this.floater(at.x, at.y - 46, `+${g.pts} ${this.nameOf(g.by)}`, 'duel d' + g.by);
    if (this.meter[g.by] >= 1 && !this.remote && (!this.online || g.by === this.game.net.me)) this.audio.play('turboReady');
    this.refreshDuel();
  }
  startTurbo(by) {
    if (!this.duel || this.meter[by] < 1 || this.turboT[by] > 0) return;
    this.meter[by] = 0; this.turboT[by] = 10;
    this.audio.play('turbo'); this.buzz([30, 30, 60]);
    this.banner(`¡Turbo de ${this.nameOf(by)}!`, 'Puntos dobles y cortes rápidos durante 10 s');
    this.refreshDuel();
  }
  refreshDuel() {
    if (!this.duel) return;
    const [a, b] = this.pts, tot = Math.max(1, a + b);
    this.$('.duel .p0 em').textContent = a; this.$('.duel .p1 em').textContent = b;
    this.$('.duel .dbar .a').style.width = (a + b ? (a / tot) * 100 : 50) + '%';
    this.$('.duel').classList.toggle('lead0', a > b); this.$('.duel').classList.toggle('lead1', b > a);
    const me = this.online ? this.game.net.me : null;
    for (const i of [0, 1]) {
      const el = this.$('.tb' + i), show = me == null || me === i;
      el.classList.toggle('hidden', !show);
      el.classList.toggle('ready', this.meter[i] >= 1 && this.turboT[i] <= 0); el.classList.toggle('on', this.turboT[i] > 0);
      el.querySelector('.tm').style.height = (this.turboT[i] > 0 ? (this.turboT[i] / 10) * 100 : this.meter[i] * 100) + '%';
    }
  }
  // a plate still flying to the pass on this phone: try again in a moment
  later(e) { e.tries = (e.tries || 0) + 1; if (e.tries < 20) setTimeout(() => this.apply(e), 100); }
  plate(pid) { return this.tray.find((t) => t.pid === pid); }
  custById(id) { return this.customers.find((c) => c.id === id); }
  wantsPlate(t) { return this.customers.filter((c) => c.arrived && !c.leaving && c.order.some((o) => !o.done && o.id === t.id)).sort((a, b) => a.patience / a.maxP - b.patience / b.maxP)[0]; }
  wiggleBoard(S) { this.on(S, () => this.wiggle()); }

  // ---------------- cooking ----------------
  addIngredient(id, r) {
    if (this.stage !== 'assemble' && !this.stage.startsWith('ready')) { this.audio.play('error'); return; }
    if (this.items.length >= 7) { this.toast('La tabla está llena'); this.audio.play('error'); return; }
    if (this.state.stockOf(id) <= 0) { this.toast(`Sin ${INGREDIENTS[id].name.toLowerCase()}: compra más en el Mercado`); this.audio.play('error'); return; }
    this.state.take(id);
    this.items.push(id);
    this.audio.play(id === 'rice' ? 'rice' : id === 'nori' ? 'nori' : 'ing:' + id);
    this.buzz(HAPTIC.pick);
    const S = this.S, host = id === 'rice' ? this.rice : id === 'nori' ? this.nori : this.bins.find((b) => b.id === id)?.obj;
    this.squash(host);
    // the piece hops from its bin to the board
    const obj = piece(id); const from = this.screenToCounter(r.x, r.y);
    obj.position.copy(from); const s0 = this.boardScale * 0.8; obj.scale.setScalar(s0);
    this.scene.add(obj);
    const to = this.board.localToWorld(new THREE.Vector3(0, 0.1, 0));
    const bsc = this.boardScale;
    this.tween(0.22, (k) => { obj.position.lerpVectors(from, to, k); obj.position.y += Math.sin(k * Math.PI) * 0.08 * bsc * 3; }, () => { this.scene.remove(obj); this.on(S, () => this.refreshBoard()); });
    this.renderBadges();
  }
  screenToCounter(x, y) {
    const nx = x / this.w * 2 - 1, ny = 1 - y / this.h * 2;
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    const t = (CY + 0.05 - this.camera.position.y) / v.y; return this.camera.position.clone().addScaledVector(v, t);
  }
  squash(obj) { if (!obj) return; const s = (obj.userData.sq ??= obj.scale.x); this.tween(0.25, (k) => { const q = 1 + Math.sin(k * Math.PI) * 0.12; obj.scale.set(s * q, s / q, s * q); }, () => { obj.scale.setScalar(s); delete obj.userData.sq; }); }

  refreshBoard() {
    this.content.clear();
    const r = matchRecipe(this.items);
    this.made = r && this.state.knows(r) ? r : null;
    // lay out what is on the mat
    const has = (x) => this.items.includes(x);
    const fill = this.items.filter((x) => x !== 'rice' && x !== 'nori');
    if (has('nori')) { const n = piece('nori'); n.scale.set(1.9, 1, 1.75); this.content.add(n); }
    if (has('rice')) {
      if (has('nori') || fill.length > 1) { const sl = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.03, 0.3, 2, 0.012), mat('#ffffff', { map: piece('rice').children[0].material.map, roughness: 0.85 })); sl.position.y = 0.02; sl.castShadow = sl.receiveShadow = true; this.content.add(sl); }
      else { const m = piece('rice'); m.scale.setScalar(1.3); this.content.add(m); }
    }
    const baseY = has('rice') ? 0.035 : has('nori') ? 0.012 : 0;
    // fillings in tidy rows on the rice (up to three per row), a touch smaller when there are many
    const n = fill.length, cols = n <= 3 ? n : Math.ceil(n / 2), rows = Math.ceil(n / Math.max(1, cols));
    const k = n <= 2 ? 1 : n <= 3 ? 0.9 : n <= 4 ? 0.8 : 0.7, gx = Math.min(0.15, 0.46 / Math.max(1, cols)), gz = 0.14;
    fill.forEach((id, i) => {
      const p = piece(id), r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols);
      p.position.set((c - (inRow - 1) / 2) * gx, baseY + r * 0.004, (r - (rows - 1) / 2) * gz);
      p.scale.multiplyScalar((id === 'ikura' ? 1.4 : 1) * k);
      p.rotation.y += (i % 2 ? 1 : -1) * 0.06;
      this.content.add(p);
    });
    // what to do next
    if (this.items.length === 0) this.stage = 'assemble';
    else if (this.made) { const k = RECIPES[this.made].kind; this.stage = k === 'roll' ? 'ready-roll' : k === 'slice' ? 'ready-slice' : 'ready-form'; }
    else this.stage = 'assemble';
    if (this.stage === 'ready-slice') { this.content.clear(); this.content.add(fishBlock()); this.cuts = 0; this.needCuts = upg.cuts(this.state.level('knife')); }
    this.S.trashEl.classList.toggle('hidden', this.items.length === 0 || !this.mine(this.S));
    this.updateHintForStage();
    this.dirtyGuides(); for (const o of this.act || [this.S]) this.on(o, () => this.updateGuide());
  }
  updateHintForStage() {
    const verbose = this.state.d.day <= 3;
    const m = {
      'ready-form': verbose ? 'Toca la tabla para formar' : 'Toca para formar',
      'ready-roll': 'Desliza hacia arriba para enrollar',
      'rolled': `Desliza de lado para cortar (${this.needCuts - this.cuts})`,
      'ready-slice': `Desliza de lado para cortar (${this.needCuts - this.cuts})`,
    }[this.stage];
    const t = this.targetDish();
    if (m && this.made && t && t !== this.made && isPartialOf(this.items, t)) this.hint(''); // the guide shows what is still missing
    else if (m) this.hint(m);
    else if (this.items.length && !this.made) {
      const r = matchRecipe(this.items);
      this.hint(r && !this.state.knows(r) ? 'Aún no conoces esa receta' : this.need?.length === 0 && this.targetDish() ? 'Eso no es lo que piden: tíralo' : '');
    } else if (this.tutorial && this.items.length === 0 && this.customers.some((c) => c.arrived)) this.hint('Toca los ingredientes marcados');
    else this.hint('');
  }
  boardTap() {
    if (this.stage === 'ready-form') return this.doForm();
    if (this.stage === 'ready-roll') { this.hint('Desliza hacia arriba para enrollar'); this.wiggle(); return; }
    if (this.stage === 'rolled' || this.stage === 'ready-slice') return this.doCut();
    if (this.items.length && !this.made) { this.audio.play('error'); this.wiggle(); }
  }
  wiggle() { const b = this.content; this.tween(0.3, (k) => { b.position.x = Math.sin(k * Math.PI * 6) * 0.02 * (1 - k); }, () => (b.position.x = 0)); }
  trayFull() {
    if (this.tray.length < this.trayMax) return false;
    this.toast('La barra está llena: sirve algún plato'); this.audio.play('error'); return true;
  }
  doForm() {
    if (this.trayFull()) return;
    const S = this.S, c = this.content, id = this.made; this.stage = 'busy'; this.audio.play('form'); this.buzz(15);
    this.tween(0.28, (k) => { const q = 1 - Math.sin(k * Math.PI) * 0.35; c.scale.set(1 + (1 - q) * 0.5, q, 1 + (1 - q) * 0.5); }, () => {
      c.scale.set(1, 1, 1); this.on(S, () => this.finish(id)); this.stats.forms++;
    });
  }
  doRoll() {
    const S = this.S, id = this.made; this.stage = 'busy'; this.audio.play('roll'); this.buzz(20);
    this.needCuts = upg.cuts(this.state.level('knife')); this.cuts = 0;
    this.tween(0.45, (k) => { S.mat.rotation.x = -Math.sin(k * Math.PI) * 0.6; S.content.scale.z = 1 - k * 0.7; S.content.position.z = -k * 0.06; }, () => this.on(S, () => {
      this.mat.rotation.x = 0; this.content.scale.z = 1; this.content.position.z = 0;
      this.content.clear(); const log = rollLog(id); this.content.add(log); this.log = log;
      this.stage = 'rolled'; this.updateHintForStage();
    }));
  }
  doCut() {
    if (this.stage !== 'rolled' && this.stage !== 'ready-slice') return;
    if (this.cuts >= this.needCuts - (this.turboT[this.S.i] > 0 ? 2 : 1) && this.trayFull()) return;
    this.cuts = Math.min(this.needCuts, this.cuts + (this.duel && this.turboT[this.S.i] > 0 ? 2 : 1));
    this.audio.play('chop'); this.buzz(HAPTIC.chop);
    const x = -0.2 + (this.cuts / (this.needCuts + 1)) * 0.4;
    const S = this.S, kn = this.knife; kn.rotation.set(0, 0, 0);
    this.tween(0.16, (k) => { kn.position.set(x, 0.3 - Math.sin(k * Math.PI) * 0.22, 0); }, () => { kn.position.copy(S.knifeRest); kn.rotation.copy(S.knifeRot); });
    // nudge the pieces apart
    this.content.children.forEach((c, i) => { c.position.x += (i % 2 ? 1 : -1) * 0.006; });
    if (this.cuts >= this.needCuts) {
      const id = this.made; this.stage = 'busy';
      setTimeout(() => { if (!this.active) return; this.on(S, () => this.finish(id)); if (RECIPES[id].kind === 'roll') this.stats.rolls++; else this.stats.forms++; }, 170);
    } else this.updateHintForStage();
  }
  // Move a finished dish from the board to the next free plate slot on the pass.
  finish(id) {
    const obj = dish(id);
    const from = this.board.localToWorld(new THREE.Vector3(0, 0.07, 0));
    this.content.clear(); this.items = []; this.log = null; this.S.dishes++;
    this.addToTray(id, obj, from, this.boardScale * 1.4, this.S.i + '.' + this.S.seq++, this.S.i);
    const m = (this.state.d.mastery ||= {}), was = m[id] || 0; m[id] = was + 1;
    if (was + 1 === LEARN_TIMES && !this.tutorial && this.game.settings.guides !== 'always') setTimeout(() => this.toast(`${RECIPES[id].name}: ya te la sabes. La próxima vez, de memoria`), 600);
    this.audio.play('ready'); this.burst(from, 8, this.boardScale * 0.9); this.buzz(HAPTIC.place);
    this.refreshBoard();
    if (this.tutorial) this.hint('Toca el plato para servirlo');
  }
  addToTray(id, obj, from, s0, pid, by = 0) {
    const i = this.tray.length, slot = this.traySlots[i];
    const t = { id, obj, moving: true, pid, by }; this.tray.push(t);
    obj.position.copy(from); obj.scale.setScalar(s0); this.dishGroup.add(obj);
    this.tween(0.35, (k) => { const e = ease(k); obj.position.lerpVectors(from, slot.p, e); obj.position.y += Math.sin(k * Math.PI) * 0.12; obj.scale.setScalar(THREE.MathUtils.lerp(s0, slot.s, e)); }, () => { t.moving = false; });
    this.dirtyGuides();
  }
  relayoutTray() {
    this.tray.forEach((t, i) => {
      const sl = this.traySlots[i]; if (t.moving) return;
      const from = t.obj.position.clone();
      this.tween(0.2, (k) => t.obj.position.lerpVectors(from, sl.p, ease(k)));
    });
  }
  pour(which) {
    const id = which;
    if (!this.state.knows(id)) return;
    if (this.trayFull()) return;
    this.audio.play('pour'); this.buzz(10);
    const host = which === 'tea' ? this.tea : this.miso;
    this.squash(host);
    const obj = dish(id); const from = host.position.clone(); from.y += 0.05;
    this.addToTray(id, obj, from, host.scale.x * 0.8, 'p' + this.pourSeq++, this.curBy || 0);
    this.stats.drinks++;
  }
  trash() {
    if (!this.items.length) return;
    this.audio.play('trash'); this.buzz(20);
    const c = this.content.clone(); c.position.copy(this.board.localToWorld(new THREE.Vector3(0, 0.07, 0))); c.scale.setScalar(this.boardScale); this.scene.add(c);
    this.tween(0.35, (k) => { c.position.x += 0.02; c.position.y -= k * 0.02; c.scale.setScalar(this.boardScale * (1 - k)); }, () => this.scene.remove(c));
    this.items = []; this.refreshBoard();
    if (this.combo >= 3) this.toast('Combo perdido');
    this.combo = 0; this.updateHud();
  }

  // ---------------- serving ----------------
  discard(t) {
    this.tray.splice(this.tray.indexOf(t), 1); this.relayoutTray();
    const o = t.obj, s0 = o.scale.x, y0 = o.position.y;
    this.audio.play('trash');
    this.tween(0.3, (k) => { o.scale.setScalar(s0 * (1 - k)); o.position.y = y0 + Math.sin(k * Math.PI) * 0.05; }, () => this.dishGroup.remove(o));
    this.dirtyGuides();
  }
  // Kiri dances behind the counter: waiting customers cheer up and passers-by come over.
  dance() {
    if (!this.active || this.paused || this.closing || this.danceCd > 0) { if (this.danceCd > 0 || this.closing) this.audio.play('error'); return; }
    this.danceCd = this.danceMax; this.stats.dances++;
    this.audio.play('dance'); this.buzz([20, 40, 20]);
    for (const c of this.customers) if (c.arrived && !c.leaving) { c.patience = Math.min(c.maxP, c.patience + c.maxP * 0.3); c.cust.dance(1.6); }
    this.spawnT = Math.min(this.spawnT, 0.8);
    this.banner('¡A bailar!', 'Los clientes se animan', 1.4);
    // the whole counter bobs to the beat
    const cam = this.camera, y0 = cam.position.y;
    this.tween(1.2, (k) => { cam.position.y = y0 + Math.abs(Math.sin(k * Math.PI * 4)) * 0.025; cam.rotation.z = Math.sin(k * Math.PI * 4) * 0.015; }, () => { cam.position.y = y0; cam.rotation.z = 0; });
  }
  shake(obj) { const x = obj.position.x; this.tween(0.3, (k) => (obj.position.x = x + Math.sin(k * 30) * 0.01 * (1 - k)), () => (obj.position.x = x)); }
  deliver(t, c, g) {
    const item = c.order.find((o) => !o.done && o.id === t.id); item.done = true;
    if (this.duel) { const p = c.cust.group.position.clone(); p.y = STEP + 1.2 * this.custScale; p.project(this.camera); this.award(g || this.scoreFor(t, c), { x: (p.x + 1) / 2 * this.w, y: (1 - p.y) / 2 * this.h }); }
    this.tray.splice(this.tray.indexOf(t), 1); this.relayoutTray();
    const obj = t.obj, from = obj.position.clone(), s0 = obj.scale.x;
    const to = c.cust.group.position.clone(); to.y = STEP + 0.55 * this.custScale; to.z += 0.35;
    this.audio.play('serve'); this.buzz(10);
    this.tween(0.4, (k) => { const e = ease(k); obj.position.lerpVectors(from, to, e); obj.position.y += Math.sin(k * Math.PI) * 0.35; obj.scale.setScalar(THREE.MathUtils.lerp(s0, s0 * 1.2, e)); }, () => {
      this.dishGroup.remove(obj);
      c.cust.setExpr('yum', 0.6); c.cust.bounce(0.6);
      if (c.order.every((o) => o.done)) this.complete(c);
      this.renderBubble(c);
    });
    this.dirtyGuides();
  }
  complete(c) {
    const d = this.district, st = this.state;
    const frac = c.patience / c.maxP;
    const base = c.order.reduce((s, o) => s + RECIPES[o.id].price, 0);
    if (!c.peeked) this.combo++;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
    const tip = Math.round(base * (0.08 + 0.42 * frac) * d.tip * st.tier().tip * upg.tip(st.level('lantern')) * (1 + Math.min(this.combo, 10) * 0.04) * (c.vip ? 1.5 : 1) * (this.buff === 'tips' ? 1.2 : 1) * (c.peeked ? 0.5 : 1));
    const total = base + tip;
    st.earn(total); st.d.stats.earned += total; st.d.stats.served++;
    this.stats.served++; this.stats.earned += total; this.stats.tips += tip;
    const perfect = frac > 0.55; if (perfect) this.stats.perfect++;
    const rep = 1 + (perfect ? 1 : 0) + (c.vip ? 2 : 0); st.d.rep += rep; this.stats.rep += rep;
    st.d.stats.bestCombo = Math.max(st.d.stats.bestCombo, this.combo);
    c.cust.setExpr('happy', 2); c.cust.cheer();
    this.audio.play('cash'); setTimeout(() => this.audio.play('happy'), 120);
    if (this.combo >= 2) this.audio.play('combo', { n: this.combo });
    const p = c.cust.group.position.clone(); p.y = STEP + 1.2 * this.custScale; p.project(this.camera);
    const sx = (p.x + 1) / 2 * this.w, sy = (1 - p.y) / 2 * this.h;
    this.floater(sx, sy, `+${total}`, 'money');
    this.coinRain(sx, sy + 20, Math.min(10, 3 + Math.round(total / 12)));
    this.burst(c.cust.group.position.clone().setY(STEP + 1.0 * this.custScale), perfect ? 16 : 9, this.custScale * 1.6, perfect ? null : '#FFF3B0');
    this.buzz(this.combo >= 3 ? HAPTIC.combo : perfect ? HAPTIC.perfect : HAPTIC.success);
    if (tip > 0) setTimeout(() => this.floater(sx, sy + 30, `propina +${tip}`, 'tip'), 200);
    if (perfect) setTimeout(() => this.floater(sx, sy - 30, '¡Encantado!', 'love'), 350);
    if (c.vip) {
      const v = c.vip, h = (st.d.vip[v.id] || 0) + 1; st.d.vip[v.id] = h; this.stats.vip = { id: v.id, name: v.name, hearts: h, line: v.line };
      const gift = VIP_GIFTS[h]; if (gift) { st.earn(gift.money); this.stats.vip.gift = gift.money; }
      setTimeout(() => this.floater(sx, sy - 60, `♥ ${v.name}`, 'love'), 500);
    }
    this.leave(c, true);
    this.updateHud();
  }
  leave(c, happy) {
    c.leaving = true;
    if (c.slot != null) this.slots[c.slot] = null;
    c.el?.classList.add('gone'); setTimeout(() => c.el?.remove(), 400);
    const dir = c.cust.group.position.x < 0 ? -1 : 1;
    setTimeout(() => c.cust.walkTo(dir * this.offX * 1.4, this.custZ - 0.6, () => { this.custGroup.remove(c.cust.group); this.customers.splice(this.customers.indexOf(c), 1); }), happy ? 900 : 300);
    this.dirtyGuides();
  }

  // ---------------- customers ----------------
  // the host decides who comes (so both phones get the same customer), spawnFrom() makes them walk up
  spawnDef() {
    const free = this.slots.map((s, i) => (s ? -1 : i)).filter((i) => i >= 0);
    if (!free.length) return null;
    const slot = free[Math.floor(Math.random() * free.length)];
    const st = this.state, d = this.district;
    let vip = null;
    if (this.vipToday && this.time > DAY_SECONDS * 0.25 && !this.vipShown) vip = this.vipToday;
    // vary the crowd: prefer a species nobody at the counter (or the last one served) already is
    const busy = new Set(this.customers.filter((c) => !c.leaving).map((c) => c.cust.species).concat(this.lastSpecies || []));
    const fresh = d.species.filter((s) => !busy.has(s));
    const pool = fresh.length ? fresh : d.species;
    const sp = vip ? vip.species : pick(pool);
    const known = st.d.recipes;
    const pickDish = () => {
      const pool = [];
      for (const r of known) {
        const R = RECIPES[r];
        const stockOk = R.ing.every((i) => st.stockOf(i) > 0);
        let w = d.fav.includes(r) ? 3 : 1; if (!stockOk) w *= 0.15; if (R.kind === 'station') w *= 0.6;
        pool.push([r, w]);
      }
      let x = Math.random() * pool.reduce((s, p) => s + p[1], 0);
      for (const [r, w] of pool) { x -= w; if (x <= 0) return r; }
      return pool[0][0];
    };
    const rep = st.d.rep;
    const maxItems = this.tutorial ? 1 : rep < 8 ? 1 : rep < 30 ? 2 : 3;
    let n = 1 + Math.floor(Math.random() * maxItems);
    if (maxItems === 3 && Math.random() < 0.5 && !this.district.long) n = Math.min(n, 2);
    const order = [];
    if (vip) order.push({ id: vip.fav, done: false });
    else if (this.tutorial && this.stats.served === 0 && !this.customers.length) order.push({ id: 'nigiri_salmon', done: false });
    else for (let i = 0; i < n; i++) order.push({ id: pickDish(), done: false });
    // keep at most one drink per order
    const drinks = order.filter((o) => RECIPES[o.id].kind === 'station');
    if (drinks.length > 1) for (const o of drinks.slice(1)) o.id = 'nigiri_salmon';
    let maxP = 30 + order.reduce((s, o) => s + ({ roll: 15, slice: 13, form: 10, station: 5 }[RECIPES[o.id].kind]), 0);
    maxP *= upg.patience(st.level('speaker')) * (1 + st.charm() * 0.015) * (vip ? 1.3 : 1) * (this.tutorial ? 2.5 : 1) * (this.buff === 'calm' ? 1.25 : 1) * (this.district.patience || 1);
    const side = slot === 0 ? -1 : slot === 2 ? 1 : Math.random() < 0.5 ? -1 : 1;
    const gold = this.duel && !vip && this.time > 15 && Math.random() < 0.2;
    return { gold, id: this.custSeq++, slot, sp, model: pick(SPECIES[sp].models), outfit: vip ? vip.outfit : pick(OUTFITS), hat: vip ? vip.hat : pick(HATS), scale: vip ? 1.02 : 0.95 + Math.random() * 0.1, order: order.map((o) => o.id), maxP, vip: vip?.id || null, side };
  }
  spawnFrom(def) {
    const vip = def.vip ? VIPS.find((v) => v.id === def.vip) : null;
    if (vip) this.vipShown = true;
    const cust = new Customer({ species: def.sp, model: def.model, outfit: def.outfit, hat: def.hat, scale: def.scale });
    this.lastSpecies = cust.species;
    const order = def.order.map((id) => ({ id, done: false })), slot = def.slot, side = def.side, maxP = def.maxP;
    const c = { id: def.id, cust, order, slot, patience: maxP, maxP, arrived: false, leaving: false, vip, gold: !!def.gold };
    if (c.gold) cust.group.traverse((o) => { if (o.isMesh && o.material?.emissive) { o.material = o.material.clone(); o.material.emissive.set('#C8901A'); o.material.emissiveIntensity = 0.25; } });
    this.slots[slot] = c;
    cust.group.position.set(side * this.offX, STEP, this.custZ - 0.5);
    cust.group.scale.setScalar(cust.scale * this.custScale);
    cust.speed = 1.8 * this.custScale;
    this.custGroup.add(cust.group);
    cust.walkTo(this.slotX[slot], this.custZ, () => { c.arrived = true; cust.setExpr('wow', 0.5); cust.bounce(0.6); this.audio.play('arrive'); this.audio.voice?.(def.sp, 3 + c.order.length, 'talk', 0.15); this.makeBubble(c); this.dirtyGuides(); if (vip) this.banner(vip.name, 'Cliente habitual'); });
    this.customers.push(c);
  }
  loseCustomer(c) {
    c.cust.setExpr('angry', 3); this.audio.play('angry'); this.buzz(HAPTIC.error);
    this.stats.lost++; this.state.d.rep = Math.max(0, this.state.d.rep - 2); this.stats.rep -= 2;
    if (this.combo >= 2) this.toast('Combo perdido');
    this.combo = 0; this.updateHud();
    const pp = c.cust.group.position.clone(); pp.y = STEP + 1.2 * this.custScale; pp.project(this.camera);
    this.floater((pp.x + 1) / 2 * this.w, (1 - pp.y) / 2 * this.h, '¡Se cansó!', 'bad');
    this.leave(c, false);
  }
  startClosing() { if (this.closing) return; this.closing = true; this.banner('Último pedido', 'Atiende a quien queda'); }
  makeBubble(c) {
    const el = document.createElement('div'); el.className = 'bubble' + (c.vip ? ' vip' : '') + (c.gold ? ' gold' : '');
    if (c.gold) { this.audio.play('gold'); if (!this.goldTold) { this.goldTold = true; this.toast('¡Cliente dorado! +15 puntos por plato a quien le sirva'); } }
    this.$('.bubbles').appendChild(el); c.el = el; this.renderBubble(c);
  }
  renderBubble(c) {
    if (!c.el) return;
    const open = c.peekShow && !c.leaving;
    const recipe = (id) => RECIPES[id].ing.length ? `<span class="rec">${RECIPES[id].ing.map((i) => `<img src="${this.game.icons[i]}" alt="${INGREDIENTS[i].name}">`).join('')}</span>` : '';
    c.el.classList.toggle('peek', !!open); c.el.classList.toggle('peeked', !!c.peeked);
    c.el.innerHTML = `${c.vip ? `<em>${c.vip.name}</em>` : ''}<div class="items">${c.order.map((o) => `<i class="${o.done ? 'done' : ''}"><img src="${this.game.icons[o.id]}" alt="${RECIPES[o.id].name}">${open && !o.done ? recipe(o.id) : ''}</i>`).join('')}</div><div class="pat"><i></i></div>`;
    c.patEl = c.el.querySelector('.pat i');
  }
  // Peeking at an order shows its recipes for a moment; that customer then pays half the tip and doesn't add to the combo.
  peek(c) {
    const learningAll = c.order.every((o) => o.done || !RECIPES[o.id].ing.length || this.learning(o.id));
    if (!learningAll && !c.peeked) { c.peeked = true; if (!this.remote) this.toast('Chuleta: este cliente dará media propina'); }
    if (this.remote) { this.renderBubble(c); return; } // only the cook who peeked sees the recipe
    this.audio.play('peek');
    c.peekShow = true; this.renderBubble(c);
    clearTimeout(c.peekT); c.peekT = setTimeout(() => { c.peekShow = false; this.renderBubble(c); }, PEEK_SECS * 1000);
  }

  // ---------------- tweens ----------------
  tween(dur, fn, done) { this.tweens.push({ t: 0, dur, fn, done }); }
  toast(t) { if (!this.remote) this.game.ui.toast(t); }

  // ---------------- frame ----------------
  update(dt) {
    if (!this.active) return;
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i]; tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.fn(k);
      if (k >= 1) { this.tweens.splice(i, 1); tw.done?.(); }
    }
    const T = (this.T = (this.T || 0) + dt);
    animateBackdrop(this.backdrop, T, dt);
    for (const p of this.sparks) {
      if (!p.visible) continue;
      const u = p.userData; u.life += dt; if (u.life >= u.max) { p.visible = false; continue; }
      u.v.y -= dt * 2.2 * (u.v.length() > 0 ? 1 : 0); p.position.addScaledVector(u.v, dt);
      const k = u.life / u.max; p.scale.setScalar(u.s * (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8)); p.material.opacity = 1 - k * 0.6;
    }
    if (this.moneyTarget != null && this.moneyShown !== this.moneyTarget) {
      const d = this.moneyTarget - this.moneyShown; this.moneyShown += Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) * Math.min(1, dt * 7)));
      if (Math.sign(this.moneyTarget - this.moneyShown) !== Math.sign(d)) this.moneyShown = this.moneyTarget;
      this.$('.money b').textContent = this.moneyShown;
    }
    // steam
    for (const p of this.steam) {
      const hk = p.userData.host, host = hk === 'miso' ? this.miso : this.stations[hk === 'rice1' ? 1 : 0].rice;
      p.visible = host.visible;
      p.userData.t = (p.userData.t + dt * 0.5) % 1; const k = p.userData.t, s = host.scale.x;
      p.position.set(host.position.x + Math.sin(k * 6 + p.id) * 0.03 * s, host.position.y + (0.3 + k * 0.5) * s, host.position.z);
      p.scale.setScalar(s * (0.08 + k * 0.16)); p.material.opacity = 0.22 * Math.sin(k * Math.PI);
    }
    if (this.paused) { this.render(); return; }
    // time of day
    const dist = this.district;
    this.time += dt;
    const p = clamp(this.time / DAY_SECONDS, 0, 1);
    const k = dist.night ? 0.92 : dist.dawn ? 0.42 - p * 0.32 : 0.12 + p * 0.82; // dawn: from pink sunrise to full morning
    this.env.setTime(k);
    const nightK = clamp((k - 0.45) / 0.45, 0, 1);
    for (const l of this.lamps) l.emissiveIntensity = 0.1 + nightK * 2.2;
    this.game.bloom.strength = 0.18 + nightK * 0.5;
    this.game.truck.setNight(nightK);
    this.audio.setMood(nightK > 0.6 ? 'night' : 'day');
    if (this.danceCd > 0) { this.danceCd = Math.max(0, this.danceCd - dt); }
    const db = this.$('.dance'); db.classList.toggle('ready', this.danceCd === 0 && !this.closing); db.classList.toggle('off', this.closing); db.style.setProperty('--cd', (this.danceCd / this.danceMax * 360).toFixed(0) + 'deg');
    if (this.festival && !this.closing) {
      this.rivalScore += dt * (this.rivalGoal / DAY_SECONDS) * (0.6 + Math.random() * 0.8);
      this.rival?.update(dt, 0);
    }
    // customers arrive
    // online, the host's phone decides arrivals, closing time and who gives up; it also keeps the clock in step
    const lead = !this.guest;
    if (this.duel) for (const i of [0, 1]) if (this.turboT[i] > 0) { this.turboT[i] = Math.max(0, this.turboT[i] - dt); if (Math.floor(this.turboT[i] * 4) !== Math.floor((this.turboT[i] + dt) * 4)) this.refreshDuel(); }
    if (this.game.net.isHost && (this.syncT -= dt) <= 0) { this.syncT = 1.5; this.game.net.send('ev', { t: 'time', v: this.time, m: this.state.d.money, r: this.rivalScore, pts: this.pts, mt: this.meter, tt: this.turboT }); }
    if (!this.closing && lead) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const def = this.spawnDef(); if (def) this.emit({ t: 'spawn', def });
        const rate = dist.rate * upg.rate(this.state.level('sign')) * (1 + this.state.charm() * 0.02) * (this.buff === 'crowd' ? 1.3 : 1) * (this.coop ? 1.4 : 1);
        const busy = this.customers.filter((c) => !c.leaving).length;
        this.spawnT = (this.tutorial ? 14 : 7.5 + Math.random() * 5) / rate + busy * 1.2;
      }
      if (this.time >= DAY_SECONDS) this.emit({ t: 'closing' });
    }
    // patience
    for (const c of [...this.customers]) {
      let mood = 'idle';
      if (c.arrived && !c.leaving) {
        c.patience = lead ? c.patience - dt : Math.max(0.01, c.patience - dt);
        const f = c.patience / c.maxP;
        mood = f < 0.25 ? 'angry' : f < 0.5 ? 'sad' : 'idle';
        if (c.patEl) { c.patEl.style.width = (f * 100).toFixed(1) + '%'; c.patEl.className = f < 0.25 ? 'r' : f < 0.5 ? 'y' : ''; }
        if (c.patience <= 0 && lead) this.emit({ t: 'lost', c: c.id });
      }
      c.cust.update(dt, mood);
      if (c.el && !c.leaving) {
        const hp = c.cust.group.position.clone(); hp.y = STEP + 1.38 * this.custScale; hp.project(this.camera);
        // never under the top bar: on short screens the bubble slides down over the head instead
        if (!this.topY) this.topY = this.$('.svc-top').getBoundingClientRect().bottom;
        const minY = this.topY + (c.el.offsetHeight || 70) + 8;
        c.el.style.transform = `translate(${((hp.x + 1) / 2 * this.w).toFixed(1)}px, ${Math.max(minY, (1 - hp.y) / 2 * this.h).toFixed(1)}px)`;
      }
    }
    // the day ends when the last customer is gone
    if (this.closing && !this.ended && !this.customers.length && lead) {
      this.ended = true;
      this.state.d.stats.days++;
      if (this.coop) { this.stats.team = this.stations.map((S) => S.dishes); this.state.d.team.k += this.stats.team[0]; this.state.d.team.b += this.stats.team[1]; }
      if (this.duel) {
        const [a, b] = this.pts, w = a === b ? -1 : a > b ? 0 : 1, du = (this.state.d.duel ||= { w: [0, 0], best: [0, 0] });
        if (w >= 0) du.w[w]++;
        du.best = [Math.max(du.best[0], a), Math.max(du.best[1], b)];
        this.stats.duel = { pts: [a, b], winner: w, wins: [...du.w], names: ['Kiri', this.state.d.p2.name] };
      }
      if (this.festival) {
        const won = this.stats.earned > this.rivalScore;
        this.stats.festival = { won, you: this.stats.earned, them: Math.floor(this.rivalScore) };
        if (won) { this.state.earn(150); this.state.d.rep += 8; this.stats.rep += 8; this.state.d.festivals = (this.state.d.festivals || 0) + 1; }
      }
      this.state.save();
      setTimeout(() => this.game.endDay(this.stats), 900);
    }
    if (Math.floor(this.time * 4) !== this.hudTick) { this.hudTick = Math.floor(this.time * 4); this.updateHud(); for (const S of this.act) this.on(S, () => { this.updateGuide(); if (this.stage === 'assemble' || this.stage.startsWith('ready')) this.updateHintForStage(); }); }
    this.render();
  }
  render() { this.game.renderScene(this.scene, this.camera); }
}

// The cooking code reads and writes "the board", "the items on it" and so on; these go to the current station.
for (const k of ['items', 'made', 'stage', 'cuts', 'needCuts', 'log', 'content', 'mat', 'knife', 'board', 'boardScale', 'rice', 'nori', 'bins', 'knifeRest', 'knifeRot', 'need', 'guideKey']) {
  Object.defineProperty(Service.prototype, k, { get() { return this.S[k]; }, set(v) { this.S[k] = v; } });
}
