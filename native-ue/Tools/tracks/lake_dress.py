"""Everything people bring to a race weekend at Lakeside: crowd, marshals, fences, paddock and timing gear."""
import math,random
from planting import Kind

PROPS='/Game/Generated/Props/'
SEATED=tuple(f'Sit{p}{v}' for p in 'ABCD' for v in (1,2));STANDING=tuple(f'Stand{p}{v}' for p in 'ABCD' for v in (1,2))
FAR=60000.,90000.
def _kind(name,near=FAR,shadow=True,field=False):return Kind(PROPS+name,*near,shadow,field)
KINDS=[_kind(n,(25000.,40000.)) for n in (*SEATED,*STANDING,'MarshalA','MarshalB')]+[_kind(n,(0.,0.),True,True) for n in ('MarshalPost','CameraTower','Transporter','Hospitality','Tent','BigScreen','LightMast')]+[_kind(n) for n in ('CatchFence','Flag','CrowdBarrier','TrafficCone','TyreWall')]
INDEX={k.asset[len(PROPS):]:i for i,k in enumerate(KINDS)}
BANKS=((228,300),(1380,1450),(2400,2446),(2612,2660),(820,900))
STANDS=((24,64,21.,14,5),(2452,56,23.,10,8),(2560,40,23.,9,12))      # station, length, offset, rows, seed

def yaw(c,i,side,toward_track=True):
    """Heading in degrees that points +X at the road (or away from it)."""
    r=c.right[i%c.count];s=-side if toward_track else side;return math.degrees(math.atan2(r[1]*s,r[0]*s))

class Dresser:
    def __init__(self,c,land):self.c=c;self.land=land;self.out=[];self.rng=random.Random(404)
    def put(self,name,i,offset,turn=0.,z=None,scale=1.,wobble=0.):
        c=self.c;side=1 if offset>0 else -1;x,y,road=c.at(i,offset);ground=self.land.height(x,y) if z is None else road+z
        self.out.append((INDEX[name],x,y,ground,0.,yaw(c,i,side)+turn+self.rng.uniform(-wobble,wobble),0.,scale))
    def crowd(self,places):
        """Seated and cheering people on the grandstand rows: (x, y, z of the tread, heading)."""
        for x,y,z,heading in places:
            name=self.rng.choice(SEATED if self.rng.random()<.88 else STANDING);self.out.append((INDEX[name],x,y,z,0.,heading+self.rng.uniform(-14,14),0.,self.rng.uniform(.94,1.06)))
    def fences(self):
        c=self.c;s=c.outside
        def run(first,last,side):
            for i in range(first,last,4):
                if c.bridge[i%c.count]<.02:self.put('CatchFence',i+2,side*(c.barrier[side][i%c.count]+.38),z=-.1)
        run(-120,300,s);run(2430,2616,s);run(1396,1436,s)
    def viewing_banks(self):
        """Fans behind crowd barriers on the grass where the view is good."""
        c=self.c;s=c.outside;rng=self.rng
        for (first,last),density in zip(BANKS,(.5,.6,.55,.6,.25)):
            for i in range(first,last,2):
                if c.bridge[i%c.count]>.02:continue
                back=c.barrier[s][i%c.count]+4.6
                if i%2==0:self.put('CrowdBarrier',i,s*(back-.9))
                for row in range(5):
                    if rng.random()<density*(1-.14*row):self.put(rng.choice(STANDING),i+rng.uniform(0,.9) if False else i,s*(back+row*1.15+rng.uniform(0,.7)),wobble=28,scale=rng.uniform(.92,1.06))
    def marshals(self):
        c=self.c;s=c.outside
        for i in range(330,c.count-150,310):
            if c.bridge[i]>.02:continue
            at=c.barrier[s][i]+2.3;self.put('MarshalPost',i,s*at);self.put('MarshalA',i-3,s*(at-.7),wobble=30);self.put('MarshalB',i+3,s*(at-.4),wobble=40)
            for k in (-9,-7,7,9):self.put('TyreWall',i+k,s*(c.barrier[s][i]+.75))
        for i in (300,1360,2425,2540):self.put('CameraTower',i,s*(c.barrier[s][i]+4.2))
    def paddock(self):
        c=self.c;s=c.outside;rng=self.rng
        for k,i in enumerate(range(-112,8,11)):self.put('Transporter',i,s*47.5,turn=180 if k%3==1 else 0)
        for i in (118,142,166):self.put('Hospitality',i,s*42)
        for k in range(9):self.put('Tent',-108+k*9,s*35.2)
        for i in (102,109,190,197):self.put('Tent',i,s*32)
        for i in range(-118,200,46):self.put('LightMast',i,s*(27 if i<-10 else 58),scale=.9)
        for i in range(-118,16,8):self.put('Flag',i,s*17.4,turn=90)
        for i in range(100,200,8):self.put('Flag',i,s*17.4,turn=90)
        self.put('BigScreen',112,s*19.5);self.put('BigScreen',2436,s*24.)
        for _ in range(230):self.put(rng.choice(STANDING),rng.randrange(-118,200),s*rng.uniform(26,40),wobble=180,scale=rng.uniform(.93,1.06))
        for _ in range(60):self.put('TrafficCone',rng.randrange(-118,200),s*rng.uniform(24,60),wobble=180)
    def all(self,places):
        self.crowd(places);self.fences();self.viewing_banks();self.marshals();self.paddock();return self.out
