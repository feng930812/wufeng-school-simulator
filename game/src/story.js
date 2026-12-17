// The story: a transfer student becomes part of the class. A prologue and six chapters, told with dialogue, objectives and the NPCs themselves.
// Between chapters the school day runs freely; the player starts the next chapter by talking to the marked person. The plan is in docs/STORY.md.
// Each chapter is one async function in chapters.js; helpers: say, choose, goal / until (objective), cmd (send an NPC somewhere), act (press the use key here).
import * as THREE from 'three';
import { Dialog } from './dialog.js';
import { CAST, PLAYER_SEAT } from './cast.js';
import { CHATS } from './chats.js';
import { PEOPLE } from './affection.js';
import { SCRIPTS } from './chapters.js';
import { keyName } from './settings.js';
import { isTouch } from './touch.js';
import { tr } from './text.js';
import { inQF } from './qingfeng.js';
import { inXY, placeName } from './xiangyang.js';
import { ROOM } from './classroom.js';

const KEY = 'wufeng-story-v1', Q = new URLSearchParams(location.search), AUTO = Q.has('auto'), V = (x, y, z) => new THREE.Vector3(x, y, z);
const STOP = Symbol('stop');
export const CHAPTERS = [
  { t: '遲到的第一天', sub: '序章', who: null },
  { t: '合作社特派員', sub: '第一章', who: 'kaiyuan', call: '欸新同學！過來一下', know: ['yuan', 'kaiyuan'] },
  { t: '手速的世界', sub: '第二章', who: 'ziqi', call: '欸，你手速快不快？', know: ['ziqi'] },
  { t: '拍子先舉起來', sub: '第三章', who: 'pinheng', call: '要不要去打球？', know: ['pinheng'] },
  { t: '一瓶奶茶的距離', sub: '第四章', who: 'weihong', call: '…可以幫我一個忙嗎', know: ['weihong', 'meixin'] },
  { t: '消失的碎星誌', sub: '第五章', who: 'tengfeng', call: '我的書呢…？', know: ['tengfeng', 'yingjie', 'wang'], novel: true },
  { t: '我們班', sub: '終章', who: 'weiying', call: '同學，來一下' },
];
const CSS = `
#goal { position: absolute; left: 50%; top: 84px; transform: translateX(-50%); text-align: center; font-size: 17px; text-shadow: 0 1px 3px #000; padding: 6px 30px; background: linear-gradient(90deg, transparent, rgba(0,0,0,.55) 20%, rgba(0,0,0,.55) 80%, transparent); display: none; white-space: nowrap; } #goal b { color: #ffd36b; margin-right: 8px; }
#mark { position: absolute; white-space: nowrap; transform: translate(-50%, -100%); text-align: center; font-size: 13px; text-shadow: 0 0 3px #000; display: none; } #mark::before { content: ''; display: block; width: 14px; height: 14px; margin: 0 auto 4px; background: #ffd36b; border: 2px solid #4a3200; transform: rotate(45deg); animation: bob .6s infinite alternate; }
@keyframes bob { to { transform: translateY(-5px) rotate(45deg); } } body.touch #goal { top: 66px; font-size: 12px; }`;

export class Story {
  constructor(game) {
    this.game = game; this.dlg = new Dialog(game); this.waits = []; this.ch = 0; this.bond = {}; this.flags = {}; this.run = 0; this.active = false; this.on = !AUTO || Q.has('story');
    if (!AUTO) try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); this.ch = Math.max(0, Math.min(CHAPTERS.length, s.ch | 0)); this.bond = s.bond || {}; this.flags = s.flags || {}; } catch { /* first visit */ }
    if (Q.has('story')) this.ch = +Q.get('story') || 0;
    game.banner = (a, b) => this.dlg.banner(a, b);
    const st = document.createElement('style'), hud = document.getElementById('hud'), mk = (id) => { const d = document.createElement('div'); d.id = id; hud.appendChild(d); return d; };
    st.textContent = CSS; document.head.appendChild(st); this.goalEl = mk('goal'); this.markEl = mk('mark');
  }
  save() { if (!AUTO) try { localStorage.setItem(KEY, JSON.stringify({ ch: Math.max(this.ch, this.far || 0), bond: this.bond, flags: this.flags })); } catch { /* private mode */ } }
  who(id) { return this.game.chars.find((c) => c.id === id); }
  brain(id) { return this.game.brains.find((b) => b.ch.id === id); }
  get me() { return this.game.player; }
  get talking() { return this.dlg.open; }

  // ---- what a script can do (all of these stop the script when it has been cancelled)
  guard(p) { const n = this.run; return p.then((v) => { if (n !== this.run) throw STOP; return v; }); }
  until(f) { return this.guard(new Promise((r) => this.waits.push({ f, r }))); }
  wait(s) { let t = s; return this.until((dt) => this.fast || (t -= dt) <= 0); }
  speaker(id) { const c = id === 'me' ? this.me : id && this.who(id); this.focus(c); return [c ? c.name : id || '', c === this.me ? 'me' : c?.staff ? 'staff' : c || id ? '' : 'none', c]; }
  async say(id, text) {
    if (this.fast) { await this.guard(Promise.resolve()); return; } text = tr(text);
    const [name, cls, c] = this.speaker(id), t = text.replaceAll('{me}', this.me.name); if (c && c !== this.me) this.game.audio.voice(c.id, text.replaceAll('{me}', ''), 0);
    await this.guard(this.dlg.say(name, cls, t));
  }
  // an option is a string, or { t, need: { int: 30 } } to ask for a stat (stats.js); returns the index in opts
  async choose(id, text, opts) {
    this.fast = false; const [name, cls] = this.speaker(id), St = this.game.stats, ok = opts.map((o, i) => i).filter((i) => !opts[i].need || St.shows(opts[i].need));
    const k = await this.guard(this.dlg.choose(name, cls, text, ok.map((i) => (opts[i].need ? { t: opts[i].t, lock: St.meets(opts[i].need) ? '' : St.label(opts[i].need) } : opts[i])))); return ok[k];
  }
  // the camera looks at whoever speaks; the listener turns to them
  focus(c) {
    const p = this.me; if (c && c !== p) this.look = c; const o = this.look; if (!o || o.pos.distanceTo(p.pos) > 7) { this.shot = null; return; }
    this.shot = { a: p, b: o, who: c === p ? p : o }; if (p.state === 'free') p.facing = Math.atan2(o.pos.x - p.pos.x, o.pos.z - p.pos.z); if (c && c.state === 'free') c.play('Talk', 0.3);
  }
  goal(text, at = null) { text = tr(text); if (text) this.fast = false; this.aim = at && typeof at !== 'function' ? () => at : at; this.goalEl.style.display = text ? 'block' : 'none'; this.goalEl.innerHTML = text ? `<b>◆</b>${text}` : ''; }
  async go(text, at, r = 2) { const f = typeof at === 'function' ? at : () => at; this.goal(text, f); await this.until(() => { const q = f(), p = this.me.pos; return Math.hypot(q.x - p.x, q.z - p.z) < r && Math.abs(q.y - p.y) < 1.6 && this.me.alive; }); this.goal(''); }
  async act(text, at, label, r = 1.4) { const f = typeof at === 'function' ? at : () => at; this.goal(text, f); await this.guard(new Promise((res) => { this.action = { at: f, r, label, res }; })); this.goal(''); }
  // walk up to somebody and talk
  async meet(text, id) { const c = this.who(id); this.goal(text, () => c.pos); await this.guard(new Promise((res) => { this.talkTo = { c, res }; })); this.goal(''); }
  cmd(id, c) { const b = this.brain(id); if (!b) return; if (c) { b.mode = 'idle'; b.target = null; } b.cmd = c ? { safe: true, ...c } : null; if (!c) b.act = null; }
  // put somebody (feet at height y) at x, z at once
  place(c, x, z, y = 0) { c.standUp(true); c.body.setTranslation({ x, y: y + 0.92, z }, true); c.body.setNextKinematicTranslation({ x, y: y + 0.92, z }); c.vis?.set(0, 0, 0); c.sync(); }
  // marker for "follow them": the guide when they are far off and in front, else the destination
  lead(c, at) { const f = (q) => Math.hypot(q.x - at.x, q.z - at.z); return () => (this.me.pos.distanceTo(c.pos) > 14 && f(c.pos) < f(this.me.pos) ? c.pos : at); }
  bubble(id, t) { t = tr(t); const c = this.who(id); if (c) this.game.speech(c, t); }
  free() { for (const b of this.game.brains) if (b.cmd && b.ch !== this.game.shopLady) { b.cmd = null; b.act = null; } }
  async title(i, text = '') { const C = CHAPTERS[i]; this.fast = false; this.dlg.card(C.sub, C.t, text); await this.wait(text ? 3.4 : 2.4); this.dlg.uncard(); await this.wait(0.6); }
  know(...ids) { for (const id of ids) this.bond[id] = Math.max(this.bond[id] || 0, 1); }

  // ---- running the chapters
  begin() {
    if (!this.on) { this.game.feed('下課了！教室裡的東西都可以撿、可以砸。'); return; }
    if (this.ch === 0) this.play(0); else { this.game.teleport(this.seat().pos.clone().add(V(0.62, 0, 0)), Math.PI); this.offer(); }
  }
  seat(i = PLAYER_SEAT) { return this.game.room.seats[i]; }
  async play(i) {
    this.stop(); this.fast = false; const n = this.run; this.far = Math.max(this.far || 0, this.ch); this.active = true; this.ch = i;      // far: how far the story has got, also while an old chapter is replayed
    this.game.schedule.hold = 1; this.game.match?.end(); this.game.heat = 0;
    if (i && this.game.schedule.inClass) this.game.schedule.endClass();
    try { await SCRIPTS[i].call(this); } catch (e) { if (e !== STOP) console.error(e); if (n !== this.run) return; }
    this.active = this.fast = false; this.free(); this.goal(''); this.game.schedule.hold = 0; this.shot = null; const first = i >= this.far; this.ch = Math.max(i + 1, this.far); this.save();
    if (i) { if (first) this.game.money.add(120); this.game.feed(`<b>${CHAPTERS[i].sub}「${CHAPTERS[i].t}」完成</b>`); this.game.audio.done(); } this.offer();
  }
  stop() { this.run++; this.waits = []; this.action = this.talkTo = null; this.dlg.done = null; if (this.dlg.open) this.dlg.close(); this.dlg.uncard(); this.goal(''); this.free(); this.shot = this.look = null; this.active = this.fast = false; this.chatting = false; this.game.schedule.hold = 0; this.ch = Math.max(this.ch, this.far || 0); }
  // skip button / key: a tap drops the lines up to the next choice or objective, holding it for a second drops the whole chapter
  holdSkip(on, cancel = false) {
    if (on) { if (this.active || this.talking) this.skipT = 0; return; }
    const t = this.skipT; this.skipT = null; if (t == null || cancel) return; this.skipTalk();
  }
  skipTalk() {
    if (this.dlg.open && this.dlg.opts) { this.game.audio.deny(); return; }
    if (!this.dlg.open && !document.getElementById('card').classList.contains('on')) { if (this.active) this.game.feed('這裡沒有對話可以跳過，<b>按住</b>可以跳過整章'); return; }
    this.fast = true; if (this.dlg.open) { this.dlg.n = this.dlg.full.length; this.dlg.finish(0); }
  }
  drawSkip(dt) {
    const el = this.dlg.skipEl, on = this.active || this.talking; el.classList.toggle('on', !!on); if (!on) { this.skipT = null; return; }
    if (this.skipT != null && (this.skipT += dt) > 1.1) { this.skipT = null; if (this.active) { this.game.feed(`⏭ 跳過了${CHAPTERS[this.ch].sub}「${tr(CHAPTERS[this.ch].t)}」`); this.skip(); } else this.skipTalk(); return; }
    el.firstChild.style.width = `${this.active && this.skipT ? Math.min(1, this.skipT / 1.1) * 100 : 0}%`;
    const h = `${isTouch ? '' : `<b>${keyName('skip')}</b>`}${this.active ? this.talking && !this.dlg.opts ? '跳過對話・按住跳過整章' : '按住跳過整章' : '跳過'}`; if (h !== this.skipH) { this.skipH = h; el.lastChild.innerHTML = h; }
  }
  skip() { if (this.ch >= CHAPTERS.length) return; const i = this.ch; this.stop(); this.know(...(CHAPTERS[i].know || [])); if (CHAPTERS[i].novel && !this.game.hasNovel) this.lend(); if (!inXY(this.me.pos)) { this.me.standUp(true); this.game.teleport(V(5.8, ROOM.Y, 2), Math.PI); } this.ch = Math.max(i + 1, this.far || 0); this.save(); this.offer(); }
  // between chapters: mark the person who has something to say
  offer() { this.next = CHAPTERS[this.ch]?.who || null; this.callT = 12; }
  onBell(start) { if (!start) this.callT = 6; }
  onMatch(foe, win) { this.lastMatch = { foe, win }; }

  // ---- hooks from main.js
  key(code, acts) { if (acts.includes('skip') && (this.active || this.talking)) { this.holdSkip(true); return true; } return this.dlg.key(code, acts); }
  within(a) { const q = a.at(), p = this.me.pos; return Math.hypot(q.x - p.x, q.z - p.z) < a.r && Math.abs(q.y - p.y) < 1.5; }
  use() {
    const p = this.me, a = this.action; if (p.state !== 'free') return false;
    if (a && this.within(a)) { this.action = null; p.play('Interact', 0.1); a.res(); return true; }
    const c = this.near(); return c && this.wants(c) ? this.talk(c) : false;
  }
  near() { const p = this.me.pos; return this.game.chars.filter((c) => c !== this.me && c.alive && c.pos.distanceTo(p) < 2.3).sort((a, b) => this.wants(b) - this.wants(a) || a.pos.distanceTo(p) - b.pos.distanceTo(p))[0]; }      // whoever the story is about comes first
  wants(c) { return this.talkTo?.c === c || !this.active && this.next === c.id; }
  prompt() {
    const k = (t) => `<b>${isTouch ? '撿' : keyName('use')}</b> ${t}`; if (this.me.state !== 'free') return ''; if (this.action && this.within(this.action)) return k(this.action.label);
    const c = this.near(); return c && this.wants(c) ? k(`跟${c.name}說話`) : '';
  }
  talk(c) {
    if (!this.on) return false; if (this.talkTo?.c === c) { const t = this.talkTo; this.talkTo = null; t.res(); return true; }
    if (!this.active && this.next === c.id && c.brain?.mode !== 'fight') { if (this.game.schedule.inClass) { this.game.speech(c, '下課再說'); return true; } this.next = null; this.play(this.ch); return true; } return false;
  }
  // small talk with a classmate: three short conversations each, then their usual lines
  async chat(c) {
    if (this.talking || this.chatting) return; this.chatting = true; const n = this.run, g = this.game, list = CHATS[c.id] || PEOPLE[c.id]?.chats || [], scene = !this.active && g.love.next(c.id), i = this.bond[c.id] || 0, extra = [], b = c.brain, own = b && !b.cmd, sat = c.state === 'sit';
    if (own) b.cmd = { safe: true, face: sat ? null : () => this.me.pos, sit: sat, pose: b.act?.k === 'read' ? 'read' : null };
    try {
      if (c.id === 'ziqi') extra.push(['PK 一首！', async () => { await this.say(c.id, '來啊，輸的不准哭。'); const r = await this.guard(g.rhythm.play(c.name)); if (r) await this.say(c.id, r.win ? '…你是不是偷練過？' : '手速還差一點，再練練。'); }]);
      if (c.id === 'pinheng' && !this.active && g.schedule.left > 100) extra.push(['去活動中心打球', async () => { await this.say(c.id, '走，我先過去等你。'); const ct = g.room.courts[1]; b.act = { k: 'court', t: 400 }; b.gymSide = -1; b.gym = V(ct.cx - 3.6, 0, ct.cz); b.host = true; }]);
      if (c.id === 'tengfeng' && i >= 2 && !g.hasNovel) extra.push(['借我看一下碎星誌', async () => { await this.say(c.id, '可以，手洗乾淨。看到第幾章不要跟別人講。'); this.lend(); }]);
      if (scene) { await g.love.play(scene, this); extra.length = 0; }
      else if (i < list.length) {
        const L = list[i]; for (const [w, t] of L.lines) await this.say(w === 'me' ? 'me' : c.id, t);
        if (L.ask) { const k = await this.choose('me', L.ask[0], L.ask[1]); await this.say(c.id, L.ask[2][k]); } this.bond[c.id] = i + 1; this.save(); if (i + 1 === list.length) g.feed(`❤ 你和<b>${c.name}</b>變熟了`);
      } else { const T = (CAST[c.id] || PEOPLE[c.id]).talk; await this.say(c.id, T[Math.random() * T.length | 0]); }
      g.love.chatted(c.id);
      if (extra.length) { const k = await this.choose('me', '……', [...extra.map((e) => e[0]), '先這樣，掰']); if (extra[k]) await extra[k][1](); }
    } catch (e) { if (e !== STOP) console.error(e); }
    if (n !== this.run) return; this.chatting = false; if (own) b.cmd = null; this.shot = null;
  }
  // a single line outside a conversation (thanks for a gift, a scolding)
  async line(c, text) { if (this.talking) return; this.chatting = true; try { await this.say(c.id, text); } catch (e) { if (e !== STOP) console.error(e); } this.chatting = false; this.shot = this.look = null; }
  lend() { this.game.hasNovel = true; this.game.feed('📖 借到碎星誌：坐下後可以在位子上看'); }
  update(dt) {
    this.dlg.update(dt); this.drawSkip(dt); if (!this.on) return;
    for (const w of [...this.waits]) if (w.f(dt)) { const i = this.waits.indexOf(w); if (i >= 0) this.waits.splice(i, 1); w.r(); }
    if (!this.active && this.next && !this.game.schedule.inClass && !this.chatting && (this.callT -= dt) < 0) {
      const c = this.who(this.next); if (c && c.pos.distanceTo(this.me.pos) < 12) { this.callT = 22; this.game.speech(c, tr(CHAPTERS[this.ch].call)); }
    }
  }
  // objective line + floating marker + minimap target
  target() { if (!this.active && this.game.schedule.after) return this.game.night.stop; if (!this.on) return null; if (this.aim) return this.aim(); return !this.active && this.next && !this.game.schedule.inClass ? this.who(this.next)?.pos || null : null; }
  draw(camera) {
    const m = this.markEl, q = this.talking ? null : this.target();
    if (!this.active) { const C = this.on && CHAPTERS[this.ch], c = C && this.who(C.who), S = this.game.schedule, want = S.after ? '<b>放學</b>走天橋到對面搭公車回家' : c && !S.inClass ? `<b>${tr(C.sub)}</b>找${c.name}說話` : ''; if (want !== this.idle) { this.idle = want; this.goalEl.innerHTML = want; this.goalEl.style.display = want ? 'block' : 'none'; } } else this.idle = null;
    if (!q) { m.style.display = 'none'; return; }
    const p = this.me.pos, v = V(q.x, q.y + 2.25, q.z), d = v.distanceTo(p); v.project(camera); const back = v.z > 1; let x = v.x * (back ? -1 : 1), y = back ? -0.75 : v.y; const k = Math.max(Math.abs(x) / 0.94, Math.abs(y) / 0.78, 1); x /= k; y /= k;
    const f = placeName(q), here = placeName(p); m.style.display = 'block'; m.style.left = `${(x * 0.5 + 0.5) * innerWidth}px`; const tag = k === 1 && !back && this.game.chars.find((c) => c.tagTop != null && c.pos.distanceTo(q) < 0.3), top = (-y * 0.5 + 0.5) * innerHeight; m.style.top = `${tag ? Math.max(40, Math.min(top, tag.tagTop - 2)) : top}px`;   // above the name, not on it
    m.textContent = `${Math.max(1, Math.round(d - 2))} m${f && f !== here ? `　${f}` : ''}`;
  }
}
