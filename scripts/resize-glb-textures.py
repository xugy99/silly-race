#!/usr/bin/env python3
"""Resize embedded PNG/JPEG textures on macOS, retaining mesh and material data."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import struct
import subprocess
from tempfile import TemporaryDirectory

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--max-size", type=int, default=1536)
args = parser.parse_args()

blob = args.source.read_bytes()
magic, version, total, json_length, kind = struct.unpack_from("<4sIIII", blob)
if (magic, version, total, kind) != (b"glTF", 2, len(blob), 0x4E4F534A):
    raise ValueError("Expected a complete GLB 2.0 file")
data = json.loads(blob[20:20+json_length])
start = 20+json_length
binary_length, binary_type = struct.unpack_from("<II", blob, start)
if binary_type != 0x004E4942 or start+8+binary_length != len(blob) or len(data["buffers"]) != 1:
    raise ValueError("Expected one embedded binary GLB buffer")
binary = memoryview(blob)[start+8:]
views = data["bufferViews"]

def original(index):
    view = views[index]
    offset = view.get("byteOffset", 0)
    return binary[offset:offset+view["byteLength"]]

with TemporaryDirectory() as scratch:
    images = {
        image["bufferView"]: image["mimeType"]
        for image in data.get("images", [])
        if "bufferView" in image and image.get("mimeType") in ("image/png", "image/jpeg")
    }

    def resize(item):
        index, mime = item
        ext = "png" if mime == "image/png" else "jpg"
        source = Path(scratch) / f"{index}.{ext}"
        result = Path(scratch) / f"{index}-result.{ext}"
        source.write_bytes(original(index))
        subprocess.run(["sips", "-Z", str(args.max_size), str(source), "--out", str(result)],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        content = result.read_bytes()
        return index, content if len(content) < len(original(index)) else None

    with ThreadPoolExecutor(max_workers=4) as pool:
        replacements = {i: payload for i, payload in pool.map(resize, images.items()) if payload}

    out = bytearray()
    for index, view in enumerate(views):
        payload = replacements.get(index)
        if payload is None:
            payload = original(index)
        view["byteOffset"] = len(out)
        view["byteLength"] = len(payload)
        out.extend(payload)
        out.extend(bytes(-len(out) % 4))

data["buffers"][0]["byteLength"] = len(out)
meta = json.dumps(data, separators=(",", ":")).encode()
meta += b" " * (-len(meta) % 4)
length = 12 + 8 + len(meta) + 8 + len(out)
args.output.parent.mkdir(parents=True, exist_ok=True)
with args.output.open("wb") as output:
    output.write(struct.pack("<4sIIII", b"glTF", 2, length, len(meta), 0x4E4F534A))
    output.write(meta)
    output.write(struct.pack("<II", len(out), 0x004E4942))
    output.write(out)
print(f"Resized {len(replacements)}/{len(images)} textures: {len(blob)/1e6:.1f} → {length/1e6:.1f} MB; geometry retained")
