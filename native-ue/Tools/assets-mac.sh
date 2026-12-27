#!/usr/bin/env bash
# Rebuild and import a selected car/course, or all assets, without starting the visible game.
set -euo pipefail
cd "$(dirname "$0")/.."
car="${1:-}"
track="${2:-}"
if [[ -n "$car" && -n "$track" ]]; then
  echo 'Choose CAR or TRACK, not both.' >&2; exit 2
fi
if [[ -z "$car" && -z "$track" ]]; then
  exec bash Tools/setup-mac.sh --assets-only
fi
if [[ -n "$car" ]]; then
  source=$(node --input-type=module -e 'import {vehicleAsset} from "../assets/vehicles/catalog.mjs"; console.log(vehicleAsset(process.argv[1]).nativeDefault)' "$car")
  [[ "$source" != unsupported ]] || { echo "$car is not in the native driving catalog" >&2; exit 2; }
  case "${MODEL_SOURCE:-default}" in
    default) ;;
    shared) source=shared ;;
    detailed) [[ "$source" == detailed ]] || { echo "$car has no separate native-detail source" >&2; exit 2; } ;;
    *) echo 'MODEL_SOURCE must be default, shared, or detailed' >&2; exit 2 ;;
  esac
  if [[ "$source" == shared && "$(node --input-type=module -e 'import {vehicleAsset} from "../assets/vehicles/catalog.mjs"; console.log(vehicleAsset(process.argv[1]).nativeSource||"")' "$car")" == rigged-glb ]]; then
    python3 Tools/prepare_pig_source.py "$car"
  elif [[ "$source" == shared ]]; then
    python3 Tools/export_web_car.py "${WEB_GAME:-..}" "$car"
    bash Tools/blender.sh Tools/cars/web_car.py -- "$car"
  else
    bash Tools/blender.sh "Tools/cars/$car.py" -- export quiet
  fi
  python3 Tools/ue.py car "$car"
else
  case "$track" in lake|cape|blossom|orbit|forest|city|mesa|alpine|neon) ;; *) echo "Unknown track: $track" >&2; exit 2 ;; esac
  [[ -f "GeneratedInput/routes/$track.json" ]] || { echo 'Run make setup first.' >&2; exit 1; }
  python3 Tools/bake_track.py "$track"
  python3 Tools/ue.py track "$track"
fi
