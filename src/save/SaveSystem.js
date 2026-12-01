// Local persistence in IndexedDB with a rolling backup slot and a localStorage fallback.
const DB = 'icebreaker';
const STORE = 'saves';
const MAIN = 'main';
const BACKUP = 'backup';

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('no idb'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class SaveSystem {
  constructor() {
    this.db = null;
    this.ready = openDB().then((db) => { this.db = db; }).catch(() => { this.db = null; });
    this.saving = false;
  }

  async tx(mode, fn) {
    await this.ready;
    if (!this.db) throw new Error('no db');
    return new Promise((resolve, reject) => {
      const t = this.db.transaction(STORE, mode);
      const st = t.objectStore(STORE);
      let result;
      Promise.resolve(fn(st)).then((r) => { result = r; });
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  }

  async load() {
    try {
      const main = await this.get(MAIN);
      if (main && validate(main)) return migrate(main);
      const bak = await this.get(BACKUP);
      if (bak && validate(bak)) return migrate(bak);
    } catch { /* fall through */ }
    try {
      const ls = localStorage.getItem('icebreaker.save');
      if (ls) { const s = JSON.parse(ls); if (validate(s)) return migrate(s); }
    } catch { /* ignore */ }
    return null;
  }

  get(key) {
    return this.tx('readonly', (st) => new Promise((res) => { const r = st.get(key); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }));
  }

  // Saves are serialised: a save requested while another is running is queued, never dropped.
  save(state) {
    const data = JSON.parse(JSON.stringify(state));
    this.queue = (this.queue || Promise.resolve()).then(() => this.write(data));
    return this.queue;
  }

  // Atomic: previous main becomes backup and the new state becomes main in one transaction.
  async write(data) {
    this.saving = true;
    data.savedAt = Date.now();
    try {
      await this.tx('readwrite', (st) => new Promise((res) => {
        const r = st.get(MAIN);
        r.onsuccess = () => {
          if (r.result) st.put(r.result, BACKUP);
          st.put(data, MAIN);
          res(true);
        };
        r.onerror = () => { st.put(data, MAIN); res(true); };
      }));
      this.saving = false;
      return true;
    } catch {
      try { localStorage.setItem('icebreaker.save', JSON.stringify(data)); } catch { /* quota */ }
      this.saving = false;
      return true;
    }
  }

  async hasSave() { return !!(await this.load()); }

  async wipe() {
    try { await this.tx('readwrite', (st) => { st.delete(MAIN); st.delete(BACKUP); }); } catch { /* ignore */ }
    try { localStorage.removeItem('icebreaker.save'); } catch { /* ignore */ }
  }

  exportFile(state) {
    const blob = new Blob([JSON.stringify(state)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `icebreaker-save-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  importFile() {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'application/json,.json';
      inp.onchange = async () => {
        try {
          const txt = await inp.files[0].text();
          const s = JSON.parse(txt);
          resolve(validate(s) ? migrate(s) : null);
        } catch { resolve(null); }
      };
      inp.click();
    });
  }
}

function validate(s) {
  return s && typeof s === 'object' && typeof s.money === 'number' && s.backpack && s.buildings && s.world;
}

// Forward-compatible migration: fill in any fields added by newer versions.
function migrate(s) {
  s.version = s.version || 1;
  s.collection ||= {};
  s.seen ||= {};
  s.storage ||= {};
  s.autoSell ||= {};
  s.production ||= {};
  s.contracts ||= { available: [], active: [], done: 0, nextRefresh: 0, seq: 1 };
  s.stats ||= { hits: 0, broken: 0, earned: 0, playTime: 0, collected: 0 };
  s.world.carves ||= [];
  s.world.props ||= {};
  s.world.pickups ||= [];
  s.world.places ||= {};
  s.objectives ||= { step: 0 };
  s.region ||= 'valley';
  s.unlocked ||= { valley: true };
  s.regions ||= {};
  s.links ||= {};
  s.research ||= { done: {}, current: null };
  s.expeditions ||= { active: [], log: [], seq: 1 };
  s.museumClaims ||= {};
  s.workers ||= { list: [], candidates: [], next: 0, seq: 1, last: Date.now(), carry: {} };
  for (const k of ['cabin', 'sales']) if (!s.buildings[k]) s.buildings[k] = 1;
  for (const k of ['storage', 'workshop', 'crusher', 'purifier', 'smelter', 'barracks', 'generator', 'sorter', 'compactor', 'separator', 'lab', 'garage', 'expedition', 'museum', 'great_drill', 'export_port']) if (s.buildings[k] === undefined) s.buildings[k] = 0;
  if (!Array.isArray(s.tools) || !s.tools.length) s.tools = ['basic_pickaxe'];
  if (!s.tools.includes(s.tool)) s.tool = s.tools[0];
  s.version = 2;
  return s;
}

// Settings live separately so they survive "new game".
const SETTINGS_KEY = 'icebreaker.settings';
export const DEFAULT_SETTINGS = {
  quality: 'auto', lang: 'auto', sensitivity: 1, invertY: false,
  master: 0.9, sfx: 0.9, music: 0.45, ambient: 0.7, haptics: true, showFps: false, joySize: 1,
};
export function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch { return { ...DEFAULT_SETTINGS }; }
}
export function saveSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ } }
