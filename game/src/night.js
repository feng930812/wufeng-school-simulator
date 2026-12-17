// Between two school days: going home, the report card, and the next morning. Also the short black-out when the player sleeps or plays through a lesson.
import * as THREE from 'three';
import { isTouch } from './touch.js';
import { keyName } from './settings.js';
import { DAYS } from './timetable.js';

const CSS = `#night { position: fixed; inset: 0; z-index: 5; display: grid; place-items: center; background: #05070c; opacity: 0; pointer-events: none; transition: opacity .6s; text-align: center; overflow: auto; } #night.on { opacity: 1; pointer-events: auto; }
#night small { display: block; font-size: 17px; letter-spacing: 8px; color: #e8a25c; } #night b.t { display: block; font-size: 46px; margin: 8px 0 4px; } #night p { opacity: .75; margin: 6px 0 0; } #night .rep { display: inline-block; margin-top: 18px; text-align: left; padding: 16px 26px; background: rgba(255,255,255,.06); border-left: 4px solid #e8742c; font-size: 15px; line-height: 1.7; } #night i { display: block; margin-top: 18px; font-style: normal; opacity: .6; font-size: 14px; }
body.touch #night b.t { font-size: 30px; } body.touch #night .rep { font-size: 12px; line-height: 1.45; padding: 8px 16px; margin-top: 8px; }`;
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000)), V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Night {
  constructor(game, report) {
    this.game = game; this.report = report; this.busy = false; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const el = this.el = document.createElement('div'); el.id = 'night'; document.body.appendChild(el); el.addEventListener('click', () => this.go?.());
    addEventListener('keydown', (e) => { if (this.go && !e.repeat) { e.preventDefault(); e.stopPropagation(); this.go(); } }, true); this.hint = '從校門離開學校';
    this.stop = V(18, 0, 43);                                               // where one leaves for home
  }
  show(small, big, text = '', html = '') { this.el.innerHTML = `<div><small>${small}</small><b class="t">${big}</b><p>${text}</p>${html}</div>`; this.el.classList.add('on'); }
  hide() { this.el.classList.remove('on'); }
  // black out, let time pass
  async skip(big, text, s) { this.busy = true; this.show('', big, text); await sleep(s); this.hide(); this.busy = false; }
  schoolOut() { this.game.feed('🚌 可以回家了：從校門出去；想留下來打球、逛合作社也可以'); }
  near() { const g = this.game, p = g.player; return g.schedule.after && !this.busy && !g.story?.active && p.state === 'free' && p.pos.distanceTo(this.stop) < 3; }
  prompt(k) { return this.near() ? `${k} 回家` : ''; }
  use() { if (!this.near()) return false; this.goHome(); return true; }
  async goHome(why = '') {
    const g = this.game, S = g.schedule, p = g.player; if (this.busy) return; this.busy = true; g.freeze = true; g.match?.end?.(); g.shop.toggle(false); if (g.story?.chatting || g.story?.talking) g.story.stop();
    this.show(`第 ${S.day} 天　星期${S.week}`, why === 'late' ? '天黑了' : '回家', why === 'late' ? '警衛來巡邏，把你請出學校。' : '今天就到這裡。'); await sleep(1.8);
    this.show(`第 ${S.day} 天　星期${S.week}`, '今日成績單', '', `<div class="rep">${this.report()}</div><i>${isTouch ? '點一下' : '按任意鍵'}睡覺，到明天</i>`); await sleep(0.5); await new Promise((r) => { this.go = r; }); this.go = null;
    await this.morning();
  }
  async morning() {
    const g = this.game, S = g.schedule, p = g.player; S.dawn(); this.show(`星期${S.week}`, `第 ${S.day} 天`, S.day % 5 === 1 && S.day > 1 ? '放完假，新的一週。' : '鬧鐘響了三次。');
    g.newDay(); await sleep(2); g.freeze = false; this.busy = false; this.hide(); g.story?.offer?.(); void p; void DAYS; void keyName;
  }
}
