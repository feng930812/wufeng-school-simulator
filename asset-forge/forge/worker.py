"""One generation job in its own process.

python -m forge.worker JOB_DIR
JOB_DIR/job.json: {"model": "...", "image": "input path", "kind": "person|prop", "opts": {...}}
Writes JOB_DIR/{input_rgba.png, raw.glb, result.json}; progress lines go to stdout.
"""
from __future__ import annotations

import json
import sys
import time
import traceback
from pathlib import Path

from . import paths  # noqa: F401  (sets HF_HOME etc. before any HF import)


def log(stage, **kw):
    print(json.dumps({"stage": stage, **kw}, ensure_ascii=False), flush=True)


def main(job_dir: Path) -> int:
    job = json.loads((job_dir / "job.json").read_text(encoding="utf-8"))
    result = {"model": job["model"], "opts": job.get("opts", {}), "ok": False}
    try:
        import torch
        from .backends import BACKENDS
        from .preprocess import prepare
        from .vram import PeakVRAM

        opts = job.get("opts", {})
        t_all = time.perf_counter()

        log("rembg")
        t0 = time.perf_counter()
        with PeakVRAM(interval=0.1) as vr:
            img = prepare(job["image"], job.get("kind", "prop"), opts.get("fg_ratio", 0.85))
        img.save(job_dir / "input_rgba.png")
        result["rembg_s"] = round(time.perf_counter() - t0, 2)
        result["rembg_vram_device_mb"] = vr.report()["nvml_device_delta_peak_mb"]
        # onnxruntime's CUDA arena keeps its memory until the session dies: drop it so the
        # 3D model gets the whole card and the numbers below are the model's alone
        from . import preprocess
        preprocess._session.cache_clear()
        import gc
        gc.collect()
        torch.cuda.empty_cache()
        # model-stage device-level peak (includes CUDA context and custom kernels)
        vtotal = PeakVRAM(interval=0.1).__enter__()

        backend = BACKENDS[job["model"]]()
        log("load")
        t0 = time.perf_counter()
        with PeakVRAM() as vload:
            backend.load(opts)
        result["load_s"] = round(time.perf_counter() - t0, 2)
        result["vram_load"] = vload.report()

        log("generate")
        torch.cuda.empty_cache()
        t0 = time.perf_counter()
        with PeakVRAM() as vgen:
            res = backend.generate(img, opts)
        result["generate_s"] = round(time.perf_counter() - t0, 2)
        result["vram_generate"] = vgen.report()
        result["timings"] = {k: round(v, 2) for k, v in res.timings.items()}
        result["notes"] = res.notes
        vtotal.__exit__(None, None, None)
        result["vram_peak_device_mb"] = vtotal.report()["nvml_device_delta_peak_mb"]
        result["vram_peak_torch_reserved_mb"] = max(result["vram_load"]["torch_reserved_peak_mb"],
                                                    result["vram_generate"]["torch_reserved_peak_mb"])

        log("export")
        res.mesh.export(job_dir / "raw.glb")
        m = res.mesh
        if hasattr(m, "geometry"):  # Scene
            faces = sum(len(g.faces) for g in m.geometry.values())
        else:
            faces = len(m.faces)
        result["raw_faces"] = int(faces)
        result["total_s"] = round(time.perf_counter() - t_all, 2)
        result["ok"] = True
    except Exception as e:
        result["error"] = f"{type(e).__name__}: {e}"
        result["traceback"] = traceback.format_exc()
    (job_dir / "result.json").write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
    log("done", ok=result["ok"], error=result.get("error"))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1])))
