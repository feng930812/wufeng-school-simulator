// Classmate brain: idle life (wander, chat, sit, dance) -> fight when provoked.
import * as THREE from 'three';
import { Follower } from './nav.js';
import { ROOM } from './classroom.js';
import { on4F, inOurRoom } from './xiangyang.js';
import { CAST, TEACH } from './cast.js';
import { FACULTY } from './timetable.js';
import { palms } from './kungfu.js';

const LINES = {
  idle: ['欸 下一節是什麼課？', '好想睡…', '數學小考你有讀嗎', '中午吃什麼', '我手機還在手機袋裡', '老師等下會不會來', '昨天那場球賽你有看嗎', '欸借我抄一下',
    '實習課的報告寫了沒', '福利社還有麵包嗎', '好熱喔 冷氣咧', '電風扇開最強啦', '今天誰值日生', '統測還有幾天…', '我昨天打到三點', '等下去打球？',
    '教官今天好像心情不好', '我的水壺咧', '外掃區好遠喔', '週會又要站很久'],
  angry: ['你是在哈囉？', '找死喔！', '來啊！', '你完了', '別跑！', '敢打我？', '你很敢喔', '欠揍是不是', '放學別走！', '你給我記住'],
  hurt: ['痛欸！', '靠！', '嗚…', '幹嘛啦', '欸很痛耶', '我要跟老師講！', '你玩真的喔'],
  down: ['我投降…', '不玩了…', '好啦好啦你贏', '叫救護車…', '我只是路過…', '我會記住你的…'],
  win: ['就這樣？', '還要嗎？', '下次別亂來', '弱', '回去多練練', '這就是實力'],
  talk: ['哈哈哈真的假的', '你很煩欸', '好啦好啦', '我跟你說一件事…', '欸你看他', '放學去吃雞排？', '你作業寫了沒', '上次那個梗笑死',
    '你有看到隔壁班那個嗎', '週末要不要去台中', '你機車考到了沒', '我媽又在念了', '畢業旅行要去哪', '欸借我五十', '笑死', '真的假的啦'],
};
let extra = null;
export const setVoices = (f) => { extra = f; };       // (who, situation) -> lines that exist only as recordings
const pickOf = (a) => a[Math.random() * a.length | 0];
const weigh = (o) => { let r = Math.random() * Object.values(o).reduce((a, b) => a + b, 0); for (const [k, w] of Object.entries(o)) if ((r -= w) <= 0) return k; return Object.keys(o)[0]; };
export const say = (k, who) => { const own = CAST[who]?.[k]; if (own && Math.random() < 0.8) return pickOf(own); const x = extra?.(who, k) || [], a = x.length && Math.random() < 0.6 ? x : LINES[k]; return a[Math.random() * a.length | 0]; };

const g0out = (b) => !b.game.nav?.indoor(b.ch.pos);
export class Brain {
  constructor(game, ch, temper = 0.5) {
    this.game = game; this.ch = ch; this.temper = temper;   // 0 calm .. 1 hot-headed
    this.mode = 'idle'; this.t = Math.random() * 3; this.goal = null;
    this.target = null; this.anger = 0; this.cool = 0; this.thinkT = 0;
    this.strafe = Math.random() < .5 ? 1 : -1;
    this.follow = new Follower(); ch.brain = this;
    const R = this.role = CAST[ch.id] || null;
    if (R) { this.temper = R.temper; this.seat = game.room.seats[R.seat]; game.furniture.owner.set(this.seat, ch); this.act = null; this.skill = R.skill; if (R.hp) ch.hp = ch.maxHp = R.hp; if (R.power) ch.power = R.power; }
    this.special = false; this.inClass = false;
    ch.onHurt = (from, dmg, blocked) => {
      if (from && from !== ch) this.provoke(from, 1);
      if (!blocked && Math.random() < .5) game.speech(ch, say('hurt', ch.id));
    };
    ch.onDown = () => { this.leave(); game.speech(ch, say('down', ch.id)); this.mode = 'down'; this.target = null; this.anger = 0; };
  }

  // unit direction toward goal along a nav path (falls back to door routing / straight line)
  towards(goal, dt) {
    const g = this.game, ch = this.ch, via = g.qf?.via(ch.pos, goal);            // stairs and rooms of 向陽樓 and 晴峰樓
    if (via?.nav) goal = via.nav; else if (via) { const d = via.clone().sub(ch.pos); d.y = 0; return d.lengthSq() < 1e-6 ? d : d.normalize(); }
    let w = g.nav ? this.follow.steer(g.nav, ch.pos, goal, dt) : null;
    if (!w) w = goal;
    const d = w.clone().sub(ch.pos); d.y = 0;
    if (d.lengthSq() < 1e-6) return d;
    d.normalize();
    // outside the nav grid: feel ahead for trunks / walls and slide around them
    if (this.feelT > 0) this.feelT -= dt;
    if (g.nav && !g.nav.indoor(ch.pos) && (this.feelT > 0 || !(this.follow.opts?.length && Math.hypot(ch.vel.x, ch.vel.z) > 0.4))) {
      const clear = (v) => {
        const side = new THREE.Vector3(v.z, 0, -v.x).multiplyScalar(0.3), o = ch.pos.clone().setY(ch.pos.y + 0.9);
        return !g.rayStatic(o, v, 1.3) && !g.rayStatic(o.clone().add(side), v, 1.1) && !g.rayStatic(o.clone().sub(side), v, 1.1);
      };
      if (!clear(d)) {
        if (this.avoidSide === undefined || Math.random() < 0.02) this.avoidSide = Math.random() < .5 ? 1 : -1;
        for (const a of [0.6, 1.1, 1.6]) {
          for (const sgn of [this.avoidSide, -this.avoidSide]) {
            const v = d.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a * sgn);
            if (clear(v)) { this.avoidSide = sgn; return v; }
          }
        }
      }
    }
    return d;
  }

  classTime(on) {
    if (this.outdoor) return;          // other classes' students cutting class out on the avenue
    this.inClass = on; if (this.role) { this.act = null; if (this.gym && !this.keepGym) this.gym = null; this.mineT = 0; }
    const ch = this.ch;
    if (on) { this.goal = null; this.talking = null; if (ch.state === 'dance') ch.setState('free'); }
    else if (ch.state === 'sit') this.t = Math.random() * 3;        // stand up a moment after the bell
    if (!on && this.role && this.game.schedule.pe && this.game.room.peSpot && Math.random() < 0.65) this.act = { k: 'hall', t: 130, rest: 130, goal: this.game.room.peSpot.clone().add(new THREE.Vector3(Math.random() * 5 - 2.5, 0, 1.5 + Math.random() * 4)) };
  }
  pickSeat() {
    const g = this.game, ch = this.ch;
    let c = g.schedule?.seatOf.get(this);
    if (!c || c.broken || c.held || (c.sitter && c.sitter !== ch) || (c.claimed && c.claimed !== ch)) {
      c = g.room.seats.map((st) => st.chair).filter((x) => !x.broken && !x.held && !x.sitter && !x.claimed)
        .sort((a, b) => ch.pos.distanceTo(a.group.position) - ch.pos.distanceTo(b.group.position))[0];
    }
    if (c) { this.seatGoal = c; c.claimed = ch; this.t = 25; }
  }

  provoke(who, amount) {
    if (this.ch.state === 'down' || who === this.ch || this.cmd?.safe) return;
    this.anger += amount * (0.6 + this.temper);
    if (this.target !== who && this.anger > 0.5) {
      this.target = who; this.mode = 'fight'; this.cool = 18;
      if (Math.random() < .7) this.game.speech(this.ch, say('angry', this.ch.id));
    }
  }

  update(dt) {
    const ch = this.ch, g = this.game;
    const input = { move: new THREE.Vector3(), run: false };
    this.t -= dt; this.thinkT -= dt;
    if (ch.state === 'down') {
      if (ch.downT > 9) { ch.revive(0.7); this.mode = 'idle'; this.t = 2; }
      ch.update(dt, input); return;
    }
    if (this.cmd && this.mode !== 'fight') { this.command(dt, input); ch.update(dt, input); return; }
    if (ch.state === 'ride' && (this.mode === 'fight' || this.inClass)) { ch.dismount(); this.bike = null; }
    if (this.mode === 'fight') { this.hoop = null; this.vend = null; this.leave(); }
    if (this.gym && this.mode !== 'fight') { this.gymIdle(dt, input); return; }
    if (this.mode === 'fight') this.fight(dt, input); else if (this.role) this.life(dt, input); else this.idle(dt, input);
    ch.update(dt, input);
  }
  // badminton regulars in 活動中心: play when there is a match, otherwise wait by the court
  gymIdle(dt, input) {
    const ch = this.ch, g = this.game;
    if (this.match) { ch.update(dt, this.match.aiInput(this, dt)); return; }
    if (ch.state === 'sit') { ch.standUp(); ch.update(dt, input); return; } ch.poser.set(null);
    const d = this.gym.clone().sub(ch.pos); d.y = 0;
    if (d.length() > 0.6) { if (ch.state === 'dance') ch.setState('free'); input.move.copy(this.towards(this.gym, dt)).multiplyScalar(0.8); input.run = d.length() > 12; }
    else {
      const p = g.player, near = p.pos.distanceTo(ch.pos) < 7, want = near ? Math.atan2(p.pos.x - ch.pos.x, p.pos.z - ch.pos.z) : (this.gymSide ?? 1) * -Math.PI / 2;
      let k = want - ch.facing; k = Math.atan2(Math.sin(k), Math.cos(k)); ch.facing += k * Math.min(1, dt * 4);
      if (this.t <= 0) { this.t = 9 + Math.random() * 8; if (near && this.host) g.speech(ch, ['要不要打一場？', '來打羽球啦', '缺一個人欸', '你會殺球嗎'][Math.random() * 4 | 0]); }
    }
    ch.update(dt, input);
  }
  // ---- scripted by the story: cmd = { go: Vector3 | () => Vector3, run, near, wait (metres: stop until the player is this close), face: () => Vector3,
  //      sit: true (own seat), pose, talk: true (talking gestures), then: () => void (once, on arrival), safe: true (cannot be provoked) }
  command(dt, input) {
    const ch = this.ch, g = this.game, c = this.cmd, p = g.player; this.leave();
    if (c.sit) { this.sitDown(dt, input); if (ch.state === 'sit') { ch.poser.set(c.pose || null); if (c.then) { const f = c.then; c.then = null; f(); } } return; }
    if (ch.state === 'sit') { ch.standUp(); return; } if (ch.state === 'dance') ch.setState('free');
    const go = typeof c.go === 'function' ? c.go() : c.go, d = go ? go.clone().sub(ch.pos) : new THREE.Vector3(); if (Math.abs(d.y) < 1.4) d.y = 0;
    let face = c.face?.();
    if (go && d.length() > (c.near || 0.55)) {
      // the player may run ahead: then catch up instead of waiting
      const gap = p.pos.distanceTo(ch.pos), ahead = Math.hypot(p.pos.x - go.x, p.pos.z - go.z) < Math.hypot(ch.pos.x - go.x, ch.pos.z - go.z) - 2;
      if (c.wait && gap > c.wait && !ahead) { face = p.pos; if ((this.callT = (this.callT ?? 2) - dt) < 0) { this.callT = 7; g.speech(ch, pickOf(c.call || ['快一點啦！', '這邊這邊', '跟上啊'])); } }
      else { input.move.copy(this.towards(go, dt)); input.run = !!c.run && (ahead || !(c.wait && gap > c.wait * 0.6)); ch.poser.set(null); this.unstick(dt); return; }
    } else if (c.then) { const f = c.then; c.then = null; f(); }
    ch.poser.set(c.pose || null);
    if (face) this.turn(face, dt);
    if (c.talk && ch.state === 'free' && ch.curName !== 'Talk') ch.play('Talk', 0.3);
  }
  turn(at, dt, sp = 5) { const ch = this.ch; let k = Math.atan2(at.x - ch.pos.x, at.z - ch.pos.z) - ch.facing; k = Math.atan2(Math.sin(k), Math.cos(k)); ch.facing += k * Math.min(1, dt * sp); }
  // wants to move but does not: let the furniture pass for a moment
  unstick(dt) { const ch = this.ch; if (ch.state === 'free' && Math.hypot(ch.vel.x, ch.vel.z) > 0.5) { const q = ch.pos; if (this.at0 && q.distanceTo(this.at0) < 0.25) { this.stuck0 = (this.stuck0 || 0) + dt; if (this.stuck0 > (g0out(this) ? 0.35 : 0.9)) { ch.through = 1.2; this.feelT = 1.2; this.stuck0 = 0; } } else { this.at0 = q; this.stuck0 = 0; } } }
  // drop whatever was being done
  leave() { this.ch.poser.set(null); if (this.job) { if (this.ch.held === this.job.p) this.ch.drop(); this.job.p.fixer = null; this.job = null; } if (this.seatGoal) { this.seatGoal.claimed = null; this.seatGoal = null; } }

  // ---- putting furniture back on its feet
  fix(p, line) { if (this.job) return; this.job = { p, t: 25 }; p.fixer = this.ch; if (line) this.game.speech(this.ch, line); }
  tidy(dt, input) {
    const ch = this.ch, F = this.game.furniture, J = this.job, p = J.p, quit = () => { if (ch.held === p) ch.drop(); p.fixer = null; this.job = null; };
    if (p.broken || p.sitter || p.held && p.holder !== ch || (J.t -= dt) < 0) { quit(); return; }
    if (p.placing) return; if (J.done) { quit(); return; }
    if (ch.state === 'sit') { ch.standUp(); return; } ch.poser.set(null);
    if (ch.state !== 'free') { if (J.lift && ch.state === 'pick' && ch.stateT > 0.25) { J.lift = false; J.done = true; F.put(p); } return; }
    const h = F.home(p), t = p.body.translation(), far = Math.hypot(t.x - h.x, t.z - h.z) > 1.1, goal = ch.held === p ? new THREE.Vector3(h.x, ROOM.Y, h.z) : new THREE.Vector3(t.x, ROOM.Y, t.z), d = Math.hypot(goal.x - ch.pos.x, goal.z - ch.pos.z);
    if (d < 1.05) {
      this.turn(goal, 1);
      if (ch.held === p) { ch.held = null; J.done = true; ch.setState('pick'); ch.play('PickUp', 0.1, 1.6); F.put(p); }
      else if (far) { if (ch.held) ch.drop(); ch.pick(p); }
      else { J.lift = true; ch.setState('pick'); ch.play('PickUp', 0.1, 1.5); }
      return;
    }
    input.move.copy(this.towards(goal, dt)); if (J.hurry) input.run = d > 3; this.unstick(dt);
  }

  // ---- one's own seat: put it in order, walk there, sit down. Returns true once seated
  sitDown(dt, input) {
    const ch = this.ch, g = this.game, F = g.furniture, S = this.seat, c = S.chair, who = c.sitter;
    if (this.job) { this.tidy(dt, input); return false; }
    if (ch.state === 'sit') {
      if (ch.seat !== c) { ch.standUp(); return false; }
      const p = F.todo(S); this.deskT = p && F.still(p) ? (this.deskT || 0) + dt : 0; if (this.deskT < 1.2) return true;      // the desk in front of them went over: get up and fix it
      this.deskT = 0; ch.standUp(); return false;
    }
    if (ch.state === 'dance') ch.setState('free'); if (ch.state !== 'free') return false; if (ch.held) ch.drop();
    const far = Math.hypot(S.pos.x - ch.pos.x, S.pos.z - ch.pos.z) + (Math.abs(S.pos.y - ch.pos.y) > 1.5 ? 50 : 0), nag = (l) => { if (far < 3 && (this.mineT = (this.mineT || 0) - dt) < 0) { this.mineT = 6; g.speech(ch, typeof l === 'function' ? l() : l); } };
    if (far < 4 || this.inClass && far < 9) {
      const p = F.todo(S); if (p) { this.fix(p, p === c ? '誰動我的椅子…' : '我的桌子怎麼倒了'); this.job.hurry = true; return false; }
      if (c.broken) { const n = F.spare(S); if (n) { g.speech(ch, '我的椅子壞了，搬一張來坐'); this.fix(n); } else nag('沒有椅子了，我站著好了'); if (!n && far < 1) return false; if (n) return false; }
    }
    if (who && who !== ch) { nag(who.isPlayer ? () => ['欸，這是我的位子', '你的位子在旁邊啦', '可以還我嗎？要上課了', '…我就站在這裡等'][Math.min(3, this.asked = (this.asked ?? -1) + 1) | 0] : '欸，這是我的位子'); if (far > 1.3) input.move.copy(this.towards(S.pos, dt)); else { this.turn(S.pos, dt); } return false; }
    if (c.held) { nag('椅子還我啦'); if (far > 1.6) input.move.copy(this.towards(S.pos, dt)); return false; }
    if (far < 0.78 && F.ok(c)) { this.asked = undefined; ch.sitOn(c); return false; }
    const side = ch.pos.x > S.pos.x ? 1 : -1, to = new THREE.Vector3(S.pos.x + side * 0.6, ROOM.Y, S.pos.z + 0.05);
    const near = Math.hypot(to.x - ch.pos.x, to.z - ch.pos.z) < 0.3; input.move.copy(near ? S.pos.clone().sub(ch.pos).setY(0).normalize() : this.towards(to, dt)); input.run = this.inClass && far > 6; this.unstick(dt); return false;
  }

  // ---- a school day of our own classmates
  life(dt, input) {
    const ch = this.ch, g = this.game, R = this.role, F = g.furniture, near = ch.pos.distanceTo(g.player.pos) < 14;
    this.lineT = (this.lineT ?? Math.random() * 8) - dt;
    if (this.inClass) {
      if (!this.sitDown(dt, input)) { ch.poser.set(null); return; }
      if (!this.act || (this.act.t -= dt) < 0) this.act = { k: weigh(R.cls), t: 25 + Math.random() * 30 };
      ch.poser.set(this.act.k);
      if (near && this.lineT < 0) { this.lineT = 18 + Math.random() * 30; if (this.act.k !== 'sleep' || Math.random() < .5) g.speech(ch, this.act.k === 'sleep' ? 'Zzz…' : pickOf(R.cls_)); }
      return;
    }
    if (this.job) { this.tidy(dt, input); return; }
    // a desk or chair lying around: good students put it back, whoever it belongs to
    if (R.good && (this.lookT = (this.lookT ?? Math.random() * 3) - dt) < 0 && ch.state !== 'ride' && !ch.held) {
      this.lookT = 2 + Math.random() * 2; const p = g.nav.indoor(ch.pos) && F.anyTodo(ch.pos, R.brk.read ? 2.5 : 9);
      if (p) { this.fix(p, Math.random() < .5 ? pickOf(['誰撞倒的啦，扶起來', '桌椅要排好', '我來扶', '又倒了…']) : null); return; }
    }
    if (this.bike && this.rideIdle(dt, input) || this.hoop && this.hoopIdle(dt, input) || this.vend && this.thirstIdle(dt, input)) return;
    const A = this.act;
    if (!A || (A.t -= dt) < 0) {
      let k = weigh(R.brk); if (k === A?.k && k !== 'read' && Math.random() < .5) k = weigh(R.brk);
      if (k === 'court' && g.schedule.left < 90) k = 'write'; if (this.home0) k = 'write';
      this.act = { k, t: { read: 90, game: 80, court: 400, chat: 18 + Math.random() * 16, meixin: 30, hall: 25, patrol: 25 }[k] || 35 };
      if (k === 'court') { const c = g.room.courts[1]; this.gymSide = -1; this.gym = new THREE.Vector3(c.cx - 3.6, 0, c.cz); this.host = true; g.speech(ch, '我去活動中心打球，要的人跟我來'); }
      if (k === 'chat') this.act.who = this.mate(); if (k === 'meixin') this.act.who = g.chars.find((c) => c.id === 'meixin' && c.alive);
      if ((k === 'chat' || k === 'meixin') && !this.act.who) this.act = { k: 'patrol', t: 8 }; return;
    }
    if (['read', 'phone', 'game', 'write'].includes(A.k)) {
      if (!this.sitDown(dt, input)) { ch.poser.set(null); return; }
      ch.poser.set(A.k); if (near && this.lineT < 0) { this.lineT = 16 + Math.random() * 25; g.speech(ch, say('idle', ch.id)); } return;
    }
    if (ch.state === 'sit') { ch.standUp(); return; } if (ch.state !== 'free') return;
    if (A.who) {                                         // stand with somebody and talk
      const o = A.who; if (!o.alive || o.brain?.mode === 'fight' || o.pos.distanceTo(ch.pos) > 20) { A.t = 0; return; }
      const d = o.pos.sub(ch.pos); d.y = 0; ch.poser.set(null);
      if (d.length() > 1.25) { input.move.copy(d.length() < 2 ? d.normalize() : this.towards(o.pos, dt)).multiplyScalar(0.85); this.unstick(dt); return; }
      this.turn(o.pos, dt); if (ch.curName !== 'Talk') ch.play('Talk', 0.3);
      if (near && this.lineT < 0) {
        this.lineT = 4 + Math.random() * 4; const me = Math.random() < .55, sp = me || o.isPlayer ? ch : o;
        if (A.k === 'meixin') g.speech(sp, sp === ch ? pickOf(['美心，等等一起去合作社嗎？', '這題我可以教你', '你今天髮型很好看', '你喝什麼？我去買']) : pickOf(['好啊，等我寫完這題', '謝謝你，威宏', '呵呵，你很好笑欸', '你筆記可以借我看嗎？']));
        else g.speech(sp, say(Math.random() < .7 ? 'talk' : 'idle', sp.id));
      }
      return;
    }
    ch.poser.set(null);                                     // strolling
    if (!A.goal) { A.goal = A.k === 'hall' ? new THREE.Vector3(5.7, ROOM.Y, -14 + Math.random() * 28) : g.randomPoint(true); A.rest = 2 + Math.random() * 5; if (Math.random() < .12) { const b = [...g.phys.props.values()].find((x) => x.kind === 'vending' && !x.broken); if (b && ch.hp < ch.maxHp * 0.6) { this.vend = b; this.t = 40; } } }
    const d = A.goal.clone().sub(ch.pos); if (Math.abs(d.y) < 1.4) d.y = 0;
    if (d.length() > 0.5) { input.move.copy(this.towards(A.goal, dt)).multiplyScalar(0.8); this.unstick(dt); } else if ((A.rest -= dt) < 0) { A.goal = null; if (near && Math.random() < .4) g.speech(ch, say('idle', ch.id)); }
  }
  mate() { const ch = this.ch, l = this.game.chars.filter((c) => c !== ch && c.alive && CAST[c.id] && c.brain?.mode !== 'fight' && c.pos.distanceTo(ch.pos) < 9 && Math.abs(c.pos.y - ch.pos.y) < 1); return l.length ? pickOf(l) : null; }

  // shoot some hoops: fetch a ball, walk to a spot in front of a ring, shoot, repeat a few times
  hoopIdle(dt, input) {
    const ch = this.ch, g = this.game, H = this.hoop;
    if (this.inClass || this.shots <= 0 || this.t <= 0) { if (ch.held?.kind === 'ball') ch.drop(); this.hoop = null; return false; }
    if (ch.state === 'dance' || ch.state === 'sit') { ch.state === 'sit' ? ch.standUp() : ch.setState('free'); return true; }
    if (ch.state !== 'free') return true;
    if (ch.held?.kind !== 'ball') {
      if (ch.held) ch.drop();
      if (!this.ball || this.ball.held || this.ball.broken) {
        this.ball = [...g.phys.props.values()].filter((p) => p.kind === 'ball' && !p.held && p.group.position.distanceTo(ch.pos) < 40)
          .sort((a, b) => a.group.position.distanceTo(ch.pos) - b.group.position.distanceTo(ch.pos))[0];
        if (!this.ball) { this.hoop = null; return false; }
      }
      const bp = this.ball.group.position;
      if (Math.hypot(bp.x - ch.pos.x, bp.z - ch.pos.z) < 1.0) { ch.pick(this.ball); this.ball = null; this.spot = null; }
      else input.move.copy(this.towards(bp.clone(), dt)).multiplyScalar(0.9);
      return true;
    }
    if (!this.spot) {
      const a = (Math.random() - 0.5) * 1.6, r = 2.5 + Math.random() * 4, f = H.dir, c = Math.cos(a) * r, s = Math.sin(a) * r;
      this.spot = new THREE.Vector3(H.x + f.x * c - f.z * s, 0, H.z + f.z * c + f.x * s);
    }
    const d = this.spot.clone().sub(ch.pos); d.y = 0;
    if (d.length() > 0.4) { input.move.copy(this.towards(this.spot, dt)).multiplyScalar(0.8); return true; }
    const want = Math.atan2(H.x - ch.pos.x, H.z - ch.pos.z);
    let k = want - ch.facing; k = Math.atan2(Math.sin(k), Math.cos(k)); ch.facing += k * Math.min(1, dt * 6);
    if (Math.abs(k) < 0.1) { ch.throwHeld(); this.shots--; this.spot = null; if (Math.random() < 0.3) g.speech(ch, ['看我的', '三分！', '空心！', '欸傳球啦'][Math.random() * 4 | 0]); }
    return true;
  }
  // hurt: walk to the vending machine, buy a drink, drink it
  thirstIdle(dt, input) {
    const ch = this.ch, g = this.game, vm = this.vend;
    if (this.inClass || vm.broken || this.t <= 0) { this.vend = null; return false; }
    if (ch.state !== 'free') return true;
    if (ch.held?.kind === 'drink') { g.drink(ch); this.vend = null; return true; }
    if (ch.held) ch.drop();
    const f = vm.vendFront, d = Math.hypot(f.x - ch.pos.x, f.z - ch.pos.z);
    if (d > 0.8) { input.move.copy(this.towards(f.clone(), dt)).multiplyScalar(0.85); return true; }
    const t = vm.body.translation();
    ch.pick(g.spawnDrink(new THREE.Vector3(t.x, 0.35, t.z + 0.55)));
    return true;
  }
  // go for a ride on a bike from the rack, then park it somewhere on campus
  rideIdle(dt, input) {
    const ch = this.ch, g = this.game, b = this.bike;
    if (!b || b.broken || b.held || (b.sitter && b.sitter !== ch)) { if (ch.state === 'ride') ch.dismount(); this.bike = null; if (b) b.claimed = null; return false; }
    if (ch.state !== 'ride') {
      const bp = b.group.position, d = Math.hypot(bp.x - ch.pos.x, bp.z - ch.pos.z);
      if (this.t <= 0) { b.claimed = null; this.bike = null; return false; }
      if (d < 1.3 && ch.state === 'free') {
        if (ch.mount(b)) { b.claimed = null; this.rideGoal = g.room.ridePoints[Math.random() * g.room.ridePoints.length | 0].clone(); this.t = 40; g.speech(ch, ['騎一圈', '借騎一下', '衝啊'][Math.random() * 3 | 0]); }
      } else input.move.copy(this.towards(bp.clone(), dt)).multiplyScalar(0.8);
      return true;
    }
    const d = this.rideGoal.clone().sub(ch.pos); d.y = 0;
    if (d.length() < 2.5 || this.t <= 0) { ch.dismount(); this.bike = null; this.t = 2; return false; }
    input.move.copy(this.towards(this.rideGoal, dt)); input.run = false;
    return true;
  }

  idle(dt, input) {
    const ch = this.ch, g = this.game;
    if (this.inClass && !this.seatGoal) {
      if (ch.state === 'sit') { if (Math.random() < dt * 0.02) g.speech(ch, ['好想睡…', '（偷滑手機）', '這題好難', '欸借我橡皮擦'][Math.random() * 4 | 0]); return; }
      if (ch.state === 'free') this.pickSeat();
    }
    if (this.bike && this.rideIdle(dt, input)) return;
    if (this.hoop && this.hoopIdle(dt, input)) return;
    if (this.vend && this.thirstIdle(dt, input)) return;
    // react to nearby violence: someone getting hit near me / thrown objects
    if (this.t <= 0) {
      const r = Math.random();
      if (!this.vend && !this.inClass && ch.state === 'free' && ch.hp < ch.maxHp * 0.5 && g.spawnDrink) {
        const vm = [...g.phys.props.values()].find((p) => p.kind === 'vending' && !p.broken);
        if (vm && ch.pos.distanceTo(vm.vendFront) < 50) { this.vend = vm; this.t = 40; this.goal = null; this.hoop = null; g.speech(ch, '好渴…去買個飲料'); return; }
      }
      if (r > 0.94 && !this.inClass && ch.state === 'free' && g.room.hoops && ch.pos.distanceTo(g.room.hoops[0]) < 45) {
        this.hoop = [...g.room.hoops].sort((a, b) => a.distanceTo(ch.pos) - b.distanceTo(ch.pos))[Math.random() * 2 | 0]; this.shots = 3 + (Math.random() * 4 | 0); this.t = 45;
        this.goal = null; this.talking = null; return;
      }
      if (r < 0.06 && !this.inClass && ch.state === 'free' && !ch.held) {
        const bikes = [...g.phys.props.values()].filter((p) => p.kind === 'bike' && !p.broken && !p.held && !p.sitter && !p.claimed && p.group.position.distanceTo(ch.pos) < 40);
        const b = bikes.sort((a, c) => a.group.position.distanceTo(ch.pos) - c.group.position.distanceTo(ch.pos))[0];
        if (b) { this.bike = b; b.claimed = ch; this.goal = null; this.talking = null; this.t = 40; return; }
      }
      if (ch.state === 'dance') { if (r < .5) ch.setState('free'); }
      if (ch.state === 'sit') { if (r < .45 && !this.inClass) { ch.standUp(); this.t = 1.2; return; } this.t = 4 + Math.random() * 6; if (r > .8) g.speech(ch, say('idle', ch.id)); return; }
      if (r < 0.25 && !this.outdoor) {
        const seats = g.room.seats.map((st) => st.chair).filter((c) => !c.broken && !c.held && !c.sitter && !c.claimed);
        const near = seats.sort((a, b) => ch.pos.distanceTo(a.group.position) - ch.pos.distanceTo(b.group.position))[Math.random() * 3 | 0];
        if (near) { this.seatGoal = near; near.claimed = ch; this.goal = null; this.talking = null; this.t = 12; return; }
      }
      if (r < 0.5) { this.goal = this.outdoor ? g.campusPoint() : g.randomPoint(); this.t = this.goal.y < -1 ? 75 : 6 + Math.random() * 6; this.talking = null; }
      else if (r < 0.7) {
        const mates = g.chars.filter((c) => c !== ch && c.alive && c.pos.distanceTo(ch.pos) < 5);
        if (mates.length) { this.talking = mates[Math.random() * mates.length | 0]; this.goal = null; this.t = 5 + Math.random() * 5; g.speech(ch, say(Math.random() < .5 ? 'talk' : 'idle', ch.id)); }
        else this.t = 2;
      } else if (r < 0.78) { ch.dance(); this.goal = null; this.t = 5; }
      else { this.goal = null; this.t = 3 + Math.random() * 4; if (Math.random() < .3) g.speech(ch, say('idle', ch.id)); }
    }
    if (this.seatGoal) {
      const c = this.seatGoal; const cp = c.group.position.clone();
      // approach from behind the chair (the side away from the desk)
      const r = c.body.rotation(); const back = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)); back.y = 0; back.normalize();
      const appr = cp.clone().addScaledVector(back, 0.55);
      const d = appr.sub(ch.pos); d.y = 0;
      const near = Math.hypot(cp.x - ch.pos.x, cp.z - ch.pos.z);
      if (c.broken || c.held || c.sitter || this.t <= 0) { c.claimed = null; this.seatGoal = null; }
      else if (d.length() < 0.35 || near < 1.2) { c.claimed = null; this.seatGoal = null; if (ch.sitOn(c)) this.t = 8 + Math.random() * 10; }
      else input.move.copy(this.towards(ch.pos.clone().add(d), dt)).multiplyScalar(0.6);
      return;
    }
    if (this.goal) {
      const d = this.goal.clone().sub(ch.pos); d.y = 0;
      if (d.length() < 0.5) { this.goal = null; this.t = Math.min(this.t, 2); }
      else input.move.copy(this.towards(this.goal, dt)).multiplyScalar(0.8);
      // stuck detection
      if (Math.hypot(ch.vel.x, ch.vel.z) < 0.2 && this.stuckT !== undefined) { this.stuckT += dt; if (this.stuckT > 1.5) { this.goal = this.outdoor ? g.campusPoint() : g.randomPoint(); this.stuckT = 0; } }
      else this.stuckT = 0;
    } else if (this.talking && this.talking.alive && ch.state === 'free') {
      const d = this.talking.pos.sub(ch.pos); d.y = 0;
      if (d.length() > 1.3) input.move.copy(d.normalize()).multiplyScalar(0.7);
      else {
        const want = Math.atan2(d.x, d.z); let k = want - ch.facing; k = Math.atan2(Math.sin(k), Math.cos(k)); ch.facing += k * Math.min(1, dt * 4);
        if (ch.curName !== 'Talk') ch.play('Talk', 0.3);
      }
    }
  }

  fight(dt, input) {
    const ch = this.ch, g = this.game, tg = this.target;
    if (this.role?.kungfu && tg) { palms(this, dt, input); return; }
    if (this.seatGoal) { this.seatGoal.claimed = null; this.seatGoal = null; }
    if (ch.state === 'sit') { ch.standUp(true); return; }
    this.cool -= dt;
    if (!tg || !tg.alive || this.cool <= 0) {
      if (tg && !tg.alive) g.speech(ch, say('win', ch.id));
      this.mode = 'idle'; this.target = null; this.anger = 0; ch.guard(false); this.t = 2; return;
    }
    const d = tg.pos.sub(ch.pos), storey = Math.abs(d.y) > 1.5; d.y = 0;
    const dist = d.length() + (storey ? 20 : 0); let dir = d.clone().normalize();
    input.face = Math.atan2(dir.x, dir.z);
    if (dist > 1.6) {                                       // not in melee range yet
      if (ch.state === 'guard') ch.guard(false);
      if (ch.held && ch.state === 'free' && dist > 2.5 && dist < 7 && this.thinkT <= 0) {
        ch.facing = input.face; ch.throwHeld(); this.thinkT = 1.5; return;
      }
      if (!ch.held && ch.state === 'free' && this.thinkT <= 0 && dist > 2.2) {
        this.thinkT = 0.8;
        if (Math.random() < 0.3 * (0.5 + this.temper)) { const prop = g.nearestPickable(ch.pos, 1.3); if (prop) { ch.pick(prop); return; } }
      }
      input.move.copy(this.towards(tg.pos, dt)); input.run = dist > 3.5;   // around desks / via doors
      return;
    }
    const reach = ch.held ? 1.45 : 1.05;
    if (dist > reach) {
      if (ch.state === 'guard') ch.guard(false);
      input.move.copy(dir); input.run = dist > 3.5;
    } else {
      // in range: attack / guard / circle
      if (this.thinkT <= 0) {
        this.thinkT = 0.25 + Math.random() * 0.45;
        const tgAttacking = tg.state === 'attack' && tg.stateT < 0.15;
        const r = Math.random();
        if (tgAttacking && r < 0.45) { ch.guard(true); this.guardT = 0.6; }
        else if (r < 0.62 + this.temper * 0.2) { ch.guard(false); ch.facing = input.face; ch.attack(); }
        else if (r < 0.72 && ch.stamina > 40) { ch.guard(false); ch.roll(new THREE.Vector3(-dir.z * this.strafe, 0, dir.x * this.strafe)); }
        else { this.strafe = -this.strafe; }
      }
      if (ch.state === 'guard') { this.guardT -= dt; if (this.guardT <= 0) ch.guard(false); }
      if (ch.state === 'free') { input.lock = true; input.move.set(-dir.z * this.strafe, 0, dir.x * this.strafe).multiplyScalar(0.25); if (dist < 0.75) input.move.addScaledVector(dir, -0.6); }
      else if (ch.state === 'guard') input.move.set(0, 0, 0);
    }
  }
}

// 教官: at the desk in 學務處 (晴峰樓 1F), now and then on patrol; hunts the player while the trouble meter is high.
export class TeacherBrain extends Brain {
  constructor(game, ch) {
    super(game, ch, 0.8);
    this.special = true; this.desk = game.qf.officer; this.home = this.desk; this.roundT = 100;
    ch.onHurt = (from, dmg, blocked) => { if (from && from.isPlayer) game.addHeat(3); if (!blocked && Math.random() < .4) game.speech(ch, ['你好大的膽子！', '還敢還手？', '記你大過！'][Math.random() * 3 | 0]); };
    ch.onDown = () => { game.teacherDown(); this.mode = 'down'; this.target = null; };
  }
  update(dt) {
    const ch = this.ch, g = this.game;
    const input = { move: new THREE.Vector3(), run: false };
    this.t -= dt; this.thinkT -= dt;
    if (ch.state === 'down') { if (ch.downT > 20) { ch.revive(1); this.mode = 'idle'; } ch.update(dt, input); return; }
    // a story command does not stop him from fighting back; only a story dialogue does, because the player cannot move then
    const p = g.player, hold = g.story?.active && g.story.talking;
    if (hold) ch.guard(false);
    if (!hold && (g.stars() >= 2 || (this.mode === 'fight' && g.stars() >= 1)) && p.alive) {
      if (this.mode !== 'fight') { this.mode = 'fight'; this.target = p; g.speech(ch, ['那邊那個！給我站住！', '誰在教室打架！', '通通不要動！'][Math.random() * 3 | 0]); g.feed('<b style="color:#ff8080">王教官來了！</b>'); g.audio.whistle?.(); }
      this.target = p; this.cool = 99;
      this.fight(dt, input);
      if (input.move.lengthSq() > 0) input.run = true;
    } else {
      if (this.mode === 'fight' && !hold) { this.mode = 'idle'; ch.guard(false); g.speech(ch, '下次再讓我看到…'); }
      if (this.cmd) { this.command(dt, input); ch.update(dt, input); return; }
      if ((this.roundT -= dt) < 0) { this.home = this.home === this.desk ? pickOf([new THREE.Vector3(5.9, ROOM.Y, -9), new THREE.Vector3(18, 0, 30), new THREE.Vector3(18, 0, -20)]) : this.desk; this.roundT = this.home === this.desk ? 120 : 70; }
      const d = this.home.clone().sub(ch.pos); if (Math.abs(d.y) < 1.4) d.y = 0;
      if (d.length() > 0.7) { input.move.copy(this.towards(this.home, dt)).multiplyScalar(0.8); this.unstick(dt); } else if (p.pos.distanceTo(ch.pos) < 4) this.turn(p.pos, dt, 3);
    }
    ch.update(dt, input);
  }
}

// The teachers: whoever has the lesson (timetable.js) lectures; 紀停飛 waits in the gym; otherwise the staff room on 4F, or the badminton court.
export class LecturerBrain extends Brain {
  constructor(game, ch, o) {
    super(game, ch, 0);
    this.special = true; this.o = o; this.home = o.home; this.lineT = 5; this.skill = o.skill;
    this.desk = new THREE.Vector3(0.6, ROOM.Y + 0.12, -4.5);
    ch.onHurt = (from) => {
      if (from?.isPlayer) { game.addHeat(30); game.speech(ch, ['你竟敢打老師！？', '教官！！', '我要記你大過！'][Math.random() * 3 | 0]); }
    };
    ch.onDown = () => { game.feed(`<b style="color:#ff8080">你把${o.title}打趴了…教官暴怒中</b>`); game.addHeat(60); };
  }
  classTime(on) {
    const L = this.game.schedule.now, mine = on && L?.by === this.ch.id; this.inClass = mine; this.pe = !on && this.game.schedule.pe && L.by === this.ch.id; this.act = null; this.match?.end('🔔 上課了，比賽先暫停'); this.gym = null;
    if (mine) { this.game.lecturer = this.ch; this.game.speech(this.ch, this.o.open); }
    else if (!on && this.o.court && (Math.random() < 0.6 || this.o.always)) { const c = this.game.room.courts[1]; this.gymSide = 1; this.gym = new THREE.Vector3(c.cx + 3.6, 0, c.cz); this.host = true; }
  }
  update(dt) {
    const ch = this.ch, g = this.game;
    const input = { move: new THREE.Vector3(), run: false };
    this.t -= dt; this.thinkT -= dt;
    if (ch.state === 'down') { if (ch.downT > 15) ch.revive(1); ch.update(dt, input); return; }
    if (this.cmd) { this.command(dt, input); ch.update(dt, input); return; }
    if (this.gym && !this.inClass) { this.gymIdle(dt, input); return; }
    const goal = this.inClass ? this.desk : this.pe ? this.game.room.peSpot : this.home;
    const d = goal.clone().sub(ch.pos); if (Math.abs(d.y) < 1.4) d.y = 0;
    if (d.length() > 0.45) { input.move.copy(this.towards(goal, dt)).multiplyScalar(this.inClass ? 1 : 0.7); input.run = this.inClass && d.length() > 5; this.unstick(dt); }
    else if (this.pe && (this.t -= dt) < 0) { this.t = 9 + Math.random() * 8; if (g.player.pos.distanceTo(ch.pos) < 25) g.speech(ch, pickOf(FACULTY[ch.id].lines)); }
    else if (this.inClass) {
      input.face = 0; input.lock = true;
      let k = 0 - ch.facing; k = Math.atan2(Math.sin(k), Math.cos(k)); ch.facing += k * Math.min(1, dt * 4);
      if (ch.state === 'free' && ch.curName !== 'Talk') ch.play('Talk', 0.4);
      if (this.t <= 0) {
        this.t = 7 + Math.random() * 8;
        const z = Math.random() < .3 && g.brains.find((b) => b.role && b.ch.state === 'sit' && b.act?.k === 'sleep');        // wakes somebody up
        if (z) { g.speech(ch, `${z.ch.name}！不要睡了`); z.act = { k: 'listen', t: 20 }; setTimeout(() => g.speech(z.ch, '…我沒有睡'), 1500); } else g.speech(ch, pickOf(TEACH[ch.id] || FACULTY[ch.id]?.lines || TEACH.weiying));
      }
    }
    ch.update(dt, input);
  }
}
