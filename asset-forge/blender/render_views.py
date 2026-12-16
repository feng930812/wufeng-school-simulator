"""Render turntable views of a GLB (albedo only, flat light, transparent background).

blender -b --factory-startup --python render_views.py -- --in model.glb --out-dir DIR [--size 512] [--azims 0,90,180,270]
Azimuth 0 = the model's front (glTF +Z == Blender -Y). Writes view_<azim>.png and
views.json with the orthographic scale used, so silhouettes are comparable.
"""
import argparse
import json
import math
import os
import sys

import bpy
from mathutils import Vector


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    p = argparse.ArgumentParser()
    p.add_argument("--in", dest="inp", required=True)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--size", type=int, default=512)
    p.add_argument("--azims", default="0,45,90,180,270")
    p.add_argument("--elev", type=float, default=0.0)
    p.add_argument("--shaded", action="store_true", help="studio lighting instead of flat albedo")
    p.add_argument("--action", default="", help="clip to pose (e.g. Walk)")
    p.add_argument("--frame", type=int, default=0)
    p.add_argument("--prefix", default="view")
    a = p.parse_args(argv)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=a.inp)
    # show the rest pose (or one named clip), not a blend of every NLA clip
    for o in bpy.context.scene.objects:
        if o.animation_data:
            o.animation_data.action = None
            for t in o.animation_data.nla_tracks:
                t.mute = True
            if a.action:
                act = bpy.data.actions.get(a.action)
                if act is None:  # glTF importer names actions "<clip>" or "<clip>_<object>"
                    act = next((x for x in bpy.data.actions if x.name.startswith(a.action)), None)
                o.animation_data.action = act
    bpy.context.scene.frame_set(a.frame)
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    has_tex = any(n.type == "TEX_IMAGE" and n.image for o in meshes for m in o.data.materials if m and m.node_tree
                  for n in m.node_tree.nodes)
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in meshes:
        ev = o.evaluated_get(dg)
        pts += [ev.matrix_world @ v.co for v in ev.data.vertices]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    center = (mn + mx) / 2
    radius = (mx - mn).length / 2

    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light = "STUDIO" if a.shaded else "FLAT"
    sh.color_type = "TEXTURE" if has_tex else "VERTEX"
    sh.show_specular_highlight = False
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = a.size
    sc.view_settings.view_transform = "Standard"

    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = radius * 2.05
    cam = bpy.data.objects.new("cam", cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam

    os.makedirs(a.out_dir, exist_ok=True)
    out = {}
    for az in [float(x) for x in a.azims.split(",")]:
        r = radius * 3
        th, el = math.radians(az), math.radians(a.elev)
        # front camera sits at -Y looking +Y; azimuth rotates counter-clockwise seen from above
        cam.location = center + Vector((r * math.sin(th) * math.cos(el), -r * math.cos(th) * math.cos(el), r * math.sin(el)))
        d = center - cam.location
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        path = os.path.join(a.out_dir, f"{a.prefix}_{int(az):03d}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        out[str(int(az))] = path
    with open(os.path.join(a.out_dir, "views.json"), "w") as f:
        json.dump({"views": out, "ortho_scale": cam_data.ortho_scale, "bbox": [list(mn), list(mx)]}, f, indent=1)


main()
