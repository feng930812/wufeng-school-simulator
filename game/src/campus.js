// The whole campus, laid out from the school's guide map (map.js) and the photos in ref/:
//   地圖/霧峰農工大門視角.jpg              -> gate, asphalt yard, green walkway, solar roofs, 向陽樓 / 勵志樓 end walls
//   地圖/從操場看晴峰樓.jpg                -> 晴峰樓 north face (white tiles, zig-zag stairs, 誠毅勤樸, rostrum), running track
//   校門*.png, 椰林大道*.png, 向陽樓側面*.png -> gate details, palm avenue, the big steps up to 向陽樓 2F
// Hand-built: 向陽樓, 勵志樓, 晴峰樓, 活動中心 (gym.js, walk-in). Everything else is a labelled basic block for now.
// The classroom (classroom.js) is on the ground floor of 向陽樓, at the world origin.
// Axes: -Z = north (blackboard side), +X = east. Gate at the south end (z = GZ).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './textures.js';
import { box } from './physics.js';
import { buildGym } from './gym.js';
import { X, Z, GZ, BOUNDS, BUILDINGS, rectsOf, LAWNS, TREES, PALMS, TRACK, CIRCLE, FLOWER, PAVILION, SPORTS, HOOP_COURTS, DRIVE, AVENUE, PARKING, rng, mapCanvas } from './map.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
const bld = (name) => rectsOf(BUILDINGS.find((b) => b.name === name));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const YAW = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };      // which way a face looks

export function buildCampus(scene, phys, mats, info) {
  const added = [];
  const add = (m) => { scene.add(m); added.push(m); return m; };
  // surface material: userData.m = metres per texture tile (UVs are scaled to the box, so one material fits every size)
  const surf = (map, m, o = {}) => { const x = std({ map, ...o }); x.userData.m = m; return x; };
  const M = {
    concrete: surf(T.concrete(), 4), white: surf(T.whiteTiles(), 1.6, { roughness: 0.7 }), cream: surf(T.whiteTiles('#ece0c8'), 1.6), brick: surf(T.whiteTiles('#c98a6c'), 1.6),
    metal: std({ color: 0xa9b8bd, metalness: 0.3, roughness: 0.6 }), roof: T.roofTiles(), pavers: surf(T.pavers(), 2.2), plaza: surf(T.pavers([178, 176, 170]), 2.2),
    asphalt: surf(T.asphalt(), 5), grass: surf(T.grassTex(), 4), dark: std({ color: 0x2e3236 }), woodDark: surf(T.wood([112, 72, 42]), 2),
    line: std({ color: 0xf4f4f0 }), yellow: std({ color: 0xe8c33a }), green: std({ color: 0x4f9a6c }), trackRed: std({ color: 0xa8453a, roughness: 0.95 }),
    col: std({ color: 0xe9e7e1, roughness: 0.6 }), roofTeal: std({ color: 0x46ab93 }), roofGrey: std({ color: 0x8f938f }),
    pole: std({ color: 0x9aa0a4, metalness: 0.6, roughness: 0.4 }), pv: std({ color: 0x22345c, roughness: 0.25, metalness: 0.4 }),
  };
  function scaleBoxUV(g, w, h, d, m) {
    const uv = g.attributes.uv, dim = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) uv.setXY(f * 4 + k, uv.getX(f * 4 + k) * dim[f][0] / m, uv.getY(f * 4 + k) * dim[f][1] / m);
  }
  // solid box: mesh + static collider
  function block(x0, x1, y0, y1, z0, z1, mat, { collide = true, shadow = true } = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const geo = new THREE.BoxGeometry(w, h, d); if (mat.userData.m) scaleBoxUV(geo, w, h, d, mat.userData.m);
    const m = add(new THREE.Mesh(geo, mat));
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = shadow; m.receiveShadow = true;
    if (collide) phys.addStaticBox(w / 2, h / 2, d / 2, m.position);
    return m;
  }
  function plane(w, h, mat, pos, rotY = 0, rotX = 0) {
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat));
    m.position.copy(pos); m.rotation.set(rotX, rotY, 0, 'YXZ'); m.receiveShadow = true;
    return m;
  }
  // ground decals are layered with polygonOffset (the campus is too big for millimetre gaps to survive the depth buffer)
  const layered = new Map();
  function onLayer(mat, L) {
    const k = mat.uuid + L;
    if (!layered.has(k)) { const c = mat.clone(); c.polygonOffset = true; c.polygonOffsetFactor = -L; c.polygonOffsetUnits = -L * 6; layered.set(k, c); }
    return layered.get(k);
  }
  function ground(geo, mat, L) {                        // geo is drawn in (x, -z)
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, uv = g.attributes.uv, m = mat.userData.m || 1;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / m, p.getY(i) / m);
    const me = add(new THREE.Mesh(g, onLayer(mat, L)));
    me.rotation.x = -Math.PI / 2; me.position.y = 0.002 * L; me.receiveShadow = true;
    return me;
  }
  const flat = (x0, x1, z0, z1, mat, L = 1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.translate((x0 + x1) / 2, -(z0 + z1) / 2, 0); return ground(g, mat, L); };
  const disc = (x, z, r, mat, L, r0 = 0) => { const g = r0 ? new THREE.RingGeometry(r0, r, 40) : new THREE.CircleGeometry(r, 40); g.translate(x, -z, 0); return ground(g, mat, L); };
  const poly = (pts, mat, L) => ground(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))), mat, L);
  const label = (text, w, h, pos, rotY, o = {}) => plane(w, h, new THREE.MeshStandardMaterial({ map: T.textLabel(text, { color: '#3a3a3a', font: 'bold 84px "DFKai-SB","Microsoft JhengHei"', w: Math.round(128 * w / h), h: 128, ...o }), transparent: true }), pos, rotY);

  // ------------------------------------------------------------ ground
  { const g = new THREE.PlaneGeometry(760, 760); g.translate(5, 58, 0); ground(g, M.grass, 0).position.y = -0.02; }
  poly(BOUNDS, M.plaza, 1);
  for (const [a, b, c, d] of LAWNS) flat(a, b, c, Math.min(d, GZ - 0.3), M.grass, 2);
  flat(...AVENUE, M.pavers, 2);
  flat(...DRIVE, M.asphalt, 2); flat(-19, 10, 30.5, 38, M.asphalt, 2); flat(...PARKING, M.asphalt, 3);
  flat(7.4, 10.6, 8.2, 14.3, M.plaza, 3);                                            // corridor exit to avenue
  flat(-100, 130, 47.5, 62, M.asphalt, 2); flat(9.5, 23.6, 43.5, 47.6, M.asphalt, 3); // road outside, gate apron
  flat(-57, 113, GZ, 47.3, M.plaza, 1); flat(-100, 130, 47.3, 47.5, M.line, 3);
  for (let x = -96; x < 126; x += 6) flat(x, x + 3, 54.6, 54.8, M.line, 3);
  flat(-100, 130, 47.8, 47.95, M.yellow, 3);
  // yard markings: green walkway 人行道 on the west and north sides, dashed centre line, speed limit
  flat(7.8, 10.4, 8.6, 43.8, M.green, 4); flat(7.8, 34, 8.2, 10.4, M.green, 4);
  flat(10.4, 10.55, 10.4, 43.8, M.yellow, 4); flat(10.4, 34, 10.4, 10.55, M.yellow, 4);
  for (let z = 14; z < 42; z += 4) flat(19.4, 19.55, z, z + 2.4, M.line, 4);
  for (let i = 0; i < 6; i++) flat(8.1, 10.1, 35 + i * 0.75, 35.35 + i * 0.75, M.line, 5);
  const paint = (text, x, z, w, h, col) => plane(w, h, new THREE.MeshStandardMaterial({ map: T.textLabel(text, { color: col, font: 'bold 96px "Microsoft JhengHei"', w: Math.round(128 * w / h), h: 128 }), transparent: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -36 }), V(x, 0.014, z), 0, -Math.PI / 2);
  paint('人行道', 9.1, 30, 2.4, 0.9, '#ffffff'); paint('25', 22, 38, 2.4, 2, '#f08a3c');

  // ------------------------------------------------------------ shared building bits
  const FL = 3.6, winMat = {};
  const windows = (style) => (winMat[style] ||= (() => {
    const [wall, glass] = { white: ['#e9e8e2', '#55646b'], cream: ['#e6dac2', '#5a676c'], brick: ['#c08467', '#4c5a61'], metal: ['#a9b8bd', '#4a565c'], conc: ['#8f8f8b', '#5d6b72'], concE: ['#a3a39e', '#3f4a50'] }[style];
    const t = T.windowsTex(8, 2, { wall, glass }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return std({ map: t, roughness: 0.6 });
  })());
  // window strip on one face of a box; one texture repeat = 16 m x 2 floors
  function facade(side, [x0, x1, z0, z1], y0, y1, style) {
    const ns = side === 'n' || side === 's', w = (ns ? x1 - x0 : z1 - z0) - 0.3, fl = Math.max(1, Math.round((y1 - y0) / FL));
    const m = plane(w, y1 - y0, windows(style), V(ns ? (x0 + x1) / 2 : side === 'e' ? x1 + 0.04 : x0 - 0.04, (y0 + y1) / 2, ns ? (side === 's' ? z1 + 0.04 : z0 - 0.04) : (z0 + z1) / 2), YAW[side]);
    const uv = m.geometry.attributes.uv, rx = Math.max(1, Math.round(w / 2)) / 8;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * fl / 2);
  }
  // name board centred on a face
  function onFace(side, [x0, x1, z0, z1], text, w, h, y, o) {
    const p = { s: V((x0 + x1) / 2, y, z1 + 0.5), n: V((x0 + x1) / 2, y, z0 - 0.5), e: V(x1 + 0.5, y, (z0 + z1) / 2), w: V(x0 - 0.5, y, (z0 + z1) / 2) }[side];
    label(text, w, h, p, YAW[side], o);
  }
  // invisible slope collider under a flight of steps; sg = +1 rises toward +x, -1 toward -x
  function ramp(x0, x1, z0, z1, yHigh, sg) {
    const run = x1 - x0, a = Math.atan2(yHigh, run), th = 0.2, q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a * sg);
    const c = V((x0 + x1) / 2, yHigh / 2 + 0.06, (z0 + z1) / 2).addScaledVector(V(0, 1, 0).applyQuaternion(q), -th);
    phys.addStaticQuat(Math.hypot(run, yHigh) / 2, th, (z1 - z0) / 2, c, q);
    phys.statics.push({ hx: run / 2, hy: 1, hz: (z1 - z0) / 2, x: (x0 + x1) / 2, y: 1, z: (z0 + z1) / 2, rot: 0 });     // NPCs walk around it
  }

  // ------------------------------------------------------------ 02 向陽樓
  {
    const H = 3.2, TOP = 18.2, N = -32.7, S = 14.2, HALL = -14.4, wx = -4.8, ex = 7.45;
    block(wx, 4.6, 0, H + 0.2, -14.2, -5.7, M.concrete); block(wx, 4.6, 0, H + 0.2, 5.7, S, M.concrete);       // rooms beside ours
    block(wx, ex, 0, FL, N, HALL, M.concrete);                                                               // ground floor under the 2F hall
    block(wx, 4.75, H + 0.2, TOP, HALL, S, M.concrete);                                                       // upper rooms, south part
    // north part: open 2F hall at the top of the big steps (walk up!), rooms above
    block(wx, wx + 0.25, FL, FL * 2, N, HALL, M.concrete); block(wx, ex, FL, FL * 2, N, N + 0.25, M.concrete);
    block(-1.2, 1.2, FL, FL * 2 - 0.2, -25.2, -21.8, M.concrete);
    label('向陽大廳', 2.2, 0.55, V(1.23, FL + 2.5, -23.5), Math.PI / 2, { color: '#d8c07a' });
    for (let z = -30; z < -15; z += 4.5) block(3.2, 3.6, FL, FL * 2, z - .2, z + .2, M.col);
    block(wx, 4.75, FL * 2 - 0.2, TOP, N, HALL, M.concrete);
    facade('w', [wx, 4.75, N, S], H + 0.2, TOP - 0.4, 'conc');
    facade('e', [wx, 4.75, HALL, S], H + 0.4, TOP - 0.4, 'concE'); facade('e', [wx, 4.75, N, HALL], FL * 2, TOP - 0.4, 'concE');
    facade('w', [wx, 4.6, N, -6], 0.4, 3.2, 'conc'); facade('w', [wx, 4.6, 6, S], 0.4, 3.2, 'conc');
    // balcony slabs + parapet bands; the 2F one is walkable from the hall
    for (let k = 1; k <= 4; k++) {
      const y = k * FL, n = k === 1 ? HALL : N;
      block(4.75, ex, y - 0.25, y, n, S, M.concrete, { collide: k <= 2 });
      block(7.2, ex, y, y + 1.1, n, S, M.concrete, { collide: k === 1 });
    }
    block(4.75, ex, FL, FL + 1.1, S - 0.2, S, M.concrete);
    block(4.75, ex, TOP - 0.3, TOP, N, S, M.concrete, { collide: false });
    block(-2.5, 3.5, TOP, TOP + 2.4, -27, -14, M.dark, { collide: false });                                    // dark roof block
    for (let z = -31; z <= 14; z += 3) {
      if (z < HALL) block(7.12, 7.48, FL, TOP, z - 0.18, z + 0.18, M.col);
      else if (z < 8) block(7.12, 7.48, H + 0.1, TOP, z - 0.18, z + 0.18, M.col, { collide: false });
      else block(7.12, 7.48, 0, TOP, z - 0.18, z + 0.18, M.col);
    }
    label('向　陽　樓', 5, 0.8, V(ex + 0.04, FL * 2 + 0.55, -23.5), Math.PI / 2, { color: '#8a6a2a' });
    plane(7.5, 13, new THREE.MeshStandardMaterial({ map: T.banners(), transparent: true, roughness: 0.9 }), V(-0.3, 11.2, S + 0.04));   // honour banners face the gate
    for (let k = 0; k < 5; k++) block(5.2, 6.7, k * FL + 1.3, k * FL + 2.8, S - 0.1, S + 0.03, M.dark, { collide: false });
    // the big steps: 20 steps up to the 2F hall
    const z0 = N + 0.4, z1 = HALL - 0.4, n = 20, run = 7.6;
    for (let s = 0; s < n; s++) block(ex, ex + run * (1 - s / n), FL * s / n, FL * (s + 1) / n, z0, z1, M.concrete, { collide: false, shadow: false });
    ramp(ex, ex + run, z0, z1, FL, -1);
    for (const z of [z0 - 0.15, z1 + 0.15]) { block(ex, ex + 1.2, 0, FL + 0.9, z - .15, z + .15, M.concrete); block(ex + 1.2, ex + 4.4, 0, FL * 0.9, z - .15, z + .15, M.concrete); block(ex + 4.4, ex + run, 0, FL * 0.45, z - .15, z + .15, M.concrete); }
    // covered walk to 多功能教室
    block(-17.9, wx, 2.9, 3.05, -27, -24.4, M.roofTeal, { collide: false });
    for (let x = -16; x < -5; x += 3.6) for (const z of [-26.8, -24.6]) block(x - .06, x + .06, 0, 2.9, z - .06, z + .06, M.pole);
  }

  // ------------------------------------------------------------ 03 勵志樓 (3F, U-shaped; the west wing lines the avenue)
  {
    const [wing, main, east] = bld('勵志樓'), h = FL * 3 + 0.8, arcade = 1.8, [x0, x1, z0, z1] = wing, band = std({ color: 0xf1efe9 });
    const rooms = [x0 + arcade, x1, z0, z1];
    block(rooms[0], x1, 0, h, z0, z1, M.white);
    facade('w', rooms, 0.2, h - 0.8, 'white'); facade('n', rooms, 0.2, h - 0.8, 'white'); facade('e', [x0, x1, main[3], z1], 0.2, h - 0.8, 'white');
    for (let k = 1; k <= 2; k++) block(x0, x0 + arcade, k * FL - 0.2, k * FL + 0.95, z0, z1, band, { collide: false });
    block(x0, x0 + arcade, h - 0.5, h, z0, z1, band, { collide: false });
    for (let z = z0 + 0.4; z < z1; z += 3.6) block(x0, x0 + 0.35, 0, h - 0.5, z - 0.18, z + 0.18, band);
    plane(x1 - x0 - arcade, h, std({ map: T.lizhiWall(), roughness: 0.75 }), V((x0 + arcade + x1) / 2, h / 2, z1 + 0.05));      // emblem wall faces the yard
    block(x0 - 0.5, x1 + 0.5, h, h + 0.3, z0 - 0.5, z1 + 0.5, M.roofGrey, { collide: false });
    for (const r of [main, east]) {
      block(r[0], r[1], 0, h, r[2], r[3], M.white); for (const s of ['n', 's', 'e']) facade(s, r, 0.2, h - 0.8, 'white');
      for (let k = 1; k <= 2; k++) block(r[0], r[1], k * FL - 0.2, k * FL + 0.8, r[3], r[3] + 1.2, band, { collide: false });
      block(r[0] - 0.5, r[1] + 0.5, h, h + 0.3, r[2] - 0.5, r[3] + 0.5, M.roofGrey, { collide: false });
    }
    label('勵　志　樓', 5, 0.8, V(x0 - 0.04, FL * 2 + 0.4, -9), -Math.PI / 2, { color: '#8a6a2a' });
    for (let i = 0; i < 3; i++) {                                                                              // notice boards
      block(x0 + 2.6 + i * 2.6, x0 + 4.8 + i * 2.6, 0.8, 2.1, z1 + 0.9, z1 + 1, M.dark);
      plane(2, 1.1, std({ color: [0xdfeaf2, 0xf2ead8, 0xe4f0dc][i] }), V(x0 + 3.7 + i * 2.6, 1.45, z1 + 1.03));
    }
  }

  // ------------------------------------------------------------ 06 晴峰樓 (4F, white tiles; details on the side facing the track)
  {
    const [r, porch] = bld('晴峰樓'), h = FL * 4 + 0.8, cx = (porch[0] + porch[1]) / 2, [x0, x1, z0, z1] = r;
    block(x0, x1, 0, h, z0, z1, M.white); facade('n', r, 0.2, h - 0.8, 'white'); facade('s', r, 0.2, h - 0.8, 'white');
    for (const z of [z0 - 0.7, z1]) for (let k = 1; k <= 3; k++) block(x0, x1, k * FL - 0.2, k * FL + 0.8, z, z + 0.7, M.white, { collide: false });
    block(x0 - 0.3, x1 + 0.3, h, h + 0.35, z0 - 0.8, z1 + 0.8, M.roofTeal, { collide: false });
    for (let x = x0 + 5; x < x1 - 4; x += 9) if (Math.abs(x - cx) > 7) { const p = block(x - 3.8, x + 3.8, h + 1.8, h + 1.9, z0 + 4, z1 - 4, M.pv, { collide: false }); p.rotation.x = 0.18; }
    // wings linking to 資源大樓 and the east side: raised, parking underneath
    for (const [a, b] of [[X(710), x0], [x1, X(1147)]]) {
      const c = Z(782), d = Z(850), q = [a, b, c, d];
      block(a, b, 3.1, 6.6, c, d, M.white); facade('n', q, 3.3, 6.4, 'white'); facade('s', q, 3.3, 6.4, 'white');
      for (const x of [a + .4, b - .4]) for (const z of [c + .4, (c + d) / 2, d - .4]) block(x - .2, x + .2, 0, 3.1, z - .2, z + .2, M.col);
    }
    // central tower with the school motto, zig-zag stairs either side
    block(cx - 4.2, cx + 4.2, 4.4, h + 0.4, z0 - 3.4, z0, M.white, { collide: false });
    for (const x of [cx - 4, cx + 4]) block(x - .25, x + .25, 0, 4.4, z0 - 3.4, z0 - 2.9, M.white);
    ['誠', '毅', '勤', '樸'].forEach((ch, i) => label(ch, 1.7, 1.7, V(cx, h - 1.6 - i * 2.4, z0 - 3.45), Math.PI, { color: '#b3261e', font: 'bold 104px "DFKai-SB","Microsoft JhengHei"' }));
    for (const sg of [-1, 1]) {
      const a = cx + sg * 4.2, b = cx + sg * 13.6, lo = Math.min(a, b), hi = Math.max(a, b);
      for (let k = 0; k < 4; k++) { const s = block(-4.6, 4.6, -0.55, 0.55, -0.12, 0.12, M.white, { collide: false }); s.position.set(cx + sg * 8.9, k * FL + 2.2, z0 - 3.2); s.rotation.z = -sg * 0.36; }
      block(b - .3, b + .3, 0, h, z0 - 3.4, z0, M.white);
      block(lo, hi, h - 0.4, h, z0 - 3.4, z0, M.roofTeal, { collide: false });
    }
    const arch = add(new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.45, 8, 32, Math.PI), M.col)); arch.position.set(cx, h + 0.3, (z0 + z1) / 2); arch.castShadow = true;
    // 司令台 (rostrum): stage with steps at both ends, canopy, flag
    block(cx - 5, cx + 5, 0, 1.2, z0 - 7, z0 - 3.4, M.white); block(cx - 5.6, cx + 5.6, 3.9, 4.2, z0 - 7.4, z0 - 3.4, M.white, { collide: false });
    for (const x of [cx - 4.8, cx + 4.8]) block(x - .15, x + .15, 1.2, 3.9, z0 - 7, z0 - 6.7, M.white);
    for (const sg of [-1, 1]) {
      for (let s = 0; s < 7; s++) { const e = cx + sg * 5, f = e + sg * 3 * (1 - s / 7); block(Math.min(e, f), Math.max(e, f), 1.2 * s / 7, 1.2 * (s + 1) / 7, z0 - 6.6, z0 - 4, M.concrete, { collide: false }); }
      ramp(sg > 0 ? cx + 5 : cx - 8, sg > 0 ? cx + 8 : cx - 5, z0 - 6.6, z0 - 4, 1.2, -sg);
    }
    block(cx - .05, cx + .05, 4.2, 13, z0 - 7, z0 - 6.9, M.pole, { collide: false });
    plane(1.8, 1.2, new THREE.MeshStandardMaterial({ map: flagTex(), side: THREE.DoubleSide }), V(cx + 0.95, 12.2, z0 - 6.95));
    label('晴　峰　樓', 7, 1.1, V(cx, FL * 3 + 0.3, z1 + 0.78), 0, { color: '#8a6a2a' });
    block(cx - 3, cx + 3, 3, 3.3, z1, z1 + 2.6, M.white, { collide: false }); block(cx - 1.6, cx + 1.6, 0, 2.8, z1 + 0.04, z1 + 0.1, M.dark, { collide: false });
  }

  buildGym({ add, block, plane, flat, M, std }, phys, info);                                                    // 01 活動中心

  // ------------------------------------------------------------ the other buildings: basic blocks with windows, floor bands and a name
  for (const b of BUILDINGS) {
    if (b.kind !== 'basic') continue;
    const style = b.wall || 'white', wallM = M[style], h = b.floors * FL + 0.7;
    rectsOf(b).forEach((r, i) => {
      const [x0, x1, z0, z1] = r;
      block(x0, x1, 0, h, z0, z1, wallM);
      for (const s of ['n', 's', 'e', 'w']) facade(s, r, 0.2, h - 0.5, style);
      for (let k = 1; k < b.floors; k++) block(x0 - 0.45, x1 + 0.45, k * FL - 0.15, k * FL + 0.25, z0 - 0.45, z1 + 0.45, wallM, { collide: false });
      block(x0 - 0.4, x1 + 0.4, h, h + 0.4, z0 - 0.4, z1 + 0.4, style === 'metal' ? M.roofTeal : M.roofGrey, { collide: false });
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (b.floors > 1 && x1 - x0 > 12 && z1 - z0 > 12) block(mx - 2.5, mx + 2.5, h + .4, h + 2.8, mz - 2, mz + 2, wallM, { collide: false });
      if (i) return;
      onFace(b.side, r, b.name, b.name.length * 1.25, 1.25, b.floors > 1 ? FL + 1.35 : 3.2, { color: '#20305a', bg: 'rgba(250,250,246,.92)' });
      // door + canopy under the name
      const ns = b.side === 'n' || b.side === 's', o = b.side === 's' || b.side === 'e' ? 1 : -1, e = { s: z1, n: z0, e: x1, w: x0 }[b.side], lo = Math.min(e, e + o * 1.8), hi = Math.max(e, e + o * 1.8);
      if (ns) { block(mx - 1.4, mx + 1.4, 0, 2.5, e - .07, e + .07, M.dark, { collide: false }); block(mx - 2.4, mx + 2.4, 2.6, 2.75, lo, hi, M.col, { collide: false }); }
      else { block(e - .07, e + .07, 0, 2.5, mz - 1.4, mz + 1.4, M.dark, { collide: false }); block(lo, hi, 2.6, 2.75, mz - 2.4, mz + 2.4, M.col, { collide: false }); }
    });
  }

  // ------------------------------------------------------------ 操場: oval + 100 m straight
  {
    const { cx, cz, R, half, lanes, lane, straight } = TRACK;
    const path = (p, q) => { p.absarc(cx, -(cz - half), q, 0, Math.PI, false); p.absarc(cx, -(cz + half), q, Math.PI, Math.PI * 2, false); p.closePath(); return p; };
    const oval = (r, r0) => { const s = path(new THREE.Shape(), r); if (r0) s.holes.push(path(new THREE.Path(), r0)); return new THREE.ShapeGeometry(s, 40); };
    flat(...straight, M.trackRed, 3); ground(oval(R), M.trackRed, 3); ground(oval(R - lanes * lane), M.grass, 4);
    for (let k = 0; k <= lanes; k++) { const r = R - k * lane; ground(oval(r, r - 0.06), M.line, 5); }
    const w = (straight[1] - straight[0]) / 6;
    for (let k = 0; k <= 6; k++) flat(straight[0] + k * w - .03, straight[0] + k * w + .03, straight[2] + 4, straight[3], M.line, 5);
    for (const z of [straight[3] - 2, straight[2] + 4]) flat(straight[0], straight[1], z, z + .1, M.line, 5);
    flat(cx - R, cx - R + lanes * lane, cz - .05, cz + .05, M.line, 5);
    for (const z of [cz - 15, cz + 15]) { for (const x of [cx - 2.5, cx + 2.5]) block(x - .05, x + .05, 0, 2, z - .05, z + .05, M.col); block(cx - 2.5, cx + 2.5, 1.95, 2.05, z - .05, z + .05, M.col, { collide: false }); }
  }

  // ------------------------------------------------------------ 綜合球場: three basketball courts + two volleyball courts
  {
    const red = std({ color: 0xbf5242, roughness: 0.95 }), blue = std({ color: 0x3f74a8, roughness: 0.95 }), [sx0, sx1, sz0, sz1] = SPORTS;
    flat(sx0, sx1, sz0, sz1, red, 2);
    const L = (a, b, c, d) => flat(a, b, c, d, M.line, 5), steel = std({ color: 0x2c5aa0, metalness: 0.4 });
    const boardM = std({ color: 0xf4f4f4, transparent: true, opacity: 0.85 }), ringM = std({ color: 0xe0521f, metalness: 0.5 }), netM = new THREE.MeshStandardMaterial({ color: 0xffffff, wireframe: true });
    info.hoops = [];
    for (const { x0, x1, z } of HOOP_COURTS) {
      const a = z - 4.6, b = z + 4.6, mx = (x0 + x1) / 2;
      L(x0, x1, a, a + .07); L(x0, x1, b - .07, b); L(x0, x0 + .07, a, b); L(x1 - .07, x1, a, b); L(mx - .035, mx + .035, a, b); disc(mx, z, 1.5, M.line, 5, 1.43);
      for (const [xs, dir] of [[x0, 1], [x1, -1]]) {
        const k0 = Math.min(xs, xs + dir * 4.6), k1 = Math.max(xs, xs + dir * 4.6), px = xs - dir * 0.6, bx = xs + dir * 0.62, rx = bx + dir * 0.28;
        flat(k0, k1, z - 1.9, z + 1.9, blue, 4); L(k0, k1, z - 1.9, z - 1.83); L(k0, k1, z + 1.83, z + 1.9); L(xs + dir * 4.6 - .035, xs + dir * 4.6 + .035, z - 1.9, z + 1.9);
        block(px - .1, px + .1, 0, 3.4, z - .1, z + .1, steel); block(Math.min(px, bx), Math.max(px, bx), 3.2, 3.32, z - .06, z + .06, steel, { collide: false });
        block(bx - .03, bx + .03, 2.9, 3.95, z - .9, z + .9, boardM);
        const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.012, 6, 24), ringM)); ring.rotation.x = Math.PI / 2; ring.position.set(rx, 3.05, z);
        const net = add(new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.15, 0.4, 12, 1, true), netM)); net.position.set(rx, 2.85, z);
        const hp = V(rx, 3.05, z); hp.dir = V(dir, 0, 0); info.hoops.push(hp);
      }
    }
    for (const [a, b] of [[87, 93], [95, 101]]) { const c = Z(1104), d = Z(1172); L(a, b, c, c + .06); L(a, b, d - .06, d); L(a, a + .06, c, d); L(b - .06, b, c, d); L(a, b, (c + d) / 2 - .03, (c + d) / 2 + .03); }
    for (let z = sz0; z < sz1; z += 5) block(sx1 + .6, sx1 + .7, 0, 4, z - .05, z + .05, M.pole);              // fence posts
  }

  // ------------------------------------------------------------ 圓環, 花卉實習場, 勵志亭, farm corner, bike shed, parking
  {
    const kerb = std({ color: 0xd8d4cc }), hedge = std({ color: 0x4c7a36, roughness: 0.95 }), red = std({ color: 0xa8442f, roughness: 0.95 }), flower = std({ color: 0xd9548a, roughness: 0.9 }), stone = std({ color: 0x9a9a94 });
    const ringWall = (cx, cz, R, h, mat, n) => {
      const L = 2 * R * Math.sin(Math.PI / n) + 0.08;
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, m = block(-L / 2, L / 2, 0, h, -.18, .18, mat, { collide: false }); m.position.set(cx + Math.cos(a) * R, h / 2, cz + Math.sin(a) * R); m.rotation.y = -a + Math.PI / 2; phys.addStaticBox(L / 2, h / 2, .18, m.position, m.rotation.y); }
    };
    const { x, z, r } = CIRCLE;
    disc(x, z, r, M.grass, 4); ringWall(x, z, r, 0.4, kerb, 24); ringWall(x, z, 3.2, 0.7, hedge, 14);
    const rock = add(new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), stone)); rock.scale.set(1.4, 1.4, .45); rock.position.set(x, 1.3, z); rock.castShadow = true;
    phys.addStaticBox(1.3, 1.3, .5, { x, y: 1.3, z }); label('誠毅勤樸', 1.8, .5, V(x, 1.4, z + .53), 0, { color: '#b3261e' });
    const F = FLOWER;
    disc(F.x, F.z, F.r + 1, M.pavers, 4); ringWall(F.x, F.z, F.r, 0.45, hedge, 22); ringWall(F.x, F.z, 4.4, 0.4, red, 16); disc(F.x, F.z, 4, flower, 5); ringWall(F.x, F.z, 1.8, 0.5, red, 10);
    // 勵志亭
    const P = PAVILION;
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, px = P.x + Math.cos(a) * 2.2, pz = P.z + Math.sin(a) * 2.2; block(px - .12, px + .12, 0, 2.8, pz - .12, pz + .12, red); }
    const rt = M.roof.clone(); rt.needsUpdate = true; rt.repeat.set(4, 2);
    const cone = add(new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.7, 6), std({ map: rt }))); cone.position.set(P.x, 3.6, P.z); cone.castShadow = true;
    disc(P.x, P.z, 3, M.plaza, 4); block(P.x - .5, P.x + .5, 0, .7, P.z - .5, P.z + .5, stone);
    label('勵志亭', 1.4, .45, V(P.x, 2.6, P.z + 2.4), 0, { bg: 'rgba(250,245,230,.95)' });
    // 溫室 / 網室 / vegetable rows
    const gh = std({ color: 0xcfe6ea, transparent: true, opacity: 0.45, roughness: 0.2 }), nt = std({ color: 0x3f4a44, transparent: true, opacity: 0.55 });
    for (const [n, m, h] of [['溫室', gh, 3.4], ['網室', nt, 2.8]]) { const q = bld(n)[0]; block(q[0], q[1], 0, h, q[2], q[3], m, { shadow: false }); label(n, 1.6, .6, V((q[0] + q[1]) / 2, 2, q[3] + .06), 0, { bg: 'rgba(250,250,246,.9)' }); }
    const soil = std({ color: 0x6b4a32, roughness: 1 }), veg = std({ color: 0x5f9a3a, roughness: 0.95 });
    for (let k = 0; k < 3; k++) { const vx = X(352 + k * 14); flat(vx - .8, vx + .8, Z(690), Z(880), soil, 3); block(vx - .35, vx + .35, 0, .35, Z(692), Z(878), veg, { collide: false }); }
    // 車棚
    const s = bld('車棚')[0];
    block(s[0], s[1], 2.7, 2.85, s[2], s[3], M.roofGrey, { collide: false });
    for (const px of [s[0] + .2, s[1] - .2]) for (let pz = s[2] + .5; pz < s[3]; pz += 4.6) block(px - .08, px + .08, 0, 2.7, pz - .08, pz + .08, M.pole);
    flat(...s, M.asphalt, 3); onFace('w', s, '車棚', 2.2, .7, 2.3, { bg: 'rgba(250,250,246,.95)' });
    // parked cars, parking bays, P signs
    const [a, b, c, d] = PARKING, bw = (b - a) / 6;
    for (let i = 0; i <= 6; i++) flat(a + i * bw - .05, a + i * bw + .05, c, d, M.line, 5);
    [0x1d1f22, 0xe9e9e9, 0x2b2e33, 0xcfd3d6, 0xf2f2f2, 0x35506f].forEach((col, i) => parkedCar(block, a + (i + .5) * bw, (c + d) / 2, col, M));
    const pm = new THREE.MeshBasicMaterial({ map: T.textLabel('P', { color: '#fff', bg: '#1f3f9a', font: 'bold 110px Arial', w: 128, h: 128 }) });
    for (const [px, py] of [[640, 1410], [484, 1079], [590, 457], [590, 689], [1245, 293]]) { block(X(px) - .04, X(px) + .04, 0, 2.7, Z(py) - .04, Z(py) + .04, M.pole); plane(.7, .7, pm, V(X(px), 2.4, Z(py) + .06)); }
    // you-are-here board by the drive (the guide map marks this spot 目前位置)
    const bx = X(745), bz = Z(1412), mt = new THREE.CanvasTexture(mapCanvas(4)); mt.colorSpace = THREE.SRGBColorSpace; mt.anisotropy = 4;
    block(bx - 1.5, bx + 1.5, .5, 3.5, bz - .1, bz, std({ color: 0x2f5a3c })); plane(2.7, 2.7, new THREE.MeshBasicMaterial({ map: mt }), V(bx, 2, bz + .02));
  }

  // ------------------------------------------------------------ trees, palms, hedges
  buildPalms(scene, phys, PALMS);
  buildTrees(scene, phys, TREES);
  const hedge = std({ color: 0x4c7a36, roughness: 0.95 });
  for (let z = -12; z < 5; z += 6) block(8.3, 9.3, 0, 0.7, z, z + 4.8, hedge);
  for (let z = -33; z < 6; z += 6.4) block(26.9, 27.8, 0, 0.7, z, z + 5, hedge);
  for (const [x, z, r] of [[1.5, 19.5, 0.35], [2.4, 20.1, 0.28], [3.2, 19.6, 0.3], [-1.5, 20.2, 0.42]]) {
    const s = add(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), M.col)); s.scale.y = 0.6; s.position.set(x, r * 0.5, z); s.castShadow = true; phys.addStaticBox(r, r * 0.6, r, s.position);
  }

  // ------------------------------------------------------------ the gate
  block(-2, 9.5, 0, 2.3, GZ - 0.35, GZ + 0.35, M.white);
  plane(11, 1.7, std({ map: T.schoolSign(), roughness: 0.6 }), V(3.75, 1.3, GZ + 0.37));
  gableRoof(scene, -2.3, 9.8, 2.3, GZ, 1.3, 0.55, M.roof);
  block(-2, 9.5, 0, 0.35, GZ + 0.35, GZ + 0.7, std({ color: 0x8a8a86 }));
  block(5.4, 5.7, 0, 5.6, GZ - 1.4, GZ - 1.1, M.dark); block(4, 7.1, 4.0, 6.6, GZ - 1.45, GZ - 1.2, M.dark, { collide: false });
  plane(2.9, 2.4, new THREE.MeshBasicMaterial({ map: T.ledBoard() }), V(5.55, 5.3, GZ - 1.17));
  block(9.5, 14.6, 0, 1.4, GZ - 0.1, GZ + 0.1, std({ map: T.gateMural() }));                 // mural sliding gate, half open
  const tx0 = 23.6, tx1 = 27, tz0 = GZ - 1.7, tz1 = GZ + 1.7, tcx = (tx0 + tx1) / 2;
  for (const x of [tx0, tx1 - 0.6]) for (const z of [tz0, tz1 - 0.6]) block(x, x + 0.6, 0, 11, z, z + 0.6, M.white);
  block(tx0, tx1, 4.6, 8.4, tz0, tz1, M.white);
  const panel = std({ color: 0xc8c8c2 });
  for (const dx of [-0.45, 0.45]) for (const dy of [-0.45, 0.45]) plane(0.7, 0.7, panel, V(tcx + dx, 6.6 + dy, tz1 + 0.03));
  block(tx0 - 0.25, tx1 + 0.25, 10.8, 11.25, tz0 - 0.25, tz1 + 0.25, M.white, { collide: false });
  const pr = M.roof.clone(); pr.needsUpdate = true; pr.repeat.set(3, 2);
  const pyr = add(new THREE.Mesh(new THREE.ConeGeometry(2.9, 2.3, 4), std({ map: pr }))); pyr.rotation.y = Math.PI / 4; pyr.position.set(tcx, 12.4, GZ); pyr.castShadow = true;
  const fin = add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), std({ color: 0x8a2b22 }))); fin.position.set(tcx, 13.6, GZ);
  block(tx1, 34, 0, 3.0, GZ - 1.6, GZ + 1.6, M.white);                                       // 傳達室
  plane(4.5, 1.3, std({ map: T.windowsTex(4, 1, { wall: '#f2f1ec' }) }), V(30.5, 1.8, GZ + 1.63)); label('傳達室', 1.6, .5, V(30.5, 2.75, GZ + 1.64), 0);
  gableRoof(scene, tx0 - 1.2, 34.4, 3.0, GZ, 4.4, 0.9, M.roof);

  // ------------------------------------------------------------ boundary: low wall with red cap + invisible barrier
  const cap = std({ color: 0x9c3a2e });
  const fence = (ax, az, bx, bz, visible = true) => {
    const L = Math.hypot(bx - ax, bz - az), rot = -Math.atan2(bz - az, bx - ax), x = (ax + bx) / 2, z = (az + bz) / 2;
    if (visible) for (const [y0, y1, w, m] of [[0, 1.9, 0.3, M.white], [1.9, 2.05, 0.5, cap]]) { const b = block(-L / 2, L / 2, y0, y1, -w / 2, w / 2, m, { collide: false }); b.position.set(x, (y0 + y1) / 2, z); b.rotation.y = rot; }
    phys.addStaticBox(L / 2, 4, 0.25, { x, y: 4, z }, rot);
  };
  for (let i = 0; i < BOUNDS.length - 1; i++) fence(...BOUNDS[i], ...BOUNDS[i + 1]);
  fence(-57, GZ, -2, GZ); fence(34, GZ, 112, GZ);
  fence(-60, 63, 115, 63, false); fence(-60, GZ, -60, 63, false); fence(115, GZ, 115, 63, false);
  // traffic lights + green road sign outside the gate (校門.png)
  for (const [x, z] of [[-6, 48.6], [36, 48.6]]) {
    block(x - 0.1, x + 0.1, 0, 5.2, z - 0.1, z + 0.1, M.pole); block(x - 0.05, x + 0.05, 5.0, 5.1, z - 0.05, z + 3, M.pole, { collide: false });
    block(x - 0.15, x + 0.15, 4.6, 5.0, z + 2.4, z + 3.2, M.dark, { collide: false });
    const red = add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 }))); red.position.set(x, 4.8, z + 3.22);
  }
  block(38.4, 38.55, 0, 4.4, 47.2, 47.35, M.pole); plane(0.8, 1.9, new THREE.MeshBasicMaterial({ map: signTex() }), V(38.48, 3.4, 47.38));

  townhouses(add, block);
  mergeStatic(scene, added);
  outdoorProps(phys, scene, info);
  mountains(scene);
  info.campus = { gate: V(18, 0, GZ), avenue: 18 };
  // close to the classroom: places classmates stroll to in the break; ridePoints: the whole campus
  info.campusPoints = [V(18, 0, -20), V(18, 0, 0), V(17, 0, 20), V(18, 0, 36), V(9.2, 0, 11.2), V(31, 0, 9.5), V(17, 0, -32)];
  info.ridePoints = [...info.campusPoints, V(21.8, 0, -32), V(-22, 0, -44), V(-23, 0, -100), V(66, 0, -44), V(48, 0, -80), V(70, 0, -120), V(-30, 0, 28), V(88, 0, 24)];
  // where students of other classes hang around: [x0, x1, z0, z1, weight]
  info.hangouts = [[15.5, 21, -30, 8, 5], [11, 33, 12, 42, 4], [84, 104, -50, -20, 3], [12, 46, -90, -80, 1.5], [32, 55, -46, -38, 2], [-1, 10, -46, -38, 1]];
}

function parkedCar(block, x, z, col, M) {
  const b = std({ color: col, roughness: 0.3, metalness: 0.4 }), g = std({ color: 0x20282e, roughness: 0.15 });
  block(x - .85, x + .85, .35, .85, z - 2.1, z + 2.1, b); block(x - .72, x + .72, .85, 1.4, z - 1.2, z + 1.1, g); block(x - .7, x + .7, 1.4, 1.46, z - .9, z + .8, b, { collide: false });
  for (const sx of [-.8, .8]) for (const sz of [-1.35, 1.35]) block(x + sx - .1, x + sx + .1, 0, .62, z + sz - .31, z + sz + .31, M.dark, { collide: false });
}

function flagTex() {
  const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#d0121b'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#0a2a8c'; g.fillRect(0, 0, 48, 32);
  g.fillStyle = '#fff'; g.translate(24, 16);
  for (let k = 0; k < 12; k++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(-2, 0); g.lineTo(0, -12); g.lineTo(2, 0); g.fill(); }
  g.beginPath(); g.arc(0, 0, 5.5, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// broadleaf trees: instanced trunk + lumpy crown
function buildTrees(scene, phys, list) {
  const r = rng(11), lumps = [];
  for (const [x, y, z, s] of [[0, 0, 0, .8], [.5, -.15, .2, .58], [-.45, -.1, .3, .6], [.1, -.1, -.5, .6], [-.1, .45, 0, .55]]) { const g = new THREE.IcosahedronGeometry(s, 1); g.translate(x, y, z); lumps.push(g); }
  const crown = mergeGeometries(lumps), trunk = new THREE.CylinderGeometry(0.16, 0.26, 1, 7); trunk.translate(0, .5, 0);
  const n = list.length, A = new THREE.InstancedMesh(trunk, std({ color: 0x5b4632 }), n), B = new THREE.InstancedMesh(crown, std({ color: 0xffffff, roughness: 0.95 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), col = new THREE.Color();
  list.forEach(([x, z, R], i) => {
    const h = 2.3 + R * 0.75 + r() * 0.7; q.setFromAxisAngle(up, r() * 6.3);
    A.setMatrixAt(i, m.compose(V(x, 0, z), q, V(1, h, 1)));
    B.setMatrixAt(i, m.compose(V(x, h + R * 0.45, z), q, V(R, R * 0.9, R)));
    B.setColorAt(i, col.setHSL(0.26 + r() * 0.05, 0.38 + r() * 0.1, 0.24 + r() * 0.09));
    phys.addStaticBox(0.25, h / 2, 0.25, { x, y: h / 2, z });
  });
  for (const im of [A, B]) { im.castShadow = im.receiveShadow = true; scene.add(im); }
}

function signTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 300; const g = c.getContext('2d');
  g.fillStyle = '#1d8a4a'; g.fillRect(0, 0, 128, 300); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(6, 6, 116, 288);
  g.fillStyle = '#fff'; g.font = 'bold 46px "Microsoft JhengHei"'; g.textAlign = 'center';
  ['市', '立', '霧', '峰', '農', '工'].forEach((ch, i) => g.fillText(ch, i < 2 ? 40 : 88, i < 2 ? 70 + i * 60 : 60 + (i - 2) * 58));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// red tile gable roof: ridge along X at height top+rise, eaves at top, centred on z
function gableRoof(scene, x0, x1, top, zc, depth, rise, roofTex) {
  const w = x1 - x0, half = depth / 2;
  const shape = new THREE.Shape([new THREE.Vector2(-half - 0.2, 0), new THREE.Vector2(half + 0.2, 0), new THREE.Vector2(0, rise)]);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  const t = roofTex.clone(); t.needsUpdate = true; t.repeat.set(0.5, 0.5);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
  m.rotation.y = Math.PI / 2; m.position.set(x0, top, zc);
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
}

// royal palms: instanced trunks + merged frond crowns (alpha-tested leaflet texture)
function buildPalms(scene, phys, spots) {
  const n = spots.length;
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.27, 1, 10, 1); trunkGeo.translate(0, 0.5, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, std({ color: 0x9c9890, roughness: 0.9 }), n);
  const shaftGeo = new THREE.CylinderGeometry(0.19, 0.2, 1.6, 10); shaftGeo.translate(0, 0.8, 0);
  const shafts = new THREE.InstancedMesh(shaftGeo, std({ color: 0x6e8f45 }), n);
  // frond texture
  const c = document.createElement('canvas'); c.width = 64; c.height = 512; const g = c.getContext('2d');
  g.strokeStyle = '#5d7a32'; g.lineWidth = 4; g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 512); g.stroke();
  for (let y = 10; y < 500; y += 7) {
    const L = 30 * Math.sin(Math.PI * (y / 512) * 0.95 + 0.1);
    g.strokeStyle = `rgb(${60 + Math.random() * 30},${110 + Math.random() * 40},${35})`; g.lineWidth = 3;
    g.beginPath(); g.moveTo(32, y); g.lineTo(32 - L, y + 14); g.moveTo(32, y); g.lineTo(32 + L, y + 14); g.stroke();
  }
  const ft = new THREE.CanvasTexture(c); ft.colorSpace = THREE.SRGBColorSpace;
  const fm = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.4, transparent: false, side: THREE.DoubleSide, roughness: 0.8 });
  // one crown = 11 curved strips
  const fronds = [];
  for (let k = 0; k < 11; k++) {
    const len = 3.6 + Math.random() * 0.8, segs = 8, wdt = 0.9;
    const geo = new THREE.PlaneGeometry(wdt, len, 1, segs);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) + len / 2) / len;          // 0 at base .. 1 at tip
      const x = pos.getX(i);
      const up = k < 3 ? 1.4 : 0.6;                       // a few young fronds point up
      pos.setXYZ(i, x * (1 - t * 0.4), Math.sin(t * Math.PI * 0.55) * up - t * t * (k < 3 ? 0.5 : 1.9), t * len);
    }
    geo.computeVertexNormals();
    geo.rotateY((k / 11) * Math.PI * 2 + Math.random() * 0.3);
    fronds.push(geo);
  }
  const crownGeo = mergeGeometries(fronds); crownGeo.translate(0, 0, 0);
  const crowns = new THREE.InstancedMesh(crownGeo, fm, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  spots.forEach(([x, z], i) => {
    const h = 10 + Math.random() * 3.5, lean = (Math.random() - .5) * 0.05;
    q.setFromEuler(new THREE.Euler(lean, Math.random() * 6, lean));
    trunks.setMatrixAt(i, m4.compose(p.set(x, 0, z), q, s.set(1, h, 1)));
    shafts.setMatrixAt(i, m4.compose(p.set(x, h, z), q, s.set(1, 1, 1)));
    crowns.setMatrixAt(i, m4.compose(p.set(x, h + 1.5, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6), s.set(1, 1, 1)));
    phys.addStaticBox(0.25, h / 2, 0.25, { x, y: h / 2, z });
  });
  for (const im of [trunks, shafts, crowns]) { im.castShadow = true; im.receiveShadow = true; scene.add(im); }
}

// merge plain static meshes that share a material into one mesh each (cuts ~400 draw calls)
export function mergeStatic(scene, list) {
  const byMat = new Map();
  for (const m of list) {
    if (!m.isMesh || m.isInstancedMesh || m.children.length || Array.isArray(m.material) || m.parent !== scene) continue;
    const k = m.material.uuid + (m.castShadow ? 's' : '');
    if (!byMat.has(k)) byMat.set(k, []);
    byMat.get(k).push(m);
  }
  for (const ms of byMat.values()) {
    if (ms.length < 2) continue;
    const geos = ms.map((m) => {
      m.updateMatrixWorld(true);
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrixWorld);
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      return g;
    });
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    const mm = new THREE.Mesh(merged, ms[0].material);
    mm.castShadow = ms[0].castShadow; mm.receiveShadow = true;
    scene.add(mm);
    for (const m of ms) { scene.remove(m); m.geometry.dispose(); }
  }
}

// things outside to knock over, pick up and throw
function outdoorProps(phys, scene, info) {
  const M = (c, o = {}) => std({ color: c, ...o });
  const metal = M(0x2b2b2b, { metalness: 0.6, roughness: 0.4 }), tyre = M(0x151515);
  // vending machine by the 向陽樓 entrance: E for a drink (heals); smash it and cans spill out
  {
    const g = new THREE.Group();
    const red = M(0xc8262e, { roughness: 0.5 }), face = new THREE.MeshStandardMaterial({ map: T.vendingFront(), roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.18, emissiveMap: T.vendingFront() });
    g.add(box(0.95, 1.85, 0.78, red, 0, 0.925, 0));
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.76), face); f.position.set(0, 0.95, 0.392); g.add(f);
    g.position.set(6.6, 0, 15.0);
    const vp = phys.addProp(g, { mass: 260, kind: 'vending', name: '販賣機', breakable: 60, hp: 3 });
    vp.vendFront = new THREE.Vector3(6.6, 0, 15.9);
  }
  // 合作社: a stall against the front wall of 向陽樓 (the use key opens the shop)
  {
    const X = 2.2, Z = 14.95, g = new THREE.Group(), wood = M(0xa9743f), white = M(0xf1ede2), goods = [0xd23a3a, 0xf0b428, 0x2f9a5a, 0x2c6fbf, 0xe87a2a, 0xffffff].map((c) => M(c));
    g.add(box(2.6, 0.95, 0.6, wood, 0, 0.475, 0.3)); g.add(box(2.7, 0.05, 0.7, white, 0, 0.97, 0.3)); g.add(box(2.6, 2.3, 0.08, white, 0, 1.15, -0.55));
    for (const y of [1.25, 1.65]) { g.add(box(2.4, 0.04, 0.26, wood, 0, y, -0.38)); for (let i = 0; i < 9; i++) g.add(box(0.14, 0.17 + (i * 7 % 5) * 0.02, 0.12, goods[(i * 5 + Math.round(y * 10)) % 6], -1.05 + i * 0.26, y + 0.12, -0.36)); }
    for (let i = 0; i < 5; i++) g.add(box(0.2, 0.1, 0.16, goods[i % 6], -1 + i * 0.36, 1.05, 0.35));
    for (const x of [-1.28, 1.28]) g.add(box(0.07, 2.45, 0.07, white, x, 1.225, 0.75));
    const red = M(0xd8342c); for (let i = 0; i < 9; i++) { const s = box(0.3, 0.03, 1.55, i % 2 ? white : red, -1.2 + i * 0.3, 2.42, 0.2); s.rotation.x = 0.16; g.add(s); }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), new THREE.MeshStandardMaterial({ map: T.textLabel('合作社', { font: 'bold 90px "Microsoft JhengHei"', color: '#ffffff', bg: '#1d6b3a' }), roughness: 0.6 })); sign.position.set(0, 2.02, 0.98); g.add(sign);
    g.position.set(X, 0, Z); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); scene.add(g);
    phys.addStaticBox(1.35, 1.2, 0.6, new THREE.Vector3(X, 1.2, Z)); info.shop = new THREE.Vector3(X, 0, Z + 1.35);
  }
  // bicycles: racks inside the gate, beside 向陽樓, by 晴峰樓 and in the 車棚
  const bikeCols = [0x2c6fbf, 0xd23a3a, 0x2f9a5a, 0xeeeeee, 0x222222, 0xe8b02a].map((c) => M(c, { metalness: 0.4, roughness: 0.5 })), ghost = new THREE.MeshBasicMaterial({ visible: false });
  const bike = (x, z, rot, i) => {
    const g = new THREE.Group(), fr = bikeCols[i % bikeCols.length];
    for (const wz of [-0.52, 0.52]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.03, 6, 18), tyre); w.rotation.y = Math.PI / 2; w.position.set(0, 0.33, wz); w.castShadow = true; g.add(w); }
    g.add(box(0.05, 0.05, 1.0, fr, 0, 0.62, 0));            // top tube
    const down = box(0.05, 0.05, 0.75, fr, 0, 0.47, 0.18); down.rotation.x = 0.55; g.add(down);
    g.add(box(0.05, 0.4, 0.05, fr, 0, 0.55, -0.25));          // seat tube
    g.add(box(0.12, 0.04, 0.22, metal, 0, 0.78, -0.28));      // saddle
    g.add(box(0.5, 0.03, 0.03, metal, 0, 0.92, 0.45));        // handlebar
    g.add(box(0.04, 0.34, 0.04, fr, 0, 0.75, 0.45));
    g.add(box(0.06, 0.62, 1.1, ghost, 0, 0.33, 0));           // wheels' collision volume
    g.position.set(x, 0, z); g.rotation.y = rot;
    phys.addProp(g, { mass: 11, kind: 'bike', name: '腳踏車', breakable: 9, hp: 2, pickable: true, damage: 28 });
  };
  for (let i = 0; i < 6; i++) bike(0.6 + i * 0.8, GZ - 3.4, 0.12, i);
  for (let i = 0; i < 4; i++) bike(11.8 + i * 0.8, 12, Math.PI, i + 2);
  for (let i = 0; i < 4; i++) bike(8 + i * 0.8, -47, 0.1, i + 1);
  for (let i = 0; i < 8; i++) bike(94.6, 14 + i * 1.0, Math.PI / 2, i);
  // scooters: outside the gate, in the yard, in the 車棚
  const scCols = [0xe8e8e8, 0x3a3a3a, 0xc8342c, 0x5aa0d8, 0xf0c13a, 0x777777].map((c) => M(c, { roughness: 0.35, metalness: 0.2 })), seatM = M(0x1d1d1d);
  const scooter = (x, z, rot, i) => {
    const g = new THREE.Group(), body = scCols[i % scCols.length];
    g.add(box(0.36, 0.42, 1.05, body, 0, 0.48, -0.1)); g.add(box(0.3, 0.12, 0.6, seatM, 0, 0.75, -0.2)); g.add(box(0.3, 0.7, 0.2, body, 0, 0.6, 0.52));
    g.add(box(0.62, 0.05, 0.05, metal, 0, 1.0, 0.56)); g.add(box(0.12, 0.38, 0.38, tyre, 0, 0.19, 0.62)); g.add(box(0.12, 0.38, 0.38, tyre, 0, 0.19, -0.55));
    g.position.set(x, 0, z); g.rotation.y = rot;
    phys.addProp(g, { mass: 95, kind: 'scooter', name: '機車', breakable: 40, hp: 4 });
  };
  for (let i = 0; i < 5; i++) scooter(-1 + i * 1.15, GZ + 2, 0.08, i);
  for (let i = 0; i < 3; i++) scooter(32.4, 13 + i * 1.2, -Math.PI / 2, i + 2);
  for (let i = 0; i < 6; i++) scooter(102.6, 14 + i * 1.4, -Math.PI / 2, i);
  // potted plants along the avenue & plaza
  const pot = M(0xb5643c), plant = M(0x3f7a33, { roughness: 0.95 });
  for (const [x, z] of [[28.2, 8.2], [35.2, 23.2], [35.2, 31.4], [26, -47.5], [38, -47.5], [10.2, 7.4], [26, 8.2]]) {
    const g = new THREE.Group();
    g.add(box(0.55, 0.5, 0.55, pot, 0, 0.25, 0));
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), plant); b.position.y = 0.85; b.castShadow = true; g.add(b);
    g.position.set(x, 0, z);
    phys.addProp(g, { mass: 25, kind: 'pot', name: '盆栽', breakable: 6, hp: 1 });
  }
  // outdoor bins + traffic cones
  for (const [x, z, c] of [[11.2, 9.2, 0x2f7d3a], [35, 22, 0x3c7fbf], [11.4, 42.5, 0x2f7d3a], [83.5, -20, 0x3c7fbf], [47, -71, 0x2f7d3a], [41, -47, 0x3c7fbf]]) {
    const g = new THREE.Group(); g.add(box(0.45, 0.8, 0.45, M(c), 0, 0.4, 0)); g.add(box(0.5, 0.06, 0.5, M(0x222222), 0, 0.83, 0));
    g.position.set(x, 0, z); phys.addProp(g, { mass: 4, kind: 'trash', name: '垃圾桶', pickable: true, damage: 14 });
  }
  const cone = M(0xff6a1a), stripe = M(0xf6f6f6);
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    g.add(box(0.36, 0.04, 0.36, cone, 0, 0.02, 0));
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.6, 12), cone); c.position.y = 0.32; c.castShadow = true; c.userData.half = new THREE.Vector3(0.1, 0.3, 0.1); g.add(c);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.1, 12), stripe); r.position.y = 0.36; g.add(r);
    g.position.set(15.5 + i * 1.8, 0, 33);
    phys.addProp(g, { mass: 1, kind: 'cone', name: '三角錐', pickable: true, damage: 7 });
  }
}

// 透天厝 rows outside the campus walls: narrow 3-5 storey houses, each with its own facade colour
function townhouses(add, block) {
  const cols = ['#e9e3d6', '#d9d2c4', '#cfd8dc', '#efe0c8', '#d8c7b3', '#e4e4e4', '#c9c2b8', '#dfe8e0'];
  const facades = cols.map((c) => std({ map: T.windowsTex(2, 4, { wall: c, frame: '#9aa0a4', glass: '#4d5a61' }), roughness: 0.8 }));
  const sides = cols.map((c) => std({ color: c })), shopM = std({ color: 0x2b2b2b });
  const awn = [0x3b6fb6, 0xc23b32, 0x2f8a4e, 0xd9a13a, 0x777777].map((c) => std({ color: c }));
  let k = 0;
  const row = (x0, x1, z, facing) => {          // facing: +1 => front faces +Z, -1 => faces -Z
    for (let x = x0; x < x1; k++) {
      const w = 4 + (k * 7 % 3), floors = 3 + (k * 5 % 3), h = floors * 3.3, d = 12, zf = z, zb = z - facing * d;
      block(x, x + w - 0.1, 0, h, Math.min(zf, zb), Math.max(zf, zb), sides[k % sides.length], { collide: false });
      const front = add(new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, h - 3.3), facades[k % facades.length]));
      front.position.set(x + w / 2, 3.3 + (h - 3.3) / 2, zf + facing * 0.05); front.rotation.y = facing > 0 ? 0 : Math.PI;
      const shop = add(new THREE.Mesh(new THREE.PlaneGeometry(w - 0.7, 2.6), shopM)); shop.position.set(x + w / 2, 1.3, zf + facing * 0.05); shop.rotation.y = front.rotation.y;
      block(x + 0.1, x + w - 0.2, 2.9, 3.0, Math.min(zf, zf + facing * 1.2), Math.max(zf, zf + facing * 1.2), awn[k % awn.length], { collide: false });
      x += w;
    }
  };
  row(-100, 132, 64, -1);                       // across the road from the gate, facing the school
  row(-105, 112, -175, 1);                      // north of the campus
  const win = cols.map((c) => std({ map: T.windowsTex(3, 3, { wall: c, frame: '#9aa0a4', glass: '#4d5a61' }), roughness: 0.85 }));
  let j = 0; const tower = (x, z) => { block(x, x + 12, 0, 9 + (j * 5 % 9), z, z + 11, win[j++ % 8], { collide: false }); };
  for (let z = -165; z < 40; z += 14) tower(118, z);
  for (let z = -165; z < -85; z += 14) tower(-124, z);
  for (let z = -30; z < 40; z += 14) { tower(-75, z); tower(-96, z); }
  for (const [x, z] of [[-116, -66], [-112, -50], [-97, -46]]) tower(x, z);
}

// low blue-grey hills on the horizon (霧峰 sits against the foothills to the east)
function mountains(scene) {
  const segs = 160, R = 330;
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const east = Math.max(0, Math.cos(a - 0.2));            // higher to the east (+X)
    const n = Math.sin(a * 7) * 0.5 + Math.sin(a * 13 + 1) * 0.3 + Math.sin(a * 29 + 2) * 0.2;
    const h = 18 + east * 78 + n * (14 + east * 25);
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    pos.push(x, -2, z, x * 1.02, h, z * 1.02);
    if (i < segs) { const b = i * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const cols = [];
  for (let i = 0; i <= segs; i++) cols.push(0.12, 0.19, 0.15, 0.17, 0.24, 0.29);
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  m.position.set(5, 0, -58);
  scene.add(m);
}
