"""Paints the school clothes as flat, hand-drawn textures (same look front and back) for every student.

    python tools/paint_uniform.py            -> assets/tex/{polo,jacket,coach,shoes}.webp

All students wear the same MakeHuman outfit (male_casualsuit02 + shoes04), so they share one sewing pattern: a texture painted here
fits all of them, whatever their build. Coordinates below are thousandths of the pattern. Names and student numbers are NOT painted
here: the game embroiders them per character (src/uniform.js).
"""
import io
import json
import math
import os
import struct

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
CH = os.path.join(HERE, "..", "assets", "chars")
OUT = os.path.join(HERE, "..", "assets", "tex")
N = 2048                       # output size
S = N / 1000


# ------------------------------------------------------------------ pattern pieces, read from one character
def load(p):
    b = open(p, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    return j, b[28 + n:]


def acc(j, bn, i):
    a = j["accessors"][i]
    v = j["bufferViews"][a["bufferView"]]
    t = {5126: "<f4", 5123: "<u2", 5125: "<u4", 5121: "u1"}[a["componentType"]]
    k = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
    r = np.frombuffer(bn, t, a["count"] * k, v.get("byteOffset", 0) + a.get("byteOffset", 0))
    return r.reshape(-1, k) if k > 1 else r


def mesh(who, name):
    j, bn = load(os.path.join(CH, who, who + ".glb"))
    p = next(m for m in j["meshes"] if m["name"] == name)["primitives"][0]
    return [acc(j, bn, p["attributes"][k]) for k in ("POSITION", "NORMAL", "TEXCOORD_0")] + [acc(j, bn, p["indices"]).reshape(-1, 3)]


def raster(U, I, A, n=1024):
    """per-texel interpolation of the vertex attribute A; NaN outside the pattern"""
    out = np.full((n, n, A.shape[1]), np.nan, np.float32)
    for t in I:
        p = U[t] * n - 0.5
        x0, y0 = np.floor(p.min(0)).astype(int)
        x1, y1 = np.ceil(p.max(0)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, n - 1), min(y1, n - 1)
        d = (p[1, 0] - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (p[1, 1] - p[0, 1])
        if x1 < x0 or y1 < y0 or abs(d) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        b = ((X - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (Y - p[0, 1])) / d
        c = ((p[1, 0] - p[0, 0]) * (Y - p[0, 1]) - (X - p[0, 0]) * (p[1, 1] - p[0, 1])) / d
        m = (b >= -0.01) & (c >= -0.01) & (b + c <= 1.01)
        v = A[t[0]] * (1 - b - c)[..., None] + A[t[1]] * b[..., None] + A[t[2]] * c[..., None]
        out[Y[m], X[m]] = v[m]
    return out


# pieces as (x0, y0, x1, y1) boxes
FRONT, BACK, SLEEVE_L, SLEEVE_R = (414, 30, 708, 408), (4, 8, 334, 408), (708, 70, 968, 402), (730, 606, 994, 936)
LEG_A, LEG_B = (0, 408, 376, 980), (408, 408, 780, 980)
CX = 561                        # centre line of the front piece


def sleeve_edge():
    """outline of the corner holding the right sleeve: halfway between the sleeve piece and the leg piece, row by row"""
    p, _, uv, idx = mesh("kaiyuan", "male_casualsuit02")
    n = 500
    leg, slv = np.zeros((n, n), bool), np.zeros((n, n), bool)
    for t in idx:
        c = uv[t].mean(0) * 1000
        if c[1] < 440 or c[0] < 405:
            continue
        arm = p[t][:, 1].mean() > 1.2
        im = Image.new("1", (n, n))
        ImageDraw.Draw(im).polygon([tuple(v * n) for v in uv[t]], fill=1, outline=1)
        (slv if arm else leg)[np.asarray(im)] = True
    pts = []
    for y in range(290, n):
        a, b = np.where(leg[y])[0], np.where(slv[y])[0]
        if len(a) and len(b):
            pts.append(((a.max() + b.min()) / 2 * 1000 / n, y * 1000 / n))
    top = np.where(slv.any(1))[0].min() * 1000 / n
    return [(1000, top - 8), (pts[0][0] + 20, top - 8)] + pts + [(pts[-1][0], 1000), (1000, 1000)]


SLEEVE_EDGE = sleeve_edge()


class Paint:
    """Draws at 2x and keeps separate colour and shade layers, so every fold is the same ink on every cloth."""

    def __init__(self):
        self.k = S * 2
        self.n = N * 2
        self.im = Image.new("RGB", (self.n, self.n))
        self.d = ImageDraw.Draw(self.im)
        self.shade = np.zeros((N, N), np.float32)      # 0 none .. 1 full shadow tone
        self.light = np.zeros((N, N), np.float32)

    def p(self, pts):
        return [(x * self.k, y * self.k) for x, y in pts]

    def box(self, b, c):
        self.d.rectangle([v * self.k for v in b], fill=c)

    def poly(self, pts, c):
        self.d.polygon(self.p(pts), fill=c)

    def line(self, pts, c, w):
        self.d.line(self.p(pts), fill=c, width=max(1, round(w * self.k)), joint="curve")

    def stitch(self, pts, c, w=0.5, dash=2.6):
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            n = max(1, int(math.hypot(x1 - x0, y1 - y0) / dash))
            for i in range(n):
                a, b = i / n, (i + 0.55) / n
                self.line([(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a), (x0 + (x1 - x0) * b, y0 + (y1 - y0) * b)], c, w)

    def dot(self, x, y, r, c):
        self.d.ellipse([(x - r) * self.k, (y - r) * self.k, (x + r) * self.k, (y + r) * self.k], fill=c)

    # a cel-shaded fold: a lens from a to b, crisp on one side and fading on the other
    def fold(self, ax, ay, bx, by, w, bend=0.0, amt=1.0, light=False, soft=1.2):
        L = math.hypot(bx - ax, by - ay)
        nx, ny = -(by - ay) / L, (bx - ax) / L
        up, dn = [], []
        for i in range(25):
            t = i / 24
            m = bend * L * 4 * t * (1 - t)
            x, y = ax + (bx - ax) * t + nx * m, ay + (by - ay) * t + ny * m
            h = w * math.sin(math.pi * t ** 0.75) ** 1.2
            up.append((x, y))
            dn.append((x + nx * h, y + ny * h))
        im = Image.new("L", (N, N))
        ImageDraw.Draw(im).polygon([(x * S, y * S) for x, y in up + dn[::-1]], fill=255)
        a = np.asarray(im.filter(ImageFilter.GaussianBlur(soft * S)), np.float32) / 255 * amt
        lay = self.light if light else self.shade
        np.maximum(lay, a, out=lay)

    def finish(self, pos, alpha, path, tone=(0.80, 0.74, 0.80), lite=1.10, quality=90):
        col = np.asarray(self.im.resize((N, N), Image.LANCZOS), np.float32)
        # soft form shading toward the seams, from how far the cloth turns away from front / back
        sh = np.clip(self.shade, 0, 1)[..., None]
        out = col * (1 - sh) + col * np.array(tone) * sh
        li = np.clip(self.light, 0, 1)[..., None]
        out = out * (1 + (lite - 1) * li)
        im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).convert("RGBA")
        if alpha is not None:
            im.putalpha(alpha)
        os.makedirs(OUT, exist_ok=True)
        im.save(path, "WEBP", quality=quality, method=6, alpha_quality=95, exact=True)
        print(path, os.path.getsize(path) // 1024, "KB")
        return im


def folds(P, thick=1.0):
    """the same set of creases for every upper garment + trousers"""
    f = P.fold
    k = thick
    for s in (-1, 1):                                        # front torso
        x = lambda d: CX + s * d
        b = s
        f(x(128), 168, x(62), 206, 7 * k, 0.10 * b); f(x(126), 186, x(74), 240, 6 * k, 0.08 * b, 0.8)
        f(x(134), 250, x(92), 318, 7 * k, -0.08 * b); f(x(140), 330, x(70), 352, 6 * k, 0.12 * b, 0.9)
        f(x(140), 372, x(34), 384, 7 * k, 0.08 * b); f(x(46), 392, x(22), 300, 5 * k, 0.05 * b, 0.8)
        f(x(100), 92, x(116), 150, 6 * k, 0.1 * b, 0.7); f(x(88), 396, x(80), 350, 4 * k, 0.1 * b, 0.7)
        f(x(84), 214, x(60), 300, 6 * k, 0.05 * b, 0.6, light=True, soft=4); f(x(108), 330, x(60), 340, 5 * k, 0.1 * b, 0.6, light=True, soft=3)
        c = 169                                              # back
        y = lambda d: c + s * d
        f(y(128), 170, y(58), 214, 8 * k, -0.10 * b); f(y(132), 200, y(80), 262, 6 * k, -0.08 * b, 0.8)
        f(y(52), 118, y(36), 250, 7 * k, 0.05 * b, 0.8); f(y(142), 300, y(60), 330, 7 * k, -0.12 * b)
        f(y(146), 346, y(24), 366, 8 * k, -0.07 * b); f(y(70), 398, y(58), 330, 5 * k, 0.08 * b, 0.8)
        f(y(30), 396, y(20), 340, 4 * k, -0.08 * b, 0.7); f(y(84), 60, y(112), 120, 6 * k, 0.1 * b, 0.6)
        f(y(86), 120, y(70), 210, 9 * k, 0.04 * b, 0.6, light=True, soft=5); f(y(100), 276, y(50), 290, 6 * k, 0.1 * b, 0.5, light=True, soft=3)
    f(169, 262, 163, 340, 5 * k, 0.04, 0.7)
    for (x0, y0, x1, y1), m in ((SLEEVE_L, 1), (SLEEVE_R, -1)):      # sleeves: cap, elbow, cuff bunching
        w, h = x1 - x0, y1 - y0
        q = lambda u, v: ((x0 + u * w) if m > 0 else (x1 - u * w), y0 + v * h)
        for (a, b2, c, d, t, bd, am) in ((.12, .30, .42, .40, 8, .10, 1), (.90, .26, .62, .42, 8, -.10, 1), (.46, .10, .40, .34, 7, .06, .7), (.20, .50, .52, .56, 8, .12, 1),
                                         (.84, .48, .50, .60, 7, -.12, .9), (.24, .60, .48, .68, 6, .10, .9), (.80, .64, .56, .70, 6, -.10, .8), (.28, .80, .60, .84, 5, .12, .9),
                                         (.76, .86, .46, .90, 5, -.12, .9), (.34, .93, .66, .95, 3, .10, .8)):
            f(*q(a, b2), *q(c, d), t * k, bd * m, am)
        for (a, b2, c, d, t) in ((.36, .44, .62, .47, 7), (.40, .73, .64, .76, 5)):
            f(*q(a, b2), *q(c, d), t * k, .06 * m, .6, light=True, soft=3)


def legs(P):
    f = P.fold
    for x0, m in ((188, 1), (594, -1)):                            # outer seam side of each leg
        q = lambda d: x0 + m * d
        for (a, b, c, d, t, bd, am) in ((-150, 560, -70, 600, 9, .10, 1), (150, 552, 80, 606, 9, -.10, 1), (160, 590, 96, 660, 8, -.08, .9), (-128, 610, -84, 690, 7, .06, .8),
                                        (-96, 742, -14, 758, 9, .10, 1), (128, 728, 30, 752, 9, -.10, 1), (-92, 772, -20, 792, 7, .10, .9), (116, 768, 48, 786, 7, -.10, .9),
                                        (-70, 866, 10, 884, 7, .10, .9), (112, 850, 40, 876, 7, -.10, .9), (-78, 918, 0, 930, 8, .12, 1), (118, 906, 26, 930, 8, -.12, 1), (-60, 952, 60, 958, 5, .06, .9),
                                        (30, 520, 18, 700, 6, .03, .6), (-20, 800, -26, 900, 6, -.05, .6)):
            f(q(a), b, q(c), d, t, bd * m, am)
        for (a, b, c, d, t) in ((-40, 640, -50, 730, 10), (70, 690, 60, 740, 9), (40, 806, 34, 860, 8)):
            f(q(a), b, q(c), d, t, .03, .5, light=True, soft=5)


def dark(c, k):
    return tuple(int(v * k) for v in c)


def trousers(P, blue, patch=(226, 231, 238)):
    P.box((0, 404, 1000, 1000), blue)
    P.poly(SLEEVE_EDGE, P.sleeve)                                   # the right sleeve interlocks with this leg
    seam = dark(blue, 0.62)
    for x, m in ((143, 1), (635, -1)):                              # side seam with a reflective-white patch across it
        P.line([(x, 470), (x - m * 2, 620), (x - m * 4, 800), (x - m * 8, 960)], seam, 1.0)
        P.stitch([(x + m * 4, 470), (x + m * 2, 620), (x, 800), (x - m * 4, 960)], dark(blue, 1.25), 0.45)
        pts = [(x - m * 44, 640), (x, 624), (x + m * 62, 611), (x + m * 62, 641), (x, 654), (x - m * 44, 668)]
        P.poly(pts, patch)
        P.line(pts + pts[:1], dark(patch, 0.72), 0.7)
        P.stitch([(a + (x - a) * .05, b + (640 - b) * .16) for a, b in pts], dark(patch, 0.8), 0.4)
        P.line([(x - m * 34, 520), (x - m * 8, 560)], seam, 1.2)      # slanted pocket
        P.stitch([(x - m * 36, 524), (x - m * 10, 564)], dark(blue, 1.25), 0.4)
    for a, b in ((60, 360), (470, 740)):
        P.line([(a, 962), (b, 966)], seam, 0.8)


V_FLAP = ((-58, 41), (-41, 84), (-13, 133), (0, 146))              # neck opening (one side): offsets from the centre line


def polo_collar(P, blue, green, shade=True):
    for s in (-1, 1):
        x = lambda d: CX + s * d
        P.poly([(x(62), 30), (x(34), 74), (x(1), 120), (x(34), 146), (x(58), 100), (x(74), 44)], blue)
        P.poly([(x(1), 119), (x(34), 146), (x(58), 100), (x(74), 44), (x(67), 42), (x(52), 94), (x(32), 136), (x(5), 114)], green)
        P.line([(x(74), 44), (x(58), 100), (x(34), 146), (x(1), 120)], dark(blue, 0.45), 1.1)
        P.line([(x(5), 114), (x(32), 136), (x(52), 94), (x(67), 42)], dark(green, 0.6), 0.6)
    # back: the fall of the collar
    P.poly([(116, 30), (222, 30), (226, 66), (218, 80), (169, 85), (120, 80), (112, 66)], blue)
    P.poly([(112, 64), (120, 73), (169, 77), (218, 73), (226, 64), (226, 72), (219, 82), (169, 87), (119, 82), (112, 72)], green)
    P.line([(112, 70), (119, 82), (169, 87), (219, 82), (226, 70)], dark(blue, 0.45), 1.1)


def polo(alpha, pos):
    P = Paint()
    orange, blue, green = (245, 146, 92), (28, 50, 158), (34, 128, 70)
    ink = dark(orange, 0.62)
    P.sleeve = orange
    P.box((0, 0, 1000, 1000), orange)
    trousers(P, (33, 54, 172))
    # placket with three buttons
    P.poly([(CX - 11, 127), (CX + 11, 127), (CX + 11, 222), (CX - 11, 222)], dark(orange, 0.965))
    P.line([(CX - 11, 129), (CX - 11, 222), (CX + 11, 222), (CX + 11, 129)], ink, 0.9)
    P.stitch([(CX - 8, 146), (CX - 8, 218), (CX + 8, 218), (CX + 8, 146)], dark(orange, 0.75), 0.4)
    P.line([(CX + 1, 126), (CX + 1, 214)], dark(orange, 0.72), 0.6)
    for y in (148, 176, 204):
        P.dot(CX + 0.4, y + 0.8, 3.6, ink); P.dot(CX, y, 3.4, (247, 243, 234)); P.dot(CX - 1, y, 0.6, ink); P.dot(CX + 1, y, 0.6, ink)
    # chest pocket on the wearer's left, green WUFAI tag left to the embroidery code
    a, b, t, h = CX + 34, CX + 100, 206, 268
    P.poly([(a, t), (b, t), (b, h), ((a + b) / 2, h + 8), (a, h)], dark(orange, 0.985))
    P.line([(a, t), (a, h), ((a + b) / 2, h + 8), (b, h), (b, t), (a, t)], ink, 0.9)
    P.line([(a, t + 9), (b, t + 9)], dark(orange, 0.75), 0.6)
    P.stitch([(a + 2.5, t + 3), (a + 2.5, h - 1.5), ((a + b) / 2, h + 5), (b - 2.5, h - 1.5), (b - 2.5, t + 3)], dark(orange, 0.78), 0.4)
    # yoke + hems + cuffs
    P.line([(62, 92), (110, 100), (169, 103), (228, 100), (276, 92)], dark(orange, 0.74), 0.8)
    P.stitch([(62, 95), (110, 103), (169, 106), (228, 103), (276, 95)], dark(orange, 0.82), 0.4)
    for x0, x1, y in ((10, 330, 397), (414, 708, 397), (780, 930, 388), (790, 940, 924)):
        P.line([(x0, y), (x1, y)], dark(orange, 0.72), 0.8)
        P.stitch([(x0, y - 3), (x1, y - 3)], dark(orange, 0.8), 0.4)
    polo_collar(P, blue, green)
    folds(P); legs(P)
    return P.finish(pos, alpha, os.path.join(OUT, "polo.webp"))


def jacket(alpha, pos):
    P = Paint()
    blue, white, orange = (40, 78, 190), (240, 241, 243), (245, 146, 92)
    ink = dark(blue, 0.55)
    P.sleeve = blue
    P.box((0, 0, 1000, 1000), blue)
    trousers(P, (33, 54, 172))
    for s in (-1, 1):                                                # white panels beside the zip
        x = lambda d: CX + s * d
        P.poly([(x(0), 60), (x(80), 60), (x(58), 160), (x(34), 246), (x(0), 246)], white)
        P.line([(x(80), 60), (x(58), 160), (x(34), 246), (x(0), 246)], ink, 1.0)
        P.stitch([(x(76), 70), (x(54.5), 160), (x(31), 243), (x(2), 243)], dark(white, 0.8), 0.4)
    for y in range(128, 408, 3):                                     # zip teeth
        P.line([(CX - 1.8, y), (CX + 1.8, y)], (196, 203, 214), 1.0)
    P.line([(CX - 3.4, 126), (CX - 3.4, 408)], ink, 0.8); P.line([(CX + 3.4, 126), (CX + 3.4, 408)], ink, 0.8)
    P.poly([(CX - 2.8, 132), (CX + 2.8, 132), (CX + 2, 146), (CX - 2, 146)], (150, 160, 178))
    for s in (-1, 1):                                                # slanted side pockets
        x = lambda d: CX + s * d
        P.line([(x(108), 300), (x(80), 356)], ink, 1.6); P.stitch([(x(104), 298), (x(76), 354)], dark(blue, 1.3), 0.4)
    for (x0, y0, x1, y1), m in ((SLEEVE_L, 1), (SLEEVE_R, -1)):        # white band round the upper arm
        w, h = x1 - x0, y1 - y0
        q = lambda u, v: ((x0 + u * w) if m > 0 else (x1 - u * w), y0 + v * h)
        band = [q(-.02, .42), q(.5, .30), q(1.02, .38), q(1.02, .56), q(.5, .50), q(-.02, .62)]
        P.poly(band, white); P.line(band[:3], ink, 1.0); P.line(band[3:], ink, 1.0)
        for v in (.905, .925, .945, .965, .985):                     # ribbed cuff
            P.line([q(.1, v), q(.95, v)], dark(blue, 0.8), 1.0)
        P.line([q(.1, .89), q(.95, .89)], ink, 1.0)
    for x0, x1 in ((10, 330), (414, 708)):                            # ribbed hem
        P.line([(x0, 382), (x1, 382)], ink, 1.0)
        for i in range(x0, x1, 5):
            P.line([(i, 384), (i, 408)], dark(blue, 0.84), 1.2)
    # white seams across the back
    P.poly([(30, 124), (169, 150), (308, 124), (308, 134), (169, 161), (30, 134)], white)
    P.line([(30, 124), (169, 150), (308, 124)], ink, 0.8); P.line([(30, 134), (169, 161), (308, 134)], ink, 0.8)
    # fold-down white collar over the polo's blue one
    for s in (-1, 1):
        x = lambda d: CX + s * d
        P.poly([(x(64), 30), (x(36), 74), (x(0), 120), (x(6), 132), (x(48), 84), (x(74), 40)], (28, 50, 158))
        c = [(x(76), 30), (x(44), 84), (x(4), 130), (x(38), 158), (x(64), 138), (x(84), 88), (x(94), 40)]
        P.poly(c, white); P.line(c[2:], dark(white, 0.55), 1.1); P.stitch([(x(38), 154), (x(61), 136), (x(80), 88), (x(90), 44)], dark(white, 0.8), 0.4)
    c = [(108, 28), (230, 28), (240, 70), (226, 88), (169, 95), (112, 88), (98, 70)]
    P.poly(c, white); P.line(c[2:] , dark(white, 0.55), 1.1)
    folds(P, 1.15); legs(P)
    return P.finish(pos, alpha, os.path.join(OUT, "jacket.webp"), tone=(0.74, 0.76, 0.84))


def coach(alpha, pos):
    """徐武熊: navy polo with white chest stripes and one red line, grey trousers, belt"""
    P = Paint()
    navy, white, red = (30, 33, 46), (236, 236, 232), (190, 44, 44)
    P.sleeve = navy
    P.box((0, 0, 1000, 1000), navy)
    P.box((0, 404, 1000, 1000), (84, 88, 94)); P.poly(SLEEVE_EDGE, navy)
    for x0, x1 in ((414, 708), (4, 334)):
        P.box((x0, 186, x1, 193), red)
        for i in range(9):
            y = 204 + i * 19
            P.box((x0, y, x1, y + 9), white)
    P.line([(CX - 10, 140), (CX - 10, 200), (CX + 10, 200), (CX + 10, 140)], dark(navy, 1.9), 0.9)
    for y in (156, 180):
        P.dot(CX, y, 3, (210, 210, 205))
    polo_collar(P, (22, 24, 34), (70, 74, 92))
    for x in (143, 635):
        P.line([(x, 470), (x, 960)], (58, 61, 66), 1.0)
    folds(P); legs(P)
    return P.finish(pos, alpha, os.path.join(OUT, "coach.webp"), tone=(0.70, 0.71, 0.76))


def shoes():
    p, nrm, uv, idx = mesh("kaiyuan", "shoes04")
    R = raster(uv, idx, np.concatenate([p, nrm], 1))
    n = R.shape[0]
    y, z, ny = R[..., 1], R[..., 2], R[..., 4]
    lo = np.nanmin(p[:, 1])
    col = np.zeros((n, n, 3), np.float32) + np.array((34, 37, 46))
    h = y - lo
    sole = np.nan_to_num(h, nan=1) < 0.026
    col[sole] = (238, 239, 240)
    col[np.nan_to_num(h, nan=1) < 0.004] = (90, 92, 98)
    line = np.abs(np.nan_to_num(h, nan=1) - 0.0265) < 0.0022
    col[line] = (16, 17, 22)
    ax = np.abs(np.abs(R[..., 0]) - np.nanmedian(np.abs(p[:, 0])))
    lace = (ny > 0.35) & (ax < 0.02) & (z > 0.02) & (z < 0.10) & (h > 0.05)
    stripe = lace & (np.mod(np.nan_to_num(z), 0.016) < 0.005)
    col[stripe] = (235, 236, 240)
    swoosh = (np.abs(ny) < 0.5) & (np.abs(np.nan_to_num(h) - 0.045 - np.nan_to_num(z) * 0.18) < 0.005) & (z > -0.06) & (z < 0.06)
    col[swoosh] = (214, 220, 230)
    bad = np.isnan(h)
    im = Image.fromarray(col.astype(np.uint8))
    pad = im                                                          # bleed the colours over the pattern edge
    m = Image.fromarray((~bad * 255).astype(np.uint8))
    for _ in range(6):
        blur = pad.filter(ImageFilter.GaussianBlur(2))
        pad = Image.composite(im, blur, m)
    pad.save(os.path.join(OUT, "shoes.webp"), "WEBP", quality=90)
    print("shoes")


def main():
    p, nrm, uv, idx = mesh("kaiyuan", "male_casualsuit02")
    # neck opening: cut out of the front piece (a clean V) and the back of the neck
    im = Image.new("L", (N * 2, N * 2), 255)
    d = ImageDraw.Draw(im)
    k = S * 2
    d.polygon([((CX + x) * k, y * k) for x, y in ((-64, 10), (-57, 37), (-36, 76), (0, 122), (36, 76), (57, 37), (64, 10))], fill=0)
    d.polygon([(x * k, y * k) for x, y in ((106, 0), (116, 30), (140, 37), (169, 39), (198, 37), (222, 30), (232, 0))], fill=0)
    alpha = im.resize((N, N), Image.LANCZOS)
    sheets = [polo(alpha, None), jacket(alpha, None), coach(alpha, None)]
    shoes()
    return sheets


if __name__ == "__main__":
    main()
