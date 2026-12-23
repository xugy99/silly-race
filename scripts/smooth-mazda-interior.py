"""Weld-compatible, crease-preserving interior normal repair (no geometry changes)."""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix

def smooth(path):
    b=path.read_bytes()
    n=struct.unpack_from("<I",b,12)[0]
    j=json.loads(b[20:20+n])
    raw=bytearray(b[28+n:])
    def acc(i):
        a=j["accessors"][i];v=j["bufferViews"][a["bufferView"]];o=v.get("byteOffset",0)+a.get("byteOffset",0)
        typ={5126:"<f4",5125:"<u4",5123:"<u2",5121:"u1"}[a["componentType"]]
        k=3 if a["type"]=="VEC3" else 1
        size=np.dtype(typ).itemsize
        return np.ndarray((a["count"],k),dtype=typ,buffer=raw,offset=o,strides=(v.get("byteStride",k*size),size))
    for m in j["meshes"]:
        if m["name"] not in {"Cabin","Console","SteeringBlack","Cloth"}:continue
        for p in m["primitives"]:
            xyz=acc(p["attributes"]["POSITION"])
            normal=acc(p["attributes"]["NORMAL"])
            original=normal.copy()
            _,group=np.unique(xyz.round(4),axis=0,return_inverse=True)
            ix=np.arange(len(xyz))
            adjacency=csr_matrix((np.ones(len(ix)),(group,ix)))
            pairs=(adjacency.T@adjacency).tocoo();r,c=pairs.row,pairs.col
            dots=(original[r]*original[c]).sum(1)
            # Merge coincident normals only on the same smooth surface.
            weight=np.clip((dots-.68)/.32,0,1)**2
            mat=csr_matrix((weight,(r,c)),shape=(len(ix),len(ix)))
            blended=original*2+mat@original
            # Smooth nearby normals along triangle adjacency, retaining seams.
            tri=acc(p["indices"]).reshape(-1,3)
            a=tri.ravel();d=tri[:,[1,2,0]].ravel()
            dot=(original[a]*original[d]).sum(1)
            w=np.clip((dot-.81)/.19,0,1)**2
            k=csr_matrix((w,(a,d)),shape=mat.shape);k=k+k.T
            blended=blended+(.18*(k@original))
            blended/=np.maximum(np.linalg.norm(blended,axis=1,keepdims=True),1e-9)
            normal[:]=blended
            print(path.name,m["name"],len(ix),flush=True)
    del acc
    path.with_suffix(".tmp").write_bytes(b[:28+n]+raw)
    path.with_suffix(".tmp").replace(path)

for arg in sys.argv[1:]:
    smooth(Path(arg))
