"""Build a game-ready character with MPFB 2 (MakeHuman for Blender), headless.

blender -b --factory-startup --python mpfb_character.py -- --params character.json --out-dir DIR

character.json (all keys optional):
{
  "name": "player",
  "height_m": 1.74,
  "macros": {"gender": 1.0, "age": 0.32, "muscle": 0.5, "weight": 0.6, "proportions": 0.5,
             "height": 0.6, "race": {"asian": 1.0, "caucasian": 0.0, "african": 0.0}},
  "skin": "young_asian_male",
  "eyes": "low-poly", "eye_material": "brown",
  "eyebrows": "eyebrow012", "eyelashes": "eyelashes01",
  "hair": "short02", "hair_color": [0.02, 0.018, 0.016],
  "clothes": ["male_casualsuit02", "shoes04"],
  "proxy": null,                       # e.g. "male_generic" for a lighter body
  "animations": {"Idle": "Idle_Loop", "Walk": "Walk_Loop", "Run": "Jog_Fwd_Loop", ...},
  "texture_overrides": {"<image name substring>": "path/to/new.png"},
  "glasses": {"rim_radius": 0.024, "color": [0.75, 0.62, 0.42]}
}

Pipeline: MPFB human -> assets -> game_engine rig (UE-mannequin bone names) ->
Quaternius Universal Animation Library clips retargeted by world-space rest deltas ->
optional face projection (face_project.py) -> GLB export.
"""
import argparse
import json
import math
import os
import re
import sys
import time

import bpy
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from bl_ext.user_default.mpfb.services import (AssetService, HumanService, LocationService,  # noqa: E402
                                               ObjectService, RigService, TargetService)

ROOT = os.path.dirname(HERE)
UAL = os.path.join(ROOT, "tools", "downloads", "ual", "Animation Library[Standard]", "Godot",
                   "AnimationLibrary_Godot_Standard.glb")

DEFAULT = {
    "name": "player",
    "height_m": 1.74,
    # age 0.32 ~ 17 y (MakeHuman: 0.1875 = 11 y, 0.5 = 25 y); height 0.74 ~ 1.74 m at that age
    "macros": {"gender": 1.0, "age": 0.32, "muscle": 0.5, "weight": 0.62, "proportions": 0.5,
               "height": 0.74, "cupsize": 0.5, "firmness": 0.5,
               "race": {"asian": 1.0, "caucasian": 0.0, "african": 0.0}},
    "skin": "young_asian_male",
    "eyes": "low-poly", "eye_material": "brown",
    "eyebrows": "eyebrow012", "eyelashes": "eyelashes01",
    "hair": "short02", "hair_color": [0.018, 0.016, 0.014],
    "clothes": ["male_casualsuit02", "shoes04"],
    "proxy": None,
    "animations": {"Idle": "Idle_Loop", "Walk": "Walk_Loop", "Run": "Jog_Fwd_Loop", "Sprint": "Sprint_Loop",
                   "JumpStart": "Jump_Start", "Jump": "Jump_Loop", "JumpLand": "Jump_Land",
                   "Guard": "Punch_Enter", "Punch": "Punch_Jab", "Punch2": "Punch_Cross",
                   "HitBody": "Hit_Chest", "HitHead": "Hit_Head", "Death": "Death01", "Roll": "Roll",
                   "PickUp": "PickUp_Table", "Throw": "Spell_Simple_Shoot", "Swing": "Sword_Attack",
                   "Push": "Push_Loop", "Crouch": "Crouch_Idle_Loop",
                   "SitDown": "Sitting_Enter", "Sit": "Sitting_Idle_Loop", "SitTalk": "Sitting_Talking_Loop",
                   "StandUp": "Sitting_Exit", "Talk": "Idle_Talking_Loop", "Interact": "Interact",
                   "Dance": "Dance_Loop", "Drive": "Driving_Loop", "WalkFormal": "Walk_Formal_Loop",
                   "CrouchWalk": "Crouch_Fwd_Loop", "Kneel": "Fixing_Kneeling"},
    # backward tilt (deg, cumulative up the chain) against the clips' forward slouch
    "posture": {"spine_01": 2.0, "spine_02": 2.5, "spine_03": 2.5, "neck_01": 3.0, "head": 2.0,
                # per-clip weight: running/sitting/crouching are meant to lean, standing is not
                "weights": {"Idle": 1.0, "Talk": 0.9, "Guard": 0.6, "Punch": 0.5, "Punch2": 0.5,
                            "Walk": 0.8, "WalkFormal": 0.8, "Run": 1.5, "Sprint": 1.2,
                            "Sit": 0.0, "SitDown": 0.0, "SitTalk": 0.0, "StandUp": 0.0,
                            "Crouch": 0.0, "CrouchWalk": 0.0, "Kneel": 0.0, "Roll": 0.0, "Death": 0.0,
                            "Drive": 0.0, "Dance": 0.5},
                "default_weight": 0.6},
}

# Quaternius UAL (Rigify DEF bones) -> MPFB game_engine (UE mannequin names)
BONE_MAP = {"DEF-hips": "pelvis", "DEF-spine.001": "spine_01", "DEF-spine.002": "spine_02",
            "DEF-spine.003": "spine_03", "DEF-neck": "neck_01", "DEF-head": "head"}
for s, t in (("L", "l"), ("R", "r")):
    BONE_MAP.update({f"DEF-shoulder.{s}": f"clavicle_{t}", f"DEF-upper_arm.{s}": f"upperarm_{t}",
                     f"DEF-forearm.{s}": f"lowerarm_{t}", f"DEF-hand.{s}": f"hand_{t}",
                     f"DEF-thigh.{s}": f"thigh_{t}", f"DEF-shin.{s}": f"calf_{t}",
                     f"DEF-foot.{s}": f"foot_{t}", f"DEF-toe.{s}": f"ball_{t}"})
    for f in ("index", "middle", "ring", "pinky"):
        for i in (1, 2, 3):
            BONE_MAP[f"DEF-f_{f}.0{i}.{s}"] = f"{f}_0{i}_{t}"
    for i in (1, 2, 3):
        BONE_MAP[f"DEF-thumb.0{i}.{s}"] = f"thumb_0{i}_{t}"


# fingers are not retargeted: the source hands animate as loose fists that read as claws on the
# thicker MPFB hands; the MPFB rest hand is already a relaxed open pose
FINGERS = ("thumb", "index", "middle", "ring", "pinky")


def log(stage, **kw):
    print("FORGE:" + json.dumps({"stage": stage, **kw}), flush=True)


def find_asset(fragment, subdir, ext="mhclo"):
    p = AssetService.find_asset_absolute_path(f"{fragment}/{fragment}.{ext}", subdir)
    if not p:
        p = AssetService.find_asset_absolute_path(f"{fragment}.{ext}", subdir)
    if not p:
        raise FileNotFoundError(f"{subdir}/{fragment}.{ext}")
    return p


# ---------------------------------------------------------------------------- build
def build_human(P):
    macros = json.loads(json.dumps(P["macros"]))
    basemesh = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True,
                                         feet_on_ground=False, scale=0.1, macro_detail_dict=macros)
    # detailed_helpers must stay on: it loads the joint-* vertex groups the rig is fitted to. Without them MPFB
    # silently falls back to the default adult's joint positions, so every joint missed the body and arms
    # twisted out of the shoulders (checked below).
    # NB feet_on_ground=True moves the basemesh object but not the rig fitted afterwards,
    # leaving every joint ~0.8 m below its mesh (arms fold when posed). Grounded in main().
    basemesh.name = P["name"] + "_body"
    HumanService.set_character_skin(find_asset(P["skin"], "skins", "mhmat"), basemesh, skin_type="MAKESKIN")
    parts = [(P["eyes"], "eyes", "Eyes"), (P.get("eyebrows"), "eyebrows", "Eyebrows"),
             (P.get("eyelashes"), "eyelashes", "Eyelashes"), (P.get("hair"), "hair", "Hair")]
    parts = [p for p in parts if p[0]]
    parts += [(c, "clothes", "Clothes") for c in P["clothes"]]
    if P.get("proxy"):
        parts.insert(0, (P["proxy"], "proxymeshes", "Proxymeshes"))
    # face/body detail targets, e.g. {"head-round": 0.6, "l-eye-scale-decr": 0.3}; "l-"/"r-" pairs
    # can be given once as "lr-..." and are applied to both sides. Loaded before the rig so
    # joints are fitted to the final shape.
    for name, w in (P.get("targets") or {}).items():
        for nm in ([name.replace("lr-", "l-", 1), name.replace("lr-", "r-", 1)] if name.startswith("lr-") else [name]):
            path = TargetService.target_full_path(nm)
            if not path:
                log("missing_target", target=nm)
                continue
            TargetService.load_target(basemesh, path, weight=float(w), name=nm)
    rig = HumanService.add_builtin_rig(basemesh, P.get("rig", "game_engine"), import_weights=True)
    rig.name = P["name"] + "_rig"
    if "joint-head" not in basemesh.vertex_groups:
        raise RuntimeError("joint-* vertex groups missing: the rig was not fitted to this body")
    for frag, sub, typ in parts:  # after the rig, so MPFB interpolates skin weights onto each asset
        ext = "proxy" if sub == "proxymeshes" else "mhclo"
        HumanService.add_mhclo_asset(find_asset(frag, sub, ext), basemesh, asset_type=typ, subdiv_levels=0,
                                     material_type="MAKESKIN", set_up_rigging=True)
    return basemesh, rig


def children_meshes(basemesh, rig=None):
    root = rig or basemesh
    out = [basemesh] if basemesh.type == "MESH" else []
    for o in bpy.data.objects:
        if o.type == "MESH" and o is not basemesh and (o.parent in (basemesh, rig)):
            out.append(o)
    return out


def set_eye_material(P, meshes):
    try:
        mhmat = find_asset(P["eye_material"], "eyes/materials", "mhmat")
    except FileNotFoundError:
        return
    from bl_ext.user_default.mpfb.services import MaterialService
    from bl_ext.user_default.mpfb.entities.material.makeskinmaterial import MakeSkinMaterial
    for o in meshes:
        if ObjectService.get_object_type(o) == "Eyes":
            while len(o.data.materials):
                o.data.materials.pop(index=0)
            mat = MaterialService.create_empty_material("eyes_" + P["eye_material"], o)
            MakeSkinMaterial(mhmat).apply_node_tree(mat)


def tint_hair(P, meshes, out_dir):
    """Recolour hair/eyebrow/eyelash textures in pixel space (glTF keeps only the image,
    not shader mix nodes): keep the strand luminance pattern, replace the hue."""
    import numpy as np
    col = P.get("hair_color")
    if not col:
        return
    target = np.array(col[:3], np.float32)
    done = {}
    for o in meshes:
        if ObjectService.get_object_type(o) not in ("Hair", "Eyebrows", "Eyelashes"):
            continue
        for m in o.data.materials:
            if not m or not m.node_tree:
                continue
            for n in m.node_tree.nodes:
                if n.type != "TEX_IMAGE" or not n.name.startswith("diffuseTexture") or not n.image:
                    continue
                src = n.image
                if src.name not in done:
                    w, h = src.size
                    px = np.empty(w * h * 4, np.float32)
                    src.pixels.foreach_get(px)
                    px = px.reshape(-1, 4)
                    lum = px[:, :3] @ np.array([0.2126, 0.7152, 0.0722], np.float32)
                    ref = np.percentile(lum[px[:, 3] > 0.5], 60) if (px[:, 3] > 0.5).any() else lum.mean()
                    k = np.clip(lum / max(ref, 1e-4), 0, 3)[:, None]
                    # pixels are display (sRGB) values; target given as linear -> convert
                    t = np.where(target <= 0.0031308, target * 12.92, 1.055 * target ** (1 / 2.4) - 0.055)
                    px[:, :3] = np.clip(k * t, 0, 1)
                    img = bpy.data.images.new(src.name.rsplit(".", 1)[0] + "_tinted", w, h, alpha=True)
                    img.pixels.foreach_set(px.ravel())
                    img.filepath_raw = os.path.join(out_dir, img.name + ".png")
                    img.file_format = "PNG"
                    img.save()
                    done[src.name] = img
                n.image = done[src.name]


def shrink_textures(max_size, keep):
    """Downscale every image used by a mesh material to max_size (web budget); names in
    keep get their own limit. Returns {image: [w, h]}."""
    used = set()
    for o in bpy.data.objects:
        if o.type == "MESH":
            for m in o.data.materials:
                if m and m.node_tree:
                    for n in m.node_tree.nodes:
                        if n.type == "TEX_IMAGE" and n.image:
                            used.add(n.image)
    out = {}
    for img in used:
        lim = next((v for k, v in keep.items() if img.name.startswith(k)), max_size)
        w, h = img.size
        if max(w, h) > lim:
            f = lim / max(w, h)
            img.scale(max(1, int(w * f)), max(1, int(h * f)))
        out[img.name] = list(img.size)
    return out


def project_clothes_from_photo(BP, rig, basemesh, suit, meshes, out_dir):
    """Pose the limbs like the full-body photo, fit joints -> photo pixels, and bake the photo
    onto the outfit + shoes (front); back/sides keep the procedural uniform."""
    import retexture
    img = bpy.data.images.load(os.path.abspath(BP["photo"]))
    img.colorspace_settings.name = "sRGB"
    blur = BP.get("blur_px", 2)
    if blur:   # the pique knit in the photo turns into moire once the texture is mip-mapped
        import numpy as np
        w, h = img.size
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(h, w, 4)
        rgb, al = px[..., :3] * px[..., 3:4], px[..., 3:4]
        for _ in range(blur):     # premultiplied 3x3 box passes ~ gaussian, no halo from the background
            for arr in (rgb, al):
                arr[1:-1] = (arr[:-2] + arr[1:-1] + arr[2:]) / 3
                arr[:, 1:-1] = (arr[:, :-2] + arr[:, 1:-1] + arr[:, 2:]) / 3
        px[..., :3] = np.where(al > 1e-4, rgb / np.maximum(al, 1e-4), 0)
        img.pixels.foreach_set(px.ravel())
    kp = {k: tuple(v) for k, v in BP["keypoints"].items()}
    retexture.pose_to_photo(rig, kp)
    gi = basemesh.vertex_groups["body"].index
    dg = bpy.context.evaluated_depsgraph_get()
    top = max((basemesh.matrix_world @ v.co).z for v in basemesh.data.vertices
              if any(g.group == gi and g.weight > 0.5 for g in v.groups))
    top += BP.get("hair_above_scalp", 0.02)
    M, err = retexture.fit_body(rig, kp, top)
    info = {"fit_max_err_px": round(err, 1)}
    hem = BP["shirt_hem_y"]
    warp = None
    if BP.get("neck_warp"):   # the limb fit leaves the photo's collar ~10 cm low on MPFB's longer neck
        # pin the photo's throat to the top edge of the shirt front (the crew neck rises well above
        # the neck bone, so the bone is the wrong reference)
        nb = BP["_neck_base"]
        sw = suit.matrix_world
        tops = [(sw @ v.co).z for v in suit.data.vertices
                if abs((sw @ v.co).x) < 0.02 and (sw @ v.co).y < nb[1] - 0.02]
        nbz = (max(tops) if tops else nb[2]) - BP["neck_warp"].get("below_top", 0.01)
        info["shirt_front_top"] = round(nbz, 3)
        model_row = float(M[1, 1]) * nbz + float(M[2, 1])
        warp = (model_row, BP["neck_warp"]["neck_row"], BP["neck_warp"]["anchor_row"])
        info["neck_warp"] = [round(x, 1) for x in warp]
    info["suit"] = retexture.project_body_photo(suit, img, M, out_dir, "suit_photo",
                                                y_clamp=(0, hem - 6), y_clamp_alt=(hem + 8, BP["pants_hem_y"] - 22),
                                                split_attr="forge_shirt", min_row=BP.get("photo_min_row"), warp=warp)
    for o in meshes:
        if ObjectService.get_object_type(o) == "Clothes" and "shoe" in o.name:
            info["shoes"] = retexture.project_body_photo(o, img, M, out_dir, "shoes_photo",
                                                         y_clamp=(BP["pants_hem_y"] - 10, 2000), front=(0.1, -0.2))
    if BP.get("open_neckline", True):
        info["neckline"] = open_neckline(suit, basemesh, BP["_neck_base"], BP)
    retexture.reset_pose(rig)
    if BP.get("drop_normal_maps", True):   # asset normal maps are denim/knit detail that the photo doesn't have
        for o in [suit] + [m for m in meshes if "shoe" in m.name]:
            for mat in o.data.materials:
                if mat and mat.node_tree:
                    for nd in list(mat.node_tree.nodes):
                        if nd.type == "TEX_IMAGE" and nd.name.startswith("normalmapTexture"):
                            for l in list(nd.outputs["Color"].links):
                                mat.node_tree.links.remove(l)
    return info


def lengthen_shirt(suit, hem_z, start_z=1.05, flare=0.006):
    """Stretch the torso part of the shirt (forge_shirt faces, not sleeves) so its hem reaches
    hem_z, flaring slightly so it hangs over the trousers."""
    import numpy as np
    at = suit.data.attributes["forge_shirt"].data
    sv = set()
    for p in suit.data.polygons:
        if at[p.index].value > 0.5:
            sv.update(p.vertices)
    mw, inv = suit.matrix_world, suit.matrix_world.inverted()
    pts = {i: mw @ suit.data.vertices[i].co for i in sv}
    cur = min(p.z for p in pts.values())
    if hem_z >= cur:
        return 0.0
    cx = sum(p.x for p in pts.values()) / len(pts)
    cy = sum(p.y for p in pts.values()) / len(pts)
    for i, p in pts.items():
        if abs(p.x - cx) > 0.27 or p.z > start_z:     # sleeves / upper body untouched
            continue
        t = (start_z - p.z) / (start_z - cur)           # 0 at start_z, 1 at the old hem
        p.z = start_z - t * (start_z - hem_z)
        r = Vector((p.x - cx, p.y - cy, 0))
        if r.length > 1e-6:
            p += r.normalized() * flare * t
        suit.data.vertices[i].co = inv @ p
    suit.data.update()
    return round(cur - hem_z, 3)


def tuck_trousers(suit, basemesh, overlap=0.05, clear=0.018):
    """Shirt and trousers are separate shells. Two things made the trousers poke through the shirt: the
    (stretched) hem kept the skin weights of the waist, and the trousers still existed underneath.
    Give the lower shirt the weights of the body right behind it, stand it off the body a little and delete
    the hidden trouser faces above the hem."""
    from mathutils.bvhtree import BVHTree
    import bmesh
    me, sw = suit.data, suit.matrix_world
    inv = sw.inverted()
    flag = me.attributes["forge_shirt"].data
    shirt, pants = set(), set()
    for p in me.polygons:
        (shirt if flag[p.index].value > 0.5 else pants).update(p.vertices)
    co = [sw @ v.co for v in me.vertices]
    cx = sum(co[i].x for i in shirt) / len(shirt)
    waist = max(co[i].z for i in pants)
    torso = [i for i in shirt if abs(co[i].x - cx) < 0.25 and co[i].z < waist + 0.1]
    if not torso:
        return {}
    hem = min(co[i].z for i in torso)
    bw, gi = basemesh.matrix_world, basemesh.vertex_groups["body"].index
    hands = {g.index for g in basemesh.vertex_groups if re.search(r"arm|hand|thumb|index|middle|ring|pinky", g.name)}
    ok = [any(g.group == gi and g.weight > 0.5 for g in v.groups) and
          not any(g.group in hands and g.weight > 0.2 for g in v.groups) for v in basemesh.data.vertices]
    bv = [bw @ v.co for v in basemesh.data.vertices]
    polys = [tuple(p.vertices) for p in basemesh.data.polygons if all(ok[i] for i in p.vertices)]
    bvh = BVHTree.FromPolygons(bv, polys)
    bones = {g.index: g.name for g in basemesh.vertex_groups
             if any(g.name in m.object.data.bones for m in basemesh.modifiers if m.type == "ARMATURE" and m.object)}
    top = max(hem + 0.28, waist)
    nbr = {i: set() for i in torso}
    for e in me.edges:
        a, b = e.vertices
        if a in nbr and b in nbr:
            nbr[a].add(b)
            nbr[b].add(a)
    goal = {}
    for i in torso:
        q, n, f, d = bvh.find_nearest(co[i])
        if q is None:
            continue
        t = max(0.0, min(1.0, (top - co[i].z) / 0.12))          # 0 at the waist .. 1 from 12 cm below
        ws = [(1 / max((bv[k] - q).length, 1e-4), k) for k in polys[f]]
        tot = sum(w for w, _ in ws)
        want = {}
        for w, k in ws:
            for g in basemesh.data.vertices[k].groups:
                if g.group in bones:
                    want[bones[g.group]] = want.get(bones[g.group], 0) + g.weight * w / tot
        goal[i] = (t, want)
        low = max(0.0, min(1.0, (hem + 0.2 - co[i].z) / 0.1))
        gap = (co[i] - q).dot(n)
        if low > 0 and gap < clear + 0.012:                     # trousers sit ~1 cm off the skin
            me.vertices[i].co = inv @ (co[i] + n * (clear + 0.012 - gap) * low)
    # cloth bridges the legs: without smoothing the hem tears at the left-thigh / right-thigh boundary
    W = {i: w for i, (_, w) in goal.items()}
    for _ in range(14):
        new = {}
        for i, w in W.items():
            ns = [W[k] for k in nbr[i] if k in W]
            acc = {k: v * 0.4 for k, v in w.items()} if ns else dict(w)
            for o in ns:
                for k, v in o.items():
                    acc[k] = acc.get(k, 0) + v * 0.6 / len(ns)
            new[i] = acc
        W = new
    for i, want in W.items():
        t = goal[i][0]
        have = {suit.vertex_groups[g.group].name: g.weight for g in me.vertices[i].groups
                if suit.vertex_groups[g.group].name in rigbones(suit)}
        for name in set(want) | set(have):
            vg = suit.vertex_groups.get(name) or suit.vertex_groups.new(name=name)
            vg.add([i], have.get(name, 0) * (1 - t) + want.get(name, 0) * t, "REPLACE")
    bm = bmesh.new()
    bm.from_mesh(me)
    lay = bm.faces.layers.float.get("forge_shirt")
    dead = [f for f in bm.faces if f[lay] < 0.5 and all((sw @ v.co).z > hem + overlap for v in f.verts)]
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.update()
    return {"hem": round(hem, 3), "shirt_verts": len(torso), "trouser_faces_removed": len(dead)}


def rigbones(o):
    for m in o.modifiers:
        if m.type == "ARMATURE" and m.object:
            return m.object.data.bones
    return {}


def image_path_of(obj):
    from bl_ext.user_default.mpfb.services import ObjectService as _O  # noqa: F401
    for slot in obj.material_slots:
        if slot.material and slot.material.node_tree:
            for nd in slot.material.node_tree.nodes:
                if nd.type == "TEX_IMAGE" and nd.name.startswith("diffuseTexture") and nd.image:
                    return bpy.path.abspath(nd.image.filepath_raw or nd.image.filepath)
    return ""


def open_neckline(suit, basemesh, nb, BP):
    """Cut a clean polo V-neck in the garment and un-hide the body (throat, collarbones) behind it.
    MPFB hides the body under clothes with MASK modifiers; vertices inside the opening are removed
    from those delete groups.
      V: front faces with z > nb.z + bottom + slope*|x|, plus everything inside the neck tube."""
    import bmesh
    V = BP.get("neck_v", {})
    bottom, slope, tube = V.get("bottom", -0.01), V.get("slope", 1.4), V.get("tube_radius", 0.062)
    nbv = Vector(nb)

    def inside(p, pad=0.0):
        r = math.hypot(p.x - nbv.x, p.y - nbv.y)
        in_v = p.y < nbv.y + 0.01 and p.z > nbv.z + bottom - pad + slope * abs(p.x - nbv.x)
        in_tube = r < tube + pad and nbv.z - 0.02 < p.z < nbv.z + V.get("tube_top", 0.09)
        return in_v or in_tube
    import retexture
    nx_, ny_, nz_ = nbv

    def build(nodes, links):   # 1 = keep fabric, 0 = cut (same test as inside(), per pixel)
        n = retexture.N(nodes, links)
        g = n.geometry()
        px, py, pz = n.xyz(g.outputs["Position"])
        ax = n.math("ABSOLUTE", n.math("SUBTRACT", px, nx_))
        vz = n.math("ADD", nz_ + bottom, n.math("MULTIPLY", ax, slope))
        in_v = n.math("MULTIPLY", n.math("LESS_THAN", py, ny_ + 0.01), n.math("GREATER_THAN", pz, vz))
        dy = n.math("SUBTRACT", py, ny_)
        r = n.math("SQRT", n.math("ADD", n.math("MULTIPLY", ax, ax), n.math("MULTIPLY", dy, dy)))
        in_t = n.math("MULTIPLY", n.math("LESS_THAN", r, tube),
                      n.math("MULTIPLY", n.math("GREATER_THAN", pz, nz_ - 0.02), n.math("LESS_THAN", pz, nz_ + V.get("tube_top", 0.09))))
        cut = n.math("MAXIMUM", in_v, in_t)
        k = n.math("SUBTRACT", 1.0, cut)
        return n.combine(k, k, k)
    cut_px = retexture.cut_alpha(suit, build, os.path.dirname(image_path_of(suit)))
    bw = basemesh.matrix_world
    near = [v.index for v in basemesh.data.vertices if inside(bw @ v.co, pad=V.get("unhide_pad", 0.045))]
    for mod in basemesh.modifiers:
        if mod.type == "MASK" and mod.invert_vertex_group and mod.vertex_group in basemesh.vertex_groups:  # Delete.<asset> only
            basemesh.vertex_groups[mod.vertex_group].remove(near)
    return {"cut_texels": cut_px, "body_verts_unhidden": len(near)}


def trim_nape(hair, eyes, keep=0.4, behind=0.05, level=0.0):
    """Short back & sides: compress the hair below eye level (+level) behind the ears toward that line,
    so the hairline sits high on the nape instead of a helmet down to the neck."""
    mw, inv = hair.matrix_world, hair.matrix_world.inverted()
    ey = (eyes["eye_l"].y + eyes["eye_r"].y) / 2
    z0 = (eyes["eye_l"].z + eyes["eye_r"].z) / 2 + level
    moved = 0
    for v in hair.data.vertices:
        p = mw @ v.co
        if p.z >= z0:
            continue
        b = p.y - (ey + behind)                    # how far behind the ear plane (MPFB faces -Y)
        if b <= 0:
            continue
        w = min(1.0, b / 0.03)                     # fade in over 3 cm so the sides blend
        nz = z0 + (p.z - z0) * keep
        p.z = p.z + (nz - p.z) * w
        v.co = inv @ p
        moved += 1
    hair.data.update()
    return moved


def flatten_torso(suit, basemesh, z_lo, z_hi, g0=0.006, k=0.15, half_x=0.14):
    """The casualsuit02 jacket has 3D lapel flaps and a loose front that stand 2-4 cm off the chest:
    under a polo-shirt texture they read as a bust. Squash the cloth's distance to the body on the
    torso: gaps above g0 shrink by k (layers keep their order, no z-fighting)."""
    from mathutils.bvhtree import BVHTree
    gi = basemesh.vertex_groups["body"].index
    mw = basemesh.matrix_world
    me = basemesh.data
    inb = [any(g.group == gi and g.weight > 0.5 for g in v.groups) for v in me.vertices]
    verts = [mw @ v.co for v in me.vertices]
    polys = [list(p.vertices) for p in me.polygons if all(inb[i] for i in p.vertices)]
    bvh = BVHTree.FromPolygons(verts, polys)
    sw, inv = suit.matrix_world, suit.matrix_world.inverted()
    moved, maxgap = 0, 0.0
    for v in suit.data.vertices:
        p = sw @ v.co
        if not (z_lo < p.z < z_hi):
            continue
        wz = min(1.0, (p.z - z_lo) / 0.04, (z_hi - p.z) / 0.03)
        wx = min(1.0, max(0.0, (half_x - abs(p.x)) / 0.03))
        w = wz * wx
        if w <= 0:
            continue
        hit = bvh.find_nearest(p)
        if hit[0] is None:
            continue
        q, n = hit[0], hit[1]
        d = p - q
        gap = d.length
        if gap <= g0 or d.dot(n) <= 0:
            continue
        maxgap = max(maxgap, gap)
        ng = g0 + (gap - g0) * k
        p2 = q + d.normalized() * ng
        v.co = inv @ (p + (p2 - p) * w)
        moved += 1
    suit.data.update()
    return {"moved": moved, "max_gap_cm": round(maxgap * 100, 1)}


def recede_hairline(hair, eyes, deg=10.0, temple_deg=8.0):
    """Thinning/receding front hairline: rotate the front hair back over the skull (about the head's
    left-right axis) so more forehead shows; temples go further back (M-shape)."""
    mw, inv = hair.matrix_world, hair.matrix_world.inverted()
    ey = (eyes["eye_l"].y + eyes["eye_r"].y) / 2
    ez = (eyes["eye_l"].z + eyes["eye_r"].z) / 2
    c = Vector((0.0, ey + 0.085, ez + 0.02))      # rough skull centre (MPFB faces -Y)
    moved = 0
    for v in hair.data.vertices:
        p = mw @ v.co
        d = p - c
        if d.y >= 0.02 or d.z < -0.03:
            continue
        front = min(1.0, (0.02 - d.y) / 0.08)
        temple = min(1.0, abs(d.x) / 0.06) * min(1.0, max(0.0, (0.07 - d.z) / 0.05))
        a = math.radians(deg * front + temple_deg * temple * front)
        if a <= 0:
            continue
        ca, sa = math.cos(a), math.sin(a)
        ny, nz = d.y * ca + d.z * sa, -d.y * sa + d.z * ca   # front-top goes up and back
        p2 = Vector((c.x + d.x, c.y + ny, c.z + nz))
        v.co = inv @ p2
        moved += 1
    hair.data.update()
    return moved


def lengthen_fringe(hair, eyes, drop=0.025, width=0.085):
    """Pull the front hair down over the forehead (bangs) - MPFB short hairs stop high.
    Moves front vertices down and slightly forward, fading out to the sides and back."""
    import numpy as np
    mw, inv = hair.matrix_world, hair.matrix_world.inverted()
    ey = (eyes["eye_l"].y + eyes["eye_r"].y) / 2
    ez = (eyes["eye_l"].z + eyes["eye_r"].z) / 2
    moved = 0
    for v in hair.data.vertices:
        w = mw @ v.co
        front = min(1.0, max(0.0, (ey + 0.06 - w.y) / 0.04))     # 0 behind, 1 at the hairline front
        side = max(0.0, 1.0 - (abs(w.x) / width) ** 2)
        high = min(1.0, max(0.0, (w.z - (ez + 0.015)) / 0.03))   # never drag strands into the eyes
        low = min(1.0, max(0.0, (ez + 0.11 - w.z) / 0.05))       # crown stays put (no bald spot)
        f = front * side * high * low
        if f <= 0:
            continue
        w.z -= drop * f
        w.y -= 0.006 * f
        v.co = inv @ w
        moved += 1
    hair.data.update()
    return moved


def make_collar(shirt, neck_base, radius, drop, lift=0.004, thickness=0.004, back_radius=None, back_z=None, back_halfwidth=0.085):
    """Raised polo collar: copy of the shirt faces inside the collar ring, pushed out a few mm
    and solidified, keeping UVs (so it shows the baked blue/green) and skin weights."""
    import bmesh
    col = shirt.copy()
    col.data = shirt.data.copy()
    col.name = shirt.name + "_collar"
    for c in shirt.users_collection:
        c.objects.link(col)
    bm = bmesh.new()
    bm.from_mesh(col.data)
    mw = col.matrix_world
    nb = Vector(neck_base)
    br = back_radius or radius

    def inside(p):
        if back_z is not None and p.y > nb.y + 0.01:
            return p.z > back_z and abs(p.x) < back_halfwidth + 0.008
        r = radius if p.y < nb.y else br
        return (p - nb).length < r and p.z > nb.z - drop
    kill = [f for f in bm.faces if not all(inside(mw @ v.co) for v in f.verts)]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    for v in bm.verts:
        v.co += v.normal * lift
    n = len(bm.faces)
    bm.to_mesh(col.data)
    bm.free()
    m = col.modifiers.new("collar_thickness", "SOLIDIFY")
    m.thickness = thickness
    m.offset = 1.0
    m.use_rim = True
    return col, n


def finalize_materials(objs):
    """glTF-friendly alpha: opaque skin/clothes/eyes (MakeSkin links texture alpha everywhere,
    which exports as BLEND and z-sorts badly in Three.js); alpha-clip (MASK) for hair cards."""
    seen = set()
    for o in objs:
        typ = ObjectService.get_object_type(o)
        cutout = typ in ("Hair", "Eyebrows", "Eyelashes") or bool(o.get("forge_cutout"))
        for m in o.data.materials:
            if not m or not m.node_tree or m.name in seen:
                continue
            seen.add(m.name)
            nt = m.node_tree
            for n in nt.nodes:
                if n.type != "BSDF_PRINCIPLED":
                    continue
                al = n.inputs["Alpha"]
                if cutout and al.is_linked:
                    src = al.links[0].from_socket
                    rnd = nt.nodes.new("ShaderNodeMath")
                    rnd.operation = "ROUND"          # exporter maps Round -> alphaMode MASK, cutoff 0.5
                    nt.links.new(src, rnd.inputs[0])
                    nt.links.new(rnd.outputs[0], al)
                elif not cutout:
                    for l in list(al.links):
                        nt.links.remove(l)
                    al.default_value = 1.0
            # only the closed body mesh may cull back faces; garments are open shells whose
            # inside shows through hems and cuffs
            m.use_backface_culling = typ == "Basemesh"
            if hasattr(m, "surface_render_method"):
                m.surface_render_method = "DITHERED"


# ----------------------------------------------------------------------- retarget
def world_rot(arm, pb):
    return (arm.matrix_world @ pb.matrix).to_quaternion()


def rest_world_rot(arm, bone):
    return (arm.matrix_world @ bone.matrix_local).to_quaternion()


def hierarchy(arm, names):
    order = []

    def visit(b):
        if b.name in names:
            order.append(b.name)
        for c in b.children:
            visit(c)
    for b in arm.data.bones:
        if b.parent is None:
            visit(b)
    return order


def align_rest(src, tgt, mapping):
    """Pose the target so each mapped bone points like the source's rest bone, then make
    that the target's rest pose (mesh follows). After this both rigs share rest
    *directions*, so rotation deltas transfer 1:1."""
    bpy.context.view_layer.update()
    tnames = {v: k for k, v in mapping.items()}
    for name in hierarchy(tgt, set(tnames)):
        pb = tgt.pose.bones[name]
        sb = src.data.bones[tnames[name]]
        # only limbs: the spine/neck/head keep the character's own upright posture
        # (copying the source's rest spine leaned the torso forward ~11 cm = "hunchback")
        if not any(k in name for k in ("clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf",
                                       "foot", "ball")):
            continue
        sdir = (src.matrix_world.to_3x3() @ (sb.tail_local - sb.head_local)).normalized()
        cur = tgt.matrix_world @ pb.matrix
        tdir = (cur.to_3x3() @ Vector((0, 1, 0))).normalized()
        q = tdir.rotation_difference(sdir)
        m = q.to_matrix().to_4x4() @ cur
        m.translation = (tgt.matrix_world @ pb.head) if False else cur.translation
        pb.matrix = tgt.matrix_world.inverted() @ m
        bpy.context.view_layer.update()
        if name.startswith("hand_"):
            _match_palm(src, tgt, name, sdir)
    apply_pose_as_rest(tgt)


def _match_palm(src, tgt, hand, axis):
    """Twist the target hand about its own axis so the knuckle line (index->pinky) matches the
    source's. Direction alignment alone leaves the palm rolled, and finger curls then bend
    sideways (claw hands)."""
    side = hand[-1]
    S = "L" if side == "l" else "R"
    sw = src.matrix_world
    s_across = sw @ src.data.bones[f"DEF-f_index.01.{S}"].head_local - sw @ src.data.bones[f"DEF-f_pinky.01.{S}"].head_local
    tw = tgt.matrix_world
    t_across = tw @ tgt.pose.bones[f"index_01_{side}"].head - tw @ tgt.pose.bones[f"pinky_01_{side}"].head
    a = axis.normalized()
    sp = (s_across - a * s_across.dot(a)).normalized()
    tp = (t_across - a * t_across.dot(a)).normalized()
    ang = math.atan2(a.dot(tp.cross(sp)), tp.dot(sp))
    pb = tgt.pose.bones[hand]
    cur = tgt.matrix_world @ pb.matrix
    q = Quaternion(a, ang)
    m = q.to_matrix().to_4x4() @ cur
    m.translation = cur.translation
    pb.matrix = tgt.matrix_world.inverted() @ m
    bpy.context.view_layer.update()
    log("palm_twist", hand=hand, degrees=round(math.degrees(ang), 1))


def apply_pose_as_rest(rig):
    """Bake the current pose into every skinned mesh (vertex positions from the evaluated
    armature deform only) and make it the armature's rest pose."""
    import numpy as np
    bpy.context.view_layer.update()
    for o in bpy.data.objects:
        if o.type != "MESH" or not any(m.type == "ARMATURE" and m.object == rig for m in o.modifiers):
            continue
        saved = [(m, m.show_viewport) for m in o.modifiers if m.type != "ARMATURE"]
        for m, _ in saved:
            m.show_viewport = False
        bpy.context.view_layer.update()
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        n = len(o.data.vertices)
        assert len(ev.data.vertices) == n, (o.name, len(ev.data.vertices), n)
        co = np.empty(n * 3, np.float32)
        ev.data.vertices.foreach_get("co", co)
        for m, vis in saved:
            m.show_viewport = vis
        if o.data.shape_keys:
            o.shape_key_clear()
        o.data.vertices.foreach_set("co", co)
        o.data.update()
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="POSE")
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()


UPPER_LIMBS = ("clavicle", "upperarm", "lowerarm", "hand")


def posture_tilts(posture, weight=1.0):
    """Cumulative backward tilt (degrees) per bone: the UAL clips stand ~7 deg bent forward with the
    head pushed out (reads as a hunchback). Arms ride along with the chest so their poses keep."""
    if not posture:
        return {}
    g = lambda k: posture.get(k, 0) * weight
    a1 = g("spine_01"); a2 = a1 + g("spine_02"); a3 = a2 + g("spine_03")
    an = a3 + g("neck_01"); ah = an + g("head")
    t = {"spine_01": a1, "spine_02": a2, "spine_03": a3, "neck_01": an, "head": ah}
    for s in ("l", "r"):
        for b in UPPER_LIMBS:
            t[f"{b}_{s}"] = a3
    return t


def retarget(src, tgt, action, mapping, clip_name, height_ratio, tilts=None):
    tilts = tilts or {}
    src.animation_data_create()
    src.animation_data.action = action
    f0, f1 = (int(round(x)) for x in action.frame_range)
    tnames = {v: k for k, v in mapping.items() if not any(f in v for f in FINGERS)}
    order = hierarchy(tgt, set(tnames))
    src_rest = {s: rest_world_rot(src, src.data.bones[s]) for s in tnames.values()}
    tgt_rest = {t: rest_world_rot(tgt, tgt.data.bones[t]) for t in order}
    src_hips_rest = src.matrix_world @ src.data.bones["DEF-hips"].head_local
    tgt_hips_rest = tgt.matrix_world @ tgt.data.bones["pelvis"].head_local
    act = bpy.data.actions.new(clip_name)
    tgt.animation_data_create()
    tgt.animation_data.action = act
    for pb in tgt.pose.bones:
        pb.rotation_mode = "QUATERNION"
    sc = bpy.context.scene
    for f in range(f0, f1 + 1):
        sc.frame_set(f)
        for pb in tgt.pose.bones:
            pb.rotation_quaternion = Quaternion()
            pb.location = Vector()
        bpy.context.view_layer.update()
        for name in order:
            s = tnames[name]
            spb = src.pose.bones[s]
            q = world_rot(src, spb) @ src_rest[s].inverted() @ tgt_rest[name]
            if name == "pelvis":
                pel_delta = q @ tgt_rest[name].inverted()
            elif tilts.get(name):
                # tilt back about the pelvis' own left-right axis (survives turns/rolls)
                axis = pel_delta @ Vector((1, 0, 0))
                q = Quaternion(axis, math.radians(-tilts[name])) @ q
            pb = tgt.pose.bones[name]
            m = q.to_matrix().to_4x4()
            if name == "pelvis":
                d = (src.matrix_world @ spb.head) - src_hips_rest
                m.translation = tgt_hips_rest + d * height_ratio
            else:
                m.translation = tgt.matrix_world @ pb.head
            pb.matrix = tgt.matrix_world.inverted() @ m
            bpy.context.view_layer.update()
        for name in order:
            pb = tgt.pose.bones[name]
            pb.keyframe_insert("rotation_quaternion", frame=f - f0)
            if name == "pelvis":
                pb.keyframe_insert("location", frame=f - f0)
    act.use_fake_user = True
    tr = tgt.animation_data.nla_tracks.new()
    tr.name = clip_name
    tr.strips.new(clip_name, 0, act)
    tgt.animation_data.action = None
    return (f1 - f0) / sc.render.fps


def import_ual():
    before, acts = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=UAL)
    # our clips reuse some UAL names ("Roll", "Interact"); Blender then called ours "Roll.001" and the
    # clean-up after retargeting deleted it, leaving a T-pose clip
    for a in list(bpy.data.actions):
        if a not in acts:
            a.name = "UAL|" + a.name
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == "ARMATURE")
    if arm.animation_data:
        arm.animation_data.action = None
        for t in list(arm.animation_data.nla_tracks):
            arm.animation_data.nla_tracks.remove(t)
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion()
        pb.location = Vector()
        pb.scale = Vector((1, 1, 1))
    return arm, new


def ual_action(name):
    src = [(a.name.split("|")[-1], a) for a in bpy.data.actions if a.name.startswith("UAL|")]
    return next((a for n, a in src if n == name), None) or next((a for n, a in src if n.startswith(name + "_")), None)


# --------------------------------------------------------------------------- glasses
def make_glasses(P, head_bone, rig, face_pts):
    """Round wire glasses from two torus rims + bridge + temples, parented to the head bone.
    face_pts: dict with eye_l / eye_r world positions (eye mesh centres)."""
    g = P.get("glasses")
    if not g:
        return None
    el, er = face_pts["eye_l"], face_pts["eye_r"]
    r = g.get("rim_radius", 0.024)
    thick = g.get("wire", 0.0009)
    fwd = g.get("forward", 0.016)
    objs = []
    sqx, sqz = g.get("squash", [1, 1])                     # oval / rectangular-ish rims
    for c in (el, er):
        bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=thick, major_segments=32, minor_segments=6,
                                         location=(c.x, c.y - fwd, c.z), rotation=(math.pi / 2, 0, 0))
        o = bpy.context.active_object
        o.scale = (sqx, sqz, 1)                             # local y is world z after the rotation
        objs.append(o)
        if g.get("brow"):                                  # browline frame: a thick bar along the upper rim
            for k in range(7):
                a = math.radians(25 + k * 130 / 6)
                bpy.ops.mesh.primitive_cube_add(size=1, location=(c.x + math.cos(a) * r * sqx, c.y - fwd, c.z + math.sin(a) * r * sqz),
                                                rotation=(0, -a + math.pi / 2, 0))
                o = bpy.context.active_object
                o.scale = (r * 0.5, 0.003, 0.0038)
                objs.append(o)
    # bridge
    mid = (el + er) / 2
    bpy.ops.mesh.primitive_cylinder_add(radius=thick, depth=max(0.001, (el - er).length - 2 * r * sqx),
                                        location=(mid.x, mid.y - fwd, mid.z + r * 0.35), rotation=(0, math.pi / 2, 0))
    objs.append(bpy.context.active_object)
    # temples back to the ears
    for c, sgn in ((el, 1), (er, -1)):
        start = Vector((c.x + sgn * r * sqx, c.y - fwd, c.z))
        end = Vector((c.x + sgn * (r * sqx + 0.012), c.y + 0.095, c.z + 0.004))
        d = end - start
        bpy.ops.mesh.primitive_cylinder_add(radius=thick, depth=d.length, location=(start + end) / 2)
        o = bpy.context.active_object
        o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
        objs.append(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    gl = bpy.context.active_object
    gl.name = P["name"] + "_glasses"
    mat = bpy.data.materials.new("glasses_metal")
    mat.use_nodes = True
    b = mat.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*g.get("color", [0.7, 0.58, 0.4]), 1)
    b.inputs["Metallic"].default_value = g.get("metallic", 0.8)
    b.inputs["Roughness"].default_value = 0.4
    gl.data.materials.append(mat)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # rigid-skin to the head bone so it survives glTF export as part of the skinned set
    vg = gl.vertex_groups.new(name=head_bone)
    vg.add(list(range(len(gl.data.vertices))), 1.0, "REPLACE")
    gl.parent = rig
    mod = gl.modifiers.new("Armature", "ARMATURE")
    mod.object = rig
    return gl


def make_mask(P, basemesh, rig, face_pts):
    """Cloth face mask: a grid shrink-wrapped from the front onto the lower face, rigid with the head bone."""
    from mathutils.bvhtree import BVHTree
    g = P.get("mask")
    if not g:
        return None
    mw, me = basemesh.matrix_world, basemesh.data
    gi = basemesh.vertex_groups["body"].index
    ok = [any(q.group == gi and q.weight > 0.5 for q in v.groups) for v in me.vertices]
    vs = [mw @ v.co for v in me.vertices]
    bvh = BVHTree.FromPolygons(vs, [tuple(p.vertices) for p in me.polygons if all(ok[i] for i in p.vertices)])
    eye = (face_pts["eye_l"] + face_pts["eye_r"]) / 2
    top, bot, nu, nv = eye.z - 0.018, eye.z - 0.118, 25, 15
    cy = eye.y + 0.075
    R = [[0.0] * nu for _ in range(nv)]
    for j in range(nv):
        z = top + (bot - top) * j / (nv - 1)
        for i in range(nu):
            a = math.radians(-76 + 152 * i / (nu - 1))
            d = Vector((math.sin(a), -math.cos(a), 0))
            hit = bvh.ray_cast(Vector((0, cy, z)) + d * 0.3, -d, 0.3)
            R[j][i] = 0.3 - hit[3] if hit[0] else 0.075
    for _ in range(3):                                     # cloth spans the hollows beside the nose and under the lip
        R = [[max(R[j][i], (R[j][max(0, i - 1)] + R[j][min(nu - 1, i + 1)] + R[max(0, j - 1)][i] + R[min(nv - 1, j + 1)][i]) / 4)
              for i in range(nu)] for j in range(nv)]
    verts, faces = [], []
    for j in range(nv):
        for i in range(nu):
            u = abs(i / (nu - 1) * 2 - 1)
            z0 = top - 0.012 * u ** 2 + 0.006 * (1 - u) ** 2
            z1 = bot + 0.026 * u ** 2
            t = j / (nv - 1)
            z = z0 + (z1 - z0) * t
            a = math.radians(-76 + 152 * i / (nu - 1))
            r = R[j][i] + 0.004
            verts.append((math.sin(a) * r, cy - math.cos(a) * r, z))
    for j in range(nv - 1):
        for i in range(nu - 1):
            k = j * nu + i
            faces.append((k, k + nu, k + nu + 1, k + 1))
    m = bpy.data.meshes.new(P["name"] + "_mask")
    m.from_pydata(verts, [], faces)
    for p in m.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(P["name"] + "_mask", m)
    bpy.context.scene.collection.objects.link(o)
    mat = bpy.data.materials.new("face_mask")
    mat.use_nodes = True
    b = mat.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*g.get("color", [0.02, 0.02, 0.02]), 1)
    b.inputs["Roughness"].default_value = 0.9
    m.materials.append(mat)
    vg = o.vertex_groups.new(name="head")
    vg.add(list(range(len(verts))), 1.0, "REPLACE")
    o.parent = rig
    o.modifiers.new("Armature", "ARMATURE").object = rig
    return o


def eye_centres(meshes):
    for o in meshes:
        if ObjectService.get_object_type(o) == "Eyes":
            dg = bpy.context.evaluated_depsgraph_get()
            ev = o.evaluated_get(dg)
            vs = [ev.matrix_world @ v.co for v in ev.data.vertices]
            cx = sum(v.x for v in vs) / len(vs)
            left = [v for v in vs if v.x > cx]
            right = [v for v in vs if v.x < cx]
            c = lambda pts: sum(pts, Vector()) / len(pts)
            return {"eye_l": c(left), "eye_r": c(right)}
    return None


# ---------------------------------------------------------------------------- main
def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    ap = argparse.ArgumentParser()
    ap.add_argument("--params")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--no-anim", action="store_true")
    ap.add_argument("--face-photo")
    ap.add_argument("--save-blend", action="store_true")
    a = ap.parse_args(argv)
    a.out_dir = os.path.abspath(a.out_dir)   # Blender image saves silently fail on relative paths
    P = json.loads(json.dumps(DEFAULT))
    if a.params:
        user = json.load(open(a.params, encoding="utf-8"))
        for k, v in user.items():
            if isinstance(v, dict) and isinstance(P.get(k), dict) and k != "animations":
                P[k].update(v)
            else:
                P[k] = v
    os.makedirs(a.out_dir, exist_ok=True)
    t0 = time.perf_counter()
    bpy.ops.wm.read_factory_settings(use_empty=False)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)

    basemesh, rig = build_human(P)
    log("human", seconds=round(time.perf_counter() - t0, 1))
    # bake shape keys so the body is a plain skinned mesh for export
    TargetService.bake_targets(basemesh)
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and (o.parent in (rig, basemesh))]
    tint_hair(P, meshes, a.out_dir)

    # exact real-world height (MakeHuman height macro is only approximate)
    # measure the bare body ("body" vertex group, no modifiers): clothes/hair add delete
    # masks that hide the feet and scalp and would make the figure look ~15 cm short
    bpy.context.view_layer.update()
    gi = basemesh.vertex_groups["body"].index
    mw = basemesh.matrix_world
    zs = [(mw @ v.co).z for v in basemesh.data.vertices if any(g.group == gi and g.weight > 0.5 for g in v.groups)]
    h = max(zs) - min(zs)
    s = P["height_m"] / h
    rig.scale = (s, s, s)
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for o in meshes:  # children inherited scale via parent; apply on them too
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    # feet on the ground: move the rig (meshes follow as children), then apply
    bpy.context.view_layer.update()
    zmin = min((basemesh.matrix_world @ v.co).z for v in basemesh.data.vertices
               if any(g.group == gi and g.weight > 0.5 for g in v.groups))
    rig.location.z -= zmin
    bpy.context.view_layer.update()
    for o in [rig] + meshes:
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    log("height", raw_m=round(h, 3), scale=round(s, 4), ground_shift=round(-zmin, 3))

    face_pts = eye_centres(meshes)
    if P.get("fringe_drop") and face_pts:
        for o in meshes:
            if ObjectService.get_object_type(o) == "Hair":
                log("fringe", moved=lengthen_fringe(o, face_pts, P["fringe_drop"], P.get("fringe_width", 0.085)))
    if P.get("recede") and face_pts:
        R = P["recede"]
        for o in meshes:
            if ObjectService.get_object_type(o) == "Hair":
                log("recede", moved=recede_hairline(o, face_pts, R.get("deg", 10), R.get("temple_deg", 8)))
    if P.get("nape_trim") and face_pts:
        T = P["nape_trim"]
        for o in meshes:
            if ObjectService.get_object_type(o) == "Hair":
                log("nape", moved=trim_nape(o, face_pts, T.get("keep", 0.4), T.get("behind", 0.05), T.get("level", 0.0)))

    # ---- re-texturing (before any rest-pose change: rules use A-pose world positions)
    import retexture
    tex_info = {}
    if P.get("uniform"):
        U = dict(P["uniform"])
        bpy.context.view_layer.update()
        U.setdefault("neck_base", list(rig.matrix_world @ rig.data.bones["neck_01"].head_local))
        suit_o = next((o for o in meshes if o.name.endswith(U["asset"])), None)
        if suit_o is not None and "back_collar_z" not in U:
            nbv = U["neck_base"]
            back_top = max(((suit_o.matrix_world @ v.co).z for v in suit_o.data.vertices
                            if (suit_o.matrix_world @ v.co).y > nbv[1] + 0.03 and abs((suit_o.matrix_world @ v.co).x) < 0.04),
                           default=None)
            if back_top is not None:
                U["back_collar_z"] = back_top - U.get("back_collar_height", 0.045)
        for o in list(meshes):
            if o.name.endswith(U["asset"]):
                FT = P.get("flatten_torso", {})
                if FT is not False:
                    log("flatten_torso", **flatten_torso(o, basemesh, FT.get("z_lo", P["height_m"] * 0.52),
                                                         U["neck_base"][2] - FT.get("below_neck", 0.035),
                                                         FT.get("g0", 0.006), FT.get("k", 0.15), FT.get("half_x", 0.14)))
                if P.get("shirt_hem_z"):
                    retexture.classify_islands(o, 0.0, P["height_m"], U.get("shirt_min_z", 0.5))
                    log("shirt_lengthen", by=lengthen_shirt(o, P["shirt_hem_z"]))
                BP = P.get("body_photo")
                if BP and U.get("patch_box"):   # put the painted thigh patch where the photo's patch will land
                    kp = {k: tuple(v) for k, v in BP["keypoints"].items()}
                    retexture.pose_to_photo(rig, kp)
                    Mf, _ = retexture.fit_body(rig, kp, P["height_m"] + BP.get("hair_above_scalp", 0.02))
                    retexture.reset_pose(rig)
                    r0, r1 = BP.get("patch_rows", [893, 922])
                    zz = sorted((r - float(Mf[2, 1])) / float(Mf[1, 1]) / P["height_m"] for r in (r0, r1))
                    U["patch_box"] = dict(U["patch_box"], z=zz)
                    log("patch", z=[round(z, 3) for z in zz])
                tex_info["uniform"] = retexture.recolor_uniform(o, basemesh, U, a.out_dir)
                if BP:
                    BP = dict(BP, _neck_base=U["neck_base"])
                    tex_info["body_photo"] = project_clothes_from_photo(BP, rig, basemesh, o, meshes, a.out_dir)
                if U.get("collar_3d", True):
                    c, nf = make_collar(o, U["neck_base"], U.get("collar_radius", 0.118) + U.get("trim_width", 0.008),
                                        U.get("collar_drop", 0.09),
                                        back_radius=U.get("collar_back_radius", 0.08) + U.get("trim_width", 0.008),
                                        back_z=(U["back_collar_z"] - U.get("trim_width", 0.008)) if "back_collar_z" in U else None)
                    meshes.append(c)
                    log("collar", faces=nf)
                log("tuck", **tuck_trousers(o, basemesh))
                break
    face = P.get("face")
    if face and (a.face_photo or face.get("photo")):
        eyes = next(o for o in meshes if ObjectService.get_object_type(o) == "Eyes")
        tex_info["face"] = retexture.project_face(
            basemesh, eyes, a.face_photo or face["photo"], face["landmarks"], a.out_dir,
            skin_sample_px=face.get("skin_boxes"), tint_strength=face.get("tint_strength", 1.0),
            gain=face.get("gain", 1.0), ellipse=face.get("ellipse"), top_cut=face.get("top_cut"),
            fit_points=face.get("fit_points", ["eye_l", "eye_r", "mouth"]), delight=face.get("delight", 0.0),
            tone_match=face.get("tone_match", 0.9), feather=face.get("feather", 0.45), strength=face.get("strength", 1.0),
            bottom_cut=face.get("bottom_cut"))
    log("retexture", **{k: (v if isinstance(v, str) else {kk: vv for kk, vv in v.items() if kk != "landmarks_3d"})
                        for k, v in tex_info.items()})

    clips = {}
    if not a.no_anim:
        src, ual_objs = import_ual()
        # match the source skeleton height to ours so root motion/bob scale correctly
        sh = (src.matrix_world @ src.data.bones["DEF-head"].tail_local).z
        th = (rig.matrix_world @ rig.data.bones["head"].tail_local).z
        align_rest(src, rig, BONE_MAP)
        log("rest_aligned")
        for clip, ual_name in P["animations"].items():
            act = ual_action(ual_name)
            if act is None:
                log("missing_clip", clip=clip, source=ual_name)
                continue
            pz = P.get("posture", {})
            tl = posture_tilts(pz, pz.get("weights", {}).get(clip, pz.get("default_weight", 1.0)))
            clips[clip] = round(retarget(src, rig, act, BONE_MAP, clip, th / sh, tl), 2)
            log("clip", clip=clip, seconds=clips[clip])
        for o in ual_objs:
            bpy.data.objects.remove(o, do_unlink=True)
        for act in list(bpy.data.actions):
            if act.name not in clips:
                bpy.data.actions.remove(act)

    rig.data.pose_position = "REST"
    bpy.context.view_layer.update()
    face_pts = eye_centres([o for o in bpy.data.objects if o.type == "MESH"])  # after any rest change
    log("eyes", **{k: [round(x, 4) for x in v] for k, v in (face_pts or {}).items()})
    if face_pts:
        make_glasses(P, "head", rig, face_pts)
        make_mask(P, basemesh, rig, face_pts)
    rig.data.pose_position = "POSE"

    for path, img in P.get("texture_overrides", {}).items():
        for im in bpy.data.images:
            if path.lower() in im.name.lower():
                im.filepath = img
                im.reload()

    finalize_materials([o for o in bpy.data.objects if o.type == "MESH"])
    tex_sizes = shrink_textures(P.get("texture_max", 1024), {"skin_face": P.get("face_texture_size", 2048)})
    log("textures", **tex_sizes)
    unskinned = [o.name for o in bpy.data.objects if o.type == "MESH" and
                 not any(m.type == "ARMATURE" and m.object == rig for m in o.modifiers)]
    if unskinned:
        log("warn_unskinned", objects=unskinned)

    # stats + export
    tris = 0
    dg = bpy.context.evaluated_depsgraph_get()
    for o in bpy.data.objects:
        if o.type == "MESH":
            ev = o.evaluated_get(dg)
            tris += sum(len(p.vertices) - 2 for p in ev.data.polygons)
    bpy.ops.object.select_all(action="DESELECT")
    for o in bpy.data.objects:
        o.select_set(o is rig or (o.type == "MESH" and o.parent in (rig, basemesh) and o.name.startswith(P["name"])))
    glb = os.path.join(a.out_dir, P["name"] + ".glb")
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_apply=True,
                              export_yup=True, export_animations=True, export_animation_mode="NLA_TRACKS",
                              export_image_format="WEBP", export_image_quality=88, export_def_bones=True)
    if a.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.out_dir, P["name"] + ".blend"))
    info = {"glb": glb, "bytes": os.path.getsize(glb), "triangles": tris, "clips": clips, "textures": tex_info,
            "seconds": round(time.perf_counter() - t0, 1), "params": P}
    json.dump(info, open(os.path.join(a.out_dir, P["name"] + "_build.json"), "w"), indent=1)
    log("done", triangles=tris, bytes=info["bytes"], seconds=info["seconds"])


if __name__ == "__main__":
  try:
    main()
  except Exception as e:
      import traceback
      traceback.print_exc()
      log("error", error=f"{type(e).__name__}: {e}")
      sys.exit(1)
