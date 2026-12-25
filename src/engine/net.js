// Two phones, one game. One phone opens the truck ("host", plays Kiri) and shows a 4-letter code; the other
// joins with it (plays the partner). PeerJS's free public broker is only used for the handshake: after that
// the phones talk directly over WebRTC. The save belongs to both: when they connect, the one that has
// played further is copied to the other, and while connected every change is shared.
import { Peer } from 'peerjs';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PREFIX = 'wasabiwagon-v1-';

export class Net {
  constructor(game) {
    this.game = game;
    this.role = null; this.peer = null; this.conn = null; this.status = 'off'; this.handlers = {}; this.listeners = new Set();
    this.applying = false; this.pushT = null; this.tries = 0;
    // closing the app tells the other phone straight away
    addEventListener('pagehide', () => this.send('bye'));
  }
  get on() { return !!this.conn?.open; }
  get me() { return this.role === 'guest' ? 1 : 0; }
  get isHost() { return this.on && this.role === 'host'; }
  get isGuest() { return this.on && this.role === 'guest'; }
  onStatus(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  set(status, info = '') { this.status = status; this.info = info; for (const fn of this.listeners) fn(status, info); }
  handle(t, fn) { this.handlers[t] = fn; }

  // a local broker for testing: ?peerhost=localhost&peerport=9000
  opts() {
    const q = new URLSearchParams(location.search), h = q.get('peerhost');
    const ice = { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] } };
    return h ? { host: h, port: +(q.get('peerport') || 9000), path: '/', secure: false, key: 'peerjs', ...ice } : { debug: 0 };
  }
  // the host keeps the same code every time, so the partner can reconnect with one tap
  code() {
    let c = this.game.settings.hostCode;
    if (!c) { c = Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join(''); this.game.setSettings({ hostCode: c }); }
    return c;
  }
  host() {
    this.leave(true); this.role = 'host'; this.set('waiting', this.code());
    const p = (this.peer = new Peer(PREFIX + this.code(), this.opts()));
    p.on('connection', (c) => { if (this.conn?.open) { c.on('open', () => c.close()); return; } this.bind(c); });
    p.on('error', (e) => {
      // the code is still taken by our last session for a few seconds: try again
      if (e.type === 'unavailable-id' && this.tries++ < 6) { setTimeout(() => { if (this.role === 'host' && this.peer === p) this.host(); }, 2500); return; }
      this.fail(e);
    });
    p.on('open', () => { this.tries = 0; });
    p.on('disconnected', () => { if (this.peer === p && !p.destroyed) try { p.reconnect(); } catch { /* ignore */ } });
  }
  join(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (code.length !== 4) { this.set('error', 'El código tiene 4 letras'); return; }
    this.leave(true); this.role = 'guest'; this.set('joining', code);
    this.game.setSettings({ lastCode: code });
    const p = (this.peer = new Peer(this.opts()));
    p.on('open', () => this.bind(p.connect(PREFIX + code, { reliable: true })));
    p.on('error', (e) => this.fail(e));
    clearTimeout(this.joinT); this.joinT = setTimeout(() => { if (this.status === 'joining') this.fail({ type: 'timeout' }); }, 15000);
  }
  bind(c) {
    this.conn = c;
    c.on('open', () => {
      clearTimeout(this.joinT);
      this.set('on');
      // a heartbeat: if the other phone goes quiet (app closed, no signal), say so within a few seconds
      this.lastRx = performance.now(); clearInterval(this.hb);
      let tick = performance.now();
      this.hb = setInterval(() => {
        if (this.conn !== c) return clearInterval(this.hb);
        const now = performance.now();
        // if this phone itself froze (loading, a long frame), its inbox hasn't been read yet: don't blame the other one
        if (now - tick > 3500) this.lastRx = Math.max(this.lastRx, now - 2000);
        tick = now;
        this.send('ping');
        if (now - this.lastRx > 12000) { try { c.close(); } catch { /* ignore */ } this.lost(); }
      }, 2000);
      this.send('hello', { save: this.game.state.d, name: this.role === 'guest' ? this.game.state.d.p2.name : 'Kiri' });
    });
    c.on('data', (m) => {
      this.lastRx = performance.now();
      if (m.t === 'ping') return;
      if (m.t === 'bye') { try { c.close(); } catch { /* ignore */ } return this.lost(); }
      try { this.handlers[m.t]?.(m.d); } catch (e) { console.warn('net', m.t, e); }
    });
    c.on('close', () => this.lost());
    c.on('error', () => this.lost());
  }
  send(t, d) { if (this.conn?.open) try { this.conn.send({ t, d }); } catch { /* closed */ } }
  fail(e) {
    const msg = { 'peer-unavailable': 'No encuentro esa partida. ¿Está abierta en el otro móvil?', network: 'Sin conexión a internet', 'browser-incompatible': 'Este navegador no puede jugar en línea', timeout: 'No responde. Revisa el código y que el otro móvil tenga la partida abierta', 'unavailable-id': 'Tu código está ocupado: prueba en un momento' }[e?.type] || 'No se pudo conectar';
    this.leave(true); this.set('error', msg);
  }
  lost() {
    if (this.status !== 'on') return;
    const was = this.role;
    clearInterval(this.hb); this.conn = null; this.set('lost');
    this.game.onNetLost?.(was);
    // the host keeps its code open so the partner can come back
    if (was === 'host') { this.role = 'host'; this.set('waiting', this.code()); }
  }
  leave(quiet) {
    clearTimeout(this.joinT); clearInterval(this.hb);
    this.send('bye');
    try { this.conn?.close(); } catch { /* ignore */ }
    try { this.peer?.destroy(); } catch { /* ignore */ }
    this.conn = null; this.peer = null; this.role = null;
    if (!quiet) this.set('off');
  }

  // ---- the shared save ----
  progress(d) { return (d.day || 0) * 1e6 + (d.stats?.served || 0) * 10 + (d.rep || 0) / 1000; }
  // every local save is sent to the other phone (not during a day in the kitchen: there the host decides)
  pushState(force) {
    if (!this.on || this.applying) return;
    if (!force && this.game.mode !== 'garage') return;
    clearTimeout(this.pushT);
    const go = () => this.send('state', { d: this.game.state.d, force: !!force });
    if (force) go(); else this.pushT = setTimeout(go, 200);
  }
  adopt(d) {
    this.applying = true;
    const mine = this.game.state.d.houses?.[this.me];
    if (mine && d.houses?.[this.me] && (mine.t || 0) > (d.houses[this.me].t || 0)) d.houses[this.me] = mine;
    try { this.game.state.adopt(d); this.game.refreshFromState?.(); } finally { this.applying = false; }
  }
}
