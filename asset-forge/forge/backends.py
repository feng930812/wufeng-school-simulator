"""Model backends. Each one is loaded inside a fresh worker process (see worker.py) so
VRAM is fully returned between jobs and dependency quirks cannot leak across models.

generate(img_rgba, opts) must return a trimesh object (Trimesh or Scene) that already
carries its texture or vertex colors.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field

import torch
from PIL import Image

from . import paths
from .preprocess import composite


@dataclass
class Result:
    mesh: object
    timings: dict = field(default_factory=dict)
    notes: list = field(default_factory=list)


def _sync():
    if torch.cuda.is_available():
        torch.cuda.synchronize()


# ---------------------------------------------------------------- TripoSR (MIT)
class TripoSR:
    name = "triposr"

    def load(self, opts):
        paths.add_shims()  # torchmcubes -> PyMCubes
        paths.add_repo("TripoSR")
        from tsr.system import TSR

        self.model = TSR.from_pretrained("stabilityai/TripoSR", config_name="config.yaml", weight_name="model.ckpt")
        self.model.renderer.set_chunk_size(opts.get("chunk_size", 8192))
        self.model.to("cuda")

    @torch.no_grad()
    def generate(self, img: Image.Image, opts) -> Result:
        from tsr.bake_texture import bake_texture
        import numpy as np
        import trimesh

        t = {}
        inp = composite(img, 0.5)
        t0 = time.perf_counter()
        codes = self.model([inp], device="cuda")
        _sync(); t["network_s"] = time.perf_counter() - t0

        t0 = time.perf_counter()
        # TripoSR's own moderngl bake breaks on torch>=2.5 (grid tensor left on CPU); the
        # Blender stage re-bakes vertex colours into a texture anyway, so it is opt-in.
        bake = opts.get("triposr_bake", False)
        mesh = self.model.extract_mesh(codes, not bake, resolution=opts.get("mc_resolution", 256))[0]
        _sync(); t["extract_s"] = time.perf_counter() - t0

        notes = []
        if bake:
            t0 = time.perf_counter()
            try:
                res = opts.get("texture_size", 1024)
                b = bake_texture(mesh, self.model, codes[0], res)
                tex = Image.fromarray((b["colors"] * 255).astype(np.uint8)).transpose(Image.FLIP_TOP_BOTTOM)
                mesh = trimesh.Trimesh(
                    vertices=mesh.vertices[b["vmapping"]], faces=b["indices"],
                    visual=trimesh.visual.TextureVisuals(uv=b["uvs"], image=tex), process=False)
            except Exception as e:  # moderngl needs a GL context; fall back to vertex colors
                notes.append(f"texture bake failed ({e!r}); using vertex colors")
                mesh = self.model.extract_mesh(codes, True, resolution=opts.get("mc_resolution", 256))[0]
            t["bake_s"] = time.perf_counter() - t0
        # TripoSR is y-up with the subject facing +x; rotate so the front faces +z (glTF)
        mesh.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [1, 0, 0]))
        mesh.apply_transform(trimesh.transformations.rotation_matrix(-np.pi / 2, [0, 1, 0]))
        return Result(mesh, t, notes)


# ------------------------------------------------- Stable Fast 3D (Stability Community)
class SF3D:
    name = "sf3d"

    def load(self, opts):
        paths.add_repo("stable-fast-3d")
        from sf3d.system import SF3D as M

        self.model = M.from_pretrained("stabilityai/stable-fast-3d", config_name="config.yaml",
                                       weight_name="model.safetensors")
        self.model.to("cuda").eval()

    @torch.no_grad()
    def generate(self, img: Image.Image, opts) -> Result:
        t0 = time.perf_counter()
        remesh = opts.get("remesh", "none")
        with torch.autocast("cuda", dtype=torch.bfloat16):
            mesh, _ = self.model.run_image(
                img, bake_resolution=opts.get("texture_size", 1024), remesh=remesh,
                vertex_count=opts.get("target_vertices", -1))
        _sync()
        return Result(mesh, {"network_s": time.perf_counter() - t0})


# ------------------------------------------------ Hunyuan3D 2.0 / 2mini (Tencent community)
class Hunyuan:
    name = "hunyuan"
    VARIANTS = {
        # name: (repo, subfolder, default steps)
        "mini-turbo": ("tencent/Hunyuan3D-2mini", "hunyuan3d-dit-v2-mini-turbo", 5),
        "mini": ("tencent/Hunyuan3D-2mini", "hunyuan3d-dit-v2-mini", 30),
        "full-turbo": ("tencent/Hunyuan3D-2", "hunyuan3d-dit-v2-0-turbo", 5),
        "full": ("tencent/Hunyuan3D-2", "hunyuan3d-dit-v2-0", 30),
    }

    def load(self, opts):
        paths.add_repo("Hunyuan3D-2")
        from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline

        self.variant = opts.get("variant", "mini-turbo")
        repo, sub, self.default_steps = self.VARIANTS[self.variant]
        self.shape = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(
            repo, subfolder=sub, use_safetensors=True, variant="fp16", device="cuda", dtype=torch.float16)
        if "turbo" in self.variant:
            self.shape.enable_flashvdm(topk_mode="merge")
    def _load_paint(self, opts):
        """Build the texture pipeline on the CPU, then let diffusers stream each sub-model to
        the GPU only while it runs (enable_model_cpu_offload). Upstream from_pretrained
        puts everything on CUDA first, which peaks at ~10.7 GB; this keeps it < 8 GB."""
        from huggingface_hub import snapshot_download
        from hy3dgen.texgen.pipelines import Hunyuan3DPaintPipeline, Hunyuan3DTexGenConfig

        sub = opts.get("paint_subfolder", "hunyuan3d-paint-v2-0-turbo")
        root = snapshot_download("tencent/Hunyuan3D-2", allow_patterns=[f"{sub}/*", "hunyuan3d-delight-v2-0/*"],
                                 local_files_only=True)
        import os
        cfg = Hunyuan3DTexGenConfig(os.path.join(root, "hunyuan3d-delight-v2-0"), os.path.join(root, sub), sub)
        offload = opts.get("cpu_offload", True)
        if offload:
            cfg.device = "cpu"
        paint = Hunyuan3DPaintPipeline(cfg)
        if offload:
            paint.enable_model_cpu_offload(device="cuda")
        return paint

    @torch.no_grad()
    def generate(self, img: Image.Image, opts) -> Result:
        from hy3dgen.shapegen import FaceReducer, FloaterRemover, DegenerateFaceRemover

        t = {}
        t0 = time.perf_counter()
        mesh = self.shape(
            image=img, num_inference_steps=opts.get("steps", self.default_steps),
            octree_resolution=opts.get("octree_resolution", 380), num_chunks=opts.get("num_chunks", 20000),
            generator=torch.manual_seed(opts.get("seed", 1234)), output_type="trimesh")[0]
        _sync(); t["shape_s"] = time.perf_counter() - t0

        t0 = time.perf_counter()
        mesh = FloaterRemover()(mesh)
        mesh = DegenerateFaceRemover()(mesh)
        # the paint model needs a sane face count; 40k keeps UV unwrap and baking fast
        mesh = FaceReducer()(mesh, max_facenum=opts.get("paint_max_faces", 40000))
        t["cleanup_s"] = time.perf_counter() - t0

        if opts.get("texture", True):
            # free the DiT before texturing so both never share VRAM
            del self.shape
            import gc; gc.collect()
            torch.cuda.empty_cache()
            t0 = time.perf_counter()
            paint = self._load_paint(opts)
            t["paint_load_s"] = time.perf_counter() - t0
            t0 = time.perf_counter()
            mesh = paint(mesh, image=img)
            _sync(); t["paint_s"] = time.perf_counter() - t0
        return Result(mesh, t)


BACKENDS = {"triposr": TripoSR, "sf3d": SF3D, "hunyuan": Hunyuan}
