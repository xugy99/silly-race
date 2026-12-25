#!/usr/bin/env bash
# Play the game. Options are in the game's menus; any option can also be passed, for example -track=cape -time=Dusk.
set -euo pipefail
cd "$(dirname "$0")/.."
UE_ROOT="${UE_ROOT:-/Users/Shared/Epic Games/UE_5.9}"
EDITOR="$UE_ROOT/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor"
[[ -f Content/Maps/Lake.umap ]] || { echo "Run Tools/setup-mac.sh first"; exit 1; }
exec "$EDITOR" "$PWD/OctaneNative.uproject" -game "$@"
