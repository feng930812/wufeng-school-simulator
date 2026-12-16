// The class: who sits where and what each person does in breaks and in class. Roles come from the user's character notes.
// seat: index in room.seats (row * 6 + column, row 0 at the blackboard); good: puts knocked-over furniture back for others
// brk / cls: what they do in a break / in class, as weights. Lines are also what a voice recording is matched against (assets/audio/voice).
export const CAST = {
  tengfeng: { seat: 21, good: true, temper: 0.3, brk: { read: 1 }, cls: { read: 1 },
    idle: ['等一下，這章快看完了', '碎星誌更新了', '（翻頁）', '這段伏筆埋好久'], talk: ['你也看碎星誌嗎？', '我在看小說，等等再說', '這本真的好看，借你看', '不要跟我爆雷'], cls_: ['（偷看小說）', '（翻頁）', '老師應該沒看到吧'] },
  kaiyuan: { seat: 15, good: true, temper: 0.35, brk: { chat: 1 }, cls: { listen: 1, write: 2 },
    idle: ['欸欸你們在聊什麼', '下課時間怎麼這麼短', '等等去合作社嗎？'], talk: ['欸我跟你說一件超好笑的事', '你昨天有看直播嗎', '走啦去合作社買麵包', '你們剛剛在講誰？'], cls_: ['上課了不要吵', '老師這題我會', '欸借我看一下筆記'] },
  pinheng: { seat: 2, good: true, temper: 0.25, hp: 130, skill: 2, brk: { court: 5, write: 2, chat: 2 }, cls: { write: 3, listen: 1 },
    idle: ['這題有更快的解法', '等一下要去打球', '重心要放低，拍子先舉起來'], talk: ['要不要去活動中心打一場？', '哪題不會？拿來我看看', '打球跟念書一樣，都要練', '你反手要再轉一點'], cls_: ['老師，答案應該是三分之二', '這個考古題有出過', '（振筆疾書）'] },
  yuan: { seat: 29, good: false, temper: 0.5, brk: { chat: 1 }, cls: { sleep: 1, phone: 1 },
    idle: ['好睏…', '昨天打太晚了', '口罩忘記換了'], talk: ['上課好累喔', '欸你有沒有看到剛剛那個', '下一節叫我一下', '借我充電線'], cls_: ['Zzz…', '（偷滑手機）', '老師來了叫我'] },
  yingjie: { seat: 23, good: false, temper: 0, hp: 420, kungfu: true, brk: { read: 2, chat: 1, phone: 1 }, cls: { read: 1, phone: 1 },
    idle: ['（深呼吸）', '氣沉丹田…', '碎星誌這招寫得不對'], talk: ['最好不要惹我', '我？我只是普通高中生', '練武不是拿來打架的', '你有沒有聽過降龍十八掌？'], cls_: ['（看碎星誌）', '（滑手機）', '這一掌應該這樣出…'] },
  ziqi: { seat: 28, good: false, temper: 0.4, brk: { game: 1 }, cls: { write: 2, sleep: 2, listen: 1 },
    idle: ['差一個 Perfect…', '這首好難', '再一次！'], talk: ['要不要 PK 音樂遊戲？', '我剛剛 Full Combo 了', '手速要夠快', '這首譜面很坑'], cls_: ['Zzz…', '（手指敲桌子）', '好想玩…'] },
  weihong: { seat: 9, good: true, temper: 0.3, brk: { meixin: 3, phone: 2 }, cls: { write: 2, listen: 2 },
    idle: ['（滑手機）', '她有沒有看我限動…', '等一下要不要約她去合作社'], talk: ['你覺得我有機會嗎？', '噓，不要講那麼大聲', '美心她剛剛有看我欸', '我只是問她功課啦'], cls_: ['（認真抄筆記）', '老師可以再講一次嗎', '這裡要畫重點'] },
  meixin: { seat: 8, good: true, temper: 0.1, brk: { write: 2, chat: 2, hall: 1 }, cls: { write: 2, listen: 2 },
    idle: ['今天天氣好好', '等等要交作業喔', '誰有多的筆？'], talk: ['嗨，你還習慣這裡嗎？', '教室後面的植物我有在澆水', '你作業寫了沒？', '下課要不要一起去合作社？'], cls_: ['（專心聽課）', '可以借我橡皮擦嗎？', '這題我不太會'] },
  wang: { seat: 3, good: true, temper: 0.2, hp: 190, power: 1.35, hero: true, brk: { patrol: 3, chat: 2, write: 1 }, cls: { listen: 2, write: 2 },
    idle: ['有事可以找我', '走廊不要奔跑', '桌子排整齊一點'], talk: ['有人欺負你就跟我說', '路見不平，當然要管', '大家都是同學，不要打架', '東西壞了要去總務處報修'], cls_: ['上課安靜', '老師好', '（坐得很直）'] },
};
export const PLAYER_SEAT = 22;
export const TEACH = {                                // lines of the two teachers while lecturing
  weiying: ['這裡會考喔', '看黑板', '後面的不要講話', '翻到第五十二頁', '這題誰會？', '想當年我剛來教書的時候…', '下課前要交作業喔'],
  wuxiong: ['sin 除以 cos 就是 tan，背起來', '這題跟羽球的拋物線一樣', '手速要快，腦袋也要快', '誰上來解這一題？', '算錯沒關係，要知道錯在哪', '考試就考這個'],
};
export const NICK = { hero: '主角' };
