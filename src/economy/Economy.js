// Inventory (backpack / storage / collection), money, sales, auto-sale rules, contracts, production.
import { RESOURCES, RESOURCE_ORDER } from '../data/resources.js';
import { BUILDINGS, PRODUCERS, POWER_USE, BASE_GRID } from '../data/buildings.js';
import { COLLECTION } from '../data/collection.js';
import { TOOLS } from '../data/tools.js';
import { bus } from '../core/events.js';

const CONTRACT_REFRESH = 15 * 60 * 1000;
const OFFLINE_CAP = 8 * 3600 * 1000;

export function newState() {
  return {
    version: 2,
    createdAt: Date.now(),
    money: 25,
    backpack: {},
    storage: {},
    collection: {},
    seen: {},
    tools: ['basic_pickaxe'],
    tool: 'basic_pickaxe',
    buildings: { cabin: 1, sales: 1, storage: 0, workshop: 0, crusher: 0, purifier: 0, smelter: 0, barracks: 0 },
    region: 'valley', unlocked: { valley: true }, regions: {}, links: {}, research: { done: {}, current: null }, expeditions: { active: [], log: [], seq: 1 }, museumClaims: {},
    production: {},
    autoSell: { common_ice: { mode: 'keep', min: 0 } },
    contracts: { available: [], active: [], done: 0, nextRefresh: 0, seq: 1 },
    stats: { hits: 0, broken: 0, earned: 0, playTime: 0, collected: 0 },
    player: null,
    world: { carves: [], props: {}, pickups: [], places: {} },
    objectives: { step: 0 },
  };
}

export class Economy {
  constructor(state) { this.s = state; }

  // ---------------- inventory
  backpackCap() { return BUILDINGS.cabin.effect[(this.s.buildings.cabin || 1) - 1] + (this.cargoBonus || 0); }
  storageCap() { const l = this.s.buildings.storage; return l ? Math.round(BUILDINGS.storage.effect[l - 1] * (1 + this.rbonus('storage'))) : 0; }
  total(where) { let t = 0; const o = this.s[where]; for (const k in o) t += o[k]; return t; }
  count(res, where) {
    if (where) return this.s[where][res] || 0;
    return (this.s.backpack[res] || 0) + (this.s.storage[res] || 0);
  }
  backpackFree() { return Math.max(0, this.backpackCap() - this.total('backpack')); }
  add(res, n, where = 'backpack') {
    if (n <= 0) return 0;
    let take = n;
    if (where === 'backpack') take = Math.min(n, this.backpackFree());
    if (where === 'storage') take = Math.min(n, Math.max(0, this.storageCap() - this.total('storage')));
    if (take <= 0) return 0;
    this.s[where][res] = (this.s[where][res] || 0) + take;
    if (!this.s.seen[res]) { this.s.seen[res] = Date.now(); bus.emit('firstResource', res); }
    bus.emit('inventory');
    return take;
  }
  remove(res, n, where) {
    const have = this.s[where][res] || 0;
    const take = Math.min(have, n);
    if (take <= 0) return 0;
    this.s[where][res] = have - take;
    if (this.s[where][res] <= 0) delete this.s[where][res];
    bus.emit('inventory');
    return take;
  }
  // Remove from storage first, then backpack.
  consume(res, n) {
    let left = n;
    left -= this.remove(res, left, 'storage');
    if (left > 0) left -= this.remove(res, left, 'backpack');
    return n - left;
  }

  // ---------------- costs
  canAfford(cost) {
    if (!cost) return true;
    for (const k in cost) {
      if (k === 'coins') { if (this.s.money < cost.coins) return false; }
      else if (this.count(k) < cost[k]) return false;
    }
    return true;
  }
  pay(cost) {
    if (!this.canAfford(cost)) return false;
    for (const k in cost) {
      if (k === 'coins') this.s.money -= cost.coins;
      else this.consume(k, cost[k]);
    }
    bus.emit('money');
    return true;
  }
  earn(n, reason) {
    n = Math.round(n);
    this.s.money += n;
    this.s.stats.earned += n;
    bus.emit('money', { delta: n, reason });
  }

  // ---------------- sales
  priceMul() { return BUILDINGS.sales.effect[(this.s.buildings.sales || 1) - 1] * (this.level('export_port') >= BUILDINGS.export_port.levels.length ? BUILDINGS.export_port.effect[0] : 1); }
  price(res) { return Math.max(1, Math.round(RESOURCES[res].value * this.priceMul())); }
  sell(res, n, from) {
    const sold = this.remove(res, n, from);
    if (sold > 0) this.earn(sold * this.price(res), 'sale');
    return sold * this.price(res);
  }
  sellAll(from, filter = () => true) {
    let total = 0;
    for (const res of Object.keys(this.s[from])) if (filter(res)) total += this.sell(res, this.s[from][res], from);
    return total;
  }

  rule(res) { return this.s.autoSell[res] || { mode: 'keep', min: 0 }; }
  setRule(res, mode, min = 0) { this.s.autoSell[res] = { mode, min }; }

  // Move everything from the backpack into storage, then apply auto-sale rules. Returns summary.
  deposit() {
    const moved = {};
    let overflow = 0;
    for (const res of Object.keys(this.s.backpack)) {
      const n = this.s.backpack[res];
      const took = this.add(res, n, 'storage');
      if (took > 0) { this.remove(res, took, 'backpack'); moved[res] = took; }
      if (took < n) overflow += n - took;
    }
    const earned = this.runAutoSell();
    return { moved, earned, overflow };
  }

  runAutoSell() {
    let earned = 0;
    for (const res in this.s.autoSell) {
      const r = this.s.autoSell[res];
      if (r.mode !== 'sell') continue;
      const have = this.s.storage[res] || 0;
      const excess = have - (r.min || 0);
      if (excess > 0) earned += this.sell(res, excess, 'storage');
    }
    return earned;
  }

  // ---------------- collection
  discover(id) {
    if (this.s.collection[id]) return false;
    this.s.collection[id] = { at: Date.now() };
    this.s.stats.collected++;
    this.earn(COLLECTION[id].reward, 'discovery');
    bus.emit('inventory');
    return true;
  }

  // ---------------- buildings
  level(id) { return this.s.buildings[id] || 0; }
  nextCost(id) {
    const B = BUILDINGS[id];
    const l = this.level(id);
    return B.levels[l] ?? undefined; // undefined = max level, null = free/prebuilt
  }
  requirementsMet(id) {
    const req = BUILDINGS[id].requires;
    if (!req) return true;
    for (const k in req) {
      if (k === 'research') { if (!this.researchDone(req.research)) return false; }
      else if (this.level(k) < req[k]) return false;
    }
    return true;
  }
  upgrade(id) {
    const cost = this.nextCost(id);
    if (cost === undefined || !this.requirementsMet(id)) return false;
    if (!this.pay(cost)) return false;
    this.s.buildings[id] = this.level(id) + 1;
    if (PRODUCERS.includes(id) && !this.s.production[id]) this.s.production[id] = { progress: 0, made: 0, last: Date.now() };
    bus.emit('building', { id, level: this.s.buildings[id] });
    return true;
  }

  // ---------------- tools
  toolAvailable(id) {
    const T = TOOLS[id];
    if (!T.requires) return true;
    return this.level('workshop') >= T.requires.workshop;
  }
  buyTool(id) {
    if (this.s.tools.includes(id) || !this.toolAvailable(id)) return false;
    if (!this.pay(TOOLS[id].cost)) return false;
    this.s.tools.push(id);
    this.s.tool = id;
    bus.emit('tools', id);
    return true;
  }

  // ---------------- production (runs while away too)
  // ---------------- energy
  powerSupply() {
    const g = this.level('generator');
    return BASE_GRID + (g ? BUILDINGS.generator.effect[g - 1] : 0) * (1 + this.rbonus('grid'));
  }
  powerDemand() { let d = 0; for (const id of PRODUCERS) d += (POWER_USE[id] || 0) * this.level(id); return d; }
  powerRatio() { const d = this.powerDemand(); return d ? Math.min(1, this.powerSupply() / d) : 1; }
  rbonus(key) { return this.research ? this.research.bonus(key) : 0; }
  researchDone(id) { return !!this.s.research?.done?.[id]; }

  // ---------------- logistics: each machine sends its output to storage, to the sales chute or to another machine
  link(id) { return (this.s.links || {})[id] || 'storage'; }
  linkTargets(id) {
    const out = Object.keys(BUILDINGS[id].recipe.out)[0];
    const t = ['storage', 'sales'];
    for (const m of PRODUCERS) if (m !== id && this.level(m) && BUILDINGS[m].recipe.in[out]) t.push(m);
    return t;
  }
  setLink(id, target) {
    if (target !== 'storage' && !this.researchDone('in1')) return false;
    if (!this.linkTargets(id).includes(target)) return false;
    (this.s.links ||= {})[id] = target;
    bus.emit('links', { id, target });
    return true;
  }

  tickProduction(now = Date.now()) {
    const made = {};
    const ratio = this.powerRatio();
    const speedMul = (1 + (this.machineBoost || 0) + this.rbonus('machines')) * ratio;
    for (const id of PRODUCERS) {
      const l = this.level(id);
      if (!l) continue;
      const B = BUILDINGS[id];
      const P = (this.s.production[id] ||= { progress: 0, made: 0, last: now });
      P.buf ||= {};
      let dt = Math.min(OFFLINE_CAP, now - P.last) / 1000;
      P.last = now;
      if (dt <= 0) continue;
      const cycle = B.effect[l - 1] / Math.max(0.05, speedMul);
      P.progress += dt / cycle;
      const have = (r) => (P.buf[r] || 0) + (this.s.storage[r] || 0);
      const take = (r, n) => { const fromBuf = Math.min(P.buf[r] || 0, n); P.buf[r] = (P.buf[r] || 0) - fromBuf; if (n - fromBuf > 0) this.remove(r, n - fromBuf, 'storage'); };
      const target = this.link(id);
      while (P.progress >= 1) {
        let ok = true;
        for (const r in B.recipe.in) if (have(r) < B.recipe.in[r]) ok = false;
        if (ok && target === 'storage' && this.total('storage') >= this.storageCap()) ok = false;
        if (!ok) { P.progress = 0; break; }
        for (const r in B.recipe.in) take(r, B.recipe.in[r]);
        for (const r in B.recipe.out) {
          const n = B.recipe.out[r];
          if (target === 'sales') this.earn(n * this.price(r), 'sale');
          else if (target !== 'storage' && this.level(target)) { const T = this.s.production[target] ||= { progress: 0, made: 0, last: now }; T.buf ||= {}; T.buf[r] = (T.buf[r] || 0) + n; }
          else this.add(r, n, 'storage');
          made[r] = (made[r] || 0) + n;
        }
        P.made++;
        P.progress -= 1;
      }
      let has = true;
      for (const r in B.recipe.in) if (have(r) < B.recipe.in[r]) has = false;
      P.running = has;
      P.power = ratio;
    }
    // Great Glacier Drill: passive deep extraction once the project is complete
    if (this.level('great_drill') >= BUILDINGS.great_drill.levels.length) {
      const G = (this.s.production.great_drill ||= { last: now, carry: {} });
      const dt = Math.min(OFFLINE_CAP, now - (G.last || now)) / 3600000;
      G.last = now;
      for (const r in BUILDINGS.great_drill.output) {
        G.carry[r] = (G.carry[r] || 0) + BUILDINGS.great_drill.output[r] * dt * ratio;
        const n = Math.floor(G.carry[r]);
        if (n > 0) { G.carry[r] -= n; const t = this.add(r, n, 'storage'); if (t) made[r] = (made[r] || 0) + t; }
      }
    }
    if (Object.keys(made).length) {
      bus.emit('produced', made);
      this.runAutoSell();
    }
    return made;
  }

  // ---------------- contracts
  refreshContracts(now = Date.now(), force = false) {
    const C = this.s.contracts;
    if (!force && now < C.nextRefresh && C.available.length >= 3) return;
    if (now >= C.nextRefresh || force) {
      C.available = [];
      C.nextRefresh = now + CONTRACT_REFRESH;
    }
    while (C.available.length < 3) C.available.push(this.makeContract());
  }

  makeContract() {
    const C = this.s.contracts;
    // Only ask for things the player can actually obtain right now.
    const pool = ['common_ice'];
    const seen = this.s.seen;
    for (const r of ['pure_ice', 'crystal_frag', 'mineral', 'ancient_ice', 'fossil_frag', 'gold', 'rare_crystal']) if (seen[r]) pool.push(r);
    if (this.level('crusher')) pool.push('ice_block');
    if (this.level('purifier')) pool.push('premium_ice');
    if (this.level('smelter')) pool.push('metal_ingot');
    const res = pool[Math.floor(Math.random() * pool.length)];
    const R = RESOURCES[res];
    const scale = 1 + C.done * 0.08;
    const base = Math.max(3, Math.round((140 / R.value) * (0.6 + Math.random() * 0.8) * scale));
    const n = res === 'common_ice' ? Math.round(base / 5) * 5 : base;
    const reward = Math.round((n * R.value * (1.7 + Math.random() * 0.6)) / 5) * 5 + 20;
    return { id: C.seq++, res, n, reward };
  }

  acceptContract(id) {
    const C = this.s.contracts;
    if (C.active.length >= 3) return false;
    const i = C.available.findIndex((c) => c.id === id);
    if (i < 0) return false;
    C.active.push(C.available.splice(i, 1)[0]);
    C.available.push(this.makeContract());
    bus.emit('contracts');
    return true;
  }

  canDeliver(c) { return this.count(c.res) >= c.n; }
  deliverContract(id) {
    const C = this.s.contracts;
    const i = C.active.findIndex((c) => c.id === id);
    if (i < 0) return false;
    const c = C.active[i];
    if (!this.canDeliver(c)) return false;
    this.consume(c.res, c.n);
    C.active.splice(i, 1);
    C.done++;
    this.earn(c.reward, 'contract');
    bus.emit('contracts', { completed: c });
    return c;
  }
  abandonContract(id) {
    const C = this.s.contracts;
    const i = C.active.findIndex((c) => c.id === id);
    if (i >= 0) { C.active.splice(i, 1); bus.emit('contracts'); }
  }
}

export { RESOURCE_ORDER };
