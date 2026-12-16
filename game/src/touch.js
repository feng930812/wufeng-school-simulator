// Touch controls: left virtual stick (move; push to the rim = run), drag elsewhere = camera, action buttons.
export const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window && navigator.maxTouchPoints > 0;

export function setupTouch({ onLook, actions }) {
  const css = document.createElement('style');
  css.textContent = `
  #tc { position: fixed; inset: 0; z-index: 3; touch-action: none; }
  body.paused #tc, body.paused #mbtn { visibility: hidden; }
  #tc .stick { position: absolute; left: 28px; bottom: 28px; width: 130px; height: 130px; border-radius: 50%; background: rgba(255,255,255,.12); border: 2px solid rgba(255,255,255,.3); }
  #tc .knob { position: absolute; left: 40px; top: 40px; width: 50px; height: 50px; border-radius: 50%; background: rgba(255,255,255,.45); }
  #tc .btns { position: absolute; right: 18px; bottom: 18px; display: grid; grid-template-columns: repeat(3, 58px); gap: 8px; }
  #tc button { width: 58px; height: 58px; border-radius: 50%; border: 2px solid rgba(255,255,255,.35); background: rgba(20,24,32,.55); color: #fff; font: 700 15px "Microsoft JhengHei", sans-serif; touch-action: none; }
  #tc button.big { background: rgba(255,120,60,.75); }
  #tc button.on { background: rgba(80,160,255,.7); }
  body.touch #clock { top: 34px !important; font-size: 12px !important; padding: 3px 10px !important; min-width: 0 !important; }
  body.touch #clock div { font-size: 10px !important; }
  body.touch #status { left: 50%; transform: translateX(-50%); top: 8px; bottom: auto; width: 190px; }
  body.touch #radar { display: none !important; }
  body.touch #top { right: 10px; top: 6px; } body.touch #stars { font-size: 17px; } body.touch #cash { font-size: 19px; } body.touch #cash .plus, body.touch #cash .minus { font-size: 14px; }
  body.touch #mission { font-size: 11px; margin-top: 2px; line-height: 1.45; } body.touch #mission i { font-size: 10px; } body.touch #mission div:nth-of-type(n+3) { display: none; }
  body.touch #shop { left: 58px; top: 6px; width: 250px; font-size: 13px; z-index: 5; } body.touch #shop h2 { font-size: 17px; padding: 5px 12px; } body.touch #shop .it { padding: 6px 12px; } body.touch #shop .note { padding: 5px 12px; font-size: 12px; } body.touch #shop .sub { padding: 2px 12px; font-size: 11px; }
  body.touch #passed b { font-size: 26px; } body.touch #passed span { font-size: 13px; }
  body.touch #slots { bottom: 6px; } body.touch #slots div { width: 40px; height: 40px; font-size: 18px; line-height: 38px; } body.touch #slots span, body.touch #slots i { display: none; }
  body.touch #match { left: 58px; top: 10px; font-size: 12px; padding: 2px 10px; }
  body.touch #prompt { left: 50%; top: auto; transform: translateX(-50%); bottom: 54px; max-width: 46vw; font-size: 13px; padding: 4px 10px; }
  body.touch #feed { left: 8px; bottom: auto; top: 52px; max-width: 220px; font-size: 12px; flex-direction: column; }
  body.touch #big { font-size: 30px; }
  body.touch .tag { font-size: 10px; }
  #rot { position: fixed; inset: 0; z-index: 9; display: none; place-items: center; background: #111; color: #fff; font: 20px "Microsoft JhengHei", sans-serif; text-align: center; }
  @media (orientation: portrait) { body.touch #rot { display: grid; } }`;
  document.head.appendChild(css);
  document.body.classList.add('touch');
  const root = document.createElement('div'); root.id = 'tc';
  root.innerHTML = `<div class="stick"><div class="knob"></div></div><div class="btns">
    <button data-a="dance">舞</button><button data-a="map">圖</button><button data-a="swap">換</button>
    <button data-a="talk">聊</button><button data-a="sit">坐</button><button data-a="car">車</button>
    <button data-a="pick">撿</button><button data-a="throw">丟</button><button data-a="jump">跳</button>
    <button data-a="roll">滾</button><button data-a="guard">防</button><button data-a="attack" class="big">拳</button></div>`;
  document.body.appendChild(root);
  const rot = document.createElement('div'); rot.id = 'rot'; rot.innerHTML = '📱↻<br>請把手機轉成橫向'; document.body.appendChild(rot);
  screen.orientation?.lock?.('landscape').catch(() => {});
  const stick = root.querySelector('.stick'), knob = root.querySelector('.knob');
  const state = { x: 0, y: 0, run: false, guard: false, attackHeld: false };
  let stickId = null, lookId = null, lx = 0, ly = 0;

  const stickMove = (t) => {
    const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = t.clientX - cx, dy = t.clientY - cy; const L = Math.hypot(dx, dy), max = r.width / 2;
    if (L > max) { dx *= max / L; dy *= max / L; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    state.x = dx / max; state.y = dy / max; state.run = L > max * 0.92;
  };
  root.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) {
      const b = t.target.closest?.('button');
      if (b) {
        const a = b.dataset.a;
        if (a === 'guard') { state.guard = true; b.classList.add('on'); }
        else if (a === 'attack') { state.attackHeld = true; actions.attack(); }
        else actions[a]?.();
        continue;
      }
      const sr = stick.getBoundingClientRect();
      if (stickId === null && t.clientX < innerWidth * 0.45 && t.clientY > innerHeight * 0.35 && Math.hypot(t.clientX - (sr.left + sr.width / 2), t.clientY - (sr.top + sr.height / 2)) < 140) { stickId = t.identifier; stickMove(t); }
      else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
    }
    e.preventDefault();
  }, { passive: false });
  root.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) stickMove(t);
      else if (t.identifier === lookId) { onLook(t.clientX - lx, t.clientY - ly); lx = t.clientX; ly = t.clientY; }
    }
    e.preventDefault();
  }, { passive: false });
  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) { stickId = null; state.x = state.y = 0; state.run = false; knob.style.transform = ''; }
      if (t.identifier === lookId) lookId = null;
      const b = t.target.closest?.('button');
      if (b?.dataset.a === 'guard') { state.guard = false; b.classList.remove('on'); }
      if (b?.dataset.a === 'attack') state.attackHeld = false;
    }
  };
  root.addEventListener('touchend', end); root.addEventListener('touchcancel', end);
  return state;
}
