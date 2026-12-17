// 廖英傑's secret: hit them and they answer with 降龍十八掌. A gathering stance, then a golden dragon of light that runs straight at the target.
import * as THREE from 'three';

const MOVES = ['亢龍有悔', '飛龍在天', '見龍在田', '鴻漸於陸', '潛龍勿用', '利涉大川', '突如其來', '震驚百里', '或躍在淵', '雙龍取水', '魚躍於淵', '時乘六龍', '密雲不雨', '損則有孚', '龍戰於野', '履霜冰至', '羝羊觸藩', '神龍擺尾'];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const gold = () => new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });

// scales for the body: rows of overlapping arcs, dark gold between them
let scaleTex = null;
function scales() {
  if (scaleTex) return scaleTex; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#8a3a06'; g.fillRect(0, 0, 128, 128);
  for (let y = 5; y >= -1; y--) for (let x = -1; x < 5; x++) { const X = x * 32 + (y % 2 ? 16 : 0), Y = y * 26, f = g.createRadialGradient(X + 16, Y + 6, 2, X + 16, Y + 12, 22); f.addColorStop(0, '#fff3b0'); f.addColorStop(0.55, '#ffb52e'); f.addColorStop(1, '#c65a0a'); g.fillStyle = f; g.beginPath(); g.arc(X + 16, Y + 10, 18, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(110,40,0,.8)'; g.lineWidth = 2; g.stroke(); }
  scaleTex = new THREE.CanvasTexture(c); scaleTex.colorSpace = THREE.SRGBColorSpace; scaleTex.wrapS = scaleTex.wrapT = THREE.RepeatWrapping; return scaleTex;
}
const RINGS = 56, SIDES = 10;

class Dragon {
  constructor(game, from, dir, owner, target) {
    Object.assign(this, { game, dir, owner, target, t: 0, p: from.clone(), hit: false, trail: [] }); const g = this.g = new THREE.Group(); game.scene.add(g); this.side = V(dir.z, 0, -dir.x);
    const solid = (color, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, ...o }), tube = (mat) => {
      const b = new THREE.BufferGeometry(), n = RINGS * (SIDES + 1), uv = new Float32Array(n * 2), ix = [];
      for (let r = 0; r < RINGS; r++) for (let k = 0; k <= SIDES; k++) { uv[(r * (SIDES + 1) + k) * 2] = k / SIDES * 2; uv[(r * (SIDES + 1) + k) * 2 + 1] = r * 0.35; if (r < RINGS - 1 && k < SIDES) { const a = r * (SIDES + 1) + k, c = a + SIDES + 1; ix.push(a, c, a + 1, a + 1, c, c + 1); } }
      b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); b.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); b.setIndex(ix); const m = new THREE.Mesh(b, mat); m.frustumCulled = false; g.add(m); return m;
    };
    this.body = tube(solid(0xffffff, { map: scales(), side: THREE.DoubleSide })); this.glow = tube(solid(0xff8a1a, { opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide }));
    // mane along the back
    const mb = new THREE.BufferGeometry(); mb.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * 9), 3)); this.mane = new THREE.Mesh(mb, solid(0xff5a1c, { side: THREE.DoubleSide })); this.mane.frustumCulled = false; g.add(this.mane);
    // head: skull, snout, jaw, horns, eyes, whiskers; looks along +z
    const h = this.head = new THREE.Group(), gold = solid(0xffc94a), dark = solid(0xd9740f), bone = solid(0xfff1c8), add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); h.add(m); return m; };
    add(new THREE.IcosahedronGeometry(0.21, 1), gold, 0, 0.02, 0).scale.set(1, 0.85, 1.15); add(new THREE.BoxGeometry(0.22, 0.11, 0.34), gold, 0, 0.02, 0.3); add(new THREE.BoxGeometry(0.18, 0.05, 0.3), dark, 0, -0.13, 0.25, 0.35); add(new THREE.SphereGeometry(0.065, 8, 6), dark, 0.06, 0.09, 0.45); add(new THREE.SphereGeometry(0.065, 8, 6), dark, -0.06, 0.09, 0.45);
    for (const s of [-1, 1]) {
      add(new THREE.ConeGeometry(0.035, 0.46, 6), bone, s * 0.12, 0.3, -0.2, -1.0, 0, -s * 0.3); add(new THREE.ConeGeometry(0.022, 0.2, 5), bone, s * 0.19, 0.36, -0.2, 0.1, 0, -s * 0.5); add(new THREE.SphereGeometry(0.045, 8, 6), solid(0xff2a10), s * 0.15, 0.1, 0.13); add(new THREE.ConeGeometry(0.1, 0.34, 5), solid(0xff5a1c), s * 0.2, -0.02, -0.2, -1.5, 0, -s * 0.5);
      for (let k = 0; k < 2; k++) add(new THREE.ConeGeometry(0.018, 0.07, 4), bone, s * 0.085, -0.07, 0.32 + k * 0.11, Math.PI);
      const w = new THREE.CatmullRomCurve3([V(s * 0.1, 0.02, 0.44), V(s * 0.34, 0.1, 0.34), V(s * 0.46, 0.02, 0), V(s * 0.62, 0.14, -0.34)]); add(new THREE.TubeGeometry(w, 14, 0.012, 4), gold, 0, 0, 0);
    }
    g.add(h); this.light = new THREE.PointLight(0xffb040, 8, 7); g.add(this.light); this.mats = []; g.traverse((o) => { if (o.material && !this.mats.includes(o.material)) { o.material.userData.o = o.material.opacity; this.mats.push(o.material); } });
  }
  // lay the body along the path the head has flown
  shape() {
    const T = this.trail, n = T.length, N = SIDES + 1, B = this.body.geometry.attributes.position, G = this.glow.geometry.attributes.position, M = this.mane.geometry.attributes.position, at = (q) => { const i = Math.min(n - 1, q), a = i | 0, b = Math.min(n - 1, a + 1); return T[a].clone().lerp(T[b], i - a); }, up = V(0, 1, 0), step = Math.min(1, (n - 1) / (RINGS - 1));
    for (let r = 0; r < RINGS; r++) {
      const c = at(r * step), d = at(r * step + 0.6).sub(at(Math.max(0, r * step - 0.6))); if (d.lengthSq() < 1e-8) d.copy(this.dir).negate(); d.normalize(); const x = V(0, 0, 0).crossVectors(up, d).normalize(), y = V(0, 0, 0).crossVectors(d, x), u = r / (RINGS - 1), R = (u < 0.06 ? 0.12 + u : 0.18) * Math.pow(1 - u, 0.6) + 0.004;
      for (let k = 0; k < N; k++) { const a = k / SIDES * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a); for (const [P, q] of [[B, R], [G, R * 1.9 + 0.05]]) P.setXYZ(r * N + k, c.x + (x.x * cs + y.x * sn) * q, c.y + (x.y * cs + y.y * sn) * q, c.z + (x.z * cs + y.z * sn) * q); }
      const tip = R + 0.17 * (1 - u); M.setXYZ(r * 3, c.x + y.x * R * 0.8, c.y + y.y * R * 0.8, c.z + y.z * R * 0.8); M.setXYZ(r * 3 + 1, c.x + y.x * tip + d.x * 0.16, c.y + y.y * tip + d.y * 0.16, c.z + y.z * tip + d.z * 0.16); M.setXYZ(r * 3 + 2, c.x + y.x * R * 0.8 + d.x * 0.14, c.y + y.y * R * 0.8 + d.y * 0.14, c.z + y.z * R * 0.8 + d.z * 0.14);
    }
    B.needsUpdate = G.needsUpdate = M.needsUpdate = true; const h = T[0], f = h.clone().sub(at(1.5)); if (f.lengthSq() < 1e-6) f.copy(this.dir); this.head.position.copy(h); this.head.lookAt(h.clone().add(f)); this.light.position.copy(h);
  }
  update(dt) {
    this.t += dt; const sp = 13, tg = this.target;
    if (!this.hit && tg.alive) { const w = tg.chest.sub(this.p); w.y *= 0.5; if (w.length() > 0.5 && w.normalize().dot(this.dir) > 0.5) this.dir.lerp(w, dt * 3).normalize(); }
    
    for (let left = sp * dt; left > 1e-4; left -= 0.1) {                                    // evenly spaced points, whatever the frame rate
      const d = Math.min(0.1, left); this.p.addScaledVector(this.dir, d); this.run = (this.run || 0) + d; const a = this.run * 1.9, w = Math.min(1, this.run * 0.6);
      this.trail.unshift(this.p.clone().addScaledVector(this.side, Math.sin(a) * 0.34 * w).add(V(0, Math.cos(a) * 0.26 * w, 0)));
    }
    this.trail.length = Math.min(this.trail.length, 58); this.shape();
    if (!this.hit) for (const c of this.game.chars) {
      if (c !== this.target || !c.alive || c.pos.distanceTo(this.p.clone().setY(c.pos.y)) > 0.75 || Math.abs(c.pos.y + 1.1 - this.p.y) > 1.2) continue;
      this.hit = true; const d = this.dir.clone().setY(0).normalize(), by = this.owner; c.invuln = 0; c.guard?.(false);
      c.takeHit(c.isPlayer ? 48 : 60, d, by, true); c.knock.copy(d).multiplyScalar(15); c.vy = 3.2;
      if (!c.alive) { c.knock.copy(d).multiplyScalar(17); if (c.isPlayer) { this.game.score.palmed = (this.game.score.palmed || 0) + 1; this.game.playerDown(by); } }
      this.game.fx.burst(this.p, 0xffc23a, 34, 6, 0.06, 0.8); if (c.isPlayer || by?.isPlayer) this.game.fx.shake = c.isPlayer ? 0.4 : 0.2; this.game.audio.boom?.(); break;
    }
    for (const g2 of this.game.phys.glass.values()) if (!g2.broken && g2.mesh.position.distanceTo(this.p) < 0.5) this.game.phys.shatterGlass(g2, this.dir);
    if (this.t > 0.2 && !this.kicked && this.t > (this.last || 0)) { this.last = this.t + 0.12; this.game.phys.blast(this.p, 0.6, this.dir, 44, (col) => !!col.userData?.char); }
    const fade = this.t > 0.9 ? Math.max(0, 1 - (this.t - 0.9) * 3) : 1; for (const m of this.mats) m.opacity = m.userData.o * fade;
    if (fade > 0) return true; this.game.scene.remove(this.g); this.g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); return false;
  }
}

const live = [];
export function updateKungfu(dt) { for (let i = live.length - 1; i >= 0; i--) if (!live[i].update(dt)) live.splice(i, 1); }

// the whole fight of a hidden master: gather, strike, next move ... until the target is on the floor
export function palms(b, dt, input) {
  const ch = b.ch, g = b.game, tg = b.target, K = (b.kf ||= { n: 0, t: 0, st: 'rise' }); K.t += dt;
  const stop = (l) => { b.mode = 'idle'; b.target = null; b.anger = 0; b.kf = null; b.act = null; K.aura?.removeFromParent(); ch.guard(false); if (l) g.speech(ch, l); };
  if (!tg || !tg.alive) { stop('承讓了。'); return; } const d = tg.pos.sub(ch.pos), L = d.length(); if (L > 26) { stop('哼，跑得真快'); return; }
  if (ch.state === 'sit') { ch.standUp(true); return; } if (ch.held) ch.drop();
  const dir = d.clone().setY(0).normalize(); let k = Math.atan2(dir.x, dir.z) - ch.facing; k = Math.atan2(Math.sin(k), Math.cos(k));
  if (ch.state === 'hit') ch.setState('free');
  if (K.st === 'rise') {
    if (!K.said) { K.said = true; g.speech(ch, K.n ? `第${'一二三四五六七八九'[K.n] || '十'}掌！` : '…這是你逼我的。'); g.audio.gather?.(); }
    if (L > 9) { input.move.copy(b.towards(tg.pos, dt)); input.run = true; K.t = Math.min(K.t, 0.3); return; }
    ch.facing += k * Math.min(1, dt * 12); if (ch.state === 'free') ch.guard(true);
    if (!K.aura) { K.aura = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.05, 8, 40), gold()); K.aura.rotation.x = Math.PI / 2; g.scene.add(K.aura); }
    K.aura.position.copy(ch.pos).y += 0.15 + (K.t * 1.6 % 1.7); K.aura.scale.setScalar(1.25 - K.t * 0.4);
    if (Math.random() < dt * 30) g.fx.burst(ch.pos.add(V((Math.random() - .5), 0.1, (Math.random() - .5))), 0xffc23a, 1, 1.4, 0.04, 0.7, -3);
    if (K.t > (K.n ? 0.75 : 1.25)) { K.st = 'strike'; K.t = 0; K.aura.removeFromParent(); K.aura = null; ch.guard(false); ch.setState('free'); ch.stamina = 100; ch.facing += k; ch.attack(); const mv = MOVES[K.n % 18]; g.speech(ch, `${mv}！`); g.banner?.(`降龍十八掌`, mv); }
  } else {
    if (!K.shot && K.t > 0.14) { K.shot = true; live.push(new Dragon(g, ch.chest.addScaledVector(dir, 0.5), dir.clone(), ch, tg)); g.audio.roar?.(); }
    if (K.t > 1.5) b.kf = { n: K.n + 1, t: 0, st: 'rise' };
  }
}
