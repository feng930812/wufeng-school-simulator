"""Fetch model weights into asset-forge/weights (free downloads only).

python scripts/download_weights.py [triposr] [hunyuan-mini] [hunyuan-paint] [hunyuan-full] [sf3d]
SF3D is gated: accept the licence on its Hugging Face page, then `huggingface-cli login`
(or set HF_TOKEN). Everything else downloads anonymously.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from forge import paths  # noqa: E402,F401  (sets HF_HOME)
from huggingface_hub import snapshot_download  # noqa: E402

SKIP = ["*.ckpt", "assets/*", "*.gif"]
SETS = {
    "triposr": [("stabilityai/TripoSR", None, None), ("facebook/dino-vitb16", ["config.json", "preprocessor_config.json"], None)],
    "hunyuan-mini": [("tencent/Hunyuan3D-2mini",
                      ["hunyuan3d-dit-v2-mini-turbo/*", "hunyuan3d-vae-v2-mini-turbo/*", "hunyuan3d-vae-v2-mini/*",
                       "hunyuan3d-dit-v2-mini/*"], SKIP)],
    "hunyuan-paint": [("tencent/Hunyuan3D-2", ["hunyuan3d-delight-v2-0/*", "hunyuan3d-paint-v2-0-turbo/*"],
                       SKIP + ["hunyuan3d-paint-v2-0-turbo/unet/*.bin"])],
    "hunyuan-full": [("tencent/Hunyuan3D-2", ["hunyuan3d-dit-v2-0-turbo/*", "hunyuan3d-vae-v2-0-turbo/*", "hunyuan3d-vae-v2-0/*"], SKIP)],
    "sf3d": [("stabilityai/stable-fast-3d", None, None)],
}

def rembg_birefnet():
    """rembg pulls BiRefNet from GitHub releases (~0.5 MB/s here). The identical file
    (md5 7a35a0141cbbc80de11d9c9a28f52697) is on Hugging Face, which is ~80x faster."""
    import hashlib
    import shutil
    from huggingface_hub import hf_hub_download

    dst = paths.WEIGHTS / "rembg" / "models" / "birefnet-general" / "birefnet-general.onnx"
    if dst.exists():
        return
    src = hf_hub_download("onnx-community/BiRefNet-ONNX", "onnx/model.onnx")
    h = hashlib.md5()
    with open(src, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 22), b""):
            h.update(chunk)
    assert h.hexdigest() == "7a35a0141cbbc80de11d9c9a28f52697", "BiRefNet hash mismatch"
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(src, dst)
    print("   ->", dst)


if __name__ == "__main__":
    names = sys.argv[1:] or ["rembg", "triposr", "hunyuan-mini", "hunyuan-paint"]
    if "rembg" in names:
        print("== rembg: BiRefNet-general", flush=True)
        rembg_birefnet()
        names = [n for n in names if n != "rembg"]
    for name in names:
        for repo, allow, ignore in SETS[name]:
            print(f"== {name}: {repo}", flush=True)
            p = snapshot_download(repo, allow_patterns=allow, ignore_patterns=ignore, max_workers=8)
            print("   ->", p, flush=True)
