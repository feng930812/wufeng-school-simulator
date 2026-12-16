"""End-to-end job: photo -> (worker: rembg + model) -> (Blender: cleanup/decimate/bake/rig/export).

Used by the web server and the benchmark. Each stage runs in its own process.
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import time
import uuid
from pathlib import Path

from . import paths

PRESETS = {
    # target triangles / texture px for the in-game asset
    "person": {"low": (5000, 1024), "medium": (12000, 2048), "high": (30000, 2048)},
    "prop": {"low": (1500, 512), "medium": (5000, 1024), "high": (15000, 2048)},
}


def new_job_dir() -> Path:
    d = paths.JOBS / (time.strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:6])
    d.mkdir(parents=True, exist_ok=True)
    return d


def _stream(cmd, on_line, cwd=None, prefix=""):
    p = subprocess.Popen(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         text=True, encoding="utf-8", errors="replace")
    tail = []
    for line in p.stdout:
        line = line.rstrip()
        tail = (tail + [line])[-60:]
        if on_line:
            on_line(prefix + line)
    return p.wait(), tail


def run_generate(job_dir: Path, model: str, image: str, kind: str, opts: dict, on_line=None) -> dict:
    src = Path(image)
    dst = job_dir / ("upload" + src.suffix.lower())
    if src.resolve() != dst.resolve():
        shutil.copy(src, dst)
    (job_dir / "job.json").write_text(json.dumps(
        {"model": model, "image": str(dst), "kind": kind, "opts": opts}, ensure_ascii=False), encoding="utf-8")
    code, tail = _stream([sys.executable, "-m", "forge.worker", str(job_dir)], on_line, cwd=paths.ROOT)
    rj = job_dir / "result.json"
    res = json.loads(rj.read_text(encoding="utf-8")) if rj.exists() else {"ok": False, "error": "worker crashed", "log": tail}
    return res


def run_blender(job_dir: Path, kind: str, quality: str = "medium", target_faces: int | None = None,
                texture_size: int | None = None, rig: bool = False, formats="glb,obj,fbx", height: float = 0.0,
                remesh="auto", draco=False, name="model", on_line=None) -> dict:
    tf, ts = PRESETS[kind][quality]
    args = [str(paths.BLENDER), "-b", "--factory-startup", "--python", str(paths.ROOT / "blender" / "process_mesh.py"), "--",
            "--in", str(job_dir / "raw.glb"), "--out-dir", str(job_dir / "out"), "--name", name, "--kind", kind,
            "--target-faces", str(target_faces or tf), "--texture-size", str(texture_size or ts),
            "--formats", formats, "--height", str(height), "--remesh", remesh]
    if rig:
        args.append("--rig")
    if draco:
        args.append("--draco")
    t0 = time.perf_counter()
    code, tail = _stream(args, on_line)
    pj = job_dir / "out" / f"{name}_process.json"
    if code != 0 or not pj.exists():
        return {"ok": False, "error": "blender failed", "log": tail[-25:]}
    info = json.loads(pj.read_text(encoding="utf-8"))
    info["ok"] = True
    info["wall_s"] = round(time.perf_counter() - t0, 2)
    return info


def run_all(model, image, kind="prop", gen_opts=None, quality="medium", rig=None, on_line=None, **post) -> dict:
    job_dir = new_job_dir()
    gen = run_generate(job_dir, model, image, kind, gen_opts or {}, on_line)
    out = {"job": job_dir.name, "dir": str(job_dir), "generate": gen}
    if gen.get("ok"):
        out["post"] = run_blender(job_dir, kind, quality, rig=(kind == "person") if rig is None else rig,
                                  on_line=on_line, **post)
    (job_dir / "summary.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    return out


if __name__ == "__main__":
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument("model")
    ap.add_argument("image")
    ap.add_argument("--kind", default="prop")
    ap.add_argument("--quality", default="medium")
    ap.add_argument("--opts", default="{}")
    ap.add_argument("--no-rig", action="store_true")
    a = ap.parse_args()
    r = run_all(a.model, a.image, a.kind, json.loads(a.opts), a.quality,
                rig=False if a.no_rig else None, on_line=lambda s: print(s, flush=True))
    print(json.dumps({k: v for k, v in r.items()}, indent=2, ensure_ascii=False)[:4000])
