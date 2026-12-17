// Classroom (from ref photo + notes): windows with green curtains on the left, lectern and
// blackboard in front, two doors on the right with a TV above the front door and a phone
// pocket organiser beside it. Corridor outside the doors leads to the school yard.
// Facing the blackboard = looking toward -Z. Left wall x = -W/2, right wall x = +W/2.
import * as THREE from 'three';
import { box } from './physics.js';
import * as T from './textures.js';
import { CAST, PLAYER_SEAT } from './cast.js';
import { groundColliders } from './qingfeng.js';
import { buildCampus, mergeStatic } from './campus.js';

const TAKEN = new Set([PLAYER_SEAT, ...Object.values(CAST).map((c) => c.seat)]);
export const ROOM = { W: 9, D: 11, H: 3.2 };

function std(color, opts = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts }); }

export function buildClassroom(scene, phys) {
  const W = ROOM.W, D = ROOM.D, H = ROOM.H, hw = W / 2, hd = D / 2;
  const mats = {
    floor: std(0xffffff, { map: T.terrazzo(), roughness: 0.55 }),
    brick: std(0xffffff, { map: T.yellowBricks(), roughness: 0.4 }),
    wall: std(0xf1efe8, { map: T.noiseTex('#f1efe8', 10) }),
    ceil: std(0xfafafa),
    frame: std(0x9aa1a6, { metalness: 0.6, roughness: 0.35 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xcfe3ea, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0, side: THREE.DoubleSide }),
    curtain: std(0x6fa596, { side: THREE.DoubleSide, roughness: 0.95 }),
    deskTop: std(0xffffff, { map: T.wood([152, 88, 46]), roughness: 0.55 }),
    deskFrame: std(0xffffff, { map: T.wood([110, 66, 36]) }),
    chair: std(0xffffff, { map: T.wood([170, 108, 58]) }),
    green: std(0x2f6e5c, { roughness: 0.5 }),
    podium: std(0xd9dcdf, { roughness: 0.45, metalness: 0.1 }),
    podiumTrim: std(0xd2583a),
    door: std(0x8b9a8c, { roughness: 0.6 }),
    cabinet: std(0xffffff, { map: T.wood([196, 146, 84]), roughness: 0.6 }),
    bag: std(0x1d2b52, { roughness: 0.85 }),
    white: std(0xf4f4f4),
    black: std(0x161616, { roughness: 0.4 }),
    grass: std(0x6c9d4f),
    track: std(0xb5523a),
  };
  const info = { seats: [], desks: [], spawns: {}, doors: [], interest: [] };
  const add = (m) => { scene.add(m); return m; };

  // ---------- floor / ceiling (static) ----------
  mats.floor.map.repeat.set(W / 0.6, D / 0.6);
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(W, D), mats.floor));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  groundColliders(phys);                                                // whole world ground, with the basement of 晴峰樓
  const ceil = add(new THREE.Mesh(new THREE.PlaneGeometry(W, D), mats.ceil));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H;
  phys.addStaticBox(hw, 0.1, hd, { x: 0, y: H + 0.1, z: 0 });

  // ---------- walls ----------
  const wallT = 0.2;
  function wallSeg(x0, x1, z0, z1, y0, y1, mat, collide = true) {
    // axis-aligned wall piece between (x0,z0)-(x1,z1), thickness wallT
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    const g = new THREE.BoxGeometry(alongX ? len : wallT, y1 - y0, alongX ? wallT : len);
    const m = new THREE.Mesh(g, mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.receiveShadow = true; m.castShadow = true;
    if (mat.map) { mat.map = mat.map.clone(); mat.map.needsUpdate = true; mat.map.repeat.set(len / 2.4, (y1 - y0) / 0.9); }
    add(m);
    if (collide) phys.addStaticBox(alongX ? len / 2 : wallT / 2, (y1 - y0) / 2, alongX ? wallT / 2 : len / 2, m.position);
    return m;
  }
  const brickM = () => mats.brick.clone();
  // front wall (blackboard) z = -hd
  wallSeg(-hw, hw, -hd - wallT / 2, -hd - wallT / 2, 0, 1.0, brickM());
  wallSeg(-hw, hw, -hd - wallT / 2, -hd - wallT / 2, 1.0, H, mats.wall);
  // back wall z = +hd
  wallSeg(-hw, hw, hd + wallT / 2, hd + wallT / 2, 0, 1.0, brickM());
  wallSeg(-hw, hw, hd + wallT / 2, hd + wallT / 2, 1.0, H, mats.wall);

  // left wall: brick up to sill, 4 window bays, wall above
  const sill = 0.95, winTop = 2.55;
  wallSeg(-hw - wallT / 2, -hw - wallT / 2, -hd, hd, 0, sill, brickM());
  wallSeg(-hw - wallT / 2, -hw - wallT / 2, -hd, hd, winTop, H, mats.wall);
  const bays = 4, bayLen = D / bays;
  for (let i = 0; i < bays; i++) {
    const z0 = -hd + i * bayLen, zc = z0 + bayLen / 2;
    // pillars between bays
    const pil = add(new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.04, winTop - sill, 0.22), mats.wall));
    pil.position.set(-hw - wallT / 2, (sill + winTop) / 2, z0 + 0.11);
    phys.addStaticBox(wallT / 2, (winTop - sill) / 2, 0.11, pil.position);
    // aluminium frame + 2 sliding panes, upper fixed pane
    const fr = (w, h, d, x, y, z) => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.frame)); m.position.set(x, y, z); return m; };
    fr(0.08, 0.05, bayLen - 0.22, -hw - 0.05, sill + 0.03, zc + 0.11);
    fr(0.08, 0.05, bayLen - 0.22, -hw - 0.05, winTop - 0.03, zc + 0.11);
    fr(0.08, 0.04, bayLen - 0.22, -hw - 0.05, 2.12, zc + 0.11);
    const paneW = (bayLen - 0.22) / 2;
    for (let k = 0; k < 2; k++) {
      const pz = z0 + 0.22 + paneW * (k + 0.5);
      fr(0.06, winTop - sill, 0.04, -hw - 0.05 + (k ? 0.03 : -0.03), (sill + winTop) / 2, pz - paneW / 2 + 0.02);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(paneW - 0.04, 2.1 - sill - 0.06), mats.glass);
      glass.position.set(-hw - 0.05 + (k ? 0.03 : -0.03), (sill + 2.1) / 2, pz);
      glass.rotation.y = Math.PI / 2;
      phys.addGlass(glass, new THREE.Vector3((paneW - 0.04) / 2, (2.1 - sill - 0.06) / 2, 0.01), { threshold: 30, name: '窗戶' });
      const top = new THREE.Mesh(new THREE.PlaneGeometry(paneW - 0.04, winTop - 2.16), mats.glass);
      top.position.set(-hw - 0.05, (2.14 + winTop) / 2, pz); top.rotation.y = Math.PI / 2;
      phys.addGlass(top, new THREE.Vector3((paneW - 0.04) / 2, (winTop - 2.16) / 2, 0.01), { threshold: 30, name: '窗戶' });
      // security mesh texture feel: thin vertical bars outside
    }
    // curtains (green, gathered at bay edges)
    for (const side of [-1, 1]) {
      const cg = new THREE.PlaneGeometry(0.55, winTop - sill + 0.35, 10, 1);
      const pos = cg.attributes.position;
      for (let v = 0; v < pos.count; v++) pos.setZ(v, Math.sin(pos.getX(v) * 40) * 0.035);
      cg.computeVertexNormals();
      const c = add(new THREE.Mesh(cg, mats.curtain));
      c.rotation.y = Math.PI / 2;
      c.position.set(-hw + 0.08, (sill + winTop) / 2 + 0.12, zc + side * (bayLen / 2 - 0.35));
      c.castShadow = true;
    }
  }
  // right wall with two door openings (front z=-4, back z=+4), door width 1.0, height 2.1
  const doorZ = [-hd + 1.2, hd - 1.2], doorW = 1.0, doorH = 2.1, rx = hw + wallT / 2;
  const segs = [[-hd, doorZ[0] - doorW / 2], [doorZ[0] + doorW / 2, doorZ[1] - doorW / 2], [doorZ[1] + doorW / 2, hd]];
  for (const [a, b] of segs) { wallSeg(rx, rx, a, b, 0, 1.0, brickM()); wallSeg(rx, rx, a, b, 1.0, H, mats.wall); }
  for (const dz of doorZ) {
    wallSeg(rx, rx, dz - doorW / 2, dz + doorW / 2, doorH, H, mats.wall);
    // slid-open door leaf beside the opening (outside face)
    const leaf = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, doorH, doorW), mats.door));
    leaf.position.set(rx + 0.15, doorH / 2, dz + (dz < 0 ? doorW : -doorW));
    phys.addStaticBox(0.025, doorH / 2, doorW / 2, leaf.position);
    const win = add(new THREE.Mesh(new THREE.PlaneGeometry(doorW * 0.6, 0.5), mats.glass));
    win.position.set(rx + 0.18, 1.55, leaf.position.z); win.rotation.y = Math.PI / 2;
    const plate = add(new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), new THREE.MeshBasicMaterial({ map: T.textLabel('三年忠班', { bg: '#f7f7f2', font: 'bold 70px "Microsoft JhengHei"' }) })));
    plate.position.set(rx + 0.12, doorH + 0.25, dz); plate.rotation.y = Math.PI / 2;
    info.doors.push(new THREE.Vector3(hw, 0, dz));
  }

  // ---------- front: blackboard, lectern, teacher desk ----------
  const boardMat = new THREE.MeshStandardMaterial({ map: T.blackboard(), roughness: 0.9 });
  info.setBoard = (lesson) => { boardMat.map.dispose(); boardMat.map = T.blackboard(lesson); boardMat.needsUpdate = true; };
  const bb = add(new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.25, 0.05), [mats.frame, mats.frame, mats.frame, mats.frame, boardMat, mats.frame]));
  bb.position.set(0, 1.55, -hd + 0.03);
  const tray = add(new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.04, 0.1), mats.frame)); tray.position.set(0, 0.92, -hd + 0.07);
  // raised teacher platform
  const plat = add(new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, 1.6), std(0xffffff, { map: T.wood([125, 84, 52]) })));
  plat.position.set(0, 0.06, -hd + 0.8); plat.receiveShadow = true;
  phys.addStaticBox(hw, 0.06, 0.8, plat.position);

  // grey multimedia lectern (photo) — heavy dynamic prop
  {
    const g = new THREE.Group();
    // wheeled cabinet body (slightly darker lower body, lighter overhanging top, like the photo)
    g.add(box(0.92, 0.82, 0.6, mats.podium, 0, 0.5, 0));
    const top = box(1.04, 0.16, 0.74, mats.podium, 0, 1.0, 0.02); top.rotation.x = 0.12; g.add(top);
    const tray = box(0.9, 0.02, 0.6, std(0xc9ced2), 0, 1.085, 0.03); tray.rotation.x = 0.12; g.add(tray);
    // orange rim along the back and both sides of the top
    g.add(box(1.06, 0.05, 0.05, mats.podiumTrim, 0, 1.07, -0.34));
    for (const sx of [-0.52, 0.52]) { const r = box(0.05, 0.05, 0.74, mats.podiumTrim, sx, 1.04, 0.02); r.rotation.x = 0.12; g.add(r); }
    // vent slots on the front and sides
    const slot = std(0x8d9398);
    for (let k = 0; k < 6; k++) g.add(box(0.16, 0.012, 0.005, slot, 0.28, 0.82 - k * 0.03, 0.302));
    for (let k = 0; k < 4; k++) g.add(box(0.16, 0.012, 0.005, slot, 0.28, 0.3 - k * 0.03, 0.302));
    for (let k = 0; k < 5; k++) g.add(box(0.005, 0.012, 0.18, slot, 0.462, 0.7 - k * 0.03, -0.1));
    // casters
    for (const [cx, cz] of [[-0.38, -0.24], [0.38, -0.24], [-0.38, 0.24], [0.38, 0.24]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10), mats.black); w.rotation.z = Math.PI / 2; w.position.set(cx, 0.045, cz); g.add(w);
    }
    // white wire basket hanging on the side + a sheet of paper and the gooseneck mic
    g.add(box(0.06, 0.14, 0.18, std(0xf2f2ee), 0.49, 0.6, 0.12));
    const paper = box(0.3, 0.004, 0.22, std(0xfafafa), 0.18, 1.1, 0.0); paper.rotation.x = 0.12; g.add(paper);
    const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42), mats.black); mic.rotation.z = 1.2; mic.position.set(-0.1, 1.15, 0.05); g.add(mic);
    g.position.set(-1.9, 0.12, -hd + 1.0);
    phys.addProp(g, { mass: 70, kind: 'lectern', name: '講桌', breakable: 25, hp: 8 });
  }
  // teacher's wooden desk
  makeDesk(phys, mats, new THREE.Vector3(2.1, 0.12, -hd + 1.0), { w: 1.2, d: 0.6, name: '老師桌', mass: 30, breakable: 9 });
  // small green-top table by the window (photo)
  {
    const g = new THREE.Group();
    g.add(box(0.55, 0.03, 0.45, mats.green, 0, 0.75, 0));
    g.add(box(0.5, 0.1, 0.4, mats.deskFrame, 0, 0.68, 0));
    for (const [x, z] of [[-0.24, -0.19], [0.24, -0.19], [-0.24, 0.19], [0.24, 0.19]]) g.add(box(0.04, 0.63, 0.04, mats.deskFrame, x, 0.315, z));
    g.position.set(-hw + 0.45, 0, -hd + 2.1);
    phys.addProp(g, { mass: 8, kind: 'table', name: '小桌子', breakable: 6, hp: 2, pickable: true, damage: 18 });
  }

  // ---------- right wall: TV above front door, phone pocket organiser ----------
  {
    const bracket = add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.5), mats.black));
    bracket.position.set(hw - 0.22, 2.55, doorZ[0]);
    phys.addStaticBox(0.2, 0.02, 0.25, bracket.position);
    const g = new THREE.Group();
    const screenMat = new THREE.MeshBasicMaterial({ map: T.tvScreen() });
    const tv = box(0.08, 0.5, 0.86, [mats.black, mats.black, mats.black, mats.black, mats.black, mats.black], 0, 0.25, 0);
    tv.material = [mats.black, screenMat, mats.black, mats.black, mats.black, mats.black];
    g.add(tv);
    g.position.set(hw - 0.3, 2.575, doorZ[0]);
    const prop = phys.addProp(g, { mass: 9, kind: 'tv', name: '電視', breakable: 3, hp: 1, pickable: true, damage: 25 });
    info.tv = prop;
  }
  {
    const pb = add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.0, 0.5), new THREE.MeshStandardMaterial({ map: T.phoneBag(), roughness: 0.9 })));
    pb.position.set(hw - 0.02, 1.35, doorZ[0] + 1.0);
    pb.material = [std(0x20324f), new THREE.MeshStandardMaterial({ map: T.phoneBag(), roughness: 0.9 }), std(0x20324f), std(0x20324f), std(0x20324f), std(0x20324f)];
    const tag = add(new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.09), new THREE.MeshBasicMaterial({ map: T.textLabel('手機袋', { bg: '#ffffff' }) })));
    tag.position.set(hw - 0.04, 1.9, doorZ[0] + 1.0); tag.rotation.y = -Math.PI / 2;
    info.phoneBag = new THREE.Vector3(hw - 0.5, 0, doorZ[0] + 1.0);
  }
  // bulletin board + wooden cabinets on the back wall
  {
    const board = add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 0.03), std(0x6b8fb5)));
    board.position.set(-1.2, 1.75, hd - 0.02);
    for (let i = 0; i < 7; i++) {
      const p = add(new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.4), std([0xffffff, 0xfff2a8, 0xffd0d0, 0xd0f0ff][i % 4])));
      p.position.set(-2.6 + i * 0.45, 1.72 + (i % 2) * 0.12, hd - 0.04); p.rotation.y = Math.PI; p.rotation.z = (Math.random() - .5) * .1;
    }
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      g.add(box(0.8, 1.2, 0.45, mats.cabinet, 0, 0.6, 0));
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 1.1), mats.black); line.position.set(0, 0.6, -0.226); line.rotation.y = Math.PI; g.add(line);
      g.position.set(0.3 + i * 0.82, 0, hd - 0.28);
      phys.addProp(g, { mass: 35, kind: 'cabinet', name: '置物櫃', breakable: 14, hp: 3 });
    }
  }

  // ---------- desks + chairs ----------
  const cols = [-3.1, -1.86, -0.62, 0.62, 1.86, 3.1], rows = [-2.4, -1.0, 0.4, 1.8, 3.2];
  let n = 0;
  for (const z of rows) for (const x of cols) {
    const jitter = () => (Math.random() - .5) * 0.06;
    const desk = makeDesk(phys, mats, new THREE.Vector3(x + jitter(), 0, z + jitter()), { w: 0.6, d: 0.45 });
    info.desks.push(desk);
    const chair = makeChair(phys, mats, new THREE.Vector3(x + jitter(), 0, z + 0.48), (Math.random() - .5) * 0.3);
    info.seats.push({ chair, desk, pos: new THREE.Vector3(x, 0, z + 0.48) });
    info.make = { chair: (p, yaw) => makeChair(phys, mats, p, yaw), desk: (p) => makeDesk(phys, mats, p, { w: 0.6, d: 0.45 }) };       // replacements
    // clutter
    const r = TAKEN.has(n) ? 1 : Math.random();               // desks of our classmates stay clear, they work there
    if (r < 0.35) makeBag(phys, mats, new THREE.Vector3(x + 0.1, 0.78, z));
    else if (r < 0.6) makeBooks(phys, new THREE.Vector3(x - 0.05, 0.76, z));
    else if (r < 0.7) makeBottle(phys, new THREE.Vector3(x + 0.2, 0.78, z - 0.1));
    if (Math.random() < 0.25) makeBag(phys, mats, new THREE.Vector3(x + 0.35, 0.15, z + 0.2));
    n++;
  }
  // trash can, broom corner
  {
    const g = new THREE.Group(); g.add(box(0.36, 0.55, 0.36, std(0x3c7fbf), 0, 0.275, 0));
    g.position.set(hw - 0.4, 0, hd - 0.4);
    phys.addProp(g, { mass: 3, kind: 'trash', name: '垃圾桶', pickable: true, damage: 12 });
    const g2 = new THREE.Group(); g2.add(box(0.36, 0.55, 0.36, std(0x3fa055), 0, 0.275, 0));
    g2.position.set(hw - 0.85, 0, hd - 0.4);
    phys.addProp(g2, { mass: 3, kind: 'trash', name: '回收桶', pickable: true, damage: 12 });
  }

  // brooms + a mop leaning in the back corner (掃具): long reach, light, satisfying to swing
  {
    const bristle = std(0xd9c26a), mopM = std(0xe8e4da), pan = std(0x2f8a4e);
    const mk = (head, x, z, name, dmg) => makeBroom(phys, new THREE.Vector3(x, 0.95, z), head, name, dmg);
    mk(box(0.32, 0.2, 0.06, bristle, 0, 0.93, 0), -hw + 0.25, hd - 0.2, '掃把', 16);
    mk(box(0.32, 0.2, 0.06, bristle, 0, 0.93, 0), -hw + 0.6, hd - 0.2, '掃把', 16);
    mk(box(0.3, 0.16, 0.16, mopM, 0, 0.92, 0), -hw + 0.95, hd - 0.2, '拖把', 18);
    const d = new THREE.Group(); d.add(box(0.3, 0.03, 0.25, pan, 0, 0.015, 0)); d.add(box(0.03, 0.5, 0.03, pan, 0, 0.27, -0.12));
    d.position.set(-hw + 1.3, 0, hd - 0.3); phys.addProp(d, { mass: 0.5, kind: 'pan', name: '畚箕', pickable: true, damage: 6 });
  }

  // ---------- ceiling lights & fans ----------
  info.fans = [];
  for (const x of [-2.2, 2.2]) for (const z of [-3, 0, 3]) {
    const tube = add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 1.2), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 1.2 })));
    tube.position.set(x, H - 0.05, z);
  }
  for (const z of [-1.5, 1.8]) for (const x of [-1.2, 1.2]) {
    const fan = new THREE.Group();
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4), mats.white); rod.position.y = 0.2; fan.add(rod);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08), mats.white); fan.add(hub);
    for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.01, 0.12), mats.white); b.position.x = 0.36; const p = new THREE.Group(); p.rotation.y = k * Math.PI * 2 / 3; p.add(b); b.position.x = 0.38; fan.add(p); }
    fan.position.set(x, H - 0.45, z); add(fan); info.fans.push(fan);
  }

  // ---------- corridor + yard ----------
  buildOutside(scene, phys, mats, info);

  info.spawns.player = new THREE.Vector3(0.0, 0, 4.4);
  info.spawns.npc = [new THREE.Vector3(-2.5, 0, -3.4), new THREE.Vector3(2.6, 0, -2.0), new THREE.Vector3(-1.2, 0, 2.5),
    new THREE.Vector3(3.6, 0, 1.2), new THREE.Vector3(0.0, 0, -3.6), new THREE.Vector3(-3.8, 0, 0.6)];
  info.interest = [new THREE.Vector3(0, 0, -3.8), new THREE.Vector3(-3.7, 0, -1), new THREE.Vector3(3.8, 0, -3.3),
    new THREE.Vector3(5.7, 0, -2), new THREE.Vector3(5.7, 0, 6), new THREE.Vector3(2.5, 0, 4.6), new THREE.Vector3(-3, 0, 4.6)];
  // classroom/corridor statics (walls, frames, trims) -> one mesh per material; glass panes stay separate (they shatter)
  const glassMeshes = new Set([...phys.glass.values()].map((g) => g.mesh));
  mergeStatic(scene, scene.children.filter((o) => o.isMesh && !glassMeshes.has(o) && !o.userData.prop));
  return info;
}

function makeDesk(phys, mats, pos, o = {}) {
  const w = o.w ?? 0.6, d = o.d ?? 0.45, g = new THREE.Group();
  g.add(box(w, 0.03, d, mats.deskTop, 0, 0.735, 0));
  g.add(box(w - 0.04, 0.11, d - 0.06, mats.deskFrame, 0, 0.665, 0.02));
  for (const [x, z] of [[-w / 2 + 0.03, -d / 2 + 0.03], [w / 2 - 0.03, -d / 2 + 0.03], [-w / 2 + 0.03, d / 2 - 0.03], [w / 2 - 0.03, d / 2 - 0.03]])
    g.add(box(0.035, 0.61, 0.035, mats.deskFrame, x, 0.305, z));
  g.add(box(w - 0.06, 0.025, 0.025, mats.deskFrame, 0, 0.12, -d / 2 + 0.03));
  g.position.copy(pos);
  return phys.addProp(g, { mass: o.mass ?? 20, com: 0.12, kind: 'desk', name: o.name ?? '課桌', breakable: o.breakable ?? 6, hp: 2, damage: 22 });
}

function makeChair(phys, mats, pos, rotY) {
  const g = new THREE.Group();
  g.add(box(0.38, 0.03, 0.36, mats.chair, 0, 0.445, 0));
  for (const [x, z] of [[-0.16, -0.15], [0.16, -0.15], [-0.16, 0.15], [0.16, 0.15]]) g.add(box(0.03, 0.43, 0.03, mats.chair, x, 0.215, z));
  g.add(box(0.03, 0.36, 0.03, mats.chair, -0.16, 0.64, 0.15));
  g.add(box(0.03, 0.36, 0.03, mats.chair, 0.16, 0.64, 0.15));
  g.add(box(0.36, 0.12, 0.02, mats.chair, 0, 0.76, 0.16));
  g.add(box(0.34, 0.02, 0.02, mats.chair, 0, 0.12, 0));
  g.position.copy(pos); g.rotation.y = rotY;
  return phys.addProp(g, { mass: 6, com: 0.08, kind: 'chair', name: '椅子', breakable: 4, hp: 3, pickable: true, damage: 20 });
}

function makeBag(phys, mats, pos) {
  const g = new THREE.Group();
  g.add(box(0.36, 0.26, 0.12, mats.bag, 0, 0.13, 0));
  const stripe = box(0.362, 0.03, 0.122, new THREE.MeshStandardMaterial({ color: 0xeeeeee }), 0, 0.08, 0); stripe.userData.half = null; g.add(stripe);
  g.position.copy(pos); g.rotation.y = Math.random() * 3;
  return phys.addProp(g, { mass: 1.5, kind: 'bag', name: '書包', pickable: true, damage: 6 });
}

function makeBooks(phys, pos) {
  const g = new THREE.Group();
  let y = 0;
  for (let i = 0; i < 2 + (Math.random() * 3 | 0); i++) {
    const h = 0.02 + Math.random() * 0.02;
    const b = box(0.21, h, 0.29, std([0xd64545, 0x3f7fd6, 0xf2c14e, 0x5bb35b, 0xffffff][i % 5]), (Math.random() - .5) * 0.03, y + h / 2, 0);
    b.rotation.y = (Math.random() - .5) * 0.2; g.add(b); y += h;
  }
  g.position.copy(pos);
  return phys.addProp(g, { mass: 0.8, kind: 'books', name: '課本', pickable: true, damage: 5 });
}

function makeBottle(phys, pos) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 12), new THREE.MeshStandardMaterial({ color: 0x9fd3ff, transparent: true, opacity: 0.75, roughness: 0.1 }));
  m.position.y = 0.11; m.userData.half = new THREE.Vector3(0.035, 0.11, 0.035); g.add(m);
  g.position.copy(pos);
  return phys.addProp(g, { mass: 0.5, kind: 'bottle', name: '水壺', pickable: true, damage: 4 });
}

function buildOutside(scene, phys, mats, info) {
  const { W, D, H } = ROOM, hw = W / 2, hd = D / 2;
  const add = (m) => { scene.add(m); return m; };
  // corridor floor x: hw..hw+2.6, z: -14..14
  const cw = 2.6, cz0 = -14, cz1 = 14;
  const cf = mats.floor.clone(); cf.map = mats.floor.map.clone(); cf.map.needsUpdate = true; cf.map.repeat.set(cw / 0.6, (cz1 - cz0) / 0.6);
  const corr = add(new THREE.Mesh(new THREE.PlaneGeometry(cw, cz1 - cz0), cf));
  corr.rotation.x = -Math.PI / 2; corr.position.set(hw + 0.1 + cw / 2, 0.002, (cz0 + cz1) / 2); corr.receiveShadow = true;
  // corridor ceiling + railing half wall with green top
  const roof = add(new THREE.Mesh(new THREE.BoxGeometry(cw + 0.3, 0.15, cz1 - cz0), mats.ceil)); roof.position.set(hw + 0.1 + cw / 2, H + 0.08, 0);
  const railX = hw + 0.1 + cw;
  const rail = add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.05, cz1 - cz0 - 6), mats.brick.clone()));
  rail.position.set(railX, 0.525, -3); rail.castShadow = rail.receiveShadow = true;
  phys.addStaticBox(0.075, 0.525, (cz1 - cz0 - 6) / 2, rail.position);
  const cap = add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, cz1 - cz0 - 6), mats.green)); cap.position.set(railX, 1.07, -3);
  for (let z = cz0 + 1; z < cz1 - 6; z += 3) {
    const p = add(new THREE.Mesh(new THREE.BoxGeometry(0.25, H, 0.25), mats.wall)); p.position.set(railX, H / 2, z);
    phys.addStaticBox(0.125, H / 2, 0.125, p.position);
  }
  // other classroom walls along the corridor beyond our room
  for (const [a, b] of [[cz0, -hd - 0.2], [hd + 0.2, cz1]]) {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(0.2, H, b - a), mats.wall)); m.position.set(hw + 0.1, H / 2, (a + b) / 2);
    phys.addStaticBox(0.1, H / 2, (b - a) / 2, m.position);
  }
  // corridor end wall at z = cz0
  const endw = add(new THREE.Mesh(new THREE.BoxGeometry(cw, H, 0.2), mats.wall)); endw.position.set(hw + 0.1 + cw / 2, H / 2, cz0);
  phys.addStaticBox(cw / 2, H / 2, 0.1, endw.position);
  // drinking fountain + bench in the corridor
  {
    const g = new THREE.Group(); g.add(box(0.5, 1.0, 0.4, std(0xc9ced3, { metalness: .5, roughness: .3 }), 0, 0.5, 0));
    g.position.set(railX - 0.35, 0, -9); phys.addProp(g, { mass: 40, kind: 'fountain', name: '飲水機' });
    const bench = new THREE.Group(); bench.add(box(1.4, 0.05, 0.35, mats.cabinet, 0, 0.45, 0));
    for (const x of [-0.6, 0.6]) bench.add(box(0.05, 0.43, 0.3, mats.black, x, 0.215, 0));
    bench.position.set(railX - 0.35, 0, 7.5); bench.rotation.y = Math.PI / 2;
    phys.addProp(bench, { mass: 15, kind: 'bench', name: '長椅', breakable: 8, hp: 2 });
  }
  // the campus outside (gate, palm avenue, 向陽樓 shell, 勵志樓) lives in campus.js
  buildCampus(scene, phys, mats, info);
  // basketball stuff to knock around
  for (let i = 0; i < 5; i++) makeBall(phys, new THREE.Vector3(90 + (i % 2) * 8 + i * 0.3, 0.05, [-44.7, -44, -34, -33.4, -24][i]));
}
export function makeBroom(phys, pos, head = box(0.32, 0.2, 0.06, std(0xd9c26a), 0, 0.93, 0), name = '掃把', damage = 16) {
  const g = new THREE.Group();
  g.add(box(0.035, 1.2, 0.035, std(0x3a78c2), 0, 0.25, 0));        // grip at the origin, far end up
  g.add(head); g.position.copy(pos); g.rotation.x = Math.PI;         // stored brush-down
  return phys.addProp(g, { mass: 0.9, kind: 'broom', name, pickable: true, damage });
}
export function makeBall(phys, pos) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), std(0xe0702a)); m.position.y = 0.12; m.userData.half = new THREE.Vector3(0.1, 0.1, 0.1); g.add(m);
  g.position.copy(pos);
  const ball = phys.addProp(g, { mass: 0.6, kind: 'ball', name: '籃球', pickable: true, damage: 6 });
  ball.body.setLinearDamping(0.01); ball.body.setAngularDamping(0.2);
  for (const pt of ball.parts) pt.col.setRestitution(0.75);
  return ball;
}
