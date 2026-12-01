// Fully procedural audio (Web Audio): impacts per material & tool, breaking, pickups, UI,
// wind ambience with ice creaks, machinery hum and an optional generative ambient score.
export class Audio {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.9, sfx: 0.9, music: 0.45, ambient: 0.7 };
    this.lastPickup = 0;
    this.pickupStep = 0;
    this.machineLevel = 0;
    this.drillOn = false;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.connect(this.master);
    this.amb = c.createGain(); this.amb.connect(this.master);
    // reverb
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.impulse(2.8);
    this.revSend = c.createGain(); this.revSend.gain.value = 0.35;
    this.revSend.connect(this.reverb).connect(this.master);
    this.sfxRev = c.createGain(); this.sfxRev.connect(this.revSend);
    this.musicRev = c.createGain(); this.musicRev.connect(this.revSend);
    this.ambRev = c.createGain(); this.ambRev.connect(this.revSend);
    this.noiseBuf = this.makeNoise(2);
    this.applyVolumes();
    this.startWind();
    this.startMachines();
    this.startMusic();
    // iOS may suspend when backgrounded
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend(); else this.ctx.resume();
    });
  }

  setVolumes(v) { Object.assign(this.vol, v); this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.music.gain.setTargetAtTime(this.vol.music * 0.5, t, 0.3);
    this.amb.gain.setTargetAtTime(this.vol.ambient, t, 0.3);
    this.sfxRev.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.musicRev.gain.setTargetAtTime(this.vol.music * 0.5, t, 0.3);
    this.ambRev.gain.setTargetAtTime(this.vol.ambient, t, 0.3);
  }

  makeNoise(sec) {
    const c = this.ctx;
    const b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last * 1.4; }
    return b;
  }
  impulse(sec) {
    const c = this.ctx;
    const len = c.sampleRate * sec;
    const b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    return b;
  }

  // ---------- primitives
  noise(t, dur, { type = 'bandpass', freq = 2000, q = 1, gain = 0.5, attack = 0.002, sweepTo = null, out = this.sfx, rev = 0 } = {}) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    if (rev) { const s = c.createGain(); s.gain.value = rev; g.connect(s).connect(out === this.music ? this.musicRev : out === this.amb ? this.ambRev : this.sfxRev); }
    src.start(t, Math.random() * 1.5, dur + 0.05);
  }
  tone(t, freq, dur, { type = 'sine', gain = 0.3, attack = 0.002, to = null, out = this.sfx, rev = 0 } = {}) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    if (rev) { const s = c.createGain(); s.gain.value = rev; g.connect(s).connect(out === this.music ? this.musicRev : out === this.amb ? this.ambRev : this.sfxRev); }
    o.start(t); o.stop(t + dur + 0.05);
  }

  play(name, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.005;
    const r = Math.random;
    switch (name) {
      case 'hit': {
        const heavy = o.tool === 'hammer' ? 1.6 : 1;
        const light = o.tool === 'pneumatic' || o.tool === 'drill' ? 0.45 : 1;
        if (o.mat === 'snow') {
          this.noise(t, 0.16, { type: 'lowpass', freq: 1400 + r() * 600, gain: 0.5 * light });
          this.tone(t, 110, 0.08, { gain: 0.2 * heavy });
          break;
        }
        if (o.mat === 'rock') {
          this.noise(t, 0.12, { freq: 900 + r() * 400, q: 2, gain: 0.6 * light });
          this.tone(t, 85 * (1 + r() * 0.1), 0.12, { gain: 0.45 * heavy });
          this.tone(t, 900 + r() * 300, 0.12, { type: 'triangle', gain: 0.12 * light });
          break;
        }
        const glass = o.mat === 'crystal';
        this.noise(t, 0.07, { freq: 3200 + r() * 1200, q: 1.5, gain: 0.55 * light });
        this.tone(t, 130 * heavy ** -0.3, 0.1, { gain: 0.35 * heavy * light });
        const base = (glass ? 2600 : 1700) + r() * 700;
        this.tone(t, base, glass ? 0.7 : 0.28, { gain: (glass ? 0.12 : 0.09) * light, rev: 0.5 });
        if (glass) this.tone(t + 0.01, base * 1.51, 0.5, { gain: 0.05, rev: 0.6 });
        // crack ticks as damage grows
        for (let i = 0; i < (o.stage || 0) * 3; i++) this.noise(t + 0.02 + r() * 0.12, 0.012, { type: 'highpass', freq: 4000, gain: 0.25 });
        break;
      }
      case 'break': {
        const big = Math.min(1.6, o.size || 1);
        if (o.mat === 'snow') {
          this.noise(t, 0.4, { type: 'lowpass', freq: 1200, sweepTo: 300, gain: 0.7 });
          break;
        }
        this.noise(t, 0.55 * big, { type: 'lowpass', freq: 3500, sweepTo: 250, gain: 0.8, rev: 0.3 });
        this.tone(t, 70, 0.35, { gain: 0.6 * big, to: 40 });
        for (let i = 0; i < 14; i++) this.noise(t + r() * 0.3, 0.015, { type: 'highpass', freq: 3000 + r() * 3000, gain: 0.35 });
        if (o.mat !== 'rock') for (let i = 0; i < 8; i++) this.tone(t + 0.08 + r() * 0.6, 2200 + r() * 3200, 0.18, { gain: 0.05, rev: 0.6 });
        else this.noise(t + 0.05, 0.3, { freq: 600, q: 1, gain: 0.4 });
        break;
      }
      case 'pickup': {
        const now = performance.now();
        this.pickupStep = now - this.lastPickup < 300 ? Math.min(this.pickupStep + 1, 7) : 0;
        this.lastPickup = now;
        const scale = [0, 2, 4, 7, 9, 12, 14, 16];
        const f = 880 * Math.pow(2, (scale[this.pickupStep] + (o.tier || 0) * 2) / 12);
        this.tone(t, f, 0.22, { gain: 0.1, rev: 0.4 });
        this.tone(t, f * 2, 0.12, { gain: 0.03 });
        break;
      }
      case 'discover': {
        const notes = [523, 659, 784, 1046, 1318, 1568];
        notes.forEach((f, i) => { this.tone(t + i * 0.09, f, 1.6, { type: 'triangle', gain: 0.09, rev: 0.9 }); });
        this.noise(t, 1.5, { type: 'highpass', freq: 6000, gain: 0.06, attack: 0.4, rev: 0.8 });
        break;
      }
      case 'coins': {
        for (let i = 0; i < 4; i++) this.tone(t + i * 0.06, 2000 + i * 350 + r() * 100, 0.18, { type: 'triangle', gain: 0.07, rev: 0.3 });
        break;
      }
      case 'build': {
        for (let i = 0; i < 5; i++) { this.tone(t + i * 0.16, 700 + r() * 200, 0.12, { type: 'square', gain: 0.03 }); this.noise(t + i * 0.16, 0.08, { freq: 1500, gain: 0.3 }); }
        this.tone(t + 0.9, 392, 0.8, { type: 'triangle', gain: 0.1, rev: 0.6 });
        this.tone(t + 1.0, 587, 0.9, { type: 'triangle', gain: 0.1, rev: 0.6 });
        break;
      }
      case 'ui': this.tone(t, 1300, 0.04, { gain: 0.05 }); break;
      case 'open': this.noise(t, 0.18, { freq: 900, sweepTo: 2600, q: 0.7, gain: 0.12 }); break;
      case 'error': this.tone(t, 160, 0.18, { type: 'square', gain: 0.05 }); this.tone(t + 0.1, 120, 0.2, { type: 'square', gain: 0.05 }); break;
      case 'step': this.noise(t, 0.09, { type: 'lowpass', freq: 900 + r() * 700, gain: 0.16 }); break;
      case 'whoosh': this.noise(t, 0.2, { freq: 600, sweepTo: 1800, q: 0.8, gain: 0.12 }); break;
      case 'clang':
        [520, 1340, 2210].forEach((f) => this.tone(t, f * (1 + r() * 0.03), 0.5, { type: 'triangle', gain: 0.07, rev: 0.4 }));
        this.noise(t, 0.05, { freq: 3000, gain: 0.3 });
        break;
      case 'deposit':
        this.noise(t, 0.3, { type: 'lowpass', freq: 600, gain: 0.3 });
        this.tone(t + 0.1, 660, 0.3, { type: 'triangle', gain: 0.08, rev: 0.4 });
        break;
      default: break;
    }
  }

  // ---------- loops
  startWind() {
    const c = this.ctx;
    for (let i = 0; i < 2; i++) {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = i ? 420 : 900; f.Q.value = 0.6;
      const g = c.createGain(); g.gain.value = i ? 0.25 : 0.12;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.07 + i * 0.05;
      const lg = c.createGain(); lg.gain.value = i ? 160 : 380;
      lfo.connect(lg).connect(f.frequency);
      const lfo2 = c.createOscillator(); lfo2.frequency.value = 0.11 + i * 0.03;
      const lg2 = c.createGain(); lg2.gain.value = 0.08;
      lfo2.connect(lg2).connect(g.gain);
      src.connect(f).connect(g).connect(this.amb);
      src.start(); lfo.start(); lfo2.start();
    }
    const creak = () => {
      if (!this.ctx) return;
      const t = c.currentTime;
      const src = c.createBufferSource(); src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 18;
      f.frequency.setValueAtTime(240 + Math.random() * 200, t);
      f.frequency.exponentialRampToValueAtTime(80 + Math.random() * 40, t + 2.2);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      const s = c.createGain(); s.gain.value = 0.6;
      src.connect(f).connect(g).connect(this.amb); g.connect(s).connect(this.ambRev);
      src.start(t, 0, 2.5);
      setTimeout(creak, 14000 + Math.random() * 26000);
    };
    setTimeout(creak, 9000);
  }

  startMachines() {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 52;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1400; nf.Q.value = 2;
    const ng = c.createGain(); ng.gain.value = 0.05;
    const rhythm = c.createOscillator(); rhythm.frequency.value = 2.2;
    const rg = c.createGain(); rg.gain.value = 0.04;
    rhythm.connect(rg).connect(ng.gain);
    this.machineGain = c.createGain(); this.machineGain.gain.value = 0;
    o.connect(f).connect(this.machineGain);
    src.connect(nf).connect(ng).connect(this.machineGain);
    this.machineGain.connect(this.amb);
    o.start(); src.start(); rhythm.start();
    // drill / pneumatic loop
    const d = c.createOscillator(); d.type = 'sawtooth'; d.frequency.value = 95;
    const df = c.createBiquadFilter(); df.type = 'bandpass'; df.frequency.value = 800; df.Q.value = 1.2;
    this.drillGain = c.createGain(); this.drillGain.gain.value = 0;
    d.connect(df).connect(this.drillGain).connect(this.sfx);
    this.drillOsc = d;
    d.start();
  }

  setMachineLevel(v) { if (this.machineGain) this.machineGain.gain.setTargetAtTime(v * 0.35, this.ctx.currentTime, 0.3); }
  setDrill(on, kind) {
    if (!this.drillGain) return;
    const t = this.ctx.currentTime;
    this.drillGain.gain.setTargetAtTime(on ? (kind === 'drill' ? 0.09 : 0.06) : 0, t, 0.05);
    this.drillOsc.frequency.setTargetAtTime(kind === 'drill' ? 140 : 38, t, 0.05);
  }

  setEngine(on, ratio = 0) {
    if (!this.drillGain) return;
    const t = this.ctx.currentTime;
    this.drillGain.gain.setTargetAtTime(on ? 0.035 + ratio * 0.05 : 0, t, 0.08);
    if (on) this.drillOsc.frequency.setTargetAtTime(42 + ratio * 85, t, 0.1);
  }

  startMusic() {
    const c = this.ctx;
    const chords = [
      [146.8, 220, 261.6, 329.6], [130.8, 196, 246.9, 329.6], [110, 164.8, 220, 293.7], [116.5, 174.6, 233.1, 349.2],
    ];
    const scale = [587.3, 659.3, 784, 880, 987.8, 1174.7];
    let i = 0;
    const pad = () => {
      if (!this.ctx) return;
      const t = c.currentTime;
      const ch = chords[i++ % chords.length];
      for (const f of ch) {
        for (const det of [-4, 4]) {
          const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
          const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
          const g = c.createGain();
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 3); g.gain.exponentialRampToValueAtTime(0.0001, t + 11);
          o.connect(lp).connect(g).connect(this.music);
          const s = c.createGain(); s.gain.value = 0.8; g.connect(s).connect(this.musicRev);
          o.start(t); o.stop(t + 11.5);
        }
      }
      // sparse glassy plucks
      for (let k = 0; k < 3; k++) {
        if (Math.random() < 0.6) {
          const f = scale[Math.floor(Math.random() * scale.length)];
          const tt = t + 1 + Math.random() * 7;
          const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
          const g = c.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.06, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + 2.5);
          o.connect(g).connect(this.music);
          const s = c.createGain(); s.gain.value = 1.2; g.connect(s).connect(this.musicRev);
          o.start(tt); o.stop(tt + 2.6);
        }
      }
      setTimeout(pad, 9000);
    };
    pad();
  }
}
