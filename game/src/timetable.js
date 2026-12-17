// The class timetable (電子三甲), Monday to Friday, eight periods. All teachers' names are made up.
export const TIMES = [480, 550, 610, 665, 780, 840, 900, 955], PERIOD = 50;      // start of each period, minutes since midnight
export const DAYS = ['一', '二', '三', '四', '五'];
// subject: [name on the board, teacher, topics (a different one each time)]
export const SUBJECTS = {
  math: ['數學', 'wuxiong', ['三角函數', '拋物線', '排列組合', '指數與對數']],
  pe: ['體育', 't_pe', ['自由運動']],
  lit: ['國文', 't_lit', ['出師表', '赤壁賦', '師說', '桃花源記']],
  mcu: ['微處理機', 't_mcu', ['8051 架構', '暫存器', '中斷', '計時器']],
  elt: ['英語聽講', 't_eng', ['點餐對話', '問路']], eng: ['英文', 't_eng', ['Unit 5', 'Unit 6', '假設語氣']], eng2: ['英文課輔', 't_eng', ['統測單字', '克漏字']],
  elec: ['電子學', 'weiying', ['BJT 放大器', 'MOSFET', '運算放大器', '二極體整流']], elec2: ['專業課輔（一）', 'weiying', ['電子學總複習', '基本電學總複習']], mcu2: ['專業課輔（二）', 't_mcu', ['微處理機總複習', '數位邏輯總複習']],
  mlab: ['微電腦應用實習', 't_lab', ['跑馬燈', '七段顯示器', '步進馬達']], elab: ['電子學實習', 't_elec', ['示波器量測', '整流濾波電路', '放大器接線']],
  bio: ['生物', 't_bio', ['細胞', '遺傳']], read: ['專題閱讀與研究', 't_lit', ['專題報告', '找資料']], meet: ['班會', 'weiying', ['班級幹部報告', '畢業旅行討論']],
  assem: ['週會', 'weiying', ['升學講座', '交通安全宣導']], club: ['社團活動', 'weiying', ['自由參加']],
  sensor: ['感測器實習', 'weiying', ['光敏電阻', '溫度感測', '超音波測距']], chip: ['單晶片微處理', 't_chip', ['按鍵掃描', 'LCD 顯示', '藍牙模組']],
};
const _ = null;
export const WEEK = [
  ['math', 'math', 'pe', 'lit', 'mcu', 'mcu', 'elt', 'eng2'],
  ['elec', 'mlab', 'mlab', 'mlab', 'bio', 'pe', 'lit', 'mcu2'],
  ['elec', 'elec', 'lit', 'read', 'meet', 'assem', 'club', _],
  ['mcu', 'elab', 'elab', 'elab', 'sensor', 'sensor', 'sensor', 'elec2'],
  ['eng', 'eng', 'math', 'math', 'chip', 'chip', 'chip', _],
];
export const EXAMS = { '1-0': '電子學小考', '2-2': '國文小考', '4-3': '數學週考' };      // weekday-period
// the teachers who are not always around; their models load on the days they teach
export const FACULTY = {
  t_lit: { title: '江老師', name: '江慈星', open: '同學好，課本翻開', lines: ['這段要背，會考', '古人寫這句的時候很難過', '有沒有人要念一下課文？', '注釋的部分自己要看'] },
  t_eng: { title: '蔡老師', name: '蔡鈴佩', open: 'Good morning, class!', lines: ['Repeat after me', '這個單字統測考過三次', 'Any questions?', '不要在課本上畫畫'] },
  t_lab: { title: '洪老師', name: '洪睿智', open: '實習課，工具先點一下', lines: ['烙鐵用完要關', '先看電路圖再接線', '燒掉的零件要登記', '程式沒動？先看有沒有接地'] },
  t_pe: { title: '紀老師', name: '紀停飛', open: '體育課！先去跑兩圈', lines: ['跑起來！', '熱身要做', '喝水，休息一下', '不要在旁邊聊天'] },
  t_mcu: { title: '陳老師', name: '陳如意', open: '來，今天看暫存器', lines: ['P1 是輸入還是輸出？', '中斷來的時候要先存什麼？', '這個指令幾個週期？', '組合語言沒有那麼可怕'] },
  t_bio: { title: '陳老師', name: '陳乘章', open: '生物課很輕鬆，但是要聽', lines: ['你們每天都在做細胞分裂', '粒線體是細胞的發電廠', '這個不會考，但是很有趣', '後面的同學還活著嗎？'] },
  t_chip: { title: '洪老師', name: '洪金天', open: '板子拿出來，開機', lines: ['按鍵要做防彈跳', '燒錄之前先存檔', '腳位不要接錯', '藍牙配對密碼是 1234'] },
  t_elec: { title: '王老師', name: '王亦純', open: '麵包板一人一塊，不要搶', lines: ['示波器探棒夾好', '電解電容有分正負', '冒煙就先關電源', '波形有出來的舉手'] },
};
export const lessonAt = (day, i) => { const k = WEEK[(day - 1) % 5][i]; if (!k) return null; const [name, by, topics] = SUBJECTS[k], t = topics[(Math.floor((day - 1) / 5) + i) % topics.length]; return { key: k, name, by, topic: t, pe: k === 'pe', exam: EXAMS[`${(day - 1) % 5}-${i}`] || null }; };
export const lessonsOn = (day) => WEEK[(day - 1) % 5].filter(Boolean).length;
export const teachersOn = (day) => [...new Set(WEEK[(day - 1) % 5].filter(Boolean).map((k) => SUBJECTS[k][1]))];
