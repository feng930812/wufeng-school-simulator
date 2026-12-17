// Dialogue box at the bottom of the screen: name, typewriter text, choices. Advance with the use key, left mouse, Space or Enter; choose with
// 1-3, or up / down and the use key. Also works by touch. say() and choose() return promises.
import { tr } from './text.js';
import { keyName } from './settings.js';
import { isTouch } from './touch.js';

const CSS = `
#dlg { position: fixed; left: 50%; bottom: 5vh; transform: translateX(-50%); width: min(860px, 92vw); z-index: 4; display: none; font-size: 21px; line-height: 1.7; text-shadow: 0 1px 2px #000; cursor: pointer; }
#dlg .who { display: inline-block; padding: 3px 22px 4px; background: #e8742c; font-weight: 800; letter-spacing: 3px; transform: skewX(-12deg); margin-left: 18px; } #dlg .who span { display: inline-block; transform: skewX(12deg); }
#dlg .who.me { background: #2c6fbf; } #dlg .who.staff { background: #7d3fa0; } #dlg .who.none { display: none; }
#dlg .txt { min-height: 74px; padding: 16px 30px 20px; background: linear-gradient(90deg, rgba(8,12,22,.92), rgba(8,12,22,.8)); border-left: 5px solid #e8742c; }
#dlg .txt i { opacity: .55; float: right; font-style: normal; font-size: 13px; margin-top: 12px; animation: blink 1s infinite alternate; } @keyframes blink { to { opacity: .15; } }
#dlg .opt { margin-top: 5px; padding: 8px 30px; background: rgba(8,12,22,.82); border-left: 5px solid transparent; } #dlg .opt.on { background: #f3f1ea; color: #14161c; text-shadow: none; border-left-color: #e8742c; } #dlg .opt b { opacity: .6; margin-right: 12px; } #dlg .opt.lock { opacity: .55; } #dlg .opt small { font-size: 13px; }
body.talk #slots, body.talk #prompt, body.talk #status, body.talk #mission, body.talk #cross, body.talk #tc, body.talk #goal, body.talk #cash, body.talk #clock, body.talk .tag { visibility: hidden; }
#bars { position: fixed; inset: 0; pointer-events: none; z-index: 2; } #bars::before, #bars::after { content: ''; position: absolute; left: 0; right: 0; height: 0; background: #000; transition: height .5s; } #bars::after { bottom: 0; } body.talk #bars::before, body.talk #bars::after { height: 6vh; }
#card { position: fixed; inset: 0; z-index: 4; display: grid; place-items: center; text-align: center; background: #05070c; opacity: 0; pointer-events: none; transition: opacity .9s; } #card.on { opacity: 1; } #card small { display: block; font-size: 18px; letter-spacing: 10px; color: #e8a25c; } #card b { display: block; font-size: 52px; letter-spacing: 14px; margin: 14px 0; font-family: "DFKai-SB", "Microsoft JhengHei", serif; } #card p { opacity: .75; font-size: 17px; white-space: pre-line; line-height: 2; }
#move { position: fixed; left: 0; right: 0; top: 30%; text-align: center; z-index: 3; pointer-events: none; opacity: 0; } #move.on { animation: mv 1.5s; } #move small { display: block; color: #ffdf9a; letter-spacing: 12px; } #move b { font: 900 74px "DFKai-SB", "Microsoft JhengHei", serif; color: #ffcf4a; text-shadow: 0 0 22px #ff8a1c, 0 4px 8px #000; letter-spacing: 16px; } @keyframes mv { 0% { opacity: 0; transform: scale(2.2); } 18% { opacity: 1; transform: none; } 75% { opacity: 1; } 100% { opacity: 0; } }
#skip { position: fixed; right: 24px; bottom: 30px; z-index: 4; display: none; padding: 9px 18px; font-size: 15px; color: #fff; background: rgba(8,12,18,.78); border: 1px solid rgba(255,255,255,.35); border-radius: 22px; overflow: hidden; cursor: pointer; touch-action: none; } #skip.on { display: block; } #skip u { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: #c8582a; } #skip span { position: relative; } #skip b { color: #111; background: #e9e9e9; border-radius: 4px; padding: 0 7px; margin-right: 6px; }
body.touch #skip { right: 12px; bottom: auto; top: 40%; padding: 12px 14px; font-size: 13px; z-index: 6; }
body.touch #dlg { font-size: 15px; bottom: 8px; width: min(620px, 78vw); } body.touch #dlg .txt { min-height: 44px; padding: 8px 18px 10px; } body.touch #dlg .opt { padding: 7px 18px; } body.touch #card b { font-size: 32px; }`;

export class Dialog {
  constructor(game) {
    this.game = game; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const mk = (id) => { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); return d; }; mk('bars'); this.card_ = mk('card'); this.move = mk('move');
    const el = this.el = mk('dlg'); this.open = false; this.done = null; this.sel = 0;
    const tap = (e) => { e.stopPropagation(); e.preventDefault(); const o = e.target.closest?.('.opt'); if (o) { this.sel = +o.dataset.i; this.pick(); } else this.next(); };
    el.addEventListener(isTouch ? 'touchend' : 'mousedown', tap);
    // skip button: tap = the rest of this talk, hold = the whole chapter
    const sk = this.skipEl = mk('skip'); sk.innerHTML = '<u></u><span></span>';
    for (const [t, on] of [['pointerdown', true], ['pointerup', false], ['pointerleave', false], ['pointercancel', false]]) sk.addEventListener(t, (e) => { e.stopPropagation(); e.preventDefault(); this.game.story?.holdSkip(on, t !== 'pointerup'); });
    for (const t of ['touchstart', 'mousedown']) sk.addEventListener(t, (e) => e.stopPropagation());
  }
  // opts: strings, or { t, lock } = shown grey with the reason, cannot be chosen
  show(who, cls, text, opts) {
    who = tr(who); text = tr(text); this.locks = opts?.map((o) => o.lock || ''); opts = opts && opts.map((o) => tr(o.t ?? o));
    this.open = true; document.body.classList.add('talk'); this.full = text; this.n = 0; this.opts = opts; this.sel = 0;
    this.el.style.display = 'block'; this.el.innerHTML = `<div class="who ${cls}"><span></span></div><div class="txt"><span></span></div>`;
    this.el.querySelector('.who span').textContent = who || ''; this.t = this.el.querySelector('.txt span');
    return new Promise((r) => { this.done = r; });
  }
  say(who, cls, text) { return this.show(who, cls, text, null); }
  choose(who, cls, text, opts) { return this.show(who, cls, text, opts); }
  update(dt) {
    if (!this.open || this.n >= this.full.length) return;
    this.n = Math.min(this.full.length, this.n + dt * 38); this.t.textContent = this.full.slice(0, Math.ceil(this.n)); if (this.n >= this.full.length) this.full_();
  }
  full_() {
    this.n = this.full.length; this.t.textContent = this.full;
    if (this.opts && !this.el.querySelector('.opt')) { this.opts.forEach((o, i) => { const d = document.createElement('div'); d.className = 'opt'; d.dataset.i = i; d.innerHTML = `<b>${i + 1}</b>`; d.append(o); if (this.locks?.[i]) { d.classList.add('lock'); const s = document.createElement('small'); s.textContent = `　🔒 需要 ${this.locks[i]}`; d.append(s); } this.el.appendChild(d); }); this.mark(); }
    else if (!this.opts && !this.el.querySelector('i')) { const i = document.createElement('i'); i.textContent = isTouch ? '點一下繼續' : `${keyName('use')} 繼續`; this.el.querySelector('.txt').prepend(i); }
  }
  mark() { this.el.querySelectorAll('.opt').forEach((d, i) => d.classList.toggle('on', i === this.sel)); }
  next() { if (!this.open) return; if (this.n < this.full.length) { this.full_(); return; } if (this.opts) { this.pick(); return; } this.finish(0); }
  pick() { if (this.n < this.full.length) { this.full_(); return; } if (this.locks?.[this.sel]) { this.game.audio.deny(); return; } this.finish(this.sel); }
  finish(v) { this.game.audio.uiMove(); const d = this.done; this.done = null; this.close(); d?.(v); }
  close() { this.open = false; this.el.style.display = 'none'; clearTimeout(this.off); this.off = setTimeout(() => { if (!this.open) document.body.classList.remove('talk'); }, 60); }
  key(code, acts) {
    if (!this.open) return false; const n = this.opts?.length || 0, m = /^Digit([1-9])$/.exec(code);
    if (m && n && +m[1] <= n && this.n >= this.full.length) { this.sel = +m[1] - 1; this.pick(); }
    else if (n && (acts.includes('fwd') || code === 'ArrowUp')) { this.sel = (this.sel + n - 1) % n; this.mark(); this.game.audio.uiMove(); }
    else if (n && (acts.includes('back') || code === 'ArrowDown')) { this.sel = (this.sel + 1) % n; this.mark(); this.game.audio.uiMove(); }
    else if (acts.includes('use') || acts.includes('attack') || code === 'Space' || code === 'Enter') this.next();
    return true;
  }
  card(small, big, text = '') { this.card_.innerHTML = '<div><small></small><b></b><p></p></div>'; for (const [q, t] of [['small', small], ['b', big], ['p', text]]) this.card_.querySelector(q).textContent = tr(t).replaceAll('{me}', this.game.player?.name || ''); this.card_.classList.add('on'); }
  uncard() { this.card_.classList.remove('on'); }
  banner(a, b) { a = tr(a); b = tr(b); this.move.innerHTML = '<small></small><b></b>'; this.move.firstChild.textContent = a; this.move.lastChild.textContent = b; this.move.classList.remove('on'); void this.move.offsetWidth; this.move.classList.add('on'); }
}
