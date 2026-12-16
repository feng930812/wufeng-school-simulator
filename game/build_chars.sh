#!/usr/bin/env bash
# Build all game characters (MPFB) into game/assets/chars/<id>/<id>.glb
cd "$(dirname "$0")/../asset-forge"
REF="$(cd ../ref && pwd -W)"; OUT="$(cd ../game/assets/chars && pwd -W)"
for id in ${@:-player azhe boyu xiaoguan chengen youting}; do
  echo "== $id $(date +%T)"
  tools/blender/blender.exe -b --python blender/mpfb_character.py -- --params "$REF/characters/$id.json" --out-dir "$OUT/$id" 2>&1 | grep -E "FORGE.*(done|error|warn|missing)|Traceback" | cut -c1-300
done
echo "ALL DONE $(date +%T)"
