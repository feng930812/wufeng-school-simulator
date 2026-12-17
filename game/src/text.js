// Story text that the developer rewrote in tools/story-editor.html. The scripts keep their original lines; assets/story/text.json maps
// an original line to its new wording, so nothing in the code has to change. A line with variables is stored as written: 到打卡機打卡（${…}）
let map = new Map(), pats = [];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), HOLE = /\$\{[^}]*\}/g;

export function setTexts(o) {
  map = new Map(); pats = [];
  for (const [a, b] of Object.entries(o)) {
    if (typeof b !== 'string' || a === b) continue;
    if (HOLE.test(a)) { HOLE.lastIndex = 0; pats.push({ re: new RegExp('^' + a.split(HOLE).map(esc).join('([^]*?)') + '$'), holes: a.match(HOLE), b }); } else map.set(a, b);
    HOLE.lastIndex = 0;
  }
}
export async function loadTexts() { try { setTexts(await (await fetch(new URL('../assets/story/text.json', import.meta.url), { cache: 'no-cache' })).json()); } catch { /* the original lines */ } }
// the wording to show for a line
export function tr(s) {
  if (typeof s !== 'string' || !map.size && !pats.length) return s; const b = map.get(s); if (b !== undefined) return b;
  for (const p of pats) { const m = p.re.exec(s); if (!m) continue; let out = p.b; p.holes.forEach((h, i) => { out = out.replace(h, () => m[i + 1]); }); return out; }
  return s;
}
