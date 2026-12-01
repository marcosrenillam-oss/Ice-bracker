// Visible crew: stylised characters that walk to their job sites and animate their work.
// They are presentation only (output is computed by the Workers system), so they never carve terrain.
import * as THREE from 'three';
import { BUILDINGS, PRODUCERS } from '../data/buildings.js';
import { JOBS } from '../data/workers.js';

const SPEED = 1.7;

export function buildCharacter(w) {
  const g = new THREE.Group();
  const jacket = new THREE.MeshStandardMaterial({ color: w.jacket, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c222b, roughness: 0.8 });
  const skin = new THREE.MeshStandardMaterial({ color: w.skin, roughness: 0.7 });
  const helmet = new THREE.MeshStandardMaterial({ color: w.helmet, roughness: 0.5, metalness: 0.2 });
  const vest = new THREE.MeshStandardMaterial({ color: JOBS[w.job].color, roughness: 0.6, emissive: JOBS[w.job].color, emissiveIntensity: 0.15 });
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.18), dark);
    m.position.y = -0.36; leg.add(m);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.26), dark);
    boot.position.set(0, -0.72, 0.04); leg.add(boot);
    leg.position.set(s * 0.11, 0.8, 0);
    g.add(leg); legs.push(leg);
  }
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 4, 10), jacket);
  body.position.y = 1.18; body.scale.set(1, 1, 0.78); g.add(body);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.09, 12), vest);
  stripe.position.y = 1.12; stripe.scale.set(1, 1, 0.8); g.add(stripe);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skin);
  head.position.y = 1.7; g.add(head);
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), helmet);
  hat.position.y = 1.74; g.add(hat);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 14), helmet);
  brim.position.y = 1.74; g.add(brim);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.03), new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffd080, emissiveIntensity: 2 }));
  lamp.position.set(0, 1.82, 0.16); g.add(lamp);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.16), dark);
  pack.position.set(0, 1.22, -0.24); g.add(pack);
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.42, 3, 6), jacket);
    a.position.y = -0.26; arm.add(a);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd8641c }));
    glove.position.y = -0.52; arm.add(glove);
    arm.position.set(s * 0.32, 1.42, 0);
    g.add(arm); arms.push(arm);
  }
  // job prop held in the right hand
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa4ae, metalness: 0.8, roughness: 0.35 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2e });
  let prop = null;
  if (w.job === 'miner' || w.job === 'driller') {
    prop = new THREE.Group();
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6), wood); h.position.y = 0.2; prop.add(h);
    const hd = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.42, 5), steel); hd.rotation.z = Math.PI / 2; hd.position.y = 0.55; prop.add(hd);
    if (w.job === 'driller') { hd.material = new THREE.MeshStandardMaterial({ color: 0xf0a030, metalness: 0.4 }); hd.scale.set(2, 1, 2); }
    prop.position.set(0, -0.52, 0.06); prop.rotation.x = Math.PI / 2;
  } else if (w.job === 'transporter') {
    prop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.36), new THREE.MeshStandardMaterial({ color: 0x8fd0ff, roughness: 0.2, emissive: 0x103050, transparent: true, opacity: 0.9 }));
    prop.position.set(-0.32, -0.45, 0.25);
  } else if (w.job === 'technician') {
    prop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.06), steel);
    prop.position.set(0, -0.6, 0.05);
  } else if (w.job === 'explorer') {
    prop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.4, 6), wood);
    prop.position.set(0, -0.3, 0.05);
  }
  if (prop) arms[1].add(prop);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData = { legs, arms, prop };
  return g;
}

export class WorkerAgents {
  constructor(scene, field, base, effects) {
    this.scene = scene;
    this.field = field;
    this.base = base; // world base { x, y, z, r }
    this.effects = effects;
    this.agents = new Map();
    this.group = new THREE.Group();
    scene.add(this.group);
    this.sites = this.findMiningSites();
  }

  // Ice faces just outside the base plateau that miners can work on.
  findMiningSites() {
    const f = this.field, B = this.base;
    const out = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      for (let r = B.r + 3; r < B.r + 22; r += 0.75) {
        const x = B.x + Math.cos(a) * r, z = B.z + Math.sin(a) * r;
        const y = f.heightAt(x, z);
        if (y < 0) break;
        if (y > B.y + 2.2) {
          // step back to the last walkable spot in front of the face
          const bx = B.x + Math.cos(a) * (r - 1.2), bz = B.z + Math.sin(a) * (r - 1.2);
          const by = f.heightAt(bx, bz);
          if (Math.abs(by - B.y) < 3) out.push({ x: bx, y: by, z: bz, face: a });
          break;
        }
      }
    }
    return out.length ? out : [{ x: B.x + B.r + 2, y: B.y, z: B.z, face: 0 }];
  }

  world(lx, lz) { return new THREE.Vector3(this.base.x + lx, this.base.y, this.base.z + lz); }
  buildingFront(id) {
    const [x, z] = BUILDINGS[id].pos;
    const rot = Math.atan2(-x, -z);
    const d = BUILDINGS[id].size[1] / 2 + 1.6;
    return this.world(x + Math.sin(rot) * d, z + Math.cos(rot) * d);
  }

  sync(list, eco) {
    list = list.filter((w) => !w.away);
    const ids = new Set(list.map((w) => w.id));
    for (const [id, a] of this.agents) if (!ids.has(id)) { this.group.remove(a.obj); this.agents.delete(id); }
    list.forEach((w, i) => {
      let a = this.agents.get(w.id);
      if (a && a.job !== w.job) { this.group.remove(a.obj); this.agents.delete(w.id); a = null; }
      if (!a) {
        const obj = buildCharacter(w);
        const start = this.buildingFront('barracks');
        start.x += (i % 3) - 1; start.z += Math.floor(i / 3) * 0.8;
        obj.position.copy(start);
        this.group.add(obj);
        a = { w, obj, job: w.job, state: 'idle', t: Math.random() * 2, target: null, phase: Math.random() * 6, site: this.sites[(w.id * 7) % this.sites.length], leg: 0 };
        this.agents.set(w.id, a);
      }
      a.w = w;
    });
    this.eco = eco;
  }

  pickTarget(a) {
    const job = a.job;
    const B = this.base;
    if (job === 'miner' || job === 'driller') {
      if (a.state === 'work' || a.state === 'idle') {
        if (Math.random() < 0.35 && this.eco?.level('storage')) return { p: this.buildingFront('storage'), next: 'deliver', dur: 2 };
        return { p: new THREE.Vector3(a.site.x, a.site.y, a.site.z), next: 'work', dur: 18 + Math.random() * 12, face: a.site.face };
      }
      return { p: new THREE.Vector3(a.site.x, a.site.y, a.site.z), next: 'work', dur: 20, face: a.site.face };
    }
    if (job === 'transporter') {
      const machines = PRODUCERS.filter((id) => this.eco?.level(id));
      const toStorage = a.state !== 'deliver';
      const id = toStorage || !machines.length ? 'storage' : machines[Math.floor(Math.random() * machines.length)];
      return { p: this.buildingFront(this.eco?.level(id) ? id : 'sales'), next: toStorage ? 'deliver' : 'load', dur: 2.5 };
    }
    if (job === 'technician') {
      const machines = PRODUCERS.filter((id) => this.eco?.level(id));
      const id = machines.length ? machines[Math.floor(Math.random() * machines.length)] : 'workshop';
      return { p: this.buildingFront(this.eco?.level(id) ? id : 'cabin'), next: 'fix', dur: 8 + Math.random() * 6 };
    }
    // explorer: out into the valley and back
    if (a.state === 'scout') return { p: this.buildingFront('barracks'), next: 'idle', dur: 6 };
    const ang = Math.random() * Math.PI * 2, r = B.r + 12 + Math.random() * 30;
    const x = Math.min(150, Math.max(10, B.x + Math.cos(ang) * r)), z = Math.min(150, Math.max(10, B.z + Math.sin(ang) * r));
    return { p: new THREE.Vector3(x, this.field.heightAt(x, z), z), next: 'scout', dur: 10 };
  }

  update(dt, camPos) {
    for (const a of this.agents.values()) {
      const o = a.obj;
      const ud = o.userData;
      a.phase += dt;
      // far away agents update at low frequency and stay hidden beyond fog range
      const far = o.position.distanceToSquared(camPos) > 90 * 90;
      o.visible = !far;
      if (!a.target) { a.target = this.pickTarget(a); a.state = 'walk'; }
      if (a.state === 'walk') {
        const to = a.target.p;
        const dx = to.x - o.position.x, dz = to.z - o.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.25) {
          a.state = a.target.next; a.t = a.target.dur;
          if (a.target.face !== undefined) o.rotation.y = Math.atan2(Math.cos(a.target.face), Math.sin(a.target.face));
        } else {
          const step = Math.min(d, SPEED * dt);
          o.position.x += (dx / d) * step; o.position.z += (dz / d) * step;
          const gy = this.field.heightAt(o.position.x, o.position.z);
          if (gy > 0) { const ty = Math.min(gy, o.position.y + 0.5); o.position.y += (ty - o.position.y) * Math.min(1, dt * 10); }
          const want = Math.atan2(dx, dz);
          let diff = want - o.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          o.rotation.y += diff * Math.min(1, dt * 8);
          a.leg += dt * 9;
          const sw = Math.sin(a.leg) * 0.6;
          ud.legs[0].rotation.x = sw; ud.legs[1].rotation.x = -sw;
          ud.arms[0].rotation.x = -sw * 0.7; ud.arms[1].rotation.x = a.job === 'transporter' ? -1.2 : sw * 0.7;
        }
      } else {
        a.t -= dt;
        ud.legs[0].rotation.x *= 0.8; ud.legs[1].rotation.x *= 0.8;
        if (a.state === 'work') {
          // overhead strike loop
          const k = (a.phase * 1.4) % 1;
          ud.arms[1].rotation.x = k < 0.6 ? -2.6 * (k / 0.6) : -2.6 + 3.2 * ((k - 0.6) / 0.4);
          ud.arms[0].rotation.x = ud.arms[1].rotation.x * 0.8;
          if (!far && k > 0.95 && !a.hitDone) {
            a.hitDone = true;
            const p = o.position.clone().add(new THREE.Vector3(Math.sin(o.rotation.y) * 0.9, 1.0, Math.cos(o.rotation.y) * 0.9));
            this.effects.spawnParticles(p, { x: -Math.sin(o.rotation.y), y: 0.5, z: -Math.cos(o.rotation.y) }, a.job === 'driller' ? 0xffd08a : 0xd6efff, 8, { speed: 2.5, size: 0.06, life: 0.6 });
          }
          if (k < 0.5) a.hitDone = false;
        } else if (a.state === 'fix') {
          ud.arms[1].rotation.x = -1.3 + Math.sin(a.phase * 8) * 0.25;
          if (!far && Math.random() < dt * 1.5) {
            const p = o.position.clone().add(new THREE.Vector3(Math.sin(o.rotation.y) * 0.6, 1.1, Math.cos(o.rotation.y) * 0.6));
            this.effects.spawnParticles(p, { x: 0, y: 1, z: 0 }, 0xffc060, 6, { speed: 2, size: 0.03, life: 0.4 });
          }
        } else {
          ud.arms[0].rotation.x *= 0.9; ud.arms[1].rotation.x = a.job === 'transporter' ? -1.2 : ud.arms[1].rotation.x * 0.9;
        }
        if (a.t <= 0) { a.target = null; }
      }
      if (ud.prop && a.job === 'transporter') ud.prop.visible = a.state !== 'load' && (a.target?.next === 'deliver');
    }
  }

  clear() { for (const a of this.agents.values()) this.group.remove(a.obj); this.agents.clear(); }
}
