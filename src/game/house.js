// A little house for each player: a cut-away room seen like a dollhouse, with furniture on a grid of
// half-metre cells. The owner decorates it: buy a piece, drag it into place, turn it, put it away, and pick
// the wallpaper and the floor. The furniture lives in the shared save, so both phones see the same house.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { model, ensureModels } from './assets.js';
import { mat } from './food.js';
import { woodTex, groundTex, canvasTex, signTex } from './tex.js';
import { tree, bush } from './world.js';
import { coverOffset } from './interior.js';
import { FURNITURE, furnById, wallById, floorById, starterHouse } from './furniture.js';

export const CELL = 0.5, GW = 10, GD = 7;
const W = GW * CELL, D = GD * CELL, H = 2.3, TH = 0.12, K = 1.25;
const X0 = -W / 2, Z0 = -D / 2;
const DOOR = { z0: -D / 2 + 0.45, z1: -D / 2 + 1.25, h: 1.75 };
const M = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };
const rb = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, r);

function wallTex(w) {
  if (!w.pattern) return null;
  if (w.pattern === 'wood') { const t = woodTex(w.color, 'hwall').clone(); t.needsUpdate = true; t.repeat.set(3, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
  const t = canvasTex('hwall:' + w.id, 256, 256, (g, cw, ch) => {
    g.fillStyle = w.color; g.fillRect(0, 0, cw, ch); g.fillStyle = w.ink; g.strokeStyle = w.ink;
    if (w.pattern === 'stripes') for (let x = 0; x < cw; x += 32) g.fillRect(x, 0, 12, ch);
    if (w.pattern === 'dots') for (let y = 0; y < ch; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < cw; x += 32) { g.beginPath(); g.arc(x + 8, y + 8, 5, 0, 7); g.fill(); }
    if (w.pattern === 'waves') { g.lineWidth = 3; for (let y = 0; y <= ch + 32; y += 32) for (let x = (y / 32) % 2 ? 32 : 0; x <= cw + 64; x += 64) for (let r = 28; r > 4; r -= 8) { g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.stroke(); } }
    if (w.pattern === 'stars') { let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 40; i++) { const x = rnd() * cw, y = rnd() * ch, r = 1 + rnd() * 2.5; g.globalAlpha = 0.5 + rnd() * 0.5; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.globalAlpha = 1; }
  }, { repeat: true });
  t.repeat.set(4, 2); return t;
}
function floorTex(f) {
  if (f.pattern === 'wood') { const t = woodTex(f.color, 'hfloor').clone(); t.needsUpdate = true; t.repeat.set(2.5, 2.5); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
  const t = canvasTex('hfloor:' + f.id, 256, 256, (g, w, h) => {
    g.fillStyle = f.color; g.fillRect(0, 0, w, h);
    if (f.pattern === 'tatami') { for (let y = 0; y < h; y += 4) { g.fillStyle = y % 8 ? 'rgba(120,110,40,.12)' : 'rgba(255,255,220,.12)'; g.fillRect(0, y, w, 2); } g.fillStyle = '#2E4A3A'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8); g.fillRect(0, 0, 8, h); }
    if (f.pattern === 'checker') for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) { g.fillStyle = f.ink; g.fillRect(x * 64, y * 64, 64, 64); }
    if (f.pattern === 'carpet') { let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.06)'; g.fillRect(rnd() * w, rnd() * h, 2, 2); } }
  }, { repeat: true });
  t.repeat.set(f.pattern === 'tatami' ? 2.5 : f.pattern === 'checker' ? 2.5 : 3, f.pattern === 'tatami' ? 2 : f.pattern === 'checker' ? 1.75 : 3); return t;
}

export class House {
  constructor(game, idx) {
    this.game = game; this.idx = idx;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#BFE4F5');
    this.scene.fog = new THREE.Fog('#BFE4F5', 30, 70);
    this.camera = new THREE.PerspectiveCamera(36, 0.5, 0.1, 100);
    this.scene.add(new THREE.HemisphereLight('#FFF4E0', '#8A6A5A', 1.05));
    const sun = (this.sun = new THREE.DirectionalLight('#FFF1DC', 1.7)); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.position.set(-3, 8, 6); this.scene.add(sun); this.scene.add(sun.target);
    const sc = sun.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 1; sc.far = 30;
    this.lamp = new THREE.PointLight('#FFD9A0', 2.6, 7, 1.6); this.lamp.position.set(0, H - 0.4, 0.3); this.scene.add(this.lamp);
    // the garden around the house
    const gt = groundTex('grass').clone(); gt.needsUpdate = true; gt.repeat.set(12, 12);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.35; ground.receiveShadow = true; this.scene.add(ground);
    for (const [x, z, k] of [[-5, -4.5, idx ? 'green' : 'sakura'], [5.2, -4, idx ? 'sakura' : 'green'], [-7.5, 1, 'green'], [7.5, 1.5, 'sakura'], [0.5, -7, 'green']]) { const t = tree(k); t.position.set(x, -0.35, z); this.scene.add(t); }
    for (const [x, z] of [[-3.4, 2.6], [3.6, 2.8]]) { const b = bush(idx ? '#FFB3C7' : '#6DB34E'); b.position.set(x, -0.35, z); this.scene.add(b); }
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.shell = new THREE.Group(); this.root.add(this.shell);
    this.items = new THREE.Group(); this.root.add(this.items);
    this.hot = []; this.obst = [];
    this.bounds = { x0: X0 + 0.25, x1: -X0 - 0.25, z0: Z0 + 0.25, z1: -Z0 - 0.2 };
    this.D = D; this.L = W;
    this.door = new THREE.Vector3(W / 2 - 0.5, 0, (DOOR.z0 + DOOR.z1) / 2);
    this.editing = false; this.sel = null; this.drag = null;
    this.ray = new THREE.Raycaster();
    this.foot = {};
    // edit overlay: grid lines and the selection marker
    const pts = [];
    for (let i = 0; i <= GW; i++) pts.push(X0 + i * CELL, 0.013, Z0, X0 + i * CELL, 0.013, -Z0);
    for (let j = 0; j <= GD; j++) pts.push(X0, 0.013, Z0 + j * CELL, -X0, 0.013, Z0 + j * CELL);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.grid = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.45, depthWrite: false }));
    this.grid.visible = false; this.root.add(this.grid);
    this.marker = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#FFD447', transparent: true, opacity: 0.5, depthWrite: false }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.position.y = 0.016; this.marker.visible = false; this.root.add(this.marker);
    this.key = ''; this.shellKey = '';
  }

  get data() {
    const d = this.game.state.d;
    d.houses ||= [starterHouse(0), starterHouse(1)];
    return d.houses[this.idx] ||= starterHouse(this.idx);
  }
  get canEdit() { const n = this.game.net; return !n.on || n.me === this.idx; }
  get ownerName() { return this.idx ? this.game.state.d.p2.name : 'Kiri'; }

  async load() {
    if (this.loaded) return;
    await ensureModels(FURNITURE.map((f) => 'furn/' + f.id));
    this.loaded = true; this.game.ui?.houseSel?.();
  }
  // rebuild what changed: the walls and floor, the furniture
  refresh(force = false) {
    if (!this.loaded) { this.load().then(() => this.refresh(true)); }
    const h = this.data, sk = h.wall + '|' + h.floor;
    if (sk !== this.shellKey || force) { this.shellKey = sk; this.buildShell(h); }
    const k = JSON.stringify(h.items);
    if ((k !== this.key || force) && this.loaded) { this.key = k; this.buildItems(); }
  }

  buildShell(h) {
    const R = this.shell; R.clear(); this.hot = [];
    const wc = wallById(h.wall), fc = floorById(h.floor), wt = wallTex(wc);
    const wall = new THREE.MeshStandardMaterial({ color: wt ? '#ffffff' : wc.color, map: wt, roughness: 0.85 });
    const trim = mat(this.idx ? '#3A7CA5' : '#E8455B', { roughness: 0.55 }), base = mat('#B98552', { roughness: 0.8 }), white = mat('#FFF9F0', { roughness: 0.6 });
    // floor slab on a wooden base
    const fm = new THREE.MeshStandardMaterial({ map: floorTex(fc), roughness: 0.8 });
    R.add(M(new THREE.BoxGeometry(W, 0.08, D), [base, base, fm, base, base, base], 0, -0.04, 0));
    R.add(M(rb(W + 0.3, 0.3, D + 0.3, 0.06), base, 0, -0.22, 0));
    // back wall with a window
    const winW = 1.5, winB = 0.85, winT = 1.75, wx = -0.6, bz = Z0 - TH / 2;
    const seg = (w, hh, x, y) => R.add(M(new THREE.BoxGeometry(w, hh, TH), wall, x, y, bz));
    seg(W, winB, 0, winB / 2); seg(W, H - winT, 0, (H + winT) / 2);
    const lw = wx - winW / 2 - X0, rw = -X0 - (wx + winW / 2);
    seg(lw, winT - winB, X0 + lw / 2, (winB + winT) / 2); seg(rw, winT - winB, -X0 - rw / 2, (winB + winT) / 2);
    const view = new THREE.Mesh(new THREE.PlaneGeometry(winW, winT - winB), new THREE.MeshBasicMaterial({ color: '#BFE4F5' })); view.position.set(wx, (winB + winT) / 2, bz - 0.05); R.add(view);
    for (const y of [winB, winT]) R.add(M(rb(winW + 0.12, 0.07, TH + 0.08, 0.02), white, wx, y, bz));
    for (const x of [-1, 0, 1]) R.add(M(new THREE.BoxGeometry(0.05, winT - winB, 0.05), white, wx + x * winW / 2, (winB + winT) / 2, bz + 0.02));
    R.add(M(new THREE.BoxGeometry(W + TH * 2, 0.1, TH + 0.04), trim, 0, H + 0.05, bz));
    // side walls cut on a slope (dollhouse); the right one has the front door
    const LOW = 0.7;
    const mk = (door) => {
      const pts = door ? [[-D / 2, 0], [DOOR.z0, 0], [DOOR.z0, DOOR.h], [DOOR.z1, DOOR.h], [DOOR.z1, 0], [D / 2, 0], [D / 2, LOW], [-D * 0.12, H], [-D / 2, H]]
        : [[-D / 2, 0], [D / 2, 0], [D / 2, LOW], [-D * 0.12, H], [-D / 2, H]];
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v))), { depth: TH, bevelEnabled: false }); g.translate(0, 0, -TH / 2); return g;
    };
    for (const s of [-1, 1]) { const w = M(mk(s > 0), [wall, trim], s * (W / 2 + TH / 2), 0, 0); w.rotation.y = -Math.PI / 2; R.add(w); }
    R.add(M(new THREE.BoxGeometry(W + TH * 2, 0.08, 0.08), trim, 0, 0.04, D / 2)); // low front lip
    // the door, a little ajar, with a doormat
    const door = new THREE.Group(); door.position.set(W / 2 + TH / 2, 0, DOOR.z0); R.add(door);
    const leaf = M(rb(0.05, DOOR.h - 0.05, DOOR.z1 - DOOR.z0, 0.02), mat(this.idx ? '#5E8FB8' : '#C96F53', { roughness: 0.6 }), 0, (DOOR.h - 0.05) / 2, (DOOR.z1 - DOOR.z0) / 2);
    const pivot = new THREE.Group(); pivot.rotation.y = 0.35; pivot.add(leaf); door.add(pivot);
    leaf.add(M(new THREE.SphereGeometry(0.035, 10, 8), mat('#F2C14E', { metalness: 0.6, roughness: 0.3 }), -0.05, 0, 0.28));
    const dm = M(new THREE.BoxGeometry(0.42, 0.012, 0.7), mat('#B5523B', { roughness: 0.9 }), -0.32, 0.006, (DOOR.z1 - DOOR.z0) / 2); door.add(dm);
    this.addHot('exit', door, this.door.clone(), 'Salir');
    // a name plate above the window
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.34), new THREE.MeshStandardMaterial({ map: signTex('Casa de ' + this.ownerName, this.idx ? '#2B4C7E' : '#E8455B', '#FFF9F0', '#FFD98A'), roughness: 0.6 }));
    plate.position.set(1.15, 1.9, Z0 + 0.01); R.add(plate);
    this.root.updateMatrixWorld(true);
  }
  addHot(id, obj, at, label) {
    obj.traverse((o) => { o.userData.hot = id; });
    this.hot.push({ id, obj, at, label });
  }

  // ---------------- furniture ----------------
  // how many cells a piece covers (measured once from its model), turned by r quarter-turns
  footprint(fid, r = 0) {
    let f = this.foot[fid];
    if (!f) {
      const def = furnById(fid), o = model('furn/' + fid, null, K * (def?.s || 1));
      const b = new THREE.Box3().setFromObject(o), sz = b.getSize(new THREE.Vector3());
      f = this.foot[fid] = [Math.max(1, Math.min(GW, Math.round(sz.x / CELL + 0.2))), Math.max(1, Math.min(GD, Math.round(sz.z / CELL + 0.2)))];
    }
    return r % 2 ? [f[1], f[0]] : f;
  }
  centre(it) { const [fw, fd] = this.footprint(it.f, it.r); return new THREE.Vector3(X0 + (it.x + fw / 2) * CELL, 0, Z0 + (it.z + fd / 2) * CELL); }
  fits(it, ignore = -1) {
    const [fw, fd] = this.footprint(it.f, it.r);
    if (it.x < 0 || it.z < 0 || it.x + fw > GW || it.z + fd > GD) return false;
    const rug = !!furnById(it.f)?.rug;
    return this.data.items.every((o, i) => {
      if (i === ignore || !!furnById(o.f)?.rug !== rug) return true;
      const [ow, od] = this.footprint(o.f, o.r);
      return it.x + fw <= o.x || o.x + ow <= it.x || it.z + fd <= o.z || o.z + od <= it.z;
    });
  }
  buildItems() {
    this.items.clear(); this.obst = [];
    this.data.items.forEach((it, i) => {
      const def = furnById(it.f); if (!def) return;
      const o = model('furn/' + it.f, null, K * (def.s || 1));
      o.position.copy(this.centre(it)); if (def.rug) o.position.y = 0.004;
      o.rotation.y = -it.r * Math.PI / 2;
      o.traverse((m) => { m.userData.item = i; }); o.userData.baseY = o.position.y;
      this.items.add(o); it.obj = undefined;
      if (!def.rug) { const [fw, fd] = this.footprint(it.f, it.r); const c = o.position; this.obst.push({ x0: c.x - fw * CELL / 2, x1: c.x + fw * CELL / 2, z0: c.z - fd * CELL / 2, z1: c.z + fd * CELL / 2 }); }
    });
    this.updateMarker();
  }
  objOf(i) { return this.items.children.find((o) => o.userData.item === i); }

  // ---------------- decorating ----------------
  startEdit() { this.editing = true; this.grid.visible = true; this.sel = null; this.updateMarker(); }
  stopEdit() { this.editing = false; this.grid.visible = false; this.sel = null; this.drag = null; this.updateMarker(); }
  pick(x, y) {
    const ndc = new THREE.Vector2((x / this.w) * 2 - 1, -(y / this.h) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const hit = this.ray.intersectObject(this.items, true).filter((h) => h.object.userData.item != null);
    // a piece standing on a rug wins over the rug
    const solid = hit.find((h) => !furnById(this.data.items[h.object.userData.item]?.f)?.rug) || hit[0];
    const p = new THREE.Vector3(); this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p);
    const cell = { cx: Math.floor((p.x - X0) / CELL), cz: Math.floor((p.z - Z0) / CELL) };
    return { item: solid ? solid.object.userData.item : null, ...cell, inside: cell.cx >= 0 && cell.cz >= 0 && cell.cx < GW && cell.cz < GD };
  }
  // a tap while decorating: pick a piece, or send the picked one to that spot
  editTap(x, y) {
    const p = this.pick(x, y);
    if (p.item != null && p.item !== this.sel) { this.select(p.item); return; }
    if (this.sel != null && p.inside && p.item == null) { this.moveTo(this.sel, p.cx, p.cz); return; }
    if (p.item == null) this.select(null);
  }
  // press on the picked piece and drag it around
  editDragStart(x, y) {
    const p = this.pick(x, y);
    if (p.item == null) return false;
    if (p.item !== this.sel) this.select(p.item);
    const it = this.data.items[this.sel];
    this.drag = { ox: p.cx - it.x, oz: p.cz - it.z, x: it.x, z: it.z };
    return true;
  }
  editDrag(x, y) {
    const dr = this.drag; if (!dr || this.sel == null) return;
    const p = this.pick(x, y), it = this.data.items[this.sel], [fw, fd] = this.footprint(it.f, it.r);
    const nx = THREE.MathUtils.clamp(p.cx - dr.ox, 0, GW - fw), nz = THREE.MathUtils.clamp(p.cz - dr.oz, 0, GD - fd);
    if (nx === dr.x && nz === dr.z) return;
    dr.x = nx; dr.z = nz;
    const o = this.objOf(this.sel); if (o) { const c = this.centre({ ...it, x: nx, z: nz }); o.position.x = c.x; o.position.z = c.z; }
    this.game.audio.play('slide');
    this.updateMarker();
  }
  editDragEnd() {
    const dr = this.drag; this.drag = null; if (!dr || this.sel == null) return;
    const it = this.data.items[this.sel];
    if (this.fits({ ...it, x: dr.x, z: dr.z }, this.sel)) { it.x = dr.x; it.z = dr.z; this.commit('place'); }
    else { this.game.audio.play('error'); this.key = ''; this.refresh(); this.game.ui?.toast('Ahí no cabe'); }
  }
  select(i) {
    this.sel = i; this.updateMarker();
    if (i != null) { const o = this.objOf(i); if (o) { this.bounce = 0.25; this.bounceObj = o; } this.game.audio.play('pickup'); }
    this.game.ui?.houseSel?.();
  }
  moveTo(i, cx, cz) {
    const it = this.data.items[i], [fw, fd] = this.footprint(it.f, it.r);
    const nx = THREE.MathUtils.clamp(cx - Math.floor(fw / 2), 0, GW - fw), nz = THREE.MathUtils.clamp(cz - Math.floor(fd / 2), 0, GD - fd);
    if (!this.fits({ ...it, x: nx, z: nz }, i)) { this.game.audio.play('error'); this.game.ui?.toast('Ahí no cabe'); return; }
    it.x = nx; it.z = nz; this.commit('place');
  }
  rotateSel() {
    if (this.sel == null) return;
    const it = this.data.items[this.sel], r = (it.r + 1) % 4, [fw, fd] = this.footprint(it.f, r);
    // turning keeps the piece's centre where it was, nudged back inside the room
    const c = this.footprint(it.f, it.r), cx = it.x + c[0] / 2, cz = it.z + c[1] / 2;
    const cand = { ...it, r, x: THREE.MathUtils.clamp(Math.round(cx - fw / 2), 0, GW - fw), z: THREE.MathUtils.clamp(Math.round(cz - fd / 2), 0, GD - fd) };
    if (!this.fits(cand, this.sel)) { this.game.audio.play('error'); this.game.ui?.toast('No hay sitio para girarlo'); return; }
    Object.assign(it, cand); this.commit('rotate');
  }
  storeSel() {
    if (this.sel == null) return;
    const h = this.data, [it] = h.items.splice(this.sel, 1);
    h.box.push(it.f); this.sel = null; this.commit('store');
  }
  // put a piece in the room: the first free spot, starting from the middle
  place(fid) {
    const h = this.data, order = [];
    for (let z = 0; z < GD; z++) for (let x = 0; x < GW; x++) order.push([x, z, Math.hypot(x - GW / 2 + 1, z - GD / 2 + 1)]);
    order.sort((a, b) => a[2] - b[2]);
    for (const r of [0, 1]) for (const [x, z] of order) {
      const it = { f: fid, x, z, r };
      if (this.fits(it)) { h.items.push(it); this.sel = h.items.length - 1; this.commit('place'); return true; }
    }
    return false;
  }
  commit(sound) {
    this.data.t = Date.now();
    this.key = ''; this.refresh();
    this.game.audio.play(sound === 'store' ? 'store' : sound === 'rotate' ? 'rotate' : 'place'); this.game.vibrate(12);
    if (this.sel != null) { const o = this.objOf(this.sel); if (o) { this.bounce = 0.3; this.bounceObj = o; } }
    this.game.state.save(); this.game.ui?.houseSel?.();
  }
  updateMarker() {
    const m = this.marker;
    if (!this.editing || this.sel == null || !this.data.items[this.sel]) { m.visible = false; return; }
    const it = this.data.items[this.sel], x = this.drag ? this.drag.x : it.x, z = this.drag ? this.drag.z : it.z, [fw, fd] = this.footprint(it.f, it.r);
    const c = this.centre({ ...it, x, z });
    m.visible = true; m.position.set(c.x, 0.016, c.z); m.scale.set(fw * CELL, fd * CELL, 1);
    m.material.color.set(this.fits({ ...it, x, z }, this.sel) ? '#FFD447' : '#FF5A4E');
  }

  // ---------------- walking, camera ----------------
  collide(p) {
    const b = this.bounds;
    p.x = Math.min(b.x1, Math.max(b.x0, p.x)); p.z = Math.min(b.z1, Math.max(b.z0, p.z));
    const R = 0.2;
    for (const o of this.obst) {
      if (p.x < o.x0 - R || p.x > o.x1 + R || p.z < o.z0 - R || p.z > o.z1 + R) continue;
      const dl = p.x - (o.x0 - R), dr = o.x1 + R - p.x, dn = p.z - (o.z0 - R), df = o.z1 + R - p.z, mn = Math.min(dl, dr, dn, df);
      if (mn === dl) p.x = o.x0 - R; else if (mn === dr) p.x = o.x1 + R; else if (mn === dn) p.z = o.z0 - R; else p.z = o.z1 + R;
    }
    p.x = Math.min(b.x1, Math.max(b.x0, p.x)); p.z = Math.min(b.z1, Math.max(b.z0, p.z));
  }
  layout(w, h) { this.w = w; this.h = h; this.camera.aspect = w / h; this.camera.fov = w < h ? 46 : 36; this.camera.updateProjectionMatrix(); }
  updateCamera(kx, dt, snap, cover = 0) {
    const cam = this.camera, tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const land = cam.aspect > 1, visW = land ? 1 - cover : 1, visH = land ? 1 : 1 - cover;
    const dist = Math.max(5.2, ((W + 0.9) / 2) / (tanV * cam.aspect * visW), (land ? 2.1 : 1.8) / (tanV * visH));
    const dir = new THREE.Vector3(0.12, this.editing ? 0.95 : 0.66, 0.72).normalize();
    const tgt = new THREE.Vector3(0, this.editing ? 0.2 : 0.55, 0.2);
    const pos = tgt.clone().addScaledVector(dir, dist);
    this.camPos = snap || !this.camPos ? pos : this.camPos.lerp(pos, Math.min(1, dt * 4));
    this.camTgt = snap || !this.camTgt ? tgt : this.camTgt.lerp(tgt, Math.min(1, dt * 4));
    cam.position.copy(this.camPos); cam.lookAt(this.camTgt);
    coverOffset(cam, this.w, this.h, cover);
  }
  update(dt, t) {
    if (this.marker.visible) this.marker.material.opacity = 0.35 + Math.sin(t * 5) * 0.15;
    if (this.bounce > 0 && this.bounceObj) { this.bounce = Math.max(0, this.bounce - dt); const k = this.bounce / 0.3; this.bounceObj.position.y = this.bounceObj.userData.baseY + Math.sin(k * Math.PI) * 0.12; }
  }
}
