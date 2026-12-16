// Seated / standing poses laid over the animation clips: reading, phone, rhythm game, asleep on the desk, writing.
// Two-bone IK puts the hands on the object; the spine and head bend by fixed angles. Points are in character space:
// x = the character's left, y = up from the floor, z = forward, origin on the floor under the seat (or the feet when standing).
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// l / r: hand targets; bend: lean of the trunk, neck: extra nod (radians); item + at: what is held and where
export const POSES = {
  read: { sit: { l: V(0.15, 0.84, 0.40), r: V(-0.15, 0.84, 0.40), bend: 0.2, neck: 0.42, item: 'book', at: V(0, 0.87, 0.44), tilt: -0.95 }, stand: { l: V(0.12, 1.12, 0.32), r: V(-0.12, 1.12, 0.32), bend: 0, neck: 0.4, item: 'book', at: V(0, 1.16, 0.36), tilt: -0.8 } },
  phone: { sit: { l: V(0.045, 0.83, 0.33), r: V(-0.05, 0.83, 0.33), bend: 0.16, neck: 0.5, item: 'phone', at: V(0, 0.90, 0.34), tilt: -0.75 }, stand: { l: null, r: V(-0.06, 1.14, 0.30), bend: 0, neck: 0.42, item: 'phone', at: V(-0.05, 1.21, 0.32), tilt: -0.7 } },
  game: { sit: { l: V(0.10, 0.90, 0.34), r: V(-0.10, 0.90, 0.34), bend: 0.1, neck: 0.4, item: 'pad', at: V(0, 0.95, 0.36), tilt: -0.8, tap: 0.016 }, stand: { l: V(0.09, 1.15, 0.30), r: V(-0.09, 1.15, 0.30), bend: 0, neck: 0.4, item: 'pad', at: V(0, 1.2, 0.32), tilt: -0.75, tap: 0.016 } },
  sleep: { sit: { l: V(-0.1, 0.83, 0.46), r: V(0.1, 0.85, 0.40), bend: 0.95, neck: 0.35, roll: 0.5 } },
  write: { sit: { l: V(0.16, 0.81, 0.36), r: V(-0.13, 0.82, 0.38), bend: 0.14, neck: 0.3, item: 'note', at: V(-0.02, 0.765, 0.42), tilt: -Math.PI / 2, scribble: 0.02 } },
  listen: { sit: { l: V(0.1, 0.81, 0.36), r: V(-0.1, 0.81, 0.36), bend: 0.05, neck: 0 } },
};

let parts = null;
function items() {
  if (parts) return parts;
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, ...o }), B = (w, h, d, mt, x = 0, y = 0, z = 0, ry = 0) => { const a = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt); a.position.set(x, y, z); a.rotation.y = ry; return a; };
  const page = m(0xf3ecd9), dark = m(0x15171c, { roughness: 0.3 }), glow = new THREE.MeshBasicMaterial({ color: 0xbfe0ff });
  // the cover of 碎星誌, title only
  const c = document.createElement('canvas'); c.width = 128; c.height = 176; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 176); gr.addColorStop(0, '#10153a'); gr.addColorStop(1, '#3a2a6b'); g.fillStyle = gr; g.fillRect(0, 0, 128, 176);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,${220 + i % 30},190,${0.3 + (i * 7 % 10) / 14})`; g.fillRect((i * 53) % 128, (i * 37) % 176, 2, 2); }
  g.fillStyle = '#ffe2a0'; g.font = '700 38px "DFKai-SB","Microsoft JhengHei",serif'; g.textAlign = 'center'; [...'碎星誌'].forEach((t, i) => g.fillText(t, 64, 56 + i * 44));
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const cover = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6 });
  const book = new THREE.Group();
  for (const s of [-1, 1]) { const leaf = B(0.125, 0.18, 0.012, page, s * 0.06, 0, 0, s * 0.2); book.add(leaf); const cv = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.186), cover); cv.position.set(s * 0.061, 0, -0.009); cv.rotation.set(0, Math.PI + s * 0.2, 0); book.add(cv); }
  const phone = new THREE.Group(); phone.add(B(0.072, 0.15, 0.009, dark)); { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.138), glow); s.position.z = 0.0052; phone.add(s); }
  const pad = new THREE.Group(); pad.add(B(0.16, 0.076, 0.009, dark)); { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.146, 0.068), new THREE.MeshBasicMaterial({ color: 0x8fe8ff })); s.position.z = 0.0052; pad.add(s); }
  const note = new THREE.Group(); note.add(B(0.24, 0.17, 0.006, m(0xfafaf2))); for (let i = 0; i < 6; i++) note.add(B(0.2, 0.002, 0.001, m(0x8090b0), 0, 0.06 - i * 0.024, 0.0036));
  parts = { book, phone, pad, note }; return parts;
}

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), t = V(0, 0, 0), e = V(0, 0, 0), u = V(0, 0, 0), w = V(0, 0, 0), right = V(0, 0, 0);
const wp = (o, v) => v.setFromMatrixPosition(o.matrixWorld);
// turn a bone by a world-space rotation
function spin(bone, q, k = 1) {
  bone.parent.getWorldQuaternion(q1); bone.getWorldQuaternion(q2);
  const want = q1.invert().multiply(q).multiply(q2);
  if (k < 1) bone.quaternion.slerp(want, k); else bone.quaternion.copy(want);
  bone.updateMatrixWorld(true);
}
const _ra = new THREE.Quaternion();
function reach(U, L, H, target, pole, k) {
  wp(U, a); wp(L, b); wp(H, c); const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
  t.copy(target).sub(a); const d = Math.min(t.length(), (l1 + l2) * 0.995); t.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  u.copy(pole).addScaledVector(t, -pole.dot(t)).normalize();
  e.copy(a).addScaledVector(t, x).addScaledVector(u, h);                              // elbow
  const hand = w.copy(a).addScaledVector(t, d).clone();
  spin(U, _ra.setFromUnitVectors(b.clone().sub(a).normalize(), e.clone().sub(a).normalize()), k);
  wp(L, b); wp(H, c); spin(L, _ra.setFromUnitVectors(c.clone().sub(b).normalize(), hand.sub(b).normalize()), k);
}

export class Poser {
  constructor(ch) {
    this.ch = ch; this.name = null; this.k = 0; this.t = Math.random() * 9; this.item = null;
    const B = (n) => ch.model.getObjectByName(n);
    this.arms = { l: [B('upperarm_l'), B('lowerarm_l'), B('hand_l')], r: [B('upperarm_r'), B('lowerarm_r'), B('hand_r')] };
    this.spine = ['spine_01', 'spine_02', 'spine_03'].map(B).filter(Boolean); this.neck = [B('neck_01'), B('head')].filter(Boolean); this.ok = this.arms.l.every(Boolean) && this.arms.r.every(Boolean);
  }
  // the mixer does not rewrite a bone whose track is constant, so what we add has to be taken off again before the next update
  restore() { this.clean?.forEach((q, i) => this.bones[i].quaternion.copy(q)); }
  save() { this.bones ||= [...this.arms.l, ...this.arms.r, ...this.spine, ...this.neck, ...(this.ch.legs || []).flat()].filter(Boolean); this.clean ||= this.bones.map(() => new THREE.Quaternion()); this.bones.forEach((b, i) => this.clean[i].copy(b.quaternion)); }
  set(name) { if (name) this.next = name; if (name === this.want) return; this.want = name; }
  apply(dt) {
    const ch = this.ch, seated = ch.state === 'sit' && ch.stateT > 0.8, can = seated || ch.state === 'free' && Math.hypot(ch.vel.x, ch.vel.z) < 0.3;
    const def = (n) => n && (seated ? POSES[n].sit : POSES[n].stand);
    const on = this.ok && can && def(this.want);
    if (on && this.name !== this.want && this.k < 0.05) this.name = this.want;
    const goal = on && this.name === this.want ? 1 : 0; this.k += (goal - this.k) * Math.min(1, dt * 5); if (!goal && this.k < 0.03) this.k = 0;
    const P = this.k && def(this.name) || null; this.show(P && this.k > 0.5 ? P : null);
    if (!P) { this.k = 0; return; }
    this.t += dt; const k = this.k, s = Math.sin(ch.facing), co = Math.cos(ch.facing), o = ch.root.position, oy = seated ? ch.body.translation().y - 0.88 : o.y, ox = seated ? ch.body.translation().x : o.x, oz = seated ? ch.body.translation().z : o.z;
    const world = (v, out) => out.set(ox + v.x * co + v.z * s, oy + v.y, oz - v.x * s + v.z * co);
    ch.root.updateMatrixWorld(true); right.set(co, 0, -s);
    const breathe = Math.sin(this.t * 1.6) * 0.012;
    for (const b2 of this.spine) spin(b2, _ra.setFromAxisAngle(right, (P.bend + breathe) / this.spine.length * k));
    for (const b2 of this.neck) spin(b2, _ra.setFromAxisAngle(right, P.neck / this.neck.length * k));
    if (P.roll) spin(this.neck[this.neck.length - 1], _ra.setFromAxisAngle(V(s, 0, co), P.roll * k));
    for (const [side, sg] of [['l', 1], ['r', -1]]) {
      if (!P[side]) continue; const h = world(P[side], V(0, 0, 0));
      if (P.tap) h.y += Math.max(0, Math.sin(this.t * (side === 'l' ? 11 : 8.3) + sg)) * P.tap;
      if (P.scribble && side === 'r') { h.x += Math.sin(this.t * 9) * P.scribble * 0.5 + Math.sin(this.t * 0.7) * P.scribble * 2 * co; h.z += Math.cos(this.t * 7) * P.scribble * 0.4; }
      reach(...this.arms[side], h, V(sg * 0.75 * co - 0.1 * s, -0.8, -sg * 0.75 * s - 0.1 * co), k);
    }
    if (this.item) { world(P.at, this.item.position); this.item.rotation.set(P.tilt, ch.facing + Math.PI, 0, 'YXZ'); }
  }
  // the held thing belongs to the scene, so it does not inherit the skeleton's wobble
  show(P) {
    const want = P?.item || null; if (want === this.kind) return; this.kind = want;
    this.item?.removeFromParent(); this.item = null;
    if (want) { this.item = items()[want].clone(); this.ch.game.scene.add(this.item); this.item.traverse((o) => { o.castShadow = true; }); }
  }
}
