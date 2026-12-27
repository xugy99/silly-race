"""Ground for the gravel and snow stages: roadside banks that follow the exact road, wooded hills and real relief far away.

  across the road:   road | verge | bank or ditch | terrain ........ hills ........ skyline
                     half   barrier (the physics stops the car here, so the bank starts here)
"""
import math
from concurrent.futures import ProcessPoolExecutor
from circuit_profile import smooth
from landscape import fbm,noise
from mesh_glb import Mesh
from trackside import verge_drop

STRIP=15.                    # metres of finely modelled ground beside the road
SECTORS=16

class StageLand:
    """height(x,y) for one stage. Subclasses change the numbers and hills()."""
    CENTER=(0.,0.);NEAR=600.;FAR=6000.;CELL=2.5;BASE=12.
    BANK=(.5,1.7);SEED=5;BLEND=24.
    def __init__(self,c):self.c=c;self._base=None
    # ---- smooth ground level between road sections
    def prepare(self,pool):
        """Inverse-distance level of the whole lap on a coarse grid, so slopes meet between two parts of the road."""
        n=int(self.NEAR*2.1/self.BASE)+3;self.origin=tuple(v-(n-1)*self.BASE/2 for v in self.CENTER);self.size=n
        rows=pool.map(_base_row,range(n),chunksize=4) if pool else map(lambda j:base_row(self,j),range(n));self._base=[v for row in rows for v in row];return self
    def level(self,x,y):
        u=max(0,min(self.size-1.001,(x-self.origin[0])/self.BASE));v=max(0,min(self.size-1.001,(y-self.origin[1])/self.BASE));i,j=int(u),int(v);s,t=u-i,v-j;b=self._base;k=j*self.size+i
        return (b[k]*(1-s)+b[k+1]*s)*(1-t)+(b[k+self.size]*(1-s)+b[k+self.size+1]*s)*t
    # ---- shape
    def bank(self,i,side):
        """Height of the bank top above the road, changing slowly along the stage."""
        lo,hi=self.BANK;s=i*self.c.ds;k=.5+.62*noise(s/47.,side*9.3,self.SEED)+.28*noise(s/13.,side*4.1,self.SEED+1);return lo+(hi-lo)*max(0.,min(1.,k))
    def bank_shape(self,i,side,d,x,y):
        """Relative to the road centre, for d beyond the barrier line."""
        b=self.c.barrier[side][i];top=self.bank(i,side);steep=1.5+.9*top;rough=.17*noise(x/1.3,y/1.3,31)+.09*noise(x/.47,y/.47,32)
        return verge_drop(b,self.c.half)+top*smooth(b-.15,b+steep,d)+rough*smooth(b,b+1.,d)
    def hills(self,x,y,d):return self.level(x,y)+smooth(10,120,d)*(4*fbm(x/90,y/90,4,11)+1)
    def far(self,x,y,h,radius):return h
    def sample(self,x,y):
        """(height, station, signed offset). Offsets are positive on the circuit's right normal."""
        c=self.c;i,offset,road=c.nearest(x,y);return self.at(x,y,i,offset,road),i,offset
    def at(self,x,y,i,offset,road):
        c=self.c;d=abs(offset);side=1 if offset>=0 else -1;b=c.barrier[side][i];radius=math.dist((x,y),self.CENTER)
        if d<=b:h=road+(verge_drop(d,c.half) if d>c.half else 0.)
        else:
            near=road+self.bank_shape(i,side,min(d,STRIP+6),x,y);t=smooth(b+2.5,b+self.BLEND,d);h=near if t==0 else near*(1-t)+self.hills(x,y,d)*t
        br=c.bridge[i]
        if br>.02:h=self.under_bridge(x,y,i,d,road,h,br)
        return self.far(x,y,h,radius) if radius>self.NEAR*.8 else h
    def under_bridge(self,x,y,i,d,road,h,amount):return h
    def height(self,x,y):return self.sample(x,y)[0]
    def slope(self,x,y,h,step=1.5):return math.hypot(self.height(x+step,y)-h,self.height(x,y+step)-h)/step
    # ---- vertices with shader masks: world XY; (height above the road, distance); (signed offset from the racing line, damp)
    def vertex(self,x,y,drop=0.):
        h,i,offset=self.sample(x,y);c=self.c;return (x,y,h-drop),(x,y),(h-c.pos[i][2],min(abs(offset),500.)),(max(-60.,min(60.,offset-c.line[i])),0.)

_land=None
def start(make):
    global _land;_land=make()
def _base_row(j):return base_row(_land,j)
def base_row(land,j):
    y=land.origin[1]+j*land.BASE if hasattr(land,'origin') else 0;n=land.size;out=[];stations=land.c.pos[::8]
    for k in range(n):
        x=land.origin[0]+k*land.BASE;top=bottom=0.
        for p in stations:w=1/((p[0]-x)**2+(p[1]-y)**2+30.)**2;top+=w*p[2];bottom+=w
        out.append(top/bottom)
    return out

def ready(cls,key):
    """Worker start-up: circuit and land with the level grid computed once per process group and cached on disk."""
    import hashlib,pickle
    from tracks import ROOT,circuit
    c=circuit(key);land=cls(c);tag=hashlib.sha256(repr((c.pos[::8],land.CENTER,land.NEAR,land.BASE)).encode()).hexdigest()[:16];path=ROOT/f'GeneratedInput/tracks/{key}/level-{tag}.pickle'
    n=int(land.NEAR*2.1/land.BASE)+3;land.size=n;land.origin=tuple(v-(n-1)*land.BASE/2 for v in land.CENTER)
    if path.is_file():land._base=pickle.loads(path.read_bytes());return land
    with ProcessPoolExecutor(6,initializer=start,initargs=(_Plain(cls,key,n),)) as pool:land._base=[v for row in pool.map(_base_row,range(n),chunksize=4) for v in row]
    path.parent.mkdir(parents=True,exist_ok=True)
    for old in path.parent.glob('level-*.pickle'):old.unlink()
    path.write_bytes(pickle.dumps(land._base));return land

class _Plain:
    """Picklable factory for a land without its level grid."""
    def __init__(self,cls,key,n):self.cls=cls;self.key=key;self.n=n
    def __call__(self):
        from tracks import circuit
        land=self.cls(circuit(self.key));land.size=self.n;land.origin=tuple(v-(self.n-1)*land.BASE/2 for v in land.CENTER);return land

# ---------------------------------------------------------------- meshes
class Seamless(Mesh):
    """Mesh whose normals also use neighbour triangles that are not drawn, so pieces meet without a visible line."""
    def __init__(self,name,mat):super().__init__(name,mat);self.ghost=[]
    def quad(self,a,b,c,d,drawn=True):(self.tr if drawn else self.ghost).extend((a,b,c,a,c,d))
    def normals(self):
        own=self.tr;self.tr=own+self.ghost
        try:return super().normals()
        finally:self.tr=own
def compact(mesh):
    used=sorted(set(mesh.tr)|set(getattr(mesh,'ghost',())));remap={a:b for b,a in enumerate(used)}
    mesh.p=[mesh.p[i] for i in used];mesh.uv=[mesh.uv[i] for i in used];mesh.extra=[mesh.extra[i] for i in used];mesh.tr=[remap[i] for i in mesh.tr]
    if hasattr(mesh,'ghost'):mesh.ghost=[remap[i] for i in mesh.ghost]

def _tile(job):
    x0,y0,cells,step=job;land=_land;out=[]
    for j in range(-1,cells+2):
        for i in range(-1,cells+2):
            x,y=x0+i*step,y0+j*step;v=land.vertex(x,y);d=v[2][1];h=v[0][2]
            # The fine strip covers this part; stay safely below it.
            drop=.9*(1-smooth(STRIP-5,STRIP-1.2,d));out.append(((x,y,h-drop),*v[1:]))
    return out

def terrain(g,material,land,pool,tiles=6):
    side=2*land.NEAR/tiles;cells=round(side/land.CELL);step=side/cells;row=cells+3;jobs=[(land.CENTER[0]-land.NEAR+a*side,land.CENTER[1]-land.NEAR+b*side,cells,step) for a in range(tiles) for b in range(tiles)]
    for k,vertices in enumerate(pool.map(_tile,jobs)):
        m=Seamless('Terrain',material)
        for v in vertices:m.v(*v)
        for j in range(cells+2):
            for i in range(cells+2):
                a=j*row+i
                if math.dist(m.p[a][:2],land.CENTER)<land.NEAR+4:m.quad(a,a+1,a+row+1,a+row,0<i<=cells and 0<j<=cells)
        if m.tr:compact(m);g.mesh(f'Terrain_{k//tiles}_{k%tiles}',[m])

ACROSS=(0,.35,.8,1.3,1.8,2.2,2.6,3.,3.4,3.8,4.2,4.7,5.2,5.8,6.5,7.3,8.2,9.3)
def _side(job):
    first,last,side=job;land=_land;c=land.c;rows=[]
    across=getattr(land,'ACROSS',ACROSS)
    for i in range(first-1,last+2):
        k=i%c.count;row=[]
        for j,a in enumerate(across):
            offset=side*(c.half-.02+a);x,y,road=c.at(k,offset)
            if j<=2:h=road+verge_drop(abs(offset),c.half);q=(k,offset)
            else:h,m,o=land.sample(x,y);q=(m,o)
            if j==len(across)-1:h-=.8
            row.append(((x,y,h),(x,y),(h-c.pos[q[0]][2],abs(q[1])),(max(-60.,min(60.,q[1]-c.line[q[0]])),land.damp(k,offset) if hasattr(land,'damp') else 0.)))
        rows.append(row)
    return side,rows

def roadside(g,material,land,pool,name='CircuitVerge',length=120):
    """Verge and bank on both sides, one metre long and down to 35 cm wide."""
    c=land.c;jobs=[(i,min(i+length,c.count),s) for i in range(0,c.count,length) for s in (-1,1)]
    for k,(side,rows) in enumerate(pool.map(_side,jobs)):
        m=Seamless('Verge',material);grid=[[m.v(*v) for v in row] for row in rows];first=jobs[k][0]
        for n,(a,b) in enumerate(zip(grid,grid[1:])):
            if c.bridge[(first+n-1)%c.count]>.02:continue
            for j in range(len(a)-1):m.quad(*((a[j],b[j],b[j+1],a[j+1]) if side>0 else (a[j+1],b[j+1],b[j],a[j])),0<n<len(grid)-2)
        if m.tr:compact(m);g.mesh(f'{name}_{k}',[m])

def _ring(job):
    radius,drop,angles=job;land=_land;cx,cy=land.CENTER
    return [land.vertex(cx+radius*math.cos(math.tau*k/angles),cy+radius*math.sin(math.tau*k/angles),drop) for k in range(angles+1)]

def skyline(g,material,land,pool,angles=1024,rings=130):
    """Distant hills around the near tiles, in sectors."""
    first=land.NEAR-14;jobs=[(r:=first*(land.FAR/first)**(j/rings),2.5*(1-smooth(first,land.NEAR+30,r)),angles) for j in range(rings+1)];rows=list(pool.map(_ring,jobs,chunksize=4));span=angles//SECTORS;row=span+1
    for sector in range(SECTORS):
        m=Mesh('Skyline',material);a0=sector*span
        for r in rows:
            for v in r[a0:a0+row]:m.v(*v)
        for j in range(rings):
            for k in range(span):a=j*row+k;m.quad(a,a+row,a+row+1,a+1)
        g.mesh(f'DistantHills_{sector}',[m])
