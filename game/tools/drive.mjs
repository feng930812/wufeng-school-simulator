// Headless test driver (Chrome DevTools Protocol over Node's built-in WebSocket).
//   node tools/drive.mjs <url> <outPrefix> <steps.json | inline JSON>
// steps: [{wait: "ready"} | {sleep: ms} | {eval: "js"} | {shot: "name"} | {key: "KeyW", down: true} | {log: "js expr"} | {click: [x, y]} (real mouse) | {press: "Escape"} (real key)]
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, prefix, stepsArg] = process.argv.slice(2);
const steps = JSON.parse(stepsArg.trim().startsWith('[') ? stepsArg : readFileSync(stepsArg, 'utf8'));
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500);
const prof = mkdtempSync(join(tmpdir(), 'edgeprof-'));
const proc = spawn(edge, ['--headless=new', '--use-angle=d3d11', '--enable-unsafe-swiftshader', `--remote-debugging-port=${port}`,
  `--user-data-dir=${prof}`, '--window-size=1280,760', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws, id = 0; const pending = new Map();
async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); break; }
    } catch { }
    await sleep(250);
  }
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') console.log('EXC', d.params.exceptionDetails.exception?.description?.slice(0, 400) || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) console.log('CONSOLE', d.params.type, d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300));
  };
}
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };

try {
  await connect();
  await send('Runtime.enable'); await send('Page.enable');
  if (process.env.MOBILE) {
    await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await send('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
  }
  await send('Page.navigate', { url });
  const t0 = Date.now();
  for (const s of steps) {
    if (s.wait) {
      while (Date.now() - t0 < 240000) { const st = await ev('document.body && document.body.dataset.stage'); if (st === s.wait || (st || '').startsWith('error')) { console.log('stage', st, ((Date.now() - t0) / 1000).toFixed(1) + 's'); break; } await sleep(500); }
    }
    if (s.sleep) await sleep(s.sleep);
    if (s.eval) { const v = await ev(s.eval); if (v !== undefined) console.log('eval>', typeof v === 'string' ? v : JSON.stringify(v)); }
    if (s.log) console.log(s.log, '=>', JSON.stringify(await ev(s.log)));
    if (s.key) await ev(`dispatchEvent(new KeyboardEvent('${s.down === false ? 'keyup' : 'keydown'}', {code: '${s.key}'}))`);
    if (s.click) { const [x, y, button = 'left'] = s.click; for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 }); }
    if (s.press) for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, code: s.press, key: s.press });
    if (s.tap) { const [x, y] = s.tap; for (const type of ['touchStart', 'touchEnd']) await send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); }
    if (s.drag) { const [x0, y0, x1, y1, n = 10] = s.drag; await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] }); for (let k = 1; k <= n; k++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * k / n, y: y0 + (y1 - y0) * k / n }] }); await sleep(30); } if (!s.hold) await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    if (s.release) await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    if (s.shot) { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(`${prefix}_${s.shot}.png`, Buffer.from(r.result.data, 'base64')); console.log('shot', s.shot); }
  }
} catch (e) { console.log('DRIVER ERROR', e); }
finally { try { proc.kill(); } catch { } setTimeout(() => process.exit(0), 300); }
