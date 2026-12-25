"""Alpine Pass: packed snow between ploughed walls, up through firs to a gallery and a stone viaduct, and down past a village."""
import math
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path
from landscape import fbm,noise
from circuit_profile import smooth
from mesh_glb import GLB,Mesh
from tracks import WORKERS,Profile
from wild_build import ensure_kit
import wild_houses,wild_land,wild_plants,wild_road,wild_stage,wild_works

BRIDGE=(1424,1512);GALLERY=(1006,1046)          # route samples
ICE=((1022,1030,-1),(1460,1468,1))              # same strips as Simcade/Circuit.h
PROFILE=Profile(bridges=(BRIDGE,),barrier_near=7.,barrier_far=7.,kerbs=False,line_limit=3.7)

class Land(wild_land.StageLand):
    CENTER=(440.,317.);NEAR=960.;FAR=11000.;CELL=3.6;BASE=16.;BANK=(.75,2.1);BLEND=26.;SEED=12
    ACROSS=(0,.3,.6,.85,1.02,1.14,1.26,1.4,1.6,1.9,2.3,2.8,3.5,4.4,5.4,6.6,8.,9.6)
    def __init__(self,c):super().__init__(c);self.relief=None
    def cover(self,i):
        """0..1 inside the avalanche gallery, where the slope lies on the roof."""
        s=self.c.sample[i];return smooth(GALLERY[0]-3,GALLERY[0]+1,s)*(1-smooth(GALLERY[1]-1,GALLERY[1]+3,s))
    def bank_shape(self,i,side,d,x,y):
        """Snow thrown up by the plough: a cut face at the barrier line, a broken crest and a soft back."""
        b=self.c.barrier[side][i];top=self.bank(i,side);cut=top*(.72+.28*noise(i/3.1,side*2.,33));crumble=.13*noise(x/.9,y/.9,34)+.06*noise(x/.33,y/.33,35);t=smooth(b-.12,b+.42,d)
        h=wild_land.verge_drop(b,self.c.half)+cut*t+(top-cut)*smooth(b+.4,b+1.7,d)-.45*top*smooth(b+2.2,b+7.,d)+crumble*smooth(b-.05,b+.3,d)*(1-.6*smooth(b+2,b+6,d));k=self.cover(i)
        if k>0:h+=(8.3+.8*smooth(b+1,b+6,d) if side<0 else -.6*smooth(b,b+3,d))*k*(smooth(b+.3,b+.9,d) if side<0 else 1)
        return h
    def hills(self,x,y,d):
        rise=smooth(14,200,d);return self.level(x,y)+rise*(6+38*fbm(x/260,y/260,5,11))+smooth(9,40,d)*(1-smooth(160,420,d))*(.9*fbm(x/22,y/22,3,17)+.25*noise(x/5,y/5,18))
    def under_bridge(self,x,y,i,d,road,h,amount):
        t=(self.c.sample[i]-BRIDGE[0])/(BRIDGE[1]-BRIDGE[0]);deep=27*smooth(0,.34,t)*smooth(0,.34,1-t)*(1-smooth(30,125,d));low=road-1.3*amount-deep+.8*fbm(x/17,y/17,3,19);k=smooth(.0,.7,amount)*(1-smooth(40,125,d));return h+(min(low,h)-h)*k
    def far(self,x,y,h,radius):
        if self.relief is None:
            from wild_relief import Mountains
            self.relief=Mountains('grindelwald')
        t=smooth(self.NEAR*.84,2300,radius);real=max(-30.,self.relief.height(x-self.CENTER[0],y-self.CENTER[1]))+40;ridges=crags(x,y);real+=34*ridges*(.35+.65*smooth(120,900,real));return h+(real-h)*t

def crags(x,y):
    """Sharp ribs and gullies, bent and turned so that no lattice shows."""
    u=x+30*fbm(x/340,y/340,2,63);v=y+30*fbm(x/340,y/340,2,64);h=0.;size,high=290.,.62
    for k in range(3):h+=high*(1-2.4*abs(fbm(u/size,v/size,2,61+k)));u,v=.8*u-.6*v+37,.6*u+.8*v-19;size*=.47;high*=.46
    return h

make=partial(wild_land.ready,Land,'alpine')

def ice(c,i,o,wet):
    """Clear ice where the physics has it, thin glazed spots elsewhere on the polished line."""
    s=c.sample[i]
    for a,b,side in ICE:
        if a-1<s<b+1 and o*side>c.half-3.6:return smooth(a-1,a+.6,s)*(1-smooth(b-.6,b+1,s))*smooth(c.half-3.6,c.half-3.,o*side)
    return .45*wild_road.damp(c,i,o,wet,41)

def bake(out:Path)->None:
    from wild_relief import Mountains
    ensure_kit('alpine');Mountains('grindelwald');wild_houses.alps(out/'KitHouses.glb');land=make();c=land.c;g=GLB();ground=g.material('StageGround',(.7,.74,.8),.7);far=GLB();hills=far.material('StageGround',(.7,.74,.8),.7)
    with ProcessPoolExecutor(WORKERS,initializer=wild_land.start,initargs=(make,)) as pool:
        wild_land.terrain(g,ground,land,pool,7);wild_land.roadside(g,ground,land,pool);wild_land.skyline(far,hills,land,pool,1536,170)
        wild_road.surface(c,g,ground,across=40,wet=.2,depth=.02,moist=ice);stage=wild_stage.Stage(land,g,'alpine');works=GLB();wild_works.viaduct(land,works,works.material('StageGround',(.7,.74,.8),.7),*BRIDGE);wild_works.gallery(land,works,*GALLERY);works.write(out/'Works.glb');wild_works.lifts(land,g);stage.alpine();wild_plants.alpine(land,stage)
    probe=Mesh('AxisProbe',ground);probe.box((1,2,3),(1,2,3));g.mesh('AxisProbe',[probe]);g.write(out/'World.glb');far.write(out/'Skyline.glb')
    print('World:',sum(g.d['accessors'][p['indices']]['count']//3 for m in g.d['meshes'] for p in m['primitives']),'triangles')
