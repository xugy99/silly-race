#!/usr/bin/env python3
"""Bake bounded landscape/track meshes and reusable 3D conifers, for UE Nanite/LOD import.
Coordinate convention is explicit UE metres -> glTF (X,Z,Y). No engine binaries required.
"""
import argparse,array,json,math,random,re,struct,subprocess,shutil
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
def smooth(a,b,x):
    t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def noise(x,y):
    return .46*math.sin(x+.77*math.sin(y))+ .28*math.sin(1.83*y-.7*x)+.17*math.cos(3.2*x+2.7*y)+.09*math.sin(7*x-4*y)
class Mesh:
    def __init__(self,name,mat):
        self.name=name;self.mat=mat;self.p=[];self.uv=[];self.tr=[]
    def v(self,p,uv=(0,0)):
        i=len(self.p);self.p.append(p);self.uv.append(uv);return i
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
        i=len(self.d['materials']);self.d['materials'].append(m);return i
    def mesh(self,name,parts):
        prim=[]
        for m in parts:
            if not m.tr:continue
            # UE-like input is left-handed; output glTF swap Y/Z, reverse triangle winding.
            pts=[(x,z,y) for x,y,z in m.p];ns=[(x,z,y) for x,y,z in m.normals()]
            ind=[i for k in range(0,len(m.tr),3) for i in (m.tr[k],m.tr[k+2],m.tr[k+1])]
            prim.append({'attributes':{'POSITION':self.accessor(pts,'VEC3'),'NORMAL':self.accessor(ns,'VEC3'),'TEXCOORD_0':self.accessor(m.uv,'VEC2')},'indices':self.accessor(ind,'SCALAR',True),'material':m.mat})
        if not prim:return
        i=len(self.d['meshes']);self.d['meshes'].append({'name':name,'primitives':prim});self.d['nodes'].append({'name':name,'mesh':i})
    def write(self,out):
        self.b.extend(b'\0'*((-len(self.b))%4));self.d['buffers']=[{'byteLength':len(self.b)}];self.d['scenes']=[{'nodes':list(range(len(self.d['nodes'])))}];self.d['scene']=0
        j=json.dumps(self.d,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
        with out.open('wb') as f:
            f.write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(self.b)));f.write(struct.pack('<II',len(j),0x4e4f534a));f.write(j);f.write(struct.pack('<II',len(self.b),0x004e4942));f.write(self.b)
def png_texture(source,out):
    target=out/(source.stem+'.png')
    if shutil.which('sips'):
        subprocess.run(['sips','-s','format','png',str(source),'--out',str(target)],check=True,stdout=subprocess.DEVNULL)
    else:
        from PIL import Image
        with Image.open(source) as im: im.save(target)
    return target

def bake(repo,out,route):
    out.mkdir(parents=True,exist_ok=True);asset=repo/'assets';g=GLB()
    tarmac=png_texture(asset/'lakeside/tarmac.webp',out)
    woodland=png_texture(asset/'lakeside/woodland.webp',out)
    pines=[png_texture(asset/'lakeside'/f'pine{i}.webp',out) for i in range(3)]
    asp=g.material('Asphalt',(0.92,.92,.92),.86,base=tarmac,normal=asset/'asphalt-nor_gl.jpg',roughtex=asset/'asphalt-rough.jpg')
    grass=g.material('Grass',(0.82,1.0,.76),.92,base=asset/'lakeside/mountain.jpg',normal=asset/'grass-normal.jpg')
    stone=g.material('Rock',(.68,.71,.69),.91,base=asset/'lakeside/rock.jpg',normal=asset/'lakeside/rock-normal.jpg')
    concrete=g.material('Concrete',(.72,.74,.75),.86,base=asset/'concrete-diff.jpg')
    ridge_mat=g.material('DistantWoodland',(.72,.79,.80),.97,base=woodland,two=True)
    canopy=[]
    for i,tex in enumerate(pines):
        m=g.material('PhotoCanopy'+str(i),(.88,.94,.85),.93,base=tex,two=True)
        g.d['materials'][m].update(alphaMode='MASK',alphaCutoff=.45)
        canopy.append(m)
    kerb_red=g.material('KerbRed',(.65,.025,.012),.68);white=g.material('RoadWhite',(.82,.84,.81),.67)
    steel=g.material('GalvanisedSteel',(.47,.52,.55),.37,.85)
    cable=g.material('CableSteel',(.33,.36,.38),.45,.72)
    tower=g.material('BridgeOxide',(.62,.105,.036),.58,.2)
    water=g.material('LakeWater',(.015,.07,.095),.12,.15)
    bark=g.material('Bark',(.11,.078,.044),.92,base=asset/'lakeside/rock.jpg')
    greens=[g.material('Needles'+str(i),c,.82,two=True) for i,c in enumerate(((.035,.092,.024),(.055,.135,.032),(.082,.172,.045)))]
    n=len(route);pos=[r[:3] for r in route]
    right=[]
    for i in range(n):
        t=unit(sub(pos[(i+1)%n],pos[(i-1)%n]));right.append(unit((-t[1],t[0],0)))
    def edge(i,o,z=0):
        i%=n;return vecadd(vecadd(pos[i],mul(right[i],o)),(0,0,z))
    def ribbon(mesh,left,rgt,start=0,end=n,z=0,repeat=2):
        k=len(mesh.p)
        for i in range(start,end+1):
            s=route[i%n][3]+(route[-1][3]+math.dist(pos[-1],pos[0]) if i==n else 0)
            mesh.v(edge(i,left,z),(left/repeat,s/repeat));mesh.v(edge(i,rgt,z),(rgt/repeat,s/repeat))
            if i>start:
                a=k+2*(i-start-1);mesh.quad(a,a+2,a+3,a+1)
    road=Mesh('Road',asp);ribbon(road,-7,7)
    verge=Mesh('Shoulders',concrete);ribbon(verge,-7.9,-7,z=-.02);ribbon(verge,7,7.9,z=-.02)
    lines=Mesh('Lines',white);ribbon(lines,-6.83,-6.7,z=.012,repeat=1);ribbon(lines,6.7,6.83,z=.012)
    red=Mesh('KerbRed',kerb_red);whitekerb=Mesh('KerbWhite',white)
    for i in range(n):
        j=(i+1)%n;angle=sum(x*y for x,y in zip(right[i],right[j]))
        if angle<.99997:
            for side in (-1,1):
                k=red if i%2 else whitekerb
                a,b=(7,7.55) if side>0 else (-7.55,-7)
                ribbon(k,a,b,i,i+1,.026)
    g.mesh('RaceRoad',[road,verge,lines,red,whitekerb])
    # Produce a terrain that preserves the road profile, shore and actual viaduct.
    # Spatial bins avoid scanning the entire loop for every high-resolution vertex.
    bins={}
    for i,r in enumerate(route):
        k=(int(math.floor(r[0]/32)),int(math.floor(r[1]/32)));bins.setdefault(k,[]).append(i)
    def nearby(x,y):
        bx,by=math.floor(x/32),math.floor(y/32)
        return [i for dx in range(-4,5) for dy in range(-4,5) for i in bins.get((bx+dx,by+dy),())]
    def surface(x,y):
        h=6+35*(noise(x/145,y/149)+.95)**2+13*noise(x/51,y/45)+3*noise(x/13,y/15)
        far=math.hypot(x-265,y-125)
        shore=(far-500)+22*noise(x/91,y/87)
        h=-12+(h+12)*smooth(-32,85,shore)
        i,d=min(((i,math.hypot(x-pos[i][0],y-pos[i][1])) for i in nearby(x,y)),key=lambda t:t[1],default=(-1,150.))
        if i>=0 and d<123:
            # No false sand slab beneath cable span.
            if route[i][4]:
                h=min(h,pos[i][2]-3.1+max(0,d-15)*.34)
            else:h=(pos[i][2]-.32)*(1-smooth(8.1,68,d))+h*smooth(8.1,68,d)
        return h,d
    # 16 independent terrain tiles for frustum culling and Nanite.
    minx,miny=-740,-810;tile=400;res=101
    for tx in range(4):
      for ty in range(4):
        m=Mesh('Terrain',grass);r=Mesh('Cliffs',stone)
        for j in range(res):
          for i in range(res):
            x=minx+tx*tile+i*tile/(res-1);y=miny+ty*tile+j*tile/(res-1);z,_=surface(x,y)
            m.v((x,y,z),(x/26,y/26));r.v((x,y,z),(x/6,y/6))
        for j in range(res-1):
          for i in range(res-1):
            k=j*res+i;v=[m.p[q][2] for q in (k,k+1,k+res,k+res+1)]
            selected=r if max(v)-min(v)>4.8 else m
            selected.quad(k,k+1,k+res+1,k+res)
        # Trim unreferenced vertices to avoid duplicate terrain memory.
        for mesh in (m,r):
            if mesh.tr:
                used=sorted(set(mesh.tr));remap={a:b for b,a in enumerate(used)};mesh.p=[mesh.p[i] for i in used];mesh.uv=[mesh.uv[i] for i in used];mesh.tr=[remap[i] for i in mesh.tr]
        g.mesh(f'Terrain_{tx}_{ty}',[m,r])
    # High resolution lakeshore light/geometry: free surface underneath actual bridge.
    w=Mesh('Lake',water);a=[w.v((x,y,-1.1),(x*.03,y*.03)) for x,y in [(-1250,-1250),(1550,-1250),(1550,1550),(-1250,1550)]];w.quad(*a);g.mesh('Lake',[w])
    rails=Mesh('SteelRails',steel);deck=Mesh('Deck',concrete);towers=Mesh('Pylons',tower);stays=Mesh('StayCables',cable)
    for side in (-1,1):
        ribbon(rails,side*8.35-.07,side*8.35+.07,z=.95)
        ribbon(rails,side*8.35-.1,side*8.35+.1,z=.54)
        for i in range(0,n,2):
            p=edge(i,side*8.35,.5);rails.tube(vecadd(p,(0,0,-.54)),vecadd(p,(0,0,.62)),.07,.07,6)
    ribbon(deck,-8.4,8.4,175,386,z=-.65)
    for j in (202,248,294,340,375):
        p=pos[j];deck.tube((p[0],p[1],-12),(p[0],p[1],p[2]-.85),1.65,1.2,12)
    for j in (232,326):
        for side in (-1,1):
            low=edge(j,side*9,-1);top=edge(j,side*6,31)
            towers.tube(low,top,.95,.65,4)
            for step in range(1,9):
                for direction in (-1,1):
                    k=j+step*direction*4
                    if 175<k<386:stays.tube(vecadd(top,(0,0,-step*2.3)),edge(k,side*8.6,.4),.045,.045,6)
        towers.tube(edge(j,-6,27),edge(j,6,27),.65,.65,4)
    g.mesh('CircuitStructures',[rails,deck,towers,stays])
    # Grounded mountain slopes: continuous radial geometry from below the
    # lake surface to the skyline. No amputated interior boundary.
    peaks=Mesh('Mountains',ridge_mat)
    N=256; rings=20
    for j in range(rings+1):
      v=j/rings
      for i in range(N+1):
        a=2*math.pi*i/N
        height=540+100*math.sin(a*5+2)+74*math.cos(a*9)-170*math.cos(a-.48)
        x=160+(1060+v*1510)*math.cos(a)
        y=100+(1060+v*1510)*math.sin(a)
        z=-22+height*smooth(0,1,v)*(0.91+0.09*noise(x/153,y/153))
        peaks.v((x,y,z),(6*i/N,.04+.91*v))
    for j in range(rings):
      for i in range(N):
        k=j*(N+1)+i;peaks.quad(k,k+1,k+N+2,k+N+1)
    g.mesh('DistantRidges',[peaks])
    # Genuine three-dimensional branch silhouettes with needle clusters, reusable instanced geometry.
    rnd=random.Random(1244)
    for variant in range(3):
        trunk=Mesh('Trunk',bark);fol=[Mesh('Needles',m) for m in greens];height=13+variant*3
        trunk.tube((0,0,0),(0,0,height),.26+.058*variant,.03,14)
        for ring in range(12):
            z=height*(.22+.063*ring);radius=(1-z/height)*4.9
            for branch in range(5+variant):
                ang=2*math.pi*branch/(5+variant)+ring*2.399+rnd.uniform(-.24,.24);end=(math.cos(ang)*radius,math.sin(ang)*radius,z+.53)
                trunk.tube((0,0,z),end,.09*(1-z/height)+.02,.009,6)
                for cluster in range(7):
                    f=.26+.1*cluster;center=mul(end,f);center=(center[0],center[1],z+.53*f)
                    for leaf in range(16):
                        a=ang+rnd.uniform(-1.9,1.9);length=rnd.uniform(.30,.72)*(1+.35*(1-z/height));wide=.10+rnd.random()*.12
                        tip=(center[0]+math.cos(a)*length,center[1]+math.sin(a)*length,center[2]+rnd.uniform(-.2,.36))
                        m=fol[(cluster+leaf)%3];b1=(center[0]-math.sin(a)*wide,center[1]+math.cos(a)*wide,center[2]);b2=(center[0]+math.sin(a)*wide,center[1]-math.cos(a)*wide,center[2]);k=len(m.p);m.v(b1);m.v(b2);m.v(tip);m.tr.extend((k,k+1,k+2))
        photo=Mesh('DenseCanopy',canopy[variant])
        for angle in (0,math.pi/3,2*math.pi/3):
            u=(math.cos(angle),math.sin(angle));w=height*.28
            a=photo.v((-w*u[0],-w*u[1],0),(0,1))
            b=photo.v((w*u[0],w*u[1],0),(1,1))
            c=photo.v((w*u[0],w*u[1],height*1.01),(1,0))
            d=photo.v((-w*u[0],-w*u[1],height*1.01),(0,0))
            photo.quad(a,b,c,d)
        g.mesh('Pine'+str(variant),[trunk,*fol,photo])
    # Scatter via deterministic sample positions; editor instantiates meshes in HISM batches.
    r=random.Random(287);trees=[]
    for _ in range(4200):
        x=r.uniform(-730,850);y=r.uniform(-800,790);z,d=surface(x,y)
        if z<.25 or d<15 or (d<28 and r.random()<.34):continue
        if r.random()<.18+.35*max(0,noise(x/80,y/72)):continue
        trees.append([r.randrange(3),round(x*100,2),round(y*100,2),round(z*100,2),round(r.uniform(0,360),2),round(r.uniform(.53,1.25),3)])
    carbon=g.material('WheelCarbon',(.022,.025,.028),.40,.25)
    rubber=g.material('WheelGrip',(.018,.020,.022),.76)
    screen=g.material('WheelScreen',(.016,.027,.036),.22,.1)
    red_button=g.material('WheelRed',(.56,.012,.035),.35)
    blue_button=g.material('WheelBlue',(.015,.12,.52),.41)
    orange_button=g.material('WheelOrange',(.95,.27,.014),.39)
    rim=Mesh('CockpitWheel',carbon);grip=Mesh('Grips',rubber);lcd=Mesh('LCD',screen)
    rim.box((0,0,0),(.035,.213,.105));lcd.box((-.021,0,.015),(.006,.115,.045))
    for side in (-1,1):
        y=side*.121
        rim.tube((0,y,-.066),(0,side*.075,-.041),.014,.011,12)
        rim.tube((0,y,.061),(0,side*.078,.041),.014,.011,12)
        grip.tube((0,y,-.067),(0,y,.067),.023,.025,20)
    buttons=[Mesh('Switches',m) for m in (red_button,blue_button,orange_button)]
    for i,y in enumerate((-.084,-.054,-.024,.024,.054,.084)):
        buttons[i%3].tube((-.017,y,-.031),(-.029,y,-.031),.008,.008,12)
    g.mesh('SteeringWheel',[rim,grip,lcd,*buttons])
    # Axis test is an asymmetric box off the origin. It stays out of the map.
    probe=Mesh('AxisProbe',concrete);probe.box((1,2,3),(1,2,3));g.mesh('AxisProbe',[probe])
    g.write(out/'Lakeside.glb');(out/'trees.json').write_text(json.dumps(trees,separators=(',',':')))
    path=Path(__file__).resolve().parents[1]/'Source/OctaneNative/ForestInstances.inl'
    path.write_text('// Deterministic generated placement, centimeters.\nstatic constexpr FTreeSample ForestSamples[] = {\n'+''.join('  {'+', '.join(map(str,t))+'},\n' for t in trees)+'};\n')
    print('World:',len(g.d['meshes']),'meshes,',len(trees),'conifers,',round((out/'Lakeside.glb').stat().st_size/2**20,2),'MiB')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('repo',type=Path);p.add_argument('out',type=Path);p.add_argument('--route',type=Path,default=Path(__file__).resolve().parents[1]/'Source/OctaneNative/LakeRoute.inl');a=p.parse_args();bake(a.repo,a.out,load_route(a.route))
