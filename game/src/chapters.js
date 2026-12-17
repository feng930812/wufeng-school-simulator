// The chapters themselves. Every function runs with `this` = the Story (see story.js for say / choose / goal / until / cmd / meet / act).
import * as THREE from 'three';
import { keyName } from './settings.js';
import { isTouch } from './touch.js';
import { inQF } from './qingfeng.js';
import { ROOM } from './classroom.js';
import { BUS } from './street.js';

const Y = ROOM.Y, V = (x, y, z) => new THREE.Vector3(x, y, z), key = (a, t) => (isTouch ? `「${t}」` : keyName(a));

// ================================================================ 序章 遲到的第一天
async function c0() {
  const g = this.game, R = g.room, p = this.me, S = g.schedule, tf = this.who('tengfeng'); p.standUp(true); g.teleport(BUS.morning.door, Math.PI); S.over = { name: '班會', by: 'weiying', topic: '歡迎新同學' }; S.phase = 'class'; S.left = S.full = 150; S.lesson = 0; S.sat = 0; S.mode = null; g.setBoard?.('班會：歡迎新同學');
  for (const b of g.brains) { if (b.ch !== tf) b.classTime?.(true); if (b.role && b.ch !== tf) this.place(b.ch, b.seat.pos.x + 0.6, b.seat.pos.z, Y); }
  this.place(tf, 14.6, 42.5); this.place(this.who('weiying'), 0.6, -4.5, Y + 0.12); { const b = this.brain('jiaoguan'); this.place(b.ch, R.officer.x, R.officer.z); b.home = b.desk; b.roundT = 999; }
  this.cmd('tengfeng', { go: V(16.5, 0, 43), near: 0.5, face: () => p.pos });
  await this.title(0, '高三開學第一天。\n你轉學到霧峰農工，然後——睡過頭了。');
  g.night.busy = true; try { await g.night.arrive(); } finally { g.night.busy = false; } await this.guard(Promise.resolve());
  await this.say('me', '……八點十二分。鐘早就敲完了，站牌旁邊一個人都沒有。');
  this.goal('沿著人行道走到校門口', V(19, 0, 43.5)); await this.until(() => Math.hypot(p.pos.x - 18, p.pos.z - 44) < 5.5); this.goal(''); this.cmd('tengfeng', { go: () => p.pos.clone().add(V(-1.1, 0, -0.7)), near: 0.5, face: () => p.pos });
  await this.say('tengfeng', '欸，你也遲到？'); await this.say('tengfeng', '沒看過你耶。轉學生？');
  const k = await this.choose('me', '……', ['對，今天第一天', '我只是睡過頭', '你不也遲到了']); await this.say('tengfeng', ['第一天就遲到，有前途。我叫游騰楓，跟你同班。', '懂。我也是，昨天看小說看到三點。我是游騰楓。', '我這不叫遲到，是被劇情耽誤。我叫游騰楓。'][k]);
  await this.say('me', '我叫{me}。'); await this.say('tengfeng', '{me}，聽好：遲到不能直接進教室，要先去學務處找教官打卡。'); await this.say('tengfeng', '學務處在晴峰樓一樓，椰林大道一直走到底。跟我來，走快一點還來得及聽到點名。');
  this.cmd('tengfeng', { go: V(24.4, 0, -54.6), near: 0.8, run: true, wait: 9, call: ['快一點啦！', '這邊，直走', '再慢教官要出來抓人了'] }); g.feed(isTouch ? '搖桿推到底＝跑步' : `按住 ${keyName('run')} 跑步`);
  this.goal('跟游騰楓去晴峰樓 1F 學務處', this.lead(tf, V(22.4, 0, -54)));
  const lines = [[26, '左邊這棟就是向陽樓，我們教室在四樓'], [4, '這條是椰林大道，落葉季節掃到你懷疑人生'], [-18, '那邊是勵志樓，活動中心可以打羽球'], [-38, '晴峰樓地下室有合作社，紅豆麵包很好吃'], [-48, '等一下教官問什麼，你就誠實講']];
  await this.until(() => { const n = lines[0]; if (n && tf.pos.z < n[0]) { this.bubble('tengfeng', n[1]); lines.shift(); } return p.pos.z < -53.6 && p.pos.x > 15 && p.pos.x < 30 && Math.abs(p.pos.y) < 1.5; }); this.goal('');
  this.cmd('jiaoguan', { go: V(23.4, 0, -56.2), near: 0.5, face: () => p.pos }); await this.until(() => this.who('jiaoguan').pos.distanceTo(p.pos) < 5);
  await this.say('jiaoguan', '站好。現在幾點？'); await this.say('tengfeng', '報告教官，八點…十五分。'); await this.say('jiaoguan', '游騰楓，又是你。這位是？'); await this.say('me', '報告教官，我是今天的轉學生，{me}。');
  const e = await this.choose('jiaoguan', '轉學第一天就遲到。理由？', ['睡過頭了，對不起', '公車誤點', '路上扶老奶奶過馬路']); await this.say('jiaoguan', ['…誠實，很好。下次鬧鐘設兩個。', '公車誤點？那就搭早一班。', '這個理由我當教官二十年聽過六百次。老奶奶都被你們扶到腿軟了。'][e]); this.flags.honest = e === 0;
  await this.say('jiaoguan', '那邊有打卡機，打完卡拿遲到單，回教室上課。'); this.cmd('tengfeng', { go: V(24.3, 0, -55), near: 0.5, face: () => R.clockIn });
  await this.act(`到打卡機打卡（${key('use', '撿')}）`, R.clockIn, '遲到打卡'); g.audio.shutter(); g.feed('🕗 遲到打卡：08:17'); await this.wait(0.5); await this.say('jiaoguan', '霧峰農工不難，守時、守分、守規矩。記得，有事來學務處找我。'); this.cmd('jiaoguan', null);
  await this.say('tengfeng', '過關。今天教官心情不錯。回教室吧，班導黃老師人很好，就是喜歡講當年。');
  const seat = this.seat(), door = V(5.9, Y, 4.3); this.cmd('tengfeng', { go: door, near: 0.8, run: true, wait: 10, call: ['回教室啦', '往椰林大道走', '這邊'] }); this.goal('跟游騰楓回向陽樓 4F 教室', this.lead(tf, door));
  const l2 = [[-40, '我們班電子三甲，人不多，但是很有…特色'], [-14, '你的位子應該在我旁邊，那個位子空很久了'], [14, '教室在四樓，樓梯在這邊。每天爬，腿會變很粗']];
  await this.until(() => { const n = l2[0]; if (n && tf.pos.z > n[0]) { this.bubble('tengfeng', n[1]); l2.shift(); } return p.pos.x < 8 && p.pos.z > -6 && p.pos.z < 8 && p.pos.y > Y - 1; }); this.cmd('tengfeng', { sit: true, pose: 'listen' });
  this.goal('進教室', V(3.7, Y, 4.2)); await this.until(() => p.pos.x < 4.3 && p.pos.x > -4.4 && Math.abs(p.pos.z) < 5.4 && p.pos.y > Y - 1); this.cmd('weiying', { go: V(0.6, Y + 0.12, -4.5), near: 0.5, face: () => p.pos }); this.goal('');
  await this.say('weiying', '喔，來了來了。各位同學，這位是今天轉來的{me}。'); await this.say('weiying', '想當年我第一次進這間教室，也是遲到…咳，算了。先坐下，你的位子在游騰楓旁邊，桌上有貼名字。'); this.cmd('weiying', null);
  this.goal(`回到自己的位子坐下（${key('sit', '坐')}）`, () => seat.pos); await this.until(() => p.state === 'sit' && p.seat === seat.chair); this.goal('');
  await this.say('yingjie', '…那個位子終於有人坐了。'); await this.say('me', '（右邊的同學低頭在看書，封面寫著《碎星誌》。左邊那本，也是《碎星誌》。）'); await this.say('tengfeng', '（小聲）下課我再跟你介紹大家。現在先假裝聽課。');
  g.feed('坐著的時候時間會加快，下課鐘響就可以自由行動'); this.shot = null; S.hold = 0; S.left = Math.min(S.left, 110); await this.until(() => !S.inClass); p.standUp(); await this.wait(1.2);
}

// ================================================================ 第一章 合作社特派員
async function c1() {
  const g = this.game, p = this.me, R = g.room, ky = this.who('kaiyuan'), BREAD = '紅豆麵包', bread = () => (p.held?.name === BREAD ? p.held : g.inv.items.find((x) => x?.name === BREAD)); await this.title(1);
  await this.say('kaiyuan', '欸新同學！我葉凱源，這班的…公關。有事都可以問我。'); await this.say('kaiyuan', '帶你認識一下：前排那個是賴品橫，學霸，羽球超強。最後面在睡的是陳昱安。');
  await this.say('yuan', '…我沒有睡，我在保養眼睛。'); await this.say('kaiyuan', '好啦。走，帶你去合作社。昱安你要什麼？'); await this.say('yuan', '紅豆麵包。謝了，我的命是你們給的。'); await this.say('me', '（才第一天，我就成了合作社特派員。）');
  this.cmd('kaiyuan', { go: V(26, -3.6, -58.8), near: 0.8, run: true, wait: 10, call: ['合作社要排隊，快！', '晴峰樓地下室啦', '這邊這邊'] }); this.goal('跟葉凱源去晴峰樓 B1 合作社', this.lead(ky, R.shop));
  const l = [[-10, '剛剛坐你旁邊的騰楓，整天都在看小說'], [-30, '他跟英傑看同一本，兩個可以聊一個小時'], [-45, '從大門進去，中間樓梯往下走']]; await this.until(() => { const n = l[0]; if (n && ky.pos.z < n[0]) { this.bubble('kaiyuan', n[1]); l.shift(); } return inQF(p.pos) && p.pos.y < -2.6; });
  this.bubble('kaiyuan', '到了！麵包、雞排、便當，這裡就是天堂'); if (g.money.have < 60) g.money.add(60); this.goal(`跟合作社阿姨買一個紅豆麵包（${key('use', '撿')}）`, () => R.shop);
  await this.until(() => !!bread()); this.goal(''); g.shop.toggle(false);
  await this.say('teacher', '同學新來的吼？麵包趁熱吃。下次早點來，雞排中午就沒了。'); await this.say('kaiyuan', '阿姨記憶力超好，她會記得你的臉。走，回去餵昱安。'); this.cmd('kaiyuan', { go: V(5.8, Y, 3), near: 1, run: true, wait: 14 });
  this.cmd('yuan', { sit: true, pose: 'phone' }); await this.meet('把紅豆麵包拿給陳昱安', 'yuan'); const has = bread();
  if (has) { g.takeItem(has); await this.say('yuan', '…你真的買了。'); await this.say('yuan', '上一個說要幫我買的人，自己在路上吃掉了。'); await this.say('kaiyuan', '那是因為雞排很香好嗎！'); }
  else { const k = await this.choose('yuan', '麵包呢？', ['我在路上吃掉了', '它自己飛走了']); await this.say('yuan', ['…第二個了。算了，你很誠實，我欣賞。', '好，那下次幫我抓牢一點。'][k]); }
  await this.say('yuan', '欠你一次。我叫陳昱安，上課要睡覺可以找我交流技術。'); this.know('yuan', 'kaiyuan');
}

// ================================================================ 第二章 手速的世界
async function c2() {
  const g = this.game; await this.title(2); await this.say('ziqi', '等我一下，這首快打完了…好，Full Combo。'); await this.say('ziqi', '我劉子綦。你剛剛一直看我的手，有在玩？'); const k = await this.choose('me', '……', ['玩過一點', '沒有，但看起來很帥', '我全服前一百']);
  await this.say('ziqi', ['一點是多少，打一首就知道。', '帥喔？那你更應該試試。', '是喔，那我不用放水了。'][k]); await this.say('ziqi', '規則很簡單：線掃到星星的時候按下去。我跟你打同一首。');
  let r = null; while (!r) { this.fast = false; r = await this.guard(g.rhythm.play('劉子綦')); if (!r && (await this.choose('ziqi', '欸，不要跑啊。', ['再來一次', '下次再說'])) === 1) break; }
  if (r?.win) { await this.say('ziqi', '……你贏了？！'); await this.say('ziqi', '好，我承認你。以後我練新歌你要陪我打。'); } else if (r) { await this.say('ziqi', '節奏感不差，就是還不認識譜。'); await this.say('ziqi', '想再打隨時來找我，我下課都在這。'); } else await this.say('ziqi', '好吧，隨時等你。');
  await this.say('me', '（上課睡覺的人，下課眼睛是亮的。）'); this.know('ziqi');
}

// ================================================================ 第三章 拍子先舉起來
async function c3() {
  const g = this.game, p = this.me, ct = g.room.courts[1], ph = this.who('pinheng'), xw = this.who('wuxiong'); await this.title(3);
  await this.say('pinheng', '你是{me}吧。數學作業我看過了，第三題的解法滿漂亮的。'); await this.say('me', '（學霸稱讚我了。）'); await this.say('pinheng', '但是人不能只坐著。下課我都去活動中心打羽球，一起？');
  this.cmd('pinheng', { go: V(ct.cx - 3.6, 0, ct.cz), near: 0.6, run: true, wait: 14, call: ['活動中心這邊', '走快一點就當熱身', '這邊'] }); this.cmd('wuxiong', { go: V(ct.cx + 3.6, 0, ct.cz), near: 0.6, run: true, face: () => p.pos });
  this.goal('跟賴品橫去活動中心', this.lead(ph, V(ct.cx - 5, 0, ct.cz))); await this.until(() => Math.hypot(p.pos.x - ct.cx, p.pos.z - ct.cz) < 9.5); if (xw.pos.distanceTo(p.pos) > 18) this.place(xw, ct.cx + 3.6, ct.cz); this.goal('');
  await this.say('wuxiong', '品橫，今天帶新同學來啊？'); await this.say('pinheng', '許老師，他就是{me}。'); await this.say('wuxiong', '我教數學的，許武熊。羽球呢，就是拋物線加膽量。來，跟我打一場，輸贏不重要。'); const k = await this.choose('me', '……', ['請老師指教！', '老師會放水嗎？']); await this.say('wuxiong', k ? '放水？考卷我也沒放過。' : '好，有精神！'); await this.say('pinheng', '拍子先舉起來，看黃圈，提早到位。');
  this.shot = null; this.cmd('pinheng', { go: V(ct.cx - 2, 0, ct.cz - 4.4), near: 0.5, face: () => V(ct.cx, 0, ct.cz) }); this.cmd('wuxiong', null); const b = this.brain('wuxiong'); b.gymSide = 1; b.gym = V(ct.cx + 3.6, 0, ct.cz); b.host = true; this.lastMatch = null; g.startMatch(b); this.goal('跟許武熊打一場羽球'); await this.until(() => this.lastMatch || !g.match); await this.wait(1.2); this.goal('');
  const m = this.lastMatch; if (m?.win) { await this.say('wuxiong', '好球！很久沒有學生贏我了。下次段考我不會手軟的。'); await this.say('pinheng', '…你贏了許老師？'); } else if (m) { await this.say('wuxiong', '腳步不錯。記住，球落地之前都不算輸。'); await this.say('pinheng', '我第一次跟老師打，一分都沒拿到。你比我好。'); } else await this.say('wuxiong', '這麼快就收工？體力要練。');
  await this.say('pinheng', '念書也好、打球也好，有人一起會走比較遠。下課想打就來這裡。'); this.know('pinheng');
}

// ================================================================ 第四章 一瓶奶茶的距離
async function c4() {
  const g = this.game, p = this.me, mx = this.who('meixin'), wh = this.who('weihong'); await this.title(4); this.cmd('meixin', { sit: true, pose: 'write' }); this.cmd('weihong', { face: () => p.pos });
  await this.say('weihong', '噓，小聲一點。我陳威宏。你…可以幫我拿一個東西給美心嗎？'); await this.say('weihong', '就一瓶奶茶。她昨天說合作社的賣完了，我早上先去買的。'); const k = await this.choose('me', '……', ['你自己拿比較有誠意', '好，我幫你拿', '你喜歡她喔？']);
  await this.say('weihong', ['我知道…可是我每次走到她旁邊就忘記要講什麼。拜託啦。', '你真的是好人。', '（臉紅）…有這麼明顯嗎？'][k]); g.feed('🧋 拿到一瓶奶茶'); await this.meet('把奶茶拿給林美心', 'meixin');
  await this.say('meixin', '嗨，{me}。怎麼了嗎？'); const j = await this.choose('me', '（手上的奶茶還是冰的。）', ['這是威宏要給你的', '有人要給你的，你猜是誰', '威宏有話想跟你說']); this.flags.tea = j;
  await this.say('meixin', ['威宏？…他記得我昨天講的話喔。', '瓶子上便利貼的字，一看就知道是威宏。他的「美」都少一橫。', '真的嗎？那他怎麼一直站在那邊…'][j]); await this.say('meixin', '他抄筆記抄得比誰都認真，可是一下課就變得很安靜。'); await this.say('meixin', '你幫我跟他說，謝謝。還有…下次可以直接拿給我啊。');
  await this.meet('回去告訴陳威宏', 'weihong'); const w = await this.choose('weihong', '她、她有說什麼嗎？', ['她說謝謝，下次直接拿給她', '她說她認得你的字', '你自己去問她']); await this.say('weihong', ['直接…直接拿給她？！', '……我回家練字。', '我、我去！我現在就去！'][w]); this.shot = null;
  this.cmd('weihong', { go: () => mx.pos.clone().add(V(0.75, 0, 0.2)), near: 0.5, face: () => mx.pos }); this.goal('看看陳威宏', () => mx.pos); let t = 0; await this.until((dt) => (t += dt) > 1 && (wh.pos.distanceTo(mx.pos) < 1.6 || t > 20) && p.pos.distanceTo(mx.pos) < 6.5); this.goal('');
  await this.say('weihong', '那個，美心，等一下要不要…一起去合作社？'); await this.say('meixin', '好啊。'); await this.say('me', '（兩個字。他笑得像考上台大。）'); this.know('weihong', 'meixin');
}

// ================================================================ 第五章 消失的碎星誌
async function c5() {
  const g = this.game, p = this.me, kai = this.who('o_kai'), pang = this.who('o_pang'), yj = this.who('yingjie'), wg = this.who('wang'), at = V(17, 0, -16), foes = [kai, pang].filter(Boolean); await this.title(5);
  await this.say('tengfeng', '{me}，你有看到我的碎星誌嗎？我剛剛去裝水，回來就不見了。'); await this.say('tengfeng', '那一本是第一刷，我國中省早餐錢買的。'); await this.say('yingjie', '……我的還在。不是我拿的。'); await this.say('kaiyuan', '剛剛隔壁班的阿凱有進來，說要借粉筆。他們往椰林大道走了。');
  foes.forEach((c, i) => { if (!c.alive) c.revive(1); this.cmd(c.id, { go: at.clone().add(V(i * 1.3, 0, i * 0.5)), near: 0.4, face: () => p.pos, pose: i ? null : 'read' }); this.place(c, at.x + i * 1.3, at.z + i * 0.5); });
  const k0 = await this.choose('tengfeng', '…算了，一本書而已。', ['我去幫你拿回來', '走，一起去']); this.shot = null; this.cmd('tengfeng', { go: () => p.pos.clone().add(V(-1.2, 0, 0.8)), near: 0.9, run: true }); if (!k0) this.bubble('tengfeng', '等等，我也去');
  if (!kai) { await this.say('tengfeng', '奇怪，人不見了…啊，書掉在走廊上。'); this.lend(); return; }
  this.cmd('yingjie', { go: at.clone().add(V(-5.5, 0, 4.5)), near: 0.8, run: true, face: () => p.pos }); await this.go('到椰林大道找阿凱', () => kai.pos, 3.6);
  await this.say('o_kai', '蛤？你說這本喔？借看一下而已，很小氣欸。'); if (pang) await this.say('o_pang', '而且你誰啊，沒看過你。'); const k = await this.choose('me', '……', ['那是他很重要的書，請還給他', '還來，不然我叫教官', '（直接伸手拿）']);
  await this.say('o_kai', ['重要？一本小說是有多重要。有本事自己來拿啊。', '叫啊，等教官走過來，書都涼了。', '欸欸欸！動手動腳的喔？'][k]); this.shot = null; if (!wg.alive) wg.revive(1); if (wg.pos.distanceTo(p.pos) > 16) this.place(wg, 17.5, -4); this.cmd('wang', { go: () => p.pos.clone().add(V(1, 0, 1)), near: 0.8, run: true }); this.bubble('wang', '那邊的！');
  let t = 0; await this.until((dt) => (t += dt) > 1 && wg.pos.distanceTo(p.pos) < 4 || t > 12); await this.say('wang', '住手。拿別人的東西，還這麼大聲？'); await this.say('o_kai', '又來一個。怎樣，要打架喔？');
  if (yj.pos.distanceTo(kai.pos) > 14) this.place(yj, at.x - 6, at.z + 6); this.shot = null; this.cmd('yingjie', { go: () => kai.pos.clone().add(V(-2.6, 0, 2.2)), near: 0.7, run: true, face: () => kai.pos }); t = 0; await this.until((dt) => (t += dt) > 0.5 && yj.pos.distanceTo(kai.pos) < 5 || t > 10);
  await this.say('yingjie', '那本書，第三百二十七頁有摺角。是我摺的。'); await this.say('yingjie', '還給他。我只說一次。'); await this.say('o_kai', '你以為你誰——');
  this.shot = null; this.cmd('yingjie', null); const b = this.brain('yingjie'); kai.hp = Math.min(kai.hp, 55); Object.assign(b, { target: kai, anger: 1, mode: 'fight', cool: 99 }); this.goal('……！'); t = 0; await this.until((dt) => (t += dt) > 1 && !kai.alive || t > 14); Object.assign(b, { mode: 'idle', target: null, anger: 0, kf: null }); this.goal(''); this.cmd('yingjie', { face: () => p.pos }); await this.wait(1.6);
  if (pang) { await this.say('o_pang', '對、對不起！書還你們！'); this.cmd('o_pang', { go: V(17, 0, 30), run: true }); }
  this.cmd('tengfeng', { go: () => p.pos.clone().add(V(-1, 0, 0.6)), near: 0.7, face: () => p.pos }); await this.say('me', '……剛剛那是什麼？！'); await this.say('yingjie', '降龍十八掌。小時候跟爺爺練的。不要跟教官講。'); await this.say('wang', '我什麼都沒看到。不過下次，先用講的。'); await this.say('tengfeng', '…謝謝你們。真的。');
  await this.say('tengfeng', '{me}，這本借你。從第一頁開始看，我們三個就有同一本可以聊了。'); this.lend(); this.know('tengfeng', 'yingjie', 'wang');
}

// ================================================================ 終章 我們班
async function c6() {
  const g = this.game, p = this.me; await this.title(6); await this.say('weiying', '{me}，來這邊也有一陣子了，習慣嗎？'); const k = await this.choose('me', '……', ['習慣了，大家都很照顧我', '還在習慣，但是很有趣', '合作社的麵包很好吃']); await this.say('weiying', ['那就好。', '有趣，比習慣還重要。', '呵呵呵，那個我從年輕吃到現在。'][k]);
  await this.say('weiying', '我教書三十幾年，帶過很多班。每一班都有一個空位子，不是沒有人坐，是還沒等到人。'); await this.say('weiying', '你的那個位子，空了一年。進教室吧，大家在等你。'); this.shot = null;
  const ids = ['tengfeng', 'kaiyuan', 'pinheng', 'yuan', 'yingjie', 'ziqi', 'weihong', 'meixin', 'wang'], spots = [[-2.4, -3.1], [-1.5, -3.5], [-0.5, -3.75], [0.6, -3.8], [1.6, -3.6], [2.5, -3.2], [-3.2, -3.3], [-3.5, -3.95], [3.2, -3.6]], far = (c) => c.pos.distanceTo(p.pos) > 18;
  ids.forEach((id, i) => { const c = this.who(id); if (!c.alive) c.revive(1); if (far(c)) this.place(c, spots[i][0], spots[i][1], Y); this.cmd(id, { go: V(spots[i][0], Y, spots[i][1]), near: 0.45, run: true, face: () => p.pos }); }); this.cmd('weiying', { go: V(0.2, Y + 0.12, -4.75), near: 0.5, run: true, face: () => p.pos });
  let t = 0; this.goal('進教室', () => V(0, Y, -1.6)); await this.until((dt) => { t += dt; return p.pos.y > Y - 1 && Math.hypot(p.pos.x, p.pos.z + 2.2) < 1.9 && (t > 25 || ids.every((id) => this.who(id).pos.z < -2.2)); }); this.goal('');
  g.setBoard?.(`歡迎 ${p.name}`); await this.say('kaiyuan', '來了來了！三、二、一——'); ids.forEach((id) => this.bubble(id, '歡迎！')); this.shot = null; await this.wait(1.6);
  for (const [w, l] of [['meixin', '座位表一直有一格是空白的，今天我們把你的名字寫上去了。'], ['weihong', '字是我寫的。這次我練過了。'], ['ziqi', '下次換我贏。'], ['pinheng', '下次換雙打。'], ['yuan', '下次麵包換我買。…大概。'], ['wang', '有事，一起扛。'], ['yingjie', '想學的話，從蹲馬步開始。'], ['tengfeng', '我就說吧，這班很有特色。']]) await this.say(w, l);
  const e = await this.choose('me', '（黑板上是我的名字。）', ['謝謝大家', '以後請多指教', '明天我不會遲到了']); await this.say('tengfeng', ['謝什麼，同班的。', '早就在指教了。', '你這句話，我每天都跟教官說。'][e]); this.shot = null; g.fx.burst(V(0, Y + 2.4, -3), 0xffc23a, 40, 3, 0.05, 1.4); ids.forEach((id) => this.who(id).dance?.()); await this.wait(2.6);
  this.dlg.card('霧峰農工模擬器', '我們班', `電子三甲，{me}。\n\n—— 故事完，校園生活繼續 ——`); await this.wait(5.5); this.dlg.uncard(); this.flags.done = true;
}
export const SCRIPTS = [c0, c1, c2, c3, c4, c5, c6];
