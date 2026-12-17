// Test bot: plays the story by itself (loaded by the headless driver: import('/tools/bot.js')). It walks to the objective with the same
// path finding the classmates use, clicks through dialogue, talks, sits, buys bread and swings at shuttlecocks.
import { Follower } from '/src/nav.js';
import { Brain } from '/src/ai.js';

const game = window.game, S = game.story, V = game.THREE.Vector3, log = window.botLog = [], f = { game, ch: game.player, follow: new Follower(), stuckT: 0 };
const key = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code })), 60); };
let dir = new V(), t0 = performance.now(), lastGoal = '', last = new V(), still = 0, side = 0, pick = 0;
const note = (m) => log.push(`${((performance.now() - t0) / 1000).toFixed(0)}s ${m}`);
game.bot = () => dir;
const say = S.dlg.show; S.dlg.show = function (w, c, t, o) { note(`${w}：${t}${o ? ' [' + o.join(' / ') + ']' : ''}`); return say.call(this, w, c, t, o); };
setInterval(() => {
  const p = game.player; dir = new V(); if (game.rhythm.open) {
    const R = game.rhythm; if (R.st === 'pick') { note('選歌'); R.start(window.botSong || 0); } else if (R.st === 'play') { for (const n of R.notes) if (!n.hit && R.now - n.t > (n.j ??= Math.random() * 0.09 - 0.05)) { if (Math.random() < (window.botSkill ?? 0.95)) R.key(['KeyD', 'KeyF', 'KeyJ', 'KeyK'][n.c]); } else if (n.t - R.now > 0.3) break; } else if (R.st === 'end') { note(`結果 ${JSON.stringify(R.res)} ${JSON.stringify(R.cnt)}`); R.key('Enter'); } return;
  }
  if (S.talking) { if (S.dlg.opts) S.dlg.sel = window.botPick ?? pick++ % S.dlg.opts.length; S.dlg.next(); return; }
  const g = S.goalEl.textContent; if (g !== lastGoal) { lastGoal = g; note(`目標 ${g || '-'}`); }
  if (game.match) { const m = game.match, i = m.sides[0].ch === p ? 0 : 1; const L = m.land || m.target; if (L) { const d = new V(L.x - p.pos.x, 0, L.z - p.pos.z); if (d.length() > 0.3) dir = d.normalize(); } void i; if (m.state !== 'serve' || pick++ % 30 === 0) game.primary(); return; }
  const t = S.target(); if (!t) return;
  if (p.state === 'sit') { if (/進教室|找|拿|帶|去|看看|告訴/.test(g)) key('KeyX'); return; }
  if (S.action && S.within(S.action) || S.talkTo && S.near() === S.talkTo.c || !S.active && S.wants(S.near() || {})) { if (S.use()) return; }
  const d = Math.hypot(t.x - p.pos.x, t.z - p.pos.z), same = Math.abs(t.y - p.pos.y) < 1.5;
  if (/位子坐下/.test(g) && d < 0.95) { key('KeyX'); return; }
  if (/紅豆麵包（/.test(g) && d < 1.7 && same) { note('買麵包'); game.shop.toggle(true); const i = [...game.shop.el.querySelectorAll('.it')].findIndex((e) => e.textContent.includes('紅豆麵包')); game.shop.buy(i); return; }
  if (d < 0.6 && same) return;
  dir = Brain.prototype.towards.call(f, t, 0.1).clone().setY(0);
  if (last.distanceTo(p.pos) < 0.04) still += 0.1; else still = 0; last.copy(p.pos); if (still > 2.5) { side = 0.7; still = 0; note(`卡住 ${p.pos.toArray().map((v) => v.toFixed(1))} -> ${t.toArray().map((v) => v.toFixed(1))} 往 ${dir.toArray().map((v) => v.toFixed(1))}`); p.jump(); } if ((side -= 0.035) > 0) dir = new V(dir.z, 0, -dir.x).addScaledVector(dir, 0.3).normalize();
}, 35);
// report scripted people who should be walking but are not
const spot = new Map();
setInterval(() => { for (const b of game.brains) { const c = b.cmd; if (!c?.go || b.ch === game.shopLady) { spot.delete(b); continue; } const g = typeof c.go === 'function' ? c.go() : c.go, q = b.ch.pos, o = spot.get(b) || { q, n: 0 }; if (Math.hypot(g.x - q.x, g.z - q.z) > (c.near || 0.55) + 0.3 && o.q.distanceTo(q) < 0.3) o.n++; else o.n = 0; o.q = q; spot.set(b, o); if (o.n === 6) note(`!! ${b.ch.name} 不動 ${q.toArray().map((v) => v.toFixed(1))} -> ${g.toArray().map((v) => v.toFixed(1))} state ${b.ch.state} mode ${b.mode} vel ${b.ch.vel.length().toFixed(2)} gap ${q.distanceTo(game.player.pos).toFixed(1)} pts ${JSON.stringify(b.follow.pts?.slice(0, 2))} opts ${b.follow.opts?.length} ent ${b.follow.entering} near ${game.chars.filter((x) => x !== b.ch && x.pos.distanceTo(q) < 0.8).map((x) => x.name)}`); } }, 500);
