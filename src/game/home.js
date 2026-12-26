// Home: a little neighbourhood you walk around by tapping. The truck is parked in the plaza, the market,
// the route board and grandma Hana's house are places to visit, and the neighbours stroll about and chat
// (two of them have a tip for the day). Tapping the truck lets you step inside its kitchen.
import * as THREE from 'three';
import { mergeStatic } from './batch.js';
import { Env, tree, bush, animateBackdrop, crate, barrel, stringLights } from './world.js';
import { model } from './assets.js';
import { groundTex, canvasTex, signTex } from './tex.js';
import { mat } from './food.js';
import { Customer } from './customer.js';
import { Interior, coverOffset } from './interior.js';
import { House } from './house.js';
import { WARDROBE, NEIGHBORS, VIPS } from './data.js';

const CH = 1.35;            // characters are a bit bigger out here so they read on a phone
const WALK = 2.6;           // Kiri's walking speed
const RADIUS = 11.5;
const HOUSE_CH = 0.8; // chefs in the houses: furniture-sized, like a dollhouse
const MAXSEP = 10;           // two players stay within this distance so both fit on screen        // how far from the plaza centre you can wander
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
    const st = game.state;
    this.kiri = this.makeChef('fox', st.d.wear);
    this.kiri.group.position.set(TRUCK_AT.x + 0.2, 0, TRUCK_AT.z + 2.2);
    this.scene.add(this.kiri.group);
    // the partner: a second player on the same screen, or a friend who tags along when you play alone
    const bao = this.makeChef(st.d.p2.model, st.d.wear2);
    bao.group.position.set(TRUCK_AT.x + 1.4, 0, TRUCK_AT.z + 2.6); this.scene.add(bao.group);
    this.ch = [{ c: this.kiri, i: 0 }, { c: bao, i: 1 }];
    this.ch.forEach((h) => this.addRing(h));
    this.dressWho = 0;
    this.interior = new Interior(game);
    this.houses = [new House(game, 0), new House(game, 1)];
    this.spawnNeighbors();
    // where you tapped: a soft ring on the ground
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.32, 24), new THREE.MeshBasicMaterial({ color: '#FFF9F0', transparent: true, opacity: 0, depthWrite: false }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.position.y = 0.03; this.scene.add(this.marker);
    this.ray = new THREE.Raycaster();
    this.buildPedestal();
    this.buildJoystick();
    this.buildLabels();
    this.active = false;
  }

  // The dressing pedestal: while the wardrobe is open Kiri steps up onto it and turns slowly, close to camera.
  buildPedestal() {
    const p = (this.pedestal = new THREE.Group());
    const add = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = true; o.receiveShadow = true; p.add(o); return o; };
    add(new THREE.CylinderGeometry(0.62, 0.7, 0.16, 32), mat('#2B4C7E', { roughness: 0.6 }), 0.08);
    add(new THREE.CylinderGeometry(0.58, 0.6, 0.08, 32), mat('#FFF9F0', { roughness: 0.7 }), 0.2);
    add(new THREE.TorusGeometry(0.59, 0.025, 8, 40), mat('#F2C14E', { metalness: 0.5, roughness: 0.3 }), 0.24).rotation.x = Math.PI / 2;
    this.pedGlow = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.05, 40), new THREE.MeshBasicMaterial({ color: '#FFE7A0', transparent: true, opacity: 0, depthWrite: false }));
    this.pedGlow.rotation.x = -Math.PI / 2; this.pedGlow.position.y = 0.02; p.add(this.pedGlow);
    p.visible = false; this.dressK = 0; this.spin = 0; this.spinHold = 0; this.twirl = 0;
  }
  // The floating joysticks: one appears under each finger that presses and drags, gone when you let go.
  buildJoystick() {
    for (const h of this.ch) {
      const el = (h.el = document.createElement('div'));
      el.className = 'joy p' + h.i; el.innerHTML = '<i></i>';
      document.getElementById('ui')?.appendChild(el);
      h.joy = null;
    }
  }
  makeChef(model, w) {
    return new Customer({ model, hat: w.hat, costume: w.costume, outfit: WARDROBE.apron.find((a) => a.id === w.apron)?.color || '#2B4C7E', unique: true, apron: true, scale: CH });
  }
  // a coloured ring at each chef's feet in two-player mode, so you can tell who is who at a glance
  addRing(h) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.44, 32), new THREE.MeshBasicMaterial({ color: h.i ? '#4FC3D9' : '#FF8A5B', transparent: true, opacity: 0.85, depthWrite: false }));
    r.rotation.x = -Math.PI / 2; r.position.y = 0.025; r.renderOrder = 2; h.c.group.add(r); h.ring = r;
  }
  get bao() { return this.ch[1].c; }
  get coop() { return !!this.game.settings.coop; }
  get online() { return this.game.net.on; }
  // the chef this phone controls: Kiri, or the partner on the second phone
  get meIdx() { return this.online ? this.game.net.me : 0; }
  get mine() { return this.ch[this.meIdx].c; }
  get dressee() { return this.ch[this.dressWho].c; }
  get walk() { return this.ch[0].walk; }
  set walk(v) { for (const h of this.ch) h.walk = v; }
  // the partner changes animal: a new body in the same spot
  setPartnerModel(model) {
    const h = this.ch[1], old = h.c, parent = old.group.parent;
    const c = this.makeChef(model, this.game.state.d.wear2);
    c.group.position.copy(old.group.position); c.group.scale.copy(old.group.scale); c.faceYaw = old.faceYaw;
    parent?.remove(old.group); parent?.add(c.group); h.c = c; this.addRing(h);
    if (this.focusMode === 'kiri' && this.dressWho === 1) { this.kiriFit = null; this.twirlChef(); }
  }
  // the wardrobe switches between the two chefs: the pedestal moves under the other one
  setDressee(who) {
    if (who === this.dressWho) return;
    const was = this.focusMode === 'kiri';
    if (was) { this.dressee.group.position.y = 0; this.dressee.root.rotation.y = 0; this.focusMode = 'free'; this.pedestal.visible = false; this.pedestal.parent?.remove(this.pedestal); this.dressK = 0; }
    this.dressWho = who; this.kiriFit = null;
    if (was) this.focus('kiri', this.cover);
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
    const houses = ['a', 'b', 'c', 'd', 'f', 'h', 'b'];
    [[-170, 15.5], [-120, 16], [-90, 15.5], [-58, 16], [-36, 19], [170, 16], [-142, 18.5]].forEach(([deg, r], i) => {
      const a = THREE.MathUtils.degToRad(deg), x = Math.cos(a) * r, z = Math.sin(a) * r;
      put('city/building-type-' + houses[i], x, z, Math.atan2(-x, -z), 4.2);
    });
    // trees, hedges, lanterns and benches
    const trees = [[-12, -2, 'sakura'], [-13, 5, 'green'], [-7, 9.5, 'sakura'], [7, 9.5, 'green'], [12.5, 5, 'sakura'], [13.4, -7.4, 'green'], [2.5, -10.5, 'sakura'], [-4.5, -10.5, 'green'], [-14, -9, 'green'], [-10.5, 10.5, 'green'], [10.5, 11, 'sakura'], [0, 12.5, 'green'], [-3.5, 11.5, 'sakura'], [4, 12, 'sakura']];
    // the two players' houses, facing each other across the east lane
    this.houseSigns = [];
    [[0, 11.3, 'city/building-type-c', '#E8455B'], [1, 15.4, 'city/building-type-e', '#3A7CA5']].forEach(([i, hx, key, col]) => {
      const z = -3.7, r = 0, o = put(key, hx, z, r, 3.0); block(hx, z, 2.0); block(hx - 1.3, z, 1.4); block(hx + 1.3, z, 1.4);
      const door = new THREE.Vector3(hx, 0, z + 2.3);
      const post = this.mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), wood); post.position.copy(door).add(new THREE.Vector3(-1.35, 0.75, 0.25)); s.add(post);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), new THREE.MeshStandardMaterial({ roughness: 0.6 }));
      sign.position.copy(post.position).add(new THREE.Vector3(0, 0.85, 0)); sign.rotation.y = r; s.add(sign);
      this.houseSigns.push({ sign, col, name: null });
      const mailbox = this.mesh(new THREE.BoxGeometry(0.34, 0.26, 0.24), mat(col, { roughness: 0.5 })); mailbox.position.copy(door).add(new THREE.Vector3(1.4, 1.0, 0.3)); s.add(mailbox);
      const mpost = this.mesh(new THREE.BoxGeometry(0.07, 0.9, 0.07), wood); mpost.position.copy(mailbox.position).add(new THREE.Vector3(0, -0.5, 0)); s.add(mpost);
      this.addPoi('house' + i, '', 'house', [o], door.clone().add(new THREE.Vector3(0, 0, 0.8)), door.clone().add(new THREE.Vector3(0, 2.6, 0)));
    });
    path(9.5, -0.4, 17, -0.4, 2.4);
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
    // everything above that stands still: a few batches instead of hundreds of draw calls
    mergeStatic(s, { skip: [...this.hits, this.water, this.ground], cell: 24 });
  }
  // the name boards by the houses' doors follow the players' names
  refreshHouseSigns() {
    this.houseSigns?.forEach((h, i) => {
      const name = this.houseName(i); if (h.name === name) return; h.name = name;
      h.sign.material.map = signTex('Casa de ' + name, h.col, '#FFF9F0', '#FFD98A'); h.sign.material.needsUpdate = true;
    });
  }
  houseName(i) { return i ? this.game.state.d.p2.name : 'Kiri'; }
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
      ? [...this.pois.map((p) => ({ id: p.id, text: p.id === 'truck' ? (st.d.equip.sign === 'off' ? 'Tu camión' : st.d.signText) : p.id.startsWith('house') ? 'Casa de ' + this.houseName(+p.id.slice(5)) : p.label, cls: 'place ' + p.icon })),
        ...this.npcs.map((n) => ({ id: 'npc:' + n.def.id, text: n.def.name, cls: 'npc' + (!buff && tips.includes(n.def.id) ? ' tip' : '') })),
        ...this.visitors.map((n) => ({ id: 'vip:' + n.def.id, text: n.def.name, cls: 'npc friend' }))]
      : this.place.hot.map((h) => ({ id: 'in:' + h.id, text: h.label, cls: 'place ' + h.id }));
    this.labelBox.innerHTML = items.map((it) => `<button class="plabel ${it.cls}" data-poi="${it.id}"><span>${it.text}</span></button>`).join('');
    this.labelEls = [...this.labelBox.children];
    this.labelKey = JSON.stringify(items.map((i) => i.id + i.cls + i.text));
  }
  labelAnchor(id) {
    if (id.startsWith('npc:') || id.startsWith('vip:')) {
      const list = id.startsWith('npc:') ? this.npcs : this.visitors, n = list.find((x) => x.def.id === id.slice(4));
      return n ? n.cust.group.position.clone().add(new THREE.Vector3(0, 1.25, 0)) : null;
    }
    if (id.startsWith('in:')) { const h = this.place.hot.find((x) => 'in:' + x.id === id); return h ? new THREE.Vector3().setFromMatrixPosition(h.obj.matrixWorld).add(new THREE.Vector3(0, h.id === 'exit' ? 0.75 : h.id === 'kiri' ? 0.5 : 0.95, 0)) : null; }
    return this.pois.find((p) => p.id === id)?.labelPos?.clone() || null;
  }
  updateLabels() {
    const hide = this.cover > 0 || !this.active || this.walkingTo;
    this.labelBox.classList.toggle('hidden', !this.active || this.cover > 0);
    if (this.cover > 0 || !this.active) return;
    const st = this.game.state;
    const key = JSON.stringify([this.view, this.where, st.buff(), st.tipPair(), st.d.signText, st.d.equip.sign, st.d.p2.name, this.visitors.length, this.place.hot.length]);
    if (key !== this.lkey) { this.lkey = key; this.renderLabels(); }
    const cam = this.view === 'out' ? this.camera : this.place.camera;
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

  // the indoor place on show: the truck's kitchen, or one of the two houses
  get place() { return this.where[0] === 'h' ? this.houses[+this.where[1]] : this.interior; }
  placeOf(w) { return w && w[0] === 'h' ? this.houses[+w[1]] : this.interior; }
  get inHouse() { return this.where[0] === 'h' ? this.houses[+this.where[1]] : null; }

  // ---------------- lifecycle ----------------
  start(truck) {
    this.truck = truck; this.scene.add(truck.group);
    truck.group.position.copy(TRUCK_AT); truck.group.rotation.set(0, Math.PI, 0);
    truck.setNight(0.1);
    this.placeTruck();
    this.refreshVisitors();
    this.interior.refresh();
    if (this.where !== 'out') this.exit(true);
    this.houses.forEach((h) => h.refresh());
    this.kiri.group.position.set(TRUCK_AT.x - (truck.boxX || 0), 0, TRUCK_AT.z + truck.W / 2 + 1.2);
    this.kiri.faceYaw = 0.3; this.walk = null;
    this.bao.group.position.copy(this.kiri.group.position).add(new THREE.Vector3(1.2, 0, 0.4)); this.bao.faceYaw = 0.1;
    for (const h of this.ch) if (h.c.group.parent !== this.scene) { this.scene.add(h.c.group); h.c.group.scale.setScalar(CH); } this.view = 'out'; this.focusMode = 'free'; this.pan.set(0, 0, 0);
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

  layout(w, h) { this.w = w; this.h = h; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.interior.layout(w, h); this.houses.forEach((x) => x.layout(w, h)); }

  // ---------------- input ----------------
  // a press that turned into a drag: spin the truck or the chef while customising, otherwise a joystick
  dragStart(x, y, who = 0) {
    const hs = this.inHouse; if (hs?.editing) { this.furnDrag = hs.editDragStart(x, y); if (this.furnDrag) return; }
    if (this.focusMode === 'kiri' || (this.view === 'out' && this.focusMode === 'truck') || this.cover > 0) return;
    const h = this.ch[who], R = this.joyR();
    h.joy = { x0: x, y0: y, vx: 0, vy: 0, m: 0 };
    Object.assign(h.el.style, { left: x + 'px', top: y + 'px' }); h.el.style.setProperty('--r', R + 'px');
    h.el.classList.add('on'); h.el.firstChild.style.transform = '';
    this.game.vibrate(6);
  }
  joyR() { return 46 * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1); }
  drag(dx, dy, x, y, who = 0, first = true) {
    if (this.furnDrag) { this.inHouse?.editDrag(x, y); return; }
    if (this.inHouse?.editing) return;
    if (this.focusMode === 'kiri') { if (first) { this.spin += dx * 0.012; this.spinHold = 2; } return; }
    if (this.view === 'out' && this.focusMode === 'truck') { if (first) this.orbit = THREE.MathUtils.clamp(this.orbit - dx * 0.008, -1.4, 1.4); return; }
    const h = this.ch[who], j = h.joy; if (!j) return;
    const R = this.joyR();
    let ox = x - j.x0, oy = y - j.y0, len = Math.hypot(ox, oy);
    // dragged far past the rim: the base follows the finger
    if (len > R * 1.5) { const k = (len - R * 1.5) / len; j.x0 += ox * k; j.y0 += oy * k; ox = x - j.x0; oy = y - j.y0; len = Math.hypot(ox, oy); Object.assign(h.el.style, { left: j.x0 + 'px', top: j.y0 + 'px' }); }
    const m = Math.min(1, len / R), kx = len ? ox / len : 0, ky = len ? oy / len : 0;
    j.vx = kx; j.vy = ky; j.m = m < 0.18 ? 0 : (m - 0.18) / 0.82;
    h.el.firstChild.style.transform = `translate(${kx * m * R}px, ${ky * m * R}px)`;
  }
  release(who) {
    if (this.furnDrag) { this.furnDrag = false; this.inHouse?.editDragEnd(); return; }
    for (const h of this.ch) {
      if ((who != null && h.i !== who) || !h.joy) continue;
      h.joy = null; h.el.classList.remove('on');
      if (h.steering) { h.steering = false; h.c.play('idle'); }
    }
  }
  tap(x, y, who = 0) {
    const hs = this.inHouse; if (hs?.editing) { hs.editTap(x, y); return; }
    if (this.cover > 0) return;
    const cam = this.view === 'out' ? this.camera : this.place.camera;
    const ndc = new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1);
    this.ray.setFromCamera(ndc, cam);
    if (this.view === 'out') {
      const hit = this.ray.intersectObjects(this.hits, true).find((h) => h.object.userData.poi);
      if (hit) { this.go(hit.object.userData.poi, who); return; }
    } else {
      const hit = this.ray.intersectObject(this.place.root, true).find((h) => h.object.userData.hot);
      if (hit) { this.go('in:' + hit.object.userData.hot, who); return; }
    }
    const p = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) return;
    this.walkTo(p, null, null, who);
    this.marker.position.set(p.x, 0.03, p.z); this.marker.material.opacity = 0.9; this.marker.scale.setScalar(0.6);
    this.marker.material.color.set(this.coop ? (who ? '#4FC3D9' : '#FF8A5B') : '#FFF9F0');
    if (this.view === 'in') this.place.scene.add(this.marker); else this.scene.add(this.marker);
  }

  // Walk to a place or a person, then do what it's for.
  go(id, who = 0) {
    const ui = this.game.ui, me = this.ch[who].c;
    if (id.startsWith('in:')) {
      const h = this.place.hot.find((x) => 'in:' + x.id === id); if (!h) return;
      this.walkTo(h.at, () => { if (h.id === 'exit') this.exit(); else { if (h.id === 'kiri') this.dressWho = who; ui.homeAction(h.id); } }, id, who);
      return;
    }
    if (id.startsWith('npc:') || id.startsWith('vip:')) {
      const list = id.startsWith('npc:') ? this.npcs : this.visitors, n = list.find((x) => x.def.id === id.slice(4)); if (!n) return;
      n.talking = true; n.cust.walking = false; n.cust.play('idle');
      const k = me.group.position, np = n.cust.group.position;
      const dir = k.clone().sub(np).setY(0); if (dir.length() < 0.01) dir.set(0, 0, 1);
      const at = np.clone().addScaledVector(dir.normalize(), 1.15);
      this.walkTo(at, () => {
        n.cust.faceYaw = Math.atan2(k.x - np.x, k.z - np.z); me.faceYaw = Math.atan2(np.x - k.x, np.z - k.z);
        n.cust.cheer();
        ui.talk(id.startsWith('npc:') ? 'npc' : 'vip', n.def, () => { n.talking = false; n.wait = 2; }, who);
      }, id, who);
      return;
    }
    const p = this.pois.find((x) => x.id === id); if (!p) return;
    this.walkTo(p.at, () => { const lp = p.labelPos; me.faceYaw = Math.atan2(lp.x - me.group.position.x, lp.z - me.group.position.z); ui.homeAction(id); }, id, who);
  }
  walkTo(p, cb, id = null, who = 0) {
    const h = this.ch[who], target = p.clone(); target.y = 0;
    h.walk = { target, cb, stuck: 0 }; if (who === this.meIdx || id) this.walkingTo = id;
    this.pan.multiplyScalar(0.0); // the camera goes back to following the chefs
    if (h.c.current !== h.c.actions.walk) h.c.play('walk');
  }

  // ---------------- moving between outside and the kitchen ----------------
  enter() {
    this.game.ui.fade(() => {
      this.interior.refresh();
      this.where = 'in'; this.view = 'in'; this.walk = null; this.walkingTo = null;
      const b = this.interior.bounds;
      this.ch.forEach((h, i) => {
        if (this.online && h.i !== this.meIdx) return;
        this.interior.scene.add(h.c.group); h.c.group.scale.setScalar(1.05); h.walk = null; h.following = false;
        h.c.group.position.set(b.x1 - 0.3 - i * 0.85, 0, this.interior.D * 0.12 + i * 0.1); h.c.faceYaw = -Math.PI / 2; h.c.play('idle');
      });
      this.snap = true; this.lkey = null; this.game.audio.play('plop');
    });
  }
  // into one of the two houses (both chefs on a shared screen; online only yours walks in)
  enterHouse(i) {
    const hs = this.houses[i];
    hs.refresh();
    this.game.ui.fade(() => {
      this.where = 'h' + i; this.view = 'in'; this.walk = null; this.walkingTo = null;
      this.ch.forEach((h, k) => {
        if (this.online && h.i !== this.meIdx) return;
        hs.scene.add(h.c.group); h.c.group.scale.setScalar(HOUSE_CH); h.walk = null; h.following = false;
        h.c.group.position.copy(hs.door).add(new THREE.Vector3(-0.45 - k * 0.15, 0, k ? -0.75 : 0.45)); hs.collide(h.c.group.position); h.c.faceYaw = -Math.PI / 2; h.c.play('idle');
      });
      this.snap = true; this.lkey = null; this.game.audio.play('door'); this.game.audio.setTrack('house');
      this.game.ui.refreshHouseBtn?.();
    });
  }
  exit(instant) {
    const from = this.where;
    const go = () => {
      this.inHouse?.stopEdit();
      this.where = 'out'; this.view = 'out'; this.walk = null; this.walkingTo = null;
      const t = this.truck, hp = from[0] === 'h' ? this.pois.find((p) => p.id === 'house' + from[1]) : null;
      this.ch.forEach((h, i) => {
        if (this.online && h.i !== this.meIdx) return;
        this.scene.add(h.c.group); h.c.group.scale.setScalar(CH); h.walk = null; h.following = false;
        if (hp) { h.c.group.position.copy(hp.at).add(new THREE.Vector3(-0.6 + i * 1.1, 0, 0)); h.c.faceYaw = 0; }
        else { h.c.group.position.set(TRUCK_AT.x - t.boxX + i * 1.1, 0, TRUCK_AT.z + t.W / 2 + 1.0 + i * 0.3); h.c.faceYaw = 0; }
        h.c.play('idle');
      });
      this.snap = true; this.lkey = null;
      if (hp) this.game.audio.play('door');
      this.game.audio.setTrack('home');
      this.game.ui.refreshHouseBtn?.();
    };
    if (instant) go(); else this.game.ui.fade(go);
  }
  // What the camera looks at while a panel is open: the truck, Kiri, the kitchen, or Kiri wherever she is.
  focus(mode, cover = 0) {
    if (mode === 'kiri' && this.focusMode !== 'kiri') {
      const me = this.dressee, other = this.ch[1 - this.dressWho].c;
      this.walk = null; this.walkingTo = null; this.release(); for (const h of this.ch) { h.c.play('idle'); h.following = false; }
      this.spin = 0; this.spinHold = 1.2;
      const p = me.group.position;
      if (this.where !== 'out') { // the middle of the room, clear of the walls; the other chef steps aside
        const pl = this.place, b = pl.bounds; p.set((b.x0 + b.x1) / 2, 0, pl.D * 0.12);
        other.group.position.set(b.x0 + 0.35, 0, pl.D * 0.12); other.faceYaw = Math.PI / 2;
      } else if (other.group.position.distanceTo(p) < 1.6) other.group.position.copy(p).add(new THREE.Vector3(1.7, 0, -0.6));
      this.pedestal.position.set(p.x, 0, p.z);
      this.pedestal.scale.setScalar(me.group.scale.x / CH);
      me.group.parent?.add(this.pedestal); this.pedestal.visible = true;
    }
    this.focusMode = mode; this.cover = cover; this.orbit = 0;
    if (mode === 'room') { this.interior.refresh(); this.view = 'in'; }
    else if (mode === 'house') this.view = 'in';
    else if (mode === 'truck') this.view = 'out';
    else this.view = this.where;
    this.snap = true;
  }
  // something was bought: the truck hops, Kiri cheers, a ring of sparkles
  celebrate() {
    this.hop = 0.6; for (const h of this.ch) h.c.cheer();
    this.game.vibrate([12, 40, 22]);
  }
  // Kiri's size in the current outfit (the camera frames it while dressing)
  measureKiri() {
    const k = this.dressee, g = k.group, r = k.root.rotation.y, y = g.position.y;
    k.root.rotation.y = 0; g.position.y = 0.24 * (g.scale.x / CH); g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(k.pet), sz = b.getSize(new THREE.Vector3());
    k.root.rotation.y = r; g.position.y = y;
    return (this.kiriFit = { top: b.max.y, w: Math.max(sz.x, sz.z) });
  }
  dressChef() { this.ch.forEach((h) => { const w = this.game.state.wearOf(h.i); h.c.dress(w.hat, WARDROBE.apron.find((a) => a.id === w.apron)?.color, w.costume); }); this.kiriFit = null; }
  // trying something on: a quick twirl and a hop so you see it land
  previewChef(hat, apron, costume) { this.dressee.dress(hat, apron, costume); this.kiriFit = null; this.twirlChef(); }
  twirlChef() { this.dressee.cheer(); this.twirl = 0.7; this.spin = 0; this.spinHold = 2.5; }

  // ---------------- frame ----------------
  update(dt) {
    if (!this.active) return;
    this.t += dt;
    if (this.game.state.d.tier !== this.tierShown) { this.placeTruck(); this.interior.refresh(); }
    this.refreshHouseSigns();
    this.moveChefs(dt); this.sendPos(dt);
    const k = this.kiri;
    for (const h of this.ch) { h.c.update(dt, 'idle'); h.ring.visible = (this.coop || this.online) && this.focusMode !== 'kiri'; }
    this.updateDressing(dt);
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
      const pl = this.focusMode === 'room' ? this.interior : this.place;
      pl.update(dt, this.t);
      // furniture can appear (or be moved) under a chef standing still: step out of it
      if (this.inHouse) for (const h of this.ch) if (h.c.group.parent === pl.scene && !(this.online && h.i !== this.meIdx)) pl.collide(h.c.group.position);
      if (this.focusMode === 'kiri' && this.where !== 'out') this.updateCamera(dt, pl.camera);
      else pl.updateCamera(this.where !== 'out' ? (this.coop && !this.online ? (k.group.position.x + this.bao.group.position.x) / 2 : this.mine.group.position.x) : 0, dt, this.snap, this.cover);
      this.snap = false;
      this.game.bloom.strength = 0.06; // the bright little kitchen washes out with more
      this.game.renderScene(pl.scene, pl.camera);
    }
    this.updateLabels();
  }

  // the pedestal rises, Kiri steps up and turns; when the wardrobe closes it all sinks away
  updateDressing(dt) {
    const on = this.focusMode === 'kiri', k = this.dressee, ped = this.pedestal;
    this.dressK = THREE.MathUtils.clamp(this.dressK + (on ? dt : -dt) * 3.2, 0, 1);
    if (!ped.visible) return;
    const e = this.dressK, back = 1 + 2.2 * Math.pow(e - 1, 3) + 1.2 * Math.pow(e - 1, 2); // ease out with a little overshoot
    const s = k.group.scale.x / CH;
    ped.scale.set(s, s * Math.max(0.001, back), s);
    k.group.position.y = 0.24 * s * Math.max(0, back);
    this.pedGlow.material.opacity = 0.35 + Math.sin(this.t * 3) * 0.12;
    if (on) {
      if (this.spinHold > 0) this.spinHold -= dt; else this.spin += dt * 0.55;
      k.faceYaw = this.spin;
    }
    // nobody stands between the camera and the pedestal
    const cam = this.view === 'out' ? this.camera.position : null, kp = k.group.position;
    for (const n of [...this.npcs, ...this.visitors, { cust: this.ch[1 - this.dressWho].c }]) {
      let hide = false;
      if (on && cam) {
        const np = n.cust.group.position, ab = kp.clone().sub(cam).setY(0), ap = np.clone().sub(cam).setY(0);
        const t = THREE.MathUtils.clamp(ap.dot(ab) / ab.lengthSq(), 0, 1);
        hide = t > 0 && ap.distanceTo(ab.multiplyScalar(t)) < 1.3 && np.distanceTo(kp) > 0.3;
      }
      n.cust.group.visible = !hide;
    }
    if (this.twirl > 0) {
      this.twirl = Math.max(0, this.twirl - dt); const t = 1 - this.twirl / 0.7;
      k.root.rotation.y = (1 - Math.pow(1 - t, 3)) * Math.PI * 2;
      if (this.twirl === 0) k.root.rotation.y = 0;
    }
    if (!on && e === 0) { ped.visible = false; ped.parent?.remove(ped); k.group.position.y = 0; }
  }

  // joystick, keyboard or gamepad: walk in the direction pushed, relative to the camera
  steer(h, dt) {
    const k = h.c, g = this.game, keys = (this.online ? g.keys : h.i ? g.keys2 : g.keys) || {};
    let vx = 0, vy = 0, m = 0;
    if (h.joy && h.joy.m > 0) { vx = h.joy.vx; vy = h.joy.vy; m = h.joy.m; }
    else if (this.cover === 0 && !g.ui?.tab) {
      vx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0); vy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      const l = Math.hypot(vx, vy); if (l) { vx /= l; vy /= l; m = 1; }
      if (!m) { // a gamepad per player (the first one drives Kiri, the second the partner)
        const pad = navigator.getGamepads?.()?.[this.online ? 0 : h.i];
        if (pad && (h.i === this.meIdx || this.coop)) { const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0, l2 = Math.hypot(ax, ay); if (l2 > 0.25) { vx = ax / l2; vy = ay / l2; m = Math.min(1, (l2 - 0.25) / 0.6); } }
      }
    }
    if (!m || this.focusMode === 'kiri') {
      if (h.steering && !h.joy) { h.steering = false; k.play('idle'); }
      return false;
    }
    const cam = this.view === 'out' ? this.camera : this.place.camera;
    const f = cam.getWorldDirection(new THREE.Vector3()); f.y = 0; f.normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const d = r.multiplyScalar(vx).addScaledVector(f, -vy).normalize();
    h.walk = null; if (h.i === this.meIdx) this.walkingTo = null;
    const p = k.group.position;
    p.addScaledVector(d, WALK * (0.35 + 0.75 * m) * dt);
    this.footstep(h, dt * (0.5 + 0.6 * m));
    this.collide(p, h);
    k.faceYaw = Math.atan2(d.x, d.z);
    if (!h.steering || k.current !== k.actions.walk) { h.steering = true; k.play('walk'); }
    this.pan.set(0, 0, 0);
    return true;
  }

  moveChefs(dt) {
    for (const h of this.ch) {
      if (this.online && h.i !== this.meIdx) { this.remoteMove(h, dt); continue; }
      if (!this.online && h.i === 1 && !this.coop && !h.walk) { this.follow(h, dt); continue; }
      if (this.steer(h, dt)) continue;
      const k = h.c, w = h.walk;
      if (!w) continue;
      const p = k.group.position, d = w.target.clone().sub(p); d.y = 0;
      const dist = d.length();
      if (dist < 0.08) { this.arrive(h); continue; }
      d.normalize();
      const step = Math.min(dist, WALK * dt);
      this.footstep(h, dt);
      const before = p.clone();
      p.addScaledVector(d, step);
      this.collide(p, h);
      k.faceYaw = Math.atan2(d.x, d.z);
      // blocked by something: give up once we stop making progress
      const moved = p.distanceTo(before);
      w.stuck = moved < step * 0.25 ? w.stuck + dt : 0;
      if (w.stuck > 0.35) this.arrive(h, dist < 1.6);
    }
  }
  // soft footsteps under your own chef (wood indoors, grass and stone outside)
  footstep(h, dt) {
    if (this.online && h.i !== this.meIdx) return;
    h.stepT = (h.stepT || 0) - dt;
    if (h.stepT <= 0) { h.stepT = 0.34; this.game.audio.play('step', { soft: this.where === 'out' }); }
  }
  // online: the partner's chef goes where their phone says, smoothly, in whichever place they are
  remoteMove(h, dt) {
    const m = this.remote, c = h.c; if (!m) return;
    const scene = m.in ? this.placeOf(m.in === true ? 'in' : m.in).scene : this.scene;
    if (c.group.parent !== scene) { scene.add(c.group); c.group.scale.setScalar(!m.in ? CH : m.in[0] === 'h' ? HOUSE_CH : 1.05); c.group.position.set(m.x, 0, m.z); }
    const p = c.group.position, to = new THREE.Vector3(m.x, 0, m.z), d = p.distanceTo(to);
    if (d > 4) p.copy(to); else p.lerp(to, 1 - Math.exp(-dt * 10));
    c.faceYaw = m.y;
    const walking = m.w || d > 0.15;
    if (walking && c.current !== c.actions.walk) c.play('walk'); else if (!walking && c.current === c.actions.walk) c.play('idle');
  }
  // and this phone tells the other where its chef is, ten times a second
  sendPos(dt) {
    if (!this.online || (this.posT = (this.posT || 0) - dt) > 0) return;
    this.posT = 0.1;
    const h = this.ch[this.meIdx], p = h.c.group.position;
    this.game.net.send('pos', { x: +p.x.toFixed(3), z: +p.z.toFixed(3), y: +h.c.faceYaw.toFixed(3), w: h.c.current === h.c.actions.walk, in: this.where === 'out' ? false : this.where });
  }
  // playing alone, the partner trots after Kiri and stops a step away
  follow(h, dt) {
    if (this.focusMode === 'kiri') return;
    const k = this.kiri.group.position, c = h.c, p = c.group.position, d = p.distanceTo(k);
    if (d > (this.where !== 'out' ? 6 : 9)) { p.copy(k).add(new THREE.Vector3(0.9, 0, 0.6)); this.collide(p, h); return; } // lost behind something: catch up
    if (d > 2.0 || (h.following && d > 1.25)) {
      const tgt = k.clone().addScaledVector(p.clone().sub(k).setY(0).normalize(), 1.1), dir = tgt.sub(p).setY(0);
      const step = Math.min(dir.length(), WALK * (d > 3.5 ? 1.25 : 0.95) * dt); dir.normalize();
      p.addScaledVector(dir, step); this.collide(p, h); c.faceYaw = Math.atan2(dir.x, dir.z);
      if (!h.following || c.current !== c.actions.walk) { h.following = true; c.play('walk'); }
    } else if (h.following) { h.following = false; c.play('idle'); c.faceYaw = Math.atan2(k.x - p.x, k.z - p.z); }
  }
  arrive(h, reached = true) {
    const w = h.walk; h.walk = null; if (h.i === this.meIdx) this.walkingTo = null;
    h.c.play('idle');
    if (reached) w?.cb?.();
    else if (w?.cb) w.cb(); // close enough to the place: still do the thing
  }
  collide(p, h) {
    // the two chefs don't walk through each other, and in two-player mode they can't drift too far apart
    if (h) {
      const o = this.ch[1 - h.i].c.group.position, dx = p.x - o.x, dz = p.z - o.z, dd = Math.hypot(dx, dz);
      if (dd < 0.75 && dd > 1e-4) { p.x = o.x + dx / dd * 0.75; p.z = o.z + dz / dd * 0.75; }
      if (this.coop && this.where === 'out' && dd > MAXSEP) { p.x = o.x + dx / dd * MAXSEP; p.z = o.z + dz / dd * MAXSEP; }
    }
    if (this.where !== 'out') { this.place.collide(p); return; }
    // the plaza is round; the lane to the houses goes further east
    const r0 = Math.hypot(p.x, p.z);
    if (p.x > 8 && p.z > -1.5 && p.z < 1.2) p.x = Math.min(p.x, 17);
    else if (r0 > RADIUS) { p.x *= RADIUS / r0; p.z *= RADIUS / r0; }
    for (const o of this.obst) {
      const dx = p.x - o.x, dz = p.z - o.z, dd = Math.hypot(dx, dz), r = o.r + 0.3;
      if (dd < r && dd > 1e-4) { p.x = o.x + dx / dd * r; p.z = o.z + dz / dd * r; }
    }
  }

  updateCamera(dt, cam = this.camera) {
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), asp = cam.aspect;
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
      // close up on the pedestal: Kiri in her outfit plus the pedestal fill the free part of the screen
      const s = this.dressee.group.scale.x / CH, f = this.kiriFit || this.measureKiri();
      const hv = f.top + 0.06 * s, wv = Math.max(f.w * 1.5, 1.5 * s);
      dist = fit(wv, hv * 1.42);
      tgt = this.dressee.group.position.clone().setY(hv / 2);
      dir = new THREE.Vector3(0, 0.26, 1).normalize();
    } else {
      // free roaming: follow Kiri from above, framing about 8 m across in portrait
      dist = THREE.MathUtils.clamp(4 / (tanV * asp), 13, 24);
      if (asp > 1) dist = 15;
      tgt = this.mine.group.position.clone().add(this.pan);
      if (this.coop && !this.online) { // frame both players: aim between them and pull back as they spread out
        const b = this.bao.group.position, sep = b.clone().sub(tgt).setY(0);
        tgt.lerp(b, 0.5);
        const cr = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize();
        const sx = Math.abs(sep.dot(cr)), sz = Math.abs(sep.dot(new THREE.Vector3(-cr.z, 0, cr.x)));
        dist = THREE.MathUtils.clamp(Math.max(dist, fit(sx + 5, sz * 0.75 + 4) * 0.95), dist, 30);
      }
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
    if (cam === this.camera) this.env.frame(this.camTgt.clone().setY(0), 14);
  }
}
