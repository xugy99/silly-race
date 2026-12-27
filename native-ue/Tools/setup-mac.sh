#!/usr/bin/env bash
# Build everything from source: courses, cars, native code and Unreal assets. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."
ASSETS_ONLY=false
if [[ "${1:-}" == --assets-only ]]; then ASSETS_ONLY=true; shift; fi
[[ $# == 0 ]] || { echo "Usage: $0 [--assets-only]" >&2; exit 2; }
REPO="$(cd .. && pwd)"
WEB_GAME="${WEB_GAME:-$REPO}"
export WEB_GAME
read -ra WEB_CARS <<< "$(node --input-type=module -e 'import {sharedModelKeys,vehicleAsset} from "../assets/vehicles/catalog.mjs";console.log(sharedModelKeys.filter(k=>vehicleAsset(k).nativeSource!=="rigged-glb").join(" "))')"
read -ra RIGGED_CARS <<< "$(node --input-type=module -e 'import {VEHICLE_ASSETS} from "../assets/vehicles/catalog.mjs";console.log(Object.keys(VEHICLE_ASSETS).filter(k=>VEHICLE_ASSETS[k].nativeSource==="rigged-glb").join(" "))')"
read -ra CARS <<< "$(node --input-type=module -e 'import {detailedModelKeys} from "../assets/vehicles/catalog.mjs";console.log(detailedModelKeys.join(" "))')"
case "${MODEL_SOURCE:-default}" in
  default) ;;
  shared) WEB_CARS+=("${CARS[@]}"); CARS=() ;;
  *) echo 'MODEL_SOURCE must be default or shared' >&2; exit 2 ;;
esac
export UE_ROOT="${UE_ROOT:-/Users/Shared/Epic Games/UE_5.9}"
[[ "$(uname -s)" == Darwin ]] || { echo "The native build needs macOS"; exit 1; }
[[ -f "$WEB_GAME/assets/vehicle-previews/polo2009.glb" ]] || { echo "Set WEB_GAME to a copy of the web game that has all cars (its main branch)"; exit 1; }
[[ -d "$UE_ROOT/Engine" ]] || { echo "Set UE_ROOT to your installed Unreal Engine 5.9"; exit 1; }
for tool in python3 node xcodebuild; do command -v "$tool" >/dev/null || { echo "Install $tool first"; exit 1; }; done
CHROME="${CHROME_BINARY:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
[[ -x "$CHROME" ]] || { echo "Install Google Chrome, or set CHROME_BINARY. It exports the cars of the web game"; exit 1; }
COURSES=(); for file in Tools/tracks/*_look.py; do name="$(basename "$file" _look.py)"; COURSES+=("$name"); done
mkdir -p GeneratedInput

echo "1/4 Sources"
bash Tools/fetch_blender.sh
bash Tools/fetch_people.sh
node Tools/export_route.mjs "$WEB_GAME"
python3 Tools/fetch_scans.py
python3 Tools/wild_scans.py
python3 Tools/alpine_relief.py
python3 Tools/prepare_foliage.py GeneratedInput
python3 Tools/prepare_noise.py GeneratedInput
python3 Tools/prepare_water.py
node Tools/make_sounds.mjs
swiftc Tools/draw_signage.swift -o GeneratedInput/draw-signage
GeneratedInput/draw-signage GeneratedInput/signage.png

echo "2/4 Courses: ${COURSES[*]}; cars: ${CARS[*]-} ${WEB_CARS[*]}"
python3 Tools/bake_track.py "${COURSES[@]}"
bash Tools/blender.sh Tools/props/build.py
bash Tools/blender.sh Tools/effects/build.py
for car in ${CARS[@]+"${CARS[@]}"}; do bash Tools/blender.sh "Tools/cars/$car.py" -- export quiet; done
python3 Tools/export_web_car.py "$WEB_GAME" "${WEB_CARS[@]}"
for car in "${WEB_CARS[@]}"; do bash Tools/blender.sh Tools/cars/web_car.py -- "$car"; done
python3 Tools/prepare_pig_source.py "${RIGGED_CARS[@]}"

echo "3/4 Checks and native build"
python3 Tests/test_assets.py
if ! $ASSETS_ONLY; then
  mkdir -p GeneratedInput/test-tmp
  TMPDIR="$PWD/GeneratedInput/test-tmp" OCTANE_WEB="$WEB_GAME" node --test Tests/*_parity.mjs
  python3 Tools/ue.py build
fi

echo "4/4 Import into Unreal"
python3 Tools/ue.py kit
python3 Tools/ue.py props
python3 Tools/ue.py effects
python3 Tools/ue.py sounds
python3 Tools/ue.py track "${COURSES[@]}"
python3 Tools/ue.py car ${CARS[@]+"${CARS[@]}"} "${WEB_CARS[@]}" "${RIGGED_CARS[@]}"
echo "Ready. Start the game with Tools/run-mac.sh"
