"""Write assets/audio/manifest.json from the recordings lying in assets/audio (a web page cannot list a folder).
serve.py and make_dist.sh run this automatically. `python tools/audio_manifest.py --lines` prints every subtitle still
without a recording. Naming rules: assets/audio/README.md"""
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(ROOT, "assets", "audio")
EXT = (".mp3", ".ogg", ".wav", ".m4a", ".webm")
KINDS = ("idle", "angry", "hurt", "down", "win", "talk")


def plain(t):
    """Same rule as plain() in src/audio.js: subtitles and file names are compared without punctuation."""
    return "".join(c for c in t if not c.isspace() and unicodedata.category(c)[0] not in "PS")


def files(*sub):
    d = os.path.join(AUDIO, *sub)
    return sorted(f for f in os.listdir(d) if f.lower().endswith(EXT)) if os.path.isdir(d) else []


def build():
    m = {"bgm": {}, "sfx": {}, "voice": {}}
    for kind in ("bgm", "sfx"):
        for f in files(kind):                                   # punch.mp3, punch_2.mp3 ... -> variants of "punch"
            m[kind].setdefault(re.sub(r"[_-]?\d+$", "", os.path.splitext(f)[0]), []).append(f"{kind}/{f}")
    vd = os.path.join(AUDIO, "voice")
    for who in sorted(os.listdir(vd)) if os.path.isdir(vd) else []:
        for f in files("voice", who):                           # <line>.mp3 or <situation>_<new line>.mp3
            t = unicodedata.normalize("NFC", os.path.splitext(f)[0])
            k, _, rest = t.partition("_")
            e = {"file": f"voice/{who}/{f}"}
            if k in KINDS and rest:
                e.update(kind=k, text=rest)
                t = rest
            m["voice"].setdefault(who, []).append({"key": plain(t), **e})
    out = os.path.join(AUDIO, "manifest.json")
    text = json.dumps(m, ensure_ascii=False, indent=1) + "\n"
    if not os.path.exists(out) or open(out, encoding="utf-8").read() != text:
        with open(out, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(text)
    return m


def lines():
    """(where, line) for every spoken subtitle in the source."""
    out = []
    src = open(os.path.join(ROOT, "src", "ai.js"), encoding="utf-8").read()
    for k, body in re.findall(r"^  (\w+): \[(.*?)\],?$", src[src.index("const LINES"):src.index("};")], re.S | re.M):
        out += [(k, t) for t in re.findall(r"'([^']+)'", body)]
    for name in ("ai", "badminton", "schedule", "main"):
        for ln in open(os.path.join(ROOT, "src", name + ".js"), encoding="utf-8"):
            for c in re.findall(r"speech\((.*)", ln):
                out += [(name, t) for t in re.findall(r"'([^']*[一-鿿][^']*)'", c.split("g.feed")[0].split("; feed")[0])]
    quoted = lambda t: re.findall(r"'([^']*[一-鿿][^']*)'", t)
    read = lambda n: open(os.path.join(ROOT, "src", n + ".js"), encoding="utf-8").read()
    for who, body in re.findall(r"say\('(\w+)', (.*?)\); ", read("chapters") + " "):                  # the story
        if who != "me":
            out += [(who, t.replace("{me}", "")) for t in quoted(body)]
    for k, body in re.findall(r"(\w+): \[([^\]]*)\]", read("trouble").split("const LINES")[1].split("};")[0]):      # o_kai / o_pang and wang
        out += [("wang" if k == "stop" else "o_kai, o_pang", t) for t in quoted(body)]
    for src2 in ("chats", "cast"):                                                                    # small talk, personal lines
        who = ""
        for ln in read(src2).splitlines():
            m = re.match(r"  (\w+): [\[{]", ln)
            who = m.group(1) if m else who
            body = re.sub(r"\['me', '[^']*'\]|\['[^']*', \[(?='[^']*', '[^']*'\], \[)[^\]]*\]", "", ln)
            out += [(who, t) for t in quoted(body.split("//")[0])]
    return list(dict.fromkeys(out))


if __name__ == "__main__":
    m = build()
    if "--lines" in sys.argv:
        sys.stdout.reconfigure(encoding="utf-8")
        have = {x["key"] for v in m["voice"].values() for x in v}
        for k, t in lines():
            if plain(t) not in have:
                print(f"{k}\t{t}")
    else:
        print("audio:", {k: sum(len(v) for v in m[k].values()) for k in m})
