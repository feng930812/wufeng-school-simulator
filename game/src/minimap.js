// GTA-style round minimap: player-centred, rotates with the camera.
const FEATURES = [
  // [x0, x1, z0, z1, colour]   (world metres)
  [-60, 90, -70, 90, '#4f7a3a'],          // grass
  [10, 18, -38, 44, '#b9a493'],           // palm avenue
  [-6, 38, 14.3, 44, '#bdbcb6'],          // plaza
  [-30, 60, 47.5, 62, '#6b6a66'],         // road
  [-4.5, 9.5, 23.5, 38.5, '#3f7f6a'],     // basketball court
  [-4.8, 7.45, -14.2, 14.2, '#8d8d89'],   // 向陽樓
  [-4.5, 4.5, -5.5, 5.5, '#d9d4c3'],      // our classroom
  [4.7, 7.3, -14, 14, '#c4c1b8'],         // corridor
  [21.5, 33.5, -32, 6, '#e8e6df'],        // 勵志樓
  [2, 30, -48, -40, '#dcdcd6'],           // north building
  [-1, 10.5, 44.15, 44.85, '#a33b2e'],    // gate wall
  [18, 27, 42.8, 46.2, '#e9e7e1'],        // tower + guard house
];
const LABELS = [['向陽樓', 1, -10], ['勵志樓', 27.5, -12], ['椰林大道', 14, -26], ['校門', 14, 45.5], ['教室', 0, 0], ['籃球場', 2.5, 31]];

export class Minimap {
  constructor(game, { size = 180, range = 22 } = {}) {
    this.game = game; this.size = size; this.range = range;
    const c = this.canvas = document.createElement('canvas');
    c.width = c.height = size * 2;
    c.style.cssText = `position:absolute;right:16px;bottom:16px;width:${size}px;height:${size}px;border-radius:50%;border:3px solid rgba(255,255,255,.7);box-shadow:0 2px 12px rgba(0,0,0,.5)`;
    document.getElementById('hud').appendChild(c);
    this.g = c.getContext('2d');
  }
  draw(yaw) {
    const { g, size, range, game } = this, S = size * 2, k = S / (2 * range);
    const p = game.player.pos;
    g.save();
    g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, 7); g.clip();
    g.translate(S / 2, S / 2);
    g.rotate(yaw);                                    // camera forward points up
    g.scale(k, k); g.translate(-p.x, -p.z);
    for (const [x0, x1, z0, z1, col] of FEATURES) { g.fillStyle = col; g.fillRect(x0, z0, x1 - x0, z1 - z0); }
    g.fillStyle = '#2f5a2a';
    for (let z = -34; z <= 40; z += 4.6) { g.beginPath(); g.arc(10.7, z, 0.7, 0, 7); g.arc(17.3, z + 2.3, 0.7, 0, 7); g.fill(); }
    // labels (kept upright)
    g.font = `bold ${1.8}px "Microsoft JhengHei"`; g.textAlign = 'center'; g.fillStyle = 'rgba(20,20,20,.75)';
    for (const [t, x, z] of LABELS) { g.save(); g.translate(x, z); g.rotate(-yaw); g.fillText(t, 0, 0); g.restore(); }
    // people
    for (const c of game.chars) {
      if (c === game.player) continue;
      const q = c.pos;
      g.fillStyle = c === game.teacher ? '#ff3b30' : !c.alive ? '#777' : c.other ? '#6ec6ff' : c === game.homeroom ? '#c78bff' : '#ff9a3d';
      g.beginPath(); g.arc(q.x, q.z, c === game.teacher ? 0.9 : 0.7, 0, 7); g.fill();
      g.strokeStyle = '#222'; g.lineWidth = 0.2; g.stroke();
    }
    g.restore();
    // player arrow in the centre (always points along the character's facing relative to camera)
    const f = game.player.facing;
    g.save(); g.translate(S / 2, S / 2); g.rotate(yaw - f + Math.PI);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 12); g.lineTo(0, 6); g.lineTo(-11, 12); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // north marker
    g.save(); g.translate(S / 2, S / 2); g.rotate(yaw); g.fillStyle = '#fff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center';
    g.fillText('N', 0, -S / 2 + 30); g.restore();
  }
}
