// Player settings (key bindings, volume, mouse, graphics), kept in localStorage. Edited from the Esc menu.
const KEY = 'wufeng-settings-v1';
const AUTO = new URLSearchParams(location.search).has('auto');

// id, label, default key, group. Mouse buttons are codes too: Mouse0 left, Mouse1 middle, Mouse2 right.
export const ACTIONS = [
  ['fwd', '往前走 / 油門', 'KeyW', '移動'], ['back', '往後走 / 煞車、倒車', 'KeyS', '移動'], ['left', '往左走 / 左轉', 'KeyA', '移動'], ['right', '往右走 / 右轉', 'KeyD', '移動'],
  ['run', '跑步 / 騎車加速', 'ShiftLeft', '移動'], ['jump', '跳 / 手煞車', 'Space', '移動'], ['roll', '翻滾閃避', 'KeyQ', '移動'], ['car', '上車 / 下車', 'KeyF', '移動'],
  ['attack', '攻擊 / 丟出 / 擊球', 'Mouse0', '戰鬥與道具'], ['aim', '瞄準（有道具）/ 防禦（空手）', 'Mouse2', '戰鬥與道具'], ['use', '撿東西 / 互動 / 買 / 喇叭', 'KeyE', '戰鬥與道具'],
  ['drop', '放下手上的道具', 'KeyG', '戰鬥與道具'], ['wheel', '道具輪盤（按住）', 'Tab', '戰鬥與道具'],
  ['talk', '跟人聊天', 'KeyT', '校園生活'], ['sit', '坐下 / 站起來', 'KeyX', '校園生活'], ['dance', '跳舞', 'KeyB', '校園生活'], ['photo', '拍照', 'KeyP', '校園生活'],
  ['map', '大地圖', 'KeyM', '畫面'], ['cam', '切換鏡頭遠近', 'KeyV', '畫面'], ['look', '看後面（按住）', 'KeyC', '畫面'], ['report', '成績單', 'KeyJ', '畫面'], ['skip', '跳過劇情對話（按住＝跳過整章）', 'KeyK', '畫面'],
];
const DEF_KEYS = Object.fromEntries(ACTIONS.map(([id, , code]) => [id, code]));
const DEF = { master: 80, music: 45, sfx: 80, voice: 100, sens: 50, invertY: false, shake: true, quality: 'high', hints: true };

export const settings = { ...DEF, keys: { ...DEF_KEYS } };
if (!AUTO) try {
  const s = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k of Object.keys(DEF)) if (typeof s[k] === typeof DEF[k]) settings[k] = s[k];
  for (const k of Object.keys(DEF_KEYS)) if (typeof s.keys?.[k] === 'string') settings.keys[k] = s.keys[k];
} catch { /* unreadable: defaults */ }

const subs = new Set();
export const onSettings = (f) => { subs.add(f); f(settings); };
export function saveSettings() {
  if (!AUTO) try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ }
  for (const f of subs) f(settings);
}
export const resetKeys = () => { Object.assign(settings.keys, DEF_KEYS); saveSettings(); };

// Esc opens the menu and 1-8 pick an item slot: not assignable
export const bindable = (code) => code && code !== 'Escape' && !/^Digit[1-8]$/.test(code) && !/^(Meta|F\d|ContextMenu)/.test(code);
// returns the label of the action that had this key before (the two swap keys), or null
export function bind(id, code) {
  const old = settings.keys[id], other = ACTIONS.find(([o]) => o !== id && settings.keys[o] === code);
  settings.keys[id] = code; if (other) settings.keys[other[0]] = old;
  saveSettings(); return other ? other[1] : null;
}
export const actionsOf = (code) => ACTIONS.filter(([id]) => settings.keys[id] === code).map(([id]) => id);

const NAMES = { Space: '空白', Mouse0: '左鍵', Mouse1: '中鍵', Mouse2: '右鍵', Mouse3: '側鍵1', Mouse4: '側鍵2', ShiftLeft: '左Shift', ShiftRight: '右Shift', ControlLeft: '左Ctrl', ControlRight: '右Ctrl', AltLeft: '左Alt', AltRight: '右Alt',
  Tab: 'Tab', Enter: 'Enter', Backspace: '←退格', CapsLock: 'Caps', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Backquote: '`' };
export const codeName = (c) => NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, '數字鍵盤');
export const keyName = (id) => codeName(settings.keys[id]);
