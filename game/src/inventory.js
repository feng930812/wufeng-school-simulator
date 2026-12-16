// GTA-style item carousel for the player: slot 0 is bare hands, then whatever has been picked up.
// The item in use is the character's normal `held` prop; the others are "stowed" (physics body disabled, hidden).
// Heavy things (desk-sized, bikes, TV) are carried two-handed and cannot be stowed: switching away puts them down.
import { keyName } from './settings.js';
export const ICON = { chair: '🪑', broom: '🧹', pan: '🧹', racket: '🏸', ball: '🏀', books: '📚', bag: '🎒', bottle: '🍼', drink: '🥤', food: '🍱', cone: '🚧', trash: '🗑️', tv: '📺', table: '🪵', bike: '🚲', pencil: '✏️' };
const MAX = 7, MAX_MASS = 5;

export class Inventory {
  constructor(game) {
    this.game = game; this.items = []; this.wheel = null; this.sig = '';
    const bar = this.bar = document.createElement('div'); bar.id = 'slots';
    document.getElementById('hud').appendChild(bar);
    const w = this.el = document.createElement('div'); w.id = 'wheel'; document.getElementById('hud').appendChild(w);
  }
  get ch() { return this.game.player; }
  get cur() { return this.ch.held ? this.items.indexOf(this.ch.held) : -1; }     // -1 = bare hands
  canStow(p) { return p.body.mass() <= MAX_MASS; }

  // put away whatever is in the hands (or set it down if it is too big)
  stow() {
    const ch = this.ch, p = ch.held; if (!p) return true;
    if (!this.canStow(p) || !this.items.includes(p) && this.items.length >= MAX) { ch.drop(); return false; }
    ch.held = null; p.stowed = true; p.held = true; p.holder = ch; p.group.visible = false; p.body.setEnabled(false);
    if (!this.items.includes(p)) this.items.push(p);
    return true;
  }
  // i = -1: bare hands
  select(i) {
    const ch = this.ch; this.sync();
    if (!['free', 'guard'].includes(ch.state)) return false;
    if (i >= this.items.length || i === this.cur) return false;
    const want = i < 0 ? null : this.items[i];
    this.stow();
    if (want) {
      const t = ch.chest; want.stowed = false; want.group.visible = true; want.body.setEnabled(true);
      want.body.setTranslation(t, true); ch.held = want; want.held = true; want.holder = ch;
    }
    this.game.audio.swap?.(); this.sync(); return true;
  }
  cycle(dir) { this.sync(); const n = this.items.length + 1; if (n > 1) this.select((this.cur + 1 + dir + n) % n - 1); }
  pick(prop) {
    this.sync(); const ch = this.ch;
    if (ch.state !== 'free') return false;
    if (this.items.filter((p) => p !== ch.held || this.canStow(p)).length >= MAX) { this.game.feed(`背包滿了（按 ${keyName('drop')} 放下手上的東西）`); return false; }
    this.stow(); ch.pick(prop);
    if (ch.held !== prop) return false;
    this.items.push(prop); this.sync(); return true;
  }
  find(kind) { this.sync(); return this.items.findIndex((p) => p.kind === kind); }
  // items leave the list when dropped, thrown, drunk or broken
  sync() { this.items = this.items.filter((p) => !p.broken && (p === this.ch.held || p.stowed)); if (this.ch.held && !this.items.includes(this.ch.held)) this.items.push(this.ch.held); }

  // ---- HUD
  draw() {
    this.sync();
    const cur = this.cur, sig = cur + '|' + this.items.map((p) => p.name + p.kind).join(',') + (this.wheel ? 'w' + this.wheel.sel : '');
    if (sig === this.sig) return; this.sig = sig;
    const cell = (i) => (i < 0 ? ['✊', '空手'] : [this.items[i].icon || ICON[this.items[i].kind] || '📦', this.items[i].name]);
    this.bar.innerHTML = [...Array(this.items.length + 1).keys()].map((k) => { const [ic, nm] = cell(k - 1); return `<div data-i="${k - 1}" class="${k - 1 === cur ? 'on' : ''}"><i>${k + 1}</i>${ic}<span>${nm}</span></div>`; }).join('');
    this.el.style.display = this.wheel ? 'block' : 'none';
    if (this.wheel) {
      const n = MAX + 1, sel = this.wheel.sel;
      this.el.innerHTML = [...Array(n).keys()].map((k) => {
        const a = k / n * Math.PI * 2 - Math.PI / 2, has = k <= this.items.length, [ic] = has ? cell(k - 1) : ['·'];
        return `<div class="${has && k === sel ? 'on' : ''} ${has ? '' : 'no'}" style="left:${50 + Math.cos(a) * 38}%;top:${50 + Math.sin(a) * 38}%">${ic}</div>`;
      }).join('') + `<b>${cell(sel - 1)[1]}</b>`;
    }
  }
  // hold Tab: pick with the mouse direction or the scroll wheel, release to equip
  openWheel() { if (!this.wheel) { this.sync(); this.wheel = { x: 0, y: 0, sel: this.cur + 1 }; } }
  wheelMove(dx, dy) {
    const w = this.wheel; w.x += dx; w.y += dy; const L = Math.hypot(w.x, w.y); if (L > 120) { w.x *= 120 / L; w.y *= 120 / L; }
    if (L < 35) return;
    const n = MAX + 1, k = Math.round((Math.atan2(w.y, w.x) + Math.PI / 2) / (Math.PI * 2) * n + n) % n;
    if (k <= this.items.length) w.sel = k;
  }
  wheelStep(d) { const n = this.items.length + 1; this.wheel.sel = (this.wheel.sel + d + n) % n; }
  closeWheel() { const w = this.wheel; if (!w) return; this.wheel = null; this.select(w.sel - 1); }
}
