"""Input-photo vs generated-model similarity.

python -m bench.similarity JOB_DIR [JOB_DIR ...] [--which final|raw] [--json out.json]

The front view of the model (flat albedo, orthographic, rest pose) is rendered with
Blender and compared to the background-removed input, both cropped to their alpha bbox
and resized to the same canvas:

  sil_iou     silhouette IoU                          (body proportions / pose)
  dino_full   DINOv2-base CLS cosine, whole figure     (overall look)
  dino_head   DINOv2 cosine on the head crop           (face/hair; person only)
  dE_mean     mean CIE76 colour difference on the     (uniform colours; < 10 is
              overlapping pixels                        hard to notice side by side)
  head_psnr   PSNR of the head crop                    (fine facial detail)

None of these is a face-recognition score: identity metrics (ArcFace etc.) need face
models with non-commercial licences, so they are deliberately left out.
"""
from __future__ import annotations

import argparse
import json
import subprocess
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
import sys
sys.path.insert(0, str(ROOT))
from forge import paths  # noqa: E402  (HF cache location)

CANVAS = 448


def render_front(glb: Path, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run([str(paths.BLENDER), "-b", "--factory-startup", "--python", str(ROOT / "blender" / "render_views.py"),
                    "--", "--in", str(glb.resolve()), "--out-dir", str(out_dir.resolve()), "--size", "1024", "--azims", "0",
                    "--prefix", "front"], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return out_dir / "front_000.png"


def crop_norm(img: Image.Image) -> Image.Image:
    """Crop to alpha bbox and fit (keeping aspect) into a CANVAS x CANVAS transparent square."""
    img = img.convert("RGBA")
    a = np.asarray(img)[..., 3]
    ys, xs = np.nonzero(a > 127)
    img = img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    w, h = img.size
    s = (CANVAS - 8) / max(w, h)
    img = img.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)
    c = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    # bottom-centre align (feet on the same line)
    c.paste(img, ((CANVAS - img.width) // 2, CANVAS - 4 - img.height))
    return c


@lru_cache(maxsize=1)
def dino():
    import torch
    from transformers import AutoImageProcessor, AutoModel

    proc = AutoImageProcessor.from_pretrained("facebook/dinov2-base")
    model = AutoModel.from_pretrained("facebook/dinov2-base").to("cuda").eval().half()
    return proc, model, torch


def embed(img: Image.Image):
    proc, model, torch = dino()
    rgb = Image.new("RGB", img.size, (255, 255, 255))
    rgb.paste(img, mask=img.getchannel("A"))
    with torch.no_grad():
        x = proc(images=rgb, return_tensors="pt")["pixel_values"].to("cuda").half()
        f = model(pixel_values=x).last_hidden_state[:, 0].float()
    return torch.nn.functional.normalize(f, dim=-1)[0]


def cos(a, b):
    return float((embed(a) @ embed(b)).item())


def head_box(alpha: np.ndarray, frac=0.14):
    """Head = top `frac` of the figure height, horizontally the alpha extent of that band."""
    ys, xs = np.nonzero(alpha > 127)
    top, bot = ys.min(), ys.max()
    hb = top + int((bot - top) * frac)
    band = alpha[top:hb] > 127
    cols = np.nonzero(band.any(0))[0]
    return int(cols.min()), int(top), int(cols.max()) + 1, int(hb)


def compare(input_png: Path, render_png: Path, person: bool) -> dict:
    from skimage.color import rgb2lab

    A = crop_norm(Image.open(input_png))
    B = crop_norm(Image.open(render_png))
    a = np.asarray(A).astype(np.float32)
    b = np.asarray(B).astype(np.float32)
    ma, mb = a[..., 3] > 127, b[..., 3] > 127
    iou = float((ma & mb).sum() / max((ma | mb).sum(), 1))
    both = ma & mb
    lab_a = rgb2lab(a[..., :3] / 255)
    lab_b = rgb2lab(b[..., :3] / 255)
    dE = float(np.linalg.norm(lab_a - lab_b, axis=-1)[both].mean())
    out = {"sil_iou": round(iou, 3), "dino_full": round(cos(A, B), 3), "dE_mean": round(dE, 1)}
    if person:
        box = head_box(a[..., 3])
        ha, hb = A.crop(box), B.crop(box)
        out["dino_head"] = round(cos(ha.resize((224, 224)), hb.resize((224, 224))), 3)
        xa = np.asarray(ha).astype(np.float32)
        xb = np.asarray(hb).astype(np.float32)
        m = (xa[..., 3] > 127) & (xb[..., 3] > 127)
        mse = float(((xa[..., :3] - xb[..., :3]) ** 2)[m].mean()) if m.any() else float("nan")
        out["head_psnr"] = round(10 * np.log10(255 ** 2 / mse), 2) if mse > 0 else None
    return out


def evaluate(job: Path, which="final") -> dict:
    job = job.resolve()
    summ = {}
    for name in ("summary.json", "result.json"):
        if (job / name).exists():
            summ = json.loads((job / name).read_text(encoding="utf-8"))
            break
    person = (summ.get("params") or {}).get("kind") == "person" or (job / "out" / "model_process.json").exists() and \
        "rig" in json.loads((job / "out" / "model_process.json").read_text(encoding="utf-8"))
    glb = job / ("out/model.glb" if which == "final" else "raw.glb")
    png = render_front(glb, job / "sim" / which)
    m = compare(job / "input_rgba.png", png, person)
    # side-by-side for eyeballing
    s = Image.new("RGBA", (CANVAS * 2, CANVAS), (255, 255, 255, 255))
    s.alpha_composite(crop_norm(Image.open(job / "input_rgba.png")), (0, 0))
    s.alpha_composite(crop_norm(Image.open(png)), (CANVAS, 0))
    s.convert("RGB").save(job / "sim" / f"{which}_compare.png")
    return m


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("jobs", nargs="+")
    ap.add_argument("--which", default="final", choices=["final", "raw"])
    ap.add_argument("--json")
    a = ap.parse_args()
    res = {}
    for j in a.jobs:
        res[Path(j).name] = evaluate(Path(j), a.which)
        print(Path(j).name, res[Path(j).name], flush=True)
    if a.json:
        Path(a.json).write_text(json.dumps(res, indent=2), encoding="utf-8")
