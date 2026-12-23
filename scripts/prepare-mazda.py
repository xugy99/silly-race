"""Convert the owner-provided Car2022 Sketchfab export offline. No network access.

Usage: python scripts/prepare-mazda.py INPUT.glb OUTPUT.glb
Requires numpy 2, scipy and Pillow. Mesh and component indices below belong
to this specific revision. Check the digest before interpreting them.
"""

import io
import json
import struct
import sys
from collections import defaultdict
from hashlib import sha256
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.csgraph import connected_components

source, output = map(Path, sys.argv[1:])
payload = source.read_bytes()
if sha256(payload).hexdigest() != "0065b24b9bcc6d94cfab12c86b474eeef90f07d641b909ff2d7c7fd02ba980ba":
    raise SystemExit("Unexpected input. Check the mesh layout and credit before converting.")
header_size = struct.unpack_from("<I", payload, 12)[0]
g = json.loads(payload[20 : 20 + header_size])


def buf(j):
    v = g["bufferViews"][j]
    i = v.get("byteOffset", 0) + 28 + header_size
    return payload[i : i + v["byteLength"]]


def data(j):
    a = g["accessors"][j]
    return np.frombuffer(
        buf(a["bufferView"]),
        np.float32 if a["componentType"] == 5126 else np.uint32,
        offset=a.get("byteOffset", 0),
        count=a["count"] * dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)[a["type"]],
    ).reshape(a["count"], -1)


def read(i):
    p = g["meshes"][i]["primitives"][0]
    a = p["attributes"]
    return (
        data(a["POSITION"]),
        data(a["NORMAL"]),
        data(a["TEXCOORD_0"]) if "TEXCOORD_0" in a else None,
        data(p["indices"]).reshape(-1, 3),
        p["material"],
    )


def parts(i):
    """Sort shells by triangle count after joining vertices along UV seams."""
    v, n, u, t, m = read(i)
    _, ids = np.unique(v.round(4), axis=0, return_inverse=True)
    a = ids[t]
    _, lbl = connected_components(
        coo_matrix((np.ones(3 * len(a)), (a.ravel(), a[:, [1, 2, 0]].ravel())), shape=(max(ids) + 1,) * 2),
        directed=False,
    )
    labels = lbl[a[:, 0]]
    for j in np.argsort(-np.bincount(labels)):
        indices = np.where(labels == j)[0]
        if not len(indices):
            continue
        pts = v[t[indices]].reshape(-1, 3)
        yield indices, pts.min(0), pts.max(0)


groups = defaultdict(list)

# Each connected shell is assigned to a material or a moving part before
# combining draw calls. Preserve the original material on the fixed controls.
for i in range(48):
    v, n, u, t, m = read(i)
    names = [
        "Gear",
        "Paint",
        "Engine",
        "Under",
        "EngineTop",
        "EngineTop",
        "Trim",
        "Black",
        "Floor",
        "Lamp",
        "Chrome",
        "Tail",
        "Tail",
        "Light",
        "Light",
        "Light",
        "Light",
        "Amber",
        "Stop",
        "Reverse",
        "Icons",
        "Cloth",
        "Lens",
        "Tyre",
    ]
    labels = np.full(len(t), names[m], dtype="U24")
    for j, (idx, lo, hi) in enumerate(parts(i)):
        key = (i, j)
        x, y, z = lo
        X, Y, Z = hi
        if key in [(14, 4), (14, 5)]:
            labels[idx] = "MirrorPaint"
        elif key in [(25, 1), (26, 1)]:
            labels[idx] = "MirrorBase"
        elif key in [(37, 3), (37, 4)]:
            labels[idx] = "MirrorL" if X > -12 else "MirrorR"
        elif key == (24, 3):
            labels[idx] = "Antenna"
        elif key in [(31, 0), (31, 4), (39, 8)]:
            labels[idx] = "CabinMirror"
        elif key in [(37, 5), (38, 14)]:
            labels[idx] = "Speakers"
        elif key == (16, 0) or key == (33, 2) or (y > 8.31 and Y < 9.5 and z > 3.5 and x > -11.4 and X < -9):
            labels[idx] = "Steering" + names[m]
        elif (
            i in (19, 33, 45, 46)
            and z > 3.8
            and y > 7.05
            and Y < 7.85
            and x > -11.4
            and X < -9
            and key != (19, 1)
        ):
            labels[idx] = "Dials" + names[m]
        elif key == (45, 10):
            labels[idx] = "Radio"
        elif key in [(18, 7), (21, 1), (21, 4), (21, 5), (21, 6), (21, 21), (33, 15), (45, 6)]:
            labels[idx] = "Levers" + names[m]
        elif i == 46 and j in [0, 1, 8, 9, 12, 13]:
            labels[idx] = "Window"
        elif i == 40 and z > 3.7:
            labels[idx] = "Stop"
        elif i == 38 and j == 2:
            labels[idx] = "Tail"
        elif i == 14 and j in range(6, 14):
            labels[idx] = "Paint"
        elif i == 14 and j < 4:
            labels[idx] = "Black"
        elif i == 7 or i == 6:
            labels[idx] = "Light"
        elif i == 22 and j in [0, 1, 4]:
            labels[idx] = "Console"
        elif i in (15, 16, 17, 18, 19, 20, 21, 22, 25, 26, 30, 31) and y > 5 and Y < 17.5:
            labels[idx] = "Cabin"
    if i in (34, 35, 36, 37, 47):
        a, bz, c = v[t].mean(1).T
        for f in [True, False]:
            for left in [True, False]:
                mask = (abs(bz - (4.23 if f else 16.61)) < 1.56) & (c < 3.1) & ((a > -12) == left)
                labels[mask] = "wheel_" + ("F" if f else "R") + ("L" if left else "R") + "_" + names[m]
    for name in np.unique(labels):
        ids, tri = np.unique(t[labels == name], return_inverse=True)
        q = v[ids].copy()
        norm = n[ids].copy()
        # Convert the Z-up source to metres, with the front facing -Z.
        if name.startswith("wheel"):
            center = [
                -8.668515 if name[7] == "L" else -15.4725,
                4.226775 if name[6] == "F" else 16.6134,
                1.55516,
            ]
            scale = [-0.205 / 1.4736, 0.6524 / 3.0734, 0.6524 / 3.0734]
        else:
            if i == 14 and name == "Paint":
                q[:, 0] = -12.079055 + (q[:, 0] + 12.079055) * 0.993
            center = [-12.079055, 10.630385, 0.018503]
            scale = [-1.781 / 8.37629, 4.745 / 22.061829, 1.44 / 6.793847]
        q = ((q - center) * scale)[:, [0, 2, 1]]
        norm = (norm / scale)[:, [0, 2, 1]]
        norm /= np.maximum(np.linalg.norm(norm, axis=1, keepdims=True), 1e-10)
        if name.startswith("wheel"):
            # The lips sit slightly outside the 16 inch bead. Keep the contact patch.
            r = np.linalg.norm(q[:, 1:], axis=1)
            factor = np.interp(r, [0.26, 0.306], [0.84, 1]) if m == 23 else 0.84
            q[:, 1:] *= np.broadcast_to(factor, r.shape)[:, None]
        if name == "Paint":
            # Smooth noisy reflections using adjacent normals across gently curved
            # panels. Do not average across creases or separated panel seams.
            ids = tri.reshape(-1, 3)
            a = ids.ravel()
            b = ids[:, [1, 2, 0]].ravel()

            def unit(z):
                return z / np.maximum(np.linalg.norm(z, axis=1, keepdims=True), 1e-9)

            # Calculate a smooth exterior normal without averaging in the backs
            # of folded edges. Split corners on hard creases first.
            v0, v1, v2 = q[ids].transpose(1, 0, 2)
            face = np.cross(v1 - v0, v2 - v0)
            fn = unit(face)
            adj = csr_matrix((np.ones(len(a)), (a, np.arange(len(a)))), shape=(len(q), len(a)))
            pairs = (adj.T @ adj).tocoo()
            l = pairs.row
            r = pairs.col
            dots = (fn[l // 3] * fn[r // 3]).sum(1)
            w = np.clip((dots - 0.78) / 0.18, 0, 1)
            dst = csr_matrix((w, (l, r // 3)), shape=(len(a), len(face)))
            nn = unit(dst @ (fn * np.linalg.norm(face, axis=1, keepdims=True) ** 0.65))
            nn[np.linalg.norm(nn, axis=1) < 0.5] = norm[a[np.linalg.norm(nn, axis=1) < 0.5]]
            _, keep, inv = np.unique(np.c_[a, nn.round(2)], axis=0, return_index=True, return_inverse=True)
            q = q[a[keep]]
            norm = nn[keep]
            u = None
            tri = ids = inv.reshape(-1, 3)
            a = ids.ravel()
            b = ids[:, [1, 2, 0]].ravel()
            d = (norm[a] * norm[b]).sum(1)
            w = np.clip((d - 0.84) / 0.13, 0, 1)
            mat = csr_matrix((w, (a, b)), shape=(len(q),) * 2)
            mat = mat + mat.T
            for k in range(2):
                norm = unit(3 * norm + mat @ norm)
        groups[name].append((q, norm, u[ids] if u is not None else None, tri.reshape(-1, 3)))

# Emit plain GLB 2.0 with tightly packed, four-byte-aligned views.
doc = dict(
    asset=dict(version="2.0", extras=g["asset"]["extras"], generator="Octane GP"),
    scene=0,
    scenes=[dict(nodes=[])],
    nodes=[],
    meshes=[],
    materials=[],
    accessors=[],
    bufferViews=[],
    images=[],
    textures=[],
)
blob = bytearray()


def add(key, d):
    doc[key].append(d)
    return len(doc[key]) - 1


def view(data):
    k = add("bufferViews", dict(buffer=0, byteOffset=len(blob), byteLength=len(data)))
    blob.extend(data)
    blob.extend(bytes(-len(blob) % 4))
    return k


def attr(arr, typ, code=5126):
    a = dict(bufferView=view(arr.tobytes()), componentType=code, count=len(arr), type=typ)
    if typ == "VEC3":
        a.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
    return add("accessors", a)


maps = dict(Engine=3, Under=5, EngineTop=6, Floor=8, Lamp=10, Light=12, Amber=14, Icons=16, Cloth=17, Tyre=19)
mats = {}
for name, chunks in groups.items():
    mat = name.split("_")[-1].removeprefix("Steering").removeprefix("Levers").removeprefix("Dials")
    if mat not in mats:
        pbr = dict(metallicFactor=0, roughnessFactor=0.6)
        if mat in ["Paint", "MirrorPaint"]:
            pbr.update(baseColorFactor=[0.381326, 0.401978, 0.417885, 1], metallicFactor=0.77, roughnessFactor=0.43)
        elif mat in ["Black", "Cabin", "Antenna", "CabinMirror", "Speakers", "Gear", "MirrorBase"]:
            pbr["baseColorFactor"] = [0.031, 0.032, 0.034, 1]
        elif mat in ["Window", "Lens"]:
            pbr["baseColorFactor"] = [0.04, 0.08, 0.1, 0.28]
        elif mat in ["Tail", "Stop"]:
            pbr["baseColorFactor"] = [0.6, 0.01, 0.01, 1]
        if mat in maps:
            image = (
                Image.open(io.BytesIO(buf(g["images"][maps[mat]]["bufferView"]))).convert("RGBA").convert("RGB")
            )
            out = io.BytesIO()
            image.save(out, "JPEG", quality=94, optimize=True, subsampling=0)
            pbr["baseColorTexture"] = dict(
                index=add(
                    "textures",
                    dict(source=add("images", dict(bufferView=view(out.getvalue()), mimeType="image/jpeg"))),
                )
            )
        mats[mat] = add(
            "materials",
            dict(
                name=mat, pbrMetallicRoughness=pbr, alphaMode="BLEND" if mat in ["Window", "Lens"] else "OPAQUE"
            ),
        )
    pos = np.vstack([q for q, n, u, t in chunks]).astype("f")
    attrs = dict(
        POSITION=attr(pos, "VEC3"), NORMAL=attr(np.vstack([n for q, n, u, t in chunks]).astype("f"), "VEC3")
    )
    if name in ["Cabin", "SteeringBlack"]:
        attrs["TEXCOORD_0"] = attr(
            np.stack([pos[:, 0] + pos[:, 2] * 0.55, pos[:, 1] + pos[:, 2] * 0.55], 1), "VEC2"
        )
    if mat in maps:
        attrs["TEXCOORD_0"] = attr(np.vstack([u for q, n, u, t in chunks]), "VEC2")
    elif mat.startswith("Mirror") and mat[-1] in "LR":
        s = (pos - pos.min(0)) / np.ptp(pos, axis=0)
        attrs["TEXCOORD_0"] = attr(
            np.stack([(0.72 if mat[-1] == "L" else 0.28) + (0.5 - s[:, 0]) * 0.23, s[:, 1]], 1), "VEC2"
        )
    off = 0
    tri = []
    for q, n, u, t in chunks:
        tri.append(t + off)
        off += len(q)
    ix = np.vstack(tri).ravel()
    ind = attr(ix.astype("H" if off < 65536 else "I"), "SCALAR", 5123 if off < 65536 else 5125)
    mesh = add("meshes", dict(name=name, primitives=[dict(attributes=attrs, indices=ind, material=mats[mat])]))
    node = dict(name=name, mesh=mesh)
    if name.startswith("wheel_"):
        node["translation"] = [
            -0.7695 if name[7] == "L" else 0.7695,
            0.3262,
            -1.39 if name[6] == "F" else 1.285,
        ]
    doc["scenes"][0]["nodes"].append(add("nodes", node))

doc["buffers"] = [dict(byteLength=len(blob))]
s = json.dumps(doc, separators=(",", ":")).encode()
s += b" " * (-len(s) % 4)
output.write_bytes(
    struct.pack("<4sIII4s", b"glTF", 2, 28 + len(s) + len(blob), len(s), b"JSON")
    + s
    + struct.pack("<I4s", len(blob), b"BIN\0")
    + blob
)
