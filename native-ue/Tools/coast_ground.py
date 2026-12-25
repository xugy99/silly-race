"""Ground meshes shared by the coast and canyon courses: near tiles, a radial skyline, and a smooth field of road heights."""
import math
from functools import partial

from circuit_profile import smooth
from mesh_glb import GLB,Mesh

SHOULDER=26.          # metres over which the graded shoulder joins the natural ground

class RoadField:
    """Road height spread over the land, so two parts of the lap never meet in a step."""
    CELL=25.;REACH=16
    def __init__(self,circuit,margin=700.,stride=7,soft=22.):
        xs=[p[0] for p in circuit.pos];ys=[p[1] for p in circuit.pos];self.x0,self.y0=min(xs)-margin,min(ys)-margin
        self.w=int((max(xs)+margin-self.x0)/self.CELL)+2;self.h=int((max(ys)+margin-self.y0)/self.CELL)+2;points=circuit.pos[::stride];self.grid=[]
        for j in range(self.h):
            for i in range(self.w):
                x,y=self.x0+i*self.CELL,self.y0+j*self.CELL;total=weight=0.
                for p in points:
                    w=1/((p[0]-x)**2+(p[1]-y)**2+soft*soft)**2;total+=w*p[2];weight+=w
                self.grid.append(total/weight)
    def __call__(self,x,y):
        u=max(0.,min(self.w-1.001,(x-self.x0)/self.CELL));v=max(0.,min(self.h-1.001,(y-self.y0)/self.CELL));i,j=int(u),int(v);s,t=u-i,v-j;s=s*s*(3-2*s);t=t*t*(3-2*t);g,k=self.grid,j*self.w+i
        return (g[k]*(1-s)+g[k+1]*s)*(1-t)+(g[k+self.w]*(1-s)+g[k+self.w+1]*s)*t

def shoulder(circuit,i,offset,road,natural,tuck=.45,margin=1.2):
    """Level strip just below the road and verge, then a soft join to the natural ground."""
    d=abs(offset);side=1 if offset>=0 else -1;flat=circuit.barrier[side][i]+margin;blend=smooth(flat,flat+SHOULDER,d)
    return (road-.1-tuck*(1-smooth(circuit.half-1.6,circuit.half+.4,d)))*(1-blend)+natural*blend

def _row(vertex,job):return [vertex(*p) for p in job]

def compact(mesh):
    used=sorted(set(mesh.tr));remap={a:b for b,a in enumerate(used)}
    mesh.p=[mesh.p[i] for i in used];mesh.uv=[mesh.uv[i] for i in used];mesh.extra=[mesh.extra[i] for i in used];mesh.tr=[remap[i] for i in mesh.tr]

def tiles(g,material,pool,vertex,center,radius,count=5,size=400.,cells=160,keep=None,name='Terrain'):
    """Square tiles inside `radius`. vertex(x,y) -> (position, uv, extra uv pairs...); keep(position) drops hidden ground."""
    step=size/cells;row=cells+1;origin=[v-count*size/2 for v in center];keys=[(x,y) for x in range(count) for y in range(count)]
    jobs=[[(origin[0]+tx*size+i*step,origin[1]+ty*size+j*step) for i in range(row)] for tx,ty in keys for j in range(row)];rows=list(pool.map(partial(_row,vertex),jobs,chunksize=8))
    for n,(tx,ty) in enumerate(keys):
        m=Mesh(name,material)
        for line in rows[n*row:(n+1)*row]:
            for v in line:m.v(*v)
        for j in range(cells):
            for i in range(cells):
                k=j*row+i;corners=(k,k+1,k+row+1,k+row)
                if math.dist(m.p[k][:2],center)<radius+4 and (keep is None or any(keep(m.p[c]) for c in corners)):m.quad(*corners)
        if m.tr:compact(m);g.mesh(f'{name}_{tx}_{ty}',[m])

def skyline(out,pool,vertex,center,radius,far,angles=2048,rings=230,sectors=16,keep=None,material='Ground',overlap=14.):
    """Radial land beyond the tiles, in its own file so it is culled by sector and built without distance fields."""
    first=radius-overlap;jobs=[]
    for j in range(rings+1):
        r=first*(far/first)**(j/rings);drop=2.5*(1-smooth(first,first+44,r));jobs.append([(center[0]+r*math.cos(math.tau*k/angles),center[1]+r*math.sin(math.tau*k/angles),drop) for k in range(angles+1)])
    lines=list(pool.map(partial(_row,vertex),jobs,chunksize=6));g=GLB();ground=g.material(material,(.2,.2,.15),.95);span=angles//sectors;row=span+1
    for sector in range(sectors):
        m=Mesh('Skyline',ground);a0=sector*span
        for line in lines:
            for v in line[a0:a0+row]:m.v(*v)
        for j in range(rings):
            for k in range(span):
                a=j*row+k;corners=(a,a+row,a+row+1,a+1)
                if keep is None or any(keep(m.p[c]) for c in corners):m.quad(*corners)
        if m.tr:compact(m);g.mesh(f'DistantLand_{sector}',[m])
    g.write(out/'Skyline.glb');return g

def probe(g,material):
    """Asymmetric box off the origin, checked after import and never placed on the map."""
    m=Mesh('AxisProbe',material);m.box((1,2,3),(1,2,3));g.mesh('AxisProbe',[m])

def triangles(*files):return sum(x.d['accessors'][p['indices']]['count']//3 for x in files for m in x.d['meshes'] for p in m['primitives'])
