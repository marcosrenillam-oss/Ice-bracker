// Expeditions: send crew (and optionally a vehicle) to a region on a mission. They run in real time,
// also while the game is closed, and are never required to progress.
import { REGIONS } from '../data/regions.js';
import { COLLECTION } from '../data/collection.js';
import { RESOURCES } from '../data/resources.js';
import { bus } from '../core/events.js';

export const MISSIONS = {
  extraction:  { time: 240, desc: 'res' },
  minerals:    { time: 300, desc: 'min' },
  fossils:     { time: 360, desc: 'fos' },
  archaeology: { time: 480, desc: 'arc' },
  research:    { time: 300, desc: 'sci' },
  territory:   { time: 600, desc: 'ter' },
};
export const MISSION_ORDER = Object.keys(MISSIONS);

export class Expeditions {
  constructor(state, eco, game) {
    this.s = state;
    this.eco = eco;
    this.g = game;
    state.expeditions ||= { active: [], log: [], seq: 1 };
    this.e = state.expeditions;
  }
  slots() { const l = this.eco.level('expedition'); return l ? l + (this.g.researchBonus('slots') || 0) : 0; }
  busyWorkers() { const b = new Set(); for (const x of this.e.active) for (const w of x.workers) b.add(w); return b; }
  busyVehicles() { return new Set(this.e.active.map((x) => x.vehicle).filter(Boolean)); }

  validDestinations(type) {
    const out = [];
    for (const id in REGIONS) {
      const unlocked = !!this.s.unlocked?.[id];
      if (type === 'territory') { if (!unlocked && this.g.regionRequirementsMet(id)) out.push(id); }
      else if (unlocked) out.push(id);
    }
    return out;
  }

  duration(type, nWorkers, vehicle) {
    let t = MISSIONS[type].time * (1 - (this.g.researchBonus('expedition') || 0)) / (1 + 0.15 * (nWorkers - 1));
    if (vehicle) t *= vehicle === 'crawler' ? 0.6 : 0.8;
    return Math.round(t);
  }

  start({ dest, type, workers, vehicle }) {
    if (this.e.active.length >= this.slots()) return 'slots';
    if (!workers.length) return 'workers';
    if (!this.validDestinations(type).includes(dest)) return 'dest';
    const busy = this.busyWorkers();
    if (workers.some((w) => busy.has(w))) return 'workers';
    const exp = { id: this.e.seq++, dest, type, workers: [...workers], vehicle: vehicle || null, start: Date.now(), dur: this.duration(type, workers.length, vehicle) };
    this.e.active.push(exp);
    for (const w of this.s.workers.list) if (workers.includes(w.id)) w.away = exp.id;
    bus.emit('expeditions', { started: exp });
    return true;
  }

  progress(x, now = Date.now()) { return Math.min(1, (now - x.start) / (x.dur * 1000)); }

  // Resolve finished expeditions; rewards go straight to storage.
  tick(now = Date.now()) {
    const finished = [];
    for (const x of [...this.e.active]) {
      if (this.progress(x, now) < 1) continue;
      this.e.active.splice(this.e.active.indexOf(x), 1);
      for (const w of this.s.workers.list) if (w.away === x.id) { delete w.away; w.xp = (w.xp || 0) + x.dur; }
      const rewards = this.rewards(x);
      this.e.log.unshift({ ...x, rewards, at: now });
      this.e.log.length = Math.min(this.e.log.length, 8);
      finished.push({ ...x, rewards });
    }
    if (finished.length) bus.emit('expeditions', { finished });
    return finished;
  }

  rewards(x) {
    const R = REGIONS[x.dest];
    const crew = x.workers.length;
    const power = crew * (1 + (x.vehicle ? 0.5 : 0));
    const res = {};
    const give = (r, n) => { n = Math.max(1, Math.round(n)); const t = this.eco.add(r, n, 'storage'); if (t) res[r] = (res[r] || 0) + t; };
    const scale = (r) => 160 / RESOURCES[r].value;
    const out = { res, item: null, unlocked: null, coins: 0 };
    if (x.type === 'extraction') for (const r of R.resources.slice(0, 2)) give(r, scale(r) * power * (0.8 + Math.random() * 0.5));
    if (x.type === 'minerals') { give('mineral', 8 * power); if (Math.random() < 0.7) give('gold', 1.5 * power); give(R.resources.includes('rare_crystal') ? 'rare_crystal' : 'crystal_frag', 2 * power); }
    if (x.type === 'fossils') { give('fossil_frag', 2.5 * power); give('ancient_ice', 4 * power); }
    if (x.type === 'research') {
      give('fossil_frag', power); give('rare_crystal', power * 0.6);
      const cur = this.s.research?.current;
      if (cur) cur.progress = Math.min(0.99, cur.progress + 0.25 * crew);
    }
    if (x.type === 'archaeology') {
      const pool = Object.keys(COLLECTION).filter((id) => COLLECTION[id].region === x.dest && !this.s.collection[id]);
      if (pool.length && Math.random() < Math.min(0.9, 0.35 + 0.15 * crew)) {
        out.item = pool[Math.floor(Math.random() * pool.length)];
        this.eco.discover(out.item);
      } else give('fossil_frag', 2 * power);
    }
    if (x.type === 'territory') { this.s.unlocked[x.dest] = Date.now(); out.unlocked = x.dest; }
    return out;
  }
}
