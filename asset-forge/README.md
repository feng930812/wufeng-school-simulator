# asset-forge：照片 → 遊戲用 3D 模型（全本機）

給「霧峰高中生活模擬」網頁遊戲用的素材產線。上傳人物、桌椅或校園道具的照片，自動完成以下流程，產出可直接給 Three.js 使用的模型：

**去背 → AI 生成 3D → Blender 清理 / 減面 / 烘貼圖 →（人物）自動綁骨架 + 動畫 → GLB / FBX / OBJ**

全程在本機執行，不呼叫任何付費 API。

- 實測數據與授權整理：[`REPORT.md`](REPORT.md)

## 啟動

```powershell
cd asset-forge
C:\Users\User\miniconda3\envs\forge3d\python.exe -m server.app
# 開瀏覽器 http://127.0.0.1:7860        （產生素材）
#          http://127.0.0.1:7860/game.html?job=<id>   （在小場景裡用 WASD 走走看）
```

伺服器只綁定 `127.0.0.1`，同一時間只跑一個 GPU 工作，其餘依序排隊。

## 拍照建議（人物）

- 全身入鏡，正面，站直
- **手臂離開身體呈 A 字**：手貼著身體時，骨架會把手和身體黏在一起
- 背景單純、光線均勻，不要逆光
- 穿著想放進遊戲的衣服（制服）

## 品質預設

| 類型 | 低 | 中 | 高 |
|---|---|---|---|
| 人物（三角面 / 貼圖） | 5k / 1024 | 12k / 2048 | 30k / 2048 |
| 道具 | 1.5k / 512 | 5k / 1024 | 15k / 2048 |

面數和貼圖解析度都能在「進階設定」裡改成任意值。

## 指令列使用

```powershell
# 一次跑完整條流程
python -m forge.pipeline hunyuan photo.png --kind person --quality medium --opts "{\"variant\":\"mini-turbo\"}"
# 只重跑 Blender 後處理（換面數、貼圖解析度、重綁骨架）
python -c "from pathlib import Path; from forge.pipeline import run_blender; run_blender(Path('jobs/<id>'),'person','high',rig=True)"
# 計算相似度（輸入照片 vs 模型正面渲染）
python -m bench.similarity jobs/<id> jobs/<id2>
# 預覽圖（輸入 / 原始 / 成品 / 走路）
python scripts/preview_job.py jobs/<id>
```

## 從零安裝（在新電腦上重建環境）

1. `conda create -n forge3d python=3.11`
2. PyTorch（Blackwell / RTX 50 系列必須用 cu128 以上）：
   `pip install torch==2.9.1 torchvision --index-url https://download.pytorch.org/whl/cu128`
3. CUDA 編譯器與標頭檔：
   `conda install -n forge3d -c nvidia/label/cuda-12.8.1 cuda-toolkit cuda-cccl cuda-cudart-dev cuda-libraries-dev`
4. `pip install -r requirements.txt`
5. 修補 torch 標頭檔（見下方「相容性修正」第 2 點），然後執行 `scripts\build_extensions.bat`
6. `python scripts/download_weights.py`（BiRefNet、TripoSR、Hunyuan3D-2mini、Hunyuan Paint）
7. Blender 4.5 LTS 免安裝版解壓縮到 `tools/blender/`

### Stable Fast 3D（選用）

權重需要先到 Hugging Face 同意授權才能下載：

1. 到 https://huggingface.co/stabilityai/stable-fast-3d 按同意
2. 執行 `huggingface-cli login`
3. 執行 `python scripts/download_weights.py sf3d`

完成後，網頁介面會自動解鎖這個模型。

## 相容性修正（RTX 50 / Windows）

| 問題 | 處理 |
|---|---|
| `torchmcubes` 沒有 sm_120 / Windows 版本 | `forge/shims/torchmcubes.py` 改用 PyMCubes（CPU，256³ 約 1 秒） |
| torch 2.9 + nvcc 在 Windows 編譯時出現 `C2872 'std' ambiguous` | `torch/include/torch/csrc/dynamo/compiled_autograd.h` 第 1110 行的條件改成 `#if defined(_WIN32)`（原檔備份為 `.orig`） |
| conda 的 CUDA 少了 `nv/target` 標頭檔 | 安裝 `cuda-cccl`，並把 `Library\include\targets\x64` 加進 `INCLUDE` |
| 新版 diffusers 拒絕載入 Hunyuan 的自訂 pipeline | `multiview_utils.py` 加上 `trust_remote_code=True`（載入的是 repo 內附的 `hunyuanpaint/pipeline.py`） |
| Windows 不能建立 symlink（WinError 1314） | `forge/paths.py` 讓 huggingface_hub 改用複製檔案 |
| onnxruntime-gpu 1.32 是 CUDA 13 版 | 固定使用 `onnxruntime-gpu==1.22.0`（CUDA 12） |
| rembg 從 GitHub 下載 BiRefNet 很慢（0.5 MB/s） | 改從 HF `onnx-community/BiRefNet-ONNX` 下載同一個檔案（MD5 相同） |
| Hunyuan Paint 載入時 VRAM 峰值 10.7 GB | 先在 CPU 上建好 pipeline，再開 `enable_model_cpu_offload`，峰值降到約 7 GB |
| TripoSR 內建的貼圖烘焙在新版 torch 上壞掉 | 停用，改由 Blender 從頂點色烘焙；並做 sRGB 校正，否則顏色會偏淡 |

## 目錄

```
forge/        生成端：preprocess（去背）、backends（三個模型）、worker（獨立行程）、pipeline、vram
blender/      process_mesh.py（清理 / 減面 / 烘焙 / 匯出）、autorig.py（骨架 + 動畫）、render_views.py
server/       FastAPI + 單一 GPU 工作佇列
web/          index.html / app.js（產線介面）、game.html（Three.js 角色測試）、vendor/three
bench/        similarity.py（相似度指標）
scripts/      download_weights.py、build_extensions.bat、preview_job.py
jobs/         每個工作一個資料夾：輸入、raw.glb、out/（成品）、result.json
```

## 隱私

`jobs/` 和 `ref/` 裡有你本人的照片，制服上也看得到學號，這兩個資料夾都已列在 `.gitignore`，不會進版控。生成的貼圖同樣會帶到學號字樣。

## 人物角色：MPFB 2 路線（推薦用於主角／NPC）

AI 單張照片生成的人物（TripoSR／Hunyuan）臉部解析度不足，骨架靠幾何猜測，動作也只能用程序化生成。
因此人物改用 **MPFB 2**（MakeHuman for Blender，GPL-3.0；系統素材 CC0）建立參數化人體：

| 項目 | 做法 |
|---|---|
| 身形 | macro 參數：性別、年齡 0.32（約 17 歲）、亞洲 1.0、體重、身高，最後依「body」頂點組精確縮放到指定身高 |
| 骨架 | MPFB `game_engine` rig（UE mannequin 骨名，53 骨，含手指），權重由 MPFB 提供，衣服與頭髮自動插值權重 |
| 動作 | Quaternius **Universal Animation Library**（CC0）的真人動捕：Idle/Walk/Run(Jog)/Sprint/坐下/坐著/說話/互動/撿東西/跳…；只對齊四肢的 rest 方向（手掌另外對齊扭轉角），脊椎保留原本的挺直姿勢，再用世界空間旋轉差量 retarget；手指不套動捕（來源的鬆拳在 MPFB 粗手指上像爪子），維持 MPFB 自然張開的手型 |
| 臉 | `retexture.project_face`：正面照用 3 個 landmark（雙眼、嘴）做仿射投影到皮膚貼圖，橢圓＋朝向遮罩羽化，並依臉頰取樣把全身膚色調到照片膚色 |
| 制服 | `retexture.recolor_uniform`：依 UV island 的高度分上衣/褲子，以 3D 位置規則重新烘焙配色（領圈、綠邊、大腿白色補丁），保留原素材 AO 與法線 |
| 臉型 | `targets`：MakeHuman 細部 target（如 `head-round`、`lr-cheek-volume-incr`、`lr-eye-scale-decr`），在綁骨前載入 |
| 髮型 | MPFB 短髮＋`fringe_drop` 把前額瀏海往下拉長（只動髮際線附近，頭頂不動）；頭髮貼圖在像素層級染色（glTF 只認圖） |
| 衣服照片投影 | `body_photo`：依全身照的關節點（肩/肘/腕/髖/膝/踝/頭頂）把模型四肢擺成照片姿勢，最小平方對位後把照片烘焙進上衣、褲子、鞋子（正面）；上衣/褲子各自夾在照片的下襬上下範圍，背面與側面沿用程序化配色並羽化銜接。投影前輕微模糊去針織摩爾紋，並移除素材原本的牛仔布法線貼圖；`shirt_hem_z` 依照片把上衣延長到實際下襬高度 |
| 領口 | `open_neckline`：在上衣貼圖 alpha 烘焙出 V 領開口（像素級切口，材質 alpha clip），並把開口附近的身體從 MPFB 的 Delete 遮罩移除，露出脖子與鎖骨 |
| 制服細節 | 立體翻領（複製領圈範圍的衣服面、外推並加厚，保留權重）、前襟縫線＋3 顆扣子、左胸口袋 |
| 眼鏡 | 程序化金屬圓框，剛性綁在 head 骨 |
| 輸出 | GLB：貼圖 WebP（支援 alpha），頭髮與上衣用 alpha clip，貼圖縮到 1024（臉 2048），約 2.2 MB、2.8 萬三角面、13 個動作 |

```bash
blender -b --python blender/mpfb_character.py -- --params <角色.json> --out-dir <輸出資料夾> [--save-blend]
# 遊戲測試：http://127.0.0.1:7860/game.html?char=<輸出資料夾名>
```
角色設定檔與輸出含個人照片，預設放在 repo 外的 `../ref/characters/`（gitignored），伺服器只在 127.0.0.1 提供。
