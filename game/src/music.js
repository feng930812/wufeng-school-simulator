// Built-in background music: small original loops played by a step sequencer, so the game ships with no audio files.
// A recording in assets/audio/bgm/<name>.mp3 replaces the loop of the same name.
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// chords: one per bar (MIDI notes). Patterns are 16 steps per bar; drums: k kick, s snare, h hat, . rest.
// bass: semitones above the chord root, lead: [bar, step, MIDI note, length in steps]
export const TRACKS = {
  menu: { bpm: 84, pad: 0.05, keys: 0.09, keyPat: 'x.....x...x.....', bassPat: '0.......0.....7.', drum: 'k...h...s...h.k.', dv: 0.35,
    chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]], lead: [[0, 4, 76, 4], [0, 10, 74, 2], [1, 0, 72, 8], [2, 4, 67, 4], [2, 10, 72, 4], [3, 0, 71, 10]] },
  campus: { bpm: 96, pad: 0.03, keys: 0.1, keyPat: 'x..x..x...x..x..', bassPat: '0..0..7...0..5..', drum: 'k.h.s.h.k.hks.h.', dv: 0.45, swing: 0.12,
    chords: [[60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 65, 69], [60, 64, 67, 71], [52, 55, 59, 62], [53, 57, 60, 64], [55, 59, 62, 69]],
    lead: [[0, 2, 79, 2], [0, 6, 76, 2], [0, 10, 74, 4], [2, 2, 77, 2], [2, 6, 76, 2], [2, 10, 72, 4], [4, 2, 79, 2], [4, 6, 83, 2], [4, 10, 81, 4], [6, 2, 76, 2], [6, 6, 77, 2], [6, 10, 79, 6]] },
  class: { bpm: 70, pad: 0.05, keys: 0.06, keyPat: 'x.......x.......', bassPat: '0...............', drum: '....h.......h...', dv: 0.2,
    chords: [[60, 64, 67, 74], [65, 69, 72, 76], [57, 60, 64, 71], [55, 60, 62, 67]], lead: [[1, 8, 79, 6], [3, 8, 74, 6]] },
  evening: { bpm: 78, pad: 0.06, keys: 0.09, keyPat: 'x...x.....x.x...', bassPat: '0.....0...7.....', drum: 'k...h.h.s...h...', dv: 0.35, swing: 0.1,
    chords: [[53, 57, 60, 64], [55, 59, 62, 64], [52, 55, 59, 62], [57, 60, 64, 67]], lead: [[0, 4, 72, 4], [0, 10, 76, 4], [1, 4, 74, 8], [2, 4, 71, 4], [2, 10, 74, 4], [3, 2, 72, 10]] },
  chase: { bpm: 148, pad: 0.03, keys: 0.06, keyPat: 'x..x..x..x..x.x.', bassPat: '0.0.0.0.0.0.3.5.', bassGain: 0.2, drum: 'k.hks.h.k.hks.hh', dv: 0.7,
    chords: [[52, 55, 59], [52, 55, 59], [48, 52, 55], [50, 54, 57]], lead: [[0, 0, 76, 2], [0, 3, 75, 2], [0, 6, 76, 4], [2, 0, 79, 2], [2, 3, 78, 2], [2, 6, 76, 4], [3, 8, 74, 2], [3, 12, 75, 4]] },
  match: { bpm: 126, pad: 0.02, keys: 0.09, keyPat: '..x...x...x...x.', bassPat: '0.0.0.7.0.0.5.7.', bassGain: 0.17, drum: 'k.h.s.h.k.h.s.hh', dv: 0.6,
    chords: [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], lead: [[0, 0, 76, 2], [0, 4, 76, 2], [0, 8, 79, 4], [1, 0, 77, 2], [1, 4, 76, 2], [1, 8, 72, 4], [2, 0, 76, 2], [2, 4, 79, 2], [2, 8, 84, 4], [3, 0, 83, 4], [3, 8, 79, 6]] },
};

export class Sequencer {
  constructor(ctx, out) {
    this.ctx = ctx; this.out = out; this.timer = null;
    const n = ctx.sampleRate * 0.25 | 0, b = this.hiss = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  play(tr) {
    if (this.tr === tr) return; this.stop(); this.tr = tr;
    const t = this.ctx.currentTime, g = this.g = this.ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.6); g.connect(this.out);
    this.step = 0; this.next = t + 0.1;
    this.timer = setInterval(() => this.fill(), 60);
  }
  stop() {
    if (!this.tr) return; clearInterval(this.timer); this.tr = null;
    const g = this.g; g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4); setTimeout(() => g.disconnect(), 2500);
  }
  // schedule a little ahead of the clock so frame drops cannot make it stutter
  fill() {
    const c = this.ctx, tr = this.tr, s16 = 60 / tr.bpm / 4; if (c.state !== 'running') return;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;        // tab was asleep
    while (this.next < c.currentTime + 0.25) { this.at(this.next + (this.step % 2 ? (tr.swing || 0) * s16 : 0), s16); this.next += s16; this.step++; }
  }
  at(t, s16) {
    const tr = this.tr, i = this.step % 16, loop = Math.floor(this.step / 16), bar = loop % tr.chords.length, ch = tr.chords[bar];
    if (i === 0) for (const n of ch) this.note(hz(n), t, s16 * 16, tr.pad, 'triangle', 0.4, 900);
    if (tr.keyPat[i] === 'x') for (const n of ch) this.note(hz(n + 12), t, 0.5, tr.keys / ch.length * 2, 'sine', 0.006, 4000, true);
    const b = tr.bassPat[i]; if (b !== '.') this.note(hz(ch[0] - 12 + +b), t, s16 * 2.2, tr.bassGain || 0.15, 'triangle', 0.008, 500, true);
    const d = tr.drum[i];
    if (d === 'k') this.kick(t, tr.dv); else if (d === 's') this.hit(t, 0.14, 1800, tr.dv * 0.3); else if (d === 'h') this.hit(t, 0.035, 8000, tr.dv * 0.13);
    // the melody sits out every other round so the loop does not wear
    if (Math.floor(loop / tr.chords.length) % 2 === 1) for (const [lb, ls, n, len] of tr.lead) if (lb === bar && ls === i) this.note(hz(n), t, s16 * len, 0.05, 'triangle', 0.02, 3000);
  }
  note(f, t, dur, gain, type, attack, cut, pluck) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = type; o.frequency.value = f; l.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack);
    if (pluck) g.gain.exponentialRampToValueAtTime(0.0001, t + dur); else { g.gain.setValueAtTime(gain, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.1); }
    o.connect(l).connect(g).connect(this.g); o.start(t); o.stop(t + dur + 0.15);
  }
  kick(t, v) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(v * 0.6, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g).connect(this.g); o.start(t); o.stop(t + 0.22); }
  hit(t, dur, freq, v) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss; f.type = freq > 4000 ? 'highpass' : 'bandpass'; f.frequency.value = freq; f.Q.value = 0.6; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(this.g); s.start(t); s.stop(t + dur + 0.02); }
}
