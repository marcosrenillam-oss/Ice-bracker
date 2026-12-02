// Living creatures around the player: spawning by zone, behaviours, bosses and their attack patterns.
import * as THREE from 'three';
import { SPECIES, BOSSES, ZONES, WORLD_HALF_W } from './data.js';
import { buildShape, creatureMesh, glowTexture } from './models.js';
import { zoneAt, wallX } from './Ocean.js';

const geoCache = {};
const shapeGeo = (key, def) => (geoCache[key] ||= buildShape(def.shape, def));

export class Fauna {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.boss = null;
    this.target = 58;
    this.tmp = new THREE.Vector3();
  }

  clear() { for (const n of this.list) this.removeMesh(n); this.list = []; this.boss = null; }

  removeMesh(n) { this.scene.remove(n.mesh); if (n.halo) this.scene.remove(n.halo); n.mesh.material.dispose(); }

  // Pick a species for depth y. Predators get more common the deeper you go inside each zone.
  pick(zone, y) {
    const k = THREE.MathUtils.clamp((zone.top - y) / (zone.top - zone.bottom), 0, 1);
    const w = zone.fauna.map(([id, wt]) => wt * (SPECIES[id].behaviour === 'hunter' ? 0.15 + k * 1.6 : 1));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return zone.fauna[i][0]; }
    return zone.fauna[0][0];
  }

  spawn(id, x, y, opts = {}) {
    const def = opts.boss ? BOSSES[id] : SPECIES[id];
    const size = def.size * (opts.boss ? 1 : 0.8 + Math.random() * 0.45) * (opts.scale || 1);
    const mesh = creatureMesh(shapeGeo((opts.boss ? 'B_' : '') + id, def), def);
    mesh.scale.setScalar(size);
    mesh.position.set(x, y, opts.z ?? (Math.random() - 0.5) * 1.5);
    this.scene.add(mesh);
    const isJelly = def.shape === 'jelly';
    const u = mesh.userData.u;
    u.uAmp.value = isJelly ? 0.25 : def.shape === 'eel' ? 0.32 : 0.2;
    u.uFreq.value = isJelly ? 2.4 : 5 + Math.random() * 3;
    let halo = null;
    if (def.glow) {
      halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: def.glow, transparent: true, opacity: def.shape === 'orb' ? 0.9 : 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.scale.setScalar(size * (def.shape === 'orb' ? 5 : 4));
      this.scene.add(halo);
    }
    const hp = opts.boss ? def.hp * (opts.hpMul || 1) : Math.max(4, size * size * 18);
    const n = {
      id, def, boss: !!opts.boss, mesh, halo, size, hp, maxHp: hp,
      pos: mesh.position, vel: new THREE.Vector3((Math.random() - 0.5) * def.speed, (Math.random() - 0.5) * def.speed * 0.4, 0),
      heading: Math.random() < 0.5 ? 0 : Math.PI, timer: Math.random() * 3, cd: 0, flash: 0, puff: 0,
      attack: null, attackT: 0, nextAttack: 2.5, minion: !!opts.minion, home: y,
    };
    this.list.push(n);
    if (n.boss) this.boss = n;
    return n;
  }

  // Keep the population topped up around the player, spawning just outside the visible area.
  populate(player, floorY, view) {
    const alive = this.list.filter((n) => !n.boss).length;
    this.despawnR = Math.max(44, Math.hypot(view.hw, view.hh) * 2.2);
    for (let k = 0; k < 4 && alive + k < this.target; k++) {
      const a = Math.random() * Math.PI * 2;
      let x = player.pos.x + Math.cos(a) * (view.hw + 2 + Math.random() * 10);
      let y = player.pos.y + Math.sin(a) * (view.hh + 2 + Math.random() * 10);
      y = Math.min(-1.5, y);
      if (y < floorY + 1) continue;
      const lim = Math.abs(wallX(y, 1)) - 1.5;
      x = THREE.MathUtils.clamp(x, -lim, lim);
      if (Math.abs(x - player.pos.x) < view.hw + 1 && Math.abs(y - player.pos.y) < view.hh + 1) y = player.pos.y + (Math.random() < 0.5 ? 1 : -1) * (view.hh + 3 + Math.random() * 6);
      if (y > -1.5 || y < floorY + 1) continue;
      this.spawn(this.pick(zoneAt(y), y), x, y);
    }
  }

  // Initial population spread around the player (but not on top of it).
  fill(player, floorY, view, count = 36) {
    for (let k = 0; k < count; k++) {
      const y = THREE.MathUtils.clamp(player.pos.y + (Math.random() * 2 - 1) * (view.hh + 10), floorY + 1, -1.5);
      const lim = Math.abs(wallX(y, 1)) - 1.5;
      const x = (Math.random() * 2 - 1) * lim;
      if (Math.hypot(x - player.pos.x, y - player.pos.y) < 4) continue;
      this.spawn(this.pick(zoneAt(y), y), x, y);
    }
  }

  spawnBoss(zoneIdx, player, hpMul) {
    const Z = ZONES[zoneIdx];
    const b = this.spawn(Z.boss, 0, Z.bottom + 10, { boss: true, z: 0, hpMul });
    b.arena = { top: Z.bottom + 24, bottom: Z.bottom + 2 };
    b.nextAttack = 2;
    return b;
  }

  // AI and movement. ctx gives the player and callbacks for boss attacks.
  update(dt, ctx) {
    const P = ctx.player, t = ctx.time;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const n = this.list[i], d = n.def;
      const dx = P.pos.x - n.pos.x, dy = P.pos.y - n.pos.y, dist = Math.hypot(dx, dy) || 1;
      // despawn far creatures (never bosses)
      if (!n.boss && dist > (this.despawnR || 48)) { this.removeMesh(n); this.list.splice(i, 1); continue; }
      n.timer -= dt; n.cd -= dt; n.flash = Math.max(0, n.flash - dt * 4);
      const bigger = n.size > P.size * 0.82;
      const sense = 7 + n.size * 2 + ctx.lure;
      let want = null, speed = d.speed;
      const beh = n.boss ? 'boss' : d.behaviour;
      switch (beh) {
        case 'drift': if (n.timer < 0) { n.timer = 2 + Math.random() * 3; n.vel.set((Math.random() - 0.5), (Math.random() - 0.5) * 0.6, 0).multiplyScalar(d.speed); } break;
        case 'school': case 'flee': case 'wander': case 'spiky': case 'armored':
          if (!bigger && dist < sense && beh !== 'spiky' && beh !== 'armored') { want = this.tmp.set(-dx, -dy, 0).normalize(); speed *= 1.3; }
          else if (n.timer < 0) { n.timer = 1.5 + Math.random() * 3; const a = Math.random() * Math.PI * 2; n.wander = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.5, 0); }
          if (!want && n.wander) want = n.wander;
          if (beh === 'spiky') n.puff = THREE.MathUtils.lerp(n.puff, dist < 4 + n.size * 2 ? 1 : 0, dt * 4);
          break;
        case 'hunter':
          if (bigger && dist < sense + 4) { want = this.tmp.set(dx, dy, 0).normalize(); speed *= 1.1; }
          else if (!bigger && dist < sense) { want = this.tmp.set(-dx, -dy, 0).normalize(); speed *= 1.2; }
          else if (n.timer < 0) { n.timer = 2 + Math.random() * 2; const a = Math.random() * Math.PI * 2; n.wander = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.4, 0); }
          if (!want && n.wander) want = n.wander;
          break;
        case 'jelly':
          n.vel.y = Math.sin(t * 1.3 + n.timer) * 0.5; n.vel.x *= 0.98; break;
        case 'lurker':
          if (bigger && dist < 5 + n.size) { want = this.tmp.set(dx, dy, 0).normalize(); speed *= 2.2; } else n.vel.multiplyScalar(0.95);
          break;
        case 'boss': want = this.bossBrain(n, dt, ctx, dx, dy, dist); speed = n.attack === 'lunge' || n.attack === 'charge' ? d.speed * (n.attack === 'charge' ? 2.6 : 2.0) : d.speed * 0.6; break;
        default: break;
      }
      if (want) n.vel.lerp(this.tmp.copy(want).multiplyScalar(speed), Math.min(1, dt * (n.boss ? 3 : 2)));
      // lure from the player's photophores pulls small prey in
      if (!bigger && ctx.lure > 0 && dist < ctx.lure * 1.6 && !n.boss) n.vel.addScaledVector(this.tmp.set(dx, dy, 0).normalize(), dt * 3);
      n.pos.addScaledVector(n.vel, dt);
      // stay in the water column
      const lim = Math.abs(wallX(n.pos.y, n.pos.x > 0 ? 1 : -1)) - n.size - 0.5;
      if (Math.abs(n.pos.x) > lim) { n.pos.x = Math.sign(n.pos.x) * lim; n.vel.x *= -0.6; if (n.wander) n.wander.x *= -1; }
      if (n.pos.y > -1 - n.size * 0.5) { n.pos.y = -1 - n.size * 0.5; n.vel.y = -Math.abs(n.vel.y); }
      if (n.pos.y < ctx.floorY + n.size) { n.pos.y = ctx.floorY + n.size; n.vel.y = Math.abs(n.vel.y); }
      if (n.arena) n.pos.y = THREE.MathUtils.clamp(n.pos.y, n.arena.bottom + n.size * 0.5, n.arena.top);
      // orientation: face the direction of travel, keep the belly down
      const v = n.vel;
      if (d.shape !== 'jelly' && d.shape !== 'orb' && Math.hypot(v.x, v.y) > 0.15) {
        const target = Math.atan2(v.y, v.x);
        let diff = target - n.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        n.heading += diff * Math.min(1, dt * 5);
      }
      const flip = Math.cos(n.heading) < 0 ? -1 : 1;
      const pz = 1 + n.puff * 0.5;
      n.mesh.rotation.set(0, 0, d.shape === 'jelly' || d.shape === 'orb' ? 0 : n.heading);
      n.mesh.scale.set(n.size * pz, n.size * pz * flip, n.size * pz);
      const u = n.mesh.userData.u;
      u.uFlash.value = n.flash;
      u.uFreq.value = d.shape === 'jelly' ? 2.4 : 4 + Math.hypot(v.x, v.y) * 1.5;
      if (n.halo) { n.halo.position.set(n.pos.x, n.pos.y, n.pos.z - 0.3); n.halo.material.opacity = (d.shape === 'orb' ? 0.7 : 0.35) * (0.8 + 0.2 * Math.sin(t * 2 + n.timer)); }
    }
  }

  // Boss behaviour: choose an attack, telegraph it, execute it.
  bossBrain(b, dt, ctx, dx, dy, dist) {
    const d = b.def;
    b.nextAttack -= dt;
    if (b.attack) {
      b.attackT -= dt;
      if (b.attack === 'lunge' || b.attack === 'charge') {
        if (!b.dir) b.dir = new THREE.Vector3(dx, dy, 0).normalize();
        if (b.attackT <= 0) { b.attack = null; b.dir = null; }
        return b.dir;
      }
      if (b.attack === 'lure') { ctx.pull(b.pos, 3.5); if (b.attackT <= 0) b.attack = null; return new THREE.Vector3(dx, dy, 0).normalize().multiplyScalar(0.3); }
      if (b.attackT <= 0) b.attack = null;
      return null;
    }
    if (b.nextAttack <= 0) {
      const a = d.attacks[Math.floor(Math.random() * d.attacks.length)];
      b.attack = a; b.nextAttack = 2.2 + Math.random() * 1.6;
      ctx.telegraph(b, a);
      if (a === 'lunge') b.attackT = 0.9;
      if (a === 'charge') b.attackT = 1.3;
      if (a === 'summon') { b.attackT = 0.4; ctx.summon(b); }
      if (a === 'pulse') { b.attackT = 0.6; ctx.pulse(b); }
      if (a === 'ink') { b.attackT = 0.5; ctx.ink(b); }
      if (a === 'lure') b.attackT = 2.2;
      return null;
    }
    // circle the player at a menacing distance
    const orbit = new THREE.Vector3(dx, dy, 0).normalize();
    const side = new THREE.Vector3(-orbit.y, orbit.x, 0);
    return dist > b.size * 3 ? orbit.add(side.multiplyScalar(0.5)).normalize() : side;
  }

  remove(n) { const i = this.list.indexOf(n); if (i >= 0) this.list.splice(i, 1); this.removeMesh(n); if (this.boss === n) this.boss = null; }
}

export { WORLD_HALF_W };
