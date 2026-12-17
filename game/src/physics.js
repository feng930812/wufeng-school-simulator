// Rapier world + Three.js sync, breakable props, glass, debris.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import RAPIER from '../vendor/rapier/dist/rapier.mjs';

export { RAPIER };
// collision groups: membership << 16 | filter
// furniture (desks, chairs) has its own bit: somebody strolling past (G_STROLL) must not shove it
export const G_FURN = (64 << 16) | 0xffff, G_STROLL = (4 << 16) | (0xffff & ~64);
export const G_RAY = (1 << 16) | 0xffff;                    // ray casts: everything except what is being held and the barriers that only stop people
export const CAM_ONLY = (128 << 16) | 128, G_CAM = (129 << 16) | 0xffff;          // scenery that stops the camera but nobody's feet; what the camera asks for
export const groupOf = (prop) => (prop.furn ? G_FURN : G_PROP);
export const G_PROP = (2 << 16) | 0xffff, G_CHAR = (4 << 16) | 0xffff, G_GHOST = (8 << 16) | 1, G_DEBRIS = (16 << 16) | 1, G_HELD = (32 << 16) | 0, G_THROWN = (2 << 16) | (0xffff & ~4);

const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();

export class Physics {
  constructor(scene) {
    this.scene = scene;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.events = new RAPIER.EventQueue(true);
    this.props = new Map();          // rigid body handle -> Prop
    this.glass = new Map();          // collider handle -> Glass
    this.debris = [];
    this.onBreak = null;             // (prop, pos, kind) callback for sfx / score
    this.time = 0;
    this.statics = [];               // footprints of static boxes, for the outdoor nav grid
  }

  static async init(scene) { await RAPIER.init(); return new Physics(scene); }

  // ---- static geometry ------------------------------------------------------
  addStaticBox(hx, hy, hz, pos, rotY = 0, opts = {}) {
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(pos.x, pos.y, pos.z)
      .setFriction(opts.friction ?? 0.8);
    if (rotY) desc.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY));
    this.statics.push({ hx, hy, hz, x: pos.x, y: pos.y, z: pos.z, rot: rotY });
    return this.world.createCollider(desc);
  }
  addStaticQuat(hx, hy, hz, pos, q) {
    return this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(pos.x, pos.y, pos.z).setRotation(q).setFriction(0.8));
  }

  // ---- dynamic props --------------------------------------------------------
  // group: THREE.Group whose children meshes carry userData.half (box half extents, local frame)
  // opts: { mass, breakable: force threshold or 0, kind, name, pickable, sleep }
  addProp(group, opts = {}) {
    this.scene.add(group);
    const bd = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(group.position.x, group.position.y, group.position.z)
      .setRotation(group.quaternion)
      .setLinearDamping(0.15).setAngularDamping(0.4)
      .setCanSleep(true);
    const body = this.world.createRigidBody(bd);
    if (opts.sleep !== false) body.sleep();
    const parts = [];
    let vol = 0;
    group.traverse((o) => { if (o.isMesh && o.userData.half) vol += o.userData.half.x * o.userData.half.y * o.userData.half.z; });
    const density = (opts.mass ?? 5) / Math.max(vol * 8, 1e-4);
    group.traverse((o) => {
      if (!o.isMesh || !o.userData.half) return;
      const h = o.userData.half;
      o.updateMatrix();
      // child transform relative to group (meshes are direct children or nested once)
      const rel = new THREE.Matrix4();
      let n = o; const chain = [];
      while (n && n !== group) { chain.unshift(n); n = n.parent; }
      for (const c of chain) { c.updateMatrix(); rel.multiply(c.matrix); }
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      rel.decompose(p, q, s);
      const cd = RAPIER.ColliderDesc.cuboid(h.x * s.x, h.y * s.y, h.z * s.z)
        .setTranslation(p.x, p.y, p.z).setRotation(q).setDensity(density)
        .setFriction(0.7).setRestitution(0.15)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(opts.breakable ? opts.breakable * 0.5 : 1e9).setCollisionGroups(groupOf({ furn: /desk|chair/.test(opts.kind) }));
      const col = this.world.createCollider(cd, body);
      parts.push({ mesh: o, half: h.clone().multiply(s), p, q, col });
      o.castShadow = true; o.receiveShadow = true;
    });
    if (opts.merge !== false) this.mergeVisual(group);
    // school furniture is bottom-heavy (steel feet): the weight sits near the floor, so a bump slides it a little and only a real hit knocks it over
    if (opts.com != null) {
      const m = opts.mass, w = opts.inertia ?? 0.12 * m; for (const p of parts) p.col.setDensity(0);
      body.setAdditionalMassProperties(m, { x: 0, y: opts.com, z: 0 }, { x: w, y: w * 0.6, z: w }, { x: 0, y: 0, z: 0, w: 1 }, true); body.setAngularDamping(1.8); body.sleep();
    }
    const prop = { group, body, parts, kind: opts.kind || 'prop', name: opts.name || '東西', breakable: opts.breakable || 0,
      pickable: opts.pickable ?? false, damage: opts.damage ?? 10, hp: opts.hp ?? 1, held: false, thrown: 0, thrower: null, broken: false };
    prop.furn = /desk|chair/.test(prop.kind); this.props.set(body.handle, prop);
    for (const pt of parts) pt.col.userData = { prop };
    group.userData.prop = prop;
    return prop;
  }

  addGlass(mesh, half, opts = {}) {
    this.scene.add(mesh);
    const desc = RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z)
      .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z).setRotation(mesh.quaternion)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(opts.threshold ?? 40);
    const col = this.world.createCollider(desc);
    const g = { mesh, half, col, broken: false, name: opts.name || '玻璃' };
    this.glass.set(col.handle, g);
    return g;
  }

  propOfCollider(col) {
    if (!col) return null;
    const b = col.parent();
    return b ? this.props.get(b.handle) || null : null;
  }

  // ---- breaking -------------------------------------------------------------
  // draw a prop as one mesh per material while it is intact (a chair is ~8 boxes -> 1-2 draw calls);
  // the original part meshes stay in the group, hidden, and come back as debris when it breaks
  mergeVisual(group) {
    group.updateMatrixWorld(true);
    const inv = group.matrixWorld.clone().invert(), byMat = new Map();
    group.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material) || o.userData.noMerge) return;
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(o);
    });
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const geos = [];
      for (const o of list) {
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        if (!g.attributes.normal || !g.attributes.uv) { geos.length = 0; break; }
        g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
        geos.push(g);
      }
      const mg = geos.length && mergeGeometries(geos); if (!mg) continue;
      const m = new THREE.Mesh(mg, mat); m.castShadow = true; m.receiveShadow = true; m.userData.proxy = true;
      group.add(m);
      for (const o of list) o.visible = false;
    }
  }

  removeProp(prop) {
    if (!this.props.has(prop.body.handle)) return;
    this.props.delete(prop.body.handle);
    this.world.removeRigidBody(prop.body);
    prop.group.removeFromParent(); prop.broken = true;
  }

  breakProp(prop, impulseDir = null) {
    if (prop.broken || !prop.breakable) return;
    prop.broken = true;
    const body = prop.body;
    const lv = body.linvel(), av = body.angvel();
    const bp = body.translation(), bq = body.rotation();
    const bodyQ = new THREE.Quaternion(bq.x, bq.y, bq.z, bq.w), bodyP = new THREE.Vector3(bp.x, bp.y, bp.z);
    for (const pt of prop.parts) {
      const wq = bodyQ.clone().multiply(pt.q);
      const wp = pt.p.clone().applyQuaternion(bodyQ).add(bodyP);
      const mesh = pt.mesh;
      mesh.removeFromParent(); mesh.visible = true;
      mesh.position.copy(wp); mesh.quaternion.copy(wq); mesh.scale.set(1, 1, 1);
      this.scene.add(mesh);
      const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(wp.x, wp.y, wp.z).setRotation(wq)
        .setLinearDamping(0.2).setAngularDamping(0.3));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(pt.half.x, pt.half.y, pt.half.z).setDensity(400).setFriction(0.8).setRestitution(0.2).setCollisionGroups(G_DEBRIS), b);
      const kick = impulseDir ? impulseDir.clone().multiplyScalar(2.5) : new THREE.Vector3();
      b.setLinvel({ x: lv.x + kick.x + (Math.random() - .5) * 2.5, y: lv.y + kick.y + Math.random() * 2.5, z: lv.z + kick.z + (Math.random() - .5) * 2.5 }, true);
      b.setAngvel({ x: av.x + (Math.random() - .5) * 8, y: av.y + (Math.random() - .5) * 8, z: av.z + (Math.random() - .5) * 8 }, true);
      this.debris.push({ mesh, body: b, born: this.time });
    }
    this.props.delete(body.handle);
    this.world.removeRigidBody(body);
    this.scene.remove(prop.group);
    this.onBreak?.(prop, bodyP, 'wood');
    // cap debris
    while (this.debris.length > 260) {
      const d = this.debris.shift();
      this.world.removeRigidBody(d.body); d.mesh.removeFromParent();
    }
  }

  shatterGlass(g, dir = new THREE.Vector3()) {
    if (g.broken) return;
    g.broken = true;
    this.world.removeCollider(g.col, false);
    g.mesh.visible = false;
    const { mesh, half } = g;
    const n = 14;
    const mat = mesh.material;
    for (let i = 0; i < n; i++) {
      const sx = (0.04 + Math.random() * 0.12), sy = (0.04 + Math.random() * 0.14);
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.006), mat);
      const local = new THREE.Vector3((Math.random() * 2 - 1) * half.x, (Math.random() * 2 - 1) * half.y, 0);
      m.position.copy(local.applyQuaternion(mesh.quaternion).add(mesh.position));
      m.quaternion.copy(mesh.quaternion);
      this.scene.add(m);
      const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(m.position.x, m.position.y, m.position.z).setRotation(m.quaternion));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, 0.003).setDensity(2500).setRestitution(0.1).setCollisionGroups(G_DEBRIS), b);
      b.setLinvel({ x: dir.x * 3 + (Math.random() - .5) * 2, y: Math.random() * 1.5, z: dir.z * 3 + (Math.random() - .5) * 2 }, true);
      b.setAngvel({ x: (Math.random() - .5) * 20, y: (Math.random() - .5) * 20, z: (Math.random() - .5) * 20 }, true);
      this.debris.push({ mesh: m, body: b, born: this.time });
    }
    this.onBreak?.(g, mesh.position.clone(), 'glass');
  }

  // impulse on everything inside a sphere (punch / swing / explosion)
  blast(center, radius, dir, strength, exclude = null) {
    const hits = [];
    const shape = new RAPIER.Ball(radius);
    this.world.intersectionsWithShape(center, { x: 0, y: 0, z: 0, w: 1 }, shape, (col) => {
      const g = this.glass.get(col.handle);
      if (g) { hits.push({ glass: g }); return true; }
      const b = col.parent();
      if (!b || !b.isDynamic()) return true;
      if (exclude && exclude(col)) return true;
      const prop = this.props.get(b.handle);
      if (prop && prop.held) return true;
      if (!hits.find((h) => h.body === b)) hits.push({ body: b, prop });
      return true;
    });
    for (const h of hits) {
      if (h.glass) { if (strength > 25) this.shatterGlass(h.glass, dir); continue; }
      const m = h.body.mass();
      const imp = dir.clone().multiplyScalar(strength).add(new THREE.Vector3(0, strength * 0.35, 0));
      // light things fly, heavy things budge
      const scale = Math.min(1, 6 / Math.max(m, 0.5)) * Math.max(m, 0.5);
      if (h.prop) h.prop.kicked = this.time + 0.6;
      h.body.applyImpulse({ x: imp.x * scale / 6, y: imp.y * scale / 6, z: imp.z * scale / 6 }, true);
      h.body.applyTorqueImpulse({ x: (Math.random() - .5) * strength * 0.05 * scale, y: (Math.random() - .5) * strength * 0.05 * scale, z: (Math.random() - .5) * strength * 0.05 * scale }, true);
      if (h.prop && h.prop.breakable && strength >= 30) {
        this.dbg?.(`blast ${h.prop.name} s=${strength}`);
        h.prop.hp -= strength >= 45 ? 2 : 1;
        if (h.prop.hp <= 0) this.breakProp(h.prop, dir);
      }
    }
    return hits;
  }

  step(dt) {
    this.time += dt;
    this.world.timestep = Math.min(dt, 1 / 30);
    this.world.step(this.events);
    this.events.drainContactForceEvents((ev) => {
      const f = ev.totalForceMagnitude();
      if (this.time < 2) return;                       // let everything settle first
      const cols = [ev.collider1(), ev.collider2()].map((h) => this.world.getCollider(h));
      // impact speed: fastest dynamic body involved (characters are kinematic -> pushing never breaks)
      let sp = 0;
      for (const c of cols) { const b = c?.parent(); if (b && b.isDynamic()) { const v = b.linvel(); sp = Math.max(sp, Math.hypot(v.x, v.y, v.z)); } }
      // only thrown / freshly-struck objects break things on impact; pushing & settling never do
      const anyThrown = cols.some((c) => { const p = this.propOfCollider(c); return p && (p.thrown || p.kicked > this.time); });
      if (!anyThrown || sp < 4.5) return;
      for (const c of cols) {
        if (!c) continue;
        const g = this.glass.get(c.handle);
        if (g) { if (f > 150) this.shatterGlass(g, new THREE.Vector3()); continue; }
        const prop = this.propOfCollider(c);
        if (prop && prop.breakable && !prop.held && f > prop.breakable * 60) { this.dbg?.(`impact ${prop.name} f=${f.toFixed(0)} sp=${sp.toFixed(1)} thrown=${prop.thrown}`); prop.hp -= 1; if (prop.hp <= 0) this.breakProp(prop); }
      }
    });
    // dropped props stay ghosts (collide only with static world) until they no longer overlap anything
    for (const prop of this.props.values()) {
      if (!prop.ghost) continue;
      let overlap = false;
      for (const pt of prop.parts) {
        this.world.intersectionsWithShape(pt.col.translation(), pt.col.rotation(), pt.col.shape, (c) => {
          const b = c.parent(); if (!b || b === prop.body) return true;
          overlap = true; return false;
        });
        if (overlap) break;
      }
      prop.ghostT = (prop.ghostT || 0) + dt;
      if (!overlap || prop.ghostT > 4) { prop.ghost = false; prop.ghostT = 0; for (const pt of prop.parts) pt.col.setCollisionGroups(groupOf(prop)); }
    }
    // sync meshes
    for (const prop of this.props.values()) {
      if (prop.stowed) continue;                        // in the player's bag
      const t = prop.body.translation(), r = prop.body.rotation();
      prop.group.position.set(t.x, t.y, t.z); prop.group.quaternion.set(r.x, r.y, r.z, r.w);
      if (!prop.held && !prop.riding) {
        const v = prop.body.linvel(), sp = Math.hypot(v.x, v.y, v.z);
        if (prop.thrown && sp < 1.5) prop.thrown = 0;
        if (!prop.thrown && prop.flying) { prop.flying = false; for (const pt of prop.parts) pt.col.setCollisionGroups(groupOf(prop)); }
        if (sp > 8 && !prop.thrown && this.dbg && !prop._dbgT) { prop._dbgT = 1; this.dbg(`FAST ${prop.name} sp=${sp.toFixed(1)} ghost=${prop.ghost} kicked=${prop.kicked > this.time} y=${t.y.toFixed(2)} lastDrop=${prop.lastDrop}`); }
        // depenetration (after a drop, or squeezed between bodies) must not launch furniture
        const cap = prop.thrown ? 16 : prop.kicked > this.time ? 9 : 5;
        if (sp > 40 && prop._prev) {
          // solver blew up this step (deep overlap): undo the jump instead of teleporting the prop away
          const q = prop._prev;
          prop.body.setTranslation({ x: q.x, y: q.y + 0.05, z: q.z }, true);
          prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true); prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
          prop.group.position.set(q.x, q.y + 0.05, q.z);
          continue;
        }
        if (sp > cap) { const k = cap / sp; prop.body.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true); }
        if (sp < 20) { if (!prop._prev) prop._prev = { x: 0, y: 0, z: 0 }; prop._prev.x = t.x; prop._prev.y = t.y; prop._prev.z = t.z; }
      }
      if (t.y < -20) { prop.body.setTranslation({ x: 0, y: 12.8, z: 0 }, true); prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
    }
    for (const d of this.debris) {
      const t = d.body.translation(), r = d.body.rotation();
      d.mesh.position.set(t.x, t.y, t.z); d.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }
}

// helper: box mesh with physics half-extents recorded
export function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.userData.half = new THREE.Vector3(w / 2, h / 2, d / 2);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
