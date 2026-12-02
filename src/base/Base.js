// The central mining headquarters: buildings, construction plots, conveyors, lights and decor.
import * as THREE from 'three';
import { BUILDINGS, BUILDING_ORDER, PRODUCERS } from '../data/buildings.js';
import { RESOURCES } from '../data/resources.js';
import { buildModel, buildPlot, lampPost, radioTower, crate, barrel, fence, textSprite, glowSprite, getMats, mergeStatic } from './BuildingModels.js';
import { bus } from '../core/events.js';

export class Base {
  constructor(ctx) {
    this.ctx = ctx; // { scene, state, economy, effects, base, i18n }
    this.c = ctx.base;
    this.group = new THREE.Group();
    this.group.name = 'base';
    ctx.scene.add(this.group);
    this.nodes = {};
    this.conveyors = {};
    this.lightAnchors = [];
    this.time = 0;
    this.building = [];
    this.pool = [];
  }

  world(x, z) { return new THREE.Vector3(this.c.x + x, this.c.y, this.c.z + z); }

  build(lightCount) {
    const s = this.ctx.state;
    for (const id of BUILDING_ORDER) this.placeBuilding(id, s.buildings[id] || 0, false);
    this.decor();
    this.rebuildConveyors();
    this.updateMuseum();
    this.setLightCount(lightCount);
    this.updateStockpile();
  }

  setLightCount(n) {
    for (const l of this.pool) this.ctx.scene.remove(l);
    this.pool = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(0xffa050, 0, 10, 1.6);
      this.ctx.scene.add(l);
      this.pool.push(l);
    }
  }

  faceCenter(x, z) { return Math.atan2(-x, -z); }

  placeBuilding(id, level, animate) {
    const B = BUILDINGS[id];
    const [x, z] = B.pos;
    const rot = this.faceCenter(x, z);
    const old = this.nodes[id];
    if (old) { this.group.remove(old.obj); if (old.sign) this.group.remove(old.sign); }
    const p = this.world(x, z);
    let obj, sign = null;
    if (level > 0) {
      obj = buildModel(id, level);
      if (animate) { obj.scale.set(1, 0.01, 1); this.building.push({ obj, t: 0 }); }
    } else {
      // tycoon: unbuilt buildings are bought from the Shop, so the plot stays empty snow
      obj = new THREE.Group();
    }
    obj.position.copy(p);
    obj.rotation.y = rot;
    this.group.add(obj);
    const front = new THREE.Vector3(Math.sin(rot), 0, Math.cos(rot));
    const ip = p.clone().addScaledVector(front, B.size[1] / 2 + 1.1);
    ip.y += 1;
    this.nodes[id] = { obj, sign, level, pos: p, rot, interact: ip };
    // anchors for the dynamic light pool
    this.lightAnchors = this.lightAnchors.filter((a) => a.id !== id);
    for (const L of obj.userData.lights || []) {
      const wp = L.pos.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, rot).add(p);
      this.lightAnchors.push({ id, pos: wp, color: L.color, intensity: L.intensity, dist: L.dist });
    }
    if (PRODUCERS.includes(id)) this.buildConveyor(id, level > 0);
    this.ctx.onCollidersChanged?.();
    return this.nodes[id];
  }

  buildConveyor(id, active) {
    const old = this.conveyors[id];
    if (old) { this.group.remove(old.group); delete this.conveyors[id]; }
    if (!active) return;
    const B = BUILDINGS[id];
    const n = this.nodes[id];
    const outLocal = n.obj.userData.output || new THREE.Vector3(0, 0.9, 2);
    const a = outLocal.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, n.rot).add(n.pos);
    // the belt runs to wherever this machine's output is routed (storage, sales chute or another machine)
    const target = this.ctx.economy.link(id);
    const tn = this.nodes[target] && this.nodes[target].level ? this.nodes[target] : this.nodes.storage;
    if (!tn || !tn.level) return;
    const tsize = BUILDINGS[tn === this.nodes[target] ? target : 'storage'].size;
    const b = tn.pos.clone().add(a.clone().sub(tn.pos).setY(0).normalize().multiplyScalar(Math.max(tsize[0], tsize[1]) / 2 + 0.4));
    b.y = a.y;
    if (a.distanceTo(b) < 0.5) return;
    const len = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const ang = Math.atan2(b.x - a.x, b.z - a.z);
    const g = new THREE.Group();
    g.position.copy(mid);
    g.rotation.y = ang;
    const M = getMats();
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, len), M.belt);
    belt.receiveShadow = true;
    g.add(belt);
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, len), M.orange);
      rail.position.set(s * 0.38, 0.05, 0); g.add(rail);
    }
    for (let i = 0; i < Math.floor(len / 1.4); i++) {
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, a.y - this.c.y, 0.07), M.dark);
        leg.position.set(s * 0.32, -(a.y - this.c.y) / 2, -len / 2 + 0.6 + i * 1.4); g.add(leg);
      }
    }
    const outRes = Object.keys(B.recipe.out)[0];
    const R = RESOURCES[outRes];
    const items = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.22, 0.32), new THREE.MeshStandardMaterial({ color: R.color, emissive: R.emissive, roughness: 0.2, metalness: R.metal ? 0.8 : 0 }), 24);
    items.castShadow = true;
    items.frustumCulled = false;
    items.userData.dynamic = true;
    g.add(items);
    mergeStatic(g);
    this.group.add(g);
    this.conveyors[id] = { group: g, len, items, offset: Math.random() };
  }

  decor() {
    const add = (obj, x, z, ry = 0) => { obj.position.copy(this.world(x, z)); obj.rotation.y = ry; this.group.add(obj); return obj; };
    this.lamps = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.5;
      this.lamps.push(add(lampPost(), Math.cos(a) * 6.5, Math.sin(a) * 6.5, -a));
    }
    this.tower = add(radioTower(), 5, -19.5);
    const props = new THREE.Group();
    const addP = (obj, x, z, ry = 0) => { obj.position.set(x, 0, z); obj.rotation.y = ry; props.add(obj); };
    addP(crate(), -4, 15, 0.3); addP(crate(0.8), -3.2, 15.6, 0.8); addP(barrel(), 3.5, 15.2); addP(barrel(), 4.2, 14.6);
    addP(crate(), 18, 5, 0.5); addP(barrel(), -18.5, 5.5);
    mergeStatic(props);
    props.position.copy(this.world(0, 0));
    this.group.add(props);
    // welcome sign at the plaza entrance
    const s = textSprite(['ICE BREAKER', this.ctx.i18n.t('base.hq')], { scale: 2.6 });
    s.position.copy(this.world(0, -19.5)); s.position.y += 7;
    this.group.add(s);
    // plaza ground decal (darker packed snow)
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(10, 40), new THREE.MeshStandardMaterial({ color: 0xbec8d6, roughness: 0.95, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.copy(this.world(0, 0)); plaza.position.y += 0.03;
    plaza.receiveShadow = true;
    this.group.add(plaza);
    // stockpile pallets
    const M = getMats();
    this.pile = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.38, 0.55), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.15, emissive: 0x0e3450, transparent: true, opacity: 0.92 }), 48);
    this.pile.castShadow = true;
    this.pile.frustumCulled = false;
    this.group.add(this.pile);
    void M;
  }

  // Found discoveries are exhibited on pedestals in front of the museum.
  updateMuseum() {
    if (this.museumGroup) { this.group.remove(this.museumGroup); this.museumGroup = null; }
    const n = this.nodes.museum;
    if (!n || !n.level || !this.ctx.makeExhibit) return;
    const found = Object.keys(this.ctx.state.collection);
    const g = new THREE.Group();
    const M = getMats();
    found.forEach((id, i) => {
      const row = Math.floor(i / 8), col = i % 8;
      const x = -3.15 + col * 0.9, z = 3.3 + row * 1.0;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.8, 0.55), M.concrete);
      ped.position.set(x, 0.4, z); ped.castShadow = true; g.add(ped);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.5), M.glass);
      glass.position.set(x, 1.08, z); g.add(glass);
      const item = this.ctx.makeExhibit(id);
      const box = new THREE.Box3().setFromObject(item);
      const size = box.getSize(new THREE.Vector3()).length();
      item.scale.setScalar(0.42 / Math.max(0.2, size));
      item.position.set(x, 1.05, z);
      item.userData.spin = true;
      g.add(item);
      const gl = glowSprite(0xffd8a0, 0.9, 0.45); gl.position.set(x, 1.1, z); g.add(gl);
    });
    g.position.copy(n.pos);
    g.rotation.y = n.rot;
    this.museumGroup = g;
    this.group.add(g);
  }

  updateStockpile() {
    if (!this.pile) return;
    const total = this.ctx.economy.total('storage');
    const n = Math.min(48, Math.ceil(total / 20));
    const st = this.nodes.storage;
    if (!st || st.level === 0) { this.pile.count = 0; return; }
    const sp = st.obj.userData.stockpile || { x: 5, z: 1.5 };
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const lx = sp.x + (i % 3) * 0.6, lz = sp.z - Math.floor(i / 3) % 4 * 0.6, ly = 0.45 + Math.floor(i / 12) * 0.4;
      const v = new THREE.Vector3(lx, ly, lz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, st.rot).add(st.pos);
      m.makeRotationY(st.rot + (i % 5) * 0.05);
      m.setPosition(v);
      this.pile.setMatrixAt(i, m);
    }
    this.pile.count = n;
    this.pile.instanceMatrix.needsUpdate = true;
  }

  colliders() {
    const out = [];
    for (const id in this.nodes) {
      const n = this.nodes[id];
      if (n.level === 0) continue;
      const B = BUILDINGS[id];
      out.push({ cyl: true, x: n.pos.x, z: n.pos.z, r: Math.max(B.size[0], B.size[1]) * 0.42, y0: n.pos.y - 1, y1: n.pos.y + 4 });
    }
    if (this.tower) out.push({ cyl: true, x: this.tower.position.x, z: this.tower.position.z, r: 0.9, y0: this.c.y - 1, y1: this.c.y + 18 });
    for (const l of this.lamps || []) out.push({ cyl: true, x: l.position.x, z: l.position.z, r: 0.15, y0: this.c.y - 1, y1: this.c.y + 4 });
    return out;
  }

  // Interaction targets for the HUD prompt.
  interactables() {
    const out = [];
    for (const id of BUILDING_ORDER) {
      const n = this.nodes[id];
      if (!n) continue;
      if (n.level > 0) out.push({ id, pos: n.interact, r: 3.2, label: 'b.' + id, name: 'b.' + id, built: true });
    }
    return out;
  }

  // Tap on a building in the world → which building (tycoon selection).
  pick(ray) {
    let best = null, bd = Infinity;
    const hit = new THREE.Vector3();
    for (const id in this.nodes) {
      const n = this.nodes[id];
      if (!n.level) continue;
      const box = new THREE.Box3().setFromObject(n.obj);
      box.expandByScalar(0.3);
      if (ray.intersectBox(box, hit)) { const d = hit.distanceTo(ray.origin); if (d < bd) { bd = d; best = id; } }
    }
    return best ? { id: best, dist: bd } : null;
  }

  inBase(p) { return Math.hypot(p.x - this.c.x, p.z - this.c.z) < this.c.r + 2; }

  rebuildConveyors() { for (const id of PRODUCERS) if (this.nodes[id]) this.buildConveyor(id, this.nodes[id].level > 0); }

  onUpgrade(id, level) {
    this.placeBuilding(id, level, true);
    this.rebuildConveyors();
    if (id === 'museum') this.updateMuseum();
    const n = this.nodes[id];
    const fx = this.ctx.effects;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      fx.spawnParticles(new THREE.Vector3(n.pos.x + Math.cos(a) * 2.5, n.pos.y + 0.3, n.pos.z + Math.sin(a) * 2.5), { x: Math.cos(a), y: 0.4, z: Math.sin(a) }, 0xf4f8ff, 14, { speed: 2.5, size: 0.35, life: 1.6, gravity: 0.05, alpha: 0.5 });
    }
    this.updateStockpile();
  }

  update(dt, camPos) {
    this.time += dt;
    const t = this.time;
    const st = this.ctx.state;
    // construction rise animation
    for (let i = this.building.length - 1; i >= 0; i--) {
      const b = this.building[i];
      b.t += dt / 1.4;
      const k = Math.min(1, b.t);
      const e = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      b.obj.scale.set(1, Math.max(0.01, e), 1);
      if (k >= 1) { b.obj.scale.set(1, 1, 1); this.building.splice(i, 1); }
    }
    let machines = 0;
    for (const id of PRODUCERS) {
      const n = this.nodes[id];
      if (!n || !n.level) continue;
      const on = !!(st.production[id] && st.production[id].running);
      if (on) machines += Math.max(0, 1 - n.pos.distanceTo(camPos) / 30);
      for (const fn of n.obj.userData.anim) fn(dt, on, t);
      if (n.obj.userData.fill) n.obj.userData.fill.visible = on;
      const cv = this.conveyors[id];
      if (cv) {
        const m = new THREE.Matrix4();
        const spacing = 0.9;
        const count = on ? Math.floor(cv.len / spacing) : 0;
        if (on) cv.offset = (cv.offset + dt * 0.9 / spacing) % 1;
        for (let i = 0; i < count; i++) {
          const z = -cv.len / 2 + ((i + cv.offset) * spacing) % cv.len;
          m.makeTranslation(0, 0.17, -z);
          cv.items.setMatrixAt(i, m);
        }
        cv.items.count = count;
        cv.items.instanceMatrix.needsUpdate = true;
      }
      if (on && n.obj.userData.smoke && Math.random() < dt * 6) this.emitSmoke(n, 0x8a8f98);
    }
    this.ctx.audio?.setMachineLevel(Math.min(1, machines));
    if (this.museumGroup) for (const o of this.museumGroup.children) if (o.userData.spin) o.rotation.y += dt * 0.6;
    for (const id of ['generator', 'lab', 'expedition', 'great_drill', 'export_port']) {
      const n = this.nodes[id];
      if (n && n.level) for (const fn of n.obj.userData.anim) fn(dt, id !== 'great_drill' || st.buildings.great_drill >= 4, t);
    }
    const cab = this.nodes.cabin;
    if (cab && cab.obj.userData.smoke && Math.random() < dt * 5) this.emitSmoke(cab, 0xc8ced8);
    const ws = this.nodes.workshop;
    if (ws && ws.level && ws.obj.userData.sparks && Math.random() < dt * 0.6) {
      const p = ws.obj.userData.sparks.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, ws.rot).add(ws.pos);
      this.ctx.effects.spawnParticles(p, { x: 0, y: 1, z: 0 }, 0xffb040, 18, { speed: 3, size: 0.04, life: 0.6, gravity: 1, alpha: 1 });
    }
    if (this.tower) {
      const on = Math.sin(t * 3) > 0.3;
      this.tower.userData.blink[1].material.opacity = on ? 1 : 0.1;
    }
    // assign the pooled point lights to the nearest anchors
    if (this.pool.length) {
      const sorted = this.lightAnchors.map((a) => ({ a, d: a.pos.distanceToSquared(camPos) })).sort((x, y) => x.d - y.d);
      this.pool.forEach((l, i) => {
        const s = sorted[i];
        if (!s || s.d > 60 * 60) { l.intensity = 0; return; }
        l.position.copy(s.a.pos); l.color.setHex(s.a.color); l.intensity = s.a.intensity; l.distance = s.a.dist;
      });
    }
  }

  emitSmoke(n, color) {
    const p = n.obj.userData.smoke.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, n.rot).add(n.pos);
    this.ctx.effects.spawnParticles(p, { x: 0.15, y: 1, z: 0.05 }, color, 1, { speed: 1.0, size: 0.9, life: 3.5, gravity: -0.06, drag: 0.4, alpha: 0.35, spread: 0.3 });
  }
}

export function bindBaseEvents(base) {
  bus.on('building', ({ id, level }) => base.onUpgrade(id, level));
  bus.on('inventory', () => base.updateStockpile());
  bus.on('links', () => base.rebuildConveyors?.());
  bus.on('discovered', () => setTimeout(() => base.updateMuseum?.(), 100));
}
export { glowSprite };
