// Badminton singles in 活動中心. The shuttle is simulated here (quadratic air drag), not in Rapier:
// a real shuttle slows so fast that the rally is readable, and shots can be solved exactly.
import * as THREE from 'three';
import { COURT, makeRacket } from './gym.js';

const G = 9.81, VT = 6.7, K = G / (VT * VT), HL = COURT.L / 2, HW = COURT.W / 2, NET = COURT.NET;
const REACH = 1.75;                              // horizontal racket reach
export const WIN = 7;
const rnd = (a, b) => a + Math.random() * (b - a);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// 2D flight in the vertical plane of the shot; returns where it comes down and the height over the net
function fly(y0, vx, vy, dNet) {
  let x = 0, y = y0, t = 0, yNet = null; const dt = 1 / 60;
  while (y > 0.03 && t < 6) {
    const s = Math.hypot(vx, vy); vx -= K * s * vx * dt; vy -= (G + K * s * vy) * dt;
    const nx = x + vx * dt, ny = y + vy * dt;
    if (yNet === null && x < dNet && nx >= dNet) yNet = y + (ny - y) * (dNet - x) / (nx - x);
    x = nx; y = ny; t += dt;
  }
  return { x, t, yNet };
}
// launch velocity from -> to at (at least) the given elevation; raises the angle until it clears the net
export function solveShot(from, to, elevDeg, netX) {
  const d = V(to.x - from.x, 0, to.z - from.z), L = d.length(); d.normalize();
  const dNet = Math.abs(d.x) > 1e-3 ? (netX - from.x) / d.x : 0;
  for (let e = elevDeg; e <= 80; e += 3) {
    const a = e * Math.PI / 180; let lo = 1, hi = 95;
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (fly(from.y, Math.cos(a) * m, Math.sin(a) * m, dNet).x < L) lo = m; else hi = m; }
    const f = fly(from.y, Math.cos(a) * hi, Math.sin(a) * hi, dNet);
    if (Math.abs(f.x - L) > 0.4 || dNet > 0 && !(f.yNet > NET + 0.1)) continue;
    return V(d.x * Math.cos(a) * hi, Math.sin(a) * hi, d.z * Math.cos(a) * hi);
  }
  return V(d.x * 6, 9, d.z * 6);
}

export class Match {
  // sides[0] plays west (-x), sides[1] east (+x); each is { ch, brain } with brain = null for the human
  constructor(game, court, sides, ambient = false) {
    this.game = game; this.court = court; this.sides = sides; this.ambient = ambient;
    this.score = [0, 0]; this.server = ambient ? 0 : sides.findIndex((s) => !s.brain); this.rally = 0; this.over = false;
    for (const s of sides) { s.ch.match = this; if (s.brain) s.brain.match = this; }
    const g = this.shuttle = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, emissive: 0x555555 });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.09, 10, 1, true), white); skirt.position.y = -0.05; g.add(skirt);
    const cork = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd9b27a })); g.add(cork);
    g.scale.setScalar(ambient ? 1.3 : 1.7); game.scene.add(g);
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 24), new THREE.MeshBasicMaterial({ color: 0xffd33d, transparent: true, opacity: 0.85, depthWrite: false }));
    this.mark.rotation.x = -Math.PI / 2; this.mark.position.y = 0.03; this.mark.visible = false; game.scene.add(this.mark);
    this.p = V(0, 1, 0); this.v = V(0, 0, 0); this.newServe();
  }
  sign(i) { return i ? 1 : -1; }
  ready(i) {
    const s = this.sides[i], c = s.ch;
    if (!c.alive || !s.brain) return c.alive;
    return s.brain.mode !== 'fight';
  }
  inHalf(i, p, m = 0.9) { const x = (p.x - this.court.cx) * this.sign(i); return x > 0.15 && x < HL + m + 0.8 && Math.abs(p.z - this.court.cz) < HW + m; }
  newServe() { this.state = 'serve'; this.t = 0; this.rally = 0; this.mark.visible = false; this.plan = [null, null]; this.swing = 0; this.hitter = -1; }

  end(msg) {
    if (this.over) return; this.over = true;
    for (const s of this.sides) { s.ch.match = null; if (s.brain) s.brain.match = null; }
    this.shuttle.removeFromParent(); this.mark.removeFromParent();
    if (msg) this.game.feed(msg);
  }

  // ---- shots
  hit(i, type, aimZ = null, err = 0) {
    const { cx, cz } = this.court, o = -this.sign(i), from = this.p.clone(), c = this.sides[i].ch;
    const depth = { clear: rnd(5.0, 6.0), drop: rnd(1.2, 2.2), drive: rnd(3.6, 5.2), smash: rnd(3.4, 5.4), serve: rnd(4.6, 5.6) }[type];
    const elev = { clear: 46, drop: 14, drive: 8, smash: -22, serve: 50 }[type];
    const z = aimZ ?? rnd(-HW + 0.7, HW - 0.7);
    const to = V(cx + o * (depth + rnd(-err, err)), 0, cz + z + rnd(-err, err));
    this.v.copy(solveShot(from, to, elev, cx));
    this.hitter = i; this.rally++; this.state = 'rally'; this.land = this.predict(); this.plan = [null, null];
    const near = c.pos.distanceTo(this.game.player.pos);
    if (near < 25) this.game.audio.shuttle?.(type === 'smash', Math.max(0.15, 1 - near / 25));
    if (type === 'smash' && !this.ambient) this.game.fx.burst(from, 0xffffff, 8, 2.5, 0.025, 0.3);
    const r = 1 - i; if (this.sides[r].brain) this.makePlan(r);
    if (!this.sides[r].brain) { this.mark.position.x = this.land.x; this.mark.position.z = this.land.z; this.mark.visible = true; } else this.mark.visible = false;
  }
  step(p, v, dt) { const s = v.length(); v.addScaledVector(v, -K * s * dt); v.y -= G * dt; p.addScaledVector(v, dt); }
  predict() { const p = this.p.clone(), v = this.v.clone(); let t = 0; while (p.y > 0.03 && t < 6) { this.step(p, v, 1 / 60); t += 1 / 60; } p.t = t; return p; }
  inCourt(p) { return Math.abs(p.x - this.court.cx) <= HL + 0.03 && Math.abs(p.z - this.court.cz) <= HW + 0.03; }

  // where and how the AI will take the incoming shuttle
  makePlan(i) {
    const p = this.p.clone(), v = this.v.clone(), sg = this.sign(i); let t = 0, best = null;
    while (p.y > 0.25 && t < 6) {
      this.step(p, v, 1 / 60); t += 1 / 60;
      if ((p.x - this.court.cx) * sg < 0.35) continue;
      if (v.y < 0 && p.y < 2.35) { best = { x: p.x, z: p.z, y: p.y, t }; if (p.y < 2.0) break; }
    }
    best ||= { x: this.land.x, z: this.land.z, y: 0.5, t: this.land.t };
    const speed = this.v.length(), out = !this.inCourt(this.land);
    const sk = this.sides[i].brain.skill || 0;                         // 0 志明, 2 賴品橫, 3 徐武熊
    best.miss = Math.random() < ((this.ambient ? 0.07 : 0.1) + Math.max(0, speed - 22) * 0.012 + this.rally * 0.006) * [1, 0.7, 0.42, 0.3][sk];
    best.leave = out && Math.random() < 0.75;      // good eye: lets it drop
    best.left = best.t; this.plan[i] = best;
  }
  // movement for an AI side, called from its Brain
  aiInput(brain, dt) {
    const i = this.sides.findIndex((s) => s.brain === brain), ch = brain.ch, input = { move: V(0, 0, 0), run: false, lock: true, face: -this.sign(i) * Math.PI / 2 };
    const pl = this.state === 'rally' && this.plan[i];
    const tx = pl && !pl.leave ? pl.x + this.sign(i) * 0.45 : this.court.cx + this.sign(i) * 3.6, tz = pl && !pl.leave ? pl.z : this.court.cz;
    const d = V(tx - ch.pos.x, 0, tz - ch.pos.z), L = d.length();
    if (ch.held?.kind !== 'racket' && ch.state === 'free') {
      if (ch.held) ch.drop();
      if (!brain.racket || brain.racket.broken || brain.racket.held) brain.racket = makeRacket(this.game.phys, ch.chest, i + 1);
      ch.pick(brain.racket);
    }
    if (L > 0.2) { input.move.copy(d.normalize()); input.run = L > 0.7; if (L < 0.7) input.move.multiplyScalar(0.8); }
    else if (ch.state === 'free') { let k = input.face - ch.facing; k = Math.atan2(Math.sin(k), Math.cos(k)); ch.facing += k * Math.min(1, dt * 8); }
    return input;
  }

  // left click / touch 拳 during a match
  playerSwing(smash) {
    const ch = this.game.player;
    if (ch.held?.kind !== 'racket') { this.game.feed('要先拿球拍（滾輪或數字鍵切換）'); return; }
    if (!['free', 'guard'].includes(ch.state)) return;
    if (ch.state === 'guard') ch.guard(false);
    ch.attack(); this.swing = 0.32; this.wantSmash = smash;
  }
  tryPlayer(i, move) {
    const ch = this.sides[i].ch, p = ch.pos;
    if (this.state === 'serve') {
      if (this.server !== i) return;
      if (!this.inHalf(i, p)) { this.game.feed('站到自己的半場再發球'); this.swing = 0; return; }
      this.swing = 0; this.hit(i, 'serve', this.aim(move), 0.2); return;
    }
    if (this.state !== 'rally' || this.hitter === i) return;
    const d = Math.hypot(this.p.x - p.x, this.p.z - p.z);
    if ((this.p.x - this.court.cx) * this.sign(i) < -0.1 || d > REACH || this.p.y > 2.9 || this.p.y < 0.12) return;
    // W = net drop, S = deep clear, right button = smash (needs a high shuttle)
    const fwd = -move.x * this.sign(i);
    const type = this.wantSmash && this.p.y > 1.7 ? 'smash' : this.wantSmash ? 'drive' : fwd > 0.5 ? 'drop' : 'clear';
    this.swing = 0; this.hit(i, type, this.aim(move), 0.1 + Math.max(0, d - 0.9) * 0.9);
  }
  aim(move) { return Math.abs(move.z) > 0.3 ? Math.sign(move.z) * (HW - 0.75) : rnd(-1.2, 1.2); }

  point(w, why) {
    this.score[w]++; this.server = w; this.state = 'point'; this.t = 0; this.mark.visible = false;
    const g = this.game, me = this.sides.findIndex((s) => !s.brain);
    if (me >= 0) {
      g.feed(`${why}　${w === me ? '<b style="color:#7dff9a">你得分！</b>' : `<b>${this.sides[w].ch.name}</b> 得分`}`);
      if (w === me) g.audio.done?.();
      if (this.score[w] >= WIN) {
        const win = w === me; g.score.badminton = (g.score.badminton || 0) + 1; if (win) { g.score.badmintonWins = (g.score.badmintonWins || 0) + 1; if (this.sides[1 - me].brain.skill) g.score.beatPro = 1; }
        g.speech(this.sides[1 - me].ch, win ? '可惡…再來一場！' : '回去多練練啦');
        const foe = this.sides[1 - me].ch; g.story?.onMatch?.(foe, win); this.end(`🏸 比賽結束　<b>${this.score[me]} : ${this.score[1 - me]}</b>　${win ? '你贏了！' : '你輸了…'}`);
      }
    } else if (this.score[w] >= 11) this.score = [0, 0];
  }

  update(dt, move) {
    if (this.over) return;
    const g = this.game, me = this.sides.findIndex((s) => !s.brain);
    if (!this.ready(0) || !this.ready(1)) { this.end(this.ambient ? null : '🏸 比賽中斷了'); return; }
    if (me >= 0) {
      const p = g.player.pos;
      if (Math.hypot(p.x - this.court.cx, p.z - this.court.cz) > 13 || g.player.state === 'ride') { this.end('🏸 你離開球場，比賽結束'); return; }
      if (this.swing > 0) { this.swing -= dt; this.tryPlayer(me, move); }
      g.player.stamina = Math.max(g.player.stamina, 60);
    }
    this.t += dt;
    if (this.state === 'serve') {
      const s = this.sides[this.server], c = s.ch, f = -this.sign(this.server);
      this.p.set(c.pos.x + f * 0.45, 1.15, c.pos.z + 0.2); this.v.set(0, 0, 0);
      if (s.brain && this.t > 1.4 && this.inHalf(this.server, c.pos) && c.state === 'free' && c.held?.kind === 'racket') { c.attack(); this.hit(this.server, 'serve', null, 0.2); }
    } else if (this.state === 'rally') this.flight(dt);
    else if (this.state === 'point') {
      if (this.p.y > 0.04) { this.step(this.p, this.v, dt); this.p.y = Math.max(0.04, this.p.y); }
      if (this.t > 1.7) this.newServe();
    }
    if (this.over) return;
    this.shuttle.position.copy(this.p);
    if (this.v.lengthSq() > 0.5) this.shuttle.quaternion.setFromUnitVectors(V(0, 1, 0), this.v.clone().normalize());
  }
  flight(dt) {
    const { cx, cz } = this.court, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let k = 0; k < n; k++) {
      const x0 = this.p.x; this.step(this.p, this.v, h);
      if ((x0 - cx) * (this.p.x - cx) <= 0 && x0 !== this.p.x && this.p.y < NET && Math.abs(this.p.z - cz) < HW + 0.1) {       // into the net
        this.p.x = cx + Math.sign(x0 - cx || 1) * 0.06; this.v.set(Math.sign(x0 - cx || 1) * 0.4, Math.min(0, this.v.y), 0); this.netted = true;
      }
      if (this.p.y <= 0.03) {
        this.p.y = 0.03; this.v.set(0, 0, 0);
        const side = this.p.x < cx ? 0 : 1, h0 = this.hitter, good = side !== h0 && this.inCourt(this.p), net = this.netted; this.netted = false;
        this.point(good ? h0 : 1 - h0, good ? '落地！' : net ? '掛網' : '出界'); return;
      }
    }
    // AI swings
    const r = 1 - this.hitter, pl = this.plan[r], c = this.sides[r].ch;
    if (!this.sides[r].brain || !pl) return;
    pl.left -= dt;
    const d = Math.hypot(this.p.x - c.pos.x, this.p.z - c.pos.z);
    if (pl.leave) return;
    if (!pl.swung && pl.left < 0.14 && d < REACH + 0.6 && c.state === 'free') { c.attack(); pl.swung = true; }
    if (pl.left <= 0 && d < REACH && c.held?.kind === 'racket' && !pl.miss) {
      const q = Math.random(), type = this.p.y > 1.75 && q < (this.ambient ? 0.2 : 0.16 + (this.sides[r].brain.skill || 0) * 0.13) ? 'smash' : q < 0.4 ? 'drop' : q < 0.55 ? 'drive' : 'clear';
      this.hit(r, type, null, 0.25 + this.rally * 0.015);
    }
  }
}
