#!/usr/bin/env python3
"""Rebuild the existing CC-BY McLaren GLB into one chassis and four true wheel meshes.
All geometry remains the artist's geometry; no duplicated texture files.
Coordinates: GLTF output (UE X, UE Z, UE Y), metres. The editor verifies axis import.
"""
import argparse, array, json, math, struct
from pathlib import Path
from copy import deepcopy

def read_glb(path):
    raw=path.read_bytes()
    magic,ver,size=struct.unpack_from('<4sII',raw)
    assert magic==b'glTF' and ver==2 and size==len(raw)
    jl,jt=struct.unpack_from('<II',raw,12)
    assert jt==0x4e4f534a
    d=json.loads(raw[20:20+jl])
    bl,bt=struct.unpack_from('<II',raw,20+jl)
    assert bt==0x004e4942
    return d,bytearray(raw[28+jl:28+jl+bl])

def write_glb(path,d,b):
    b.extend(b'\0'*((-len(b))%4))
    d['buffers']=[{'byteLength':len(b)}]
    j=json.dumps(d,separators=(',',':')).encode()
    j+=b' '*((-len(j))%4)
    with path.open('wb') as f:
        f.write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(b)))
        f.write(struct.pack('<II',len(j),0x4e4f534a));f.write(j)
        f.write(struct.pack('<II',len(b),0x004e4942));f.write(b)

I=(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)
def mul(a,b):
    return tuple(sum(a[k*4+r]*b[c*4+k] for k in range(4)) for c in range(4) for r in range(4))
def transform(m,p,w=1):
    return tuple(sum(m[k*4+r]*p[k] for k in range(3))+m[12+r]*w for r in range(3))
def norm(p):
    v=math.sqrt(sum(x*x for x in p));return tuple(x/v for x in p) if v>1e-12 else (0,1,0)
def accessor(d,b,index):
    a=d['accessors'][index];v=d['bufferViews'][a['bufferView']]
    fmt={5126:'f',5125:'I',5123:'H',5121:'B'}[a['componentType']]
    n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    s=struct.Struct('<'+fmt*n);off=v.get('byteOffset',0)+a.get('byteOffset',0)
    stride=v.get('byteStride',s.size)
    return [s.unpack_from(b,off+i*stride) for i in range(a['count'])]
def add(d,b,values,kind,component):
    b.extend(b'\0'*((-len(b))%4));off=len(b)
    flat=array.array('f' if component==5126 else 'I')
    if kind=='SCALAR':flat.extend(values)
    else:
        for v in values:flat.extend(v)
    if __import__('sys').byteorder!='little':flat.byteswap()
    b.extend(flat.tobytes())
    view=len(d['bufferViews']);d['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':len(b)-off,'target':34963 if kind=='SCALAR' else 34962})
    a={'bufferView':view,'componentType':component,'count':len(values),'type':kind}
    if kind=='VEC3' and component==5126:
        a.update(min=[min(v[i] for v in values) for i in range(3)],max=[max(v[i] for v in values) for i in range(3)])
    idx=len(d['accessors']);d['accessors'].append(a);return idx
def prepare(src,out):
    d,b=read_glb(src);records=[]
    def walk(i,m=I,part='body'):
        n=d['nodes'][i]
        if 'matrix' not in n and any(k in n for k in ('translation','rotation','scale')):
            raise ValueError('Unexpected source node TRS; inspect source before changing transforms')
        m=mul(m,n.get('matrix',I))
        name=n.get('name','')
        if name.startswith('front_tire_'):part='front'
        if name.startswith('rear_tire_'):part='rear'
        if 'mesh' in n:
            for p in d['meshes'][n['mesh']]['primitives']:
                pos=[transform(m,x) for x in accessor(d,b,p['attributes']['POSITION'])]
                idx=[x[0] for x in accessor(d,b,p['indices'])]
                mat=d['materials'][p['material']]['name']
                records.append((part,mat,p,m,pos,idx))
        for c in n.get('children',[]): walk(c,m,part)
    for i in d['scenes'][d.get('scene',0)]['nodes']:walk(i)
    center={}
    for part in ('front','rear'):
        for side in (-1,1):
            pts=[v for pr,mat,p,m,vs,ind in records if pr==part and mat==part+'_tire' for v in vs if v[0]*side>0]
            assert pts
            center[part,side]=tuple((min(v[k] for v in pts)+max(v[k] for v in pts))*.5 for k in range(3))
    fz=sum(center['front',s][2] for s in (-1,1))*.5
    rz=sum(center['rear',s][2] for s in (-1,1))*.5
    scale=3.6/(fz-rz);assert .8<scale<1.2
    start_y=min(v[1] for pr,mat,p,m,vs,ind in records if mat in ('front_tire','rear_tire') for v in vs)
    # Match the browser model's dimensions and longitudinal pivot (front axle +1.78m).
    def ue(p):return ((p[2]-fz)*scale+1.78,-p[0]*scale*(2/2.117),(p[1]-start_y)*scale)
    def gl(p):return (p[0],p[2],p[1])
    centers={f'Wheel{a[0].upper()}{("L" if s==1 else "R")}':ue(c) for (a,s),c in center.items()}
    groups={k:[] for k in ('McLarenBody','WheelFL','WheelFR','WheelRL','WheelRR')}
    for part,mat,p,m,vs,index in records:
        # The front aero guards are part of the steering upright in the donor; keep their high-detail geometry attached to the chassis.
        selected=[('McLarenBody',index)] if part=='body' else [
            (f'Wheel{part[0].upper()}{("L" if side==1 else "R")}',
            [i for k in range(0,len(index),3) if (sum(vs[index[k+j]][0] for j in range(3))>0)==(side>0) for i in index[k:k+3]]) for side in (-1,1)]
        for key,tri in selected:
            if not tri:continue
            used=sorted(set(tri));remap={old:new for new,old in enumerate(used)};base=centers.get(key,(0,0,0))
            q=deepcopy(p);attrs={}
            ps=[gl(tuple(x-y for x,y in zip(ue(vs[i]),base))) for i in used]
            attrs['POSITION']=add(d,b,ps,'VEC3',5126)
            for name,aidx in p['attributes'].items():
                if name=='POSITION':continue
                if name not in ('NORMAL','TANGENT','TEXCOORD_0','TEXCOORD_1','COLOR_0'):continue
                vals=accessor(d,b,aidx)
                if name in ('NORMAL','TANGENT'):
                    # source world rotation then canonical right-handed converter (z,y,-x).
                    vs2=[]
                    for i in used:
                        u=transform(m,vals[i],0);v=norm((u[2],u[1],-u[0]))
                        vs2.append(v+(vals[i][3],) if name=='TANGENT' else v)
                    vals=vs2
                else:vals=[vals[i] for i in used]
                attrs[name]=add(d,b,vals,'VEC'+str(len(vals[0])),5126)
            q['attributes']=attrs;q['indices']=add(d,b,[remap[i] for i in tri],'SCALAR',5125)
            q.pop('extensions',None);groups[key].append(q)
    d['nodes']=[];d['meshes']=[]
    for name,p in groups.items():
        assert p,name
        i=len(d['meshes']);d['meshes'].append({'name':name,'primitives':p});d['nodes'].append({'name':name,'mesh':i})
    d['scenes']=[{'nodes':list(range(5))}];d['scene']=0
    d.pop('animations',None);d.pop('skins',None)
    out.mkdir(parents=True,exist_ok=True);write_glb(out/'McLarenRig.glb',d,b)
    (out/'rig.json').write_text(json.dumps({'wheel_centers_cm':{k:[v*100 for v in p] for k,p in centers.items()},'scale':scale,'triangles':{k:sum(d['accessors'][x['indices']]['count']//3 for x in p) for k,p in groups.items()}},indent=2))
    print((out/'rig.json').read_text())
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('output',type=Path);a=p.parse_args();prepare(a.source,a.output)
