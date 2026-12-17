// Between two school days: going home, the report card, and the next morning. Also the short black-out when the player sleeps or plays through a lesson.
import * as THREE from 'three';
import { isTouch } from './touch.js';
import { keyName } from './settings.js';
import { BUS } from './street.js';

const CSS = `#night { position: fixed; inset: 0; z-index: 5; display: grid; place-items: center; background: #05070c; opacity: 0; pointer-events: none; transition: opacity .6s; text-align: center; overflow: auto; } #night.on { opacity: 1; pointer-events: auto; }
#night small { display: block; font-size: 17px; letter-spacing: 8px; color: #e8a25c; } #night b.t { display: block; font-size: 46px; margin: 8px 0 4px; } #night p { opacity: .75; margin: 6px 0 0; } #night .rep { display: inline-block; margin-top: 18px; text-align: left; padding: 16px 26px; background: rgba(255,255,255,.06); border-left: 4px solid #e8742c; font-size: 15px; line-height: 1.7; } #night i { display: block; margin-top: 18px; font-style: normal; opacity: .6; font-size: 14px; }
body.touch #night b.t { font-size: 30px; } body.touch #night .rep { font-size: 12px; line-height: 1.45; padding: 8px 16px; margin-top: 8px; }`;
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000)), V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Night {
  constructor(game, report) {
    this.game = game; this.report = report; this.busy = false; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const el = this.el = document.createElement('div'); el.id = 'night'; document.body.appendChild(el); el.addEventListener('click', () => this.go?.());
    addEventListener('keydown', (e) => { if (this.go && !e.repeat) { e.preventDefault(); e.stopPropagation(); this.go(); } }, true); this.hint = '走天橋到對面的公車站牌搭車回家';
    this.stop = BUS.home.door;                                               // where one leaves for home
  }
  show(small, big, text = '', html = '') { this.el.innerHTML = `<div><small>${small}</small><b class="t">${big}</b><p>${text}</p>${html}</div>`; this.el.classList.add('on'); }
  hide() { this.el.classList.remove('on'); }
  // black out, let time pass
  async skip(big, text, s) { this.busy = true; this.show('', big, text); await sleep(s); this.hide(); this.busy = false; }
  schoolOut() { this.game.feed('🚌 可以回家了：出校門、走天橋到對面的公車站牌。想留下來打球、逛合作社也可以'); }
  near() { const g = this.game, p = g.player; return g.schedule.after && !this.busy && !g.story?.active && p.state === 'free' && p.pos.distanceTo(this.stop) < 3; }
  prompt(k) { return this.near() ? `${k} 搭公車回家` : ''; }
  use() { if (!this.near()) return false; this.goHome(); return true; }
  async goHome(why = '') {
    const g = this.game, S = g.schedule, p = g.player; if (this.busy) return; this.busy = true; g.freeze = true; g.match?.end?.(); g.shop.toggle(false); if (g.story?.chatting || g.story?.talking) g.story.stop();
    if (why !== 'late') { g.freeze = false; await this.board(); g.freeze = true; }
    this.show(`第 ${S.day} 天　星期${S.week}`, why === 'late' ? '天黑了' : '回家', why === 'late' ? '警衛來巡邏，把你請出學校，只好搭末班車。' : '公車上睡著了，差點坐過站。'); await sleep(1.8);
    this.show(`第 ${S.day} 天　星期${S.week}`, '今日成績單', '', `<div class="rep">${this.report()}</div><i>${isTouch ? '點一下' : '按任意鍵'}睡覺，到明天</i>`); await sleep(0.5); await new Promise((r) => { this.go = r; }); this.go = null;
    await this.morning();
  }
  async morning() {
    const g = this.game, S = g.schedule, p = g.player; S.dawn(); this.show(`星期${S.week}`, `第 ${S.day} 天`, S.day % 5 === 1 && S.day > 1 ? '放完假，新的一週。' : '鬧鐘響了三次。');
    g.newDay(); await sleep(1.8); g.freeze = false; await this.arrive(); this.busy = false; g.story?.offer?.();
  }
  // ---- the two bus scenes; any key cuts them short
  cam(x, y, z, tx, ty, tz) { const c = this.game.camOverride ||= { pos: V(0, 0, 0), at: V(0, 0, 0) }; c.pos.set(x, y, z); c.at.set(tx, ty, tz); }
  async scene(S, f) {
    const g = this.game, p = g.player, T = g.traffic; let cut; const key = new Promise((r) => { cut = r; }); setTimeout(() => { if (this.busy) this.go = () => { this.go = null; cut(); }; }, 900); p.root.visible = false;
    const follow = setInterval(() => { const x = T.bus.position.x, k = S.dir; this.cam(x * 0.55 + S.x * 0.45 + k * 9, 2.3, S.z + (S.z < 60 ? 9.5 : -9.5), x + k * 1.5, 1.7, S.z); }, 15); this.cam(S.x + S.dir * -20, 2.3, S.z + (S.z < 60 ? 9.5 : -9.5), S.x - S.dir * 60, 1.7, S.z);
    await Promise.race([f(T), key]); clearInterval(follow); this.go = null; T.run = null; g.camOverride = null; p.root.visible = true;
  }
  async arrive() {
    const g = this.game, S = BUS.morning, T = g.traffic, out = () => g.teleport(S.door, 0);
    const go = this.scene(S, async () => { const d = T.drive(S, false, 4.6); this.hide(); await d; g.audio.noise(0.5, { freq: 3000, type: 'highpass', gain: 0.12, decay: 0.45 }); await T.door(true); await sleep(0.3); }); this.hide(); await go;
    T.bus.position.set(S.x, 0, S.z); T.bus.rotation.y = Math.PI; T.bus.visible = true; out(); g.setYaw(Math.PI / 2); g.feed('🚌 霧峰農工到了。沿著人行道往前走就是校門'); T.door(false).then(() => T.drive(S, true, 5));
  }
  async board() {
    const g = this.game, S = BUS.home, T = g.traffic; g.player.vel.set(0, 0, 0);
    await this.scene(S, async () => { const p = g.player; p.root.visible = true; await T.drive(S, false, 3.8); await T.door(true); p.root.visible = false; await T.door(false, 0.5); await T.drive(S, true, 3); }); T.bus.visible = false;
  }
}
