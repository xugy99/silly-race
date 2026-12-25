"""Midnight Heights: a street race through downtown at night. Surface shading lives in city_look.py."""
from pathlib import Path
from mesh_glb import GLB,Mesh
from night_mesh import Parts
from structures import stand,station
from tracks import Profile,circuit
import math,night_blocks,night_kit,night_signs,night_street as street,night_towers,trackside
from night_scene import Scene

PROFILE=Profile(barrier_near=9.4,barrier_far=13.2)
CROSSINGS=(52,146,245,354,458,566,681)       # route samples, as in the web version
VIADUCTS=(20,177,314,518,652)
BRIDGES=(100,280,420,600)
STAND=(-104,76)                              # first station and length of the main grandstand

def near(c,i,at,reach):return min(abs(i-at),c.count-abs(i-at))<reach

def dome(g,radius=9000.,rings=24,sides=64):
    p=Mesh('Dome',g.material('NightSky',(0,0,0),1.));row=sides+1
    for j in range(rings+1):
        a=-.12+(math.pi/2+.12)*j/rings
        for i in range(row):t=math.tau*i/sides;p.v((radius*math.cos(a)*math.cos(t),radius*math.cos(a)*math.sin(t),radius*math.sin(a)),(i/sides,j/rings))
    for j in range(rings):
        for i in range(sides):k=j*row+i;p.quad(k,k+row,k+row+1,k+1)
    g.mesh('NightDome',[p])

def probe(g):
    """Asymmetric box off the origin, checked after import and never placed on the map."""
    p=Mesh('AxisProbe',g.material('Slab',(.5,.5,.5),.6));p.box((1,2,3),(1,2,3));g.mesh('AxisProbe',[p])

def pick(s):
    """Street wall: shops and old blocks with towers in between."""
    low=('BrickA','BrickB','Stone','Offices','Houses','ScreenA','Parking','BrickA','Stone','Ribbon');high=('GlassB','Deco','Hotel','Flats','GlassA','ScreenB','GlassC','Flats')
    state=dict(last=None,n=0)
    def choose(i,side):
        names=list(low if s.rng.random()<.62 else high);s.rng.shuffle(names);names=[n for n in names if n!=state['last']]+['BrickB'];state['last']=names[0];return names
    return choose

def bake(out:Path)->None:
    night_signs.draw();g=GLB();c=circuit('city');s=Scene('city',c,481);outer=c.outside
    cross=[station(c,k) for k in CROSSINGS];rails=[station(c,k) for k in VIADUCTS];grand=[i%c.count for i in range(STAND[0]-4,STAND[0]+STAND[1]+5)];grand=set(grand)
    gap=lambda i,side:any(near(c,i,k,11) for k in cross);under=lambda i,side:any(near(c,i,k,8) for k in rails);seats=lambda i,side:side==outer and i%c.count in grand
    clear=lambda i,side:gap(i,side) or under(i,side) or seats(i,side)
    trackside.road(c,g);street.apron(c,g);street.barrier(c,g);street.pavement(c,g);street.ground(c,g);street.fences(s)
    s.reserve_road(7.6)
    for n,k in enumerate(CROSSINGS):street.crossroad(c,g,s,n,k)
    for n,k in enumerate(VIADUCTS):street.viaduct(c,g,s,n,k,colour=(.52,.95)[n%2])
    for n,k in enumerate(BRIDGES):street.footbridge(c,g,s,f'Footbridge_{n}',station(c,k),ads=((4,14),(5,2),(23,17),(21,9))[n],colour=(.07,.52,.95,.13)[n])
    street.footbridge(c,g,s,'Footbridge_Start',round(16.5/c.ds),ads=(21,12),start=True)
    street.light_truss(c,g,s,outer,4.2)
    street.fill(s);street.street_lamps(s,skip=clear,power=.55);street.trees(s,skip=clear,uplight=(street.WARM,(.45,.75,1.),(1.,.8,.6)));street.furniture(s,skip=clear)
    # Main grandstand, with every seat place handed to the detailed people.
    places=[];parts=stand(c,g,None,STAND[0],STAND[1],13.6,12,5,crowd=places);g.mesh('NightStand',parts);ends=[c.at(k,outer*19.,0)[:2] for k in (STAND[0],STAND[0]+STAND[1])]
    for k in range(STAND[0]-2,STAND[0]+STAND[1]+3,3):s.reserve_strip(c.at(k,outer*12.)[:2],c.at(k,outer*27.)[:2],2.)
    for x,y,z,h in places:
        if s.rng.random()<.86:s.person(x,y,z,h,s.rng.random()<.86)
    zones=[(k,k+46,side) for k,side in ((26,-outer),(330,outer),(610,outer),(905,-outer),(1180,outer),(1520,-outer),(1760,outer),(2010,outer))];street.spectators(s,zones,clear);street.strollers(s,420,clear)
    # Buildings: a wall of fronts along the road, blocks behind them, towers to the horizon.
    kit=night_towers.kit(g);sizes={n:z for n,(p,z) in kit.items()};row=night_blocks.frontage(s,sizes,pick(s))
    rear=('GlassA','GlassB','Deco','Flats','Hotel','Ribbon','GlassC','Offices','Flats','GlassB','Stone')
    blocks=night_blocks.blocks(s,sizes,lambda away,rng:[rng.choice(rear) for _ in range(3)]+['BrickB'])
    far=('GlassA','GlassB','GlassC','GlassC','Deco','Deco','Flats','Hotel','Ribbon','ScreenB','Flats');mid=(sum(p[0] for p in c.pos)/c.count,sum(p[1] for p in c.pos)/c.count)
    s.claim(mid[0]+900,mid[1]-420,30.,30.,140.);night_blocks.set_building(s,sizes,'Wheel',mid[0]+900,mid[1]-420,60.,False)
    ring=night_blocks.skyline(s,sizes,430,mid,560.,2700.,lambda r,dense,rng:rng.choice(far[:6] if dense else far),((20,26,1),(140,22,1),(-95,30,1)))
    print(f'city: {len(row)} street fronts, {blocks} blocks, {ring} far towers')
    for p,_ in kit.values():p.emit()
    street.train(g).emit();leafy=GLB();night_kit.kit(g,plants=leafy);leafy.write(out/'Kit.glb');probe(g);g.write(out/'World.glb');far_=GLB();dome(far_);far_.write(out/'Skyline.glb');s.write(out)
    print(f"World: {len(g.d['meshes'])} meshes, {sum(g.d['accessors'][p['indices']]['count']//3 for m in g.d['meshes'] for p in m['primitives']):,} triangles, {(out/'World.glb').stat().st_size/2**20:.1f} MiB")
