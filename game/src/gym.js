// 活動中心: the hall east of the gate yard. Walk-in, six badminton courts, stage, bleachers, racket table.
import * as THREE from 'three';
import * as T from './textures.js';
import { box } from './physics.js';
import { GYM } from './map.js';

export const COURT = { L: 13.4, W: 6.1, NET: 1.55 };

export function buildGym({ add, block, plane, flat, M, std }, phys, info) {
  const [x0, x1, z0, z1] = GYM, h = 10.5, t = 0.3;
  const peach = std({ color: 0xdcae82 }), inner = std({ color: 0xf0ece2 }), teal = std({ color: 0x3fa58c }), white = std({ color: 0xf6f5f0 });
  const dz0 = 25.4, dz1 = 29.4, nx0 = 44, nx1 = 47.2;                 // west entrance, north side door
  const wall = (a, b, y0, y1, c, d) => block(a, b, y0, y1, c, d, y0 >= 7.4 ? M.white : peach);
  // shell: peach tiles below, white tile band above (ref/地圖/霧峰農工大門視角.jpg)
  for (const [y0, y1] of [[0, 3.2], [3.2, 7.4], [7.4, h]]) {
    if (y0 === 0) { wall(x0, x0 + t, y0, y1, z0, dz0); wall(x0, x0 + t, y0, y1, dz1, z1); wall(x0 + t, nx0, y0, y1, z0, z0 + t); wall(nx1, x1 - t, y0, y1, z0, z0 + t); }
    else { wall(x0, x0 + t, y0, y1, z0, z1); wall(x0 + t, x1 - t, y0, y1, z0, z0 + t); }
    wall(x1 - t, x1, y0, y1, z0, z1); wall(x0 + t, x1 - t, y0, y1, z1 - t, z1);
  }
  // white columns outside + window strips on both faces of the long walls
  for (let x = x0 + 2.4; x < x1; x += 5.7) for (const z of [z0 - 0.2, z1 + 0.2]) if (!(z < 20 && x > nx0 - 0.6 && x < nx1 + 0.6)) block(x - 0.3, x + 0.3, 0, 7.4, z - 0.2, z + 0.2, white, { collide: false });
  const win = std({ map: T.windowsTex(12, 1, { frame: '#e9e9e4', glass: '#9fc3d4' }), transparent: true, roughness: 0.4 });
  const winIn = new THREE.MeshBasicMaterial({ map: T.windowsTex(12, 1, { frame: '#f4f4f0', glass: '#dff0f8' }), transparent: true });
  const W = x1 - x0 - 1, cx = (x0 + x1) / 2;
  plane(W, 2.4, win, new THREE.Vector3(cx, 5.4, z0 - 0.02), Math.PI); plane(W, 2.4, win, new THREE.Vector3(cx, 5.4, z1 + 0.02));
  plane(W, 2.4, winIn, new THREE.Vector3(cx, 5.6, z0 + t + 0.02)); plane(W, 2.4, winIn, new THREE.Vector3(cx, 5.6, z1 - t - 0.02), Math.PI);
  // roof: ceiling slab, teal deck, rows of solar panels
  block(x0 - 0.4, x1 + 0.4, h, h + 0.35, z0 - 0.4, z1 + 0.4, teal);
  plane(x1 - x0 - 0.6, z1 - z0 - 0.6, inner, new THREE.Vector3(cx, h - 0.02, (z0 + z1) / 2), 0, Math.PI / 2);
  const pv = std({ color: 0x22345c, roughness: 0.25, metalness: 0.4 });
  for (let z = z0 + 4; z < z1 - 2; z += 7.6) { const p = block(x0 + 2, x1 - 2, h + 1.5, h + 1.62, z - 2.6, z + 2.6, pv, { collide: false }); p.rotation.x = 0.16; for (let x = x0 + 4; x < x1 - 2; x += 8) block(x - .05, x + .05, h + .3, h + 1.6, z - .05, z + .05, white, { collide: false }); }
  const truss = std({ color: 0xc9ccd0, metalness: 0.5 });
  for (let x = x0 + 4; x < x1; x += 5.6) block(x - 0.1, x + 0.1, h - 0.9, h - 0.6, z0 + t, z1 - t, truss, { collide: false });
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const x of [43.5, 51, 58.8, 66.2]) for (const z of [18.9, 27.4, 35.9]) block(x - 0.6, x + 0.6, h - 1.05, h - 0.95, z - 0.25, z + 0.25, lamp, { collide: false, shadow: false });
  // entrance: canopy, name, side columns
  block(x0 - 2.6, x0, 3.3, 3.65, dz0 - 1.6, dz1 + 1.6, M.white, { collide: false });
  for (const z of [dz0 - 1.3, dz1 + 1.3]) block(x0 - 2.4, x0 - 2, 0, 3.3, z - .2, z + .2, white);
  plane(9, 1.5, new THREE.MeshStandardMaterial({ map: T.textLabel('活 動 中 心', { color: '#8a2b22', font: 'bold 92px "DFKai-SB","Microsoft JhengHei"', w: 768, h: 128 }), transparent: true }), new THREE.Vector3(x0 - 0.03, 8.9, 27.4), -Math.PI / 2);

  // ---- inside
  const floor = std({ map: T.wood([196, 146, 88]), roughness: 0.45 }); floor.userData.m = 3;
  flat(x0 + t, x1 - t, z0 + t, z1 - t, floor, 2);
  flat(x0 - 2.6, x0 + t, dz0, dz1, M.pavers, 2);
  const green = std({ color: 0x2c7a58, roughness: 0.7 }), line = std({ color: 0xf6f6f2 });
  const netC = document.createElement('canvas'); netC.width = netC.height = 64; { const g = netC.getContext('2d'); g.strokeStyle = '#26312c'; g.lineWidth = 5; for (let i = 0; i <= 64; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.moveTo(0, i); g.lineTo(64, i); g.stroke(); } }
  const nt = new THREE.CanvasTexture(netC); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set(20, 2.6);
  const net = new THREE.MeshStandardMaterial({ map: nt, transparent: true, side: THREE.DoubleSide });
  info.courts = [];
  for (const cz of [27.4, 18.9, 35.9]) for (const ccx of [47.2, 62.6]) {
    const { L, W: w, NET } = COURT, a = ccx - L / 2, b = ccx + L / 2, c = cz - w / 2, d = cz + w / 2, k = 0.04;
    flat(a - 0.7, b + 0.7, c - 0.6, d + 0.6, green, 3);
    const ln = (p, q, r, s) => flat(p, q, r, s, line, 4);
    for (const z of [c, c + 0.46, d - 0.46 - k, d - k]) ln(a, b, z, z + k);
    for (const x of [a, a + 0.76, ccx - 1.98, ccx + 1.98 - k, b - 0.76, b - k]) ln(x, x + k, c, d);
    ln(a, ccx - 1.98, cz - k / 2, cz + k / 2); ln(ccx + 1.98, b, cz - k / 2, cz + k / 2);
    for (const z of [c - 0.05, d + 0.05]) block(ccx - 0.04, ccx + 0.04, 0, NET, z - 0.04, z + 0.04, M.dark, { collide: false });
    plane(w, 0.76, net, new THREE.Vector3(ccx, NET - 0.38, cz), Math.PI / 2);
    block(ccx - 0.02, ccx + 0.02, NET - 0.05, NET + 0.02, c, d, line, { collide: false });
    phys.addStaticBox(0.04, NET / 2, w / 2 + 0.1, { x: ccx, y: NET / 2, z: cz });
    info.courts.push({ cx: ccx, cz });
  }
  // stage at the east end
  block(71.4, x1 - t, 0, 1.0, 17, 37.8, std({ map: T.wood([130, 84, 50]) }));
  const curtain = std({ color: 0x8c1f26, roughness: 0.95 });
  for (let z = 17.2; z < 37.8; z += 0.8) block(x1 - 0.75, x1 - 0.5, 1, 7.2, z, z + 0.55, curtain, { collide: false });
  block(x1 - 0.9, x1 - 0.5, 7.0, 8.0, 16.6, 38.2, curtain, { collide: false });
  plane(14, 1.2, new THREE.MeshBasicMaterial({ map: T.textLabel('霧峰農工　誠毅勤樸', { color: '#f2cf6a', font: 'bold 84px "DFKai-SB","Microsoft JhengHei"', w: 1024, h: 96 }), transparent: true }), new THREE.Vector3(x1 - 0.95, 7.5, 27.4), -Math.PI / 2);
  block(72.2, 72.9, 1.0, 2.1, 20, 20.9, M.woodDark);
  // bleachers along both long walls (leave the side door clear)
  const bl = std({ color: 0x3a78b8 }), bl2 = std({ color: 0xd0d4d8 });
  for (let k = 0; k < 2; k++) {
    for (const [a, b] of [[x0 + 1.5, nx0 - 0.8], [nx1 + 0.8, 70]]) block(a, b, 0, 0.42 * (2 - k), z0 + t + k * 0.8, z0 + t + (k + 1) * 0.8, k ? bl : bl2);
    block(x0 + 1.5, 70, 0, 0.42 * (2 - k), z1 - t - (k + 1) * 0.8, z1 - t - k * 0.8, k ? bl : bl2);
  }
  // racket table by the entrance
  block(39.0, 39.8, 0, 0.74, 20.6, 23.6, std({ color: 0x7d8a94 }));
  info.racketSpot = new THREE.Vector3(39.4, 0.76, 22.1);
  for (let i = 0; i < 6; i++) {
    const r = makeRacket(phys, new THREE.Vector3(39.15, 0.8, 20.9 + i * 0.45), i); void r;
  }
}

const COLS = [0xd8342c, 0x2c6fd0, 0xf0b428, 0x2f9a5a, 0xe8e8e8, 0x7b3fb5];
let strings = null;
export function makeRacket(phys, pos, i = 0) {
  if (!strings) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 1.5;
    for (let k = 2; k < 64; k += 6) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 64); g.moveTo(0, k); g.lineTo(64, k); g.stroke(); }
    strings = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), transparent: true, side: THREE.DoubleSide, alphaTest: 0.2 });
  }
  const fr = new THREE.MeshStandardMaterial({ color: COLS[i % COLS.length], roughness: 0.35, metalness: 0.3 }), gr = new THREE.MeshStandardMaterial({ color: 0x222222 });
  const g = new THREE.Group();
  g.add(box(0.03, 0.18, 0.03, gr, 0, 0, 0)); g.add(box(0.012, 0.24, 0.012, fr, 0, 0.21, 0));
  const head = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.007, 6, 24), fr); head.scale.y = 1.2; head.position.y = 0.46; head.userData.half = new THREE.Vector3(0.11, 0.11, 0.012); g.add(head);
  const st = new THREE.Mesh(new THREE.CircleGeometry(0.112, 20), strings); st.scale.y = 1.2; st.position.y = 0.46; g.add(st);
  g.position.copy(pos); g.rotation.set(Math.PI / 2, 0, -Math.PI / 2, 'YXZ');                  // lying flat
  return phys.addProp(g, { mass: 0.3, kind: 'racket', name: '羽球拍', pickable: true, damage: 9 });
}
