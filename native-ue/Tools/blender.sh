#!/usr/bin/env bash
# Runs a Blender Python script without a window. Usage: Tools/blender.sh Tools/cars/<key>.py [-- args]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BLENDER="${BLENDER:-$ROOT/.cache/blender/Blender.app/Contents/MacOS/Blender}"
[[ -x "$BLENDER" ]] || { echo "Run Tools/fetch_blender.sh first, or set BLENDER"; exit 1; }
script="$1"; shift
export PYTHONPATH="$ROOT/Tools:$ROOT/Tools/cars" PYTHONDONTWRITEBYTECODE=1
exec python3 "$ROOT/Tools/slots.py" blender 2 "$BLENDER" -b --factory-startup --python-use-system-env --python-exit-code 1 -P "$script" "$@"
