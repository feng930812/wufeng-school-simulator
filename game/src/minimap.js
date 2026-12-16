// GTA-style round minimap (player-centred, rotates with the camera) and the full-screen campus map (M).
// Both draw the same pre-rendered picture of the campus from map.js.
import { mapCanvas, MAP_AREA, LABELS } from './map.js';

const colour = (game, c) => (c === game.teacher ? '#ff3b30' : !c.alive ? '#777' : c.other ? '#6ec6ff' : c === game.homeroom ? '#c78bff' : '#ff9a3d');

export class Minimap {
  constructor(game, { size = 180, range = 30 } = {}) {
    this.game = game; this.size = size; this.range = range; this.pic = mapCanvas(7);
    const c = this.canvas = document.createElement('canvas');
    c.width = c.height = size * 2;
    c.style.cssText = `position:absolute;right:16px;bottom:16px;width:${size}px;height:${size}px;border-radius:50%;border:3px solid rgba(255,255,255,.7);box-shadow:0 2px 12px rgba(0,0,0,.5)`;
    document.getElementById('hud').appendChild(c);
    this.g = c.getContext('2d');
    const b = this.big = document.createElement('div'); b.id = 'bigmap';
    this.bc = document.createElement('canvas'); b.appendChild(this.bc);
    document.getElementById('hud').appendChild(b);
  }
  get open() { return this.big.style.display === 'grid'; }
  toggle(on = !this.open) { this.big.style.display = on ? 'grid' : 'none'; }
  arrow(g, s) { g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = s * 0.19; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .7, s * .75); g.lineTo(0, s * .38); g.lineTo(-s * .7, s * .75); g.closePath(); g.fill(); g.stroke(); }

  draw(yaw) {
    const { g, size, game, pic } = this, S = size * 2, A = MAP_AREA;
    const fast = game.player.state === 'ride' ? 1 + Math.abs(game.player.rideSpeed) * 0.06 : 1;      // zoom out while riding
    this.zoom = (this.zoom || 1) + (fast - (this.zoom || 1)) * 0.05;
    const k = S / (2 * this.range * this.zoom), p = game.player.pos;
    g.save();
    g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.clip();
    g.fillStyle = '#8a9a78'; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2); g.rotate(yaw);                    // camera forward points up
    g.scale(k, k); g.translate(-p.x, -p.z);
    g.drawImage(pic, A.x0, A.z0, A.x1 - A.x0, A.z1 - A.z0);
    g.font = `bold ${2.3 * this.zoom}px "Microsoft JhengHei"`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const l of LABELS) {
      if (Math.hypot(l.x - p.x, l.z - p.z) > this.range * this.zoom * 1.1) continue;
      g.save(); g.translate(l.x, l.z); g.rotate(-yaw); g.lineWidth = 0.6; g.strokeStyle = 'rgba(255,255,255,.8)'; g.strokeText(l.t, 0, 0); g.fillStyle = '#222'; g.fillText(l.t, 0, 0); g.restore();
    }
    for (const c of game.chars) {
      if (c === game.player) continue;
      const q = c.pos; g.fillStyle = colour(game, c);
      g.beginPath(); g.arc(q.x, q.z, (c === game.teacher ? 1.2 : 0.95) * this.zoom, 0, 7); g.fill();
      g.strokeStyle = '#222'; g.lineWidth = 0.25; g.stroke();
    }
    g.restore();
    // player arrow in the centre (the character's facing relative to the camera)
    g.save(); g.translate(S / 2, S / 2); g.rotate(yaw - game.player.facing + Math.PI); this.arrow(g, 16); g.restore();
    g.save(); g.translate(S / 2, S / 2); g.rotate(yaw); g.fillStyle = '#fff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center';
    g.fillText('N', 0, -S / 2 + 30); g.restore();
    if (this.open) this.drawBig();
  }
  drawBig() {
    const { bc, pic, game } = this, A = MAP_AREA, W = A.x1 - A.x0, H = A.z1 - A.z0, dpr = Math.min(devicePixelRatio, 2);
    const s = Math.min(innerHeight * 0.92 / H, innerWidth * 0.92 / W), cw = Math.round(W * s * dpr), chh = Math.round(H * s * dpr);
    if (bc.width !== cw || bc.height !== chh) { bc.width = cw; bc.height = chh; bc.style.width = W * s + 'px'; bc.style.height = H * s + 'px'; }
    const g = bc.getContext('2d'), k = s * dpr, at = (x, z) => [(x - A.x0) * k, (z - A.z0) * k];
    g.drawImage(pic, 0, 0, bc.width, bc.height);
    const f = Math.max(10, 12.5 * s / 3.2) * dpr; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${f}px "Microsoft JhengHei"`;
    for (const l of LABELS) { const [x, y] = at(l.x, l.z), t = l.no ? `${l.no} ${l.t}` : l.t; g.lineWidth = f * 0.28; g.strokeStyle = l.no ? '#1d2c63' : 'rgba(255,255,255,.9)'; g.strokeText(t, x, y); g.fillStyle = l.no ? '#fff' : '#222'; g.fillText(t, x, y); }
    for (const c of game.chars) { if (c === game.player) continue; const [x, y] = at(c.pos.x, c.pos.z); g.fillStyle = colour(game, c); g.strokeStyle = '#222'; g.lineWidth = dpr; g.beginPath(); g.arc(x, y, 4.5 * dpr, 0, 7); g.fill(); g.stroke(); }
    const [x, y] = at(game.player.pos.x, game.player.pos.z); g.save(); g.translate(x, y); g.rotate(Math.PI - game.player.facing);
    g.fillStyle = 'rgba(255,70,50,.3)'; g.beginPath(); g.arc(0, 0, 20 * dpr, 0, 7); g.fill(); this.arrow(g, 13 * dpr); g.restore();
    const d = at(A.x0 + 5, A.z1 - 8); g.textAlign = 'left'; g.font = `bold ${f}px "Microsoft JhengHei"`; g.fillStyle = '#fff'; g.fillText('霧農校園導覽圖　M 關閉', ...d);
  }
}
