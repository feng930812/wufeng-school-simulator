"""Contact sheet for a job: input | raw model | final model (rest) | Walk poses.

python scripts/preview_job.py JOB_DIR [OUT.png]
"""
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BLENDER = ROOT / "tools" / "blender" / "blender.exe"
RENDER = ROOT / "blender" / "render_views.py"


def render(glb, out, azims, size=320, **kw):
    cmd = [str(BLENDER), "-b", "--factory-startup", "--python", str(RENDER), "--", "--in", str(glb),
           "--out-dir", str(out), "--size", str(size), "--azims", azims]
    for k, v in kw.items():
        cmd += [f"--{k}", str(v)]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def main(job: Path, dst: Path, size=320):
    pv = job / "preview"
    tiles = [("input", Image.open(job / "input_rgba.png").resize((size, size)))]
    render(job / "raw.glb", pv, "0,90", size, prefix="raw")
    tiles += [("raw front", Image.open(pv / "raw_000.png")), ("raw side", Image.open(pv / "raw_090.png"))]
    final = job / "out" / "model.glb"
    if final.exists():
        render(final, pv, "0,90,180", size, prefix="final")
        tiles += [(f"final {a}", Image.open(pv / f"final_{a:03d}.png")) for a in (0, 90, 180)]
        try:
            for fr in (0, 8):
                render(final, pv, "0,90", size, prefix=f"walk{fr}", action="Walk", frame=fr)
                tiles += [(f"walk f{fr} {a}", Image.open(pv / f"walk{fr}_{a:03d}.png")) for a in (0, 90)]
        except subprocess.CalledProcessError:
            pass
    sheet = Image.new("RGBA", (size * len(tiles), size + 18), (255, 255, 255, 255))
    d = ImageDraw.Draw(sheet)
    for i, (label, im) in enumerate(tiles):
        sheet.alpha_composite(im.convert("RGBA"), (i * size, 18))
        d.text((i * size + 4, 2), label, fill="black")
    sheet.convert("RGB").save(dst)
    print(dst)


if __name__ == "__main__":
    job = Path(sys.argv[1]).resolve()  # Blender resolves relative render paths oddly
    main(job, Path(sys.argv[2]) if len(sys.argv) > 2 else job / "preview.png")
