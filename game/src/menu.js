// Esc pause menu in the style of GTA V: header with name and cash, a row of tabs, a list on the left and details on the right.
// Keyboard: Q/E tabs, arrows move / adjust, Enter select, Esc back. Everything also works by mouse and touch.
import { STATS } from './stats.js';
import { tr } from './text.js';
import { ACTIONS, settings, saveSettings, resetKeys, bindable, bind, keyName } from './settings.js';
import { isTouch } from './touch.js';
import { CHAPTERS } from './story.js';

const CSS = `
#gmenu { position: fixed; inset: 0; z-index: 6; display: none; flex-direction: column; padding: 5vh 8vw 4vh; box-sizing: border-box; background: linear-gradient(rgba(0,0,0,.72), rgba(8,14,26,.6)); font-size: 16px; }
#gmenu.on { display: flex; }
body.paused > canvas { filter: grayscale(.75) blur(3px) brightness(.7); } body.paused #hud { visibility: hidden; }
#gmenu header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 10px; }
#gmenu h1 { font-size: 34px; margin: 0; font-weight: 800; letter-spacing: 2px; } #gmenu h1 small { font-size: 15px; opacity: .7; font-weight: 400; margin-left: 10px; letter-spacing: 0; }
#gmenu .me { text-align: right; line-height: 1.35; font-size: 14px; } #gmenu .me b { font-size: 17px; } #gmenu .me .cash { color: #8fd98f; font-weight: 700; font-size: 18px; }
#gmenu nav { display: flex; gap: 4px; margin-bottom: 4px; }
#gmenu nav button { flex: 1; font: inherit; font-size: 15px; color: #fff; background: rgba(0,0,0,.72); border: 0; border-top: 4px solid rgba(80,140,200,.45); padding: 9px 4px; cursor: pointer; }
#gmenu nav button.on { background: #f2f2f2; color: #111; border-top-color: #5db6e8; font-weight: 700; }
#gmenu main { flex: 1; min-height: 0; display: flex; gap: 4px; }
#gmenu .side { width: 30%; min-width: 150px; } #gmenu .body { flex: 1; min-width: 0; } #gmenu .scroll { max-height: 100%; overflow: auto; scrollbar-width: thin; scrollbar-color: #888 transparent; }
#gmenu .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; box-sizing: border-box; min-height: 38px; margin-bottom: 2px; padding: 6px 14px; background: rgba(0,0,0,.6); color: #fff; border: 0; font: inherit; text-align: left; cursor: pointer; }
#gmenu .row.sel { background: #f2f2f2; color: #111; } #gmenu .row.mark { border-left: 5px solid #5db6e8; }
#gmenu .row.plain { cursor: default; } #gmenu .row.done { color: #8fd98f; } #gmenu .row.done.sel { color: #1d6b1d; }
#gmenu .head { padding: 7px 14px; margin: 0 0 2px; background: rgba(40,80,120,.75); font-weight: 700; font-size: 14px; }
#gmenu kbd { font: 700 14px/1 inherit; font-family: inherit; min-width: 26px; text-align: center; padding: 6px 9px; border-radius: 4px; background: #e8e8e8; color: #111; box-shadow: 0 2px 0 #999; white-space: nowrap; }
#gmenu .row.wait { background: #e9a83a; color: #111; } #gmenu input[type=range] { width: min(240px, 40%); accent-color: #5db6e8; } #gmenu .val { width: 46px; text-align: right; font-variant-numeric: tabular-nums; }
#gmenu .text { padding: 16px 20px; background: rgba(0,0,0,.6); line-height: 1.8; } #gmenu .text p { margin: 0 0 8px; }
#gmenu footer { margin-top: 10px; display: flex; justify-content: flex-end; gap: 18px; font-size: 13px; opacity: .85; flex-wrap: wrap; } #gmenu footer kbd { padding: 3px 7px; font-size: 12px; margin-right: 5px; }
#gmenu .mapbox { flex: 1; display: grid; place-items: center; background: rgba(0,0,0,.5); min-height: 0; overflow: hidden; }
#mbtn { position: fixed; z-index: 4; left: 8px; top: 8px; width: 42px; height: 36px; border: 0; border-radius: 8px; background: rgba(10,14,20,.62); color: #fff; font-size: 20px; display: none; } body.touch.playing #mbtn { display: block; }
body.touch #gmenu { padding: 8px 14px; font-size: 13px; } body.touch #gmenu h1 { font-size: 18px; } body.touch #gmenu h1 small, body.touch #gmenu footer { display: none; } body.touch #gmenu .me { font-size: 11px; display: flex; gap: 12px; align-items: baseline; } body.touch #gmenu nav button { font-size: 13px; padding: 6px 2px; } body.touch #gmenu .row { min-height: 32px; padding: 4px 10px; }`;

export class PauseMenu {
  // hooks: missions() -> [{ text, done, reward }], report() -> html, close(), restart(), reset()
  constructor(game, hooks) {
    this.game = game; this.hooks = hooks; this.open = false; this.tab = 0; this.sub = 0; this.focus = -1; this.waiting = null;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const el = this.el = document.createElement('div'); el.id = 'gmenu'; document.body.appendChild(el);
    this.tabs = [['地圖', 'map'], ['劇情', 'story'], ['任務', 'missions'], ['能力', 'ability'], ['統計', 'stats'], ['設定', 'settings'], ['遊戲', 'system']];
    addEventListener('keydown', (e) => this.key(e), true);
    addEventListener('mousedown', (e) => { if (this.waiting) { e.preventDefault(); e.stopPropagation(); this.assign('Mouse' + e.button); } }, true);
    if (isTouch) { const b = document.createElement('button'); b.id = 'mbtn'; b.textContent = '☰'; b.onclick = () => this.show(); document.body.appendChild(b); }
  }
  show(tab = this.tab) {
    if (this.open) return; this.open = true; this.since = performance.now(); this.tab = tab; this.waiting = null; this.focus = -1;
    document.body.classList.add('paused'); this.el.classList.add('on'); this.game.audio.pause(true); this.game.audio.uiOk(); this.draw();
  }
  hide() {
    if (!this.open) return; this.open = false; this.waiting = null;
    document.body.classList.remove('paused'); this.el.classList.remove('on'); this.game.audio.pause(false); this.game.audio.uiBack(); this.hooks.close();
  }
  go(tab) { const n = this.tabs.length; this.tab = (tab + n) % n; this.sub = 0; this.focus = -1; this.game.audio.uiMove(); this.draw(); }

  draw() {
    const g = this.game, kind = this.tabs[this.tab][1], keep = this.el.querySelector('.body .scroll')?.scrollTop || 0;
    this.el.innerHTML = `<header><h1>霧峰農工模擬器<small>${kind === 'map' ? '校園導覽圖' : ''}</small></h1><div class="me"><b></b><br><span>${g.schedule?.label?.() || ''}</span><br><span class="cash">$${(g.money?.have ?? 0).toLocaleString()}</span></div></header>
      <nav>${this.tabs.map(([t], i) => `<button class="${i === this.tab ? 'on' : ''}" data-t="${i}">${t}</button>`).join('')}</nav><main></main>
      <footer><span><kbd>Q</kbd><kbd>E</kbd>切換分頁</span><span><kbd>↑</kbd><kbd>↓</kbd>選擇</span><span><kbd>←</kbd><kbd>→</kbd>調整</span><span><kbd>Enter</kbd>確定</span><span><kbd>Esc</kbd>回到遊戲</span></footer>`;
    this.el.querySelector('.me b').textContent = g.player?.name || '';
    for (const b of this.el.querySelectorAll('nav button')) b.onclick = () => this.go(+b.dataset.t);
    this.main = this.el.querySelector('main'); this.rows = [];
    this[kind]();
    const sc = this.el.querySelector('.body .scroll'); if (sc && this.keepScroll) sc.scrollTop = keep; this.keepScroll = false;
    this.mark();
  }
  // a selectable row; o = { act, adjust(dir), cls, html }
  row(parent, html, o = {}) {
    const r = document.createElement(o.adjust || o.plain ? 'div' : 'button'); r.className = 'row ' + (o.cls || '') + (o.plain ? ' plain' : ''); r.innerHTML = html; parent.appendChild(r);
    const i = this.rows.push({ el: r, ...o }) - 1;
    r.onmouseenter = () => { if (this.waiting) return; this.focus = i; this.mark(); }; if (o.act) r.onclick = () => { this.focus = i; o.act(); };
    return r;
  }
  mark() { this.rows.forEach((r, i) => r.el.classList.toggle('sel', i === this.focus)); }
  pane(cls = 'body') { const d = document.createElement('div'); d.className = cls; const s = document.createElement('div'); s.className = 'scroll'; d.appendChild(s); this.main.appendChild(d); return s; }

  map() {
    const d = document.createElement('div'); d.className = 'mapbox'; const c = document.createElement('canvas'); d.appendChild(c); this.main.appendChild(d);
    const r = d.getBoundingClientRect(); this.game.minimap.drawBig(c, r.width - 8, r.height - 8, '');
  }
  missions() {
    const list = this.hooks.missions(), n = list.filter((m) => m.done).length, s = this.pane();
    s.innerHTML = `<div class="head">任務進度　${n} / ${list.length}（${Math.round(n / list.length * 100)}%）</div>`;
    for (const m of [...list.filter((x) => !x.done), ...list.filter((x) => x.done)]) this.row(s, `<span>${m.done ? '✔' : '☐'} ${m.text}</span><span>$${m.reward}</span>`, { plain: true, cls: m.done ? 'done' : '' });
  }
  story() {
    const S = this.hooks.story(), side = this.pane('side'), s = this.pane(), head = (t) => { const h = document.createElement('div'); h.className = 'head'; h.textContent = t; s.appendChild(h); };
    if (S.ch < CHAPTERS.length) this.row(side, S.active ? '跳過這一章' : '跳過下一章', { act: () => { if (!this.armSkip) { this.armSkip = true; this.game.audio.deny(); side.firstChild.textContent = '再按一次確定跳過'; return; } this.armSkip = false; this.hide(); S.skip(); } });
    this.row(side, S.on ? '自由活動（暫停劇情）' : '繼續劇情', { act: () => { S.on = !S.on; if (S.on) S.offer(); else S.stop(); this.game.audio.uiOk(); this.hide(); } });
    head('章節（選擇可以重看）'); CHAPTERS.forEach((c, i) => { const far = Math.max(S.ch, S.far || 0), ok = i <= far; this.row(s, `<span>${tr(c.sub)}　${ok ? tr(c.t) : '？？？'}</span><span>${S.active && i === S.ch ? '進行中' : i < far ? '✔' : i === far ? '下一章' : ''}</span>`, ok ? { act: () => { this.hide(); S.on = true; S.play(i); }, cls: i < S.ch ? 'done' : '' } : { plain: true }); });
    head('好感度（聊天、送吃的會提升）'); for (const c of this.game.chars) if (this.game.love.has(c.id)) this.row(s, `<span>${c.name}</span><span>${this.game.love.hearts(c.id)}　${this.game.love.level(c.id)} ${this.game.love.get(c.id)}</span>`, { plain: true });
  }
  ability() {
    const St = this.game.stats, s = this.pane(); s.innerHTML = '<div class="head">能力值（最高 100）</div>';
    for (const [k, q] of Object.entries(STATS)) { const on = St.known(k), v = St.get(k); this.row(s, on ? `<span style="width:7em">${q.icon} ${q.name}</span><span style="flex:1;height:10px;background:rgba(255,255,255,.14);margin:0 16px;align-self:center"><span style="display:block;height:100%;width:${v}%;background:#e8a25c"></span></span><span style="width:2.5em;text-align:right">${v}</span>` : '<span>❔ ？？？</span><span>隱藏屬性</span>', { plain: true }); const t = document.createElement('div'); t.className = 'text'; t.style.cssText = 'opacity:.65;font-size:13px;margin:-2px 0 8px 14px'; t.textContent = on ? `${q.note}。提升方式：${q.how}` : '還沒發現'; s.appendChild(t); }
    const n = document.createElement('div'); n.className = 'text'; n.innerHTML = `<p>跑步速度 ×${St.speed.toFixed(2)}　攻擊傷害 ×${St.damage.toFixed(2)}</p>`; s.appendChild(n);
  }
  stats() { const s = this.pane(); s.innerHTML = `<div class="text">${this.hooks.report()}</div>`; }
  settings() {
    const cats = [...(isTouch ? [] : [['按鍵設定', 'keysPane']]), ['聲音', 'soundPane'], ['操控與畫面', 'viewPane']];
    const side = this.pane('side'); cats.forEach(([t], i) => this.row(side, t, { cls: i === this.sub ? 'mark' : '', act: () => { this.sub = i; this.game.audio.uiOk(); this.draw(); } }));
    this[cats[this.sub][1]](this.pane());
  }
  keysPane(s) {
    let grp = '';
    for (const [id, label, , group] of ACTIONS) {
      if (group !== grp) { grp = group; const h = document.createElement('div'); h.className = 'head'; h.textContent = group; s.appendChild(h); }
      const w = this.waiting === id;
      this.row(s, `<span>${label}</span><kbd>${w ? '請按下新按鍵…（Esc 取消）' : keyName(id)}</kbd>`, { cls: w ? 'wait' : '', act: () => { if (this.waiting) return; this.game.audio.uiOk(); setTimeout(() => { this.waiting = id; this.redraw(); }, 0); } });
    }
    const h = document.createElement('div'); h.className = 'head'; h.textContent = '固定按鍵'; s.appendChild(h);
    for (const [a, b] of [['切換道具（1＝空手）', '1～8 / 滾輪'], ['暫停選單', 'Esc']]) this.row(s, `<span>${a}</span><kbd>${b}</kbd>`, { plain: true });
    this.row(s, '<span>恢復預設按鍵</span>', { act: () => { resetKeys(); this.game.audio.uiOk(); this.redraw(); } });
  }
  assign(code) {
    const id = this.waiting;
    if (!bindable(code)) { this.game.audio.deny(); return; }
    this.waiting = null; const other = bind(id, code); this.game.audio.uiOk(); this.redraw();
    if (other) { const k = this.rows.find((r) => r.el.querySelector('span')?.textContent === other); if (k) k.el.querySelector('kbd').insertAdjacentHTML('beforebegin', '<span style="margin-left:auto;color:#e9a83a;font-size:13px">按鍵重複，已互換</span>'); }
  }
  redraw() { this.keepScroll = true; const f = this.focus; this.draw(); this.focus = f; this.mark(); }
  slider(s, label, key, note = '') {
    const set = (v) => { settings[key] = Math.max(0, Math.min(100, v)); inp.value = settings[key]; r.querySelector('.val').textContent = settings[key]; saveSettings(); };
    const r = this.row(s, `<span style="flex:1">${label}${note ? `<small style="opacity:.65">　${note}</small>` : ''}</span><input type="range" min="0" max="100" step="5"><span class="val">${settings[key]}</span>`, { adjust: (d) => { set(settings[key] + d * 5); this.game.audio.uiMove(); } });
    const inp = r.querySelector('input'); inp.value = settings[key]; inp.oninput = () => set(+inp.value); inp.onchange = () => { inp.blur(); this.game.audio.uiMove(); };
  }
  choice(s, label, key, opts) {
    const step = (d) => { const i = opts.findIndex(([v]) => v === settings[key]); settings[key] = opts[(i + d + opts.length) % opts.length][0]; saveSettings(); this.game.audio.uiMove(); this.redraw(); };
    this.row(s, `<span>${label}</span><span>‹　${opts.find(([v]) => v === settings[key])?.[1]}　›</span>`, { adjust: step, act: () => step(1) });
  }
  soundPane(s) { this.slider(s, '主音量', 'master'); this.slider(s, '背景音樂', 'music'); this.slider(s, '音效', 'sfx'); this.slider(s, '人物語音', 'voice', '放入錄音檔後才有聲音'); }
  viewPane(s) {
    this.slider(s, isTouch ? '視角靈敏度' : '滑鼠靈敏度', 'sens');
    this.choice(s, '上下反轉', 'invertY', [[false, '關'], [true, '開']]);
    this.choice(s, '被打時畫面晃動', 'shake', [[true, '開'], [false, '關']]);
    this.choice(s, '操作提示', 'hints', [[true, '顯示'], [false, '隱藏']]);
    this.choice(s, '畫質', 'quality', [['high', '高'], ['mid', '中'], ['low', '低（較順）']]);
  }
  system() {
    const s = this.pane('side'), h = this.hooks; let armed = false;
    this.row(s, '繼續遊戲', { act: () => this.hide() });
    const r = this.row(s, '重設任務進度和金錢', { act: () => { if (!armed) { armed = true; r.textContent = '再按一次確定重設'; this.game.audio.deny(); return; } h.reset(); this.game.audio.uiOk(); this.draw(); } });
    this.row(s, '回到標題畫面 / 改名字', { act: () => h.restart() });
    this.pane().innerHTML = '<div class="text"><p>跟著黃色標記找人說話就會推進劇情；不想跑劇情，就在「劇情」頁改成自由活動。上課鐘響要回自己的位子坐好。</p><p>完成任務、上完課、打贏羽球都能賺錢，可以到晴峰樓地下室的合作社，或向陽樓門口的販賣機花掉。</p><p>麻煩值兩顆星以上，王教官會來抓你，被抓到要罰錢。</p></div>';
  }

  key(e) {
    if (!this.open) return;
    e.stopImmediatePropagation(); if (e.code === 'F5' || e.code === 'F11' || e.code === 'F12') return; e.preventDefault();
    if (this.waiting) { if (e.repeat) return; if (e.code === 'Escape') { this.waiting = null; this.game.audio.uiBack(); this.redraw(); } else this.assign(e.code); return; }
    const live = this.rows.filter((r) => !r.plain), n = this.rows.length;
    const move = (d) => { if (!n) return; this.focus = this.focus < 0 ? (d > 0 ? 0 : n - 1) : (this.focus + d + n) % n; this.mark(); this.rows[this.focus].el.scrollIntoView({ block: 'nearest' }); this.game.audio.uiMove(); };
    const r = this.rows[this.focus];
    if (e.code === 'Escape') { if (!e.repeat && performance.now() - this.since > 200) this.hide(); }          // not the same key press that opened it
    else if (e.code === 'KeyQ') this.go(this.tab - 1); else if (e.code === 'KeyE') this.go(this.tab + 1);
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') move(1); else if (e.code === 'ArrowUp' || e.code === 'KeyW') move(-1);
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') r?.adjust?.(-1); else if (e.code === 'ArrowRight' || e.code === 'KeyD') r?.adjust?.(1);
    else if ((e.code === 'Enter' || e.code === 'Space') && live.length && !e.repeat) r?.act?.();
  }
}
