"""Apply the GG side/front diagram's bonnet-height correction to donor geometry.

The 2007 four-door orthographic reference has a 4690 mm outline, so its
vertical landmarks are used here; China specifications govern total dimensions.
Keep the original grille meshes. Translate the complete upper nose together,
not separate pieces, tapering to the unchanged bumper, fenders and windshield.
"""
import json
import math
import struct
import sys
from pathlib import Path


def smooth(x, lo, hi):
    t = min(1., max(0., (x-lo)/(hi-lo)))
    return t*t*(3-2*t), 6*t*(1-t)/(hi-lo)


def align(path):
    b = path.read_bytes()
    length = struct.unpack_from('<I', b, 12)[0]
    doc = json.loads(b[20:20+length])
    raw = bytearray(b[28+length:])
    if doc['asset'].get('extras', {}).get('noseAlignment'):
        raise ValueError('Already aligned: '+str(path))
    def access(i):
        a=doc['accessors'][i]; v=doc['bufferViews'][a['bufferView']]
        assert a['componentType']==5126 and a['type']=='VEC3'
        base=v.get('byteOffset',0)+a.get('byteOffset',0)
        return a, [base+k*v.get('byteStride',12) for k in range(a['count'])]
    # This is a single continuous displacement field. Upper grille/bar and
    # headlights receive the same displacement; no grille material or topology
    # is changed. Lower intake and wheel positions have zero displacement.
    exterior={'Paint','Black','Trim','Chrome','Icons','Amber','Lamp','Lens','Light','Window'}
    for m in doc['meshes']:
        if m['name'] not in exterior: continue
        for p in m['primitives']:
            attrs=p['attributes']; pa,po=access(attrs['POSITION']); na,no=access(attrs['NORMAL'])
            low=[math.inf]*3;high=[-math.inf]*3
            for a, n in zip(po,no):
                x,y,z=struct.unpack_from('<3f',raw,a)
                nx,ny,nz=struct.unpack_from('<3f',raw,n)
                h,dh=smooth(y,.51,.60); g,dg=smooth(-z,.83,1.40)
                dy=.035*h*g
                y+=dy
                ny0=ny/(1+.035*dh*g)
                nz+=.035*h*dg*ny0
                d=max(math.sqrt(nx*nx+ny0*ny0+nz*nz),1e-12)
                struct.pack_into('<3f',raw,a,x,y,z)
                struct.pack_into('<3f',raw,n,nx/d,ny0/d,nz/d)
                for k,v in enumerate((x,y,z)):low[k]=min(low[k],v);high[k]=max(high[k],v)
            pa['min']=low;pa['max']=high;na.pop('min',None);na.pop('max',None)
    doc['asset'].setdefault('extras',{})['noseAlignment']={'riseM':.035,'reference':'2007 GG four-door orthographic; original grilles retained'}
    j=json.dumps(doc,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
    assert len(raw)%4==0
    path.with_suffix('.tmp').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(raw),len(j),b'JSON')+j+struct.pack('<I4s',len(raw),b'BIN\0')+raw)
    path.with_suffix('.tmp').replace(path)
    print(path,'aligned')

for name in sys.argv[1:]: align(Path(name))
