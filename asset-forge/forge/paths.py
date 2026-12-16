from pathlib import Path
import os
import sys

ROOT = Path(__file__).resolve().parent.parent
THIRD_PARTY = ROOT / "third_party"
TOOLS = ROOT / "tools"
BLENDER = TOOLS / "blender" / "blender.exe"
JOBS = ROOT / "jobs"
WEIGHTS = ROOT / "weights"  # HF cache lives here so the whole platform is self-contained
SHIMS = ROOT / "forge" / "shims"

os.environ.setdefault("HF_HOME", str(WEIGHTS / "hf"))
os.environ.setdefault("U2NET_HOME", str(WEIGHTS / "rembg"))
# Hunyuan3D downloads to HY3DGEN_MODELS (defaults to ~/.cache/hy3dgen)
os.environ.setdefault("HY3DGEN_MODELS", str(WEIGHTS / "hy3dgen"))


def _no_symlinks() -> None:
    # Windows without Developer Mode cannot create symlinks (WinError 1314) and the
    # support probe in huggingface_hub can give a false positive; force file copies.
    try:
        from huggingface_hub import file_download

        file_download.are_symlinks_supported = lambda *a, **k: False
    except Exception:
        pass


_no_symlinks()


def add_repo(name: str) -> None:
    p = str(THIRD_PARTY / name)
    if p not in sys.path:
        sys.path.insert(0, p)


def add_shims() -> None:
    p = str(SHIMS)
    if p not in sys.path:
        sys.path.insert(0, p)
