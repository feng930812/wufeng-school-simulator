// Campus layout, traced from ref/地圖/霧峰農工_完整地圖.jpg (the school's own guide map).
// Everything below is in that image's pixels; X()/Z() convert to world metres. The anchor is the south-east
// corner of 向陽樓, so our classroom stays at the world origin. +X = east, -Z = north, gate at the south.
export const PX = 6.5;                                  // map pixels per metre
export const X = (px) => 7.45 + (px - 778) / PX;
export const Z = (py) => 14.2 + (py - 1310) / PX;
export const rect = ([x0, y0, x1, y1]) => [X(x0), X(x1), Z(y0), Z(y1)];      // -> [x0, x1, z0, z1]

export const GZ = 44.5;                                 // gate line
// campus boundary (metres): the south side is the gate wall
export const BOUNDS = [[-57, GZ], [-57, -39], [-82, -56], [-91, -67], [-100, -82], [-106, -110], [-106, -168], [112, -168], [112, GZ]];

// kind: 'own' = built by hand in campus.js / gym.js, 'basic' = generic block
export const BUILDINGS = [
  { no: '01', name: '活動中心', kind: 'own', rects: [[977, 1292, 1233, 1500]] },
  { no: '02', name: '向陽樓', kind: 'own', m: [[-4.8, 7.45, -42.7, 24.7]] },     // the drawing exaggerates its width; 12 m is right for one room + corridor. Longer than drawn, so that six classrooms fit
  { no: '03', name: '勵志樓', kind: 'own', rects: [[917, 1065, 1000, 1262], [1000, 1065, 1232, 1180], [1160, 1045, 1240, 1210]] },
  { no: '04', name: '餐管科大樓', kind: 'basic', rects: [[424, 640, 560, 893]], floors: 4, side: 'e' },
  { no: '05', name: '資源大樓', kind: 'basic', rects: [[604, 330, 710, 857]], floors: 2, side: 'w', wall: 'cream' },
  { no: '06', name: '晴峰樓', kind: 'own', rects: [[746, 782, 1107, 893], [848, 765, 1028, 782]] },
  { no: '07', name: '機械科大樓', kind: 'basic', rects: [[1268, 580, 1418, 860]], floors: 3, side: 'w' },
  { no: '08', name: '汽車科大樓', kind: 'basic', rects: [[270, 415, 371, 670], [328, 388, 371, 415]], floors: 2, side: 'e', wall: 'cream' },
  { no: '09', name: '園藝科大樓', kind: 'basic', rects: [[424, 388, 560, 640]], floors: 3, side: 'e', wall: 'cream' },
  { no: '10', name: '食加科大樓', kind: 'basic', rects: [[1115, 388, 1216, 624]], floors: 4, side: 'e' },
  { no: '11', name: '電機科大樓', kind: 'basic', rects: [[1268, 144, 1418, 320], [1300, 320, 1418, 538], [1283, 480, 1300, 538]], floors: 4, side: 'w' },
  { no: '12', name: '電子科大樓', kind: 'basic', rects: [[465, 180, 805, 266], [484, 147, 805, 180]], floors: 4, side: 's' },
  { no: '13', name: '圖書館', kind: 'basic', rects: [[813, 147, 993, 266]], floors: 4, side: 's', wall: 'brick' },
  { name: '值勤室', kind: 'basic', rects: [[1005, 180, 1210, 264]], floors: 2, side: 's', wall: 'cream' },
  { name: '多功能教室', kind: 'basic', rects: [[545, 1005, 613, 1083]], floors: 1, side: 'e', wall: 'cream' },
  { name: '底盤工場', kind: 'basic', rects: [[120, 400, 203, 460], [118, 460, 260, 680], [150, 680, 211, 735]], floors: 2, side: 'e', wall: 'metal' },
  { name: '校長宿舍', kind: 'basic', rects: [[1157, 1210, 1243, 1262]], floors: 1, side: 's', wall: 'cream' },
  { name: '資源回收室', kind: 'basic', rects: [[1333, 1230, 1412, 1300]], floors: 1, side: 'w', wall: 'metal' },
  { name: '車棚', kind: 'own', rects: [[1333, 1312, 1412, 1470]] },
  { name: '溫室', kind: 'own', rects: [[205, 790, 318, 838]] },
  { name: '網室', kind: 'own', rects: [[172, 740, 290, 775]] },
];
export const rectsOf = (b) => b.m || b.rects.map(rect);

export const LAWNS = [                                  // green areas
  [742, 325, 1057, 780], [1057, 390, 1112, 765], [1112, 632, 1208, 895], [1057, 300, 1215, 340],
  [613, 965, 778, 1003], [640, 1318, 771, 1405], [466, 1103, 600, 1212], [466, 1218, 600, 1403],
  [1003, 1183, 1157, 1262], [917, 960, 1235, 1062], [960, 930, 1230, 960], [1280, 1233, 1317, 1320],
  [48, 127, 462, 392], [445, 262, 545, 386], [365, 925, 432, 1505], [365, 1466, 778, 1505],
  [270, 682, 345, 880], [1222, 150, 1266, 268], [1419, 165, 1446, 575], [1252, 540, 1418, 578], [1255, 862, 1415, 890], [1262, 1181, 1415, 1214],
  [1236, 1322, 1290, 1500], [446, 952, 546, 1055], [622, 1003, 690, 1300],
].map(rect);
// broadleaf trees: [px rect, spacing px, crown radius m]
const TREE_AREAS = [
  [[62, 140, 455, 385], 36, 2.9], [[455, 270, 540, 385], 36, 2.6], [[385, 940, 420, 1500], 34, 2.3], [[430, 1478, 690, 1500], 34, 2.2],
  [[750, 305, 1050, 322], 32, 2.5], [[1070, 312, 1205, 330], 28, 1.9], [[1072, 400, 1104, 610], 34, 2.2], [[1075, 640, 1200, 745], 38, 2.4],
  [[1160, 760, 1204, 890], 34, 2.3], [[765, 905, 825, 920], 36, 2.1], [[985, 958, 1220, 1004], 40, 2.3], [[935, 1038, 1150, 1052], 34, 1.9],
  [[455, 962, 540, 1045], 38, 2.3], [[480, 1118, 590, 1200], 40, 1.8], [[585, 1225, 596, 1395], 34, 1.4],
  [[660, 1342, 745, 1400], 40, 2.3], [[1232, 160, 1258, 262], 34, 2.1], [[1428, 175, 1440, 568], 32, 1.7], [[1262, 550, 1410, 570], 34, 1.9],
  [[1265, 870, 1410, 882], 34, 1.7], [[1272, 1190, 1410, 1206], 34, 1.8], [[1246, 1335, 1284, 1490], 34, 2.1], [[285, 695, 335, 868], 36, 2.1], [[640, 1110, 672, 1290], 46, 2.0],
];
export function rng(seed) { let a = seed; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const TREES = (() => {
  const r = rng(7), out = [], solid = BUILDINGS.flatMap(rectsOf);
  for (const [[x0, y0, x1, y1], sp, R] of TREE_AREAS) {
    const nx = Math.max(1, Math.round((x1 - x0) / sp)), ny = Math.max(1, Math.round((y1 - y0) / sp));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = X(x0 + (x1 - x0) * (i + 0.5 + (r() - .5) * 0.5) / nx), z = Z(y0 + (y1 - y0) * (j + 0.5 + (r() - .5) * 0.5) / ny);
      if (solid.some(([a, b, c, d]) => x > a - 1.3 && x < b + 1.3 && z > c - 1.3 && z < d + 1.3)) continue;
      if (Math.hypot(x - X(1083), z - Z(1013)) < 4.5) continue;                  // keep 勵志亭 clear
      out.push([x, z, R * (0.85 + r() * 0.3)]);
    }
  }
  return out;
})();
export const PALMS = (() => {
  const p = [];
  for (let z = -10.5; z <= 7; z += 4.4) p.push([10.6, z], [13.6, z + 2.2]);                       // west side (south of the big steps)
  for (let z = -31; z <= 7; z += 4.4) p.push([22.6, z], [25.6, z + 2.2 > 7.5 ? 7.5 : z + 2.2]);    // east side
  for (let z = 28; z <= 38; z += 4.8) p.push([6.4, z]);                                            // lawn edge beside the drive
  for (const [a, b] of [[1020, 1200], [1050, 1215], [1080, 1200], [1110, 1215], [1140, 1200], [1035, 1245], [1095, 1245]]) p.push([X(a), Z(b)]);
  return p;
})();

// running track: an oval plus the 100 m straight on its east side
export const TRACK = { cx: X(913), cz: -106.5, R: 21.7, half: 7.8, lanes: 6, lane: 1.04, straight: [X(1015), X(1055), -137, -72.5] };
export const CIRCLE = { x: X(871), z: Z(953), r: 6.3 };                // 圓環
export const FLOWER = { x: X(527), z: Z(1275), r: 7.2 };               // 花卉實習場
export const PAVILION = { x: X(1083), z: Z(1013) };                    // 勵志亭
export const SPORTS = rect([1262, 892, 1411, 1178]);                   // 綜合球場
export const HOOP_COURTS = [927, 997, 1062].map((py) => ({ x0: 86.4, x1: 102.6, z: Z(py) }));
export const DRIVE = [10, 34, 9, GZ];                                  // asphalt yard behind the gate
export const AVENUE = [7.6, 28.6, -34, 9];
export const GYM = rect([977, 1292, 1233, 1500]);
export const PARKING = rect([455, 1422, 612, 1466]);

const C = { base: '#c9c7c0', lawn: '#6f9f4a', tree: '#33672f', palm: '#4f8a3a', road: '#6b6a66', bld: '#b9aca4', own: '#e9ddd0', edge: '#8d827b', track: '#b5432f' };
export const MAP_AREA = { x0: -112, x1: 120, z0: -174, z1: 66 };
// static map picture (k canvas pixels per metre), shared by the minimap, the full-screen map and the sign by the gate
export function mapCanvas(k = 7) {
  const A = MAP_AREA, c = document.createElement('canvas'); c.width = (A.x1 - A.x0) * k; c.height = (A.z1 - A.z0) * k;
  const g = c.getContext('2d'); g.scale(k, k); g.translate(-A.x0, -A.z0);
  const R = ([x0, x1, z0, z1], col) => { g.fillStyle = col; g.fillRect(x0, z0, x1 - x0, z1 - z0); };
  const O = (x, z, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); };
  R([A.x0, A.x1, A.z0, A.z1], '#8a9a78');
  g.fillStyle = C.base; g.beginPath(); BOUNDS.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); g.fill();
  g.strokeStyle = '#8c3a2e'; g.lineWidth = 0.7; g.stroke();
  R([A.x0, A.x1, 47.5, 71.5], C.road); R([70.6, 73.4, 44.8, 75.2], '#f2f2ec'); R([59.8, 70.6, 44.9, 46.4], '#a0624f'); R([73.4, 84.2, 73.4, 75], '#a0624f'); R([120, 133, 36, 46], '#e98ba2'); R([98, 116, 78, 92], '#b8352c'); R([15.5, 23.6, 43, 48], C.road);
  for (const l of LAWNS) R(l, C.lawn);
  R(AVENUE, '#bda894'); R(DRIVE, C.road); R(PARKING, C.road);
  const T = TRACK, oval = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(T.cx, T.cz - T.half, r, Math.PI, 0); g.arc(T.cx, T.cz + T.half, r, 0, Math.PI); g.closePath(); g.fill(); };
  R(T.straight, C.track); oval(T.R, C.track); oval(T.R - T.lanes * T.lane, '#79ad4e');
  R(SPORTS, '#c8573f');
  g.strokeStyle = '#fff'; g.lineWidth = 0.25; for (const h of HOOP_COURTS) { g.strokeRect(h.x0, h.z - 4.6, h.x1 - h.x0, 9.2); g.beginPath(); g.moveTo((h.x0 + h.x1) / 2, h.z - 4.6); g.lineTo((h.x0 + h.x1) / 2, h.z + 4.6); g.stroke(); }
  O(CIRCLE.x, CIRCLE.z, CIRCLE.r, '#e3ded9'); O(CIRCLE.x, CIRCLE.z, CIRCLE.r - 1.4, C.lawn);
  O(FLOWER.x, FLOWER.z, FLOWER.r, '#e6e0d8'); O(FLOWER.x, FLOWER.z, FLOWER.r - 1.2, '#b8563f'); O(PAVILION.x, PAVILION.z, 2.6, '#8a3d2c');
  for (const b of BUILDINGS) for (const q of rectsOf(b)) { R(q, C.edge); R([q[0] + .5, q[1] - .5, q[2] + .5, q[3] - .5], b.no && b.kind === 'own' ? C.own : C.bld); }
  R([-2, 9.5, GZ - .5, GZ + .5], '#a33b2e'); R([23.6, 34, GZ - 1.7, GZ + 1.7], '#a33b2e');
  for (const [x, z, r] of TREES) O(x, z, r * 0.8, C.tree);
  for (const [x, z] of PALMS) O(x, z, 1.2, C.palm);
  return c;
}
export const LABELS = [
  ...BUILDINGS.map((b) => { const q = rectsOf(b)[b.name === '勵志樓' ? 1 : 0]; return { t: b.name, no: b.no, x: (q[0] + q[1]) / 2, z: (q[2] + q[3]) / 2 }; }),
  { t: '操場', x: TRACK.cx, z: TRACK.cz }, { t: '綜合球場', x: (SPORTS[0] + SPORTS[1]) / 2, z: Z(1140) }, { t: '圓環', x: CIRCLE.x, z: CIRCLE.z }, { t: '椰林大道', x: 18, z: -14 },
  { t: '校門', x: 18, z: 46 }, { t: '花卉實習場', x: FLOWER.x, z: FLOWER.z }, { t: '勵志亭', x: PAVILION.x, z: PAVILION.z }, { t: '電子三甲（4F）', x: 1, z: 3 },
];
