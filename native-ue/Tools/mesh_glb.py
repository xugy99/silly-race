"""Minimal mesh and GLB writer. Coordinates are explicit UE metres -> glTF (X,Z,Y)."""
import array,json,math,re,struct
from pathlib import Path

def load_route(path):
    raw=path.read_text()
    return [tuple(map(float,v.split(','))) for v in re.findall(r'^  \{([^}]+)\}',raw,re.M)]
def vecadd(a,b):return tuple(x+y for x,y in zip(a,b))
def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def mul(a,k):return tuple(x*k for x in a)
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(v):
    n=math.sqrt(sum(x*x for x in v))
    return mul(v,1/n) if n>1e-10 else (0,0,1)
class Mesh:
    def __init__(self,name,mat):
        self.name=name;self.mat=mat;self.p=[];self.uv=[];self.tr=[];self.extra=[]
    def v(self,p,uv=(0,0),*extra):
        """Extra UV pairs carry shader masks; a mesh must use the same number for every vertex."""
        i=len(self.p);self.p.append(p);self.uv.append(uv);self.extra.append(extra);return i
    def quad(self,a,b,c,d):
        self.tr.extend((a,b,c,a,c,d))
    def box(self,center,size):
        x,y,z=center;hx,hy,hz=(a*.5 for a in size)
        k=len(self.p)
        for q in [(-hx,-hy,-hz),(hx,-hy,-hz),(hx,hy,-hz),(-hx,hy,-hz),(-hx,-hy,hz),(hx,-hy,hz),(hx,hy,hz),(-hx,hy,hz)]:self.v(vecadd(center,q),(q[0],q[1]))
        for a,b,c,d in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:self.quad(k+a,k+b,k+c,k+d)
    def tube(self,a,b,r1,r2,sides=8):
        axis=unit(sub(b,a));u=unit(cross(axis,(0,0,1))) if abs(axis[2])<.95 else unit(cross(axis,(1,0,0)));v=cross(axis,u)
        k=len(self.p)
        for q,r in ((a,r1),(b,r2)):
            for i in range(sides+1):
                angle=2*math.pi*i/sides;self.v(vecadd(q,vecadd(mul(u,r*math.cos(angle)),mul(v,r*math.sin(angle)))),(i/sides,0 if q==a else math.dist(a,b)))
        for i in range(sides):self.quad(k+i,k+i+1,k+sides+2+i,k+sides+1+i)
    def normals(self):
        n=[[0.,0.,0.] for _ in self.p]
        for k in range(0,len(self.tr),3):
            a,b,c=self.tr[k:k+3];v=cross(sub(self.p[b],self.p[a]),sub(self.p[c],self.p[a]))
            for i in (a,b,c):
                for j in range(3):n[i][j]+=v[j]
        return [unit(x) for x in n]
class GLB:
    def __init__(self):
        self.d={'asset':{'version':'2.0','generator':'Octane Native offline geometry'},'bufferViews':[],'accessors':[],'nodes':[],'meshes':[],'materials':[],'images':[],'textures':[],'samplers':[{'wrapS':10497,'wrapT':10497,'magFilter':9729,'minFilter':9987}]};self.b=bytearray();self.tex={}
    def view(self,data,target=None):
        self.b.extend(b'\0'*((-len(self.b))%4));start=len(self.b);self.b.extend(data)
        r={'buffer':0,'byteOffset':start,'byteLength':len(data)}
        if target:r['target']=target
        i=len(self.d['bufferViews']);self.d['bufferViews'].append(r);return i
    def accessor(self, vals,kind,ints=False):
        a=array.array('I' if ints else 'f')
        if kind=='SCALAR':a.extend(vals)
        else:
            for v in vals:a.extend(v)
        if __import__('sys').byteorder!='little':a.byteswap()
        r={'bufferView':self.view(a.tobytes(),34963 if ints else 34962),'componentType':5125 if ints else 5126,'count':len(vals),'type':kind}
        if kind=='VEC3':r.update(min=[min(v[i] for v in vals) for i in range(3)],max=[max(v[i] for v in vals) for i in range(3)])
        i=len(self.d['accessors']);self.d['accessors'].append(r);return i
    def texture(self,p):
        if p in self.tex:return self.tex[p]
        p=Path(p);i=len(self.d['images']);self.d['images'].append({'name':p.stem,'bufferView':self.view(p.read_bytes()),'mimeType':'image/png' if p.suffix.lower()=='.png' else 'image/jpeg'})
        idx=len(self.d['textures']);self.d['textures'].append({'source':i,'sampler':0});self.tex[p]=idx;return idx
    def material(self,name,color,rough,metal=0,base=None,normal=None,roughtex=None,two=False):
        p={'baseColorFactor':[*color,1.0],'metallicFactor':metal,'roughnessFactor':rough}
        if base:p['baseColorTexture']={'index':self.texture(base)}
        if roughtex:p['metallicRoughnessTexture']={'index':self.texture(roughtex)}
        m={'name':name,'pbrMetallicRoughness':p,'doubleSided':two}
        if normal:m['normalTexture']={'index':self.texture(normal)}
        known=next((i for i,k in enumerate(self.d['materials']) if k['name']==name),None)
        if known is not None:return known
        i=len(self.d['materials']);self.d['materials'].append(m);return i
    def mesh(self,name,parts):
        prim=[]
        for m in parts:
            if not m.tr:continue
            # UE-like input is left-handed; output glTF swap Y/Z, reverse triangle winding.
            pts=[(x,z,y) for x,y,z in m.p];ns=[(x,z,y) for x,y,z in m.normals()]
            ind=[i for k in range(0,len(m.tr),3) for i in (m.tr[k],m.tr[k+2],m.tr[k+1])]
            attributes={'POSITION':self.accessor(pts,'VEC3'),'NORMAL':self.accessor(ns,'VEC3'),'TEXCOORD_0':self.accessor(m.uv,'VEC2')}
            for channel in range(len(m.extra[0])):attributes[f'TEXCOORD_{channel+1}']=self.accessor([e[channel] for e in m.extra],'VEC2')
            prim.append({'attributes':attributes,'indices':self.accessor(ind,'SCALAR',True),'material':m.mat})
        if not prim:return
        i=len(self.d['meshes']);self.d['meshes'].append({'name':name,'primitives':prim});self.d['nodes'].append({'name':name,'mesh':i})
    def write(self,out):
        self.b.extend(b'\0'*((-len(self.b))%4));self.d['buffers']=[{'byteLength':len(self.b)}];self.d['scenes']=[{'nodes':list(range(len(self.d['nodes'])))}];self.d['scene']=0
        j=json.dumps(self.d,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
        with out.open('wb') as f:
            f.write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(self.b)));f.write(struct.pack('<II',len(j),0x4e4f534a));f.write(j);f.write(struct.pack('<II',len(self.b),0x004e4942));f.write(self.b)
