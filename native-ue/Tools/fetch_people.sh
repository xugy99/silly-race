#!/usr/bin/env bash
# Human Base Meshes 1.4.1 (CC0, Blender Studio; realistic bodies by Dan Ulrich). Used for spectators and marshals.
set -euo pipefail
cd "$(dirname "$0")/.."; mkdir -p .cache/people && cd .cache/people
[[ -f base.blend ]] && exit 0
name=human-base-meshes-bundle-v1.4.1
curl -sSfL -o base.zip "https://download.blender.org/demo/asset-bundles/human-base-meshes/$name.zip"
unzip -qo base.zip "$name/human_base_meshes_bundle.blend"; mv "$name/human_base_meshes_bundle.blend" base.blend; rmdir "$name"; rm base.zip
