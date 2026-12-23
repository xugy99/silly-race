"""Repair reflections on existing painted panels, retaining the donor geometry.

Use position-neighborhood normals, rejecting sharp creases, close opposite
surfaces, and normal offsets inconsistent with one curved surface. No positions,
triangles, grille or bevel shape are changed.
"""
import json
import struct
import sys
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree


def smooth(path):
    b=path.read_bytes();n=struct.unpack_from('<I',b,12)[0];doc=json.loads(b[20:20+n]);raw=bytearray(b[28+n:])
    def acc(i):
        a=doc['accessors'][i];v=doc['bufferViews'][a['bufferView']];o=v.get('byteOffset',0)+a.get('byteOffset',0)
        assert a['type']=='VEC3' and a['componentType']==5126
        return np.ndarray((a['count'],3),dtype='<f4',buffer=raw,offset=o,strides=(v.get('byteStride',12),4))
    for m in doc['meshes']:
        if m['name']!='Paint':continue
        for p in m['primitives']:
            xyz=acc(p['attributes']['POSITION']).copy();norm=acc(p['attributes']['NORMAL']);old=norm.copy()
            # Neighborhood rather than triangle index: repair mirrored seam and
            # split vertex normals across smooth surfaces, without averaging dark
            # internal material or hard body-panel edges.
            d,ix=cKDTree(xyz).query(xyz,k=32,distance_upper_bound=.080)
            valid=np.isfinite(d);ix=np.minimum(ix,len(xyz)-1)
            delta=xyz[ix]-xyz[:,None,:]; dot=(old[ix]*old[:,None,:]).sum(2)
            plane=np.abs((delta*old[:,None,:]).sum(2))
            angle=np.clip((dot-.79)/.21,0,1)**1.4
            tangent=np.exp(-(plane/.016)**2)
            weight=valid*np.exp(-(d/.049)**2)*angle*tangent
            avg=(old[ix]*weight[...,None]).sum(1)/np.maximum(weight.sum(1,keepdims=True),1.e-9)
            q=old*.30+avg*.70;q/=np.maximum(np.linalg.norm(q,axis=1,keepdims=True),1.e-9)
            norm[:]=q
            print(path.name,'paint normals',len(xyz),flush=True)
    path.with_suffix('.tmp').write_bytes(b[:28+n]+raw);path.with_suffix('.tmp').replace(path)
for arg in sys.argv[1:]:smooth(Path(arg))
