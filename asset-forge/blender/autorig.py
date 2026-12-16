"""Geometry-driven humanoid auto-rig for single-image generated characters.

Assumes the mesh is upright (Blender Z-up), feet at z=0, centred, facing -Y, which is what
process_mesh.place() produces from a glTF (+Z forward) model.

1. Joint estimation from horizontal slices of the mesh:
   - crotch  = highest z where the gap between the legs closes (fallback 0.47 H)
   - neck    = narrowest central slice between 0.70 H and 0.93 H
   - hands   = farthest vertex from the shoulder on each side, above the knees
   Works for arms-down, A-pose and T-pose photos; proportions fall back to an 7.5-head
   human when a measurement is implausible (skirts, long coats, chibi heads).
2. Mixamo-style bone names (Hips, Spine, LeftArm, ...) so Mixamo/Three.js retarget maps
   are trivial (strip the "mixamorig" prefix).
3. Skin weights: Blender bone-heat (ARMATURE_AUTO); vertices it leaves unweighted get
   inverse-distance weights to the nearest bone segments.
4. Procedural Idle / Walk / Run actions authored in world space (target bone directions),
   so they work whatever the rest pose was.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

BONES = [
    # name, parent
    ("Hips", None), ("Spine", "Hips"), ("Spine1", "Spine"), ("Spine2", "Spine1"),
    ("Neck", "Spine2"), ("Head", "Neck"),
    ("LeftShoulder", "Spine2"), ("LeftArm", "LeftShoulder"), ("LeftForeArm", "LeftArm"), ("LeftHand", "LeftForeArm"),
    ("RightShoulder", "Spine2"), ("RightArm", "RightShoulder"), ("RightForeArm", "RightArm"), ("RightHand", "RightForeArm"),
    ("LeftUpLeg", "Hips"), ("LeftLeg", "LeftUpLeg"), ("LeftFoot", "LeftLeg"), ("LeftToeBase", "LeftFoot"),
    ("RightUpLeg", "Hips"), ("RightLeg", "RightUpLeg"), ("RightFoot", "RightLeg"), ("RightToeBase", "RightFoot"),
]


def _verts(obj):
    n = len(obj.data.vertices)
    co = np.empty(n * 3, dtype=np.float64)
    obj.data.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    mw = np.array(obj.matrix_world)
    return co @ mw[:3, :3].T + mw[:3, 3]


_EDGES = None


def _slice(v, z, half=None):
    """Cross-section of the surface at height z: points where mesh edges cross the plane.
    Unlike a vertex band this does not depend on mesh density (decimated meshes are sparse)."""
    a, b = v[_EDGES[:, 0]], v[_EDGES[:, 1]]
    m = (a[:, 2] - z) * (b[:, 2] - z) < 0
    a, b = a[m], b[m]
    t = (z - a[:, 2]) / (b[:, 2] - a[:, 2])
    return a + (b - a) * t[:, None]


def _edges(obj):
    n = len(obj.data.edges)
    e = np.empty(n * 2, dtype=np.int64)
    obj.data.edges.foreach_get("vertices", e)
    return e.reshape(-1, 2)


def estimate_joints(v):
    H = float(v[:, 2].max())
    band = 0.008 * H
    notes = []

    # body centre line from the head (arms/bags can make the bbox asymmetric)
    top = v[v[:, 2] > 0.9 * H]
    cx = float(np.median(top[:, 0])) if len(top) > 10 else 0.0
    v = v.copy()
    v[:, 0] -= cx

    # neck: narrowest slice in the upper body (search low enough for big-head/chibi styles)
    widths = []
    for z in np.linspace(0.50 * H, 0.95 * H, 91):
        s = _slice(v, z, band)
        s = s[np.abs(s[:, 0]) < 0.16 * H]
        if len(s) < 8:
            widths.append((z, 1e9))
            continue
        widths.append((float(z), float(np.percentile(s[:, 0], 97) - np.percentile(s[:, 0], 3))))
    # head width = widest slice in the top 15%; neck = narrowest point below the head
    head_w = max(w for z, w in widths if z > 0.85 * H and w < 1e9) if any(z > 0.85 * H and w < 1e9 for z, w in widths) else 0.1 * H
    cands = [(w, z) for z, w in widths if z < 0.93 * H]
    best, neck = min(cands) if cands else (1e9, 0.82 * H)
    head_len = H - neck
    if not (0.09 * H < head_len < 0.48 * H) or best > 0.9 * head_w:
        notes.append(f"neck at {neck / H:.2f}H implausible -> 0.82H")
        neck = 0.82 * H
    stylised = head_len > 0.22 * H  # realistic adults ~0.13 H (7.5 heads)

    # crotch: scan DOWN from the waist; first z where the centre line becomes empty (the
    # legs separate). Scanning up from the feet fails when the feet/shoes touch.
    crotch = None
    hi = neck - 0.25 * neck if not stylised else neck - 0.1 * H
    for z in np.linspace(hi, 0.12 * H, 90):
        s = _slice(v, z, band)
        if len(s) and not np.any(np.abs(s[:, 0]) < 0.008 * H):
            crotch = float(z) + band
            break
    if crotch is None or crotch < 0.12 * H:
        notes.append("crotch not found (skirt/coat?) -> proportional")
        crotch = (0.46 if not stylised else 0.30) * H
    elif not stylised and not (0.40 * H <= crotch <= 0.53 * H):
        # realistic inseam is very stable (~0.45-0.48 H); generated trousers often fuse
        # at the knees, which makes the gap scan stop too low
        notes.append(f"crotch at {crotch / H:.2f}H implausible for adult proportions -> 0.46H")
        crotch = 0.46 * H

    # lateral extent of the legs at knee height (hands are never there): used to keep the
    # hand search from picking the thighs
    leg_outer = 0.0
    for zz in np.linspace(0.22 * H, min(0.34 * H, crotch - 0.1 * H), 7):
        kn = _slice(v, zz)
        kn = kn[np.abs(kn[:, 0]) < 1.6 * head_w]
        if len(kn):
            leg_outer = max(leg_outer, float(np.percentile(np.abs(kn[:, 0]), 99)))
    leg_outer = (leg_outer or 0.1 * H) + 0.02 * H

    def ymid(x, z, r):
        near = v[(np.abs(v[:, 0] - x) < r) & (np.abs(v[:, 2] - z) < r)]
        return float(np.median(near[:, 1])) if len(near) else float(np.median(v[:, 1]))

    shoulder_z = neck - 0.045 * H if not stylised else neck - 0.03 * H
    # shoulder joint ~ 1.0-1.2 head widths from the centre line (realistic), less for chibi
    s = _slice(v, shoulder_z - 0.03 * H, band * 2)
    s = s[np.abs(s[:, 0]) < 1.6 * head_w]
    half_w = float(np.percentile(np.abs(s[:, 0]), 98)) if len(s) else head_w
    sx = min(0.75 * half_w, 1.1 * head_w)

    J = {}
    hip_z = crotch + 0.035 * H
    J["Hips"] = (0.0, ymid(0, hip_z, 0.05 * H), hip_z)
    J["Spine"] = (0.0, ymid(0, hip_z + 0.07 * H, 0.05 * H), hip_z + 0.07 * H)
    chest = hip_z + 0.55 * (neck - hip_z)
    J["Spine1"] = (0.0, ymid(0, chest, 0.05 * H), chest)
    J["Spine2"] = (0.0, ymid(0, chest + 0.12 * H, 0.05 * H), (chest + neck) / 2 + 0.02 * H)
    J["Neck"] = (0.0, ymid(0, neck, 0.03 * H), neck)
    J["Head"] = (0.0, ymid(0, neck + 0.04 * H, 0.04 * H), neck + 0.04 * H)
    J["HeadTop"] = (0.0, J["Head"][1], H)

    for side, sgn in (("Left", 1.0), ("Right", -1.0)):
        sh = np.array([sgn * sx, ymid(sgn * sx, shoulder_z, 0.04 * H), shoulder_z])
        J[f"{side}Shoulder"] = (sgn * 0.02 * H, J["Spine2"][1], shoulder_z + 0.005 * H)
        J[f"{side}Arm"] = tuple(sh)
        # hand tip = farthest point from the shoulder on that side, above the knees
        zmin = crotch - 0.1 * H if not stylised else 0.5 * crotch
        cand = v[(sgn * v[:, 0] > max(sx * 0.7, leg_outer)) & (v[:, 2] > zmin) & (v[:, 2] < neck)]
        if len(cand):
            # lateral reach dominates (A/T pose), drop below the shoulder breaks ties
            # (arms down); pure "farthest point" confuses an A-pose hand with the hip
            score = sgn * cand[:, 0] + 0.3 * (shoulder_z - cand[:, 2])
            tip = cand[int(np.argmax(score))]
            arm_len = float(np.linalg.norm(tip - sh))
        else:
            tip, arm_len = None, 0
        lo, hi_len = (0.15, 0.45) if stylised else (0.25, 0.55)
        if tip is None or not (lo * H < arm_len < hi_len * H):
            notes.append(f"{side} hand not found -> arms-down proportions")
            tip = np.array([sgn * (sx + 0.02 * H), sh[1], 0.9 * crotch])
        vec = tip - sh
        J[f"{side}ForeArm"] = tuple(sh + vec * 0.45)
        J[f"{side}Hand"] = tuple(sh + vec * 0.83)
        J[f"{side}HandEnd"] = tuple(tip)

        legs = _slice(v, crotch - 0.03 * H, band)
        legs = legs[(sgn * legs[:, 0] > 0) & (np.abs(legs[:, 0]) < 0.16 * H)]
        hx = float(np.median(legs[:, 0])) if len(legs) > 5 else sgn * 0.055 * H
        feet = v[(v[:, 2] < 0.06 * H) & (sgn * v[:, 0] > 0)]
        fx = float(np.median(feet[:, 0])) if len(feet) > 5 else hx
        ankle_z = 0.045 * H
        J[f"{side}UpLeg"] = (hx, J["Hips"][1], crotch - 0.01 * H)
        J[f"{side}Leg"] = ((hx + fx) / 2, ymid((hx + fx) / 2, 0.27 * H, 0.04 * H) - 0.01 * H, (crotch + ankle_z) / 2)
        J[f"{side}Foot"] = (fx, ymid(fx, ankle_z, 0.04 * H) + 0.01 * H, ankle_z)
        toe_y = float(feet[:, 1].min()) if len(feet) > 5 else J[f"{side}Foot"][1] - 0.08 * H
        J[f"{side}ToeBase"] = (fx, (J[f"{side}Foot"][1] + toe_y) / 2 - 0.02 * H, 0.012 * H)
        J[f"{side}ToeEnd"] = (fx, toe_y, 0.01 * H)
    J = {k: (float(p[0]) + cx, float(p[1]), float(p[2])) for k, p in J.items()}
    return J, {"height": H, "crotch_ratio": round(crotch / H, 3), "neck_ratio": round(neck / H, 3),
               "shoulder_x": round(sx, 3), "head_width": round(head_w, 3), "stylised": bool(stylised),
               "notes": notes}


TAILS = {
    "Hips": "Spine", "Spine": "Spine1", "Spine1": "Spine2", "Spine2": "Neck", "Neck": "Head", "Head": "HeadTop",
}
for s in ("Left", "Right"):
    TAILS.update({f"{s}Shoulder": f"{s}Arm", f"{s}Arm": f"{s}ForeArm", f"{s}ForeArm": f"{s}Hand",
                  f"{s}Hand": f"{s}HandEnd", f"{s}UpLeg": f"{s}Leg", f"{s}Leg": f"{s}Foot",
                  f"{s}Foot": f"{s}ToeBase", f"{s}ToeBase": f"{s}ToeEnd"})


def build_armature(J):
    arm_data = bpy.data.armatures.new("Armature")
    arm = bpy.data.objects.new("Armature", arm_data)
    bpy.context.collection.objects.link(arm)
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    for name, parent in BONES:
        b = eb.new(name)
        b.head = Vector(J[name])
        b.tail = Vector(J[TAILS[name]])
        if (b.tail - b.head).length < 1e-4:
            b.tail = b.head + Vector((0, 0, 0.02))
        if parent:
            b.parent = eb[parent]
            b.use_connect = name not in ("LeftShoulder", "RightShoulder", "LeftUpLeg", "RightUpLeg", "Spine")
        # consistent roll: Z axis points forward (-Y world) for every bone
        b.align_roll(Vector((0, -1, 0)))
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def skin(mesh, arm):
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    method = "bone_heat"
    try:
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    except RuntimeError:
        method = "distance"
        bpy.ops.object.parent_set(type="ARMATURE_NAME")
    v = _verts(mesh)
    n = len(v)
    groups = {vg.index: vg.name for vg in mesh.vertex_groups}
    weighted = np.zeros(n, dtype=bool)
    for vert in mesh.data.vertices:
        if any(g.weight > 1e-4 for g in vert.groups):
            weighted[vert.index] = True
    unweighted = int((~weighted).sum())
    if unweighted:
        # inverse-distance fallback for the vertices bone heat could not reach
        segs = []
        for b in arm.data.bones:
            h = np.array(arm.matrix_world @ b.head_local)
            t = np.array(arm.matrix_world @ b.tail_local)
            segs.append((b.name, h, t))
        idx = np.nonzero(~weighted)[0]
        P = v[idx]
        D = []
        for _, h, t in segs:
            ab = t - h
            tt = np.clip(((P - h) @ ab) / max(ab @ ab, 1e-9), 0, 1)
            D.append(np.linalg.norm(P - (h + tt[:, None] * ab), axis=1))
        D = np.stack(D, 1)
        order = np.argsort(D, 1)[:, :2]
        for row, vi in enumerate(idx):
            d = D[row, order[row]] + 1e-4
            w = (1 / d ** 4) / (1 / d ** 4).sum()
            for k, bi in enumerate(order[row]):
                name = segs[bi][0]
                vg = mesh.vertex_groups.get(name) or mesh.vertex_groups.new(name=name)
                vg.add([int(vi)], float(w[k]), "REPLACE")
    # limit to 4 influences (glTF / three.js) and normalise
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    return method, unweighted, n


# ----------------------------------------------------------------- procedural animation
def _set_dir(arm, pb, direction):
    """Rotate pose bone pb (armature space) so its head->tail points along direction."""
    rest = pb.bone.matrix_local.to_3x3()
    rest_dir = (pb.bone.tail_local - pb.bone.head_local).normalized()
    q = rest_dir.rotation_difference(Vector(direction).normalized())
    head = pb.head.copy()  # posed head (follows parent)
    m = (q.to_matrix() @ rest).to_4x4()
    m.translation = head
    pb.matrix = m
    bpy.context.view_layer.update()


def _rest_dir(arm, name):
    b = arm.data.bones[name]
    return (b.tail_local - b.head_local).normalized()


def _rot_x(vec, ang):
    return Matrix.Rotation(ang, 3, "X") @ Vector(vec)


CHAIN = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head",
         "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightShoulder", "RightArm", "RightForeArm", "RightHand",
         "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"]


def _pose_frame(arm, f, spec):
    pbs = arm.pose.bones
    for pb in pbs:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion()
        pb.location = Vector()
    bpy.context.view_layer.update()
    for name in CHAIN:
        pb = pbs[name]
        if name in spec:
            _set_dir(arm, pb, spec[name])
        else:  # keep rest orientation in world space (feet flat, hands straight)
            if name in ("LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase", "LeftHand", "RightHand", "Head"):
                d = spec.get("_keep_" + name)
                _set_dir(arm, pb, d if d is not None else _rest_dir(arm, name))
    if "_hips_z" in spec:
        pbs["Hips"].location = Vector((0, spec["_hips_z"], 0))  # bone local Y == world up for Hips
    for name in CHAIN:
        pb = pbs[name]
        pb.keyframe_insert("rotation_quaternion", frame=f)
    pbs["Hips"].keyframe_insert("location", frame=f)


def make_actions(arm, fps=30):
    bpy.context.scene.render.fps = fps
    arm.animation_data_create()
    down = Vector((0, 0, -1))
    up = Vector((0, 0, 1))
    clips = {}

    def arm_dir(sgn, swing, spread=math.radians(9)):
        d = Vector((sgn * math.sin(spread), 0, -math.cos(spread)))
        return _rot_x(d, swing)

    def leg_dir(angle):  # +angle = foot forward (-Y)
        return Vector((0, -math.sin(angle), -math.cos(angle)))

    def make(name, frames, fn):
        act = bpy.data.actions.new(name)
        arm.animation_data.action = act
        for f in range(frames + 1):
            _pose_frame(arm, f, fn(2 * math.pi * f / frames))
        act.use_fake_user = True
        track = arm.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, act)
        arm.animation_data.action = None
        clips[name] = frames / fps

    def idle(p):
        b = math.radians(1.2) * math.sin(p)
        return {
            "Spine1": _rot_x(up, b), "Neck": up, "Head": up,
            "LeftArm": arm_dir(1, math.radians(2) * math.sin(p)), "RightArm": arm_dir(-1, math.radians(2) * math.sin(p)),
            "LeftForeArm": arm_dir(1, -math.radians(8)), "RightForeArm": arm_dir(-1, -math.radians(8)),
            "LeftUpLeg": down, "RightUpLeg": down, "LeftLeg": down, "RightLeg": down,
            "_hips_z": 0.003 * math.sin(p),
        }

    def gait(amp_leg, amp_arm, knee, lean, bob):
        def fn(p):
            a = amp_leg * math.sin(p)
            spec = {
                "Spine": _rot_x(up, -lean), "Spine1": up if lean == 0 else _rot_x(up, -lean),
                "Neck": up, "Head": up,
                "LeftUpLeg": leg_dir(a), "RightUpLeg": leg_dir(-a),
                # knee flexes while the leg swings through (forward phase)
                "LeftLeg": leg_dir(a - knee * max(0.0, math.sin(p + math.pi / 2)) - math.radians(4)),
                "RightLeg": leg_dir(-a - knee * max(0.0, math.sin(p - math.pi / 2)) - math.radians(4)),
                "LeftArm": arm_dir(1, amp_arm * math.sin(p)), "RightArm": arm_dir(-1, -amp_arm * math.sin(p)),
                "LeftForeArm": arm_dir(1, amp_arm * math.sin(p) - math.radians(20 if amp_arm < 0.6 else 70)),
                "RightForeArm": arm_dir(-1, -amp_arm * math.sin(p) - math.radians(20 if amp_arm < 0.6 else 70)),
                "_hips_z": bob * abs(math.cos(p)),
            }
            return spec
        return fn

    make("Idle", 90, idle)
    make("Walk", 32, gait(math.radians(24), math.radians(22), math.radians(45), 0.0, 0.02))
    make("Run", 20, gait(math.radians(38), math.radians(55), math.radians(90), math.radians(10), 0.04))
    # rest pose stays as authored; three.js plays clips by name
    for pb in arm.pose.bones:
        pb.rotation_quaternion = Quaternion()
        pb.location = Vector()
    return clips


def rig(mesh):
    global _EDGES
    _EDGES = _edges(mesh)
    v = _verts(mesh)
    J, meta = estimate_joints(v)
    arm = build_armature(J)
    method, unweighted, n = skin(mesh, arm)
    clips = make_actions(arm)
    return {**meta, "weights": method, "fallback_weighted_verts": unweighted, "verts": n,
            "bones": len(BONES), "clips": clips,
            "joints": {k: [round(c, 3) for c in J[k]] for k in J}}
