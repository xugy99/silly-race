#!/usr/bin/env bash
# Play a packaged standalone game; never launches UnrealEditor.
set -euo pipefail
cd "$(dirname "$0")/.."
app="$PWD/Builds/Mac/OctaneNative-Mac-Shipping.app"
stamp="$PWD/Builds/.shipping-ready"
if [[ ! -d "$app" || ! -f "$stamp" ]]; then
  echo 'No verified current Shipping app. Run make package first.' >&2; exit 1
fi
if [[ -n "$(find Source Config Content OctaneNative.uproject -type f -newer "$stamp" -print -quit)" ]]; then
  echo 'Game source or assets changed after packaging. Run make package first.' >&2; exit 1
fi
exec open "$app" --args -nosplash "$@"
