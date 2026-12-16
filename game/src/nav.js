// Grid A* over the classroom + corridor. Furniture footprints are re-rasterised every second,
// so paths follow the desks wherever they have been knocked to.
import * as THREE from 'three';
import { ROOM } from './classroom.js';

const CELL = 0.25, X0 = -4.6, X1 = 9.8, Z0 = -14.2, Z1 = 14.2;
export const EXIT = new THREE.Vector3(9.2, 0, 11.2);   // corridor mouth onto the palm avenue
const NX = Math.ceil((X1 - X0) / CELL), NZ = Math.ceil((Z1 - Z0) / CELL);
const R = 0.22;                                   // character radius used to inflate obstacles

export class Nav {
  constructor(game) {
    this.game = game;
    this.base = new Uint8Array(NX * NZ);          // 1 = static wall / outside
    this.grid = new Uint8Array(NX * NZ);
    this.t = 0;
    const hw = ROOM.W / 2, hd = ROOM.D / 2;
    const wallX = hw + 0.1;
    for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
      const x = X0 + (ix + 0.5) * CELL, z = Z0 + (iz + 0.5) * CELL;
      const inRoom = x > -hw + R && x < hw - R && z > -hd + R && z < hd - R;
      const inCorr = x > wallX + 0.1 + R && x < wallX + 2.6 - R && z > -14 + R && z < 14 - R;
      const inDoor = game.room.doors.some((d) => Math.abs(z - d.z) < 0.5 - R + 0.08 && x > hw - 0.6 && x < wallX + 0.6);
      const inExit = x > wallX + 0.1 + R && x < 9.8 && z > 8.3 + R && z < 14 - R;
      this.base[iz * NX + ix] = inRoom || inCorr || inDoor || inExit ? 0 : 1;
    }
    this.rebuild();
  }
  idx(x, z) {
    const ix = Math.floor((x - X0) / CELL), iz = Math.floor((z - Z0) / CELL);
    if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) return -1;
    return iz * NX + ix;
  }
  // indoors = inside the building footprint (the exit apron beyond the facade counts as outside)
  indoor(p) { return p.x < 8.2 && this.inside(p); }
  // inside the walkable building area (ignoring furniture)?
  inside(p) { const i = this.idx(p.x, p.z); if (i < 0) return false; if (!this.base[i]) return true; const j = this.nearestBase(i); return j >= 0; }
  nearestBase(i) {
    const ix = i % NX, iz = (i / NX) | 0;
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const x = ix + dx, z = iz + dz; if (x >= 0 && z >= 0 && x < NX && z < NZ && !this.base[z * NX + x]) return z * NX + x; }
    return -1;
  }
  rebuild() {
    this.grid.set(this.base);
    const v = new THREE.Vector3();
    for (const prop of this.game.phys.props.values()) {
      if (prop.held || prop.body.mass() < 3) continue;   // small stuff gets kicked aside
      for (const pt of prop.parts) {
        const t = pt.col.translation();
        if (t.y > 1.3 || t.y < -0.5) continue;
        const h = pt.half; const r = Math.max(h.x, h.z) + R * 0.8;
        const ext = Math.hypot(h.x, h.z);
        if (ext < 0.06 && h.y < 0.1) continue;
        // rasterise the part's footprint (axis-aligned bound of the rotated box)
        const q = pt.col.rotation();
        const qq = new THREE.Quaternion(q.x, q.y, q.z, q.w);
        let mx = 0, mz = 0;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { v.set(sx * h.x, 0, sz * h.z).applyQuaternion(qq); mx = Math.max(mx, Math.abs(v.x)); mz = Math.max(mz, Math.abs(v.z)); }
        mx += R * 0.8; mz += R * 0.8;
        for (let x = t.x - mx; x <= t.x + mx + 1e-6; x += CELL * 0.5) for (let z = t.z - mz; z <= t.z + mz + 1e-6; z += CELL * 0.5) {
          const i = this.idx(x, z); if (i >= 0) this.grid[i] = 2;
        }
        void r;
      }
    }
  }
  update(dt) { this.t += dt; if (this.t > 1) { this.t = 0; this.rebuild(); } }

  nearestFree(i) {
    if (i >= 0 && this.grid[i] === 0) return i;
    if (i < 0) return -1;
    const ix = i % NX, iz = (i / NX) | 0;
    for (let r = 1; r < 6; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = ix + dx, z = iz + dz; if (x < 0 || z < 0 || x >= NX || z >= NZ) continue;
      if (this.grid[z * NX + x] === 0) return z * NX + x;
    }
    return -1;
  }
  // returns array of world points (excluding start), or null if no path / off-grid
  path(from, to) {
    if (!this.inside(from) || !this.inside(to)) return null;
    const s = this.nearestFree(this.idx(from.x, from.z)), g = this.nearestFree(this.idx(to.x, to.z));
    if (s < 0 || g < 0) return null;
    if (s === g) return [to.clone()];
    const N = NX * NZ;
    const gs = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const gx = g % NX, gz = (g / NX) | 0;
    const hfn = (i) => { const dx = Math.abs(i % NX - gx), dz = Math.abs(((i / NX) | 0) - gz); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const open = [[hfn(s), s]]; gs[s] = 0;
    let iter = 0;
    while (open.length && iter++ < 20000) {
      // binary-heap-free: small grids, pop min linearly from a short list
      let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [, cur] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (closed[cur]) continue; closed[cur] = 1;
      if (cur === g) break;
      const cx = cur % NX, cz = (cur / NX) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= NX || z >= NZ) continue;
        const n = z * NX + x; if (this.grid[n] || closed[n]) continue;
        if (dx && dz && (this.grid[cz * NX + x] || this.grid[z * NX + cx])) continue;   // no corner cutting
        const ng = gs[cur] + (dx && dz ? 1.414 : 1);
        if (ng < gs[n]) { gs[n] = ng; came[n] = cur; open.push([ng + hfn(n), n]); }
      }
    }
    if (came[g] < 0) return null;
    const cells = []; for (let c = g; c !== s; c = came[c]) cells.push(c);
    cells.reverse();
    // string-pull: keep only cells where line of sight breaks
    const pts = cells.map((c) => new THREE.Vector3(X0 + (c % NX + 0.5) * CELL, 0, Z0 + (((c / NX) | 0) + 0.5) * CELL));
    const out = []; let anchor = from.clone();
    for (let k = 0; k < pts.length; k++) {
      const next = pts[k + 1];
      if (!next || !this.clear(anchor, next)) { out.push(pts[k]); anchor = pts[k]; }
    }
    out[out.length - 1] = to.clone().setY(0);
    return out;
  }
  clear(a, b) {
    const d = a.distanceTo(b), n = Math.ceil(d / (CELL * 0.5));
    for (let k = 1; k < n; k++) {
      const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n;
      const i = this.idx(x, z); if (i < 0 || this.grid[i]) return false;
    }
    return true;
  }
}

// per-agent path follower
export class Follower {
  constructor() { this.goal = null; this.pts = null; this.t = 0; }
  // returns a world point to steer toward (or null if unreachable -> caller may go straight)
  steer(nav, from, goal, dt) {
    this.t -= dt;
    const fin = nav.indoor(from), gin = nav.indoor(goal);
    if (fin && !gin && Math.hypot(from.x - EXIT.x, from.z - EXIT.z) < 0.9) { this.pts = null; return goal; }   // out the door
    if (!fin) { this.pts = null; return gin && Math.hypot(from.x - EXIT.x, from.z - EXIT.z) > 0.8 ? EXIT : null; }
    if (!this.goal || this.goal.distanceTo(goal) > 0.5 || this.t <= 0 || !this.pts) {
      this.goal = goal.clone(); this.t = 1.0;
      this.pts = nav.path(from, goal);
    }
    if (!this.pts || !this.pts.length) {
      // goal outside the building grid: walk to the corridor exit first; outside the grid go straight
      if (nav.inside(from) && !nav.inside(goal)) {
        if (Math.hypot(from.x - EXIT.x, from.z - EXIT.z) < 0.6) return goal;
        this.pts = nav.path(from, EXIT); this.t = 1.0;
        if (this.pts && this.pts.length) return this.pts[0];
      }
      if (!nav.inside(from) && nav.inside(goal) && Math.hypot(from.x - EXIT.x, from.z - EXIT.z) > 0.8) return EXIT;
      return null;
    }
    while (this.pts.length > 1 && Math.hypot(this.pts[0].x - from.x, this.pts[0].z - from.z) < 0.3) this.pts.shift();
    return this.pts[0];
  }
}
