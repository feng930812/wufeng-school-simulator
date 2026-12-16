// 音樂遊戲「星軌」: a line sweeps up and down the board; hit every star as the line crosses it. Four columns (D F J K), or tap / click the stars.
// The songs are generated here (no recordings), the chart comes from the melody itself. 劉子綦 plays the same chart next to you.
import { isTouch } from './touch.js';

const SONGS = [
  { name: '晨間走廊', lv: 3, bpm: 112, bars: 18, root: 60, prog: [0, 5, 3, 4], foe: 0.86, seed: 5, dense: 0.35, wave: 'triangle' },
  { name: '霧中列車', lv: 6, bpm: 136, bars: 22, root: 57, prog: [5, 3, 0, 4], foe: 0.91, seed: 21, dense: 0.62, wave: 'square' },
  { name: '星塵疾走', lv: 9, bpm: 164, bars: 26, root: 62, prog: [0, 4, 5, 3], foe: 0.955, seed: 77, dense: 0.85, wave: 'sawtooth' },
];
const SCALE = [0, 2, 4, 5, 7, 9, 11], KEYS = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'], COL = ['#ff8a5c', '#ffd45c', '#6fe0b0', '#6fb8ff'];
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hz = (m) => 440 * 2 ** ((m - 69) / 12), note = (root, d) => root + 12 * Math.floor(d / 7) + SCALE[((d % 7) + 7) % 7];
const PERFECT = 0.07, GOOD = 0.14;

// song -> { events for the synth, notes of the chart }
export function compose(S) {
  const r = rng(S.seed), beat = 60 / S.bpm, ev = [], notes = []; let d = 7, last = -1, t0 = 4 * beat;
  const motif = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? 1 : r() < S.dense * (i % 2 ? 0.45 : 1) ? 1 : 0));
  for (let b = 0; b < S.bars; b++) {
    const ch = S.prog[b % 4], quiet = b < 2 || b === (S.bars >> 1), t = t0 + b * 4 * beat;
    for (let i = 0; i < 4; i++) { ev.push({ t: t + i * beat, k: 'kick' }); if (i % 2 && !quiet) ev.push({ t: t + i * beat, k: 'snare' }); for (let h = 0; h < (S.lv > 5 ? 4 : 2); h++) ev.push({ t: t + (i + h / (S.lv > 5 ? 4 : 2)) * beat, k: 'hat' }); ev.push({ t: t + i * beat, k: 'bass', f: hz(note(S.root - 24, ch + (i === 3 ? 4 : 0))), d: beat * 0.8 }); }
    for (const c of [0, 2, 4]) ev.push({ t, k: 'pad', f: hz(note(S.root - 12, ch + c)), d: beat * 4 });
    for (let s = 0; s < 16; s++) {
      if (!(quiet ? s % 8 === 0 : motif[(s + (b % 8 === 7 ? 3 : 0)) % 16])) continue;
      d = Math.max(3, Math.min(15, d + Math.round((r() - 0.5) * 5))); if (s % 8 === 0) d = ch + 7 + [0, 2, 4][r() * 3 | 0];
      const at = t + s * beat / 4; ev.push({ t: at, k: 'lead', f: hz(note(S.root, d)), d: beat * 0.45 });
      let c = Math.max(0, Math.min(3, Math.floor((d - 3) / 3.3))); if (c === last && r() < 0.5) c = (c + (r() < .5 ? 1 : 3)) % 4; last = c;
      notes.push({ t: at, c, x: (c + 0.28 + r() * 0.44) / 4 }); if (S.lv > 7 && s % 8 === 0 && !quiet) notes.push({ t: at, c: (c + 2) % 4, x: ((c + 2) % 4 + 0.5) / 4 });
    }
  }
  ev.sort((a, b) => a.t - b.t); notes.sort((a, b) => a.t - b.t); return { ev, notes, end: t0 + S.bars * 4 * beat + 1.2, page: 4 * beat, t0 };
}

export class RhythmGame {
  constructor(game) {
    this.game = game; this.open = false; const st = document.createElement('style');
    st.textContent = `#rg { position: fixed; inset: 0; z-index: 6; display: none; background: #060814; } #rg canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: pointer; }`; document.head.appendChild(st);
    const el = this.el = document.createElement('div'); el.id = 'rg'; this.cv = document.createElement('canvas'); el.appendChild(this.cv); document.body.appendChild(el); this.g = this.cv.getContext('2d');
    addEventListener('keydown', (e) => { if (!this.open) return; e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) this.key(e.code); }, true);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.tap(e.clientX, e.clientY); }); for (const n of ['mousedown', 'touchstart', 'click']) el.addEventListener(n, (e) => e.stopPropagation());
  }
  // resolves to { win, score, foe } or null when cancelled
  play(foe = '劉子綦') {
    this.foeName = foe; this.open = true; this.el.style.display = 'block'; this.st = 'pick'; this.sel = 0; this.game.audio.resume(); this.game.audio.bgm(null); this.game.audio.seq?.stop(); document.exitPointerLock?.();
    this.raf = requestAnimationFrame(() => this.loop()); return new Promise((r) => { this.done = r; });
  }
  close(v) { this.open = false; this.el.style.display = 'none'; cancelAnimationFrame(this.raf); this.bus?.disconnect(); this.bus = null; this.game.audio.song = null; const d = this.done; this.done = null; d?.(v); }
  get now() { const c = this.game.audio.ctx; return c && c.state === 'running' ? c.currentTime - this.c0 : performance.now() / 1000 - this.p0; }
  start(i) {
    const S = this.S = SONGS[i], A = this.game.audio, c = A.ctx; Object.assign(this, compose(S)); this.st = 'play'; this.c0 = (c?.currentTime || 0) + 0.3; this.p0 = performance.now() / 1000 + 0.3; this.ei = 0;
    this.notes.forEach((n) => { n.hit = null; n.foe = Math.random(); }); Object.assign(this, { score: 0, foe: 0, combo: 0, max: 0, cnt: { P: 0, G: 0, M: 0 }, fxs: [], per: 1e6 / this.notes.length }); if (c) { this.bus = c.createGain(); this.bus.gain.value = 0.55; this.bus.connect(A.music); }
  }
  synth(e) {
    const A = this.game.audio, c = A.ctx, to = this.bus; if (!c || !to) return; const dl = Math.max(0, this.c0 + e.t - c.currentTime);
    if (e.k === 'kick') A.tone(150, 45, 0.16, { gain: 0.9, delay: dl, to }); else if (e.k === 'snare') A.noise(0.12, { freq: 1900, type: 'bandpass', q: 0.8, gain: 0.5, delay: dl, to }); else if (e.k === 'hat') A.noise(0.03, { freq: 8000, type: 'highpass', gain: 0.13, delay: dl, to });
    else if (e.k === 'bass') A.tone(e.f, e.f, e.d, { type: 'sawtooth', gain: 0.16, delay: dl, to }); else if (e.k === 'pad') A.tone(e.f, e.f, e.d, { type: 'triangle', gain: 0.09, delay: dl, to }); else { A.tone(e.f, e.f, e.d, { type: this.S.wave, gain: this.S.wave === 'triangle' ? 0.34 : 0.13, delay: dl, to }); A.tone(e.f * 2, e.f * 2, e.d * 0.6, { gain: 0.06, delay: dl, to }); }
  }
  // the line: position 0 (bottom) .. 1 (top) at time t, direction alternates every page
  line(t) { const p = (t - this.t0) / this.page, k = Math.floor(p), f = p - k; return { y: k & 1 ? 1 - f : f, k }; }
  judge(n, off) {
    const a = Math.abs(off), q = a < PERFECT ? 'P' : 'G'; n.hit = q; this.cnt[q]++; this.combo++; this.max = Math.max(this.max, this.combo); this.score += this.per * (q === 'P' ? 1 : 0.6); this.fxs.push({ n, t: this.now, q }); this.game.audio.tone?.(q === 'P' ? 1400 : 1000, 900, 0.04, { gain: 0.16, to: this.bus || undefined });
  }
  key(code) {
    if (code === 'Escape') { this.close(this.st === 'end' ? this.res : null); return; }
    if (this.st === 'pick') { const n = SONGS.length; if (/ArrowUp|KeyW/.test(code)) this.sel = (this.sel + n - 1) % n; else if (/ArrowDown|KeyS/.test(code)) this.sel = (this.sel + 1) % n; else if (/Enter|Space|KeyE|KeyJ/.test(code)) this.start(this.sel); else if (/Digit[123]/.test(code)) this.start(+code[5] - 1); return; }
    if (this.st === 'end') { if (/Enter|Space|KeyE/.test(code)) this.close(this.res); return; }
    const c = KEYS.indexOf(code); if (c < 0) return; const t = this.now; let b = null, bo = GOOD;
    for (const n of this.notes) { if (n.hit || n.c !== c) continue; const o = t - n.t; if (o < -GOOD) break; if (Math.abs(o) < bo) { bo = Math.abs(o); b = n; } } if (b) this.judge(b, t - b.t);
  }
  tap(x, y) {
    if (this.st === 'pick') { const i = this.rows?.findIndex((r) => y > r[0] && y < r[1]); if (i >= 0) this.start(i); return; } if (this.st === 'end') { this.close(this.res); return; }
    if (x > innerWidth - 60 && y < 60) { this.close(null); return; }
    const t = this.now, w = innerWidth, R = Math.max(48, innerHeight * 0.11); let b = null, bd = R * 1.3; for (const n of this.notes) { if (n.hit) continue; const o = t - n.t; if (o < -GOOD * 1.3) break; if (Math.abs(o) > GOOD * 1.3) continue; const [nx, ny] = this.at(n), d = Math.hypot(nx - x, ny - y); if (d < bd) { bd = d; b = n; } } void w; if (b) this.judge(b, Math.min(GOOD * 0.99, t - b.t));
  }
  at(n) { const W = innerWidth, H = innerHeight, m = W * 0.12; return [m + n.x * (W - 2 * m), H * 0.88 - this.line(n.t).y * H * 0.7]; }
  loop() {
    if (!this.open) return; this.raf = requestAnimationFrame(() => this.loop()); if (document.hidden) return;
    const g = this.g, W = innerWidth, H = innerHeight, D = Math.min(devicePixelRatio, 2); if (this.cv.width !== W * D || this.cv.height !== H * D) { this.cv.width = W * D; this.cv.height = H * D; } g.setTransform(D, 0, 0, D, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0a0d24'); bg.addColorStop(1, '#231640'); g.fillStyle = bg; g.fillRect(0, 0, W, H); const T = performance.now() / 1000;
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,240,210,${0.15 + 0.3 * Math.abs(Math.sin(T + i))})`; g.fillRect((i * 197) % W, (i * 131 + T * (4 + i % 5)) % H, 2, 2); }
    const text = (t, x, y, s, c = '#fff', al = 'center', w = 700) => { g.font = `${w} ${s}px "Microsoft JhengHei", sans-serif`; g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, x, y); };
    if (this.st === 'pick') {
      text('星　軌', W / 2, H * 0.13, Math.min(54, H * 0.12), '#ffd98a'); text(`對手：${this.foeName}`, W / 2, H * 0.25, 18, '#b9c4ff'); this.rows = [];
      SONGS.forEach((s, i) => { const q = Math.min(76, H * 0.15), y = H * 0.36 + i * q; this.rows.push([y - q / 2, y + q / 2]); g.fillStyle = i === this.sel ? 'rgba(255,200,110,.92)' : 'rgba(255,255,255,.08)'; g.fillRect(W / 2 - 260, y - q * 0.4, 520, q * 0.8); const c = i === this.sel ? '#1a1430' : '#fff'; text(s.name, W / 2 - 235, y, 24, c, 'left'); text(`Lv.${s.lv}　${s.bpm} BPM`, W / 2 + 235, y, 17, c, 'right'); });
      text(isTouch ? '點選歌曲開始。線掃到星星的那一刻點下去' : '↑↓ 選歌　Enter 開始　線掃到星星的那一刻，按星星顏色的鍵（也可以用滑鼠點）', W / 2, H * 0.8, 16, '#cfd6ff'); if (!isTouch) KEYS.forEach((k, i) => { g.fillStyle = COL[i]; g.beginPath(); g.arc(W / 2 - 120 + i * 80, H * 0.88, 24, 0, 7); g.fill(); text(k[3], W / 2 - 120 + i * 80, H * 0.88, 22, '#14102a'); }); return;
    }
    if (this.st === 'end') {
      const R = this.res; text(R.win ? '你贏了！' : '差一點！', W / 2, H * 0.2, 56, R.win ? '#ffd98a' : '#9fb4ff'); text(String(Math.round(R.score)).padStart(7, '0'), W / 2 - 170, H * 0.42, 44); text('你', W / 2 - 170, H * 0.33, 18, '#b9c4ff'); text(String(Math.round(R.foe)).padStart(7, '0'), W / 2 + 170, H * 0.42, 44, '#ffb0b0'); text(this.foeName, W / 2 + 170, H * 0.33, 18, '#ffb0b0');
      text(`Perfect ${this.cnt.P}　Good ${this.cnt.G}　Miss ${this.cnt.M}　最大連擊 ${this.max}`, W / 2, H * 0.58, 20, '#dfe4ff'); text(isTouch ? '點一下離開' : 'Enter 離開', W / 2, H * 0.74, 17, '#cfd6ff'); return;
    }
    const t = this.now; while (this.ei < this.ev.length && this.ev[this.ei].t < t + 0.25) this.synth(this.ev[this.ei++]);
    const L = this.line(t), ly = H * 0.88 - L.y * H * 0.7, m = W * 0.12;
    g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1; g.strokeRect(m - 40, H * 0.18, W - 2 * m + 80, H * 0.7); if (!isTouch) for (let i = 0; i < 4; i++) text(KEYS[i][3], m + (i + 0.5) / 4 * (W - 2 * m), H * 0.94, 20, COL[i]);
    for (const n of this.notes) {
      const o = t - n.t; if (o < -this.page * 1.6) break;
      if (!n.hit && o > GOOD) { n.hit = 'M'; this.cnt.M++; this.combo = 0; this.fxs.push({ n, t, q: 'M' }); } if (!n.fd && o > 0) { n.fd = true; this.foe += this.per * (n.foe < this.S.foe - 0.08 ? 1 : n.foe < this.S.foe + 0.02 ? 0.6 : 0); } if (n.hit) continue;
      const [x, y] = this.at(n), same = this.line(n.t).k === L.k || o > 0, k = Math.max(0, Math.min(1, 1 + o / (this.page * 1.2))), r = Math.max(20, H * 0.042) * (same ? 1 : 0.75); g.globalAlpha = same ? 0.35 + 0.65 * k : 0.22 + k * 0.2;
      g.fillStyle = COL[n.c]; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i & 1 ? r * 0.62 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); if (same) { g.beginPath(); g.arc(x, y, r * (1 + Math.max(0, -o) * 1.8), 0, 7); g.globalAlpha = 0.4 * k; g.stroke(); } g.globalAlpha = 1;
    }
    g.shadowBlur = 18; g.shadowColor = '#ffe2a0'; g.strokeStyle = '#fff4d8'; g.lineWidth = 3; g.beginPath(); g.moveTo(m - 40, ly); g.lineTo(W - m + 40, ly); g.stroke(); g.shadowBlur = 0;
    this.fxs = this.fxs.filter((f) => t - f.t < 0.5); for (const f of this.fxs) { const [x, y] = this.at(f.n), a = (t - f.t) / 0.5; g.globalAlpha = 1 - a; if (f.q !== 'M') { g.strokeStyle = COL[f.n.c]; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 24 + a * 60, 0, 7); g.stroke(); } text({ P: 'Perfect', G: 'Good', M: 'Miss' }[f.q], x, y - 34 - a * 20, 18, { P: '#ffe28a', G: '#8fe8b0', M: '#ff8a8a' }[f.q]); g.globalAlpha = 1; }
    text(this.S.name, 24, 30, 18, '#cfd6ff', 'left'); text(String(Math.round(this.score)).padStart(7, '0'), 24, 62, 30, '#fff', 'left'); if (this.combo > 2) { text(String(this.combo), W / 2, 44, 46, '#ffd98a'); text('COMBO', W / 2, 78, 13, '#ffd98a'); } text(this.foeName, W - 76, 30, 16, '#ffb0b0', 'right'); text(String(Math.round(this.foe)).padStart(7, '0'), W - 76, 60, 24, '#ffb0b0', 'right'); text('✕', W - 30, 30, 24, '#889');
    const p = this.score / Math.max(1, this.score + this.foe); g.fillStyle = '#ff9a9a'; g.fillRect(0, 0, W, 5); g.fillStyle = '#7fd0ff'; g.fillRect(0, 0, W * p, 5);
    if (t > this.end) { const win = this.score > this.foe, s = this.game.score; this.res = { win, score: this.score, foe: this.foe, song: this.S.name }; this.st = 'end'; s.rhythm = (s.rhythm || 0) + 1; if (win) s.rhythmWins = (s.rhythmWins || 0) + 1; this.game.audio[win ? 'done' : 'uiBack'](); }
  }
}
