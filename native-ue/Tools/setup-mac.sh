#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
REPO="$(cd .. && pwd)"
UE_ROOT="${UE_ROOT:-/Users/Shared/Epic Games/UE_5.9}"
BUILD="$UE_ROOT/Engine/Build/BatchFiles/Mac/Build.sh"
EDITOR="$UE_ROOT/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
[[ "$(uname -s)" == Darwin ]] || { echo "Native build requires macOS"; exit 1; }
[[ -x "$BUILD" && -x "$EDITOR" ]] || { echo "Set UE_ROOT to your installed UE 5.9"; exit 1; }
command -v python3 >/dev/null; command -v node >/dev/null
xcodebuild -version
mem="$(sysctl -n hw.memsize)"
jobs=2
if (( mem >= 34359738368 )); then jobs=4; fi
jobs="${UE_JOBS:-$jobs}"
echo "Build parallelism: $jobs; physical RAM: $((mem/1024/1024/1024)) GiB"
mkdir -p GeneratedInput
rm -f GeneratedInput/import-success.json
node Tools/export_route.mjs "$REPO"
python3 Tools/prepare_car.py "$REPO/assets/vehicle-previews/mclaren-mcl39.glb" GeneratedInput
python3 Tools/prepare_world.py "$REPO" GeneratedInput
python3 Tools/prepare_water.py
python3 Tools/export_cockpit.py "$REPO" GeneratedInput
python3 Tests/test_assets.py
"$BUILD" OctaneNativeEditor Mac Development -Project="$ROOT/OctaneNative.uproject" -MaxParallelActions="$jobs"
"$EDITOR" "$ROOT/OctaneNative.uproject" -run=pythonscript -script="$ROOT/Tools/import_native.py" -AllowCommandletRendering -unattended -nop4 -nosplash -nosound -log
[[ -f GeneratedInput/import-success.json ]] || { echo "Editor import incomplete (see logs)"; exit 1; }
echo "Native project built and imported. Run Tools/run-mac.sh"
