// Procedural audio, all synthesized with WebAudio (no files): a music track per place (home, kitchen,
// road, house, night, festival), street ambience, and a sound for each thing you touch — every ingredient
// has its own (crunchy cucumber, slippery salmon, popping roe…), customers babble in their own voice,
// furniture thunks into place, paper panels slide.
const SPECIES_VOICE = { cat: 1.25, rabbit: 1.45, panda: 0.9, dog: 1.0, deer: 1.2, bird: 1.7, penguin: 1.15, bear: 0.75, fox: 1.3, pig: 0.95, monkey: 1.35, big: 0.65, bigcat: 0.85 };
// how each ingredient sounds landing on the board: noise colour, a little tone, extras
const ING = {
  salmon:   { f: 900, q: 0.9, g: 0.14, d: 0.12, tone: [260, 190], wet: true },
  tuna:     { f: 700, q: 0.9, g: 0.15, d: 0.13, tone: [220, 160], wet: true },
  eel:      { f: 650, q: 0.7, g: 0.12, d: 0.16, tone: [200, 150], wet: true, glaze: true },
  octopus:  { f: 800, q: 1.2, g: 0.1, d: 0.1, tone: [330, 520], boing: true },
  scallop:  { f: 1100, q: 1, g: 0.08, d: 0.1, tone: [420, 300] },
  cucumber: { f: 4200, q: 2.4, g: 0.16, d: 0.05, crunch: 3 },
  avocado:  { f: 600, q: 0.6, g: 0.1, d: 0.15, tone: [300, 240], squish: true },
  mango:    { f: 700, q: 0.7, g: 0.11, d: 0.14, tone: [360, 280], squish: true },
  tamago:   { f: 1400, q: 1.2, g: 0.07, d: 0.08, tone: [520, 620], bounce: true },
  tofu:     { f: 1000, q: 0.8, g: 0.08, d: 0.1, tone: [380, 450], bounce: true },
  shrimp:   { f: 3000, q: 3, g: 0.12, d: 0.04, snap: true, tone: [700, 500] },
  crab:     { f: 2200, q: 1.5, g: 0.1, d: 0.06, tone: [460, 380] },
  cheese:   { f: 500, q: 0.5, g: 0.09, d: 0.12, tone: [280, 260], squish: true },
  ikura:    { f: 5200, q: 6, g: 0.06, d: 0.02, pops: 6 },
};
// music: chords (semitones from root), scale for the melody, tempo, sound
const TRACKS = {
  home:     { root: 146.83, beat: 0.75, prog: [[0, 4, 7, 11, 14], [-3, 0, 4, 7, 11], [2, 5, 9, 12, 16], [-5, 0, 2, 5, 9]], scale: [0, 2, 4, 7, 9, 12, 14, 16, 19], pad: 'triangle', cut: 1300, drums: 'lofi', mel: 0.5 },
  service:  { root: 164.81, beat: 0.5, prog: [[0, 4, 7, 12], [5, 9, 12, 16], [-3, 0, 4, 9], [7, 11, 14, 17]], scale: [0, 2, 4, 7, 9, 12, 14, 16], pad: 'triangle', cut: 1800, drums: 'shuffle', mel: 0.75, bassWalk: true },
  drive:    { root: 196, beat: 0.42, prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [5, 9, 12]], scale: [0, 2, 4, 7, 9, 12], pad: 'sawtooth', cut: 1200, drums: 'road', mel: 0.6, bassWalk: true },
  house:    { root: 130.81, beat: 0.9, prog: [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]], scale: [0, 2, 4, 7, 9, 12, 14], pad: 'sine', cut: 1000, drums: 'soft', mel: 0.4, music: 'box' },
  night:    { root: 138.59, beat: 0.8, prog: [[0, 3, 7, 10, 14], [5, 8, 12, 15], [-2, 2, 5, 9], [3, 7, 10, 14]], scale: [0, 3, 5, 7, 10, 12, 15], pad: 'triangle', cut: 800, drums: 'lofi', mel: 0.45 },
  festival: { root: 174.61, beat: 0.45, prog: [[0, 5, 7], [0, 5, 10], [-2, 3, 7], [0, 5, 7]], scale: [0, 2, 5, 7, 9, 12, 14, 17], pad: 'square', cut: 900, drums: 'taiko', mel: 0.8 },
};

export class Audio {
  constructor() { this.ctx = null; this.vol = { sound: 0.8, music: 0.5 }; this.mood = 'day'; this.engine = null; this.track = 'home'; }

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
  // which music plays: it changes at the next bar, with a short dip so it doesn't jump
  setTrack(id) {
    if (!TRACKS[id] || id === this.track) return;
    this.track = id;
    if (this.ctx) { const t = this.ctx.currentTime; this.mus.gain.setTargetAtTime(this.vol.music * 0.15, t, 0.15); this.mus.gain.setTargetAtTime(this.vol.music * 0.6, t + 0.6, 0.4); }
  }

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
  tone(t, f, dur, { type = 'sine', gain = 0.2, to = null, attack = 0.005, rev = 0, out = this.sfx, filter = 0, vib = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 6; lg.gain.value = f * vib; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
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
  // music box: a pure tone with a glassy overtone
  chime(t, f, gain = 0.05, out = this.mus) {
    this.tone(t, f, 1.4, { type: 'sine', gain, rev: 0.6, out });
    this.tone(t, f * 3.01, 0.5, { type: 'sine', gain: gain * 0.25, out });
  }
  taiko(t, gain = 0.25, out = this.sfx) { this.tone(t, 110, 0.5, { to: 55, gain, type: 'sine', out }); this.burst(t, 0.12, { freq: 300, q: 0.7, gain: gain * 0.5, out }); }
  ingredient(id, t) {
    const s = ING[id]; if (!s) { this.play('plop'); return; }
    const r = Math.random(), j = 0.92 + r * 0.16;
    if (s.pops) { for (let i = 0; i < s.pops; i++) { const tt = t + i * 0.025 + Math.random() * 0.012; this.tone(tt, 1800 + Math.random() * 1600, 0.03, { to: 900, gain: 0.03 }); this.burst(tt, s.d, { freq: s.f, q: s.q, gain: s.g }); } return; }
    if (s.crunch) { for (let i = 0; i < s.crunch; i++) this.burst(t + i * 0.03, s.d, { freq: s.f * (0.8 + Math.random() * 0.4), q: s.q, gain: s.g }); this.tone(t, 160, 0.06, { gain: 0.06, type: 'triangle' }); return; }
    this.burst(t, s.d, { freq: s.f * j, q: s.q, gain: s.g, to: s.wet ? s.f * 0.5 : null });
    if (s.tone) this.tone(t, s.tone[0] * j, s.d + 0.06, { to: s.tone[1] * j, gain: 0.09, type: s.bounce ? 'sine' : 'triangle' });
    if (s.wet) this.burst(t + 0.03, 0.08, { freq: 2600, q: 2, gain: 0.04 });
    if (s.glaze) this.tone(t + 0.05, 1500, 0.2, { gain: 0.015, rev: 0.4 });
    if (s.boing) this.tone(t + 0.04, 260, 0.22, { to: 340, gain: 0.06, vib: 0.08 });
    if (s.squish) this.burst(t + 0.02, 0.12, { freq: 400, q: 0.5, gain: 0.07, to: 250 });
    if (s.bounce) this.tone(t + 0.1, s.tone[1] * 1.3, 0.08, { gain: 0.04 });
    if (s.snap) this.burst(t + 0.015, 0.03, { freq: 5000, q: 4, gain: 0.08 });
  }
  // a customer or neighbour "talking": a few soft syllables at their species' pitch
  voice(sp, n = 3, mood = 'talk', at = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t0 = this.ctx.currentTime + 0.01 + at, p = SPECIES_VOICE[sp] || (0.75 + ([...String(sp)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 60) / 100);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (0.085 + Math.random() * 0.04), b = (260 + Math.random() * 120) * p * (mood === 'happy' ? 1.15 : mood === 'sad' ? 0.85 : 1);
      const end = mood === 'happy' ? b * 1.25 : mood === 'sad' ? b * 0.8 : b * (Math.random() < 0.5 ? 1.12 : 0.92);
      this.tone(t, b, 0.07, { to: end, gain: 0.05, type: 'triangle', filter: 2400, attack: 0.01 });
      this.tone(t, b * 2, 0.05, { to: end * 2, gain: 0.012, type: 'sine' });
    }
  }

  play(name, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.005, r = Math.random;
    if (name.startsWith('ing:')) { this.ingredient(name.slice(4), t); return; }
    switch (name) {
      // interface: a soft wooden click, paper sliding for panels
      case 'tap': this.tone(t, 1250 + r() * 120, 0.035, { gain: 0.045, type: 'triangle' }); this.burst(t, 0.02, { freq: 3500, q: 2, gain: 0.03 }); break;
      case 'open': this.burst(t, 0.22, { freq: 1800, q: 0.6, gain: 0.07, to: 3600 }); this.tone(t + 0.12, 880, 0.12, { gain: 0.025 }); break;
      case 'close': this.burst(t, 0.16, { freq: 3200, q: 0.6, gain: 0.06, to: 1400 }); break;
      case 'tab': this.tone(t, 900, 0.04, { gain: 0.04, type: 'triangle' }); this.tone(t + 0.04, 1200, 0.05, { gain: 0.03, type: 'triangle' }); break;
      case 'plop': { const f = 380 + r() * 140; this.tone(t, f, 0.12, { to: f * 1.8, gain: 0.14 }); this.burst(t, 0.05, { freq: 1800, gain: 0.05 }); break; }
      case 'rice': this.burst(t, 0.14, { freq: 900, q: 0.7, gain: 0.12 }); for (let i = 0; i < 4; i++) this.burst(t + 0.02 + i * 0.02, 0.02, { freq: 2500 + r() * 1500, q: 3, gain: 0.025 }); this.tone(t, 220, 0.1, { to: 160, gain: 0.08 }); break;
      case 'nori': this.burst(t, 0.18, { freq: 4200, q: 0.5, gain: 0.07, type: 'highpass' }); this.burst(t + 0.05, 0.08, { freq: 2600, q: 1, gain: 0.03 }); break;
      case 'roll': for (let i = 0; i < 7; i++) this.burst(t + i * 0.045, 0.04, { freq: 1500 + i * 120, q: 3, gain: 0.12 }); this.tone(t, 150, 0.3, { to: 120, gain: 0.08, type: 'triangle' }); break;
      case 'chop': this.burst(t, 0.06, { freq: 3200, q: 1.4, gain: 0.32 }); this.tone(t, 95, 0.09, { gain: 0.3, type: 'triangle' }); break;
      case 'form': this.tone(t, 300, 0.08, { to: 180, gain: 0.12 }); this.tone(t + 0.09, 340, 0.08, { to: 200, gain: 0.1 }); break;
      case 'pour': this.burst(t, 0.6, { freq: 1200, q: 0.4, gain: 0.08, to: 600 }); for (let i = 0; i < 5; i++) this.tone(t + 0.08 + i * 0.09, 500 + i * 90, 0.08, { gain: 0.015 }); this.tone(t + 0.5, 880, 0.3, { gain: 0.04, rev: 0.4 }); break;
      case 'ready': this.tone(t, 1320, 0.5, { gain: 0.08, rev: 0.6 }); this.tone(t + 0.07, 1760, 0.6, { gain: 0.06, rev: 0.6 }); break;
      case 'serve': this.tone(t, 2093, 0.9, { gain: 0.08, rev: 0.8 }); this.tone(t, 2637, 0.7, { gain: 0.04, rev: 0.8 }); this.burst(t, 0.04, { freq: 5000, gain: 0.08 }); break;
      case 'cash': [1568, 2093].forEach((f, i) => this.tone(t + i * 0.07, f, 0.35, { type: 'square', gain: 0.035, filter: 5000 })); this.burst(t + 0.1, 0.15, { freq: 6000, gain: 0.05, type: 'highpass' }); this.tone(t + 0.16, 3136, 0.4, { gain: 0.02, rev: 0.5 }); break;
      case 'happy': { const b = 600 + r() * 300; this.tone(t, b, 0.12, { to: b * 1.5, gain: 0.08 }); this.tone(t + 0.12, b * 1.25, 0.16, { to: b * 1.9, gain: 0.07 }); break; }
      case 'angry': this.tone(t, 220, 0.35, { to: 140, gain: 0.12, type: 'sawtooth', filter: 900 }); break;
      case 'arrive': this.tone(t, 523, 0.2, { gain: 0.05, rev: 0.3 }); this.tone(t + 0.1, 784, 0.3, { gain: 0.05, rev: 0.3 }); break;
      case 'trash': this.burst(t, 0.25, { freq: 400, q: 0.6, gain: 0.18, to: 200 }); this.tone(t + 0.12, 130, 0.12, { to: 80, gain: 0.08, type: 'triangle' }); break;
      case 'error': this.tone(t, 200, 0.16, { type: 'square', gain: 0.05, filter: 1200 }); this.tone(t + 0.12, 160, 0.2, { type: 'square', gain: 0.05, filter: 1200 }); break;
      case 'honk': this.tone(t, 392, 0.32, { type: 'square', gain: 0.07, filter: 1400 }); this.tone(t, 494, 0.32, { type: 'square', gain: 0.06, filter: 1400 }); break;
      case 'coin': this.tone(t, 1319, 0.08, { type: 'square', gain: 0.04, filter: 4000 }); this.tone(t + 0.07, 1976, 0.25, { type: 'square', gain: 0.04, filter: 4000 }); break;
      case 'bump': this.tone(t, 90, 0.25, { to: 50, gain: 0.3, type: 'triangle' }); this.burst(t, 0.2, { freq: 300, gain: 0.2 }); break;
      case 'boost': this.burst(t, 0.5, { freq: 600, q: 0.8, gain: 0.12, to: 3000 }); this.tone(t, 300, 0.45, { to: 900, gain: 0.06, type: 'sawtooth', filter: 2000 }); break;
      case 'buy': this.tone(t, 784, 0.12, { gain: 0.08 }); this.tone(t + 0.08, 1175, 0.3, { gain: 0.08, rev: 0.4 }); break;
      case 'combo': { const n = Math.min(o.n || 1, 8); this.tone(t, 523 * Math.pow(2, n / 12), 0.25, { type: 'triangle', gain: 0.08, rev: 0.4 }); break; }
      case 'goal': [784, 988, 1175, 1568].forEach((f, i) => this.tone(t + i * 0.08, f, 0.6, { type: 'triangle', gain: 0.08, rev: 0.7 })); break;
      case 'learn': [659, 880, 1109, 1319].forEach((f, i) => this.chime(t + i * 0.09, f, 0.05, this.sfx)); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(t + i * 0.11, f, 1.4, { type: 'triangle', gain: 0.1, rev: 0.9 })); break;
      case 'fanfare': { [392, 392, 523, 659, 784, 1047].forEach((f, i) => { const tt = t + [0, 0.12, 0.24, 0.36, 0.48, 0.66][i]; this.tone(tt, f, i === 5 ? 1.2 : 0.18, { type: 'square', gain: 0.05, filter: 3000, rev: 0.4 }); this.tone(tt, f / 2, i === 5 ? 1.2 : 0.18, { type: 'triangle', gain: 0.05 }); }); this.taiko(t, 0.2); this.taiko(t + 0.66, 0.25); break; }
      case 'dance': [0, 4, 7, 12, 7, 4, 9, 12].forEach((n, i) => { this.pluck(t + i * 0.13, 587 * Math.pow(2, n / 12), 0.07, this.sfx); if (i % 2 === 0) this.tone(t + i * 0.13, 70, 0.12, { to: 45, gain: 0.15 }); }); break;
      case 'gong': this.tone(t, 98, 3, { gain: 0.25, rev: 1 }); this.tone(t, 147.5, 2.5, { gain: 0.1, rev: 1 }); this.tone(t, 233, 2, { gain: 0.05, rev: 1 }); break;
      // the duel
      case 'turbo': this.taiko(t, 0.3); this.taiko(t + 0.14, 0.22); this.burst(t, 0.6, { freq: 500, q: 0.7, gain: 0.12, to: 4000 }); [523, 784, 1047].forEach((f, i) => this.tone(t + 0.2 + i * 0.06, f, 0.4, { type: 'sawtooth', gain: 0.03, filter: 2500 })); break;
      case 'turboReady': [1047, 1319, 1568].forEach((f, i) => this.chime(t + i * 0.07, f, 0.04, this.sfx)); break;
      case 'gold': for (let i = 0; i < 8; i++) this.tone(t + i * 0.05, 1568 * Math.pow(2, (i % 4) * 4 / 12), 0.3, { gain: 0.025, rev: 0.7 }); break;
      case 'peek': this.burst(t, 0.12, { freq: 2600, q: 0.8, gain: 0.06, to: 4200 }); this.tone(t + 0.05, 660, 0.12, { gain: 0.025, to: 520 }); break;
      // the houses
      case 'pickup': this.tone(t, 420, 0.1, { to: 700, gain: 0.07, type: 'triangle' }); this.burst(t, 0.05, { freq: 1500, q: 1, gain: 0.04 }); break;
      case 'place': this.tone(t, 160, 0.14, { to: 90, gain: 0.18, type: 'triangle' }); this.burst(t, 0.08, { freq: 700, q: 0.8, gain: 0.12 }); this.tone(t + 0.05, 900, 0.12, { gain: 0.025, rev: 0.3 }); break;
      case 'rotate': this.burst(t, 0.16, { freq: 1200, q: 1.5, gain: 0.07, to: 2400 }); this.tone(t, 500, 0.12, { to: 650, gain: 0.04, type: 'triangle' }); break;
      case 'store': this.burst(t, 0.25, { freq: 2400, q: 0.8, gain: 0.08, to: 500 }); this.tone(t + 0.1, 600, 0.15, { to: 300, gain: 0.05 }); break;
      case 'slide': this.burst(t, 0.035, { freq: 1600 + r() * 400, q: 3, gain: 0.035 }); break;
      case 'door': this.burst(t, 0.3, { freq: 500, q: 1.2, gain: 0.06, to: 300 }); this.tone(t + 0.22, 180, 0.12, { to: 110, gain: 0.12, type: 'triangle' }); this.chime(t + 0.05, 1568, 0.02, this.sfx); break;
      case 'step': this.burst(t, 0.045, { freq: o.soft ? 500 : 900 + r() * 300, q: 1.2, gain: o.soft ? 0.035 : 0.025 }); break;
      case 'wall': this.burst(t, 0.4, { freq: 3000, q: 0.5, gain: 0.05, to: 1200 }); this.tone(t + 0.3, 1047, 0.4, { gain: 0.03, rev: 0.5 }); break;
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
      if (this.track === 'house') { if (Math.random() < 0.4) this.chime(t, 2093 + Math.random() * 600, 0.006, this.amb); } // a wind chime by the window
      else if (this.mood === 'night') { for (let i = 0; i < 6; i++) this.tone(t + i * 0.06, 4200, 0.04, { gain: 0.012, out: this.amb }); }
      else { const b = 2400 + Math.random() * 1600; for (let i = 0; i < 3; i++) this.tone(t + i * 0.11, b + i * 200, 0.08, { to: b * 1.3, gain: 0.015, out: this.amb }); }
      setTimeout(chirp, 2500 + Math.random() * 5000);
    };
    setTimeout(chirp, 3000);
  }

  // The music: one bar at a time, read from the current track, so switching place changes the song.
  startMusic() {
    const c = this.ctx;
    let bar = 0;
    const loop = () => {
      if (!this.ctx) return;
      const T = TRACKS[this.track] || TRACKS.home, beat = T.beat, root = T.root;
      const t = c.currentTime + 0.05, ch = T.prog[bar % T.prog.length];
      // pad chord
      for (const n of ch) {
        const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
        o.type = T.pad; o.frequency.value = root * Math.pow(2, n / 12); o.detune.value = (Math.random() - 0.5) * 12;
        f.type = 'lowpass'; f.frequency.value = (this.mood === 'night' ? 0.65 : 1) * T.cut;
        const lv = T.pad === 'sawtooth' || T.pad === 'square' ? 0.008 : 0.022;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(lv, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 4.2);
        o.connect(f).connect(g).connect(this.mus);
        const s = c.createGain(); s.gain.value = 0.5; g.connect(s).connect(this.revIn);
        o.start(t); o.stop(t + beat * 4.4);
      }
      // bass
      const bass = root / 2 * Math.pow(2, ch[0] / 12);
      if (T.bassWalk) for (let k = 0; k < 4; k++) this.tone(t + k * beat, bass * Math.pow(2, [0, 7, 12, 7][k] / 12), beat * 0.8, { type: 'sine', gain: 0.08, out: this.mus, attack: 0.01 });
      else { this.tone(t, bass, beat * 1.8, { type: 'sine', gain: 0.09, out: this.mus, attack: 0.02 }); this.tone(t + beat * 2.5, bass, beat * 1.2, { type: 'sine', gain: 0.07, out: this.mus, attack: 0.02 }); }
      // drums
      for (let k = 0; k < 4; k++) {
        const bt = t + k * beat;
        if (T.drums === 'taiko') { if (k !== 3) this.taiko(bt, k === 0 ? 0.14 : 0.08, this.mus); this.burst(bt + beat * 0.5, 0.05, { freq: 5000, type: 'highpass', gain: 0.02, out: this.mus }); continue; }
        if (T.drums === 'soft') { if (k === 0) this.tone(bt, 70, 0.2, { to: 45, gain: 0.06, out: this.mus }); continue; }
        if (k % 2 === 0) this.tone(bt, 70, 0.18, { to: 45, gain: T.drums === 'road' ? 0.14 : 0.12, out: this.mus });
        else this.burst(bt, 0.12, { freq: 2500, q: 0.6, gain: 0.04, out: this.mus });
        const sw = T.drums === 'shuffle' ? 0.66 : 0.62;
        this.burst(bt + beat * sw, 0.04, { freq: 7000, type: 'highpass', gain: 0.018, out: this.mus });
        if (T.drums === 'road' || T.drums === 'shuffle') this.burst(bt, 0.03, { freq: 8000, type: 'highpass', gain: 0.012, out: this.mus });
      }
      // melody
      if (Math.random() < T.mel || bar % 2 === 1) {
        let p = 2 + Math.floor(Math.random() * 3);
        const steps = T.music === 'box' ? 6 : 5, sub = T.music === 'box' ? beat * 0.66 : beat * 0.75;
        for (let k = 0; k < steps; k++) if (Math.random() < 0.72) {
          p = Math.max(0, Math.min(T.scale.length - 1, p + Math.floor(Math.random() * 3) - 1));
          const f = root * 2 * Math.pow(2, T.scale[p] / 12), at = t + k * sub + (k % 2) * (T.drums === 'shuffle' ? 0.08 : 0.12) * (beat / 0.75);
          if (T.music === 'box') this.chime(at, f * 2, 0.035); else this.pluck(at, f, 0.045);
        }
      }
      bar++;
      setTimeout(loop, beat * 4 * 1000);
    };
    loop();
  }
}
