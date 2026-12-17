// Procedural canvas textures modelled on the classroom photo (no external image assets).
import * as THREE from 'three';

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);

// grey terrazzo tiles (30 cm), speckled, darker grout lines
export function terrazzo() {
  const t = canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#b9bbb8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = rnd(90, 230) | 0; g.fillStyle = `rgb(${v},${v},${v - 4})`;
      const s = rnd(0.6, 2.6); g.fillRect(rnd(0, w), rnd(0, h), s, s);
    }
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(60,60,60,${rnd(.2,.6)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3), rnd(1, 3)); }
    g.strokeStyle = 'rgba(80,80,80,.55)'; g.lineWidth = 2;
    for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * w / 2, 0); g.lineTo(i * w / 2, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 2); g.lineTo(w, i * h / 2); g.stroke(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// yellow glazed brick tiles (photo: lower wall)
export function yellowBricks() {
  const t = canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#9b8550'; g.fillRect(0, 0, w, h);          // grout
    const bw = 64, bh = 24;
    for (let row = 0; row * bh < h; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let x = -bw; x < w + bw; x += bw) {
        const v = rnd(-14, 14);
        g.fillStyle = `rgb(${226 + v},${178 + v},${82 + v * .6})`;
        g.fillRect(x + off + 2, row * bh + 2, bw - 4, bh - 4);
        g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + off + 2, row * bh + 2, bw - 4, 4);
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function wood(base = [150, 92, 50], grain = 1) {
  const t = canvas(256, 256, (g, w, h) => {
    g.fillStyle = `rgb(${base})`; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70 * grain; i++) {
      const y = rnd(0, h), d = rnd(-28, 18);
      g.strokeStyle = `rgba(${base[0] + d},${base[1] + d * .7},${base[2] + d * .5},.55)`;
      g.lineWidth = rnd(1, 4); g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * .03 + i) * rnd(1, 4));
      g.stroke();
    }
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(40,25,10,${rnd(.05,.18)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(4, 30), rnd(1, 3)); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function blackboard(lesson = null) {
  return canvas(2048, 640, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#2f5a4a'); grd.addColorStop(1, '#264c3f');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${rnd(.01,.05)})`; g.beginPath(); g.ellipse(rnd(0, w), rnd(0, h), rnd(20, 160), rnd(6, 40), rnd(0, 3), 0, 7); g.fill(); }
    g.fillStyle = 'rgba(245,245,230,.9)'; g.font = 'bold 64px "Microsoft JhengHei"';
    if (lesson) {
      g.font = 'bold 84px "Microsoft JhengHei"'; g.fillText(lesson, 60, 130);
      g.font = '50px "Microsoft JhengHei"'; g.fillText('重點：', 60, 230); g.fillText('1. 課本 p.52 ～ p.57', 100, 310); g.fillText('2. 下週小考', 100, 390); g.fillText('3. 作業明天交', 100, 470);
    } else {
      g.fillText('值日生：', 60, 110); g.font = '54px "Microsoft JhengHei"'; g.fillText('下一節：數學（小考）', 60, 200);
      g.fillText('畢業倒數  87  天', 60, 290);
    }
    g.fillStyle = 'rgba(255,240,150,.9)'; g.font = '46px "Microsoft JhengHei"';
    g.fillText('禁止在教室打架!!!', 1460, 110);
    // chalk doodle: little girl from the photo
    g.strokeStyle = 'rgba(250,235,160,.9)'; g.lineWidth = 5;
    const cx = 1150, cy = 330;
    g.beginPath(); g.arc(cx, cy, 70, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(cx - 80, cy - 30); g.lineTo(cx - 95, cy + 120); g.moveTo(cx + 80, cy - 30); g.lineTo(cx + 95, cy + 120); g.stroke();
    g.beginPath(); g.moveTo(cx - 60, cy - 60); g.lineTo(cx, cy - 110); g.lineTo(cx + 60, cy - 60); g.stroke();
    g.beginPath(); g.arc(cx - 25, cy - 5, 6, 0, 7); g.arc(cx + 25, cy - 5, 6, 0, 7); g.fill();
    g.beginPath(); g.arc(cx, cy + 20, 18, .2, 2.9); g.stroke();
    g.beginPath(); g.moveTo(cx - 40, cy + 70); g.lineTo(cx - 60, cy + 230); g.lineTo(cx + 60, cy + 230); g.lineTo(cx + 40, cy + 70); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '30px "Microsoft JhengHei"'; g.fillText('12/14 (一)', w - 230, h - 40);
  });
}

// view out of the window: white apartment blocks, sky (photo)
export function outsideView() {
  return canvas(1024, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#dfe8ef'); sky.addColorStop(1, '#f2f4f5');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const blocks = [[0, 60, 260], [250, 20, 300], [560, 90, 200], [760, 40, 264]];
    for (const [x, y, bw] of blocks) {
      g.fillStyle = `rgb(${rnd(225,240)|0},${rnd(225,240)|0},${rnd(225,240)|0})`; g.fillRect(x, y, bw, h - y);
      for (let wy = y + 30; wy < h; wy += 70) for (let wx = x + 20; wx < x + bw - 40; wx += 70) {
        g.fillStyle = '#8f9aa2'; g.fillRect(wx, wy, 40, 34);
        g.strokeStyle = '#6b757c'; g.lineWidth = 2; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(wx + k * 10, wy); g.lineTo(wx + k * 10, wy + 34); g.stroke(); }
        if (Math.random() < .3) { g.fillStyle = '#f0f0f0'; g.fillRect(wx + 44, wy + 4, 18, 14); }   // AC unit
      }
    }
    g.fillStyle = '#1d8a5a'; g.fillRect(560, 300, 60, 24); g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText('出口', 572, 318);
  });
}

export function tvScreen() {
  return canvas(512, 288, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, '#1b3d6e'); grd.addColorStop(1, '#0b1a33');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.font = 'bold 34px "Microsoft JhengHei"'; g.fillText('校園廣播', 24, 60);
    g.font = '22px "Microsoft JhengHei"'; g.fillText('本週整潔比賽：第一名 電子三甲', 24, 120); g.fillText('請同學下課勿在走廊奔跑', 24, 160);
    g.fillStyle = '#ffcc33'; g.fillRect(0, h - 36, w, 36); g.fillStyle = '#222'; g.fillText('霧峰農工 WUFENG VOCATIONAL HIGH SCHOOL', 16, h - 11);
  });
}

export function phoneBag() {
  return canvas(256, 512, (g, w, h) => {
    g.fillStyle = '#20324f'; g.fillRect(0, 0, w, h);
    const cols = 4, rows = 10;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = 10 + c * 60, y = 20 + r * 48;
      g.fillStyle = 'rgba(200,220,255,.25)'; g.fillRect(x, y, 52, 40);
      g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(String(r * cols + c + 1).padStart(2, '0'), x + 3, y + 12);
      if (Math.random() < .55) { g.fillStyle = ['#111', '#334', '#eee', '#c33', '#3a6'][Math.random() * 5 | 0]; g.fillRect(x + 12, y + 14, 28, 26); }
    }
  });
}

export function noiseTex(color = '#ffffff', amount = 18) {
  const t = canvas(256, 256, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = rnd(-amount, amount); g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`; g.fillRect(rnd(0, w), rnd(0, h), 2, 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function textLabel(text, { font = 'bold 40px "Microsoft JhengHei"', color = '#222', bg = null, w = 512, h = 128 } = {}) {
  return canvas(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2, w * 0.94);      // squeezed when too long
  });
}

// ------------------------------------------------------------------ campus
function rep(t, x = 1, y = 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); return t; }

// weathered grey fair-faced concrete (向陽樓)
export function concrete() {
  return rep(canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#9a9a96'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) { const v = rnd(120, 175) | 0; g.fillStyle = `rgba(${v},${v},${v - 3},.35)`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(1, 4)); }
    for (let i = 0; i < 40; i++) {                       // rain streaks
      const x = rnd(0, w), y = rnd(0, h * .5), L = rnd(60, 300);
      const gr = g.createLinearGradient(0, y, 0, y + L); gr.addColorStop(0, 'rgba(50,50,50,.25)'); gr.addColorStop(1, 'rgba(50,50,50,0)');
      g.fillStyle = gr; g.fillRect(x, y, rnd(3, 14), L);
    }
    g.strokeStyle = 'rgba(70,70,70,.35)'; g.lineWidth = 1;
    for (let y = 0; y <= h; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }));
}

// small white square wall tiles (校門 tower, 勵志樓)
export function whiteTiles(tint = '#f4f3ee') {
  return rep(canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#cfcfc9'; g.fillRect(0, 0, w, h);
    const s = 16;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { const v = rnd(-8, 6); g.fillStyle = tint; g.globalAlpha = 1; g.fillRect(x + 1, y + 1, s - 2, s - 2); g.fillStyle = `rgba(0,0,0,${Math.max(0, -v) / 120})`; g.fillRect(x + 1, y + 1, s - 2, s - 2); }
  }));
}

// red clay roof tiles
export function roofTiles() {
  return rep(canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#7d2b22'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 16; row++) for (let col = 0; col < 16; col++) {
      const x = col * 16 + (row % 2) * 8, y = row * 16, v = rnd(-15, 15);
      const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, `rgb(${150 + v},${55 + v / 2},${45})`); gr.addColorStop(.5, `rgb(${185 + v},${75 + v / 2},${60})`); gr.addColorStop(1, `rgb(${130 + v},${45},${38})`);
      g.fillStyle = gr; g.fillRect(x, y, 15, 14);
    }
  }));
}

// interlocking brick pavers (椰林大道)
export function pavers(base = [168, 150, 136]) {
  return rep(canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#7f776f'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 32) {
      const o = (y / 16) % 2 ? 16 : 0, v = rnd(-18, 14);
      g.fillStyle = `rgb(${base[0] + v},${base[1] + v},${base[2] + v})`; g.fillRect(x + o + 1, y + 1, 30, 14);
    }
  }));
}

export function asphalt() {
  return rep(canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#77756f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7000; i++) { const v = rnd(80, 150) | 0; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.fillRect(rnd(0, w), rnd(0, h), 2, 2); }
  }));
}

export function grassTex() {
  return rep(canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#5f8f3e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rnd(40, 120) | 0},${rnd(110, 170) | 0},${rnd(30, 70) | 0},.5)`; g.fillRect(rnd(0, w), rnd(0, h), 1.5, rnd(2, 5)); }
  }));
}

// five vertical honour banners on the end wall of 向陽樓
export function banners() {
  const texts = ['榮獲臺中市食農教育績優學校', '榮獲教育部孝道教育推動學校', '榮獲三好品格校園實踐學校', '榮獲教育部農工商技藝教育', '榮獲教育部教學卓越金質獎'];
  const cols = ['#5b3f8f', '#e0b52b', '#3e9a4b', '#2e7fc3', '#d8443a'];
  return canvas(640, 1280, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const bw = w / 5;
    texts.forEach((t, i) => {
      g.fillStyle = cols[i]; g.fillRect(i * bw + 6, 0, bw - 12, h);
      g.fillStyle = '#fff'; g.fillRect(i * bw + 16, 70, bw - 32, h - 110);
      g.fillStyle = '#e9e2c9'; g.beginPath(); g.arc(i * bw + bw / 2, 38, 22, 0, 7); g.fill();
      g.fillStyle = cols[i]; g.font = 'bold 72px "Microsoft JhengHei"'; g.textAlign = 'center';
      const step = (h - 140) / t.length;
      [...t].forEach((ch, k) => g.fillText(ch, i * bw + bw / 2, 140 + k * step));
    });
  });
}

// gold lettered school name on white tile wall
export function schoolSign() {
  return canvas(2048, 384, (g, w, h) => {
    g.fillStyle = '#f2f1ec'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.08)'; for (let x = 0; x < w; x += 24) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const gold = g.createLinearGradient(0, 60, 0, 300); gold.addColorStop(0, '#e6c36a'); gold.addColorStop(1, '#8a6a22');
    g.fillStyle = gold; g.textAlign = 'center';
    g.font = 'bold 118px "DFKai-SB", "KaiTi", "Microsoft JhengHei"'; g.fillText('臺中市立霧峰農業工業高級中等學校', w / 2, 170);
    g.font = 'italic bold 62px "Times New Roman", serif'; g.fillText('Taichung Municipal Wufeng Agricultural and Industrial High School', w / 2, 290);
  });
}

export function ledBoard() {
  return canvas(512, 320, (g, w, h) => {
    g.fillStyle = '#101010'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#2f7d3c'); gr.addColorStop(1, '#2a5fa8');
    g.fillStyle = gr; g.fillRect(12, 12, w - 24, h - 24);
    g.fillStyle = '#ffe14d'; g.font = 'bold 44px "Microsoft JhengHei"'; g.fillText('賀！本校榮獲', 34, 84);
    g.fillStyle = '#fff'; g.font = 'bold 38px "Microsoft JhengHei"'; g.fillText('全國技藝競賽 金手獎', 34, 150); g.fillText('霧峰農工 歡迎您', 34, 214);
    g.fillStyle = '#ff6b4a'; g.font = '26px "Microsoft JhengHei"'; g.fillText('WUFENG VOCATIONAL HIGH SCHOOL', 34, 272);
  });
}

// 勵志樓 end wall: orange burst emblem + name plate
export function lizhiWall() {
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = '#eeeae2'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.06)'; for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#e8a45a'; const cx = w / 2, cy = h * 0.55;
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k - 4.5) * 0.28; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a - .05) * 330, cy + Math.sin(a - .05) * 330); g.lineTo(cx + Math.cos(a + .05) * 330, cy + Math.sin(a + .05) * 330); g.fill(); }
    g.beginPath(); g.moveTo(cx - 160, cy + 120); g.lineTo(cx, cy - 10); g.lineTo(cx + 160, cy + 120); g.fill();
    g.fillStyle = '#333'; g.font = 'bold 72px "DFKai-SB", "Microsoft JhengHei"'; g.textAlign = 'center'; g.fillText('勵　志　樓', cx, 110);
  });
}

export function gateMural() {
  return canvas(512, 128, (g, w, h) => {
    g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d8d8d8'; for (let x = 0; x < w; x += 10) g.fillRect(x, 0, 3, h * .55);
    const tri = (c, pts) => { g.fillStyle = c; g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p); g.fill(); };
    tri('#2f86d1', [[0, h], [140, h * .55], [200, h]]); tri('#d93a2f', [[150, h], [300, h * .5], [400, h]]); tri('#3aa356', [[330, h], [500, h * .45], [512, h]]);
    g.fillStyle = '#c9a63c'; g.beginPath(); g.arc(40, 50, 26, 0, 7); g.fill();
  });
}

export function windowsTex(cols, rows, { frame = '#d8d8d4', glass = '#5d6b72', wall = null } = {}) {
  return canvas(64 * cols, 64 * rows, (g, w, h) => {
    if (wall) { g.fillStyle = wall; g.fillRect(0, 0, w, h); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      g.fillStyle = frame; g.fillRect(c * 64 + 6, r * 64 + 10, 52, 40);
      const v = rnd(-12, 12); g.fillStyle = glass; g.globalAlpha = 0.9; g.fillRect(c * 64 + 9, r * 64 + 13, 46, 34); g.globalAlpha = 1;
      g.fillStyle = `rgba(255,255,255,${.08 + Math.random() * .1})`; g.fillRect(c * 64 + 9, r * 64 + 13, 20, 34);
      g.fillStyle = frame; g.fillRect(c * 64 + 31, r * 64 + 13, 2, 34);
      if (Math.random() < .25) { g.fillStyle = '#eee'; g.fillRect(c * 64 + 40, r * 64 + 52, 16, 10); }
      void v;
    }
  });
}

// vending machine front: lit display of drink cans + buttons + the slot
export function vendingFront() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#c8262e'; x.fillRect(0, 0, 256, 512);
  x.fillStyle = '#eaf4ff'; x.fillRect(16, 40, 224, 270);
  const cols = ['#e23b3b', '#2f6fd6', '#f2b02c', '#3aa64a', '#ffffff', '#7b3fb5', '#ff7a2a', '#222'];
  for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) {
    const cx = 32 + k * 36, cy = 58 + r * 64;
    x.fillStyle = cols[(r * 3 + k) % cols.length]; x.fillRect(cx - 11, cy, 22, 44);
    x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(cx - 9, cy + 3, 5, 38);
    x.fillStyle = '#333'; x.fillRect(cx - 12, cy + 47, 24, 7);
    x.fillStyle = '#ff4040'; x.fillRect(cx - 6, cy + 48, 4, 4);
  }
  x.fillStyle = '#fff'; x.font = 'bold 30px "Microsoft JhengHei",sans-serif'; x.textAlign = 'center'; x.fillText('冰涼飲料', 128, 30);
  x.fillStyle = '#1a1a1a'; x.fillRect(150, 330, 80, 50);
  x.fillStyle = '#3cff6a'; x.font = 'bold 22px monospace'; x.fillText('20元', 190, 363);
  x.fillStyle = '#ddd'; x.fillRect(40, 330, 60, 60); x.fillStyle = '#333'; x.fillRect(64, 340, 12, 40);
  x.fillStyle = '#111'; x.fillRect(30, 420, 196, 60);
  x.fillStyle = '#444'; x.fillRect(36, 426, 184, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
