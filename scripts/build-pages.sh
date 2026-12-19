#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
output="${1:?Usage: scripts/build-pages.sh OUTPUT_DIRECTORY}"
mkdir -p "$output"

git ls-files -z -- index.html game.js three.module.js src/ assets/ |
  while IFS= read -r -d '' file; do
    mkdir -p "$output/$(dirname "$file")"
    cp "$file" "$output/$file"
  done

test -s "$output/index.html"
test -s "$output/game.js"
test -s "$output/src/app.js"
test -s "$output/src/ui/game.css"
test -s "$output/three.module.js"
test -s "$output/assets/vehicle-previews/mclaren-mcl39.glb"
touch "$output/.nojekyll"
