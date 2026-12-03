// Procedural audio: a cozy lo-fi loop (soft chords, koto-like plucks, brushed beat), street ambience
// and synthesized kitchen effects (chops, plops, bamboo rolls, bells, coins, honks).
export class Audio {
  constructor() { this.ctx = null; this.vol = { sound: 0.8, music: 0.5 }; this.mood = 'day'; this.engine = null; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.connect(this.master);
    this.amb = c.createGain(); this.amb.connect(this.master);
    this.rev = c.createConvolver(); this.rev.buffer = this.impulse(2.2);
    this.revIn = c.createGain(); this.revIn.gain.value = 0.35; this.revIn.connect(this.rev).connect(this.master);
    this.noise = this.makeNoise();
    this.setVolumes(this.vol);
    this.startMusic();
    this.startAmbience();
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend(); else this.ctx.resume(); });
  }

  setVolumes(v) {
    Object.assign(this.vol, v);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.vol.sound, t, 0.05);
    this.amb.gain.setTargetAtTime(this.vol.sound * 0.5, t, 0.3);
    this.mus.gain.setTargetAtTime(this.vol.music * 0.6, t, 0.3);
  }
  setMood(m) { this.mood = m; }

  makeNoise() {
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  impulse(sec) {
    const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    return b;
  }
  tone(t, f, dur, { type = 'sine', gain = 0.2, to = null, attack = 0.005, rev = 0, out = this.sfx, filter = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (filter) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filter; node.connect(fl); node = fl; }
    node.connect(g).connect(out);
    if (rev) { const s = c.createGain(); s.gain.value = rev; g.connect(s).connect(this.revIn); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  burst(t, dur, { freq = 800, q = 1, gain = 0.3, type = 'bandpass', to = null, rev = 0, out = this.sfx } = {}) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.revIn); }
    s.start(t, Math.random(), dur + 0.05);
  }
  // koto-ish pluck: bright attack, quick decay, a little detuned octave
  pluck(t, f, gain = 0.06, out = this.mus) {
    this.tone(t, f, 1.1, { type: 'triangle', gain, rev: 0.5, out, filter: 2600 });
    this.tone(t, f * 2.005, 0.35, { type: 'sine', gain: gain * 0.35, out });
  }

  play(name, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.005, r = Math.random;
    switch (name) {
      case 'tap': this.tone(t, 1100, 0.05, { gain: 0.05 }); break;
      case 'plop': { const f = 380 + r() * 140; this.tone(t, f, 0.12, { to: f * 1.8, gain: 0.14 }); this.burst(t, 0.05, { freq: 1800, gain: 0.05 }); break; }
      case 'rice': this.burst(t, 0.12, { freq: 900, q: 0.7, gain: 0.12 }); this.tone(t, 220, 0.1, { to: 160, gain: 0.08 }); break;
      case 'nori': this.burst(t, 0.18, { freq: 4200, q: 0.5, gain: 0.07, type: 'highpass' }); break;
      case 'roll': for (let i = 0; i < 7; i++) this.burst(t + i * 0.045, 0.04, { freq: 1500 + i * 120, q: 3, gain: 0.12 }); this.tone(t, 150, 0.3, { to: 120, gain: 0.08, type: 'triangle' }); break;
      case 'chop': this.burst(t, 0.06, { freq: 3200, q: 1.4, gain: 0.32 }); this.tone(t, 95, 0.09, { gain: 0.3, type: 'triangle' }); break;
      case 'form': this.tone(t, 300, 0.08, { to: 180, gain: 0.12 }); this.tone(t + 0.09, 340, 0.08, { to: 200, gain: 0.1 }); break;
      case 'pour': this.burst(t, 0.6, { freq: 1200, q: 0.4, gain: 0.08, to: 600 }); this.tone(t + 0.4, 880, 0.3, { gain: 0.04, rev: 0.4 }); break;
      case 'ready': this.tone(t, 1320, 0.5, { gain: 0.08, rev: 0.6 }); this.tone(t + 0.07, 1760, 0.6, { gain: 0.06, rev: 0.6 }); break;
      case 'serve': this.tone(t, 2093, 0.9, { gain: 0.08, rev: 0.8 }); this.tone(t, 2637, 0.7, { gain: 0.04, rev: 0.8 }); this.burst(t, 0.04, { freq: 5000, gain: 0.08 }); break;
      case 'cash': [1568, 2093].forEach((f, i) => this.tone(t + i * 0.07, f, 0.35, { type: 'square', gain: 0.035, filter: 5000 })); this.burst(t + 0.1, 0.15, { freq: 6000, gain: 0.05, type: 'highpass' }); break;
      case 'happy': { const b = 600 + r() * 300; this.tone(t, b, 0.12, { to: b * 1.5, gain: 0.08 }); this.tone(t + 0.12, b * 1.25, 0.16, { to: b * 1.9, gain: 0.07 }); break; }
      case 'angry': this.tone(t, 220, 0.35, { to: 140, gain: 0.12, type: 'sawtooth', filter: 900 }); break;
      case 'arrive': this.tone(t, 523, 0.2, { gain: 0.05, rev: 0.3 }); this.tone(t + 0.1, 784, 0.3, { gain: 0.05, rev: 0.3 }); break;
      case 'trash': this.burst(t, 0.25, { freq: 400, q: 0.6, gain: 0.18, to: 200 }); break;
      case 'error': this.tone(t, 200, 0.16, { type: 'square', gain: 0.05, filter: 1200 }); this.tone(t + 0.12, 160, 0.2, { type: 'square', gain: 0.05, filter: 1200 }); break;
      case 'honk': this.tone(t, 392, 0.32, { type: 'square', gain: 0.07, filter: 1400 }); this.tone(t, 494, 0.32, { type: 'square', gain: 0.06, filter: 1400 }); break;
      case 'coin': this.tone(t, 1319, 0.08, { type: 'square', gain: 0.04, filter: 4000 }); this.tone(t + 0.07, 1976, 0.25, { type: 'square', gain: 0.04, filter: 4000 }); break;
      case 'bump': this.tone(t, 90, 0.25, { to: 50, gain: 0.3, type: 'triangle' }); this.burst(t, 0.2, { freq: 300, gain: 0.2 }); break;
      case 'buy': this.tone(t, 784, 0.12, { gain: 0.08 }); this.tone(t + 0.08, 1175, 0.3, { gain: 0.08, rev: 0.4 }); break;
      case 'combo': { const n = Math.min(o.n || 1, 8); this.tone(t, 523 * Math.pow(2, n / 12), 0.25, { type: 'triangle', gain: 0.08, rev: 0.4 }); break; }
      case 'goal': [784, 988, 1175, 1568].forEach((f, i) => this.tone(t + i * 0.08, f, 0.6, { type: 'triangle', gain: 0.08, rev: 0.7 })); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(t + i * 0.11, f, 1.4, { type: 'triangle', gain: 0.1, rev: 0.9 })); break;
      case 'dance': [0, 4, 7, 12, 7, 4, 9, 12].forEach((n, i) => { this.pluck(t + i * 0.13, 587 * Math.pow(2, n / 12), 0.07, this.sfx); if (i % 2 === 0) this.tone(t + i * 0.13, 70, 0.12, { to: 45, gain: 0.15 }); }); break;
      case 'gong': this.tone(t, 98, 3, { gain: 0.25, rev: 1 }); this.tone(t, 147.5, 2.5, { gain: 0.1, rev: 1 }); this.tone(t, 233, 2, { gain: 0.05, rev: 1 }); break;
      default: break;
    }
  }

  // Engine hum while driving; speed 0..1
  setEngine(on, speed = 0.5) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    if (on && !this.engine) {
      const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 320;
      g.gain.value = 0.0001; g.gain.setTargetAtTime(0.06, t, 0.3);
      o.connect(f); o2.connect(f); f.connect(g).connect(this.sfx); o.start(); o2.start();
      this.engine = { o, o2, g };
    }
    if (this.engine) {
      if (on) { this.engine.o.frequency.setTargetAtTime(55 + speed * 35, t, 0.2); this.engine.o2.frequency.setTargetAtTime(27 + speed * 18, t, 0.2); }
      else { const e = this.engine; this.engine = null; e.g.gain.setTargetAtTime(0.0001, t, 0.2); setTimeout(() => { e.o.stop(); e.o2.stop(); }, 900); }
    }
  }

  startAmbience() {
    const c = this.ctx, s = c.createBufferSource();
    s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
    const g = c.createGain(); g.gain.value = 0.05;
    s.connect(f).connect(g).connect(this.amb); s.start();
    const chirp = () => {
      if (!this.ctx) return;
      const t = c.currentTime;
      if (this.mood === 'night') { for (let i = 0; i < 6; i++) this.tone(t + i * 0.06, 4200, 0.04, { gain: 0.012, out: this.amb }); }
      else { const b = 2400 + Math.random() * 1600; for (let i = 0; i < 3; i++) this.tone(t + i * 0.11, b + i * 200, 0.08, { to: b * 1.3, gain: 0.015, out: this.amb }); }
      setTimeout(chirp, 2500 + Math.random() * 5000);
    };
    setTimeout(chirp, 3000);
  }

  startMusic() {
    const c = this.ctx;
    // Imaj7 - vi9 - ii9 - V7sus, in D, slow and swung
    const prog = [[0, 4, 7, 11, 14], [-3, 0, 4, 7, 11], [2, 5, 9, 12, 16], [-5, 0, 2, 5, 9]];
    const penta = [0, 2, 4, 7, 9, 12, 14, 16, 19];
    const root = 146.83, beat = 0.75;
    let bar = 0;
    const loop = () => {
      if (!this.ctx) return;
      const t = c.currentTime + 0.05, ch = prog[bar % prog.length];
      for (const n of ch) {
        const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
        o.type = 'triangle'; o.frequency.value = root * Math.pow(2, n / 12); o.detune.value = (Math.random() - 0.5) * 12;
        f.type = 'lowpass'; f.frequency.value = this.mood === 'night' ? 800 : 1300;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.022, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 4.2);
        o.connect(f).connect(g).connect(this.mus);
        const s = c.createGain(); s.gain.value = 0.5; g.connect(s).connect(this.revIn);
        o.start(t); o.stop(t + beat * 4.4);
      }
      this.tone(t, root / 2 * Math.pow(2, ch[0] / 12), beat * 1.8, { type: 'sine', gain: 0.09, out: this.mus, attack: 0.02 });
      this.tone(t + beat * 2.5, root / 2 * Math.pow(2, ch[0] / 12), beat * 1.2, { type: 'sine', gain: 0.07, out: this.mus, attack: 0.02 });
      for (let k = 0; k < 4; k++) {
        const bt = t + k * beat;
        if (k % 2 === 0) this.tone(bt, 70, 0.18, { to: 45, gain: 0.12, out: this.mus });
        else this.burst(bt, 0.12, { freq: 2500, q: 0.6, gain: 0.04, out: this.mus });
        this.burst(bt + beat * 0.62, 0.04, { freq: 7000, type: 'highpass', gain: 0.018, out: this.mus });
      }
      // a short melody phrase every other bar
      if (bar % 2 === 1) {
        let p = 2 + Math.floor(Math.random() * 4);
        for (let k = 0; k < 5; k++) if (Math.random() < 0.7) {
          p = Math.max(0, Math.min(penta.length - 1, p + Math.floor(Math.random() * 3) - 1));
          this.pluck(t + k * beat * 0.75 + (k % 2) * 0.12, root * 2 * Math.pow(2, penta[p] / 12), 0.045);
        }
      }
      bar++;
      setTimeout(loop, beat * 4 * 1000);
    };
    loop();
  }
}
