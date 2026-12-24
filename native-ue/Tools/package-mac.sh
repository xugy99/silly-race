#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
UE_ROOT="${UE_ROOT:-/Users/Shared/Epic Games/UE_5.9}"
[[ -f GeneratedInput/import-success.json ]] || { echo "Run Tools/setup-mac.sh first"; exit 1; }
exec "$UE_ROOT/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$PWD/OctaneNative.uproject" -platform=Mac -clientconfig=Shipping -build -cook -stage -pak -package -archive -archivedirectory="$PWD/Builds" -unattended -nop4
