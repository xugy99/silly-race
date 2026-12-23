"""Bake a compact, deterministic vertex contact-occlusion layer for the Mazda GLB.

Usage: python scripts/bake-mazda-cabin-ao.py path/to/mazda6.glb [garage.glb]
Uses numpy and scipy; no external assets or render-time pass.
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

KINDS = {"Cabin", "Console", "Cloth", "Black", "SteeringBlack", "Gear", "Floor", "Chrome", "Speakers"}
TYPES = {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}


def bake(path: Path):
    data = path.read_bytes()
    size, kind = struct.unpack_from("<II", data, 12)
    doc = json.loads(data[20:20+size])
    buf = bytearray(data[28+size:])
    def attr(i):
        acc = doc["accessors"][i]
        view = doc["bufferViews"][acc["bufferView"]]
        n = 3 if acc["type"] == "VEC3" else 1
        dtype=np.dtype(TYPES[acc["componentType"]]);stride=view.get("byteStride",n*dtype.itemsize)
        return np.ndarray((acc["count"],n),dtype=dtype,buffer=bytes(buf),
                          offset=view.get("byteOffset",0)+acc.get("byteOffset",0),strides=(stride,dtype.itemsize))
    records = []
    samples = []
    for mesh in doc["meshes"]:
        name = mesh["name"]
        if name not in KINDS | {"Paint"}:
            continue
        for primitive in mesh["primitives"]:
            xyz = attr(primitive["attributes"]["POSITION"])
            norm = attr(primitive["attributes"]["NORMAL"])
            triangles = xyz[attr(primitive["indices"]).reshape(-1,3)]
            interior = ((triangles[:,:,0].mean(1)**2 < .92**2)
                        & (triangles[:,:,1].mean(1) > .18)
                        & (triangles[:,:,2].mean(1) > -1.25)
                        & (triangles[:,:,2].mean(1) < 1.5))
            pts = triangles[interior]
            if len(pts):
                samples.append(pts.reshape(-1,3))
                # Fill otherwise sparse triangle interiors, including large flat panels.
                for u,v in ((.33,.33),(.6,.2),(.2,.6),(.2,.2),(.5,0),(0,.5),(.5,.5)):
                    samples.append(pts[:,0]*(1-u-v)+pts[:,1]*u+pts[:,2]*v)
            if name in KINDS:
                records.append((primitive,xyz,norm,name))
    cloud = np.unique(np.concatenate(samples).round(4), axis=0)
    tree = cKDTree(cloud)
    print(path.name, "cabin samples", len(cloud), flush=True)
    for primitive, xyz, normals, name in records:
        indices = np.flatnonzero((abs(xyz[:,0])<.91)&(xyz[:,1]>.18)&(xyz[:,2]>-1.25)&(xyz[:,2]<1.5))
        color = np.ones_like(xyz,dtype="<f4")
        if not len(indices):
            continue
        pos=xyz[indices].astype(float)
        normal=normals[indices].astype(float)
        normal/=np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1e-6)
        seed=np.tile([0.,1.,0.],(len(pos),1))
        seed[abs(normal[:,1])>.9]=[1.,0.,0.]
        tangent=np.cross(normal,seed)
        tangent/=np.maximum(np.linalg.norm(tangent,axis=1,keepdims=True),1e-6)
        bitangent=np.cross(normal,tangent)
        occ=np.zeros(len(pos))
        for i in range(18):
            z=(i+.5)/18
            phi=i*2.39996323
            r=(1-z*z)**.5
            direction=z*normal+r*(np.cos(phi)*tangent+np.sin(phi)*bitangent)
            strength=np.zeros(len(pos))
            for distance in (.022,.04,.075,.12,.19):
                query=pos+.006*normal+direction*distance
                gap=tree.query(query,workers=4)[0]
                # Following the outgoing hemisphere prevents most self-hits.
                width=.0045+distance*.075
                hit=np.clip((width-gap)/width,0,1)*(1-.6*distance/.2)
                strength=np.maximum(strength,hit)
            occ+=strength
        ao=np.clip(1-occ/18*1.8,.50,1)
        color[indices]=ao[:,None]
        rgba=np.full((len(color),4),255,dtype="u1")
        rgba[:,:3]=np.rint(color*255).astype("u1")
        payload=rgba.tobytes()
        while len(buf)%4:buf.append(0)
        view=len(doc["bufferViews"])
        doc["bufferViews"].append({"buffer":0,"byteOffset":len(buf),"byteLength":len(payload),"target":34962})
        accessor=len(doc["accessors"])
        doc["accessors"].append({"bufferView":view,"componentType":5121,"normalized":True,"count":len(color),"type":"VEC4"})
        buf.extend(payload)
        primitive["attributes"]["COLOR_0"]=accessor
        print(name,len(indices),round(float(ao.min()),3),round(float(ao.mean()),3),flush=True)
    doc["buffers"][0]["byteLength"]=len(buf)
    j=json.dumps(doc,separators=(",",":")).encode()
    j+=b" "*(-len(j)%4)
    out=struct.pack("<4sII",b"glTF",2,28+len(j)+len(buf))+struct.pack("<II",len(j),kind)+j+struct.pack("<II",len(buf),0x004e4942)+buf
    path.with_suffix(".tmp").write_bytes(out)
    path.with_suffix(".tmp").replace(path)

if __name__ == "__main__":
    for p in sys.argv[1:]:
        bake(Path(p))
