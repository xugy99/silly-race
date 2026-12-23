"""Fit the GG donor to China sedan dimensions without changing the wheelbase."""
import json, math, struct, sys
from pathlib import Path

OLD_R=.3262; NEW_R=.31595
Z_FRONT=-1.39; Z_REAR=1.285
X_SCALE=1.780/1.781; Y_SCALE=1.435/1.440

def recalc(path):
    b=path.read_bytes(); n=struct.unpack_from('<I',b,12)[0]
    doc=json.loads(b[20:20+n]); raw=bytearray(b[28+n:])
    if doc['asset'].get('extras',{}).get('chinaDimensions'):
        raise ValueError('Already fitted: '+str(path))
    def accessor(i):
        a=doc['accessors'][i];v=doc['bufferViews'][a['bufferView']]
        assert a['type']=='VEC3' and a['componentType']==5126
        off=v.get('byteOffset',0)+a.get('byteOffset',0)
        stride=v.get('byteStride',12)
        return a, [off+k*stride for k in range(a['count'])]

    def unit(x,y,z):
        d=max(math.sqrt(x*x+y*y+z*z),1e-12)
        return x/d,y/d,z/d

    def body(p,n):
        x,y,z=p; nx,ny,nz=n
        if z<Z_FRONT:
            kz=1-.0375/(2.3725+Z_FRONT)
            zz=Z_FRONT+(z-Z_FRONT)*kz
        elif z>Z_REAR:
            kz=1-.0375/(2.3725-Z_REAR)
            zz=Z_REAR+(z-Z_REAR)*kz
        else:
            kz=1;zz=z
        return (x*X_SCALE,y*Y_SCALE,zz),unit(nx/X_SCALE,ny/Y_SCALE,nz/kz)

    def tyre(p,n):
        x,y,z=p;nx,ny,nz=n
        radius=math.hypot(y,z)
        if radius<=.22:return p,n
        # Preserve the 16-inch rim/bead and compress the sidewall height only.
        dr=(NEW_R-.22)/(OLD_R-.22)
        rr=.22+(radius-.22)*dr
        yr,zr=y/radius,z/radius
        radial=ny*yr+nz*zr
        tangential=-ny*zr+nz*yr
        return (x,yr*rr,zr*rr),unit(nx,radial/dr*yr-tangential*radius/rr*zr,radial/dr*zr+tangential*radius/rr*yr)

    for node in doc['nodes']:
        if node.get('name','').startswith('wheel_'):
            tr=node['translation']; assert abs(tr[1]-OLD_R)<.0001
            tr[0]=math.copysign(.770,tr[0]);tr[1]=NEW_R
    for m in doc['meshes']:
        name=m['name']
        if name.startswith('wheel_') and not name.endswith('_Tyre'):continue
        mapping=tyre if name.startswith('wheel_') else body
        for p in m['primitives']:
            att=p['attributes'];pa,po=accessor(att['POSITION']);na,no=accessor(att['NORMAL'])
            assert len(po)==len(no)
            low=[math.inf]*3;high=[-math.inf]*3
            for a,b in zip(po,no):
                xyz,normal=mapping(struct.unpack_from('<3f',raw,a),struct.unpack_from('<3f',raw,b))
                struct.pack_into('<3f',raw,a,*xyz);struct.pack_into('<3f',raw,b,*normal)
                for i in range(3):
                    low[i]=min(low[i],xyz[i]);high[i]=max(high[i],xyz[i])
            pa['min']=low;pa['max']=high
            na.pop('min',None);na.pop('max',None)
    doc['asset'].setdefault('extras',{})['chinaDimensions']={'lengthM':4.670,'widthM':1.780,'heightM':1.435,'wheelbaseM':2.675,'tyre':'205/55R16'}
    j=json.dumps(doc,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
    assert len(raw)%4==0
    path.with_suffix('.tmp').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(j)+len(raw),len(j),b'JSON')+j+struct.pack('<I4s',len(raw),b'BIN\0')+raw)
    path.with_suffix('.tmp').replace(path)
    print(path, 'fitted')

for name in sys.argv[1:]:recalc(Path(name))
