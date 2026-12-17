import * as THREE from 'three';
import { Physics, RAPIER, box, G_RAY, G_CAM } from './physics.js';
import { buildClassroom, makeBroom, makeBall, ROOM } from './classroom.js';
import { Character, loadGLB } from './character.js';
import { Brain, TeacherBrain, LecturerBrain, say, setVoices } from './ai.js';
import { CAST, PLAYER_SEAT } from './cast.js';
import { Furniture } from './furniture.js';
import { updateKungfu } from './kungfu.js';
import { Trouble } from './trouble.js';
import { embroider } from './uniform.js';
import { inQF, QF } from './qingfeng.js';
import { Toilet } from './toilet.js';
import { Stats } from './stats.js';
import { Affection } from './affection.js';
import { Elevator } from './elevator.js';
import { Club, GangBrain, GANG, WheelBrain, makeWheelchair, tattoo, crop } from './neighbours.js';
import { Night } from './night.js';
import { Traffic, BUS } from './street.js';
import { FACULTY, teachersOn } from './timetable.js';
import { floors, inXY, on4F, inOurRoom, floorName } from './xiangyang.js';
import { Story } from './story.js';
import { tr, loadTexts } from './text.js';
import { RhythmGame } from './rhythm.js';
import { Schedule } from './schedule.js';
import { Sfx } from './audio.js';
import { Nav } from './nav.js';
import { isTouch, setupTouch } from './touch.js';
import { Minimap } from './minimap.js';
import { Inventory } from './inventory.js';
import { Match, WIN } from './badminton.js';
import { settings, onSettings, actionsOf, keyName } from './settings.js';
import { PauseMenu } from './menu.js';
import { Money, Shop } from './money.js';
import { makeRacket, COURT } from './gym.js';
import { GYM, TRACK } from './map.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const AUTO = params.has('auto');           // headless screenshot / test mode
if (AUTO) document.body.classList.add('playing');

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: AUTO });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = skyTexture();
scene.fog = new THREE.Fog(0xcfe0ea, 90, 340);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 480);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const hemi = new THREE.HemisphereLight(0xf4f8ff, 0x8a8170, 1.25); scene.add(hemi);
const sunOff = new THREE.Vector3(-14, 16, 6);
const sun = new THREE.DirectionalLight(0xfff3dc, 2.2);
sun.position.set(-14, 16, 6); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 });
sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
const roomLight = new THREE.PointLight(0xf4f8ff, 6, 12, 1.6); roomLight.position.set(0, ROOM.Y + ROOM.H - 0.4, 0); scene.add(roomLight);
const roomLight2 = new THREE.PointLight(0xf4f8ff, 4, 10, 1.6); roomLight2.position.set(0, ROOM.Y + ROOM.H - 0.4, -3.5); scene.add(roomLight2);

let game_setDayTime;
function skyTexture(cols = ['#5f9fe0', '#a9cdee', '#e4eef4'], tex) {
  const c = tex?.image || document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, cols[0]); gr.addColorStop(0.55, cols[1]); gr.addColorStop(1, cols[2]);
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  if (tex) { tex.needsUpdate = true; return tex; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// time of day 0 = morning .. 0.6 = afternoon .. 1 = sunset (放學)
const DAY = [
  { t: 0, sky: ['#5f9fe0', '#a9cdee', '#e4eef4'], sun: 0xfff3dc, si: 2.2, off: [-14, 16, 6], hemi: 0xf4f8ff, hi: 1.25, fog: 0xcfe0ea },
  { t: 0.55, sky: ['#4a8fe0', '#9fc8f0', '#e8f0f4'], sun: 0xfff8ec, si: 2.4, off: [-6, 19, 4], hemi: 0xf4f8ff, hi: 1.3, fog: 0xd3e3ec },
  { t: 0.8, sky: ['#5a86c8', '#d9c3a0', '#f4dcb0'], sun: 0xffd9a0, si: 2.0, off: [10, 12, 8], hemi: 0xfff0dc, hi: 1.05, fog: 0xe6d6bc },
  { t: 1, sky: ['#2e3f7a', '#e2875a', '#ffc988'], sun: 0xff9a5a, si: 1.5, off: [16, 6, 10], hemi: 0xffd6b4, hi: 0.75, fog: 0xe8b48a },
];
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
const mixHex = (a, b, k) => _c1.set(a).lerp(_c2.set(b), k);
const mixCss = (a, b, k) => '#' + mixHex(a, b, k).getHexString();
game_setDayTime = (t) => {
  t = THREE.MathUtils.clamp(t, 0, 1);
  let i = 0; while (i < DAY.length - 2 && t > DAY[i + 1].t) i++;
  const A = DAY[i], B = DAY[i + 1], k = (t - A.t) / (B.t - A.t);
  sun.color.copy(mixHex(A.sun, B.sun, k)); sun.intensity = A.si + (B.si - A.si) * k;
  sunOff.set(...A.off).lerp(new THREE.Vector3(...B.off), k);
  hemi.color.copy(mixHex(A.hemi, B.hemi, k)); hemi.intensity = A.hi + (B.hi - A.hi) * k;
  scene.fog.color.copy(mixHex(A.fog, B.fog, k));
  skyTexture(A.sky.map((c, j) => mixCss(c, B.sky[j], k)), scene.background);
};

// ---------------------------------------------------------------- game object
const game = {
  scene, camera, chars: [], brains: [], score: { ko: 0, broken: 0, dmg: 0, downs: 0, talks: 0, throwHits: 0, glass: 0, escaped: 0 },
  fx: null, audio: new Sfx(), player: null, room: null, phys: null,
};
window.game = game; game.THREE = THREE; setVoices((who, k) => game.audio.lines(who, k));
game.renderer = renderer; game.scene = scene;
game.setCam = (y, p, d) => { yaw = y; if (p !== undefined) pitch = p; if (d !== undefined) camDist = d; };
game.keys = () => keys;

// ---------------------------------------------------------------- effects
class Fx {
  constructor() { this.parts = []; this.shake = 0; }
  burst(pos, color, n, speed, size = 0.04, life = 0.5, grav = 6) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.copy(pos);
      const v = new THREE.Vector3(Math.random() - .5, Math.random() * .8, Math.random() - .5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      scene.add(m); this.parts.push({ m, v, life, t: 0, grav });
    }
  }
  // mine: the player gave or took this hit. Other people's fights must not shake the picture or slow the game down
  hit(pos, blocked, heavy = false, mine = 0) {
    this.burst(pos, blocked ? 0x9fd8ff : 0xffe28a, blocked ? 8 : 12, heavy ? 4 : 2.5, 0.035, 0.35, 2);
    // flash ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.08, 20), new THREE.MeshBasicMaterial({ color: blocked ? 0x9fd8ff : 0xfff2c0, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthTest: false }));
    ring.position.copy(pos); ring.lookAt(camera.position); scene.add(ring);
    this.parts.push({ m: ring, v: new THREE.Vector3(), life: 0.14, t: 0, grav: 0, grow: heavy ? 14 : 8 });
    this.shake = Math.max(this.shake, (blocked ? 0.05 : heavy ? 0.2 : 0.1) * mine);
    if (mine || pos.distanceTo(camera.position) < 15) game.audio[blocked ? 'block' : heavy ? 'heavy' : 'punch']();
    if (!blocked && mine) hitStop = heavy ? 0.09 : 0.05;
  }
  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; p.t += dt;
      p.v.y -= p.grav * dt; p.m.position.addScaledVector(p.v, dt);
      if (p.grow) p.m.scale.setScalar(1 + p.t * p.grow);
      p.m.material.opacity = 1 - p.t / p.life;
      if (p.t > p.life) { scene.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); this.parts.splice(i, 1); }
    }
    this.shake *= Math.pow(0.002, dt);
  }
}
game.fx = new Fx();
let hitStop = 0;

// ---------------------------------------------------------------- HUD helpers
const feed = (html) => { const d = document.createElement('div'); d.innerHTML = html; $('feed').prepend(d); setTimeout(() => d.remove(), 3300); while ($('feed').children.length > 4) $('feed').lastChild.remove(); };
game.feed = feed;
const tags = new Map();
function tagFor(ch) {
  if (!tags.has(ch)) {
    const el = document.createElement('div'); el.className = 'tag';
    el.innerHTML = `<span class="nm"></span><div class="bar"><i></i></div><div class="say"></div>`;
    $('hud').appendChild(el); tags.set(ch, el);
  }
  return tags.get(ch);
}
game.speech = (ch, text) => {
  text = tr(text);
  if (ch.isPlayer) return;
  game.audio.voice(ch.id, text, ch.pos.distanceTo(camera.position));
  const el = tagFor(ch).querySelector('.say');
  el.textContent = `「${text}」`; el.style.cssText = 'background:rgba(0,0,0,.55);padding:2px 8px;border-radius:8px;margin-top:3px;font-size:13px';
  clearTimeout(el._t); el._t = setTimeout(() => { el.textContent = ''; el.style.cssText = ''; }, 2600);
};

// ---------------------------------------------------------------- trouble meter (wanted level)
game.heat = 0; let calmT = 0;
game.addHeat = (n) => { game.heat = Math.min(100, game.heat + n); calmT = 0; };
game.stars = () => Math.min(5, Math.floor(game.heat / 20));
game.teacherDown = () => {
  game.heat = 0; game.wasWanted = false; game.score.teacher = (game.score.teacher || 0) + 1;
  $('big').textContent = '你把教官打趴了！？'; $('big').style.display = 'grid'; $('big').style.color = '#ffd36b';
  setTimeout(() => { $('big').style.display = 'none'; $('big').style.color = ''; }, 2500);
  game.audio.ko();
};
function updateHeat(dt) {
  calmT += dt;
  // while the teacher is chasing and close, the trouble doesn't cool down: you have to get away
  const t = game.teacher, chasing = t && t.alive && game.stars() >= 1 && game.brains.find((b) => b.ch === t)?.mode === 'fight';
  if (chasing && t.pos.distanceTo(game.player.pos) < 12) calmT = Math.min(calmT, 4);
  if (calmT > 8) game.heat = Math.max(0, game.heat - dt * 2.5);
  if (game.stars() >= 2) { game.wasWanted = true; game.score.wanted = 1; }
  if (game.wasWanted && game.heat <= 0) { game.wasWanted = false; game.score.escaped++; feed('教官放棄了，你逃掉了'); }
  const n = game.stars();
  $('stars').innerHTML = '★'.repeat(n) + '<span style="opacity:.25">' + '★'.repeat(5 - n) + '</span>';
  $('stars').classList.toggle('on', n > 0);
}

// ---------------------------------------------------------------- missions
const S = () => game.score;
const K = (id, t) => (isTouch ? t : keyName(id));
// t: text (a function where it names a key, since keys can be changed), $: reward
const MISSIONS = [
  { t: () => `跟同學聊天（${K('talk', '聊')}）`, $: 30, ok: () => S().talks >= 1 },
  { t: () => `撿起一張椅子（${K('use', '撿')}）`, $: 30, ok: () => S().chair },
  { t: () => `把東西丟出去砸人（${isTouch ? '丟' : `${keyName('aim')}瞄準＋${keyName('attack')}`}）`, $: 50, ok: () => S().throwHits >= 1 },
  { t: '上完一堂課（上課鐘響回自己的位子坐好）', $: 100, ok: () => (S().classes || 0) >= 1 },
  { t: () => `走出教室，到校門口看看（${isTouch ? '圖' : `${keyName('map')} 開大地圖`}）`, $: 50, ok: () => S().gate },
  { t: '撿兩樣道具並切換', $: 50, ok: () => S().swapped },
  { t: '到活動中心打一場羽球', $: 100, ok: () => (S().badminton || 0) >= 1 },
  { t: '羽球贏一場（志明、賴品橫或許武熊）', $: 200, ok: () => (S().badmintonWins || 0) >= 1 },
  { t: '在側門旁的早餐店買早餐（早上）', $: 30, ok: () => (S().breakfast || 0) >= 1 },
  { t: '走上校門外的天橋', $: 50, ok: () => S().bridge },
  { t: '送吃的給同學（拿著食物按聊天鍵）', $: 50, ok: () => (S().gifts || 0) >= 1 },
  { t: '跟一個人成為好朋友（好感度 60）', $: 200, ok: () => (S().friends || 0) >= 1 },
  { t: '從食加三的大福手上拿到電梯卡', $: 200, ok: () => S().card || game.love?.card },
  { t: '把電子三乙的 8+9 打趴，或是嚇跑他們', $: 250, ok: () => S().gangBack || game.club?.list.some((b) => b.ch.state === 'down' && b.ch.lastAttacker?.isPlayer) },
  { t: '考試及格（60 分以上）', $: 150, ok: () => (S().best || 0) >= 60 },
  { t: '考試拿到 90 分', $: 500, ok: () => (S().best || 0) >= 90 },
  { t: '任一項能力達到 30', $: 200, ok: () => Object.values(game.stats?.v || {}).some((v) => v >= 30) },
  { t: '羽球贏賴品橫或許武熊', $: 500, ok: () => S().beatPro },
  { t: '跟劉子綦 PK 音樂遊戲', $: 100, ok: () => (S().rhythm || 0) >= 1 },
  { t: '音樂遊戲 PK 贏劉子綦', $: 300, ok: () => (S().rhythmWins || 0) >= 1 },
  { t: '見識廖英傑的降龍十八掌', $: 150, ok: () => (S().palmed || 0) >= 1 },
  { t: '去向陽樓的廁所尿尿，再洗手', $: 50, ok: () => (S().pee || 0) >= 1 && !game.toilet.dirty },
  { t: '扶起一張倒掉的桌子或椅子', $: 60, ok: () => (S().fixed || 0) >= 1 },
  { t: '走遍晴峰樓 B1 到 4F', $: 150, ok: () => (S().floors || []).length >= 5 },
  { t: '在操場跑道上繞一圈', $: 100, ok: () => (S().laps || 0) >= 1 },
  { t: '走大樓梯上向陽樓二樓大廳', $: 50, ok: () => S().hall },
  { t: () => `騎腳踏車或機車（靠近按 ${K('car', '車')}）`, $: 50, ok: () => S().rode },
  { t: '騎車撞飛一個人', $: 80, ok: () => (S().rammed || 0) >= 1 },
  { t: '上課時從手機袋拿手機偷滑，沒被抓', $: 100, ok: () => S().phoneSneak >= 1 },
  { t: '去向陽樓門口的販賣機買飲料喝', $: 30, ok: () => S().drinks >= 1 },
  { t: '到晴峰樓 B1 合作社買一樣東西', $: 50, ok: () => S().bought >= 1 },
  { t: '拿教室後面的掃把打人', $: 50, ok: () => S().broom },
  { t: '打趴一位同學', $: 80, ok: () => S().ko >= 1 },
  { t: '打破一扇窗戶', $: 50, ok: () => S().glass >= 1 },
  { t: '砸爛 5 樣東西', $: 100, ok: () => S().broken >= 5 },
  { t: '惹到教官來抓你（★★）', $: 80, ok: () => S().wanted },
  { t: '從教官手上逃走（麻煩值歸零）', $: 200, ok: () => S().escaped >= 1 },
  { t: '被教官追的時候翹出校門（★★ 以上）', $: 200, ok: () => S().ditch },
  { t: '到綜合球場投進一球（拿球瞄準籃框丟）', $: 150, ok: () => (S().baskets || 0) >= 1 },
  { t: '跟外班的學生打一架（打趴一個）', $: 100, ok: () => game.chars.some((c) => c.other && !c.alive) },
  { t: '存到 $1,000', $: 100, ok: () => game.money.have >= 1000 },
  { t: '打趴全班', $: 500, ok: () => game.chars.every((c) => c.isPlayer || !CAST[c.id] || !c.alive) && game.chars.length > 2 },
  { t: '打倒王教官', $: 1000, ok: () => (S().teacher || 0) >= 1 },
];
const mt = (m) => (typeof m.t === 'function' ? m.t() : m.t);
const SAVE_KEY = 'wufeng-missions-v1';
const mid = (m) => mt(m).replace(/（.*?）/g, '');
const missionDone = new Set((() => { try { return AUTO ? [] : JSON.parse(localStorage.getItem(SAVE_KEY) || '[]'); } catch { return []; } })()
  .map((t) => MISSIONS.findIndex((m) => mid(m) === t)).filter((k) => k >= 0));
function updateMissions() {
  MISSIONS.forEach((m, k) => {
    if (!missionDone.has(k) && m.ok()) {
      missionDone.add(k); passed(mt(m), m.$); game.money.add(m.$);
      if (!AUTO) try { localStorage.setItem(SAVE_KEY, JSON.stringify([...missionDone].map((i) => mid(MISSIONS[i])))); } catch { /* private mode */ }
    }
  });
  const left = MISSIONS.filter((m, k) => !missionDone.has(k)).slice(0, 3);
  const html = left.length ? `<i>任務 ${missionDone.size}/${MISSIONS.length}</i>` + left.map((m) => `<div>${mt(m)}</div>`).join('') : '<div>全部任務完成！你是霧峰農工傳說</div>';
  if (html !== updateMissions.html) $('mission').innerHTML = updateMissions.html = html;
}
// GTA "mission passed" banner; several in a row queue up
const passQ = []; let passOn = false;
function passed(text, reward) { passQ.push([text, reward]); if (!passOn) nextPassed(); }
function nextPassed() {
  const m = passQ.shift(), el = $('passed'); passOn = !!m; if (!m) return;
  el.innerHTML = `<b>任務完成</b><span>${m[0]}　<em>+$${m[1]}</em></span>`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  game.audio.done(); setTimeout(() => { el.classList.remove('on'); nextPassed(); }, 3200);
}

// ---------------------------------------------------------------- world queries
game.campusPoint = () => {
  if (game.started0 && Math.random() < 0.3) { const C = game.room.canteen; return C[Math.random() * C.length | 0].clone().add(new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5)); }      // off to the 合作社
  const hs = game.room.hangouts; let r = Math.random() * hs.reduce((a, h) => a + h[4], 0);
  const h = hs.find((x) => (r -= x[4]) <= 0) || hs[0], v = new THREE.Vector3();
  for (let k = 0; k < 8; k++) { v.set(h[0] + Math.random() * (h[1] - h[0]), 0, h[2] + Math.random() * (h[3] - h[2])); if (!game.nav?.out || game.nav.out.free(v.x, v.z)) break; }   // not inside a trunk or a kerb
  return v;
};
game.randomPoint = (roomOnly) => {
  const hw = ROOM.W / 2 - 0.6, hd = ROOM.D / 2 - 0.6;
  const aisles = [-3.72, -2.48, -1.24, 0, 1.24, 2.48, 3.72];
  if (!roomOnly && Math.random() < 0.1 && game.room.campusPoints) { const c = game.room.campusPoints[Math.random() * game.room.campusPoints.length | 0]; return c.clone().add(new THREE.Vector3((Math.random() - .5) * 3, 0, (Math.random() - .5) * 3)); }
  if (Math.random() < 0.2) return new THREE.Vector3(5.7, ROOM.Y, -14 + Math.random() * 28);       // corridor
  if (Math.random() < 0.35) return new THREE.Vector3(-hw + Math.random() * 2 * hw, ROOM.Y, -hd + 1.7 + Math.random() * 0.7); // front
  return new THREE.Vector3(aisles[Math.random() * aisles.length | 0], ROOM.Y, -2.6 + Math.random() * 7);
};
game.nearestPickable = (pos, r) => {
  let best = null, bd = r;
  for (const prop of game.phys.props.values()) {
    if (!prop.pickable || prop.held || prop.broken || prop.riding || prop.sitter || prop.placing || prop.stowed) continue;
    const t = prop.body.translation();
    const d = Math.hypot(t.x - pos.x, t.z - pos.z) + Math.max(0, t.y - pos.y - 1.2) + Math.max(0, pos.y - t.y - 0.6) * 4;
    if (d < bd) { bd = d; best = prop; }
  }
  return best;
};

// melee: called at the impact frame of an attack
game.resolveAttack = (att) => {
  if (att.match) { game.audio.whoosh(); return; }          // swinging at a shuttle, not at people
  game.testLog(`attack by ${att.name}${att.held ? ' with ' + att.held.name : ''}`);
  const f = att.forward;
  const held = att.held;
  const reach = held ? (held.kind === 'broom' ? 2.0 : held.kind === 'racket' ? 1.65 : 1.5) : 1.1, arc = held ? (held.kind === 'broom' ? 0.2 : 0.35) : 0.55;
  const dmg = held ? held.damage : (att.attackKind === 'Punch2' ? 11 : 8);
  let any = false;
  for (const c of game.chars) {
    if (c === att || !c.alive) continue;
    if (!att.isPlayer && att.brain?.target && c !== att.brain.target) continue;      // classmates and 教官 hit whom they are after, not the bystanders
    const d = c.pos.sub(att.pos); d.y = 0;
    const dist = d.length();
    if (dist > reach + 0.26) continue;
    d.normalize();
    if (d.dot(f) < arc && dist > 0.45) continue;
    if (Math.abs(c.pos.y - att.pos.y) > 1.2) continue;
    if (c.takeHit(dmg * (att.isPlayer ? game.stats.damage : 0.8) * (att.power || 1), d, att, !!held || (att.power || 1) > 1)) {
      any = true;
      if (att.isPlayer && att.held?.kind === 'broom') game.score.broom = true;
      if (att.isPlayer) { game.stats.gain('fight', 0.12); if (c.gang) game.heat = Math.max(0, game.heat - (c.alive ? 4 : 10)); else game.love.hit(c.id); game.score.dmg += dmg; game.addHeat(c.alive ? 4 : 15); }
      if (!c.alive && att.isPlayer) { game.loot(c); game.score.ko++; feed(`你把 <b>${c.name}</b> 打趴了！`); game.audio.ko(); }
      if (!c.alive && c.isPlayer) playerDown(att);
      // bystanders who see their friend hit may join in
      game.witness(att, c);
      for (const b of game.brains) if (!b.role && b.ch !== c && b.ch !== att && b.ch.alive && b.ch.pos.distanceTo(c.pos) < 4 && Math.random() < 0.15 * (0.5 + b.temper)) b.provoke(att, 0.6);
    }
  }
  // props / glass in front
  const center = att.chest.addScaledVector(f, held ? 0.9 : 0.6);
  const strength = held ? 50 : 32;
  const hits = game.phys.blast(center, held ? 0.55 : 0.4, f, strength, (col) => col.userData?.char === att || (held && col.parent() === held.body));
  if (hits.length && !any) { if (att.isPlayer || att.pos.distanceTo(camera.position) < 12) game.audio.thud(); if (att.isPlayer) game.fx.shake = Math.max(game.fx.shake, 0.03); }
  if (held) { held.hp -= any || hits.length ? 1 : 0; if (held.breakable && held.hp <= 0) { const p = held; att.drop(); game.phys.breakProp(p, f); } }
  if (!any && !hits.length) game.audio.whoosh();
};

// what a knocked-out person drops: pocket money, less each time the same person is robbed
game.loot = (c) => { c.robbed = (c.robbed || 0) + 1; game.money.drop(c.pos, Math.max(5, (c === game.teacher ? 200 : 20 + Math.random() * 50) / c.robbed) | 0); };

// 王學長 does not look away: a warning first, then he steps in against whoever started it
game.witness = (att, victim) => {
  const b = game.brains.find((x) => x.role?.hero); if (!b || !b.ch.alive || b.cmd || att === b.ch || victim === b.ch || b.mode === 'fight' || b.ch.pos.distanceTo(victim.pos) > 11 || Math.abs(b.ch.pos.y - victim.pos.y) > 1.5) return;
  if (att.lastAttacker === victim && performance.now() - (att.hurtAt || 0) < 8000) return;                        // hitting back is not bullying
  const now = performance.now(); if (now - (b.warned || -1e9) > 25000) { b.warned = now; game.speech(b.ch, att.isPlayer ? '住手！有話好好說' : '喂！不要欺負同學'); return; } if (now - b.warned < 1200) return;
  game.speech(b.ch, '路見不平，我來奉陪！'); b.anger = 1; b.target = att; b.mode = 'fight'; b.cool = 14;
};
game.playerDown = (by) => playerDown(by);
let downFrom = null;
function playerDown(by) {
  if (downFrom) return; downFrom = by;
  game.score.downs++;
  const byTeacher = by && by.id === 'jiaoguan', byGang = !!by?.gang;
  $('big').textContent = byTeacher ? '被教官抓去學務處了' : '你被打趴了'; $('big').style.display = 'grid';
  game.shop.toggle(false);
  const lost = game.money.fine(byTeacher ? 150 : byGang ? Math.max(60, Math.min(300, Math.round(game.money.have * 0.35))) : 40); if (byGang) { game.club.won(by); $('big').textContent = lost ? `被 8+9 打趴，搶走 $${lost}` : '被 8+9 打趴了'; game.score.robbed = (game.score.robbed || 0) + lost; }
  if (byTeacher) {
    game.heat = 0; game.wasWanted = false; game.score.caught = (game.score.caught || 0) + 1;
    const S = game.score, n = S.caught;
    const why = (S.rammed || 0) > 0 ? '在校園內騎車撞人' : S.glass > 0 ? '毀損公物（打破窗戶）' : S.broken > 3 ? '毀損公物' : S.ko > 0 ? '在校內打架滋事' : '違反校規';
    const pen = n === 1 ? '警告一支' : n === 2 ? '小過一支' : n === 3 ? '大過一支' : '留校察看';
    S.record = [...(S.record || []), `${pen}：${why}`];
    $('big').innerHTML = `<div style="text-align:center;line-height:1.3">被教官抓去學務處了<div style="font-size:22px;color:#fff;font-weight:600;margin-top:14px;background:rgba(0,0,0,.55);padding:12px 20px;border-radius:12px">📄 霧峰農工學生獎懲通知<br><span style="color:#ffb05c">${why}</span>　記 <b style="color:#ff6b5b">${pen}</b>${lost ? `　罰款 <b style="color:#ff6b5b">$${lost}</b>` : ''}${n >= 4 ? '<br><span style="font-size:16px;opacity:.8">再犯就請家長來學校了</span>' : ''}</div></div>`;
  }
  else if (lost && !byGang) feed(`🏥 保健室醫藥費 $${lost}`);
  { const w = say('win', by.id); feed(`<b>${by.name}</b>：${w}`); game.audio.voice(by.id, w); }
  setTimeout(() => {
    $('big').style.display = 'none';
    const p = game.player; p.revive(1); downFrom = null;
    // wake up in 保健室, or in front of 教官's desk
    const s = byTeacher ? game.room.officer.clone().add(new THREE.Vector3(0, 0, 3.4)) : game.room.infirmary; teleport(s, byTeacher ? Math.PI : 0); if (byTeacher) { const t = game.teacher.brain; t.home = t.desk; t.roundT = 90; } else feed('🏥 你在保健室醒過來');
    game.story?.onWake?.(byTeacher);
    for (const b of game.brains) if (b.target === p) { b.mode = 'idle'; b.target = null; b.anger = 0; }
  }, byTeacher ? 5500 : 4000);
}

// thrown props hitting people
// put the player somewhere (feet position), looking along `face`
function teleport(at, face = 0) { const p = game.player, t = { x: at.x, y: at.y + 0.92, z: at.z }; p.body.setTranslation(t, true); p.body.setNextKinematicTranslation(t); p.vel.set(0, 0, 0); p.vy = 0; p.vis.set(0, 0, 0); p.facing = face; yaw = face + Math.PI; pitch = 0.2; p.sync(); camera.position.copy(p.pos).add(new THREE.Vector3(Math.sin(yaw) * 3, 2, Math.cos(yaw) * 3)); }
game.teleport = teleport; game.setYaw = (y) => { yaw = y; game.player.facing = y + Math.PI; };
game.takeItem = (pr) => { if (game.player.held === pr) game.player.held = null; pr.held = false; pr.stowed = false; game.phys.removeProp(pr); game.inv.sync(); };
function thrownHits() {
  for (const prop of game.phys.props.values()) {
    if (!prop.thrown) continue;
    const v = prop.body.linvel(); const sp = Math.hypot(v.x, v.y, v.z);
    if (sp < 3) { prop.thrown = 0; continue; }
    const t = prop.body.translation();
    for (const c of game.chars) {
      if (c === prop.thrower || !c.alive) continue;
      const p = c.pos; const dy = t.y - p.y;
      if (dy < 0 || dy > 1.9) continue;
      if (Math.hypot(t.x - p.x, t.z - p.z) > 0.5) continue;
      const dir = new THREE.Vector3(v.x, 0, v.z).normalize();
      const dmg = Math.min(35, prop.damage * (0.6 + sp / 14));
      if (c.takeHit(dmg, dir, prop.thrower, true)) {
        if (prop.thrower?.isPlayer) { if (!c.gang) game.love.hit(c.id); game.score.throwHits++; game.score.dmg += dmg; game.addHeat(c.alive ? 6 : 15); if (!c.alive) { game.loot(c); game.score.ko++; feed(`你用<b>${prop.name}</b>把 <b>${c.name}</b> 砸趴了！`); game.audio.ko(); } }
        if (!c.alive && c.isPlayer) playerDown(prop.thrower || c);
        prop.body.setLinvel({ x: v.x * -0.2, y: 1, z: v.z * -0.2 }, true);
        prop.thrown = 0;
        prop.hp -= 1; if (prop.breakable && prop.hp <= 0) game.phys.breakProp(prop, dir);
      }
      break;
    }
  }
}

// ---------------------------------------------------------------- input
const keys = new Set();
let mouseL = false, mouseR = false, yaw = Math.PI, pitch = 0.22, camDist = 3.2, locked = false;
// Default keys follow GTA V on PC (F vehicle, Tab wheel, right mouse aim, E context ...); all of them can be changed in the Esc menu.
const CAMS = [3.2, 5.2, 1.9]; let camIx = 0;
const down = (id) => keys.has(settings.keys[id]);
// what each action does when its key / mouse button goes down
const PRESS = {
  jump: (p, riding) => { if (!riding) p.jump(); }, roll: (p) => p.roll(moveDir()), use: (p, riding) => (riding ? game.audio.horn(p.ride.kind) : interact()), car: () => vehicle(),
  drop: (p) => { if (p.held && ['free', 'guard'].includes(p.state)) { const n = p.held.name; p.drop(); feed(`放下了${n}`); } },
  dance: (p) => p.dance(), sit: () => sitToggle(), talk: () => talk(), wheel: (p, riding) => { if (!riding) game.inv.openWheel(); },
  attack: () => { if (!game.inv.wheel) { mouseL = true; primary(); } }, aim: () => { mouseR = true; },
  cam: () => { camIx = (camIx + 1) % CAMS.length; camDist = CAMS[camIx]; }, map: () => game.minimap.toggle(), report: () => reportCard(), photo: () => takePhoto(),
};
// Esc -> Esc resumes at once. Browsers refuse to lock the mouse again for about a second after Esc, so the game runs without the lock
// meanwhile (looking around works with a free cursor too) and asks for it again on the next key press or click.
const playing = () => started && game.player && !game.menu.open && !game.rhythm?.open;
function press(code) {
  if (game.night?.busy) return;
  if (playing() && game.story?.key(code, actionsOf(code))) return;
  keys.add(code); if (!playing()) return;
  const p = game.player, riding = p.state === 'ride';
  for (const id of actionsOf(code)) {
    if (game.shop.open && ['fwd', 'back', 'use', 'attack'].includes(id)) { if (id === 'fwd') game.shop.move(-1); else if (id === 'back') game.shop.move(1); else game.shop.buy(); continue; }
    PRESS[id]?.(p, riding);
  }
}
function release(code) {
  keys.delete(code);
  for (const id of actionsOf(code)) { if (id === 'skip') game.story?.holdSkip(false); if (id === 'attack') mouseL = false; if (id === 'aim') mouseR = false; if (id === 'wheel' && game.inv?.wheel) { game.inv.closeWheel(); noteSwap(); } }
}
function letGo() { keys.clear(); mouseL = mouseR = false; if (game.inv) game.inv.wheel = null; }
addEventListener('keydown', (e) => {
  if (started && (e.code === 'Tab' || e.code === 'Space' || e.altKey || /^Arrow/.test(e.code))) e.preventDefault();
  if (e.repeat) return;
  if (e.code !== 'Escape' && playing() && !locked) capture();
  if (e.code === 'Escape') { if (!started) return; if (game.shop.open) game.shop.toggle(false); else game.menu.show(); return; }      // while the mouse is captured the browser keeps Esc for itself: see pointerlockchange
  if (game.shop?.open && playing()) { const k = { ArrowUp: -1, ArrowDown: 1 }[e.code]; if (k) { game.shop.move(k); return; } if (e.code === 'Enter') { game.shop.buy(); return; } if (e.code === 'Backspace') { game.shop.toggle(false); return; } }
  const busy = game.story?.talking; press(e.code); if (busy) return;
  if (/^Digit[1-8]$/.test(e.code) && playing() && game.player.state !== 'ride') switchTo(+e.code[5] - 2);
});
addEventListener('keyup', (e) => release(e.code));
addEventListener('blur', () => { letGo(); if (started && !AUTO && !isTouch && !locked && !game.rhythm?.open) game.menu.show(); });
function noteSwap() { if (game.inv.items.length >= 2) game.score.swapped = true; }
function switchTo(i) { if (game.inv.select(i)) noteSwap(); }
// left mouse / touch 拳: swing at the shuttle, throw when aiming, otherwise hit
function primary() {
  const p = game.player;
  if (p.match) { p.match.playerSwing(mouseR || !!touch?.guard); return; }
  if (mouseR && p.held) { p.facing = yaw + Math.PI; p.throwHeld(); return; }
  p.attack();
}
addEventListener('mousedown', (e) => {
  if (!started || isTouch || game.menu.open) return;
  if (!locked) capture();
  if (e.button) e.preventDefault();
  press('Mouse' + e.button);
});
addEventListener('mouseup', (e) => release('Mouse' + e.button));
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => {
  if (!playing() || !e.deltaY) return;
  const d = Math.sign(e.deltaY);
  if (game.shop.open) { game.shop.move(d); return; }
  if (game.inv.wheel) game.inv.wheelStep(d);
  else if (game.player.state === 'ride') camDist = THREE.MathUtils.clamp(camDist + d * 0.3, 1.6, 7);
  else { game.inv.cycle(d); noteSwap(); }
});
addEventListener('mousemove', (e) => {
  if (!playing() || isTouch || AUTO || !locked && e.buttons === 0 && !document.hasFocus()) return;
  if (game.inv?.wheel) { game.inv.wheelMove(e.movementX, e.movementY); return; }
  lastLookT = performance.now(); const k = sens(); yaw -= e.movementX * 0.0025 * k; pitch = THREE.MathUtils.clamp(pitch + e.movementY * 0.0022 * k * (settings.invertY ? -1 : 1), -0.6, 1.1);
});
const sens = () => 0.25 * 16 ** (settings.sens / 100);                 // 50 -> 1x, 0 -> 0.25x, 100 -> 4x
// ask for the mouse; browsers refuse for about a second after Esc, then the "click to continue" layer stays up
let lockT = 0;                                                       // a lock the browser takes back at once is not somebody pressing Esc
const capture = () => { if (AUTO || isTouch) return; try { renderer.domElement.requestPointerLock()?.catch?.(() => {}); } catch { /* not allowed here */ } };
document.addEventListener('pointerlockchange', () => {
  const was = locked; locked = document.pointerLockElement === renderer.domElement; if (locked) lockT = performance.now();
  if (was && !locked && performance.now() - lockT > 300 && started && !AUTO && !game.rhythm?.open) { letGo(); game.shop.toggle(false); game.menu.show(); }
});

// F: get on the nearest bike / scooter (walks up to it first), or get off
let goMount = null;
function nearestVehicle(r) {
  let best = null, bd = r; const p = game.player.pos;
  for (const v of game.phys.props.values()) {
    if ((v.kind !== 'bike' && v.kind !== 'scooter') || v.broken || v.held || v.sitter) continue;
    const t = v.body.translation(), d = Math.hypot(t.x - p.x, t.z - p.z) + Math.abs(t.y - p.y); if (d < bd) { bd = d; best = v; }
  }
  return best;
}
function vehicle() {
  const p = game.player;
  if (p.state === 'ride') { p.dismount(); return; }
  if (goMount) { goMount = null; return; }
  if (p.state === 'sit') { p.standUp(); return; }
  if (p.state !== 'free' || p.match) return;
  const v = nearestVehicle(4.5);
  if (!v) { feed('附近沒有車可以騎（小地圖：校門、車棚、晴峰樓旁有車）'); return; }
  game.inv.stow(); goMount = { v, t: 4 };
}
// steps the walk-up; returns a move vector while it is active
function mountStep(dt, move) {
  const p = game.player, v = goMount.v;
  if (move.lengthSq() > 0.01 || (goMount.t -= dt) < 0 || v.broken || v.sitter || v.held || p.state !== 'free') { goMount = null; return null; }
  const t = v.body.translation(), d = new THREE.Vector3(t.x - p.pos.x, 0, t.z - p.pos.z);
  if (d.length() < 1.15) {
    goMount = null;
    if (p.mount(v)) { feed(v.kind === 'scooter' ? `🛵 騎上機車！${K('fwd', '搖桿上')} 油門、${K('back', '搖桿下')} 煞車、${K('jump', '跳')} 手煞車、${K('car', '車')} 下車` : `🚲 騎上腳踏車！${K('fwd', '搖桿上')} 踩、${K('back', '搖桿下')} 煞車、${K('car', '車')} 下車`); game.score.rode = true; }
    return null;
  }
  return d.normalize();
}
function sitToggle() {
  const p = game.player;
  if (p.state === 'sit') p.standUp();
  else if (p.state === 'free' && !p.match) {
    const ch = game.room.seats.map((st) => st.chair).filter((c) => !c.broken && !c.held && !c.sitter)
      .sort((a, b) => a.group.position.distanceTo(p.pos) - b.group.position.distanceTo(p.pos))[0];
    if (ch && ch.group.position.distanceTo(p.pos) < 1.3) {
      if (!game.furniture.upright(ch)) { feed(`椅子倒了，先扶起來（${K('use', '撿')}）`); return; }
      game.inv.stow(); p.sitOn(ch); const o = game.furniture.owner.get(ch.place?.seat);
      if (o && o !== p && o.alive) feed(`這是<b>${o.name}</b>的位子`);
    }
  }
}
// badminton: anyone waiting at a court (志明, and at times 賴品橫 or 許武熊)
const hosts = () => game.brains.filter((b) => b.host && b.gym && (!b.match || b.match.ambient) && b.ch.alive && b.mode !== 'fight' && (b.match || b.ch.pos.distanceTo(b.gym) < 2.5));
const courtOf = (b) => game.room.courts.reduce((a, c) => (Math.hypot(c.cx - b.gym.x, c.cz - b.gym.z) < Math.hypot(a.cx - b.gym.x, a.cz - b.gym.z) ? c : a));
function matchHost() {
  const p = game.player; if (game.match) return null; const q = p.pos; let best = null, bd = 1e9;
  for (const b of hosts()) { const c = courtOf(b), d = b.ch.pos.distanceTo(q), on = Math.abs(q.x - c.cx) < COURT.L / 2 + 1 && Math.abs(q.z - c.cz) < COURT.W / 2 + 0.8; if ((d < 2.6 || on) && d < bd) { bd = d; best = b; } }
  return best;
}
function startMatch(b) {
  const p = game.player, inv = game.inv, c = courtOf(b), east = b.gym.x > c.cx;
  if (b.mode === 'fight') { game.speech(b.ch, '先打完架再說！'); return; } if (b.match) b.match.end();
  const k = inv.find('racket');
  if (k >= 0) inv.select(k);
  else { if (!inv.pick(makeRacket(game.phys, p.chest, 1))) return; feed(`${b.ch.name}借你一支球拍`); }
  const t = { x: c.cx + (east ? -3.6 : 3.6), y: p.body.translation().y, z: c.cz };
  p.body.setTranslation(t, true); p.body.setNextKinematicTranslation(t); p.facing = east ? Math.PI / 2 : -Math.PI / 2; p.vel.set(0, 0, 0);
  yaw = p.facing + Math.PI; pitch = 0.36; goMount = null;
  const me = { ch: p, brain: null }, it = { ch: b.ch, brain: b };
  game.match = new Match(game, c, east ? [me, it] : [it, me]);
  game.speech(b.ch, b.skill ? '小心了，我不會放水' : '來啊！你先發球'); feed(`🏸 先得 ${WIN} 分獲勝　黃圈是落點，跑過去按${K('attack', '「拳」')}`);
}
game.startMatch = (b = game.gymHost) => startMatch(b);
let touch = null;
function axes() {
  if (touch && (touch.x || touch.y)) return [-touch.y, touch.x];
  if (game.shop.open) return [0, 0];
  return [down('fwd') - down('back'), down('right') - down('left')];
}
function moveDir() {
  if (AUTO && game.bot) return game.bot();               // tools/bot.js
  const [f, s] = axes();
  const fw = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const rt = new THREE.Vector3(-fw.z, 0, fw.x);
  const v = fw.multiplyScalar(f).add(rt.multiplyScalar(s));
  return v.lengthSq() > 1 ? v.normalize() : v;
}

// ---------------------------------------------------------------- drinks
const DRINKS = [['麥香紅茶', 0xc0392b], ['可樂', 0xd62828], ['運動飲料', 0x2a7fd4], ['蘋果西打', 0x2f9a4a], ['奶茶', 0xd9b48a], ['舒跑', 0xf0f0f0]];
function spawnDrink(at) {
  const [name, col] = DRINKS[Math.random() * DRINKS.length | 0];
  const g = new THREE.Group();
  g.add(box(0.035, 0.06, 0.035, new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.3 }), 0, 0, 0));
  g.position.copy(at);
  const pr = game.phys.addProp(g, { mass: 0.35, kind: 'drink', name, pickable: true, damage: 3, sleep: false });
  return pr;
}
function drink(ch) {
  const pr = ch.held; if (!pr || pr.kind !== 'drink' && pr.kind !== 'food') return false;
  ch.held = null; pr.held = false; game.phys.removeProp(pr);
  const food = pr.kind === 'food'; ch.hp = Math.min(ch.maxHp || 100, ch.hp + (pr.heal ?? 35)); if (pr.boost) ch.boost = pr.boost; ch.stamina = Math.max(ch.stamina ?? 0, 100);
  ch.play('Talk', 0.2);
  if (ch.pos.distanceTo(game.player.pos) < 12) game.audio[food ? 'eat' : 'can']();
  if (ch.isPlayer) { feed(food ? `😋 吃了<b>${pr.name}</b>` : pr.boost ? `⚡ 喝了<b>${pr.name}</b>，一分鐘內跑不累！` : `🥤 喝了<b>${pr.name}</b>，體力恢復！`); if (!food) game.toilet.drank(); if (!food) game.score.drinks = (game.score.drinks || 0) + 1; }
  else game.speech(ch, '咕嚕咕嚕');
  return true;
}
game.toilet = new Toilet(game); game.stats = new Stats(game); game.love = new Affection(game); game.lift = new Elevator(game); game.club = new Club(game); game.drink = drink; game.spawnDrink = spawnDrink;
function nearVending(pos) {
  for (const pr of game.phys.props.values()) if (pos.y < 1 && pos.y > -1 && pr.kind === 'vending' && !pr.broken && pr.vendFront && Math.hypot(pr.vendFront.x - pos.x, pr.vendFront.z - pos.z) < 1.3) return pr;
  return null;
}
// the breakfast shop by the side gate: morning only
const nearBreakfast = (pos) => Math.abs(pos.y) < 1 && Math.hypot(game.room.breakfast.x - pos.x, game.room.breakfast.z - pos.z) < 2.2, MENU = [{ id: 'eggroll', icon: '🥚', name: '起司蛋餅', price: 35, heal: 45 }, { id: 'noodle', icon: '🍝', name: '鐵板麵', price: 55, heal: 70 }, { id: 'milktea', icon: '🧋', name: '大冰奶', price: 25, heal: 20 }];
async function breakfast() {
  const S = game.story; if (S.talking || S.active && !S.roam) return; if (game.schedule.minutes > 660) { feed('🍳 早餐店十一點就收攤了，明天早上再來'); return; }
  try {
    const k = await S.choose('早餐店老闆', '早安！今天吃什麼？', [...MENU.map((m) => `${m.name}　$${m.price}`), '看看就好']), m = MENU[k]; if (!m) return;
    if (game.money.have < m.price) { game.audio.deny(); feed('錢不夠'); return; } if (!give(m)) { feed('手上拿不下了'); return; } game.money.pay(m.price); game.score.breakfast = (game.score.breakfast || 0) + 1; feed(`${m.icon} 買了<b>${m.name}</b>，自己吃或帶去送同學`);
  } catch { /* cancelled */ } finally { S.shot = null; }
}
const CAN = 20;                             // price of a drink from the machine
const nearShop = (pos) => game.room.shop && Math.abs(game.room.shop.y - pos.y) < 1 && Math.hypot(game.room.shop.x - pos.x, game.room.shop.z - pos.z) < 1.7;
// hand over something bought at the 合作社; false if it could not be taken
const FOOD = { eggroll: [0.2, 0.05, 0.1, 0xf0cf6a], noodle: [0.2, 0.06, 0.2, 0x8a5a34], milktea: [0.08, 0.17, 0.08, 0xc99a6a], bread: [0.16, 0.07, 0.1, 0xb5713a], chicken: [0.2, 0.05, 0.15, 0xd09a4a], bento: [0.24, 0.07, 0.17, 0xe8dcc0], energy: [0.06, 0.13, 0.06, 0x2a5fd0] };
function give(it) {
  const p = game.player, at = p.chest.addScaledVector(p.forward, 0.4); let pr;
  if (p.state !== 'free') return false;
  if (it.id === 'broom') pr = makeBroom(game.phys, at); else if (it.id === 'ball') pr = makeBall(game.phys, at); else if (it.id === 'racket') pr = makeRacket(game.phys, at, 1);
  else {
    const [w, h, d, col] = FOOD[it.id], g = new THREE.Group(); g.add(box(w, h, d, new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 }), 0, 0, 0)); g.position.copy(at);
    pr = game.phys.addProp(g, { mass: 0.3, kind: it.boost || it.id === 'milktea' ? 'drink' : 'food', name: it.name, pickable: true, damage: 2, sleep: false }); pr.item = it.id; pr.heal = it.heal || 10; pr.boost = it.boost;
  }
  pr.icon = it.icon;
  if (!game.inv.pick(pr)) { game.phys.removeProp(pr); return false; }
  p.setState('free'); game.score.bought = (game.score.bought || 0) + 1; return true;          // no picking-up pause at the counter
}
// phone pouch: take your phone out; scrolling it in class may get it confiscated by 陳老師
const nearPhoneBag = (pos) => game.room.phoneBag && Math.hypot(game.room.phoneBag.x - pos.x, game.room.phoneBag.z - pos.z) < 1.2;
function usePhone() {
  const p = game.player, sc = game.schedule;
  if (sc?.inClass && p.state === 'sit') {
    const hr = game.lecturer, caught = hr?.alive && hr.pos.distanceTo(p.pos) < 9 && Math.random() < 0.35;
    if (caught) {
      game.hasPhone = false; game.speech(hr, '手機拿來！沒收！'); feed('📵 手機被老師沒收了（放回手機袋）'); game.addHeat(12);
      game.score.phoneCaught = (game.score.phoneCaught || 0) + 1;
    } else {
      game.score.phoneSneak = (game.score.phoneSneak || 0) + 1;
      feed(['📱 偷滑了一下 IG', '📱 偷看了一下群組', '📱 偷看了一下球賽比分', '📱 偷傳了一張梗圖給隔壁'][Math.random() * 4 | 0]);
    }
  } else feed(['📱 滑手機中…', '📱 群組又在吵', '📱 有人標記你'][Math.random() * 3 | 0]);
}
function interact() {
  const p = game.player, inv = game.inv;
  if (p.match) { p.match.end('🏸 你結束了比賽'); return; }
  if (game.story?.use()) return;
  if (nearPhoneBag(p.pos) && p.state === 'free') {
    game.hasPhone = !game.hasPhone;
    feed(game.hasPhone ? '📱 從手機袋拿出手機（坐下後按 ' + K('use', '撿') + ' 偷滑）' : '📱 把手機放回手機袋');
    if (game.hasPhone && game.schedule?.inClass) { game.addHeat(5); feed('上課時間拿手機…老師在看喔'); }
    return;
  }
  if (p.state === 'sit' && game.hasNovel) { p.poser.set(p.poser.want ? null : 'read'); return; }
  if (game.hasPhone && p.state === 'sit') { p.poser.set('phone'); usePhone(); return; }
  if (p.state !== 'free') return;
  if (game.toilet.use() || game.night.use() || game.lift.use()) return;
  if (nearShop(p.pos)) { game.shop.toggle(true); return; }
  if (nearBreakfast(p.pos)) { breakfast(); return; }
  if (p.held?.kind === 'drink' || p.held?.kind === 'food') { drink(p); return; }
  const vm = nearVending(p.pos);
  if (vm) {
    if (game.money.have < CAN) { game.audio.deny(); feed(`錢不夠，飲料一罐 $${CAN}`); return; }
    const t = vm.body.translation(), pr = spawnDrink(new THREE.Vector3(t.x, 0.35, t.z + 0.55));
    if (!inv.pick(pr)) { game.phys.removeProp(pr); return; }
    game.money.pay(CAN); feed(`🥤 買了一罐<b>${pr.name}</b>（再按 ${K('use', '撿')} 喝掉，也可以丟人）`);
    game.audio.thud?.(); return;
  }
  const fallen = toFix(p); if (fallen) { p.setState('pick'); p.play('PickUp', 0.1, 1.6); game.furniture.put(fallen); game.score.fixed = (game.score.fixed || 0) + 1; const o = game.furniture.owner.get(fallen.place.seat); if (o && o !== p && o.alive && o.pos.distanceTo(p.pos) < 8) game.speech(o, '謝啦！'); return; }
  const prop = game.nearestPickable(p.pos.addScaledVector(p.forward, 0.4), 1.1);
  const host = matchHost(); if (host && prop?.kind !== 'racket') { startMatch(host); return; }
  if (prop && inv.pick(prop)) {
    if (prop.kind === 'chair') game.score.chair = 1;
    noteSwap(); feed(`撿起<b>${prop.name}</b>（${isTouch ? '拳＝揮、丟＝丟出去、換＝切換' : `${keyName('attack')}揮、${keyName('aim')}瞄準＋${keyName('attack')}丟、滾輪切換`}）`);
  }
}
// a classroom desk / chair lying on its side within reach and close to its own place
function toFix(p) {
  if (p.held || p.state !== 'free') return null; const F = game.furniture, q = p.pos.addScaledVector(p.forward, 0.4); let best = null, bd = 1.1;
  for (const s of game.room.seats) for (const k of ['desk', 'chair']) { const x = s[k]; if (x.broken || x.held || x.sitter || x.placing || F.upright(x)) continue; const t = x.body.translation(), h = F.home(x), d = Math.hypot(t.x - q.x, t.z - q.z); if (d < bd && Math.hypot(t.x - h.x, t.z - h.z) < 2) { bd = d; best = x; } }
  return best;
}
function talk() {
  const p = game.player;
  const near = game.chars.filter((c) => c !== p && c.alive).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
  if (!near || near.pos.distanceTo(p.pos) > 2.2) return;
  const b = game.brains.find((x) => x.ch === near);
  if (game.story?.talk(near)) return;
  if (b.mode !== 'fight' && p.state === 'free' && game.love.item(p.held) && game.love.has(near.id) && !game.story.active) { game.love.gift(near); return; }
  if (b.mode === 'fight') { game.speech(near, '現在才想講和？'); if (Math.random() < .35) { b.mode = 'idle'; b.target = null; b.anger = 0; game.speech(near, '…好啦算了'); } return; }
  game.score.talks++; p.poser.set(null);
  if (game.love.has(near.id) && game.story && (!game.schedule.inClass || !CAST[near.id])) { game.story.chat(near); return; }
  game.speech(near, say('talk', near.id)); if (!b.role) { b.talking = p; b.goal = null; b.t = 5; }
  p.play('Talk', 0.3);
}

// ---------------------------------------------------------------- camera
let rideZoom = 0, lastLookT = 0, aimK = 0, shadowR = 12;
const _lp = new THREE.Vector3();
const inGym = (q) => q.y > -1 &&  q.x > GYM[0] && q.x < GYM[1] && q.z > GYM[2] && q.z < GYM[3];
const inHall = (q) => inQF(q) || inXY(q);      // anywhere inside 向陽樓
const aiming = () => mouseR && !!game.player.held && !game.player.match && game.player.state !== 'ride';
// dialogue: over the player's shoulder towards whoever speaks
const _cp = new THREE.Vector3(), _cl = new THREE.Vector3(); let shotK = 0, shotWho = null; const BASE_FOV = camera.fov, talkLight = new THREE.PointLight(0xfff1e0, 0, 5, 1.2); scene.add(talkLight);
function headOf(c) { c.head.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(c.head.matrixWorld); }
function talkShot(dt) {
  const S = game.story?.talking && game.story.shot; const F = S ? 38 : BASE_FOV; if (Math.abs(camera.fov - F) > 0.1) { camera.fov = S ? F : camera.fov + (F - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix(); } talkLight.intensity = S ? 2.2 : 0; if (!S) { shotK = 0; return false; }
  const a = S.a.pos, b = S.b.pos, d = b.clone().sub(a).setY(0); if (d.lengthSq() < 0.01) d.set(Math.sin(S.a.facing), 0, Math.cos(S.a.facing)); d.normalize();
  const right = new THREE.Vector3(-d.z, 0, d.x), onMe = S.who === S.a, t = headOf(onMe ? S.a : S.b);
  const L0 = a.distanceTo(b), from = onMe ? t.clone().addScaledVector(d, Math.max(1.3, Math.min(1.5, L0 + 0.3))).addScaledVector(right, 0.5) : t.clone().addScaledVector(d, -(L0 < 1.9 ? 1.45 : 1.5)).addScaledVector(right, L0 < 1.7 ? 0.62 : 0.42); from.y = t.y + 0.04;
  const look = t.clone(), dir = from.clone().sub(t), L = dir.length(); look.y -= 0.17; dir.normalize(); const hit = game.rayStatic(t, dir, L + 0.15); if (hit) from.copy(t).addScaledVector(dir, Math.max(0.45, hit.timeOfImpact - 0.15));
  if (!shotK) { _cp.copy(camera.position); _cl.copy(look); } else if (S.who !== shotWho || _cp.distanceTo(from) > 2.5) { _cp.copy(from); _cl.copy(look); }
  shotK = 1; shotWho = S.who; _cp.lerp(from, Math.min(1, dt * 6)); _cl.lerp(look, Math.min(1, dt * 8)); camera.position.copy(_cp); camera.lookAt(_cl); talkLight.position.copy(_cp).addScaledVector(right, -0.5); talkLight.position.y += 0.35; return true;
}
game.stepCam = (dt) => updateCamera(dt);               // for tests
const camBall = new RAPIER.Ball(0.2); let camAt = null, camD = 3.2;
// how far the camera can go from a point: stopped by walls, scenery and heavy things, not by posts and tree trunks (they would make it jump in and out)
function camCast(from, dir, dist) {
  const hit = game.phys.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, camBall, 0, dist, false, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC, G_CAM, undefined, undefined, (col) => {
    const b = col.parent(); if (b) return b.isDynamic() && b.mass() > 20; const h = col.halfExtents?.(); return h ? h.x > 0.2 || h.z > 0.2 : !(col.radius?.() < 0.35);
  });
  return hit ? Math.max(0, hit.time_of_impact ?? hit.timeOfImpact ?? hit.toi) : dist;
}
function updateCamera(dt) {
  const p = game.player;
  // shadow frustum follows the player so the campus outside gets shadows too
  const pp = p.pos, wide = !inOurRoom(pp), R = wide ? 32 : 12;      // tight and crisp in the classroom, wide outside
  if (R !== shadowR) { shadowR = R; Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, far: wide ? 130 : 50 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = wide ? 0.07 : 0.03; }
  sun.target.position.set(Math.round(pp.x), wide ? Math.max(0, Math.round(pp.y / 3.6) * 3.6) : ROOM.Y, Math.round(pp.z)); sun.position.copy(sun.target.position).addScaledVector(sunOff, wide ? 2.6 : 1);
  // the two room lamps follow the player into the gym
  const qf = inQF(pp);
  if (qf) {                                                  // 晴峰樓: one lamp in the room, one in the corridor, on the player's floor
    const y = Math.round(pp.y / 3.6) * 3.6 + 2.9, x = THREE.MathUtils.clamp(pp.x, 18, 46); roomLight.position.lerp(_lp.set(x, y, -60), Math.min(1, dt * 3)); roomLight2.position.lerp(_lp.set(pp.x, y, -52.5), Math.min(1, dt * 3));
    if (updateCamera.gym !== 'qf') { updateCamera.gym = 'qf'; roomLight.position.set(x, y, -60); roomLight2.position.set(pp.x, y, -52.5); roomLight.intensity = 34; roomLight2.intensity = 14; roomLight.distance = 22; roomLight2.distance = 16; }
  }
  const xy = !qf && inXY(pp) && !inOurRoom(pp);
  if (xy) {                                                  // other rooms, toilets and the corridor of 向陽樓
    const y = Math.round(pp.y / 3.6) * 3.6 + 2.8, first = updateCamera.gym !== 'xy'; roomLight.position.lerp(_lp.set(Math.min(pp.x, 2), y, pp.z), first ? 1 : Math.min(1, dt * 5)); roomLight2.position.lerp(_lp.set(5.9, y, pp.z), first ? 1 : Math.min(1, dt * 5));
    if (first) { updateCamera.gym = 'xy'; roomLight.intensity = 9; roomLight2.intensity = 3; roomLight.distance = 12; roomLight2.distance = 9; }
  }
  const gym = inGym(pp);
  if (!qf && !xy && gym !== updateCamera.gym) {
    updateCamera.gym = gym;
    roomLight.position.set(...(gym ? [48, 8.5, 27.4] : [0, ROOM.Y + ROOM.H - 0.4, 0])); roomLight2.position.set(...(gym ? [64, 8.5, 27.4] : [0, ROOM.Y + ROOM.H - 0.4, -3.5]));
    for (const [l, i] of [[roomLight, 6], [roomLight2, 4]]) { l.intensity = gym ? 90 : i; l.distance = gym ? 45 : 12; }
  }
  if (talkShot(dt)) return;
  const focus = p.pos.add(new THREE.Vector3(0, 1.55, 0)), vy = down('look') ? yaw + Math.PI : yaw;      // look behind
  aimK += ((aiming() ? 1 : 0) - aimK) * Math.min(1, dt * 10);
  const back = new THREE.Vector3(Math.sin(vy) * Math.cos(pitch), Math.sin(pitch), Math.cos(vy) * Math.cos(pitch));
  const right = new THREE.Vector3(Math.cos(vy), 0, -Math.sin(vy));
  // riding: pull back with speed and swing round behind the vehicle unless the player is steering the camera
  const riding = p.state === 'ride';
  rideZoom += ((riding ? 1.4 + p.rideSpeed * 0.12 : 0) - rideZoom) * Math.min(1, dt * 2);
  if (riding && p.rideSpeed > 2 && performance.now() - lastLookT > 1200) {
    let d = (p.facing + Math.PI) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    yaw += d * Math.min(1, dt * 1.6);
  }
  let dist = camDist + rideZoom + (p.match ? 1.6 : 0); dist += (Math.min(dist, 1.7) - dist) * aimK;
  // The camera keeps its own smoothed anchor and looks along (yaw, pitch) only: walking, stairs and bumps never turn the picture.
  // Every move is a ball cast, starting at the head (which is never inside a wall), so the view cannot end up behind a wall or cut into its surface.
  if (!camAt || camAt.distanceToSquared(focus) > 4) { camAt = focus.clone(); camD = dist; }
  const kx = 1 - Math.exp(-dt * 16), ky = 1 - Math.exp(-dt * 9); camAt.x += (focus.x - camAt.x) * kx; camAt.z += (focus.z - camAt.z) * kx; camAt.y += (focus.y - camAt.y) * ky;
  const at = camAt.clone().addScaledVector(right, 0.35 + aimK * 0.3).sub(focus), L = at.length(); if (L > 0.001) { at.divideScalar(L); at.multiplyScalar(camCast(focus, at, L)); } at.add(focus);
  const free = camCast(at, back, dist); camD = free < camD ? free : camD + (free - camD) * (1 - Math.exp(-dt * 5));        // in at once, out again gently
  camera.position.copy(at).addScaledVector(back, camD); camera.lookAt(camera.position.x - back.x, camera.position.y - back.y, camera.position.z - back.z);
  if (camD < 0.75) p.model.visible = false;                                                                            // backed into a corner: do not look through the player's head
  if (settings.shake && game.fx.shake > 0.002) camera.position.add(new THREE.Vector3((Math.random() - .5), (Math.random() - .5), (Math.random() - .5)).multiplyScalar(game.fx.shake));
}

// ---------------------------------------------------------------- HUD
const v3 = new THREE.Vector3();
const tagRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
const aiRay = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
// basketball: throwing a ball while facing a hoop within range lobs it at the ring (a little scatter, worse from far)
game.aimShot = (ch) => {
  const hoops = game.room.hoops; if (!hoops) return null;
  const c = ch.chest, f = ch.forward;
  for (const h of hoops) {
    const d = h.clone().sub(c); const dh = Math.hypot(d.x, d.z);
    if (dh > 9 || dh < 0.8 || (d.x * f.x + d.z * f.z) / dh < 0.6) continue;
    const err = 0.012 + dh * 0.011;
    const tgt = h.clone().add(new THREE.Vector3((Math.random() - .5) * 2, 0, (Math.random() - .5) * 2).multiplyScalar(err * dh));
    const T = 0.55 + dh * 0.075, from = c.clone().addScaledVector(f, 0.55); from.y -= 0.1;
    const v = tgt.sub(from);
    game.shotT = gameT; game.shooter = ch;
    return { x: v.x / T, y: (v.y + 0.5 * 9.81 * T * T) / T, z: v.z / T };
  }
  return null;
};
// score when a ball drops through a ring
const ballPrevY = new Map();
function checkHoops() {
  const hoops = game.room.hoops; if (!hoops) return;
  for (const pr of game.phys.props.values()) {
    if (pr.kind !== 'ball' || pr.held) continue;
    const t = pr.body.translation(), py = ballPrevY.get(pr); ballPrevY.set(pr, t.y);
    if (py === undefined) continue;
    for (const h of hoops) {
      if (py > h.y && t.y <= h.y && Math.hypot(t.x - h.x, t.z - h.z) < 0.22) {
        const v = pr.body.linvel(); pr.body.setLinvel({ x: v.x * 0.2, y: Math.min(v.y, -1), z: v.z * 0.2 }, true);
        const who = pr.thrower;
        if (who?.isPlayer) { game.score.baskets = (game.score.baskets || 0) + 1; feed(`🏀 <b>進球！</b>（${game.score.baskets} 球）`); game.money.add(20); }
        else if (who && who.pos.distanceTo(game.player.pos) < 15) feed(`🏀 ${who.name} 投進了！`);
        if (h.distanceTo(game.player.pos) < 20) { game.audio.done?.(); game.fx.burst(h.clone(), 0xff9a3d, 10, 2, 0.03, 0.5); }
      }
    }
  }
}
// ---------------------------------------------------------------- report card (J / tap the score panel)
function reportCard(show = null) {
  if (game.menu.open) return;
  let el = $('report');
  if (!el) {
    el = document.createElement('div'); el.id = 'report'; el.className = 'panel';
    el.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);min-width:300px;max-width:90vw;padding:18px 26px;font-size:15px;line-height:1.75;display:none;z-index:4;pointer-events:auto';
    el.onclick = () => { el.style.display = 'none'; };
    $('hud').appendChild(el);
  }
  const on = show ?? el.style.display === 'none';
  if (!on) { el.style.display = 'none'; return; }
  el.innerHTML = reportHtml() + '<div style="font-size:12px;opacity:.6;margin-top:4px">點一下關閉</div>'; el.style.display = 'block';
}
// what has been counted since this morning
let dawnScore = {};
const today = () => { const o = {}; for (const [k, v] of Object.entries(game.score)) o[k] = typeof v === 'number' ? v - (dawnScore[k] || 0) : Array.isArray(v) ? v.slice((dawnScore[k] || 0)) : v; return o; };
const markDawn = () => { dawnScore = {}; for (const [k, v] of Object.entries(game.score)) dawnScore[k] = typeof v === 'number' ? v : Array.isArray(v) ? v.length : 0; };
function reportHtml() {
  const S = today(), sc = game.schedule;
  const rows = [
    ['打趴', S.ko], ['砸壞東西', S.broken], ['打破窗戶', S.glass], ['丟中人', S.throwHits], ['騎車撞人', S.rammed || 0],
    ['投進籃球', S.baskets || 0], ['羽球勝場', `${S.badmintonWins || 0}/${S.badminton || 0}`], ['上完的課', S.classes || 0], ['跟同學聊天', S.talks], ['偷滑手機', S.phoneSneak || 0], ['被打趴', S.downs], ['被教官抓', S.caught || 0],
    ['被搶走的錢', `$${(S.robbed || 0).toLocaleString()}`], ['賺到的錢', `$${(S.earned || 0).toLocaleString()}`], ['花掉的錢', `$${(S.spent || 0).toLocaleString()}`],
  ];
  const bad = S.ko * 3 + S.broken + S.glass * 2 + (S.rammed || 0) * 2 + (S.teacher || 0) * 10;
  const good = (S.classes || 0) * 4 + (S.baskets || 0) + S.talks;
  const title = (S.teacher || 0) ? '打倒教官的男人' : bad > 40 ? '霧峰農工傳說' : bad > 18 ? '學務處常客' : bad > 6 ? '有點皮' : good > 6 ? '模範生' : '普通高中生';
  const conduct = Math.max(0, 85 - bad * 2 + good - (S.caught || 0) * 8) | 0;
  return `<div style="font-size:20px;font-weight:700;margin-bottom:6px">📋 今日成績單 <span style="font-size:13px;opacity:.7">第 ${sc.day} 天 星期${sc.week}</span></div>`
    + `<div style="display:grid;grid-template-columns:auto auto;gap:0 24px">${rows.filter(([k, v]) => v && v !== '0/0' && v !== '$0' || k === '上完的課').map(([k, v]) => `<span style="opacity:.8">${k}</span><b style="text-align:right">${v}</b>`).join('')}</div>`
    + `<div style="margin-top:8px">操行成績 <b style="color:${conduct < 60 ? '#ff7a6a' : '#7dff9a'}">${conduct}</b>　稱號 <b style="color:#ffb05c">${title}</b></div>`
    + (sc.marks.length ? `<div style="margin-top:6px">考試　${sc.marks.map(([n, m]) => `${n} <b style="color:${m < 60 ? '#ff7a6a' : '#7dff9a'}">${m}</b>`).join('　')}</div>` : '')
    + `<div style="margin-top:6px;font-size:13px">${game.stats.today().map(([s, v, d]) => `${s.icon}${s.name} ${v}${d > 0 ? `<b style="color:#7dff9a"> +${d}</b>` : ''}`).join('　')}</div>`
    + (S.record?.length ? `<div style="margin-top:6px;font-size:13px;color:#ffb0a0">獎懲紀錄：${S.record.slice(-3).join('、')}</div>` : '')
    + `<div style="font-size:12px;opacity:.6;margin-top:4px">任務 ${missionDone.size}/${MISSIONS.length}</div>`;
}
game.reportCard = reportCard;

// photo key: render one clean frame, composite a small caption, save as PNG
function takePhoto() {
  renderer.render(scene, camera);
  const src = renderer.domElement, c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const x = c.getContext('2d'); x.drawImage(src, 0, 0);
  const f = Math.round(c.height / 28);
  x.font = `700 ${f}px "Noto Sans TC","Microsoft JhengHei",sans-serif`; x.textAlign = 'right';
  x.fillStyle = 'rgba(0,0,0,.45)'; x.fillText('霧峰農工模擬器', c.width - f * 0.8 + 2, c.height - f * 0.8 + 2);
  x.fillStyle = '#fff'; x.fillText('霧峰農工模擬器', c.width - f * 0.8, c.height - f * 0.8);
  c.toBlob((b) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = `wufeng-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  const fl = document.createElement('div'); fl.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:.7;pointer-events:none;transition:opacity .4s;z-index:9';
  document.body.appendChild(fl); requestAnimationFrame(() => { fl.style.opacity = '0'; }); setTimeout(() => fl.remove(), 500);
  game.audio.shutter?.();
  feed('📸 已存下截圖');
}
game.takePhoto = takePhoto;
// floating damage numbers
const pops = [];
game.popDamage = (ch, dmg, blocked) => {
  if (dmg < 0.5 || ch.pos.distanceTo(camera.position) > 25) return;
  const el = document.createElement('div');
  const big = dmg >= 20;
  el.textContent = blocked ? `擋 ${Math.round(dmg)}` : Math.round(dmg);
  el.style.cssText = `position:absolute;pointer-events:none;font-weight:800;font-size:${big ? 26 : 19}px;color:${blocked ? '#bcd' : big ? '#ff4d3a' : '#ffd25c'};text-shadow:0 2px 4px #000,0 0 2px #000;transform:translate(-50%,-50%);white-space:nowrap`;
  $('hud').appendChild(el);
  pops.push({ el, p: ch.pos.add(new THREE.Vector3((Math.random() - .5) * 0.4, 1.9, 0)), t: 0 });
};
function updatePops(dt) {
  const v = new THREE.Vector3();
  for (let i = pops.length - 1; i >= 0; i--) {
    const o = pops[i]; o.t += dt; o.p.y += dt * 0.8;
    if (o.t > 0.9) { o.el.remove(); pops.splice(i, 1); continue; }
    v.copy(o.p).project(camera);
    if (v.z > 1) { o.el.style.display = 'none'; continue; }
    o.el.style.display = '';
    o.el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`; o.el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
    o.el.style.opacity = String(Math.min(1, (0.9 - o.t) * 3));
  }
}
game.onCrash = (ch, sp) => {
  if (ch !== game.player) return;
  game.fx.shake = Math.max(game.fx.shake, Math.min(0.5, sp * 0.04)); game.audio.thud();
  if (sp > 8.5) { ch.knockDown(ch.forward.multiplyScalar(-1)); feed('💥 撞牆了！'); }
};
game.rayStatic = (o, d, L) => { aiRay.origin = o; aiRay.dir = d; return game.phys.world.castRay(aiRay, L, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC, G_RAY); };
function behindWall(c) {
  const head = c.pos.add(new THREE.Vector3(0, 1.7, 0)), o = camera.position;
  const d = head.clone().sub(o), L = d.length(); d.normalize();
  tagRay.origin = o; tagRay.dir = d;
  return !!game.phys.world.castRay(tagRay, L - 0.3, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC | RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC, G_RAY);
}
function updateHud(dt = 0.016) {
  const p = game.player;
  updatePops(dt);
  game.minimap?.draw(yaw);
  $('hp').firstElementChild.style.width = `${p.hp / p.maxHp * 100}%`;
  $('st').firstElementChild.style.width = `${p.stamina}%`;
  $('hp').classList.toggle('lowhp', p.hp / p.maxHp < 0.25); $('st').classList.toggle('boost', p.boost > 0);
  game.inv.draw();
  { const m = game.match, el = $('match'); el.style.display = m && !m.over ? 'block' : 'none'; if (m) { const i = m.sides[0].ch === p ? 0 : 1; el.innerHTML = `🏸 ${p.name} <b>${m.score[i]} : ${m.score[1 - i]}</b> ${m.sides[1 - i].ch.name}　<small>先得 ${WIN} 分</small>`; } }
  game.story?.draw(camera);
  // prompt
  let prompt = '';
  const k = (id, t) => `<b>${K(id, t)}</b>`, aimHit = (t) => (isTouch ? `<b>${t}</b>` : `${k('aim')}＋${k('attack')}`);
  const veh = p.state === 'free' && !p.match ? nearestVehicle(3) : null;
  if (p.match) {
    const m = p.match;
    prompt = m.state === 'serve' && m.sides[m.server].ch === p ? `${k('attack', '拳')} 發球（${isTouch ? '搖桿' : `${k('left')}${k('right')} `}選左右）　${k('use', '撿')} 結束比賽` : `${k('attack', '拳')} 擊球　${k('fwd', '搖桿上')} 吊小球　${k('back', '搖桿下')} 高遠球　${aimHit('防＋拳')} 殺球`;
  } else if (p.state === 'ride') prompt = `${k('car', '車')} 下車　${k('use', '撿')} 喇叭　時速 ${Math.round(Math.abs(p.rideSpeed) * 3.6)} km`;
  else if (p.state === 'free' && nearShop(p.pos)) prompt = `${k('use', '撿')} 逛合作社`;
  else if (['drink', 'food'].includes(p.held?.kind) && p.state === 'free') prompt = `${k('use', '撿')} ${p.held.kind === 'food' ? '吃' : '喝'}掉${p.held.name}`;
  else if (p.state === 'free' && nearPhoneBag(p.pos)) prompt = `${k('use', '撿')} ${game.hasPhone ? '把手機放回手機袋' : '拿手機'}`;
  else if (p.state === 'sit') prompt = (game.hasPhone ? `${k('use', '撿')} 偷滑手機${game.schedule?.inClass ? '（小心老師）' : ''}　` : '') + `${k('sit', '坐')} 站起來`;
  else if (p.state === 'free' && nearBreakfast(p.pos)) prompt = `${k('use', '撿')} 買早餐`;
  else if (p.state === 'free' && nearVending(p.pos)) prompt = `${k('use', '撿')} 買飲料 $${CAN}（補血）`;
  else {
    const pr = p.state === 'free' ? game.nearestPickable(p.pos.addScaledVector(p.forward, 0.4), 1.1) : null, host = p.state === 'free' && matchHost();
    if (p.held?.kind === 'ball' && game.room.hoops?.some((h) => Math.hypot(h.x - p.pos.x, h.z - p.pos.z) < 9)) prompt = `${aimHit('丟')} 投籃`;
    else if (host && pr?.kind !== 'racket') prompt = `${k('use', '撿')} 跟${host.ch.name}打羽球`;
    else if (pr) prompt = `${k('use', '撿')} 撿起${pr.name}`;
    if (veh) prompt += `${prompt ? '　' : ''}${k('car', '車')} 騎${veh.name}`;
  }
  { const sp = game.story?.prompt(), tf = !sp && toFix(p); if (sp) prompt = sp; else if (tf) prompt = `${k('use', '撿')} 扶起${tf.name}`; else if (p.state === 'sit' && game.hasNovel) prompt = `${k('use', '撿')} ${p.poser.want ? '收起' : '看'}碎星誌　${prompt}`; }
  prompt = game.toilet.prompt(k('use', '撿')) || game.night.prompt(k('use', '撿')) || game.lift.prompt(k('use', '撿')) || prompt;
  const near = !p.match && p.state !== 'ride' && game.chars.find((c) => c !== p && c.alive && c.pos.distanceTo(p.pos) < 1.8);
  if (near) { const it = p.state === 'free' && game.love.has(near.id) && game.love.item(p.held); prompt += `${prompt ? '　' : ''}${k('talk', '聊')} ${it ? `把${p.held.name}送給${near.name}` : `跟${near.name}聊天`}`; }
  if (!settings.hints && !p.match || game.shop.open) prompt = '';
  if (prompt !== updateHud.prompt) { $('prompt').innerHTML = updateHud.prompt = prompt; $('prompt').style.display = prompt ? 'block' : 'none'; }
  // name tags: a name when somebody is close, speaking or after you; the health bar only once it matters; never on top of each other
  const placed = [];
  for (const [c, dist] of game.chars.filter((c) => c !== p).map((c) => [c, c.pos.distanceTo(camera.position)]).sort((a, b) => a[1] - b[1])) {
    c.tagTop = null; const el = tagFor(c), b = c.brain, says = el.querySelector('.say').textContent, angry = b?.mode === 'fight' && b.target === p, wanted = game.story?.talkTo?.c === c || game.story?.on && !game.story.active && game.story.next === c.id;
    v3.copy(c.pos).y += 2.0; v3.project(camera);
    if (v3.z > 1 || dist > 14 || !(says || angry || wanted || c.pos.distanceTo(p.pos) < 3.2) || behindWall(c)) { el.style.display = 'none'; continue; }
    const hurt = angry || c.hp < c.maxHp - 1, w = Math.max(60, says.length * 13 + 16), h = 18 + (says ? 28 : 0) + (hurt ? 8 : 0), x = (v3.x * .5 + .5) * innerWidth; let y = (-v3.y * .5 + .5) * innerHeight, n = 0;
    for (let hit = true; hit && n < 4;) { hit = false; for (const r of placed) if (Math.abs(r.x - x) < (r.w + w) / 2 && y > r.y - r.h && y - h < r.y) { y = r.y - r.h - 2; hit = true; n++; break; } }
    if (n >= 4 && !angry) { el.style.display = 'none'; continue; } placed.push({ x, y, w, h }); c.tagTop = y - h;
    el.style.cssText = `display:block;position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-100%);opacity:${dist > 9 ? 1 - (dist - 9) / 7 : 1}`;
    el.classList.toggle('hostile', angry); el.querySelector('.nm').textContent = c.name + (c.alive ? '' : '（趴）');
    const bar = el.querySelector('.bar'); bar.style.display = hurt ? '' : 'none'; bar.firstElementChild.style.width = `${c.hp / c.maxHp * 100}%`;
  }
}

// ---------------------------------------------------------------- loading
let started = false;
async function main() {
  $('load').textContent = '載入物理引擎…';
  game.phys = await Physics.init(scene);
  game.phys.onBreak = (prop, pos, kind) => {
    if (kind === 'glass') { game.audio.glass(); game.fx.burst(pos, 0xcfe8f0, 16, 3, 0.03, 0.8); }
    else { game.audio.crack(); game.fx.burst(pos, 0x8a5a32, 14, 3, 0.04, 0.7); }
    game.score.broken++; if (kind === 'glass') game.score.glass++;
    game.addHeat(kind === 'glass' ? 10 : 6);
    feed(kind === 'glass' ? '窗戶破了！' : `<b>${prop.name}</b> 被砸爛了`);
    if (prop.kind === 'vending') { for (let i = 0; i < 6; i++) spawnDrink(pos.clone().add(new THREE.Vector3((Math.random() - .5) * 0.8, 0.6 + i * 0.12, 0.5))); feed('🥤 飲料噴出來了！'); game.addHeat(10); }
    // the noise makes nearby people look / maybe angry at whoever is holding stuff
  };
  $('load').textContent = '蓋教室…';
  game.room = buildClassroom(scene, game.phys);
  game.phys.dbg = (m) => game.testLog(m); game.qf = { ...floors, officer: game.room.officer }; game.furniture = new Furniture(game);
  for (const [at, f] of game.room.canteenChairs) { const c = game.room.make.chair(at, f); c.lounge = true; }
  game.nav = new Nav(game);
  { const o = game.nav.out, from = new THREE.Vector3(9.2, 0, 21); game.room.ridePoints = game.room.ridePoints.filter((p) => o.path(from, p)); }   // only places one can ride to
  game.minimap = new Minimap(game, isTouch ? { size: 110, range: 30 } : {});
  game.inv = new Inventory(game); game.money = new Money(game); game.shop = new Shop(game, give);

  $('load').textContent = '載入角色…';
  const glbUrl = (r) => `assets/chars/${r.id}/${r.id}.glb${r.v ? `?v=${r.v}` : ''}`;      // v: content hash added by make_dist.sh, so browsers never keep an old model
  await loadTexts();
  const fullRoster = await (await fetch('assets/chars/roster.json')).json();
  // the player's own name goes on the uniform and into the dialogue
  const nameBox = $('name'), clean = (t) => t.replace(/[<>&"'\s]/g, '').slice(0, 5);
  const nm = (!AUTO && clean(localStorage.getItem('wufeng-name') || '')) || fullRoster[0].name; nameBox.value = nm;
  const roster = fullRoster.filter((r) => r.role !== 'other' && r.role !== 'faculty' && r.role !== 'gang' && r.role !== 'wheel');       // faculty: loaded on the days they teach
  const later = fullRoster.filter((r) => r.role === 'other').slice(0, isTouch ? 3 : 99);   // phones: fewer extras
  let i = 0, nDone = 0;
  const gltfs = await Promise.all(roster.map((r) => loadGLB(glbUrl(r))
    .then((g) => { $('load').textContent = `載入角色… ${++nDone}/${roster.length}`; return g; })
    .catch((e) => { console.warn('missing', r.id, e); if (r.role === 'player') throw e; return null; })));
  const R = game.room;
  for (const [k, r] of roster.entries()) {
    const gltf = gltfs[k]; if (!gltf) continue;
    // the old teacher's skin texture is very red: cooled down a little
    if (r.id === 'weiying') gltf.scene.traverse((o) => { if (o.material && /\.(body|ears|lips)$/.test(o.material.name)) o.material.color.setRGB(0.86, 1.14, 1.24); });
    const look = { name: r.name, no: r.no, wear: r.wear || 'polo' }, mk = (o) => { const ch = new Character(game, gltf, { id: r.id, name: r.name, facing: Math.PI, ...o }); game.chars.push(ch); return ch; };
    if (r.role === 'player') {
      const ch = game.player = mk({ player: true, pos: R.spawns.player, hp: 120, look: { ...look, name: nm } }); ch.name = nm; game.furniture.owner.set(R.seats[PLAYER_SEAT], ch); ch.seatOwn = R.seats[PLAYER_SEAT];
    } else if (r.role === 'homeroom') {
      const ch = mk({ pos: R.staffRoom[0], hp: 80 }); ch.formal = true; ch.staff = true; game.homeroom = game.lecturer = ch;
      game.brains.push(new LecturerBrain(game, ch, { title: '黃老師', home: R.staffRoom[0], open: '上課了上課了，回位子坐好' }));
    } else if (r.role === 'math') {
      const ch = mk({ pos: R.staffRoom[1], hp: 140, look }); ch.staff = true; game.math = ch;
      game.brains.push(new LecturerBrain(game, ch, { title: '許老師', home: R.staffRoom[1], open: '數學課本拿出來！', court: true, skill: 3 }));
    } else if (r.role === 'teacher') {
      const ch = mk({ pos: R.officer, facing: 0, hp: 260 }); ch.power = 1.6; ch.formal = true; ch.staff = true; game.brains.push(new TeacherBrain(game, ch)); game.teacher = ch;
    } else if (r.role === 'shop') {
      const ch = mk({ pos: R.shopkeeper, facing: 0, hp: 90 }); ch.staff = true; const b = new Brain(game, ch, 0); b.special = true; b.outdoor = true; b.cmd = { go: () => R.shopkeeper, near: 0.4, face: () => (game.player.pos.distanceTo(ch.pos) < 7 ? game.player.pos : R.shop), safe: true }; game.brains.push(b); game.shopLady = ch;
    } else {
      const C = CAST[r.id], st = R.seats[C.seat], ch = mk({ pos: st.pos.clone().add(new THREE.Vector3(0.6, 0, 0)), look });
      game.brains.push(new Brain(game, ch));
    }
  }
  // students from other classes stream in after the game is playable (they're only out on the avenue)
  for (const r of later) {
    loadGLB(glbUrl(r)).then((gltf) => {
      // three of them are badminton regulars: 志明 waits for a challenger on court 1, 怡君 and 佳穎 play each other next to it
      const C = game.room.courts, gym = { o_ming: [C[0], 1], o_jun: [C[2], -1], o_ying: [C[2], 1] }[r.id];
      const home = gym && new THREE.Vector3(gym[0].cx + gym[1] * 3.6, 0, gym[0].cz);
      const ch = new Character(game, gltf, { id: r.id, name: r.name, pos: home || game.campusPoint(), facing: Math.random() * 6, look: { name: r.name, no: r.no, wear: r.wear || 'polo' } });
      const b = new Brain(game, ch, 0.35 + Math.random() * 0.4); b.outdoor = true; b.special = true;
      if (home) { b.gym = home; b.gymSide = gym[1]; if (r.id === 'o_ming') { b.host = true; game.gymHost = b; } else (game.pair ||= {})[r.id] = b; }
      ch.other = true; game.chars.push(ch); game.brains.push(b);
    }).catch((e) => console.warn('missing', r.id, e));
  }
  // next door on 4F
  for (const r of fullRoster.filter((x) => x.role === 'gang' || x.role === 'wheel')) {
    const wheel = r.role === 'wheel' && makeWheelchair(game.phys, new THREE.Vector3(3.9, ROOM.Y, -10.6), Math.PI / 2);
    loadGLB(glbUrl(r)).then((gltf) => {
      const ch = new Character(game, gltf, { id: r.id, name: r.name, hp: wheel ? 100 : 110, pos: wheel ? new THREE.Vector3(3.2, ROOM.Y, -10.6) : GANG[r.id][0].clone(), facing: Math.PI / 2, look: { name: r.name, no: r.no, dept: r.dept, wear: r.wear || 'polo' } }); ch.other = true;
      if (!wheel) { tattoo(ch); crop(ch, r.id === 'g_hao' ? 0x6a4020 : 0x15120f); } game.chars.push(ch); game.brains.push(wheel ? new WheelBrain(game, ch, wheel) : new GangBrain(game, ch, game.club));
    }).catch((e) => console.warn('missing', r.id, e));
  }
  game.setBoard = game.room.setBoard;
  { const c = R.courts[4] || R.courts[0]; R.peSpot = new THREE.Vector3(c.cx, 0, c.cz); }
  game.schedule = new Schedule(game); game.night = new Night(game, reportHtml); game.traffic = new Traffic(game); faculty(game.schedule.day);
  game.setDayTime = game_setDayTime;
  // the player attacking someone (even a miss nearby) provokes them
  const pl = game.player;
  pl.onHurt = (from, dmg, blocked) => { if (!blocked) { const l = game.audio.lines(pl.id, 'hurt'); if (l.length) game.audio.voice(pl.id, l[Math.random() * l.length | 0]); } };
  game.trouble = new Trouble(game); game.rhythm = new RhythmGame(game); game.story = new Story(game, { teleport, setYaw: (y) => { yaw = y; } });
  yaw = 0; // camera behind player looking at blackboard (-Z)
  $('start').disabled = false; $('start').textContent = '開始';
  $('load').textContent = isTouch ? '手機：左下搖桿移動（推到底＝跑），右邊滑動轉視角，右下按鈕出拳/防禦/撿/丟/換道具/騎車' : '點開始後滑鼠會被鎖定。按 Esc 開選單，可以改按鍵和音量';
  document.body.dataset.stage = 'ready';
  if (AUTO) start();
}
// the teachers of the day (timetable.js): their models load when they first have a lesson, the others stay home
const staff = new Map(); let rosterOf = null;
async function faculty(day) {
  const want = teachersOn(day), R = game.room; rosterOf ||= (async () => (await fetch('assets/chars/roster.json')).json())(); const list = await rosterOf;
  for (const [id, ch] of staff) if (!want.includes(id) && game.chars.includes(ch)) { game.chars.splice(game.chars.indexOf(ch), 1); game.brains.splice(game.brains.findIndex((b) => b.ch === ch), 1); ch.root.visible = false; ch.body.setEnabled(false); }
  let n = 2; for (const id of want) {
    const F = FACULTY[id], home = R.staffRoom[n % R.staffRoom.length]; if (!F) continue; n++; let ch = staff.get(id);
    if (!ch) {
      const r = list.find((x) => x.id === id) || { id }; try { ch = new Character(game, await loadGLB(`assets/chars/${id}/${id}.glb${r.v ? `?v=${r.v}` : ''}`), { id, name: F.name, pos: home.clone(), facing: Math.PI, hp: 90, look: id === 't_pe' ? { name: F.name, wear: 'coach' } : undefined }); } catch (e) { console.warn('missing', id, e); continue; }
      ch.staff = true; ch.formal = id !== 't_pe'; staff.set(id, ch); ch.brain0 = new LecturerBrain(game, ch, { title: F.title, home, open: F.open });
    } else if (game.chars.includes(ch)) continue; else { ch.root.visible = true; ch.body.setEnabled(true); place(ch, home); }
    if (game.schedule.day !== day) return; ch.brain0.o.home = ch.brain0.home = home; game.chars.push(ch); game.brains.push(ch.brain0); if (game.schedule.phase === 'class') ch.brain0.classTime(game.schedule.inClass);
  }
}
function place(ch, q) { ch.standUp(true); ch.body.setTranslation({ x: q.x, y: q.y + 0.92, z: q.z }, true); ch.body.setNextKinematicTranslation({ x: q.x, y: q.y + 0.92, z: q.z }); ch.vis.set(0, 0, 0); ch.sync(); }
// the next morning: everybody rested and back where they belong
game.newDay = () => {
  const p = game.player, R = game.room; markDawn(); game.heat = 0; game.love.newDay(); game.club.peace = 60; game.club.caller = null; game.toilet.need = 15; game.toilet.dirty = false; game.stats.dawn = { ...game.stats.v }; game.stats.save();
  for (const c of game.chars) { if (!c.alive) c.revive(1); c.hp = c.maxHp || 100; c.stamina = 100; }
  for (const b of game.brains) {
    if (b.ch === game.shopLady) continue; b.mode = 'idle'; b.target = null; b.anger = 0; b.act = null; b.seatGoal = null; b.gym = b.keepGym ? b.gym : b.role ? null : b.gym; if (b.ch.state === 'ride') b.ch.dismount(); b.ch.poser.set(null);
    if (b.role) place(b.ch, b.seat.pos.clone().add(new THREE.Vector3(0.6, 0, 0))); else if (b instanceof LecturerBrain) { b.gym = null; place(b.ch, b.home); } else if (b instanceof TeacherBrain) { b.home = b.desk; b.roundT = 100; place(b.ch, b.desk); }
  }
  const n = game.furniture.restock(); void n; faculty(game.schedule.day); if (p.state === 'ride') p.dismount(); p.standUp(true); p.poser.set(null); teleport(BUS.morning.door, Math.PI); game.setBoard?.(null);
};
// a mark on the record without being dragged to the office
game.punish = (why, pen = '警告一支') => { const S = game.score; S.record = [...(S.record || []), `${pen}：${why}`]; S.caught = (S.caught || 0) + 1; feed(`📄 學生獎懲通知：${why}，記 <b style="color:#ff6b5b">${pen}</b>`); };
function start() {
  started = game.started0 = true; document.body.classList.add('playing');
  if (!AUTO) { const p = game.player, v = $('name').value.replace(/[<>&"'\s]/g, '').slice(0, 5); if (v && v !== p.name) { p.name = v; localStorage.setItem('wufeng-name', v); embroider(p.model, null, { ...p.look, name: v }); } $('name').blur(); } $('menu').style.display = 'none'; $('cross').style.display = 'block';
  if (isTouch) {
    touch = setupTouch({
      onLook: (dx, dy) => { lastLookT = performance.now(); const k = sens(); yaw -= dx * 0.006 * k; pitch = THREE.MathUtils.clamp(pitch + dy * 0.005 * k * (settings.invertY ? -1 : 1), -0.6, 1.1); },
      actions: {
        attack: primary, roll: () => game.player.roll(moveDir()), jump: () => game.player.jump(),
        pick: () => (game.player.state === 'ride' ? game.audio.horn(game.player.ride.kind) : interact()), throw: () => { game.player.facing = yaw + Math.PI; game.player.throwHeld(); },
        talk, sit: sitToggle, dance: () => game.player.dance(), car: vehicle, map: () => game.minimap.toggle(), swap: () => { game.inv.cycle(1); noteSwap(); },
      },
    });
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else capture();
  game.audio.resume(); game.audio.ambience();
  game.story.begin();
}
if (AUTO) game.primary = primary;
$('start').addEventListener('click', start);
const resetProgress = () => { localStorage.removeItem(SAVE_KEY); localStorage.removeItem('wufeng-story-v1'); if (game.story) { game.story.ch = 0; game.story.bond = {}; game.story.flags = {}; } missionDone.clear(); for (const k of Object.keys(game.score)) game.score[k] = k === 'record' ? [] : 0; game.money?.reset(); game.stats.reset(); game.love.reset(); game.schedule?.reset(); markDawn(); $('reset').style.display = 'none'; };
game.menu = new PauseMenu(game, {
  story: () => game.story, missions: () => MISSIONS.map((m, k) => ({ text: mt(m), done: missionDone.has(k), reward: m.$ })), report: reportHtml, close: () => { letGo(); capture(); },
  reset: resetProgress, restart: () => location.reload(),
});
onSettings((q) => {
  renderer.setPixelRatio(Math.min(devicePixelRatio, { high: isTouch ? 1.5 : 2, mid: 1.25, low: 0.8 }[q.quality]));
  const sm = q.quality === 'high' && !isTouch ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); sun.shadow.map?.dispose(); sun.shadow.map = null; }
});
// the title screen gets music as soon as the browser allows sound (first click or key)
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { game.audio.resume(); if (!started) game.audio.bgm('menu'); }, { once: true, capture: true });
// pick the background music from what is going on
let bgmT = 0, calm = 9;
function music(dt) {
  if ((bgmT -= dt) > 0) return; bgmT = 0.5;
  const t = game.teacher, sc = game.schedule, hot = game.stars() >= 2 && t?.alive && game.brains.find((b) => b.ch === t)?.mode === 'fight';
  calm = hot ? 0 : calm + 0.5;
  game.audio.bgm(calm < 4 ? 'chase' : game.match ? 'match' : sc.inClass && inHall(game.player.pos) ? 'class' : sc.after || sc.minutes > 950 ? 'evening' : 'campus');
}
if (missionDone.size && $('reset')) {
  $('reset').style.display = 'inline';
  $('reset').textContent = `已完成 ${missionDone.size}/${MISSIONS.length} 個任務 · 重設進度和金錢`;
  $('reset').onclick = (e) => { e.preventDefault(); resetProgress(); };
}

// ---------------------------------------------------------------- loop
// 怡君 vs 佳穎, and 賴品橫 vs 許武熊 when both are there: only while the player is around to see it
let pairT = 2; const pairs = [null, null];
function ambientMatch(dt) {
  const of = (id) => game.brains.find((b) => b.ch.id === id);
  if (game.match) { for (const [k, m] of pairs.entries()) if (m && m.sides.some((s) => s.ch === game.match.sides[0].ch || s.ch === game.match.sides[1].ch)) { m.end(); pairs[k] = null; } }
  for (const [k, [ida, idb, ci]] of [['o_jun', 'o_ying', 2], ['pinheng', 'wuxiong', 1]].entries()) {
    const a = of(ida), b = of(idb); if (!a || !b) continue;
    const c = game.room.courts[ci], near = Math.hypot(c.cx - game.player.pos.x, c.cz - game.player.pos.z) < 60, m = pairs[k];
    if (m && !m.over) { if (near && (!k || Math.hypot(a.ch.pos.x - game.player.pos.x, a.ch.pos.z - game.player.pos.z) > 3.2 || true)) m.update(dt, null); else m.end(); continue; }
    if (!near || (pairT -= dt) > 0) continue; pairT = 3;
    if ([a, b].every((x) => x.gym && !x.match && x.mode === 'idle' && x.ch.alive && x.ch.pos.distanceTo(x.gym) < 2)) { pairs[k] = new Match(game, c, [{ ch: a.ch, brain: a }, { ch: b.ch, brain: b }], true); if (k) game.pairMatch = pairs[k]; }
  }
}
// laps of the running track: accumulate the angle round the infield while staying on the lanes
const lap = { a: null, sum: 0 };
function lapCheck(q) {
  const T = TRACK, dz = q.z - T.cz, d = Math.hypot(q.x - T.cx, dz - THREE.MathUtils.clamp(dz, -T.half, T.half));
  if (d > T.R + 1.5 || d < T.R - T.lanes * T.lane - 1.5) { lap.a = null; lap.sum = 0; return; }
  const a = Math.atan2(dz, q.x - T.cx); if (lap.a !== null) { const k = a - lap.a; lap.sum += Math.atan2(Math.sin(k), Math.cos(k)); } lap.a = a;
  if (Math.abs(lap.sum) >= Math.PI * 2) { lap.sum = 0; game.score.laps = (game.score.laps || 0) + 1; feed(`🏃 跑完一圈！（共 ${game.score.laps} 圈）`); game.money.add(30); }
}
const clock = new THREE.Timer();
let stepAcc = 0, ambT = 0;
let acc = 0, gameT = 0;
const testLog = (m) => { if (!AUTO) return; let e = document.getElementById('testlog'); if (!e) { e = document.createElement('pre'); e.id = 'testlog'; e.style.cssText = 'position:fixed;right:8px;bottom:8px;color:#ff0;font-size:11px;z-index:9;max-height:40vh;overflow:hidden;background:rgba(0,0,0,.5)'; document.body.appendChild(e); } e.textContent += `${gameT.toFixed(2)} ${m}\n`; };
game.testLog = testLog;
const SPEEDUP = AUTO ? +params.get('speed') || 1 : 1;                    // ?auto&speed=4: tests run the day faster
function frame() {
  requestAnimationFrame(frame);
  clock.update(); let dt = Math.min(clock.getDelta(), 1 / 20);
  if (!game.player) { renderer.render(scene, camera); return; }
  if (hitStop > 0) { hitStop -= dt; dt *= 0.08; }
  if (game.inv?.wheel) dt *= 0.25;                        // item wheel: slow motion, like GTA
  const p = game.player;
  const frozen = game.freeze || (AUTO && params.get('freeze') && gameT > parseFloat(params.get('freeze')));
  if (playing() && !frozen) for (let rep = SPEEDUP; rep > 0; rep--) {
    gameT += dt; game.toilet.update(dt); game.stats.update(dt); game.club.update(dt); game.traffic.update(dt);
    const talking = game.story.talking || !!game.toilet.busy || game.night.busy, input = { move: talking ? new THREE.Vector3() : moveDir(), run: down('run') || !!touch?.run, face: yaw + Math.PI }; if (talking) mouseL = mouseR = false;
    const guarding = !p.match && (mouseR && !p.held || !!touch?.guard);
    if (goMount) { const mv = mountStep(dt, input.move); if (mv) input.move = mv; }
    if (p.state === 'ride') { const [f, s] = axes(); input.drive = { throttle: f, steer: s, brake: down('jump') }; }
    if (p.match) { input.lock = true; input.face = p.match.sides[0].ch === p ? Math.PI / 2 : -Math.PI / 2; }
    if (aiming()) {                                         // right mouse with an item: face where the camera looks, walk
      input.lock = true; input.run = false;
      if (p.state === 'free') { let d = input.face - p.facing; d = Math.atan2(Math.sin(d), Math.cos(d)); p.facing += d * Math.min(1, dt * 14); }
    }
    if (!p.match && (p.state === 'attack' || guarding)) {
      input.lock = true;
      // soft aim: snap toward the nearest standing person in front of the camera
      const fw = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      let best = null, bs = 0;
      for (const c of game.chars) {
        if (c === p || !c.alive) continue;
        const d = c.pos.sub(p.pos); d.y = 0; const L = d.length();
        if (L > 2.4) continue;
        const sc = d.normalize().dot(fw) - L * 0.15;
        if (d.dot(fw) > 0.35 && sc > bs) { bs = sc; best = c; }
      }
      if (best) { const d = best.pos.sub(p.pos); input.face = Math.atan2(d.x, d.z); }
    }
    p.guard(guarding && p.alive);
    if ((mouseL || touch?.attackHeld) && p.state === 'free' && !p.held && !p.match) p.attack();
    if (p.state !== 'down') p.update(dt, input); else p.update(dt, { move: new THREE.Vector3() });
    if (game.match) { game.match.update(dt, input.move); if (game.match.over) game.match = null; }
    ambientMatch(dt);
    for (const b of game.brains) b.update(dt);
    updateKungfu(dt); game.furniture.update(dt); game.story.update(dt); game.trouble.update(dt);
    game.money.update(dt); game.shop.update(); music(dt); p.boost = Math.max(0, (p.boost || 0) - dt);
    updateHeat(dt); updateMissions(); game.schedule.update(dt); checkHoops();
    {
      const p = game.player, q = p.pos, out = !inGym(q) && !inHall(q);
      lapCheck(q); if (inXY(q) && q.y > 3.3 && q.y < 4 && q.z < -14.4 && q.z > -32.7) game.score.hall = true;
      if (q.y > 4 && q.z > 44.5) game.score.bridge = 1; if (inQF(q)) { const f = floorName(q), L = (game.score.floors ||= []); if (!L.includes(f)) L.push(f); }
      game.audio.engine(p.state === 'ride' ? p.ride?.kind : null, p.rideSpeed || 0);
      if (q.z > 41 && q.x > 8 && q.x < 24) game.score.gate = true;
      if (p.state === 'ride' && p.rideSpeed > 3) {
        const f = p.forward;
        for (const c of game.chars) {
          if (c === p || !c.alive || c.state === 'down' || c.invuln > 0) continue;
          const d = c.pos.clone().sub(p.pos); d.y = 0;
          const ahead = d.dot(f), side = Math.abs(d.x * f.z - d.z * f.x);
          if (ahead > -0.2 && ahead < 1.2 && side < 0.6) {
            const dmg = p.rideSpeed * (p.ride.kind === 'scooter' ? 3.2 : 2.2);
            const dir = f.clone().add(new THREE.Vector3(0, 0, 0)).normalize();
            c.takeHit(dmg, dir, p, true);
            if (c.alive && p.rideSpeed > 6 && c.state !== 'down') c.knockDown(dir);
            if (!c.alive) { game.loot(c); game.score.ko++; feed(`你騎車把 <b>${c.name}</b> 撞趴了！`); game.audio.ko(); }
            game.fx.hit(c.chest, false, false, 0.5); game.audio.heavy(); game.fx.shake = Math.max(game.fx.shake, 0.2);
            game.score.dmg += dmg; game.score.rammed = (game.score.rammed || 0) + 1;
            game.addHeat(c.staff ? 30 : 14);
            game.brains.find((b) => b.ch === c)?.provoke?.(p, 60);
            p.rideSpeed *= 0.55;
          }
        }
      }
      if (p.pos.z > 46.5 && game.stars() >= 2 && !game.score.ditch) { game.score.ditch = true; game.speech(game.teacher, '給我回來！！'); }
      const hs = Math.hypot(p.vel.x, p.vel.z);
      if (p.grounded !== false && hs > 0.5 && p.state !== 'sit') { stepAcc += hs * dt; if (stepAcc > (hs > 3 ? 1.15 : 0.75)) { stepAcc = 0; game.audio.step(out); } }
      ambT -= dt; if (ambT <= 0) { ambT = 1; game.audio.setAmbience(out, !out && !game.schedule.inClass); }
    }
    game.phys.step(dt); if (p.state !== 'ride' && p.state !== 'sit') p.sync();        // draw the player where the camera sees them, not one step behind
    game.nav.update(dt);
    thrownHits();
    for (const f of game.room.fans) f.rotation.y += dt * 9;
  } else if (AUTO && !started) {
    // nothing
  }
  if (AUTO && params.get('script') && !frozen) autoScript(dt);
  game.fx.update(dt);
  if (game.camOverride) { camera.position.copy(game.camOverride.pos); camera.lookAt(game.camOverride.at); }
  else if (!started && !AUTO) {
    // title screen: slow fly-around over the campus
    const a = performance.now() * 0.00005;
    camera.position.set(18 + Math.sin(a) * 62, 36 + Math.sin(a * 2.3) * 4, -8 + Math.cos(a) * 78);
    camera.lookAt(18, 2, -12);
  } else updateCamera(dt);
  updateHud(dt);
  cullProps(dt);
  renderer.render(scene, camera);
}
// small props far from the camera are not worth a draw call each (a chair is ~8 meshes)
const CULL = { chair: 30, desk: 32, bag: 22, books: 20, pencil: 16, bottle: 18, drink: 22, cone: 45, trash: 40, pot: 50, bike: 55, scooter: 60, broom: 25, pan: 20, ball: 45, racket: 25 };
let cullT = 0;
function cullProps(dt) {
  if ((cullT -= dt) > 0) return; cullT = 0.2;
  const c = camera.position;
  for (const pr of game.phys.props.values()) {
    if (pr.stowed) { pr.group.visible = false; continue; }
    const r = CULL[pr.kind]; if (!r) continue;
    const t = pr.body.translation(), dx = t.x - c.x, dz = t.z - c.z;
    pr.group.visible = pr.held || dx * dx + dz * dz < r * r && (t.y > -1 || c.y < 1.5 && Math.abs(dx) < 30);
  }
}
main().then(frame).catch((e) => { $('load').textContent = '載入失敗：' + e.message; console.error(e); document.body.dataset.stage = 'error:' + e.message; });

// ---------------------------------------------------------------- headless test driver
let autoT = 0;
function autoScript(dt) {
  autoT += dt;
  const s = params.get('script');
  const p = game.player;
  if (s === 'fight') {
    const t = game.chars[1]; if (!t) return;
    if (autoT < 0.1) { t.body.setTranslation({ x: p.pos.x, y: 1, z: p.pos.z - 1.0 }, true); }
    yaw = 0.0; p.facing = Math.PI;
    if (autoT > 0.5 && autoT < 6 && Math.floor(autoT * 3) !== Math.floor((autoT - dt) * 3)) p.attack();
  }
  if (s === 'smash') {
    if (autoT < 0.1) { const pr = game.nearestPickable(p.pos, 3); if (pr) p.pick(pr); }
    if (autoT > 1 && autoT < 1.1) p.throwHeld();
  }
  if (s === 'cam') { yaw = parseFloat(params.get('yaw') || '0'); pitch = parseFloat(params.get('pitch') || '0.25'); camDist = parseFloat(params.get('dist') || '3.2'); }
}
