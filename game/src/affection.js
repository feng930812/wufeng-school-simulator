// How much people like the player (0-100): chatting and gifts raise it, hitting them lowers it. At certain values a scene plays the next time you talk;
// the scenes are data (assets/story/scenes.json), written in tools/story-editor.html, so new ones need no code.
const KEY = 'wufeng-love-v1', AUTO = new URLSearchParams(location.search).has('auto');
export const LEVELS = [[85, '死黨'], [60, '好朋友'], [35, '朋友'], [15, '認識'], [0, '不熟']];
// what each person likes: item ids from the shop (bread, chicken, bento, energy), `can` from the vending machine, and eggroll / noodle / milktea from the breakfast shop
const ITEMS = { bread: 5, chicken: 9, bento: 10, energy: 6, can: 4, eggroll: 8, noodle: 10, milktea: 7 };
export const PEOPLE = {
  tengfeng: { start: 12, love: ['bread'], like: ['can'], no: ['energy'] }, kaiyuan: { start: 12, love: ['chicken', 'noodle'], like: ['can', 'bread', 'eggroll'], no: [] }, pinheng: { start: 8, love: ['energy'], like: ['bento'], no: ['chicken'] },
  yuan: { start: 8, love: ['bread', 'milktea'], like: ['energy', 'eggroll'], no: [] }, yingjie: { start: 5, love: ['bento'], like: ['bread'], no: ['energy'] }, ziqi: { start: 8, love: ['energy'], like: ['chicken'], no: ['bento'] },
  weihong: { start: 8, love: ['milktea'], like: ['can', 'noodle'], no: [] }, meixin: { start: 8, love: ['milktea', 'eggroll'], like: ['can', 'bread'], no: ['chicken'] }, wang: { start: 8, love: ['bento'], like: ['can'], no: [] },
  s_wheel: { start: 0, love: ['chicken', 'bento', 'noodle'], like: ['bread', 'can', 'eggroll', 'milktea'], no: [], talk: ['食加科最大的好處，就是作業可以吃', '今天實習課做的蛋塔，我替全班試吃', '我這台輪椅過彎很穩，不要小看我', '你們電子科是不是整天都在聞松香？'],
    chats: [{ lines: [['', '喔，隔壁班的？我是食加三的，大家都叫我大福。'], ['me', '我是電子三甲的{me}。'], ['', '好，記住了。我記人很快，記菜單更快。']] }, { lines: [['me', '你都在四樓上課，很不方便吧？'], ['', '有電梯啊，學校給了我一張卡。'], ['', '倒是你們，每天爬四樓，辛苦了。']] }] },
};
const SAY = { love: ['哇，這個我最喜歡！你怎麼知道？', '真的要給我？太感動了吧', '你是不是偷偷打聽過？'], like: ['謝啦，剛好有點餓', '不錯欸，謝謝', '你人很好欸'], ok: ['謝謝', '喔，給我的？謝啦', '那我就不客氣了'], no: ['呃…謝謝，心意我收到了', '這個我比較不習慣，不過謝啦'], more: ['今天已經收你很多了', '你再送我就要胖了'] };
const one = (a) => a[Math.random() * a.length | 0];

export class Affection {
  constructor(game) {
    this.game = game; let s = {}; if (!AUTO) try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* private mode */ }
    this.v = s.v || {}; this.seen = s.seen || []; this.card = !!s.card; this.busted = s.busted || 0; this.day = {}; this.scenes = []; this.hitT = 0;
    fetch(new URL('../assets/story/scenes.json', import.meta.url), { cache: 'no-cache' }).then((r) => r.json()).then((l) => { this.scenes = Array.isArray(l) ? l : []; }).catch(() => { /* none */ });
  }
  save() { if (!AUTO) try { localStorage.setItem(KEY, JSON.stringify({ v: this.v, seen: this.seen, card: this.card, busted: this.busted })); } catch { /* private mode */ } }
  reset() { this.v = {}; this.seen = []; this.card = false; this.busted = 0; this.day = {}; this.save(); }
  newDay() { this.day = {}; }
  has(id) { return !!PEOPLE[id]; }
  get(id) { return Math.round(this.v[id] ?? PEOPLE[id]?.start ?? 0); }
  level(id) { const v = this.get(id); return LEVELS.find(([n]) => v >= n)[1]; }
  hearts(id) { const n = Math.min(5, Math.floor(this.get(id) / 18)); return '❤'.repeat(n) + '♡'.repeat(5 - n); }
  add(id, n, quiet) {
    if (!PEOPLE[id]) return; const was = this.level(id), a = this.get(id), c = this.game.chars.find((x) => x.id === id), name = c?.name || id; this.v[id] = Math.max(0, Math.min(100, (this.v[id] ?? PEOPLE[id].start) + n)); this.save(); const d = this.get(id) - a, now = this.level(id);
    if (d && !quiet) this.game.feed(`${d > 0 ? '💗' : '💔'} ${name} 好感度 <b>${d > 0 ? '+' : ''}${d}</b>（${this.get(id)}）`); if (n > 0 && now !== was) { this.game.feed(`❤ 你和<b>${name}</b>成為<b>${now}</b>`); this.game.score.friends = Object.keys(PEOPLE).filter((k) => this.get(k) >= 60).length; }
  }
  hit(id) { const t = performance.now(); if (t - this.hitT < 900) return; this.hitT = t; this.add(id, -5); }
  chatted(id) { const D = this.day[id] ||= { chat: 0, gift: 0 }; D.chat++; this.add(id, D.chat === 1 ? 4 : D.chat === 2 ? 2 : 0, D.chat > 2); }
  // ---- gifts: something edible in the hand + the talk key
  item(pr) { return pr && (pr.kind === 'food' || pr.kind === 'drink') ? pr.item || 'can' : null; }
  async gift(c) {
    const g = this.game, p = g.player, S = g.story, pr = p.held, it = this.item(pr), P = PEOPLE[c.id], D = this.day[c.id] ||= { chat: 0, gift: 0 }; if (!it || !P || S.talking) return false;
    const taste = P.love.includes(it) ? 'love' : P.like.includes(it) ? 'like' : P.no.includes(it) ? 'no' : 'ok', k = [1, 0.5, 0.15][Math.min(2, D.gift)]; D.gift++; g.takeItem(pr); g.score.gifts = (g.score.gifts || 0) + 1; g.audio.can?.();
    this.add(c.id, Math.max(1, Math.round(ITEMS[it] * { love: 1.8, like: 1.2, ok: 1, no: 0.3 }[taste] * k))); await S.line(c, one(D.gift > 2 ? SAY.more : SAY[taste])); return true;
  }
  // ---- scenes
  next(id) { const v = this.get(id); return this.scenes.filter((s) => s.who === id && v >= s.love && (s.again === 'nocard' ? !this.card && this.busted > 0 && this.seen.includes('wheel-3') : !this.seen.includes(s.id))).sort((a, b) => a.love - b.love)[0]; }
  async play(s, S) { this.game.feed(`💗 <b>${s.title || '好感度劇情'}</b>`); await this.steps(s.steps || [], S, s.who); this.seen.push(s.id); this.save(); }
  async steps(list, S, who) {
    for (const x of list) {
      if (Array.isArray(x)) await S.say(x[0] || who, x[1]);
      else if (x.ask !== undefined) { const k = await S.choose('me', x.ask || '……', x.options.map((o) => (o.need ? { t: o.t, need: o.need } : o.t))), o = x.options[k]; if (o.love) this.add(who, o.love); await this.steps(o.steps || [], S, who); }
      else if (x.do) this.run(x.do, who);
    }
  }
  // "card" (lift card), "money:100", "love:5", or a stat: "int:2"
  run(cmd, who) { const g = this.game, [k, n] = cmd.split(':'); if (k === 'card') { this.card = true; this.save(); g.score.card = 1; g.audio.done?.(); g.feed('💳 拿到<b>電梯卡</b>！向陽樓北側的電梯可以搭了（別被老師看到）'); } else if (k === 'money') g.money.add(+n); else if (k === 'love') this.add(who, +n); else if (g.stats.v[k] !== undefined) g.stats.gain(k, +n); }
}
