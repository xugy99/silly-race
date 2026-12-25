"""Planted meshes for the gravel and snow stages, built in Blender from scans. Usage: blender.sh wild_kit.py -- forest|blossom|alpine
Writes GeneratedInput/tracks/<key>/Kit.glb. Coordinates here are glTF: X, Y up, Z, in metres."""
import json,math,sys
from pathlib import Path
import numpy as np
from mesh_glb import GLB

ROOT=Path(__file__).resolve().parents[1];CACHE=ROOT/'.cache/polyhaven'
TYPES={5126:np.float32,5125:np.uint32,5123:np.uint16};WIDTH={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}

class Part:
    """Triangles of one material: positions, normals, UV and optional mask UVs."""
    def __init__(self,slot,p,n,uv,tri,extra=None):
        self.slot=slot;self.p=np.asarray(p,np.float32).reshape(-1,3);self.n=np.asarray(n,np.float32).reshape(-1,3);self.uv=np.asarray(uv,np.float32).reshape(-1,2);self.tri=np.asarray(tri,np.uint32).reshape(-1,3)
        self.extra=np.zeros((len(self.p),2),np.float32) if extra is None else np.asarray(extra,np.float32).reshape(-1,2)
    def moved(self,scale=1.,yaw=0.,at=(0,0,0),tilt=None):
        c,s=math.cos(yaw),math.sin(yaw);m=np.array([[c,0,s],[0,1,0],[-s,0,c]],np.float32)
        if tilt is not None:
            a,b=tilt;m=m@np.array([[1,0,0],[0,math.cos(a),-math.sin(a)],[0,math.sin(a),math.cos(a)]],np.float32)@np.array([[math.cos(b),-math.sin(b),0],[math.sin(b),math.cos(b),0],[0,0,1]],np.float32)
        return Part(self.slot,(self.p*np.float32(scale))@m.T+np.asarray(at,np.float32),self.n@m.T,self.uv,self.tri,self.extra)

def unit(v):return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)

def join(parts):
    """One part per slot."""
    out=[]
    for slot in dict.fromkeys(p.slot for p in parts):
        group=[p for p in parts if p.slot==slot and len(p.tri)];base=np.cumsum([0]+[len(p.p) for p in group])
        if group:out.append(Part(slot,*(np.concatenate([getattr(p,k) for p in group]) for k in ('p','n','uv')),np.concatenate([p.tri+b for p,b in zip(group,base)]),np.concatenate([p.extra for p in group])))
    return out

def put(g,values,kind,target=34962):
    entry={'bufferView':g.view(values.tobytes(),target),'componentType':5125 if values.dtype==np.uint32 else 5126,'count':values.size//WIDTH[kind],'type':kind}
    if kind=='VEC3':entry.update(min=values.min(0).tolist(),max=values.max(0).tolist())
    g.d['accessors'].append(entry);return len(g.d['accessors'])-1

def add(g,name,parts):
    prims=[]
    for p in join(parts):
        prims.append({'attributes':{'POSITION':put(g,p.p,'VEC3'),'NORMAL':put(g,unit(p.n).astype(np.float32),'VEC3'),'TEXCOORD_0':put(g,p.uv,'VEC2'),'TEXCOORD_1':put(g,p.extra,'VEC2')},'indices':put(g,p.tri.reshape(-1),'SCALAR',34963),'material':g.material(p.slot,(.3,.3,.25),.85,two=True)})
    k=len(g.d['meshes']);g.d['meshes'].append({'name':name,'primitives':prims});g.d['nodes'].append({'name':name,'mesh':k})
    print(f'{name}: {sum(len(p.tri) for p in parts):,} triangles',flush=True)

class Scan:
    def __init__(self,name):
        folder=CACHE/name;self.d=json.loads((folder/(name+'.gltf')).read_text());self.raw=[np.memmap(folder/b['uri'],np.uint8,'r') for b in self.d['buffers']]
        self.nodes={n['name']:n['mesh'] for n in self.d['nodes'] if 'mesh' in n}
    def values(self,i):
        a=self.d['accessors'][i];v=self.d['bufferViews'][a['bufferView']];t=TYPES[a['componentType']];n=WIDTH[a['type']];s=v.get('byteOffset',0)+a.get('byteOffset',0)
        if v.get('byteStride',n*np.dtype(t).itemsize)!=n*np.dtype(t).itemsize:raise RuntimeError('Unexpected interleaved scan accessor')
        x=np.frombuffer(self.raw[v['buffer']][s:s+a['count']*n*np.dtype(t).itemsize].tobytes(),t);return x.reshape(-1,n) if n>1 else x
    def parts(self,node):
        for p in self.d['meshes'][self.nodes[node]]['primitives']:
            a=p['attributes'];pos=self.values(a['POSITION']);uv=self.values(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else np.stack([np.arctan2(pos[:,2],pos[:,0])*.6,pos[:,1]*.5],1)
            yield Part(self.d['materials'][p['material']]['name'],pos,self.values(a['NORMAL']),uv,self.values(p['indices']))

def decimate(part,ratio):
    """Blender's edge collapse; keeps UVs."""
    if ratio>=1 or not len(part.tri):return part
    import bpy
    used,inv=np.unique(part.tri,return_inverse=True);tri=inv.reshape(-1,3);m=bpy.data.meshes.new('d');m.from_pydata(part.p[used].tolist(),[],tri.tolist());layer=m.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv',part.uv[used][tri.reshape(-1)].reshape(-1).astype(np.float32));o=bpy.data.objects.new('d',m);bpy.context.scene.collection.objects.link(o)
    mod=o.modifiers.new('d','DECIMATE');mod.ratio=ratio;done=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();done.calc_loop_triangles()
    v=np.empty(len(done.vertices)*3,np.float32);done.vertices.foreach_get('co',v);n=np.empty_like(v);done.vertices.foreach_get('normal',n)
    lt=done.loop_triangles;t=np.empty(len(lt)*3,np.int32);lt.foreach_get('vertices',t);l=np.empty(len(lt)*3,np.int32);lt.foreach_get('loops',l);u=np.empty(len(done.loops)*2,np.float32);done.uv_layers[0].data.foreach_get('uv',u)
    pairs,back=np.unique(np.concatenate([t[:,None].astype(np.float64),u.reshape(-1,2)[l].round(5)],1),axis=0,return_inverse=True);k=pairs[:,0].astype(np.int64)
    out=Part(part.slot,v.reshape(-1,3)[k],n.reshape(-1,3)[k],pairs[:,1:],back.reshape(-1,3));bpy.data.objects.remove(o);bpy.data.meshes.remove(m);return out

def patch(items,count,radius,scale,rng,tilt=.0,sink=.01):
    """Scatter plants over a disc on a sunflower spiral."""
    out=[]
    for k in range(count):
        r=radius*math.sqrt((k+.5)/count);a=k*2.399963+rng.uniform(-.4,.4);s=rng.uniform(*scale)
        out+=[p.moved(s,rng.uniform(0,math.tau),(r*math.cos(a),-sink*s,r*math.sin(a)),(rng.uniform(-tilt,tilt),rng.uniform(-tilt,tilt))) for p in items[rng.integers(len(items))]]
    return join(out)

def centred(parts):
    low=np.concatenate([p.p for p in parts]);mid=(low.min(0)+low.max(0))/2;return [p.moved(at=(-mid[0],-low[:,1].min(),-mid[2])) for p in parts]

def main(key):
    import wild_trees as trees
    g=GLB();rng=np.random.default_rng(77);{'lake':trees.lake,'forest':trees.forest,'blossom':trees.blossom,'alpine':trees.alpine}[key](g,rng)
    out=ROOT/f'GeneratedInput/tracks/{key}/Kit.glb';out.parent.mkdir(parents=True,exist_ok=True);g.write(out);print(f'{out}: {out.stat().st_size/2**20:.0f} MiB')

if __name__=='__main__':main(sys.argv[sys.argv.index('--')+1])
