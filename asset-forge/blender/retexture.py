"""Procedural re-texturing for MPFB characters (runs inside Blender).

* recolor_clothes(): bakes a new diffuse for an MPFB outfit from world-position / UV rules
  (e.g. school uniform: orange polo, blue collar + green trim, royal-blue track pants with
  white thigh patches). Keeps the asset's AO for fold shading; its normal map stays as is.
* project_face(): projects a frontal face photo onto the body skin texture through a
  4-landmark affine fit (eyes, nose tip, mouth), feathered by an ellipse + facing mask, and
  tints the whole skin to the photo's skin tone so neck/hands match.

Both write a full new texture (base texture copied first, so texels the bake cannot reach
keep their original colour) and swap it into the existing material's diffuse node.
"""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector


# ----------------------------------------------------------------- bake plumbing
def srgb_to_lin(c):
    c = np.asarray(c, float) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(c):
    c = np.clip(np.asarray(c, float), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255.0


def _cycles():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 1
    sc.cycles.use_denoising = False
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for dev in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = dev
            prefs.get_devices()
            if any(d.type == dev for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == dev
                sc.cycles.device = "GPU"
                return dev
        except TypeError:
            continue
    sc.cycles.device = "CPU"
    return "CPU"


def diffuse_nodes(obj):
    out = []
    for slot in obj.material_slots:
        m = slot.material
        if m and m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == "TEX_IMAGE" and n.name.startswith("diffuseTexture"):
                    out.append(n)
    return out


def image_by_prefix(obj, prefix):
    for slot in obj.material_slots:
        m = slot.material
        if m and m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == "TEX_IMAGE" and n.name.startswith(prefix) and n.image:
                    return n.image
    return None


def bake_emission(obj, build, base_img, name, out_dir, assign=True):
    """build(nodes, links) -> color socket. Bakes onto a copy of base_img, saves PNG,
    and replaces the diffuse image in all of obj's materials."""
    _cycles()
    w, h = base_img.size
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.colorspace_settings.name = "sRGB"
    px = np.empty(w * h * 4, np.float32)
    base_img.pixels.foreach_get(px)
    img.pixels.foreach_set(px)

    mat = bpy.data.materials.new(name + "_bake")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    col = build(nt.nodes, nt.links)
    em = nt.nodes.new("ShaderNodeEmission")
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(col, em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.nodes.active = tex

    saved = [s.material for s in obj.material_slots]
    muted = [m for m in obj.modifiers if m.type == "MASK" and m.show_render]
    for m in muted:
        m.show_render = m.show_viewport = False
    for s in obj.material_slots:
        s.material = mat
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.context.scene.render.bake.margin = 8
    bpy.ops.object.bake(type="EMIT", use_clear=False)
    for s, m in zip(obj.material_slots, saved):
        s.material = m
    for m in muted:
        m.show_render = m.show_viewport = True
    bpy.data.materials.remove(mat)

    if not assign:
        return img
    path = os.path.join(out_dir, name + ".png")
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    for n in diffuse_nodes(obj):
        n.image = img
    return path


def cut_alpha(obj, inside_build, out_dir, feather_px=0):
    """Bake a keep(1)/cut(0) mask with obj's UVs and write it into the alpha channel of obj's
    diffuse texture; the material then alpha-clips (glTF MASK). Gives pixel-exact openings
    (e.g. a V-neck) instead of jagged deleted faces."""
    base = image_by_prefix(obj, "diffuseTexture")
    m = bake_emission(obj, inside_build, base, "_mask", out_dir, assign=False)
    w, h = base.size
    a = np.empty(w * h * 4, np.float32)
    m.pixels.foreach_get(a)
    px = np.empty(w * h * 4, np.float32)
    base.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    px[:, 3] = a.reshape(-1, 4)[:, 0]
    base.pixels.foreach_set(px.ravel())
    base.save()
    bpy.data.images.remove(m)
    obj["forge_cutout"] = True
    return int((px[:, 3] < 0.5).sum())


# --------------------------------------------------------------- node helpers
class N:
    """Tiny node-graph builder."""

    def __init__(self, nodes, links):
        self.nodes, self.links = nodes, links

    def math(self, op, a, b=0.0, c=None):
        n = self.nodes.new("ShaderNodeMath")
        n.operation = op
        for i, v in enumerate((a, b) if c is None else (a, b, c)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                self.links.new(v, n.inputs[i])
        return n.outputs[0]

    def ramp(self, v, lo, hi):
        """smoothstep 0..1 as v goes lo -> hi (lo > hi allowed for inverted)."""
        n = self.nodes.new("ShaderNodeMapRange")
        n.interpolation_type = "SMOOTHSTEP"
        n.clamp = True
        self.links.new(v, n.inputs["Value"])
        n.inputs["From Min"].default_value = lo
        n.inputs["From Max"].default_value = hi
        return n.outputs["Result"]

    def mix(self, fac, a, b, blend="MIX"):
        n = self.nodes.new("ShaderNodeMix")
        n.data_type = "RGBA"
        n.blend_type = blend
        n.clamp_result = True
        for sock, v in ((n.inputs["Factor"], fac), (n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(v, (int, float)):
                sock.default_value = v
            elif isinstance(v, tuple):
                sock.default_value = v if len(v) == 4 else (*v, 1.0)
            else:
                self.links.new(v, sock)
        return n.outputs[2]

    def xyz(self, vec):
        n = self.nodes.new("ShaderNodeSeparateXYZ")
        self.links.new(vec, n.inputs[0])
        return n.outputs[0], n.outputs[1], n.outputs[2]

    def geometry(self):
        return self.nodes.new("ShaderNodeNewGeometry")

    def uv(self):
        return self.nodes.new("ShaderNodeTexCoord").outputs["UV"]

    def image(self, img, vec=None, extension="REPEAT", non_color=False):
        n = self.nodes.new("ShaderNodeTexImage")
        n.image = img
        n.extension = extension
        if non_color:
            img.colorspace_settings.name = "Non-Color"
        if vec is not None:
            self.links.new(vec, n.inputs["Vector"])
        return n.outputs["Color"]

    def band(self, v, lo, hi, feather):
        """1 inside [lo, hi], smooth falloff of width feather."""
        return self.math("MULTIPLY", self.ramp(v, lo - feather, lo), self.ramp(v, hi + feather, hi))

    def combine(self, x, y, z=0.0):
        n = self.nodes.new("ShaderNodeCombineXYZ")
        for i, v in enumerate((x, y, z)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                self.links.new(v, n.inputs[i])
        return n.outputs[0]


# --------------------------------------------------------------------- uniform
def body_z_landmarks(basemesh):
    """Rough world-space heights (m) from the body mesh: total height, crotch, neck."""
    mw = basemesh.matrix_world
    vs = np.array([tuple(mw @ v.co) for v in basemesh.data.vertices])
    gi = basemesh.vertex_groups["body"].index
    sel = np.array([any(g.group == gi and g.weight > 0.5 for g in v.groups) for v in basemesh.data.vertices])
    b = vs[sel]
    H = b[:, 2].max() - b[:, 2].min()
    return {"H": H, "zmin": b[:, 2].min()}


def classify_islands(obj, z0, H, split):
    """Face attribute forge_shirt = 1 for UV islands whose mean height is above split*H
    (shirt + sleeves), 0 for the rest (trousers)."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uvl = bm.loops.layers.uv.active
    bm.faces.ensure_lookup_table()
    parent = list(range(len(bm.faces)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for e in bm.edges:
        lf = e.link_faces
        if len(lf) != 2:
            continue
        a, b = lf
        def uvs(f):
            d = {}
            for l in f.loops:
                d[l.vert.index] = l[uvl].uv.copy()
            return d
        ua, ub = uvs(a), uvs(b)
        if all((ua[v.index] - ub[v.index]).length < 1e-5 for v in e.verts):
            ra, rb = find(a.index), find(b.index)
            if ra != rb:
                parent[ra] = rb
    mw = obj.matrix_world
    groups = {}
    for f in bm.faces:
        groups.setdefault(find(f.index), []).append(f)
    flag = [0.0] * len(bm.faces)
    for fs in groups.values():
        zf = sum(((mw @ f.calc_center_median()).z - z0) / H for f in fs) / len(fs)
        for f in fs:
            flag[f.index] = 1.0 if zf > split else 0.0
    bm.free()
    at = obj.data.attributes.get("forge_shirt") or obj.data.attributes.new("forge_shirt", "FLOAT", "FACE")
    at.data.foreach_set("value", flag)
    return len(groups)


def recolor_uniform(clothes_obj, basemesh, spec, out_dir):
    """spec keys (colors are sRGB 0..255):
       shirt, collar, trim, pants, patch,
       shirt_uv: [[u0,v0,u1,v1], ...] UV boxes that are shirt (rest is pants),
       collar_z: height (fraction of H) above which shirt becomes collar colour,
       trim_z:   [lo, hi] fraction-of-H band for the collar trim,
       patch:    {"z": [lo, hi], "x": [inner, outer], "front": -0.15} fraction-of-H thigh patch."""
    L = body_z_landmarks(basemesh)
    H, z0 = L["H"], L["zmin"]
    base = image_by_prefix(clothes_obj, "diffuseTexture")
    ao = image_by_prefix(clothes_obj, "aomapTexture")
    classify_islands(clothes_obj, z0, H, spec.get("shirt_min_z", 0.5))
    lin = lambda c: tuple(float(x) for x in srgb_to_lin(c)) + (1.0,)

    def build(nodes, links):
        n = N(nodes, links)
        g = n.geometry()
        px, py, pz = n.xyz(g.outputs["Position"])
        nx, ny, nz = n.xyz(g.outputs["Normal"])
        u, v, _ = n.xyz(n.uv())
        zf = n.math("DIVIDE", n.math("SUBTRACT", pz, z0), H)     # 0 at feet .. 1 at head top
        ax = n.math("DIVIDE", n.math("ABSOLUTE", px), H)
        attr = nodes.new("ShaderNodeAttribute")
        attr.attribute_type = "GEOMETRY"
        attr.attribute_name = "forge_shirt"
        shirt = attr.outputs["Fac"]
        col = n.mix(shirt, lin(spec["pants"]), lin(spec["shirt"]))
        # polo collar: ring around the neck base (3D distance), green trim on its outer edge
        nb = spec["neck_base"]
        vd = nodes.new("ShaderNodeVectorMath")
        vd.operation = "DISTANCE"
        links.new(g.outputs["Position"], vd.inputs[0])
        vd.inputs[1].default_value = tuple(nb)
        dist = vd.outputs["Value"]
        tw = spec.get("trim_width", 0.01)
        rf, rb = spec.get("collar_radius", 0.085), spec.get("collar_back_radius", 0.08)
        r = n.math("ADD", rf, n.math("MULTIPLY", rb - rf, n.ramp(py, nb[1] - 0.01, nb[1] + 0.01)))   # front -> back
        above = n.ramp(pz, nb[2] - spec.get("collar_drop", 0.07), nb[2] - spec.get("collar_drop", 0.07) + 0.004)
        rel = n.math("SUBTRACT", dist, r)                       # <0 inside the collar
        collar = n.math("MULTIPLY", n.math("MULTIPLY", shirt, above), n.ramp(rel, 0.002, 0.0))
        trim = n.math("MULTIPLY", n.math("MULTIPLY", shirt, above), n.band(rel, 0.0, tw, 0.002))
        bz = spec.get("back_collar_z")
        if bz is not None:   # back: a band below the neckline instead of the front ring
            back = n.ramp(py, nb[1] - 0.005, nb[1] + 0.025)
            bw = spec.get("back_collar_halfwidth", 0.085)
            nx_ = n.ramp(n.math("ABSOLUTE", px), bw + 0.004, bw)
            bcol = n.math("MULTIPLY", n.math("MULTIPLY", shirt, n.ramp(pz, bz - 0.002, bz)), nx_)
            btrim = n.math("MULTIPLY", n.math("MULTIPLY", shirt, n.band(pz, bz - tw, bz, 0.002)), nx_)
            collar = n.math("ADD", n.math("MULTIPLY", collar, n.math("SUBTRACT", 1.0, back)), n.math("MULTIPLY", bcol, back))
            trim = n.math("ADD", n.math("MULTIPLY", trim, n.math("SUBTRACT", 1.0, back)), n.math("MULTIPLY", btrim, back))
        col = n.mix(trim, col, lin(spec["trim"]))
        col = n.mix(collar, col, lin(spec["collar"]))
        # polo placket (two seams + buttons) and chest pocket outline, front only
        front = n.ramp(ny, -0.2, -0.45)
        pk = spec.get("placket")
        if pk:
            hw, top, bot = pk["half_width"], nb[2] + pk["top"], nb[2] + pk["bottom"]
            zr = n.band(pz, bot, top, 0.002)
            seam = n.math("MULTIPLY", n.band(n.math("ABSOLUTE", px), hw - 0.0015, hw + 0.0015, 0.001), zr)
            seam = n.math("MAXIMUM", seam, n.math("MULTIPLY", n.band(pz, bot - 0.0015, bot + 0.0015, 0.001),
                                                   n.ramp(n.math("ABSOLUTE", px), hw + 0.001, hw)))
            seam = n.math("MULTIPLY", n.math("MULTIPLY", seam, front), shirt)
            col = n.mix(n.math("MULTIPLY", seam, 0.55), col, (0.0, 0.0, 0.0, 1.0))
            for bz in pk.get("buttons", []):
                dxz = n.math("SQRT", n.math("ADD", n.math("MULTIPLY", px, px),
                                            n.math("MULTIPLY", n.math("SUBTRACT", pz, nb[2] + bz), n.math("SUBTRACT", pz, nb[2] + bz))))
                b = n.math("MULTIPLY", n.math("MULTIPLY", n.ramp(dxz, 0.0065, 0.0045), front), shirt)
                col = n.mix(b, col, lin(pk.get("button_color", [235, 232, 220])))
        po = spec.get("pocket")
        if po:
            x0, x1, z0p, z1p = po["x"][0], po["x"][1], nb[2] + po["z"][0], nb[2] + po["z"][1]
            outer = n.math("MULTIPLY", n.band(px, x0, x1, 0.001), n.band(pz, z0p, z1p, 0.001))
            inner = n.math("MULTIPLY", n.band(px, x0 + 0.003, x1 - 0.003, 0.001), n.band(pz, z0p + 0.003, z1p - 0.003, 0.001))
            line = n.math("MULTIPLY", n.math("MULTIPLY", n.math("SUBTRACT", outer, inner), front), shirt)
            col = n.mix(n.math("MULTIPLY", line, 0.5), col, (0.0, 0.0, 0.0, 1.0))
        # thigh patches (only on pants, front/side facing)
        p = spec.get("patch_box")
        if p:
            pm = n.math("MULTIPLY", n.band(zf, p["z"][0], p["z"][1], 0.002), n.band(ax, p["x"][0], p["x"][1], 0.002))
            pm = n.math("MULTIPLY", pm, n.ramp(ny, p.get("front", -0.1) + 0.1, p.get("front", -0.1)))
            pm = n.math("MULTIPLY", pm, n.math("SUBTRACT", 1.0, shirt))
            col = n.mix(pm, col, lin(spec["patch"]))
        if ao:
            a = n.image(ao, n.uv(), non_color=True)
            a = n.mix(0.65, (1, 1, 1, 1), a)        # soften AO
            col = n.mix(1.0, col, a, "MULTIPLY")
        return col

    return bake_emission(clothes_obj, build, base, clothes_obj.name.split(".")[-1] + "_uniform", out_dir)


# ----------------------------------------------------------------- face photo
def face_landmarks_3d(basemesh, eyes_obj):
    """World-space eye centres, nose tip and mouth centre of an MPFB body."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = eyes_obj.evaluated_get(dg)
    ev_vs = np.array([tuple(ev.matrix_world @ v.co) for v in ev.data.vertices])
    el = ev_vs[ev_vs[:, 0] > 0].mean(0)
    er = ev_vs[ev_vs[:, 0] < 0].mean(0)
    # a point on the front of each eyeball (pupil) is a better match for the photo
    el[1] = ev_vs[ev_vs[:, 0] > 0][:, 1].min()
    er[1] = ev_vs[ev_vs[:, 0] < 0][:, 1].min()
    me = basemesh.data
    mw = basemesh.matrix_world
    lips = [i for i, s in enumerate(basemesh.material_slots) if s.material and "lips" in s.material.name]
    lp = [mw @ me.vertices[vi].co for p in me.polygons if p.material_index in lips for vi in p.vertices]
    mouth = np.array(tuple(sum(lp, Vector()) / len(lp)))
    vs = np.array([tuple(mw @ v.co) for v in me.vertices])
    eye_z = (el[2] + er[2]) / 2
    cand = vs[(np.abs(vs[:, 0]) < 0.006) & (vs[:, 2] < eye_z) & (vs[:, 2] > mouth[2])]
    nose = cand[np.argmin(cand[:, 1])]
    return {"eye_l": el, "eye_r": er, "nose": nose, "mouth": mouth}


def fit_affine(src_xz, dst_px):
    A = np.hstack([src_xz, np.ones((len(src_xz), 1))])
    M, *_ = np.linalg.lstsq(A, dst_px, rcond=None)       # 3x2
    resid = A @ M - dst_px
    return M, float(np.sqrt((resid ** 2).sum(1)).max())


def _box_blur(a, r):
    """Separable box blur (radius r px) via cumulative sums, edges clamped. a: HxW float."""
    for ax in (0, 1):
        n = a.shape[ax]
        pad = [(0, 0), (0, 0)]
        pad[ax] = (r + 1, r)
        c = np.cumsum(np.pad(a, pad, mode="edge"), axis=ax)
        hi = np.take(c, np.arange(2 * r + 1, n + 2 * r + 1), axis=ax)
        lo = np.take(c, np.arange(0, n), axis=ax)
        a = (hi - lo) / (2 * r + 1)
    return a


def delight_photo(arr, lm_px, strength):
    """Cheap de-lighting: divide out the low-frequency luminance (key light, shadow side, flash
    falloff) around the face so the game's own lighting does the shading. Fine detail (eyes,
    brows, lips, nostrils) is above the blur scale and survives. arr: HxWx3 sRGB 0..255."""
    el, er = np.array(lm_px["eye_l"], float), np.array(lm_px["eye_r"], float)
    iod = np.linalg.norm(el - er)
    lin = srgb_to_lin(arr)
    lum = lin @ np.array([0.2126, 0.7152, 0.0722])
    r = max(4, int(iod * 0.3))
    low = _box_blur(_box_blur(lum, r), r)
    mo = np.array(lm_px["mouth"], float)
    cx, cy = (el + er + mo) / 3
    ys, xs = np.ogrid[:arr.shape[0], :arr.shape[1]]
    ring = ((xs - cx) ** 2 + (ys - cy) ** 2) < (iod * 0.9) ** 2
    target = np.median(low[ring])
    gain = (target / np.maximum(low, 1e-4)) ** strength
    gain = np.clip(gain, 0.4, 2.5)
    out = lin * gain[..., None]
    return lin_to_srgb(np.clip(out, 0, 1))


def match_tone(arr, lm_px, ellipse, target_lin, strength):
    """Make the photo's skin match the body's skin tone, so the pasted features do not read as a red/purple patch.
    Brightness: evened out gently around one overall gain (dark, noisy areas must not be blown up into blotches).
    Colour: rebuilt from the body's skin hue; of the photo only a small, smooth difference survives (redder lips)."""
    lin = srgb_to_lin(arr)
    W3 = np.array([0.2126, 0.7152, 0.0722])
    lum = lin @ W3
    cx, cy, rx, ry = ellipse
    ys, xs = np.ogrid[:arr.shape[0], :arr.shape[1]]
    inside = ((xs - cx) / rx) ** 2 + ((ys - cy) / ry) ** 2 < 1
    rg = lin[..., 0] / np.maximum(lin[..., 1], 1e-4)
    # hair, brows, nostrils and lips do not vote
    skin = inside & (lum > 0.4 * np.median(lum[inside])) & (rg < 1.35 * np.median(rg[inside]))
    iod = np.linalg.norm(np.array(lm_px["eye_l"], float) - np.array(lm_px["eye_r"], float))
    r = max(3, int(iod * 0.3))
    blur = lambda a: _box_blur(_box_blur(a, r), r)
    mean = lum[skin].mean()
    low = (blur(lum * skin) + mean * 0.05) / (blur(skin.astype(float)) + 0.05)
    t = np.asarray(target_lin, float)
    tl = t @ W3
    g0 = tl / mean
    L = lum * g0 * np.clip(mean / np.maximum(low, 1e-4), 0.75, 1.35) ** strength
    L *= tl / np.percentile(L[skin], 62)                                      # open cheek skin = body skin
    L = np.where(L < tl, tl * (np.maximum(L, 0) / tl) ** 0.8, tl + (L - tl) * 0.5)   # soften shadows and flash shine
    if iod < 90:                                                              # small photo crops are noisy
        L = 0.4 * L + 0.6 * _box_blur(L, 1)
    n = max(1, int(iod * 0.03))
    c = lin / np.maximum(lum, 1e-4)[..., None]
    c = np.stack([_box_blur(c[..., k], n) for k in range(3)], 2)
    rel = np.clip(c / np.median(c[skin], 0), 0.6, 1.6) ** (1 - 0.65 * strength)
    hue = t / tl * rel
    hue /= (hue @ W3)[..., None]
    return lin_to_srgb(np.clip(L[..., None] * hue, 0, 1))


def project_face(basemesh, eyes_obj, photo_path, lm_px, out_dir, *, ellipse=None, skin_sample_px=None,
                 tint_strength=1.0, gain=1.0, top_cut=None, fit_points=("eye_l", "eye_r", "mouth"), delight=0.0, tone_match=0.0,
                 feather=0.45, strength=1.0, bottom_cut=None):
    """lm_px: dict eye_l/eye_r/nose/mouth -> (x, y) pixel in the photo. eye_l = the
    character's left eye = right side of an un-mirrored frontal photo.
    ellipse: (cx, cy, rx, ry) in photo px for the blend mask (default from landmarks).
    skin_sample_px: list of (x0, y0, x1, y1) boxes of plain cheek skin in the photo."""
    # NOTE: expects an upright image (no EXIF rotation); Blender ignores EXIF orientation
    pimg = bpy.data.images.load(os.path.abspath(photo_path))
    pimg.colorspace_settings.name = "sRGB"
    W, Hh = pimg.size
    _p = np.empty(W * Hh * 4, np.float32)
    pimg.pixels.foreach_get(_p)
    arr = _p.reshape(Hh, W, 4)[::-1, :, :3] * 255.0       # top-down, sRGB 0..255

    if delight:
        arr = delight_photo(arr, lm_px, delight)
        flat = np.concatenate([arr[::-1] / 255.0, np.ones(arr.shape[:2] + (1,), np.float32)], 2)
        pimg = bpy.data.images.new("face_delit", W, Hh)
        pimg.colorspace_settings.name = "sRGB"
        pimg.pixels.foreach_set(flat.astype(np.float32).ravel())
        pimg.filepath_raw = os.path.join(out_dir, "face_delit.png")
        pimg.file_format = "PNG"
        pimg.save()
    L3 = face_landmarks_3d(basemesh, eyes_obj)
    keys = list(fit_points)
    src = np.array([[L3[k][0], L3[k][2]] for k in keys])
    dst = np.array([lm_px[k] for k in keys], float)
    M, err = fit_affine(src, dst)

    if ellipse is None:
        el, er, mo = (np.array(lm_px[k], float) for k in ("eye_l", "eye_r", "mouth"))
        iod = np.linalg.norm(el - er)
        cx = (el[0] + er[0]) / 2
        cy = (el[1] + er[1]) / 2 * 0.45 + mo[1] * 0.55
        ellipse = (cx, cy, iod * 1.05, iod * 1.25)
    cx, cy, rx, ry = ellipse

    # skin tone ratio photo / base texture (linear), measured on the cheeks
    base = image_by_prefix(basemesh, "diffuseTexture")
    boxes = skin_sample_px or []
    if boxes:
        ph = np.concatenate([arr[y0:y1, x0:x1].reshape(-1, 3) for x0, y0, x1, y1 in boxes])
        ph_lin = srgb_to_lin(np.median(ph, 0))
        # base skin at cheek UVs: sample UVs of mesh loops whose world pos maps into the boxes
        me = basemesh.data
        mw = basemesh.matrix_world
        uvl = me.uv_layers.active.data
        bw, bh = base.size
        bpx = np.empty(bw * bh * 4, np.float32)
        base.pixels.foreach_get(bpx)
        bpx = bpx.reshape(bh, bw, 4)
        samples = []
        for poly in me.polygons:
            for li in poly.loop_indices:
                co = mw @ me.vertices[me.loops[li].vertex_index].co
                q = np.array([co.x, co.z, 1.0]) @ M
                if poly.normal.y < -0.2 and any(x0 <= q[0] <= x1 and y0 <= q[1] <= y1 for x0, y0, x1, y1 in boxes) and co.y < L3["nose"][1] + 0.08:
                    uu, vv = uvl[li].uv
                    samples.append((co.y, *bpx[min(bh - 1, int(vv * bh)), min(bw - 1, int(uu * bw)), :3]))
        # the boxes also cover the inside of the mouth behind the cheek (red): keep the outermost layer only
        samples = np.array(samples).reshape(-1, 4)
        if len(samples):
            samples = samples[samples[:, 0] < np.percentile(samples[:, 0], 2) + 0.02][:, 1:]
        base_lin = srgb_to_lin(np.median(samples, 0) * 255) if len(samples) else ph_lin
        print("FACE base skin", (np.median(samples, 0) * 255).round() if len(samples) else None, "n", len(samples))
        ratio = ph_lin / np.maximum(base_lin, 1e-4)
        ratio = 1 + (ratio - 1) * tint_strength
    else:
        ratio = np.ones(3)
        samples = []

    if tone_match and len(samples):
        arr = match_tone(arr, lm_px, ellipse, base_lin * ratio / gain, tone_match)
        flat = np.concatenate([arr[::-1] / 255.0, np.ones(arr.shape[:2] + (1,), np.float32)], 2)
        pimg = bpy.data.images.new("face_tone", W, Hh)
        pimg.colorspace_settings.name = "sRGB"
        pimg.pixels.foreach_set(flat.astype(np.float32).ravel())
        pimg.pack()

    def build(nodes, links):
        n = N(nodes, links)
        g = n.geometry()
        px, py, pz = n.xyz(g.outputs["Position"])
        nx, ny, nz = n.xyz(g.outputs["Normal"])
        # photo pixel coords from world x,z
        qx = n.math("ADD", n.math("ADD", n.math("MULTIPLY", px, float(M[0, 0])), n.math("MULTIPLY", pz, float(M[1, 0]))), float(M[2, 0]))
        qy = n.math("ADD", n.math("ADD", n.math("MULTIPLY", px, float(M[0, 1])), n.math("MULTIPLY", pz, float(M[1, 1]))), float(M[2, 1]))
        uvec = n.combine(n.math("DIVIDE", qx, float(W)), n.math("SUBTRACT", 1.0, n.math("DIVIDE", qy, float(Hh))))
        pcol = n.image(pimg, uvec, extension="EXTEND")
        if gain != 1.0:
            pcol = n.mix(1.0, pcol, (gain, gain, gain, 1.0), "MULTIPLY")
        # mask: ellipse in photo space * facing forward * in front of the ears
        dx = n.math("DIVIDE", n.math("SUBTRACT", qx, float(cx)), float(rx))
        dy = n.math("DIVIDE", n.math("SUBTRACT", qy, float(cy)), float(ry))
        d = n.math("SQRT", n.math("ADD", n.math("MULTIPLY", dx, dx), n.math("MULTIPLY", dy, dy)))
        mask = n.ramp(d, 1.0, feather)
        if top_cut:  # photo rows above this (hair fringe) never reach the skin
            mask = n.math("MULTIPLY", mask, n.ramp(qy, float(top_cut[0]), float(top_cut[0] + top_cut[1])))
        if bottom_cut:  # rows below this keep the model's own skin (a photo with an open mouth)
            mask = n.math("MULTIPLY", mask, n.ramp(qy, float(bottom_cut[0] + bottom_cut[1]), float(bottom_cut[0])))
        mask = n.math("MULTIPLY", mask, n.ramp(ny, -0.3, -0.72))
        mask = n.math("MULTIPLY", mask, float(strength))
        mask = n.math("MULTIPLY", mask, n.ramp(py, float(L3["nose"][1]) + 0.11, float(L3["nose"][1]) + 0.07))
        skin = n.image(base, n.uv())
        skin = n.mix(1.0, skin, tuple(float(r) for r in ratio) + (1.0,), "MULTIPLY")
        return n.mix(mask, skin, pcol)

    path = bake_emission(basemesh, build, base, "skin_face", out_dir)
    return {"affine_max_err_px": round(err, 1), "tint": [round(float(r), 3) for r in ratio],
            "skin_samples": len(samples), "texture": path,
            "landmarks_3d": {k: [round(float(x), 4) for x in v] for k, v in L3.items()}}


# --------------------------------------------------------------- full-body photo
LIMBS = {  # bone: (from keypoint, to keypoint)
    "upperarm_r": ("shoulder_r", "elbow_r"), "lowerarm_r": ("elbow_r", "wrist_r"),
    "upperarm_l": ("shoulder_l", "elbow_l"), "lowerarm_l": ("elbow_l", "wrist_l"),
    "thigh_r": ("hip_r", "knee_r"), "calf_r": ("knee_r", "ankle_r"),
    "thigh_l": ("hip_l", "knee_l"), "calf_l": ("knee_l", "ankle_l"),
}
JOINT_BONE = {"shoulder_r": "upperarm_r", "elbow_r": "lowerarm_r", "wrist_r": "hand_r",
              "shoulder_l": "upperarm_l", "elbow_l": "lowerarm_l", "wrist_l": "hand_l",
              "hip_r": "thigh_r", "knee_r": "calf_r", "ankle_r": "foot_r",
              "hip_l": "thigh_l", "knee_l": "calf_l", "ankle_l": "foot_l"}


def pose_to_photo(rig, kp):
    """Rotate arm/leg bones so their front-view (x,z) directions match the photo keypoints
    (photo x grows to the character's left = world +x, photo y grows down)."""
    order = ["upperarm_r", "lowerarm_r", "upperarm_l", "lowerarm_l", "thigh_r", "calf_r", "thigh_l", "calf_l"]
    for b in order:
        a, c = LIMBS[b]
        dx, dy = kp[c][0] - kp[a][0], kp[c][1] - kp[a][1]
        pb = rig.pose.bones[b]
        cur = rig.matrix_world @ pb.matrix
        tdir = (cur.to_3x3() @ Vector((0, 1, 0))).normalized()
        ty = max(-0.6, min(0.6, tdir.y))                       # keep the bone's depth component
        xz = Vector((dx, -dy)).normalized() * math.sqrt(1 - ty * ty)
        want = Vector((xz.x, ty, xz.y))
        q = tdir.rotation_difference(want)
        m = q.to_matrix().to_4x4() @ cur
        m.translation = cur.translation
        pb.matrix = rig.matrix_world.inverted() @ m
        bpy.context.view_layer.update()


def reset_pose(rig):
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()


def fit_body(rig, kp, top_z):
    src, dst = [], []
    for k, b in JOINT_BONE.items():
        if k in kp:
            p = rig.matrix_world @ rig.pose.bones[b].head
            src.append([p.x, p.z])
            dst.append(kp[k])
    if "head_top" in kp:
        src.append([0.0, top_z])
        dst.append(kp["head_top"])
    return fit_affine(np.array(src), np.array(dst, float))


def project_body_photo(obj, photo_img, M, out_dir, name, *, y_clamp=None, front=(-0.05, -0.35),
                       y_clamp_alt=None, split_attr=None, min_row=None, warp=None):
    """Bake the photo onto obj's current diffuse (front-facing, inside the photo's alpha),
    falling back to the existing texture elsewhere. y_clamp=(lo, hi) photo rows: samples are
    clamped into this band so e.g. a longer model shirt stretches the photo hem instead of
    picking up the trousers."""
    base = image_by_prefix(obj, "diffuseTexture")
    W, Hh = photo_img.size

    def build(nodes, links):
        n = N(nodes, links)
        g = n.geometry()
        px, py, pz = n.xyz(g.outputs["Position"])
        nx, ny, nz = n.xyz(g.outputs["Normal"])
        qx = n.math("ADD", n.math("ADD", n.math("MULTIPLY", px, float(M[0, 0])), n.math("MULTIPLY", pz, float(M[1, 0]))), float(M[2, 0]))
        qy = n.math("ADD", n.math("ADD", n.math("MULTIPLY", px, float(M[0, 1])), n.math("MULTIPLY", pz, float(M[1, 1]))), float(M[2, 1]))
        qy_raw = qy
        if warp:   # (model-neck row, photo-neck row, anchor row): stretch rows above the anchor
            w_from, w_to, anc = (float(x) for x in warp)
            mr = nodes.new("ShaderNodeMapRange")
            mr.clamp = False
            links.new(qy, mr.inputs["Value"])
            mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = w_from, anc
            mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = w_to, anc
            above = n.math("LESS_THAN", qy, anc)
            qy = n.math("ADD", n.math("MULTIPLY", mr.outputs["Result"], above),
                        n.math("MULTIPLY", qy, n.math("SUBTRACT", 1.0, above)))
            qy_raw = qy
        def clamp(v, c):
            return n.math("MINIMUM", n.math("MAXIMUM", v, float(c[0])), float(c[1]))
        if split_attr and y_clamp and y_clamp_alt:   # attr=1 -> y_clamp, attr=0 -> y_clamp_alt
            at = nodes.new("ShaderNodeAttribute")
            at.attribute_type = "GEOMETRY"
            at.attribute_name = split_attr
            f = at.outputs["Fac"]
            a, b = clamp(qy, y_clamp), clamp(qy, y_clamp_alt)
            qy = n.math("ADD", n.math("MULTIPLY", a, f), n.math("MULTIPLY", b, n.math("SUBTRACT", 1.0, f)))
        elif y_clamp:
            qy = clamp(qy, y_clamp)
        uvec = n.combine(n.math("DIVIDE", qx, float(W)), n.math("SUBTRACT", 1.0, n.math("DIVIDE", qy, float(Hh))))
        t = nodes.new("ShaderNodeTexImage")
        t.image = photo_img
        t.extension = "CLIP"
        links.new(uvec, t.inputs["Vector"])
        alpha = n.ramp(t.outputs["Alpha"], 0.5, 0.95)
        mask = n.math("MULTIPLY", alpha, n.ramp(ny, front[0], front[1]))
        if min_row is not None:   # photo rows above this (collar) keep the procedural uniform
            mask = n.math("MULTIPLY", mask, n.ramp(qy_raw, float(min_row), float(min_row) + 10.0))
        return n.mix(mask, n.image(base, n.uv()), t.outputs["Color"])

    return bake_emission(obj, build, base, name, out_dir)
