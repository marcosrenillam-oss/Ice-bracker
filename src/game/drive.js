// Driving to the district: a short three-lane run. Swipe or tap a side to change lane, grab coins and
// fish crates (free stock), dodge cones and slow cars. Scenery streams past on both sides.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mat } from './food.js';
import { groundTex } from './tex.js';
import { Env, tree, bush, building, lampPost, palm, bamboo, stoneLantern, crate, cloud, seed, srand, umbrella, jpHouse, yatai, utilityPole } from './world.js';
import { INGREDIENTS } from './data.js';

const LANES = [-2, 0, 2];
const M = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; };

function car(color) {
  const g = new THREE.Group();
  g.add(M(new RoundedBoxGeometry(1.5, 0.7, 2.6, 4, 0.25), mat(color, { roughness: 0.4 }), 0, 0.6, 0));
  g.add(M(new RoundedBoxGeometry(1.3, 0.55, 1.4, 4, 0.22), mat('#BFE3F2', { roughness: 0.1, metalness: 0.2 }), 0, 1.1, 0.1));
  for (const [x, z] of [[-0.7, 0.8], [0.7, 0.8], [-0.7, -0.8], [0.7, -0.8]]) { const w = M(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 16), mat('#2A2C30'), x, 0.28, z); w.rotation.z = Math.PI / 2; g.add(w); }
  for (const x of [-0.45, 0.45]) g.add(M(new THREE.SphereGeometry(0.1, 8, 6), mat('#E8455B', { emissive: '#801020' }), x, 0.7, 1.3));
  return g;
}
function cone() {
  const g = new THREE.Group();
  g.add(M(new THREE.ConeGeometry(0.28, 0.7, 16), mat('#FF7A2F', { roughness: 0.5 }), 0, 0.35, 0));
  const band = M(new THREE.CylinderGeometry(0.17, 0.2, 0.1, 16), mat('#FFF9F0'), 0, 0.38, 0); g.add(band);
  g.add(M(new RoundedBoxGeometry(0.7, 0.06, 0.7, 2, 0.02), mat('#FF7A2F'), 0, 0.03, 0));
  return g;
}
function coin() {
  const g = new THREE.Group();
  const c = M(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 24), new THREE.MeshStandardMaterial({ color: '#F2C14E', emissive: '#A87400', emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.25 }), 0, 0.8, 0);
  c.rotation.x = Math.PI / 2; g.add(c); g.userData.spin = c;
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
    const gk = { sakura: 'grass', harbor: 'grass', campus: 'grass', beach: 'sand', neon: 'neon', festival: 'tiles' }[district.theme] || 'grass';
    const gt = groundTex(gk).clone(); gt.needsUpdate = true; gt.repeat.set(40, 40); this.groundMat.map = gt; this.groundMat.needsUpdate = true; this.groundTex = gt;
    this.world.clear(); this.items.clear();
    this.lamps = [];
    seed(district.drive * 13);
    this.props = [];
    for (let z = 5; z > -80; z -= 4.5) this.spawnSide(z);
    for (let i = 0; i < 6; i++) { const c = cloud(); c.position.set(-40 + i * 16, 14 + Math.random() * 6, -80); this.world.add(c); }
    this.dist = 0; this.length = district.drive; this.t = 0; this.speed = 0; this.spawnZ = -30;
    this.coins = 0; this.crates = []; this.hits = 0;
    this.env.setTime(district.night ? 0.9 : 0.15); this.night = district.night ? 1 : 0;
    this.truck.setNight(this.night);
    this.active = true; this.finished = false;
    this.game.audio.setEngine(true, 0.3);
    this.layout(this.game.w, this.game.h);
  }
  stop() { this.active = false; this.game.audio.setEngine(false); }

  spawnSide(z) {
    const th = this.district.theme;
    for (const s of [-1, 1]) {
      let o;
      const r = srand();
      if (th === 'neon') o = r < 0.6 ? building(['#3B3552', '#2E3A55', '#4A3A5E'][Math.floor(srand() * 3)], 3 + Math.floor(srand() * 4), true, { lit: '#FFB3D9', w: 3.4 }) : lampPost(this.lamps, '#5A4E7A');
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
  }

  spawnItem(z) {
    const lane = Math.floor(Math.random() * 3), r = Math.random();
    let o, kind;
    if (r < 0.45) { kind = 'coin'; for (let i = 0; i < 3; i++) { const c = coin(); c.position.set(LANES[lane], 0, z - i * 2.2); c.userData.kind = 'coin'; this.items.add(c); } return; }
    if (r < 0.6) { kind = 'crate'; o = fishCrate(); }
    else if (r < 0.82) { kind = 'cone'; o = cone(); }
    else { kind = 'car'; o = car(['#8FC6FF', '#FFD98A', '#FFB3C7', '#B5D65A', '#F4F1E8'][Math.floor(Math.random() * 5)]); o.rotation.y = Math.PI; o.userData.v = 4; }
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
    const target = this.finished ? 0 : 14;
    this.speed += (target - this.speed) * Math.min(1, dt * (this.finished ? 2.2 : 1.2));
    this.game.audio.setEngine(true, this.speed / 14);
    const dz = this.speed * dt;
    this.dist += dt;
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
    this.game.ui.driveHud(Math.min(1, this.dist / this.length), this.coins);
    if (!this.finished && this.dist >= this.length) {
      this.finished = true;
      for (const o of this.items.children) if (o.userData.kind !== 'coin') o.visible = false;
      setTimeout(() => this.onDone?.({ coins: this.coins, crates: this.crates, hits: this.hits }), 1300);
    }
    this.game.renderScene(this.scene, this.camera);
  }
}
