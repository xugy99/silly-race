"""Red Mesa Rally: graded dirt road through a red sandstone canyon at sunset. Rocks and plants in mesa_plants.py, surfaces and light in mesa_look.py."""
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path
import math

import wild_land,wild_road,wild_signs,wild_stage
from circuit_profile import smooth
from coast_build import kits
from coast_ground import probe,triangles
from coast_relief import MONUMENT_VALLEY
from landscape import fbm,noise
from mesh_glb import GLB
from tracks import WORKERS,Profile

PROFILE=Profile(barrier_near=8.7,barrier_far=11.8,kerbs=False,line_limit=4.4)
PLAIN=1604.                      # survey height of the valley floor, metres above sea level
wild_signs.THEMES.setdefault('mesa',('F2B705','14171A',('RED MESA RALLY','DRYLINE FUEL','KESTREL TYRES','OCTANE'),('7A2413','1D4F55','23211F','C4501A')))

class Land(wild_land.StageLand):
    CENTER=(118.,385.);NEAR=640.;FAR=15000.;BANK=(.18,.75);BLEND=26.;SEED=61
    def bank(self,i,side):
        """Windrow left by the grader; cars push it higher on the outside of bends."""
        return super().bank(i,side)+.75*smooth(.004,.014,-side*self.c.curvature[i%self.c.count])
    def hills(self,x,y,d):
        """Sand flats with low dunes, cut by dry washes."""
        wash=1-abs(noise(x/150+.8*noise(x/60,y/60,72),y/150,71));flat=self.level(x,y)-.5+smooth(14,120,d)*(3.2*fbm(x/140,y/140,3,73)-2.6*smooth(.90,.99,wash))
        return flat+smooth(9,30,d)*(.75*(1-abs(fbm(x/21,y/21,2,74)))-.4+.16*noise(x/4.3,y/4.3,75))
    def survey(self,x,y):return MONUMENT_VALLEY.height(y-self.CENTER[1],x-self.CENTER[0])-PLAIN
    def far(self,x,y,h,radius):
        # The survey is too coarse for cliffs: keep only the aprons here, mesa_plants puts sculpted buttes on them.
        relief=self.survey(x,y);relief=min(relief,45.+.10*max(0.,relief-45.)) if radius<9500 else relief;wild=2.+max(-25.,relief)+.8*fbm(x/60,y/60,3,76);return h+(wild-h)*smooth(self.NEAR*.9,1500,radius)

make=partial(wild_land.ready,Land,'mesa')

def dress(stage):
    """Rally furniture: tapes, crowd and tyre stacks where cars jump or slide."""
    c=stage.c;runs=[(c.count-80,c.count+80,1),(c.count-80,c.count+80,-1)]
    for apex,side,_,first,last in stage.corners(.011):
        runs.append((apex-26,apex+30,side))
        for i in range(apex-10,apex+11,2):
            stage.put('TyreWall',i,side*(c.barrier[side][i%c.count]+.45));x,y,_=c.at(i,side*(c.barrier[side][i%c.count]+.45));stage.clear.append((x,y,1.4))
    for n,j in enumerate(stage.jumps):
        side=1 if n%2 else -1;runs+=[(j-24,j+60,1),(j-24,j+60,-1)];stage.crowd(j+4,j+46,side,.45);stage.crowd(j+16,j+38,-side,.25,2)
        stage.put('CameraTower',(j+58)%c.count,side*(c.barrier[side][(j+58)%c.count]+5.5));x,y,_=c.at(j+58,side*(c.barrier[side][(j+58)%c.count]+5.5));stage.clear.append((x,y,3.5))
    stage.crowd(c.count-52,c.count+56,1,.42);stage.crowd(c.count-34,c.count+44,-1,.3,2);stage.tapes(runs);stage.arch();stage.signs();stage.marshals()
    for i in range(c.count-60,c.count+70,10):
        for side in (-1,1):stage.put('Flag',i,side*(c.barrier[side][i%c.count]+1.1),turn=90)
    for k in range(5):stage.put('Tent',c.count-50+k*9,18.5)
    for k in range(4):stage.put('Transporter',c.count-46+k*13,34)
    for k in range(c.count-60,c.count+20,4):x,y,_=c.at(k,18.5);stage.clear.append((x,y,6.));x,y,_=c.at(k,34);stage.clear.append((x,y,10.))
    stage.finish()

def bake(out:Path)->None:
    kits('mesa');from tracks import mesa_plants
    land=make();c=land.c;g=GLB();ground=g.material('CanyonGround',(.4,.17,.08),.95);far=GLB();plain=far.material('CanyonGround',(.4,.17,.08),.95)
    with ProcessPoolExecutor(WORKERS,initializer=wild_land.start,initargs=(make,)) as pool:
        wild_land.terrain(g,ground,land,pool);wild_land.roadside(g,ground,land,pool);wild_land.skyline(far,plain,land,pool,1536,170);wild_road.surface(c,g,ground,wet=0.,depth=.030)
    stage=wild_stage.Stage(land,g,'mesa');dress(stage);probe(g,ground);g.write(out/'World.glb');far.write(out/'Skyline.glb');mesa_plants.bake(make,land,stage)
    print(f'World: {triangles(g,far):,} triangles')
