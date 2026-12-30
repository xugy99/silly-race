#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
UE_ROOT="${UE_ROOT:-/Users/Shared/Epic Games/UE_5.9}"
[[ -f Content/Maps/Lake.umap ]] || { echo "Run make setup first"; exit 1; }
mkdir -p Builds GeneratedInput/logs
rm -f Builds/.shipping-ready
stamp=$(mktemp "$PWD/Builds/.shipping-start.XXXXXX")
trap 'rm -f "$stamp"' EXIT
python3 Tools/run-guarded-mac.py --nice 10 --timeout 7200 -- \
  "$UE_ROOT/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$PWD/OctaneNative.uproject" \
  -platform=Mac -clientconfig=Shipping -build -cook -stage -pak -package -archive -ubtargs=-MaxParallelActions=8 \
  -archivedirectory="$PWD/Builds" -unattended -nop4 "-AdditionalCookerOptions=-silent -nosplash -nosound ${OCTANE_COOK_OPTIONS:-}" \
  2>&1 | tee GeneratedInput/logs/package.log
app=Builds/Mac/OctaneNative-Mac-Shipping.app
[[ -d "$app" ]] || { echo 'Packaging did not produce the expected app' >&2; exit 1; }
/usr/bin/codesign --verify "$app"
mv "$stamp" Builds/.shipping-ready
printf 'Packaged: %s\n' "$app"
