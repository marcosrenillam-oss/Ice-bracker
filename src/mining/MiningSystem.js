// Mining: targeting, progressive damage on terrain spots and props, breaking, excavation and yields.
import * as THREE from 'three';
import { MATERIALS, MAT } from '../data/materials.js';
import { TOOLS } from '../data/tools.js';
import { PROPS } from '../data/collection.js';
import { bus } from '../core/events.js';

const SPOT_RADIUS = 0.62;

export class MiningSystem {
  constructor(ctx) {
    this.ctx = ctx; // { field, chunks, props, effects, pickups, discoveries, audio, state, base }
    this.spots = []; // terrain damage spots { x,y,z, dmg, mat, n }
    this.cooldown = 0;
    this.target = null;
    this.carry = new Float32Array(16);
    this._o = new THREE.Vector3();
    this._d = new THREE.Vector3();
    this._n = { x: 0, y: 0, z: 0 };
    this.shake = new THREE.Vector3();
    this.shakeAmt = 0;
    this.removed = new Float32Array(16);
    this.slots = [];
  }

  tool() {
    const T = TOOLS[this.ctx.state.tool];
    const pb = this.ctx.bonus ? this.ctx.bonus('power') : 0, yb = this.ctx.bonus ? this.ctx.bonus('yield') : 0;
    if (!pb && !yb) return T;
    if (!this._tc || this._tc.src !== T || this._tc.pb !== pb || this._tc.yb !== yb) this._tc = { src: T, pb, yb, t: { ...T, power: T.power * (1 + pb), yieldMul: T.yieldMul * (1 + yb) } };
    return this._tc.t;
  }

  // Find what the crosshair points at.
  aim(camera) {
    const T = this.tool();
    camera.getWorldDirection(this._d);
    this._o.copy(camera.position);
    const reach = T.reach;
    const { field, props, discoveries } = this.ctx;
    // tycoon: only resource nodes and finds can be mined, never the terrain itself
    const th = this.ctx.nodesOnly ? null : field.raycast(this._o.x, this._o.y, this._o.z, this._d.x, this._d.y, this._d.z, reach);
    const ph = props.raycast(this._o, this._d, reach);
    const dh = discoveries.raycast(this._o, this._d, reach);
    let best = null;
    if (th) best = { kind: 'terrain', t: th.t, p: new THREE.Vector3(th.x, th.y, th.z) };
    if (ph && (!best || ph.t < best.t)) best = { kind: 'prop', t: ph.t, prop: ph.prop, p: this._o.clone().addScaledVector(this._d, ph.t) };
    if (dh && (!best || dh.t < best.t + 0.25)) best = { kind: 'discovery', t: dh.t, item: dh.item, p: this._o.clone().addScaledVector(this._d, dh.t) };
    if (best && best.kind === 'terrain') {
      field.normal(best.p.x, best.p.y, best.p.z, this._n);
      best.n = new THREE.Vector3(this._n.x, this._n.y, this._n.z);
      // material: sample just inside the surface
      best.mat = field.materialAt(best.p.x - this._n.x * 0.3, best.p.y - this._n.y * 0.3, best.p.z - this._n.z * 0.3);
    } else if (best) {
      best.n = this._d.clone().negate();
    }
    this.target = best;
    return best;
  }

  update(dt, mining, camera, viewModel) {
    this.cooldown -= dt;
    this.aim(camera);
    const T = this.tool();
    viewModel.active = mining && !!this.target;
    if (mining && this.cooldown <= 0) {
      if (viewModel.swing(T.cooldown * 0.98)) {
        this.cooldown = T.cooldown;
        viewModel.onImpact = () => this.impact(camera);
      }
    }
    // decay shake
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 4);
    const a = this.shakeAmt * this.shakeAmt;
    this.shake.set((Math.random() - 0.5) * 0.03 * a, (Math.random() - 0.5) * 0.03 * a, (Math.random() - 0.5) * 0.02 * a);
    // slowly heal untouched spots
    for (let i = this.spots.length - 1; i >= 0; i--) {
      const s = this.spots[i];
      s.age += dt;
      if (s.age > 45) this.spots.splice(i, 1);
    }
  }

  impact(camera) {
    const tgt = this.aim(camera);
    const T = this.tool();
    const { audio, effects, state } = this.ctx;
    if (!tgt) { audio.play('whoosh'); return; }
    state.stats.hits++;
    if (tgt.kind === 'prop') return this.hitProp(tgt, T);
    if (tgt.kind === 'discovery') return this.hitDiscovery(tgt);
    const M = MATERIALS[tgt.mat] || MATERIALS[MAT.ICE];
    if (M.hardness === Infinity) {
      audio.play('clang');
      effects.spawnParticles(tgt.p, tgt.n, 0xffd08a, 8, { speed: 4, size: 0.03, life: 0.25, gravity: 0.5, alpha: 1 });
      this.addShake(0.4);
      bus.emit('toast', { key: tgt.mat === MAT.FOUNDATION ? 'msg.foundation' : 'msg.bedrock', kind: 'warn', throttle: 'hard' });
      return;
    }
    // find / create damage spot
    let spot = null;
    for (const s of this.spots) {
      const dx = s.x - tgt.p.x, dy = s.y - tgt.p.y, dz = s.z - tgt.p.z;
      if (dx * dx + dy * dy + dz * dz < SPOT_RADIUS * SPOT_RADIUS) { spot = s; break; }
    }
    if (!spot) { spot = { x: tgt.p.x, y: tgt.p.y, z: tgt.p.z, dmg: 0, mat: tgt.mat, age: 0 }; this.spots.push(spot); }
    spot.age = 0;
    spot.mat = tgt.mat;
    spot.dmg += T.power;
    const ratio = spot.dmg / M.hardness;
    const chipColor = M.color ? new THREE.Color(M.color[0], M.color[1], M.color[2]).lerp(new THREE.Color(1, 1, 1), 0.35) : new THREE.Color(0xddeeff);
    if (ratio >= 1) {
      this.breakTerrain(tgt, T, M);
      this.spots.splice(this.spots.indexOf(spot), 1);
    } else {
      // progressive damage: crack decal + chips + tiny dent
      const stage = ratio < 0.34 ? 0 : ratio < 0.67 ? 1 : 2;
      effects.crack(tgt.p, tgt.n, stage, 0.55 + ratio * 0.55 + T.radius * 0.2);
      effects.spawnParticles(tgt.p, tgt.n, chipColor, 10, { speed: 3, size: 0.05, life: 0.6 });
      effects.spawnFragments(tgt.p, tgt.n, chipColor, 2, 0.035, 2.5);
      if (tgt.mat === MAT.SNOW) effects.spawnParticles(tgt.p, tgt.n, 0xffffff, 14, { speed: 1.5, size: 0.14, life: 1.1, gravity: 0.15, alpha: 0.6 });
      this.carve(tgt.p.x - tgt.n.x * 0.05, tgt.p.y - tgt.n.y * 0.05, tgt.p.z - tgt.n.z * 0.05, 0.16 + T.radius * 0.06, tgt.p, tgt.n, T);
      audio.play('hit', { mat: M.sound, tool: T.sound, stage });
      this.addShake(0.25 + T.power * 0.05);
      this.ctx.haptic(10);
    }
  }

  breakTerrain(tgt, T, M) {
    const { effects, audio } = this.ctx;
    const c = { x: tgt.p.x - tgt.n.x * T.radius * 0.45, y: tgt.p.y - tgt.n.y * T.radius * 0.45, z: tgt.p.z - tgt.n.z * T.radius * 0.45 };
    const removed = this.carve(c.x, c.y, c.z, T.radius, tgt.p, tgt.n, T);
    effects.clearCracks(tgt.p, T.radius + 0.5);
    const col = new THREE.Color(M.color[0], M.color[1], M.color[2]).lerp(new THREE.Color(1, 1, 1), 0.2);
    const vol = Math.max(0.5, removed);
    effects.spawnFragments(tgt.p, tgt.n, col, Math.min(26, 8 + Math.round(vol * 5)), 0.07 + T.radius * 0.03, 4.5);
    effects.spawnParticles(tgt.p, tgt.n, 0xeaf6ff, 34, { speed: 3.5, size: 0.12, life: 1.2, gravity: 0.2, drag: 3, alpha: 0.55 });
    effects.spawnParticles(tgt.p, tgt.n, col, 20, { speed: 5, size: 0.05, life: 0.7 });
    if (M.w[2] > 0.5) effects.spawnParticles(tgt.p, tgt.n, 0x7fe9ff, 24, { speed: 4, size: 0.07, life: 1.4, gravity: -0.05, alpha: 1 });
    audio.play('break', { mat: M.sound, size: T.radius });
    this.addShake(0.7 + T.radius * 0.3);
    this.ctx.haptic(25);
    this.ctx.state.stats.broken++;
    bus.emit('broke', { mat: M.key });
  }

  // Carve the field, remesh, and convert removed solid volume into resource drops.
  carve(x, y, z, r, hitP, hitN, T) {
    const { field, chunks, state } = this.ctx;
    const removed = this.removed;
    removed.fill(0);
    const dirty = field.carve(x, y, z, r, removed);
    if (!dirty.length) return 0;
    (this.ctx.wstate || state.world).carves.push([+x.toFixed(2), +y.toFixed(2), +z.toFixed(2), +r.toFixed(2)]);
    chunks.markDirty(dirty);
    chunks.flush(12);
    let total = 0;
    for (let m = 1; m < removed.length; m++) {
      const v = removed[m];
      if (v <= 0) continue;
      total += v;
      const M = MATERIALS[m];
      if (!M) continue;
      for (const y of M.yields) {
        if (y.per) {
          this.carry[this.resSlot(y.res)] += v * y.per * T.yieldMul;
        } else if (y.chance && r > 0.4 && Math.random() < y.chance * Math.min(2, v)) {
          this.ctx.pickups.spawn(y.res, y.n || 1, hitP, hitN);
        }
      }
    }
    // emit whole units
    for (let i = 0; i < this.slots.length; i++) {
      const n = Math.floor(this.carry[i]);
      if (n >= 1) {
        this.carry[i] -= n;
        // split into a few visible chunks
        let left = n;
        const parts = Math.min(4, left);
        for (let k = 0; k < parts; k++) {
          const a = k === parts - 1 ? left : Math.ceil(n / parts);
          left -= a;
          if (a > 0) this.ctx.pickups.spawn(this.slots[i], a, hitP, hitN);
        }
      }
    }
    // sliding objects / colliders may have lost support: notify discoveries
    this.ctx.discoveries.onExcavate(x, y, z, r);
    return total;
  }

  resSlot(res) {
    if (!this.slots) this.slots = [];
    let i = this.slots.indexOf(res);
    if (i < 0) { i = this.slots.length; this.slots.push(res); }
    return i;
  }

  hitProp(tgt, T) {
    const { props, effects, audio, pickups } = this.ctx;
    const p = tgt.prop;
    const P = PROPS[p.type];
    const broke = props.damage(p, T.power);
    const col = new THREE.Color(P.frag);
    if (!broke) {
      effects.spawnParticles(tgt.p, tgt.n, col, 12, { speed: 3, size: 0.05, life: 0.6 });
      effects.spawnFragments(tgt.p, tgt.n, col, 3, 0.04, 2.5);
      audio.play('hit', { mat: P.sound, tool: T.sound, stage: Math.min(2, Math.floor((p.dmg / p.hp) * 3)) });
      this.addShake(0.25 + T.power * 0.05);
      this.ctx.haptic(10);
      return;
    }
    const center = new THREE.Vector3(p.x, p.y + P.h * 0.5 * p.s, p.z);
    effects.spawnFragments(center, { x: 0, y: 0.6, z: 0 }, col, 30, 0.09 * p.s, 4.5);
    effects.spawnParticles(center, { x: 0, y: 0.5, z: 0 }, 0xeaf6ff, 40, { speed: 4, size: 0.13, life: 1.2, gravity: 0.2, alpha: 0.5 });
    if (p.type !== 'mineral_rock') effects.spawnParticles(center, { x: 0, y: 0.5, z: 0 }, col, 30, { speed: 3, size: 0.07, life: 1.5, gravity: -0.05, alpha: 1 });
    for (const [res, a, b, chance] of P.yields) {
      if (chance && Math.random() > chance) continue;
      const n = Math.round((a + Math.random() * (b - a)) * T.yieldMul * (0.8 + p.s * 0.25));
      for (let k = 0; k < Math.min(3, n); k++) pickups.spawn(res, Math.ceil(n / Math.min(3, n)), center, { x: (Math.random() - 0.5), y: 0.5, z: (Math.random() - 0.5) });
    }
    audio.play('break', { mat: P.sound, size: 1.2 });
    this.addShake(0.9);
    this.ctx.haptic(30);
    this.ctx.state.stats.broken++;
    this.ctx.onPropsChanged();
    bus.emit('broke', { prop: p.type });
  }

  hitDiscovery(tgt) {
    const { audio, effects } = this.ctx;
    const it = tgt.item;
    // finds sit inside an ice mound that takes a few blows to crack open
    it.hp = (it.hp ?? 5) - this.tool().power;
    effects.spawnParticles(tgt.p, tgt.n, 0xdff2ff, 14, { speed: 3, size: 0.06, life: 0.6 });
    effects.spawnFragments(tgt.p, tgt.n, 0xbfe6ff, 4, 0.06, 3);
    if (it.hp > 0) { audio.play('hit', { mat: 'crystal', tool: this.tool().sound, stage: 1 }); this.addShake(0.3); if (it.mound) it.mound.scale.multiplyScalar(0.93); return; }
    effects.spawnParticles(tgt.p, tgt.n, 0xffe2a8, 40, { speed: 2.5, size: 0.09, life: 1.6, gravity: -0.1, alpha: 1 });
    audio.play('discover');
    this.ctx.haptic(40);
    this.ctx.discoveries.collect(it);
  }

  addShake(a) { this.shakeAmt = Math.min(1.4, this.shakeAmt + a); }

  // Replay saved excavation on load (no drops).
  static replay(field, carves) {
    for (const c of carves) field.carve(c[0], c[1], c[2], c[3], null);
  }
}
