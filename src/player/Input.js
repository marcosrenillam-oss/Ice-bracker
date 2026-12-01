// Unified input: iPhone touch (virtual joystick, look pad, action buttons) + keyboard/mouse fallback.
export class Input {
  constructor(touchLayer, canvas) {
    this.layer = touchLayer;
    this.canvas = canvas;
    this.move = { x: 0, y: 0 };
    this.look = { x: 0, y: 0 };
    this.mining = false;
    this.sprint = false;
    this.pressed = new Set(); // one-shot actions: jump, interact, tool1..5, menu, inventory
    this.enabled = false;
    this.sensitivity = 1;
    this.invertY = false;
    this.keys = new Set();
    this.joy = null; // { id, ox, oy, x, y }
    this.lookTouch = null; // { id, x, y }
    this.mineTouch = null;
    this.isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.pointerLocked = false;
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
      if (!this.pointerLocked && this.canvas.requestPointerLock) {
        try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* ignore */ }
      }
      if (e.button === 0) this.mouseMining = true;
    });
  }

  bindGlobal() {
    // Prevent iOS gestures / zoom.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      this.keys.add(e.code);
      if (!this.enabled) {
        if (e.code === 'Escape') this.pressed.add('menu');
        return;
      }
      if (e.code === 'Space') { this.pressed.add('jump'); e.preventDefault(); }
      if (e.code === 'KeyE' || e.code === 'KeyF') this.pressed.add('interact');
      if (e.code === 'Tab' || e.code === 'KeyI') { this.pressed.add('inventory'); e.preventDefault(); }
      if (e.code === 'Escape' || e.code === 'KeyP') this.pressed.add('menu');
      if (e.code === 'KeyM') this.pressed.add('map');
      if (e.code.startsWith('Digit')) this.pressed.add('tool' + e.code.slice(5));
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mining = false; });

    // Mouse (desktop testing & play)
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseMining = false; });
    document.addEventListener('pointerlockchange', () => { this.pointerLocked = document.pointerLockElement === this.canvas; });
    window.addEventListener('mousemove', (e) => {
      if (!this.enabled || !this.pointerLocked) return;
      this.look.x += e.movementX * 0.9;
      this.look.y += e.movementY * 0.9;
    });
  }

  isTouchEvent(e) { return e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents; }

  touchStart(e) {
    e.preventDefault();
    if (!this.enabled) return;
    const w = window.innerWidth;
    for (const t of e.changedTouches) {
      if (t.clientX < w * 0.42 && !this.joy) {
        this.joy = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY };
        this.onJoystick?.(this.joy, true);
      } else if (!this.lookTouch) {
        this.lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
      }
    }
  }

  touchMove(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (this.joy && t.identifier === this.joy.id) {
        this.joy.x = t.clientX; this.joy.y = t.clientY;
        const dx = this.joy.x - this.joy.ox, dy = this.joy.y - this.joy.oy;
        const l = Math.hypot(dx, dy);
        const R = this.joyRadius;
        if (l > R * 1.6) { // drag the joystick base along with the finger
          this.joy.ox += (dx / l) * (l - R * 1.6);
          this.joy.oy += (dy / l) * (l - R * 1.6);
        }
        this.onJoystick?.(this.joy, true);
      } else if (this.lookTouch && t.identifier === this.lookTouch.id) {
        this.look.x += (t.clientX - this.lookTouch.x) * 2.1;
        this.look.y += (t.clientY - this.lookTouch.y) * 2.1;
        this.lookTouch.x = t.clientX; this.lookTouch.y = t.clientY;
      }
    }
  }

  touchEnd(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (this.joy && t.identifier === this.joy.id) { this.joy = null; this.onJoystick?.(null, false); }
      if (this.lookTouch && t.identifier === this.lookTouch.id) this.lookTouch = null;
    }
  }

  // An HTML button that also works as a look pad while held (mine button).
  attachHoldButton(el, onDown, onUp, alsoLook = false) {
    let id = null, lx = 0, ly = 0;
    el.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (!this.enabled) return;
      const t = e.changedTouches[0];
      id = t.identifier; lx = t.clientX; ly = t.clientY;
      el.classList.add('down');
      onDown();
    }, { passive: false });
    el.addEventListener('touchmove', (e) => {
      e.preventDefault(); e.stopPropagation();
      for (const t of e.changedTouches) if (t.identifier === id && alsoLook) {
        this.look.x += (t.clientX - lx) * 2.1; this.look.y += (t.clientY - ly) * 2.1;
        lx = t.clientX; ly = t.clientY;
      }
    }, { passive: false });
    const end = (e) => {
      e.preventDefault(); e.stopPropagation();
      for (const t of e.changedTouches) if (t.identifier === id) { id = null; el.classList.remove('down'); onUp(); }
    };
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

  // Called once per frame.
  poll() {
    let mx = 0, my = 0;
    if (this.joy) {
      const dx = this.joy.x - this.joy.ox, dy = this.joy.y - this.joy.oy;
      const l = Math.hypot(dx, dy);
      const k = Math.min(1, l / this.joyRadius);
      if (l > 4) { mx = (dx / l) * k; my = (-dy / l) * k; }
      this.sprint = l > this.joyRadius * 1.25;
    } else {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      const l = Math.hypot(mx, my);
      if (l > 1) { mx /= l; my /= l; }
      this.sprint = this.keys.has('ShiftLeft');
    }
    this.move.x = mx; this.move.y = my;
    const lk = { x: this.look.x * 0.0021 * this.sensitivity, y: this.look.y * 0.0021 * this.sensitivity * (this.invertY ? -1 : 1) };
    this.look.x = 0; this.look.y = 0;
    const p = this.pressed;
    this.pressed = new Set();
    return { move: this.move, look: lk, mining: this.mining || this.mouseMining, pressed: p, sprint: this.sprint };
  }

  setEnabled(v) {
    this.enabled = v;
    if (!v) {
      this.joy = null; this.lookTouch = null; this.mining = false; this.mouseMining = false;
      this.onJoystick?.(null, false);
      if (document.pointerLockElement) document.exitPointerLock?.();
    }
  }
}
