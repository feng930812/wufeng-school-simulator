// The other classes on 4F: three tattooed troublemakers (8+9) of 電子三乙 who shake people down, and 大福 of 食加三, who uses a wheelchair and has the lift card.
import * as THREE from 'three';
import { Brain } from './ai.js';
import { box } from './physics.js';
import { ROOM } from './classroom.js';
import { inOurRoom } from './xiangyang.js';

const Y = ROOM.Y, V = (x, y, z) => new THREE.Vector3(x, y, z), one = (a) => a[Math.random() * a.length | 0];
// [in class / hanging around in the room, in breaks]
export const GANG = { g_long: [V(3.3, Y, 12.9), V(5.5, Y, 9.2)], g_hao: [V(1.9, Y, 14.1), V(6.5, Y, 8.6)], g_jie: [V(3.6, Y, 14.3), V(6.4, Y, 10.2)] };
const LINE = { look: ['看什麼看', '三甲的喔？', '走路看路啦', '欸，那雙鞋不錯喔'], come: ['欸同學，過來一下', '那個誰，等一下', '喂，聊聊'], go: ['跑什麼跑', '算你跑得快'], idle: ['等一下去哪裡', '昨天車又改好了', '那個音響聲音超大'], win: ['謝啦，錢我先幫你保管', '下次自己拿出來'], back: ['…好啦，開個玩笑', '靠，這傢伙練過喔'] };

export class GangBrain extends Brain {
  constructor(game, ch, club) { super(game, ch, 0.75); this.special = this.outdoor = true; this.club = club; club.list.push(this); ch.gang = true; this.idleT = 5 + Math.random() * 9; }
  // the three stick together: hit one and all of them come
  provoke(who, amount) { if (who.gang) return; super.provoke(who, amount); if (this.mode === 'fight') for (const b of this.club.alive()) if (b !== this && b.mode !== 'fight' && b.ch.pos.distanceTo(this.ch.pos) < 9) { b.target = who; b.mode = 'fight'; b.cool = 18; b.anger = 1; } }
  update(dt) {
    const ch = this.ch, g = this.game; if (ch.state === 'down' || this.mode === 'fight') { if (this.mode === 'fight' && Math.abs(g.player.pos.y - ch.pos.y) > 2.5 && this.target?.isPlayer) this.mode = 'idle'; super.update(dt); return; }
    const input = { move: V(0, 0, 0), run: false }, C = this.club; this.t -= dt; this.thinkT -= dt;
    const go = C.caller === this ? g.player.pos : GANG[ch.id][C.out ? 1 : 0], d = go.clone().sub(ch.pos); if (Math.abs(d.y) < 1.4) d.y = 0; const L = d.length();
    if (L > (C.caller === this ? 1.5 : 0.5)) { input.move.copy(this.towards(go, dt)).multiplyScalar(C.caller === this ? 1 : 0.75); input.run = C.caller === this && L > 4; if (C.caller !== this) this.unstick(dt); }
    else { const p = g.player.pos.distanceTo(ch.pos) < 6 ? g.player.pos : V(5, Y, 11.5), a = Math.atan2(p.x - ch.pos.x, p.z - ch.pos.z) - ch.facing; ch.facing += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 4); if ((this.idleT -= dt) < 0) { this.idleT = 14 + Math.random() * 18; if (g.player.pos.distanceTo(ch.pos) < 8) g.speech(ch, one(LINE.idle)); } }
    ch.update(dt, input);
  }
}
// what the three do together
export class Club {
  constructor(game) { this.game = game; this.list = []; this.caller = null; this.peace = 20; this.roll = 0; this.busy = false; }
  get out() { const S = this.game.schedule; return !S.inClass && !S.after; }
  alive() { return this.list.filter((b) => b.ch.alive); }
  sees(b) { const p = this.game.player.pos, o = b.ch.pos, d = p.clone().sub(o); if (Math.abs(d.y) > 1 || d.length() > 5.5) return false; o.y += 1.5; d.copy(p).setY(p.y + 1.5).sub(o); const L = d.length(); return !this.game.rayStatic(o, d.normalize(), L - 0.3); }
  update(dt) {
    const g = this.game, p = g.player, S = g.story; this.peace -= dt; if (!this.list.length || this.busy) return;
    const quiet = S.active || S.talking || S.chatting || !p.alive || p.state === 'sit' || inOurRoom(p.pos) || g.night.busy || g.toilet.busy; const A = this.alive().filter((b) => b.mode !== 'fight');
    if (this.caller) {
      const b = this.caller, d = p.pos.distanceTo(b.ch.pos); if (quiet || !b.ch.alive || b.mode === 'fight') { this.caller = null; return; }
      if (d > 11) { g.speech(b.ch, one(LINE.go)); this.caller = null; this.peace = 45; } else if (d < 1.8) this.demand(b); return;
    }
    if (quiet || this.peace > 0 || A.length < 2 || this.alive().length !== A.length) return; const b = A.find((x) => this.sees(x)); if (!b) { this.roll = 0; return; }
    const off = g.teacher; if (off?.alive && off.pos.distanceTo(p.pos) < 12) return;                     // not while 教官 is looking
    if (this.roll > 0) { this.roll -= dt; return; } this.roll = 9; if (Math.random() < 0.6) { this.caller = b; g.speech(b.ch, one(LINE.come)); } else g.speech(b.ch, one(LINE.look));
  }
  async demand(b) {
    const g = this.game, S = g.story, id = b.ch.id, ask = Math.min(g.money.have, 50 + Math.round(Math.random() * 5) * 10), gift = g.love.item(g.player.held); this.busy = true; let k = -1;
    try {
      const opts = [ask > 0 ? `（給他 $${ask}）` : '（把空口袋翻給他看）', '沒有，走開', { t: '（捏了捏拳頭）你確定？', need: { fight: 30 } }, ...(gift ? ['請你吃這個，交個朋友'] : [])];
      k = await S.choose(id, '欸，三甲的。兄弟最近手頭有點緊，借一點來花花。', opts);
      if (k === 0) { if (ask) { g.money.fine(ask); g.score.robbed = (g.score.robbed || 0) + ask; await S.say(id, '識相。下次也這樣啊。'); } else await S.say(id, '…比我還窮。算了，走啦。'); this.peace = 200; }
      else if (k === 2) { await S.say(id, '…好啦，開個玩笑嘛，那麼認真。'); this.peace = 600; g.score.gangBack = 1; }
      else if (k === 3) { g.takeItem(g.player.held); await S.say(id, '欸？…你這個人不錯喔。好，今天不找你麻煩。'); this.peace = 500; }
      else if (Math.random() < 0.3) { await S.say(id, '嘖，算了，看你也沒多少。'); this.peace = 90; } else { await S.say(id, '蛤？你再說一次？'); k = 9; }
    } catch { /* cancelled */ } finally { S.shot = S.look = null; this.busy = false; this.caller = null; }
    if (k === 9) for (const x of this.alive()) { x.target = g.player; x.mode = 'fight'; x.cool = 30; x.anger = 2; }
  }
  // they knocked the player out
  won(by) { this.peace = 240; for (const b of this.list) { b.mode = 'idle'; b.target = null; b.anger = 0; } this.game.speech(by, one(LINE.win)); }
}

// ---- looks: rolled-up sleeves over tattooed forearms, and a flat crop with shaved sides (阿志頭)
let ink = null;
function inkTex() {
  if (ink) return ink; const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#c98f6c'; g.fillRect(0, 0, 512, 512);
  g.lineWidth = 3; for (let r = 0; r < 14; r++) for (let i = -1; i < 10; i++) { const x = i * 58 + (r % 2) * 29, y = 40 + r * 34; for (const k of [27, 19, 11]) { g.beginPath(); g.arc(x, y, k, Math.PI, 0); g.strokeStyle = 'rgba(22,34,52,.8)'; g.stroke(); } }      // waves
  g.lineCap = 'round'; for (const [w, col] of [[60, '#152030'], [44, '#2f6b52'], [10, '#d9b45a']]) { g.beginPath(); for (let t = 0; t <= 1; t += 0.02) { const x = 256 + Math.sin(t * 9) * 150, y = 20 + t * 470; t ? g.lineTo(x, y) : g.moveTo(x, y); } g.lineWidth = w; g.strokeStyle = col; g.stroke(); }      // dragon
  for (const [x, y] of [[90, 120], [420, 250], [110, 390], [400, 450]]) { g.fillStyle = '#a3262a'; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.047) * 22, y + Math.sin(k * 1.047) * 22, 20, 13, k * 1.047, 0, 7); g.fill(); } g.fillStyle = '#e0b04a'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
  const f = g.createLinearGradient(0, 440, 0, 512); f.addColorStop(0, 'rgba(201,143,108,0)'); f.addColorStop(1, 'rgba(201,143,108,1)'); g.fillStyle = f; g.fillRect(0, 440, 512, 72); ink = new THREE.CanvasTexture(c); ink.flipY = false; ink.wrapS = THREE.RepeatWrapping; ink.colorSpace = THREE.SRGBColorSpace; return ink;
}
// 阿志頭: the scalp itself, lifted a little: shaved sides, a short flat top
export function crop(ch, col) {
  let body = null; const hair = []; ch.model.traverse((o) => { if (!o.isSkinnedMesh) return; const n = o.material.name?.split('.').pop(); if (n === 'body') body = o; else if (/^(short|bob|long)\d/.test(n || '')) hair.push(o); }); if (!body) return;
  const G = body.geometry, A = G.attributes, I = G.index.array, hb = body.skeleton.bones.findIndex((b) => b.name.toLowerCase() === 'head'), n = A.position.count, p = new THREE.Vector3(), q = new THREE.Vector3(); if (hb < 0) return;
  const P = new Float32Array(n * 3), head = new Uint8Array(n); let top = -1e9, zf = -1e9, zb = 1e9; for (let i = 0; i < n; i++) { let w = 0; for (let e = 0; e < 4; e++) if (A.skinIndex.getComponent(i, e) === hb) w += A.skinWeight.getComponent(i, e); p.fromBufferAttribute(A.position, i).applyMatrix4(body.bindMatrix); p.toArray(P, i * 3); if (w > 0.7) { head[i] = 1; top = Math.max(top, p.y); } }
  for (let i = 0; i < n; i++) if (head[i] && P[i * 3 + 1] > top - 0.1) { zf = Math.max(zf, P[i * 3 + 2]); zb = Math.min(zb, P[i * 3 + 2]); }
  const line = (z) => { const k = (z - zb) / (zf - zb); return k > 0.8 ? 0.062 : k > 0.5 ? 0.062 + (0.8 - k) / 0.3 * 0.045 : 0.107 + (0.5 - k) / 0.5 * 0.06; };      // how far the hair comes down, front to nape
  const keep = []; for (let i = 0; i < I.length; i += 3) { const t = [I[i], I[i + 1], I[i + 2]]; if (t.every((v) => head[v] && top - P[v * 3 + 1] < line(P[v * 3 + 2]))) keep.push(...t); } if (!keep.length) return;
  const pos = A.position.array.slice(), c = new Float32Array(n * 3), dark = new THREE.Color(col), skin = new THREE.Color(0x8a6a58), m = new THREE.Color(), inv = body.bindMatrix.clone().invert();
  for (const v of new Set(keep)) { const d = top - P[v * 3 + 1], up = THREE.MathUtils.smoothstep(0.062 - d, 0, 0.03), low = line(P[v * 3 + 2]) - d; q.fromBufferAttribute(A.normal, v); p.fromArray(P, v * 3).addScaledVector(q, 0.0025 + up * 0.011); if (up > 0.4) p.y = Math.max(p.y, Math.min(top + 0.012, p.y + 0.006)); p.applyMatrix4(inv); p.toArray(pos, v * 3); m.copy(skin).lerp(dark, Math.min(1, 0.45 + up * 0.55) * THREE.MathUtils.smoothstep(low, -0.004, 0.014)); m.toArray(c, v * 3); }
  const g = G.clone(); g.setIndex(keep); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const s = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); s.position.copy(body.position); s.quaternion.copy(body.quaternion); s.scale.copy(body.scale); s.bind(body.skeleton, body.bindMatrix); s.frustumCulled = false; s.castShadow = true; body.parent.add(s); for (const h of hair) h.visible = false;
}
export function tattoo(ch) {
  const suit = ch.model.getObjectByName('__suit'); if (!suit?.isSkinnedMesh) return; const G = suit.geometry, A = G.attributes, bones = suit.skeleton.bones, I = G.index.array, keep = [], arm = [], side = new Map();
  const at = (n) => { const i = bones.findIndex((b) => b.name === n); return i < 0 ? null : [i, new THREE.Vector3().setFromMatrixPosition(suit.skeleton.boneInverses[i].clone().invert())]; }, arms = ['l', 'r'].map((s) => [at(`lowerarm_${s}`), at(`hand_${s}`)]); if (arms.some((a) => !a[0] || !a[1])) return;
  const which = (v) => { if (side.has(v)) return side.get(v); let r = -1; arms.forEach(([lo, ha], s) => { let w = 0; for (let e = 0; e < 4; e++) { const b = A.skinIndex.getComponent(v, e); if (b === lo[0] || b === ha[0] || /lowerarm_twist|lowerarm/.test(bones[b]?.name || '') && bones[b].name.endsWith(s ? '_r' : '_l')) w += A.skinWeight.getComponent(v, e); } if (w > 0.6) r = s; }); side.set(v, r); return r; };
  for (let i = 0; i < I.length; i += 3) { const t = [I[i], I[i + 1], I[i + 2]]; (t.every((v) => which(v) >= 0) ? arm : keep).push(...t); } if (!arm.length) return;
  const uv = new Float32Array(A.position.count * 2), p = new THREE.Vector3(); for (const v of new Set(arm)) { const [lo, ha] = arms[which(v)], ax = ha[1].clone().sub(lo[1]), L = ax.length(); ax.normalize(); p.fromBufferAttribute(A.position, v).applyMatrix4(suit.bindMatrix).sub(lo[1]); const k = p.dot(ax), q = p.addScaledVector(ax, -k), u = Math.abs(Math.atan2(q.z, q.y)) / Math.PI; uv[v * 2] = u; uv[v * 2 + 1] = Math.max(0.01, Math.min(0.99, k / L)); }
  const g1 = G.clone(), g2 = G.clone(); g1.setIndex(keep); g2.setIndex(arm); g2.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); suit.geometry = g1;
  const m = new THREE.SkinnedMesh(g2, new THREE.MeshStandardMaterial({ map: inkTex(), roughness: 0.65 })); m.position.copy(suit.position); m.quaternion.copy(suit.quaternion); m.scale.copy(suit.scale); m.bind(suit.skeleton, suit.bindMatrix); m.frustumCulled = false; m.castShadow = true; suit.parent.add(m);
}

// ---- 大福's wheelchair: a seat like any other (character.sitOn), only with big wheels
export function makeWheelchair(phys, pos, yaw) {
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o }), blue = M(0x24406e), steel = M(0xb8bec4, { metalness: 0.6, roughness: 0.3 }), tyre = M(0x1b1c1f), g = new THREE.Group();
  g.add(box(0.5, 0.05, 0.44, blue, 0, 0.435, 0)); g.add(box(0.5, 0.5, 0.04, blue, 0, 0.7, 0.24)); for (const s of [-1, 1]) {
    g.add(box(0.03, 0.03, 0.4, steel, s * 0.27, 0.66, 0.02)); g.add(box(0.05, 0.03, 0.26, tyre, s * 0.27, 0.69, 0.02)); g.add(box(0.03, 0.5, 0.03, steel, s * 0.26, 0.42, 0.23)); g.add(box(0.03, 0.03, 0.14, tyre, s * 0.26, 0.93, 0.3)); g.add(box(0.03, 0.34, 0.03, steel, s * 0.24, 0.28, -0.24)); g.add(box(0.16, 0.02, 0.18, steel, s * 0.13, 0.09, -0.46));
    for (const [r, w, z, y] of [[0.29, 0.022, 0.08, 0.3], [0.25, 0.01, 0.08, 0.3], [0.07, 0.025, -0.3, 0.08]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, w, 8, 28), w === 0.01 ? steel : tyre); t.rotation.y = Math.PI / 2; t.position.set(s * (w === 0.01 ? 0.335 : r > 0.1 ? 0.31 : 0.24), y, z); t.castShadow = true; g.add(t); }
    for (let k = 0; k < 4; k++) { const b = box(0.006, 0.54, 0.008, steel, s * 0.31, 0.3, 0.08); b.rotation.x = k * Math.PI / 4; g.add(b); } }
  g.position.copy(pos); g.rotation.y = yaw; return phys.addProp(g, { mass: 60, com: 0.15, kind: 'wheelchair', name: '輪椅' });
}
export class WheelBrain extends Brain {
  constructor(game, ch, seat) { super(game, ch, 0); this.special = this.outdoor = true; this.seat = null; this.chair = seat; ch.onHurt = null; this.lineT = 12; }
  provoke() { /* never fights */ }
  update(dt) {
    const ch = this.ch, g = this.game; ch.invuln = 1; if (ch.state === 'free') ch.sitOn(this.chair);                  // nobody gets to hit somebody in a wheelchair
    if ((this.lineT -= dt) < 0) { this.lineT = 25 + Math.random() * 25; if (g.player.pos.distanceTo(ch.pos) < 6 && !g.story.talking) g.speech(ch, one(['欸，有聞到麵包香嗎？', '肚子餓了…', '嗨，三甲的'])); } ch.update(dt, { move: V(0, 0, 0), run: false });
  }
}
