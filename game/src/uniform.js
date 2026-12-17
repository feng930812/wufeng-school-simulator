// School clothes: every student shares the drawn textures from tools/paint_uniform.py, and gets their own name and student number
// embroidered on top as small patches of cloth that bend with the shirt. Change `name` / `no` / `wear` in roster.json and it follows.
import * as THREE from 'three';

const SUIT = 'male_casualsuit02', SHOES = 'shoes04', CX = 0.561;          // the outfit, and the centre line of its front piece (UV)
const tex = new Map();
const loader = new THREE.TextureLoader();
const load = (n) => { if (!tex.has(n)) { const t = loader.load(new URL(`../assets/tex/${n}.webp`, import.meta.url).href); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; tex.set(n, t); } return tex.get(n); };
const mats = new Map();
function cloth(n, cut) {
  if (!mats.has(n)) { const m = new THREE.MeshStandardMaterial({ map: load(n), roughness: 0.92, side: cut ? THREE.DoubleSide : THREE.FrontSide, alphaTest: cut ? 0.5 : 0, alphaToCoverage: cut }); m.shadowSide = THREE.FrontSide; m.name = n; mats.set(n, m); }
  return mats.get(n);
}

let dept = '子甲';                                  // department and class stitched in front of the number
// `who`: { name, no, dept: '子甲', wear: 'polo' | 'jacket' | 'coach' }
export function dress(model, who) {
  const wear = who.wear || 'polo'; let suit = null;
  model.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material)) return; const n = o.material.name.split('.').pop();
    if (n === SUIT) { o.material = cloth(wear, true); suit = o; } else if (n === SHOES && wear !== 'coach') o.material = cloth('shoes', false);
  });
  if (!suit || wear === 'coach') return;
  embroider(model, suit, who);
}
// new name on the uniform (the hero's name is typed in by the player)
export function embroider(model, suit, who) {
  suit ||= model.getObjectByName('__suit'); if (!suit) return; suit.name = '__suit';
  for (const o of model.userData.stitches || []) { o.removeFromParent(); o.geometry.dispose(); o.material.map.dispose(); o.material.dispose(); }
  dept = who.dept || '子甲'; const jk = who.wear === 'jacket', out = model.userData.stitches = [];
  const name = canvas(384, 112, (g, w, h) => stitched(g, [...who.name].join('\u2009'), w / 2, h / 2, 88, jk ? '#f0a53c' : '#1b2a6b', 'DFKai-SB'));
  out.push(patch(suit, CX - (jk ? 0.076 : 0.054), jk ? 0.19 : 0.187, jk ? 0.056 : 0.056, jk ? 0.021 : 0.021, name));
  if (who.no) {
    const no = jk ? canvas(384, 400, (g, w, h) => { number(g, who.no, w, 62, '#f0a53c'); badge(g, w / 2, 250, 125); })
      : canvas(384, 176, (g, w, h) => { number(g, who.no, w, 58, '#1b2a6b'); g.font = '800 34px Arial, sans-serif'; g.textAlign = 'left'; g.fillStyle = '#1f7a45'; g.fillText('WUFAI', 14, 150); });
    out.push(jk ? patch(suit, CX + 0.078, 0.2, 0.056, 0.0455, no) : patch(suit, CX + 0.056, 0.1895, 0.066, 0.0236, no));
  }
  for (const m of out) if (m) suit.parent.add(m);
  model.userData.stitches = out.filter(Boolean);
}
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function stitched(g, text, x, y, size, col, font) {
  g.font = `700 ${size}px "${font}", "BiauKai", "Noto Serif TC", "Microsoft JhengHei", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const k = Math.min(1, (x * 2 - 14) / g.measureText(text).width); g.save(); g.translate(x, y); g.scale(k, 1);
  g.lineWidth = size * 0.045; g.strokeStyle = g.fillStyle = col; g.strokeText(text, 0, 0); g.fillText(text, 0, 0); g.restore();
}
function number(g, no, w, y, col) { stitched(g, dept[0], 40, y - 24, 50, col, 'DFKai-SB'); stitched(g, dept[1], 40, y + 24, 50, col, 'DFKai-SB'); g.save(); g.translate(72, 0); stitched(g, no, (w - 72) / 2, y + 2, 84, col, 'Times New Roman'); g.restore(); }
// school badge: golden gear with rice ears
function badge(g, x, y, r) {
  g.save(); g.translate(x, y); g.fillStyle = '#e9a02e';
  for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.fillRect(-r * 0.13, -r, r * 0.26, r * 0.4); g.restore(); }
  g.beginPath(); g.arc(0, 0, r * 0.82, 0, 7); g.fill(); g.fillStyle = '#2748a8'; g.beginPath(); g.arc(0, 0, r * 0.66, 0, 7); g.fill();
  stitched(g, '霧', 0, 0, 1, '#e9a02e', 'DFKai-SB'); g.fillStyle = '#f0b040'; g.font = `700 ${r * 0.62}px "DFKai-SB", "Microsoft JhengHei", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('霧', 0, -r * 0.26); g.fillText('農', 0, r * 0.3);
  g.strokeStyle = '#2d9a4f'; g.lineWidth = r * 0.15; for (const s of [1, -1]) { g.beginPath(); g.arc(0, 0, r * 0.96, Math.PI / 2 - s * 0.1, Math.PI / 2 - s * 1.25, s > 0); g.stroke(); } g.restore();
}

// a grid laid on the shirt at UV (u, v), w x h: positions, normals and skin weights are read off the cloth triangle under each point
const found = new WeakMap();
function patch(suit, u, v, w, h, map, nx = 9, ny = 4) {
  const G = suit.geometry, A = G.attributes, I = G.index.array, UV = A.uv;
  let tris = found.get(G);
  if (!tris) { tris = []; for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if ([a, b, c].every((k) => UV.getX(k) > 0.4 && UV.getX(k) < 0.72 && UV.getY(k) < 0.42)) tris.push([a, b, c]); } found.set(G, tris); }
  const at = (x, y) => {
    let best = null, bd = 1e9;
    for (const t of tris) {
      const [a, b, c] = t, x0 = UV.getX(a), y0 = UV.getY(a), x1 = UV.getX(b) - x0, y1 = UV.getY(b) - y0, x2 = UV.getX(c) - x0, y2 = UV.getY(c) - y0, d = x1 * y2 - x2 * y1; if (Math.abs(d) < 1e-12) continue;
      const p = ((x - x0) * y2 - x2 * (y - y0)) / d, q = (x1 * (y - y0) - (x - x0) * y1) / d, o = Math.max(-p, -q, p + q - 1, 0); if (o < bd) { bd = o; best = [t, 1 - p - q, p, q]; if (!o) break; }
    }
    return bd < 0.5 ? best : null;
  };
  const pos = [], nor = [], uv = [], si = [], sw = [], idx = [], p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const hit = at(u + (i / nx - 0.5) * w, v + (j / ny - 0.5) * h); if (!hit) return null;
    const [t, ...bw] = hit; p.set(0, 0, 0); n.set(0, 0, 0); const W = new Map();
    t.forEach((k, m) => { p.addScaledVector(q.fromBufferAttribute(A.position, k), bw[m]); n.addScaledVector(q.fromBufferAttribute(A.normal, k), bw[m]); for (let e = 0; e < 4; e++) { const b = A.skinIndex.getComponent(k, e), x = A.skinWeight.getComponent(k, e) * bw[m]; if (x > 0) W.set(b, (W.get(b) || 0) + x); } });
    n.normalize(); p.addScaledVector(n, 0.0022);
    const top = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, b) => a + b[1], 0); while (top.length < 4) top.push([0, 0]);
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(i / nx, j / ny); for (const [b, x] of top) { si.push(b); sw.push(x / sum); }
    if (i < nx && j < ny) { const k = j * (nx + 1) + i; idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  m.position.copy(suit.position); m.quaternion.copy(suit.quaternion); m.scale.copy(suit.scale); m.bind(suit.skeleton, suit.bindMatrix); m.frustumCulled = false; m.userData.stitch = true; return m;
}
