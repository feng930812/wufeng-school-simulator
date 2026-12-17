// The lift at the north end of 向陽樓: needs the card, and a teacher or 教官 who sees a student in it writes them up.
import * as THREE from 'three';
const NAMES = ['1F　教務處', '2F　大廳', '3F', '4F　電子三甲', '5F'];
export class Elevator {
  constructor(game) { this.game = game; this.busy = false; }
  at() { const p = this.game.player.pos; return this.game.room.lift.findIndex((v) => Math.abs(v.y - p.y) < 1 && Math.hypot(v.x - p.x, v.z - p.z) < 1.35); }
  prompt(k) { const p = this.game.player; return !this.busy && p.state === 'free' && this.at() >= 0 ? `${k} ${this.game.love.card ? '搭電梯' : '電梯（需要電梯卡）'}` : ''; }
  use() { const p = this.game.player; if (this.busy || p.state !== 'free' || this.at() < 0) return this.busy; if (!this.game.love.card) { this.game.audio.deny(); this.game.feed('💳 要刷電梯卡。聽說食加三的<b>大福</b>有一張'); return true; } this.ride(); return true; }
  // a member of staff on this floor with a clear view
  witness() {
    const g = this.game, e = g.player.pos.setY(g.player.pos.y + 1.5);
    return g.chars.find((c) => { if (!c.staff || !c.alive || c === g.shopLady || c.brain?.mode === 'fight') return false; const o = c.pos.setY(c.pos.y + 1.5), d = o.clone().sub(e), L = d.length(); return Math.abs(d.y) < 1.2 && L < 17 && !g.rayStatic(e, d.normalize(), L - 0.4); });
  }
  async ride() {
    const g = this.game, S = g.story, from = this.at(), floors = [4, 3, 2, 1, 0].filter((k) => k !== from); this.busy = true;
    try {
      const w0 = this.witness(), k = await S.choose('me', w0 ? `（${w0.name}就在附近…真的要搭嗎？）` : '（要去幾樓？）', [...floors.map((f) => NAMES[f]), '算了，走樓梯']); S.shot = S.look = null; const to = floors[k]; if (to === undefined) return;
      const w = this.witness(); if (w) { await this.busted(w); return; }
      const v = g.room.lift[to]; g.audio.tone?.(880, 880, 0.25, { gain: 0.1 }); await g.night.skip('電梯', `${from + 1}F → ${to + 1}F`, 1.3); g.teleport(new THREE.Vector3(v.x, v.y, v.z), Math.PI / 2); g.audio.tone?.(1175, 1175, 0.3, { gain: 0.1 }); g.score.lift = (g.score.lift || 0) + 1;
      await new Promise((r) => setTimeout(r, 350)); const w2 = this.witness(); if (w2) await this.busted(w2);
    } catch { /* the story was cancelled */ } finally { this.busy = false; S.shot = null; }
  }
  async busted(c) {
    const g = this.game, S = g.story, L = g.love, off = c.id === 'jiaoguan'; c.facing = Math.atan2(g.player.pos.x - c.pos.x, g.player.pos.z - c.pos.z); L.busted++; L.save();
    await S.say(c.id, off ? '站住！電梯是給行動不便的同學搭的，你的腳受傷了嗎？' : '同學，你怎麼在搭電梯？四樓走上來很難嗎？'); await S.say('me', '…對不起，我下次不會了。');
    if (L.busted % 3 === 0) { await S.say(c.id, '第三次了。卡片交出來。'); L.card = false; L.save(); g.feed('💳 電梯卡被沒收了，再去拜託大福看看'); } else await S.say(c.id, off ? '名字、學號。這個要記過。' : '我會跟教官說，自己去寫悔過書。');
    g.punish('無故搭乘電梯', L.busted === 1 ? '警告一支' : '小過一支'); g.score.liftCaught = (g.score.liftCaught || 0) + 1;
  }
}
