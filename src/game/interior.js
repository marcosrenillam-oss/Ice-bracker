// Inside the truck: a cut-away kitchen seen like a dollhouse. Its size follows the truck tier, the
// furniture follows the upgrades (fridge, radio, knives, lanterns, sign) and the decor bought in the
// Camión panel. Kiri walks around it; the fridge, bookcase, mirror and door are hotspots.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COSMETICS, TRUCK_TIERS } from './data.js';
import { model } from './assets.js';
import { mat, dish } from './food.js';
import { woodTex, groundTex, canvasTex, signTex, neonTex } from './tex.js';
import { tree } from './world.js';

const M = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };
const rb = (w, h, d, r = 0.03, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);
const find = (cat, id) => COSMETICS[cat].find((c) => c.id === id) || COSMETICS[cat][0];
const K = 1.2; // furniture scale: Kenney furniture next to a cube pet

const tatamiTex = () => canvasTex('tatami', 256, 256, (g, w, h) => {
  g.fillStyle = '#CFC784'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) { g.fillStyle = y % 8 ? 'rgba(120,110,40,.12)' : 'rgba(255,255,220,.12)'; g.fillRect(0, y, w, 2); }
  g.fillStyle = '#2E4A3A'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10); g.fillRect(0, 0, 10, h / 2); g.fillRect(w - 10, h / 2, 10, h / 2);
}, { repeat: true });
const tilesTex = () => canvasTex('itiles', 256, 256, (g, w, h) => {
  g.fillStyle = '#C9D6DA'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#EEF4F5' : '#DDE7EA'; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
}, { repeat: true });
const viewTex = () => canvasTex('winview', 512, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8CCBF0'); gr.addColorStop(0.6, '#CFEAF6'); gr.addColorStop(1, '#F6E9C9'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#9DD07A'; g.fillRect(0, h * 0.72, w, h);
  for (let i = 0; i < 7; i++) { const x = 30 + i * 75, r = 34 + (i % 3) * 8; g.fillStyle = i % 2 ? '#FFB7CB' : '#8CC461'; g.beginPath(); g.arc(x, h * 0.66, r, 0, 7); g.fill(); g.fillStyle = '#8A5A3C'; g.fillRect(x - 4, h * 0.66, 8, 40); }
  g.fillStyle = '#E9D9BC'; g.fillRect(0, h * 0.86, w, h);
});
const posterTex = () => canvasTex('poster', 256, 340, (g, w, h) => {
  g.fillStyle = '#F6EBD8'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#E8455B'; g.beginPath(); g.arc(w * 0.68, h * 0.28, 40, 0, 7); g.fill();
  g.strokeStyle = '#2B4C7E'; g.lineWidth = 12; g.lineCap = 'round';
  for (let r = 0; r < 4; r++) { g.beginPath(); for (let x = 10; x < w - 10; x += 6) { const y = h * 0.52 + r * 30 + Math.sin(x / 22 + r) * 12; x === 10 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = '#2B4C7E'; g.font = '800 34px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.fillText('KAIGAN', w / 2, h - 28);
});

export class Interior {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#BFE4F5');
    this.scene.fog = new THREE.Fog('#BFE4F5', 30, 70);
    this.camera = new THREE.PerspectiveCamera(36, 0.5, 0.1, 100);
    this.hemi = new THREE.HemisphereLight('#FFF4E0', '#8A6A5A', 1.0); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#FFF1DC', 1.7); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.02;
    this.sun.position.set(-3, 8, 6); this.scene.add(this.sun); this.scene.add(this.sun.target);
    const sc = this.sun.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 1; sc.far = 30;
    this.lamp = new THREE.PointLight('#FFD9A0', 3.5, 6, 1.6); this.scene.add(this.lamp);
    // the street under the truck
    const gt = groundTex('tiles').clone(); gt.needsUpdate = true; gt.repeat.set(10, 10);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.62; ground.receiveShadow = true; this.scene.add(ground);
    for (const [x, z, k] of [[-5.5, -4, 'sakura'], [5.8, -4.5, 'green'], [-8, 1, 'green'], [8.5, 0.5, 'sakura'], [0, -7, 'green']]) { const t = tree(k); t.position.set(x, -0.62, z); this.scene.add(t); }
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.hot = []; this.obst = [];
    this.lanterns = [];
    this.key = '';
  }

  // Rebuild only when something visible changed.
  // `over` previews decor that isn't bought yet.
  refresh(over = {}) {
    const st = this.game.state, d = st.d, eq = { ...d.equip, ...over };
    const key = JSON.stringify([d.tier, eq.paint, eq.trim, eq.wall, eq.floor, eq.decor, d.upgrades, st.knows('miso')]);
    if (key === this.key) return; this.key = key;
    this.build(eq);
  }

  build(eq) {
    const st = this.game.state, d = { ...st.d, equip: eq }, T = TRUCK_TIERS[d.tier || 0];
    this.root.clear(); this.hot = []; this.obst = []; this.lanterns = [];
    const L = +(T.boxL * 1.6).toFixed(2), D = +(T.W * 1.5).toFixed(2), H = 2.25, th = 0.14;
    Object.assign(this, { L, D, H });
    const paint = new THREE.MeshStandardMaterial({ color: find('paint', d.equip.paint).color, roughness: 0.45 });
    const trim = mat(find('trim', d.equip.trim).color, { roughness: 0.5 });
    const wallC = find('wall', d.equip.wall), floorC = find('floor', d.equip.floor);
    const wall = wallC.wood ? new THREE.MeshStandardMaterial({ map: (() => { const t = woodTex(wallC.color, 'iwall').clone(); t.needsUpdate = true; t.repeat.set(2, 1); return t; })(), roughness: 0.7 }) : mat(wallC.color, { roughness: 0.85 });
    const R = this.root;

    // floor slab with the truck's paint on its edge, wheels and the cab poking out on the right
    const ft = floorC.tatami ? tatamiTex() : floorC.tiles ? tilesTex() : woodTex(floorC.color, 'floor' + floorC.id);
    const fm = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.75 }); fm.map.wrapS = fm.map.wrapT = THREE.RepeatWrapping;
    const floor = M(new THREE.BoxGeometry(L, 0.06, D), [paint, paint, fm, paint, paint, paint], 0, -0.03, 0); R.add(floor);
    R.add(M(rb(L + 0.3, 0.42, D + 0.24, 0.12), paint, 0, -0.27, 0));
    R.add(M(rb(L + 0.34, 0.1, D + 0.28, 0.05), trim, 0, -0.06, 0));
    const tireM = mat('#2A2C30', { roughness: 0.9 }), rimM = mat('#F4F1E8', { roughness: 0.3 });
    for (const x of T.axles === 3 ? [-L * 0.3 - 0.5, -L * 0.3 + 0.5] : [-L * 0.3]) for (const s of [-1, 1]) {
      const w = M(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 20), tireM, x, -0.42, s * (D / 2 + 0.02)); w.rotation.x = Math.PI / 2; R.add(w);
      const r = M(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 16), rimM, x, -0.42, s * (D / 2 + 0.03)); r.rotation.x = Math.PI / 2; R.add(r);
    }
    const cab = new THREE.Group(); cab.position.set(L / 2 + 0.95, 0, 0); R.add(cab);
    cab.add(M(rb(1.8, 1.7, D * 0.92, 0.35, 4), paint, 0, 0.55, 0));
    cab.add(M(rb(0.9, 0.7, D * 0.94, 0.12), new THREE.MeshStandardMaterial({ color: '#BFE3F2', roughness: 0.05, transparent: true, opacity: 0.8 }), 0.25, 1.0, 0));
    for (const s of [-1, 1]) { const w = M(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 20), tireM, 0.2, -0.42, s * (D / 2 - 0.1)); w.rotation.x = Math.PI / 2; R.add(w); w.position.x += L / 2 + 0.95; }

    // walls: back (with the serving window), left, right (with the door). The front is cut away.
    const winW = L * 0.56, winB = 0.66, winT = 1.62, bz = -D / 2;
    const seg = (w, h, x, y) => R.add(M(new THREE.BoxGeometry(w, h, th), wall, x, y, bz));
    seg(L, winB, 0, winB / 2); seg(L, H - winT, 0, (H + winT) / 2);
    seg((L - winW) / 2, winT - winB, -(L + winW) / 4, (winB + winT) / 2); seg((L - winW) / 2, winT - winB, (L + winW) / 4, (winB + winT) / 2);
    R.add(M(new THREE.BoxGeometry(L + th, 0.1, th + 0.06), paint, 0, H, bz)); // the shell shows on the cut edges
    const view = new THREE.Mesh(new THREE.PlaneGeometry(winW, winT - winB), new THREE.MeshBasicMaterial({ map: viewTex() })); view.position.set(0, (winB + winT) / 2, bz - 0.1); R.add(view);
    for (const y of [winB, winT]) R.add(M(rb(winW + 0.1, 0.06, th + 0.08, 0.02), trim, 0, y, bz));
    // awning stripes outside the window
    const aw = new THREE.Mesh(new THREE.PlaneGeometry(winW + 0.3, 0.3), new THREE.MeshStandardMaterial({ map: this.game.truck.awnMat.map, side: THREE.DoubleSide })); aw.position.set(0, winT - 0.12, bz - 0.12); R.add(aw);
    // side walls are cut on a slope like a dollhouse, so the camera sees over them; the cut edge shows the paint
    const LOW = 0.9, sh = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(D / 2, LOW), new THREE.Vector2(-D * 0.1, H), new THREE.Vector2(-D / 2, H)]);
    const sideG = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false }); sideG.translate(0, 0, -th / 2);
    for (const s of [-1, 1]) {
      const w = M(sideG, [wall, paint], s * (L / 2), 0, 0); w.rotation.y = -Math.PI / 2; R.add(w);
      R.add(M(new THREE.BoxGeometry(th + 0.06, LOW, 0.1), paint, s * (L / 2), LOW / 2, D / 2));
    }
    R.add(M(new THREE.BoxGeometry(L, 0.1, 0.1), paint, 0, 0.05, D / 2)); // low front lip
    // the door on the right wall
    const door = new THREE.Group(); door.position.set(L / 2 - th / 2 - 0.02, 0, D * 0.12); R.add(door);
    door.add(M(rb(0.06, 1.55, 0.78, 0.03), paint, 0, 0.78, 0));
    { const porthole = M(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 18), new THREE.MeshStandardMaterial({ color: '#BFE3F2', roughness: 0.05 }), -0.01, 1.2, 0); porthole.rotation.z = Math.PI / 2; door.add(porthole); }
    door.add(M(new THREE.SphereGeometry(0.04, 10, 8), mat('#F2C14E', { metalness: 0.6, roughness: 0.3 }), -0.05, 0.78, -0.28));
    const mat2 = M(new THREE.BoxGeometry(0.5, 0.012, 0.8), mat('#B5523B'), -0.35, 0.007, 0); door.add(mat2);
    this.addHot('exit', door, new THREE.Vector3(L / 2 - 0.55, 0, D * 0.12), 'Salir');

    // counter run along the back wall: fridge on the left, then cabinets with sink and stove
    const up = d.upgrades;
    const fridgeKey = ['furn/kitchenFridgeSmall', 'furn/kitchenFridge', 'furn/kitchenFridgeLarge'][up.fridge || 0];
    const fridge = model(fridgeKey, null, K); const fw = (up.fridge === 2 ? 0.52 : 0.43) * K;
    fridge.position.set(-L / 2 + th / 2 + fw / 2 + 0.03, 0, bz + th / 2 + 0.2 * K); R.add(fridge);
    this.addHot('market', fridge, new THREE.Vector3(fridge.position.x + 0.2, 0, bz + 1.0), 'Nevera');
    this.obst.push({ x: fridge.position.x, z: fridge.position.z, r: 0.42 });
    const unitW = 0.43 * K, x0 = fridge.position.x + fw / 2 + 0.02, units = Math.floor((L / 2 - th / 2 - 0.05 - x0) / unitW);
    const mid = Math.floor(units / 2);
    for (let i = 0; i < units; i++) {
      const kind = i === mid - 1 ? 'kitchenSink' : i === mid + 1 && st.knows('miso') ? 'kitchenStove' : i % 2 ? 'kitchenCabinetDrawer' : 'kitchenCabinet';
      const u = model('furn/' + kind, null, K); u.position.set(x0 + unitW * (i + 0.5), 0, bz + th / 2 + 0.225 * K); R.add(u);
    }
    const cTop = 0.45 * K, cz = bz + th / 2 + 0.24 * K, cxs = (i) => x0 + unitW * (i + 0.5);
    this.counter = { x0, x1: x0 + units * unitW, y: cTop, z: cz };
    this.obst.push({ line: true, x0: x0 - 0.1, x1: x0 + units * unitW + 0.1, z: bz + 0.62 });
    // things on the counter
    const put = (key, x, rot = 0, s = 1, colors = null) => { const o = model(key, colors, s); o.position.set(x, cTop, cz); o.rotation.y = rot; R.add(o); return o; };
    put('food/cutting-board-japanese', cxs(mid), Math.PI / 2, 1.0);
    const sush = put('food/sushi-salmon', cxs(mid) - 0.08, 0.3, 0.9); sush.position.y += 0.05;
    put('food/steamer', cxs(Math.max(0, mid - 2)), 0, 0.5);
    if (units > 4) put('food/cup-tea', cxs(units - 1) - 0.12, 0.4, 0.7);
    if (up.knife >= 1) put('food/knife-block', cxs(Math.max(0, mid - 2)) + 0.22, 0, 0.45);
    if (up.knife >= 2) { const k = put('food/cooking-knife-chopping', cxs(mid) + 0.18, 0.3, 0.6); k.position.y += 0.05; }
    if (up.speaker >= 1) put('furn/radio', cxs(units - 1), -0.3, K * 0.8);
    if (up.speaker >= 2) for (const s of [-1, 1]) { const sp = model('furn/speakerSmall', null, K); sp.position.set(s * (L / 2 - 0.35), 0, -D / 2 + 0.35); if (s < 0) sp.position.x += 0.6; R.add(sp); }
    put('food/soy', cxs(mid) + 0.32, 0, 0.8);
    // plates waiting on the window ledge, one per pass slot
    const nPlates = [2, 3, 4][up.tray || 0];
    for (let i = 0; i < nPlates; i++) { const p = dish(['nigiri_salmon', 'maki_cucumber', 'onigiri', 'tea'][i]); p.scale.setScalar(0.85); p.position.set(-winW / 2 + winW * (i + 0.5) / nPlates, winB + 0.02, bz + 0.02); R.add(p); }
    R.add(M(rb(winW, 0.05, 0.32, 0.02), mat('#B98552'), 0, winB - 0.01, bz + 0.1));
    // upper cabinets beside the window and a hood over the stove
    for (const s of [-1, 1]) {
      const room = (L - winW) / 2 - 0.25; const n = Math.floor(room / (0.43 * K));
      for (let i = 0; i < n; i++) { const u = model('furn/kitchenCabinetUpper', null, K); u.position.set(s * (winW / 2 + 0.1 + (i + 0.5) * 0.43 * K), 1.3, bz + th / 2 + 0.11 * K); R.add(u); }
    }
    // left wall: the recipe bookcase
    const bc = model('furn/bookcaseOpenLow', null, K * 1.3); bc.rotation.y = Math.PI / 2; bc.position.set(-L / 2 + th / 2 + 0.17, 0, D * 0.14); R.add(bc);
    for (let i = 0; i < 3; i++) { const b = model('furn/books', null, K * 1.2); b.rotation.y = Math.PI / 2; b.position.set(-L / 2 + th / 2 + 0.18, [0.06, 0.3, 0.52][i] * 1.3 * K, D * 0.14 + (i - 1) * 0.14); R.add(b); }
    this.addHot('book', bc, new THREE.Vector3(-L / 2 + 0.85, 0, D * 0.14), 'Recetario');
    this.obst.push({ x: bc.position.x, z: bc.position.z, r: 0.4 });
    // right wall: a round mirror next to the door
    const mirror = new THREE.Group(); mirror.position.set(L / 2 - th / 2 - 0.01, 1.25, -D * 0.25); R.add(mirror);
    const fr = M(new THREE.TorusGeometry(0.26, 0.05, 10, 28), mat('#B98552'), 0, 0, 0); fr.rotation.y = Math.PI / 2; fr.scale.set(1, 1.3, 1); mirror.add(fr);
    const gl = M(new THREE.CircleGeometry(0.26, 28), new THREE.MeshStandardMaterial({ color: '#DDEFF7', metalness: 0.6, roughness: 0.08 }), -0.01, 0, 0); gl.rotation.y = -Math.PI / 2; gl.scale.set(1, 1.3, 1); mirror.add(gl);
    this.addHot('kiri', mirror, new THREE.Vector3(L / 2 - 0.6, 0, -D * 0.25 + 0.3), 'Espejo');
    // lights, plus paper lanterns with the lantern upgrade
    // (no beams or hanging lamps: seen from above they cut across the room) — wall lamps by the window instead
    for (const s of [-1, 1]) { const lm = model('furn/lampWall', null, K); lm.position.set(s * (winW / 2 + 0.12), 1.85, bz + th / 2); R.add(lm); }
    this.lamp.position.set(0, H - 0.5, 0.2);
    const nLan = [0, 2, 4][up.lantern || 0];
    for (let i = 0; i < nLan; i++) {
      const lm = new THREE.MeshStandardMaterial({ color: i % 2 ? '#FFF9F0' : '#E8455B', emissive: i % 2 ? '#FFE0A0' : '#FF6A3D', emissiveIntensity: 0.6, roughness: 0.6 });
      const g = new THREE.Group(); g.position.set(-L / 2 + L * (i + 0.5) / nLan, H - 0.45, D * 0.3); R.add(g);
      const b = M(new THREE.SphereGeometry(0.13, 14, 10), lm); b.scale.y = 1.25; g.add(b);
      g.add(M(new THREE.CylinderGeometry(0.006, 0.006, 0.4), mat('#2C3236'), 0, 0.3, 0));
      this.lanterns.push(g);
    }
    // the shop sign upgrade shows up as a little neon on the left wall
    if (up.sign >= 1) {
      const n = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28), new THREE.MeshBasicMaterial({ map: neonTex(up.sign >= 2 ? 'ABIERTO' : 'SUSHI', '#FF8FD8'), transparent: true }));
      n.position.set(-L / 2 + th / 2 + 0.01, 1.62, D * 0.1); n.rotation.y = Math.PI / 2; R.add(n);
    }

    // decor bought in the Camión panel
    const dec = d.equip.decor;
    const has = (k) => dec === k || dec === 'cozy';
    if (has('plants')) {
      put('furn/plantSmall2', x0 + 0.12, 0, K * 1.2);
      const pp = model('furn/pottedPlant', null, K * 1.3); pp.position.set(L / 2 - 0.35, 0, D / 2 - 0.4); R.add(pp);
      const p3 = model('furn/plantSmall1', null, K * 1.2); p3.position.set(-L / 2 + th / 2 + 0.18, 0.75 * K * 1.3, D * 0.14 + 0.32); R.add(p3);
    }
    if (has('rug')) { const rug = model('furn/rugRound', null, K * 1.5); rug.position.set(0, 0.005, D * 0.12); R.add(rug); }
    if (has('poster')) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.66), new THREE.MeshStandardMaterial({ map: posterTex(), roughness: 0.8 })); p.position.set(-L / 2 + th / 2 + 0.01, 1.45, -D * 0.22); p.rotation.y = Math.PI / 2; R.add(p); }
    if (has('cat')) {
      const c = new THREE.Group(); c.position.set(x0 + unitW * 0.5 + 0.05, cTop, cz); R.add(c);
      const w = mat('#FFFFFF', { roughness: 0.4 });
      c.add(M(new THREE.SphereGeometry(0.09, 14, 10), w, 0, 0.09, 0)); c.add(M(new THREE.SphereGeometry(0.08, 14, 10), w, 0, 0.21, 0.01));
      for (const s of [-1, 1]) { const e = M(new THREE.ConeGeometry(0.03, 0.06, 4), w, s * 0.05, 0.29, 0.01); c.add(e); }
      { const collar = M(new THREE.TorusGeometry(0.06, 0.012, 6, 14), mat('#E8455B'), 0, 0.15, 0.01); collar.rotation.x = Math.PI / 2; c.add(collar); }
      this.catPaw = M(new THREE.CapsuleGeometry(0.02, 0.06, 4, 6), w, 0.08, 0.22, 0.02); c.add(this.catPaw);
    } else this.catPaw = null;
    if (dec === 'cozy') {
      for (const s of [-1, 1]) { const st2 = model('furn/stoolBar', null, K); st2.position.set(s * 0.5, 0, -D / 2 + 0.95); R.add(st2); }
      const tv = model('furn/televisionVintage', null, K); tv.position.set(-L / 2 + 0.45, 0, D / 2 - 0.4); tv.rotation.y = 0.9; R.add(tv);
      const lmp = model('furn/lampRoundTable', null, K * 1.3); lmp.position.set(-L / 2 + 0.3, 0.75 * K * 1.3, D * 0.14 - 0.3); R.add(lmp);
    }

    // walkable area: in front of the counter, inside the walls
    this.bounds = { x0: -L / 2 + 0.35, x1: L / 2 - 0.4, z0: bz + 0.72, z1: D / 2 - 0.3 };
    this.sun.target.position.set(0, 0, 0);
  }

  addHot(id, obj, at, label) {
    obj.traverse((o) => { o.userData.hot = id; });
    this.hot.push({ id, obj, at, label, labelPos: new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld) });
  }

  // Keep Kiri out of the furniture and inside the room.
  collide(p) {
    const b = this.bounds; if (!b) return;
    p.x = Math.min(b.x1, Math.max(b.x0, p.x)); p.z = Math.min(b.z1, Math.max(b.z0, p.z));
    for (const o of this.obst) {
      if (o.line) continue;
      const dx = p.x - o.x, dz = p.z - o.z, dd = Math.hypot(dx, dz);
      if (dd < o.r + 0.2 && dd > 1e-4) { const k = (o.r + 0.2) / dd; p.x = o.x + dx * k; p.z = o.z + dz * k; }
    }
  }

  layout(w, h) { this.w = w; this.h = h; this.camera.aspect = w / h; this.camera.fov = w < h ? 46 : 36; this.camera.updateProjectionMatrix(); }

  // The camera frames the room's width and slides along it with Kiri when the room is wider than the screen.
  updateCamera(kx, dt, snap, bottomCover = 0) {
    const cam = this.camera, tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const land = cam.aspect > 1, visW = land && bottomCover > 0 ? 1 - (bottomCover > 0.6 ? 0.6 : 0.5) : 1, visH = land ? 1 : 1 - bottomCover;
    const wv = Math.min(this.L + 1.0, cam.aspect < 1 ? 3.2 : 5.4), dist = Math.max(5.5, (wv / 2) / (tanV * cam.aspect * visW), 1.7 / (tanV * visH));
    const span = Math.max(0, (this.L + 1.0 - wv) / 2);
    const tx = THREE.MathUtils.clamp(kx, -span, span);
    this.camX = snap || this.camX == null ? tx : THREE.MathUtils.lerp(this.camX, tx, Math.min(1, dt * 3));
    const dir = new THREE.Vector3(0, cam.aspect < 1 ? 0.78 : 0.62, 0.7).normalize();
    const tgt = new THREE.Vector3(this.camX, 0.7, 0.15);
    cam.position.copy(tgt).addScaledVector(dir, dist); cam.lookAt(tgt);
    coverOffset(cam, this.w, this.h, bottomCover);
  }

  update(dt, t) {
    this.lanterns.forEach((g, i) => { g.rotation.z = Math.sin(t * 1.8 + i) * 0.08; });
    if (this.catPaw) this.catPaw.rotation.z = Math.sin(t * 3) * 0.6;
  }
}

// A panel covers part of the screen (bottom in portrait, right side in landscape): shift the view so the
// focused thing sits in the visible part. Keep the landscape widths in sync with .panel in style.css.
export function coverOffset(cam, w, h, cover) {
  if (!(cover > 0)) { cam.clearViewOffset(); return; }
  if (w > h) cam.setViewOffset(w, h, w * (cover > 0.6 ? 0.6 : 0.5) * 0.5, 0, w, h);
  else cam.setViewOffset(w, h, 0, h * cover * 0.5, w, h);
}
