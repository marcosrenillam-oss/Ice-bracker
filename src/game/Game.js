// ABISAL core: renderer, camera, the player's creature, eating/combat, growth, mutations, zones, bosses, saving.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ZONES, SPECIES, BOSSES, MUTATIONS, SKINS, levelSize, levelNeed, levelHp } from './data.js';
import { shared } from './models.js';
import { Ocean, wallX, zoneIndexAt } from './Ocean.js';
import { Creature } from './Creature.js';
import { Fauna } from './Fauna.js';
import { FX } from './FX.js';
import { Input } from '../engine/input.js';
import { Audio } from '../engine/audio.js';
import { loadSave, writeSave, wipeSave, loadSettings, saveSettings } from '../engine/save.js';
import { onViewport } from '../engine/viewport.js';

const MAX_LEVEL = 70;
const FOV = 50;

export function newState() {
  const mut = {}; for (const k in MUTATIONS) mut[k] = 0;
  return {
    v: 1, level: 1, bio: 0, dna: 0, mut, skin: 'abyss', skins: ['abyss'], bosses: {}, eaten: {}, zoneEaten: {}, visited: {},
    checkpoint: 0, maxDepth: 0, cycle: 0, won: false, tutorial: 0,
    stats: { eaten: 0, deaths: 0, time: 0, dnaTotal: 0, bites: 0 }, pos: { x: 0, y: -11 },
  };
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.settings = loadSettings();
    this.state = loadSave() || newState();
    this.mode = 'menu'; // menu | play | panel | dead
    this.listeners = {};
    this.time = 0;
    this.shake = 0;
    this.slowmo = 0;
    this.inkT = 0;
    this.hurtFlash = 0;
    this.toastCd = {};
    this.threats = [];
    this.quality = null;
  }

  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
  emit(ev, data) { for (const fn of this.listeners[ev] || []) fn(data); }

  async init(progress) {
    progress(0.15, 'DESPERTANDO EL OCÉANO');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' }));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 400);
    this.camera.position.set(0, -6, 18);
    await tick();
    progress(0.35, 'ESCULPIENDO EL ARRECIFE');
    this.ocean = new Ocean(this.scene);
    this.ocean.buildGates(this.state);
    await tick();
    progress(0.55, 'SEMBRANDO VIDA');
    this.fauna = new Fauna(this.scene);
    this.fx = new FX(this.scene);
    this.creature = new Creature(this.scene);
    this.audio = new Audio();
    this.audio.setVolumes(this.settings);
    this.input = new Input(this.canvas);
    this.input.onStick = (s) => this.emit('stick', s);
    await tick();
    progress(0.75, 'CREANDO TU CRIATURA');
    const st = this.state;
    this.player = { pos: new THREE.Vector3(st.pos.x, Math.min(-2, st.pos.y), 0), vel: new THREE.Vector3(), size: levelSize(st.level), hp: 1, maxHp: 1, dashT: 0, dashCd: 0, hitCd: 0, inv: 0, autoBite: 0, tentT: 0, regenWait: 0, face: new THREE.Vector3(1, 0, 0), magnet: 0 };
    this.rebuildCreature();
    this.player.hp = this.player.maxHp;
    this.zone = zoneIndexAt(this.player.pos.y);
    this.setQuality(this.settings.quality);
    onViewport((w, h) => this.resize(w, h));
    this.fauna.fill(this.player, this.ocean.floorY(), this.view());
    await tick();
    progress(0.92, 'CALENTANDO SHADERS');
    this.renderer.compile(this.scene, this.camera);
    this.renderFrame(0);
    progress(1, 'LISTO');
    this.last = performance.now();
    this.fpsT = 0; this.fpsN = 0; this.autoCheck = 0;
    this.renderer.setAnimationLoop(() => this.frame());
    addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.save(); if (this.mode === 'play') this.emit('autopause'); } });
    setInterval(() => { if (this.mode !== 'menu') this.save(); }, 10000);
    window.__game = this;
  }

  // ------------------------------------------------------------------ rendering setup
  setQuality(q) {
    this.settings.quality = q;
    const mobile = matchMedia('(pointer: coarse)').matches;
    const eff = q === 'auto' ? (this.autoQ || (mobile ? 'medium' : 'high')) : q;
    this.quality = eff;
    const dpr = Math.min(devicePixelRatio || 1, eff === 'high' ? 2 : eff === 'medium' ? 1.6 : 1.2);
    this.renderer.setPixelRatio(dpr);
    if (eff === 'low') { this.composer = null; }
    else {
      const c = (this.composer = new EffectComposer(this.renderer));
      c.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.82);
      c.addPass(this.bloom);
      c.addPass(new OutputPass());
    }
    if (this.w) this.resize(this.w, this.h);
  }

  resize(w, h) {
    this.w = w; this.h = h;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
      const k = this.quality === 'high' ? 0.5 : 0.35;
      this.bloom.resolution.set(w * k, h * k);
    }
    this.fx.uScale.value = (h * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.emit('resize', { w, h });
  }

  camDist() { const s = this.displaySize || this.player.size; return this.mode === 'panel' ? 1.5 + s * 14 : 8 + s * 20; }
  view() {
    const d = this.camDist(), hh = d * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    return { hh, hw: hh * (this.camera.aspect || 0.5) };
  }

  // ------------------------------------------------------------------ creature
  skinDef() { return SKINS.find((s) => s.id === this.state.skin) || SKINS[0]; }
  rebuildCreature() {
    const P = this.player, st = this.state;
    P.size = levelSize(st.level);
    P.maxHp = Math.round(levelHp(st.level) * (1 + st.mut.shell * 0.08));
    P.hp = Math.min(P.hp, P.maxHp);
    this.displaySize = P.size;
    this.creature.build(P.size, this.skinDef(), st.mut);
    this.creature.reset(P.pos);
  }

  // stats derived from mutations
  get biteDmg() { return (5 + this.state.mut.jaws * 4.5) * (1 + this.player.size * 0.55); }
  get maxSpeed() { return (2.7 + this.state.mut.fins * 0.42) * (1 + this.player.size * 0.42); }
  get eatRatio() { return 0.8 + this.state.mut.jaws * 0.05; }
  get armor() { return 1 - this.state.mut.shell * 0.11; }
  get gainMul() { return 1 + this.state.cycle * 0.35; }

  // ------------------------------------------------------------------ game flow
  play() {
    this.audio.unlock();
    this.mode = 'play';
    this.input.setEnabled(true);
    const st = this.state;
    if (!st.visited[ZONES[this.zone].id]) this.enterZone(this.zone, true);
    this.emit('mode', this.mode);
  }
  toMenu() { this.mode = 'menu'; this.input.setEnabled(false); this.save(); this.emit('mode', this.mode); }
  openPanel() { if (this.mode !== 'play') return; this.mode = 'panel'; this.input.setEnabled(false); this.emit('mode', this.mode); }
  closePanel() { if (this.mode !== 'panel') return; this.mode = 'play'; this.input.setEnabled(true); this.emit('mode', this.mode); }
  pause() { if (this.mode !== 'play') return; this.mode = 'paused'; this.input.setEnabled(false); this.save(); this.emit('mode', this.mode); }
  resume() { if (this.mode !== 'paused') return; this.mode = 'play'; this.input.setEnabled(true); this.emit('mode', this.mode); }

  save() {
    const st = this.state;
    st.pos = { x: +this.player.pos.x.toFixed(2), y: +this.player.pos.y.toFixed(2) };
    writeSave(st);
  }
  saveSettings() { saveSettings(this.settings); this.audio.setVolumes(this.settings); }
  wipe() { wipeSave(); location.reload(); }

  toast(text, kind = 'info', key = null, cd = 2.5) {
    if (key) { if ((this.toastCd[key] || 0) > this.time) return; this.toastCd[key] = this.time + cd; }
    this.emit('toast', { text, kind });
  }
  vibrate(ms) { if (this.settings.vibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ } }

  // ------------------------------------------------------------------ main loop
  frame() {
    const now = performance.now();
    let dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.measure(dt);
    if (this.slowmo > 0) { this.slowmo -= dt; dt *= 0.35; }
    this.update(dt);
    this.renderFrame(dt);
  }

  measure(dt) {
    if (this.settings.quality !== 'auto' || this.mode !== 'play') return;
    this.fpsT += dt; this.fpsN++;
    if (this.fpsT > 4) {
      const fps = this.fpsN / this.fpsT; this.fpsT = 0; this.fpsN = 0;
      if (fps < 38 && this.quality !== 'low') { this.autoQ = this.quality === 'high' ? 'medium' : 'low'; this.setQuality('auto'); }
    }
  }

  update(dt) {
    this.time += dt;
    shared.time.value = this.time;
    const P = this.player, st = this.state;
    const playing = this.mode === 'play';
    if (playing) st.stats.time += dt;
    if (playing) this.updatePlayer(dt);
    else if (this.mode === 'menu') this.idleSwim(dt);
    else P.vel.multiplyScalar(1 - Math.min(1, dt * 3));

    const floorY = this.ocean.floorY();
    const active = this.mode === 'play' || this.mode === 'menu';
    if (active) {
      this.fauna.populate(P, floorY, this.view());
      this.fauna.update(dt, this.faunaCtx(floorY, dt));
      if (playing) this.interact(dt);
    }
    // creature visuals
    if (Math.abs(this.displaySize - P.size) > 0.001) { this.displaySize += (P.size - this.displaySize) * Math.min(1, dt * 2.5); this.creature.size = this.displaySize; this.creature.applyScale(); }
    const zone = ZONES[this.zone];
    const lightK = (this.inkT > 0 ? 0.25 : 1) * (1 + (1 - zone.light) * 0.5);
    this.creature.update(dt, P.pos, P.vel, { hungry: true, lightK, flash: this.flash || 0 });
    this.flash = Math.max(0, (this.flash || 0) - dt * 2);
    if (Math.random() < dt * (2 + P.vel.length())) this.fx.bubbles(P.pos, P.size * 0.5);
    this.fx.update(dt, P, (v, at) => this.gainDna(v, at));
    this.inkT = Math.max(0, this.inkT - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2);
    this.updateCamera(dt);
    const o = this.ocean.update(dt, this.camera.position.y, this.camera.position);
    // fog is scaled with the camera distance so a huge creature still sees the same amount of ocean
    this.ocean.fog.density *= 18 / Math.max(18, this.camDist()) * (this.inkT > 0 ? 2 : 1);
    if (this.mode === 'panel') this.ocean.fog.density *= 0.6;
    this.audio.setDepth(Math.min(1, -P.pos.y / 900));
    this.lightLevel = o.light;
    // zone change
    const zi = zoneIndexAt(P.pos.y);
    if (zi !== this.zone) { this.zone = zi; if (playing) this.enterZone(zi); }
    const depth = Math.round(-P.pos.y * 10);
    if (depth > st.maxDepth) st.maxDepth = depth;
    if (playing) this.checkBoss();
    this.computeThreats();
    this.emit('tick', dt);
  }

  idleSwim(dt) {
    const P = this.player;
    const t = this.time * 0.35;
    const target = new THREE.Vector3(Math.cos(t) * 2.2, Math.sin(t * 2) * 1.2, 0).add(this.menuAnchor ||= P.pos.clone());
    P.vel.lerp(target.sub(P.pos).multiplyScalar(1.2), Math.min(1, dt * 2));
    P.pos.addScaledVector(P.vel, dt);
  }

  updatePlayer(dt) {
    const P = this.player, st = this.state, inp = this.input.poll();
    const max = this.maxSpeed;
    const target = new THREE.Vector3(inp.x, inp.y, 0).multiplyScalar(max * inp.mag);
    if (inp.mag > 0.05) P.face.set(inp.x, inp.y, 0).normalize();
    P.vel.lerp(target, Math.min(1, dt * (P.dashT > 0 ? 1.2 : 3.2)));
    P.dashCd = Math.max(0, P.dashCd - dt); P.dashT = Math.max(0, P.dashT - dt);
    P.hitCd = Math.max(0, P.hitCd - dt); P.inv = Math.max(0, P.inv - dt);
    if (inp.taps > 0) this.dash();
    P.pos.addScaledVector(P.vel, dt);
    // bounds: walls, surface, floor (gates)
    const lim = Math.abs(wallX(P.pos.y, P.pos.x > 0 ? 1 : -1)) - P.size * 0.9 - 0.3;
    if (Math.abs(P.pos.x) > lim) { P.pos.x = Math.sign(P.pos.x) * lim; P.vel.x *= -0.3; }
    if (P.pos.y > -0.6) { P.pos.y = -0.6; P.vel.y = Math.min(0, P.vel.y); this.toast('No puedes salir del agua', 'info', 'surface', 6); }
    const floorY = this.ocean.floorY() + P.size * 0.6;
    if (P.pos.y < floorY) {
      P.pos.y = floorY; P.vel.y = Math.max(0, P.vel.y) + 0.5;
      this.gateMessage();
    }
    // regeneration
    P.regenWait -= dt;
    if (P.regenWait <= 0 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + P.maxHp * (0.012 + st.mut.regen * 0.018) * dt);
  }

  dash() {
    const P = this.player, st = this.state;
    if (P.dashCd > 0) return;
    const dir = P.vel.lengthSq() > 0.1 ? P.vel.clone().normalize() : P.face.clone();
    P.vel.addScaledVector(dir, (7 + st.mut.tail * 1.8) * (1 + P.size * 0.35));
    P.dashT = 0.38; P.dashCd = Math.max(0.35, 1.1 - st.mut.tail * 0.14); P.inv = 0.3;
    this.creature.snap();
    this.audio.play('dash');
    this.fx.emit(P.pos, { count: 14, color: this.skinDef().glow, speed: 2.5, size: 0.25 + P.size * 0.15, life: 0.5, vx: -dir.x * 4, vy: -dir.y * 4 });
    this.fx.bubbles(P.pos, P.size, 6);
    this.emit('dash', P.dashCd);
  }

  gateMessage() {
    const Zi = ZONES.findIndex((Z) => Math.abs(Z.bottom - this.ocean.floorY() + 1.2) < 0.5);
    const gate = this.ocean.gates.find((g) => Math.abs(g.y + 1.2 - this.ocean.floorY()) < 0.01);
    if (!gate) return;
    const Z = ZONES[gate.zone];
    if (gate.kind === 'rock') this.toast(`Derrota a ${BOSSES[Z.boss].name} para abrir el paso`, 'warn', 'gate', 5);
    else this.toast(`Tu cuerpo no aguanta la presión: necesitas Cuerpo abisal ${ZONES[gate.zone + 1].pressure}`, 'warn', 'gate', 5);
    void Zi;
  }

  faunaCtx(floorY, dt) {
    const P = this.player;
    return {
      player: P, time: this.time, floorY, lure: this.state.mut.glow * 1.6,
      pull: (pos, k) => { if (this.mode !== 'play') return; const d = pos.clone().sub(P.pos); const l = d.length() || 1; P.vel.addScaledVector(d.divideScalar(l), k * dt * 4 * Math.min(1, 18 / l)); },
      telegraph: (b, a) => {
        b.flash = 1;
        const names = { lunge: '¡Embestida!', charge: '¡Carga!', summon: 'Llama a sus crías', pulse: '¡Onda expansiva! Embiste para esquivarla', ink: '¡Tinta!', lure: 'Te atrae con su luz… ¡huye!' };
        this.emit('bossAttack', names[a] || a);
        if (a === 'charge' || a === 'lunge') this.audio.play('roar');
      },
      summon: (b) => {
        const Z = ZONES[zoneIndexAt(b.pos.y)];
        const pool = Z.fauna.filter(([id]) => ['hunter', 'school', 'flee', 'jelly'].includes(SPECIES[id].behaviour)).map((f) => f[0]);
        for (let i = 0; i < 3; i++) { const id = pool[Math.floor(Math.random() * pool.length)] || Z.fauna[0][0]; const a = Math.random() * 6.28; this.fauna.spawn(id, b.pos.x + Math.cos(a) * b.size, b.pos.y + Math.sin(a) * b.size, { minion: true }); }
        this.fx.emit(b.pos, { count: 30, color: b.def.glow, speed: 6, size: 0.6, life: 0.8 });
      },
      pulse: (b) => { const r = this.fx.ring(b.pos, b.def.glow, 16 + b.size * 2, 1.1, 1.2); r.dmg = b.def.damage * 0.8; r.boss = b; this.audio.play('roar'); },
      ink: (b) => { this.fx.ink(b.pos, 8 + b.size); this.inkT = 4; this.audio.play('gulp'); },
    };
  }

  // ------------------------------------------------------------------ eating & combat
  interact(dt) {
    const P = this.player, st = this.state;
    const head = P.pos.clone().addScaledVector(P.vel.lengthSq() > 0.05 ? P.vel.clone().normalize() : P.face, P.size * 0.6);
    P.autoBite = Math.max(0, P.autoBite - dt);
    P.tentT = Math.max(0, P.tentT - dt);
    const tentR = st.mut.tentacles ? P.size * (1.6 + st.mut.tentacles * 0.5) + st.mut.tentacles * 0.6 : 0;
    for (const n of [...this.fauna.list]) {
      if (!this.fauna.list.includes(n)) continue;
      n.hitCd = Math.max(0, (n.hitCd || 0) - dt);
      const dHead = Math.hypot(n.pos.x - head.x, n.pos.y - head.y);
      const dBody = Math.hypot(n.pos.x - P.pos.x, n.pos.y - P.pos.y);
      const edible = !n.boss && n.size <= P.size * this.eatRatio;
      // tentacles snatch small prey on their own
      if (tentR && edible && n.size < P.size * 0.55 && dBody < tentR && P.tentT <= 0) {
        P.tentT = Math.max(0.12, 0.6 - st.mut.tentacles * 0.12);
        this.fx.emit(n.pos, { count: 6, color: this.skinDef().glow, speed: 1, size: 0.25, life: 0.4 });
        this.eat(n, 'tentacle');
        continue;
      }
      const reach = P.size * 0.9 + n.size * 0.75 + (P.dashT > 0 ? P.size * 0.3 : 0);
      if (dHead < reach) {
        if (edible) { this.eat(n); continue; }
        // too big to swallow: bite it
        if (P.dashT > 0 && n.hitCd <= 0) { this.bite(n, this.biteDmg * 1.7, true); n.hitCd = 0.3; }
        else if (P.autoBite <= 0) { this.bite(n, this.biteDmg * 0.6, false); P.autoBite = 0.45; }
        if (!this.fauna.list.includes(n)) continue;
      }
      // its attacks on us
      const bigger = n.size > P.size * 0.82 || n.boss;
      const aggressive = n.boss || ['hunter', 'lurker', 'jelly', 'spiky'].includes(n.def.behaviour);
      if (n.def.damage && aggressive && dBody < P.size * 0.8 + n.size * 0.8 && n.cd <= 0) {
        if (bigger || n.def.behaviour === 'jelly' || (n.def.behaviour === 'spiky' && n.puff > 0.5)) {
          n.cd = n.boss ? (n.attack === 'lunge' || n.attack === 'charge' ? 0.9 : 1.8) : 1.1;
          this.hurt(n.def.damage * (n.boss ? 1 : 1) * (bigger ? 1 : 0.4), n);
          if (st.mut.spikes) this.bite(n, this.biteDmg * st.mut.spikes * 0.35, false, true);
        }
      }
      // soft push so creatures don't overlap
      if (dBody < P.size * 0.7 + n.size * 0.7 && !edible) {
        const push = new THREE.Vector3(P.pos.x - n.pos.x, P.pos.y - n.pos.y, 0).normalize();
        const m = n.boss ? 1 : Math.min(1, n.size / P.size);
        P.vel.addScaledVector(push, 6 * dt * m * 4);
        n.vel.addScaledVector(push, -6 * dt * (1 - m * 0.5) * 2);
      }
    }
    // shockwave rings
    for (const r of this.fx.rings) {
      if (!r.dmg || r.hit) continue;
      const d = Math.hypot(P.pos.x - r.x, P.pos.y - r.y);
      if (Math.abs(d - r.r) < r.width + P.size * 0.6) { r.hit = true; if (P.dashT <= 0) this.hurt(r.dmg, r.boss); }
    }
  }

  bite(n, dmg, dash, thorns = false) {
    const st = this.state;
    n.hp -= dmg; n.flash = 1;
    st.stats.bites++;
    if (!thorns) this.creature.snap();
    this.audio.play(thorns ? 'sting' : 'bite');
    this.fx.emit(n.pos, { count: dash ? 16 : 7, color: n.boss ? n.def.glow : 0xff5a6a, speed: dash ? 5 : 3, size: 0.3 + n.size * 0.1, life: 0.6 });
    this.emit('dmg', { at: n.pos.clone(), v: Math.round(dmg), crit: dash });
    if (dash) { this.shake = Math.max(this.shake, 0.25); const k = n.boss ? 0.15 : Math.min(1, this.player.size / n.size); n.vel.addScaledVector(this.player.vel.clone().normalize(), 6 * k); this.player.vel.multiplyScalar(0.35); }
    if (n.hp <= 0) { if (n.boss) this.bossDefeated(n); else this.eat(n, 'kill'); }
  }

  hurt(dmg, src) {
    const P = this.player;
    if (P.inv > 0 || this.mode !== 'play') return;
    dmg *= this.armor;
    P.hp -= dmg; P.inv = 0.5; P.regenWait = 3.5;
    this.hurtFlash = 1; this.shake = Math.max(this.shake, 0.45);
    this.audio.play('hurt'); this.vibrate(40);
    this.fx.emit(P.pos, { count: 14, color: 0xff3a3a, speed: 4, size: 0.35, life: 0.6 });
    if (src) { const k = new THREE.Vector3(P.pos.x - src.pos.x, P.pos.y - src.pos.y, 0).normalize(); P.vel.addScaledVector(k, 6 + src.size); }
    this.emit('hurt', dmg);
    if (P.hp <= 0) this.die(src);
  }

  eat(n, how = 'bite') {
    const P = this.player, st = this.state, d = n.def;
    const zone = ZONES[zoneIndexAt(n.pos.y)];
    this.fauna.remove(n);
    const gain = d.mass * (n.size / d.size) * this.gainMul;
    st.bio += gain;
    st.stats.eaten++;
    st.eaten[n.id] = (st.eaten[n.id] || 0) + 1;
    st.zoneEaten[zone.id] = (st.zoneEaten[zone.id] || 0) + 1;
    if (how !== 'tentacle') this.creature.snap();
    this.flash = Math.min(0.6, (this.flash || 0) + 0.15);
    const big = n.size > P.size * 0.5;
    this.audio.play(big ? 'gulp' : 'eat', { size: n.size });
    this.fx.emit(n.pos, { count: 8 + Math.round(n.size * 8), color: d.glow || 0xffffff, speed: 2 + n.size * 2, size: 0.2 + n.size * 0.2, life: 0.6 });
    this.emit('eat', { at: n.pos.clone(), v: gain, name: d.name });
    if (st.eaten[n.id] === 1) { this.toast(`Nueva especie: ${d.name}`, 'species'); this.dropDna(n.pos, 2); }
    if (Math.random() < d.dna * (how === 'kill' ? 2.5 : 1)) this.dropDna(n.pos, Math.max(1, Math.round(d.mass / 30)));
    if (how === 'kill' && n.size > P.size) { this.toast(`¡Has devorado un ${d.name}!`, 'good'); this.slowmo = 0.25; }
    this.checkSkins(zone.id);
    this.checkLevel();
    if (n.minion) { /* minions are just snacks */ }
  }

  dropDna(at, total) {
    let left = total;
    while (left > 0) { const v = left >= 10 ? 5 : 1; this.fx.dna(at, v, total > 5 ? 2 : 1); left -= v; }
  }

  gainDna(v, at) {
    this.state.dna += v; this.state.stats.dnaTotal += v;
    this.audio.play('dna');
    this.emit('dna', { v, at: at.clone() });
  }

  checkLevel() {
    const st = this.state;
    let up = 0;
    while (st.level < MAX_LEVEL && st.bio >= levelNeed(st.level)) { st.bio -= levelNeed(st.level); st.level++; up++; st.dna += st.level % 5 === 0 ? 4 : 1; }
    if (st.level >= MAX_LEVEL) st.bio = Math.min(st.bio, levelNeed(st.level));
    if (!up) return;
    const P = this.player;
    P.size = levelSize(st.level);
    P.maxHp = Math.round(levelHp(st.level) * (1 + st.mut.shell * 0.08));
    P.hp = P.maxHp;
    this.audio.play('grow');
    this.fx.emit(P.pos, { count: 40, color: this.skinDef().glow, speed: 6, size: 0.4 + P.size * 0.2, life: 1.2 });
    this.fx.ring(P.pos, this.skinDef().glow, 4 + P.size * 3, 0.9, 0.3);
    this.emit('level', { level: st.level, bonus: st.level % 5 === 0 ? 4 : 1 });
    this.save();
  }

  checkSkins(zoneId) {
    const st = this.state;
    for (const s of SKINS) if (s.need && s.need.zone === zoneId && !st.skins.includes(s.id) && (st.zoneEaten[zoneId] || 0) >= s.need.eaten) {
      st.skins.push(s.id);
      this.toast(`Nueva piel desbloqueada: ${s.name}`, 'skin');
      this.audio.play('win');
    }
  }

  // ------------------------------------------------------------------ mutations & skins
  mutCost(k) { const M = MUTATIONS[k], l = this.state.mut[k]; return l >= M.max ? null : M.cost[l]; }
  buyMutation(k) {
    const st = this.state, c = this.mutCost(k);
    if (c == null || st.dna < c) { this.audio.play('error'); return false; }
    st.dna -= c; st.mut[k]++;
    const hpK = this.player.hp / this.player.maxHp;
    this.rebuildCreature();
    this.player.hp = this.player.maxHp * hpK;
    if (k === 'pressure') this.ocean.buildGates(st);
    this.audio.play('mutate');
    this.flash = 1;
    this.fx.emit(this.player.pos, { count: 50, color: this.skinDef().glow, speed: 4, size: 0.3 + this.player.size * 0.15, life: 1.2 });
    this.fx.ring(this.player.pos, this.skinDef().glow, 2 + this.player.size * 3, 0.8, 0.2);
    this.save();
    this.emit('mutated', k);
    return true;
  }
  setSkin(id) {
    if (!this.state.skins.includes(id)) return;
    this.state.skin = id;
    this.rebuildCreature();
    this.flash = 1;
    this.audio.play('buy');
    this.save();
    this.emit('mutated', 'skin');
  }

  // ------------------------------------------------------------------ zones & bosses
  enterZone(i, silent = false) {
    const st = this.state, Z = ZONES[i];
    if (i > st.checkpoint) st.checkpoint = i;
    const first = !st.visited[Z.id];
    st.visited[Z.id] = true;
    if (first && i > 0) { const bonus = 3 + i * 3; this.dropDna(this.player.pos, bonus); }
    if (!silent || first) { this.emit('zone', { zone: Z, index: i, first }); this.audio.play('zone'); }
    this.save();
  }

  checkBoss() {
    const P = this.player, st = this.state;
    const Zi = zoneIndexAt(P.pos.y), Z = ZONES[Zi];
    if (st.bosses[Z.boss] || this.fauna.boss) {
      if (this.fauna.boss) {
        const b = this.fauna.boss;
        // the boss gives up if you swim far away; it will be back
        if (P.pos.y > b.arena.top + 30) { this.fauna.remove(b); this.emit('boss', null); }
        else this.emit('bossHp', b.hp / b.maxHp);
      }
      return;
    }
    if (P.pos.y < Z.bottom + 24) {
      const b = this.fauna.spawnBoss(Zi, P, 1 + st.cycle * 0.6);
      b.pos.y = Math.max(Z.bottom + 4, P.pos.y - 10);
      this.audio.play('roar'); this.shake = 0.8; this.vibrate(120);
      this.emit('boss', { name: b.def.name, zone: Z.name });
    }
  }

  bossDefeated(b) {
    const st = this.state;
    st.bosses[b.id] = true;
    this.fauna.remove(b);
    this.emit('boss', null);
    this.slowmo = 1.2; this.shake = 1;
    this.audio.play('win'); this.vibrate(200);
    for (let i = 0; i < 4; i++) setTimeout(() => this.fx.ring(b.pos, b.def.glow, 6 + i * 5, 1.2, 0.5), i * 160);
    this.fx.emit(b.pos, { count: 160, color: b.def.glow, speed: 10, size: 0.6 + b.size * 0.1, life: 2 });
    const dna = Math.round(b.def.dna * (1 + st.cycle * 0.5));
    this.dropDna(b.pos, dna);
    st.bio += b.def.mass * this.gainMul;
    this.checkLevel();
    this.ocean.buildGates(st);
    const last = b.id === ZONES[ZONES.length - 1].boss;
    this.emit('bossDown', { name: b.def.name, dna, last });
    if (last) { st.won = true; }
    this.save();
  }

  // Start a new cycle: back to the reef as a newborn, but life comes faster and bosses grow stronger.
  newCycle() {
    const st = this.state;
    const keep = { skins: st.skins, eaten: st.eaten, stats: st.stats, cycle: st.cycle + 1, visited: {}, won: false };
    const fresh = newState();
    Object.assign(st, fresh, keep);
    st.stats.deaths = keep.stats.deaths;
    this.fauna.clear();
    this.fx.clearPickups();
    this.player.pos.set(0, -11, 0); this.player.vel.set(0, 0, 0);
    this.ocean.buildGates(st);
    this.rebuildCreature();
    this.player.hp = this.player.maxHp;
    this.zone = 0;
    this.fauna.fill(this.player, this.ocean.floorY(), this.view());
    this.save();
    this.emit('cycle', st.cycle);
  }

  die(src) {
    const st = this.state, P = this.player;
    st.stats.deaths++;
    this.mode = 'dead';
    this.input.setEnabled(false);
    const lost = Math.round(st.bio * 0.5);
    st.bio -= lost;
    this.fx.emit(P.pos, { count: 60, color: 0xff4a5a, speed: 5, size: 0.5, life: 1.5 });
    this.audio.play('roar');
    if (this.fauna.boss) { this.fauna.remove(this.fauna.boss); this.emit('boss', null); }
    this.emit('mode', 'dead');
    this.emit('death', { by: src ? src.def.name : 'las profundidades', lost: Math.round(lost) });
    this.save();
  }

  respawn() {
    const st = this.state, P = this.player;
    const Z = ZONES[zoneIndexAt(P.pos.y)];
    P.pos.set(0, Math.min(-3, Z.top - 6), 0); P.vel.set(0, 0, 0);
    P.hp = P.maxHp; P.inv = 2;
    this.creature.reset(P.pos);
    this.fauna.clear();
    this.fauna.fill(P, this.ocean.floorY(), this.view());
    this.mode = 'play';
    this.input.setEnabled(true);
    this.emit('mode', 'play');
    void st;
  }

  // ------------------------------------------------------------------ camera & threats
  updateCamera(dt) {
    const P = this.player, cam = this.camera;
    const d = this.camDist();
    const panel = this.mode === 'panel';
    const lead = panel ? 0 : 0.35;
    const tx = P.pos.x + P.vel.x * lead, ty = P.pos.y + P.vel.y * lead - (panel ? d * 0.26 : 0);
    const k = Math.min(1, dt * (panel ? 3 : 4));
    cam.position.x += (tx - cam.position.x) * k;
    cam.position.y += (ty - cam.position.y) * k;
    cam.position.z += (d - cam.position.z) * Math.min(1, dt * 2.5);
    // keep the surface at the top edge of the screen instead of showing the sky
    const hh = cam.position.z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    if (!panel) cam.position.y = Math.min(cam.position.y, -hh * 0.62);
    // never show beyond the walls more than needed
    this.shake = Math.max(0, this.shake - dt * 1.8);
    const s = this.shake * this.shake * (0.4 + P.size * 0.2);
    cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s;
    cam.lookAt(cam.position.x, cam.position.y + (panel ? d * 0.06 : 0), 0);
    if (panel) { cam.position.x += Math.sin(this.time * 0.4) * 0.002; }
  }

  computeThreats() {
    const P = this.player, v = this.view(), out = [];
    if (this.mode !== 'play') { this.threats = out; return; }
    for (const n of this.fauna.list) {
      if (!(n.boss || (n.def.damage && n.size > P.size * 0.82 && ['hunter', 'lurker'].includes(n.def.behaviour)))) continue;
      const dx = n.pos.x - P.pos.x, dy = n.pos.y - P.pos.y;
      if (Math.abs(dx) < v.hw * 0.9 && Math.abs(dy) < v.hh * 0.9) continue;
      const dist = Math.hypot(dx, dy);
      if (dist > v.hh * 2.2 && !n.boss) continue;
      out.push({ a: Math.atan2(dy, dx), boss: n.boss, near: 1 - Math.min(1, dist / (v.hh * 2.2)) });
    }
    this.threats = out.slice(0, 5);
  }

  project(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h };
  }

  renderFrame() {
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }
}

function tick() { return new Promise((r) => setTimeout(r, 0)); }
