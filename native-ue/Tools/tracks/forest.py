"""Pine Ridge Rally: narrow gravel stage through tall firs and pines on a misty morning."""
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path
from landscape import fbm
from circuit_profile import smooth
from mesh_glb import GLB,Mesh
from tracks import WORKERS,Profile
from wild_build import ensure_kit
import wild_land,wild_plants,wild_road,wild_stage

PROFILE=Profile(barrier_near=7.7,barrier_far=9.6,kerbs=False,line_limit=3.6)

class Land(wild_land.StageLand):
    CENTER=(112.,248.);NEAR=560.;FAR=5200.;BANK=(.45,2.0);BLEND=26.
    def damp(self,i,o):return 0.
    def hills(self,x,y,d):return self.level(x,y)+smooth(12,110,d)*(1.5+7*fbm(x/115,y/115,4,11))+smooth(8,40,d)*.7*fbm(x/11,y/11,3,17)
    def far(self,x,y,h,radius):
        ridge=30+150*(fbm(x/900,y/900,5,23)+.3)*smooth(700,2600,radius);return h+(max(h,ridge)-h)*smooth(self.NEAR*.95,1500,radius)

make=partial(wild_land.ready,Land,'forest')

def bake(out:Path)->None:
    ensure_kit('forest');land=make();c=land.c;g=GLB();ground=g.material('StageGround',(.2,.16,.1),.95);far=GLB();hills=far.material('StageGround',(.2,.16,.1),.95)
    with ProcessPoolExecutor(WORKERS,initializer=wild_land.start,initargs=(make,)) as pool:
        wild_land.terrain(g,ground,land,pool);wild_land.roadside(g,ground,land,pool);wild_land.skyline(far,hills,land,pool,768,90)
        wild_road.surface(c,g,ground);stage=wild_stage.Stage(land,g,'forest');stage.forest();wild_plants.forest(land,pool,stage)
    probe=Mesh('AxisProbe',ground);probe.box((1,2,3),(1,2,3));g.mesh('AxisProbe',[probe]);g.write(out/'World.glb');far.write(out/'Skyline.glb')
    print('World:',sum(g.d['accessors'][p['indices']]['count']//3 for m in g.d['meshes'] for p in m['primitives']),'triangles')
