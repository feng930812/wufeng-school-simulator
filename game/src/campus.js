// Campus around the classroom, from ref/ photos:
//   校門.png / 校門2.png / 校門口.png      -> gate: white-tiled tower with red pyramid roof, guard house,
//                                             school-name wall with red tile roof, LED board, mural sliding gate
//   椰林大道-左向陽樓-右勵志樓.png, 場景-… -> palm avenue (royal palms, brick pavers) between the two buildings
//   向陽樓側面*.png                         -> 向陽樓: 5-storey grey fair-faced concrete, balcony bands, white columns,
//                                             honour banners on the end wall facing the gate
// The classroom (classroom.js) is on the ground floor of 向陽樓; its corridor opens onto the avenue at z ≈ 8..14.
// Axes: -Z = north (blackboard side), +X = east. Gate is at the south end (z ≈ 45).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './textures.js';
import { box } from './physics.js';

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });

export function buildCampus(scene, phys, mats, info) {
  const added = [];
  const add = (m) => { scene.add(m); added.push(m); return m; };
  const tex = (t, x, y) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(x, y); return c; };
  const M = {
    concrete: T.concrete(), white: T.whiteTiles(), roof: T.roofTiles(), pavers: T.pavers(), plaza: T.pavers([178, 176, 170]),
    asphalt: T.asphalt(), grass: T.grassTex(),
  };
  // solid box: mesh + static collider. faces: optional per-face materials
  function block(x0, x1, y0, y1, z0, z1, mat, { collide = true, shadow = true } = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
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
  const flat = (x0, x1, z0, z1, mat, y = 0.003) => plane(x1 - x0, z1 - z0, mat, new THREE.Vector3((x0 + x1) / 2, y, (z0 + z1) / 2), 0, -Math.PI / 2);

  // ------------------------------------------------------------ ground
  flat(-260, 290, -260, 280, std({ map: tex(M.grass, 220, 216) }), -0.01);
  flat(10, 18, -38, 44, std({ map: tex(M.pavers, 4, 41) }));                       // 椰林大道
  flat(-6, 38, 14.3, 44, std({ map: tex(M.plaza, 22, 15) }), 0.002);              // front plaza
  flat(7.4, 10, 8.2, 14.3, std({ map: tex(M.plaza, 1.3, 3) }), 0.002);            // corridor exit to avenue
  flat(-30, 60, 47.5, 62, std({ map: tex(M.asphalt, 30, 5) }), 0.004);            // road outside the gate
  for (const [x0, x1, z0, z1] of [[-30, 60, 47.3, 47.5]]) flat(x0, x1, z0, z1, std({ color: 0xf2f2f2 }), 0.006);
  // yellow & white road markings
  for (let x = -26; x < 58; x += 6) flat(x, x + 3, 54.6, 54.8, std({ color: 0xf5f5f0 }), 0.007);
  flat(-30, 60, 47.8, 47.95, std({ color: 0xe8c33a }), 0.007);

  // ------------------------------------------------------------ 向陽樓 shell
  const H = 3.2, FL = 3.6, TOP = 18.2;
  const conc = std({ map: tex(M.concrete, 6, 4) });
  const concV = std({ map: tex(M.concrete, 1, 1) });
  // other ground-floor rooms north & south of our classroom
  block(-4.8, 4.6, 0, H + 0.2, -14.2, -5.7, conc);
  block(-4.8, 4.6, 0, H + 0.2, 5.7, 14.2, conc);
  // upper floors mass (rooms)
  const upper = block(-4.8, 4.75, H + 0.2, TOP, -14.2, 14.2, conc);
  // west face windows (outside the classroom windows side)
  const winW = std({ map: T.windowsTex(18, 4, { wall: '#8f8f8b' }), roughness: 0.6 });
  plane(28.4, TOP - H - 0.6, winW, new THREE.Vector3(-4.82, (TOP + H) / 2, 0), -Math.PI / 2);
  // corridor-side facade of rooms (east, behind the balconies)
  const winE = std({ map: T.windowsTex(18, 4, { wall: '#a3a39e', glass: '#3f4a50' }), roughness: 0.6 });
  plane(28.4, TOP - H - 0.6, winE, new THREE.Vector3(4.77, (TOP + H) / 2, 0), Math.PI / 2);
  // balcony slabs + parapet bands on every upper floor, roof slab
  for (let k = 1; k <= 4; k++) {
    const y = k * FL;
    block(4.75, 7.45, y - 0.25, y, -14.2, 14.2, conc, { collide: k === 1 });
    block(7.2, 7.45, y, y + 1.1, -14.2, 14.2, concV, { collide: false });
  }
  block(4.75, 7.45, TOP - 0.3, TOP, -14.2, 14.2, conc, { collide: false });
  block(-2.5, 3.5, TOP, TOP + 2.2, -6, 6, std({ color: 0x5f5f5c }), { collide: false });   // dark roof block (photo)
  // white columns along the balcony front, full height
  const colMat = std({ color: 0xe9e7e1, roughness: 0.6 });
  for (let z = -13; z <= 14; z += 3) {
    if (z < 8) block(7.12, 7.48, H + 0.1, TOP, z - 0.18, z + 0.18, colMat, { collide: false });
    else block(7.12, 7.48, 0, TOP, z - 0.18, z + 0.18, colMat);
  }
  // building name on the 2nd floor parapet
  plane(4.2, 0.6, new THREE.MeshBasicMaterial({ map: T.textLabel('向　陽　樓', { color: '#3a3a3a', font: 'bold 72px "DFKai-SB", "Microsoft JhengHei"', w: 512, h: 96 }), transparent: true }),
    new THREE.Vector3(7.47, FL + 0.55, 0), Math.PI / 2);
  // honour banners on the south end wall, facing the gate
  plane(7.5, 13, new THREE.MeshStandardMaterial({ map: T.banners(), transparent: true, roughness: 0.9 }), new THREE.Vector3(-0.3, 11.2, 14.22));
  // entrance stairs + landing at the south end (photo: wide concrete stairs)
  for (let s = 0; s < 6; s++) block(-4.6, 4.4, 0, 0.17 * (6 - s), 14.2 + s * 0.35, 14.2 + (s + 1) * 0.35, std({ map: tex(M.concrete, 4, 0.3), color: 0xbdbdb8 }));

  // ------------------------------------------------------------ 勵志樓 (east of the avenue)
  {
    const x0 = 21.5, x1 = 33.5, z0 = -32, z1 = 6, h = 14.6;
    const wt = std({ map: tex(M.white, 12, 14), roughness: 0.7 });
    block(x0, x1, 0, h, z0, z1, wt);
    plane(z1 - z0, h - 1, std({ map: T.windowsTex(20, 4, { wall: '#ecebe6', glass: '#55646b' }), roughness: 0.6 }), new THREE.Vector3(x0 - 0.02, h / 2, (z0 + z1) / 2), -Math.PI / 2);
    for (let k = 1; k <= 3; k++) block(x0 - 1.6, x0, k * 3.6 - 0.2, k * 3.6 + 0.95, z0, z1, std({ color: 0xf1efe9 }), { collide: false });
    block(x0 - 1.6, x0, 3.4, 3.6, z0, z1, std({ color: 0xdedbd3 }), { collide: false });
    for (let z = z0 + 1; z < z1; z += 4) block(x0 - 1.6, x0 - 1.25, 0, h - 0.6, z - 0.18, z + 0.18, std({ color: 0xf6f5f0 }));
    plane(x1 - x0, h, std({ map: T.lizhiWall(), roughness: 0.75 }), new THREE.Vector3((x0 + x1) / 2, h / 2, z1 + 0.02));
    // red & white striped event tent in front (photo)
    const tent = new THREE.Group();
    const stripes = T.textLabel('', { w: 256, h: 64, bg: '#ffffff' });
    const sc = document.createElement('canvas'); sc.width = 256; sc.height = 32; const g2 = sc.getContext('2d');
    for (let i = 0; i < 16; i++) { g2.fillStyle = i % 2 ? '#d83b32' : '#f4f1ea'; g2.fillRect(i * 16, 0, 16, 32); }
    const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace; void stripes;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.1, 4, 1, true), new THREE.MeshStandardMaterial({ map: st, side: THREE.DoubleSide }));
    roof.rotation.y = Math.PI / 4; roof.position.y = 2.9; roof.castShadow = true; tent.add(roof);
    for (const [x, z] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4), std({ color: 0xcccccc, metalness: .6 })); p.position.set(x, 1.2, z); tent.add(p); }
    tent.position.set(19.6, 0, 10); add(tent);
    phys.addStaticBox(0.05, 1.2, 0.05, { x: 19.6 - 2.3, y: 1.2, z: 10 - 2.3 }); phys.addStaticBox(0.05, 1.2, 0.05, { x: 19.6 + 2.3, y: 1.2, z: 10 + 2.3 });
  }
  // building closing the far (north) end of the avenue
  block(2, 30, 0, 13, -48, -40, std({ map: tex(M.white, 14, 7) }));
  plane(28, 12, std({ map: T.windowsTex(16, 4, { wall: '#e6e6e2' }) }), new THREE.Vector3(16, 6.5, -39.98));

  // ------------------------------------------------------------ palm avenue
  const palms = [];
  for (let z = -34; z <= 40; z += 4.6) { palms.push([10.7, z]); palms.push([17.3, z + 2.3]); }
  for (const [x, z] of [[1, 18], [-3, 22], [26, 16], [31, 20], [8.6, 30], [19.5, 36]]) palms.push([x, z]);
  buildPalms(scene, phys, palms);

  // broadleaf trees + hedges
  const leaf = std({ color: 0x3d6e32, roughness: 0.95 }), trunk = std({ color: 0x5b4632 });
  for (const [x, z, r] of [[-8, 30, 3], [-9, 40, 3.4], [36, 38, 3.2], [36, 28, 2.6], [-9, -20, 3], [-9, 6, 2.8], [38, 0, 3]]) {
    const t = add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 3.4, 8), trunk)); t.position.set(x, 1.7, z); t.castShadow = true;
    for (let k = 0; k < 5; k++) {
      const b = add(new THREE.Mesh(new THREE.IcosahedronGeometry(r * (0.55 + Math.random() * 0.3), 1), leaf));
      b.position.set(x + (Math.random() - .5) * r, 4.2 + Math.random() * 1.6, z + (Math.random() - .5) * r); b.castShadow = true;
    }
    phys.addStaticBox(0.3, 1.7, 0.3, { x, y: 1.7, z });
  }
  const hedge = std({ color: 0x4c7a36, roughness: 0.95 });
  for (let z = -30; z < 7; z += 6.5) block(8.2, 9.4, 0, 0.7, z, z + 5, hedge);
  for (let z = -30; z < 4; z += 6.5) block(18.6, 19.8, 0, 0.7, z, z + 5, hedge);
  // white stone sculpture + boulders on the lawn (向陽樓側面.png)
  const stoneM = std({ color: 0xf0f0ee, roughness: 0.5 });
  for (const [x, z, r] of [[1.5, 20.5, 0.35], [2.4, 21.1, 0.28], [3.2, 20.6, 0.3], [-1.5, 21.2, 0.42]]) {
    const s = add(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), stoneM)); s.scale.y = 0.6; s.position.set(x, r * 0.5, z); s.castShadow = true;
    phys.addStaticBox(r, r * 0.6, r, s.position);
  }

  // ------------------------------------------------------------ the gate (south, z ≈ 44.5)
  const GZ = 44.5;
  // school-name wall (west of the entrance) with red tile roof
  block(-1, 10.5, 0, 2.3, GZ - 0.35, GZ + 0.35, std({ map: tex(M.white, 18, 4) }));
  plane(11, 1.7, std({ map: T.schoolSign(), roughness: 0.6 }), new THREE.Vector3(4.75, 1.3, GZ + 0.36));
  gableRoof(scene, -1.3, 10.8, 2.3, GZ, 1.3, 0.55, M.roof);
  block(-1, 10.5, 0, 0.35, GZ + 0.35, GZ + 0.7, std({ color: 0x8a8a86 }));               // grey plinth
  // LED board on a post behind the wall
  block(3.4, 3.7, 0, 5.6, GZ - 1.4, GZ - 1.1, std({ color: 0x333333 }));
  const led = block(2.0, 5.1, 4.0, 6.6, GZ - 1.45, GZ - 1.2, std({ color: 0x111111 }), { collide: false });
  plane(2.9, 2.4, new THREE.MeshBasicMaterial({ map: T.ledBoard() }), new THREE.Vector3(3.55, 5.3, GZ - 1.18)); void led;
  // mural sliding gate, half open
  block(10.5, 14.2, 0, 1.4, GZ - 0.1, GZ + 0.1, std({ map: T.gateMural() }));
  // guard tower (white tiles) + pyramid roof
  const tw = std({ map: tex(M.white, 4, 14), roughness: 0.6 });
  const tx0 = 18, tx1 = 21.4, tz0 = GZ - 1.7, tz1 = GZ + 1.7;
  for (const [x0, x1] of [[tx0, tx0 + 0.6], [tx1 - 0.6, tx1]]) for (const [z0, z1] of [[tz0, tz0 + 0.6], [tz1 - 0.6, tz1]]) block(x0, x1, 0, 11, z0, z1, tw);
  block(tx0, tx1, 4.6, 8.4, tz0, tz1, tw);                         // solid middle section with square panels
  for (const [dx, dy] of [[-0.45, 0.45], [0.45, 0.45], [-0.45, -0.45], [0.45, -0.45]]) plane(0.7, 0.7, std({ color: 0xc8c8c2 }), new THREE.Vector3((tx0 + tx1) / 2 + dx, 6.6 + dy, tz1 + 0.01));
  block(tx0 - 0.25, tx1 + 0.25, 10.8, 11.25, tz0 - 0.25, tz1 + 0.25, tw, { collide: false });
  const pyr = add(new THREE.Mesh(new THREE.ConeGeometry(2.9, 2.3, 4), std({ map: tex(M.roof, 3, 2) })));
  pyr.rotation.y = Math.PI / 4; pyr.position.set((tx0 + tx1) / 2, 12.4, GZ); pyr.castShadow = true;
  const fin = add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), std({ color: 0x8a2b22 }))); fin.position.set((tx0 + tx1) / 2, 13.6, GZ);
  // guard house under a red gable roof
  block(tx1, 27, 0, 3.0, GZ - 1.6, GZ + 1.6, std({ map: tex(M.white, 8, 4) }));
  plane(4.5, 1.3, std({ map: T.windowsTex(4, 1, { wall: '#f2f1ec' }) }), new THREE.Vector3(24.2, 1.8, GZ + 1.61));
  gableRoof(scene, tx0 - 1.2, 27.4, 3.0, GZ, 4.4, 0.9, M.roof);
  // perimeter walls (low, white with red top) leaving the 4 m entrance open
  const wallM = std({ map: tex(M.white, 20, 1) }), capM = std({ color: 0x9c3a2e });
  for (const [x0, x1] of [[-14, -1], [27, 40]]) { block(x0, x1, 0, 1.6, GZ - 0.15, GZ + 0.15, wallM); block(x0, x1, 1.6, 1.75, GZ - 0.25, GZ + 0.25, capM, { collide: false }); }
  // campus boundary (invisible beyond the trees) + road boundary
  for (const [x, z, hx, hz] of [[13, -50, 40, 0.5], [13, 63, 60, 0.5], [-15, 0, 0.5, 65], [41, 0, 0.5, 65], [-31, 55, 0.5, 9], [61, 55, 0.5, 9]]) phys.addStaticBox(hx, 3, hz, { x, y: 3, z });
  // traffic lights + green road sign outside the gate (校門.png)
  const pole = std({ color: 0x9aa0a4, metalness: 0.6, roughness: 0.4 });
  for (const [x, z] of [[-6, 48.6], [29, 48.6]]) {
    block(x - 0.1, x + 0.1, 0, 5.2, z - 0.1, z + 0.1, pole);
    block(x - 0.05, x + 0.05, 5.0, 5.1, z - 0.05, z + 3, pole, { collide: false });
    const lt = block(x - 0.15, x + 0.15, 4.6, 5.0, z + 2.4, z + 3.2, std({ color: 0x222222 }), { collide: false });
    const red = add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 }))); red.position.set(x, 4.8, z + 3.22); void lt;
  }
  block(31.4, 31.55, 0, 4.4, 47.2, 47.35, pole);
  plane(0.8, 1.9, new THREE.MeshBasicMaterial({ map: signTex() }), new THREE.Vector3(31.48, 3.4, 47.37));

  // basketball court on the west plaza, hoops at both ends
  {
    const cx = 2.5, z0 = 23.5, z1 = 38.5;
    flat(cx - 7, cx + 7, z0, z1, std({ color: 0x3f7f6a, roughness: 0.9 }), 0.005);
    const line = std({ color: 0xf4f4f0 });
    const L = (x0, x1, za, zb) => flat(x0, x1, za, zb, line, 0.007);
    L(cx - 7, cx + 7, z0, z0 + 0.08); L(cx - 7, cx + 7, z1 - 0.08, z1); L(cx - 7, cx - 6.92, z0, z1); L(cx + 6.92, cx + 7, z0, z1);
    L(cx - 7, cx + 7, (z0 + z1) / 2 - 0.04, (z0 + z1) / 2 + 0.04);
    for (const [zs, dir] of [[z0, 1], [z1, -1]]) {
      // key
      L(cx - 2.45, cx - 2.37, Math.min(zs, zs + dir * 5.8), Math.max(zs, zs + dir * 5.8)); L(cx + 2.37, cx + 2.45, Math.min(zs, zs + dir * 5.8), Math.max(zs, zs + dir * 5.8));
      L(cx - 2.45, cx + 2.45, zs + dir * 5.8 - 0.04, zs + dir * 5.8 + 0.04);
      // pole, arm, backboard, ring, net
      const pz = zs - dir * 0.6;
      block(cx - 0.1, cx + 0.1, 0, 3.4, pz - 0.1, pz + 0.1, std({ color: 0x2c5aa0, metalness: 0.4 }));
      block(cx - 0.06, cx + 0.06, 3.2, 3.32, Math.min(pz, zs + dir * 0.6), Math.max(pz, zs + dir * 0.6), std({ color: 0x2c5aa0 }), { collide: false });
      const bz = zs + dir * 0.62;
      block(cx - 0.9, cx + 0.9, 2.9, 3.95, bz - 0.03, bz + 0.03, std({ color: 0xf4f4f4, transparent: true, opacity: 0.85 }));
      const rz = bz + dir * 0.25;
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.012, 6, 24), std({ color: 0xe0521f, metalness: 0.5 })));
      ring.rotation.x = Math.PI / 2; ring.position.set(cx, 3.05, rz);
      const net = add(new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.15, 0.4, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xffffff, wireframe: true })));
      net.position.set(cx, 2.85, rz);
      (info.hoops ||= []).push(new THREE.Vector3(cx, 3.05, rz));
    }
  }
  townhouses(add, block);
  mergeStatic(scene, added);
  outdoorProps(phys, GZ);
  mountains(scene);
  info.campus = { gate: new THREE.Vector3(14, 0, GZ), avenue: 14 };
  info.campusPoints = [new THREE.Vector3(14, 0, -20), new THREE.Vector3(14, 0, 0), new THREE.Vector3(14, 0, 20), new THREE.Vector3(14, 0, 38),
    new THREE.Vector3(5, 0, 26), new THREE.Vector3(24, 0, 24), new THREE.Vector3(9, 0, 11)];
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
function outdoorProps(phys, GZ) {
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
  // bicycles in a rack just inside the gate
  const bikeCols = [0x2c6fbf, 0xd23a3a, 0x2f9a5a, 0xeeeeee, 0x222222, 0xe8b02a];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group(), fr = M(bikeCols[i % bikeCols.length], { metalness: 0.4, roughness: 0.5 });
    for (const z of [-0.52, 0.52]) {
      const w = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.03, 6, 18), tyre); w.rotation.y = Math.PI / 2; w.position.set(0, 0.33, z); w.castShadow = true; g.add(w);
    }
    g.add(box(0.05, 0.05, 1.0, fr, 0, 0.62, 0));            // top tube
    const down = box(0.05, 0.05, 0.75, fr, 0, 0.47, 0.18); down.rotation.x = 0.55; g.add(down);
    g.add(box(0.05, 0.4, 0.05, fr, 0, 0.55, -0.25));          // seat tube
    g.add(box(0.12, 0.04, 0.22, metal, 0, 0.78, -0.28));      // saddle
    g.add(box(0.5, 0.03, 0.03, metal, 0, 0.92, 0.45));        // handlebar
    g.add(box(0.04, 0.34, 0.04, fr, 0, 0.75, 0.45));
    g.add(box(0.06, 0.62, 1.1, new THREE.MeshBasicMaterial({ visible: false }), 0, 0.33, 0));   // wheels' collision volume
    g.position.set(1.8 + i * 0.75, 0, GZ - 4.3); g.rotation.y = 0.12;
    phys.addProp(g, { mass: 11, kind: 'bike', name: '腳踏車', breakable: 9, hp: 2, pickable: true, damage: 28 });
  }
  // bike rack
  // scooters parked outside the gate (heavy, only knock over)
  const scCols = [0xe8e8e8, 0x3a3a3a, 0xc8342c, 0x5aa0d8, 0xf0c13a, 0x777777];
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group(), body = M(scCols[i % scCols.length], { roughness: 0.35, metalness: 0.2 });
    g.add(box(0.36, 0.42, 1.05, body, 0, 0.48, -0.1));       // body
    g.add(box(0.3, 0.12, 0.6, M(0x1d1d1d), 0, 0.75, -0.2));   // seat
    g.add(box(0.3, 0.7, 0.2, body, 0, 0.6, 0.52));            // front shield
    g.add(box(0.62, 0.05, 0.05, metal, 0, 1.0, 0.56));        // handlebar
    g.add(box(0.12, 0.38, 0.38, tyre, 0, 0.19, 0.62));
    g.add(box(0.12, 0.38, 0.38, tyre, 0, 0.19, -0.55));
    g.position.set(0.5 + i * 1.15, 0, GZ + 4.4); g.rotation.y = 0.08;
    phys.addProp(g, { mass: 95, kind: 'scooter', name: '機車', breakable: 40, hp: 4 });
  }
  // potted plants along the avenue & plaza
  const pot = M(0xb5643c), plant = M(0x3f7a33, { roughness: 0.95 });
  for (const [x, z] of [[9.6, 16], [9.6, 20], [18.4, 16], [18.4, 20], [9.6, 30], [18.4, 30], [-5.6, 17.2], [5.4, 17.2]]) {
    const g = new THREE.Group();
    g.add(box(0.55, 0.5, 0.55, pot, 0, 0.25, 0));
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), plant); b.position.y = 0.85; b.castShadow = true; g.add(b);
    g.position.set(x, 0, z);
    phys.addProp(g, { mass: 25, kind: 'pot', name: '盆栽', breakable: 6, hp: 1 });
  }
  // outdoor bins + traffic cones
  for (const [x, z, c] of [[9.4, 24, 0x2f7d3a], [18.6, 25, 0x3c7fbf], [8, 42.5, 0x2f7d3a], [26, 41, 0x3c7fbf]]) {
    const g = new THREE.Group(); g.add(box(0.45, 0.8, 0.45, M(c), 0, 0.4, 0)); g.add(box(0.5, 0.06, 0.5, M(0x222222), 0, 0.83, 0));
    g.position.set(x, 0, z); phys.addProp(g, { mass: 4, kind: 'trash', name: '垃圾桶', pickable: true, damage: 14 });
  }
  const cone = M(0xff6a1a), stripe = M(0xf6f6f6);
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    g.add(box(0.36, 0.04, 0.36, cone, 0, 0.02, 0));
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.6, 12), cone); c.position.y = 0.32; c.castShadow = true; c.userData.half = new THREE.Vector3(0.1, 0.3, 0.1); g.add(c);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.1, 12), stripe); r.position.y = 0.36; g.add(r);
    g.position.set(13 + i * 0.9, 0, GZ + 1.4);
    phys.addProp(g, { mass: 1, kind: 'cone', name: '三角錐', pickable: true, damage: 7 });
  }
}

// 透天厝 rows outside the campus walls: narrow 3-5 storey houses, each with its own facade colour
function townhouses(add, block) {
  const cols = ['#e9e3d6', '#d9d2c4', '#cfd8dc', '#efe0c8', '#d8c7b3', '#e4e4e4', '#c9c2b8', '#dfe8e0'];
  const facades = cols.map((c) => std({ map: T.windowsTex(2, 4, { wall: c, frame: '#9aa0a4', glass: '#4d5a61' }), roughness: 0.8 }));
  const sides = cols.map((c) => std({ color: c }));
  const awn = [0x3b6fb6, 0xc23b32, 0x2f8a4e, 0xd9a13a, 0x777777].map((c) => std({ color: c }));
  let k = 0;
  const row = (x0, x1, z, facing) => {          // facing: +1 => front faces +Z, -1 => faces -Z
    for (let x = x0; x < x1; k++) {
      const w = 4 + (k * 7 % 3), floors = 3 + (k * 5 % 3), h = floors * 3.3, d = 12;
      const zf = z, zb = z - facing * d;
      block(x, x + w - 0.1, 0, h, Math.min(zf, zb), Math.max(zf, zb), sides[k % sides.length], { collide: false });
      const front = add(new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, h - 3.3), facades[k % facades.length]));
      front.position.set(x + w / 2, 3.3 + (h - 3.3) / 2, zf + facing * 0.02); front.rotation.y = facing > 0 ? 0 : Math.PI;
      // ground-floor shop: dark opening + coloured awning
      const shop = add(new THREE.Mesh(new THREE.PlaneGeometry(w - 0.7, 2.6), std({ color: 0x2b2b2b })));
      shop.position.set(x + w / 2, 1.3, zf + facing * 0.02); shop.rotation.y = front.rotation.y;
      block(x + 0.1, x + w - 0.2, 2.9, 3.0, Math.min(zf, zf + facing * 1.2), Math.max(zf, zf + facing * 1.2), awn[k % awn.length], { collide: false });
      x += w;
    }
  };
  row(-30, 62, 64, -1);        // across the road from the gate, facing the school
  row(-50, -16, -52, 1);       // north-west block
  const win = cols.map((c) => std({ map: T.windowsTex(3, 3, { wall: c, frame: '#9aa0a4', glass: '#4d5a61' }), roughness: 0.85 }));
  for (let z = -40; z < 40; z += 14) block(-48, -36, 0, 9 + (z * 3 % 7 + 7) % 7, z, z + 11, win[(z / 14 | 0) & 7], { collide: false });
  for (let z = -40; z < 40; z += 14) block(46, 58, 0, 8 + (z * 5 % 9 + 9) % 9, z, z + 11, win[((z / 14 | 0) + 3) & 7], { collide: false });
}

// low blue-grey hills on the horizon (霧峰 sits against the foothills to the east)
function mountains(scene) {
  const segs = 160, R = 230;
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const east = Math.max(0, Math.cos(a - 0.2));            // higher to the east (+X)
    const n = Math.sin(a * 7) * 0.5 + Math.sin(a * 13 + 1) * 0.3 + Math.sin(a * 29 + 2) * 0.2;
    const h = 14 + east * 55 + n * (10 + east * 18);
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
  m.position.set(13, 0, 5);
  scene.add(m);
}
