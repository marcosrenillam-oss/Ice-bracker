// HTML interface: main menu, HUD, contextual panels. All data shown here is read from live game state.
import { ICON } from './icons.js';
import { Loader } from './Loader.js';
import { RESOURCES, RESOURCE_ORDER } from '../data/resources.js';
import { TOOLS, TOOL_ORDER } from '../data/tools.js';
import { BUILDINGS, BUILDING_ORDER, PRODUCERS, POWER_USE } from '../data/buildings.js';
import { COLLECTION, COLLECTION_CATEGORIES, RARITY_COLOR } from '../data/collection.js';
import { MATERIALS } from '../data/materials.js';
import { JOBS, JOB_ORDER, XP_PER_LEVEL, MAX_LEVEL } from '../data/workers.js';
import { VEHICLES, VEHICLE_ORDER } from '../player/Vehicle.js';
import { RESEARCH, BRANCHES } from '../data/research.js';
import { MISSION_ORDER } from '../economy/Expeditions.js';
import { REGIONS, REGION_ORDER } from '../data/regions.js';
import { bus } from '../core/events.js';

const $ = (sel, root = document) => root.querySelector(sel);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export class UI {
  constructor(game) {
    this.g = game;
    this.root = document.getElementById('ui');
    this.panel = null;
    this.panelArg = null;
    this.invTab = 'backpack';
    this.invSel = null;
    this.salesTab = 'sell';
    this.throttle = {};
    this.lastObjective = -1;
    this.buildOverlay();
    bus.on('inventory', () => this.refreshPanel(['inventory', 'building', 'contracts', 'base', 'shop']));
    bus.on('money', (e) => { this.refreshPanel(['building', 'contracts', 'base', 'inventory', 'shop']); if (e && e.delta > 0) this.moneyDelta(e.delta); });
    bus.on('contracts', () => this.refreshPanel(['contracts', 'building']));
    bus.on('building', () => this.refreshPanel(['building', 'base']));
    bus.on('tools', () => { this.refreshPanel(['building']); this.renderToolbar(); });
    bus.on('toast', (e) => this.toast(this.t(e.key, e.vars), e.kind, e.throttle));
  }

  t(k, v) { return this.g.i18n.t(k, v); }
  num(n) { return this.g.i18n.num(n); }
  icon(id) { return this.g.icons?.[id] || ''; }
  get eco() { return this.g.eco; }
  get s() { return this.g.state; }

  // ============================================================== MAIN MENU
  buildMenu(hasSave) {
    $('#menu')?.remove();
    const t = (k) => this.t(k);
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || navigator.standalone;
    const el = h(`<div id="menu">
      <div class="menu-left">
        <h1 class="logo"><span>ICE</span><span>BREAKER</span>
          <svg class="logo-peak" viewBox="0 0 120 70"><path d="M0 70L38 22l12 14L72 0l48 70z" fill="#cfe9ff"/><path d="M72 0l-8 30 10-8 8 14 6-10-16-26z" fill="#fff"/><path d="M38 22l-6 20 8-6 10 2z" fill="#fff"/></svg>
        </h1>
        <div class="tagline">${t('tagline')}</div>
        <div class="menu-buttons">
          ${hasSave ? `<button class="btn primary" data-act="continue">${ICON.play}<span>${t('menu.continue')}</span></button>` : ''}
          <button class="btn ${hasSave ? '' : 'primary'}" data-act="new">${ICON.plus}<span>${t('menu.new')}</span></button>
          <button class="btn" data-act="settings">${ICON.gear}<span>${t('menu.settings')}</span></button>
          <button class="btn" data-act="credits">${ICON.list}<span>${t('menu.credits')}</span></button>
          ${!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent) ? `<button class="btn ghost small" data-act="install">${ICON.download}<span>${t('menu.install')}</span></button>` : ''}
        </div>
        <div class="menu-foot">v${__APP_VERSION__}</div>
      </div>
    </div>`);
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (!a) return;
      this.g.audio.unlock();
      this.g.audio.play('ui');
      if (a === 'continue') this.g.startGame(false);
      if (a === 'new') {
        if (hasSave) this.confirm(t('menu.confirmNew'), () => this.g.startGame(true));
        else this.g.startGame(true);
      }
      if (a === 'settings') this.open('settings');
      if (a === 'credits') this.open('credits');
      if (a === 'install') this.alert(t('menu.installHelp'));
    });
    this.root.appendChild(el);
  }
  loading(on, text = '') { if (on) Loader.busy(text); else Loader.done(); }
  hideMenu() { $('#menu')?.classList.add('hidden'); }
  showMenu(hasSave) { this.buildMenu(hasSave); }
  menuLoading(on) {
    const m = $('#menu .menu-buttons');
    if (!m) return;
    if (on) m.innerHTML = `<div class="menu-loading">${this.t('menu.loading')}<div class="bar"><i></i></div></div>`;
  }

  // ============================================================== HUD
  buildHUD() {
    $('#hud')?.remove();
    const t = (k) => this.t(k);
    const el = h(`<div id="hud" class="hidden">
      <div class="touch-layer"></div>
      <div class="vignette"></div>
      <div class="flash"></div>
      <div class="res-bar">
        <div class="pill coins"><span class="ic">${ICON.coin}</span><b class="v">0</b></div>
        <div class="pill bag"><span class="ic">${ICON.bag}</span><b class="v">0/80</b><span class="meter"><i></i></span></div>
      </div>
      <div class="objective"><div class="h">${t('obj.title')}</div><div class="t"></div><div class="s"></div></div>
      <div class="compass"><div class="strip"></div><div class="center"></div></div>
      <div class="top-right">
        <button class="icon-btn" data-act="shop" aria-label="${t('shop.title')}">${ICON.build}</button>
        <button class="icon-btn" data-act="map" aria-label="${t('map.title')}">${ICON.mapi}</button>
        <button class="icon-btn" data-act="inventory" aria-label="${t('pause.inventory')}">${ICON.bag}</button>
        <button class="icon-btn" data-act="menu" aria-label="${t('pause.title')}">${ICON.menu}</button>
      </div>
      <div class="fps"></div>
      <div class="crosshair"></div>
      <div class="target-info"><span class="n"></span><div class="dmg"><i></i></div></div>
      <div class="toasts"></div>
      <div class="feed"></div>
      <div class="joy-hint"></div>
      <div class="joy"><div class="knob"></div></div>
      <div class="tool-name"></div>
      <div class="toolbar"></div>
      <div class="actions">
        <button class="act act-use" aria-label="${t('hud.use')}">${ICON.hand}<span class="lbl"></span></button>
        <button class="act act-jump" aria-label="${t('hud.jump')}">${ICON.jump}</button>
        <button class="act act-mine act-shop" aria-label="${t('shop.title')}">${ICON.build}<span class="shop-lbl">${t('shop.title')}</span></button>
      </div>
    </div>`);
    this.root.appendChild(el);
    this.hud = {
      el, coins: $('.coins .v', el), bag: $('.bag', el), bagV: $('.bag .v', el), bagM: $('.bag .meter i', el),
      obj: $('.objective', el), objT: $('.objective .t', el), objS: $('.objective .s', el),
      strip: $('.compass .strip', el), cross: $('.crosshair', el), tinfo: $('.target-info', el), tname: $('.target-info .n', el), tdmg: $('.target-info .dmg i', el),
      toasts: $('.toasts', el), feed: $('.feed', el), joy: $('.joy', el), knob: $('.joy .knob', el), joyHint: $('.joy-hint', el),
      use: $('.act-use', el), useL: $('.act-use .lbl', el), toolbar: $('.toolbar', el), toolName: $('.tool-name', el), fps: $('.fps', el),
      flash: $('.flash', el),
    };
    const inp = this.g.input;
    inp.bindLayer($('.touch-layer', el));
    inp.attachTapButton($('.act-mine', el), 'shop');
    inp.attachTapButton($('.act-jump', el), 'jump');
    inp.attachTapButton(this.hud.use, 'interact');
    inp.onJoystick = (j, on) => {
      this.hud.joy.classList.toggle('on', !!on);
      this.hud.joyHint.style.display = on || !inp.isTouch ? 'none' : '';
      if (j) {
        this.hud.joy.style.left = j.ox + 'px'; this.hud.joy.style.top = j.oy + 'px';
        const dx = j.x - j.ox, dy = j.y - j.oy, l = Math.hypot(dx, dy), R = inp.joyRadius;
        const k = l > R ? R / l : 1;
        this.hud.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      }
    };
    if (!inp.isTouch) { $('.actions', el).style.display = 'none'; this.hud.joyHint.style.display = 'none'; }
    $('.top-right', el).addEventListener('click', (e) => {
      const a = e.target.closest('[data-act]')?.dataset.act;
      if (a === 'inventory') this.g.openPanel('inventory');
      if (a === 'menu') this.g.openPanel('pause');
      if (a === 'map') this.g.openPanel('map');
      if (a === 'shop') this.g.openPanel('shop');
    });
    $('.top-right', el).addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    this.hud.toolbar.addEventListener('click', (e) => {
      const id = e.target.closest('[data-tool]')?.dataset.tool;
      if (id) this.g.equip(id);
    });
    this.hud.toolbar.addEventListener('touchstart', (e) => {
      e.stopPropagation();
      const id = e.target.closest('[data-tool]')?.dataset.tool;
      if (id) { e.preventDefault(); this.g.equip(id); }
    }, { passive: false });
    this.buildCompass();
    this.renderToolbar();
  }

  showHUD(on) { this.hud?.el.classList.toggle('hidden', !on); }

  buildCompass() {
    const strip = this.hud.strip;
    const W = 4; // px per degree
    let html = '';
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
    if (this.g.i18n.lang === 'en') { names[225] = 'SW'; names[270] = 'W'; names[315] = 'NW'; }
    for (let d = -360; d <= 720; d += 15) {
      const deg = ((d % 360) + 360) % 360;
      const x = d * W;
      if (names[deg] !== undefined) html += `<span class="tick ${deg % 90 === 0 ? 'card' : ''}" style="left:${x}px">${names[deg]}</span>`;
      else html += `<span class="tick minor" style="left:${x}px"></span>`;
    }
    strip.innerHTML = html + `<span class="marker home" style="color:#ffb547">${ICON.home}</span><span class="marker obj" style="color:#4fd8ff">${ICON.flag}</span><span class="marker scan" style="color:#ffd27a">${ICON.star}</span>`;
    this.compassW = W;
    this.markHome = $('.marker.home', strip);
    this.markObj = $('.marker.obj', strip);
    this.markScan = $('.marker.scan', strip);
  }

  renderToolbar() {
    if (!this.hud) return;
    const owned = TOOL_ORDER.filter((id) => this.s.tools.includes(id));
    this.hud.toolbar.innerHTML = owned.map((id, i) => `<button class="tslot ${this.s.tool === id ? 'on' : ''}" data-tool="${id}">${ICON['t_' + id]}<span class="k">${i + 1}</span></button>`).join('');
    this.hud.toolbar.style.display = owned.length > 1 ? 'flex' : 'none';
  }

  flashToolName() {
    const n = this.hud.toolName;
    n.textContent = this.t('tool.' + this.s.tool);
    n.classList.add('on');
    clearTimeout(this._tn);
    this._tn = setTimeout(() => n.classList.remove('on'), 1400);
  }

  updateHUD(dt, info) {
    const H = this.hud;
    if (!H) return;
    const s = this.s, eco = this.eco;
    const money = this.num(s.money);
    if (H.coins.textContent !== money) H.coins.textContent = money;
    const used = eco.total('backpack'), cap = eco.backpackCap();
    const bt = `${used}/${cap}`;
    if (H.bagV.textContent !== bt) { H.bagV.textContent = bt; H.bagM.style.width = `${Math.min(100, (used / cap) * 100)}%`; H.bag.classList.toggle('full', used >= cap); }
    // compass
    const yawDeg = ((-info.yaw * 180) / Math.PI) % 360;
    H.strip.style.transform = `translateX(${-yawDeg * this.compassW}px)`;
    const bearing = (x, z) => {
      const dx = x - info.pos.x, dz = z - info.pos.z;
      return (Math.atan2(dx, -dz) * 180) / Math.PI; // 0 = north (-z)
    };
    const place = (el, target) => {
      if (!target) { el.style.display = 'none'; return; }
      let b = bearing(target.x, target.z);
      let rel = ((b - yawDeg + 540) % 360) - 180;
      el.style.display = Math.abs(rel) > 80 ? 'none' : '';
      el.style.left = `${(yawDeg + rel) * this.compassW}px`;
    };
    place(this.markHome, info.base);
    place(this.markObj, info.objTarget);
    place(this.markScan, info.scanTarget);
    // target
    const tg = info.target;
    H.cross.classList.toggle('target', !!tg);
    if (tg) {
      H.tinfo.classList.add('on');
      if (H.tname.textContent !== tg.name) H.tname.textContent = tg.name;
      H.tdmg.style.width = `${Math.min(100, tg.dmg * 100)}%`;
      H.tdmg.parentElement.style.visibility = tg.dmg > 0 ? 'visible' : 'hidden';
    } else H.tinfo.classList.remove('on');
    // interact prompt
    if (info.interact) {
      H.use.classList.add('on');
      const l = this.t(info.interact.label) + (info.interact.label === 'plot.build' ? ': ' + this.t(info.interact.name) : '');
      if (H.useL.textContent !== l) H.useL.textContent = this.g.input.isTouch ? l : `[E] ${l}`;
      if (!this.g.input.isTouch) H.use.style.display = 'grid';
    } else { H.use.classList.remove('on'); if (!this.g.input.isTouch) H.use.style.display = ''; }
    const act = $('.actions', H.el);
    act.classList.toggle('riding', !!info.riding);
    act.classList.toggle('dig', !!(info.interact && info.interact.dig));
    if (!this.g.input.isTouch && info.interact) { $('.actions', H.el).style.display = 'block'; $('.act-mine', H.el).style.display = 'none'; $('.act-jump', H.el).style.display = 'none'; }
    else if (!this.g.input.isTouch) $('.actions', H.el).style.display = 'none';
    // objective
    if (info.objective !== this.lastObjective) {
      if (this.lastObjective >= 0) { H.obj.classList.remove('done'); void H.obj.offsetWidth; H.obj.classList.add('done'); }
      this.lastObjective = info.objective;
      H.objT.textContent = this.t('obj.' + info.objective);
      const hint = this.g.i18n.d['obj.hint' + info.objective];
      H.objS.textContent = hint || '';
      H.objS.style.display = hint ? '' : 'none';
    }
    if (info.fps !== undefined) H.fps.textContent = info.fps ? `${info.fps} fps` : '';
  }

  hitPulse() {
    const c = this.hud?.cross;
    if (!c) return;
    c.classList.add('hit');
    clearTimeout(this._hp);
    this._hp = setTimeout(() => c.classList.remove('hit'), 90);
  }

  flash() { const f = this.hud?.flash; if (!f) return; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }

  toast(text, kind = '', throttleKey) {
    if (!this.hud) return;
    if (throttleKey) {
      const now = performance.now();
      if (this.throttle[throttleKey] && now - this.throttle[throttleKey] < 3000) return;
      this.throttle[throttleKey] = now;
    }
    const el = h(`<div class="toast ${kind}"></div>`);
    el.textContent = text;
    this.hud.toasts.appendChild(el);
    while (this.hud.toasts.children.length > 3) this.hud.toasts.firstChild.remove();
    setTimeout(() => el.remove(), 3100);
  }

  feed(res, n) {
    if (!this.hud) return;
    // merge with a recent row of the same resource
    const last = this.hud.feed.querySelector(`[data-res="${res}"]`);
    if (last && performance.now() - +last.dataset.t < 1600) {
      const v = +last.dataset.n + n;
      last.dataset.n = v; last.dataset.t = performance.now();
      last.querySelector('span').textContent = `+${v} ${this.t('res.' + res)}`;
      last.style.animation = 'none'; void last.offsetWidth; last.style.animation = '';
      return;
    }
    const el = h(`<div class="row" data-res="${res}" data-n="${n}" data-t="${performance.now()}"><img src="${this.icon(res)}" alt=""><span></span></div>`);
    el.querySelector('span').textContent = `+${n} ${this.t('res.' + res)}`;
    this.hud.feed.prepend(el);
    while (this.hud.feed.children.length > 5) this.hud.feed.lastChild.remove();
    setTimeout(() => el.remove(), 2700);
  }

  moneyDelta(n) {
    const p = this.hud && $('.pill.coins', this.hud.el);
    if (!p) return;
    const d = h(`<span class="delta">+${this.num(n)}</span>`);
    p.appendChild(d);
    setTimeout(() => d.remove(), 1200);
  }

  // ============================================================== PANELS
  buildOverlay() {
    this.overlay = h('<div id="overlay"></div>');
    this.root.appendChild(this.overlay);
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay && this.panel !== 'discovery') this.g.closePanel();
      const el = e.target.closest('[data-act]');
      if (el) { this.g.audio.play('ui'); this.action(el.dataset.act, el.dataset, el); }
    });
    this.overlay.addEventListener('input', (e) => {
      const el = e.target.closest('[data-set]');
      if (el) this.g.setSetting(el.dataset.set, el.type === 'range' ? +el.value : el.value);
    });
    for (const ev of ['touchstart', 'touchmove', 'touchend']) this.overlay.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  }

  isOpen() { return !!this.panel; }

  open(name, arg) {
    this.panel = name;
    this.panelArg = arg;
    this.render();
    this.overlay.classList.add('on');
    this.g.audio.play('open');
  }

  close() {
    this.panel = null;
    this.overlay.classList.remove('on');
    this.overlay.innerHTML = '';
  }

  refreshPanel(names) {
    if (this.panel && names.includes(this.panel)) {
      const body = this.overlay.querySelector('.panel-body');
      const scroll = body ? body.scrollTop : 0;
      this.render();
      const nb = this.overlay.querySelector('.panel-body');
      if (nb) nb.scrollTop = scroll;
    }
  }

  head(title, icon, extra = '') {
    return `<div class="panel-head"><h2>${icon || ''}<span>${title}</span>${extra}</h2>
      <div class="money"><span style="width:22px;height:22px;display:inline-block">${ICON.coin}</span>${this.num(this.s.money)}</div>
      <button class="x" data-act="close" aria-label="${this.t('close')}">${ICON.close}</button></div>`;
  }

  costHTML(cost) {
    if (!cost) return '';
    const eco = this.eco;
    return `<div class="cost">${Object.keys(cost).map((k) => {
      const ok = k === 'coins' ? this.s.money >= cost[k] : eco.count(k) >= cost[k];
      const ic = k === 'coins' ? `<span style="width:18px;height:18px;display:inline-block">${ICON.coin}</span>` : `<img src="${this.icon(k)}" alt="">`;
      return `<span class="${ok ? '' : 'no'}" title="${k === 'coins' ? this.t('coins') : this.t('res.' + k)}">${ic}${this.num(cost[k])}${k !== 'coins' ? ` <small style="opacity:.7">${this.t('res.' + k)}</small>` : ''}</span>`;
    }).join('')}</div>`;
  }

  render() {
    const fn = this['p_' + this.panel];
    if (!fn) return;
    this.overlay.innerHTML = fn.call(this, this.panelArg);
  }

  // ---------------- pause
  p_pause() {
    const t = (k) => this.t(k);
    return `<div class="panel narrow">${this.head(t('pause.title'), ICON.menu)}
      <div class="panel-body"><div class="pause-grid">
        <button class="btn primary" data-act="close">${ICON.play}${t('pause.resume')}</button>
        <button class="btn" data-act="go" data-p="inventory">${ICON.bag}${t('pause.inventory')}</button>
        <button class="btn" data-act="go" data-p="contracts">${ICON.contract}${t('pause.contracts')}</button>
        <button class="btn" data-act="go" data-p="base">${ICON.factory}${t('pause.base')}</button>
        <button class="btn" data-act="go" data-p="map">${ICON.mapi}${t('map.title')}</button>
        <button class="btn" data-act="go" data-p="settings">${ICON.gear}${t('pause.settings')}</button>
        <button class="btn" data-act="save">${ICON.save}${t('pause.save')}</button>
      </div>
      <div style="margin-top:12px"><button class="btn ghost wide" data-act="quit">${ICON.exit}${t('pause.quit')}</button></div>
      </div></div>`;
  }

  // ---------------- inventory
  p_inventory() {
    const t = (k, v) => this.t(k, v);
    const eco = this.eco, s = this.s;
    const tab = this.invTab;
    let grid = '', side = '', cap = '';
    if (tab === 'collection') {
      const total = Object.keys(COLLECTION).length, have = Object.keys(s.collection).length;
      cap = `<div class="cap">${t('inv.collection')} ${have}/${total}<span class="meter"><i style="width:${(have / total) * 100}%"></i></span></div>`;
      grid = COLLECTION_CATEGORIES.map((c) => {
        const items = Object.keys(COLLECTION).filter((id) => COLLECTION[id].cat === c);
        if (!items.length) return '';
        const n = items.filter((id) => s.collection[id]).length;
        return `<div class="section-title">${t('col.' + c)} · ${n}/${items.length}</div><div class="grid">${items.map((id) => {
          const found = !!s.collection[id];
          return `<button class="slot ${found ? '' : 'locked'} ${this.invSel === id ? 'sel' : ''}" data-act="sel" data-id="${id}" style="${found ? `border-color:${RARITY_COLOR[COLLECTION[id].rarity]}66` : ''}"><img src="${this.icon('item.' + id)}" alt=""></button>`;
        }).join('')}</div>`;
      }).join('');
      const sel = this.invSel && COLLECTION[this.invSel] ? this.invSel : null;
      if (sel) {
        const C = COLLECTION[sel], found = !!s.collection[sel];
        side = `<img class="big-ic" src="${this.icon('item.' + sel)}" style="${found ? '' : 'filter:brightness(0) invert(.25)'}" alt="">
          <h3>${found ? t('item.' + sel) : t('inv.unknown')}</h3>
          <span class="badge" style="background:${RARITY_COLOR[C.rarity]}33;color:${RARITY_COLOR[C.rarity]};align-self:flex-start">${t('rar.' + C.rarity)}</span>
          <p>${found ? t('itemd.' + sel) : '???'}</p>
          <p>${t('col.' + C.cat)}${found ? ` · ${t('inv.found')} ${new Date(s.collection[sel].at).toLocaleDateString()}` : ''}</p>`;
      } else side = `<p>${t('disc.collection')}</p>`;
    } else {
      const where = tab;
      if (where === 'storage' && !eco.level('storage')) {
        grid = `<p class="note">${t('inv.noStorage')}</p>`;
      } else {
        const used = eco.total(where), c = where === 'backpack' ? eco.backpackCap() : eco.storageCap();
        cap = `<div class="cap">${t('inv.capacity')} ${this.num(used)}/${this.num(c)}<span class="meter"><i style="width:${Math.min(100, (used / c) * 100)}%"></i></span></div>`;
        const ids = RESOURCE_ORDER.filter((r) => s[where][r]);
        const slots = ids.map((r) => `<button class="slot ${this.invSel === r ? 'sel' : ''}" data-act="sel" data-id="${r}"><img src="${this.icon(r)}" alt=""><span class="n">${this.num(s[where][r])}</span></button>`);
        const pad = Math.max(0, 10 - slots.length);
        for (let i = 0; i < pad; i++) slots.push('<div class="slot empty"></div>');
        grid = `<div class="grid">${slots.join('')}</div>`;
      }
      const sel = this.invSel && RESOURCES[this.invSel] ? this.invSel : null;
      if (sel) {
        side = `<img class="big-ic" src="${this.icon(sel)}" alt=""><h3>${t('res.' + sel)}</h3><p>${t('resd.' + sel)}</p>
          <p>${t('inv.value')}: <b style="color:var(--gold)">${eco.price(sel)}</b> / u</p>
          <p>${t('inv.backpack')}: <b>${this.num(eco.count(sel, 'backpack'))}</b> · ${t('inv.storage')}: <b>${this.num(eco.count(sel, 'storage'))}</b></p>
          ${tab === 'backpack' && s.backpack[sel] ? `<button class="btn small" data-act="drop" data-id="${sel}">${t('inv.drop')}</button>` : ''}`;
      } else side = `<p>${t(tab === 'backpack' ? 'hud.backpack' : 'inv.storage')}</p>`;
    }
    const tabs = ['backpack', 'storage', 'collection'].map((k) => `<button class="tab ${tab === k ? 'on' : ''}" data-act="invtab" data-tab="${k}">${t('inv.' + k)}</button>`).join('');
    return `<div class="panel">${this.head(t('inv.title'), ICON.bag)}<div class="tabs">${tabs}</div>
      <div class="panel-body"><div class="split"><div>${cap}${grid}</div><div class="side">${side}</div></div></div></div>`;
  }

  // ---------------- buildings
  p_building(id) {
    const t = (k, v) => this.t(k, v);
    const eco = this.eco;
    const B = BUILDINGS[id];
    const lvl = eco.level(id);
    if (lvl === 0) return this.plotPanel(id);
    const next = eco.nextCost(id);
    const maxed = next === undefined;
    const effect = (l) => {
      if (id === 'cabin') return t('b.effect.cabin', { v: B.effect[l - 1] });
      if (id === 'sales') return t('b.effect.sales', { v: B.effect[l - 1].toFixed(2) });
      if (id === 'storage') return t('b.effect.storage', { v: this.num(B.effect[l - 1]) });
      if (id === 'workshop') return t('b.effect.workshop', { v: B.effect[l - 1] });
      if (id === 'barracks') return t('b.effect.barracks', { v: B.effect[l - 1] });
      if (id === 'generator') return t('b.effect.generator', { v: B.effect[l - 1] });
      if (id === 'lab') return t('b.effect.lab', { v: B.effect[l - 1] });
      if (id === 'garage') return t('b.effect.garage', { v: B.effect[l - 1] });
      if (id === 'expedition') return t('b.effect.expedition', { v: B.effect[l - 1] });
      if (id === 'museum') return t('b.effect.museum', { v: B.effect[l - 1] });
      if (B.project) return `${t('pj.stage')} ${l}/${B.levels.length}`;
      return t('b.effect.producer', { v: B.effect[l - 1] });
    };
    const upgrade = `<div class="card ${maxed ? 'done' : 'hl'}"><div class="main">
        <div class="title">${maxed ? t('b.max') : `${t('b.upgrade')} → ${t('b.level')} ${lvl + 1}`}</div>
        <div class="sub">${effect(lvl)}${maxed ? '' : ` → <b>${effect(lvl + 1)}</b>`}</div>
        ${maxed ? '' : this.costHTML(next)}</div>
        ${maxed ? '' : `<button class="btn primary" data-act="upgrade" data-id="${id}" ${eco.canAfford(next) ? '' : 'disabled'}>${t('b.upgrade')}</button>`}</div>`;
    let body = '';
    if (id === 'sales') body = this.salesBody();
    else if (id === 'storage') body = this.storageBody();
    else if (id === 'workshop') body = this.workshopBody();
    else if (id === 'cabin') body = this.cabinBody();
    else if (id === 'barracks') body = this.barracksBody();
    else if (id === 'garage') body = this.garageBody();
    else if (id === 'generator') body = this.generatorBody();
    else if (id === 'lab') body = this.labBody();
    else if (id === 'expedition') body = this.expeditionBody();
    else if (id === 'museum') body = this.museumBody();
    else if (BUILDINGS[id].project) body = this.projectBody(id);
    else if (PRODUCERS.includes(id)) body = this.producerBody(id);
    const tabs = id === 'sales' ? `<div class="tabs">${['sell', 'contracts', 'auto'].map((k) => `<button class="tab ${this.salesTab === k ? 'on' : ''}" data-act="salestab" data-tab="${k}">${t('sales.tab' + k[0].toUpperCase() + k.slice(1))}</button>`).join('')}</div>` : '';
    return `<div class="panel">${this.head(t('b.' + id), ICON.factory, `<span class="lvl">${t('b.level')} ${lvl}</span>`)}${tabs}
      <div class="panel-body">${body}<div class="section-title">${t('b.upgrade')}</div>${upgrade}</div></div>`;
  }

  plotPanel(id) {
    const t = (k, v) => this.t(k, v);
    const eco = this.eco;
    const B = BUILDINGS[id];
    const cost = B.levels[0];
    const reqOk = eco.requirementsMet(id);
    const req = B.requires ? this.reqHTML(B.requires) : '';
    return `<div class="panel narrow">${this.head(t('plot.build') + ': ' + t('b.' + id), ICON.build)}
      <div class="panel-body"><p class="note" style="margin-top:0">${t('bd.' + id)}</p>
      ${PRODUCERS.includes(id) ? `<div class="card"><div class="main"><div class="title">${t('prod.recipe')}</div>${this.recipeHTML(id)}</div></div>` : ''}
      ${req ? `<div class="section-title">${t('plot.requires')}</div>${req}` : ''}
      <div class="section-title">${t('cost')}</div>${this.costHTML(cost)}
      <div style="margin-top:14px"><button class="btn primary wide" data-act="upgrade" data-id="${id}" ${eco.canAfford(cost) && reqOk ? '' : 'disabled'}>${ICON.build}${t('plot.construct')}</button></div>
      </div></div>`;
  }

  recipeHTML(id) {
    const R = BUILDINGS[id].recipe;
    const side = (o) => Object.keys(o).map((k) => `<span><img src="${this.icon(k)}" alt="">${o[k]} ${this.t('res.' + k)}</span>`).join('');
    return `<div class="cost">${side(R.in)}<span style="background:none">→</span>${side(R.out)}</div>`;
  }

  salesBody() {
    const t = (k, v) => this.t(k, v);
    const eco = this.eco, s = this.s;
    if (this.salesTab === 'contracts') return this.contractsBody(true);
    if (this.salesTab === 'auto') {
      const seen = RESOURCE_ORDER.filter((r) => s.seen[r]);
      return `<p class="note" style="margin-top:0">${t('sales.autoHelp')}</p>${!eco.level('storage') ? `<p class="note" style="color:var(--orange-hi)">${t('storage.needs')}</p>` : ''}
        <div class="list">${seen.map((r) => {
          const rule = eco.rule(r);
          return `<div class="card"><img class="ic" src="${this.icon(r)}" alt=""><div class="main"><div class="title">${t('res.' + r)}</div>
            <div class="sub">${t('sales.price')}: <b>${eco.price(r)}</b></div></div>
            <div class="seg">${['keep', 'sell', 'min'].map((m) => {
              const on = m === 'min' ? rule.mode === 'sell' && rule.min > 0 : m === 'sell' ? rule.mode === 'sell' && !rule.min : rule.mode === 'keep';
              const label = m === 'keep' ? t('sales.keep') : m === 'sell' ? t('sales.sellMode') : `${t('sales.keepMin')} 50`;
              return `<button class="${on ? 'on' : ''}" data-act="rule" data-id="${r}" data-mode="${m}">${label}</button>`;
            }).join('')}</div></div>`;
        }).join('')}</div>`;
    }
    const rows = RESOURCE_ORDER.filter((r) => eco.count(r) > 0);
    const bagValue = Object.keys(s.backpack).reduce((a, r) => a + s.backpack[r] * eco.price(r), 0);
    return `<div class="row between" style="margin-bottom:10px"><span class="note">${t('sales.price')} ×${eco.priceMul().toFixed(2)}</span>
        <button class="btn primary" data-act="sellbag" ${bagValue ? '' : 'disabled'}>${ICON.sell}${t('sales.sellBackpack')} · ${this.num(bagValue)}</button></div>
      ${rows.length ? `<div class="list">${rows.map((r) => {
        const b = eco.count(r, 'backpack'), st = eco.count(r, 'storage');
        return `<div class="card"><img class="ic" src="${this.icon(r)}" alt=""><div class="main"><div class="title">${t('res.' + r)}</div>
          <div class="sub">${t('sales.price')}: <b style="color:var(--gold)">${eco.price(r)}</b> · ${t('inv.backpack')}: <b>${this.num(b)}</b>${eco.level('storage') ? ` · ${t('inv.storage')}: <b>${this.num(st)}</b>` : ''}</div></div>
          ${b ? `<button class="btn small" data-act="sell" data-id="${r}" data-from="backpack">${t('sales.sell')} ${this.num(b)}</button>` : ''}
          ${st ? `<button class="btn small" data-act="sell" data-id="${r}" data-from="storage">${t('sales.sell')} ${this.num(st)} ${ICON.factory}</button>` : ''}</div>`;
      }).join('')}</div>` : `<p class="note">${t('sales.nothing')}</p>`}`;
  }

  storageBody() {
    const t = (k, v) => this.t(k, v);
    const eco = this.eco, s = this.s;
    const used = eco.total('storage'), cap = eco.storageCap();
    const ids = RESOURCE_ORDER.filter((r) => s.storage[r]);
    return `<div class="row between" style="margin-bottom:10px"><div class="cap" style="flex:1;margin:0">${t('inv.capacity')} ${this.num(used)}/${this.num(cap)}<span class="meter"><i style="width:${Math.min(100, (used / cap) * 100)}%"></i></span></div>
      <button class="btn primary" data-act="deposit" ${eco.total('backpack') ? '' : 'disabled'}>${ICON.download}${t('storage.deposit')}</button></div>
      <div class="grid">${ids.map((r) => `<div class="slot"><img src="${this.icon(r)}" alt=""><span class="n">${this.num(s.storage[r])}</span></div>`).join('') || `<p class="note">${t('inv.empty')}</p>`}</div>`;
  }

  workshopBody() {
    const t = (k, v) => this.t(k, v);
    const eco = this.eco, s = this.s;
    const maxP = 4, maxR = 1.5;
    return `<div class="list">${TOOL_ORDER.map((id) => {
      const T = TOOLS[id];
      const owned = s.tools.includes(id);
      const avail = eco.toolAvailable(id);
      const dps = T.power / T.cooldown;
      const bars = [
        ['stat.power', T.power / maxP], ['stat.speed', Math.min(1, dps / 32)], ['stat.radius', T.radius / maxR], ['stat.reach', T.reach / 4.2], ['stat.yield', T.yieldMul / 1.5],
      ].map(([k, v]) => `<div class="stat"><span>${t(k)}</span><span class="bar"><i style="width:${Math.min(100, v * 100)}%"></i></span></div>`).join('');
      let btn;
      if (owned) btn = s.tool === id ? `<span class="badge" style="background:rgba(95,209,138,.2);color:var(--good)">${t('work.equipped')}</span>` : `<button class="btn small" data-act="equip" data-id="${id}">${t('work.equip')}</button>`;
      else if (!avail) btn = `<span class="badge" style="background:rgba(255,255,255,.06);color:var(--muted)">${ICON.lock.replace('<svg', '<svg width="14" height="14"')} ${t('work.locked', { n: T.requires.workshop })}</span>`;
      else btn = `<button class="btn primary small" data-act="buytool" data-id="${id}" ${eco.canAfford(T.cost) ? '' : 'disabled'}>${t('work.buy')}</button>`;
      return `<div class="card ${owned ? '' : avail ? 'hl' : ''}"><div class="ic" style="color:${owned ? 'var(--orange-hi)' : 'var(--ice)'}">${ICON['t_' + id]}</div>
        <div class="main"><div class="title">${t('tool.' + id)}</div><div class="sub">${t('tooldesc.' + id)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;margin-top:6px">${bars}</div>
        ${!owned && T.cost ? this.costHTML(T.cost) : ''}</div>${btn}</div>`;
    }).join('')}</div><div class="section-title">${t('veh.title')}</div>${this.vehicleCard('snowmobile')}`;
  }

  // Requirement chips for building levels / research / places.
  reqHTML(req) {
    if (!req) return '';
    const chips = Object.keys(req).map((k) => {
      let ok, label;
      if (k === 'research') { ok = this.g.research.isDone(req.research); label = '⚗ ' + this.t('rs.' + req.research); }
      else if (k === 'place') { ok = !!this.s.world.places[req.place]; label = '⛰ ' + this.t('place.' + req.place); }
      else { ok = this.eco.level(k) >= req[k]; label = `${this.t('b.' + k)} ${req[k]}`; }
      return `<span class="${ok ? '' : 'no'}">${label}</span>`;
    }).join('');
    return `<div class="cost">${chips}</div>`;
  }

  vehicleCard(type = 'snowmobile') {
    const t = (k, v) => this.t(k, v);
    const V = VEHICLES[type];
    const st = this.s.vehicles?.[type] || {};
    const lvl = st.owned ? st.level : 1;
    const cost = st.owned ? V.upgrades[st.level] : V.cost;
    const avail = this.g.vehicleAvailable(type);
    const stat = (k, v, max) => `<div class="stat"><span>${t(k)}</span><span class="bar"><i style="width:${Math.min(100, (v / max) * 100)}%"></i></span></div>`;
    const btn = !cost ? `<span class="badge" style="background:rgba(255,181,71,.15);color:var(--orange-hi)">MAX</span>`
      : `<button class="btn primary small" data-act="vehicle" data-id="${type}" ${(st.owned || avail) && this.eco.canAfford(cost) && this.g.region === 'valley' ? '' : 'disabled'}>${st.owned ? t('b.upgrade') : t('work.buy')}</button>`;
    const where = st.owned && (st.region || 'valley') !== 'valley' ? `<div class="sub">📍 ${t('region.' + st.region)}</div>` : '';
    const recall = st.owned && this.g.ride !== type ? `<button class="btn ghost small" data-act="recall" data-id="${type}">${t('veh.recall')}</button>` : '';
    return `<div class="card ${st.owned ? '' : 'hl'}"><div class="ic" style="color:var(--orange-hi)">${ICON.sled}</div>
      <div class="main"><div class="title">${t('veh.' + type)} ${st.owned ? `· ${t('b.level')} ${lvl}` : ''}</div><div class="sub">${t('vehd.' + type)}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;margin-top:6px">${stat('veh.speed', V.speed[lvl - 1], 19)}${stat('veh.cargo', V.cargo[lvl - 1], 1000)}</div>
      <div class="sub">${t('veh.cargoNote', { n: V.cargo[lvl - 1] })}</div>${where}
      ${!st.owned && !avail ? this.reqHTML(V.requires) : ''}${cost ? this.costHTML(cost) : ''}</div>
      <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">${btn}${recall}</div></div>`;
  }

  garageBody() {
    return `<p class="note" style="margin-top:0">${this.t('bd.garage')}</p><div class="list">${VEHICLE_ORDER.map((v) => this.vehicleCard(v)).join('')}</div>`;
  }

  generatorBody() {
    const t = (k, v) => this.t(k, v), eco = this.eco;
    const sup = eco.powerSupply(), dem = eco.powerDemand(), ratio = eco.powerRatio();
    const rows = PRODUCERS.filter((id) => eco.level(id)).map((id) => `<span>${t('b.' + id)} · ${POWER_USE[id] * eco.level(id)} kW</span>`).join('');
    return `<p class="note" style="margin-top:0">${t('bd.generator')}</p>
      <div class="card ${ratio < 1 ? '' : 'hl'}"><div class="main"><div class="title">${t('pw.grid')}: ${Math.round(sup)} kW · ${t('pw.demand')}: ${dem} kW</div>
      <div class="progress"><i style="width:${Math.min(100, (dem / Math.max(1, sup)) * 100)}%;background:${ratio < 1 ? 'var(--bad)' : 'linear-gradient(90deg,var(--good),var(--cyan))'}"></i></div>
      <div class="sub">${ratio < 1 ? t('pw.short', { p: Math.round(ratio * 100) }) : t('pw.ok')}</div><div class="cost">${rows}</div></div></div>`;
  }

  labBody() {
    const t = (k, v) => this.t(k, v);
    const R = this.g.research, cur = this.s.research.current;
    const curHTML = cur ? `<div class="card hl"><div class="main"><div class="title">⚗ ${t('rs.' + cur.id)}</div><div class="sub">${t('rsd.' + cur.id)}</div>
      <div class="progress"><i style="width:${Math.round(cur.progress * 100)}%;background:linear-gradient(90deg,var(--cyan),var(--ice))"></i></div>
      <div class="sub">${Math.round(cur.progress * 100)}% · ${t('rs.speed', { v: R.speed().toFixed(1) })}</div></div></div>` : `<p class="note">${t('rs.idle')}</p>`;
    const tabs = BRANCHES.map((b) => `<button class="tab ${this.labTab === b ? 'on' : ''}" data-act="labtab" data-tab="${b}">${t('rb.' + b)}</button>`).join('');
    const branch = this.labTab || 'extraction';
    const nodes = Object.keys(RESEARCH).filter((id) => RESEARCH[id].branch === branch).map((id) => {
      const N = RESEARCH[id], done = R.isDone(id), av = R.available(id), running = cur && cur.id === id;
      const btn = done ? `<span class="badge" style="background:rgba(95,209,138,.2);color:var(--good)">✓</span>`
        : running ? `<span class="badge" style="background:rgba(79,216,255,.15);color:var(--cyan)">${Math.round(cur.progress * 100)}%</span>`
        : `<button class="btn primary small" data-act="research" data-id="${id}" ${av && !cur && this.eco.canAfford(N.cost) ? '' : 'disabled'}>${t('rs.start')}</button>`;
      return `<div class="card ${done ? 'done' : av ? 'hl' : ''}"><div class="main"><div class="title">${t('rs.' + id)}</div><div class="sub">${t('rsd.' + id)}</div>
        ${!done && N.req.length ? `<div class="cost">${N.req.map((q) => `<span class="${R.isDone(q) ? '' : 'no'}">⚗ ${t('rs.' + q)}</span>`).join('')}</div>` : ''}
        ${!done ? this.costHTML(N.cost) : ''}<div class="sub">⏱ ${Math.round(N.time / R.speed())} s</div></div>${btn}</div>`;
    }).join('');
    return `${curHTML}<div class="tabs" style="padding:8px 0 0">${tabs}</div><div class="list" style="margin-top:8px">${nodes}</div>`;
  }

  expeditionBody() {
    const t = (k, v) => this.t(k, v);
    const X = this.g.expeditions, E = this.s.expeditions;
    const plan = (this.expPlan ||= { type: 'extraction', dest: 'valley', workers: [], vehicle: null });
    const dests = X.validDestinations(plan.type);
    if (!dests.includes(plan.dest)) plan.dest = dests[0] || null;
    const busy = X.busyWorkers(), busyV = X.busyVehicles();
    plan.workers = plan.workers.filter((w) => !busy.has(w));
    const active = E.active.map((x) => `<div class="card hl"><div class="main"><div class="title">${t('mis.' + x.type)} → ${t('region.' + x.dest)}</div>
      <div class="sub">${x.workers.length} ${t('wk.count').toLowerCase()}${x.vehicle ? ' · ' + t('veh.' + x.vehicle) : ''}</div>
      <div class="progress"><i style="width:${Math.round(X.progress(x) * 100)}%"></i></div>
      <div class="sub">${Math.max(0, Math.ceil(x.dur - (Date.now() - x.start) / 1000))} s</div></div></div>`).join('') || `<p class="note">${t('ex.none')}</p>`;
    const seg = (key, opts) => `<div class="seg" style="flex-wrap:wrap">${opts.map(([v, l, dis]) => `<button class="${plan[key] === v ? 'on' : ''}" data-act="explan" data-key="${key}" data-v="${v}" ${dis ? 'disabled style="opacity:.35"' : ''}>${l}</button>`).join('')}</div>`;
    const workers = this.s.workers.list.map((w) => `<button class="${plan.workers.includes(w.id) ? 'on' : ''}" data-act="exworker" data-id="${w.id}" ${busy.has(w.id) ? 'disabled style="opacity:.35"' : ''}>${w.name.split(' ')[0]} · ${t('job.' + w.job)}</button>`).join('');
    const vehicles = [['', t('ex.noVehicle')], ...VEHICLE_ORDER.filter((v) => this.s.vehicles?.[v]?.owned).map((v) => [v, t('veh.' + v), busyV.has(v) || this.g.ride === v])];
    const dur = plan.workers.length ? X.duration(plan.type, plan.workers.length, plan.vehicle) : 0;
    const can = plan.dest && plan.workers.length && E.active.length < X.slots();
    const log = E.log.slice(0, 4).map((x) => `<div class="card done"><div class="main"><div class="title">${t('mis.' + x.type)} · ${t('region.' + x.dest)}</div>
      <div class="cost">${Object.keys(x.rewards.res || {}).map((r) => `<span><img src="${this.icon(r)}" alt="">${x.rewards.res[r]}</span>`).join('')}${x.rewards.item ? `<span>✦ ${t('item.' + x.rewards.item)}</span>` : ''}${x.rewards.unlocked ? `<span>⛰ ${t('region.' + x.rewards.unlocked)}</span>` : ''}</div></div></div>`).join('');
    return `<div class="section-title" style="margin-top:0">${t('ex.active')} (${E.active.length}/${X.slots()})</div><div class="list">${active}</div>
      <div class="section-title">${t('ex.plan')}</div>
      <div class="setting"><span>${t('ex.type')}</span>${seg('type', MISSION_ORDER.map((m) => [m, t('mis.' + m)]))}</div>
      <p class="note">${t('misd.' + plan.type)}</p>
      <div class="setting"><span>${t('ex.dest')}</span>${dests.length ? seg('dest', dests.map((d) => [d, t('region.' + d)])) : `<span class="note">${t('ex.noDest')}</span>`}</div>
      <div class="setting"><span>${t('ex.crew')}</span><div class="seg" style="flex-wrap:wrap">${workers || `<span class="note" style="padding:6px">${t('wk.none')}</span>`}</div></div>
      <div class="setting"><span>${t('ex.vehicle')}</span>${seg('vehicle', vehicles.map(([v, l, d]) => [v || '', l, d]))}</div>
      <div class="row between" style="margin-top:10px"><span class="note">⏱ ${dur ? dur + ' s' : '—'}</span>
      <button class="btn primary" data-act="exstart" ${can ? '' : 'disabled'}>${t('ex.launch')}</button></div>
      ${log ? `<div class="section-title">${t('ex.log')}</div><div class="list">${log}</div>` : ''}`;
  }

  museumBody() {
    const t = (k, v) => this.t(k, v);
    const mult = BUILDINGS.museum.effect[this.eco.level('museum') - 1];
    const cats = COLLECTION_CATEGORIES.map((c) => {
      const items = Object.keys(COLLECTION).filter((id) => COLLECTION[id].cat === c);
      const have = items.filter((id) => this.s.collection[id]).length;
      const reward = Math.round(items.reduce((a, id) => a + COLLECTION[id].reward, 0) * 0.5 * mult);
      const claimed = this.s.museumClaims[c];
      const btn = claimed ? `<span class="badge" style="background:rgba(95,209,138,.2);color:var(--good)">✓</span>`
        : `<button class="btn primary small" data-act="claim" data-id="${c}" ${have === items.length ? '' : 'disabled'}>+${this.num(reward)}</button>`;
      return `<div class="card ${have === items.length ? 'hl' : ''}"><div class="main"><div class="title">${t('col.' + c)} · ${have}/${items.length}</div>
        <div class="progress"><i style="width:${(have / items.length) * 100}%"></i></div>
        <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(44px,1fr));margin-top:6px">${items.map((id) => `<div class="slot ${this.s.collection[id] ? '' : 'locked'}" title="${this.s.collection[id] ? t('item.' + id) : '???'}"><img src="${this.icon('item.' + id)}" alt=""></div>`).join('')}</div></div>${btn}</div>`;
    }).join('');
    return `<p class="note" style="margin-top:0">${t('bd.museum')}</p><div class="list">${cats}</div>`;
  }

  projectBody(id) {
    const t = (k, v) => this.t(k, v);
    const B = BUILDINGS[id], l = this.eco.level(id), n = B.levels.length;
    const done = l >= n;
    return `<p class="note" style="margin-top:0">${t('bd.' + id)}</p>
      <div class="card ${done ? 'hl' : ''}"><div class="main"><div class="title">${t('pj.stage')} ${l}/${n}</div>
      <div class="progress"><i style="width:${(l / n) * 100}%"></i></div>
      <div class="sub">${done ? t('pj.done.' + id) : t('pj.reward.' + id)}</div></div></div>`;
  }

  barracksBody() {
    const t = (k, v) => this.t(k, v);
    const W = this.g.workers, eco = this.eco;
    W.refreshCandidates();
    const list = W.w.list;
    const rates = W.rates();
    const rateHTML = Object.keys(rates).map((r) => `<span><img src="${this.icon(r)}" alt="">${rates[r].toFixed(1)}${t('wk.perMin')}</span>`).join('');
    const team = list.length ? list.map((w) => {
      const need = XP_PER_LEVEL[w.level] || 0;
      const xpPct = w.level >= MAX_LEVEL ? 100 : Math.min(100, ((w.xp || 0) / need) * 100);
      const cost = W.trainCost(w);
      const jobs = JOB_ORDER.map((j) => `<button class="${w.job === j ? 'on' : ''}" data-act="assign" data-id="${w.id}" data-job="${j}" ${W.canDoJob(j) ? '' : 'disabled style="opacity:.35"'}>${t('job.' + j)}</button>`).join('');
      return `<div class="card"><div class="ic" style="display:grid;place-items:center"><div style="width:40px;height:40px;border-radius:50%;background:#${w.jacket.toString(16).padStart(6, '0')};border:3px solid #${JOBS[w.job].color.toString(16).padStart(6, '0')}"></div></div>
        <div class="main"><div class="title">${w.name} <span class="lvl" style="font-size:14px;color:var(--muted)">· ${t('wk.level')} ${w.level}</span></div>
        <div class="sub">${t('jobd.' + w.job)}</div>
        <div class="sub">${t('wk.prod')}: <b>×${W.productivity(w).toFixed(2)}</b>${w.talent ? ` · ${t('wk.talent')} +${Math.round(w.talent * 100)}%` : ''}</div>
        <div class="progress" title="${t('wk.xp')}"><i style="width:${xpPct}%;background:linear-gradient(90deg,var(--cyan),var(--ice))"></i></div>
        <div class="seg" style="margin-top:6px;flex-wrap:wrap">${jobs}</div></div>
        ${w.level < MAX_LEVEL ? `<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">${this.costHTML(cost)}<button class="btn small ${W.canTrain(w) ? 'primary' : ''}" data-act="train" data-id="${w.id}" ${W.canTrain(w) && eco.canAfford(cost) ? '' : 'disabled'}>${t('wk.train')}</button></div>` : `<span class="badge" style="background:rgba(255,181,71,.15);color:var(--orange-hi)">MAX</span>`}</div>`;
    }).join('') : `<p class="note">${t('wk.none')}</p>`;
    const left = Math.max(0, W.w.next - Date.now());
    const mm = String(Math.floor(left / 60000)).padStart(2, '0'), ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
    const full = list.length >= W.capacity();
    const cands = W.w.candidates.map((c) => `<div class="card"><div class="ic" style="display:grid;place-items:center"><div style="width:40px;height:40px;border-radius:50%;background:#${c.jacket.toString(16).padStart(6, '0')};border:3px solid #${c.helmet.toString(16).padStart(6, '0')}"></div></div>
      <div class="main"><div class="title">${c.name}</div><div class="sub">${t('job.' + c.job)} · ${t('wk.level')} ${c.level}${c.talent ? ` · ${t('wk.talent')} +${Math.round(c.talent * 100)}%` : ''}</div></div>
      <button class="btn primary small" data-act="hire" data-id="${c.id}" ${full || this.s.money < W.nextHireCost() ? 'disabled' : ''}>${t('wk.hire')} · ${this.num(W.nextHireCost())}</button></div>`).join('');
    return `<div class="row between" style="margin-bottom:6px"><div class="section-title" style="margin:0">${t('wk.team')} ${list.length}/${W.capacity()}</div>
        ${rateHTML ? `<div class="cost" style="margin:0">${t('wk.output')}: ${rateHTML}</div>` : ''}</div>
      <div class="list">${team}</div>
      <div class="row between"><div class="section-title">${t('wk.candidates')}</div><div class="timer">${ICON.clock.replace('<svg', '<svg width="16" height="16"')} ${t('wk.newIn')} ${mm}:${ss}</div></div>
      ${full ? `<p class="note" style="color:var(--orange-hi)">${t('wk.full')}</p>` : ''}
      <div class="list">${cands}</div>`;
  }

  cabinBody() {
    const t = (k, v) => this.t(k, v);
    const st = this.s.stats;
    const mins = Math.floor(st.playTime / 60);
    return `<p class="note" style="margin-top:0">${t('bd.cabin')}</p>
      <div class="cols2"><div class="card"><div class="main"><div class="title">${t('cabin.stats')}</div>
        <div class="sub">${t('cabin.hits')}: <b>${this.num(st.hits)}</b></div><div class="sub">${t('cabin.broken')}: <b>${this.num(st.broken)}</b></div>
        <div class="sub">${t('cabin.earned')}: <b>${this.num(st.earned)}</b></div><div class="sub">${t('cabin.time')}: <b>${Math.floor(mins / 60)}h ${mins % 60}m</b></div></div></div>
        <div class="card"><div class="main"><div class="title">${t('cabin.save')}</div><div class="sub">${this.g.lastSaveText()}</div></div>
        <button class="btn" data-act="save">${ICON.save}</button></div></div>`;
  }

  producerBody(id) {
    const t = (k, v) => this.t(k, v);
    const P = this.s.production[id] || {};
    const B = BUILDINGS[id];
    const l = this.eco.level(id);
    const running = P.running;
    return `<p class="note" style="margin-top:0">${t('bd.' + id)} ${t('prod.chain')}</p>
      <div class="card ${running ? 'hl' : ''}"><div class="main"><div class="title">${running ? t('prod.running') : t('prod.idle')}</div>
      ${this.recipeHTML(id)}
      <div class="sub" style="margin-top:6px">${t('prod.rate')}: <b>${t('b.effect.producer', { v: B.effect[l - 1] })}</b> · ${t('prod.made')}: <b>${this.num(P.made || 0)}</b></div>
      <div class="progress"><i style="width:${Math.min(100, (P.progress || 0) * 100)}%"></i></div>
      <div class="sub">⚡ ${POWER_USE[id] * l} kW · ${t('pw.speed', { p: Math.round(this.eco.powerRatio() * 100) })}</div></div></div>
      <div class="section-title">${t('lg.title')}</div>
      ${this.g.research.isDone('in1') ? `<div class="seg" style="flex-wrap:wrap">${this.eco.linkTargets(id).map((tg) => `<button class="${this.eco.link(id) === tg ? 'on' : ''}" data-act="link" data-id="${id}" data-v="${tg}">${tg === 'storage' ? t('b.storage') : tg === 'sales' ? t('lg.sales') : t('b.' + tg)}</button>`).join('')}</div><p class="note">${t('lg.help')}</p>` : `<p class="note">${t('lg.locked')}</p>`}`;
  }

  // ---------------- contracts
  p_contracts() {
    return `<div class="panel">${this.head(this.t('con.title'), ICON.contract)}<div class="panel-body">${this.contractsBody(false)}</div></div>`;
  }

  contractsBody(atSales) {
    const t = (k, v) => this.t(k, v);
    const eco = this.eco, C = this.s.contracts;
    eco.refreshContracts();
    const left = Math.max(0, C.nextRefresh - Date.now());
    const hh = String(Math.floor(left / 3600000)).padStart(2, '0'), mm = String(Math.floor((left % 3600000) / 60000)).padStart(2, '0'), ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
    const card = (c, active) => {
      const have = eco.count(c.res);
      const ok = have >= c.n;
      return `<div class="card ${active && ok ? 'hl' : ''}"><img class="ic" src="${this.icon(c.res)}" alt=""><div class="main">
        <div class="title">${t('con.deliverN', { n: this.num(c.n), res: t('res.' + c.res) })}</div>
        <div class="sub">${t('con.reward')}: <b style="color:var(--gold)">${this.num(c.reward)}</b> ${t('coins').toLowerCase()}</div>
        ${active ? `<div class="progress"><i style="width:${Math.min(100, (have / c.n) * 100)}%"></i></div><div class="sub">${this.num(Math.min(have, c.n))}/${this.num(c.n)}</div>` : ''}</div>
        ${active
          ? (atSales ? `<button class="btn primary" data-act="deliver" data-id="${c.id}" ${ok ? '' : 'disabled'}>${t('con.deliver')}</button>` : `<span class="note">${t('con.atSales')}</span>`)
            + `<button class="btn ghost small" data-act="abandon" data-id="${c.id}" aria-label="${t('con.abandon')}">${ICON.close.replace('<svg', '<svg width="16" height="16"')}</button>`
          : `<button class="btn primary" data-act="accept" data-id="${c.id}" ${C.active.length >= 3 ? 'disabled' : ''}>${t('con.accept')}</button>`}</div>`;
    };
    return `<div class="section-title">${t('con.active')} (${C.active.length}/3) · ${t('con.completed')}: ${C.done}</div>
      <div class="list">${C.active.length ? C.active.map((c) => card(c, true)).join('') : `<p class="note">${t('con.none')}</p>`}</div>
      <div class="row between"><div class="section-title">${t('con.available')}</div><div class="timer">${ICON.clock.replace('<svg', '<svg width="16" height="16"')} ${t('con.refresh')}: ${hh}:${mm}:${ss}</div></div>
      <div class="list">${C.available.map((c) => card(c, false)).join('')}</div>`;
  }

  // ---------------- base overview
  p_base() {
    const t = (k, v) => this.t(k, v);
    const eco = this.eco;
    const W = this.g.workers;
    const rates = W.rates();
    const crew = `<div class="card hl"><div class="ic" style="color:var(--ice)">${ICON.hand}</div><div class="main"><div class="title">${t('wk.count')}: ${W.w.list.length}/${W.capacity()}</div>
      <div class="cost">${Object.keys(rates).map((r) => `<span><img src="${this.icon(r)}" alt="">${rates[r].toFixed(1)}${t('wk.perMin')}</span>`).join('') || `<span>${t('wk.none')}</span>`}</div></div></div>`;
    return `<div class="panel">${this.head(t('base.title'), ICON.factory)}<div class="panel-body"><div class="list">${crew}${BUILDING_ORDER.map((id) => {
      const l = eco.level(id);
      const P = this.s.production[id];
      const status = PRODUCERS.includes(id) && l ? (P && P.running ? `<span class="badge" style="background:rgba(95,209,138,.2);color:var(--good)">${t('prod.running')}</span>` : `<span class="badge" style="background:rgba(255,181,71,.15);color:var(--orange-hi)">${t('prod.idle')}</span>`) : '';
      return `<div class="card ${l ? '' : 'done'}"><div class="ic" style="color:var(--ice)">${l ? ICON.factory : ICON.build}</div><div class="main">
        <div class="title">${t('b.' + id)} ${l ? `· ${t('b.level')} ${l}` : ''}</div><div class="sub">${l ? t('bd.' + id) : t('plot.forSale')}</div>
        ${!l ? this.costHTML(BUILDINGS[id].levels[0]) : ''}</div>${status}</div>`;
    }).join('')}</div></div></div>`;
  }

  // ---------------- settings
  p_settings() {
    const t = (k, v) => this.t(k, v);
    const st = this.g.settings;
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(st[key]) === String(v) ? 'on' : ''}" data-act="setv" data-key="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const range = (key, min, max, step) => `<input type="range" min="${min}" max="${max}" step="${step}" value="${st[key]}" data-set="${key}">`;
    const tog = (key) => `<button class="toggle ${st[key] ? 'on' : ''}" data-act="toggle" data-key="${key}"></button>`;
    const inGame = this.g.playing;
    return `<div class="panel">${this.head(t('set.title'), ICON.gear)}<div class="panel-body"><div class="cols2"><div>
      <div class="section-title">${t('set.graphics')}</div>
      <div class="setting"><span>${t('set.quality')}</span>${seg('quality', [['auto', t('set.auto')], ['low', t('set.low')], ['medium', t('set.medium')], ['high', t('set.high')]])}</div>
      <div class="setting"><span>${t('set.fps')}</span>${tog('showFps')}</div>
      <div class="section-title">${t('set.controls')}</div>
      <div class="setting"><span>${t('set.sens')}</span>${range('sensitivity', 0.3, 2.5, 0.05)}</div>
      <div class="setting"><span>${t('set.joy')}</span>${range('joySize', 0.7, 1.4, 0.05)}</div>
      <div class="setting"><span>${t('set.invert')}</span>${tog('invertY')}</div>
      <div class="setting"><span>${t('set.haptics')}</span>${tog('haptics')}</div>
      <div class="setting"><span>${t('set.lang')}</span>${seg('lang', [['auto', 'Auto'], ['es', 'Español'], ['en', 'English']])}</div>
    </div><div>
      <div class="section-title">${t('set.audio')}</div>
      <div class="setting"><span>${t('set.master')}</span>${range('master', 0, 1, 0.05)}</div>
      <div class="setting"><span>${t('set.sfx')}</span>${range('sfx', 0, 1, 0.05)}</div>
      <div class="setting"><span>${t('set.music')}</span>${range('music', 0, 1, 0.05)}</div>
      <div class="setting"><span>${t('set.ambient')}</span>${range('ambient', 0, 1, 0.05)}</div>
      <div class="section-title">${t('set.save')}</div>
      <div class="row" style="flex-wrap:wrap;gap:8px">
        ${inGame ? `<button class="btn small" data-act="save">${ICON.save}${t('set.saveNow')}</button>` : ''}
        ${inGame ? `<button class="btn small" data-act="export">${ICON.download}${t('set.export')}</button>` : ''}
        <button class="btn small" data-act="import">${ICON.upload}${t('set.import')}</button>
        <button class="btn small danger" data-act="wipe">${ICON.trash}${t('set.delete')}</button>
      </div>
      <p class="note">${this.g.lastSaveText()}</p>
    </div></div></div></div>`;
  }

  p_map() {
    const t = (k, v) => this.t(k, v);
    const g = this.g, U = this.s.unlocked || { valley: true };
    const sel = this.mapSel || g.region;
    const nodes = REGION_ORDER.map((id) => {
      const R = REGIONS[id], open = !!U[id], here = g.region === id;
      return `<button class="map-node ${open ? 'open' : 'locked'} ${sel === id ? 'sel' : ''} ${here ? 'here' : ''} r-${id}" style="left:${R.pos[0]}%;top:${R.pos[1]}%" data-act="mapsel" data-id="${id}">
        <span class="pin">${open ? (id === 'valley' ? ICON.home : ICON.flag) : ICON.lock}</span><span class="nm">${t('region.' + id)}</span></button>`;
    }).join('');
    const R = REGIONS[sel], open = !!U[sel];
    const items = Object.keys(COLLECTION).filter((k) => COLLECTION[k].region === sel);
    const found = items.filter((k) => this.s.collection[k]).length;
    const ws = sel === 'valley' ? this.s.world : (this.s.regions || {})[sel];
    const dug = ws ? ws.carves.length : 0;
    let action;
    if (g.region === sel) action = `<span class="badge" style="background:rgba(79,216,255,.15);color:var(--cyan)">${t('map.here')}</span>`;
    else if (open) action = `<button class="btn primary wide" data-act="travel" data-id="${sel}">${t('map.explore')}</button>`;
    else action = `${this.reqHTML(R.requires)}${this.costHTML(R.unlock)}<button class="btn primary wide" data-act="unlock" data-id="${sel}" style="margin-top:8px" ${g.regionRequirementsMet(sel) && this.eco.canAfford(R.unlock) ? '' : 'disabled'}>${ICON.lock}${t('map.unlock')}</button><p class="note">${t('map.orExpedition')}</p>`;
    return `<div class="panel">${this.head(t('map.title'), ICON.mapi)}<div class="panel-body"><div class="split">
      <div class="world-map"><svg class="map-art" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs><radialGradient id="mg" cx=".5" cy=".5" r=".7"><stop offset="0" stop-color="#2a5a8f"/><stop offset="1" stop-color="#0a1a33"/></radialGradient></defs>
        <rect width="100" height="100" fill="url(#mg)"/>
        <path d="M50 55 L28 30 M50 55 L76 26 M50 55 L22 74 M50 55 L78 76" stroke="#8fd3ff" stroke-width=".5" stroke-dasharray="1.5 1.5" opacity=".6"/>
        <g opacity=".35" fill="#cfe9ff">${Array.from({ length: 26 }, (_, i) => `<path d="M${(i * 37) % 100} ${(i * 53) % 100} l3 -5 l3 5z"/>`).join('')}</g>
      </svg>${nodes}</div>
      <div class="side"><h3>${t('region.' + sel)}</h3><p>${t('regiond.' + sel)}</p>
        <div class="section-title" style="margin:6px 0 2px">${t('map.resources')}</div>
        <div class="cost">${R.resources.map((r) => `<span><img src="${this.icon(r)}" alt="">${t('res.' + r)}</span>`).join('')}</div>
        <p>${t('map.finds')}: <b>${found}/${items.length}</b>${open ? ` · ${t('map.dug')}: <b>${this.num(dug)}</b>` : ''}</p>
        ${action}</div></div></div></div>`;
  }

  p_shop() {
    const t = (k, v) => this.t(k, v);
    const eco = this.eco;
    const tab = this.shopTab || 'buildings';
    const tabs = ['buildings', 'tools', 'vehicles'].map((k) => `<button class="tab ${tab === k ? 'on' : ''}" data-act="shoptab" data-tab="${k}">${t('shop.' + k)}</button>`).join('');
    let body;
    if (tab === 'tools') body = this.workshopBody();
    else if (tab === 'vehicles') body = this.garageBody();
    else {
      const inValley = this.g.region === 'valley';
      body = (inValley ? '' : `<p class="note" style="color:var(--orange-hi);margin-top:0">${t('shop.onlyBase')}</p>`) + `<div class="list">${BUILDING_ORDER.map((id) => {
        const B = BUILDINGS[id], l = eco.level(id), next = eco.nextCost(id), maxed = next === undefined;
        const reqOk = eco.requirementsMet(id);
        const can = inValley && !maxed && reqOk && eco.canAfford(next);
        const btn = maxed ? `<span class="badge" style="background:rgba(255,181,71,.15);color:var(--orange-hi)">MAX</span>`
          : `<button class="btn ${l ? '' : 'primary'} small" data-act="upgrade" data-id="${id}" ${can ? '' : 'disabled'}>${l ? t('b.upgrade') : t('plot.construct')}</button>`;
        return `<div class="card ${l ? '' : 'hl'}"><div class="ic" style="color:${l ? 'var(--orange-hi)' : 'var(--ice)'}">${l ? ICON.factory : ICON.build}</div>
          <div class="main"><div class="title">${t('b.' + id)} ${l ? `<span class="lvl" style="font-size:14px;color:var(--muted)">· ${t('b.level')} ${l}</span>` : ''}</div>
          <div class="sub">${t('bd.' + id)}</div>${!reqOk && !l ? this.reqHTML(B.requires) : ''}${!maxed ? this.costHTML(next) : ''}</div>
          <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">${btn}${l && inValley ? `<button class="btn ghost small" data-act="openb" data-id="${id}">${t('shop.open')}</button>` : ''}</div></div>`;
      }).join('')}</div>`;
    }
    return `<div class="panel">${this.head(t('shop.title'), ICON.build)}<div class="tabs">${tabs}</div><div class="panel-body">${body}</div></div>`;
  }

  p_credits() {
    return `<div class="panel narrow">${this.head(this.t('cred.title'), ICON.list)}<div class="panel-body"><p class="note" style="font-size:15px">${this.t('cred.body')}</p></div></div>`;
  }

  // ---------------- modals
  p_discovery(arg) {
    const t = (k, v) => this.t(k, v);
    if (arg.place) {
      return `<div class="panel narrow"><div class="discovery"><div class="kicker">${t('disc.place')}</div><h2>${t('place.' + arg.place)}</h2>
        <div style="color:var(--cyan);width:90px;height:90px;margin:8px auto">${ICON.cave}</div>
        <button class="btn primary" data-act="close">${t('ok')}</button></div></div>`;
    }
    const C = COLLECTION[arg.id];
    return `<div class="panel narrow"><div class="discovery"><div class="kicker">${t('disc.title')}</div>
      <img src="${this.icon('item.' + arg.id)}" alt=""><h2>${t('item.' + arg.id)}</h2>
      <span class="badge" style="background:${RARITY_COLOR[C.rarity]}33;color:${RARITY_COLOR[C.rarity]}">${t('rar.' + C.rarity)} · ${t('col.' + C.cat)}</span>
      <p>${t('itemd.' + arg.id)}</p>
      <div class="cost" style="justify-content:center;margin-bottom:14px"><span><span style="width:18px;height:18px;display:inline-block">${ICON.coin}</span>+${this.num(C.reward)}</span><span>${t('disc.collection')}</span></div>
      <button class="btn primary" data-act="close">${t('ok')}</button></div></div>`;
  }

  p_confirm(arg) {
    return `<div class="panel narrow"><div class="panel-body confirm"><p>${arg.text}</p><div class="row" style="justify-content:flex-end;gap:8px">
      ${arg.onYes ? `<button class="btn" data-act="close">${this.t('no')}</button><button class="btn primary" data-act="yes">${this.t('yes')}</button>` : `<button class="btn primary" data-act="close">${this.t('ok')}</button>`}</div></div></div>`;
  }
  confirm(text, onYes) { this.prevPanel = this.panel ? { p: this.panel, a: this.panelArg } : null; this.open('confirm', { text, onYes }); }
  alert(text) { this.prevPanel = this.panel ? { p: this.panel, a: this.panelArg } : null; this.open('confirm', { text }); }

  // ============================================================== actions
  action(a, d) {
    const g = this.g, eco = this.eco;
    switch (a) {
      case 'close':
        if (this.panel === 'confirm' && this.prevPanel) { const p = this.prevPanel; this.prevPanel = null; this.open(p.p, p.a); return; }
        g.closePanel(); break;
      case 'yes': { const fn = this.panelArg.onYes; this.prevPanel = null; this.close(); if (!g.playing) this.overlay.classList.remove('on'); fn(); break; }
      case 'go': this.open(d.p); break;
      case 'save': g.save(true); break;
      case 'quit': g.quitToMenu(); break;
      case 'invtab': this.invTab = d.tab; this.invSel = null; this.render(); break;
      case 'sel': this.invSel = d.id; this.render(); break;
      case 'drop': eco.remove(d.id, eco.count(d.id, 'backpack'), 'backpack'); this.invSel = null; this.render(); break;
      case 'salestab': this.salesTab = d.tab; this.render(); break;
      case 'upgrade': g.upgrade(d.id); break;
      case 'sell': { const n = eco.sell(d.id, eco.count(d.id, d.from), d.from); if (n) { g.audio.play('coins'); g.onSale(); } this.render(); break; }
      case 'sellbag': { const n = eco.sellAll('backpack'); if (n) { g.audio.play('coins'); this.toast(this.t('sales.earned', { n: this.num(n) }), 'good'); g.onSale(); } this.render(); break; }
      case 'rule': {
        const m = d.mode;
        if (m === 'keep') eco.setRule(d.id, 'keep', 0);
        if (m === 'sell') eco.setRule(d.id, 'sell', 0);
        if (m === 'min') eco.setRule(d.id, 'sell', 50);
        this.render(); break;
      }
      case 'deposit': g.deposit(); break;
      case 'buytool': g.buyTool(d.id); break;
      case 'equip': g.equip(d.id); this.render(); break;
      case 'accept': if (!eco.acceptContract(+d.id)) g.audio.play('error'); break;
      case 'deliver': g.deliver(+d.id); break;
      case 'hire': g.hire(+d.id); break;
      case 'vehicle': g.buyVehicle(d.id); break;
      case 'shoptab': this.shopTab = d.tab; this.render(); break;
      case 'openb': this.open('building', d.id); break;
      case 'recall': g.recallVehicle(d.id); break;
      case 'labtab': this.labTab = d.tab; this.render(); break;
      case 'research': if (!g.research.start(d.id)) g.audio.play('error'); break;
      case 'link': this.eco.setLink(d.id, d.v); this.render(); break;
      case 'explan': this.expPlan[d.key] = d.v || null; this.render(); break;
      case 'exworker': { const id = +d.id, w = this.expPlan.workers; const i = w.indexOf(id); if (i >= 0) w.splice(i, 1); else w.push(id); this.render(); break; }
      case 'exstart': { const r = g.expeditions.start(this.expPlan); if (r === true) { this.expPlan.workers = []; g.audio.play('build'); } else g.audio.play('error'); this.render(); break; }
      case 'claim': g.claimCollection(d.id); break;
      case 'travel': g.travel(d.id); break;
      case 'unlock': g.unlockRegion(d.id); break;
      case 'mapsel': this.mapSel = d.id; this.render(); break;
      case 'assign': g.workers.assign(+d.id, d.job); break;
      case 'train': if (!g.workers.train(+d.id)) g.audio.play('error'); break;
      case 'abandon': eco.abandonContract(+d.id); break;
      case 'setv': g.setSetting(d.key, d.v); this.render(); break;
      case 'toggle': g.setSetting(d.key, !g.settings[d.key]); this.render(); break;
      case 'export': g.saves.exportFile(g.state); break;
      case 'import': g.importSave(); break;
      case 'wipe': this.confirm(this.t('set.confirmDelete'), () => g.wipeSave()); break;
      default: break;
    }
  }

  // Name shown under the crosshair.
  targetName(tgt) {
    if (!tgt) return null;
    if (tgt.kind === 'prop') return { name: this.t('prop.' + tgt.prop.type), dmg: tgt.prop.dmg / tgt.prop.hp };
    if (tgt.kind === 'discovery') return { name: '✦ ' + this.t('item.' + tgt.item.id), dmg: 0 };
    const M = MATERIALS[tgt.mat];
    return { name: this.t('mat.' + (M ? M.key : 'ice')), dmg: tgt.dmg || 0 };
  }
}
