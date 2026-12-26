// Animal customers (and Kiri, the chef): Kenney's CC0 "Cube Pets" models with their own animations
// (idle, walk, eat, dance, happy and annoyed gestures), dressed with a scarf and an optional hat.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SPECIES, OUTFITS, HATS } from './data.js';
import { mat } from './food.js';
import { buildCostume, animateCostume } from './costumes.js';
import { mergeStatic } from './batch.js';
import { softenPet, conformWear, bodyBand, bodySurface } from './soften.js';

export const PET_MODELS = ['beaver', 'bunny', 'cat', 'chick', 'cow', 'deer', 'dog', 'elephant', 'fox', 'giraffe', 'hog', 'koala', 'lion', 'monkey', 'panda', 'parrot', 'penguin', 'pig', 'polar', 'tiger'];
const MODELS = {};
const H = 0.6; // overall scale that brings a pet to the height of the old characters

export async function loadPets(onProgress) {
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(PET_MODELS.map(async (id) => {
    const gl = await loader.loadAsync(`models/pets/${id}.glb`);
    gl.scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        o.material.roughness = 0.75; o.material.metalness = 0;
      }
    });
    softenPet(gl.scene);
    MODELS[id] = { scene: gl.scene, clips: gl.animations, cube: CUBE };
    onProgress?.(++done / PET_MODELS.length);
  }));
}

// Every Cube Pet shares the same body cube (in the body node's space); ears, snouts and tails stick out of it.
const CUBE = { cx: 0, cz: 0.24, w: 0.92, d: 0.92, top: 1.02, bot: 0, front: 0.7 };

const geo = {};
const G = (k, f) => (geo[k] ||= f());
const M = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Customer {
  constructor(opts = {}) {
    const spId = opts.species && SPECIES[opts.species] ? opts.species : pick(Object.keys(SPECIES));
    this.species = spId;
    this.model = opts.model || pick(SPECIES[spId].models);
    const src = MODELS[this.model];
    this.outfit = opts.outfit || pick(OUTFITS);
    this.hat = opts.hat || pick(HATS);
    this.apron = !!opts.apron;
    this.costume = opts.costume || 'none'; this.costAnim = [];

    this.group = new THREE.Group();
    this.root = new THREE.Group(); this.group.add(this.root);
    this.pet = src.scene.clone(true); this.pet.scale.setScalar(H); this.root.add(this.pet);
    this.body = this.pet.getObjectByName('body');
    this.cube = src.cube;

    this.mixer = new THREE.AnimationMixer(this.pet);
    this.actions = {};
    for (const c of src.clips) this.actions[c.name] = this.mixer.clipAction(c);
    this.current = null; this.play('idle');
    this.mixer.timeScale = 0.9 + Math.random() * 0.2;
    this.mixer.update(Math.random());

    this.outM = opts.unique ? new THREE.MeshStandardMaterial({ color: this.outfit, roughness: 0.7 }) : mat(this.outfit, { roughness: 0.7 });
    this.wear = new THREE.Group(); this.body.add(this.wear);
    this.dressUp();

    this.t = Math.random() * 10; this.hop = 0; this.oneShot = 0; this.walking = false;
    this.target = null; this.speed = 1.6; this.onArrive = null; this.mood = 'idle';
    this.scale = opts.scale || 0.95 + Math.random() * 0.1;
    this.group.scale.setScalar(this.scale);
  }

  play(name, { once = 0, fade = 0.15 } = {}) {
    const a = this.actions[name]; if (!a) return;
    if (once) { a.reset(); a.setLoop(THREE.LoopRepeat, once); a.clampWhenFinished = false; this.oneShot = a.getClip().duration * once; }
    else { a.setLoop(THREE.LoopRepeat, Infinity); if (this.current === a) return; a.reset(); }
    a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (this.current && this.current !== a) this.current.crossFadeTo(a, fade, false);
    this.current = a; this.currentName = name;
  }

  // re-dress: used by the chef when the player changes hat or apron
  dress(hat, outfit, costume = this.costume) {
    if (outfit) this.outM.color.set(outfit);
    this.hat = hat; this.costume = costume || 'none'; this.dressUp();
  }
  dressUp() {
    this.dressRaw();
    conformWear(this.body, this.wear);
    // a dozen bits of clothing → a draw call per colour (pieces that wag or flap stay loose)
    mergeStatic(this.wear, { skip: this.costAnim.map((a) => a.o), cache: true });
  }
  dressRaw() {
    this.wear.clear();
    // accessories are laid out on a nominal 0.92 cube; stretch them onto the real 1.26-wide body (see costumes.js)
    const W = new THREE.Group(); W.scale.set(1.26 / 0.92, 1.18 / 1.02, 1.26 / 0.92); W.position.z = -0.24 * 1.26 / 0.92;
    const { w, d, top, bot, front, cx, cz } = this.cube;
    const ht = top - bot;
    // a costume replaces the hat, scarf and apron
    this.costAnim = this.costume !== 'none' ? buildCostume(this.costume, this.wear) : [];
    if (this.costume !== 'none') return;
    this.wear.add(W);
    // scarf around the bottom of the cube, or Kiri's apron
    // a scarf of soft cloth that wraps the round body
    const scarf = M(bodyBand(0.1, 0.26, 0.05), this.outM); scarf.userData.conformed = true;
    this.wear.add(scarf);
    if (this.apron) {
      const ap = M(G(`apron${w.toFixed(2)}`, () => new RoundedBoxGeometry(w * 0.7, ht * 0.3, 0.04, 2, 0.015)), this.outM, cx, bot + ht * 0.2, front + 0.02);
      W.add(ap);
      const pocket = M(G('pocket', () => new RoundedBoxGeometry(0.22, 0.1, 0.02, 2, 0.008)), mat('#FFF9F0', { roughness: 0.7 }), cx, bot + ht * 0.17, front + 0.045); W.add(pocket);
    } else {
      // the knot, tied at the front-right with two little ends
      const kp = new THREE.Vector3(), kn = new THREE.Vector3(); bodySurface(0.45, 0.18, 0.9, kp, kn);
      const knot = new THREE.Group(); knot.position.copy(kp).addScaledVector(kn, 0.06); knot.lookAt(knot.position.clone().add(kn)); knot.userData.conformed = true;
      const kb = M(G('knot3', () => new THREE.SphereGeometry(0.075, 14, 10)), this.outM); kb.scale.set(1.15, 0.9, 0.7); kb.userData.conformed = true; knot.add(kb);
      for (const sd of [-1, 1]) { const tail = M(G('knotT', () => new THREE.ConeGeometry(0.055, 0.16, 10)), this.outM, sd * 0.05, -0.1, -0.01); tail.rotation.z = sd * 0.45 + Math.PI; tail.userData.conformed = true; knot.add(tail); }
      this.wear.add(knot);
    }
    this.addHat(W, this.hat, { w, d, top, front, cx, cz, ht });
  }
  addHat(W, h, { w, d, top, front, cx, cz, ht }) {
    const accent = mat(pick(['#FFF9F0', '#2F3437', '#F2C14E', '#E8455B', '#3A7CA5']), { roughness: 0.6 });
    const white = mat('#FFFFFF', { roughness: 0.85 });
    if (h === 'cap') {
      // a soft dome with a curved peak
      const dome = M(G('capdome', () => new THREE.SphereGeometry(0.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)), this.outM, cx, top - 0.06, cz); dome.scale.set(w * 0.84, 0.36, d * 0.84); W.add(dome);
      W.add(M(G('capbtn', () => new THREE.SphereGeometry(0.035, 10, 8)), accent, cx, top + 0.12, cz));
      const brim = M(G('capbrim', () => new THREE.CylinderGeometry(0.5, 0.5, 0.035, 24, 1, false, -Math.PI / 2, Math.PI)), accent, cx, top - 0.04, front - 0.12); brim.scale.set(w * 0.62, 1, 0.62); brim.rotation.x = 0.12; W.add(brim);
    } else if (h === 'beanie') {
      // a knitted dome with a rolled cuff and a pompom
      const bea = M(G('beadome', () => new THREE.SphereGeometry(0.5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)), accent, cx, top - 0.16, cz); bea.scale.set(w * 1.02, 0.52, d * 1.02); W.add(bea);
      const cuff = M(G('beacuff', () => new THREE.TorusGeometry(0.5, 0.06, 8, 32)), this.outM, cx, top - 0.15, cz); cuff.rotation.x = Math.PI / 2; cuff.scale.set(w * 1.0, d * 1.0, 1); W.add(cuff);
      W.add(M(G('pom', () => new THREE.SphereGeometry(0.1, 12, 8)), this.outM, cx, top + 0.12, cz));
    } else if (h === 'flower') {
      const f = new THREE.Group(); f.position.set(cx + w * 0.32, top + 0.03, front - 0.12); W.add(f);
      for (let i = 0; i < 5; i++) { const p = M(G('petal', () => new THREE.SphereGeometry(0.07, 10, 8)), mat('#FFB3C7'), Math.cos(i * 1.256) * 0.075, 0, Math.sin(i * 1.256) * 0.075); p.scale.y = 0.45; f.add(p); }
      f.add(M(G('fc', () => new THREE.SphereGeometry(0.045, 8, 6)), mat('#F2C14E'), 0, 0.03, 0));
    } else if (h === 'bow') {
      const b = new THREE.Group(); b.position.set(cx, top + 0.06, cz + d * 0.15); W.add(b);
      for (const s of [-1, 1]) { const c = M(G('bowc', () => new THREE.ConeGeometry(0.1, 0.18, 10)), mat('#E8455B'), s * 0.1, 0, 0); c.rotation.z = s * Math.PI / 2; b.add(c); }
      b.add(M(G('bowk', () => new THREE.SphereGeometry(0.05, 8, 6)), mat('#E8455B'), 0, 0, 0));
    } else if (h === 'glasses') {
      const m = mat('#2F3437', { roughness: 0.3 });
      const ey = top - ht * 0.42;
      for (const s of [-1, 1]) W.add(M(G('lens', () => new THREE.TorusGeometry(0.1, 0.018, 6, 20)), m, cx + s * w * 0.2, ey, front + 0.03));
      W.add(M(G('bridge', () => new THREE.BoxGeometry(0.1, 0.02, 0.02)), m, cx, ey + 0.02, front + 0.03));
    } else if (h === 'chef') {
      W.add(M(G(`chefb${w.toFixed(2)}`, () => new THREE.CylinderGeometry(w * 0.36, w * 0.36, 0.2, 24)), white, cx, top + 0.1, cz));
      for (let i = 0; i < 6; i++) W.add(M(G('puff', () => new THREE.SphereGeometry(0.17, 14, 10)), white, cx + Math.cos(i * 1.047) * 0.16, top + 0.3, cz + Math.sin(i * 1.047) * 0.16));
      W.add(M(G('puffc', () => new THREE.SphereGeometry(0.2, 14, 10)), white, cx, top + 0.38, cz));
    } else if (h === 'headband' || h === 'band') {
      const hb = M(bodyBand(1.02, 1.13, 0.035), mat('#FFF9F0', { roughness: 0.7 })); hb.userData.conformed = true; this.wear.add(hb);
      const dp = new THREE.Vector3(), dn = new THREE.Vector3(); bodySurface(0, 1.075, 1, dp, dn);
      const dot = M(G('hbd', () => new THREE.SphereGeometry(0.06, 10, 8)), mat('#E8455B')); dot.position.copy(dp).addScaledVector(dn, 0.05); dot.userData.conformed = true; this.wear.add(dot);
    }
  }

  // Expressions map onto the model's gestures: happy hops, annoyed shakes, a nibble when served.
  setExpr(e, hold = 0) {
    if (!hold || this.walking) return;
    if (e === 'happy' || e === 'wow') this.play('gesture-positive', { once: 4 });
    else if (e === 'yum') this.play('eat', { once: 3 });
    else if (e === 'angry' || e === 'sad') this.play('gesture-negative', { once: 4 });
  }
  bounce(k = 1) { this.hop = Math.max(this.hop, k); }
  cheer() { this.play('gesture-positive', { once: 6 }); this.bounce(1); }
  dance(sec = 1.6) { const a = this.actions.dance; if (!a) return this.cheer(); this.play('dance', { once: Math.max(1, Math.round(sec / a.getClip().duration)) }); }

  walkTo(x, z, cb) { this.target = new THREE.Vector3(x, 0, z); this.onArrive = cb || null; this.walking = true; this.oneShot = 0; this.play('walk'); }

  update(dt, mood = 'idle') {
    this.t += dt;
    const g = this.group;
    if (this.walking && this.target) {
      const d = this.target.clone().sub(g.position); d.y = 0;
      const dist = d.length();
      if (dist < 0.05) {
        this.walking = false; g.position.x = this.target.x; g.position.z = this.target.z; this.play('idle');
        const cb = this.onArrive; this.onArrive = null; cb?.();
      } else {
        d.normalize(); g.position.addScaledVector(d, Math.min(dist, this.speed * dt));
        const yaw = Math.atan2(d.x, d.z);
        let dy = yaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        g.rotation.y += dy * Math.min(1, dt * 10);
      }
    } else {
      let dy = (this.faceYaw || 0) - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      g.rotation.y += dy * Math.min(1, dt * 6);
    }
    // one-shot gestures fall back to idle
    if (this.oneShot > 0) { this.oneShot -= dt * this.mixer.timeScale; if (this.oneShot <= 0 && !this.walking) this.play('idle'); }
    // impatience shows in the idle tempo and a little shiver
    if (mood !== this.mood) { this.mood = mood; }
    const tempo = mood === 'angry' ? 1.8 : mood === 'sad' ? 0.6 : 1;
    this.mixer.update(dt * tempo);
    if (this.costAnim.length) animateCostume(this.costAnim, this.t, this.walking);
    this.hop = Math.max(0, this.hop - dt * 2.5);
    this.root.position.y = Math.sin((1 - this.hop) * Math.PI) * this.hop * 0.25;
    this.root.rotation.z = mood === 'angry' && !this.walking ? Math.sin(this.t * 30) * 0.025 : 0;
    this.root.rotation.x = mood === 'sad' && !this.walking ? 0.08 : 0;
  }
}
