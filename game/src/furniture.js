// Every desk and chair has a place, and (for our class) an owner. People put their own back before sitting down, good students also
// straighten up other people's in the break, and 總務處 replaces what was smashed.
import * as THREE from 'three';
import { RAPIER, G_HELD, G_GHOST } from './physics.js';
import { ROOM } from './classroom.js';

const up = new THREE.Vector3(), fw = new THREE.Vector3(), q = new THREE.Quaternion();

export class Furniture {
  constructor(game) {
    this.game = game; this.moving = []; this.owner = new Map();           // seat -> Character
    game.room.seats.forEach((s, i) => {
      s.i = i; for (const k of ['chair', 'desk']) { const b = s[k].body.translation(); s[k + 'Home'] = { x: b.x, z: b.z, yaw: this.yaw(s[k]) }; s[k].place = { seat: s, k }; }
    });
  }
  yaw(p) { const r = p.body.rotation(); fw.set(0, 0, 1).applyQuaternion(q.set(r.x, r.y, r.z, r.w)); return Math.atan2(fw.x, fw.z); }
  upright(p) { const r = p.body.rotation(); return up.set(0, 1, 0).applyQuaternion(q.set(r.x, r.y, r.z, r.w)).y > 0.94; }
  home(p) { return p.place.seat[p.place.k + 'Home']; }
  // standing on its feet, where it belongs
  ok(p, tol = 0.34) {
    if (p.broken || p.held && !p.sitter || !p.place) return false; const t = p.body.translation(), h = this.home(p);
    return this.upright(p) && Math.abs(t.y - ROOM.Y) < 0.12 && Math.hypot(t.x - h.x, t.z - h.z) < tol && Math.abs(Math.atan2(Math.sin(this.yaw(p) - h.yaw), Math.cos(this.yaw(p) - h.yaw))) < 0.7;
  }
  seatOk(s) { return !s.chair.broken && this.ok(s.chair) && (s.desk.broken || this.ok(s.desk, 0.3)); }
  // something lies about within reach: then even a strolling player pushes things aside
  mess(pos) { for (const s of this.game.room.seats) if (Math.abs(s.pos.x - pos.x) < 2 && Math.abs(s.pos.z - pos.z) < 2) for (const k of ['desk', 'chair']) { const p = s[k]; if (p.broken || p.held || p.sitter) continue; const t = p.body.translation(); if (Math.hypot(t.x - pos.x, t.z - pos.z) < 1.1 && !this.upright(p)) return true; } return false; }
  still(p) { const v = p.body.linvel(); return Math.hypot(v.x, v.y, v.z) < 0.4; }
  // what has to be fixed at this seat next (desk first), or null
  todo(s) { for (const k of ['desk', 'chair']) { const p = s[k]; if (!p.broken && !p.held && !p.sitter && !p.placing && !this.ok(p, k === 'desk' ? 0.3 : 0.34)) return p; } return null; }
  anyTodo(pos, far = 9) {
    let best = null, bd = far;
    for (const s of this.game.room.seats) { const p = this.todo(s); if (!p || p.fixer?.alive && p.fixer.brain?.job?.p === p || !this.still(p)) continue; const t = p.body.translation(), d = Math.hypot(t.x - pos.x, t.z - pos.z); if (Math.abs(t.y - pos.y) < 1.5 && d < bd) { bd = d; best = p; } }
    return best;
  }
  // a chair nobody owns, to replace a broken one: it simply changes places
  spare(s) {
    const o = this.game.room.seats.filter((x) => x !== s && !this.owner.has(x) && !x.chair.broken && !x.chair.held && !x.chair.sitter && !x.chair.placing).sort((a, b) => Math.hypot(a.pos.x - s.pos.x, a.pos.z - s.pos.z) - Math.hypot(b.pos.x - s.pos.x, b.pos.z - s.pos.z))[0];
    if (!o) return null; [s.chair, o.chair] = [o.chair, s.chair]; s.chair.place = { seat: s, k: 'chair' }; o.chair.place = { seat: o, k: 'chair' }; return s.chair;
  }
  // set it down at its place: glides there upright, then becomes ordinary furniture again
  put(p) {
    const t = p.body.translation(), r = p.body.rotation(), h = this.home(p); p.placing = true; p.held = false; p.holder = null; p.thrown = 0; p.kicked = 0;
    p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true); for (const pt of p.parts) pt.col.setCollisionGroups(G_HELD);
    this.moving.push({ p, t: 0, a: new THREE.Vector3(t.x, t.y, t.z), b: new THREE.Vector3(h.x, ROOM.Y + 0.005, h.z), qa: new THREE.Quaternion(r.x, r.y, r.z, r.w), qb: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.yaw) });
  }
  update(dt) {
    for (let i = this.moving.length - 1; i >= 0; i--) {
      const m = this.moving[i], b = m.p.body; if (m.p.broken) { this.moving.splice(i, 1); continue; }
      m.t = Math.min(1, m.t + dt / 0.45); const k = m.t * m.t * (3 - 2 * m.t), v = m.a.clone().lerp(m.b, k); v.y += Math.sin(k * Math.PI) * 0.12;
      b.setNextKinematicTranslation(v); b.setNextKinematicRotation(m.qa.clone().slerp(m.qb, k));
      if (m.t < 1) continue;
      this.moving.splice(i, 1); b.setBodyType(RAPIER.RigidBodyType.Dynamic, true); b.setTranslation(m.b, true); b.setRotation(m.qb, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      for (const pt of m.p.parts) pt.col.setCollisionGroups(G_GHOST); m.p.ghost = true; m.p.ghostT = 0; m.p.placing = false; m.p.fixer = null; b.sleep();
      if (Math.hypot(m.b.x - this.game.player.pos.x, m.b.z - this.game.player.pos.z) < 12) this.game.audio.thud();
    }
  }
  // 總務處: new furniture for whatever was smashed. Returns how many
  restock() {
    let n = 0; for (const s of this.game.room.seats) for (const k of ['desk', 'chair']) if (s[k].broken) { const h = s[k + 'Home']; s[k] = this.game.room.make[k](new THREE.Vector3(h.x, ROOM.Y, h.z), h.yaw); s[k].place = { seat: s, k }; n++; }
    return n;
  }
}
