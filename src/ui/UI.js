// DOM interface over the 3D scene: menu, HUD, evolution sheet (mutations, skins, bestiary), pause,
// settings, death/victory screens, banners, toasts, floating numbers, joystick and threat arrows.
import * as THREE from 'three';
import { ZONES, SPECIES, MUTATIONS, MUTATION_ORDER, SKINS, levelNeed } from '../game/data.js';
import { buildShape, creatureMaterial } from '../game/models.js';
import './style.css';

const ICONS = {
  jaws: '<path d="M3 8h18l-2 3-2-2-2 3-2-3-2 3-2-3-2 2zM3 16h18l-2-3-2 2-2-3-2 3-2-3-2 3-2-2z"/>',
  fins: '<path d="M4 18C6 10 12 4 20 3c-3 4-4 9-3 15z"/>',
  tail: '<path d="M2 12l7-2 11-7-4 9 4 9-11-7z"/>',
  eyes: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill-opacity=".35"/><circle cx="12" cy="12" r="4"/>',
  glow: '<path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z"/>',
  shell: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/>',
  spikes: '<path d="M2 20l3-10 2 10 3-14 2 14 3-16 2 16 3-12 2 12z"/>',
  tentacles: '<path d="M6 3c0 6 4 6 2 11s2 7 2 7M12 3c0 6-3 7-1 12s-1 6-1 6M18 3c0 6 3 6 1 11s1 7 1 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  pressure: '<path d="M12 3v10m-5-4l5 5 5-5M5 17h14M7 21h10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  regen: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 018-3 4.5 4.5 0 018 3c0 6-8 11-8 11z"/>',
  dna: '<path d="M7 2c0 6 10 6 10 10S7 16 7 22M17 2c0 6-10 6-10 10s10 4 10 10M8 6h8M8 18h8M9.5 12h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  evo: '<path d="M12 2c3 3 3 6 0 9s-3 6 0 9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="6.5" r="2"/><circle cx="12" cy="15.5" r="2"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
};
const icon = (k, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="currentColor">${ICONS[k]}</svg>`;
const fmt = (n) => (n >= 10000 ? (n / 1000).toFixed(1) + 'k' : String(Math.floor(n)));
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

export class UI {
  constructor(root, game) {
    this.root = root; this.g = game;
    this.cache = {};
    this.tab = 'mut';
    root.innerHTML = this.template();
    this.$ = (s) => root.querySelector(s);
    this.bind();
    this.bindGame();
    this.renderMenu();
  }

  template() {
    return `
    <div id="vignette"></div><div id="inkfx"></div><div id="flashfx"></div>
    <div id="arrows"></div><div id="floats"></div>
    <div id="stick"><i></i></div>
    <div id="hud" class="hidden">
      <div class="top">
        <div class="lvl"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" class="trk"/><circle cx="24" cy="24" r="21" class="arc" id="lvlArc"/></svg><b id="lvlN">1</b></div>
        <div class="bars">
          <div class="hp"><i id="hpBar"></i><span id="hpTxt"></span></div>
          <div class="bio"><i id="bioBar"></i></div>
        </div>
        <div class="dna" id="dnaPill">${icon('dna')}<b id="dnaN">0</b></div>
        <button class="rbtn" id="btnPause">${icon('pause')}</button>
      </div>
      <div class="depth"><b id="depthN">0 m</b><span id="zoneN"></span></div>
      <div id="bossbar" class="hidden"><div class="nm" id="bossName"></div><div class="bb"><i id="bossHp"></i></div><div class="atk" id="bossAtk"></div></div>
      <div id="toasts"></div>
      <button id="btnEvo">${icon('evo')}<span>EVOLUCIONAR</span><em id="evoBadge"></em></button>
      <div id="dashRing"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="trk"/><circle cx="20" cy="20" r="17" class="arc" id="dashArc"/></svg><span>TOCA<br>EMBESTIR</span></div>
      <div id="hint" class="hidden"></div>
    </div>
    <div id="banner" class="hidden"><small id="banSm"></small><h2 id="banH"></h2><p id="banP"></p></div>

    <div id="menu" class="screen">
      <div class="logo"><h1>ABISAL</h1><p>COME · CRECE · MUTA · DESCIENDE</p></div>
      <div class="mstats" id="mStats"></div>
      <div class="mbtns">
        <button class="big" id="btnPlay">SUMERGIRSE</button>
        <div class="row"><button id="btnMEvo">${icon('evo')} Evolución</button><button id="btnMSet">Ajustes</button></div>
      </div>
      <div class="ver">v${__APP_VERSION__}</div>
    </div>

    <div id="sheet" class="hidden">
      <div class="sh-head">
        <div class="tabs"><button data-tab="mut" class="on">Mutaciones</button><button data-tab="skin">Pieles</button><button data-tab="best">Bestiario</button></div>
        <div class="dna sm">${icon('dna')}<b id="shDna">0</b></div>
        <button class="rbtn" id="btnClose">${icon('close')}</button>
      </div>
      <div class="sh-stats" id="shStats"></div>
      <div class="sh-body" id="shBody"></div>
    </div>

    <div id="modal" class="hidden"><div class="card" id="modalCard"></div></div>
    `;
  }

  bind() {
    const $ = this.$, g = this.g;
    const click = (sel, fn) => $(sel).addEventListener('click', (e) => { e.stopPropagation(); g.audio.unlock(); g.audio.play('ui'); fn(e); });
    click('#btnPlay', () => { g.play(); });
    click('#btnMEvo', () => { g.play(); g.openPanel(); });
    click('#btnMSet', () => this.showSettings('menu'));
    click('#btnPause', () => { g.pause(); });
    click('#btnEvo', () => g.openPanel());
    click('#btnClose', () => g.closePanel());
    this.root.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); g.audio.play('ui'); this.tab = b.dataset.tab; this.renderSheet(); }));
    this.$('#shBody').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-mut],button[data-skin]');
      if (!b) return;
      e.stopPropagation();
      if (b.dataset.mut) { if (g.buyMutation(b.dataset.mut)) this.pop(b.closest('.mcard')); }
      if (b.dataset.skin) g.setSkin(b.dataset.skin);
      this.renderSheet();
    });
    for (const id of ['#hud', '#sheet', '#menu', '#modal']) $(id).addEventListener('touchstart', (e) => { if (e.target.closest('button,input,.sh-body,.card')) return; }, { passive: true });
  }

  bindGame() {
    const g = this.g, $ = this.$;
    g.on('mode', (m) => this.onMode(m));
    g.on('tick', () => this.tick());
    g.on('toast', (t) => this.toast(t.text, t.kind));
    g.on('stick', (s) => {
      const el = $('#stick');
      if (!s || !s.moved) { el.classList.remove('on'); return; }
      el.classList.add('on');
      el.style.transform = `translate(${s.ox}px, ${s.oy}px)`;
      const dx = s.x - s.ox, dy = s.y - s.oy, l = Math.hypot(dx, dy), R = 46, k = l > R ? R / l : 1;
      el.firstElementChild.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      this.hideHint();
    });
    g.on('zone', ({ zone, index, first }) => {
      this.banner(first ? 'NUEVA ZONA · ' + Math.round(-zone.top * 10) + ' m' : Math.round(-zone.top * 10) + ' m', zone.name, first ? zone.desc : '', 3.6, 'zone' + index);
      if (first && index > 0) this.toast(`+${3 + index * 3} ADN por descubrir ${zone.name}`, 'dna');
    });
    g.on('level', ({ level, bonus }) => { this.banner('¡HAS CRECIDO!', 'NIVEL ' + level, `+${bonus} ADN · más grande, más fuerte`, 2.2, 'lvl'); this.flashFx('grow'); });
    g.on('eat', ({ at, v }) => { if (v >= levelNeed(g.state.level) * 0.04) this.float(at, '+' + Math.round(v), 'eat'); });
    g.on('dmg', ({ at, v, crit }) => this.float(at, String(v), crit ? 'crit' : 'dmg'));
    g.on('dna', ({ v, at }) => { this.float(at, '+' + v, 'dnaf'); const p = $('#dnaPill'); p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); });
    g.on('hurt', () => this.flashFx('hurt'));
    g.on('dash', (cd) => { this.dashCd = cd; this.dashT = cd; });
    g.on('boss', (b) => {
      $('#bossbar').classList.toggle('hidden', !b);
      if (b) { $('#bossName').textContent = b.name; this.banner('⚠ JEFE DE ZONA', b.name, 'Embiste (toca) para morder fuerte', 2.6, 'boss'); }
    });
    g.on('bossHp', (k) => { $('#bossHp').style.width = (k * 100).toFixed(1) + '%'; });
    g.on('bossAttack', (txt) => { const a = $('#bossAtk'); a.textContent = txt; a.classList.remove('show'); void a.offsetWidth; a.classList.add('show'); });
    g.on('bossDown', ({ name, dna, last }) => {
      this.banner('JEFE DERROTADO', name, `+${dna} ADN · el camino hacia abajo está abierto`, 3.5, 'bossdown');
      if (last) setTimeout(() => this.showVictory(), 3500);
    });
    g.on('death', (d) => this.showDeath(d));
    g.on('autopause', () => g.pause());
    g.on('mutated', () => { if (g.mode === 'panel') this.renderSheet(); });
    g.on('cycle', (c) => this.banner('CICLO ' + (c + 1), 'Renaces en el arrecife', 'Las presas te nutren más · los jefes son más fieros', 4, 'cycle'));
  }

  // ------------------------------------------------------------------ modes
  onMode(m) {
    const $ = this.$;
    $('#menu').classList.toggle('hidden', m !== 'menu');
    $('#hud').classList.toggle('hidden', m === 'menu');
    $('#hud').classList.toggle('dim', m === 'panel' || m === 'paused' || m === 'dead');
    $('#sheet').classList.toggle('hidden', m !== 'panel');
    if (m === 'panel') { this.renderSheet(); this.$('#banner').className = 'hidden'; }
    if (m === 'paused') this.showPause();
    if (m === 'play' || m === 'menu') this.closeModal();
    if (m === 'menu') this.renderMenu();
    if (m === 'play' && this.g.state.tutorial < 2) this.showHint();
  }

  renderMenu() {
    const st = this.g.state;
    const fresh = st.stats.time < 5;
    this.$('#btnPlay').textContent = fresh ? 'SUMERGIRSE' : 'CONTINUAR';
    this.$('#mStats').innerHTML = fresh ? '' : `<div><b>${st.level}</b><span>nivel</span></div><div><b>${fmt(st.maxDepth)} m</b><span>récord</span></div><div><b>${Object.keys(st.eaten).length}/${Object.keys(SPECIES).length}</b><span>especies</span></div>${st.cycle ? `<div><b>${st.cycle + 1}</b><span>ciclo</span></div>` : ''}`;
  }

  showHint() {
    const h = this.$('#hint');
    h.innerHTML = '<div class="hand"></div><b>Arrastra en cualquier sitio para nadar</b><span>Toca para embestir y morder · come lo que sea más pequeño que tú</span>';
    h.classList.remove('hidden');
    clearTimeout(this.hintTO);
    this.hintTO = setTimeout(() => this.hideHint(), 9000);
  }
  hideHint() {
    const h = this.$('#hint');
    if (h.classList.contains('hidden')) return;
    h.classList.add('hidden');
    this.g.state.tutorial++;
  }

  // ------------------------------------------------------------------ HUD tick
  tick() {
    const g = this.g, st = g.state, P = g.player, $ = this.$, c = this.cache;
    const set = (key, val, fn) => { if (c[key] !== val) { c[key] = val; fn(val); } };
    set('lvl', st.level, (v) => { $('#lvlN').textContent = v; });
    const need = levelNeed(st.level), bk = Math.min(1, st.bio / need);
    set('bio', Math.round(bk * 200), () => { $('#bioBar').style.width = bk * 100 + '%'; $('#lvlArc').style.strokeDashoffset = String(132 * (1 - bk)); });
    const hk = Math.max(0, P.hp / P.maxHp);
    set('hp', Math.round(hk * 200) + '/' + P.maxHp, () => { $('#hpBar').style.width = hk * 100 + '%'; $('#hpTxt').textContent = Math.ceil(Math.max(0, P.hp)) + ' / ' + P.maxHp; });
    set('low', hk < 0.3 && g.mode === 'play', (v) => $('#vignette').classList.toggle('low', v));
    set('dna', st.dna, (v) => { $('#dnaN').textContent = fmt(v); });
    const depth = Math.max(0, Math.round(-P.pos.y * 10));
    set('depth', depth, (v) => { $('#depthN').textContent = v + ' m'; });
    set('zone', g.zone, (v) => { $('#zoneN').textContent = ZONES[v].name; });
    const can = MUTATION_ORDER.some((k) => { const cst = g.mutCost(k); return cst != null && cst <= st.dna; });
    set('can', can, (v) => { $('#btnEvo').classList.toggle('ready', v); $('#evoBadge').textContent = v ? '!' : ''; });
    set('ink', g.inkT > 0, (v) => $('#inkfx').classList.toggle('on', v));
    // dash cooldown ring
    const dk = P.dashCd > 0 && this.dashCd ? 1 - P.dashCd / this.dashCd : 1;
    set('dash', Math.round(dk * 40), () => { $('#dashArc').style.strokeDashoffset = String(107 * (1 - dk)); $('#dashRing').classList.toggle('ready', dk >= 1); });
    this.arrows();
    this.moveFloats();
    if (g.mode === 'panel') set('shdna', st.dna, () => { if (this.tab === 'mut') this.renderSheet(); else $('#shDna').textContent = fmt(st.dna); });
  }

  arrows() {
    const el = this.$('#arrows'), T = this.g.threats;
    while (el.children.length < T.length) el.appendChild(document.createElement('i'));
    const w = this.g.w, h = this.g.h, cx = w / 2, cy = h / 2;
    [...el.children].forEach((a, i) => {
      const t = T[i];
      if (!t) { a.style.display = 'none'; return; }
      a.style.display = 'block';
      const dx = Math.cos(t.a), dy = -Math.sin(t.a);
      const k = Math.min((cx - 30) / Math.abs(dx || 1e-6), (cy - 90) / Math.abs(dy || 1e-6));
      a.className = t.boss ? 'boss' : '';
      a.style.transform = `translate(${cx + dx * k}px, ${cy + dy * k}px) rotate(${Math.atan2(dy, dx)}rad) scale(${0.7 + t.near * 0.6})`;
    });
  }

  // ------------------------------------------------------------------ floating text
  float(at, text, kind) {
    const el = this.$('#floats');
    if (el.children.length > 14) el.firstElementChild.remove();
    const d = document.createElement('b');
    d.className = kind; d.textContent = text;
    d._at = at; d._t = performance.now();
    el.appendChild(d);
    setTimeout(() => d.remove(), 900);
  }
  moveFloats() {
    const now = performance.now();
    for (const d of this.$('#floats').children) {
      const p = this.g.project(d._at), k = (now - d._t) / 900;
      d.style.transform = `translate(${p.x}px, ${p.y - k * 50}px) translate(-50%, -50%) scale(${1 + (k < 0.15 ? (0.15 - k) * 4 : 0)})`;
      d.style.opacity = String(1 - k * k);
    }
  }

  toast(text, kind = 'info') {
    const el = this.$('#toasts');
    if (el.children.length > 1) el.firstElementChild.remove();
    const d = document.createElement('div');
    d.className = 'toast ' + kind; d.textContent = text;
    el.appendChild(d);
    setTimeout(() => d.classList.add('out'), 2600);
    setTimeout(() => d.remove(), 3100);
  }

  banner(sm, h, p, dur = 2.5, key = '') {
    const el = this.$('#banner');
    this.$('#banSm').textContent = sm; this.$('#banH').textContent = h; this.$('#banP').textContent = p;
    el.className = 'show b-' + (key.startsWith('zone') ? 'zone' : key);
    clearTimeout(this.banTO);
    this.banTO = setTimeout(() => { el.className = 'hidden'; }, dur * 1000);
  }

  flashFx(kind) { const f = this.$('#flashfx'); f.className = ''; void f.offsetWidth; f.className = kind; }
  pop(el) { if (!el) return; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }

  // ------------------------------------------------------------------ evolution sheet
  renderSheet() {
    const g = this.g, st = g.state, P = g.player, $ = this.$;
    this.root.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    $('#shDna').textContent = fmt(st.dna);
    $('#shStats').innerHTML = `<span>Nivel <b>${st.level}</b></span><span>Longitud <b>${(P.size * 4.2).toFixed(1)} m</b></span><span>Mordisco <b>${Math.round(g.biteDmg)}</b></span><span>Velocidad <b>${g.maxSpeed.toFixed(1)}</b></span>`;
    const body = $('#shBody');
    if (this.tab === 'mut') {
      body.innerHTML = MUTATION_ORDER.map((k) => {
        const M = MUTATIONS[k], lv = st.mut[k], cost = g.mutCost(k), can = cost != null && st.dna >= cost;
        let extra = '';
        if (k === 'pressure') { const nz = ZONES.find((Z) => Z.pressure === lv + 1); extra = nz ? `<em>Desbloquea: ${nz.name}</em>` : '<em>Resistes toda la presión del océano</em>'; }
        return `<div class="mcard ${can ? 'can' : ''} ${cost == null ? 'max' : ''}" data-k="${k}">
          <div class="mi">${icon(M.icon)}</div>
          <div class="mt"><b>${M.name}</b><p>${M.desc}</p>${extra}<div class="pips">${Array.from({ length: M.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div></div>
          ${cost == null ? '<div class="mx">MÁX</div>' : `<button data-mut="${k}" ${can ? '' : 'disabled'}>${icon('dna')}<b>${cost}</b></button>`}
        </div>`;
      }).join('');
    } else if (this.tab === 'skin') {
      body.innerHTML = '<div class="skins">' + SKINS.map((s) => {
        const have = st.skins.includes(s.id), on = st.skin === s.id;
        const need = s.need ? `Come ${s.need.eaten} criaturas en ${ZONES.find((Z) => Z.id === s.need.zone).name} (${Math.min(s.need.eaten, st.zoneEaten[s.need.zone] || 0)}/${s.need.eaten})` : '';
        return `<div class="skin ${have ? '' : 'lock'} ${on ? 'on' : ''}">
          <div class="sw" style="--a:${hex(s.body)};--b:${hex(s.belly)};--c:${hex(s.glow)}"><i></i></div>
          <b>${s.name}</b>${have ? `<button data-skin="${s.id}" ${on ? 'disabled' : ''}>${on ? 'EN USO' : 'USAR'}</button>` : `<small>${need}</small>`}
        </div>`;
      }).join('') + '</div>';
    } else {
      const ids = Object.keys(SPECIES);
      const known = ids.filter((id) => st.eaten[id]).length;
      body.innerHTML = `<div class="bhead">${known} / ${ids.length} especies descubiertas · ${fmt(st.stats.eaten)} devoradas · récord ${fmt(st.maxDepth)} m</div><div class="best">` + ids.map((id) => {
        const S = SPECIES[id], n = st.eaten[id] || 0;
        const home = ZONES.find((Z) => Z.fauna.some((f) => f[0] === id));
        return `<div class="bcard ${n ? '' : 'unk'}"><img data-thumb="${id}" alt=""><b>${n ? S.name : '???'}</b><small>${n ? '×' + n : home ? home.name : ''}</small></div>`;
      }).join('') + '</div>';
      this.thumbs();
    }
  }

  // Render small portraits of every species once, with a throwaway renderer.
  thumbs() {
    const fill = () => this.root.querySelectorAll('img[data-thumb]').forEach((img) => { img.src = this.thumbCache[img.dataset.thumb]; });
    if (this.thumbCache) { fill(); return; }
    const cache = (this.thumbCache = {});
    try {
      const W = 160, H = 120;
      const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      r.setSize(W, H); r.outputColorSpace = THREE.SRGBColorSpace;
      const sc = new THREE.Scene();
      sc.add(new THREE.HemisphereLight(0xdff8ff, 0x203040, 2.2));
      const dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(2, 3, 4); sc.add(dl);
      const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 50);
      for (const id in SPECIES) {
        const S = SPECIES[id];
        const geo = buildShape(S.shape, S);
        const mesh = new THREE.Mesh(geo, creatureMaterial(S));
        geo.computeBoundingSphere();
        const bs = geo.boundingSphere;
        mesh.position.copy(bs.center).multiplyScalar(-1);
        const grp = new THREE.Group(); grp.add(mesh); grp.rotation.set(0.15, -0.5, 0);
        if (S.shape === 'jelly' || S.shape === 'orb') grp.rotation.set(0.3, 0, 0);
        sc.add(grp);
        cam.position.set(0, 0, bs.radius / Math.tan(THREE.MathUtils.degToRad(15)) * 1.05); cam.lookAt(0, 0, 0);
        r.render(sc, cam);
        cache[id] = r.domElement.toDataURL('image/png');
        sc.remove(grp); geo.dispose(); mesh.material.dispose();
      }
      r.dispose(); r.forceContextLoss();
    } catch { /* no thumbs */ }
    fill();
  }

  // ------------------------------------------------------------------ modals
  modal(html) {
    this.$('#modalCard').innerHTML = html;
    this.$('#modal').classList.remove('hidden');
    return this.$('#modalCard');
  }
  closeModal() { this.$('#modal').classList.add('hidden'); }

  showPause() {
    const st = this.g.state;
    const card = this.modal(`<h3>PAUSA</h3>
      <div class="pstats"><div><b>${st.level}</b><span>nivel</span></div><div><b>${fmt(st.maxDepth)} m</b><span>récord</span></div><div><b>${fmt(st.stats.eaten)}</b><span>devoradas</span></div><div><b>${Math.floor(st.stats.time / 60)} min</b><span>jugado</span></div></div>
      <button class="big" data-a="resume">CONTINUAR</button><div class="row"><button data-a="set">Ajustes</button><button data-a="menu">Menú</button></div>`);
    card.onclick = (e) => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      this.g.audio.play('ui');
      if (a === 'resume') this.g.resume();
      if (a === 'menu') { this.g.mode = 'paused'; this.g.toMenu(); }
      if (a === 'set') this.showSettings('pause');
    };
  }

  showSettings(from) {
    const g = this.g, s = g.settings;
    const q = ['auto', 'low', 'medium', 'high'], qn = { auto: 'Auto', low: 'Baja', medium: 'Media', high: 'Alta' };
    const card = this.modal(`<h3>AJUSTES</h3>
      <label class="sl">Efectos <input type="range" min="0" max="1" step="0.05" value="${s.sound}" data-k="sound"></label>
      <label class="sl">Música <input type="range" min="0" max="1" step="0.05" value="${s.music}" data-k="music"></label>
      <div class="seg-l">Calidad gráfica</div><div class="seg">${q.map((k) => `<button data-q="${k}" class="${s.quality === k ? 'on' : ''}">${qn[k]}</button>`).join('')}</div>
      <label class="tg"><span>Vibración</span><input type="checkbox" ${s.vibrate ? 'checked' : ''} data-k="vibrate"><i></i></label>
      <button class="big" data-a="back">LISTO</button>
      <button class="danger" data-a="wipe">Borrar partida</button>`);
    card.querySelectorAll('input[type=range]').forEach((el) => el.addEventListener('input', () => { s[el.dataset.k] = +el.value; g.saveSettings(); }));
    card.querySelector('input[type=checkbox]').addEventListener('change', (e) => { s.vibrate = e.target.checked; g.saveSettings(); });
    card.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      g.audio.play('ui');
      if (b.dataset.q) { g.autoQ = null; g.setQuality(b.dataset.q); g.saveSettings(); card.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b)); }
      if (b.dataset.a === 'back') { if (from === 'pause') this.showPause(); else this.closeModal(); }
      if (b.dataset.a === 'wipe') {
        if (b.dataset.sure) g.wipe();
        else { b.dataset.sure = '1'; b.textContent = '¿Seguro? Toca otra vez para borrar todo'; }
      }
    };
  }

  showDeath(d) {
    const st = this.g.state;
    const card = this.modal(`<h3 class="red">TE HAN DEVORADO</h3><p class="sub">Causa: <b>${d.by}</b></p>
      <p class="sub">Pierdes ${d.lost} de biomasa. Conservas tu nivel, tus mutaciones y tu ADN.</p>
      <div class="pstats"><div><b>${st.level}</b><span>nivel</span></div><div><b>${fmt(st.maxDepth)} m</b><span>récord</span></div><div><b>${st.stats.deaths}</b><span>muertes</span></div></div>
      <button class="big" data-a="re">RENACER</button><button data-a="evo">${icon('evo')} Evolucionar antes</button>`);
    card.onclick = (e) => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      this.g.audio.play('ui');
      this.g.respawn();
      if (a === 'evo') this.g.openPanel();
    };
  }

  showVictory() {
    const st = this.g.state;
    const card = this.modal(`<h3 class="gold">HAS DOMINADO EL ABISMO</h3>
      <p class="sub">El Leviatán Primigenio ha caído. Eres la criatura más temible del océano.</p>
      <div class="pstats"><div><b>${st.level}</b><span>nivel</span></div><div><b>${fmt(st.stats.eaten)}</b><span>devoradas</span></div><div><b>${Math.floor(st.stats.time / 60)} min</b><span>jugado</span></div></div>
      <p class="sub">Puedes seguir explorando o <b>renacer en un nuevo ciclo</b>: vuelves al arrecife, las presas te nutren más, los jefes son más fieros y conservas tus pieles y tu bestiario.</p>
      <button class="big" data-a="cycle">NUEVO CICLO</button><button data-a="stay">Seguir explorando</button>`);
    card.onclick = (e) => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      this.g.audio.play('ui');
      if (a === 'cycle') this.g.newCycle();
      this.closeModal();
    };
  }
}
