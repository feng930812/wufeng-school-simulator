// The school day: eight periods with breaks (timetable.js), what to do in class (listen / play / sleep), exams, and going home.
import * as THREE from 'three';
import { keyName } from './settings.js';
import { ROOM } from './classroom.js';
import { TIMES, PERIOD, DAYS, lessonAt, lessonsOn } from './timetable.js';

const KEY = 'wufeng-day-v1', AUTO = new URLSearchParams(location.search).has('auto');
const BREAK = 260, NOON = 330, MORNING = 150, CLASS = 150, HOME = 300;           // seconds (a lesson runs 4x faster while you sit)
const touch = () => document.body.classList.contains('touch'), hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;

export class Schedule {
  constructor(game) {
    this.game = game; this.day = 1; if (!AUTO) try { this.day = Math.max(1, Math.floor(+localStorage.getItem(KEY)) || 1); } catch { /* private mode */ } if (AUTO) this.day = +new URLSearchParams(location.search).get('day') || 1;
    this.phase = 'morning'; this.left = this.full = BREAK; this.lesson = 0; this.over = null;       // over: the story can replace a lesson
    this.grace = 0; this.warns = 0; this.sat = 0; this.mode = null; this.marks = [];
    const el = this.el = document.createElement('div');
    el.id = 'clock'; el.className = 'panel';
    el.style.cssText = 'position:absolute;left:50%;top:14px;transform:translateX(-50%);font-size:15px;text-align:center;min-width:170px;white-space:nowrap';
    document.getElementById('hud').appendChild(el);
    this.hold = 0;                     // the story can stop the clock
  }
  get week() { return DAYS[(this.day - 1) % 5]; }
  get now() { return this.over || lessonAt(this.day, this.lesson); }
  get pe() { return this.phase === 'class' && !!this.now?.pe; }
  get inClass() { return this.phase === 'class' && !this.now?.pe; }           // everybody in their seats (not in 體育)
  get after() { return this.phase === 'after'; }
  // clock on the wall: breaks and lessons are squeezed into the real timetable
  get minutes() {
    const i = this.lesson, k = 1 - Math.max(0, this.left) / this.full; if (this.phase === 'class') return TIMES[i] + k * PERIOD; if (this.phase === 'after') return TIMES[i - 1] + PERIOD + k * 70;
    const from = i ? TIMES[i - 1] + PERIOD : 450; return from + k * (TIMES[i] - from);
  }
  text() { const L = this.now; return this.phase === 'class' ? `${L.exam ? '考試中' : '上課中'}：${L.name}` : this.after ? '放學' : `${{ morning: '早自習', noon: '午休' }[this.phase] || '下課'}${L ? `・下一節 ${L.name}` : ''}`; }
  label() { return `第 ${this.day} 天　星期${this.week}　${hhmm(this.minutes)}　${this.text()}`; }
  playerSeated() { const p = this.game.player; return p.state === 'sit' && !!p.seat?.place; }

  update(dt) {
    const g = this.game; if (g.night?.busy) return; const seated = this.playerSeated();
    if (this.inClass && seated) this.sat += dt;
    if (!this.hold && !(this.mode === 'asked' && g.story.talking)) this.left -= dt * (this.inClass && seated ? 4 : 1);
    if ((this.dayT = (this.dayT || 0) - dt) <= 0) { this.dayT = 1; g.setDayTime?.(Math.min(1.12, Math.max(0, (this.minutes - 450) / 600) * 1.12)); }
    if (this.left <= 0) { if (this.phase === 'class') this.endClass(); else if (this.after) { if (!g.story?.active) g.night?.goHome('late'); } else this.startClass(); }
    if (this.inClass && seated && !this.mode && !this.hold && !g.story?.active && !g.story?.talking && !g.story?.chatting && g.player.alive) this.ask();
    const s = Math.max(0, this.left), mm = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, L = this.now, head = `<span style="opacity:.75">週${this.week} ${hhmm(this.minutes)}</span>　`; let html;
    if (this.inClass) html = `${head}<b style="color:#ff9a5c">${L.exam ? '考試' : '上課'}</b>　${L.name}　${mm}<div style="font-size:12px;opacity:.85">${seated ? '坐好了（時間加速 ×4）' : touch() ? '快回座位坐好！（按「坐」）' : `快回座位坐好！（按 ${keyName('sit')}）`}</div>`;
    else if (this.pe) html = `${head}<b style="color:#ffd25c">體育課</b>　${mm}<div style="font-size:12px;opacity:.85">跑步、打球的體力加倍</div>`;
    else if (this.after) html = `${head}<b style="color:#ffb05c">放學</b>　${mm}<div style="font-size:12px;opacity:.85">${g.night?.hint || ''}</div>`;
    else html = `${head}<b style="color:#7dff9a">${{ morning: '早自習', noon: '午休' }[this.phase] || '下課'}</b>　${mm}${L ? `<div style="font-size:12px;opacity:.85">第 ${this.lesson + 1} 節　${L.name}${L.exam ? '（考試）' : ''}</div>` : ''}`;
    if (html !== this.html) this.el.innerHTML = this.html = html;
    // standing around in class gets you in trouble
    const teacher = g.lecturer;
    if (this.inClass && !seated && !this.hold && g.player.alive && teacher?.alive && teacher.pos.distanceTo(new THREE.Vector3(0, ROOM.Y, -3.8)) < 3) {
      if ((this.grace += dt) > 15) {
        this.grace = 5; this.warns++;
        g.speech(teacher, this.warns < 2 ? '那位同學，回座位坐好！' : this.warns < 3 ? '再不坐好我就叫教官了！' : '教官！這裡有人不上課！');
        if (this.warns >= 3) g.addHeat(25);
      }
    } else this.grace = Math.max(0, this.grace - dt);
  }

  // ---- what to do with this lesson: asked once, when the player has sat down
  async ask() {
    const g = this.game, S = g.story, L = this.now, St = g.stats, n = this.lesson, again = () => this.lesson === n && this.inClass; this.mode = 'asked'; let k;
    try {
      k = L.exam ? await S.choose('me', `（${L.exam}。考卷發下來了。）`, ['認真寫（看智力）', '偷看隔壁的答案', '寫個名字就趴下睡覺'])
        : await S.choose('me', `（${L.name}課，今天上${L.topic}。）`, ['認真上課（智力提升）', '偷玩手機遊戲（電競提升，快速跳過）', '趴下睡覺（恢復血量，快速跳過）']);
    } catch { this.mode = null; return; }
    S.shot = S.look = null; if (!again()) return;
    this.mode = L.exam ? ['write', 'cheat', 'sleep'][k] : ['listen', 'play', 'sleep'][k]; const t = g.lecturer, p = g.player;
    if (this.mode === 'cheat') { this.extra = 22; if (Math.random() < 0.4) { this.mode = 'caught'; g.speech(t, '你在看哪裡？考卷收起來！'); g.feed('🚨 作弊被抓到，這次考試 <b>0 分</b>'); g.punish?.('考試作弊', '小過一支'); } else g.feed('👀 偷看到幾題答案…'); }
    else if (this.mode === 'play') {
      p.poser.set('phone'); await g.night.skip('偷玩手機遊戲', '（把手機藏在課本後面）', 2.2); if (!again()) return;
      if (Math.random() < Math.max(0.06, 0.28 - St.get('esports') * 0.003)) { g.speech(t, '手機拿來！沒收到放學！'); g.feed('📵 玩到一半被老師發現，這節課白玩了'); g.addHeat(8); this.left = Math.min(this.left, CLASS * 0.35); this.mode = 'caught'; }
      else { St.gain('esports', 2.5); g.score.phoneSneak = (g.score.phoneSneak || 0) + 1; this.left = 0.01; }
      p.poser.set(null);
    } else if (this.mode === 'sleep') { p.poser.set('sleep'); await g.night.skip('Zzz…', '（老師的聲音越來越遠）', 2.2); p.poser.set(null); if (!again()) return; p.hp = p.maxHp || 120; p.stamina = 100; g.feed('😴 睡得很飽，血量全滿'); this.left = 0.01; }
    else p.poser.set('write');
  }

  startClass() {
    const g = this.game, L = this.now; if (!L) { this.school(); return; }
    this.sat = 0; this.mode = null; this.extra = 0; this.phase = 'class'; this.left = this.full = CLASS; this.grace = 0; this.warns = 0; this.sta0 = g.stats?.v.sta || 0;
    g.audio.bell(); if (L.pe) g.feed('🔔 體育課！到操場跑步，或去活動中心打球'); else g.feed(`🔔 上課鐘響了，${L.exam ? `這節<b>${L.exam}</b>，` : ''}回座位坐好（${touch() ? '坐' : keyName('sit')}）`);
    if (!L.pe) g.setBoard?.(`${L.name}：${L.exam || L.topic}`);
    for (const b of g.brains) b.classTime?.(!L.pe); g.story?.onBell?.(true);
  }
  endClass() {
    const g = this.game, L = this.now, St = g.stats, i = this.lesson, p = g.player; this.over = null; if (!this.mode && this.sat > 12) this.mode = 'asked'; this.lesson++; const last = this.lesson >= lessonsOn(this.day);
    if (p.state === 'sit' && p.poser.want === 'write') p.poser.set(null);
    // marks and what was learnt
    if (L.exam) {
      const eff = { write: 1, cheat: 1, sleep: 0.12, asked: 1 }[this.mode] ?? 0, m = this.mode === 'caught' || !eff ? 0 : St.exam(eff, this.mode === 'cheat' ? this.extra : 0); this.marks.push([L.exam, m]); g.score.exams = (g.score.exams || 0) + 1; g.score.best = Math.max(g.score.best || 0, m);
      g.feed(`📝 ${L.exam}：<b style="color:${m < 60 ? '#ff7a6a' : '#7dff9a'}">${m} 分</b>${m >= 90 ? '　全班前三名！' : m < 60 ? '　不及格…' : ''}`); if (m >= 60) g.money.add(m >= 90 ? 300 : 100); if (this.mode === 'write') St.gain('int', 1);
    }
    if (L.pe) { if (St.v.sta - this.sta0 > 0.9) { g.feed('💰 體育課很認真'); g.money.add(60); } }
    else if (!L.exam && this.mode === 'listen' && this.sat > 12) { St.gain('int', 1.1); g.feed('💰 有乖乖上課，拿到零用錢'); g.money?.add(60); }
    else if (!L.exam && this.mode === 'asked' && this.sat > 12) St.gain('int', 0.5);
    if (this.mode && this.mode !== 'caught') g.score.classes = (g.score.classes || 0) + 1;
    g.audio.bell(); this.phase = last ? 'after' : i === 3 ? 'noon' : 'break'; this.left = this.full = last ? HOME : i === 3 ? NOON : BREAK; this.mode = null;
    g.feed(last ? '🔔 放學了！' : i === 3 ? '🔔 午休，去合作社吃午餐吧' : '🔔 下課了！'); if (last) g.night?.schoolOut();
    g.setBoard?.(null);
    for (const b of g.brains) b.classTime?.(false); g.story?.onBell?.(false);
    { const n = g.furniture.restock(); if (n) g.feed(`🔧 總務處送來 ${n} 張新的桌椅`); }
  }
  school() { this.phase = 'after'; this.left = this.full = HOME; this.game.night?.schoolOut(); }
  // a new day begins
  dawn() { this.day++; if (!AUTO) try { localStorage.setItem(KEY, this.day); } catch { /* private mode */ } this.lesson = 0; this.phase = 'morning'; this.left = this.full = MORNING; this.mode = this.over = null; this.marks = []; this.sat = this.warns = this.grace = 0; this.dayT = 0; }
  reset() { this.day = 0; this.dawn(); }
}
