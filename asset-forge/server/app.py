"""asset-forge web server.

python -m server.app  (from asset-forge/)  ->  http://127.0.0.1:7860
Binds to localhost only. One GPU job runs at a time; the rest wait in a FIFO queue.
"""
from __future__ import annotations

import json
import os
import queue
import shutil
import threading
import time
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from forge import paths
from forge.pipeline import PRESETS, new_job_dir, run_blender, run_generate

WEB = paths.ROOT / "web"
app = FastAPI(title="asset-forge")
JOBS: dict[str, dict] = {}
Q: "queue.Queue[str]" = queue.Queue()
LOCK = threading.Lock()


def weights_present(repo: str) -> bool:
    d = paths.WEIGHTS / "hf" / "hub" / ("models--" + repo.replace("/", "--")) / "snapshots"
    return d.exists() and any(p.is_file() and p.stat().st_size > 1e8 for p in d.rglob("*"))


MODELS = {
    "hunyuan": {"label": "Hunyuan3D-2mini (shape) + Hunyuan3D-2 paint", "repo": "tencent/Hunyuan3D-2mini",
                "license": "Tencent Hunyuan 3D 2.0 Community License (excl. EU/UK/KR; >1M MAU needs licence)",
                "variants": ["mini-turbo", "mini", "full-turbo"]},
    "triposr": {"label": "TripoSR", "repo": "stabilityai/TripoSR", "license": "MIT"},
    "sf3d": {"label": "Stable Fast 3D", "repo": "stabilityai/stable-fast-3d",
             "license": "Stability AI Community License (free < US$1M revenue; gated download)"},
}


def _worker():
    while True:
        jid = Q.get()
        job = JOBS[jid]
        jdir = Path(job["dir"])

        def on_line(s, job=job):
            with LOCK:
                job["log"] = (job["log"] + [s])[-200:]
                if s.startswith('{"stage"'):
                    try:
                        job["stage"] = json.loads(s)["stage"]
                    except Exception:
                        pass
                elif s.startswith("FORGE:"):
                    try:
                        job["stage"] = "blender:" + json.loads(s[6:])["stage"]
                    except Exception:
                        pass

        job["status"] = "running"
        job["started"] = time.time()
        p = job["params"]
        try:
            gen = run_generate(jdir, p["model"], job["image"], p["kind"], p["gen_opts"], on_line)
            job["generate"] = gen
            if not gen.get("ok"):
                raise RuntimeError(gen.get("error", "generation failed"))
            post = run_blender(jdir, p["kind"], p["quality"], p["target_faces"], p["texture_size"], p["rig"],
                               p["formats"], p["height"], p["remesh"], p["draco"], "model", on_line)
            job["post"] = post
            if not post.get("ok"):
                raise RuntimeError(post.get("error", "blender failed"))
            job["status"] = "done"
        except Exception as e:
            job["status"] = "error"
            job["error"] = str(e)
        job["finished"] = time.time()
        (jdir / "summary.json").write_text(json.dumps(_public(job), indent=2, ensure_ascii=False), encoding="utf-8")
        Q.task_done()


def _public(job):
    jid = job["id"]
    out = {k: job.get(k) for k in ("id", "status", "stage", "error", "params", "created", "started", "finished",
                                   "generate", "post")}
    out["log"] = job.get("log", [])[-40:]
    if out["generate"]:
        out["generate"] = {k: v for k, v in out["generate"].items() if k != "traceback"}
    files = {}
    jdir = Path(job["dir"])
    for name, rel in (("input", "input_rgba.png"), ("raw", "raw.glb"), ("glb", "out/model.glb"),
                      ("obj", "out/model.obj"), ("mtl", "out/model.mtl"), ("fbx", "out/model.fbx"),
                      ("texture", "out/model_albedo.png")):
        if (jdir / rel).exists():
            files[name] = f"/jobs/{jid}/{rel}"
    out["files"] = files
    if job["status"] == "queued":
        out["queue_position"] = list(Q.queue).index(jid) + 1 if jid in Q.queue else None
    return out


@app.get("/api/models")
def models():
    return {k: {**v, "available": weights_present(v["repo"])} for k, v in MODELS.items()} | {
        "presets": PRESETS}


@app.post("/api/jobs")
async def create_job(image: UploadFile = File(...), model: str = Form("hunyuan"), kind: str = Form("person"),
                     quality: str = Form("medium"), target_faces: int = Form(0), texture_size: int = Form(0),
                     rig: bool = Form(True), variant: str = Form("mini-turbo"), texture: bool = Form(True),
                     steps: int = Form(0), seed: int = Form(1234), octree_resolution: int = Form(0),
                     formats: str = Form("glb,obj,fbx"), height: float = Form(0.0), remesh: str = Form("auto"),
                     draco: bool = Form(False)):
    if model not in MODELS:
        raise HTTPException(400, f"unknown model {model}")
    if not weights_present(MODELS[model]["repo"]):
        raise HTTPException(400, f"{model} weights not downloaded (see README: scripts/download_weights.py)")
    if kind not in PRESETS or quality not in PRESETS[kind]:
        raise HTTPException(400, "bad kind/quality")
    suffix = Path(image.filename or "x.png").suffix.lower()
    if suffix not in (".png", ".jpg", ".jpeg", ".webp", ".heic"):
        raise HTTPException(400, "image must be png/jpg/webp")
    jdir = new_job_dir()
    img_path = jdir / f"source{suffix}"
    with img_path.open("wb") as f:
        shutil.copyfileobj(image.file, f)
    gen_opts = {"seed": seed, "texture": texture}
    if model == "hunyuan":
        gen_opts["variant"] = variant
        if steps:
            gen_opts["steps"] = steps
        if octree_resolution:
            gen_opts["octree_resolution"] = octree_resolution
    if model == "sf3d":
        gen_opts["texture_size"] = texture_size or PRESETS[kind][quality][1]
    fmts = ",".join(f for f in formats.split(",") if f in ("glb", "obj", "fbx")) or "glb"
    job = {"id": jdir.name, "dir": str(jdir), "image": str(img_path), "status": "queued", "stage": "queued",
           "log": [], "created": time.time(),
           "params": {"model": model, "kind": kind, "quality": quality, "target_faces": target_faces or None,
                      "texture_size": texture_size or None, "rig": bool(rig and kind == "person"),
                      "gen_opts": gen_opts, "formats": fmts, "height": height, "remesh": remesh, "draco": draco}}
    JOBS[job["id"]] = job
    Q.put(job["id"])
    return _public(job)


@app.get("/api/jobs")
def list_jobs():
    # in-memory jobs first, then finished jobs from earlier server runs
    out = {j["id"]: _public(j) for j in JOBS.values()}
    for d in sorted(paths.JOBS.glob("*"), reverse=True)[:60]:
        if d.name not in out and (d / "summary.json").exists():
            try:
                s = json.loads((d / "summary.json").read_text(encoding="utf-8"))
                if "id" in s:
                    out[d.name] = s
            except Exception:
                pass
    return sorted(out.values(), key=lambda j: j.get("created") or 0, reverse=True)


@app.get("/api/jobs/{jid}")
def get_job(jid: str):
    if jid in JOBS:
        return _public(JOBS[jid])
    p = paths.JOBS / jid / "summary.json"
    if p.exists():
        return JSONResponse(json.loads(p.read_text(encoding="utf-8")))
    raise HTTPException(404)


paths.JOBS.mkdir(exist_ok=True)
app.mount("/jobs", StaticFiles(directory=paths.JOBS), name="jobs")
app.mount("/vendor", StaticFiles(directory=WEB / "vendor"), name="vendor")
# MPFB characters built from personal photos live outside the repo (ref/ is gitignored);
# served only by this localhost server. Override with FORGE_CHARACTERS.
CHARACTERS = Path(os.environ.get("FORGE_CHARACTERS", paths.ROOT.parent / "ref" / "characters"))
if CHARACTERS.is_dir():
    app.mount("/characters", StaticFiles(directory=CHARACTERS), name="characters")


@app.get("/")
def index():
    return FileResponse(WEB / "index.html")


@app.get("/{name}.{ext}")
def web_file(name: str, ext: str):
    p = (WEB / f"{name}.{ext}").resolve()
    if p.parent != WEB.resolve() or not p.exists():
        raise HTTPException(404)
    return FileResponse(p)


threading.Thread(target=_worker, daemon=True).start()

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=7860, log_level="warning")
