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
  case "$car" in
    mclaren|puma|skoda|polo|mazda6|polo2009)
      [[ -n "${WEB_GAME:-}" ]] || { echo 'Set WEB_GAME to the web game checkout.' >&2; exit 2; }
      python3 Tools/export_web_car.py "$WEB_GAME" "$car"
      bash Tools/blender.sh Tools/cars/web_car.py -- "$car" ;;
    f1|ferrari|golf|comet|manta|duck|pelican)
      bash Tools/blender.sh "Tools/cars/$car.py" ;;
    *) echo "Unknown car: $car" >&2; exit 2 ;;
  esac
  python3 Tools/ue.py car "$car"
else
  case "$track" in lake|cape|blossom|orbit|forest|city|mesa|alpine|neon) ;; *) echo "Unknown track: $track" >&2; exit 2 ;; esac
  [[ -f "GeneratedInput/routes/$track.json" ]] || { echo 'Run make setup first.' >&2; exit 1; }
  python3 Tools/bake_track.py "$track"
  python3 Tools/ue.py track "$track"
fi
