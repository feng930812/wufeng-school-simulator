"""Clean the photo-projected faces inside the finished GLBs (run after build_chars.sh; needs only Pillow + numpy).

The projected photo brings its own glasses and mouth, which never line up exactly with the modelled ones. Keep the photo where
it carries the likeness (eyes, nose), go back to the plain MakeHuman skin for mouth and spectacle rims, and draw eyebrows.
All MakeHuman skins share one UV layout, so the same coordinates fit everybody.

    python asset-forge/touchup_face.py kaiyuan pinheng ...      (reads <id>/skin_face.png, rewrites the image in <id>/<id>.glb)
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CHARS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "game", "assets", "chars")
BOX, K = (1600, 900, 1950, 1210), 600 / 310                      # face patch in the 2048 skin; masks below are drawn on it upright, 600 wide
BROWN, GREY = (30, 22, 19), (120, 114, 108)
# keep: how much of the photo stays around (eyes, nose); brow: colour or None
P = {
    "kaiyuan": dict(eyes=0.75, nose=0.0), "pinheng": dict(eyes=0.9, nose=0.8), "ziqi": dict(eyes=0.7, nose=0.7),
    "yingjie": dict(eyes=0.85, nose=0.75, thick=1.15), "wang": dict(eyes=0.75, nose=0.6, thick=1.15), "wuxiong": dict(eyes=0.8, nose=0.6),
    "tengfeng": dict(whole=True, thick=0.9),                      # a good front photo: only the eyebrows are missing
}


def glb(path):
    b = open(path, "rb").read(); n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def image(j, blob, i):
    v = j["bufferViews"][j["images"][i]["bufferView"]]; o = v.get("byteOffset", 0)
    return blob[o:o + v["byteLength"]]


def replace(path, i, data):
    j, blob = glb(path); t = j["images"][i]["bufferView"]; out = bytearray()
    for k, v in enumerate(j["bufferViews"]):
        o = v.get("byteOffset", 0); part = data if k == t else blob[o:o + v["byteLength"]]
        out += b"\0" * (-len(out) % 8); v["byteOffset"] = len(out); v["byteLength"] = len(part); out += part
    out += b"\0" * (-len(out) % 4); j["buffers"][0]["byteLength"] = len(out); js = json.dumps(j, separators=(",", ":"), ensure_ascii=False).encode(); js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(out)) + struct.pack("<I4s", len(js), b"JSON") + js + struct.pack("<I4s", len(out), b"BIN\0") + out)


def blob_mask(size, shapes, blur):
    m = Image.new("L", size, 0); d = ImageDraw.Draw(m)
    for (x, y, rx, ry), a in shapes:
        l = Image.new("L", size, 0); ImageDraw.Draw(l).ellipse([x - rx, y - ry, x + rx, y + ry], fill=int(255 * a)); m = Image.fromarray(np.maximum(np.asarray(m), np.asarray(l)))
    return np.asarray(m.filter(ImageFilter.GaussianBlur(blur)), np.float32)[..., None] / 255


def brows(size, thick, rng):
    """a soft base with fine hairs on top; returns an alpha mask"""
    a = Image.new("L", size, 0); d = ImageDraw.Draw(a); h = Image.new("L", size, 0); e = ImageDraw.Draw(h)
    for s in (-1, 1):
        for t in np.linspace(0, 1, 60):
            x = 293 + s * (62 + t * 128); y = 152 - 17 * np.sin(min(1, t * 1.25) * 1.75) + 16 * max(0, t - 0.7) / 0.3 * 0.9; w = thick * 11 * (0.55 + 0.45 * min(1, t * 5)) * (1 - 0.75 * max(0, t - 0.45) / 0.55)
            d.ellipse([x - 5, y - w * 0.7, x + 5, y + w * 0.7], fill=105)
            for _ in range(5):
                q = y + rng.uniform(-w, w); L = rng.uniform(9, 17); u = 0.9 - 0.75 * t; e.line([x, q + L * u * 0.5, x + s * L * (0.5 + 0.5 * t), q - L * u * 0.5], fill=int(rng.uniform(120, 210)), width=2)
    return np.maximum(np.asarray(a.filter(ImageFilter.GaussianBlur(5)), np.float32), np.asarray(h.filter(ImageFilter.GaussianBlur(0.8)), np.float32))[..., None] / 255


def run(cid, o):
    d = os.path.join(CHARS, cid); hj, hb = glb(os.path.join(CHARS, "hero", "hero.glb"))
    base = Image.open(io.BytesIO(image(hj, hb, 0))).convert("RGB").resize((2048, 2048)); full = Image.open(os.path.join(d, "skin_face.png")).convert("RGB")
    up = lambda im: im.crop(BOX).rotate(-90, expand=True).resize((600, round(350 * K)), Image.LANCZOS)
    A, B = np.asarray(up(full), np.float32), np.asarray(up(base), np.float32); size = (A.shape[1], A.shape[0])
    low = lambda a: np.asarray(Image.fromarray(a.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(60)), np.float32)
    ring = np.ones(A.shape[:2], bool); ring[90:640, 30:570] = False                                     # forehead and jaw: untouched by the photo
    B = B * (np.median(A[ring], 0) / np.median(B[ring], 0))                                             # same skin tone as this character
    if o.get("whole"): keep = np.ones(A.shape[:2] + (1,), np.float32)
    else: keep = blob_mask(size, [((160, 222, 62, 34), o["eyes"]), ((428, 222, 62, 34), o["eyes"]), ((293, 350, 78, 62), o["nose"]), ((293, 270, 26, 60), o["nose"] * 0.6)], 12)
    if not o.get("whole"): A = A * np.clip(low(B) / np.maximum(low(A), 1), 0.8, 1.35)                                          # photo shading evened out
    C = B * (1 - keep) + A * keep
    if o.get("brow", BROWN):
        m = brows(size, o.get("thick", 1.0), np.random.default_rng(7)) * 1.1; m = m.clip(0, 0.9); C = C * (1 - m) + np.array(o.get("brow", BROWN), np.float32) * m
    edge = Image.new("L", size, 0); ImageDraw.Draw(edge).rounded_rectangle([34, 34, size[0] - 34, size[1] - 34], 60, fill=255)
    e = np.asarray(edge.filter(ImageFilter.GaussianBlur(14)), np.float32)[..., None] / 255
    C = C * e + np.asarray(up(full), np.float32) * (1 - e)
    out = full.copy(); out.paste(Image.fromarray(C.clip(0, 255).astype(np.uint8)).resize((310, 350), Image.LANCZOS).rotate(90, expand=True), BOX[:2])
    path = os.path.join(d, cid + ".glb"); j, b = glb(path); i = next(k for k, im in enumerate(j["images"]) if im["name"] == "skin_face")
    size0 = Image.open(io.BytesIO(image(j, b, i))).size; buf = io.BytesIO(); out.resize(size0, Image.LANCZOS).save(buf, "WEBP", quality=90); replace(path, i, buf.getvalue())
    print(cid, size0, len(buf.getvalue()) // 1024, "KB"); return out


if __name__ == "__main__":
    for c in sys.argv[1:] or list(P):
        run(c, P[c])
