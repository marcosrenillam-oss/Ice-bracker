// Procedural underwater audio: muffled ocean rumble, generative ambient score that darkens with depth,
// and synthesized effects (gulps, bites, dashes, growth chimes, boss roars).
export class Audio {
  constructor() { this.ctx = null; this.vol = { sound: 0.8, music: 0.5 }; this.depthK = 0; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    // everything underwater is a little muffled
    this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 5200;
    this.master.connect(this.muffle).connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.connect(this.master);
    this.rev = c.createConvolver(); this.rev.buffer = this.impulse(3.5);
    this.revIn = c.createGain(); this.revIn.gain.value = 0.5; this.revIn.connect(this.rev).connect(this.master);
    this.noise = this.makeNoise();
    this.setVolumes(this.vol);
    this.startOcean();
    this.startMusic();
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend(); else this.ctx.resume(); });
  }

  setVolumes(v) {
    Object.assign(this.vol, v);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.vol.sound, t, 0.05);
    this.mus.gain.setTargetAtTime(this.vol.music * 0.55, t, 0.3);
    this.revIn.gain.setTargetAtTime(0.5 * Math.max(this.vol.sound, this.vol.music), t, 0.3);
  }

  setDepth(k) { // 0 surface .. 1 trench
    this.depthK = k;
    if (!this.ctx) return;
    this.muffle.frequency.setTargetAtTime(5200 - k * 3400, this.ctx.currentTime, 1);
  }

  makeNoise() {
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; }
    return b;
  }
  impulse(sec) {
    const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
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
  burst(t, dur, { freq = 800, q = 1, gain = 0.3, type = 'bandpass', to = null, rev = 0 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfx);
    if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.revIn); }
    s.start(t, Math.random(), dur + 0.05);
  }

  play(name, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.005, r = Math.random;
    switch (name) {
      case 'eat': { const f = 420 + r() * 160 - (o.size || 0) * 60; this.tone(t, f, 0.14, { to: f * 0.45, gain: 0.16 }); this.burst(t, 0.08, { freq: 1600, gain: 0.08 }); break; }
      case 'gulp': this.tone(t, 160, 0.3, { to: 70, gain: 0.3 }); this.burst(t, 0.2, { freq: 500, gain: 0.15, to: 200 }); break;
      case 'bite': this.burst(t, 0.09, { freq: 2200, q: 2, gain: 0.35 }); this.tone(t, 140, 0.1, { gain: 0.25, type: 'triangle' }); break;
      case 'hurt': this.tone(t, 110, 0.35, { to: 50, gain: 0.4, type: 'sawtooth', filter: 600 }); this.burst(t, 0.25, { freq: 300, gain: 0.25 }); break;
      case 'dash': this.burst(t, 0.35, { freq: 500, to: 2200, q: 0.8, gain: 0.2 }); for (let i = 0; i < 4; i++) this.tone(t + i * 0.04, 600 + r() * 600, 0.08, { gain: 0.05, to: 1400 }); break;
      case 'dna': [880, 1320, 1760].forEach((f, i) => this.tone(t + i * 0.05, f, 0.4, { gain: 0.07, rev: 0.6 })); break;
      case 'grow': [262, 330, 392, 523, 659].forEach((f, i) => this.tone(t + i * 0.07, f, 1.2, { type: 'triangle', gain: 0.1, rev: 0.8 })); break;
      case 'mutate': this.burst(t, 1.2, { freq: 3000, type: 'highpass', gain: 0.08, rev: 0.8 }); [392, 494, 587, 784].forEach((f, i) => this.tone(t + i * 0.09, f, 1.4, { type: 'sine', gain: 0.1, rev: 0.9 })); break;
      case 'roar': this.tone(t, 70, 1.4, { type: 'sawtooth', gain: 0.35, to: 40, filter: 400, attack: 0.2 }); this.burst(t, 1.2, { freq: 200, gain: 0.3, rev: 0.6 }); break;
      case 'zone': this.tone(t, 55, 3, { type: 'sine', gain: 0.35, attack: 0.8, rev: 0.6 }); this.tone(t + 0.3, 82.5, 3, { type: 'sine', gain: 0.2, attack: 0.8, rev: 0.8 }); break;
      case 'ui': this.tone(t, 900, 0.05, { gain: 0.05 }); break;
      case 'buy': this.tone(t, 660, 0.15, { gain: 0.1 }); this.tone(t + 0.08, 990, 0.25, { gain: 0.1, rev: 0.4 }); break;
      case 'error': this.tone(t, 180, 0.2, { type: 'square', gain: 0.05 }); break;
      case 'sting': this.tone(t, 1800, 0.12, { type: 'square', gain: 0.04, to: 900 }); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(t + i * 0.12, f, 2, { type: 'triangle', gain: 0.12, rev: 1 })); break;
      default: break;
    }
  }

  startOcean() {
    const c = this.ctx, s = c.createBufferSource();
    s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
    const g = c.createGain(); g.gain.value = 0.32;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.08; const lg = c.createGain(); lg.gain.value = 0.12;
    lfo.connect(lg).connect(g.gain);
    s.connect(f).connect(g).connect(this.sfx);
    s.start(); lfo.start();
    // occasional distant whale-like calls
    const call = () => {
      if (!this.ctx) return;
      const t = c.currentTime, base = 140 - this.depthK * 60;
      this.tone(t, base, 3.5, { to: base * 1.6, gain: 0.05, attack: 1, rev: 1, out: this.mus, filter: 900 });
      this.tone(t + 2.5, base * 1.5, 3, { to: base * 0.9, gain: 0.04, attack: 0.8, rev: 1, out: this.mus, filter: 900 });
      setTimeout(call, 22000 + Math.random() * 30000);
    };
    setTimeout(call, 12000);
  }

  startMusic() {
    const c = this.ctx;
    const prog = [[0, 3, 7, 10], [-2, 2, 5, 9], [-4, 0, 3, 7], [-5, -1, 2, 7]];
    let i = 0;
    const pad = () => {
      if (!this.ctx) return;
      const t = c.currentTime, root = 220 * Math.pow(2, (-this.depthK * 7) / 12);
      for (const n of prog[i++ % prog.length]) for (const det of [-5, 5]) {
        const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
        o.type = 'triangle'; o.frequency.value = root * Math.pow(2, n / 12) / 2; o.detune.value = det;
        f.type = 'lowpass'; f.frequency.value = 700 - this.depthK * 350;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 4); g.gain.exponentialRampToValueAtTime(0.0001, t + 13);
        o.connect(f).connect(g).connect(this.mus);
        const s = c.createGain(); s.gain.value = 0.9; g.connect(s).connect(this.revIn);
        o.start(t); o.stop(t + 13.5);
      }
      // glassy bioluminescent plucks
      for (let k = 0; k < 4; k++) if (Math.random() < 0.55) {
        const tt = t + 1 + Math.random() * 9, n = [0, 3, 5, 7, 10, 12, 15][Math.floor(Math.random() * 7)];
        this.tone(tt, root * 2 * Math.pow(2, n / 12), 2.6, { gain: 0.035, rev: 1.2, out: this.mus });
      }
      setTimeout(pad, 10500);
    };
    pad();
  }
}
