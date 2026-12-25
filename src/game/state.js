// Persistent player state plus the helpers that read and change it.
import { starterHouse } from './furniture.js';
import { loadSave, writeSave } from '../engine/save.js';
import { INGREDIENTS, RECIPES, STARTER_RECIPES, COSMETICS, TRUCK_TIERS, UPGRADES, upg, DISTRICTS, VIPS, GOAL_POOL, BIN_ORDER, WARDROBE, STORY, isFestivalDay } from './data.js';

function fresh() {
  return {
    v: 1, money: 60, rep: 0, day: 1, district: 'parque', tutorial: true,
    stock: { salmon: 8, cucumber: 8 },
    recipes: [...STARTER_RECIPES],
    upgrades: { knife: 0, tray: 0, speaker: 0, fridge: 0, lantern: 0, sign: 0 },
    owned: Object.fromEntries(Object.entries(COSMETICS).map(([k, v]) => [k, v.filter((x) => !x.cost).map((x) => x.id)])),
    equip: Object.fromEntries(Object.entries(COSMETICS).map(([k, v]) => [k, v[0].id])),
    tier: 0, signText: 'Wasabi Wagon', talked: {},
    vip: {}, goals: null, buff: null, buffDay: 0, deal: null, dealDay: 0, festivals: 0,
    wardrobe: { hat: ['band'], apron: ['indigo', 'mint'], costume: ['none'] }, wear: { hat: 'band', apron: 'indigo', costume: 'none' },
    // the second chef: a partner who plays on the same screen, or follows Kiri around when you play alone
    wear2: { hat: 'band', apron: 'mint', costume: 'none' }, p2: { model: 'panda', name: 'Bao' }, team: { k: 0, b: 0 },
    stats: { served: 0, earned: 0, bestCombo: 0, days: 0 },
  };
}

export class State {
  constructor() {
    const s = loadSave();
    this.d = s ? { ...fresh(), ...s, stats: { ...fresh().stats, ...(s.stats || {}) } } : fresh();
    this.migrate();
    if (!this.d.goals) this.rollGoals();
    this.listeners = new Set();
  }
  migrate() {
    if (!this.d.wardrobe) { this.d.wardrobe = fresh().wardrobe; this.d.wear = fresh().wear; }
    if (!this.d.wardrobe.costume) { this.d.wardrobe.costume = ['none']; this.d.wear.costume = 'none'; }
    // older saves: add the new cosmetic categories with their free items
    const f = fresh();
    for (const k of Object.keys(COSMETICS)) {
      this.d.owned[k] = [...new Set([...(f.owned[k] || []), ...(this.d.owned[k] || [])])];
      if (!this.d.equip[k]) this.d.equip[k] = f.equip[k];
    }
    this.d.talked ||= {};
    this.d.houses ||= [starterHouse(0), starterHouse(1)];
    this.d.mastery ||= {};
    if (!this.d.wear2) { this.d.wear2 = { ...f.wear2 }; this.d.p2 = { ...f.p2 }; if (!this.d.wardrobe.apron.includes('mint')) this.d.wardrobe.apron.push('mint'); }
    this.d.team ||= { k: 0, b: 0 };
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) fn(this.d); }
  save() { writeSave(this.d); this.emit(); this.onSave?.(); }
  // the other phone sent the shared save: take it as ours
  adopt(d) { this.d = d; this.migrate(); writeSave(this.d); this.emit(); }
  reset() { this.d = fresh(); this.rollGoals(); this.save(); }

  get money() { return this.d.money; }
  spend(n) { if (this.d.money < n) return false; this.d.money -= n; this.save(); return true; }
  earn(n) { this.d.money += n; }

  cap() { return upg.cap(this.d.upgrades.fridge); }
  stockOf(id) { return INGREDIENTS[id]?.staple ? Infinity : this.d.stock[id] || 0; }
  take(id) { if (INGREDIENTS[id].staple) return true; if (!this.d.stock[id]) return false; this.d.stock[id]--; return true; }
  // ingredients needed by any learned recipe, in bin order
  neededIngredients() {
    const set = new Set();
    for (const r of this.d.recipes) for (const i of RECIPES[r].ing) if (!INGREDIENTS[i].staple) set.add(i);
    return BIN_ORDER.filter((i) => set.has(i));
  }
  buy(id, qty) {
    const room = this.cap() - (this.d.stock[id] || 0);
    const n = Math.min(qty, room), cost = n * this.price(id);
    if (n <= 0 || this.d.money < cost) return 0;
    this.d.money -= cost; this.d.stock[id] = (this.d.stock[id] || 0) + n; this.save(); return n;
  }
  // Fill every needed ingredient up to the fridge cap, cheapest first, as far as money allows.
  restockAll() {
    let bought = 0;
    const ids = this.neededIngredients().sort((a, b) => this.price(a) - this.price(b));
    for (const id of ids) {
      const room = this.cap() - (this.d.stock[id] || 0);
      const afford = Math.floor(this.d.money / this.price(id));
      const n = Math.max(0, Math.min(room, afford));
      if (n) { this.d.money -= n * this.price(id); this.d.stock[id] = (this.d.stock[id] || 0) + n; bought += n; }
    }
    this.save(); return bought;
  }
  restockCost() { let c = 0; for (const id of this.neededIngredients()) c += Math.max(0, this.cap() - (this.d.stock[id] || 0)) * this.price(id); return c; }

  knows(r) { return this.d.recipes.includes(r); }
  learn(r) {
    const R = RECIPES[r];
    if (this.knows(r) || this.d.rep < (R.rep || 0) || this.d.money < R.learn) return false;
    this.d.money -= R.learn; this.d.recipes.push(r);
    // a free starter pack of each new ingredient
    for (const i of R.ing) if (!INGREDIENTS[i].staple && !this.d.stock[i]) this.d.stock[i] = 5;
    this.save(); return true;
  }

  level(u) { return this.d.upgrades[u] || 0; }
  upgrade(u) {
    const l = this.level(u), cost = UPGRADES[u].cost[l];
    if (cost == null || this.d.money < cost) return false;
    this.d.money -= cost; this.d.upgrades[u] = l + 1; this.save(); return true;
  }

  owns(cat, id) { return this.d.owned[cat].includes(id); }
  buyCosmetic(cat, id) {
    const it = COSMETICS[cat].find((c) => c.id === id);
    if (!it || this.owns(cat, id) || this.d.money < it.cost) return false;
    this.d.money -= it.cost; this.d.owned[cat].push(id); this.d.equip[cat] = id; this.save(); return true;
  }
  equip(cat, id) { if (!this.owns(cat, id)) return false; this.d.equip[cat] = id; this.save(); return true; }
  charm() { let c = this.tier().charm; for (const cat of Object.keys(COSMETICS)) c += COSMETICS[cat].find((x) => x.id === this.d.equip[cat])?.charm || 0; return c; }
  tier() { return TRUCK_TIERS[this.d.tier || 0]; }
  buyTier(i) {
    const t = TRUCK_TIERS[i];
    if (!t || i !== (this.d.tier || 0) + 1 || this.d.money < t.cost) return false;
    this.d.money -= t.cost; this.d.tier = i; this.save(); return true;
  }
  setSignText(t) { this.d.signText = String(t || '').trim().slice(0, 18) || 'Wasabi Wagon'; this.save(); }
  // what the truck looks like right now (cosmetics plus size and name)
  look(over = {}) { return { ...this.d.equip, tier: this.d.tier || 0, signText: this.d.signText, ...over }; }

  unlocked(d) { return this.d.rep >= d.rep && (!d.festival || isFestivalDay(this.d.day)); }
  festivalToday() { return isFestivalDay(this.d.day) && this.d.rep >= 15; }

  // today's market deal: one ingredient at half price
  deal() {
    if (this.d.dealDay !== this.d.day) {
      const pool = this.neededIngredients();
      this.d.deal = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null; this.d.dealDay = this.d.day;
    }
    return this.d.deal;
  }
  price(id) { return Math.max(1, Math.ceil(INGREDIENTS[id].cost * (this.deal() === id ? 0.5 : 1))); }
  // the two neighbours who have a tip for you today
  tipPair() {
    if (this.d.tipDay !== this.d.day || !this.d.tipPair) {
      const ids = ['yuzu', 'tako', 'mei', 'gen', 'rina'].sort(() => Math.random() - 0.5);
      this.d.tipPair = ids.slice(0, 2); this.d.tipDay = this.d.day;
    }
    return this.d.tipPair;
  }
  buff() { return this.d.buffDay === this.d.day ? this.d.buff : null; }
  setBuff(id) { this.d.buff = id; this.d.buffDay = this.d.day; this.save(); }

  ownsWear(cat, id) { return this.d.wardrobe[cat].includes(id); }
  buyWear(cat, id, who = 0) {
    const it = WARDROBE[cat].find((x) => x.id === id);
    if (!it || this.ownsWear(cat, id) || this.d.money < it.cost) return false;
    this.d.money -= it.cost; this.d.wardrobe[cat].push(id); const w = this.wearOf(who); w[cat] = id; if (cat !== 'costume') w.costume = 'none'; if (who) this.d.p2.t = Date.now(); this.save(); return true;
  }
  // who: 0 is Kiri, 1 is the partner. The wardrobe is shared, each one wears their own things.
  wearOf(who = 0) { return who ? this.d.wear2 : this.d.wear; }
  wear(cat, id, who = 0) { if (!this.ownsWear(cat, id)) return false; const w = this.wearOf(who); w[cat] = id; if (cat !== 'costume') w.costume = 'none'; if (who) this.d.p2.t = Date.now(); this.save(); return true; }
  setPartner(o) { Object.assign(this.d.p2, o); this.d.p2.name = String(this.d.p2.name || '').trim().slice(0, 12) || 'Bao'; this.d.p2.t = Date.now(); this.save(); }
  // when two saves meet, the partner keeps the look they chose most recently (only with clothes the shared wardrobe has)
  mergePartner(o) {
    if (!o?.p2 || (o.p2.t || 0) <= (this.d.p2.t || 0)) return;
    this.d.p2 = { ...o.p2 };
    const w = { ...fresh().wear2 };
    for (const k of Object.keys(w)) if (o.wear2?.[k] && this.ownsWear(k, o.wear2[k])) w[k] = o.wear2[k];
    this.d.wear2 = w;
  }

  storyStep() { let i = 0; STORY.forEach((s, k) => { if (this.d.rep >= s.rep && this.d.money >= s.money) i = k; }); return Math.max(i, this.d.storyMax || 0); }
  // reputation "level": every district unlock and a few steps in between
  repStars() { return Math.min(5, DISTRICTS.filter((d) => this.d.rep >= d.rep).length); }

  vipHearts(id) { return this.d.vip[id] || 0; }

  rollGoals() {
    const tier = Math.min(3, Math.floor(this.d.rep / 30));
    const pool = [...GOAL_POOL].sort(() => Math.random() - 0.5).slice(0, 3);
    this.d.goals = pool.map((g) => ({ id: g.id, t: g.t, n: g.n[tier], reward: 20 + tier * 15 + (g.id === 'nolost' ? 15 : 0) }));
  }
  goalText(g) { return GOAL_POOL.find((x) => x.id === g.id).text(g.n); }
}

export { VIPS };
