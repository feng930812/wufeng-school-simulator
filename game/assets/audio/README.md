# 放自己的音樂、音效、配音

把檔案放進對應資料夾，重新開 `start.bat`（或 `python serve.py`）就會生效，不用改程式。
支援 mp3、ogg、wav、m4a。沒放檔案的項目會用遊戲內建的合成音。

## 背景音樂 `bgm/`

| 檔名 | 什麼時候播 |
|---|---|
| `menu.mp3` | 標題畫面 |
| `campus.mp3` | 平常、逛校園 |
| `class.mp3` | 上課中（在向陽樓裡） |
| `evening.mp3` | 最後一節下課（沒放就用 campus） |
| `chase.mp3` | 教官追你 |
| `match.mp3` | 打羽球 |

會自動循環。請用自己做的或有授權的音樂，因為這個遊戲是公開的。

## 音效 `sfx/`

檔名用下面的英文名稱。想要多種變化就加編號，會隨機播：`punch_1.mp3`、`punch_2.mp3`。

| 檔名 | 用途 | 檔名 | 用途 |
|---|---|---|---|
| `punch` | 出拳打中 | `cash` | 拿到錢 |
| `heavy` | 重擊 | `pay` | 付錢 |
| `block` | 擋下攻擊 | `deny` | 錢不夠 |
| `whoosh` | 揮空、丟東西 | `can` | 喝飲料 |
| `thud` | 撞到東西 | `eat` | 吃東西 |
| `crack` | 東西砸爛 | `swap` | 切換道具 |
| `glass` | 玻璃破 | `shutter` | 拍照 |
| `ko` | 打趴人 | `done` | 任務完成、得分 |
| `whistle` | 教官吹哨 | `jump` / `land` | 跳 / 落地 |
| `bell` | 上下課鐘 | `step` | 腳步聲 |
| `shuttle` | 打到羽球 | `horn` | 喇叭 |
| `skid` | 急煞 | `uiMove` / `uiOk` / `uiBack` | 選單 |
| `gather` | 降龍十八掌運氣 | `roar` / `boom` | 龍吼 / 掌擊中 |

## 配音 `voice/<角色>/`

`<角色>` 是人物代號；放在 `voice/all/` 就是所有人共用。

| 代號 | 名字 | 代號 | 名字 | 代號 | 名字 |
|---|---|---|---|---|---|
| `hero` | 主角 | `ziqi` | 劉子綦 | `teacher` | 合作社阿姨 |
| `tengfeng` | 游騰楓 | `weihong` | 陳威宏 | `o_kai` | 阿凱 |
| `kaiyuan` | 葉凱源 | `meixin` | 林美心 | `o_pang` | 小胖 |
| `pinheng` | 賴品橫 | `wang` | 王學長 | `o_ming` | 志明 |
| `yuan` | 陳昱安 | `weiying` | 黃微影 | `o_hong` | 建宏 |
| `yingjie` | 廖英傑 | `wuxiong` | 徐武熊 | `o_jun` | 怡君 |
| `jiaoguan` | 王教官 | | | `o_ying` | 佳穎 |

**方法一：替現有台詞配音。** 檔名就是那句台詞，標點可以省略：

```
voice/jiaoguan/那邊那個給我站住.mp3
voice/all/真的假的啦.mp3
```

列出還沒配音的台詞（前面是代號，劇情也包含在內）：`python tools/audio_manifest.py --lines`
台詞裡的主角名字會自動略過，錄音時跳過就好。

**方法二：加新台詞。** 檔名是「情況_台詞」，字幕會自動出現：

```
voice/kaiyuan/hurt_好痛喔你幹嘛.mp3
```

情況有：`idle` 閒聊自言自語、`talk` 聊天、`angry` 生氣、`hurt` 被打、`down` 被打趴、`win` 打贏。
主角自己目前只有 `hurt` 會出聲，例如 `voice/hero/hurt_啊.mp3`。

錄完建議把前後空白剪掉，每句 1 到 3 秒。
