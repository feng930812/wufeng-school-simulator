// 向陽樓, laid out from 教室配置圖: five floors, an open corridor along the east side, a staircase and toilets at both ends, the lift at the north end.
// Our classroom 電子三甲 (classroom.js) is on 4F between 電子三乙 and 食加三, which are open rooms too; the other rooms have closed doors.
// Every floor is the same strip of rooms from south (gate side) to north. via() tells people how to walk between the floors.
import * as THREE from 'three';
import * as T from './textures.js';
import { inQF, qfNav, floorName as qfFloor } from './qingfeng.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), FL = 3.6, wx = -4.8, ex = 7.45, WALL = 4.65;      // WALL: corridor side of the rooms
export const XY = { x0: wx, x1: ex, N: -42.7, S: 24.7, HALL: -14.4, STEPS: -32.7, TOP: 18.2, FL, Y4: 10.8 };
const { N, S, HALL, STEPS, TOP, Y4 } = XY;
// stair cores: zu = middle of the flight that goes up from a floor, zd = the one that arrives from below
const CORES = [{ z0: 19.5, z1: S, zu: 23.35, zd: 20.85 }, { z0: N, z1: -38.7, zu: -41.65, zd: -39.75 }];
const XT = WALL, XL = 1.25, XW = -0.6;                                          // top / landing edge / landing end of a flight
const WC = [[15.5, 19.5], [-36.5, STEPS]], LIFT = [-38.7, -36.5];
const R4 = [[5.7, 15.5], [-5.7, 5.7], [-15.5, -5.7], [-20, -15.5], [-26.4, -20], [STEPS, -26.4]];
const strip = (names) => names.map((n, i) => [n, ...R4[i]]);
const FLOORS = [
  [['教務處', 0, 15.5], ['油印室', -4, 0], ['休閒活動室', -9.2, -4], ['晚自習教室', HALL, -9.2]],
  [['輔導室', 5.7, 15.5], ['諮詢室', 0, 5.7], ['教師辦公室', HALL, 0]],
  strip(['園藝二', '機械二甲', '食加二', '國文教學研究室', '機械二乙', '機建三']),
  strip(['電子三乙', '電子三甲', '食加三', '英文教學研究室', '餐管三', '園藝三']),
  strip(['汽車三', '機械三乙', '機械三甲', '數學教學研究室', '電機三乙', '電機三甲']),
];
export const ROOMS4 = { yi: R4[0], jia: R4[1], food: R4[2], staff: R4[3] };     // z ranges of the open rooms on 4F

export function buildXiangyang({ block, plane, flat, label, M, std, facade, ramp }, phys, info) {
  const NC = { collide: false }, tile = std({ map: T.terrazzo(), roughness: 0.5 }); tile.userData.m = 0.6;
  const wallM = std({ color: 0xf1efe8, roughness: 0.9 }), brick = std({ map: T.yellowBricks(), roughness: 0.45 }), ceil = std({ color: 0xf2f1ea, emissive: 0x8c8a82, emissiveIntensity: 0.6 }), lamp = new THREE.MeshBasicMaterial({ color: 0xfffdf2 }); brick.userData.m = 2.2;
  const doorM = std({ color: 0x8b9a8c, roughness: 0.6 }), dark = std({ color: 0x23262b }), steel = std({ color: 0xb9c0c4, metalness: 0.5, roughness: 0.35 }), white = std({ color: 0xf6f7f5, roughness: 0.25 }), green = std({ color: 0x2f6e5c, roughness: 0.5 }), wood = std({ map: T.wood([152, 88, 46]), roughness: 0.6 }), woodL = std({ map: T.wood([186, 138, 86]), roughness: 0.6 });
  const glassM = std({ map: T.windowsTex(4, 1, { wall: '#f1efe8', glass: '#8fb3c4' }), roughness: 0.4 }); glassM.map.wrapS = THREE.RepeatWrapping; const out = std({ map: T.outsideView(), emissive: 0xffffff, emissiveIntensity: 0.4 }); out.emissiveMap = out.map;
  const floorPlane = (a, b, c, d, y, m = tile) => { const p = plane(b - a, d - c, m, V((a + b) / 2, y, (c + d) / 2), 0, -Math.PI / 2), uv = p.geometry.attributes.uv, t = m.userData.m || 1; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (b - a) / t, uv.getY(i) * (d - c) / t); return p; };
  const plate = (t, x, y, z, ry = Math.PI / 2) => label(t, Math.max(0.62, t.length * 0.2 + 0.14), 0.24, V(x, y, z), ry, { color: '#222', bg: '#f7f7f2', font: 'bold 84px "Microsoft JhengHei"' });
  const band = (z0, z1, y) => { if (z1 - z0 < 0.8) return; const p = plane(z1 - z0, 1.2, glassM, V(WALL + 0.012, y + 1.75, (z0 + z1) / 2), Math.PI / 2), uv = p.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.max(1, Math.round((z1 - z0) / 3.2))); };
  const doorsOf = ([, z0, z1]) => (z1 - z0 > 7 ? [z0 + 1.4, z1 - 1.4] : [(z0 + z1) / 2]);

  // ---- rooms
  FLOORS.forEach((list, k) => {
    const y = k * FL;
    for (const r of list) {
      const [name, z0, z1] = r, ours = name === '電子三甲', open = k === 3 && z0 >= -20 && !ours, D = doorsOf(r);
      if (ours) continue;                                                          // classroom.js
      if (!open) {                                                                 // closed: one solid block with painted-on doors and windows
        block(wx, WALL, y, y + FL, z0, z1, M.concrete);
        for (const z of D) { block(WALL, WALL + 0.05, y, y + 2.15, z - 0.5, z + 0.5, doorM, NC); block(WALL + 0.05, WALL + 0.06, y + 1.2, y + 1.8, z - 0.3, z + 0.3, dark, NC); }
        let a = z0 + 0.2; for (const z of [...D, z1 + 0.6]) { band(a, z - 0.7, y); a = z + 0.7; }
      } else {
        block(wx, wx + 0.25, y, y + FL, z0, z1, M.concrete); block(wx, WALL, y, y + FL - 0.25, z0 - 0.09, z0 + 0.09, wallM); block(wx, WALL, y, y + FL - 0.25, z1 - 0.09, z1 + 0.09, wallM);
        let a = z0; for (const z of [...D, z1 + 0.55]) { const b = z - 0.55; if (b > a + 0.05) { block(WALL - 0.15, WALL, y, y + FL - 0.25, a, b, wallM); block(WALL - 0.165, WALL + 0.015, y, y + 1, a, b, brick, NC); band(a + 0.15, b - 0.15, y + 0.15); } if (z < z1) block(WALL - 0.15, WALL, y + 2.2, y + FL - 0.25, z - 0.55, z + 0.55, wallM); a = z + 0.55; }
        for (const z of D) block(WALL + 0.02, WALL + 0.06, y, y + 2.15, z + 0.55, z + 1.5, doorM, NC);
        floorPlane(wx + 0.25, WALL, z0, z1, y + 0.012); plane(WALL - wx, z1 - z0, ceil, V((wx + WALL) / 2, y + FL - 0.27, (z0 + z1) / 2), 0, Math.PI / 2);
        for (let i = 0; i < 4; i++) { const p = plane((z1 - z0) / 4 - 0.4, 1.5, out, V(wx + 0.27, y + 1.75, z0 + (i + 0.5) * (z1 - z0) / 4), Math.PI / 2); void p; } block(wx + 0.25, wx + 0.27, y, y + 1, z0 + .1, z1 - .1, brick, NC);
        for (const x of [-2.4, 2]) for (let z = z0 + 1.6; z < z1 - 1; z += 3.2) block(x - 0.08, x + 0.08, y + FL - 0.33, y + FL - 0.28, z - 0.6, z + 0.6, lamp, NC);
      }
      for (const z of D) plate(name, WALL + 0.07, y + 2.42, z);
    }
  });
  block(wx, WALL, TOP - 0.2, TOP, N, S, M.concrete);                                // roof over the rooms
  // ---- classrooms next door: benches of their own, not to be thrown about
  const desk = (x, z, f = 0) => { const y = Y4; block(x - 0.3, x + 0.3, y + 0.7, y + 0.75, z - 0.22, z + 0.22, wood, NC); for (const s of [-0.26, 0.26]) block(x + s - 0.02, x + s + 0.02, y, y + 0.7, z - 0.18, z + 0.18, dark, NC); block(x - 0.19, x + 0.19, y + 0.42, y + 0.46, z + 0.34, z + 0.7, woodL, NC); block(x - 0.19, x + 0.19, y + 0.46, y + 0.84, z + 0.67, z + 0.7, woodL, NC); block(x - 0.03, x + 0.03, y, y + 0.42, z + 0.49, z + 0.55, dark, NC); phys.addStaticBox(0.3, 0.375, 0.22, { x, y: y + 0.375, z }); phys.addStaticBox(0.18, 0.23, 0.17, { x, y: y + 0.23, z: z + 0.52 }); void f; };
  const board = (z, text) => { const b = std({ map: T.blackboard(text), roughness: 0.9 }); block(-2.3, 2.3, Y4 + 0.93, Y4 + 2.18, z - 0.005, z + 0.03, b, NC); block(-0.5, 0.5, Y4, Y4 + 1.05, z + 0.75, z + 1.2, steel); };
  for (const [[z0, z1], t] of [[ROOMS4.yi, '工業電子'], [ROOMS4.food, '食品加工實習']]) { board(z0 + 0.1, t); for (let r = 0; r < 4; r++) for (const x of [-3.2, -1.9, -0.6, 0.7, 2]) if (!(r === 3 && x === 0.7)) desk(x, z0 + 2.7 + r * 1.5); block(-3.6, 1.2, Y4, Y4 + 1.1, z1 - 0.5, z1 - 0.12, woodL); }
  label('電子三乙　八加九專區', 3.4, 0.42, V(-1, Y4 + 2.1, ROOMS4.yi[1] - 0.1), Math.PI, { color: '#c22', bg: '#f4e7c8', font: 'bold 84px "DFKai-SB","Microsoft JhengHei"' }); label('食品安全　人人有責', 3.4, 0.5, V(-1, Y4 + 2.1, ROOMS4.food[1] - 0.1), Math.PI, { color: '#1d6b3a', bg: '#eaf4dc' });
  {                                                                               // 英文教學研究室: where the teachers of the day wait for their lesson
    const [z0, z1] = ROOMS4.staff, zm = (z0 + z1) / 2; for (const x of [-3.2, -1.2, 0.8]) for (const s of [-1, 1]) { const z = zm + s * 1.45; block(x - 0.7, x + 0.7, Y4 + 0.7, Y4 + 0.75, z - 0.35, z + 0.35, woodL, NC); block(x - 0.66, x + 0.66, Y4, Y4 + 0.7, z - 0.3, z + 0.3, steel); block(x - 0.4, x - 0.15, Y4 + 0.75, Y4 + 0.95, z - 0.15, z + 0.15, green, NC); block(x + 0.1, x + 0.5, Y4 + 0.75, Y4 + 1.08, z - 0.02, z + 0.02, dark, NC); }
    info.staffRoom = [V(-2.2, Y4, zm), V(-0.2, Y4, zm), V(1.8, Y4, zm), V(3.2, Y4, zm + 0.9), V(3.2, Y4, zm - 0.9), V(2.6, Y4, zm + 1.6)];
  }

  // ---- toilets on every floor (the north end of 2F has none): stalls on one side, urinals on the other, wash basins by the door
  info.urinals = []; info.basins = [];
  for (let k = 0; k < 5; k++) for (const [i, [z0, z1]] of WC.entries()) {
    const y = k * FL, zm = (z0 + z1) / 2; if (k) block(wx, WALL, y - 0.25, y, z0, z1, ceil);
    if (k === 1 && i) { block(wx, WALL, y, y + FL, z0, z1, M.concrete); continue; }
    block(wx, wx + 0.25, y, y + FL, z0, z1, M.concrete); for (const z of [z0, z1 - 0.1]) block(wx + 0.25, WALL, y, y + FL - 0.25, z, z + 0.1, M.white);
    for (const s of [-1, 1]) block(WALL - 0.15, WALL, y, y + FL - 0.25, s < 0 ? z0 : zm + 0.6, s < 0 ? zm - 0.6 : z1, M.white); block(WALL - 0.15, WALL, y + 2.2, y + FL - 0.25, zm - 0.6, zm + 0.6, M.white);
    if (k) floorPlane(wx + 0.25, WALL, z0 + 0.1, z1 - 0.1, y + 0.012); else flat(wx + 0.25, WALL, z0 + 0.1, z1 - 0.1, tile, 4);
    for (const x of [-2.6, 1]) block(x - 0.6, x + 0.6, y + FL - 0.33, y + FL - 0.28, zm - 0.07, zm + 0.07, lamp, NC);
    plate('男廁', WALL + 0.02, y + 2.42, zm); label('節約用水', 1, 0.24, V(2.6, y + 2.25, z1 - 0.12), Math.PI, { color: '#24507a', bg: '#ffffff' });
    for (let j = 0; j < 4; j++) { const x = -3.9 + j * 1.15; block(x - 0.52, x + 0.52, y + 0.12, y + 2.05, z0 + 1.42, z0 + 1.46, green, NC); block(x + 0.555, x + 0.595, y + 0.1, y + 2.1, z0 + 0.1, z0 + 1.46, white, NC); block(x + 0.36, x + 0.42, y + 1.0, y + 1.1, z0 + 1.46, z0 + 1.49, dark, NC); }
    phys.addStaticBox(2.35, 1.05, 0.68, { x: -2.2, y: y + 1.05, z: z0 + 0.78 });
    for (let j = 0; j < 5; j++) { const x = -3.9 + j * 0.95; block(x - 0.19, x + 0.19, y + 0.5, y + 1.15, z1 - 0.34, z1 - 0.1, white, NC); block(x - 0.14, x + 0.14, y + 0.62, y + 1.05, z1 - 0.35, z1 - 0.33, steel, NC); block(x + 0.42, x + 0.45, y + 0.5, y + 1.5, z1 - 0.5, z1 - 0.1, white, NC); info.urinals.push(V(x, y, z1 - 0.68)); }
    phys.addStaticBox(2.35, 0.6, 0.14, { x: -2, y: y + 0.6, z: z1 - 0.22 });
    block(1.4, 4, y + 0.74, y + 0.84, z1 - 0.62, z1 - 0.1, white, NC); block(1.45, 3.95, y, y + 0.74, z1 - 0.56, z1 - 0.1, M.white); for (const x of [2, 2.7, 3.4]) block(x - 0.02, x + 0.02, y + 0.84, y + 1.02, z1 - 0.24, z1 - 0.16, steel, NC); block(1.5, 3.9, y + 1.15, y + 2.0, z1 - 0.12, z1 - 0.1, std({ color: 0xbfd6de, metalness: 0.9, roughness: 0.08 }), NC); info.basins.push(V(2.7, y, z1 - 0.9));
  }

  // ---- corridor: slab, ceiling light, parapet, columns, ends
  const guard = (x0, x1, y, z0, z1) => { const c = phys.addStaticBox((x1 - x0) / 2, 1.2, (z1 - z0) / 2, { x: (x0 + x1) / 2, y: y + 2.2, z: (z0 + z1) / 2 }); c.setCollisionGroups((1 << 16) | 4); c.userData = { ghost: true }; phys.statics.pop(); };      // stops people, not things or the camera
  for (let k = 0; k < 5; k++) {
    const y = k * FL, runs = k === 0 ? [[HALL, 17.6], [-36.4, STEPS]] : k === 1 ? [[HALL - 0.4, S], [N, STEPS + 0.4]] : [[N, S]];
    if (k === 0) { flat(WALL, ex, HALL, S, tile, 4); flat(WALL, ex, N, STEPS, tile, 4); } else {
      if (k === 1) { block(WALL, ex, y - 0.25, y, HALL, S, M.concrete); block(WALL, ex, y - 0.25, y, N, STEPS, M.concrete); } else block(WALL, ex, y - 0.25, y, N, S, M.concrete);
      if (k !== 1) floorPlane(WALL, 7.2, N + 0.2, S - 0.2, y + 0.012); else { floorPlane(WALL, 7.2, HALL, S - 0.2, y + 0.012); floorPlane(WALL, 7.2, N + 0.2, STEPS, y + 0.012); }
    }
    for (const [a, b] of runs) { block(7.2, ex, y, y + 1.05, a, b, k === 3 ? brick : M.concrete); block(7.14, ex + 0.05, y + 1.05, y + 1.1, a, b, k === 3 ? green : M.white, NC); if (k) guard(7.2, ex, y, a, b); }
    if (k) for (const [a, b] of [[S - 0.2, S], [N, N + 0.2]]) { block(WALL, ex, y, y + 1.1, a, b, M.concrete); guard(WALL, ex, y, a, b); }
    for (let z = N + 2; z < S; z += 4.4) if (!(k === 0 && z > STEPS && z < HALL) && !(k === 1 && z > STEPS && z < HALL)) block(5.8, 6.1, y + FL - 0.31, y + FL - 0.26, z - 0.5, z + 0.5, lamp, NC);
    label(`${k + 1}F`, 0.9, 0.6, V(WALL + 0.02, y + 2.75, 19.5), Math.PI / 2, { color: '#b3261e', bg: '#ffffff' }); if (k !== 1 || true) label(`${k + 1}F`, 0.9, 0.6, V(WALL + 0.02, y + 2.75, -36.9), Math.PI / 2, { color: '#b3261e', bg: '#ffffff' });
  }
  block(WALL, ex, TOP - 0.3, TOP, N, S, M.concrete, NC);
  for (let z = N + 0.2; z <= S; z += 3.06) { const steps = z > STEPS && z < HALL; block(7.12, 7.48, steps ? FL : 0, TOP, z - 0.18, z + 0.18, M.col, { collide: !(z > HALL && z < 17) }); }
  block(wx, ex, 0, FL, STEPS, HALL, M.concrete);                                       // ground floor under the 2F hall

  // ---- 2F hall at the top of the big steps (學生活動平台)
  block(wx, wx + 0.25, FL, FL * 2, STEPS, HALL, M.concrete); block(wx, WALL, FL, FL * 2, STEPS, STEPS + 0.25, M.concrete); block(-1.2, 1.2, FL, FL * 2 - 0.2, -25.2, -21.8, M.concrete);
  label('向陽大廳', 2.2, 0.55, V(1.23, FL + 2.5, -23.5), Math.PI / 2, { color: '#d8c07a' }); for (let z = -30; z < -15; z += 4.5) block(3.2, 3.6, FL, FL * 2, z - .2, z + .2, M.col);
  const n = 20, run = 7.6, z0 = STEPS + 0.4, z1 = HALL - 0.4;
  for (let s = 0; s < n; s++) block(ex, ex + run * (1 - s / n), FL * s / n, FL * (s + 1) / n, z0, z1, M.concrete, { collide: false, shadow: false });
  ramp(ex, ex + run, z0, z1, FL, -1);
  for (const z of [z0 - 0.15, z1 + 0.15]) { block(ex, ex + 1.2, 0, FL + 0.9, z - .15, z + .15, M.concrete); block(ex + 1.2, ex + 4.4, 0, FL * 0.9, z - .15, z + .15, M.concrete); block(ex + 4.4, ex + run, 0, FL * 0.45, z - .15, z + .15, M.concrete); }

  // ---- staircases: up from the corridor on one side, round the landing, back on the other
  const step = std({ color: 0xb8b4aa, roughness: 0.8 }), nose = std({ color: 0x6e6a62 });
  const slope = (xa, ya, xb, yb, za, zb) => { const r = Math.abs(xb - xa), a = Math.atan2(yb - ya, xb - xa), q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), xb > xa ? a : a + Math.PI), c = V((xa + xb) / 2, (ya + yb) / 2 + 0.05, (za + zb) / 2).addScaledVector(V(0, 1, 0).applyQuaternion(q), -0.1); phys.addStaticQuat(Math.hypot(r, yb - ya) / 2 + 0.04, 0.1, (zb - za) / 2, c, q); };
  for (const C of CORES) {
    const a = C.z0 + 0.15, b = C.z1 - 0.15, mid = (C.zu + C.zd) / 2, U = C.zu > C.zd ? [mid, b] : [a, mid], Dn = C.zu > C.zd ? [a, mid] : [mid, b], m = 11, dx = (XT - XL) / m, rise = FL / 2 / m;
    block(wx, XW, 0, TOP, C.z0, C.z1, M.concrete); block(XW, WALL, 0, TOP, C.z0, a, wallM); block(XW, WALL, 0, TOP, b, C.z1, M.concrete); flat(XW, WALL, a, b, tile, 4);
    for (let k = 0; k < 4; k++) {
      const y = k * FL, y2 = y + FL / 2;
      for (let i = 0; i < m; i++) { const p = XT - i * dx, q = XL + i * dx; block(p - dx, p, Math.max(y, y + i * rise - 0.14), y + (i + 1) * rise, U[0], U[1], step, NC); block(p - 0.04, p, y + (i + 1) * rise, y + (i + 1) * rise + 0.008, U[0], U[1], nose, NC); block(q, q + dx, y2 + i * rise - 0.14, y2 + (i + 1) * rise, Dn[0], Dn[1], step, NC); block(q, q + 0.04, y2 + (i + 1) * rise, y2 + (i + 1) * rise + 0.008, Dn[0], Dn[1], nose, NC); }
      slope(XT, y, XL, y2, ...U); slope(XL, y2, XT, y + FL, ...Dn); block(XW, XL, y2 - 0.15, y2, a, b, step); block(XL, XT - 0.05, y, y + FL, mid - 0.05, mid + 0.05, wallM);
      label('↑ 上樓', 0.8, 0.26, V(WALL - 0.1, y + 2.75, (U[0] + U[1]) / 2), Math.PI / 2, { color: '#ffffff', bg: '#3a6b4f' }); if (k) label('↓ 下樓', 0.8, 0.26, V(WALL - 0.1, y + 2.75, (Dn[0] + Dn[1]) / 2), Math.PI / 2, { color: '#ffffff', bg: '#8a4a2c' });
    }
    label('↓ 下樓', 0.8, 0.26, V(WALL - 0.1, 4 * FL + 2.75, (Dn[0] + Dn[1]) / 2), Math.PI / 2, { color: '#ffffff', bg: '#8a4a2c' }); block(XT - 0.08, XT, 4 * FL, 4 * FL + 1.05, U[0], U[1], steel);          // nothing goes up from 5F
    block(XT - 0.08, XT, 0, 2.6, Dn[0], Dn[1], wallM);                                // below the arriving flight on 1F
    for (let k = 0; k < 5; k++) block(XT - 0.06, XT, k * FL + FL - 0.5, k * FL + FL - 0.25, a, b, wallM, NC);
    phys.statics.push({ hx: (WALL - XW) / 2, hy: 1, hz: (C.z1 - C.z0) / 2, x: (WALL + XW) / 2, y: 1, z: (C.z0 + C.z1) / 2, rot: 0 });      // ground-floor paths stay off the stairs
  }

  // ---- lift
  block(wx, WALL, 0, TOP, ...LIFT, M.concrete); info.lift = [];
  for (let k = 0; k < 5; k++) {
    const y = k * FL, zm = (LIFT[0] + LIFT[1]) / 2; for (const s of [-1, 1]) block(WALL, WALL + 0.04, y, y + 2.15, zm + (s < 0 ? -0.6 : 0.005), zm + (s < 0 ? -0.005 : 0.6), steel, NC); block(WALL, WALL + 0.06, y + 2.15, y + 2.3, zm - 0.7, zm + 0.7, dark, NC);
    for (const s of [-1, 1]) block(WALL, WALL + 0.06, y, y + 2.3, zm + s * 0.65 - 0.05, zm + s * 0.65 + 0.05, dark, NC); block(WALL, WALL + 0.05, y + 1.0, y + 1.3, zm + 0.8, zm + 0.94, dark, NC); label('▲▼', 0.12, 0.1, V(WALL + 0.056, y + 1.22, zm + 0.87), Math.PI / 2, { color: '#ff8a3d' });
    label('無障礙電梯　憑卡使用', 1.5, 0.24, V(WALL + 0.07, y + 2.5, zm), Math.PI / 2, { color: '#ffffff', bg: '#1f4f9a' }); info.lift.push(V(5.4, y, zm));
  }

  // ---- outside
  const W = [wx, WALL, N, S]; facade('w', [wx, WALL, 5.7, S], 0.4, TOP - 0.4, 'conc'); facade('w', [wx, WALL, N, -5.7], 0.4, TOP - 0.4, 'conc'); facade('w', [wx, WALL, -5.7, 5.7], 0.4, Y4 - 0.2, 'conc'); facade('w', [wx, WALL, -5.7, 5.7], Y4 + FL, TOP - 0.4, 'conc');
  facade('n', W, 0.4, TOP - 0.4, 'conc'); block(-2.5, 3.5, TOP, TOP + 2.4, -27, -14, M.dark, NC);
  label('向　陽　樓', 5, 0.8, V(ex + 0.06, FL * 2 + 0.55, -23.5), Math.PI / 2, { color: '#8a6a2a' });
  plane(7.5, 13, new THREE.MeshStandardMaterial({ map: T.banners(), transparent: true, roughness: 0.9 }), V(-0.3, 11.2, S + 0.04));   // honour banners face the gate
  block(-17.9, wx, 2.9, 3.05, -27, -24.4, M.roofTeal, NC); for (let x = -16; x < -5; x += 3.6) for (const z of [-26.8, -24.6]) block(x - .06, x + .06, 0, 2.9, z - .06, z + .06, M.pole);      // covered walk to 多功能教室
}

// ---- where somebody is
export const inXY = (p) => p.x > wx && p.x < ex && p.z > N && p.z < S && p.y > -0.5;
const levelOf = (y) => Math.round(y / FL);
export const on4F = (p) => inXY(p) && Math.abs(p.y - Y4) < 1.2 && !onStairs(p);
export const inOurRoom = (p) => p.x < 4.6 && p.x > -4.6 && Math.abs(p.z) < 5.6 && Math.abs(p.y - Y4) < 2;
export const floorName = (p) => (inXY(p) ? `${levelOf(p.y) + 1}F` : qfFloor(p));
export const placeName = (p) => (inXY(p) ? (levelOf(p.y) ? `向陽樓 ${levelOf(p.y) + 1}F` : '') : inQF(p) ? `晴峰樓 ${qfFloor(p)}` : '');
const coreAt = (p) => CORES.find((c) => p.z > c.z0 && p.z < c.z1), onStairs = (p) => inXY(p) && p.x < XT - 0.02 && p.x > XW && !!coreAt(p);
const HX = 5.6, BACK = 0.35;                                                     // where people turn off the corridor; middle of a landing
// ---- walking between the floors: next point to head for, or null for the ordinary ground / 4F paths; { nav: point } = get there by the ordinary paths first
function xyVia(from, to) {
  const inF = inXY(from), inT = inXY(to), lt = inT ? (onStairs(to) ? Math.round((to.y + (from.y > to.y ? 0.6 : -0.6)) / FL) : levelOf(to.y)) : 0;
  if (inF && onStairs(from)) {
    const c = coreAt(from), up = Math.abs(from.z - c.zu) < Math.abs(from.z - c.zd), climb = lt * FL > from.y + (up ? 0.5 : -0.5), land = from.x < XL + 0.15 && Math.abs((((from.y / FL) % 1) + 1) % 1 - 0.5) < 0.12, z = climb ? c.zd : c.zu;      // the up flight starts at a floor, the other one ends at a floor
    if (land) return Math.abs(from.z - z) < 0.45 ? V(HX, 0, z) : V(BACK, 0, z);
    return up ? V(climb ? BACK : HX, 0, c.zu) : V(climb ? HX : BACK, 0, c.zd);
  }
  const lf = inF ? levelOf(from.y) : 0; if (lf === 0 && lt === 0) return null;
  if (lf !== lt) {
    const cost = (c) => (inF ? Math.abs(from.z - c.zu) : Math.hypot(from.x - HX, from.z - c.zu)) + (inT ? Math.abs(to.z - c.zu) : Math.hypot(to.x - HX, to.z - c.zu)), c = cost(CORES[0]) <= cost(CORES[1]) ? CORES[0] : CORES[1];
    const z = lt > lf ? c.zu : c.zd, at = V(HX, lf * FL, z); if (Math.hypot(from.x - HX, from.z - z) < 0.5) return V(BACK, 0, z);
    if (from.x > XT - 0.1 && from.x < HX + 0.4 && Math.abs(from.z - z) < 0.5) return V(BACK, 0, z); if (lf === 3 || lf === 0) return { nav: at }; return hall(from, at);
  }
  if (inT && onStairs(to)) {                                                        // they are standing on the stairs next to this floor
    const c = coreAt(to), z = to.y > lf * FL ? c.zu : c.zd, at = V(HX, lf * FL, z); if (from.x < HX + 0.4 && Math.abs(from.z - z) < 0.5) return V(BACK, 0, z);
    return lf === 3 || lf === 0 ? { nav: at } : hall(from, at);
  }
  return lf === 3 ? null : hall(from, to);
}
// same floor, not ours: only the toilets have walls to walk round
const wc = (p) => (p.x < WALL && WC.find(([a, b]) => p.z > a && p.z < b)) || null;
function hall(from, to) {
  const a = wc(from), b = wc(to); if (a === b) return to; const r = a || b, z = (r[0] + r[1]) / 2; if (a) return Math.abs(from.z - z) > 0.35 ? V(Math.min(from.x, 3.9), 0, z) : V(HX, 0, z); return Math.abs(from.z - z) > 0.35 ? V(HX, 0, z) : V(3.6, 0, z);
}
// both walk-in buildings: first out of the one you are in, then into the other
export const floors = { via: (from, to) => { if (inXY(from) && levelOf(from.y) || onStairs(from)) return xyVia(from, to); if (inQF(from)) { const r = qfNav.via(from, to); if (r) return r; } return inXY(to) && levelOf(to.y) ? xyVia(from, to) : qfNav.via(from, to); } };
// the 4F entrance of a stair core, and the one on the ground, for NPCs and tests
export const STAIRS = CORES.map((c) => ({ up: V(HX, 0, c.zu), down4: V(HX, Y4, c.zd) }));
