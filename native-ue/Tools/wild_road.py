"""Gravel and snow road surface with real ruts, a crown and loose edges. Heights stay within 3 cm of the flat road the physics uses."""
import math
from circuit_profile import smooth
from landscape import noise
from wild_land import Seamless

TRACK=.80                    # half the distance between the wheels

def ruts(c,i,o,wide=1.):
    """0..1 wear at offset o: the driven line, plus a second line that opens up in corners."""
    s=i*c.ds;line=c.line[i];wander=.35*noise(s/38.,3.3,7);second=line*.35-.9*math.copysign(1.,line)+.5*noise(s/61.,8.1,9)
    a=math.exp(-((abs(o-line-wander)-TRACK)/(.27*wide))**2);b=.55*math.exp(-((abs(o-second)-TRACK)/(.30*wide))**2);return min(1.,a+b)

def height(c,i,o,depth=.026):
    s=i*c.ds;x,y,_=c.at(i,o);wear=ruts(c,i,o)*(.65+.5*noise(s/9.,o*.7,12));edge=smooth(c.half-1.5,c.half-.5,abs(o))*(1-smooth(c.half-.4,c.half,abs(o)))
    wash=.004*math.sin(s*8.2)*smooth(.15,.8,c.brake[i])                     # washboard where cars brake
    z=.010*(1-(o/c.half)**2)-depth*wear+.020*edge*(.6+.6*noise(s/2.1,o,14))+.007*noise(x/.55,y/.55,15)+wash
    return z*(1-smooth(c.half-.35,c.half,abs(o)))

def damp(c,i,o,share=.25,seed=21):
    """1 where water stands: low places along the ruts."""
    s=i*c.ds;where=smooth(1-share*1.6,1.15-share,.5+.6*noise(s/27.,o*.05,seed)+.25*noise(s/6.,o*.8,seed+1));return where*(.35+.65*ruts(c,i,o,1.9))      # wider than the rut, or the road grid shows as teeth

def surface(c,g,material,across=44,step=1,wet=.25,depth=.026,name='RallyRoad',length=300,moist=damp):
    """(offset, distance along the road), then the masks of the land: (height, distance), (offset from the line, damp). moist(c,i,o,wet) gives the last one."""
    offsets=[c.half*(2*k/across-1) for k in range(across+1)]
    for k,first in enumerate(range(0,c.count,length)):
        m=Seamless('Road',material);previous=None;last=min(first+length,c.count)
        for i in range(first-step,last+step+1,step):
            n=i%c.count;row=[]
            for o in offsets:
                z=height(c,n,o,depth);p=c.at(n,o,z);row.append(m.v(p,(o,i*c.ds),(z,abs(o)),(o-c.line[n],moist(c,n,o,wet))))
            if previous:
                for a,b,d,e in zip(previous,row,row[1:],previous[1:]):m.quad(a,b,d,e,first<i<=last)
            previous=row
        g.mesh(f'{name}_{k}',[m])
