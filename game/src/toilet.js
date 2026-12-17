// Going to the toilet: the need builds up slowly and with every drink. Stand at a urinal in 向陽樓 and press the use key; wash your hands after.
const near = (list, p, r) => list?.find((v) => Math.abs(v.y - p.y) < 1 && Math.hypot(v.x - p.x, v.z - p.z) < r);
export class Toilet {
  constructor(game) { this.game = game; this.need = 25; this.busy = null; this.told = 0; this.dirty = false; }
  drank() { this.need = Math.min(100, this.need + 22); }
  spot() { const g = this.game, p = g.player; return p.state !== 'free' || p.held || this.busy ? null : near(g.room.urinals, p.pos, 0.75) ? 'pee' : this.dirty && near(g.room.basins, p.pos, 1.3) ? 'wash' : null; }
  prompt(k) { if (this.busy) return this.busy.k === 'pee' ? `🚽 解放中… ${Math.round(this.need)}%` : '🧼 洗手中…'; const s = this.spot(); return s === 'pee' ? `${k} 上廁所（尿意 ${Math.round(this.need)}%）` : s === 'wash' ? `${k} 洗手` : ''; }
  use() {
    const g = this.game, p = g.player, k = this.spot(); if (!k) return !!this.busy;
    if (k === 'pee' && this.need < 10) { g.feed('🚽 現在沒有尿意'); return true; }
    this.busy = { k, t: 0, hp: p.hp, s: 0 }; p.facing = 0; p.vel.set(0, 0, 0); return true;          // the urinals and basins are on the south wall
  }
  update(dt) {
    const g = this.game, p = g.player; if (!g.story?.active) this.need = Math.min(100, this.need + dt / 9);
    const lv = this.need >= 100 ? 2 : this.need > 75 ? 1 : 0; if (lv > this.told) g.feed(lv === 2 ? '🚽 快憋不住了！跑不快，趕快去廁所' : '🚽 有點想上廁所（向陽樓每層樓的兩端都有）'); this.told = lv;
    if (lv === 2) p.stamina = Math.min(p.stamina, 25);
    const b = this.busy; if (!b) return; b.t += dt;
    if (p.state !== 'free' || p.hp < b.hp) { this.busy = null; g.feed('被打斷了…'); return; }
    if ((b.s -= dt) <= 0) { b.s = 0.28; g.audio.noise(0.34, b.k === 'pee' ? { freq: 2600, type: 'bandpass', q: 1.2, gain: 0.09 } : { freq: 1500, type: 'bandpass', q: 0.7, gain: 0.16 }); }
    if (b.k === 'pee') { this.need = Math.max(0, this.need - dt * 22); if (this.need <= 0) { this.busy = null; this.dirty = true; g.score.pee = (g.score.pee || 0) + 1; g.feed('😌 舒服多了。記得洗手'); g.audio.noise(1.6, { freq: 900, gain: 0.3, decay: 1.5 }); } }
    else if (b.t > 2) { this.busy = null; this.dirty = false; p.hp = Math.min(p.maxHp || 100, p.hp + 5); g.feed('🧼 手洗乾淨了'); }
  }
}
