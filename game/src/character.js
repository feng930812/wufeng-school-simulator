// Skinned character: GLB + animation state + Rapier kinematic capsule + fighting state.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Poser } from './pose.js';
import { dress } from './uniform.js';
import { RAPIER, G_CHAR, G_STROLL, G_GHOST, G_HELD, G_THROWN } from './physics.js';

const loader = new GLTFLoader();
const cache = new Map();
export function loadGLB(url) {
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url));
  return cache.get(url);
}

export const SPEED = { player: [2.15, 4.9], npc: [1.85, 4.5] };          // walk, run (m/s)
const BODY = 0.5;                            // how close two people's centres may get
const RADIUS = 0.22, HALF = 0.66;           // capsule: total height ~1.76
const SEAT_TOP = 0.46;                       // classroom chair
const ONE_SHOT = new Set(['Punch', 'Punch2', 'HitBody', 'HitHead', 'Death', 'Roll', 'PickUp', 'Throw', 'Swing',
  'JumpStart', 'JumpLand', 'SitDown', 'StandUp', 'Interact']);

const _fq = new THREE.Quaternion();

// where the pelvis sits in the Sit clip (metres in front of / above the model origin); the chair has to be put exactly under it
function seatOffset(gltf, ch) {
  if (gltf.userData.seat) return gltf.userData.seat;
  const clip = gltf.animations.find((c) => c.name === 'Sit'), p = ch.model.getObjectByName('pelvis'); if (!clip || !p) return { f: 0, y: 0 };
  const mx = new THREE.AnimationMixer(ch.model), a = mx.clipAction(clip); a.play(); mx.update(0.01); ch.model.updateMatrixWorld(true);
  const v = new THREE.Vector3().setFromMatrixPosition(p.matrixWorld); a.stop(); mx.uncacheRoot(ch.model);
  return (gltf.userData.seat = { f: v.z, y: v.y });
}

const _sv = new THREE.Vector3(), _ha = new THREE.Vector3(), _fa = new THREE.Vector3(), _ax = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qd = new THREE.Quaternion();
export class Character {
  static ARM_RELAX = { axis: new THREE.Vector3(0, 0, 1), angle: -0.27, sign: -1 };
  constructor(game, gltf, opts) {
    this.game = game;
    this.id = opts.id; this.name = opts.name; this.isPlayer = !!opts.player;
    this.root = new THREE.Group();
    this.model = SkeletonUtils.clone(gltf.scene);
    this.root.add(this.model);
    this.model.traverse((o) => {
      if (o.isMesh && /^Icosphere/.test(o.name)) { o.visible = false; return; }   // stray helper from older builds
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        for (const m of [].concat(o.material)) if (m.side === THREE.DoubleSide) m.shadowSide = THREE.FrontSide;
        if (/mask/i.test(o.material.name || '')) Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -80 });                   // no nose poking through
        if (/eyebrow/.test(o.material.name || '')) { Object.assign(o.material, { alphaTest: 0.08, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -60 }); o.castShadow = false; }      // the thin strip sinks into the brow
      }
    });
    if (opts.look) dress(this.model, opts.look);
    this.look = opts.look; this.poser = new Poser(this); this.vis = new THREE.Vector3(); this.sitOff = seatOffset(gltf, this);
    this.hand = this.model.getObjectByName('hand_r') || this.model;
    // retargeted clips hold the arms ~25° out from the body; pull them in after the mixer runs
    this.arms = ['upperarm_l', 'upperarm_r'].map((n) => this.model.getObjectByName(n)).filter(Boolean);
    this.handL = this.model.getObjectByName('hand_l') || this.model;
    this.legs = ['l', 'r'].map((s) => ['thigh_', 'foot_'].map((n) => this.model.getObjectByName(n + s))).filter((l) => l[0] && l[1]); this.stand = 0;
    this.head = this.model.getObjectByName('head') || this.model;
    this.findFingers();
    this.mixer = new THREE.AnimationMixer(this.model);
    this.acts = {};
    for (const c of gltf.animations) {
      const a = this.mixer.clipAction(c);
      if (ONE_SHOT.has(c.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.acts[c.name] = a;
    }
    this.cur = null; this.curName = '';
    this.mixer.addEventListener('finished', (e) => { if (e.action === this.cur) this.onAnimDone?.(this.curName); });
    game.scene.add(this.root);

    // physics capsule
    const p = opts.pos;
    const world = game.phys.world;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y + HALF + RADIUS + 0.02, p.z));
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS).setFriction(0).setCollisionGroups(G_CHAR), this.body);
    this.collider.userData = { char: this };
    this.cc = world.createCharacterController(0.02);
    this.cc.setUp({ x: 0, y: 1, z: 0 });
    this.cc.setMaxSlopeClimbAngle(50 * Math.PI / 180);
    this.cc.enableAutostep(0.2, 0.15, false);
    this.cc.enableSnapToGround(0.25);
    this.cc.setApplyImpulsesToDynamicBodies(true);
    this.cc.setCharacterMass(8);
    this.cc.setSlideEnabled(true);
    // vehicles: no autostep (it snags on the ground at speed)
    this.rcc = world.createCharacterController(0.02);
    this.rcc.setUp({ x: 0, y: 1, z: 0 }); this.rcc.setMaxSlopeClimbAngle(30 * Math.PI / 180);
    this.rcc.enableSnapToGround(0.3); this.rcc.setSlideEnabled(true);

    this.vel = new THREE.Vector3();       // horizontal velocity (world)
    this.vy = 0; this.grounded = true;
    this.facing = opts.facing ?? 0;
    this.root.rotation.y = this.facing;
    this.maxHp = opts.hp ?? 100; this.hp = this.maxHp;
    this.stamina = 100;
    this.state = 'free';                 // free | attack | hit | guard | roll | down | sit | dance | pick | throw
    this.stateT = 0;
    this.combo = 0; this.queued = false;
    this.held = null;
    this.hitDone = false;
    this.knock = new THREE.Vector3();
    this.lastAttacker = null;
    this.invuln = 0;
    this.play('Idle');
    this.sync();
  }

  get pos() { const t = this.body.translation(); return new THREE.Vector3(t.x, t.y - HALF - RADIUS, t.z); }
  get chest() { return this.pos.add(new THREE.Vector3(0, 1.3, 0)); }
  get forward() { return new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)); }
  get alive() { return this.state !== 'down'; }

  play(name, fade = 0.18, speed = 1) {
    let a = this.acts[name];
    if (!a) { if (name === 'Punch2') a = this.acts.Punch; else if (name === 'Swing') a = this.acts.Punch2 || this.acts.Punch; else return null; }
    if (this.cur === a && !ONE_SHOT.has(name)) { a.timeScale = speed; return a; }
    a.reset(); a.timeScale = speed; a.enabled = true; a.setEffectiveWeight(1);
    if (this.cur && this.cur !== a) a.crossFadeFrom(this.cur, fade, false);
    a.play();
    this.cur = a; this.curName = name;
    return a;
  }

  setState(s) { this.state = s; this.stateT = 0; this.hitDone = false; }

  // ---------------------------------------------------------------- actions
  attack() {
    if (this.state === 'attack') { if (this.stateT > 0.15) this.queued = true; return; }
    if (!['free', 'guard'].includes(this.state) || this.stamina < 8) return;
    if (!this.match) this.stamina -= this.held ? 14 : 8;
    this.setState('attack');
    this.combo = this.held ? 0 : (this.combo + 1) % 2;
    this.attackKind = this.held ? 'Swing' : (this.combo ? 'Punch' : 'Punch2');
    this.play(this.attackKind, 0.08, this.held ? 1.15 : 1.35);
  }
  guard(on) {
    if (on && this.state === 'free') { this.setState('guard'); this.play('Guard', 0.1); }
    else if (!on && this.state === 'guard') { this.setState('free'); }
  }
  roll(dir) {
    if (!['free', 'guard'].includes(this.state) || this.stamina < 20 || !this.grounded) return;
    this.stamina -= 20; this.setState('roll'); this.invuln = 0.45;
    if (dir && dir.lengthSq() > 0.01) this.facing = Math.atan2(dir.x, dir.z);
    this.play('Roll', 0.08, 1.4);
  }
  jump() {
    if (this.state !== 'free' || !this.grounded) return;
    this.vy = 4.6; this.grounded = false; this.play('Jump', 0.1); if (this.isPlayer) this.game.audio.jump();
  }
  dance() { if (this.state === 'free') { this.setState('dance'); this.play('Dance', 0.3); } else if (this.state === 'dance') this.setState('free'); }

  // The clips leave the fingers in the model's flat, spread rest pose. Curl them after the mixer: loosely when idle, into a fist to
  // punch, guard, hold something or grip the handlebar. Each finger bends about the line across the knuckles (index -> pinky).
  findFingers() {
    this.model.updateMatrixWorld(true); this.fingers = []; this.curl = 0.3;
    const at = (n) => { const b = this.model.getObjectByName(n); return b && new THREE.Vector3().setFromMatrixPosition(b.matrixWorld); };
    for (const [s, sgn] of [['l', 1], ['r', -1]]) {
      const a = at(`index_01_${s}`), z = at(`pinky_01_${s}`), w = at(`hand_${s}`), k = at(`middle_01_${s}`); if (!a || !z || !w || !k) continue;
      const across = z.sub(a).normalize().multiplyScalar(sgn * Character.CURL), palm = new THREE.Vector3().crossVectors(k.sub(w), across).normalize();
      for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const i of [1, 2, 3]) {
        const b = this.model.getObjectByName(`${f}_0${i}_${s}`); if (!b) continue;
        const thumb = f === 'thumb', axis = (thumb ? palm : across).clone().applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
        this.fingers.push({ b, axis, rest: b.quaternion.clone(), max: thumb ? [0.15, 0.5, 0.7][i - 1] : [1.25, 1.5, 1.1][i - 1] });
      }
    }
  }
  static CURL = 1;
  poseHands(dt) {
    const fist = this.held || ['attack', 'guard', 'ride'].includes(this.state) ? 0.92 : this.state === 'sit' ? 0.15 : 0.3;
    this.curl += (fist - this.curl) * Math.min(1, dt * 12);
    for (const f of this.fingers) f.b.quaternion.copy(f.rest).multiply(_fq.setFromAxisAngle(f.axis, f.max * this.curl));
  }
  relaxArms() {
    const R = Character.ARM_RELAX; if (!R || !R.angle) return;
    const k = ['attack', 'guard', 'hit', 'throw', 'pick', 'down'].includes(this.state) ? 0.35 : 1;
    this.arms.forEach((b, i) => b.rotateOnAxis(R.axis, R.angle * k * (i ? R.sign : 1)));
  }
  // the idle clips stand with the feet far apart, ready to fight: bring them under the hips while just standing around
  relaxLegs(dt) {
    const on = this.state === 'free' && ['Idle', 'Talk'].includes(this.curName) && this.brain?.mode !== 'fight' && !this.match; this.stand += ((on ? 1 : 0) - this.stand) * Math.min(1, dt * 6);
    let drop = 0; if (this.stand > 0.02) {
      const fwd = this.forward, side = _sv.set(fwd.z, 0, -fwd.x), root = this.root.position; this.model.updateWorldMatrix(true, true);
      for (const [thigh, foot] of this.legs) {
        const h = _ha.setFromMatrixPosition(thigh.matrixWorld), f = _fa.setFromMatrixPosition(foot.matrixWorld), len = Math.max(0.3, h.y - f.y), hs = h.dot(side) - root.dot(side), fs = f.dot(side) - root.dot(side), hf = h.dot(fwd) - root.dot(fwd), ff = f.dot(fwd) - root.dot(fwd);
        const a = (Math.atan2(fs - hs, len) - Math.atan2(Math.sign(hs) * 0.035, len)) * 0.85 * this.stand, b = Math.atan2(ff - hf, len) * 0.45 * this.stand, keep = foot.getWorldQuaternion(_qa);
        // turn the whole leg about the hip (world axes), then put the foot back flat
        const q = _qb.setFromAxisAngle(_ax.copy(fwd), -a).multiply(_qc.setFromAxisAngle(_ax.copy(side), b)), par = thigh.parent.getWorldQuaternion(_qd), y0 = f.y;
        thigh.quaternion.premultiply(par.clone().invert().multiply(q).multiply(par)); thigh.updateWorldMatrix(false, true);
        foot.quaternion.copy(foot.parent.getWorldQuaternion(_qd).invert().multiply(keep)); drop = Math.max(drop, y0 - _fa.setFromMatrixPosition(foot.matrixWorld).y);
      }
    }
    this.model.position.y = drop;
  }
  // damage from another character / object. dir = push direction (world, horizontal)
  takeHit(dmg, dir, from, heavy = false) {
    if (this.state === 'down' || this.invuln > 0) return false;
    if (this.state === 'sit') this.standUp(true);
    if (this.state === 'ride') { const sp = this.rideSpeed; this.dismount(); if (sp > 4) heavy = true; }
    const fdir = this.forward;
    const blocked = this.state === 'guard' && fdir.dot(dir) < -0.3 && this.stamina > 5;
    const mine = this.isPlayer ? 1 : from?.isPlayer ? 0.35 : 0; 
    if (blocked) {
      this.stamina -= dmg * 1.2; dmg *= 0.15;
      this.knock.copy(dir).multiplyScalar(heavy ? 3 : 1.5);
      this.game.fx.hit(this.chest.add(fdir.multiplyScalar(0.3)), true, false, mine);
    } else {
      this.knock.copy(dir).multiplyScalar(heavy ? 6 : 3);
      this.game.fx.hit(this.chest, false, heavy, mine);
    }
    this.hp = Math.max(0, this.hp - dmg);
    this.game.testLog?.(`${from?.name}->${this.name} dmg ${dmg.toFixed(1)} hp ${this.hp.toFixed(0)} ${blocked ? 'BLOCK' : ''}`);
    this.game.popDamage?.(this, dmg, blocked);
    this.lastAttacker = from; this.hurtAt = performance.now();
    if (this.held && !blocked) this.drop();
    this.onHurt?.(from, dmg, blocked);
    if (this.hp <= 0) { this.knockDown(dir); return true; }
    if (!blocked) {
      this.setState('hit');
      this.play(Math.random() < .5 ? 'HitHead' : 'HitBody', 0.05, 1.3);
      this.queued = false;
    }
    return true;
  }
  knockDown(dir) {
    if (this.ride) this.dismount();
    this.setState('down'); this.play('Death', 0.1);
    if (dir) this.knock.copy(dir).multiplyScalar(5);
    this.downT = 0;
    this.onDown?.();
  }
  revive(hpFrac = 0.6) {
    this.hp = this.maxHp * hpFrac; this.stamina = 100;
    this.setState('free'); this.play('Idle', 0.4); this.invuln = 1.0;
  }

  // ---------------------------------------------------------------- carrying
  pick(prop) {
    if (this.held || !['free'].includes(this.state)) return;
    this.held = prop; prop.held = true; prop.holder = this;
    prop.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    for (const pt of prop.parts) pt.col.setCollisionGroups(G_HELD);
    this.setState('pick'); this.play('PickUp', 0.1, 1.8);
  }
  drop(throwVel = null) {
    const prop = this.held; if (!prop) return;
    this.held = null; prop.held = false; prop.holder = null;
    const cur = prop.body.translation();
    prop.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    prop.body.setTranslation(cur, true);
    prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true); prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (const pt of prop.parts) pt.col.setCollisionGroups(G_GHOST);
    prop.ghost = true; prop.ghostT = 0; prop.lastDrop = this.game.phys.time.toFixed(2);
    if (throwVel) {
      // launch from in front of the chest; no physical contact with people while flying (hits are checked in thrownHits)
      const f = this.forward, c = this.chest.addScaledVector(f, 0.55);
      prop.body.setTranslation({ x: c.x, y: c.y - 0.1, z: c.z }, true);
      for (const pt of prop.parts) pt.col.setCollisionGroups(G_THROWN);
      prop.ghost = false; prop.flying = true;
      prop.body.setLinvel(throwVel, true);
      prop.body.setAngvel({ x: (Math.random() - .5) * 6, y: (Math.random() - .5) * 6, z: (Math.random() - .5) * 6 }, true);
      prop.thrown = 1; prop.thrower = this;
    } else {
      const f = this.forward;
      prop.body.setLinvel({ x: f.x, y: 0.5, z: f.z }, true);
    }
  }
  throwHeld() {
    if (!this.held || this.state !== 'free' || this.stamina < 15) return;
    this.stamina -= 15;
    this.setState('throw'); this.play('Throw', 0.08, 1.5);
  }

  // ---------------------------------------------------------------- update
  update(dt, input) {
    // input: { move: Vector3 (world, len<=1), run }
    this.stateT += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    const busy = !['free', 'guard', 'dance'].includes(this.state);
    if (!['attack', 'roll'].includes(this.state)) this.stamina = Math.min(100, this.stamina + dt * (this.state === 'guard' ? 6 : 18));

    let want = new THREE.Vector3();
    let speed = 0;
    if (this.state === 'free' && input.move.lengthSq() > 0.001) {
      const run = input.run && this.stamina > 1;
      const S = this.isPlayer ? SPEED.player : SPEED.npc; speed = run ? S[1] * (this.isPlayer ? this.game.stats.speed : 1) : S[0];
      if (this.held && this.held.body.mass() > 6) speed *= 0.7;
      if (run && !(this.boost > 0)) this.stamina = Math.max(0, this.stamina - dt * 12 * (this.isPlayer ? this.game.stats.drain : 1));
      want.copy(input.move).multiplyScalar(speed);
      const target = input.lock && input.face !== undefined ? input.face : Math.atan2(input.move.x, input.move.z);
      let d = target - this.facing; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.facing += d * Math.min(1, dt * 12);
    } else if (this.state === 'guard' && input.move.lengthSq() > 0.001) {
      want.copy(input.move).multiplyScalar(0.9);
      if (input.face !== undefined) this.facing = input.face;
    } else if (this.state === 'roll') {
      want.copy(this.forward).multiplyScalar(this.stateT < 0.55 ? 5.0 : 1.0);
    } else if (this.state === 'attack') {
      if (input.face !== undefined) { let d = input.face - this.facing; d = Math.atan2(Math.sin(d), Math.cos(d)); this.facing += d * Math.min(1, dt * 10); }
      if (this.match) want.copy(input.move).multiplyScalar(3);          // badminton: keep moving through the swing
      else want.copy(this.forward).multiplyScalar(this.stateT < 0.25 ? 1.2 : 0);
    }
    if (this.state === 'dance' && input.move.lengthSq() > 0.001) this.setState('free');
    // knockback decays
    want.add(this.knock); this.knock.multiplyScalar(Math.pow(0.02, dt));
    this.vel.lerp(want, Math.min(1, dt * (this.state === 'free' ? 10 : 6)));

    if (this.state === 'sit') { this.updateCombat(dt); this.root.rotation.y = this.facing; this.animate(dt); return; }
    if (this.state === 'ride') { this.updateRide(dt, input); return; }
    // gravity
    this.vy -= 9.81 * dt;
    const delta = { x: this.vel.x * dt, y: this.vy * dt, z: this.vel.z * dt }, L0 = this.yieldTo(delta, dt);
    // people are kept apart by yieldTo(), not by the controller: two kinematic capsules that overlap get thrown apart at any speed
    this.through = Math.max(0, (this.through || 0) - dt);
    // strolling: furniture stays put. Classmates thread the aisles without touching it; for the player it is solid. Running, fighting and falling shove it.
    const calm = this.calm(), g = calm ? G_STROLL : G_CHAR; if (g !== this.group) { this.group = g; this.collider.setCollisionGroups(g); this.cc.setApplyImpulsesToDynamicBodies(!calm); }
    const solid = (col) => {
      if (col.userData?.char) return false; const b = col.parent(); if (this.held && b === this.held.body) return false;
      if (calm && b) { const pr = this.game.phys.props.get(b.handle); if (pr && (pr.furn ? !this.isPlayer : b.mass() < 4)) return false; }
      if (this.through > 0 && b && (b.isDynamic() && b.mass() < 35 || this.game.phys.props.get(b.handle)?.furn)) return false;                  // somebody wedged in the furniture squeezes through
      return true;
    };
    this.cc.computeColliderMovement(this.collider, delta, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, solid);
    if (this.isPlayer && calm) this.wedged(input.move.lengthSq() > 0.04, dt);
    const mv = this.cc.computedMovement(), L1 = Math.hypot(mv.x, mv.z);
    if (L1 > L0 + 0.002) { const k = (L0 + 0.002) / L1; mv.x *= k; mv.z *= k; }                    // never faster than asked
    if (L0 > 0.004 && L1 < L0 * 0.2) this.unsink(mv, delta, solid);
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z });
    const wasGrounded = this.grounded;
    this.grounded = this.cc.computedGrounded();
    if (this.grounded) this.vy = Math.max(this.vy, -1);
    if (t.y < -5) this.body.setTranslation({ x: 0, y: 12.8, z: 4 }, true);

    // animation selection for locomotion
    if (this.state === 'free') {
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (!this.grounded && this.vy < -2.5 && !wasGrounded) this.play('Jump', 0.2);
      else if (this.grounded && !wasGrounded && this.curName === 'Jump') { this.play('JumpLand', 0.05, 1.5); this.setState('land'); if (this.isPlayer) this.game.audio.land(); }
      else if (this.curName !== 'Jump' || this.grounded) {
        if (hs > 3.0) this.play('Run', 0.2, hs / 3.6);
        else if (hs > 0.35) this.play(this.formal && this.acts.WalkFormal ? 'WalkFormal' : 'Walk', 0.2, hs / 1.3);
        else if (this.curName !== 'Talk' || this.state !== 'free') this.play('Idle', 0.25);
      }
    } else if (this.state === 'guard') {
      if (this.curName !== 'Guard') this.play('Guard', 0.1);
    }

    this.updateCombat(dt);
    this.root.rotation.y = this.facing;
    this.animate(dt);
    this.updateHeld();
  }

  calm() {
    if (this.held && !this.isPlayer || !['free', 'standup', 'pick', 'land'].includes(this.state) || this.knock.lengthSq() > 0.3) return false;
    if (!this.isPlayer) return this.brain?.mode !== 'fight';
    return Math.hypot(this.vel.x, this.vel.z) < SPEED.player[0] + 0.5 && !this.game.furniture?.mess(this.pos);
  }
  // The controller gives up (moves nothing at all) when it starts out touching two things at once or a few centimetres inside the floor.
  // Then: out of the floor and walls along the contacts, and on with a slightly thinner body if the way is really free.
  unsink(mv, delta, solid) {
    const C = this.collider, W = this.game.phys.world, o = C.translation(), r0 = { x: 0, y: 0, z: 0, w: 1 }, hit = [];
    W.intersectionsWithShape(o, r0, new RAPIER.Capsule(HALF, RADIUS), (c) => { if (!c.parent() && !c.isSensor()) hit.push(c); return true; }, undefined, undefined, C);
    for (const c of hit) { const k = C.contactCollider(c, 0.03); if (!k) continue; const d = Math.min(k.normal1.y < -0.7 ? 0.12 : 0.03, 0.024 - k.distance); if (d > 0) { mv.x -= k.normal1.x * d; mv.y -= k.normal1.y * d; mv.z -= k.normal1.z * d; } }
    const thin = new RAPIER.Capsule(HALF - 0.04, RADIUS - 0.035), from = { x: o.x + mv.x, y: 0, z: o.z + mv.z };
    for (const [x, z, up] of [[delta.x, delta.z, 0.04], [delta.x, 0, 0.04], [0, delta.z, 0.04], [delta.x, delta.z, 0.26]]) {      // straight on, else slide along one axis, else up a step
      from.y = o.y + mv.y + up;
      if (Math.abs(x) + Math.abs(z) < 1e-3 || W.castShape(from, r0, { x, y: 0, z }, thin, 0, 1, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, C, undefined, solid)) continue;
      mv.x += x; mv.z += z; if (up > 0.1) mv.y += 0.06; return;
    }
  }
  // the player pushes on but is held by two or more pieces of furniture (not just walking into one desk): slip through after a moment
  wedged(moving, dt) {
    const q = this.pos, W = this.wedge ||= { at: q, t: 0, by: new Set() };
    if (!moving || q.distanceTo(W.at) > 0.12) { W.at = q; W.t = 0; W.by.clear(); return; }
    W.t += dt; for (let i = 0; i < this.cc.numComputedCollisions(); i++) { const b = this.cc.computedCollision(i)?.collider?.parent(), pr = b && this.game.phys.props.get(b.handle); if (pr?.furn) W.by.add(pr); }
    if (W.t > 0.6) { if (W.by.size > 1) this.through = 0.8; W.t = 0; W.by.clear(); }
  }
  // keep other people at arm's length: no walking into them, and a gentle nudge apart when already too close
  yieldTo(delta, dt) {
    const me = this.body.translation(); let pressed = false;
    for (const c of this.game.chars) {
      if (c === this || c.state === 'down' || c.state === 'ride' || this.state === 'down') continue;
      const o = c.body.translation(); let dx = o.x - me.x, dz = o.z - me.z; if (Math.abs(o.y - me.y) > 1.4) continue;
      const d = Math.hypot(dx, dz), still = (x) => Math.hypot(x.vel.x, x.vel.z) < 0.4, passing = !this.isPlayer && !c.isPlayer && c.state === 'free' && this.state === 'free' && still(this) !== still(c) && this.calm() && c.calm(), soft = passing || this.isPlayer && c.calm(), R = c.state === 'sit' || soft ? 0.38 : BODY; if (d > (c.isPlayer || passing ? 0.8 : R + 0.06)) continue;
      if (d < 1e-3) { dx = Math.sin(this.facing + 1); dz = Math.cos(this.facing + 1); } else { dx /= d; dz /= d; }
      // somebody in the player's way steps aside (classroom aisles are narrow) and goes back once they have passed
      if ((c.isPlayer || passing && still(this)) && this.state === 'free' && !c.match && this.calm()) {
        const v = c.vel, sp = Math.hypot(v.x, v.z); if (sp > 0.5 && -(v.x * dx + v.z * dz) / sp > 0.1) { const sg = v.x * dz - v.z * dx > 0 ? -1 : 1, k = 1.5 * dt / sp; this.back ||= { x: me.x, z: me.z, t: 0 }; delta.x += (v.z * -sg) * -k; delta.z += (v.x * sg) * -k; pressed = true; }
        if (d > R) continue;
      }
      const into = delta.x * dx + delta.z * dz;
      if (into > 0) { delta.x -= dx * into; delta.z -= dz * into; if (!this.isPlayer && into > 0.4 * dt) { delta.x -= dz * into * 0.8; delta.z += dx * into * 0.8; } }      // NPCs step round
      const push = Math.min(0.8, (R - d) * 4) * dt; if (push > 0) { delta.x -= dx * push; delta.z -= dz * push; }
    }
    const B = this.back; if (B && !pressed) {
      const p = this.game.player.body.translation(); B.t += dt; if (Math.hypot(this.vel.x, this.vel.z) > 0.3 || B.t > 6) this.back = null;
      else if (Math.hypot(p.x - B.x, p.z - B.z) > 0.95) { const x = B.x - me.x, z = B.z - me.z, L = Math.hypot(x, z); if (L < 0.04) this.back = null; else { const k = Math.min(L, 0.9 * dt) / L; delta.x += x * k; delta.z += z * k; } }
    }
    return Math.hypot(delta.x, delta.z);
  }
  // clip -> relaxed arms / fingers -> pose on top. People far from the camera are not animated.
  animate(dt) {
    const c = this.game.camera.position, p = this.body.translation(), far = !this.isPlayer && Math.hypot(p.x - c.x, p.z - c.z) > 70;
    this.model.visible = !far; this.vis.multiplyScalar(Math.pow(0.002, dt)); this.sync(); if (far) { this.poser.show(null); return; }
    this.poser.restore(); this.mixer.update(dt); this.poser.save(); this.relaxArms(); this.relaxLegs(dt); this.poseHands(dt); this.poser.apply(dt);
  }

  updateCombat(dt) {
    const s = this.state, t = this.stateT;
    if (s === 'attack') {
      const hitAt = this.attackKind === 'Swing' ? 0.32 : 0.17;
      const dur = this.match ? 0.45 : this.attackKind === 'Swing' ? 0.75 : 0.42;
      if (!this.hitDone && t >= hitAt) { this.hitDone = true; this.game.resolveAttack(this); }
      if (t >= dur) {
        if (this.queued && this.stamina >= 8) { this.queued = false; this.state = 'free'; this.attack(); }
        else { this.setState('free'); this.combo = 0; }
      }
    } else if (s === 'hit' && t > 0.45) this.setState('free');
    else if (s === 'roll' && t > 0.75) this.setState('free');
    else if (s === 'land' && t > 0.2) this.setState('free');
    else if (s === 'standup' && t > 0.9) this.setState('free');
    else if (s === 'sit') {
      if (this.curName === 'SitDown' && t > 0.9) this.play('Sit', 0.3);
      const seat = this.seat;
      if (!seat || seat.broken || seat.held || seat.body.translation().y < -1) this.standUp(true);
      else { const st = seat.body.translation(); if (Math.hypot(st.x - this.pos.x, st.z - this.pos.z) > 0.5) this.standUp(true); }
    }
    else if (s === 'pick' && t > 0.45) this.setState('free');
    else if (s === 'throw') {
      if (!this.hitDone && t > 0.22 && this.held) {
        this.hitDone = true;
        const f = this.forward; const sp = 13 / Math.max(1, Math.sqrt(this.held.body.mass() / 2));
        const shot = this.held.kind === 'ball' && this.game.aimShot?.(this);
        if (shot) { this.drop(shot); this.held = null; }
        else this.drop({ x: f.x * sp, y: 2.6, z: f.z * sp });
        this.game.audio?.whoosh();
      }
      if (t > 0.55) this.setState('free');
    } else if (s === 'down') this.downT += dt;
  }

  updateHeld() {
    const p = this.held; if (!p) return;
    this.hand.updateWorldMatrix(true, false);
    const hp = new THREE.Vector3().setFromMatrixPosition(this.hand.matrixWorld);
    // hold the object out in front of the body at hand height; big things over the head
    const f = this.forward;
    const big = p.body.mass() > 6;
    const target = big ? this.pos.add(new THREE.Vector3(0, 1.95, 0)).addScaledVector(f, 0.15) : hp.addScaledVector(f, 0.12);
    if (this.state === 'attack' && big) target.addScaledVector(f, Math.sin(Math.min(1, this.stateT / 0.4) * Math.PI) * 0.7).y -= Math.min(1, this.stateT / 0.35) * 0.8;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.facing);
    const long = p.kind === 'racket' || p.kind === 'broom';             // swung overhead: cocked back, then down in front
    if (this.state === 'attack' && long) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.9 + Math.min(1, this.stateT / 0.3) * 2.5));
    else if (long) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.5));
    else if (this.state === 'attack' && !big) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.min(1.4, this.stateT * 4)));
    p.body.setNextKinematicTranslation(target);
    p.body.setNextKinematicRotation(q);
  }

  sync() {
    const t = this.body.translation();
    this.root.position.set(t.x, t.y - HALF - RADIUS, t.z).add(this.vis);
    // seated: slide the model so that the pelvis (not the model origin) is over the middle of the seat
    if (this.state === 'sit' && this.seat) { const o = this.sitOff, f = 0.02 - o.f; this.root.position.x += Math.sin(this.facing) * f; this.root.position.z += Math.cos(this.facing) * f; this.root.position.y += SEAT_TOP + 0.095 - o.y; }
  }
  // move the body at once but let the model glide there
  glide(x, y, z) { const a = this.root.position.clone(); this.body.setTranslation({ x, y, z }, true); this.body.setNextKinematicTranslation({ x, y, z }); this.sync(); this.vis.add(a).sub(this.root.position); this.sync(); }

  // ---- riding a bike / scooter -------------------------------------------------
  mount(prop) {
    if (this.state !== 'free' || this.held || prop.broken || prop.held || prop.sitter) return false;
    this.ride = prop; prop.sitter = this; prop.riding = true;
    prop.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    for (const pt of prop.parts) pt.col.setCollisionGroups(G_HELD);
    const r = prop.body.rotation(), q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(q); fw.y = 0;
    if (fw.lengthSq() > 1e-4) this.facing = Math.atan2(fw.x, fw.z);
    const t = prop.body.translation();
    const mp = { x: t.x, y: Math.max(t.y, 0) + HALF + RADIUS + 0.05, z: t.z };
    this.body.setTranslation(mp, true); this.body.setNextKinematicTranslation(mp);
    this.rideSpeed = 0; this.lean = 0; this.vel.set(0, 0, 0); this.vy = 0;
    this.setState('ride'); this.play(this.acts.Drive ? 'Drive' : 'Sit', 0.3);
    return true;
  }
  dismount() {
    const prop = this.ride; if (!prop) return;
    this.ride = null; prop.sitter = null; prop.riding = false;
    const cur = prop.body.translation(), f = this.forward;
    prop.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    prop.body.setTranslation({ x: cur.x, y: cur.y + 0.05, z: cur.z }, true);
    prop.body.setLinvel({ x: f.x * this.rideSpeed * 0.6, y: 0, z: f.z * this.rideSpeed * 0.6 }, true);
    prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (const pt of prop.parts) pt.col.setCollisionGroups(G_GHOST);
    prop.ghost = true; prop.ghostT = 0;
    if (this.rideSpeed > 4) prop.kicked = this.game.phys.time + 0.6;
    // step off to the left side
    const t = this.body.translation(), side = new THREE.Vector3(f.z, 0, -f.x);
    const dp = { x: t.x + side.x * 0.65, y: t.y + 0.1, z: t.z + side.z * 0.65 };
    this.body.setTranslation(dp, true); this.body.setNextKinematicTranslation(dp);
    this.root.position.y = t.y - HALF - RADIUS;
    this.rideSpeed = 0; this.lean = 0;
    this.setState('free'); this.play('Idle', 0.25);
  }
  updateRide(dt, input) {
    const prop = this.ride;
    if (!prop || prop.broken) { this.ride = null; this.setState('free'); return; }
    const scooter = prop.kind === 'scooter';
    const vmax = (scooter ? 11 : 7) * (input.run ? 1 : 0.72);
    let turn = 0;
    if (input.drive) {                                     // the player: W/S throttle + brake/reverse, A/D steer, Space handbrake
      const D = input.drive, v = this.rideSpeed, grip = Math.min(1, Math.abs(v) / 2.2);
      turn = -D.steer * (scooter ? 1.75 : 2.2) * grip * (D.brake ? 1.5 : 1) * (1 - Math.min(0.35, Math.abs(v) * 0.025)) * Math.sign(v || 1) * dt;
      this.facing += turn;
      if (D.brake && !this.skidding && Math.abs(v) > 4) this.game.audio.skid();
      this.skidding = D.brake;
      if (D.brake) this.rideSpeed = Math.sign(v) * Math.max(0, Math.abs(v) - dt * 13);
      else if (D.throttle > 0.05) this.rideSpeed += (v < 0 ? dt * 9 : (vmax * D.throttle - v) * Math.min(1, dt * (scooter ? 1.3 : 1.7)));
      else if (D.throttle < -0.05) this.rideSpeed = v > 0.2 ? Math.max(0, v - dt * 10) : Math.max(-2.2, v - dt * 3.5);
      else this.rideSpeed *= Math.pow(0.45, dt);
    } else if (input.move.lengthSq() > 0.001) {
      const target = Math.atan2(input.move.x, input.move.z);
      let d = target - this.facing; d = Math.atan2(Math.sin(d), Math.cos(d));
      const rate = this.rideSpeed < 1.5 ? 3.2 : (scooter ? 2.0 : 2.6);
      turn = THREE.MathUtils.clamp(d, -rate * dt, rate * dt);
      this.facing += turn;
      const ahead = Math.cos(d);
      if (ahead < -0.2 && this.rideSpeed > 1.5) this.rideSpeed = Math.max(0, this.rideSpeed - dt * 9);   // pull back = brake
      else this.rideSpeed += (vmax * Math.max(0.25, ahead) - this.rideSpeed) * Math.min(1, dt * (scooter ? 1.5 : 2.0));
    } else this.rideSpeed *= Math.pow(0.35, dt);
    if (Math.abs(this.rideSpeed) < 0.05 && !(input.drive?.throttle)) this.rideSpeed = 0;
    const f = this.forward;
    this.vy -= 9.81 * dt;
    if (this.grounded) this.vy = 0;
    const delta = { x: f.x * this.rideSpeed * dt, y: this.grounded ? 0 : this.vy * dt, z: f.z * this.rideSpeed * dt };
    // light props (balls, bins, chairs, bikes…) don't stop a vehicle: drive through and bowl them over
    this.rcc.computeColliderMovement(this.collider, delta, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, (0xffff << 16) | (0xffff & ~4),
      (col) => { const b = col.parent(); return b !== prop.body && !(b && (b.isKinematic() || (b.isDynamic() && b.mass() < 30))); });
    if (this.rideSpeed > 1) {
      const front = this.pos.addScaledVector(f, 0.7), now = this.game.phys.time;
      for (const o of this.game.phys.props.values()) {
        if (o === prop || o.held || o.riding || o.body.mass() >= 30) continue;
        const ot = o.body.translation();
        if (Math.hypot(ot.x - front.x, ot.z - front.z) > 0.75 || ot.y > 1.5) continue;
        if (o._bowled > now) continue;
        o._bowled = now + 0.5;
        const sp = this.rideSpeed * 1.15;
        o.body.wakeUp();
        o.body.setLinvel({ x: f.x * sp + (Math.random() - .5), y: 1.5 + sp * 0.15, z: f.z * sp + (Math.random() - .5) }, true);
        o.body.setAngvel({ x: (Math.random() - .5) * 8, y: (Math.random() - .5) * 8, z: (Math.random() - .5) * 8 }, true);
        if (this.rideSpeed > 4.5 && !(o.kicked > now)) { o.kicked = now + 0.6; this.game.audio?.thud?.(); }
        this.rideSpeed *= Math.max(0.8, 1 - o.body.mass() * 0.012);
      }
    }
    const mv = this.rcc.computedMovement();
    // ran into a wall: lose speed in proportion to how much movement was blocked
    const want = Math.hypot(delta.x, delta.z), got = Math.hypot(mv.x, mv.z);
    if (want > 1e-4 && got < want * 0.6) {
      if (this.game.dbgRide) { const hits = []; for (let i = 0; i < this.rcc.numComputedCollisions(); i++) { const c = this.rcc.computedCollision(i).collider, b = c.parent(), tr = c.translation(); hits.push(`${b ? (b.isDynamic() ? 'dyn' + b.mass().toFixed(0) : b.isKinematic() ? 'kin' : 'fix') : 'nob'}@${tr.x.toFixed(1)},${tr.y.toFixed(1)},${tr.z.toFixed(1)}`); } this.game.dbgRide.push(`v${this.rideSpeed.toFixed(1)} want${want.toFixed(3)} got${got.toFixed(3)} ${hits.join(' ')}`); }
      if (this.rideSpeed > 6) { this.game.onCrash?.(this, this.rideSpeed); }
      this.rideSpeed *= got / want;
    }
    const t = this.body.translation();
    const nt = { x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z };
    this.body.setNextKinematicTranslation(nt);
    this.grounded = this.rcc.computedGrounded();
    if (this.grounded) this.vy = Math.max(this.vy, -1);
    this.vel.set(f.x * this.rideSpeed, 0, f.z * this.rideSpeed);
    // vehicle follows under the rider, leaning into turns
    const targetLean = THREE.MathUtils.clamp(-(turn / Math.max(dt, 1e-3)) * this.rideSpeed * 0.035, -0.35, 0.35);
    this.lean += (targetLean - this.lean) * Math.min(1, dt * 6);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.facing, this.lean, 'YXZ'));
    const ground = nt.y - HALF - RADIUS;
    prop.body.setNextKinematicTranslation({ x: nt.x - f.x * 0.05, y: ground, z: nt.z - f.z * 0.05 });
    prop.body.setNextKinematicRotation(q);
    this.updateCombat(dt);
    if (this.curName !== 'Drive' && this.curName !== 'Sit') this.play(this.acts.Drive ? 'Drive' : 'Sit', 0.2);
    this.root.rotation.set(0, this.facing, 0);
    this.poser.restore(); this.mixer.update(dt); this.poser.save(); this.model.position.y = 0; this.relaxArms(); this.poseHands(dt);
    this.sync();
    // sit on the saddle: lift the model and lean it with the vehicle
    const seat = scooter ? 0.36 : 0.42;
    this.root.position.y += seat;
    this.root.rotation.set(0, this.facing, this.lean, 'YXZ');
  }

  sitOn(prop) {
    if (this.state !== 'free' || prop.broken || prop.held) return false;
    this.seat = prop; prop.sitter = this;
    this.collider.setCollisionGroups((4 << 16) | 0);           // pass through the chair while seated
    // set the chair back on its feet (keep its heading) before sitting on it
    const r0 = prop.body.rotation(), q0 = new THREE.Quaternion(r0.x, r0.y, r0.z, r0.w);
    const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(q0); fw.y = 0;
    const yaw = fw.lengthSq() > 1e-4 ? Math.atan2(fw.x, fw.z) : 0;
    const up = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const t0 = prop.body.translation();
    prop.body.setTranslation({ x: t0.x, y: Math.round(t0.y / 3.6) * 3.6, z: t0.z }, true); prop.body.setRotation(up, true);
    prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true); prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const t = prop.body.translation(), r = prop.body.rotation();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    const front = new THREE.Vector3(0, 0, -1).applyQuaternion(q); front.y = 0; front.normalize();
    this.facing = Math.atan2(front.x, front.z);
    prop.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);              // nobody shoves an occupied chair away
    this.vel.set(0, 0, 0); this.setState('sit');
    this.glide(t.x, t.y + HALF + RADIUS, t.z); this.play('SitDown', 0.25, 1.2);
    return true;
  }
  standUp(fast = false) {
    if (this.state !== 'sit') return;
    const s = this.seat, a = this.root.position.clone(); this.poser.set(null);
    if (s) { s.sitter = null; if (!s.broken && !s.held && this.game.phys.props.has(s.body.handle)) s.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); }
    this.seat = null; this.setState(fast ? 'free' : 'standup'); if (!fast) this.play('StandUp', 0.2, 1.3);
    // step out beside the chair (it is between desks): first free spot of left, right, behind
    const t = this.body.translation(), f = this.forward, L = new THREE.Vector3(f.z, 0, -f.x), sg = Math.random() < .5 ? 1 : -1; let to = t;
    for (const [l, b] of [[0.58 * sg, 0], [-0.58 * sg, 0], [0.55 * sg, 0.3], [-0.55 * sg, 0.3], [0, 0.6]]) {
      const q = { x: t.x + L.x * l - f.x * b, y: t.y + 0.04, z: t.z + L.z * l - f.z * b }; let hit = false;
      this.game.phys.world.intersectionsWithShape({ x: q.x, y: q.y + 0.03, z: q.z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(HALF - 0.06, RADIUS - 0.05), (c) => { if (c.userData?.char || c === this.collider) return true; hit = true; return false; });
      if (!hit) { to = q; break; }
    }
    this.group = 0; this.collider.setCollisionGroups(G_STROLL); this.vis.set(0, 0, 0); this.root.position.copy(a); this.glide(to.x, to.y, to.z);
  }

}
