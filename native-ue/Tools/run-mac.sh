#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
UE_ROOT="${UE_ROOT:-/Users/Shared/Epic Games/UE_5.9}"
EDITOR="$UE_ROOT/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
[[ -f GeneratedInput/import-success.json ]] || { echo "Run Tools/setup-mac.sh first"; exit 1; }
exec "$EDITOR" "$PWD/OctaneNative.uproject" /Game/Maps/Lakeside -game -windowed -ResX=1920 -ResY=1080 -quality=maximum "$@"
