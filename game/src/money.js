// The player's cash: balance (kept in localStorage), HUD counter, banknotes dropped on the ground, and the 合作社 shop menu.
import * as THREE from 'three';
import { isTouch } from './touch.js';
import { keyName } from './settings.js';

const KEY = 'wufeng-money-v1', START = 100, AUTO = new URLSearchParams(location.search).has('auto');

export class Money {
  constructor(game) {
    this.game = game; this.notes = []; let v = START;
    if (!AUTO) try { const s = localStorage.getItem(KEY); if (s !== null && Number.isFinite(+s)) v = Math.max(0, Math.floor(+s)); } catch { /* private mode */ }
    this.have = v; this.shown = v; this.el = document.getElementById('cash'); this.paint();
    this.mat = new THREE.MeshStandardMaterial({ color: 0xc8506a, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x401018 }); this.geo = new THREE.PlaneGeometry(0.16, 0.075);
  }
  paint() { this.el.firstElementChild.textContent = '$' + Math.round(this.shown).toLocaleString(); }
  save() { if (!AUTO) try { localStorage.setItem(KEY, this.have); } catch { /* private mode */ } }
  pop(n) { const d = document.createElement('div'); d.className = n > 0 ? 'plus' : 'minus'; d.textContent = (n > 0 ? '+$' : '-$') + Math.abs(n).toLocaleString(); this.el.appendChild(d); setTimeout(() => d.remove(), 2200); while (this.el.children.length > 5) this.el.children[1].remove(); }
  add(n) { n = Math.round(n); if (n <= 0) return; this.have += n; this.save(); this.pop(n); this.game.audio.cash(); this.game.score.earned = (this.game.score.earned || 0) + n; }
  // returns false (and buzzes) when there is not enough
  pay(n) { if (this.have < n) { this.game.audio.deny(); return false; } this.have -= n; this.save(); this.pop(-n); this.game.audio.pay(); this.game.score.spent = (this.game.score.spent || 0) + n; return true; }
  // a penalty takes what there is
  fine(n) { n = Math.min(n, this.have); if (n > 0) { this.have -= n; this.save(); this.pop(-n); } return n; }
  reset() { this.have = this.shown = START; this.save(); this.paint(); }

  // someone knocked out drops a few banknotes; walk over them to pick them up
  drop(pos, total) {
    const n = Math.min(4, Math.max(1, Math.round(total / 15)));
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.geo, this.mat), a = Math.random() * 6.28, r = 0.35 + Math.random() * 0.45;
      m.rotation.set(-Math.PI / 2, 0, Math.random() * 3); m.position.set(pos.x, pos.y + 1, pos.z); this.game.scene.add(m);
      this.notes.push({ m, t: 0, worth: Math.floor(total / n) + (i < total % n ? 1 : 0), x: Math.cos(a) * r, z: Math.sin(a) * r, y: pos.y + 0.03 });
    }
  }
  update(dt) {
    if (Math.abs(this.shown - this.have) > 0.5) { this.shown += (this.have - this.shown) * Math.min(1, dt * 7); if (Math.abs(this.shown - this.have) <= 0.6) this.shown = this.have; this.paint(); }
    const p = this.game.player.pos; let got = 0;
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const n = this.notes[i]; n.t += dt;
      if (n.t < 0.6) { n.m.position.x += n.x * dt / 0.6; n.m.position.z += n.z * dt / 0.6; n.m.position.y = n.y + (1 - n.t / 0.6) + Math.sin(n.t / 0.6 * Math.PI) * 0.35; n.m.rotation.x += dt * 9; continue; }
      n.m.rotation.x = -Math.PI / 2; n.m.position.y = n.y;
      if (Math.hypot(p.x - n.m.position.x, p.z - n.m.position.z) < 0.75 && Math.abs(p.y - n.y) < 1 && this.game.player.alive) got += n.worth;
      else if (n.t < 60) continue;
      this.game.scene.remove(n.m); this.notes.splice(i, 1);
    }
    if (got) this.add(got);
  }
}

export const GOODS = [
  { id: 'bread', icon: '🍞', name: '紅豆麵包', price: 30, note: '生命 +40', heal: 40 },
  { id: 'chicken', icon: '🍗', name: '雞排', price: 75, note: '生命 +80', heal: 80 },
  { id: 'bento', icon: '🍱', name: '排骨便當', price: 90, note: '生命、體力全滿', heal: 999 },
  { id: 'energy', icon: '⚡', name: '提神飲料', price: 50, note: '60 秒內跑步不耗體力', boost: 60 },
  { id: 'broom', icon: '🧹', name: '掃把', price: 80, note: '攻擊距離長' },
  { id: 'ball', icon: '🏀', name: '籃球', price: 200, note: '可以投籃，也可以丟人' },
  { id: 'racket', icon: '🏸', name: '羽球拍', price: 250, note: '打羽球或打人' },
];

// GTA-style shop list: arrows / wheel to choose, use key or Enter to buy, Esc or walking off closes it
export class Shop {
  constructor(game, give) {
    this.game = game; this.give = give; this.open = false; this.sel = 0;
    const el = this.el = document.createElement('div'); el.id = 'shop'; document.getElementById('hud').appendChild(el);
  }
  toggle(on = !this.open) { if (this.open === on) return; this.open = on; this.el.style.display = on ? 'block' : 'none'; this.game.audio[on ? 'uiOk' : 'uiBack'](); if (on) { this.at = this.game.player.pos; this.draw(); } }
  move(d) { this.sel = (this.sel + d + GOODS.length) % GOODS.length; this.game.audio.uiMove(); this.draw(); }
  buy(i = this.sel) {
    this.sel = i; const it = GOODS[i], m = this.game.money;
    if (m.have < it.price) { this.game.audio.deny(); this.note = `錢不夠，還差 $${it.price - m.have}`; }
    else if (this.give(it)) { m.pay(it.price); this.note = `買了${it.name}`; }
    this.draw();
  }
  draw() {
    const g = GOODS[this.sel], have = this.game.money.have;
    this.el.innerHTML = `<h2>合作社</h2><div class="sub"><span>食物與用品</span><span>${this.sel + 1} / ${GOODS.length}</span></div>`
      + GOODS.map((x, i) => `<div class="it ${i === this.sel ? 'on' : ''} ${x.price > have ? 'no' : ''}" data-i="${i}"><span>${x.icon} ${x.name}</span><b>$${x.price}</b></div>`).join('')
      + `<div class="note">${this.note || g.note}</div><div class="foot">${isTouch ? '點一下購買　走開就關閉' : `↑↓ 或滾輪選擇　${keyName('use')} 購買　Esc 離開`}</div>`;
    this.note = '';
    for (const d of this.el.querySelectorAll('.it')) d.onclick = () => this.buy(+d.dataset.i);
  }
  update() { if (this.open && (this.game.player.pos.distanceTo(this.at) > 1.6 || !this.game.player.alive)) this.toggle(false); }
}
