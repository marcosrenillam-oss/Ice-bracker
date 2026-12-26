// Driving to the district: a short three-lane run. Swipe or tap a side to change lane, grab coins and
// fish crates (free stock), dodge cones and slow cars. Scenery streams past on both sides.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat } from './food.js';
import { groundTex } from './tex.js';
import { model } from './assets.js';
import { Env, tree, bush, building, lampPost, palm, bamboo, stoneLantern, crate, cloud, seed, srand, umbrella, jpHouse, yatai, utilityPole, torii, rock, fishStall, barrel } from './world.js';
import { INGREDIENTS } from './data.js';
import { mergeStatic, disposeBatches } from './batch.js';

const LANES = [-2, 0, 2];
const M = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };

// traffic and cones: Kenney car-kit models
const CARS = ['sedan', 'taxi', 'van', 'suv', 'hatchback-sports', 'delivery'];
function car() {
  const g = model('cars/' + CARS[Math.floor(Math.random() * CARS.length)], null, 1);
  g.children[0].position.y = 0.3;
  return g;
}
function cone() { return model('cars/cone', null, 1.15); }
function coin() {
  const g = new THREE.Group();
  const c = M(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 24), new THREE.MeshStandardMaterial({ color: '#F2C14E', emissive: '#A87400', emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.25 }), 0, 0.8, 0);
  c.rotation.x = Math.PI / 2; g.add(c); g.userData.spin = c;
  return g;
}
// a glowing chevron pad on the road: a burst of speed
function boostPad() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#FFD447', emissive: '#FF9A1A', emissiveIntensity: 0.9, roughness: 0.4 });
  for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.5, 3), m); c.rotation.set(-Math.PI / 2, 0, 0); c.scale.set(1, 1, 0.12); c.position.set(0, 0.04, -i * 0.55); g.add(c); }
  return g;
}
function fishCrate() {
  const g = crate('#7FA0B8'); g.scale.setScalar(1.3);
  const fish = M(new THREE.CapsuleGeometry(0.12, 0.35, 4, 10), mat('#FF8E5E', { roughness: 0.35 }), 0, 0.65, 0); fish.rotation.z = Math.PI / 2; g.add(fish);
  const tail = M(new THREE.ConeGeometry(0.12, 0.18, 3), mat('#FF8E5E'), -0.32, 0.65, 0); tail.rotation.z = Math.PI / 2; g.add(tail);
  return g;
}

export class Drive {
  constructor(game) {
    this.game = game;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 0.5, 0.1, 200);
    this.env = new Env(this.scene);
    this.scene.fog.near = 25; this.scene.fog.far = 70;
    const rt = groundTex('road'); rt.repeat.set(1, 10);
    this.roadTex = rt;
    const road = M(new THREE.PlaneGeometry(6.4, 200), new THREE.MeshStandardMaterial({ map: rt, roughness: 0.9 }), 0, 0.01, -60); road.rotation.x = -Math.PI / 2; road.castShadow = false;
    this.scene.add(road);
    this.groundMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
    const ground = M(new THREE.PlaneGeometry(200, 200), this.groundMat, 0, 0, -60); ground.rotation.x = -Math.PI / 2; ground.castShadow = false; this.scene.add(ground);
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.items = new THREE.Group(); this.scene.add(this.items);
    this.active = false;
  }

  start(district, truck, onDone) {
    this.district = district; this.onDone = onDone;
    this.truck = truck; this.scene.add(truck.group);
    truck.group.position.set(0, 0, 0); truck.group.rotation.set(0, Math.PI / 2, 0);
    this.lane = 1; this.x = 0;
    const gk = { sakura: 'grass', harbor: 'grass', campus: 'grass', beach: 'sand', neon: 'neon', festival: 'tiles', onsen: 'grass', market: 'grass', temple: 'grass' }[district.theme] || 'grass';
    const gt = groundTex(gk).clone(); gt.needsUpdate = true; gt.repeat.set(40, 40); this.groundMat.map = gt; this.groundMat.needsUpdate = true; this.groundTex = gt;
    disposeBatches(this.world); this.world.clear(); this.items.clear();
    this.lamps = [];
    seed(district.drive * 13);
    this.props = [];
    for (let z = 5; z > -80; z -= 4.5) this.spawnSide(z);
    for (let i = 0; i < 6; i++) { const c = cloud(); c.position.set(-40 + i * 16, 14 + Math.random() * 6, -80); this.world.add(c); }
    this.dist = 0; this.length = district.drive; this.t = 0; this.speed = 0; this.spawnZ = -30; this.boostT = 0;
    // playing on two phones it's a race: the partner's truck shows up on the road when they're close
    this.race = this.game.net.on; this.other = null; this.otherDist = 0; this.otherLane = 1; this.otherX = 0; this.sendT = 0;
    if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; }
    if (this.race) { this.ghost = truck.group.clone(true); this.ghost.visible = false; this.scene.add(this.ghost); }
    this.coins = 0; this.crates = []; this.hits = 0;
    this.env.setTime(district.night ? 0.9 : district.dawn ? 0.42 : 0.15); this.night = district.night ? 1 : 0;
    this.truck.setNight(this.night);
    this.active = true; this.finished = false;
    this.game.audio.setEngine(true, 0.3);
    this.layout(this.game.w, this.game.h);
  }
  stop() { this.active = false; this.game.audio.setEngine(false); if (this.ghost) this.ghost.visible = false; }
  partner(m) { this.otherDist = m.p; this.otherLane = m.l; }

  spawnSide(z) {
    const th = this.district.theme;
    for (const s of [-1, 1]) {
      let o;
      const r = srand();
      if (th === 'neon') o = r < 0.6 ? building(['#3B3552', '#2E3A55', '#4A3A5E'][Math.floor(srand() * 3)], 3 + Math.floor(srand() * 4), true, { lit: '#FFB3D9', w: 3.4 }) : lampPost(this.lamps, '#5A4E7A');
      else if (th === 'onsen' || th === 'market' || th === 'temple') {
        o = th === 'onsen' ? (r < 0.45 ? bamboo() : r < 0.7 ? rock(0.9) : r < 0.85 ? jpHouse('#E9DCC6', '#4A3A2E') : stoneLantern(this.lamps))
          : th === 'market' ? (r < 0.35 ? crate(['#7FA0B8', '#C98B55'][Math.floor(srand() * 2)]) : r < 0.55 ? barrel() : r < 0.8 ? fishStall(['#3A7CA5', '#E8455B', '#F2C14E'][Math.floor(srand() * 3)], this.lamps) : utilityPole())
          : (r < 0.25 ? torii() : r < 0.6 ? tree(srand() < 0.5 ? 'maple' : 'sakura') : r < 0.8 ? stoneLantern(this.lamps) : bush('#8BA65A'));
        const far = o.userData.far ?? (th === 'onsen' && r >= 0.7 && r < 0.85);
        if (th === 'temple' && r < 0.25) { o.position.set(0, 0, z); o.rotation.y = 0; if (s > 0) { this.world.add(o); this.props.push(o); } continue; }
        o.position.set(s * (far ? 7.5 : 4.6 + srand() * 2.5), 0, z + srand() * 2); o.rotation.y = -s * Math.PI / 2;
        this.world.add(o); this.props.push(o); continue;
      }
      else if (th === 'festival') {
        o = r < 0.3 ? jpHouse(['#3A3550', '#4A3A5E', '#2E3A55'][Math.floor(srand() * 3)], '#22283A') : r < 0.65 ? yatai(['#E8455B', '#3A7CA5', '#F2C14E', '#5FA33A'][Math.floor(srand() * 4)], this.lamps) : r < 0.85 ? stoneLantern(this.lamps) : utilityPole();
        o.position.set(s * (r < 0.3 ? 7 : 4.6 + srand() * 2), 0, z + srand() * 2); o.rotation.y = -s * Math.PI / 2;
        this.world.add(o); this.props.push(o); continue;
      }
      else if (th === 'beach') o = r < 0.5 ? palm() : r < 0.7 ? umbrella(srand() < 0.5 ? '#E8455B' : '#3A7CA5') : bush('#7DBE5A');
      else if (th === 'campus') o = r < 0.35 ? building(['#C96F53', '#D98C6A'][Math.floor(srand() * 2)], 2, false, { w: 3.2 }) : r < 0.65 ? bamboo() : tree('maple');
      else if (th === 'harbor') o = r < 0.35 ? building(['#F2D0A4', '#B7D3E3', '#F4F1E8'][Math.floor(srand() * 3)], 2, false, { awning: '#3A7CA5', w: 3 }) : r < 0.6 ? crate() : r < 0.8 ? lampPost(this.lamps) : tree('green');
      else o = r < 0.55 ? tree(srand() < 0.7 ? 'sakura' : 'green') : r < 0.75 ? bush() : r < 0.88 ? stoneLantern(this.lamps) : lampPost(this.lamps);
      const isBuilding = o.children.length && o.children[0].geometry?.type === 'BoxGeometry';
      o.position.set(s * (isBuilding ? 7.5 : 4.4 + srand() * 3), 0, z + srand() * 2);
      if (isBuilding) o.rotation.y = s * Math.PI / 2 * -1;
      this.world.add(o); this.props.push(o);
    }
    for (const o of this.props.slice(-2)) if (!o.userData.batched) { o.userData.batched = true; mergeStatic(o); }
  }

  spawnItem(z) {
    const lane = Math.floor(Math.random() * 3), r = Math.random();
    let o, kind;
    if (r < 0.45) { kind = 'coin'; for (let i = 0; i < 3; i++) { const c = coin(); c.position.set(LANES[lane], 0, z - i * 2.2); c.userData.kind = 'coin'; this.items.add(c); } return; }
    if (r < 0.53) { kind = 'crate'; o = fishCrate(); }
    else if (r < 0.62) { kind = 'boost'; o = boostPad(); }
    else if (r < 0.82) { kind = 'cone'; o = cone(); }
    else { kind = 'car'; o = car(); o.rotation.y = Math.PI; o.userData.v = 4; }
    o.position.set(LANES[lane], 0, z); o.userData.kind = kind; this.items.add(o);
    // keep a free lane next to every obstacle
    if (kind === 'cone' && Math.random() < 0.4) { const o2 = cone(); o2.position.set(LANES[(lane + 1) % 3], 0, z); o2.userData.kind = 'cone'; this.items.add(o2); }
  }

  layout(w, h) {
    this.camera.aspect = w / h;
    // keep all three lanes visible on narrow screens
    this.camera.fov = THREE.MathUtils.clamp(55 / Math.max(0.6, this.camera.aspect * 1.6), 50, 78);
    this.camera.updateProjectionMatrix();
  }

  steer(dir) {
    if (!this.active || this.finished) return;
    const n = Math.max(0, Math.min(2, this.lane + dir));
    if (n !== this.lane) { this.lane = n; this.game.audio.play('tap'); }
  }
  tap(x) { this.steer(x < this.game.w / 2 ? -1 : 1); }
  swipe(dx, dy) { if (Math.abs(dx) > Math.abs(dy)) this.steer(dx < 0 ? -1 : 1); }
  honk() { this.game.audio.play('honk'); this.game.vibrate(20); }
  skip() { if (!this.finished) this.dist = this.length * 999; }

  update(dt) {
    if (!this.active) return;
    this.t += dt;
    this.boostT = Math.max(0, this.boostT - dt);
    const target = this.finished ? 0 : this.boostT > 0 ? 21 : 14;
    this.speed += (target - this.speed) * Math.min(1, dt * (this.finished ? 2.2 : 1.2));
    this.game.audio.setEngine(true, this.speed / 14);
    const dz = this.speed * dt;
    this.dist += dt * Math.min(1.5, this.speed / 14); // progress follows your speed: bumps cost time, boosts gain it
    this.roadTex.offset.y += dz / 20;
    this.groundTex.offset.y += dz / 5;
    // truck lane movement with a little lean
    const tx = LANES[this.lane];
    const vx = (tx - this.x) * Math.min(1, dt * 9);
    this.x += vx;
    const g = this.truck.group;
    g.position.x = this.x; g.rotation.order = 'ZYX'; g.rotation.set(0, Math.PI / 2, -vx * 0.6);
    this.truck.update(dt, this.speed);
    // scenery stream
    for (const o of this.props) { o.position.z += dz; if (o.position.z > 12) { o.position.z -= 85; } }
    if (!this.finished) {
      this.spawnZ += dz;
      while (this.spawnZ > -45) { this.spawnItem(-60 + (this.spawnZ + 45)); this.spawnZ -= 9 + Math.random() * 5; }
    }
    for (const o of [...this.items.children]) {
      o.position.z += dz - (o.userData.v || 0) * dt;
      if (o.userData.spin) o.userData.spin.rotation.z += dt * 4;
      if (o.userData.hit) { o.position.y += dt * 4; o.scale.multiplyScalar(1 - dt * 3); if (o.scale.x < 0.1) this.items.remove(o); continue; }
      if (o.position.z > 8) { this.items.remove(o); continue; }
      if (Math.abs(o.position.z) < 1.8 && Math.abs(o.position.x - this.x) < 1.1) {
        const k = o.userData.kind;
        if (k === 'coin') { this.coins += 2; this.game.audio.play('coin'); o.userData.hit = true; }
        else if (k === 'boost') { if (!o.userData.used) { o.userData.used = true; this.boostT = 1.4; this.speed = Math.max(this.speed, 18); this.game.audio.play('boost'); this.game.vibrate(25); this.game.ui.driveToast('¡Acelerón!'); } }
        else if (k === 'crate') {
          const pool = this.game.state.neededIngredients(); const id = pool[Math.floor(Math.random() * pool.length)];
          if (id) this.crates.push(id);
          this.game.audio.play('buy'); this.game.vibrate(15); o.userData.hit = true;
          this.game.ui.driveToast(id ? `+2 ${INGREDIENTS[id].name.toLowerCase()}` : '+caja');
        } else if (!o.userData.bumped) {
          o.userData.bumped = true; this.hits++; this.coins = Math.max(0, this.coins - 4); this.speed *= 0.45;
          this.game.audio.play('bump'); this.game.vibrate(60); this.game.ui.driveToast('¡Ay! −4');
          this.shake = 0.35;
        }
      }
    }
    // camera follows from behind and above
    const sh = (this.shake = Math.max(0, (this.shake || 0) - dt)) * 0.3;
    this.camera.position.set(this.x * 0.55 + Math.sin(this.t * 40) * sh, 5.6, 10.5);
    this.camera.lookAt(this.x * 0.45, 0.6, -9);
    this.env.frame(new THREE.Vector3(0, 0, -4), 12);
    // the race: tell the other phone where we are, and show their truck when it's near
    if (this.race) {
      if ((this.sendT -= dt) <= 0) { this.sendT = 0.2; this.game.net.send('drv', { p: this.dist / this.length, l: this.lane }); }
      const gap = (this.otherDist - this.dist / this.length) * this.length * 14; // metres ahead of us
      const gh = this.ghost; this.otherX += (LANES[this.otherLane] - this.otherX) * Math.min(1, dt * 6);
      gh.visible = Math.abs(gap) < 40 && this.otherDist < 1;
      if (gh.visible) { gh.position.set(this.otherX * 0.999 + (this.otherLane === this.lane ? 0.0 : 0), 0, -gap); gh.rotation.set(0, Math.PI / 2, 0); }
    }
    this.game.ui.driveHud(Math.min(1, this.dist / this.length), this.coins, this.race ? Math.min(1, this.otherDist) : null);
    if (!this.finished && this.dist >= this.length) {
      this.finished = true;
      for (const o of this.items.children) if (o.userData.kind !== 'coin') o.visible = false;
      if (this.race) this.game.raceFinish(this.game.net.me);
      setTimeout(() => this.onDone?.({ coins: this.coins, crates: this.crates, hits: this.hits }), 1300);
    }
    this.game.renderScene(this.scene, this.camera);
  }
}
