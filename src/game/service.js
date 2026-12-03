// The service: the chef's view from inside the truck. Counter with ingredient bins, rice cooker, nori,
// tea and miso stations, the bamboo board, the pass with finished plates, and customers at the window.
// The counter is laid out in screen space so it fits any phone; hits are tested against screen rects.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RECIPES, INGREDIENTS, DAY_SECONDS, districtById, upg, VIPS, VIP_GIFTS, matchRecipe, isPartialOf, BUFFS } from './data.js';
import { Truck } from './truck.js';
import { mat, piece, dish, rollLog, fishBlock } from './food.js';
import { woodTex, bambooTex, radialTex } from './tex.js';
import { Env, backdrop, animateBackdrop } from './world.js';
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
    this.board = new THREE.Group(); s.add(this.board);
    const bw = 0.9, bs = bw / 0.84; // the Japanese board, turned long side across
    this.board.add(kb('food/cutting-board-japanese', bs, Math.PI / 2));
    const bTop = 0.08 * bs;
    this.mat = new THREE.Group(); this.mat.position.y = bTop; this.board.add(this.mat);
    const bt = bambooTex(); bt.repeat.set(1, 1);
    this.matMesh = M(rb(0.62, 0.012, 0.4, 0.005, 1), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.7 }), 0, 0.006, 0); this.mat.add(this.matMesh);
    this.content = new THREE.Group(); this.content.position.y = bTop + 0.013; this.board.add(this.content);
    this.knife = new THREE.Group(); this.board.add(this.knife);
    const cleaver = kb('food/cooking-knife-chopping', 0.8); cleaver.rotation.set(-Math.PI / 2, 0, 0); cleaver.position.x = 0.04; this.knife.add(cleaver);
    this.knifeRest = new THREE.Vector3(0.36, bTop + 0.02, 0.02); this.knifeRot = new THREE.Euler(-Math.PI / 2, 0, Math.PI / 2); this.knife.position.copy(this.knifeRest); this.knife.rotation.copy(this.knifeRot);
    this.boardBase = bw;

    // rice: a pot of steaming rice with a paddle
    this.rice = new THREE.Group(); s.add(this.rice);
    this.rice.add(kb('food/pot', 0.5, Math.PI / 2));
    const mound = M(new THREE.SphereGeometry(0.145, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), flat('#FFFDF6', { roughness: 0.8 }), 0, 0.15, 0); mound.scale.y = 0.42; this.rice.add(mound);
    const paddle = new THREE.Group(); paddle.position.set(0.07, 0.17, 0.02); paddle.rotation.z = -0.7; this.rice.add(paddle);
    paddle.add(M(new THREE.BoxGeometry(0.03, 0.2, 0.012), flat('#E2BE84'), 0, 0.1, 0));
    paddle.add(M(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 7), flat('#E2BE84'), 0, 0, 0));
    this.riceGlow = mat('#A6D13A', { emissive: '#A6D13A', emissiveIntensity: 0.8 });
    this.rice.add(M(new THREE.SphereGeometry(0.014, 6, 4), this.riceGlow, 0, 0.09, 0.17));
    const riceBowl = piece('rice'); riceBowl.position.set(0, 0.24, 0); riceBowl.visible = false; this.rice.add(riceBowl);
    this.riceBase = 0.41;

    // nori sheets stacked on a wooden plate
    this.nori = new THREE.Group(); s.add(this.nori);
    this.nori.add(kb('food/plate-rectangle', 0.44));
    for (let i = 0; i < 6; i++) { const n = piece('nori'); n.position.y = 0.05 + i * 0.012; n.rotation.y = (i % 2 ? 1 : -1) * 0.05; this.nori.add(n); }
    this.noriBase = 0.38;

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
    for (let i = 0; i < 10; i++) { const p = new THREE.Sprite(sm.clone()); p.userData.t = i / 10; p.userData.host = i % 2 ? 'miso' : 'rice'; s.add(p); this.steam.push(p); }

    // little gold sparks for finished dishes and happy customers
    this.sparks = [];
    const spm = new THREE.SpriteMaterial({ map: radialTex('spark', 'rgba(255,236,160,1)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let i = 0; i < 40; i++) { const p = new THREE.Sprite(spm.clone()); p.visible = false; p.userData = { life: 0, v: new THREE.Vector3() }; s.add(p); this.sparks.push(p); }

    // the pass: a raised shelf where finished plates wait
    this.pass = M(rb(1, 0.06, 0.2, 0.02), new THREE.MeshStandardMaterial({ map: woodTex('#B98552', 'pass'), roughness: 0.6 }), 0, 0, 0); s.add(this.pass);
    this.passBase = 1;

    this.bins = []; // filled in setupBins()
    this.dishGroup = new THREE.Group(); s.add(this.dishGroup);
    this.custGroup = new THREE.Group(); s.add(this.custGroup);
  }

  setupBins() {
    for (const b of this.bins) this.scene.remove(b.obj);
    this.bins = [];
    const ids = this.state.neededIngredients();
    for (const id of ids) {
      const g = new THREE.Group();
      // a wooden masu box: rim, darker floor, three pieces piled up
      const wood = mat('#D9A86C', { flatShading: true, roughness: 0.7 }), inner = mat('#B98552', { flatShading: true, roughness: 0.8 });
      g.add(M(new THREE.BoxGeometry(0.34, 0.03, 0.26), wood, 0, 0.015, 0));
      for (const [x, z, w, d] of [[0, -0.12, 0.34, 0.02], [0, 0.12, 0.34, 0.02], [-0.16, 0, 0.02, 0.26], [0.16, 0, 0.02, 0.26]]) g.add(M(new THREE.BoxGeometry(w, 0.07, d), wood, x, 0.05, z));
      g.add(M(new THREE.BoxGeometry(0.3, 0.005, 0.22), inner, 0, 0.032, 0));
      const fill = new THREE.Group(); g.add(fill);
      for (let i = 0; i < 3; i++) { const p = piece(id); p.position.set(-0.075 + i * 0.075, 0.045 + (i % 2) * 0.014, (i - 1) * 0.035); p.rotation.y = (i - 1) * 0.3; p.scale.setScalar(1.05); fill.add(p); }
      this.scene.add(g);
      this.bins.push({ id, obj: g, fill, base: 0.34 });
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
      <div class="combo hidden"><b>x2</b><span>combo</span></div>
      <div class="layer bubbles"></div>
      <div class="layer badges"></div>
      <div class="guide hidden"></div>
      <div class="hint hidden"></div>
      <button class="trash hidden" aria-label="Tirar lo que hay en la tabla"><svg viewBox="0 0 24 24"><path d="M5 7h14l-1.2 12.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 7zm3-3h8l1 2H7l1-2z"/></svg></button>
      <button class="dance" aria-label="Bailar para animar a los clientes"><svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.8" fill="currentColor"/><circle cx="16.5" cy="16" r="2.8" fill="currentColor"/></svg><span>Bailar</span><i class="cd"></i></button>
      <div class="layer floaters"></div>
      <div class="banner hidden"></div>`;
    document.getElementById('ui').appendChild(d);
    this.$ = (q) => d.querySelector(q);
    this.$('.pause').addEventListener('click', () => { this.audio.play('tap'); this.game.ui.pauseMenu(); });
    this.$('.trash').addEventListener('click', () => this.trash());
    this.$('.dance').addEventListener('click', () => this.dance());
  }

  // ---------------- day lifecycle ----------------
  start(districtId) {
    const st = this.state.d;
    this.district = districtById(districtId);
    if (this.backdrop) this.scene.remove(this.backdrop);
    this.lamps = []; this.glow = [];
    this.backdrop = backdrop(this.district.theme, this.lamps, this.glow);
    this.scene.add(this.backdrop);
    this.game.applyPaint(this.wall.material);
    this.awnMat.map = this.game.truck.awnMat.map; this.awnMat.emissiveMap = this.awnMat.map; this.awnMat.needsUpdate = true;
    this.setupBins();
    this.miso.visible = this.state.knows('miso');
    // day state
    this.time = 0; this.closing = false; this.ended = false;
    this.customers = []; this.slots = [null, null, null];
    this.spawnT = 1.2; this.items = []; this.made = null; this.stage = 'assemble'; this.cuts = 0;
    this.tray = []; this.trayMax = upg.tray(this.state.level('tray'));
    this.combo = 0;
    this.stats = { served: 0, lost: 0, earned: 0, tips: 0, bestCombo: 0, rolls: 0, forms: 0, perfect: 0, drinks: 0, rep: 0, vip: null };
    this.vipToday = this.pickVip();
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
    this.content.clear(); this.dishGroup.clear(); this.custGroup.clear();
    this.$('.bubbles').innerHTML = ''; this.$('.floaters').innerHTML = '';
    this.dom.classList.remove('hidden');
    this.active = true; this.paused = false;
    this.audio.setMood(this.district.night ? 'night' : 'day');
    this.layout(this.game.w, this.game.h);
    this.renderBadges(); this.refreshBoard(); this.updateHud(true);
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
      bins: (n) => n > 7 ? { rows: [-0.62, -0.85], size: 0.19, gap: 0.23 } : { rows: [-0.76], size: n > 5 ? 0.21 : 0.24, gap: n > 5 ? 0.25 : 0.29 },
      trash: [0.33, -0.22], guide: [0.66, -0.8],
    } : {
      passY: -0.02, plate: 0.23, plateGap: 0.25,
      tea: [-0.37, -0.15, 0.25], miso: [0.37, -0.15, 0.23], board: [0, -0.36, 0.5], rice: [-0.375, -0.38, 0.24], nori: [0.375, -0.39, 0.235],
      bins: (n) => n > 5 ? { rows: [-0.6, -0.84], size: n > 8 ? 0.17 : 0.2, gap: n > 8 ? 0.19 : 0.23 } : { rows: [-0.69], size: n > 3 ? 0.21 : 0.28, gap: n > 3 ? 0.235 : 0.32 },
      trash: [0.31, -0.2],
    };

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
      this.custScale = 1;
      const sp = Math.min(0.64 * halfC, 1.25);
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
    this.rects.tea = st(this.tea, L.tea, this.teaBase, 0.24);
    if (this.miso.visible) this.rects.miso = st(this.miso, L.miso, this.misoBase, 0.24); else delete this.rects.miso;
    const bp = put(this.board, L.board[0], L.board[1], L.board[2], this.boardBase); this.boardScale = bp.s;
    this.rects.board = rect(L.board[0], L.board[1] + 0.02, L.board[2] + 0.03, L.board[2] * 0.62);
    this.rects.rice = st(this.rice, L.rice, this.riceBase, 0.3);
    this.rects.nori = st(this.nori, L.nori, this.noriBase, 0.26);
    // ingredient boxes, centred rows
    const nb = this.bins.length, B = L.bins(nb), perRow = Math.ceil(nb / B.rows.length);
    this.bins.forEach((b, i) => {
      const row = Math.floor(i / perRow), col = i % perRow, inRow = row ? nb - perRow : Math.min(perRow, nb);
      const xu = (col - (inRow - 1) / 2) * B.gap, ny = B.rows[row];
      put(b.obj, xu, ny, B.size, b.base);
      b.nx = N(xu); b.ny = ny;
      this.rects['bin' + i] = rect(xu, ny + 0.02, B.size + 0.02, B.size * 0.78);
    });
    this.rects.trash = null;
    const tr = this.$('.trash'); const tx = rect(L.trash[0], L.trash[1], 0, 0); tr.style.transform = `translate(${tx.x}px, ${tx.y}px)`;
    this.guideAt = L.guide ? rect(L.guide[0], L.guide[1], 0, 0) : null;
    this.dom.classList.toggle('land', land);
    this.dom.style.setProperty('--u', u + 'px');
    // reposition customers already in place
    this.customers?.forEach((c) => { if (c.slot != null && !c.leaving && !c.cust.walking) c.cust.group.position.set(this.slotX[c.slot], STEP, this.custZ); c.cust.group.scale.setScalar(c.cust.scale * this.custScale); });
    // dishes on the tray
    this.tray?.forEach((t, i) => { const sl = this.traySlots[i]; if (sl && !t.moving) { t.obj.position.copy(sl.p); t.obj.scale.setScalar(sl.s); } });
    this.renderBadges();
    this.placeGuide();
  }

  // ---------------- HUD ----------------
  renderBadges() {
    if (!this.rects) return;
    const html = this.bins.map((b, i) => {
      const r = this.rects['bin' + i], n = this.state.stockOf(b.id);
      return `<div class="badge ${n === 0 ? 'out' : n < 4 ? 'low' : ''}" data-i="${i}" style="transform:translate(${r.x}px,${r.y + r.h * 0.42}px)"><b>${n}</b></div>`;
    }).join('') + this.tray.map((t, i) => '').join('');
    this.$('.badges').innerHTML = html;
    this.highlight();
  }
  updateHud(force) {
    // the money number rolls towards the real amount (coins in flight land first)
    if (force || this.moneyShown == null) { this.moneyShown = this.moneyTarget = Math.floor(this.state.money); this.$('.money b').textContent = this.moneyShown; }
    else if (!this.$('.flycoin')) this.moneyTarget = Math.floor(this.state.money);
    const p = clamp(this.time / DAY_SECONDS, 0, 1);
    const start = this.district.night ? 20 : 16, span = this.district.night ? 5 : 6;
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
        if (i === n - 1 || i % 3 === 0) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); this.audio.play('coin', { n: i }); this.game.vibrate(HAPTIC.coin); }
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
    const h = this.$('.hint');
    if (!text) { h.classList.add('hidden'); return; }
    if (h.textContent !== text) h.textContent = text;
    h.classList.remove('hidden');
    const r = this.rects?.board; if (r) h.style.transform = `translate(${r.x}px, ${r.y + r.h * 0.68}px)`;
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
    const g = this.$('.guide'); const r = this.rects?.board; if (!r) return;
    // portrait: just under the pass; landscape: beside the ingredient boxes, where the counter is free
    if (this.guideAt) { g.style.transform = `translate(${this.guideAt.x}px, ${this.guideAt.y}px) translateY(-50%)`; return; }
    g.style.transform = `translate(${r.x}px, ${(1 - (this.passNy ?? 0)) / 2 * this.h + 10}px)`;
  }
  updateGuide() {
    const t = this.targetDish();
    const id = this.stage === 'assemble' || (this.stage.startsWith('ready') && t && t !== this.made && isPartialOf(this.items, t)) ? (t || this.made) : null;
    const g = this.$('.guide');
    const key = id + '|' + this.items.join(',');
    if (key === this.guideKey) return;
    this.guideKey = key;
    if (!id || RECIPES[id].kind === 'station') { g.classList.add('hidden'); this.need = null; this.highlight(); return; }
    const R = RECIPES[id];
    const have = [...this.items];
    const chips = R.ing.map((ing) => { const i = have.indexOf(ing); const ok = i >= 0; if (ok) have.splice(i, 1); return `<i class="${ok ? 'ok' : ''}"><img src="${this.game.icons[ing]}" alt="${INGREDIENTS[ing].name}"></i>`; }).join('');
    g.innerHTML = `<img class="dishic" src="${this.game.icons[id]}" alt=""><span>${R.name}</span><div class="chips">${chips}</div>`;
    g.classList.remove('hidden');
    this.need = isPartialOf(this.items, id) ? R.ing.filter((x, i, a) => { const h = this.items.filter((y) => y === x).length, need = a.filter((y) => y === x).length; return h < need; }) : [];
    this.highlight();
  }
  highlight() {
    const need = new Set(this.need || []);
    this.$('.badges').querySelectorAll('.badge').forEach((el) => el.classList.toggle('need', need.has(this.bins[+el.dataset.i]?.id)));
    // rice and nori get a soft ring too
    let ring = this.$('.badges .ring-rice');
    const mk = (cls, r) => { const e = document.createElement('div'); e.className = 'ring ' + cls; e.style.transform = `translate(${r.x}px,${r.y}px)`; e.style.width = r.w + 'px'; e.style.height = r.h + 'px'; this.$('.badges').appendChild(e); return e; };
    if (!ring && this.rects) { ring = mk('ring-rice', this.rects.rice); mk('ring-nori', this.rects.nori); }
    this.$('.badges .ring-rice')?.classList.toggle('on', need.has('rice'));
    this.$('.badges .ring-nori')?.classList.toggle('on', need.has('nori'));
    this.$('.badges').querySelectorAll('.binring').forEach((e) => e.remove());
    this.bins.forEach((b, i) => { if (need.has(b.id)) { const r = this.rects['bin' + i]; const e = mk('binring on', { x: r.x, y: r.y - r.h * 0.05, w: r.w, h: r.h }); e.classList.add('binring'); } });
  }

  // ---------------- input ----------------
  hit(x, y) {
    for (const [k, r] of Object.entries(this.rects || {})) {
      if (!r) continue;
      if (Math.abs(x - r.x) < r.w / 2 && Math.abs(y - r.y) < r.h / 2) return k;
    }
    // customers: test around their projected body
    for (const c of this.customers) {
      if (c.leaving || !c.arrived) continue;
      const p = c.cust.group.position.clone(); p.y = STEP + 0.75 * this.custScale; p.project(this.camera);
      const sx = (p.x + 1) / 2 * this.w, sy = (1 - p.y) / 2 * this.h;
      if (Math.abs(x - sx) < this.w * 0.15 && Math.abs(y - sy) < this.h * 0.12) return 'cust:' + this.customers.indexOf(c);
    }
    return null;
  }
  tap(x, y) {
    if (!this.active || this.paused) return;
    const h = this.hit(x, y);
    if (!h) return;
    if (h.startsWith('bin')) return this.addIngredient(this.bins[+h.slice(3)].id, this.rects[h]);
    if (h === 'rice') return this.addIngredient('rice', this.rects.rice);
    if (h === 'nori') return this.addIngredient('nori', this.rects.nori);
    if (h === 'tea' || h === 'miso') return this.pour(h);
    if (h === 'board') return this.boardTap();
    if (h.startsWith('tray')) return this.serveTray(+h.slice(4));
    if (h.startsWith('cust:')) return this.serveCustomer(this.customers[+h.slice(5)]);
  }
  swipe(dx, dy, x0, y0) {
    if (!this.active || this.paused) return;
    const r = this.rects.board;
    const nearBoard = y0 > r.y - r.h * 2 && y0 < r.y + r.h * 1.6;
    if (!nearBoard) return;
    if (this.stage === 'ready-roll' && dy < -30 && Math.abs(dy) > Math.abs(dx) * 0.8) return this.doRoll();
    if ((this.stage === 'rolled' || this.stage === 'ready-slice') && Math.abs(dx) > 30) return this.doCut();
    if (this.stage === 'ready-form') return this.doForm();
  }

  // ---------------- cooking ----------------
  addIngredient(id, r) {
    if (this.stage !== 'assemble' && !this.stage.startsWith('ready')) { this.audio.play('error'); return; }
    if (this.items.length >= 7) { this.toast('La tabla está llena'); this.audio.play('error'); return; }
    if (this.state.stockOf(id) <= 0) { this.toast(`Sin ${INGREDIENTS[id].name.toLowerCase()}: compra más en el Mercado`); this.audio.play('error'); return; }
    this.state.take(id);
    this.items.push(id);
    this.audio.play(id === 'rice' ? 'rice' : id === 'nori' ? 'nori' : 'plop');
    this.game.vibrate(HAPTIC.pick);
    this.squash(id === 'rice' ? this.rice : id === 'nori' ? this.nori : this.bins.find((b) => b.id === id)?.obj);
    // the piece hops from its bin to the board
    const obj = piece(id); const from = this.screenToCounter(r.x, r.y);
    obj.position.copy(from); const s0 = this.boardScale * 0.8; obj.scale.setScalar(s0);
    this.scene.add(obj);
    const to = this.board.localToWorld(new THREE.Vector3(0, 0.1, 0));
    this.tween(0.22, (k) => { obj.position.lerpVectors(from, to, k); obj.position.y += Math.sin(k * Math.PI) * 0.08 * this.boardScale * 3; }, () => { this.scene.remove(obj); this.refreshBoard(); });
    this.renderBadges();
    this.squash(id === 'rice' ? this.rice : id === 'nori' ? this.nori : this.bins.find((b) => b.id === id)?.obj);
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
    fill.forEach((id, i) => {
      const p = piece(id); const n = fill.length;
      p.position.set((i - (n - 1) / 2) * Math.min(0.11, 0.4 / n), baseY, (i % 2) * 0.02);
      if (id === 'ikura') p.scale.setScalar(1.4);
      this.content.add(p);
    });
    // what to do next
    if (this.items.length === 0) this.stage = 'assemble';
    else if (this.made) { const k = RECIPES[this.made].kind; this.stage = k === 'roll' ? 'ready-roll' : k === 'slice' ? 'ready-slice' : 'ready-form'; }
    else this.stage = 'assemble';
    if (this.stage === 'ready-slice') { this.content.clear(); this.content.add(fishBlock()); this.cuts = 0; this.needCuts = upg.cuts(this.state.level('knife')); }
    this.$('.trash').classList.toggle('hidden', this.items.length === 0);
    this.updateHintForStage();
    this.guideKey = null; this.updateGuide();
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
    const id = this.made; this.stage = 'busy'; this.audio.play('form'); this.game.vibrate(15);
    this.tween(0.28, (k) => { const q = 1 - Math.sin(k * Math.PI) * 0.35; this.content.scale.set(1 + (1 - q) * 0.5, q, 1 + (1 - q) * 0.5); }, () => {
      this.content.scale.set(1, 1, 1); this.finish(id); this.stats.forms++;
    });
  }
  doRoll() {
    const id = this.made; this.stage = 'busy'; this.audio.play('roll'); this.game.vibrate(20);
    this.needCuts = upg.cuts(this.state.level('knife')); this.cuts = 0;
    this.tween(0.45, (k) => { this.mat.rotation.x = -Math.sin(k * Math.PI) * 0.6; this.content.scale.z = 1 - k * 0.7; this.content.position.z = -k * 0.06; }, () => {
      this.mat.rotation.x = 0; this.content.scale.z = 1; this.content.position.z = 0;
      this.content.clear(); const log = rollLog(id); this.content.add(log); this.log = log;
      this.stage = 'rolled'; this.updateHintForStage();
    });
  }
  doCut() {
    if (this.stage !== 'rolled' && this.stage !== 'ready-slice') return;
    if (this.cuts === this.needCuts - 1 && this.trayFull()) return;
    this.cuts++;
    this.audio.play('chop'); this.game.vibrate(HAPTIC.chop);
    const x = -0.2 + (this.cuts / (this.needCuts + 1)) * 0.4;
    const kn = this.knife; kn.rotation.set(0, 0, 0);
    this.tween(0.16, (k) => { kn.position.set(x, 0.3 - Math.sin(k * Math.PI) * 0.22, 0); }, () => { kn.position.copy(this.knifeRest); kn.rotation.copy(this.knifeRot); });
    // nudge the pieces apart
    this.content.children.forEach((c, i) => { c.position.x += (i % 2 ? 1 : -1) * 0.006; });
    if (this.cuts >= this.needCuts) {
      const id = this.made; this.stage = 'busy';
      setTimeout(() => { this.finish(id); if (RECIPES[id].kind === 'roll') this.stats.rolls++; else this.stats.forms++; }, 170);
    } else this.updateHintForStage();
  }
  // Move a finished dish from the board to the next free plate slot on the pass.
  finish(id) {
    const obj = dish(id);
    const from = this.board.localToWorld(new THREE.Vector3(0, 0.07, 0));
    this.content.clear(); this.items = []; this.log = null;
    this.addToTray(id, obj, from, this.boardScale * 1.4);
    this.audio.play('ready'); this.burst(from, 8, this.boardScale * 0.9); this.game.vibrate(HAPTIC.place);
    this.refreshBoard();
    if (this.tutorial) this.hint('Toca el plato para servirlo');
  }
  addToTray(id, obj, from, s0) {
    const i = this.tray.length, slot = this.traySlots[i];
    const t = { id, obj, moving: true }; this.tray.push(t);
    obj.position.copy(from); obj.scale.setScalar(s0); this.dishGroup.add(obj);
    this.tween(0.35, (k) => { const e = ease(k); obj.position.lerpVectors(from, slot.p, e); obj.position.y += Math.sin(k * Math.PI) * 0.12; obj.scale.setScalar(THREE.MathUtils.lerp(s0, slot.s, e)); }, () => { t.moving = false; });
    this.guideKey = null;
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
    this.audio.play('pour'); this.game.vibrate(10);
    const host = which === 'tea' ? this.tea : this.miso;
    this.squash(host);
    const obj = dish(id); const from = host.position.clone(); from.y += 0.05;
    this.addToTray(id, obj, from, host.scale.x * 0.8);
    this.stats.drinks++;
  }
  trash() {
    if (!this.items.length) return;
    this.audio.play('trash'); this.game.vibrate(20);
    const c = this.content.clone(); c.position.copy(this.board.localToWorld(new THREE.Vector3(0, 0.07, 0))); c.scale.setScalar(this.boardScale); this.scene.add(c);
    this.tween(0.35, (k) => { c.position.x += 0.02; c.position.y -= k * 0.02; c.scale.setScalar(this.boardScale * (1 - k)); }, () => this.scene.remove(c));
    this.items = []; this.refreshBoard();
    if (this.combo >= 3) this.toast('Combo perdido');
    this.combo = 0; this.updateHud();
  }

  // ---------------- serving ----------------
  serveTray(i) {
    const t = this.tray[i]; if (!t || t.moving) return;
    const c = this.customers.filter((c) => c.arrived && !c.leaving && c.order.some((o) => !o.done && o.id === t.id)).sort((a, b) => a.patience / a.maxP - b.patience / b.maxP)[0];
    if (!c) {
      const now = performance.now();
      if (t.arm && now - t.arm < 2500) { this.discard(t); return; }
      t.arm = now; this.audio.play('error'); this.toast('Nadie lo pide ahora. Toca otra vez para tirarlo'); this.shake(t.obj); return;
    }
    this.deliver(t, c);
  }
  serveCustomer(c) {
    const i = this.tray.findIndex((t) => !t.moving && c.order.some((o) => !o.done && o.id === t.id));
    if (i < 0) { this.audio.play('tap'); c.cust.bounce(0.5); return; }
    this.deliver(this.tray[i], c);
  }
  discard(t) {
    this.tray.splice(this.tray.indexOf(t), 1); this.relayoutTray();
    const o = t.obj, s0 = o.scale.x, y0 = o.position.y;
    this.audio.play('trash');
    this.tween(0.3, (k) => { o.scale.setScalar(s0 * (1 - k)); o.position.y = y0 + Math.sin(k * Math.PI) * 0.05; }, () => this.dishGroup.remove(o));
    this.guideKey = null;
  }
  // Kiri dances behind the counter: waiting customers cheer up and passers-by come over.
  dance() {
    if (!this.active || this.paused || this.closing || this.danceCd > 0) { if (this.danceCd > 0 || this.closing) this.audio.play('error'); return; }
    this.danceCd = this.danceMax; this.stats.dances++;
    this.audio.play('dance'); this.game.vibrate([20, 40, 20]);
    for (const c of this.customers) if (c.arrived && !c.leaving) { c.patience = Math.min(c.maxP, c.patience + c.maxP * 0.3); c.cust.dance(1.6); }
    this.spawnT = Math.min(this.spawnT, 0.8);
    this.banner('¡A bailar!', 'Los clientes se animan', 1.4);
    // the whole counter bobs to the beat
    const cam = this.camera, y0 = cam.position.y;
    this.tween(1.2, (k) => { cam.position.y = y0 + Math.abs(Math.sin(k * Math.PI * 4)) * 0.025; cam.rotation.z = Math.sin(k * Math.PI * 4) * 0.015; }, () => { cam.position.y = y0; cam.rotation.z = 0; });
  }
  shake(obj) { const x = obj.position.x; this.tween(0.3, (k) => (obj.position.x = x + Math.sin(k * 30) * 0.01 * (1 - k)), () => (obj.position.x = x)); }
  deliver(t, c) {
    const item = c.order.find((o) => !o.done && o.id === t.id); item.done = true;
    this.tray.splice(this.tray.indexOf(t), 1); this.relayoutTray();
    const obj = t.obj, from = obj.position.clone(), s0 = obj.scale.x;
    const to = c.cust.group.position.clone(); to.y = STEP + 0.55 * this.custScale; to.z += 0.35;
    this.audio.play('serve'); this.game.vibrate(10);
    this.tween(0.4, (k) => { const e = ease(k); obj.position.lerpVectors(from, to, e); obj.position.y += Math.sin(k * Math.PI) * 0.35; obj.scale.setScalar(THREE.MathUtils.lerp(s0, s0 * 1.2, e)); }, () => {
      this.dishGroup.remove(obj);
      c.cust.setExpr('yum', 0.6); c.cust.bounce(0.6);
      if (c.order.every((o) => o.done)) this.complete(c);
      this.renderBubble(c);
    });
    this.guideKey = null;
  }
  complete(c) {
    const d = this.district, st = this.state;
    const frac = c.patience / c.maxP;
    const base = c.order.reduce((s, o) => s + RECIPES[o.id].price, 0);
    this.combo++; this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
    const tip = Math.round(base * (0.08 + 0.42 * frac) * d.tip * st.tier().tip * upg.tip(st.level('lantern')) * (1 + Math.min(this.combo, 10) * 0.04) * (c.vip ? 1.5 : 1) * (this.buff === 'tips' ? 1.2 : 1));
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
    this.game.vibrate(this.combo >= 3 ? HAPTIC.combo : perfect ? HAPTIC.perfect : HAPTIC.success);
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
    this.guideKey = null;
  }

  // ---------------- customers ----------------
  spawn() {
    const free = this.slots.map((s, i) => (s ? -1 : i)).filter((i) => i >= 0);
    if (!free.length) return;
    const slot = free[Math.floor(Math.random() * free.length)];
    const st = this.state, d = this.district;
    let vip = null;
    if (this.vipToday && this.time > DAY_SECONDS * 0.25 && !this.vipShown) { vip = this.vipToday; this.vipShown = true; }
    // vary the crowd: prefer a species nobody at the counter (or the last one served) already is
    const busy = new Set(this.customers.filter((c) => !c.leaving).map((c) => c.cust.species).concat(this.lastSpecies || []));
    const fresh = d.species.filter((s) => !busy.has(s));
    const pool = fresh.length ? fresh : d.species;
    const cust = vip ? new Customer({ species: vip.species, outfit: vip.outfit, hat: vip.hat, scale: 1.02 }) : new Customer({ species: pool[Math.floor(Math.random() * pool.length)] });
    this.lastSpecies = cust.species;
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
    if (maxItems === 3 && Math.random() < 0.5) n = Math.min(n, 2);
    const order = [];
    if (vip) order.push({ id: vip.fav, done: false });
    else if (this.tutorial && this.stats.served === 0 && !this.customers.length) order.push({ id: 'nigiri_salmon', done: false });
    else for (let i = 0; i < n; i++) order.push({ id: pickDish(), done: false });
    // keep at most one drink per order
    const drinks = order.filter((o) => RECIPES[o.id].kind === 'station');
    if (drinks.length > 1) for (const o of drinks.slice(1)) o.id = 'nigiri_salmon';
    let maxP = 30 + order.reduce((s, o) => s + ({ roll: 15, slice: 13, form: 10, station: 5 }[RECIPES[o.id].kind]), 0);
    maxP *= upg.patience(st.level('speaker')) * (1 + st.charm() * 0.015) * (vip ? 1.3 : 1) * (this.tutorial ? 2.5 : 1) * (this.buff === 'calm' ? 1.25 : 1);
    const c = { cust, order, slot, patience: maxP, maxP, arrived: false, leaving: false, vip };
    this.slots[slot] = c;
    const side = slot === 0 ? -1 : slot === 2 ? 1 : Math.random() < 0.5 ? -1 : 1;
    cust.group.position.set(side * this.offX, STEP, this.custZ - 0.5);
    cust.group.scale.setScalar(cust.scale * this.custScale);
    cust.speed = 1.8 * this.custScale;
    this.custGroup.add(cust.group);
    cust.walkTo(this.slotX[slot], this.custZ, () => { c.arrived = true; cust.setExpr('wow', 0.5); cust.bounce(0.6); this.audio.play('arrive'); this.makeBubble(c); this.guideKey = null; if (vip) this.banner(vip.name, 'Cliente habitual'); });
    this.customers.push(c);
  }
  makeBubble(c) {
    const el = document.createElement('div'); el.className = 'bubble' + (c.vip ? ' vip' : '');
    this.$('.bubbles').appendChild(el); c.el = el; this.renderBubble(c);
  }
  renderBubble(c) {
    if (!c.el) return;
    c.el.innerHTML = `${c.vip ? `<em>${c.vip.name}</em>` : ''}<div class="items">${c.order.map((o) => `<i class="${o.done ? 'done' : ''}"><img src="${this.game.icons[o.id]}" alt="${RECIPES[o.id].name}"></i>`).join('')}</div><div class="pat"><i></i></div>`;
    c.patEl = c.el.querySelector('.pat i');
  }

  // ---------------- tweens ----------------
  tween(dur, fn, done) { this.tweens.push({ t: 0, dur, fn, done }); }
  toast(t) { this.game.ui.toast(t); }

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
      const host = p.userData.host === 'rice' ? this.rice : this.miso;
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
    const k = dist.night ? 0.92 : 0.12 + p * 0.82;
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
    if (!this.closing) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawn();
        const rate = dist.rate * upg.rate(this.state.level('sign')) * (1 + this.state.charm() * 0.02) * (this.buff === 'crowd' ? 1.3 : 1);
        const busy = this.customers.filter((c) => !c.leaving).length;
        this.spawnT = (this.tutorial ? 14 : 7.5 + Math.random() * 5) / rate + busy * 1.2;
      }
      if (this.time >= DAY_SECONDS) { this.closing = true; this.banner('Último pedido', 'Atiende a quien queda'); }
    }
    // patience
    for (const c of [...this.customers]) {
      let mood = 'idle';
      if (c.arrived && !c.leaving) {
        c.patience -= dt;
        const f = c.patience / c.maxP;
        mood = f < 0.25 ? 'angry' : f < 0.5 ? 'sad' : 'idle';
        if (c.patEl) { c.patEl.style.width = (f * 100).toFixed(1) + '%'; c.patEl.className = f < 0.25 ? 'r' : f < 0.5 ? 'y' : ''; }
        if (c.patience <= 0) {
          c.cust.setExpr('angry', 3); this.audio.play('angry'); this.game.vibrate(HAPTIC.error);
          this.stats.lost++; this.state.d.rep = Math.max(0, this.state.d.rep - 2); this.stats.rep -= 2;
          if (this.combo >= 2) this.toast('Combo perdido');
          this.combo = 0; this.updateHud();
          const pp = c.cust.group.position.clone(); pp.y = STEP + 1.2 * this.custScale; pp.project(this.camera);
          this.floater((pp.x + 1) / 2 * this.w, (1 - pp.y) / 2 * this.h, '¡Se cansó!', 'bad');
          this.leave(c, false);
        }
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
    if (this.closing && !this.ended && !this.customers.length) {
      this.ended = true;
      this.state.d.stats.days++;
      if (this.festival) {
        const won = this.stats.earned > this.rivalScore;
        this.stats.festival = { won, you: this.stats.earned, them: Math.floor(this.rivalScore) };
        if (won) { this.state.earn(150); this.state.d.rep += 8; this.stats.rep += 8; this.state.d.festivals = (this.state.d.festivals || 0) + 1; }
      }
      this.state.save();
      setTimeout(() => this.game.endDay(this.stats), 900);
    }
    if (Math.floor(this.time * 4) !== this.hudTick) { this.hudTick = Math.floor(this.time * 4); this.updateHud(); this.updateGuide(); if (this.stage === 'assemble' || this.stage.startsWith('ready')) this.updateHintForStage(); }
    this.render();
  }
  render() { this.game.renderScene(this.scene, this.camera); }
}
