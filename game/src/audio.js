// All sound. Everything has a built-in synthesized version (WebAudio), and any of it can be replaced by a recording:
// drop files into assets/audio/{bgm,sfx,voice} and restart serve.py (it rewrites assets/audio/manifest.json).
// Naming rules are in assets/audio/README.md.
import { settings, onSettings } from './settings.js';
import { TRACKS, Sequencer } from './music.js';

const DIR = 'assets/audio/';
// recordings are matched to subtitles by text; punctuation is ignored because Windows forbids ? in file names
export const plain = (t) => t.replace(/[\s\p{P}\p{S}]/gu, '');
const SFX = ['punch', 'heavy', 'block', 'whoosh', 'thud', 'crack', 'glass', 'whistle', 'bell', 'shuttle', 'swap', 'horn', 'step', 'can', 'shutter', 'done', 'ko', 'cash', 'pay', 'deny', 'jump', 'land', 'eat', 'skid', 'uiMove', 'uiOk', 'uiBack', 'gather', 'roar', 'boom'];

export class Sfx {
  constructor() {
    this.ctx = null; this.files = { bgm: {}, sfx: {}, voice: {} }; this.buf = new Map();
    this.ready = fetch(DIR + 'manifest.json').then((r) => (r.ok ? r.json() : {})).then((m) => { for (const k of ['bgm', 'sfx', 'voice']) if (m[k]) this.files[k] = m[k]; }).catch(() => {});
    // a recorded file with the effect's name wins over the synthesized one
    for (const n of SFX) {
      const synth = this[n].bind(this);
      this[n] = (...a) => { const f = this.files.sfx[n]; if (f?.length) this.playFile(f[Math.random() * f.length | 0], n.startsWith('ui') ? this.ui : this.sfx, n === 'shuttle' ? a[1] ?? 1 : 1, () => synth(...a)); else synth(...a); };
    }
  }
  resume() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
      const c = this.ctx, g = (to) => { const n = c.createGain(); n.connect(to); return n; };
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(c.destination);
      this.out = g(comp); this.ui = g(this.out); this.world = g(this.out); this.sfx = g(this.world); this.voices = g(this.world); this.music = g(this.out);
      this.master = this.sfx;                              // the synthesized effects below connect here
      this.seq = new Sequencer(c, this.music);
      onSettings((s) => this.volumes(s));
    }
    this.ctx.resume?.();
  }
  volumes(s = settings) {
    if (!this.ctx) return; const t = this.ctx.currentTime, v = (x) => (x / 100) ** 1.6, set = (n, x) => n.gain.setTargetAtTime(x, t, 0.05);
    set(this.out, v(s.master)); set(this.sfx, v(s.sfx) * 0.75); set(this.ui, v(s.sfx) * 0.6); set(this.voices, v(s.voice) * 1.2);
    set(this.world, this.paused ? 0 : 1); set(this.music, v(s.music) * 2.4 * (this.paused ? 0.45 : 1));
  }
  pause(on) { if (this.paused !== on) { this.paused = on; this.volumes(); } }

  // ---- recordings
  load(file) {
    if (!this.buf.has(file)) this.buf.set(file, fetch(DIR + encodeURI(file)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => this.ctx.decodeAudioData(b)).catch((e) => { console.warn('audio', file, e.message); return null; }));
    return this.buf.get(file);
  }
  async playFile(file, bus, gain = 1, fallback) {
    if (!this.ctx) return null;
    const b = await this.load(file); if (!b) { fallback?.(); return null; }
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; g.gain.value = gain; s.connect(g).connect(bus); s.start(); return s;
  }
  // a spoken line: the character's own recording of that text, else the shared one
  voice(who, text, dist = 0) {
    if (!this.ctx) return false;
    const k = plain(text), V = this.files.voice, f = V[who]?.find((x) => x.key === k) || V.all?.find((x) => x.key === k); if (!f) return false;
    const gain = Math.max(0, 1 - dist / 16); if (gain <= 0) return true;
    this.talking?.get(who)?.then((s) => { try { s?.stop(); } catch { /* ended */ } });        // one mouth each
    (this.talking ||= new Map()).set(who, this.playFile(f.file, this.voices, gain)); return true;
  }
  // extra lines recorded for a situation (file name "hurt_好痛喔.mp3"): their texts join the subtitles
  lines(who, kind) { const V = this.files.voice; return [...(V[who] || []), ...(V.all || [])].filter((x) => x.kind === kind).map((x) => x.text); }

  // ---- music: 'menu' | 'campus' | 'class' | 'chase' | 'match' | 'evening'
  bgm(name) {
    if (!this.ctx || this.song === name) return; this.song = name; if (!name) { if (this.tape) { this.tape.el.pause(); this.tape = null; } return; }
    this.ready.then(() => {
      if (this.song !== name) return;
      const f = this.files.bgm[name] || (name === 'evening' ? this.files.bgm.campus : null), t = this.ctx.currentTime;
      if (this.tape && this.tape.file !== f?.[0]) { const o = this.tape; this.tape = null; o.g.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => o.el.pause(), 1600); }
      if (f?.length) {
        this.seq.stop();
        if (!this.tape) {                                    // long files stream instead of being decoded into memory
          const el = new Audio(DIR + encodeURI(f[0])); el.loop = true; el.crossOrigin = 'anonymous';
          const g = this.ctx.createGain(); g.gain.value = 0; this.ctx.createMediaElementSource(el).connect(g).connect(this.music);
          el.play().catch((e) => console.warn('bgm', f[0], e.message)); g.gain.setTargetAtTime(1, t, 0.5); this.tape = { el, g, file: f[0] };
        }
      } else this.seq.play(TRACKS[name] || TRACKS.campus);
    });
  }

  // ---- synthesized effects
  noise(dur, { freq = 1000, q = 1, type = 'lowpass', gain = 0.6, decay = dur, delay = 0, to = this.master } = {}) {
    const c = this.ctx; if (!c) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); const t = c.currentTime + delay;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    src.connect(f).connect(g).connect(to); src.start(t); src.stop(t + dur);
  }
  tone(f0, f1, dur, { type = 'sine', gain = 0.5, delay = 0, to = this.master } = {}) {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(); o.type = type; const g = c.createGain(); const t = c.currentTime + delay;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(to); o.start(t); o.stop(t + dur);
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
  step(outdoor) { const r = 0.85 + Math.random() * 0.3; this.noise(0.06, { freq: (outdoor ? 750 : 1300) * r, type: 'bandpass', q: 1.2, gain: 0.1 }); this.tone(85 * r, 50, 0.05, { gain: 0.07 }); }
  jump() { this.noise(0.12, { freq: 700, type: 'bandpass', q: 0.7, gain: 0.18 }); }
  land() { this.noise(0.1, { freq: 350, gain: 0.35 }); this.tone(80, 45, 0.1, { gain: 0.25 }); }
  skid() { this.noise(0.35, { freq: 2100, type: 'bandpass', q: 5, gain: 0.25 }); }
  eat() { for (const d of [0, 0.16, 0.34]) this.noise(0.09, { freq: 1500 + Math.random() * 900, type: 'bandpass', q: 1.5, gain: 0.35, delay: d }); }
  cash() { this.tone(1320, 1320, 0.07, { type: 'square', gain: 0.07 }); this.tone(1760, 1760, 0.22, { type: 'square', gain: 0.07, delay: 0.07 }); this.noise(0.05, { freq: 6000, type: 'highpass', gain: 0.15 }); }
  pay() { this.noise(0.05, { freq: 3000, type: 'bandpass', q: 2, gain: 0.35 }); this.tone(2400, 2300, 0.3, { gain: 0.12, delay: 0.06 }); this.tone(3200, 3100, 0.3, { gain: 0.08, delay: 0.06 }); }
  deny() { this.tone(190, 150, 0.12, { type: 'square', gain: 0.1 }); this.tone(150, 120, 0.16, { type: 'square', gain: 0.1, delay: 0.13 }); }
  uiMove() { this.tone(520, 480, 0.035, { type: 'triangle', gain: 0.25, to: this.ui }); }
  uiOk() { this.tone(620, 880, 0.08, { type: 'triangle', gain: 0.3, to: this.ui }); }
  uiBack() { this.tone(560, 340, 0.09, { type: 'triangle', gain: 0.3, to: this.ui }); }
  can() { this.tone(1800, 900, 0.03, { type: 'square', gain: 0.08 }); this.noise(0.35, { freq: 4500, type: 'highpass', gain: 0.35, decay: 0.3, delay: 0.03 }); }
  shutter() { this.noise(0.04, { freq: 3000, type: 'bandpass', q: 2, gain: 0.4 }); this.noise(0.05, { freq: 2200, type: 'bandpass', q: 2, gain: 0.35, delay: 0.07 }); }
  done() { [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.18, { type: 'triangle', gain: 0.25, delay: i * 0.09 })); }
  ko() { this.tone(400, 90, 0.5, { type: 'sawtooth', gain: 0.25 }); }

  gather() { this.tone(90, 420, 1.1, { type: 'triangle', gain: 0.25 }); this.noise(1.1, { freq: 500, type: 'bandpass', q: 1.5, gain: 0.25, decay: 1.1 }); }
  roar() { this.tone(190, 70, 0.9, { type: 'sawtooth', gain: 0.3 }); this.tone(285, 95, 0.8, { type: 'sawtooth', gain: 0.18 }); this.noise(0.9, { freq: 900, type: 'bandpass', q: 0.8, gain: 0.6, decay: 0.8 }); }
  boom() { this.noise(0.6, { freq: 300, gain: 1, decay: 0.55 }); this.tone(95, 28, 0.6, { gain: 0.9 }); }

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
}
