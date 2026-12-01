// Laboratory research: one project at a time, runs on real time (also while the game is closed).
import { RESEARCH } from '../data/research.js';
import { bus } from '../core/events.js';

export class Research {
  constructor(state, eco) {
    this.s = state;
    this.eco = eco;
    state.research ||= { done: {}, current: null };
    this.r = state.research;
  }
  isDone(id) { return !!this.r.done[id]; }
  available(id) { return !this.isDone(id) && RESEARCH[id].req.every((q) => this.isDone(q)); }
  bonus(key) { let b = 0; for (const id in this.r.done) b += RESEARCH[id]?.effect?.[key] || 0; return b; }
  unlocked(flag) { for (const id in this.r.done) if (RESEARCH[id]?.unlock === flag) return true; return false; }
  speed() { return 1 + (this.eco.level('lab') - 1) * 0.5; }
  start(id) {
    if (!this.eco.level('lab') || this.r.current || !this.available(id)) return false;
    if (!this.eco.pay(RESEARCH[id].cost)) return false;
    this.r.current = { id, progress: 0, last: Date.now() };
    bus.emit('research', { started: id });
    return true;
  }
  tick(now = Date.now()) {
    const c = this.r.current;
    if (!c) return null;
    const dt = Math.min(8 * 3600, (now - c.last) / 1000);
    c.last = now;
    c.progress += (dt * this.speed()) / RESEARCH[c.id].time;
    if (c.progress >= 1) {
      this.r.done[c.id] = now;
      this.r.current = null;
      bus.emit('research', { done: c.id });
      return c.id;
    }
    return null;
  }
}
