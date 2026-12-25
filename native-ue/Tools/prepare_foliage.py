#!/usr/bin/env python3
"""Pack scanned firs and rocks, plus grass patches assembled from scanned tufts, into one GLB of Nanite meshes."""
import argparse,array,json,math,random,struct,sys
from pathlib import Path
from mesh_glb import GLB

ROOT=Path(__file__).resolve().parents[1];CACHE=ROOT/'.cache/polyhaven'
FIRS=('FirA','FirB','FirC');ROCKS=tuple(f'Rock{i}' for i in range(6));GRASS=('LawnA','LawnB','MeadowA','MeadowB')
WIDTH={'SCALAR':1,'VEC2':2,'VEC3':3};CODE={5126:'f',5125:'I',5123:'H'}

class Scan:
    def __init__(self,name):
        self.folder=CACHE/name;self.d=json.loads((self.folder/(name+'.gltf')).read_text())
        self.buffers=[(self.folder/b['uri']).read_bytes() for b in self.d['buffers']]
        self.nodes={n['name']:n['mesh'] for n in self.d['nodes'] if 'mesh' in n}
    def values(self,index):
        a=self.d['accessors'][index];v=self.d['bufferViews'][a['bufferView']];code=CODE[a['componentType']];n=WIDTH[a['type']];size=struct.calcsize(code)*n
        if v.get('byteStride',size)!=size or a.get('sparse'):raise RuntimeError('Unexpected interleaved scan accessor')
        start=v.get('byteOffset',0)+a.get('byteOffset',0);out=array.array(code);out.frombytes(self.buffers[v['buffer']][start:start+a['count']*size])
        if sys.byteorder!='little':out.byteswap()
        return out
    def parts(self,node):
        for p in self.d['meshes'][self.nodes[node]]['primitives']:
            a=p['attributes'];yield self.d['materials'][p['material']]['name'],*(self.values(a[k]) for k in ('POSITION','NORMAL','TEXCOORD_0')),self.values(p['indices'])

def put(g,values,kind):
    n=WIDTH[kind];is_index=values.typecode!='f'
    if is_index:values=array.array('I',values)
    entry={'bufferView':g.view(values.tobytes(),34963 if is_index else 34962),'componentType':5125 if is_index else 5126,'count':len(values)//n,'type':kind}
    if kind=='VEC3':entry.update(min=[min(values[i::3]) for i in range(3)],max=[max(values[i::3]) for i in range(3)])
    g.d['accessors'].append(entry);return len(g.d['accessors'])-1

def add_mesh(g,name,parts):
    primitives=[{'attributes':{'POSITION':put(g,p,'VEC3'),'NORMAL':put(g,n,'VEC3'),'TEXCOORD_0':put(g,uv,'VEC2')},'indices':put(g,index,'SCALAR'),'material':g.material(material,(.3,.35,.2),.8,two=True)} for material,p,n,uv,index in parts]
    k=len(g.d['meshes']);g.d['meshes'].append({'name':name,'primitives':primitives});g.d['nodes'].append({'name':name,'mesh':k})
    return sum(len(x[-1])//3 for x in parts)

def grass_patch(tufts,count,radius,scale,rng):
    """Scatter real tufts over a disc; each keeps its own material slot."""
    merged={}
    for k in range(count):
        material,p,n,uv,index=rng.choice(tufts);r=radius*math.sqrt((k+.5)/count);a=k*2.399963+rng.uniform(-.3,.3);yaw=rng.uniform(0,math.tau);s=rng.uniform(*scale)
        co,si=math.cos(yaw),math.sin(yaw);x0,z0=r*math.cos(a),r*math.sin(a)
        P,N,U,I=merged.setdefault(material,(array.array('f'),array.array('f'),array.array('f'),array.array('I')));base=len(P)//3
        for i in range(0,len(p),3):
            P.extend((x0+s*(p[i]*co+p[i+2]*si),s*p[i+1]-.01,z0+s*(p[i+2]*co-p[i]*si)));N.extend((n[i]*co+n[i+2]*si,n[i+1],n[i+2]*co-n[i]*si))
        U.extend(uv);I.extend(base+i for i in index)
    return [(m,*v) for m,v in merged.items()]

def fuller(parts):
    """Interleave a turned, slightly smaller copy of the scanned twigs so forest-grown crowns read as dense."""
    co,si,s=math.cos(2.2),math.sin(2.2),.94;out=[]
    for material,p,n,uv,index in parts:
        if material.endswith('_twigs'):
            p2,n2=array.array('f'),array.array('f')
            for i in range(0,len(p),3):
                p2.extend((s*(p[i]*co+p[i+2]*si),p[i+1]*.985-.03,s*(p[i+2]*co-p[i]*si)));n2.extend((n[i]*co+n[i+2]*si,n[i+1],n[i+2]*co-n[i]*si))
            base=len(p)//3;index=array.array('I',index);index.extend([base+i for i in index]);p,n,uv=p+p2,n+n2,uv+uv
        out.append((material,p,n,uv,index))
    return out

def bake(out):
    g=GLB();rng=random.Random(41);sizes={}
    fir=Scan('fir_sapling_medium');rock=Scan('rock_moss_set_01');lawn=Scan('grass_medium_01');blades=Scan('grass_medium_02')
    for name,letter in zip(FIRS,'abc'):sizes[name]=add_mesh(g,name,fuller(fir.parts(f'fir_sapling_medium_{letter}_LOD0')))
    for k,name in enumerate(ROCKS):sizes[name]=add_mesh(g,name,list(rock.parts(f'rock_moss_set_01_rock0{k+1}')))
    one=lambda scan,node:next(iter(scan.parts(node)))
    short=[one(lawn,f'grass_medium_01_{n}_LOD0') for n in ('small_a','small_b','mid_a','mid_b','mid_c','large_b')]
    tall=[one(lawn,f'grass_medium_01_{n}_LOD0') for n in ('mid_a','mid_b','tall_a','tall_b','tall_c')]+[one(blades,f'grass_medium_02_{n}') for n in 'abcde']
    for name in GRASS:
        is_lawn=name.startswith('Lawn');sizes[name]=add_mesh(g,name,grass_patch(short if is_lawn else tall,38 if is_lawn else 34,.72 if is_lawn else .8,(.8,1.25) if is_lawn else (1.2,2.1),rng))
    g.write(out/'Foliage.glb');print('Foliage triangles:',sizes,f"{(out/'Foliage.glb').stat().st_size/2**20:.1f} MiB")

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('out',type=Path);bake(p.parse_args().out)
