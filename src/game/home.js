// Home: a little neighbourhood you walk around by tapping. The truck is parked in the plaza, the market,
// the route board and grandma Hana's house are places to visit, and the neighbours stroll about and chat
// (two of them have a tip for the day). Tapping the truck lets you step inside its kitchen.
import * as THREE from 'three';
import { Env, tree, bush, animateBackdrop, crate, barrel, stringLights } from './world.js';
import { model } from './assets.js';
import { groundTex, canvasTex, signTex } from './tex.js';
import { mat } from './food.js';
import { Customer } from './customer.js';
import { Interior, coverOffset } from './interior.js';
import { WARDROBE, NEIGHBORS, VIPS } from './data.js';

const CH = 1.35;            // characters are a bit bigger out here so they read on a phone
const WALK = 2.6;           // Kiri's walking speed
const RADIUS = 11.5;        // how far from the plaza centre you can wander
const TRUCK_AT = new THREE.Vector3(-2.6, 0, 0.4);

const mapTex = () => canvasTex('mapboard', 512, 360, (g, w, h) => {
  g.fillStyle = '#F6EBD8'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#8FC6FF'; g.beginPath(); g.moveTo(w, 0); g.lineTo(w * 0.62, 0); g.bezierCurveTo(w * 0.5, h * 0.4, w * 0.8, h * 0.6, w * 0.6, h); g.lineTo(w, h); g.fill();
  g.strokeStyle = '#C98B55'; g.lineWidth = 10; g.lineCap = 'round'; g.setLineDash([4, 18]);
  g.beginPath(); g.moveTo(80, 290); g.bezierCurveTo(160, 200, 240, 260, 300, 160); g.bezierCurveTo(330, 110, 260, 60, 200, 70); g.stroke();
  g.beginPath(); g.moveTo(300, 160); g.lineTo(380, 250); g.stroke(); g.setLineDash([]);
  for (const [x, y, c] of [[80, 290, '#E8455B'], [200, 70, '#5FA33A'], [300, 160, '#F2C14E'], [380, 250, '#3A7CA5'], [150, 160, '#8E6CCF']]) {
    g.fillStyle = c; g.beginPath(); g.arc(x, y - 14, 16, Math.PI, 0); g.lineTo(x, y + 8); g.closePath(); g.fill(); g.fillStyle = '#FFF9F0'; g.beginPath(); g.arc(x, y - 14, 6, 0, 7); g.fill();
  }
  g.strokeStyle = '#7A4E2B'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
});

export class Home {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 0.5, 0.1, 200);
    this.env = new Env(this.scene);
    this.env.setTime(0.22);
    this.scene.fog.near = 30; this.scene.fog.far = 70;
    this.pois = []; this.obst = []; this.hits = []; this.lamps = [];
    this.t = 0; this.pan = new THREE.Vector3(); this.orbit = 0; this.cover = 0; this.focusMode = 'free';
    this.view = 'out'; this.where = 'out';
    this.buildWorld();
    const w = game.state.d.wear;
    this.kiri = new Customer({ model: 'fox', hat: w.hat, outfit: WARDROBE.apron.find((a) => a.id === w.apron)?.color || '#2B4C7E', unique: true, apron: true, scale: CH });
    this.kiri.group.position.set(TRUCK_AT.x + 0.2, 0, TRUCK_AT.z + 2.2);
    this.scene.add(this.kiri.group);
    this.interior = new Interior(game);
    this.spawnNeighbors();
    // where you tapped: a soft ring on the ground
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.32, 24), new THREE.MeshBasicMaterial({ color: '#FFF9F0', transparent: true, opacity: 0, depthWrite: false }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.position.y = 0.03; this.scene.add(this.marker);
    this.ray = new THREE.Raycaster();
    this.buildLabels();
    this.active = false;
  }

  // ---------------- the neighbourhood ----------------
  buildWorld() {
    const s = this.scene;
    const gt = groundTex('grass').clone(); gt.needsUpdate = true; gt.repeat.set(22, 22);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
    this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = true; s.add(this.ground);
    const tt = groundTex('tiles').clone(); tt.needsUpdate = true; tt.repeat.set(7, 7);
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(8.2, 48), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.9 }));
    plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.012; plaza.receiveShadow = true; s.add(plaza);
    const kerb = new THREE.Mesh(new THREE.RingGeometry(8.2, 8.5, 48), mat('#D9CBB4', { roughness: 0.9 })); kerb.rotation.x = -Math.PI / 2; kerb.position.y = 0.014; s.add(kerb);
    const path = (x0, z0, x1, z1, w = 1.6) => {
      const len = Math.hypot(x1 - x0, z1 - z0), t = groundTex('tiles').clone(); t.needsUpdate = true; t.repeat.set(1, len / 1.6);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(x1 - x0, z1 - z0) + Math.PI; m.position.set((x0 + x1) / 2, 0.011, (z0 + z1) / 2); m.receiveShadow = true; s.add(m);
    };
    path(-5, -4, -9.5, -8.2); path(0, 8, 0, 16); path(8, 0, 16, 0);
    const put = (key, x, z, rot = 0, sc = 1, colors = null) => { const o = model(key, colors, sc); o.position.set(x, 0, z); o.rotation.y = rot; s.add(o); return o; };
    const block = (x, z, r) => this.obst.push({ x, z, r });

    // fountain in the middle of the plaza
    const f = put('town/fountain-round', 3.4, -0.4, 0, 1.6); block(3.4, -0.4, 1.7);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), new THREE.MeshStandardMaterial({ color: '#7EC8F0', roughness: 0.1, transparent: true, opacity: 0.85 }));
    water.rotation.x = -Math.PI / 2; water.position.set(3.4, 0.36, -0.4); s.add(water); this.water = water;
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.7, 10), mat('#C9CCE8')); spout.position.set(3.4, 0.55, -0.4); s.add(spout);
    this.hits.push(f);

    // the market: two stalls with fish, vegetables and crates
    const st1 = put('town/stall-red', 6.2, -5.2, 0.15, 2.0), st2 = put('town/stall-green', 8.6, -4.2, -0.45, 2.0);
    block(6.2, -5.2, 1.2); block(8.6, -4.2, 1.2);
    for (const [k, x, z, r, sc] of [['food/fish', 5.7, -4.6, 1.2, 1.4], ['food/fish', 6.4, -4.7, 1.6, 1.4], ['food/avocado', 6.8, -4.5, 0, 1.6], ['food/egg', 8.2, -3.6, 0, 1.6], ['food/cheese', 8.9, -3.9, 0.4, 0.6], ['food/advocado-half', 8.5, -3.5, 0.5, 1.6]]) {
      const o = put(k, x, z, r, sc); o.position.y = 0.78 * 2.0 - 0.02;
    }
    for (const [x, z] of [[4.8, -4.4], [9.9, -3.0]]) { const c = crate(); c.scale.setScalar(1.5); c.position.set(x, 0, z); s.add(c); block(x, z, 0.5); }
    const b = barrel(); b.position.set(7.4, 0, -6.2); b.scale.setScalar(1.4); s.add(b);
    put('town/banner-red', 4.6, -5.6, 0.3, 1.8);
    this.addPoi('market', 'Mercado', 'market', [st1, st2], new THREE.Vector3(6.9, 0, -3.0), new THREE.Vector3(7.2, 3.3, -4.6));

    // the route board: a little roofed noticeboard with the coast map
    const board = new THREE.Group(); board.position.set(-0.6, 0, -6.4); s.add(board);
    const wood = mat('#B98552', { roughness: 0.7 });
    for (const x of [-1.05, 1.05]) board.add(this.mesh(new THREE.BoxGeometry(0.14, 2.3, 0.14), wood, x, 1.15, 0));
    board.add(this.mesh(new THREE.BoxGeometry(2.0, 1.4, 0.08), wood, 0, 1.45, 0));
    const map = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 1.28), new THREE.MeshStandardMaterial({ map: mapTex(), roughness: 0.8 })); map.position.set(0, 1.45, 0.045); board.add(map);
    const roof = this.mesh(new THREE.BoxGeometry(2.5, 0.12, 0.7), mat('#3A6B5A'), 0, 2.36, 0.08); roof.rotation.x = 0.2; board.add(roof);
    block(-0.6, -6.4, 1.1);
    this.addPoi('route', 'Tablón de rutas', 'route', [board], new THREE.Vector3(-0.6, 0, -5.1), new THREE.Vector3(-0.6, 3.1, -6.4));

    // grandma Hana's house, with a sign and lanterns at the door
    const hx = -9.6, hz = -7.4, hr = 0.55;
    const house = put('city/building-type-g', hx, hz, hr, 4.4); block(hx, hz, 3.2); block(hx - 1.6, hz + 0.6, 2.2); block(hx + 1.6, hz - 0.6, 2.2);
    const door = new THREE.Vector3(0, 0, 3.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), hr).add(new THREE.Vector3(hx, 0, hz));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshStandardMaterial({ map: signTex('Casa Hana', '#E8455B', '#FFF9F0', '#FFD98A'), roughness: 0.6 }));
    sign.position.copy(door).add(new THREE.Vector3(0, 1.6, 0)); sign.rotation.y = hr; s.add(sign);
    const post = this.mesh(new THREE.BoxGeometry(0.1, 1.6, 0.1), wood); post.position.copy(door).add(new THREE.Vector3(0, 0.8, 0)); s.add(post);
    const sl = stringLights(4, this.lamps); sl.position.set(hx + 1.2, 3.0, hz + 2.6); sl.rotation.y = hr; s.add(sl);
    this.addPoi('diary', 'Casa de Hana', 'diary', [house], door.clone().add(new THREE.Vector3(0.4, 0, 0.6)), door.clone().add(new THREE.Vector3(0, 2.6, 0)));

    // neighbours' houses around the edge (none on the camera side so they never block the view)
    const houses = ['a', 'b', 'c', 'd', 'e', 'f', 'h', 'b'];
    [[-170, 15.5], [-120, 16], [-90, 15.5], [-58, 16], [-20, 16.5], [10, 16.5], [170, 16], [-142, 18.5]].forEach(([deg, r], i) => {
      const a = THREE.MathUtils.degToRad(deg), x = Math.cos(a) * r, z = Math.sin(a) * r;
      put('city/building-type-' + houses[i], x, z, Math.atan2(-x, -z), 4.2);
    });
    // trees, hedges, lanterns and benches
    const trees = [[-12, -2, 'sakura'], [-13, 5, 'green'], [-7, 9.5, 'sakura'], [7, 9.5, 'green'], [12.5, 5, 'sakura'], [12, -7, 'green'], [2.5, -10.5, 'sakura'], [-4.5, -10.5, 'green'], [-14, -9, 'green'], [14.5, -2, 'green'], [-10.5, 10.5, 'green'], [10.5, 11, 'sakura'], [0, 12.5, 'green'], [-3.5, 11.5, 'sakura'], [4, 12, 'sakura']];
    for (const [x, z, k] of trees) { const t = tree(k); t.position.set(x, 0, z); t.scale.multiplyScalar(1.35); s.add(t); block(x, z, 0.7); }
    for (const [x, z, c] of [[-11, 7.5, '#6DB34E'], [11, 8, '#FFB3C7'], [-8, -11, '#6DB34E'], [9, -10, '#5FA33A']]) { const b2 = bush(c); b2.position.set(x, 0, z); b2.scale.multiplyScalar(1.3); s.add(b2); }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2, x = Math.cos(a) * 8.9, z = Math.sin(a) * 8.9;
      if (Math.abs(Math.atan2(z, x) - Math.atan2(-8.2, -9.5)) < 0.25) continue;
      put('town/lantern', x, z, 0, 1.4); block(x, z, 0.25);
    }
    for (const [x, z, r] of [[-5.2, 6.4, 0.6], [5.6, 6.6, -0.5], [-7.2, -1.6, Math.PI / 2]]) { put('town/stall-bench', x, z, r, 2.2); block(x, z, 0.9); }
    for (let i = 0; i < 9; i++) { const a = Math.PI * 0.3 + i * 0.16; put('town/hedge-large', Math.cos(a) * 10.4, Math.sin(a) * 10.4, -a, 1.8); }
    put('town/cart', -6.8, 1.8, 1.0, 1.6); block(-6.8, 1.8, 1.0);
  }
  mesh(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; }

  addPoi(id, label, icon, objs, at, labelPos) {
    for (const o of objs) { o.traverse((c) => { c.userData.poi = id; }); this.hits.push(o); }
    this.pois.push({ id, label, icon, at, labelPos });
  }

  spawnNeighbors() {
    this.npcs = [];
    for (const n of NEIGHBORS) {
      const c = new Customer({ model: n.model, outfit: n.outfit, hat: n.hat, scale: CH });
      c.group.position.set(n.spot[0], 0, n.spot[1]); c.speed = 0.9;
      c.group.traverse((o) => { o.userData.poi = 'npc:' + n.id; });
      this.scene.add(c.group); this.hits.push(c.group);
      this.npcs.push({ def: n, cust: c, home: new THREE.Vector3(n.spot[0], 0, n.spot[1]), wait: 2 + Math.random() * 4, talking: false });
    }
    // regulars you've made friends with drop by too
    this.visitors = [];
  }
  refreshVisitors() {
    for (const v of this.visitors) { this.scene.remove(v.cust.group); this.hits.splice(this.hits.indexOf(v.cust.group), 1); }
    this.visitors = [];
    const st = this.game.state;
    const friends = VIPS.filter((v) => st.vipHearts(v.id) > 0).slice(0, 3);
    friends.forEach((v, i) => {
      const c = new Customer({ species: v.species, outfit: v.outfit, hat: v.hat, scale: CH });
      const spot = [[-3.5, -3.0], [0.8, 4.6], [-4.2, 3.6]][i];
      c.group.position.set(spot[0], 0, spot[1]); c.speed = 0.8;
      c.group.traverse((o) => { o.userData.poi = 'vip:' + v.id; });
      this.scene.add(c.group); this.hits.push(c.group);
      this.visitors.push({ def: v, cust: c, home: new THREE.Vector3(spot[0], 0, spot[1]), wait: 3 + Math.random() * 4, talking: false });
    });
  }

  // ---------------- labels over places and people ----------------
  buildLabels() {
    const d = (this.labelBox = document.createElement('div')); d.className = 'homelabels hidden';
    document.getElementById('ui').appendChild(d);
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-poi]'); if (b) { this.game.ui?.click(); this.go(b.dataset.poi); } });
  }
  renderLabels() {
    const st = this.game.state, tips = st.tipPair(), buff = st.buff();
    const items = this.view === 'out'
      ? [...this.pois.map((p) => ({ id: p.id, text: p.id === 'truck' ? (st.d.equip.sign === 'off' ? 'Tu camión' : st.d.signText) : p.label, cls: 'place ' + p.icon })),
        ...this.npcs.map((n) => ({ id: 'npc:' + n.def.id, text: n.def.name, cls: 'npc' + (!buff && tips.includes(n.def.id) ? ' tip' : '') })),
        ...this.visitors.map((n) => ({ id: 'vip:' + n.def.id, text: n.def.name, cls: 'npc friend' }))]
      : this.interior.hot.map((h) => ({ id: 'in:' + h.id, text: h.label, cls: 'place ' + h.id }));
    this.labelBox.innerHTML = items.map((it) => `<button class="plabel ${it.cls}" data-poi="${it.id}"><span>${it.text}</span></button>`).join('');
    this.labelEls = [...this.labelBox.children];
    this.labelKey = JSON.stringify(items.map((i) => i.id + i.cls + i.text));
  }
  labelAnchor(id) {
    if (id.startsWith('npc:') || id.startsWith('vip:')) {
      const list = id.startsWith('npc:') ? this.npcs : this.visitors, n = list.find((x) => x.def.id === id.slice(4));
      return n ? n.cust.group.position.clone().add(new THREE.Vector3(0, 1.25, 0)) : null;
    }
    if (id.startsWith('in:')) { const h = this.interior.hot.find((x) => 'in:' + x.id === id); return h ? new THREE.Vector3().setFromMatrixPosition(h.obj.matrixWorld).add(new THREE.Vector3(0, h.id === 'exit' ? 0.75 : h.id === 'kiri' ? 0.5 : 0.95, 0)) : null; }
    return this.pois.find((p) => p.id === id)?.labelPos?.clone() || null;
  }
  updateLabels() {
    const hide = this.cover > 0 || !this.active || this.walkingTo;
    this.labelBox.classList.toggle('hidden', !this.active || this.cover > 0);
    if (this.cover > 0 || !this.active) return;
    const st = this.game.state;
    const key = JSON.stringify([this.view, st.buff(), st.tipPair(), st.d.signText, st.d.equip.sign, this.visitors.length, this.interior.hot.length]);
    if (key !== this.lkey) { this.lkey = key; this.renderLabels(); }
    const cam = this.view === 'out' ? this.camera : this.interior.camera;
    for (const el of this.labelEls) {
      const p = this.labelAnchor(el.dataset.poi); if (!p) continue;
      p.project(cam);
      const x = (p.x + 1) / 2 * this.w, y = (1 - p.y) / 2 * this.h;
      const off = p.z > 1 || x < -40 || x > this.w + 40 || y < 30 || y > this.h + 20;
      const xc = Math.min(this.w - 52, Math.max(52, x)); // keep tags readable at the screen edges
      el.style.transform = `translate(${xc.toFixed(1)}px, ${Math.max(62, y).toFixed(1)}px)`;
      el.classList.toggle('off', off);
      el.classList.toggle('dim', !!hide && el.dataset.poi !== this.walkingTo);
    }
  }

  // ---------------- lifecycle ----------------
  start(truck) {
    this.truck = truck; this.scene.add(truck.group);
    truck.group.position.copy(TRUCK_AT); truck.group.rotation.set(0, Math.PI, 0);
    truck.setNight(0.1);
    this.placeTruck();
    this.refreshVisitors();
    this.interior.refresh();
    if (this.where === 'in') this.exit(true);
    this.kiri.group.position.set(TRUCK_AT.x - (truck.boxX || 0), 0, TRUCK_AT.z + truck.W / 2 + 1.2);
    this.kiri.faceYaw = 0.3; this.walk = null; this.view = 'out'; this.focusMode = 'free'; this.pan.set(0, 0, 0);
    this.active = true; this.snap = true;
    this.layout(this.game.w, this.game.h);
  }
  stop() { this.active = false; this.labelBox.classList.add('hidden'); }

  // The truck changes size with its tier: its blockers and the "truck" place follow.
  placeTruck() {
    const t = this.truck; if (!t) return;
    this.obst = this.obst.filter((o) => !o.truck);
    for (let x = -t.L / 2 + 0.4; x <= t.L / 2 - 0.3; x += 0.6) this.obst.push({ x: TRUCK_AT.x - x, z: TRUCK_AT.z, r: t.W / 2 + 0.15, truck: true });
    this.hits = this.hits.filter((h) => h !== t.group); t.group.traverse((o) => { o.userData.poi = 'truck'; }); this.hits.push(t.group);
    this.pois = this.pois.filter((p) => p.id !== 'truck');
    this.pois.push({ id: 'truck', label: 'Tu camión', icon: 'truck', at: new THREE.Vector3(TRUCK_AT.x - t.boxX, 0, TRUCK_AT.z + t.W / 2 + 1.0), labelPos: new THREE.Vector3(TRUCK_AT.x - t.boxX, t.boxTop + 1.15, TRUCK_AT.z) });
    this.tierShown = this.game.state.d.tier;
  }

  layout(w, h) { this.w = w; this.h = h; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.interior.layout(w, h); }

  // ---------------- input ----------------
  drag(dx, dy) {
    if (this.view === 'out' && this.focusMode === 'truck') { this.orbit = THREE.MathUtils.clamp(this.orbit - dx * 0.008, -1.4, 1.4); return; }
    if (this.view !== 'out' || this.cover > 0) return;
    const k = this.dist / this.h * 1.1;
    this.pan.x -= dx * k; this.pan.z -= dy * k * 1.3;
    this.pan.clampLength(0, 9);
  }
  release() {}
  tap(x, y) {
    if (this.cover > 0) return;
    const cam = this.view === 'out' ? this.camera : this.interior.camera;
    const ndc = new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1);
    this.ray.setFromCamera(ndc, cam);
    if (this.view === 'out') {
      const hit = this.ray.intersectObjects(this.hits, true).find((h) => h.object.userData.poi);
      if (hit) { this.go(hit.object.userData.poi); return; }
    } else {
      const hit = this.ray.intersectObject(this.interior.root, true).find((h) => h.object.userData.hot);
      if (hit) { this.go('in:' + hit.object.userData.hot); return; }
    }
    const p = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) return;
    this.walkTo(p, null);
    this.marker.position.set(p.x, 0.03, p.z); this.marker.material.opacity = 0.9; this.marker.scale.setScalar(0.6);
    if (this.view === 'in') this.interior.scene.add(this.marker); else this.scene.add(this.marker);
  }

  // Walk to a place or a person, then do what it's for.
  go(id) {
    const ui = this.game.ui;
    if (id.startsWith('in:')) {
      const h = this.interior.hot.find((x) => 'in:' + x.id === id); if (!h) return;
      this.walkTo(h.at, () => { if (h.id === 'exit') this.exit(); else ui.homeAction(h.id); }, id);
      return;
    }
    if (id.startsWith('npc:') || id.startsWith('vip:')) {
      const list = id.startsWith('npc:') ? this.npcs : this.visitors, n = list.find((x) => x.def.id === id.slice(4)); if (!n) return;
      n.talking = true; n.cust.walking = false; n.cust.play('idle');
      const k = this.kiri.group.position, np = n.cust.group.position;
      const dir = k.clone().sub(np).setY(0); if (dir.length() < 0.01) dir.set(0, 0, 1);
      const at = np.clone().addScaledVector(dir.normalize(), 1.15);
      this.walkTo(at, () => {
        n.cust.faceYaw = Math.atan2(k.x - np.x, k.z - np.z); this.kiri.faceYaw = Math.atan2(np.x - k.x, np.z - k.z);
        n.cust.cheer();
        ui.talk(id.startsWith('npc:') ? 'npc' : 'vip', n.def, () => { n.talking = false; n.wait = 2; });
      }, id);
      return;
    }
    const p = this.pois.find((x) => x.id === id); if (!p) return;
    this.walkTo(p.at, () => { const lp = p.labelPos; this.kiri.faceYaw = Math.atan2(lp.x - this.kiri.group.position.x, lp.z - this.kiri.group.position.z); ui.homeAction(id); }, id);
  }
  walkTo(p, cb, id = null) {
    const target = p.clone(); target.y = 0;
    this.walk = { target, cb, stuck: 0 }; this.walkingTo = id;
    this.pan.multiplyScalar(0.0); // the camera goes back to following Kiri
    if (this.kiri.current !== this.kiri.actions.walk) this.kiri.play('walk');
  }

  // ---------------- moving between outside and the kitchen ----------------
  enter() {
    this.game.ui.fade(() => {
      this.interior.refresh();
      this.where = 'in'; this.view = 'in'; this.walk = null; this.walkingTo = null;
      const b = this.interior.bounds;
      this.interior.scene.add(this.kiri.group); this.kiri.group.scale.setScalar(1.05);
      this.kiri.group.position.set(b.x1 - 0.3, 0, this.interior.D * 0.12); this.kiri.faceYaw = -Math.PI / 2;
      this.snap = true; this.lkey = null; this.game.audio.play('plop');
    });
  }
  exit(instant) {
    const go = () => {
      this.where = 'out'; this.view = 'out'; this.walk = null; this.walkingTo = null;
      this.scene.add(this.kiri.group); this.kiri.group.scale.setScalar(CH);
      const t = this.truck; this.kiri.group.position.set(TRUCK_AT.x - t.boxX, 0, TRUCK_AT.z + t.W / 2 + 1.0); this.kiri.faceYaw = 0;
      this.snap = true; this.lkey = null;
    };
    if (instant) go(); else this.game.ui.fade(go);
  }
  // What the camera looks at while a panel is open: the truck, Kiri, the kitchen, or Kiri wherever she is.
  focus(mode, cover = 0) {
    this.focusMode = mode; this.cover = cover; this.orbit = 0;
    if (mode === 'room') { this.interior.refresh(); this.view = 'in'; }
    else if (mode === 'truck') this.view = 'out';
    else this.view = this.where;
    this.snap = true;
  }
  // something was bought: the truck hops, Kiri cheers, a ring of sparkles
  celebrate() {
    this.hop = 0.6; this.kiri.cheer();
    this.game.vibrate([12, 40, 22]);
  }
  dressChef() { const w = this.game.state.d.wear; this.kiri.dress(w.hat, WARDROBE.apron.find((a) => a.id === w.apron)?.color); }
  previewChef(hat, apron) { this.kiri.dress(hat, apron); this.kiri.cheer(); }

  // ---------------- frame ----------------
  update(dt) {
    if (!this.active) return;
    this.t += dt;
    if (this.game.state.d.tier !== this.tierShown) { this.placeTruck(); this.interior.refresh(); }
    this.moveKiri(dt);
    const k = this.kiri;
    k.update(dt, 'idle');
    // neighbours wander near their spot, and stop to chat
    for (const n of [...this.npcs, ...this.visitors]) {
      if (!n.talking && !n.cust.walking) {
        n.wait -= dt;
        if (n.wait < 0) { const a = Math.random() * 6.28, r = Math.random() * 1.6; n.cust.walkTo(n.home.x + Math.cos(a) * r, n.home.z + Math.sin(a) * r); n.wait = 3 + Math.random() * 5; }
      }
      n.cust.update(dt, 'idle');
    }
    this.marker.material.opacity = Math.max(0, this.marker.material.opacity - dt * 1.6); this.marker.scale.multiplyScalar(1 + dt * 0.8);
    if (this.water) this.water.position.y = 0.36 + Math.sin(this.t * 2) * 0.01;
    this.truck.update(dt, 0);
    if (this.hop > 0) { // purchase hop: squash, jump, settle
      this.hop = Math.max(0, this.hop - dt); const k = 1 - this.hop / 0.6, j = Math.sin(Math.min(1, k * 1.6) * Math.PI);
      this.truck.group.position.y = j * 0.35; this.truck.group.scale.set(1 + (1 - j) * Math.sin(k * Math.PI) * 0.05, 1 - (1 - j) * Math.sin(k * Math.PI) * 0.05 + j * 0.04, 1);
      if (this.hop === 0) { this.truck.group.position.y = 0; this.truck.group.scale.set(1, 1, 1); }
    }
    animateBackdrop(this.scene, this.t, dt);
    if (this.view === 'out') {
      this.updateCamera(dt);
      this.game.bloom.strength = 0.25;
      this.game.renderScene(this.scene, this.camera);
    } else {
      this.interior.update(dt, this.t);
      this.interior.updateCamera(this.where === 'in' ? k.group.position.x : 0, dt, this.snap, this.cover);
      this.snap = false;
      this.game.bloom.strength = 0.06; // the bright little kitchen washes out with more
      this.game.renderScene(this.interior.scene, this.interior.camera);
    }
    this.updateLabels();
  }

  moveKiri(dt) {
    const k = this.kiri, w = this.walk;
    if (!w) return;
    const p = k.group.position, d = w.target.clone().sub(p); d.y = 0;
    const dist = d.length();
    if (dist < 0.08) { this.arrive(); return; }
    d.normalize();
    const step = Math.min(dist, WALK * dt);
    const before = p.clone();
    p.addScaledVector(d, step);
    this.collide(p);
    k.faceYaw = Math.atan2(d.x, d.z);
    // blocked by something: give up once we stop making progress
    const moved = p.distanceTo(before);
    w.stuck = moved < step * 0.25 ? w.stuck + dt : 0;
    if (w.stuck > 0.35) this.arrive(dist < 1.6);
  }
  arrive(reached = true) {
    const w = this.walk; this.walk = null; this.walkingTo = null;
    this.kiri.play('idle');
    if (reached) w?.cb?.();
    else if (w?.cb) w.cb(); // close enough to the place: still do the thing
  }
  collide(p) {
    if (this.where === 'in') { this.interior.collide(p); return; }
    const r0 = Math.hypot(p.x, p.z);
    if (r0 > RADIUS) { p.x *= RADIUS / r0; p.z *= RADIUS / r0; }
    for (const o of this.obst) {
      const dx = p.x - o.x, dz = p.z - o.z, dd = Math.hypot(dx, dz), r = o.r + 0.3;
      if (dd < r && dd > 1e-4) { p.x = o.x + dx / dd * r; p.z = o.z + dz / dd * r; }
    }
  }

  updateCamera(dt) {
    const cam = this.camera, tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), asp = cam.aspect;
    let tgt, dist, dir;
    // a panel hides part of the screen: frame the subject inside what's left
    const land = asp > 1, visW = land ? 1 - this.cover : 1, visH = !land ? 1 - this.cover : 1;
    const fit = (wv, hv) => Math.max((wv / 2) / (tanV * asp * visW), (hv / 2) / (tanV * visH));
    if (this.focusMode === 'truck') {
      const t = this.truck;
      dist = Math.max(7, fit(t.L + 1.4, t.boxTop + 1.6) * 1.05);
      tgt = new THREE.Vector3(TRUCK_AT.x, 1.4, TRUCK_AT.z);
      dir = new THREE.Vector3(Math.sin(this.orbit - 0.35), 0.42, Math.cos(this.orbit - 0.35)).normalize();
    } else if (this.focusMode === 'kiri') {
      dist = Math.max(4, fit(1.8, 2.4));
      tgt = this.kiri.group.position.clone().add(new THREE.Vector3(0, 0.6, 0));
      dir = new THREE.Vector3(0.2, 0.35, 1).normalize();
    } else {
      // free roaming: follow Kiri from above, framing about 8 m across in portrait
      dist = THREE.MathUtils.clamp(4 / (tanV * asp), 13, 24);
      if (asp > 1) dist = 15;
      tgt = this.kiri.group.position.clone().add(this.pan);
      dir = new THREE.Vector3(0.18, 0.78, 0.6).normalize();
    }
    this.dist = dist;
    const pos = tgt.clone().addScaledVector(dir, dist);
    const a = this.snap ? 1 : Math.min(1, dt * 4);
    this.camPos = this.camPos ? this.camPos.lerp(pos, a) : pos.clone();
    this.camTgt = this.camTgt ? this.camTgt.lerp(tgt, a) : tgt.clone();
    cam.position.copy(this.camPos); cam.lookAt(this.camTgt);
    coverOffset(cam, this.w, this.h, this.cover);
    this.snap = false;
    this.env.frame(this.camTgt.clone().setY(0), 14);
  }
}
