"""Close-up head render (EEVEE, studio light) of a saved character .blend or a .glb.
blender -b --python render_head.py -- --in file.(blend|glb) --out head.png [--azim 0] [--size 768]"""
import argparse, math, sys
import bpy
from mathutils import Vector

a = argparse.ArgumentParser()
a.add_argument("--in", dest="inp", required=True)
a.add_argument("--out", required=True)
a.add_argument("--azim", type=float, default=0)
a.add_argument("--size", type=int, default=768)
a.add_argument("--frac", type=float, default=0.16, help="top fraction of the figure to frame")
a = a.parse_args(sys.argv[sys.argv.index("--") + 1:])
if a.inp.endswith(".blend"):
    bpy.ops.wm.open_mainfile(filepath=a.inp)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=a.inp)
sc = bpy.context.scene
for o in list(sc.objects):
    if o.type in ("CAMERA", "LIGHT"):
        bpy.data.objects.remove(o)
dg = bpy.context.evaluated_depsgraph_get()
zs = []
for o in sc.objects:
    if o.type == "MESH" and o.visible_get():
        ev = o.evaluated_get(dg)
        zs += [(ev.matrix_world @ v.co).z for v in ev.data.vertices]
top, bot = max(zs), min(zs)
hgt = top - bot
cz = top - hgt * a.frac / 2
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
cam.data.type = "ORTHO"
cam.data.ortho_scale = hgt * a.frac * 1.05
r = 3.0
az = math.radians(a.azim)
cam.location = (r * math.sin(az), -r * math.cos(az), cz)
cam.rotation_euler = (math.pi / 2, 0, az)
sc.camera = cam
for name, loc, e in (("key", (1.5, -2.5, cz + 1.2), 4.0), ("fill", (-2, -2, cz + 0.3), 1.5), ("rim", (0, 2.5, cz + 1), 2.0)):
    l = bpy.data.objects.new(name, bpy.data.lights.new(name, "SUN"))
    l.data.energy = e
    sc.collection.objects.link(l)
    d = Vector((0, 0, cz)) - Vector(loc)
    l.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
w = sc.world or bpy.data.worlds.new("w")
sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.6, 0.6, 0.6, 1)
w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
sc.render.engine = "BLENDER_EEVEE_NEXT"
sc.render.resolution_x = sc.render.resolution_y = a.size
sc.render.film_transparent = True
sc.view_settings.view_transform = "Standard"
sc.render.filepath = a.out
bpy.ops.render.render(write_still=True)
