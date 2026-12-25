"""Lakeside GP: landscape, track, structures and planting. Surface shading lives in lake_look.py."""
import math
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from circuit_profile import smooth
from landscape import CENTER,NEAR_RADIUS,PADDOCK,WATER,Landscape
from mesh_glb import GLB,Mesh
from tracks import WORKERS,Profile,circuit
import prepare_forest,structures,trackside
from wild_build import ensure_kit
from tracks.lake_dress import STANDS

PROFILE=Profile(bridges=((181,229),(342,390)))
TILES=5;TILE=400.;CELLS=160          # 2.5 m terrain cells
ORIGIN=tuple(v-TILES*TILE/2 for v in CENTER)
SKY_ANGLES,SKY_RINGS,SKY_RADIUS=2048,230,10500.
SECTORS=16
_land=None

def _start():
    global _land;_land=Landscape(circuit('lake'))

def ground_vertex(x,y,drop=0.):
    """Position plus shader masks: height, distance from the road, gravel trap and lake side."""
    h,i,out=_land.sample(x,y);c=_land.circuit;side=c.outside if out>=0 else -c.outside;d=abs(out)
    gravel=c.gravel(i,side)*(1-smooth(c.barrier[side][i]+.5,c.barrier[side][i]+2.5,d))
    return (x,y,h-drop),(x,y),(h,min(d,400.)),(gravel,1. if out<0 else 0.)

def _tile(key):
    tx,ty=key;step=TILE/CELLS;x0,y0=ORIGIN[0]+tx*TILE,ORIGIN[1]+ty*TILE
    return key,[ground_vertex(x0+i*step,y0+j*step) for j in range(CELLS+1) for i in range(CELLS+1)]

def _ring(j):
    radius=(NEAR_RADIUS-14)*(SKY_RADIUS/(NEAR_RADIUS-14))**(j/SKY_RINGS);drop=2.5*(1-smooth(NEAR_RADIUS-14,NEAR_RADIUS+30,radius))
    return [ground_vertex(CENTER[0]+radius*math.cos(math.tau*k/SKY_ANGLES),CENTER[1]+radius*math.sin(math.tau*k/SKY_ANGLES),drop) for k in range(SKY_ANGLES+1)]

def compact(mesh):
    used=sorted(set(mesh.tr));remap={a:b for b,a in enumerate(used)}
    mesh.p=[mesh.p[i] for i in used];mesh.uv=[mesh.uv[i] for i in used];mesh.extra=[mesh.extra[i] for i in used];mesh.tr=[remap[i] for i in mesh.tr]

def terrain(g,ground,pool):
    row=CELLS+1
    for (tx,ty),vertices in pool.map(_tile,[(x,y) for x in range(TILES) for y in range(TILES)]):
        m=Mesh('Terrain',ground)
        for v in vertices:m.v(*v)
        for j in range(CELLS):
            for i in range(CELLS):
                k=j*row+i
                if math.dist(m.p[k][:2],CENTER)<NEAR_RADIUS+4:m.quad(k,k+1,k+row+1,k+row)
        if m.tr:compact(m);g.mesh(f'Terrain_{tx}_{ty}',[m])

def skyline(out,pool):
    """Radial mountains in their own file: sectors build quickly and are culled separately."""
    g=GLB();ground=g.material('Ground',(.09,.13,.05),.95);rings=list(pool.map(_ring,range(SKY_RINGS+1),chunksize=8));span=SKY_ANGLES//SECTORS;row=span+1
    for sector in range(SECTORS):
        m=Mesh('Skyline',ground);first=sector*span
        for ring in rings:
            for v in ring[first:first+row]:m.v(*v)
        for j in range(SKY_RINGS):
            for k in range(span):a=j*row+k;m.quad(a,a+row,a+row+1,a+1)
        g.mesh(f'DistantRidges_{sector}',[m])
    g.write(out/'Skyline.glb');return g

def paddock(c,g):
    """Tarmac apron with bay lines behind the pit building."""
    first,last,near,far=PADDOCK;s=c.outside;tarmac=Mesh('Paddock',g.material('PaddockTarmac',(.09,.09,.09),.9));lines=Mesh('PaddockLines',g.material('RoadPaint',(.8,.8,.78),.6))
    row=[(s*(near+(far-near)*k/8),-.10) for k in range(9)];trackside.sweep(c,tarmac,lambda i:row if s>0 else row[::-1],2,first,last,uv=lambda i,d,k,o,z:((o,d),))
    for i in range(first+6,last-6,11):a,b=sorted((s*38.,s*56.));trackside.patch(c,lines,i*c.ds,i*c.ds+.12,a,b,-.085)
    g.mesh('PaddockApron',[tarmac,lines])

def bake(out:Path)->None:
    ensure_kit('lake')
    g=GLB();c=circuit('lake');land=Landscape(c)
    ground=g.material('Ground',(.09,.13,.05),.95)
    with ProcessPoolExecutor(WORKERS,initializer=_start) as pool:terrain(g,ground,pool);far=skyline(out,pool)
    trackside.road(c,g);verge=Mesh('Verge',ground);deck=Mesh('DeckTop',g.material('Concrete',(.5,.5,.48),.85))
    trackside.verges(c,verge,deck);g.mesh('CircuitVerge',[verge,deck])
    trackside.barriers(c,g);structures.bridges(c,g);structures.boards(c,g,land);crowd=[];structures.buildings(c,g,land,crowd,STANDS);paddock(c,g)
    lake=Mesh('Lake',g.material('LakeWater',(.01,.04,.05),.1));half=1100.
    lake.quad(*(lake.v((CENTER[0]+x*half,CENTER[1]+y*half,WATER),(x*half,y*half)) for x,y in ((-1,-1),(1,-1),(1,1),(-1,1))));g.mesh('Lake',[lake])
    # Asymmetric box off the origin, checked after import and never placed on the map.
    probe=Mesh('AxisProbe',deck.mat);probe.box((1,2,3),(1,2,3));g.mesh('AxisProbe',[probe])
    g.write(out/'World.glb');prepare_forest.bake(crowd)
    triangles=sum(x.d['accessors'][p['indices']]['count']//3 for x in (g,far) for m in x.d['meshes'] for p in m['primitives'])
    print(f"World: {len(g.d['meshes'])+SECTORS} meshes, {triangles:,} triangles, {(out/'World.glb').stat().st_size/2**20:.1f} MiB")
