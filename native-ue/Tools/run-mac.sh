#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
UE_ROOT="${UE_ROOT:-/Users/Shared/Epic Games/UE_5.9}"
EDITOR="$UE_ROOT/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
[[ -f GeneratedInput/import-success.json ]] || { echo "Run Tools/setup-mac.sh first"; exit 1; }
args=("$@")
defaults=()
has_x=false; has_y=false
for arg in "${args[@]}"; do
  case "$arg" in -ResX=*) has_x=true;; -ResY=*) has_y=true;; esac
done
$has_x || defaults+=(-ResX=960)
$has_y || defaults+=(-ResY=540)
exec "$EDITOR" "$PWD/OctaneNative.uproject" /Game/Maps/Lakeside -game -windowed -nosound "${defaults[@]}" "${args[@]}"
