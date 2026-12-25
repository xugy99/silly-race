"""One analytic height field: lake inside the lap, meadows and wooded hills outside, surveyed alpine relief beyond."""
import math
from alpine_relief import Relief
from circuit_profile import smooth

CENTER=(190.,160.)       # world metres, middle of the near terrain grid
NEAR_RADIUS=940.         # near tiles stop here; the radial skyline mesh takes over
WATER=-1.1
LAKE_BED=-11.
PEAK_SCALE=1.3            # modest vertical emphasis; a wide game camera flattens distant relief

PADDOCK=(-125,205,15.,64.) # first and last station, inner and outer distance outside the lap

def _hash(i,j,seed):
    n=(i*374761393+j*668265263+seed*974634777)&0xffffffff
    n=((n^(n>>13))*1274126177)&0xffffffff
    return ((n^(n>>16))&0xffff)/32767.5-1.
def noise(x,y,seed=0):
    i,j=math.floor(x),math.floor(y);u,v=x-i,y-j;u=u*u*u*(u*(u*6-15)+10);v=v*v*v*(v*(v*6-15)+10)
    a,b=_hash(i,j,seed),_hash(i+1,j,seed);c,d=_hash(i,j+1,seed),_hash(i+1,j+1,seed)
    return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v
def fbm(x,y,octaves,seed=0,gain=.5):
    total=0.;amp=1.;norm=0.
    for o in range(octaves):
        total+=amp*noise(x,y,seed+o);norm+=amp;amp*=gain;x,y=1.94*x-.63*y+7.1,.63*x+1.94*y-3.7
    return total/norm
class Landscape:
    def __init__(self,circuit):self.circuit=circuit;self.relief=Relief()
    def paddock(self,i,out):
        """0..1 weight of the levelled paddock beside the start line."""
        first,last,near,far=PADDOCK;k=i if i<self.circuit.count/2 else i-self.circuit.count
        return smooth(first-24,first,k)*(1-smooth(last,last+24,k))*smooth(near-4,near,out)*(1-smooth(far,far+22,out))
    def height(self,x,y):return self.sample(x,y)[0]
    def sample(self,x,y):
        """(height, station, signed distance outside(+)/inside(-) of the road centre line)."""
        c=self.circuit;i,offset,road=c.nearest(x,y);out=offset*c.outside;d=abs(offset);radius=math.hypot(x-CENTER[0],y-CENTER[1])
        # Coves under the bridges narrow inland behind an irregular shore.
        ragged=1+.5*noise(x/33,y/33,81);inlet=c.bridge[i]
        if inlet and out>20:inlet=smooth(.0,1.,inlet)**(1+(out-20)/45*ragged)
        reach=1-smooth(95*ragged,190*ragged,out)
        if out>=0:
            h=self._land(x,y,road,out,radius);level=self.paddock(i,out) if out<90 else 0.
            if level:h+=(road-.24-h)*level
            h+=(LAKE_BED-h)*inlet*smooth(8,34,out)*reach if inlet else 0.
        else:h=self._lake(x,y,road,-out)
        if inlet and out<0:h+=(LAKE_BED-h)*inlet*(1-smooth(0,60,max(0.,d-30)))
        # Level shoulder just below the road surface; the exact verge ribbon covers this joint.
        side=1 if offset>=0 else -1;flat=c.barrier[side][i]+1.2
        blend=smooth(flat,flat+26,d);under=road-.1-.45*(1-smooth(5.4,7.4,d))
        edge=under-(3.2*min(1.,inlet*1.4) if inlet else 0.)
        return (min(edge,h) if inlet>.02 else edge)*(1-blend)+h*blend,i,out
    def _land(self,x,y,road,out,radius):
        meadow=max(road,.4)+1.1+2.6*fbm(x/70,y/70,3,11)+smooth(20,120,out)*2.5
        hills=14+46*(fbm(x/260,y/260,4,21)+.42)+5*fbm(x/38,y/38,3,31)
        h=meadow+(max(meadow,hills)-meadow)*smooth(45,300,out)
        real=smooth(640,1750,radius)
        if real:
            # Surveyed Engadine relief takes over behind the circuit; valley floors stay above the lake.
            peak=max(2.5,PEAK_SCALE*self.relief.height(x-CENTER[0],y-CENTER[1]));h+=(peak+7*fbm(x/34,y/34,4,55)*smooth(60,300,peak)-h)*real
        return h
    def _lake(self,x,y,road,inside):
        shore=20+16*(noise(x/64,y/64,61)+1)+5*noise(x/17,y/17,62)
        h=road-.3+(LAKE_BED-road+.3)*smooth(10,shore+max(0.,road)*4.5+16,inside)+1.1*fbm(x/19,y/19,3,63)*smooth(12,24,inside)
        island=smooth(80,130,inside)*(fbm(x/105,y/105,4,71)-.27)
        if island<=0:return h
        # Low wooded islands: rocky shore, then a gentle crown with room for trees.
        top=LAKE_BED+island*75-WATER
        if top>0:top=8.5*(1-math.exp(-top/8.5))+(1.3*fbm(x/11,y/11,3,72)+.5*noise(x/4.1,y/4.1,75))*smooth(0,2.5,top)
        return max(h,WATER+top)
