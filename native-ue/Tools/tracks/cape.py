"""Cape Zephyr: coast road above the sea. Landform in cape_land.py, planting in cape_plants.py, surfaces and light in cape_look.py."""
import copy,math,random
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import coast_ground,structures,trackside
from circuit_profile import smooth
from coast_build import cottage,kits,lathe
from coast_ground import compact
from mesh_glb import GLB,Mesh
from tracks import WORKERS,Profile,circuit
from tracks.cape_land import CENTER,NEAR,SEA,TOWER,CapeLand

PROFILE=Profile(barrier_near=10.2,barrier_far=17.5)
STANDS=((26,64,21.,14,5),(1010,48,24.,9,8))         # station, length, offset, rows, seed
STACKS=(('StackB',338,-92,.95,140,9),('StackA',300,-158,1.05,20,13),('SkerryA',232,-84,.9,40,11),('SkerryA',30,-86,.8,200,9),('StackB',-50,-128,.8,310,8),('StackC',628,-226,1.15,75,17),
    ('SkerryA',612,150,1.0,10,13),('StackA',640,226,.8,250,11),('StackB',528,352,.9,60,9),('SkerryA',508,420,.8,120,10),('StackC',602,540,.95,150,14),('SkerryA',664,650,1.1,20,12),('SkerryA',-250,330,.9,80,11),('StackB',-290,392,.85,10,9),('StackC',-330,560,.9,300,14),('SkerryA',-390,150,1.,160,10))
SEA_FAR=26000.
_land=None

def _start():
    global _land;_land=CapeLand(circuit('cape'))

def ground_vertex(x,y,drop=0.):
    """Position plus shader masks: height, distance from the road, gravel trap and beach share."""
    h,i,offset,shore,beach=_land.sample(x,y);c=_land.circuit;side=1 if offset>=0 else -1;d=abs(offset);trap=c.gravel(i,side)*(1-smooth(c.barrier[side][i]+.5,c.barrier[side][i]+2.5,d))
    return (x,y,h-drop),(x,y),(h,min(d,400.)),(trap,beach)

def sea_vertex(x,y):
    """Metres from the nearest shore or rock, and water depth."""
    if math.dist((x,y),CENTER)>13000:return (x,y,SEA),(x,y),(300.,60.)
    h,_,_,shore,_=_land.sample(x,y);d=-shore
    for _,sx,sy,scale,_,r in STACKS:d=min(d,math.dist((x,y),(sx,sy))-r*scale)
    if math.dist((x,y),CENTER)>NEAR:d=max(0.,(SEA-h)*7)
    return (x,y,SEA),(x,y),(d,SEA-h)

def ocean(g,pool,angles=640,sectors=8):
    """Radial water surface: 4 m rings by the cliffs, wide ones towards the horizon."""
    radii=[20.+4.6*k for k in range(int((NEAR+40)/4.6))]
    while radii[-1]<SEA_FAR:radii.append(radii[-1]*1.05+2)
    jobs=[[(CENTER[0]+r*math.cos(math.tau*k/angles),CENTER[1]+r*math.sin(math.tau*k/angles)) for k in range(angles+1)] for r in radii]
    lines=list(pool.map(_sea_row,jobs,chunksize=8));water=g.material('Ocean',(.01,.05,.07),.1);span=angles//sectors;row=span+1
    for s in range(sectors):
        m=Mesh('Ocean',water)
        for line in lines:
            for v in line[s*span:s*span+row]:m.v(*v)
        for j in range(len(lines)-1):
            for k in range(span):
                a=j*row+k;corners=(a,a+row,a+row+1,a+1)
                if any(m.extra[c][0][1]>-3 for c in corners):m.quad(*corners)
        if m.tr:compact(m);g.mesh(f'Ocean_{s}',[m])
def _sea_row(job):return [sea_vertex(*p) for p in job]

RAILS=(.26,.56)
def guardrail(c,g):
    """Coast road guardrail: two beams and short posts, low enough to see the water. Tyre-faced blocks stand in the run-off areas."""
    steel=Mesh('Rail',g.material('Galvanised',(.5,.52,.54),.4,.9));post=Mesh('Posts',g.material('GalvanisedPost',(.4,.42,.44),.5,.8));blocks=[Mesh('Block',g.material(n,k,.55)) for n,k in (('BarrierRed',(.5,.02,.02)),('BarrierWhite',(.7,.7,.7)))]
    for side in (-1,1):
        for height in RAILS:
            def beam(i):
                points=[(side*(c.barrier[side][i]-x),height+z-.08) for x,z in trackside.BEAM];return points if side>0 else points[::-1]
            trackside.sweep(c,steel,beam)
        for i in range(0,c.count,3):trackside.rail_box(c,post,i,side*(c.barrier[side][i]+.1),.2,(.1,.14,1.05))
        for i in range(0,c.count-1,2):
            if c.gravel(i,side)>.9:trackside.padded_block(c,blocks[(i//2)%9>1],i,side*(c.barrier[side][i]-.52))
    g.mesh('CircuitBarriers',[steel,post,*blocks])

def lighthouse(g,land):
    """White tower with a gallery and lantern room, a low wall and the keeper's houses."""
    x,y=TOWER;z=land.height(x,y)-.3;stucco=Mesh('Tower',g.material('WhiteStucco',(.85,.85,.82),.8));red=Mesh('Red',g.material('BeaconRed',(.45,.04,.03),.4));glass=Mesh('Lantern',g.material('DarkGlass',(.02,.03,.04),.08));steel=Mesh('Gallery',g.material('GalvanisedPost',(.4,.42,.44),.5,.8))
    lathe(stucco,x,y,z,[(4.6,-2),(4.6,.6),(4.35,.75),(4.0,1.0),(3.55,7),(3.1,14),(2.75,20.6),(2.75,20.9),(3.2,21.5),(3.75,21.75),(3.75,22.05),(1.95,22.06),(1.95,23.2),(2.05,23.25),(2.05,23.4),(1.75,23.42)])
    lathe(glass,x,y,z,[(1.72,23.4),(1.72,25.5)],16);lathe(red,x,y,z,[(1.75,25.45),(2.15,25.5),(2.15,25.68),(1.6,26.35),(.75,26.95),(.28,27.15),(.28,27.5),(.34,27.65),(.2,27.9),(.03,28.0),(.03,29.6),(0,29.6)],32)
    for k in range(16):
        a=math.tau*k/16;p=(x+1.76*math.cos(a),y+1.76*math.sin(a));steel.tube((*p,z+23.4),(*p,z+25.5),.035,.035,6)
    for k in range(28):
        a,b=math.tau*k/28,math.tau*(k+1)/28;p,q=((x+3.62*math.cos(t),y+3.62*math.sin(t)) for t in (a,b));steel.tube((*p,z+22),(*p,z+23.1),.025,.025,6)
        for h in (22.4,22.75,23.1):steel.tube((*p,z+h),(*q,z+h),.02,.02,6)
    for h,a in ((4.5,-2.2),(9.5,-2.5),(14.5,-2.2),(18.6,-2.5),(8,.4),(15,.6)):
        r=4.0-1.25*(h-1)/19.6+.02;p=(x+r*math.cos(a),y+r*math.sin(a),z+h);trackside.oriented(glass,p,(math.cos(a),math.sin(a)),(-math.sin(a),math.cos(a)),(.12,.62,1.15));trackside.oriented(stucco,(p[0],p[1],p[2]-.68),(math.cos(a),math.sin(a)),(-math.sin(a),math.cos(a)),(.42,.95,.12))
    parts={};cottage(g,parts,x-13,y+9,land.height(x-13,y+9),.5,11,6,3.0);cottage(g,parts,x+4,y+17,land.height(x+4,y+17),2.1,8,5.2,2.8)
    g.mesh('Lighthouse',[stucco,red,glass,steel]);g.mesh('KeeperHouses',list(parts.values()))

VILLAGE=((392,1012),260)       # centre and reach of the hamlet on the slope above the back straight
def village(g,land):
    rng=random.Random(1913);placed=[];(cx,cy),reach=VILLAGE;c=land.circuit;chunks={}
    spots=[(cx+rng.gauss(0,.38)*reach,cy+rng.gauss(0,.16)*reach) for _ in range(260)]+[(262,560),(276,578),(20,560),(300,130),(-40,820),(120,960)]
    for n,(x,y) in enumerate(spots):
        i,o,_=c.nearest(x,y)
        if abs(o)<42 or any(math.dist((x,y),p)<19 for p in placed) or (n<260 and len(placed)>=26):continue
        h=min(land.height(x+a,y+b) for a in (-4,4) for b in (-4,4));top=max(land.height(x+a,y+b) for a in (-4,4) for b in (-4,4))
        if h<SEA+8 or top-h>3.2:continue
        placed.append((x,y));cottage(g,chunks.setdefault(len(placed)//9,{}),x,y,(h+top)/2-.1,rng.gauss(1.5,.35),rng.uniform(7,12.5),rng.uniform(5,6.4),rng.choice((2.8,3.0,5.2)),rng.uniform(1.5,2.1),rng.choice(((.36,),(.02,),(.98,.1))))
    for n,parts in chunks.items():g.mesh(f'Village_{n}',list(parts.values()))
    return placed

TURBINES=((640,1290),(470,1390),(300,1330),(120,1420),(-60,1350),(-230,1450),(-420,1330))
def turbines(g,land):
    """Wind farm on the ridge behind the village, turned into the sea wind."""
    white=Mesh('Turbine',g.material('TurbineWhite',(.78,.79,.79),.4))
    for n,(x,y) in enumerate(TURBINES):
        z=land.height(x,y)-1;hub=(x-3.6,y-3.2,z+74);white.tube((x,y,z),(x,y,z+73),2.1,1.15,28);white.box((x,y,z+74),(7.2,3.4,3.4));white.tube((x-3.2,y,z+74),(x-5.2,y,z+74),1.5,.5,20)
        for k in range(3):
            # Blades: tapered, twisted aerofoils in the plane across the wind.
            a=n*.7+k*math.tau/3;dy,dz=math.cos(a),math.sin(a);previous=None
            for s in range(13):
                t=s/12;r=1.2+t*35;chord=(1.0+1.9*smooth(0,.18,t))*(1-.82*smooth(.12,1,t));thick=.9*(1-t)**1.4+.10;twist=.5*(1-t)**2+.06;row=[]
                for q in range(10):
                    b=math.tau*q/9;u,v=chord*.5*math.cos(b),thick*.5*math.sin(b);w=u*math.cos(twist)-v*math.sin(twist);d=u*math.sin(twist)+v*math.cos(twist);row.append(white.v((x-4.4+d,y+dy*r-dz*w,z+74+dz*r+dy*w),(u,r)))
                if previous:
                    for i in range(9):white.quad(previous[i],previous[i+1],row[i+1],row[i])
                previous=row
    g.mesh('WindFarm',[white])

def bake(out:Path)->None:
    kits('cape');from tracks import cape_plants
    g=GLB();c=circuit('cape');land=CapeLand(c);ground=g.material('Ground',(.2,.22,.1),.95);inland=copy.copy(c);inland.outside=-c.outside;crowd=[]
    with ProcessPoolExecutor(WORKERS,initializer=_start) as pool:
        coast_ground.tiles(g,ground,pool,ground_vertex,CENTER,NEAR,keep=lambda p:p[2]>SEA-16)
        far=coast_ground.skyline(out,pool,ground_vertex,CENTER,NEAR,13500.,keep=lambda p:p[2]>SEA-10);sea=GLB();ocean(sea,pool);sea.write(out/'SkylineSea.glb')      # no distance fields on water
    trackside.road(c,g);verge=Mesh('Verge',ground);deck=Mesh('DeckTop',g.material('Concrete',(.5,.5,.48),.85));trackside.verges(c,verge,deck);g.mesh('CircuitVerge',[verge,deck]);guardrail(c,g)
    # The sea side of the main straight stays open, so stands, boards and the paddock are on the landward side.
    structures.boards(inland,g,land);structures.buildings(inland,g,land,crowd,STANDS);lighthouse(g,land);houses=village(g,land);turbines(g,land);coast_ground.probe(g,deck.mat);g.write(out/'World.glb')
    cape_plants.bake(inland,land,crowd,houses);print(f"World: {coast_ground.triangles(g,far):,} triangles, {(out/'World.glb').stat().st_size/2**20:.0f} MiB")
