// The street in front of the school, after the photos in ref/地圖: a wide road with yellow posts in the middle, the footbridge, the drop-off with the
// YouBike docks by the side gate, the breakfast shop, and what is across the road. All shop names are made up. Traffic and the bus are at the end.
import * as THREE from 'three';
import * as T from './textures.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const ROAD = { x0: -100, x1: 160, n: 47.5, s: 71.5, far: 76.5, mid: 58.8 };                // kerbs (north / south), back of the far pavement, median
export const BUS = { morning: { x: 92, z: 49, dir: -1, door: V(88.5, 0, 46.4) }, home: { x: 91, z: 70, dir: 1, door: V(94.4, 0, 72.9) } };      // where the bus stops; dir: the way it drives
export const BRIDGE = { x0: 70.6, x1: 73.4, y: 5.2, north: V(59.6, 0, 45.6), south: V(84.6, 0, 73.9) };                      // feet of the stairs
const SHOP = V(126, 0, 47.1);

export function buildStreet({ add, block, plane, flat, label, M, std, ramp, gable }, phys, info) {
  const NC = { collide: false }, { x0: RX0, x1: RX1 } = ROAD, white = M.white, red = std({ color: 0xb8352c }), redM = std({ color: 0xb02a24, roughness: 0.6 }), step = std({ color: 0x7c3f31, roughness: 0.9 }), steel = std({ color: 0x8d9296, metalness: 0.5, roughness: 0.5 }), rust = std({ color: 0x5a4a42, roughness: 0.9 }), glass = std({ color: 0x41535c, roughness: 0.2 }), orange = std({ color: 0xe86a1c }), yellowP = std({ color: 0xf2b41c }), brown = std({ color: 0x6b3f30 }), tileG = std({ color: 0x3d6a4c });
  // ---- road surface and paint
  flat(RX0, RX1, ROAD.n, ROAD.s, M.asphalt, 2); flat(RX0, RX1, ROAD.s, ROAD.far + 12, M.plaza, 1); flat(112, RX1, 44.5, 47.3, M.plaza, 1); flat(RX0, RX1, 47.3, 47.5, M.line, 3); flat(RX0, RX1, 71.5, 71.7, M.line, 3);
  for (const z of [47.8, 71.05]) flat(RX0, RX1, z, z + 0.15, red, 3);                                                 // red kerb lines: no stopping (but for buses)
  for (const z of [58, 59.5]) flat(RX0, RX1, z, z + 0.14, M.yellow, 3); for (const z of [53.9, 64]) for (let x = RX0; x < RX1; x += 7) flat(x, x + 3.4, z, z + 0.14, M.line, 3);
  for (let x = RX0 + 2; x < RX1; x += 3.2) if (Math.abs(x - 18) > 9 && Math.abs(x - 111) > 8) { block(x - 0.06, x + 0.06, 0, 0.75, 58.72, 58.84, yellowP, NC); }
  { const bx = [103.5, 118.5, 48.4, 57.6], s = 0.16; flat(bx[0], bx[1], bx[2], bx[2] + s, M.yellow, 4); flat(bx[0], bx[1], bx[3] - s, bx[3], M.yellow, 4); flat(bx[0], bx[0] + s, bx[2], bx[3], M.yellow, 4); flat(bx[1] - s, bx[1], bx[2], bx[3], M.yellow, 4);      // yellow box
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { const p = flat(-5.4, 5.4, -0.08, 0.08, M.yellow, 4); p.position.x = 105.4 + i * 3.7; p.position.z = 53; p.rotation.z = k * 0.9; } }
  const paint = (t, x, z, w, h, rz = 0) => { const p = plane(w, h, new THREE.MeshStandardMaterial({ map: T.textLabel(t, { color: '#f2f2ee', font: 'bold 96px "Microsoft JhengHei"', w: Math.round(128 * w / h), h: 128 }), transparent: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -36 }), V(x, 0.016, z), rz, -Math.PI / 2); return p; };
  paint('公車停靠區', BUS.morning.x, 49.1, 7, 1.3, Math.PI); paint('公車停靠區', BUS.home.x, 69.9, 7, 1.3); paint('慢', 40, 51, 1.8, 2.2, Math.PI / 2); paint('慢', 10, 66, 1.8, 2.2, -Math.PI / 2);

  // ---- the footbridge: white girders, red-brown steps, bright panels along the railing
  {
    const { x0, x1, y } = BRIDGE, panel = std({ map: panels(), roughness: 0.6 }), railP = (w, p, ry) => plane(w, 0.82, panel, p, ry);
    block(x0, x1, y - 0.45, y, 44.75, 75.2, white); for (const z of [46, ROAD.mid, 74]) block(71.5, 72.5, 0, y - 0.45, z - 0.45, z + 0.45, white); block(69.9, 74.1, 0, 0.35, ROAD.mid - 1.6, ROAD.mid + 1.6, M.green);
    const cell = (a, b, z0, z1, yy = y) => { block(a, b, yy, yy + 1.15, z0, z1, white, {}); };
    cell(x0, x0 + 0.1, 46.5, 75.2); cell(x1 - 0.1, x1, 44.75, 73.3); cell(x0, x1, 44.75, 44.85); cell(x0, x1, 75.1, 75.2);
    for (let z = 47.5; z < 73; z += 5) for (const [x, r] of [[x0 - 0.02, -Math.PI / 2], [x1 + 0.02, Math.PI / 2], [x0 + 0.12, Math.PI / 2], [x1 - 0.12, -Math.PI / 2]]) railP(4.9, V(x, y + 0.6, z + 2.4), r);
    const N = 26, stairs = (xa, dir, z0, z1) => {                          // xa: top edge; dir: the way down along x
      const run = 10.8; for (let i = 0; i < N; i++) { const p = xa + dir * run * i / N, q = p + dir * run / N, h = y * (N - i) / N; block(Math.min(p, q), Math.max(p, q), Math.max(0, h - 0.5), h, z0, z1, step, NC); }
      const lo = Math.min(xa, xa + dir * run), hi = Math.max(xa, xa + dir * run); ramp(lo, hi, z0, z1, y, -dir);
      for (const z of [z0 - 0.08, z1 + 0.08]) for (let i = 0; i < 9; i++) { const p = xa + dir * run * i / 9, q = xa + dir * run * (i + 1) / 9, h = y * (9 - i) / 9; block(Math.min(p, q), Math.max(p, q), Math.max(0, h - y / 9 - 0.35), h + 0.75, z - 0.06, z + 0.06, white, { collide: true }); }
    };
    stairs(x0, -1, 44.95, 46.35); stairs(x1, 1, 73.45, 74.95);
    for (const [z, r] of [[ROAD.mid - 7, Math.PI], [ROAD.mid + 7, 0]]) { void r; label('霧峰農工', 2.6, 0.6, V(x1 + 0.05, y - 0.22, z), Math.PI / 2, { color: '#ffffff', bg: '#1f7a45' }); label('霧峰農工', 2.6, 0.6, V(x0 - 0.05, y - 0.22, z), -Math.PI / 2, { color: '#ffffff', bg: '#1f7a45' }); }
  }

  // ---- the drop-off by the side gate: YouBike docks, shelter, a grey gate, the small white house behind the wall
  const stop = (x, z, ry, name) => { block(x - 0.05, x + 0.05, 0, 2.9, z - 0.05, z + 0.05, steel); block(x - 0.42, x + 0.42, 1.55, 2.95, z - 0.04, z + 0.04, std({ color: 0x1c5f9e }), NC); for (const s of [1, -1]) { label('公車站', 0.76, 0.3, V(x, 2.72, z + s * 0.05), s > 0 ? 0 : Math.PI, { color: '#fff' }); label(name, 0.78, 0.22, V(x, 2.36, z + s * 0.05), s > 0 ? 0 : Math.PI, { color: '#1c3a5e', bg: '#ffffff' }); label('產專　往臺中 · 往草屯', 0.78, 0.16, V(x, 2.08, z + s * 0.05), s > 0 ? 0 : Math.PI, { color: '#333', bg: '#f7f3d0' }); } void ry; };
  const shelter = (x, z0, z1, back) => { for (const a of [-1.7, 1.7]) block(x + a - 0.05, x + a + 0.05, 0, 2.5, back - 0.05, back + 0.05, steel); block(x - 2, x + 2, 2.5, 2.6, z0, z1, steel, NC); block(x - 1.75, x + 1.75, 0.3, 2.2, back - 0.03, back + 0.03, glass); block(x - 1.4, x + 1.4, 0.42, 0.48, Math.min(back, back + (z0 + z1) / 2 - back), Math.max(back, (z0 + z1) / 2), M.woodDark); };
  stop(94.4, 47.05, 0, '霧峰農工'); shelter(98, 44.9, 46.6, 45.1); stop(91.6, 72, Math.PI, '霧峰農工'); shelter(95, 73.6, 75.4, 75.3);
  for (let i = 0; i < 8; i++) { const x = 80.5 + i * 0.95; block(x - 0.16, x + 0.16, 0, 0.85, 44.85, 45.1, white, NC); block(x - 0.1, x + 0.1, 0.85, 0.95, 44.86, 45.12, std({ color: 0x2b2e33 }), NC); if (i % 3 !== 1) bikeAt(block, x, 45.8, orange, M.dark); } block(80, 87.7, 0, 0.9, 44.8, 45.15, white, { shadow: false }).visible = false; label('YouBike', 1.5, 0.4, V(79.6, 1.8, 45.3), 0, { color: '#e86a1c', bg: '#fff' }); block(79.5, 79.7, 0, 2.1, 45.1, 45.25, orange);
  block(100.6, 104.4, 0, 2, 44.2, 44.3, steel, NC); label('側門', 0.9, 0.4, V(102.5, 1.5, 44.78), 0, { color: '#333', bg: '#eee' });
  block(106.2, 111.4, 0, 6.4, 31, 41.6, white); gable(105.8, 111.8, 6.4, 36.3, 11.4, 1.5); for (const x of [107.6, 110]) for (const y of [1.6, 4.6]) block(x - 0.5, x + 0.5, y - 0.6, y + 0.6, 41.58, 41.64, glass, NC);
  flat(113, 119.5, 20, 47.5, M.asphalt, 2); flat(112.4, 119.5, 46.4, 47.4, M.green, 4); for (const z of [24, 34]) { block(112.35, 112.5, 0, 8, z - 0.08, z + 0.08, M.concrete); block(112.1, 112.8, 7.2, 7.3, z - 0.04, z + 0.04, M.dark, NC); }
  // pylon behind the lane
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = block(-0.1, 0.1, -13, 13, -0.1, 0.1, steel, NC); l.position.set(136 + sx * 1.6, 13, 16 + sz * 1.6); l.rotation.set(-sz * 0.1, 0, sx * 0.1); } for (const y of [8, 14, 20]) block(133 + y * 0.05, 139 - y * 0.05, y, y + 0.15, 15.9, 16.1, steel, NC);

  // ---- the breakfast shop (E to order)
  {
    const pink = std({ map: stripes('#f08ea4', '#ffffff') }); block(120, 133, 0, 4.6, 36, 46, white); block(120.3, 132.7, 0.02, 2.7, 45.98, 46.03, std({ color: 0x3a342e }), NC); block(120, 133, 4.6, 7.4, 45.6, 46, M.dark, NC);
    label('好早安　早餐店', 7, 1.3, V(125.6, 5.9, 46.04), 0, { color: '#d2416a', bg: '#fff8ef' }); const aw = block(120, 133, 0, 0.06, 0, 2, pink, NC); aw.position.set(126.5, 2.95, 46.8); aw.rotation.x = 0.28;
    block(123.4, 128.6, 0, 1, 45.4, 46.1, steel); label('蛋餅　鐵板麵　大冰奶', 3.4, 0.42, V(126, 0.6, 46.12), 0, { color: '#7a3b12', bg: '#ffe9a8' }); for (const x of [120.7, 132.3]) block(x - 0.08, x + 0.08, 0, 2.8, 47.1, 47.25, steel);
    for (const x of [121.8, 130.6]) { block(x - 0.45, x + 0.45, 0.68, 0.72, 45.1, 45.9, std({ color: 0xd84a3a }), NC); block(x - 0.04, x + 0.04, 0, 0.68, 45.46, 45.54, steel, NC); }
    block(133.2, 133.8, 0, 9.5, 46, 46.6, white); block(133, 134.4, 6, 9.4, 46.1, 46.5, std({ color: 0xf3efe6 }), NC); info.breakfast = SHOP;
  }

  // ---- across the road
  flat(24, 68, ROAD.far, 100, M.grass, 2); flat(3, 24, ROAD.far, 92, M.concrete, 2);
  // 氣功 building: brown, red columns, green eaves, yellow signs
  block(-17, 1.5, 0, 9.4, 78, 92, brown); for (let x = -15.8; x < 1.5; x += 3.3) block(x - 0.38, x + 0.38, 0, 5, 77, 77.8, redM); for (const y of [5, 8.2]) { const e = block(-17.6, 2.1, -0.12, 0.12, -1.1, 1.1, tileG, NC); e.position.set(-7.75, y, 77.4); e.rotation.x = -0.38; }
  for (let x = -14.1; x < 1; x += 3.3) block(x - 0.9, x + 0.9, 5.7, 7.5, 77.9, 78.02, glass, NC); block(-16, 0.5, 9.4, 11.3, 78.2, 78.5, yellowP, NC); label('霧峰氣功養生館', 15, 1.5, V(-7.75, 10.35, 78.18), Math.PI, { color: '#b3261e', bg: '#f4c62c' }); block(-13.6, -1.6, 0.05, 3.2, 77.95, 78.03, std({ color: 0x3a2018 }), NC);
  // car wash: an open steel shed with a tall sign
  for (const x of [4, 10.5, 17, 23.5]) for (const z of [78, 90]) block(x - 0.12, x + 0.12, 0, 4.6, z - 0.12, z + 0.12, rust); block(3.6, 24, 4.6, 4.75, 77.6, 90.6, rust, NC); block(3.6, 24, 0, 4.6, 90.4, 90.6, steel);
  for (let x = 4; x < 23; x += 3.25) { const b = block(-0.05, 0.05, -1.1, 1.1, -0.05, 0.05, rust, NC); b.position.set(x + 1.6, 5.6, 77.8); b.rotation.z = (x % 2 ? 1 : -1) * 0.9; } block(3.8, 23.8, 6.4, 6.5, 77.75, 77.85, rust, NC); block(2.2, 3.4, 0, 8.6, 77.4, 77.8, rust); label('洗車', 1.1, 3, V(2.8, 6.6, 77.38), Math.PI, { color: '#fff', bg: '#2b6cb0', font: 'bold 96px "Microsoft JhengHei"' }); label('自助洗車　汽車美容', 5, 0.7, V(15, 4.1, 77.55), Math.PI, { color: '#1d3a66', bg: '#ffffff' });
  info.washCars = [[8, 84], [14.4, 84.5], [20.4, 83.6]];
  // the house behind the empty lot, and a fence
  block(31, 39, 0, 13, 92, 101, std({ color: 0xd9c8a8 })); for (let k = 0; k < 4; k++) { block(30.6, 39.4, k * 3.2 + 2.9, k * 3.2 + 3.1, 91, 92, white, NC); for (const x of [33, 37]) block(x - 1, x + 1, k * 3.2 + 0.9, k * 3.2 + 2.4, 91.9, 92.02, glass, NC); } block(30.6, 39.4, 13, 13.3, 91.4, 101.4, std({ color: 0x4a7d6a }), NC);
  for (let x = 25; x < 68; x += 2) block(x, x + 1.9, 0.75, 0.82, ROAD.far - 0.04, ROAD.far + 0.04, steel, NC), block(x, x + 0.07, 0, 1, ROAD.far - 0.04, ROAD.far + 0.04, steel, NC);
  info.streetTrees = [[28, 81, 2.1], [44, 80, 2.8], [49, 86, 2.5], [55, 81, 2.2], [61, 88, 2.6], [66, 80, 2], [-22, 80, 2.2], [139, 80, 2.2]];
  // the restaurant with the red roof
  block(98, 116, 0, 3.2, 80, 92, std({ color: 0xe4d8c4 })); gable(97, 117, 3.2, 86, 14.6, 2.8); block(98.6, 115.4, 0.05, 2.6, 79.95, 80.02, std({ color: 0x4a2c22 }), NC); const aw2 = block(97.5, 116.5, 0, 0.06, 0, 3, redM, NC); aw2.position.set(107, 2.9, 78.6); aw2.rotation.x = -0.22; label('阿土伯熱炒', 6, 1.1, V(107, 3.75, 78.4), Math.PI, { color: '#ffe08a', bg: '#a3221c' }); for (const x of [101, 107, 113]) { block(x - 0.6, x + 0.6, 0.7, 0.75, 77.6, 78.8, M.woodDark, NC); block(x - 0.05, x + 0.05, 0, 0.7, 78.15, 78.25, steel, NC); }

  // street lamps
  for (let x = -90; x < 158; x += 31) for (const [z, s] of [[47, 1], [72.2, -1]]) { if (Math.abs(x - 34) < 4 && s > 0) continue; block(x - 0.08, x + 0.08, 0, 8, z - 0.08, z + 0.08, steel); block(x - 0.06, x + 0.06, 7.9, 8, Math.min(z, z + s * 2.4), Math.max(z, z + s * 2.4), steel, NC); block(x - 0.16, x + 0.16, 7.82, 7.94, Math.min(z + s * 1.8, z + s * 2.6), Math.max(z + s * 1.8, z + s * 2.6), std({ color: 0xf4f4e8 }), NC); }
}

function bikeAt(block, x, z, body, tyre) { const NC = { collide: false }; for (const d of [-0.5, 0.5]) block(x - 0.02, x + 0.02, 0.05, 0.63, z + d - 0.29, z + d + 0.29, tyre, NC); block(x - 0.03, x + 0.03, 0.45, 0.58, z - 0.4, z + 0.45, body, NC); block(x - 0.07, x + 0.07, 0.85, 0.92, z + 0.2, z + 0.48, tyre, NC); block(x - 0.26, x + 0.26, 1, 1.04, z - 0.48, z - 0.44, tyre, NC); block(x - 0.15, x + 0.15, 0.75, 0.95, z - 0.75, z - 0.5, body, NC); }
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; }
const stripes = (a, b) => canvasTex(256, 32, (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 16, 0, 16, 32); } });
// the painted railing of the footbridge: waves, flowers, a rainbow
const panels = () => canvasTex(512, 96, (g, w, h) => {
  g.fillStyle = '#2f9bd6'; g.fillRect(0, 0, w, h); for (const [c, y, a] of [['#1f6fb5', 62, 12], ['#3fb57a', 76, 9]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / 26 + y) * a); g.lineTo(w, h); g.fill(); }
  ['#e6392f', '#f29a2e', '#f6dc3c', '#4fb04f'].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 7; g.beginPath(); g.arc(150, 92, 74 - i * 8, Math.PI, 0); g.stroke(); });
  for (const [x, y, c] of [[300, 34, '#f3688f'], [352, 58, '#ffd23e'], [420, 30, '#ff7a3c'], [470, 60, '#f3688f']]) { g.fillStyle = c; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.257) * 12, y + Math.sin(k * 1.257) * 12, 10, 0, 7); g.fill(); } g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
});

// ---- things that drive
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.2, ...o });
const part = (g, w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
const TYRE = mat(0x17181a, { roughness: 0.9 }), HUB = mat(0x9a9fa3), GLASS = mat(0x3b4c57, { roughness: 0.12 }), LAMP = new THREE.MeshBasicMaterial({ color: 0xfff4d0 }), TAIL = new THREE.MeshBasicMaterial({ color: 0xc02018 });
function wheels(g, r, xs, z) { const out = []; for (const x of xs) for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.24, 18), [TYRE, HUB, HUB]); w.rotation.x = Math.PI / 2; w.position.set(x, r, s * z); g.add(w); out.push(w); } return out; }
// everything is built facing +x
function makeCar(col) {
  const g = new THREE.Group(), b = mat(col); part(g, 4.3, 0.55, 1.75, b, 0, 0.6, 0); part(g, 2.3, 0.55, 1.55, GLASS, -0.25, 1.13, 0); part(g, 2, 0.06, 1.5, b, -0.3, 1.43, 0); for (const s of [-0.6, 0.6]) { part(g, 0.05, 0.14, 0.35, LAMP, 2.16, 0.68, s); part(g, 0.05, 0.14, 0.35, TAIL, -2.16, 0.7, s); } g.userData = { wheels: wheels(g, 0.31, [-1.35, 1.35], 0.8), r: 0.31, half: 2.2, w: 0.95 }; return g;
}
function makeScooter(col) {
  const g = new THREE.Group(), b = mat(col), coat = mat([0x2d4a78, 0x444444, 0x7a2f2f][Math.random() * 3 | 0], { roughness: 0.9 }); part(g, 1.1, 0.4, 0.34, b, -0.1, 0.5, 0); part(g, 0.18, 0.75, 0.3, b, 0.55, 0.65, 0); part(g, 0.06, 0.06, 0.62, TYRE, 0.52, 1.02, 0); part(g, 0.32, 0.62, 0.4, coat, -0.15, 1.12, 0); part(g, 0.5, 0.1, 0.1, coat, 0.18, 1.2, 0.2); part(g, 0.5, 0.1, 0.1, coat, 0.18, 1.2, -0.2); part(g, 0.5, 0.14, 0.34, mat(0x22252b, { roughness: 0.9 }), 0.08, 0.8, 0);
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), mat(0xf0f0f0)); h.position.set(-0.1, 1.6, 0); g.add(h); const w = []; for (const x of [-0.5, 0.62]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.1, 16), TYRE); t.rotation.x = Math.PI / 2; t.position.set(x, 0.23, 0); g.add(t); w.push(t); } g.userData = { wheels: w, r: 0.23, half: 0.9, w: 0.4 }; return g;
}
function makeBus() {
  const g = new THREE.Group(), body = mat(0xf4f5f2), teal = mat(0x1d8f86), L = 10.6, W = 2.4; part(g, L, 2.45, W, body, 0, 1.72, 0); part(g, L + 0.02, 0.5, W + 0.02, teal, 0, 0.85, 0); part(g, L * 0.9, 0.18, W * 0.8, body, -0.2, 3.03, 0);
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) if (!(s > 0 && i === 5)) part(g, 1.3, 0.95, 0.03, GLASS, -4.35 + i * 1.5, 2.2, s * (W / 2 + 0.005)); for (const [x, r] of [[0, s > 0 ? 0 : Math.PI]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.36), new THREE.MeshStandardMaterial({ map: T.textLabel('霧峰客運', { color: '#ffffff', font: 'bold 96px "Microsoft JhengHei"', w: 1024, h: 110 }), transparent: true })); m.position.set(x - 1.5, 0.86, s * (W / 2 + 0.02)); m.rotation.y = r; g.add(m); } }
  part(g, 0.04, 1.35, W * 0.88, GLASS, L / 2 + 0.01, 1.95, 0); for (const z of [-0.85, 0.85]) { part(g, 0.05, 0.2, 0.4, LAMP, L / 2 + 0.02, 0.8, z); part(g, 0.05, 0.3, 0.2, TAIL, -L / 2 - 0.02, 1, z); }
  const sign = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: T.textLabel('產專　霧峰農工', { color: '#ffb02e', bg: '#14100a', font: 'bold 84px "Microsoft JhengHei"', w: 768, h: 128 }) })); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); };
  sign(1.9, 0.3, L / 2 + 0.03, 2.8, 0, Math.PI / 2); sign(1.8, 0.28, 2.6, 2.83, W / 2 + 0.02, 0);
  const d = g.userData.door = []; for (const k of [0, 1]) { const p = part(g, 0.56, 2.05, 0.05, GLASS, 3.15 + k * 0.6, 1.4, W / 2 + 0.03); d.push(p); } part(g, 1.3, 2.15, 0.02, mat(0x2a2d31), 3.45, 1.42, W / 2 + 0.005);         // the door is on the right
  Object.assign(g.userData, { wheels: wheels(g, 0.48, [-3.2, 3.4 - 1.4], 1.06), r: 0.48, half: 5.3, w: 1.25 }); return g;
}
const smooth = (a, b, k) => a + (b - a) * k * k * (3 - 2 * k);

export class Traffic {
  constructor(game) {
    this.game = game; this.root = new THREE.Group(); game.scene.add(this.root); this.list = []; this.horn = 0;
    const cols = [0xe9e9e9, 0x2b2e33, 0x9aa1a6, 0x35506f, 0x8c2f2a, 0xd9d4c5]; let i = 0;
    for (const [z, dir, n] of [[52, -1, 3], [56, -1, 2], [61.8, 1, 3], [65.6, 1, 2]]) for (let k = 0; k < n; k++) { const m = i % 4 === 3 ? makeScooter(cols[i % 6]) : makeCar(cols[i % 6]); m.position.set(ROAD.x0 + (k + Math.random() * 0.6) * 260 / n, 0, z); m.rotation.y = dir > 0 ? 0 : Math.PI; this.root.add(m); const v0 = 8 + Math.random() * 4; this.list.push({ m, dir, v0, v: v0, z }); i++; }
    const parked = game.room.washCars || []; for (const [k, [x, z]] of parked.entries()) { const m = makeCar(cols[(k * 2 + 1) % 6]); m.position.set(x, 0, z); m.rotation.y = Math.PI / 2; game.scene.add(m); game.phys.addStaticBox(0.9, 0.75, 2.2, { x, y: 0.75, z }); }
    this.bus = makeBus(); this.bus.visible = false; game.scene.add(this.bus); this.run = null;
  }
  roll(m, d) { for (const w of m.userData.wheels) w.rotation.y -= d / m.userData.r; }
  update(dt) {
    const g = this.game, p = g.player, q = p.pos, near = q.z > 20 || g.night.busy; this.root.visible = near; this.horn -= dt;
    if (near) for (const c of this.list) {
      const x = c.m.position.x, U = c.m.userData; let gap = 1e9; for (const o of this.list) if (o !== c && o.z === c.z) { const d = (o.m.position.x - x) * c.dir; if (d > 0) gap = Math.min(gap, d - U.half - o.m.userData.half); }
      const on = q.y < 1.5 && Math.abs(q.z - c.z) < U.w + 0.9, d = (q.x - x) * c.dir; if (on && d > 0) { gap = Math.min(gap, d - U.half - 0.8); if (gap < 12 && c.v > 3 && this.horn < 0) { this.horn = 2.5; g.audio.horn('scooter'); } }
      const want = Math.min(c.v0, Math.max(0, (gap - 1.5) * 1.1)); c.v += Math.max(-9 * dt, Math.min(3 * dt, want - c.v)); c.m.position.x += c.v * c.dir * dt; this.roll(c.m, c.v * dt);
      if (c.m.position.x * c.dir > (c.dir > 0 ? ROAD.x1 + 8 : -ROAD.x0 + 8)) c.m.position.x = c.dir > 0 ? ROAD.x0 - 8 : ROAD.x1 + 8;
      if (on && q.y < 1.2 && Math.abs(q.x - c.m.position.x) < U.half + 0.35 && Math.abs(q.z - c.z) < U.w + 0.3 && c.v > 2.5 && p.alive && p.state !== 'down' && !(c.hit > 0)) { c.hit = 2; c.v = 0; if (p.state === 'ride') p.dismount(); p.takeHit(Math.max(0, Math.min(p.hp - 1, 35)), V(c.dir * 0.8, 0, q.z > c.z ? 0.6 : -0.6).normalize(), null, true); g.feed('🚗 被車撞了！過馬路走天橋比較安全'); g.audio.thud(); }
      c.hit = Math.max(0, (c.hit || 0) - dt);
    }
    if (this.run) this.run(dt);
  }
  // the bus comes in from 60 m away and stops (leave = false), or pulls out again (leave = true); resolves when it is done
  drive(S, leave, secs) {
    const b = this.bus; b.visible = true; b.rotation.y = S.dir > 0 ? 0 : Math.PI; let t = 0; const at = (k) => S.x + S.dir * (leave ? 62 * k * k : -62 * (1 - k) * (1 - k)); b.position.set(at(0), 0, S.z); let px = at(0);
    return new Promise((r) => { this.run = (dt) => { t += dt; const k = Math.min(1, t / secs), x = at(k); b.position.x = x; this.roll(b, Math.abs(x - px)); px = x; if (k >= 1) { this.run = null; if (leave) b.visible = false; r(); } }; });
  }
  door(open, secs = 0.6) { const d = this.bus.userData.door; let t = 0; return new Promise((r) => { this.run = (dt) => { t += dt; const k = Math.min(1, t / secs), o = open ? k : 1 - k; d[0].position.x = smooth(3.15, 2.62, o); d[1].position.x = smooth(3.75, 4.28, o); if (k >= 1) { this.run = null; r(); } }; }); }
}
