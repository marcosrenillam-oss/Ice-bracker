// Worker management: hiring, jobs, skills, training and automated output (also while away).
import { JOBS, FIRST_NAMES, LAST_NAMES, JACKETS, SKINS, XP_PER_LEVEL, TRAIN_COST, MAX_LEVEL, hireCost } from '../data/workers.js';
import { BUILDINGS } from '../data/buildings.js';
import { bus } from '../core/events.js';

const CANDIDATE_REFRESH = 10 * 60 * 1000;
const OFFLINE_CAP = 8 * 3600;

export class Workers {
  constructor(state, eco) {
    this.s = state;
    this.eco = eco;
    state.workers ||= { list: [], candidates: [], next: 0, seq: 1, last: Date.now(), carry: {} };
    this.w = state.workers;
    this.updateBoosts();
  }

  capacity() { const l = this.eco.level('barracks'); return l ? BUILDINGS.barracks.effect[l - 1] : 0; }
  productivity(w) { return 1 + (w.level - 1) * 0.3 + (w.talent || 0); }
  nextHireCost() { return hireCost(this.w.list.length); }

  makeCandidate() {
    const r = Math.random;
    const pick = (a) => a[Math.floor(r() * a.length)];
    return {
      id: this.w.seq++,
      name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
      jacket: pick(JACKETS), skin: pick(SKINS), helmet: r() < 0.5 ? 0xe07a26 : 0xf0c030,
      job: pick(['miner', 'miner', 'transporter', 'explorer', 'technician']),
      level: r() < 0.15 ? 2 : 1,
      talent: Math.round(r() * 15) / 100, // 0-15% innate bonus
      xp: 0,
    };
  }

  refreshCandidates(now = Date.now(), force = false) {
    if (force || now >= this.w.next || !this.w.candidates.length) {
      this.w.candidates = [this.makeCandidate(), this.makeCandidate(), this.makeCandidate()];
      this.w.next = now + CANDIDATE_REFRESH;
    }
  }

  hire(id) {
    if (this.w.list.length >= this.capacity()) return 'full';
    const i = this.w.candidates.findIndex((c) => c.id === id);
    if (i < 0) return false;
    if (!this.eco.pay({ coins: this.nextHireCost() })) return 'money';
    const c = this.w.candidates.splice(i, 1)[0];
    c.hiredAt = Date.now();
    this.w.list.push(c);
    this.w.candidates.push(this.makeCandidate());
    this.updateBoosts();
    bus.emit('workers', { hired: c });
    return true;
  }

  canDoJob(job) {
    const req = JOBS[job].requires;
    if (!req) return true;
    for (const k in req) if (this.eco.level(k) < req[k]) return false;
    return true;
  }

  assign(id, job) {
    const w = this.w.list.find((x) => x.id === id);
    if (!w || !JOBS[job] || !this.canDoJob(job)) return false;
    w.job = job;
    this.updateBoosts();
    bus.emit('workers', { assigned: w });
    return true;
  }

  canTrain(w) { return w.level < MAX_LEVEL && w.xp >= XP_PER_LEVEL[w.level]; }
  trainCost(w) { return w.level < MAX_LEVEL ? { coins: TRAIN_COST[w.level] } : undefined; }
  train(id) {
    const w = this.w.list.find((x) => x.id === id);
    if (!w || !this.canTrain(w)) return false;
    if (!this.eco.pay(this.trainCost(w))) return false;
    w.level++;
    this.updateBoosts();
    bus.emit('workers', { trained: w });
    return true;
  }

  updateBoosts() {
    let haul = 0, machines = 0;
    for (const w of this.w.list) {
      if (w.away) continue;
      if (w.job === 'transporter') haul += JOBS.transporter.value * this.productivity(w);
      if (w.job === 'technician') machines += JOBS.technician.value * this.productivity(w);
    }
    this.haul = haul;
    this.eco.machineBoost = machines;
  }

  // Output per minute for UI.
  rates() {
    const out = {};
    for (const w of this.w.list) {
      const J = JOBS[w.job];
      if (!J.out || w.away) continue;
      for (const r in J.out) out[r] = (out[r] || 0) + J.out[r] * this.productivity(w) * (1 + this.haul);
    }
    return out;
  }

  // Advance work by dt seconds. Output goes to storage (needs storage space).
  tick(dt) {
    if (!this.w.list.length || !this.eco.level('storage')) return {};
    dt = Math.min(dt, OFFLINE_CAP);
    const made = {};
    const carry = this.w.carry;
    const room = () => this.eco.storageCap() - this.eco.total('storage');
    for (const w of this.w.list) {
      if (w.away) continue;
      const J = JOBS[w.job];
      const p = this.productivity(w);
      if (room() <= 0) break;
      w.xp = (w.xp || 0) + dt;
      if (J.out) {
        for (const r in J.out) {
          carry[r] = (carry[r] || 0) + (J.out[r] / 60) * p * (1 + this.haul) * dt;
        }
      } else if (J.finds) {
        w.explore = (w.explore || 0) + dt * p;
        while (w.explore >= J.every) {
          w.explore -= J.every;
          const [res, a, b] = J.finds[Math.floor(Math.random() * J.finds.length)];
          carry[res] = (carry[res] || 0) + Math.round(a + Math.random() * (b - a)) * (1 + this.haul);
        }
      }
    }
    for (const r in carry) {
      const n = Math.floor(carry[r]);
      if (n >= 1) {
        const took = this.eco.add(r, n, 'storage');
        carry[r] -= n;
        if (took) made[r] = (made[r] || 0) + took;
      }
    }
    if (Object.keys(made).length) this.eco.runAutoSell();
    return made;
  }

  // Catch up work done while the game was closed.
  catchUp(now = Date.now()) {
    const dt = Math.max(0, (now - (this.w.last || now)) / 1000);
    this.w.last = now;
    return dt > 2 ? this.tick(dt) : {};
  }
}
