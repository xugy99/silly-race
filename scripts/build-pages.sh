#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
output="${1:?Usage: scripts/build-pages.sh OUTPUT_DIRECTORY}"
mkdir -p "$output"

{
  git ls-files -z -- index.html game.js three.module.js assets/ ':!assets/vehicle-previews/**' ':!assets/mesa/*.webp' ':!assets/alpine/*.webp' ':!assets/lakeside/*.webp' ':!assets/mclaren/glove.webp'
  git ls-files -z -- native-ue/Content/UI/CarPreviews/ native-ue/Content/UI/TrackPreviews/ native-ue/Content/UI/Fonts/
  git ls-files -z --cached --others --exclude-standard -- src/ assets/audio/ 'assets/mesa/*.webp' 'assets/alpine/*.webp' 'assets/lakeside/*.webp' assets/mclaren/glove.webp 'assets/mazda/*.webp'
} |
  while IFS= read -r -d '' file; do
    # The index still lists unstaged deletions. Package the working
    # source tree, including new modules, without reviving removed ones.
    if [[ "$file" == src/* && ! -e "$file" ]]; then
      printf 'Omitting deleted source file %s\n' "$file" >&2
      continue
    fi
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
while IFS= read -r file; do
  test -s "$cars/$file"
  cp "$cars/$file" "$output/$cars/$file"
done < <(node --input-type=module -e 'import {cartoonVehicleFiles,publishedVehicleFiles} from "./assets/vehicles/catalog.mjs"; console.log([...new Set([...cartoonVehicleFiles(),...publishedVehicleFiles()])].join("\n"));')
mkdir -p "$output/assets/polo2009"
for name in leather_white dirty_carpet; do
  for map in diff nor_gl rough; do
    file="${name}_${map}_1k.jpg"
    test -s "assets/polo2009/$file"
    cp "assets/polo2009/$file" "$output/assets/polo2009/$file"
  done
done
touch "$output/.nojekyll"

cp scripts/cache/boot.mjs "$output/octane-cache-boot.mjs"
cp scripts/cache/worker.js "$output/octane-cache-worker.js"
node scripts/cache/build-manifest.mjs "$output"
