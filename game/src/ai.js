// Classmate brain: idle life (wander, chat, sit, dance) -> fight when provoked.
import * as THREE from 'three';
import { Follower } from './nav.js';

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
export const say = (k, who) => { const x = extra?.(who, k) || [], a = x.length && Math.random() < 0.6 ? x : LINES[k]; return a[Math.random() * a.length | 0]; };

export class Brain {
  constructor(game, ch, temper = 0.5) {
    this.game = game; this.ch = ch; this.temper = temper;   // 0 calm .. 1 hot-headed
    this.mode = 'idle'; this.t = Math.random() * 3; this.goal = null;
    this.target = null; this.anger = 0; this.cool = 0; this.thinkT = 0;
    this.strafe = Math.random() < .5 ? 1 : -1;
    this.follow = new Follower();
    this.special = false; this.inClass = false;
    ch.onHurt = (from, dmg, blocked) => {
      if (from && from !== ch) this.provoke(from, 1);
      if (!blocked && Math.random() < .5) game.speech(ch, say('hurt', ch.id));
    };
    ch.onDown = () => { game.speech(ch, say('down', ch.id)); this.mode = 'down'; this.target = null; this.anger = 0; };
  }

  // unit direction toward goal along a nav path (falls back to door routing / straight line)
  towards(goal, dt) {
    const g = this.game, ch = this.ch;
    let w = g.nav ? this.follow.steer(g.nav, ch.pos, goal, dt) : null;
    if (!w) w = goal;
    const d = w.clone().sub(ch.pos); d.y = 0;
    if (d.lengthSq() < 1e-6) return d;
    d.normalize();
    // outside the nav grid: feel ahead for trunks / walls and slide around them
    if (g.nav && !g.nav.indoor(ch.pos) && !(this.follow.opts?.length && Math.hypot(ch.vel.x, ch.vel.z) > 0.4)) {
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
    this.inClass = on;
    const ch = this.ch;
    if (on) { this.goal = null; this.talking = null; if (ch.state === 'dance') ch.setState('free'); }
    else if (ch.state === 'sit') this.t = Math.random() * 3;        // stand up a moment after the bell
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
    if (this.ch.state === 'down' || who === this.ch) return;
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
    if (ch.state === 'ride' && (this.mode === 'fight' || this.inClass)) { ch.dismount(); this.bike = null; }
    if (this.mode === 'fight') { this.hoop = null; this.vend = null; }
    if (this.gym && this.mode !== 'fight') { this.gymIdle(dt, input); return; }
    if (this.mode === 'fight') this.fight(dt, input);
    else this.idle(dt, input);
    ch.update(dt, input);
  }
  // badminton regulars in 活動中心: play when there is a match, otherwise wait by the court
  gymIdle(dt, input) {
    const ch = this.ch, g = this.game;
    if (this.match) { ch.update(dt, this.match.aiInput(this, dt)); return; }
    const d = this.gym.clone().sub(ch.pos); d.y = 0;
    if (d.length() > 0.6) { if (ch.state === 'dance') ch.setState('free'); input.move.copy(this.towards(this.gym, dt)).multiplyScalar(0.8); input.run = d.length() > 12; }
    else {
      const p = g.player, near = p.pos.distanceTo(ch.pos) < 7, want = near ? Math.atan2(p.pos.x - ch.pos.x, p.pos.z - ch.pos.z) : -Math.PI / 2;
      let k = want - ch.facing; k = Math.atan2(Math.sin(k), Math.cos(k)); ch.facing += k * Math.min(1, dt * 4);
      if (this.t <= 0) { this.t = 9 + Math.random() * 8; if (near && this.host) g.speech(ch, ['要不要打一場？', '來打羽球啦', '缺一個人欸', '你會殺球嗎'][Math.random() * 4 | 0]); }
    }
    ch.update(dt, input);
  }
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
      if (r < 0.5) { this.goal = this.outdoor ? g.campusPoint() : g.randomPoint(); this.t = 6 + Math.random() * 6; this.talking = null; }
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
    if (this.seatGoal) { this.seatGoal.claimed = null; this.seatGoal = null; }
    if (ch.state === 'sit') { ch.standUp(); return; }
    this.cool -= dt;
    if (!tg || !tg.alive || this.cool <= 0) {
      if (tg && !tg.alive) g.speech(ch, say('win', ch.id));
      this.mode = 'idle'; this.target = null; this.anger = 0; ch.guard(false); this.t = 2; return;
    }
    const d = tg.pos.sub(ch.pos); d.y = 0;
    const dist = d.length(); let dir = d.clone().normalize();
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

// 教官: idles in the corridor; hunts the player while the trouble meter is high.
export class TeacherBrain extends Brain {
  constructor(game, ch) {
    super(game, ch, 0.8);
    this.special = true;
    this.home = new THREE.Vector3(5.7, 0, -11.5);
    ch.onHurt = (from, dmg, blocked) => { if (from && from.isPlayer) game.addHeat(3); if (!blocked && Math.random() < .4) game.speech(ch, ['你好大的膽子！', '還敢還手？', '記你大過！'][Math.random() * 3 | 0]); };
    ch.onDown = () => { game.teacherDown(); this.mode = 'down'; this.target = null; };
  }
  update(dt) {
    const ch = this.ch, g = this.game;
    const input = { move: new THREE.Vector3(), run: false };
    this.t -= dt; this.thinkT -= dt;
    if (ch.state === 'down') { if (ch.downT > 20) { ch.revive(1); this.mode = 'idle'; } ch.update(dt, input); return; }
    const p = g.player;
    if ((g.stars() >= 2 || (this.mode === 'fight' && g.stars() >= 1)) && p.alive) {
      if (this.mode !== 'fight') { this.mode = 'fight'; this.target = p; g.speech(ch, ['那邊那個！給我站住！', '誰在教室打架！', '通通不要動！'][Math.random() * 3 | 0]); g.feed('<b style="color:#ff8080">王教官來了！</b>'); g.audio.whistle?.(); }
      this.target = p; this.cool = 99;
      this.fight(dt, input);
      if (input.move.lengthSq() > 0) input.run = true;
    } else {
      if (this.mode === 'fight') { this.mode = 'idle'; ch.guard(false); g.speech(ch, '下次再讓我看到…'); }
      const d = this.home.clone().sub(ch.pos); d.y = 0;
      if (d.length() > 0.6) input.move.copy(this.towards(this.home, dt)).multiplyScalar(0.7);
    }
    ch.update(dt, input);
  }
}

// 班導: lectures at the front during class, waits in the corridor during breaks, calls 教官 if attacked.
export class HomeroomBrain extends Brain {
  constructor(game, ch) {
    super(game, ch, 0);
    this.special = true;
    this.home = new THREE.Vector3(5.8, 0, -7.5);
    this.desk = new THREE.Vector3(0.6, 0.12, -4.5);
    ch.onHurt = (from) => {
      if (from?.isPlayer) { game.addHeat(30); game.speech(ch, ['你竟敢打老師！？', '教官！！', '我要記你大過！'][Math.random() * 3 | 0]); }
    };
    ch.onDown = () => { game.feed('<b style="color:#ff8080">你把陳老師打趴了…教官暴怒中</b>'); game.addHeat(60); };
  }
  classTime(on) { this.inClass = on; if (on) this.game.speech(this.ch, '上課了上課了，回位子坐好'); }
  update(dt) {
    const ch = this.ch, g = this.game;
    const input = { move: new THREE.Vector3(), run: false };
    this.t -= dt; this.thinkT -= dt;
    if (ch.state === 'down') { if (ch.downT > 15) ch.revive(1); ch.update(dt, input); return; }
    const goal = this.inClass ? this.desk : this.home;
    const d = goal.clone().sub(ch.pos); d.y = 0;
    if (d.length() > 0.4) { input.move.copy(this.towards(goal, dt)).multiplyScalar(this.inClass ? 1 : 0.6); input.run = this.inClass && d.length() > 4; }
    else if (this.inClass) {
      input.face = 0; input.lock = true;
      let k = 0 - ch.facing; k = Math.atan2(Math.sin(k), Math.cos(k)); ch.facing += k * Math.min(1, dt * 4);
      if (ch.state === 'free' && ch.curName !== 'Talk') ch.play('Talk', 0.4);
      if (this.t <= 0) { this.t = 7 + Math.random() * 8; g.speech(ch, ['這裡會考喔', '看黑板', '後面的不要講話', '翻到第 52 頁', '這題誰會？', '下課前要交作業喔'][Math.random() * 6 | 0]); }
    }
    ch.update(dt, input);
  }
}
