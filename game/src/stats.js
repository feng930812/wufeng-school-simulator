// What the player is good at. Add a line to STATS for a new one; `hidden` stats show as ？？？ in the menu until the first point.
// Dialogue choices can ask for a stat: { t: '文字', need: { int: 30 } } (see Story.choose). A locked choice is grey; one that asks for an undiscovered hidden stat does not show at all.
const KEY = 'wufeng-stats-v1', AUTO = new URLSearchParams(location.search).has('auto');
export const STATS = {
  int: { name: '智力', icon: '📘', note: '影響考試成績', how: '認真上課' },
  sta: { name: '體力', icon: '🏃', note: '影響跑步速度和耐力', how: '跑步、跑操場、打羽球' },
  fight: { name: '格鬥', icon: '👊', note: '影響攻擊傷害', how: '跟人打架' },
  esports: { name: '電競', icon: '🎮', note: '音樂遊戲、上課偷玩', how: '玩遊戲', hidden: true },
  xiu: { name: '修仙', icon: '🌠', note: '？', how: '看碎星誌', hidden: true },
};
const START = 10, MAX = 100;

export class Stats {
  constructor(game) {
    this.game = game; this.v = {}; let s = {}; if (!AUTO) try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* private mode */ }
    for (const k in STATS) this.v[k] = Number.isFinite(+s[k]) ? Math.min(MAX, Math.max(0, +s[k])) : STATS[k].hidden ? 0 : START; this.dawn = { ...this.v }; this.seen = {}; this.run_ = 0; this.saveT = 0;
  }
  save() { if (!AUTO) try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch { /* private mode */ } }
  get(k) { return Math.floor(this.v[k] || 0); }
  known(k) { return !STATS[k].hidden || this.v[k] >= 1; }
  // gains get smaller the better you already are
  gain(k, n) {
    const a = this.get(k), was = this.known(k); this.v[k] = Math.min(MAX, this.v[k] + n * (1 - this.v[k] / 125)); const b = this.get(k); this.saveT = 2;
    if (b > a) this.game.feed(was ? `${STATS[k].icon} ${STATS[k].name} <b>+${b - a}</b>（${b}）` : `✨ 發現隱藏屬性：<b>${STATS[k].name}</b>`);
  }
  meets(need) { return Object.entries(need || {}).every(([k, n]) => this.get(k) >= n); }
  shows(need) { return Object.keys(need || {}).every((k) => this.known(k)); }
  label(need) { return Object.entries(need).map(([k, n]) => `${STATS[k].name} ${n}`).join('、'); }
  // ---- effects (1 at the starting value)
  get speed() { return 1 + Math.max(0, this.v.sta - START) / 90 * 0.32; }
  get drain() { return 1 - Math.max(0, this.v.sta - START) / 90 * 0.55; }
  get damage() { return 1 + Math.max(0, this.v.fight - START) / 90 * 0.9; }
  // exam mark; effort: 1 = worked on it, less = did not
  exam(effort = 1, extra = 0) { return Math.round(Math.max(0, Math.min(100, (36 + this.v.int * 0.62 + Math.random() * 14) * effort + extra))); }
  // ---- practice, noticed from what the player does
  update(dt) {
    const p = this.game.player, S = this.game.score, pe = this.game.schedule?.pe ? 2 : 1, hs = Math.hypot(p.vel.x, p.vel.z); if (p.state === 'free' && p.grounded && hs > 3.4) { this.run_ += hs * dt * pe; if (this.run_ > 90) { this.run_ -= 90; this.gain('sta', 0.5); } }
    if (p.state === 'sit' && p.poser.want === 'read' && this.game.hasNovel) { this.read = (this.read || 0) + dt; if (this.read > 20) { this.read = 0; this.gain('xiu', 0.6); } }
    for (const [k, stat, n] of [['laps', 'sta', 2 * pe], ['badminton', 'sta', 1.5 * pe], ['ko', 'fight', 0.8], ['rhythm', 'esports', 1], ['rhythmWins', 'esports', 1.5]]) { const v = S[k] || 0; if (v > (this.seen[k] || 0)) this.gain(stat, n * (v - (this.seen[k] || 0))); this.seen[k] = v; }
    if (this.saveT > 0 && (this.saveT -= dt) <= 0) this.save();
  }
  today() { return Object.keys(STATS).filter((k) => this.known(k)).map((k) => [STATS[k], this.get(k), this.get(k) - Math.floor(this.dawn[k])]); }
  reset() { for (const k in STATS) this.v[k] = STATS[k].hidden ? 0 : START; this.dawn = { ...this.v }; this.save(); }
}
