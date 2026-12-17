#!/usr/bin/env bash
# Assemble the static site for Cloudflare Pages into dist/ (only runtime files; no build json / textures)
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist/vendor/three/build dist/vendor/three/examples/jsm/loaders dist/vendor/three/examples/jsm/utils dist/vendor/rapier/dist dist/assets/chars
cp index.html dist/; cp -r src dist/
cp vendor/three/build/three.module.js vendor/three/build/three.core.js vendor/three/LICENSE dist/vendor/three/build/
cp vendor/three/examples/jsm/loaders/GLTFLoader.js dist/vendor/three/examples/jsm/loaders/
cp vendor/three/examples/jsm/utils/{SkeletonUtils,BufferGeometryUtils}.js dist/vendor/three/examples/jsm/utils/
cp vendor/rapier/dist/rapier.mjs vendor/rapier/LICENSE dist/vendor/rapier/dist/
cp assets/chars/roster.json dist/assets/chars/; cp -r assets/tex assets/story dist/assets/
python tools/audio_manifest.py && cp -r assets/audio dist/assets/ && rm -f dist/assets/audio/README.md && find dist/assets/audio -name .gitkeep -delete
for id in $(python -c "import json;print(' '.join(r['id'] for r in json.load(open('assets/chars/roster.json',encoding='utf-8'))))"); do
  mkdir -p dist/assets/chars/$id && cp assets/chars/$id/$id.glb dist/assets/chars/$id/
done
python - <<'PY'
import hashlib, json
p = 'dist/assets/chars/roster.json'
r = json.load(open(p, encoding='utf-8'))
for c in r:
    c['v'] = hashlib.md5(open(f"dist/assets/chars/{c['id']}/{c['id']}.glb", 'rb').read()).hexdigest()[:8]
json.dump(r, open(p, 'w', encoding='utf-8'), ensure_ascii=False)
PY
printf '/*\n  Cache-Control: public, max-age=300\n/*.glb\n  Cache-Control: public, max-age=86400\n' > dist/_headers
du -sh dist; find dist -type f | wc -l
