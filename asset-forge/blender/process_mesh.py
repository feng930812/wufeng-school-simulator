"""Headless Blender post-processing for generated meshes.

blender -b --factory-startup --python process_mesh.py -- --in raw.glb --out-dir DIR [options]

Pipeline (each step is logged as JSON on stdout, prefixed with FORGE:):
  1. import + join + apply transforms
  2. topology cleanup: merge by distance, delete loose, dissolve degenerate, fill small
     holes, recalc outward normals, optional voxel remesh (watertight, good for rigging)
  3. decimate to --target-faces (collapse, keeps silhouette)
  4. new UVs on the low-poly (Smart UV Project) and Cycles bake of the high-poly colour
     (texture or vertex colours) into a --texture-size image (selected-to-active)
  5. orient/scale: feet on ground, centred, optional real-world height
  6. export GLB (+ optional Draco), OBJ+MTL+PNG, FBX (embedded textures)
"""
import argparse
import json
import math
import os
import sys
import time

import bmesh
import bpy
from mathutils import Vector


def log(stage, **kw):
    print("FORGE:" + json.dumps({"stage": stage, **kw}), flush=True)


def parse():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--in", dest="inp", required=True)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--name", default="model")
    p.add_argument("--kind", default="prop", choices=["person", "prop"])
    p.add_argument("--target-faces", type=int, default=8000)
    p.add_argument("--texture-size", type=int, default=1024)
    p.add_argument("--height", type=float, default=0.0, help="metres; 0 = keep (person default 1.65)")
    p.add_argument("--remesh", default="auto", choices=["auto", "none", "voxel"],
                   help="voxel remesh before decimation; auto = only when the mesh is not manifold")
    p.add_argument("--voxel-res", type=int, default=160, help="voxels across the longest side")
    p.add_argument("--formats", default="glb,obj,fbx")
    p.add_argument("--draco", action="store_true")
    p.add_argument("--image-format", default="PNG", choices=["PNG", "JPEG", "WEBP"])
    p.add_argument("--bake-samples", type=int, default=4)
    p.add_argument("--no-rebake", action="store_true", help="decimate in place, keep original UVs")
    p.add_argument("--rig", action="store_true", help="run autorig.py after processing (person only)")
    p.add_argument("--vcol-linear", action="store_true", help="vertex colours are truly linear (default: sRGB)")
    return p.parse_args(argv)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_any(path):
    ext = os.path.splitext(path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path)
    elif ext == ".ply":
        bpy.ops.wm.ply_import(filepath=path)
    else:
        raise ValueError(ext)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("no mesh in input")
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    # drop empties / parents so applying transforms is exact
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in list(bpy.context.scene.objects):
        if o is not obj:
            bpy.data.objects.remove(o, do_unlink=True)
    obj.name = "source"
    return obj


def bbox(obj):
    vs = [obj.matrix_world @ v.co for v in obj.data.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return mn, mx


def is_manifold(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bad = sum(1 for e in bm.edges if not e.is_manifold)
    bm.free()
    return bad == 0, bad


SMALL_ISLAND = 0.005  # set from --kind: people get a stricter 2%
VCOL_SRGB = True


def cleanup(obj):
    mn, mx = bbox(obj)
    diag = (mx - mn).length
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    n0 = len(bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=diag * 1e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=diag * 1e-6)
    # delete loose verts/edges and tiny floating islands (< 0.5% of faces)
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.faces.ensure_lookup_table()
    bm.faces.index_update()  # indices are stale after remove_doubles/delete
    seen, islands = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, isl = [f], []
        seen.add(f.index)
        while stack:
            cur = stack.pop()
            isl.append(cur)
            for e in cur.edges:
                for nf in e.link_faces:
                    if nf.index not in seen:
                        seen.add(nf.index)
                        stack.append(nf)
        islands.append(isl)
    total = len(bm.faces)
    # keep the main body; drop islands that are tiny, or small AND detached from the
    # main body's bounding box (hair/clothing flecks floating in the air)
    islands.sort(key=len, reverse=True)
    main = islands[0]
    mv = [v.co for f in main for v in f.verts]
    lo = Vector((min(c.x for c in mv), min(c.y for c in mv), min(c.z for c in mv)))
    hi = Vector((max(c.x for c in mv), max(c.y for c in mv), max(c.z for c in mv)))
    pad = (hi - lo) * 0.02

    def outside(isl):
        cs = [v.co for f in isl for v in f.verts]
        c = sum(cs, Vector()) / len(cs)
        return any(c[i] < lo[i] - pad[i] or c[i] > hi[i] + pad[i] for i in range(3))

    dropped = 0
    drop = []
    for isl in islands[1:]:
        frac = len(isl) / total
        if frac < SMALL_ISLAND or (frac < 0.05 and outside(isl)):
            drop += isl
            dropped += 1
    if drop:
        bmesh.ops.delete(bm, geom=drop, context="FACES")
    # fill small holes (boundary loops up to 64 edges)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=64)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    n1 = len(bm.faces)
    bm.free()
    me.update()
    return {"faces_before": n0, "faces_after": n1, "islands": len(islands), "islands_dropped": dropped}


def color_source_material(obj):
    """Make every material on the source emit its base colour so an EMIT bake copies the
    albedo exactly (no lighting). Handles image textures and vertex colour attributes."""
    me = obj.data
    has_vcol = len(me.color_attributes) > 0
    if not me.materials or all(m is None for m in me.materials):
        mat = bpy.data.materials.new("src")
        me.materials.append(mat)
    for mat in me.materials:
        if mat is None:
            continue
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None) or nt.nodes.new("ShaderNodeOutputMaterial")
        emit = nt.nodes.new("ShaderNodeEmission")
        color_socket = None
        from_vcol = False
        if bsdf is not None and bsdf.inputs["Base Color"].is_linked:
            link = bsdf.inputs["Base Color"].links[0]
            color_socket = link.from_socket
            # the glTF importer wires COLOR_0 straight into Base Color
            from_vcol = link.from_node.type in ("VERTEX_COLOR", "ATTRIBUTE")
        elif has_vcol:
            attr = nt.nodes.new("ShaderNodeVertexColor")
            attr.layer_name = me.color_attributes[0].name
            color_socket = attr.outputs["Color"]
            from_vcol = True
        if from_vcol:
            if VCOL_SRGB:
                # TripoSR/trimesh store sRGB bytes in glTF COLOR_0, which the spec (and
                # Blender) treat as linear; undo that or the bake comes out washed out
                g = nt.nodes.new("ShaderNodeGamma")
                g.inputs["Gamma"].default_value = 2.2
                nt.links.new(color_socket, g.inputs["Color"])
                color_socket = g.outputs["Color"]
        if color_socket is not None:
            nt.links.new(color_socket, emit.inputs["Color"])
        elif bsdf is not None:
            emit.inputs["Color"].default_value = bsdf.inputs["Base Color"].default_value
        nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return has_vcol


def voxel_remesh(obj, res):
    mn, mx = bbox(obj)
    size = max(mx - mn) / res
    mod = obj.modifiers.new("vox", "REMESH")
    mod.mode = "VOXEL"
    mod.voxel_size = size
    mod.use_smooth_shade = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def decimate(obj, target):
    n = len(obj.data.polygons)
    if n <= target:
        return n
    # triangulate first so the ratio maps to triangles (what the game engine counts)
    mod = obj.modifiers.new("tri", "TRIANGULATE")
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    n = len(obj.data.polygons)
    mod = obj.modifiers.new("dec", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = max(target / n, 0.001)
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return len(obj.data.polygons)


def setup_cycles(samples):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    device = "CPU"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for backend in ("OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                gpus = [d for d in prefs.devices if d.type == backend]
                if gpus:
                    for d in prefs.devices:
                        d.use = d.type == backend
                    device = backend
                    break
            except TypeError:
                continue
    except Exception:
        pass
    sc.cycles.device = "GPU" if device != "CPU" else "CPU"
    return device


def bake_to_lowpoly(src, low, size, samples, name):
    # UVs for the low-poly
    bpy.ops.object.select_all(action="DESELECT")
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    for uv in list(low.data.uv_layers):
        low.data.uv_layers.remove(uv)
    low.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    # angle-based islands, then pack with a margin that survives mip-mapping at this size
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=4.0 / size, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")

    img = bpy.data.images.new(f"{name}_albedo", size, size, alpha=False)
    low.data.materials.clear()
    mat = bpy.data.materials.new(f"{name}_mat")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.8
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.nodes.active = tex  # bake target
    low.data.materials.append(mat)

    device = setup_cycles(samples)
    mn, mx = bbox(src)
    diag = (mx - mn).length
    bpy.ops.object.select_all(action="DESELECT")
    src.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    sc = bpy.context.scene
    sc.render.bake.use_selected_to_active = True
    sc.render.bake.cage_extrusion = diag * 0.01
    sc.render.bake.max_ray_distance = diag * 0.03
    sc.render.bake.margin = 8
    sc.render.bake.margin_type = "EXTEND"
    bpy.ops.object.bake(type="EMIT")
    return img, device


def place(obj, kind, height):
    mn, mx = bbox(obj)
    h = mx.z - mn.z
    if height <= 0 and kind == "person":
        height = 1.65
    s = height / h if height > 0 else 1.0
    obj.scale = (s, s, s)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(scale=True)
    mn, mx = bbox(obj)
    obj.location = (-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -mn.z)
    bpy.ops.object.transform_apply(location=True)
    mn, mx = bbox(obj)
    return [round(v, 3) for v in (mx - mn)]


def export(obj, out_dir, name, formats, draco, image_format):
    os.makedirs(out_dir, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    targets = [obj] + [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    for o in targets:
        o.select_set(True)
    for o in targets:
        for c in o.children:
            c.select_set(True)
    files = {}
    if "glb" in formats:
        path = os.path.join(out_dir, f"{name}.glb")
        kw = dict(filepath=path, export_format="GLB", use_selection=True, export_yup=True,
                  export_apply=True, export_image_format="AUTO" if image_format == "PNG" else image_format,
                  export_animations=True)
        if draco:
            kw.update(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
        bpy.ops.export_scene.gltf(**kw)
        files["glb"] = path
    if "obj" in formats:
        path = os.path.join(out_dir, f"{name}.obj")
        bpy.ops.wm.obj_export(filepath=path, export_selected_objects=True, export_materials=True,
                              path_mode="COPY", export_normals=True, export_uv=True, forward_axis="NEGATIVE_Z", up_axis="Y")
        files["obj"] = path
    if "fbx" in formats:
        path = os.path.join(out_dir, f"{name}.fbx")
        bpy.ops.export_scene.fbx(filepath=path, use_selection=True, path_mode="COPY", embed_textures=True,
                                 add_leaf_bones=False, bake_anim=True, apply_scale_options="FBX_SCALE_ALL")
        files["fbx"] = path
    return files


def main():
    a = parse()
    t_all = time.perf_counter()
    reset_scene()
    info = {"input": a.inp}
    global SMALL_ISLAND, VCOL_SRGB
    SMALL_ISLAND = 0.02 if a.kind == "person" else 0.005
    VCOL_SRGB = not a.vcol_linear
    src = import_any(a.inp)
    info["input_faces"] = len(src.data.polygons)
    info["cleanup"] = cleanup(src)
    manifold, bad = is_manifold(src)
    info["manifold_after_cleanup"] = manifold
    info["non_manifold_edges"] = bad
    log("cleanup", **info["cleanup"], manifold=manifold)

    has_vcol = color_source_material(src)
    info["source_color"] = "vertex_colors" if has_vcol else "texture"

    if a.no_rebake:
        low = src
        low.name = a.name
        do_remesh = False
    else:
        low = src.copy()
        low.data = src.data.copy()
        low.name = a.name
        bpy.context.collection.objects.link(low)
        do_remesh = a.remesh == "voxel" or (a.remesh == "auto" and not manifold)
    if do_remesh:
        voxel_remesh(low, a.voxel_res)
        info["voxel_remesh"] = True
        info["faces_after_remesh"] = len(low.data.polygons)
        log("remesh", faces=info["faces_after_remesh"])
    info["faces"] = decimate(low, a.target_faces)
    log("decimate", faces=info["faces"])
    # smooth shading with sharp edges kept (Blender 4.1+ API)
    bpy.ops.object.select_all(action="DESELECT")
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    # generated meshes have no intentional hard edges: people fully smooth, props keep
    # creases above 60 deg (table edges, chair legs)
    # (shade_auto_smooth alone only adds sharp edges; faces left flat by the importer /
    # decimate stay flat, so smooth everything first)
    bpy.ops.object.shade_smooth()
    if a.kind != "person":
        try:
            bpy.ops.object.shade_auto_smooth(angle=math.radians(60))
        except Exception:
            bpy.ops.object.shade_smooth()

    if not a.no_rebake:
        t0 = time.perf_counter()
        img, device = bake_to_lowpoly(src, low, a.texture_size, a.bake_samples, a.name)
        info["bake_device"] = device
        info["bake_s"] = round(time.perf_counter() - t0, 2)
        log("bake", device=device, seconds=info["bake_s"])
        bpy.data.objects.remove(src, do_unlink=True)
        img.filepath_raw = os.path.join(a.out_dir, f"{a.name}_albedo.png")
        os.makedirs(a.out_dir, exist_ok=True)
        img.file_format = "PNG"
        img.save()
        info["texture"] = img.filepath_raw

    info["dimensions_m"] = place(low, a.kind, a.height)
    info["manifold_final"] = is_manifold(low)[0]

    if a.rig and a.kind == "person":
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import autorig

        info["rig"] = autorig.rig(low)
        log("rig", **{k: v for k, v in info["rig"].items() if k != "joints"})

    info["files"] = export(low, a.out_dir, a.name, a.formats.split(","), a.draco, a.image_format)
    info["files_bytes"] = {k: os.path.getsize(v) for k, v in info["files"].items()}
    info["blender_s"] = round(time.perf_counter() - t_all, 2)
    with open(os.path.join(a.out_dir, f"{a.name}_process.json"), "w", encoding="utf-8") as f:
        json.dump(info, f, indent=2)
    log("done", faces=info["faces"], seconds=info["blender_s"])


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        import traceback

        traceback.print_exc()
        log("error", error=f"{type(e).__name__}: {e}")
        sys.exit(1)
