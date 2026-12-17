// Now and then in a break one of the bad students from another class (阿凱 or 小胖) strolls into the classroom and kicks a desk over.
// 王學長 steps in, and the good students put the desk back (that part is their ordinary behaviour in ai.js). Hitting the troublemaker works too.
import * as THREE from 'three';
import { ROOM } from './classroom.js';

const Y = ROOM.Y, V = (x, y, z) => new THREE.Vector3(x, y, z), one = (a) => a[Math.random() * a.length | 0];
const LINES = {
  kick: ['這張桌子擋到我了', '哎呀，腳滑', '你們班也太擠了吧'], brag: ['看什麼看', '不爽喔？', '怎樣，我就路過'],
  stop: ['把桌子扶起來。', '這裡不是你們班，出去。', '又是你。要我送你去學務處嗎？'], sorry: ['好啦好啦，開個玩笑', '…我走就是了', '學長我錯了'], bye: ['無聊，走了', '下次再來玩'],
};

export class Trouble {
  constructor(game) { this.game = game; this.t = 70 + Math.random() * 50; this.job = null; this.count = 0; }
  update(dt) {
    const g = this.game, S = g.schedule, busy = g.story?.active || g.story?.talking || S.hold; if (this.job) { if (busy || (this.job.left -= dt) < 0) this.end(); else this.job.step(dt); return; }
    if (S.inClass || busy || (this.t -= dt) > 0) return;
    this.t = 12; if (S.left < 70 || Math.hypot(g.player.pos.x, g.player.pos.z) > 16 || Math.abs(g.player.pos.y - Y) > 2) return;                      // only worth it when the player can see it
    this.start();
  }
  brain(id) { const b = g0(this.game, id); return b && b.ch.alive && !b.cmd && b.mode === 'idle' && b.ch.state === 'free' ? b : null; }
  order(b, c) { b.cmd = c; this.job.mine.set(b, c); }
  release(b) { if (b && b.cmd && b.cmd === this.job?.mine.get(b)) b.cmd = null; }
  end() { for (const b of this.job.mine.keys()) this.release(b); this.job = null; this.t = 170 + Math.random() * 120; }
  start() {
    const g = this.game, b = [this.brain('o_kai'), this.brain('o_pang')].filter(Boolean).sort((a, c) => a.ch.pos.length() - c.ch.pos.length())[0]; if (!b) return;
    const mine = g.player.seat, free = g.room.seats.filter((s) => !s.desk.broken && !s.desk.held && !s.desk.sitter && !s.chair.sitter && s.chair !== mine && g.furniture.seatOk(s) && s.pos.x > 0); if (!free.length) return;
    const s = one(free), d = s.desk.group.position.clone(), side = d.x < 3 ? 1 : -1, at = V(d.x + side * 0.64, Y, d.z), ch = b.ch; let T = 0, stage = 'walk', wang = null;
    const say = (c, k) => g.speech(c, one(LINES[k]));
    this.job = { left: 170, mine: new Map(), step: (dt) => {
      T += dt; if (!ch.alive) { this.end(); return; } if (b.mode === 'fight') return;
      if (stage === 'kick' && T > 0.45) {
        const B = s.desk.body; if (!s.desk.held && !s.desk.broken && ch.pos.distanceTo(d) < 1.6) { B.wakeUp(); B.setLinvel({ x: -side * 2.4, y: 2.4, z: 0.6 }, true); B.setAngvel({ x: 0.8, y: 0.6, z: side * 7 }, true); g.audio.thud(); this.count++; } say(ch, 'kick'); stage = 'stand'; T = 0;
        wang = this.brain2('wang'); if (wang) this.order(wang, { go: () => ch.pos, near: 1.25, run: true, face: () => ch.pos });
      } else if (stage === 'stand' && T > 2.2 && !this.job.brag) { this.job.brag = true; say(ch, 'brag'); }
      else if (stage === 'stand' && wang && wang.ch.pos.distanceTo(ch.pos) < 1.9 && T > 3) { say(wang.ch, 'stop'); this.order(b, { face: () => wang.ch.pos }); stage = 'told'; T = 0; }
      else if (stage === 'stand' && T > 12) { say(ch, 'bye'); leave(); }
      else if (stage === 'told' && T > 2.6) { say(ch, 'sorry'); leave(); }
      else if (stage === 'gone' && T > 5) { this.release(wang); if (T > 40 || ch.pos.y < Y - 2) this.end(); }
    } };
    const leave = () => { stage = 'gone'; T = 0; this.order(b, { go: V(18, 0, -4), near: 1 }); };
    this.order(b, { go: at, near: 0.45, then: () => { stage = 'kick'; T = 0; ch.facing = Math.atan2(d.x - ch.pos.x, d.z - ch.pos.z); ch.play('Push', 0.1, 1.6); this.order(b, { face: () => d }); } });
  }
  brain2(id) { const b = g0(this.game, id); return b && b.ch.alive && !b.cmd && b.mode === 'idle' && Math.hypot(b.ch.pos.x, b.ch.pos.z) < 14 && Math.abs(b.ch.pos.y - Y) < 2 ? b : null; }          // may still be sitting
}
const g0 = (g, id) => g.brains.find((b) => b.ch.id === id);
