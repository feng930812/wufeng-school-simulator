"""Local static server for the game (correct MIME for .mjs/.wasm/.webp/.glb).

    python serve.py            -> http://127.0.0.1:8080
Character models built from personal photos live in assets/chars; this server
only listens on localhost.
"""
import http.server
import functools
import json
import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080


sys.path.insert(0, os.path.join(ROOT, "tools"))
import audio_manifest  # noqa: E402  (lists the recordings in assets/audio for the page)

audio_manifest.build()


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm",
        ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".webp": "image/webp", ".json": "application/json",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    # tools/story-editor.html saves the story files here. Only a page served by this very server may write, and only these files.
    def do_POST(self):
        name = self.path.removeprefix("/api/story/")
        host = self.headers.get("Host", "")
        ok = host.split(":")[0] in ("127.0.0.1", "localhost") and self.headers.get("Origin") == f"http://{host}"
        if not ok or self.headers.get("Content-Type") != "application/json" or name not in ("text.json", "scenes.json"):
            return self.send_error(403)
        try:
            data = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        except ValueError:
            return self.send_error(400)
        path = os.path.join(ROOT, "assets", "story", name)
        with open(path + ".tmp", "w", encoding="utf-8", newline="\n") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=1)
            fh.write("\n")
        os.replace(path + ".tmp", path)
        self.send_response(204)
        self.end_headers()

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Handler, directory=ROOT))
    print(f"serving {ROOT} on http://127.0.0.1:{PORT}", flush=True)
    srv.serve_forever()
