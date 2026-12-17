// School day rhythm: 下課 (free) <-> 上課 (everyone to their seats, homeroom teacher lectures).
import * as THREE from 'three';
import { keyName } from './settings.js';
import { ROOM } from './classroom.js';

const LESSONS = ['國文：出師表', '數學：三角函數', '英文：Unit 5', '機械製圖', '電工實習安全', '歷史：清領時期', '物理：牛頓運動定律', '班會'];
const BREAK = 260, CLASS = 150;           // seconds (class runs 4x faster while you sit)

export class Schedule {
  constructor(game) {
    this.game = game;
    this.phase = 'break'; this.left = BREAK; this.lesson = 0;
    this.grace = 0; this.warns = 0;
    const el = this.el = document.createElement('div');
    el.id = 'clock'; el.className = 'panel';
    el.style.cssText = 'position:absolute;left:50%;top:14px;transform:translateX(-50%);font-size:15px;text-align:center;min-width:170px';
    document.getElementById('hud').appendChild(el);
    this.hold = 0;                     // the story can stop the clock
  }
  label() { const m = Math.max(0, Math.floor(this.left / 60)), s = String(Math.max(0, Math.floor(this.left % 60))).padStart(2, '0'); return `${this.inClass ? '上課中：' + LESSONS[this.lesson % LESSONS.length] : '下課'}　${m}:${s}`; }
  get inClass() { return this.phase === 'class'; }
  playerSeated() { const p = this.game.player; return p.state === 'sit' && !!p.seat?.place; }

  update(dt) {
    const g = this.game;
    if (this.inClass && this.playerSeated()) this.sat += dt;
    const rate = this.inClass && this.playerSeated() ? 4 : 1;
    if (!this.hold) this.left -= dt * rate;
    this.dayT = (this.dayT || 0) - dt;
    if (this.dayT <= 0) {
      this.dayT = 1;
      const per = this.inClass ? 1 - this.left / CLASS : 0;
      const prog = ((this.lesson % LESSONS.length) + (this.inClass ? 0.4 + 0.6 * per : 0.4 * (1 - this.left / BREAK))) / LESSONS.length;
      g.setDayTime?.(prog * 1.12);
    }
    if (this.left <= 0) this.inClass ? this.endClass() : this.startClass();
    const m = Math.max(0, Math.floor(this.left / 60)), s = Math.max(0, Math.floor(this.left % 60)).toString().padStart(2, '0');
    if (this.inClass) {
      const seated = this.playerSeated();
      this.el.innerHTML = `<b style="color:#ff9a5c">上課中</b>　${LESSONS[this.lesson % LESSONS.length]}　${m}:${s}<div style="font-size:12px;opacity:.85">${seated ? '坐好了（時間加速 ×4）' : (document.body.classList.contains('touch') ? '快回座位坐好！（按「坐」）' : `快回座位坐好！（按 ${keyName('sit')}）`)}</div>`;
      // standing around in class gets you in trouble
      const teacher = g.lecturer;
      if (!seated && !this.hold && g.player.alive && teacher?.alive && teacher.pos.distanceTo(new THREE.Vector3(0, ROOM.Y, -3.8)) < 3) {
        this.grace += dt;
        if (this.grace > 15) {
          this.grace = 5;
          this.warns++;
          g.speech(teacher, this.warns < 2 ? '那位同學，回座位坐好！' : this.warns < 3 ? '再不坐好我就叫教官了！' : '教官！這裡有人不上課！');
          if (this.warns >= 3) g.addHeat(25);
        }
      } else this.grace = Math.max(0, this.grace - dt);
    } else {
      this.el.innerHTML = `<b style="color:#7dff9a">下課</b>　${m}:${s}`;
    }
  }

  startClass() {
    const g = this.game; this.sat = 0;
    this.phase = 'class'; this.left = CLASS; this.grace = 0; this.warns = 0;
    g.audio.bell(); g.feed(document.body.classList.contains('touch') ? '🔔 上課鐘響了，回座位坐好（坐）' : `🔔 上課鐘響了，回座位坐好（${keyName('sit')}）`);
    g.setBoard?.(LESSONS[this.lesson % LESSONS.length]);
    for (const b of g.brains) b.classTime?.(true); g.story?.onBell?.(true);
  }
  endClass() {
    const g = this.game;
    this.phase = 'break'; this.left = BREAK; this.lesson++;
    g.audio.bell();
    if (this.lesson % LESSONS.length === 0) { g.feed('🔔 放學了！明天見（新的一天開始）'); g.reportCard?.(true); }
    else g.feed('🔔 下課了！');
    g.setBoard?.(null);
    for (const b of g.brains) b.classTime?.(false); g.story?.onBell?.(false);
    { const n = g.furniture.restock(); if (n) g.feed(`🔧 總務處送來 ${n} 張新的桌椅`); }
    g.score.classes = (g.score.classes || 0) + 1;
    if (this.sat > 12) { g.feed('💰 有乖乖上課，拿到零用錢'); g.money?.add(60); }
  }
}
