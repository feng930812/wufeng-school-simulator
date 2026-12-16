"""Background removal + recentering shared by every backend."""
from __future__ import annotations

import os
from functools import lru_cache

import numpy as np
from PIL import Image, ImageOps

from . import paths  # noqa: F401  (sets U2NET_HOME)

# rembg model per asset kind. birefnet-* are MIT-licensed and much cleaner on hair/edges
# than u2net; u2net is the fast fallback.
REMBG_MODELS = {
    # birefnet-portrait is trained on head-and-shoulders matting; full-body shots of
    # students are segmented better by the general model
    "person": "birefnet-general",
    "portrait": "birefnet-portrait",
    "prop": "birefnet-general",
    "fast": "u2net",
}


def _preload_cuda_dlls() -> None:
    # onnxruntime-gpu needs cuDNN/cuBLAS DLLs; torch already ships matching ones.
    try:
        import torch  # noqa: F401
        import onnxruntime as ort

        if hasattr(ort, "preload_dlls"):
            ort.preload_dlls(cuda=True, cudnn=True, msvc=False)
    except Exception:
        pass


@lru_cache(maxsize=4)
def _session(model_name: str):
    import rembg

    _preload_cuda_dlls()
    return rembg.new_session(model_name)


def has_useful_alpha(img: Image.Image) -> bool:
    if img.mode != "RGBA":
        return False
    a = np.asarray(img.getchannel("A"))
    return (a < 250).mean() > 0.01


def remove_background(img: Image.Image, kind: str = "prop", force: bool = False) -> Image.Image:
    img = ImageOps.exif_transpose(img)
    if not force and has_useful_alpha(img):
        return img.convert("RGBA")
    import rembg  # slow import (numba/pymatting); only when we actually matte


    # downscale huge phone photos first: the matting nets run at 1024 anyway
    if max(img.size) > 2048:
        img = img.copy()
        img.thumbnail((2048, 2048), Image.LANCZOS)
    name = REMBG_MODELS.get(kind, REMBG_MODELS["prop"])
    try:
        sess = _session(name)
    except Exception:
        sess = _session(REMBG_MODELS["fast"])
    return rembg.remove(img.convert("RGB"), session=sess, post_process_mask=True)


def recenter(img: Image.Image, fg_ratio: float = 0.85, size: int = 1024) -> Image.Image:
    """Crop to the alpha bbox and pad to a square with the object filling fg_ratio."""
    img = img.convert("RGBA")
    a = np.asarray(img.getchannel("A"))
    ys, xs = np.nonzero(a > 16)
    if len(xs) == 0:
        raise ValueError("background removal left nothing; try force-keeping the original alpha")
    crop = img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    w, h = crop.size
    side = int(max(w, h) / fg_ratio)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(crop, ((side - w) // 2, (side - h) // 2))
    return canvas.resize((size, size), Image.LANCZOS)


def composite(img: Image.Image, bg: float = 0.5) -> Image.Image:
    arr = np.asarray(img.convert("RGBA")).astype(np.float32) / 255.0
    rgb = arr[..., :3] * arr[..., 3:4] + (1 - arr[..., 3:4]) * bg
    return Image.fromarray((rgb * 255).clip(0, 255).astype(np.uint8))


def prepare(path: str | os.PathLike, kind: str = "prop", fg_ratio: float = 0.85) -> Image.Image:
    img = Image.open(path)
    return recenter(remove_background(img, kind), fg_ratio)
