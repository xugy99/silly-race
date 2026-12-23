#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
output="${1:?Usage: scripts/build-pages.sh OUTPUT_DIRECTORY}"
mkdir -p "$output"

{
  git ls-files -z -- index.html game.js three.module.js assets/ ':!assets/vehicle-previews/**' ':!assets/mesa/*.webp' ':!assets/alpine/*.webp' ':!assets/lakeside/*.webp' ':!assets/mclaren/glove.webp'
  git ls-files -z --cached --others --exclude-standard -- src/ assets/audio/ 'assets/mesa/*.webp' 'assets/alpine/*.webp' 'assets/lakeside/*.webp' assets/mclaren/glove.webp 'assets/mazda/*.webp'
} |
  while IFS= read -r -d '' file; do
    mkdir -p "$output/$(dirname "$file")"
    cp "$file" "$output/$file"
  done

test -s "$output/index.html"
test -s "$output/game.js"
test -s "$output/src/app.js"
test -s "$output/src/simcade/index.js"
test -s "$output/src/ui/game.css"
test -s "$output/three.module.js"
# Ship only the approved vehicle files. A local garage may have other art.
cars=assets/vehicle-previews
mkdir -p "$output/$cars"
for file in mclaren-mcl39{,-garage}.glb ford-puma-rally1{,-garage}.glb {puma,polo,skoda,mazda6}-credit.txt {polo,skoda,mazda6}{,-garage}.glb mazda6-faw-badge.png; do
  test -s "$cars/$file"
  cp "$cars/$file" "$output/$cars/$file"
done
touch "$output/.nojekyll"
