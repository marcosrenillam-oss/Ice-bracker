// Unified input for the tycoon camera.
// iPhone: left-side floating joystick, right side drag = rotate camera, two fingers = pinch zoom,
//         quick tap = go to / mine that spot, action buttons for mine / jump / use.
// Desktop: WASD to move, left-drag to rotate, wheel to zoom, click to go/mine, F (or hold mouse) to mine.
export class Input {
  constructor(touchLayer, canvas) {
    this.layer = null;
    this.canvas = canvas;
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.zoom = 1;
    this.taps = [];
    this.mining = false;
    this.sprint = false;
    this.pressed = new Set();
    this.enabled = false;
    this.sensitivity = 1;
    this.invertY = false;
    this.keys = new Set();
    this.joy = null;
    this.touches = new Map(); // right-side touches: id -> { x, y, sx, sy, t0, moved }
    this.pinchDist = 0;
    this.drag = null; // mouse drag
    this.isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.joyRadius = 56;
    this.onJoystick = null;
    this.bindGlobal();
    if (touchLayer) this.bindLayer(touchLayer);
  }

  bindLayer(L) {
    this.layer = L;
    const opts = { passive: false };
    L.addEventListener('touchstart', (e) => this.touchStart(e), opts);
    L.addEventListener('touchmove', (e) => this.touchMove(e), opts);
    L.addEventListener('touchend', (e) => this.touchEnd(e), opts);
    L.addEventListener('touchcancel', (e) => this.touchEnd(e), opts);
    L.addEventListener('mousedown', (e) => {
      if (!this.enabled || this.isTouchEvent(e)) return;
      this.drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t0: performance.now(), moved: false, button: e.button };
    });
    L.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this.zoom *= Math.exp(-e.deltaY * 0.0012);
    }, opts);
    L.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  bindGlobal() {
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      this.keys.add(e.code);
      if (!this.enabled) { if (e.code === 'Escape') this.pressed.add('menu'); return; }
      if (e.code === 'Space') { this.pressed.add('jump'); e.preventDefault(); }
      if (e.code === 'KeyE') this.pressed.add('interact');
      if (e.code === 'Tab' || e.code === 'KeyI') { this.pressed.add('inventory'); e.preventDefault(); }
      if (e.code === 'Escape' || e.code === 'KeyP') this.pressed.add('menu');
      if (e.code === 'KeyM') this.pressed.add('map');
      if (e.code.startsWith('Digit')) this.pressed.add('tool' + e.code.slice(5));
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mining = false; this.drag = null; });
    window.addEventListener('mousemove', (e) => {
      const d = this.drag;
      if (!this.enabled || !d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true;
      if (d.moved) { this.look.x += dx * 1.4; this.look.y += dy * 1.4; }
      d.x = e.clientX; d.y = e.clientY;
    });
    window.addEventListener('mouseup', (e) => {
      const d = this.drag;
      this.drag = null;
      if (!this.enabled || !d) return;
      if (!d.moved && performance.now() - d.t0 < 400) this.taps.push({ x: e.clientX, y: e.clientY });
    });
  }

  isTouchEvent(e) { return e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents; }

  touchStart(e) {
    e.preventDefault();
    if (!this.enabled) return;
    const w = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    for (const t of e.changedTouches) {
      if (t.clientX < w * 0.4 && !this.joy) {
        this.joy = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY, t0: performance.now(), moved: false };
        this.onJoystick?.(this.joy, true);
      } else {
        this.touches.set(t.identifier, { x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, t0: performance.now(), moved: false });
        if (this.touches.size === 2) this.pinchDist = this.pinchSpan();
      }
    }
  }

  pinchSpan() {
    const [a, b] = [...this.touches.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  }

  touchMove(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (this.joy && t.identifier === this.joy.id) {
        this.joy.x = t.clientX; this.joy.y = t.clientY;
        if (Math.hypot(this.joy.x - this.joy.ox, this.joy.y - this.joy.oy) > 10) this.joy.moved = true;
        const dx = this.joy.x - this.joy.ox, dy = this.joy.y - this.joy.oy;
        const l = Math.hypot(dx, dy), R = this.joyRadius;
        if (l > R * 1.6) { this.joy.ox += (dx / l) * (l - R * 1.6); this.joy.oy += (dy / l) * (l - R * 1.6); }
        this.onJoystick?.(this.joy, true);
        continue;
      }
      const tt = this.touches.get(t.identifier);
      if (!tt) continue;
      const dx = t.clientX - tt.x, dy = t.clientY - tt.y;
      tt.x = t.clientX; tt.y = t.clientY;
      if (Math.hypot(tt.x - tt.sx, tt.y - tt.sy) > 10) tt.moved = true;
      if (this.touches.size >= 2) {
        const d = this.pinchSpan();
        this.zoom *= d / (this.pinchDist || d);
        this.pinchDist = d;
        for (const o of this.touches.values()) o.moved = true;
      } else if (tt.moved) {
        this.look.x += dx * 1.6; this.look.y += dy * 1.6;
      }
    }
  }

  touchEnd(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (this.joy && t.identifier === this.joy.id) {
        // a quick touch that never became a drag is a tap, even on the joystick side
        if (!this.joy.moved && performance.now() - this.joy.t0 < 320 && this.enabled) this.taps.push({ x: t.clientX, y: t.clientY });
        this.joy = null; this.onJoystick?.(null, false); continue;
      }
      const tt = this.touches.get(t.identifier);
      if (tt && !tt.moved && performance.now() - tt.t0 < 320 && this.touches.size === 1 && this.enabled) this.taps.push({ x: tt.x, y: tt.y });
      this.touches.delete(t.identifier);
      if (this.touches.size === 2) this.pinchDist = this.pinchSpan();
    }
  }

  // A button that triggers while held (mine).
  attachHoldButton(el, onDown, onUp) {
    let id = null;
    el.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (!this.enabled) return;
      id = e.changedTouches[0].identifier;
      el.classList.add('down'); onDown();
    }, { passive: false });
    const end = (e) => {
      e.preventDefault(); e.stopPropagation();
      for (const t of e.changedTouches) if (t.identifier === id) { id = null; el.classList.remove('down'); onUp(); }
    };
    el.addEventListener('touchmove', (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
    el.addEventListener('touchend', end, { passive: false });
    el.addEventListener('touchcancel', end, { passive: false });
    el.addEventListener('mousedown', (e) => { e.stopPropagation(); if (this.enabled) { el.classList.add('down'); onDown(); } });
    el.addEventListener('mouseup', (e) => { e.stopPropagation(); el.classList.remove('down'); onUp(); });
    el.addEventListener('mouseleave', () => { if (el.classList.contains('down')) { el.classList.remove('down'); onUp(); } });
  }

  attachTapButton(el, action) {
    const fire = (e) => { e.preventDefault(); e.stopPropagation(); if (this.enabled) this.pressed.add(action); };
    el.addEventListener('touchstart', fire, { passive: false });
    el.addEventListener('mousedown', fire);
  }

  poll() {
    let mx = 0, my = 0;
    if (this.joy) {
      const dx = this.joy.x - this.joy.ox, dy = this.joy.y - this.joy.oy;
      const l = Math.hypot(dx, dy), k = Math.min(1, l / this.joyRadius);
      if (l > 4) { mx = (dx / l) * k; my = (-dy / l) * k; }
      this.sprint = l > this.joyRadius * 1.2;
    } else {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      const l = Math.hypot(mx, my);
      if (l > 1) { mx /= l; my /= l; }
      this.sprint = this.keys.has('ShiftLeft');
      if (this.keys.has('KeyQ')) this.look.x -= 6;
      if (this.keys.has('KeyR')) this.look.x += 6;
    }
    this.move.x = mx; this.move.y = my;
    const s = 0.0021 * this.sensitivity;
    const lk = { x: this.look.x * s, y: this.look.y * s * (this.invertY ? -1 : 1) };
    this.look.x = 0; this.look.y = 0;
    const zoom = this.zoom; this.zoom = 1;
    const taps = this.taps; this.taps = [];
    const p = this.pressed;
    this.pressed = new Set();
    const keyMine = this.keys.has('KeyF') || this.keys.has('KeyJ');
    return { move: this.move, look: lk, zoom, taps, mining: this.mining || keyMine, pressed: p, sprint: this.sprint };
  }

  setEnabled(v) {
    this.enabled = v;
    if (!v) {
      this.joy = null; this.touches.clear(); this.drag = null; this.mining = false;
      this.onJoystick?.(null, false);
    }
  }
}
