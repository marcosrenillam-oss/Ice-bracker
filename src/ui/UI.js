// HTML interface: the home's top bar, ⋯ menu and panels, chats with neighbours, the drive HUD, the end-of-day summary, pause and toasts.
import { thumb, objThumb } from '../game/thumbs.js';
import { FURNITURE, FURN_CATS, HOUSE_WALLS, HOUSE_FLOORS, furnById } from '../game/furniture.js';
import { model, hasModel } from '../game/assets.js';
import { LOOKS } from '../game/looks.js';
import { HAPTIC } from '../engine/haptics.js';
import './style.css';
import { RECIPES, INGREDIENTS, DISTRICTS, UPGRADES, COSMETICS, COSMETIC_TABS, ROOM_CATS, TRUCK_TIERS, VIPS, VIP_GIFTS, districtById, WARDROBE, BUFFS, STORY, isFestivalDay } from '../game/data.js';

const ICON = {
  route: '<path d="M6 19a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zm12-9a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zM6 14V9a4 4 0 0 1 4-4h2m6 5v5a4 4 0 0 1-4 4h-2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  truck: '<path d="M3 7a2 2 0 0 1 2-2h9v10H3zM14 9h4l3 3v3h-7z" fill="currentColor"/><circle cx="7" cy="17" r="2.2" fill="currentColor"/><circle cx="17" cy="17" r="2.2" fill="currentColor"/>',
  market: '<path d="M4 9h16l-1.5 10a2 2 0 0 1-2 1.7h-9a2 2 0 0 1-2-1.7zM8 9l2-5m6 5-2-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>',
  book: '<path d="M5 4h9a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 9h5m-5 3.5h5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  diary: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor"/>',
  gear: '<path d="M4 7h9m4 0h3M4 17h3m4 0h9M4 12h5m4 0h7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="15" cy="7" r="2.2" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="9" cy="17" r="2.2" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="11" cy="12" r="2.2" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  knife: '<path d="M3 17 17 3c2 2 2 5 0 7L9 18z" fill="currentColor"/><path d="M9 18l-3 3" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  tray: '<rect x="3" y="12" width="18" height="4" rx="1.5" fill="currentColor"/><path d="M6 12a6 6 0 0 1 12 0" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  radio: '<rect x="3" y="8" width="18" height="12" rx="3" fill="currentColor"/><circle cx="9" cy="14" r="3" fill="#FFF9F0"/><path d="M15 12h3m-3 3h3M7 8l9-5" stroke="#FFF9F0" stroke-width="1.8" stroke-linecap="round"/>',
  fridge: '<rect x="6" y="2.5" width="12" height="19" rx="3" fill="currentColor"/><path d="M6 10h12M9 6v2m0 5v3" stroke="#FFF9F0" stroke-width="1.8" stroke-linecap="round"/>',
  lantern: '<ellipse cx="12" cy="13" rx="6" ry="7" fill="currentColor"/><path d="M9 5.5h6m-6 15h6M12 2v3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  sign: '<rect x="3" y="5" width="18" height="10" rx="2.5" fill="currentColor"/><path d="M8 15v5m8-5v5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10V8a4 4 0 0 1 8 0v2" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z" fill="currentColor"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor"/>',
  duo: '<circle cx="8.5" cy="8" r="3.2" fill="currentColor"/><circle cx="16" cy="9" r="2.7" fill="currentColor"/><path d="M2.5 19.5c.4-3.6 2.9-5.8 6-5.8s5.6 2.2 6 5.8zM14.6 14.2c.5-.2 1-.2 1.4-.2 2.7 0 4.8 1.9 5.2 5.5h-4.4c-.2-2.2-1-4-2.2-5.3z" fill="currentColor"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.9 2-2 0-1.3-1-1.7-1-2.8 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="7.5" cy="11" r="1.5" fill="currentColor"/><circle cx="10" cy="7" r="1.5" fill="currentColor"/><circle cx="15" cy="7.5" r="1.5" fill="currentColor"/>',
  house: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" fill="currentColor"/>',
  brush: '<path d="M14.5 3.5 20.5 9.5 11 19l-6-6z" fill="currentColor"/><path d="M5 13l6 6-2.5 2.5H3v-5.5z" fill="currentColor" opacity=".55"/>',
  rotate: '<path d="M19 12a7 7 0 1 1-2.1-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M20 3v5h-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  box: '<path d="M3 8l9-4 9 4v9l-9 4-9-4z" fill="currentColor" opacity=".55"/><path d="M3 8l9 4 9-4M12 12v9" fill="none" stroke="currentColor" stroke-width="2"/>',
  horn: '<path d="M4 10v4h3l6 4V6L7 10z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6m2-9a8 8 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
const svg = (k, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const coin = '<i class="coin"></i>';
const THEME_ART = {
  sakura: 'linear-gradient(180deg,#BFE4F5 0 45%,#FFC9D7 45% 62%,#8CC461 62%)',
  harbor: 'linear-gradient(180deg,#BFE4F5 0 40%,#3F8FC0 40% 70%,#B98A5E 70%)',
  campus: 'linear-gradient(180deg,#BFE4F5 0 35%,#C96F53 35% 66%,#7CB342 66%)',
  beach: 'linear-gradient(180deg,#FFD39A 0 38%,#38B6D6 38% 62%,#F3DDB0 62%)',
  neon: 'linear-gradient(180deg,#151A42 0 40%,#C77DFF 40% 44%,#33306A 44% 70%,#3A3550 70%)',
  festival: 'radial-gradient(circle at 70% 22%,#FFD36B 0 6%,transparent 7%),radial-gradient(circle at 30% 30%,#FF7A8A 0 4%,transparent 5%),linear-gradient(180deg,#1C2350 0 46%,#E8455B 46% 52%,#2A2F5A 52% 70%,#8A5A3A 70%)',
};

// Where each district sits on the coast map (percent of the map box).
// animals the partner can be (all Kenney Cube Pets)
const PARTNERS = [['panda', 'Panda'], ['cat', 'Gato'], ['dog', 'Perro'], ['penguin', 'Pingüino'], ['koala', 'Koala'], ['tiger', 'Tigre'], ['chick', 'Pollito'], ['monkey', 'Mono'], ['bunny', 'Conejo']];
const MAP_PINS = { parque: [22, 64], puerto: [68, 52], campus: [30, 30], playa: [82, 82], festival: [50, 44], neon: [60, 16], onsen: [10, 20], lonja: [88, 34], templo: [38, 8] };
const MENU = [['route', 'Ruta', 'route'], ['truck', 'Camión', 'truck'], ['market', 'Mercado', 'market'], ['book', 'Recetas', 'book'], ['diary', 'Diario', 'diary'], ['settings', 'Ajustes', 'gear']];
const TITLES = { route: 'Ruta del día', truck: 'Tu camión', market: 'Mercado', book: 'Recetario', diary: 'Diario', house: 'Decorar' };

export class UI {
  constructor(root, game) {
    this.root = root; this.game = game; this.state = game.state;
    game.ui = this;
    this.tab = null; this.subTab = 'paint'; this.roomTab = 'wall'; this.selDistrict = this.state.d.district;
    root.insertAdjacentHTML('beforeend', `
      <div class="hub hidden">
        <header class="topbar">
          <div class="pill day"><span>Día</span><b></b></div>
          <div class="pill money">${coin}<b></b></div>
          <div class="pill rep">${svg('star')}<b></b></div>
          <button class="pill duo" aria-label="Jugar con otro móvil">${svg('duo')}<span></span></button>
          <button class="pill icon more" aria-label="Menú" aria-expanded="false" aria-haspopup="true"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2.4"/><circle cx="12" cy="12" r="2.4"/><circle cx="19" cy="12" r="2.4"/></svg></button>
        </header>
        <nav class="menu hidden" role="menu">${MENU.map(([k, n, ic]) => `<button role="menuitem" data-open="${k}">${svg(ic)}<span>${n}</span></button>`).join('')}</nav>
        <div class="walktip">Toca para ir o desliza para moverte</div>
        <section class="panel hidden" aria-modal="true" role="dialog"><header class="phead"><h1></h1><button class="pclose" aria-label="Cerrar"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button></header><div class="sheet-body"></div></section>
        <button class="decor hidden" aria-label="Decorar tu casa">${svg('brush')}<span>Decorar</span></button>
        <div class="talk hidden"></div>
        <div class="choice hidden"></div>
      </div>
      <div class="drivehud hidden">
        <div class="route"><div class="track"><i></i><b class="van2 hidden">${svg('truck')}</b><b class="van">${svg('truck')}</b></div><span class="dest"></span></div>
        <div class="pill money">${coin}<b>0</b></div>
        <div class="dtoast"></div>
        <div class="dctrl"><button class="horn" aria-label="Tocar el claxon">${svg('horn')}</button><button class="skip">Saltar viaje</button></div>
        <div class="steerhint">Toca a un lado o desliza para cambiar de carril</div>
      </div>
      <div class="modal hidden"></div>
      <div class="toasts"></div>
      <div class="fader"></div>
      <div class="rotate" role="alert"><div class="phone"><i></i></div><b>Gira el móvil</b><span>Wasabi Wagon se juega en horizontal</span></div>`);
    this.$ = (q) => root.querySelector(q);
    this.hub = this.$('.hub');
    this.$('.more').addEventListener('click', () => { this.click(); this.toggleMenu(); });
    this.$('.duo').addEventListener('click', () => { this.click(); this.netMenu(); });
    this.game.net.onStatus(() => { this.refreshDuo(); if (this.netOpen) this.netMenu(true); });
    this.refreshDuo();
    this.$('.menu').addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (!b) return; this.click(); this.toggleMenu(false); if (b.dataset.open === 'settings') this.settings(); else this.open(b.dataset.open); });
    this.$('.pclose').addEventListener('click', () => { this.click(); this.closePanel(); });
    this.$('.decor').addEventListener('click', () => { this.game.audio.unlock(); this.game.audio.play('open'); this.houseTab ||= 'furn'; this.open('house'); });
    this.$('.horn').addEventListener('click', () => this.game.drive.honk());
    this.$('.skip').addEventListener('click', () => { this.click(); this.game.skipDrive(); });
    this.$('.panel .sheet-body').addEventListener('click', (e) => this.onSheetClick(e));
    this.$('.panel .sheet-body').addEventListener('change', (e) => {
      if (e.target.name === 'signtext') this.saveSign(e.target.value);
      if (e.target.name === 'p2name') { this.state.setPartner({ name: e.target.value }); this.refreshDuo(); this.rerender(); this.toast(`Ahora se llama ${this.state.d.p2.name}`); }
    });
    this.$('.panel .sheet-body').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target.name === 'signtext' || e.target.name === 'p2name')) { e.target.blur(); } });
    this.state.on(() => this.refreshTop());
    this.showHub();
    setTimeout(() => this.$('.walktip').classList.add('gone'), 6000);
    if (this.state.d.tutorial && this.state.d.day === 1) setTimeout(() => this.intro(), 400);
    else this.askLook(900);
  }
  // ---------------- playing with a second phone ----------------
  refreshDuo() {
    const b = this.$('.duo'); if (!b) return;
    const n = this.game.net, on = n.on, wait = n.status === 'waiting' || n.status === 'joining';
    b.classList.toggle('on', on); b.classList.toggle('wait', wait);
    const partner = n.me ? 'Kiri' : this.state.d.p2.name;
    b.querySelector('span').textContent = on ? partner : wait ? '…' : '';
    b.setAttribute('aria-label', on ? `Jugando con ${partner}` : 'Jugar con otro móvil');
    this.$('.walktip').textContent = 'Toca para ir o desliza para moverte';
  }
  netJoined() {
    this.close(); this.netOpen = false; this.refreshDuo();
    const n = this.game.net, d = this.state.d;
    this.toast(`¡Conectados! Partida de los dos: día ${d.day}`);
    this.game.audio.play('goal'); this.game.vibrate(HAPTIC.success);
    if (this.home) { this.home.dressWho = n.me; this.home.dressChef(); }
  }
  netMenu(refresh) {
    const n = this.game.net, st = this.state, me = n.me, p2 = st.d.p2.name;
    this.netOpen = true;
    const share = `<p class="note">La partida es de los dos: al conectaros se queda la que haya llegado más lejos y todo lo que hagáis se guarda en los dos móviles. Si juegas solo, sigues avanzando la misma partida.</p>`;
    let body;
    const du = st.d.duel;
    const season = du ? `<p class="season">Duelos ganados: Kiri ${du.w[0]} · ${escapeHtml(p2)} ${du.w[1]}</p>` : '';
    if (n.on) body = `<div class="netok"><i></i><b>Jugando con ${me ? 'Kiri' : escapeHtml(p2)}</b></div>${season}
      <p class="lead">${me ? `Tú eres ${escapeHtml(p2)}. Kiri decide cuándo salir a vender; cada uno cocina en su tabla.` : `Tú eres Kiri. Cuando salgas a vender, ${escapeHtml(p2)} viene contigo y cocina en la otra tabla.`}</p>
      <button class="cta ghost" data-n="leave">Desconectar</button>`;
    else if (n.status === 'waiting') body = `<p class="lead">Dile a la otra persona que toque <b>Unirme</b> en su móvil y escriba este código:</p>
      <div class="netcode">${[...n.info].map((c) => `<b>${c}</b>`).join('')}</div><p class="netwait"><i></i>Esperando…</p>
      <button class="cta ghost" data-n="cancel">Cancelar</button>`;
    else if (n.status === 'joining') body = `<p class="netwait"><i></i>Conectando con ${n.info}…</p><button class="cta ghost" data-n="cancel">Cancelar</button>`;
    else {
      const last = this.game.settings.lastCode;
      body = `${n.status === 'error' || n.status === 'lost' ? `<p class="neterr">${n.status === 'lost' ? 'Se perdió la conexión.' : escapeHtml(n.info)}</p>` : ''}
        <button class="cta" data-n="host">Abrir mi camión <small>yo soy Kiri</small></button>
        <div class="netjoin"><input name="netcode" maxlength="4" placeholder="CÓDIGO" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" value="${last || ''}"><button class="cta" data-n="join">Unirme</button></div>
        ${share}`;
    }
    const html = `<h1>Jugar con otro móvil</h1>${body}${n.on ? '' : '<button class="cta ghost" data-n="close">Cerrar</button>'}`;
    const m = this.modal(html, (b) => {
      const a = b.dataset.n; if (!a) return;
      this.click();
      if (a === 'host') n.host();
      else if (a === 'join') n.join(m.querySelector('input[name=netcode]')?.value);
      else if (a === 'cancel' || a === 'leave') n.leave();
      else if (a === 'close') { this.netOpen = false; this.close(); }
    });
    const inp = m.querySelector('input[name=netcode]');
    if (inp) { inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); }); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') n.join(inp.value); }); }
    if (!refresh) m.querySelector('.card').classList.add('pop');
  }
  // ---------------- visual style ----------------
  // once, at home with nothing else open: show off the new looks
  askLook(ms) {
    setTimeout(() => {
      if (this.game.settings.lookAsked) return;
      if (this.game.mode !== 'garage' || !this.$('.modal').classList.contains('hidden') || this.tab) return this.askLook(4000);
      this.lookPicker(true);
    }, ms);
  }
  lookPicker(first) {
    const g = this.game, cur = g.looks.id;
    const shots = g.lookShots?.() || {};
    const cards = LOOKS.map((l) => `<button class="lookcard ${l.id === cur ? 'on' : ''}" data-look="${l.id}">${shots[l.id] ? `<img src="${shots[l.id]}" alt="">` : `<i class="lk lk-${l.id}"></i>`}<b>${l.name}${l.id === 'ukiyo' ? ' <em>nuevo</em>' : ''}</b><span>${l.desc}</span></button>`).join('');
    this.modal(`<h1>${first ? 'Estrena estilo' : 'Estilo visual'}</h1><p class="lead">${first ? 'Wasabi Wagon tiene un aspecto nuevo. Toca uno para verlo en el juego; puedes cambiarlo cuando quieras en Ajustes.' : 'Toca uno para verlo en el juego.'}</p>
      <div class="lookgrid">${cards}</div><button class="cta" data-a="ok">Me quedo con este</button>`, (b, m) => {
      if (b.dataset.look) { g.setLook(b.dataset.look); this.click(); m.querySelectorAll('.lookcard').forEach((x) => x.classList.toggle('on', x === b)); return; }
      if (b.dataset.a === 'ok') { this.click(); g.setSettings({ lookAsked: true }); this.close(); }
    });
  }
  click() { this.game.audio.unlock(); this.game.audio.play('tap'); this.game.vibrate(HAPTIC.tap); }
  get home() { return this.game.home; }

  setMode(m) {
    this.hub.classList.toggle('hidden', m !== 'garage');
    this.$('.drivehud').classList.toggle('hidden', m !== 'drive');
    if (m !== 'garage') { this.toggleMenu(false); this.$('.talk').classList.add('hidden'); this.$('.choice').classList.add('hidden'); }
    if (m === 'drive') { this.$('.dest').textContent = districtById(this.state.d.district).name; this.$('.skip').classList.toggle('hidden', this.state.d.day <= 1); this.$('.steerhint').classList.remove('gone'); setTimeout(() => this.$('.steerhint').classList.add('gone'), 3500); }
  }
  showHub() { this.setMode('garage'); this.refreshTop(); this.closePanel(true); }

  refreshTop() {
    const d = this.state.d;
    this.$('.topbar .day b').textContent = d.day;
    this.$('.topbar .money b').textContent = Math.floor(d.money);
    this.$('.topbar .rep b').textContent = d.rep;
  }

  // ---------------- menu & panels ----------------
  toggleMenu(on) {
    const m = this.$('.menu'), show = on ?? m.classList.contains('hidden');
    m.classList.toggle('hidden', !show); this.$('.more').setAttribute('aria-expanded', show);
  }
  open(tab, sub) {
    this.dropPreview();
    this.$('.talk').classList.add('hidden'); this.$('.choice').classList.add('hidden');
    this.tab = tab; if (sub) this.subTab = sub;
    if (tab === 'truck' && this.subTab === 'kiri' && this.game.net.on && !this.home?.focusMode?.startsWith('kiri')) this.home.dressWho = this.home.meIdx;
    const p = this.$('.panel'); if (p.classList.contains('hidden')) this.game.audio.play('open'); p.classList.remove('hidden'); p.dataset.tab = tab;
    if (tab === 'house') this.home.inHouse?.startEdit(); else this.home?.inHouse?.stopEdit();
    this.refreshHouseBtn();
    this.$('.phead h1').textContent = TITLES[tab];
    this.renderSheet(); this.applyFocus();
  }
  closePanel(silent) {
    this.dropPreview();
    if (!silent && this.tab) this.game.audio.play('close');
    if (this.tab === 'house') this.home?.inHouse?.stopEdit();
    this.tab = null; this.$('.panel').classList.add('hidden');
    this.refreshHouseBtn();
    this.home?.focus('free', 0);
  }
  // the 3D view behind the panel shows what you're editing
  applyFocus() {
    if (!this.home || !this.tab) return;
    // how much of the screen the panel hides: its height in portrait, its width in landscape
    const p = this.$('.panel'), land = this.game.w > this.game.h;
    const cover = Math.min(0.92, land ? p.offsetWidth / this.game.w : p.offsetHeight / this.game.h);
    if (this.tab === 'house') { this.home.focus('house', cover); return; }
    if (this.tab !== 'truck') { this.home.focus('free', cover); return; }
    const s = this.subTab;
    this.home.focus(s === 'room' ? 'room' : s === 'kiri' ? 'kiri' : s === 'upg' ? (this.home.where === 'in' ? 'room' : 'truck') : 'truck', cover);
  }
  dropPreview() {
    if (!this.preview) return;
    this.preview = null;
    this.game.truck.apply(this.state.look()); this.home?.dressChef(); this.home?.interior.refresh();
  }

  // Something in the world was reached: open what it's for.
  homeAction(id) {
    if (id === 'truck') return this.truckChoice();
    if (id === 'kiri') return this.open('truck', 'kiri');
    if (['market', 'route', 'diary', 'book'].includes(id)) this.open(id);
    if (id.startsWith('house')) this.houseChoice(+id.slice(5));
  }
  // at a house's door: go in (and, if it's yours, decorate)
  houseChoice(i) {
    const c = this.$('.choice'), home = this.home, mine = !this.game.net.on || this.game.net.me === i;
    c.innerHTML = `<b>Casa de ${escapeHtml(home.houseName(i))}</b>
      <div class="cbtns"><button data-c="in">${svg('house')}<span>${mine ? 'Entrar' : 'Visitar'}</span></button>${mine ? `<button data-c="deco" class="go">${svg('brush')}<span>Decorar</span></button>` : ''}</div>`;
    c.classList.remove('hidden');
    c.onclick = (e) => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      this.click(); c.classList.add('hidden');
      home.enterHouse(i);
      if (b.dataset.c === 'deco') setTimeout(() => { this.houseTab ||= 'furn'; this.open('house'); }, 520);
    };
    clearTimeout(this.choiceT); this.choiceT = setTimeout(() => c.classList.add('hidden'), 6000);
  }
  // the Decorar button shows inside your own house
  refreshHouseBtn() {
    const hs = this.home?.inHouse, b = this.$('.decor'); if (!b) return;
    b.classList.toggle('hidden', !hs || !hs.canEdit || !!this.tab);
    if (hs && !hs.canEdit && !this.visitTold) { this.visitTold = true; this.toast(`Estás de visita en casa de ${escapeHtml(hs.ownerName)}`); }
  }
  // decorating: the piece you picked, and what you can add
  furnPic(id) {
    const def = furnById(id);
    if (!hasModel('furn/' + id)) return '';
    return objThumb('furn:' + id, () => model('furn/' + id, null, def?.s || 1));
  }
  houseHtml() {
    const hs = this.home.inHouse; if (!hs) return '<p class="note">Entra en tu casa para decorarla.</p>';
    const h = hs.data, st = this.state, sel = hs.sel != null ? h.items[hs.sel] : null, tab = this.houseTab || 'furn';
    const pic = (id) => { const u = this.furnPic(id); return `<img class="fpic ${u ? 'in' : ''}" data-thumb="furn:${id}" src="${u || 'data:image/gif;base64,R0lGODlhAQABAAAAACw='}" alt="">`; };
    const bar = sel ? `<div class="hsel">${pic(sel.f)}<b>${furnById(sel.f)?.name}</b><div class="hbtns"><button data-hact="rotate" aria-label="Girar">${svg('rotate')}<span>Girar</span></button><button data-hact="store" aria-label="Guardar">${svg('box')}<span>Guardar</span></button><button data-hact="done" class="ok">${svg('check')}<span>Listo</span></button></div></div>`
      : `<div class="hsel empty"><span>Toca un mueble para elegirlo y arrástralo para moverlo. Toca el suelo para llevarlo allí.</span></div>`;
    const tabs = [['furn', 'Muebles'], ['box', `Guardado${h.box.length ? ` (${h.box.length})` : ''}`], ['wall', 'Paredes'], ['floor', 'Suelos']];
    let body = '';
    if (tab === 'furn') {
      const cat = this.furnCat || 'rest';
      body = `<div class="chips">${FURN_CATS.map((c) => `<button data-hcat="${c.id}" class="${c.id === cat ? 'on' : ''}">${c.name}</button>`).join('')}</div>
        <div class="fgrid">${FURNITURE.filter((f) => f.cat === cat).map((f) => `<button class="fcard" data-hbuy="${f.id}" ${st.money < f.price ? 'disabled' : ''}>${pic(f.id)}<b>${f.name}</b><span class="price">${coin}${f.price}</span></button>`).join('')}</div>`;
    } else if (tab === 'box') {
      body = h.box.length ? `<div class="fgrid">${h.box.map((id, k) => `<button class="fcard" data-hput="${k}">${pic(id)}<b>${furnById(id)?.name}</b><span class="tag">Poner</span></button>`).join('')}</div>` : '<p class="note">Aquí van los muebles que guardes.</p>';
    } else {
      const list = tab === 'wall' ? HOUSE_WALLS : HOUSE_FLOORS, owned = tab === 'wall' ? h.walls : h.floors, cur = tab === 'wall' ? h.wall : h.floor;
      body = `<div class="swgrid">${list.map((x) => { const own = owned.includes(x.id) || !x.price; return `<button class="swcard ${x.id === cur ? 'on' : ''}" data-h${tab}="${x.id}" ${!own && st.money < x.price ? 'disabled' : ''}><i class="sw sw-${x.pattern || 'plain'}" style="--c:${x.color};--k:${x.ink || 'rgba(0,0,0,.15)'}"></i><b>${x.name}</b>${x.id === cur ? `<span class="tag">${svg('check')}</span>` : own ? '<span class="tag">Poner</span>' : `<span class="price">${coin}${x.price}</span>`}</button>`; }).join('')}</div>`;
    }
    return `${bar}<div class="seg small htabs">${tabs.map(([k, n]) => `<button data-htab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div>${body}`;
  }
  onHouseClick(t) {
    const hs = this.home.inHouse, st = this.state, g = this.game; if (!hs) return;
    const h = hs.data;
    if (t.dataset.htab) { this.houseTab = t.dataset.htab; g.audio.play('tab'); this.rerender(); return; }
    if (t.dataset.hcat) { this.furnCat = t.dataset.hcat; g.audio.play('tab'); this.rerender(); return; }
    if (t.dataset.hact) { const a = t.dataset.hact; if (a === 'rotate') hs.rotateSel(); else if (a === 'store') hs.storeSel(); else { hs.select(null); this.click(); } this.rerender(); return; }
    if (t.dataset.hbuy) {
      const f = furnById(t.dataset.hbuy); if (!f || st.money < f.price) return;
      if (!hs.place(f.id)) { g.audio.play('error'); this.toast('No queda sitio: guarda algo antes'); return; }
      st.d.money -= f.price; st.save(); this.refreshTop(); g.audio.play('buy'); this.toast(`${f.name} a tu casa`); this.rerender(); return;
    }
    if (t.dataset.hput) {
      const k = +t.dataset.hput, id = h.box[k];
      h.box.splice(k, 1);
      if (!hs.place(id)) { h.box.splice(k, 0, id); g.audio.play('error'); this.toast('No queda sitio'); return; }
      this.rerender(); return;
    }
    for (const kind of ['wall', 'floor']) {
      const id = t.dataset['h' + kind]; if (!id) continue;
      const list = kind === 'wall' ? HOUSE_WALLS : HOUSE_FLOORS, x = list.find((y) => y.id === id), owned = kind === 'wall' ? h.walls : h.floors;
      if (!owned.includes(id)) { if (st.money < x.price) return; st.d.money -= x.price; owned.push(id); this.refreshTop(); g.audio.play('buy'); }
      h[kind] = id; h.t = Date.now(); hs.refresh(); g.audio.play('wall'); st.save(); this.rerender(); return;
    }
  }
  houseSel() { if (this.tab === 'house') this.rerender(); }
  truckChoice() {
    const c = this.$('.choice');
    const inside = this.home.where === 'in';
    c.innerHTML = `<b>${this.state.d.equip.sign === 'off' ? 'Tu camión' : this.state.d.signText}</b>
      <div class="cbtns">${inside ? '' : `<button data-c="enter">${svg('truck')}<span>Entrar</span></button>`}<button data-c="style">${svg('gear')}<span>Personalizar</span></button><button data-c="go" class="go">${svg('route')}<span>Salir a vender</span></button></div>`;
    c.classList.remove('hidden');
    c.onclick = (e) => {
      const b = e.target.closest('[data-c]'); if (!b) { return; }
      this.click(); c.classList.add('hidden');
      if (b.dataset.c === 'enter') this.home.enter();
      else if (b.dataset.c === 'style') this.open('truck', COSMETIC_TABS.some((t) => t.id === this.subTab) && !['room', 'kiri'].includes(this.subTab) ? this.subTab : 'paint');
      else this.open('route');
    };
    clearTimeout(this.choiceT); this.choiceT = setTimeout(() => c.classList.add('hidden'), 6000);
  }
  // A chat with a neighbour or a regular. Neighbours with a tip today offer it.
  talk(kind, who, done, me = 0) {
    const st = this.state, t = this.$('.talk');
    const tips = st.tipPair(), buff = st.buff();
    const count = (st.d.talked[who.id] = (st.d.talked[who.id] || 0) + 1);
    let text, btns = `<button data-t="bye" class="cta ghost">¡Hasta luego!</button>`;
    if (kind === 'vip') { text = `${who.line} ¡Gracias por venir a mi barrio, ${me ? escapeHtml(st.d.p2.name) : 'Kiri'}!`; }
    else if (!buff && tips.includes(who.id)) {
      const b = BUFFS.find((x) => x.id === who.buff);
      text = `${who.lines[0]} Te doy un consejo para hoy: <b>${b.name}</b>. ${b.desc}.`;
      btns = `<button data-t="take" class="cta">Me lo apunto</button><button data-t="bye" class="cta ghost">Ahora no</button>`;
    } else text = who.lines[count % who.lines.length];
    // the line appears word by word, like it's being said
    let wi = 0; const said = text.replace(/(<b>.*?<\/b>|[^\s<]+)/g, (m) => `<span class="w" style="animation-delay:${(wi++ * 32)}ms">${m}</span>`);
    t.innerHTML = `<div class="who"><b>${who.name}</b><span>${who.job || 'Cliente habitual'}</span></div><p>${said}</p><div class="tbtns">${btns}</div>`;
    t.classList.remove('hidden');
    this.game.audio.voice?.(who.species || 'cat', Math.min(8, 2 + Math.round(wi / 4)), 'talk');
    st.save();
    t.onclick = (e) => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      if (b.dataset.t === 'take') { st.setBuff(who.buff); this.game.audio.play('goal'); this.toast(`Consejo activo: ${BUFFS.find((x) => x.id === who.buff).desc}`); }
      else this.click();
      t.classList.add('hidden'); done?.();
    };
  }

  // ---------------- sheet content ----------------
  renderSheet() {
    if (!this.tab) return;
    const body = this.$('.panel .sheet-body');
    const html = { route: () => this.routeHtml(), truck: () => this.truckHtml(), market: () => this.marketHtml(), book: () => this.bookHtml(), diary: () => this.diaryHtml(), house: () => this.houseHtml() }[this.tab]();
    body.innerHTML = html;
    body.scrollTop = 0;
    // cards drop in one after another the first time a tab is shown
    body.classList.remove('fresh'); void body.offsetWidth; body.classList.add('fresh');
    body.querySelectorAll('.grid, .rows, .rgrid, .fgrid').forEach((g) => [...g.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 14))));
    clearTimeout(this.freshT); this.freshT = setTimeout(() => body.classList.remove('fresh'), 900);
  }
  rerender() { const b = this.$('.panel .sheet-body'), s = b.scrollTop, seg = b.querySelector('.seg')?.scrollLeft; this.renderSheet(); b.classList.remove('fresh'); b.scrollTop = s; const ns = b.querySelector('.seg'); if (ns && seg) ns.scrollLeft = seg; }

  routeHtml() {
    const st = this.state, d = st.d;
    if (!st.unlocked(districtById(this.selDistrict))) this.selDistrict = 'parque';
    const sel = districtById(this.selDistrict);
    const goals = (d.goals || []).map((g) => `<li>${svg('star', 'gs')}<span>${st.goalText(g)}</span><em>${coin}${g.reward}</em></li>`).join('');
    const pins = DISTRICTS.map((x) => {
      const open = st.unlocked(x), on = x.id === sel.id, [px, py] = MAP_PINS[x.id];
      return `<button class="pin ${on ? 'on' : ''} ${open ? '' : 'locked'} t-${x.theme}" style="left:${px}%;top:${py}%" data-district="${x.id}" aria-label="${x.name}${open ? '' : ' (cerrado)'}"><i>${open ? '' : svg('lock')}</i><span>${x.name}</span></button>`;
    }).join('');
    const roads = DISTRICTS.map((x) => { const [px, py] = MAP_PINS[x.id]; return `<path d="M40 88 Q ${(40 + px) / 2 + 8} ${(88 + py) / 2} ${px} ${py}"/>`; }).join('');
    const vip = VIPS.find((v) => v.district === sel.id);
    const buff = st.buff();
    const tip = buff ? (() => { const b = BUFFS.find((x) => x.id === buff); return `<p class="festline tipon">${svg('star')}<span>Consejo de hoy: <b>${b.name}</b>. ${b.desc}.</span></p>`; })()
      : `<p class="note">Dos vecinos de la plaza tienen un consejo para hoy: búscalos (llevan una exclamación) y habla con ellos.</p>`;
    const fest = isFestivalDay(d.day) ? `<p class="festline">${svg('lantern')}<span>Hoy hay <b>Festival de Faroles</b>${d.rep >= 15 ? ': gánale al camión rojo y te llevas un premio.' : ` (necesitas 15 de reputación).`}</span></p>`
      : `<p class="note">Próximo festival: día ${nextFest(d.day)}.</p>`;
    const open = st.unlocked(sel);
    return `
      <div class="coastmap"><svg class="sea" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M100 0 L64 0 C56 30 86 46 66 70 C58 82 64 92 60 100 L100 100Z"/></svg>
        <svg class="roads" viewBox="0 0 100 100" preserveAspectRatio="none">${roads}</svg>
        <span class="homepin" style="left:40%;top:88%">${svg('diary')}<b>Casa</b></span>${pins}</div>
      <div class="dsel">
        <div class="dhead"><b>${sel.name}</b><span class="chips"><em>Propinas ×${sel.tip.toFixed(2).replace(/\.?0+$/, '')}</em><em>${sel.fuel ? `Gasolina ${sel.fuel}` : 'Sin gasolina'}</em></span></div>
        <p>${sel.blurb}</p>
        <div class="favs">${sel.fav.map((r) => `<img src="${this.game.icons[r]}" alt="${RECIPES[r].name}" class="${st.knows(r) ? '' : 'dim'}" title="${RECIPES[r].name}">`).join('')}</div>
        ${vip ? `<p class="vipline">${svg('heart')} Por aquí suele pasar <b>${vip.name}</b>.</p>` : ''}
      </div>
      <button class="cta go" data-go="${sel.id}" ${open ? '' : 'disabled'}>Conducir a ${sel.name}${sel.fuel ? ` <small>${coin}${sel.fuel}</small>` : ''}</button>
      ${tip}${fest}
      <h2>Objetivos de hoy</h2><ul class="goals">${goals}</ul>`;
  }

  truckHtml() {
    const st = this.state, sub = this.subTab;
    const seg = `<div class="seg scroll">${COSMETIC_TABS.map((t) => `<button data-sub="${t.id}" class="${sub === t.id ? 'on' : ''}">${t.name}</button>`).join('')}</div>`;
    if (sub === 'kiri') {
      const wc = this.wearCat || 'costume';
      const cats = [['costume', 'Disfraces'], ['hat', 'Sombreros'], ['apron', 'Delantales']];
      const wseg = `<div class="seg wseg">${cats.map(([id, n]) => `<button data-wcat="${id}" class="${wc === id ? 'on' : ''}">${n}</button>`).join('')}</div>`;
      const who = this.home.dressWho, cur = st.wearOf(who), p2 = st.d.p2, model = who ? p2.model : 'fox';
      const chefs = `<div class="seg chefs">${[['0', 'Kiri'], ['1', p2.name]].map(([i, n]) => `<button data-chef="${i}" class="${+i === who ? 'on' : ''} c${i}">${escapeHtml(n)}</button>`).join('')}</div>`;
      const partner = who ? `<div class="partner"><label class="signedit"><span>Nombre</span><input name="p2name" maxlength="12" value="${escapeHtml(p2.name)}" autocomplete="off" enterkeyhint="done"></label>
        <div class="animals">${PARTNERS.map(([m, n]) => `<button data-animal="${m}" class="${p2.model === m ? 'on' : ''}" aria-label="${n}"><img class="thumb ${thumb('pet:' + m, { model: m, hat: 'none', apron: '#2B4C7E', costume: 'none' }) ? 'in' : ''}" data-thumb="pet:${m}" alt="" src="${thumb('pet:' + m, { model: m, hat: 'none', apron: '#2B4C7E', costume: 'none' }) || ''}"><span>${n}</span></button>`).join('')}</div></div>` : '';
      const items = WARDROBE[wc].map((it) => {
        const own = st.ownsWear(wc, it.id), eq = cur[wc] === it.id && (wc === 'costume' || cur.costume === 'none'), prev = this.preview?.cat === 'w_' + wc && this.preview.id === it.id;
        let pic;
        if (wc === 'apron') pic = `<i class="sw apronsw" style="background:${it.color}"></i>`;
        else {
          const apronC = WARDROBE.apron.find((a) => a.id === cur.apron)?.color || '#2B4C7E';
          const key = (wc === 'costume' && it.id === 'none' ? `costume:none:${cur.hat}:${cur.apron}` : `${wc}:${it.id}`) + ':' + model;
          const look = wc === 'costume' ? { model, hat: cur.hat, apron: apronC, costume: it.id } : { model, hat: it.id, apron: '#2B4C7E', costume: 'none' };
          const src = thumb(key, look);
          pic = `<img class="thumb ${src ? 'in' : ''}" data-thumb="${key}" alt="" ${src ? `src="${src}"` : ''}>`;
        }
        return `<button class="cos ${eq ? 'eq' : ''} ${prev ? 'prev' : ''}" data-wear="${wc}:${it.id}">${pic}<b>${it.name}</b><span>${eq ? 'Puesto' : own ? 'Tuyo' : `${coin}${it.cost}`}</span></button>`;
      }).join('');
      const pv = this.preview && this.preview.cat?.startsWith('w_') ? WARDROBE[this.preview.cat.slice(2)].find((x) => x.id === this.preview.id) : null;
      const foot = pv && !st.ownsWear(this.preview.cat.slice(2), pv.id) ? `<button class="cta buywear" ${st.money < pv.cost ? 'disabled' : ''}>Comprar ${pv.name} <small>${coin}${pv.cost}</small></button>`
        : `<p class="note">${wc === 'costume' ? `Toca un disfraz para probártelo. Arrastra sobre ${who ? escapeHtml(p2.name) : 'Kiri'} para darle la vuelta. El armario es de los dos.` : 'Con un disfraz puesto no se ven el sombrero ni el delantal.'}</p>`;
      return `${seg}${chefs}${partner}${wseg}${foot}<div class="grid wgrid">${items}</div>`;
    }
    if (sub === 'upg') {
      const rows = Object.entries(UPGRADES).map(([id, u]) => {
        const l = st.level(id), cost = u.cost[l];
        return `<div class="row"><span class="badgeic">${svg(u.icon)}</span><div class="rinfo"><b>${u.name} <small>nivel ${l + 1}/3</small></b><span>${u.desc[l]}${cost != null ? ` → <em>${u.desc[l + 1]}</em>` : ''}</span></div>
          ${cost != null ? `<button class="buy" data-upg="${id}" ${st.money < cost ? 'disabled' : ''}>${coin}${cost}</button>` : `<span class="maxed">${svg('check')}</span>`}</div>`;
      }).join('');
      return `${seg}<p class="note">Las mejoras también se ven dentro del camión: nevera más grande, radio, cuchillos, farolillos…</p><div class="rows">${rows}</div>`;
    }
    if (sub === 'tier') {
      const cur = st.d.tier || 0;
      const rows = TRUCK_TIERS.map((t, i) => `<div class="row tier ${i === cur ? 'cur' : ''}"><span class="badgeic">${svg('truck')}</span><div class="rinfo"><b>${t.name} ${i === cur ? '<small>el tuyo</small>' : ''}</b><span>${t.desc}</span></div>
        ${i <= cur ? `<span class="maxed">${svg('check')}</span>` : i === cur + 1 ? `<button class="buy" data-tier="${i}" ${st.money < t.cost ? 'disabled' : ''}>${coin}${t.cost}</button>` : `<span class="maxed lockd">${svg('lock')}</span>`}</div>`).join('');
      return `${seg}<p class="note">Un camión más grande tiene más cocina por dentro, más presencia en la calle y mejores propinas. Lo que ya has comprado se queda puesto.</p><div class="rows">${rows}</div>`;
    }
    let cat = sub, pre = '';
    if (sub === 'room') {
      cat = this.roomTab;
      pre = `<div class="seg small">${ROOM_CATS.map((r) => `<button data-room="${r.id}" class="${cat === r.id ? 'on' : ''}">${r.name}</button>`).join('')}</div>`;
    }
    if (sub === 'sign') {
      pre = `<label class="signedit"><span>Nombre en el letrero</span><input name="signtext" maxlength="18" value="${escapeHtml(st.d.signText)}" autocomplete="off" enterkeyhint="done"></label>`;
    }
    const items = COSMETICS[cat].map((it) => {
      const own = st.owns(cat, it.id), eq = st.d.equip[cat] === it.id, prev = this.preview?.cat === cat && this.preview.id === it.id;
      return `<button class="cos ${eq ? 'eq' : ''} ${prev ? 'prev' : ''}" data-cos="${it.id}" data-cat="${cat}">${swatch(cat, it)}<b>${it.name}</b><span>${eq ? 'Puesto' : own ? 'Tuyo' : `${coin}${it.cost}`}</span>${it.charm ? `<small>+${it.charm} encanto</small>` : ''}</button>`;
    }).join('');
    const p = this.preview && this.preview.cat === cat ? COSMETICS[cat].find((x) => x.id === this.preview.id) : null;
    const foot = p && !st.owns(cat, p.id) ? `<button class="cta buycos" ${st.money < p.cost ? 'disabled' : ''}>Comprar ${p.name} <small>${coin}${p.cost}</small></button>` : `<p class="note">Cada pieza suma encanto: llegan más clientes y esperan un poco más. Encanto actual: <b>${st.charm()}</b></p>`;
    return `${seg}${pre}${foot}<div class="grid">${items}</div>`;
  }
  saveSign(v) { this.state.setSignText(v); this.game.truck.apply(this.state.look()); this.toast('Letrero actualizado'); this.game.audio.play('plop'); }

  marketHtml() {
    const st = this.state, ids = st.neededIngredients(), cap = st.cap();
    const cost = st.restockCost();
    const deal = st.deal();
    const rows = ids.map((id) => {
      const I = INGREDIENTS[id], n = st.stockOf(id), pr = st.price(id);
      return `<div class="row ${deal === id ? 'deal' : ''}"><img class="ing" src="${this.game.icons[id]}" alt=""><div class="rinfo"><b>${I.name} <small>${pr < I.cost ? `<s>${I.cost}</s> ` : ''}${coin}${pr} c/u</small>${deal === id ? '<em class="dealtag">Oferta del día</em>' : ''}</b>
        <div class="stock"><i style="width:${(n / cap) * 100}%" class="${n < 4 ? 'low' : ''}"></i></div><span>${n} de ${cap}</span></div>
        <button class="buy" data-buy="${id}" data-q="5" ${n >= cap || st.money < pr ? 'disabled' : ''}>+5</button></div>`;
    }).join('');
    return `<h2>Mercado del puerto</h2><p class="note">El arroz y el alga nori van incluidos. Lo demás se gasta con cada pieza.${deal ? ` Hoy el pescadero rebaja <b>${INGREDIENTS[deal].name.toLowerCase()}</b> a mitad de precio.` : ''}</p>
      <button class="cta restock" ${cost === 0 || st.money < 1 ? 'disabled' : ''}>${cost === 0 ? 'Todo lleno' : `Llenar la nevera <small>${coin}${Math.min(cost, Math.floor(st.money))}${st.money < cost ? ' (lo que alcance)' : ''}</small>`}</button>
      <div class="rows">${rows}</div>`;
  }

  bookHtml() {
    const st = this.state;
    const cards = Object.entries(RECIPES).map(([id, R]) => {
      const known = st.knows(id), canRep = st.d.rep >= (R.rep || 0);
      const how = { form: 'Formar', roll: 'Enrollar y cortar', slice: 'Cortar', station: 'Servir' }[R.kind];
      return `<div class="rcard ${known ? 'known' : ''} ${canRep ? '' : 'locked'}">
        <img class="dish" src="${this.game.icons[id]}" alt="">
        <b>${R.name}</b>
        <div class="ings">${R.ing.map((i) => `<img src="${this.game.icons[i]}" alt="${INGREDIENTS[i].name}" title="${INGREDIENTS[i].name}">`).join('') || '<span class="how">Desde la estación</span>'}</div>
        <span class="how">${how}</span><span class="price">${coin}${R.price}</span>
        ${known && R.ing.length ? `<span class="mastery ${(st.d.mastery?.[id] || 0) >= 2 ? 'mem' : ''}">${(st.d.mastery?.[id] || 0) >= 2 ? 'De memoria' : `Aprendiendo ${st.d.mastery?.[id] || 0}/2`}</span>` : ''}
        ${known ? `<span class="tag">${svg('check')} En el menú</span>` : canRep ? `<button class="buy" data-learn="${id}" ${st.money < R.learn ? 'disabled' : ''}>Aprender ${coin}${R.learn}</button>` : `<span class="tag lock">${svg('lock')} Reputación ${R.rep}</span>`}
      </div>`;
    }).join('');
    return `<h2>Recetario</h2><p class="note">Las dos primeras veces que preparas una receta te guía; después, a cocinar de memoria. Repásalas aquí.</p><div class="rgrid">${cards}</div>`;
  }

  // a new recipe: show it big so you can learn it — the first two times it's guided, then it's from memory
  recipeCard(id) {
    const R = RECIPES[id], how = { form: 'Pon los ingredientes y toca la tabla para formarlo', roll: 'Pon los ingredientes, desliza hacia arriba para enrollar y corta', slice: 'Pon el pescado y corta', station: 'Se sirve desde su estación' }[R.kind];
    this.modal(`<h1>${R.name}</h1><img class="rdish" src="${this.game.icons[id]}" alt="">
      ${R.ing.length ? `<div class="ringseq">${R.ing.map((i, k) => `${k ? '<em>+</em>' : ''}<span><img src="${this.game.icons[i]}" alt=""><b>${INGREDIENTS[i].name}</b></span>`).join('')}</div>` : ''}
      <p class="lead">${how}.</p><p class="note">Las dos primeras veces te guiaré. Después, ¡de memoria!</p><button class="cta" data-a="ok">Me la sé</button>`, () => { this.click(); this.close(); });
  }
  diaryHtml() {
    const st = this.state, s = st.d.stats;
    const vips = VIPS.map((v) => {
      const h = st.vipHearts(v.id), next = Object.keys(VIP_GIFTS).map(Number).find((k) => k > h);
      return `<div class="row vip"><span class="badgeic">${svg('heart')}</span><div class="rinfo"><b>${v.name}</b><span>${h ? `${h} visitas felices` : `Suele ir a ${districtById(v.district).name}`}</span>${h && next ? `<span>Regalo en la visita ${next}</span>` : ''}</div><span class="hearts">${'<i></i>'.repeat(Math.min(10, h))}</span></div>`;
    }).join('');
    const k = st.storyStep(), S = STORY[k], N = STORY[k + 1];
    const prog = N ? Math.min(1, Math.min(st.d.rep / N.rep, N.money ? st.money / N.money : 1)) : 1;
    const story = `<div class="story"><div class="steps">${STORY.map((x, i) => `<i class="${i <= k ? 'on' : ''}"></i>`).join('')}</div>
      <b>${S.title}</b><p>${S.text}</p>
      ${N ? `<div class="stock"><i style="width:${(prog * 100).toFixed(0)}%"></i></div><span class="meta">Siguiente: ${N.title} · ${N.rep} de reputación${N.money ? ` y ${N.money} monedas ahorradas` : ''}</span>` : ''}</div>`;
    return `<h2>La libreta de la abuela Hana</h2>${story}<h2>Tu diario</h2>
      <div class="stats"><div><b>${s.days}</b><span>días abiertos</span></div><div><b>${s.served}</b><span>clientes</span></div><div><b>${s.earned}</b><span>ganado</span></div><div><b>x${s.bestCombo}</b><span>mejor combo</span></div><div><b>${st.d.festivals || 0}</b><span>festivales</span></div><div><b>${VIPS.filter((v) => st.vipHearts(v.id) > 0).length}</b><span>amigos</span></div></div>
      <h2>Clientes habituales</h2><div class="rows">${vips}</div>
      <button class="cta ghost settingsbtn">Ajustes</button>`;
  }

  onSheetClick(e) {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    const st = this.state, g = this.game, home = this.home;
    if (this.tab === 'house') { this.onHouseClick(t); return; }
    if (t.dataset.district) { if (t.classList.contains('locked')) { g.audio.play('error'); const x = districtById(t.dataset.district); this.toast(x.festival && st.d.rep >= x.rep ? `Solo en días de festival (día ${nextFest(st.d.day)})` : `Necesitas ${x.rep} de reputación`); return; } this.click(); this.selDistrict = t.dataset.district; this.rerender(); return; }
    if (t.dataset.wear) {
      const [cat, id] = t.dataset.wear.split(':');
      const who = home.dressWho;
      if (st.ownsWear(cat, id)) { st.wear(cat, id, who); home.dressChef(); home.twirlChef(); this.preview = null; g.audio.play('plop'); g.vibrate(HAPTIC.place); }
      else {
        this.preview = { cat: 'w_' + cat, id };
        const w = { ...st.wearOf(who), [cat]: id }; if (cat !== 'costume') w.costume = 'none';
        home.previewChef(w.hat, WARDROBE.apron.find((a) => a.id === w.apron).color, w.costume); this.click();
      }
      this.rerender(); return;
    }
    if (t.classList.contains('buywear')) { const p = this.preview, cat = p?.cat.slice(2); if (p && st.buyWear(cat, p.id, home.dressWho)) { home.dressChef(); home.twirlChef(); g.vibrate(HAPTIC.success); g.audio.play('buy'); this.toast(`¡A ${home.dressWho ? st.d.p2.name : 'Kiri'} le queda genial!`); this.preview = null; } this.rerender(); return; }
    if (t.dataset.go) { this.click(); g.audio.unlock(); this.closePanel(); g.startDay(t.dataset.go); return; }
    if (t.dataset.chef != null) { this.click(); this.dropPreview(); home.setDressee(+t.dataset.chef); this.rerender(); return; }
    if (t.dataset.animal) { this.click(); st.setPartner({ model: t.dataset.animal }); home.setPartnerModel(t.dataset.animal); g.vibrate(HAPTIC.place); this.rerender(); return; }
    if (t.dataset.wcat) { this.click(); this.dropPreview(); this.wearCat = t.dataset.wcat; this.rerender(); return; }
    if (t.dataset.sub) { this.click(); this.dropPreview(); this.subTab = t.dataset.sub; this.rerender(); this.applyFocus(); return; }
    if (t.dataset.room) { this.click(); this.dropPreview(); this.roomTab = t.dataset.room; this.rerender(); return; }
    if (t.dataset.tier) { if (st.buyTier(+t.dataset.tier)) { g.truck.apply(st.look()); home.placeTruck(); home.interior.refresh(); home.celebrate(); g.audio.play('win'); this.toast(`¡Estrenas ${TRUCK_TIERS[st.d.tier].name}!`); } this.rerender(); return; }
    if (t.dataset.cos) {
      const cat = t.dataset.cat, id = t.dataset.cos, room = ['wall', 'floor', 'decor'].includes(cat);
      if (st.owns(cat, id)) { st.equip(cat, id); this.preview = null; g.audio.play('plop'); }
      else { this.preview = { cat, id }; this.click(); }
      g.truck.apply(st.look(this.preview ? { [cat]: id } : {}));
      if (room || cat === 'paint' || cat === 'trim') home.interior.refresh(this.preview ? { [cat]: id } : {});
      this.rerender(); return;
    }
    if (t.classList.contains('buycos')) { const p = this.preview; if (p && st.buyCosmetic(p.cat, p.id)) { this.preview = null; g.truck.apply(st.look()); home.interior.refresh(); home.celebrate(); g.audio.play('buy'); this.toast('¡Estrenado!'); } this.rerender(); return; }
    if (t.dataset.upg) { if (st.upgrade(t.dataset.upg)) { g.audio.play('buy'); this.toast(`${UPGRADES[t.dataset.upg].name} mejorado`); home.interior.refresh(); } this.rerender(); return; }
    if (t.dataset.buy) { const n = st.buy(t.dataset.buy, +t.dataset.q); if (n) g.audio.play('cash'); else g.audio.play('error'); this.rerender(); return; }
    if (t.classList.contains('restock')) { const n = st.restockAll(); if (n) { g.audio.play('cash'); this.toast(`Compradas ${n} piezas`); } this.rerender(); return; }
    if (t.dataset.learn) { if (st.learn(t.dataset.learn)) { g.audio.play('learn'); home.interior.refresh(); home.celebrate(); this.recipeCard(t.dataset.learn); } this.rerender(); return; }
    if (t.classList.contains('settingsbtn')) { this.click(); this.settings(); }
  }

  // ---------------- modals ----------------
  modal(html, onClick) {
    const m = this.$('.modal'); m.innerHTML = `<div class="card">${html}</div>`; m.classList.remove('hidden');
    m.onclick = (e) => { const b = e.target.closest('button'); if (b) onClick?.(b, m); };
    return m;
  }
  close() { this.$('.modal').classList.add('hidden'); this.$('.modal').innerHTML = ''; }

  intro() {
    this.modal(`<div class="introart"><img src="${this.game.icons.nigiri_salmon}" alt=""><img src="${this.game.icons.maki_cucumber}" alt=""><img src="${this.game.icons.tea}" alt=""></div>
      <h1>Wasabi Wagon</h1>
      <p class="lead">La abuela Hana te ha dejado su vieja furgoneta de sushi y su libreta de recetas. Recorre los pueblos de la costa con Kiri, cocina a mano y cumple su sueño: abrir el Restaurante Hana.</p>
      <ol class="steps">
        <li><b>Toca los ingredientes</b> que pide el cliente: se marcan en verde.</li>
        <li><b>Forma, enrolla o corta</b>: toca la tabla o desliza el dedo.</li>
        <li><b>Toca el plato</b> en la barra para servirlo antes de que se canse.</li>
      </ol>
      <button class="cta" data-a="go">Abrir el primer día</button>`, (b) => { this.click(); this.close(); this.askLook(300); });
  }

  summary(s) {
    const stars = [1, 2, 3].map((i) => `<i class="${i <= s.stars ? 'on' : ''}">${svg('star')}</i>`).join('');
    const title = ['Día flojo', 'Buen día', '¡Gran día!', '¡Día perfecto!'][s.stars];
    const goals = s.goals.map((g) => `<li class="${g.done ? 'done' : ''}">${svg(g.done ? 'check' : 'star')}<span>${this.state.goalText(g)}</span><em>${g.done ? `+${g.reward}` : '—'}</em></li>`).join('');
    const vip = s.vip ? `<p class="vipline">${svg('heart')} <b>${s.vip.name}</b>: «${s.vip.line}»${s.vip.gift ? ` Te deja un regalo de ${s.vip.gift} monedas.` : ''}</p>` : '';
    this.modal(`<div class="stars">${stars}</div><h1>${title}</h1>
      <div class="sumrows">
        <div><span>Clientes atendidos</span><b>${s.served}</b></div>
        <div><span>Se fueron sin comer</span><b>${s.lost}</b></div>
        <div><span>Ventas y propinas</span><b>${coin}${s.earned}</b></div>
        ${s.drive ? `<div><span>Monedas en la carretera</span><b>${coin}${s.drive.coins}</b></div>` : ''}
        <div><span>Mejor combo</span><b>x${s.bestCombo}</b></div>
        ${s.duel ? `<div class="duelres ${s.duel.winner < 0 ? 'tie' : 'w' + s.duel.winner}"><div class="crown">${s.duel.winner < 0 ? '¡Empate!' : `¡Gana ${escapeHtml(s.duel.names[s.duel.winner])}!`}</div>
          <div class="sc"><span class="c0">Kiri <b>${s.duel.pts[0]}</b></span><span class="c1"><b>${s.duel.pts[1]}</b> ${escapeHtml(s.duel.names[1])}</span></div>
          <div class="season">Temporada: Kiri ${s.duel.wins[0]} · ${escapeHtml(s.duel.names[1])} ${s.duel.wins[1]}</div></div>` : ''}
        ${s.team ? `<div class="team"><span>Platos de cada uno</span><b><em class="c0">Kiri ${s.team[0]}</em><em class="c1">${escapeHtml(this.state.d.p2.name)} ${s.team[1]}</em></b></div>` : ''}
        <div><span>Reputación</span><b class="${s.rep >= 0 ? 'up' : 'down'}">${s.rep >= 0 ? '+' : ''}${s.rep}</b></div>
      </div>
      ${s.festival ? `<p class="festline ${s.festival.won ? 'won' : ''}">${svg('lantern')}<span>${s.festival.won ? `¡Has ganado el festival! ${s.festival.you} contra ${s.festival.them}. Premio: ${coin}150 y +8 de reputación.` : `El camión rojo vendió más (${s.festival.them} contra ${s.festival.you}). ¡En el próximo festival!`}</span></p>` : ''}
      <h2>Objetivos</h2><ul class="goals">${goals}</ul>${vip}
      <button class="cta" data-a="home">Volver a la base</button>`, (b) => { if (b.dataset.a === 'home') { this.click(); this.close(); this.game.backToGarage(); } });
  }

  // the recipes you know, at a glance, during the day (solo, the day waits; together, it keeps running)
  miniBook() {
    const st = this.state, m = st.d.mastery || {};
    const rows = st.d.recipes.filter((id) => RECIPES[id].ing.length).map((id) => { const R = RECIPES[id];
      return `<div class="mrow"><img class="dish" src="${this.game.icons[id]}" alt=""><b>${R.name}</b><span class="ings">${R.ing.map((i) => `<img src="${this.game.icons[i]}" alt="${INGREDIENTS[i].name}">`).join('')}</span><em>${{ form: 'Formar', roll: 'Enrollar', slice: 'Cortar' }[R.kind]}</em></div>`; }).join('');
    this.modal(`<h1>Recetario</h1><div class="minibook">${rows}</div><button class="cta" data-a="back">Volver</button>`, (b) => { if (b.dataset.a === 'back') { this.click(); this.pauseMenu(); } });
  }
  pauseMenu() {
    if (this.game.mode !== 'service') return;
    this.game.service.paused = !this.game.net.on; // playing together, the day doesn't stop
    this.settings(true);
  }
  settings(inGame = false) {
    const s = this.game.settings;
    const q = ['auto', 'low', 'medium', 'high'], qn = { auto: 'Auto', low: 'Baja', medium: 'Media', high: 'Alta' };
    this.modal(`<h1>${inGame ? 'Pausa' : 'Ajustes'}</h1>
      <label class="set"><span>Efectos</span><input type="range" min="0" max="1" step="0.05" value="${s.sound}" data-k="sound"></label>
      <label class="set"><span>Música</span><input type="range" min="0" max="1" step="0.05" value="${s.music}" data-k="music"></label>
      <div class="set"><span>Vibración</span><button class="toggle ${s.vibrate ? 'on' : ''}" data-a="vib">${s.vibrate ? 'Sí' : 'No'}</button></div>
      <div class="set"><span>Guía de ingredientes</span><button class="toggle wide ${s.guides === 'always' ? 'on' : ''}" data-a="guides">${s.guides === 'always' ? 'Siempre' : 'Solo al aprender'}</button></div>
      <div class="set"><span>Estilo</span><button class="toggle wide" data-a="look">${LOOKS.find((l) => l.id === this.game.looks.id)?.name}</button></div>
      <div class="set"><span>Calidad</span><div class="seg small">${q.map((x) => `<button data-q="${x}" class="${s.quality === x ? 'on' : ''}">${qn[x]}</button>`).join('')}</div></div>
      ${inGame ? '<button class="cta ghost" data-a="book">Ver recetario</button>' : ''}
      <button class="cta" data-a="close">${inGame ? 'Seguir cocinando' : 'Hecho'}</button>
      ${inGame ? (this.game.net.isGuest ? '' : '<button class="cta ghost" data-a="quit">Cerrar el puesto ya</button>') : '<button class="cta ghost danger" data-a="reset">Borrar partida</button>'}`, (b, m) => {
      const a = b.dataset.a;
      if (a === 'look') { this.click(); if (inGame) this.game.service.paused = false; this.lookPicker(); return; }
      if (a === 'guides') { const v = s.guides === 'always' ? 'learn' : 'always'; this.game.setSettings({ guides: v }); b.classList.toggle('on', v === 'always'); b.textContent = v === 'always' ? 'Siempre' : 'Solo al aprender'; this.click(); if (inGame) this.game.service.dirtyGuides(); return; }
      if (a === 'book') { this.click(); this.miniBook(); return; }
      if (b.dataset.q) { this.game.setSettings({ quality: b.dataset.q }); m.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b)); return; }
      if (a === 'vib') { this.game.setSettings({ vibrate: !s.vibrate }); b.classList.toggle('on', s.vibrate); b.textContent = s.vibrate ? 'Sí' : 'No'; return; }
      if (a === 'close') { this.click(); this.close(); if (inGame) this.game.service.paused = false; return; }
      if (a === 'quit') { this.close(); const sv = this.game.service; sv.paused = false; sv.time = Math.max(sv.time, 150); sv.emit({ t: 'closing' }); sv.customers.forEach((c) => { if (!c.leaving) sv.emit({ t: 'lost', c: c.id }); }); return; }
      if (a === 'reset') {
        if (b.dataset.sure) { this.state.reset(); this.game.truck.apply(this.state.look()); this.home.interior.refresh(); this.home.dressChef(); this.close(); this.showHub(); this.toast('Partida nueva'); return; }
        b.dataset.sure = '1'; b.textContent = 'Toca otra vez para borrar todo';
      }
    });
    this.$('.modal').querySelectorAll('input[type=range]').forEach((r) => r.addEventListener('input', () => this.game.setSettings({ [r.dataset.k]: +r.value })));
  }

  // ---------------- small things ----------------
  toast(text) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
    const box = this.$('.toasts'); box.appendChild(t);
    while (box.children.length > 2) box.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 1900); setTimeout(() => t.remove(), 2300);
  }
  driveToast(text) { const d = this.$('.dtoast'); d.textContent = text; d.classList.remove('pop'); void d.offsetWidth; d.classList.add('pop'); }
  driveHud(p, coins, other = null) {
    this.$('.track i').style.width = (p * 100) + '%';
    this.$('.track .van').style.left = (p * 100) + '%';
    const v2 = this.$('.track .van2'); v2.classList.toggle('hidden', other == null); if (other != null) v2.style.left = (other * 100) + '%';
    this.$('.drivehud .money b').textContent = coins;
  }
  fade(mid) {
    const f = this.$('.fader'); f.classList.add('on');
    setTimeout(() => { mid(); setTimeout(() => f.classList.remove('on'), 120); }, 380);
  }
  update() { }
}

function escapeHtml(t) { return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
// A little picture for each cosmetic in the grid.
function swatch(cat, it) {
  if (cat === 'paint' || cat === 'wheels' || cat === 'trim' || cat === 'wall' || cat === 'floor') return `<i class="sw ${cat === 'floor' ? 'fl fl-' + it.id : ''}" style="background-color:${it.color}"></i>`;
  if (cat === 'awning') return `<i class="sw pat-${it.pat}" style="--a:${it.a};--b:${it.b}"></i>`;
  if (cat === 'sign') return it.id === 'off' ? '<i class="sw none"></i>' : `<i class="sw sign" style="background:${it.bg};color:${it.fg};box-shadow:inset 0 0 0 3px ${it.accent}">Aa</i>`;
  if (cat === 'lights') return it.colors ? `<i class="sw lights">${it.colors.concat(it.colors).slice(0, 5).map((c) => `<em style="background:${c}"></em>`).join('')}</i>` : '<i class="sw none"></i>';
  if (cat === 'decal') return it.id === 'none' ? '<i class="sw none"></i>' : `<i class="sw decal decal-${it.id}" style="--a:${it.a};--b:${it.b}"></i>`;
  if (cat === 'decor') return `<i class="sw roof decor-${it.id}"></i>`;
  return `<i class="sw roof roof-${it.id}"></i>`;
}

function nextFest(day) { let d = day + 1; while (!isFestivalDay(d)) d++; return isFestivalDay(day) ? day : d; }
