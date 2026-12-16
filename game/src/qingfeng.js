// 晴峰樓, walk-in: B1 合作社 · 1F 學務處＋總務處 (教官 and the time clock), 保健室 · 2F 校長室, 會計室 · 3F 會議室, 校史室 · 4F 電腦教室, 美術教室.
// Every floor: an open corridor along the south side, a central stairwell with two flights per storey (up on the west, down on the east) and a room on
// either side of it. The end rooms are closed. via() tells people how to walk between the floors.
import * as THREE from 'three';
import * as T from './textures.js';
import { rectsOf, BUILDINGS } from './map.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), FL = 3.6;
const [R0, PORCH] = rectsOf(BUILDINGS.find((b) => b.name === '晴峰樓'));
export const QF = { x0: R0[0], x1: R0[1], z0: R0[2], z1: R0[3], cx: (PORCH[0] + PORCH[1]) / 2 };
const { x0, x1, z0, z1, cx } = QF, SW = 2.4, SN = -59.8, SS = -54.6, MID = -58.4, PART = -53.25, RA = 15, RB = 47;      // stair half width, its north / south ends, landing edge, corridor partition, closed end rooms
export const B1 = { x0: 18, x1: 46, z0: -66.4, z1: -50.6 };                  // basement room
export const STAIR_HOLE = [cx - SW, cx + SW, SN, SS];
const DOOR = { w: 22.4, e: 41 };                                              // door centres (x) of the west / east room on every floor

// the ground under the building: solid everywhere except above the basement, where it is a slab with a stair hole
export function groundColliders(phys) {
  const box = (a, b, c, d, y0, y1) => phys.addStaticBox((b - a) / 2, (y1 - y0) / 2, (d - c) / 2, { x: (a + b) / 2, y: (y0 + y1) / 2, z: (c + d) / 2 });
  const X0 = -195, X1 = 205, Z0 = -255, Z1 = 145, b = { x0: B1.x0 - 0.3, x1: B1.x1 + 0.3, z0: B1.z0 - 0.3, z1: B1.z1 + 0.3 };
  box(X0, b.x0, Z0, Z1, -5, 0); box(b.x1, X1, Z0, Z1, -5, 0); box(b.x0, b.x1, Z0, b.z0, -5, 0); box(b.x0, b.x1, b.z1, Z1, -5, 0);
  box(b.x0, b.x1, b.z0, b.z1, -4.6, -FL);
  const [a, c, n, s] = STAIR_HOLE; box(b.x0, a, b.z0, b.z1, -0.25, 0); box(c, b.x1, b.z0, b.z1, -0.25, 0); box(a, c, b.z0, n, -0.25, 0); box(a, c, s, b.z1, -0.25, 0);
}
const holed = (a, b, c, d) => { const [h0, h1, n, s] = STAIR_HOLE; return [[a, h0, c, d], [h1, b, c, d], [h0, h1, c, n], [h0, h1, s, d]]; };

export function buildQingfeng({ block, plane, flat, label, add, M, std, facade }, phys, info) {
  const h = FL * 4 + 0.8, zi = z1 - 0.2, wallM = std({ color: 0xf0eee6, roughness: 0.9 }), low = std({ color: 0x9fc0b4, roughness: 0.8 }), ceil = std({ color: 0xf2f1ea, emissive: 0x8c8a82, emissiveIntensity: 0.75 }), wood = std({ color: 0x9a6b42, roughness: 0.7 }), woodL = std({ color: 0xc99a64, roughness: 0.7 });
  const steel = std({ color: 0xb9c0c4, metalness: 0.5, roughness: 0.4 }), dark = std({ color: 0x23262b, roughness: 0.6 }), lamp = new THREE.MeshBasicMaterial({ color: 0xfffdf2 }), red = std({ color: 0xb23a2e }), green = std({ color: 0x2f6e5c }), blue = std({ color: 0x35588f }), cream = std({ color: 0xe9dfc6 }), leaf = std({ color: 0x3f7d3a });
  const tile = std({ map: T.terrazzo(), roughness: 0.5 }); tile.userData.m = 0.6; const rug = std({ color: 0x7c2f35, roughness: 1 }), parquet = std({ map: T.wood([186, 138, 86]), roughness: 0.5 }); parquet.userData.m = 2.4;
  const inWin = std({ map: insideWindows(), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.35 }); inWin.emissiveMap = inWin.map;
  const B = (a, b, c, d, e, f, m, o) => block(Math.min(a, b), Math.max(a, b), c, d, Math.min(e, f), Math.max(e, f), m, o), NC = { collide: false };
  // ---- shell
  block(x0, x1, 0, h, z0, z0 + 0.25, M.white); block(x0, x0 + 0.25, 0, h, z0, z1, M.white); block(x1 - 0.25, x1, 0, h, z0, z1, M.white); facade('n', [x0, x1, z0, z1], 0.2, h - 0.8, 'white');
  block(x0, RA, 0, h, z0 + 0.25, PART, wallM); block(RB, x1, 0, h, z0 + 0.25, PART, wallM);                     // closed rooms at both ends
  block(x0, x1, FL * 4, h, z0, z1, M.white);                                                                     // roof
  for (let k = 0; k <= 4; k++) {
    const y = k * FL; if (k) block(x0, x1, y - 0.5, y, z1 - 0.2, z1 + 0.12, M.white); if (k === 4) break;
    if (k) block(x0, x1, y, y + 1.1, z1 - 0.2, z1, M.white); else { block(x0, cx - 2.6, 0, 1.1, z1 - 0.2, z1, M.white); block(cx + 2.6, x1, 0, 1.1, z1 - 0.2, z1, M.white); }
    if (k) block(x0, x1, y + 1.1, y + 1.16, z1 - 0.26, z1 + 0.06, M.green, NC);
    for (let x = x0 + 0.2; x <= x1; x += (x1 - x0 - 0.4) / 14) if (Math.abs(x - cx) > 2.4) block(x - 0.2, x + 0.2, y, y + FL - 0.4, z1 - 0.36, z1 + 0.04, M.white);
  }
  // ---- floors, ceilings, partitions
  { const p = plane(x1 - x0 - 0.5, z1 - z0 - 0.5, ceil, V((x0 + x1) / 2, FL * 4 - 0.006, (z0 + z1) / 2), 0, Math.PI / 2); void p; }
  for (let k = 0; k < 4; k++) {
    const y = k * FL;
    for (const [a, b, c, d] of holed(RA, RB, z0 + 0.25, PART)) { if (k) block(a, b, y - 0.22, y, c, d, ceil); else continue; }
    if (k) block(x0, x1, y - 0.22, y, PART, zi, ceil);
    const fl = (a, b, c, d, m) => { if (!k) flat(a, b, c, d, m, 3); else { const p = plane(b - a, d - c, m, V((a + b) / 2, y + 0.004, (c + d) / 2), 0, -Math.PI / 2), uv = p.geometry.attributes.uv, t = m.userData.m || 1; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (b - a) / t, uv.getY(i) * (d - c) / t); } };
    for (const [a, b, c, d] of holed(RA, RB, z0 + 0.25, PART)) fl(a, b, c, d, k === 1 || k === 2 ? parquet : tile); fl(x0, x1, PART, zi, tile);
    if (k) { B(cx - SW, cx + SW, y - 0.22, y, SS, SS - 0.05, M.white, NC); }
    // stairwell walls, the wall between the two L-shaped rooms, corridor partition with doorways
    for (const s of [-1, 1]) B(cx + s * SW, cx + s * (SW + 0.15), y, y + FL - 0.2, SN, PART, wallM); B(cx - SW, cx + SW, y, y + FL - 0.2, SN, SN - 0.15, wallM); B(cx - 0.08, cx + 0.08, y, y + FL - 0.2, z0 + 0.25, SN - 0.15, wallM);
    const gap = 1.3; for (const [a, b] of [[RA, DOOR.w - gap], [DOOR.w + gap, cx - SW], [cx + SW, DOOR.e - gap], [DOOR.e + gap, RB]]) { block(a, b, y, y + FL - 0.2, PART - 0.08, PART + 0.08, wallM); block(a, b, y, y + 1, PART + 0.08, PART + 0.1, low, NC); block(a, b, y, y + 1, PART - 0.1, PART - 0.08, low, NC); }
    for (const x of [DOOR.w, DOOR.e]) { block(x - gap, x + gap, y + 2.35, y + FL - 0.2, PART - 0.08, PART + 0.08, wallM); for (const s of [-1, 1]) block(x + s * gap - 0.05, x + s * gap + 0.05, y, y + 2.35, PART - 0.12, PART + 0.12, wood, NC); }
    for (const [a, b] of [[RA, cx - 0.1], [cx + 0.1, RB]]) { const w = b - a - 1, p = plane(w, 1.6, inWin, V((a + b) / 2, y + 1.75, z0 + 0.27)); p.geometry.attributes.uv.array.forEach((v, i, arr) => { if (i % 2 === 0) arr[i] = v * Math.round(w / 3); }); }
    for (let x = x0 + 4; x < x1 - 2; x += 6) B(x - 0.7, x + 0.7, y + FL - 0.27, y + FL - 0.23, -51.8, -51.55, lamp, NC);
    for (const [a, b] of [[RA, cx - SW], [cx + SW, RB]]) for (let i = 0; i < 2; i++) for (const z of [-57, -62.5]) { const x = a + (b - a) * (i + 0.5) / 2; B(x - 0.8, x + 0.8, y + FL - 0.27, y + FL - 0.23, z - 0.14, z + 0.14, lamp, NC); }
    const sign = (t, x) => { label(t, t.length * 0.34 + 0.3, 0.42, V(x, y + 2.62, PART + 0.1), 0, { color: '#ffffff', bg: '#24507a' }); };
    const N = [['學務處．總務處', '保健室', '閱覽室', '廣播室'], ['校長室', '會計室', '人事室', '教務處'], ['會議室', '校史室', '輔導室', '器材室'], ['電腦教室', '美術教室', '社團辦公室', '教具室']][k]; sign(N[0], DOOR.w); sign(N[1], DOOR.e); sign(N[2], 8.5); sign(N[3], 52.5);
    for (const x of [8.5, 52.5]) { block(x - 0.95, x + 0.95, y, y + 2.15, PART, PART + 0.05, std({ color: 0x8b9a8c }), NC); block(x - 0.02, x + 0.02, y, y + 2.15, PART + 0.05, PART + 0.06, dark, NC); }
    label(`${k + 1}F`, 0.9, 0.6, V(cx - SW - 0.6, y + 2.2, PART + 0.1), 0, { color: '#b3261e', bg: '#ffffff' });
    label(k < 3 ? '↑ 上樓' : '4F', 0.9, 0.3, V(cx - 1.25, y + 2.75, PART + 0.02), 0, { color: '#ffffff', bg: '#3a6b4f' }); label(k ? '↓ 下樓' : '↓ B1 合作社', k ? 0.9 : 1.6, 0.3, V(cx + 1.2, y + 2.75, PART + 0.02), 0, { color: '#ffffff', bg: '#8a4a2c' });
  }
  // ---- stairs: one storey = flight A (west, going north) + landing + flight B (east, coming back)
  const step = std({ color: 0xb8b4aa, roughness: 0.8 }), nose = std({ color: 0x6e6a62 });
  const slope = (xa, xb, zl, yl, zh, yh) => { const run = Math.abs(zh - zl), a = Math.atan2(yh - yl, run), q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), zh < zl ? a : -a), c = V((xa + xb) / 2, (yl + yh) / 2 + 0.05, (zl + zh) / 2).addScaledVector(V(0, 1, 0).applyQuaternion(q), -0.1); phys.addStaticQuat((xb - xa) / 2, 0.1, Math.hypot(run, yh - yl) / 2 + 0.04, c, q); };
  for (let k = -1; k < 3; k++) {
    const y = k * FL, n = 11, run = (SS - MID) / n, rise = FL / 2 / n;
    for (let i = 0; i < n; i++) {
      const za = SS - i * run, zb = MID + i * run; B(cx - SW, cx - 0.06, Math.max(y, y + i * rise - 0.14), y + (i + 1) * rise, za, za - run, step, NC); B(cx - SW, cx - 0.06, y + (i + 1) * rise, y + (i + 1) * rise + 0.008, za, za - 0.04, nose, NC);
      const y2 = y + FL / 2; B(cx + 0.06, cx + SW, y2 + i * rise - 0.14, y2 + (i + 1) * rise, zb, zb + run, step, NC); B(cx + 0.06, cx + SW, y2 + (i + 1) * rise, y2 + (i + 1) * rise + 0.008, zb, zb + 0.04, nose, NC);
    }
    slope(cx - SW, cx, SS, y, MID, y + FL / 2); slope(cx, cx + SW, MID, y + FL / 2, SS, y + FL);
    block(cx - SW, cx + SW, y + FL / 2 - 0.15, y + FL / 2, SN, MID, step); B(cx - 0.06, cx + 0.06, y, y + FL, SS, MID, wallM);
    if (k >= 0) { const w = plane(1.6, 1.2, inWin, V(cx, y + FL / 2 + 1.5, SN + 0.02)); void w; }
  }
  block(cx - SW, cx - 0.06, FL * 3, FL * 3 + 1.05, SS - 0.04, SS + 0.04, steel);                                  // top floor: nothing goes up from here
  phys.statics.push({ hx: SW, hy: 1, hz: (SS - SN) / 2, x: cx, y: 1, z: (SS + SN) / 2, rot: 0 });                  // ground-floor paths stay off the stairs

  // ---- things in the rooms. at(y) -> helpers relative to that floor
  const fit = (y) => {
    const b = (x, z, w, hh, d, m, y0 = 0, o) => block(x - w / 2, x + w / 2, y + y0, y + y0 + hh, z - d / 2, z + d / 2, m, o);
    return {
      b, table: (x, z, w, d, m = woodL, hh = 0.74) => { b(x, z, w, 0.05, d, m, hh - 0.05, NC); for (const a of [-1, 1]) for (const c of [-1, 1]) b(x + a * (w / 2 - 0.05), z + c * (d / 2 - 0.05), 0.05, hh - 0.05, 0.05, dark, 0, NC); phys.addStaticBox(w / 2, hh / 2, d / 2, { x, y: y + hh / 2, z }); },
      chair: (x, z, f, m = dark) => { b(x, z, 0.44, 0.08, 0.44, m, 0.4, NC); b(x, z, 0.06, 0.4, 0.06, steel, 0, NC); const s = Math.sin(f), c = Math.cos(f); b(x - s * 0.2, z - c * 0.2, Math.abs(c) > 0.5 ? 0.42 : 0.06, 0.5, Math.abs(c) > 0.5 ? 0.06 : 0.42, m, 0.48, NC); },
      pc: (x, z, f = 0) => { const s = f ? -1 : 1; b(x, z, 0.5, 0.32, 0.04, dark, 0.86, NC); b(x, z, 0.08, 0.12, 0.06, dark, 0.74, NC); plane(0.46, 0.28, screenMat(), V(x, y + 1.02, z + s * 0.023), f ? Math.PI : 0); b(x, z + s * 0.24, 0.42, 0.02, 0.14, dark, 0.74, NC); },
      shelf: (x, z, w, d, hh, m, fill) => { b(x, z, w, hh, d, m); const nx = w > d; for (let r = 0.25; r < hh - 0.2; r += 0.36) for (let i = 0; i < (nx ? w : d) / 0.16 - 1; i++) { const o = -(nx ? w : d) / 2 + 0.14 + i * 0.16, c = fill[(i * 7 + Math.round(r * 10)) % fill.length]; for (const s of [-1, 1]) b(nx ? x + o : x + s * (w / 2 + 0.01), nx ? z + s * (d / 2 + 0.01) : z + o, nx ? 0.13 : 0.03, 0.26, nx ? 0.03 : 0.13, c, r, NC); } },
      plant: (x, z) => { b(x, z, 0.34, 0.36, 0.34, red); b(x, z, 0.6, 0.6, 0.6, leaf, 0.4, NC); b(x, z, 0.36, 0.4, 0.36, leaf, 0.95, NC); },
      sofa: (x, z, w, f, m = dark) => { b(x, z, w, 0.42, 0.8, m); b(x, z - f * 0.33, w, 0.45, 0.16, m, 0.42, NC); for (const s of [-1, 1]) b(x + s * (w / 2 - 0.08), z, 0.16, 0.2, 0.8, m, 0.42, NC); },
      poster: (t, x, yy, z, ry, w, hh, o) => label(t, w, hh, V(x, y + yy, z), ry, o),
    };
  };
  let scr = null; const screenMat = () => (scr ||= new THREE.MeshBasicMaterial({ map: screenTex() }));
  const books = [0x9c3a2e, 0x2f5a8f, 0x3f7d4a, 0xc9a23a, 0x6a4a8a, 0xe9e2d0].map((c) => std({ color: c })), files = [0x35588f, 0x2f6e5c, 0xe9e2d0, 0x8a8f94].map((c) => std({ color: c }));

  // 1F west: 學務處 + 總務處 sharing one office, a counter between visitors and desks
  {
    const F = fit(0); F.b(19.4, -57.2, 4.2, 1.02, 0.5, woodL); F.b(19.4, -57.2, 4.3, 0.04, 0.6, cream, 1.02, NC); F.b(26.6, -57.2, 2.6, 1.02, 0.5, woodL); F.b(26.6, -57.2, 2.7, 0.04, 0.6, cream, 1.02, NC);
    F.poster('學務處', 19.4, 2.5, -57.2, 0, 1.6, 0.45, { color: '#ffffff', bg: '#a23a2e' }); F.poster('總務處', 26.6, 2.5, -57.2, 0, 1.6, 0.45, { color: '#ffffff', bg: '#2f6e5c' });
    for (const [x, z] of [[17, -60], [19.8, -60], [17, -63.4], [19.8, -63.4], [25.4, -60], [28, -60], [25.4, -63.4], [28, -63.4]]) { F.table(x, z, 1.5, 0.75); F.pc(x, z - 0.1, 0); F.chair(x, z + 0.75, Math.PI); }
    F.b(15.35, -61, 0.5, 2, 5, steel); F.shelf(23, z0 + 0.5, 2.6, 0.36, 1.9, wood, files);
    // time clock by the door: late students punch in here
    F.b(25.6, -53.75, 0.5, 1.05, 0.4, dark); F.b(25.6, -53.7, 0.42, 0.5, 0.2, steel, 1.05, NC); plane(0.32, 0.16, new THREE.MeshBasicMaterial({ map: clockTex() }), V(25.6, 1.42, -53.81), Math.PI);
    F.poster('遲到打卡處', 25.6, 1.95, -53.36, Math.PI, 1.3, 0.36, { color: '#ffffff', bg: '#b3261e' }); F.poster('守時　守分　守規矩', 18.6, 2.4, -53.36, Math.PI, 3, 0.5, { color: '#8a2a22' });
    F.sofa(17, -54.0, 2, -1, blue); F.plant(15.6, -54); info.officer = V(22.6, 0, -58.8); info.clockIn = V(25.6, 0, -54.7);
  }
  // 1F east: 保健室
  {
    const F = fit(0); for (const x of [37.2, 40.4, 43.6]) { F.b(x, -64.6, 1, 0.5, 2, steel); F.b(x, -64.6, 0.98, 0.14, 1.96, cream, 0.5, NC); F.b(x, -65.3, 0.6, 0.1, 0.4, std({ color: 0xffffff }), 0.64, NC); F.b(x + 1.2, -64.9, 0.04, 1.9, 2.6, std({ color: 0xcfe6e2 }), 0.2, NC); }
    F.table(37, -57.5, 1.6, 0.75); F.pc(37, -57.6); F.chair(37, -56.7, Math.PI); F.shelf(46.6, -58.5, 0.4, 3, 1.9, steel, [std({ color: 0xffffff }), std({ color: 0xd9534a }), std({ color: 0x8fc7d9 })]); F.sofa(44.6, -54.1, 1.8, -1, green);
    F.poster('＋', 41, 2.3, PART - 0.12, Math.PI, 0.8, 0.7, { color: '#d02a20', font: 'bold 120px Arial' }); info.infirmary = V(39, 0, -60.5);
  }
  // 2F west: 校長室
  {
    const F = fit(FL); B(17, 28, FL + 0.006, FL + 0.016, -63.5, -56.5, rug, NC); F.table(22.4, -63.8, 2.4, 1, wood, 0.78); F.b(22.4, -63.5, 2.3, 0.7, 0.05, wood, 0, NC); F.chair(22.4, -64.9, 0); F.pc(23.2, -63.8, 1); F.b(21.8, -63.6, 0.5, 0.12, 0.1, std({ color: 0xd4b04a }), 0.78, NC);
    F.sofa(20, -58.4, 2.2, -1); F.sofa(20, -61.2, 2.2, 1); F.table(20, -59.8, 1.4, 0.6, wood, 0.42); F.shelf(28.9, -61, 0.4, 5, 2.1, wood, books); F.plant(16, -65.6); F.plant(28.6, -54.2); F.plant(16, -54.2);
    F.poster('校長室', 22.4, 2.6, z0 + 0.29, 0, 1.6, 0.4, { color: '#e2bf5a', bg: '#5a1f1a' }); F.poster('誠毅勤樸', 15.1, 2.1, -59.6, Math.PI / 2, 3.2, 0.9, { color: '#8a2a22', bg: '#f3ead0', font: 'bold 96px "DFKai-SB","Microsoft JhengHei"' });
  }
  // 2F east: 會計室
  { const F = fit(FL); for (const [x, z] of [[37, -58], [40, -58], [43, -58], [37, -62], [40, -62], [43, -62]]) { F.table(x, z, 1.5, 0.75); F.pc(x, z - 0.1); F.chair(x, z + 0.75, Math.PI); F.b(x + 0.55, z + 0.1, 0.22, 0.16, 0.3, cream, 0.74, NC); } for (let i = 0; i < 4; i++) F.b(46.5, -56 - i * 1.1, 0.6, 1.5, 1, steel); F.b(45.8, -65.7, 1.1, 1.3, 0.9, dark); F.poster('金庫　請勿靠近', 45.8, 1.6, z0 + 0.8, 0, 1.2, 0.26, { color: '#ffffff', bg: '#b3261e' }); }
  // 3F west: 會議室; east: 校史室
  {
    const F = fit(FL * 2); F.table(22, -60.4, 8, 1.8, wood, 0.76); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) F.chair(18.7 + i * 1.1, -60.4 + s * 1.35, s > 0 ? Math.PI : 0, blue); F.b(15.2, -60.4, 0.06, 1.7, 3, std({ color: 0xffffff }), 1, NC); F.poster('校務會議', 15.25, 1.9, -60.4, Math.PI / 2, 2.4, 1, { color: '#24507a', bg: '#eef4fa' }); F.plant(28.8, -54.2);
    const g = std({ color: 0xbfd8e4, transparent: true, opacity: 0.35 }), cup = std({ color: 0xe0b23a, metalness: 0.8, roughness: 0.25 }); for (const x of [37, 40.5, 44]) { F.b(x, -59, 2.2, 0.85, 0.9, wood); F.b(x, -59, 2.1, 0.6, 0.8, g, 0.85, NC); for (let i = 0; i < 4; i++) { F.b(x - 0.75 + i * 0.5, -59, 0.12, 0.1, 0.12, dark, 0.85, NC); F.b(x - 0.75 + i * 0.5, -59, 0.16, 0.22 + (i % 2) * 0.08, 0.16, cup, 0.95, NC); } }
    for (const [t, x] of [['創校', 36.5], ['實習農場', 39.6], ['改制高工', 42.7], ['今日霧農工', 45.4]]) F.poster(t, x, 1.8, z0 + 0.3, 0, 2.2, 0.8, { color: '#4a3826', bg: '#eadfc4' });
  }
  // 4F west: 電腦教室; east: 美術教室
  {
    const F = fit(FL * 3); for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { const x = 17.4 + i * 3.1, z = -56.6 - r * 2.5; if (x > cx - SW - 1) continue; F.table(x, z, 2.4, 0.7, cream); for (const s of [-0.6, 0.6]) { F.pc(x + s, z - 0.12); F.chair(x + s, z + 0.7, Math.PI, blue); } } F.b(15.15, -60, 0.05, 1.5, 3.4, std({ color: 0xffffff }), 1.1, NC);
    const col = [0xd9534a, 0x3f86c9, 0xe8b83a, 0x58a55c, 0x9b5fb5].map((c) => std({ color: c })); for (let i = 0; i < 6; i++) { const x = 36.6 + (i % 3) * 3.4, z = -57.5 - (i / 3 | 0) * 4.2; for (const s of [-0.28, 0.28]) F.b(x + s, z, 0.05, 1.6, 0.05, wood, 0, NC); F.b(x, z + 0.06, 0.8, 1, 0.03, std({ color: 0xfbfaf4 }), 0.7, NC); for (let k = 0; k < 4; k++) F.b(x - 0.2 + (k % 2) * 0.36, z + 0.08, 0.26, 0.28, 0.01, col[(i + k) % 5], 0.85 + (k / 2 | 0) * 0.38, NC); F.b(x, z + 0.9, 0.36, 0.45, 0.36, wood); phys.addStaticBox(0.35, 0.8, 0.1, { x, y: FL * 3 + 0.8, z }); }
    F.table(45.6, -60, 1, 4, woodL, 0.8); for (let i = 0; i < 6; i++) F.b(45.6, -61.6 + i * 0.6, 0.14, 0.2, 0.14, col[i % 5], 0.8, NC); F.b(40, -65.6, 0.5, 1, 0.5, cream); F.b(40, -65.6, 0.3, 0.5, 0.3, std({ color: 0xffffff }), 1, NC);
  }
  // B1: 合作社
  {
    const y = -FL, F = fit(y), b = B1; const wr = (a, bb, c, d) => { block(a, bb, y, -0.25, c, d, wallM); }; wr(b.x0 - 0.2, b.x0, b.z0, b.z1); wr(b.x1, b.x1 + 0.2, b.z0, b.z1); wr(b.x0, b.x1, b.z0 - 0.2, b.z0); wr(b.x0, b.x1, b.z1, b.z1 + 0.2);
    { const t = tile, p = plane(b.x1 - b.x0, b.z1 - b.z0, t, V((b.x0 + b.x1) / 2, y + 0.004, (b.z0 + b.z1) / 2), 0, -Math.PI / 2), uv = p.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (b.x1 - b.x0) / 0.6, uv.getY(i) * (b.z1 - b.z0) / 0.6); }
    for (const [p, q, r, s] of holed(b.x0, b.x1, b.z0, b.z1)) plane(q - p, s - r, ceil, V((p + q) / 2, -0.26, (r + s) / 2), 0, Math.PI / 2);
    for (const s of [-1, 1]) B(cx + s * SW, cx + s * (SW + 0.15), y, 0, SN, SS + 0.5, wallM); B(cx - SW, cx + SW, y, 0, SN, SN - 0.15, wallM); B(cx + 0.06, cx + SW, y, -1.2, SS, SS - 0.1, wallM);
    for (let x = b.x0 + 2.5; x < b.x1; x += 4.5) for (const z of [-52.3, -57, -62.5]) if (Math.abs(x - cx) > 3 || z > -54) B(x - 0.8, x + 0.8, -0.3, -0.265, z - 0.14, z + 0.14, lamp, NC);
    // counter with hot food, the lady behind it, shelves of bread and snacks, drinks fridge, tables
    F.b(22.5, -62, 6, 0.98, 0.7, woodL); F.b(22.5, -62, 6.1, 0.05, 0.8, cream, 0.98, NC); F.b(20.6, -62, 1.4, 0.45, 0.5, std({ color: 0xdff0f5, transparent: true, opacity: 0.4 }), 1.03, NC); const food = [0xd9a05a, 0xb5713a, 0xe8c98a, 0xc9542e, 0xf0e0b0].map((c) => std({ color: c })); for (let i = 0; i < 5; i++) F.b(20.1 + i * 0.25, -62, 0.18, 0.1, 0.3, food[i], 1.05, NC); F.b(24.6, -62.05, 0.4, 0.3, 0.35, dark, 1.03, NC);
    F.poster('合　作　社', 22.5, 2.75, -65.9, 0, 4.2, 0.7, { color: '#ffffff', bg: '#1d6b3a' }); F.poster('紅豆麵包 $30　雞排 $75　排骨便當 $90', 22.5, 2.25, -65.95, 0, 4.4, 0.34, { color: '#7a2a1c', bg: '#fff4d0' }); F.shelf(22.5, -66.1, 7, 0.4, 1.7, wood, food);
    const snack = [0xd23a3a, 0xf0b428, 0x2f9a5a, 0x2c6fbf, 0xe87a2a, 0xf2f2f2].map((c) => std({ color: c })); F.shelf(20.6, -55.4, 2.6, 0.5, 1.5, steel, snack); F.shelf(24, b.z1 - 0.35, 6, 0.5, 1.5, steel, snack); F.shelf(b.x0 + 0.3, -57, 0.5, 5, 1.9, steel, snack);
    for (let i = 0; i < 3; i++) { const x = 38 + i * 1.5; F.b(x, -66, 1.4, 2, 0.6, i % 2 ? red : blue); plane(1.2, 1.6, new THREE.MeshBasicMaterial({ map: T.vendingFront() }), V(x, y + 1.15, -65.68)); }
    for (const [x, z] of [[37, -53.6], [41, -53.6], [44.2, -53.6], [38, -58.4], [42, -58.4], [38, -62], [42, -62]]) F.table(x, z, 1.5, 0.8, cream, 0.72);
    // posters, queue lines, plants, bins
    F.poster('今日特餐　排骨便當', 26.8, 1.9, b.z0 + 0.02, 0, 2.4, 1.1, { color: '#fff6d8', bg: '#b3421e' }); F.poster('奶茶　本日售完', 30.4, 1.9, b.z0 + 0.02, 0, 2, 0.8, { color: '#5a3a22', bg: '#f3dfc2' }); F.poster('多喝水', b.x0 + 0.02, 2.4, -62.5, Math.PI / 2, 1.8, 0.7, { color: '#ffffff', bg: '#2c6fbf' }); F.poster('食物不要帶進教室', b.x1 - 0.02, 2.1, -58.5, -Math.PI / 2, 3, 0.6, { color: '#ffffff', bg: '#1d6b3a' });
    for (const x of [21.4, 23.6]) { for (let i = 0; i < 3; i++) F.b(x, -60.6 + i * 1.2, 0.05, 0.95, 0.05, steel); F.b(x, -59.4, 0.03, 0.04, 2.4, red, 0.88, NC); } F.plant(b.x1 - 0.6, b.z0 + 0.6); F.plant(b.x0 + 0.6, b.z1 - 0.6); for (let i = 0; i < 3; i++) F.b(35.4 + i * 0.6, b.z0 + 0.35, 0.45, 0.8, 0.45, [green, blue, red][i]);
    F.poster('排隊．垃圾分類．不要帶走餐具', (b.x0 + b.x1) / 2 + 9, 2.3, b.z1 - 0.02, Math.PI, 4.4, 0.4, { color: '#24507a', bg: '#ffffff' });
    info.shop = V(22.5, y, -61.05); info.shopkeeper = V(22.5, y, -63.1); info.canteen = [V(30, y, -52.3), V(25.4, y, -58.6), V(39.8, y, -55.6), V(26.6, y, -60.4)];
    info.canteenChairs = [[37, -52.9, Math.PI], [41, -52.9, Math.PI], [44.2, -52.9, Math.PI], [38, -59.1, 0], [42, -59.1, 0], [38, -62.7, 0], [42, -62.7, 0], [38, -57.7, Math.PI], [42, -57.7, Math.PI]].map(([x, z, a]) => [V(x, y, z), a ? 0 : Math.PI]);
  }
}

function insideWindows() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 136; const g = c.getContext('2d'); g.fillStyle = '#d8d8d2'; g.fillRect(0, 0, 256, 136);
  for (let i = 0; i < 2; i++) { const gr = g.createLinearGradient(0, 0, 0, 136); gr.addColorStop(0, '#a9d0ee'); gr.addColorStop(0.6, '#e3eff4'); gr.addColorStop(1, '#9dbb86'); g.fillStyle = gr; g.fillRect(8 + i * 124, 8, 116, 120); } g.fillStyle = '#c4c4bd'; g.fillRect(0, 38, 256, 5);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function screenTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#1d4e89'; g.fillRect(0, 0, 128, 80); g.fillStyle = '#f4f7fa'; g.fillRect(12, 10, 84, 54); g.fillStyle = '#2f6fb3'; g.fillRect(12, 10, 84, 7); g.fillStyle = '#9ab'; for (let i = 0; i < 6; i++) g.fillRect(17, 22 + i * 6, 40 + (i * 17) % 34, 2); g.fillStyle = '#0c2340'; g.fillRect(0, 73, 128, 7);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function clockTex() { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#08120a'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#58ff7a'; g.font = '700 44px Consolas, monospace'; g.textAlign = 'center'; g.fillText('08:12', 64, 48); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// ---- walking between the floors
export const inQF = (p) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 + 0.3 && (p.y > -0.5 || p.x > B1.x0 && p.x < B1.x1 && p.z > B1.z0 - 0.2 && p.z < B1.z1 + 0.2);
export const levelOf = (y) => Math.round(y / FL);
export const floorName = (p) => (!inQF(p) ? '' : levelOf(p.y) < 0 ? 'B1' : `${levelOf(p.y) + 1}F`);
const onStairs = (p) => p.x > cx - SW && p.x < cx + SW && p.z > SN && p.z < SS - 0.05;
const W = cx - 1.25, E = cx + 1.25;
// next point to head for, or null to use the ordinary ground paths; { nav: point } = reach that point by the ordinary paths first
function via(from, to) {
  const inF = inQF(from), inT = inQF(to), lt = inT ? (onStairs(to) && Math.abs(to.y / FL - levelOf(to.y)) > 0.2 ? Math.round((to.y + (from.y > to.y ? 0.6 : -0.6)) / FL) : levelOf(to.y)) : 0;
  if (inF && onStairs(from)) {
    const y = from.y / FL, l = Math.floor(y + 0.02), west = from.x < cx, up = lt * FL > from.y + (west ? 0.5 : -0.5);      // the west flight starts at a floor, the east one ends at a floor: near it, carry on
    if (from.z < MID + 0.15) { if (up) return west ? V(E + 0.1, 0, -59.1) : V(E, 0, SS + 0.5); return west ? V(W, 0, SS + 0.5) : V(W - 0.1, 0, -59.1); }       // on the landing
    void l; return west ? V(W, 0, up ? -59.1 : SS + 0.5) : V(E, 0, up ? SS + 0.5 : -59.1);
  }
  const lf = inF ? levelOf(from.y) : 0; if (lf === 0 && lt === 0) return null;
  if (lf !== lt) {
    const up = lt > lf, at = V(up ? W : E, 0, SS + 0.35); if (Math.hypot(from.x - at.x, from.z - at.z) < 0.45) return V(at.x, 0, up ? -59.1 : -59.1);
    if (from.z < PART + 0.3 && from.z > SS && Math.abs(from.x - cx) < SW) return at;
    const hall = V(up ? W : E, 0, -52.4); if (lf === 0) return Math.hypot(from.x - hall.x, from.z - hall.z) < 0.9 ? at : { nav: hall };
    if (lf < 0) return Math.abs(from.x - cx) > SW && from.z < SS + 0.9 ? V(from.x < cx ? cx - SW - 0.9 : cx + SW + 0.9, 0, SS + 1.4) : at;
    return room(from) ? door(from, hall) : Math.hypot(from.x - hall.x, from.z - hall.z) < 0.6 ? at : hall;
  }
  if (lf < 0) {                                                                  // B1: round the stairwell walls
    const front = SS + 0.85, low = from.z < front; if (low && Math.abs(from.x - cx) < SW + 0.35) return V(from.x, 0, SS + 1.5);
    if (low && to.z < front && (from.x - cx) * (to.x - cx) < 0) return V(from.x < cx ? cx - SW - 0.8 : cx + SW + 0.8, 0, SS + 1.5); if (!low && to.z < front && (from.x - cx) * (to.x - cx) < 0 && Math.abs(to.x - cx) > SW) return Math.abs(from.x - (to.x < cx ? cx - SW - 0.8 : cx + SW + 0.8)) < 0.4 ? to : V(to.x < cx ? cx - SW - 0.8 : cx + SW + 0.8, 0, SS + 1.5);
    return to;
  }
  if (Math.abs(from.x - cx) < SW && from.z < PART + 0.3) return V(from.x, 0, -52.4);      // at the top of the stairs: out into the corridor first
  return room(from) === room(to) ? to : room(from) ? door(from, V(0, 0, -52)) : door(to, to, from);
}
const room = (p) => (p.z > PART ? null : p.x < cx ? 'w' : 'e');
function door(p, then, from = null) {                                      // out of p's room, or (with from) from the corridor into it
  const x = DOOR[room(p)], q = from || p, side = from ? -52.4 : -54.1; return Math.abs(q.x - x) > 0.45 && (from ? q.z > PART : q.z < PART - 0.3) ? V(x, 0, side) : V(x, 0, from ? -54.3 : -52.2);
}
export const qfNav = { via };
