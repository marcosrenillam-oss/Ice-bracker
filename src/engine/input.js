// One-finger control: drag anywhere = floating stick (swim direction), quick tap = dash-bite.
export class Input {
  constructor(el) {
    this.el = el;
    this.stick = null; // { id, ox, oy, x, y, t0, moved }
    this.dir = { x: 0, y: 0, mag: 0 };
    this.taps = 0;
    this.keys = new Set();
    this.enabled = false;
    this.radius = 60;
    this.onStick = null;
    const o = { passive: false };
    el.addEventListener('touchstart', (e) => this.start(e), o);
    el.addEventListener('touchmove', (e) => this.move(e), o);
    el.addEventListener('touchend', (e) => this.end(e), o);
    el.addEventListener('touchcancel', (e) => this.end(e), o);
    el.addEventListener('mousedown', (e) => { if (!this.enabled) return; this.stick = { id: 'm', ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY, t0: e.timeStamp || performance.now(), moved: false }; });
    addEventListener('mousemove', (e) => { if (this.stick && this.stick.id === 'm') this.track(e.clientX, e.clientY); });
    addEventListener('mouseup', (e) => { if (this.stick && this.stick.id === 'm') this.release(e.timeStamp); });
    addEventListener('keydown', (e) => { this.keys.add(e.code); if (e.code === 'Space' && this.enabled) { this.taps++; e.preventDefault(); } });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.stick = null; });
  }
  start(e) {
    e.preventDefault();
    if (!this.enabled || this.stick) return;
    const t = e.changedTouches[0];
    this.stick = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY, t0: e.timeStamp || performance.now(), moved: false };
  }
  move(e) {
    e.preventDefault();
    if (!this.stick) return;
    for (const t of e.changedTouches) if (t.identifier === this.stick.id) this.track(t.clientX, t.clientY);
  }
  track(x, y) {
    const s = this.stick;
    s.x = x; s.y = y;
    const dx = x - s.ox, dy = y - s.oy, l = Math.hypot(dx, dy);
    if (l > 9) s.moved = true;
    if (l > this.radius * 1.3) { s.ox += (dx / l) * (l - this.radius * 1.3); s.oy += (dy / l) * (l - this.radius * 1.3); }
    if (s.moved) this.onStick?.(s);
  }
  end(e) {
    e.preventDefault();
    if (!this.stick) return;
    for (const t of e.changedTouches) if (t.identifier === this.stick.id) this.release(e.timeStamp);
  }
  release(ts) {
    const s = this.stick;
    if (!s.moved && (ts || performance.now()) - s.t0 < 350 && this.enabled) this.taps++;
    this.stick = null;
    this.onStick?.(null);
  }
  poll() {
    let x = 0, y = 0, mag = 0;
    if (this.stick && this.stick.moved) {
      const dx = this.stick.x - this.stick.ox, dy = this.stick.y - this.stick.oy, l = Math.hypot(dx, dy);
      if (l > 2) { x = dx / l; y = -dy / l; mag = Math.min(1, l / this.radius); }
    } else {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
      const l = Math.hypot(x, y);
      if (l) { x /= l; y /= l; mag = 1; }
    }
    const taps = this.taps; this.taps = 0;
    return { x, y, mag, taps };
  }
  setEnabled(v) { this.enabled = v; if (!v) { this.stick = null; this.onStick?.(null); } }
}
