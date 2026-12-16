// Tiny synthesized sound effects (WebAudio, no files).
export class Sfx {
  constructor() { this.ctx = null; }
  resume() {
    if (!this.ctx) { try { this.ctx = new AudioContext(); this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination); } catch { return; } }
    this.ctx.resume?.();
  }
  noise(dur, { freq = 1000, q = 1, type = 'lowpass', gain = 0.6, decay = dur, delay = 0 } = {}) {
    const c = this.ctx; if (!c) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); const t = c.currentTime + delay;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t + dur);
  }
  tone(f0, f1, dur, { type = 'sine', gain = 0.5, delay = 0 } = {}) {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(); o.type = type; const g = c.createGain(); const t = c.currentTime + delay;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur);
  }
  punch() { this.noise(0.12, { freq: 900, gain: 0.7, decay: 0.1 }); this.tone(160, 60, 0.12, { gain: 0.6 }); }
  heavy() { this.noise(0.2, { freq: 600, gain: 0.9, decay: 0.18 }); this.tone(110, 40, 0.22, { gain: 0.8, type: 'triangle' }); }
  block() { this.noise(0.08, { freq: 2500, type: 'bandpass', q: 4, gain: 0.5 }); this.tone(700, 400, 0.08, { gain: 0.2, type: 'square' }); }
  whoosh() { this.noise(0.18, { freq: 1500, type: 'bandpass', q: 0.8, gain: 0.25 }); }
  thud() { this.noise(0.15, { freq: 400, gain: 0.6 }); this.tone(90, 50, 0.15, { gain: 0.4 }); }
  crack() { for (let i = 0; i < 4; i++) this.noise(0.08, { freq: 1800 - i * 300, type: 'bandpass', q: 2, gain: 0.6, delay: i * 0.03 }); this.tone(120, 50, 0.25, { gain: 0.5, type: 'triangle' }); }
  glass() { for (let i = 0; i < 9; i++) this.tone(2500 + Math.random() * 3500, 1800, 0.25 + Math.random() * 0.3, { gain: 0.12, delay: Math.random() * 0.15 }); this.noise(0.4, { freq: 5000, type: 'highpass', gain: 0.5 }); }
  whistle() { for (let i = 0; i < 3; i++) this.tone(2900, 2700, 0.18, { type: 'square', gain: 0.12, delay: i * 0.25 }); }
  // Westminster school chime (16 notes), bell timbre from inharmonic partials
  bell() {
    const E = 659, C = 523, D = 587, G = 392;
    [E, C, D, G, G, D, E, C, E, D, C, G, G, D, E, C].forEach((f, i) => this.chime(f, i * 0.62 + (i % 4 === 3 ? 0.25 : 0) + Math.floor(i / 4) * 0.35));
  }
  chime(f, delay) {
    for (const [r, g, d] of [[1, 0.22, 2.4], [2.0, 0.08, 1.4], [2.76, 0.05, 0.9], [5.4, 0.025, 0.5], [0.5, 0.06, 2.8]]) this.tone(f * r, f * r * 0.998, d, { gain: g, delay });
  }
  shuttle(smash, vol = 1) { this.noise(0.05, { freq: smash ? 2600 : 1900, type: 'bandpass', q: 1.5, gain: 0.8 * vol }); this.tone(smash ? 620 : 480, 240, 0.07, { type: 'triangle', gain: 0.35 * vol }); if (smash) this.noise(0.14, { freq: 1200, type: 'bandpass', q: 0.8, gain: 0.4 * vol }); }
  swap() { this.noise(0.05, { freq: 1600, type: 'bandpass', q: 2, gain: 0.2 }); }
  horn(kind) { if (kind === 'scooter') { this.tone(430, 425, 0.3, { type: 'square', gain: 0.12 }); this.tone(540, 535, 0.3, { type: 'square', gain: 0.1 }); } else for (const d of [0, 0.12]) this.tone(2300, 2250, 0.3, { gain: 0.2, delay: d }); }
  step(outdoor) { this.noise(0.05, { freq: outdoor ? 900 : 1400, type: 'bandpass', q: 1.2, gain: 0.07 }); }
  // scooter engine / bike freewheel: one looping voice, retuned every frame
  engine(kind, speed) {
    const c = this.ctx; if (!c) return;
    if (!this.eng) {
      const o = c.createOscillator(); o.type = 'sawtooth';
      const o2 = c.createOscillator(); o2.type = 'square';
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
      const g = c.createGain(); g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g).connect(this.master); o.start(); o2.start();
      this.eng = { o, o2, f, g };
    }
    const e = this.eng, t = c.currentTime;
    if (kind === 'scooter') {
      const base = 38 + speed * 9;
      e.o.frequency.setTargetAtTime(base, t, 0.08); e.o2.frequency.setTargetAtTime(base * 0.5, t, 0.08);
      e.f.frequency.setTargetAtTime(380 + speed * 70, t, 0.1);
      e.g.gain.setTargetAtTime(0.07 + speed * 0.006, t, 0.1);
    } else if (kind === 'bike' && speed > 0.5) {
      e.o.frequency.setTargetAtTime(900 + speed * 60, t, 0.1); e.o2.frequency.setTargetAtTime(1300, t, 0.1);
      e.f.frequency.setTargetAtTime(2400, t, 0.1);
      e.g.gain.setTargetAtTime(0.006, t, 0.1);       // faint freewheel tick
    } else e.g.gain.setTargetAtTime(0, t, 0.15);
  }
  // looping ambience: cicadas outdoors, murmur in class
  ambience() {
    const c = this.ctx; if (!c || this.amb) return;
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const mk = (type, freq, q) => {
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master); src.start();
      return g;
    };
    const cic = mk('bandpass', 5200, 6);
    // cicada pulsing
    const lfo = c.createOscillator(); lfo.frequency.value = 23; const lg = c.createGain(); lg.gain.value = 0.5;
    const cg = c.createGain(); cg.gain.value = 0.5; lfo.connect(lg).connect(cg.gain); lfo.start();
    cic.disconnect(); cic.connect(cg).connect(this.master);
    this.amb = { cic, murmur: mk('bandpass', 420, 0.7) };
  }
  setAmbience(outdoor, chatter) {
    if (!this.amb) return; const t = this.ctx.currentTime;
    this.amb.cic.gain.setTargetAtTime(outdoor ? 0.05 : 0.012, t, 0.8);
    this.amb.murmur.gain.setTargetAtTime(chatter ? 0.05 : 0.008, t, 0.8);
  }
  can() { this.tone(1800, 900, 0.03, { type: 'square', gain: 0.08 }); this.noise(0.35, { freq: 4500, type: 'highpass', gain: 0.35, decay: 0.3, delay: 0.03 }); }
  shutter() { this.noise(0.04, { freq: 3000, type: 'bandpass', q: 2, gain: 0.4 }); this.noise(0.05, { freq: 2200, type: 'bandpass', q: 2, gain: 0.35, delay: 0.07 }); }
  done() { [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.18, { type: 'triangle', gain: 0.25, delay: i * 0.09 })); }
  ko() { this.tone(400, 90, 0.5, { type: 'sawtooth', gain: 0.25 }); }
}
