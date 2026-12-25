"""Blossom Pass: spring gravel stage below terraced hills, through cherry trees, vermilion gates and old farmhouses."""
import math
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path
from landscape import fbm,noise
from circuit_profile import smooth
from mesh_glb import GLB,Mesh
from tracks import WORKERS,Profile
from wild_build import ensure_kit
import wild_houses,wild_land,wild_plants,wild_road,wild_stage,wild_terraces

PROFILE=Profile(barrier_near=8.4,barrier_far=10.2,kerbs=False,line_limit=4.1)

class Land(wild_land.StageLand):
    CENTER=(172.,188.);NEAR=640.;FAR=9000.;CELL=1.8;BANK=(.25,1.5);BLEND=22.;SEED=8
    STEP=1.7                 # height of one terrace
    def __init__(self,c):
        super().__init__(c);self.relief=None
    def fields(self,x,y,d):
        """0..1 where the slope is cut into terraces."""
        share=smooth(-.02,.16,fbm(x/150,y/150,2,91)+.10)*smooth(17,24,d)*(1-smooth(150,210,d))
        if share==0:return 0.
        # No terraces where they would be narrower than the grid can show.
        return share*(1-smooth(.19,.27,self.steep(x,y,d)))
    def steep(self,x,y,d):h=self.slopes(x,y,d);return (math.hypot(self.slopes(x+4,y,d)-h,self.slopes(x,y+4,d)-h)+abs(self.slopes(x,y,d+4)-h))/4
    def slopes(self,x,y,d):
        return self.level(x,y)+smooth(10,210,d)*(9+26*(fbm(x/210,y/210,4,11)+.25))+smooth(10,40,d)*.35*fbm(x/14,y/14,2,17)
    def step(self,x,y,d):
        """(height in terrace steps, share of terracing) of the slope before it is cut."""
        return (self.slopes(x,y,d)+.5*noise(x/60,y/60,5))/self.STEP,self.fields(x,y,d)
    def hills(self,x,y,d):
        h=self.slopes(x,y,d);q,t=self.step(x,y,d)
        if t>0:k=math.floor(q);f=q-k;h+=((k+smooth(.90,.99,f)+.03*f)*self.STEP-h)*t
        return h
    def far(self,x,y,h,radius):
        if self.relief is None:
            from wild_relief import Mountains
            self.relief=Mountains('yoshino')
        t=smooth(self.NEAR*.85,1500,radius);real=self.relief.height(x-self.CENTER[0],y-self.CENTER[1])*1.15+18*fbm(x/300,y/300,4,23);return h+(max(real,h*.6)-h)*t

make=partial(wild_land.ready,Land,'blossom')

def bake(out:Path)->None:
    from wild_relief import Mountains
    ensure_kit('blossom');Mountains('yoshino');wild_houses.japan(out/'KitHouses.glb');land=make();c=land.c;g=GLB();ground=g.material('StageGround',(.2,.16,.1),.95);far=GLB();hills=far.material('StageGround',(.2,.16,.1),.95)
    with ProcessPoolExecutor(WORKERS,initializer=wild_land.start,initargs=(make,)) as pool:
        wild_land.terrain(g,ground,land,pool);wild_land.roadside(g,ground,land,pool);wild_land.skyline(far,hills,land,pool,1024,130)
        wild_road.surface(c,g,ground,wet=.16);stage=wild_stage.Stage(land,g,'blossom');stage.blossom();wild_terraces.walls(land,g,ground,pool);wild_plants.blossom(land,stage)
    probe=Mesh('AxisProbe',ground);probe.box((1,2,3),(1,2,3));g.mesh('AxisProbe',[probe]);g.write(out/'World.glb');far.write(out/'Skyline.glb')
    print('World:',sum(g.d['accessors'][p['indices']]['count']//3 for m in g.d['meshes'] for p in m['primitives']),'triangles')
