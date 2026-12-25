#!/usr/bin/env bash
# Downloads the pinned Blender release (GPL, build tool only) into .cache, and checks its published SHA-256.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=5.3.1
mkdir -p .cache/blender && cd .cache/blender
[[ -x Blender.app/Contents/MacOS/Blender ]] && { echo "Blender is ready"; exit 0; }
base="https://download.blender.org/release/Blender${VERSION%.*}"; image="blender-$VERSION-macos-arm64.dmg"
curl -sSfO "$base/$image"; curl -sSfO "$base/blender-$VERSION.sha256"
grep "$image" "blender-$VERSION.sha256" | shasum -a 256 -c -
mount="$(mktemp -d)"; hdiutil attach -nobrowse -readonly -mountpoint "$mount" "$image" >/dev/null
cp -R "$mount/Blender.app" .; hdiutil detach "$mount" >/dev/null; rm "$image"
