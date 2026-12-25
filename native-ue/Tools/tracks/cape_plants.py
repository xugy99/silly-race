"""Cape Zephyr planting: scanned cliff faces along the shore, rocks, dry-stone walls, wind-bent grass and scrub, and race props."""
import math,random
from concurrent.futures import ProcessPoolExecutor

from circuit_profile import smooth
from landscape import fbm,noise
from planting import Kind,write
from trackside import verge_drop
from tracks import WORKERS,circuit
from tracks.cape_land import CENTER,CUTS,SEA,TOWER,CapeLand
from tracks.lake_dress import KINDS as PROP_KINDS,INDEX as PROP_INDEX,SEATED,STANDING,yaw

KIT='/Game/Generated/Tracks/cape/'
WIND=24.                  # degrees; bent plants point this way
CLIFFS=('CliffA','CliffB','CliffC','CliffD','CliffE');HALF={'CliffA':22.,'CliffB':22.,'CliffC':19.,'CliffD':19.,'CliffE':20.}
LARGE=(*CLIFFS,'StackA','StackB','StackC','SkerryA');STONES=('ShoreA','ShoreB','ShoreC','Boulder2','Boulder3','Boulder4','Boulder5','Boulder6')
GRASS=('TurfA','TurfB');TALL=('TussockA','TussockB','MarramA','ThriftA','ThriftB');SCRUB=('ScrubA','ScrubB','ScrubC')
KINDS=[Kind(KIT+n,0,0,True,False) for n in LARGE]+[Kind(KIT+n,60000,90000,True,False) for n in STONES]+[Kind(KIT+'StoneWall',90000,130000,True,False)]+[Kind(KIT+n,8000,12500,False) for n in GRASS]+[Kind(KIT+n,11000,17000,False) for n in TALL]+[Kind(KIT+n,45000,65000,True) for n in SCRUB]
INDEX={k.asset[len(KIT):]:i for i,k in enumerate(KINDS)};PROPS=len(KINDS);KINDS+=PROP_KINDS
_land=None

def _start():
    global _land;_land=CapeLand(circuit('cape'))

FACE={'CliffA':1.,'CliffB':2.,'CliffC':2.,'CliffD':-3.,'CliffE':4.};PEAK={'CliffA':9.8,'CliffB':10.2,'CliffC':9.6,'CliffD':10.4,'CliffE':9.7}      # scan metres: where the face stands, highest rock
def face(name,x,y,sea,top,foot):
    """One scanned face at (x,y) that looks along `sea` and reaches from `foot` to `top`."""
    scale=max(.5,(top-foot)/PEAK[name]);back=FACE[name]*scale;return (INDEX[name],x-sea[0]*back,y-sea[1]*back,top-PEAK[name]*scale,0.,math.degrees(math.atan2(-sea[0],sea[1])),0.,scale)

def cliffs(land):
    """Overlapping scanned faces, each turned to the sea, their tops hidden under the turf of the lip."""
    rng=random.Random(88);shore=land.coast;out=[];n=len(shore.pos);at=6;last=None
    while at<n-6:
        name=rng.choice([k for k in CLIFFS if k!=last]);last=name;p=shore.pos[at];t=shore.inland[at]
        if math.dist(p,CENTER)>1150:at+=8;continue
        lip=min(land.height(p[0]+t[0]*d,p[1]+t[1]*d) for d in (8,12))
        half=HALF[name]*max(1.5,(lip-SEA+2.4)/PEAK[name]);reach=int(half/shore.STEP*.8);k=min(n-1,at+reach);a,b=shore.pos[at],shore.pos[min(n-1,at+2*reach)];mid=shore.pos[k];beach=max(shore.beach[max(0,k-reach//2)],shore.beach[k],shore.beach[min(n-1,k+reach//2)])
        if beach<.45:
            # Follow the chord, so bays are covered as well as points.
            normal=shore.inland[k];chord=(b[0]-a[0],b[1]-a[1]);h=math.hypot(*chord) or 1;sea=(-chord[1]/h,chord[0]/h)
            if sea[0]*normal[0]+sea[1]*normal[1]>0:sea=(-sea[0],-sea[1])
            x,y=mid[0]*.5+(a[0]+b[0])*.25+normal[0]*1.6,mid[1]*.5+(a[1]+b[1])*.25+normal[1]*1.6;lip=min(land.height(x-sea[0]*d+sea[1]*w,y-sea[1]*d-sea[0]*w) for d in (7,11) for w in (-half*.6,0,half*.6));out.append(face(name,x,y,sea,min(lip,under_road(land.circuit,x,y,sea,half)),SEA-2.2))
        at+=max(4,int(1.28*reach))
    # Tight bays and points that the chords cut across get their own, narrower faces.
    def covered(p):
        for kind,x,y,_,_,heading,_,scale in out:
            t=math.radians(heading);dx,dy=p[0]-x,p[1]-y;name=CLIFFS[kind-INDEX[CLIFFS[0]]]
            if abs(dx*math.cos(t)+dy*math.sin(t))<HALF[name]*scale*.86 and -5<dy*math.cos(t)-dx*math.sin(t)-FACE[name]*scale<9:return True
        return False
    for k in range(2,n-2,2):
        p,t=shore.pos[k],shore.inland[k]
        if shore.beach[k]>.45 or math.dist(p,CENTER)>1000 or covered(p):continue
        x,y=p[0]+t[0]*1.4,p[1]+t[1]*1.4;lip=min(land.height(x+t[0]*d-t[1]*w,y+t[1]*d+t[0]*w) for d in (7,11) for w in (-14,0,14));sea=(-t[0],-t[1])
        if lip>SEA+5:out.append(face(rng.choice(('CliffA','CliffB','CliffC')),x,y,sea,min(lip,under_road(land.circuit,x,y,sea,30.)),SEA-2.2))
    return out

def under_road(c,x,y,sea,half):
    """Highest top that keeps the hidden back of a face below any road it passes under."""
    top=1e9
    for w in (-1.05,-.7,-.35,0,.35,.7,1.05):
        for d in (0,6,12,18,24):
            i,o,road=c.nearest(x-sea[0]*d+sea[1]*w*half,y-sea[1]*d-sea[0]*w*half)
            if abs(o)<c.barrier[1 if o>=0 else -1][i]+1.5:top=min(top,road-1.1)
    return top

def cuts(land):
    """Rock faces where the road was blasted into the hill, with rubble at the foot."""
    c=land.circuit;rng=random.Random(61);out=[]
    for first,last,side,height in CUTS:
        i=first+4;previous=None
        while i<last-4:
            name=rng.choice([k for k in ('CliffA','CliffB','CliffC') if k!=previous]);previous=name;k=int(i+9);r=c.right[k];b=c.barrier[side][k];crest=min(land.height(*c.at(k+w,side*(b+d))[:2]) for w in (-13,-7,0,7,13) for d in (10,15));foot=c.pos[k][2]-.9
            if crest-foot>2.2:
                x,y,_=c.at(k,side*(b+5.2));one=face(name,x,y,(-r[0]*side,-r[1]*side),crest-.1,foot);out.append(one);i+=HALF[name]*one[7]*1.2
                for _ in range(7):q=side*(b+rng.uniform(1.1,3.6));s=.12+.5*rng.random()**2.2;x,y,_=c.at(k+rng.randrange(-9,10),q);out.append((INDEX[rng.choice(('Boulder2','Boulder3','Boulder4','Boulder5','Boulder6'))],x,y,land.height(x,y)-.2*s,rng.uniform(-20,20),rng.uniform(0,360),rng.uniform(-20,20),s))
            else:i+=8
    return out

def shore_rocks(land):
    """Fallen blocks and reefs in the surf below the cliffs, pebbles and boulders at the back of the beaches."""
    rng=random.Random(140);shore=land.coast;out=[]
    for k in range(0,len(shore.pos)):
        p,t,beach=shore.pos[k],shore.inland[k],shore.beach[k]
        if math.dist(p,CENTER)>1000:continue
        if beach<.4:
            if rng.random()<.42:d=rng.uniform(8,24);s=rng.uniform(1.2,3.2);out.append((INDEX[rng.choice(('ShoreA','ShoreB','ShoreA','ShoreB','ShoreC'))],p[0]-t[0]*d,p[1]-t[1]*d,SEA-1.0*s*.5+rng.uniform(-.5,.6),0,rng.uniform(0,360),0,s))
            if rng.random()<.8:d=rng.uniform(5,19);s=rng.uniform(.8,3.4)*rng.uniform(.6,1);out.append((INDEX[rng.choice(('Boulder3','Boulder4','Boulder2','Boulder6'))],p[0]-t[0]*d,p[1]-t[1]*d,SEA-.35*s,rng.uniform(-25,25),rng.uniform(0,360),rng.uniform(-25,25),s))
        elif rng.random()<.8:
            for _ in range(3):d=rng.uniform(-6,44);x,y=p[0]+t[0]*d,p[1]+t[1]*d;s=rng.uniform(.25,1.5)*rng.random()+.2;out.append((INDEX[rng.choice(STONES)],x,y,land.height(x,y)-.12*s,rng.uniform(-9,9),rng.uniform(0,360),rng.uniform(-9,9),s))
    return out

# Dry-stone walls: along the road (first station, last station, side, metres behind the barrier) and across the fields.
ALONG=((330,560,1,7.),(700,960,1,8.),(700,800,-1,9.),(1120,1290,1,7.),(1310,1500,-1,8.),(1560,1720,-1,10.),(1560,1690,1,8.),(1900,2060,1,8.),(2690,2840,1,9.),(3020,3090,1,8.))
ACROSS=(((330,60),(300,150),(330,240),(300,330)),((400,300),(320,330),(300,440),(330,520)),((300,440),(210,460),(120,450)),((60,480),(90,560),(180,600),(300,590)),((-40,470),(20,540),(10,640)),((380,980),(300,960),(180,985),(80,960),(0,1000)),((180,985),(150,1080),(210,1180)),((80,960),(40,1070),(80,1190)),((480,960),(520,1060),(500,1180)),((0,1000),(-80,1090),(-60,1200)),((60,90),(110,110),(160,150)))
def walls(land,c):
    lines=[[c.at(i,s*(c.barrier[s][i%c.count]+back+1.6*noise(i/23,s*3.1,330)))[:2] for i in range(a,b,4)] for a,b,s,back in ALONG]+[list(l) for l in ACROSS];out=[];rng=random.Random(5)
    blasted=lambda i,o:any(a-18<i<b+18 and o*side>0 and abs(o)<c.barrier[side][i]+16 for a,b,side,_ in CUTS)
    for line in lines:
        left=0.
        for a,b in zip(line,line[1:]):
            length=math.dist(a,b);d=left
            while d<length:
                x,y=(a[0]+(b[0]-a[0])*d/length,a[1]+(b[1]-a[1])*d/length);u=((b[0]-a[0])/length,(b[1]-a[1])/length);i,o,_=c.nearest(x,y);h0,h1=land.height(x-u[0]*2,y-u[1]*2),land.height(x+u[0]*2,y+u[1]*2)
                if abs(o)>c.barrier[1 if o>0 else -1][i]+4 and min(h0,h1)>SEA+4 and abs(h1-h0)<1.1 and not blasted(i,o) and rng.random()<.965 and land.coast.nearest(x,y)[1]>16:out.append((INDEX['StoneWall'],x,y,(h0+h1)/2-.06,math.degrees(math.atan2(h1-h0,4)),math.degrees(math.atan2(u[1],u[0])),0,rng.uniform(.98,1.05)))
                d+=3.92
            left=d-length
    # A wall never stands alone: drop pieces without neighbours on both sides or one side twice.
    return [p for k,p in enumerate(out) if sum(math.dist(p[1:3],q[1:3])<8.2 for q in out[max(0,k-2):k+3])>=3]

def clear(land,x,y,i,o,margin=.9):
    """Free of the road, the paddock and the stands."""
    c=land.circuit;along=i if i<c.count/2 else i-c.count
    return abs(o)>c.barrier[1 if o>=0 else -1][i]+margin and not (-185<along<205 and 0<o<72) and not (1000<i<1070 and o>0 and o<38)

def near_grass(first):
    """Mown turf inside the barriers, rough tussocks behind them, thinning out with distance."""
    rng=random.Random(5300+first);c=_land.circuit;out=[]
    for i in range(first,min(first+60,c.count)):
        for side in (-1,1):
            barrier=c.barrier[side][i];trap=c.gravel(i,side);kerb=max(abs(c.curvature[(i+j)%c.count]) for j in (-14,0,14))>.0024
            def put(name,offset,scale,free=False):
                p=c.at(i,side*offset);p=(p[0]+rng.uniform(-.5,.5),p[1]+rng.uniform(-.5,.5));h,j,o,shore,beach=_land.sample(*p)
                if offset<c.half+4.4:h=c.pos[i][2]+verge_drop(offset,c.half)
                elif free and not clear(_land,*p,j,o):return
                if h<SEA+1.6 or shore<4 or (beach>.5 and h<SEA+5):return
                out.append((INDEX[name],p[0],p[1],h-.015,0,WIND+rng.gauss(0,32) if name not in GRASS else rng.uniform(0,360),0,scale))
            for offset in (c.half+(1.6 if kerb else .85),c.half+2.0,c.half+2.9,c.half+3.9,c.half+4.9):
                if offset<barrier-.1 and (trap<.25 or offset<c.half+1.7) and rng.random()<.93:put(rng.choice(GRASS),offset+rng.uniform(-.25,.25),rng.uniform(.6,.95))
            offset=barrier+.55
            while offset<barrier+34:
                d=offset-barrier;p=c.at(i,side*offset);lush=.5+.5*noise(p[0]/9,p[1]/9,341)+.3*noise(p[0]/33,p[1]/33,342)
                if rng.random()<(1-.7*smooth(8,34,d))*(.35+.8*lush):
                    pick=rng.random();put('ThriftA' if pick<.05 else 'ThriftB' if pick<.09 else rng.choice(('TussockA','TussockB')) if pick<.32+.35*lush else rng.choice(GRASS),offset,rng.uniform(.7,1.25)*(1+.25*smooth(3,20,d)),True)
                offset+=.95+.045*d
    return out

def scrub(strip):
    """Clumps of low wind-shaped shrubs, stones and coarse grass over the whole headland."""
    rng=random.Random(8100+strip);out=[];step=4.3;x=CENTER[0]-760+strip*step
    for k in range(int(1680/step)):
        px,py=x+rng.uniform(-2.3,2.3),CENTER[1]-700+k*step+rng.uniform(-2.3,2.3);chance=rng.random();pick=rng.random();cover=.5+.62*fbm(px/58,py/58,3,351)+.25*noise(px/13,py/13,352)
        if chance>smooth(.34,.82,cover)*.92+.02:continue
        h,i,o,shore,beach=_land.sample(px,py)
        if shore<9 or h<SEA+3.5 or not clear(_land,px,py,i,o,3.) or abs(o)>330 and chance>.35 or math.dist((px,py),TOWER)<26:continue
        slope=math.hypot(_land.height(px+2,py)-h,_land.height(px,py+2)-h)/2
        if slope>.9:continue
        if pick<.05:s=rng.uniform(.4,1.7)*rng.uniform(.5,1);out.append((INDEX[rng.choice(('Boulder3','Boulder4','Boulder5','Boulder2'))],px,py,h-.25*s,rng.uniform(-12,12),rng.uniform(0,360),rng.uniform(-12,12),s));continue
        if pick<.16 and abs(o)<90:out.append((INDEX['MarramA'],px,py,h-.02,0,WIND+rng.gauss(0,20),0,rng.uniform(.8,1.2)));continue
        out.append((INDEX[rng.choice(SCRUB)],px,py,h-.08,0,WIND+rng.gauss(0,24),0,rng.uniform(.65,1.35)*(.8+.55*cover)))
    return out

def props(c,land,crowd):
    """Race weekend: people, marshals, fences, paddock. c has its outside turned to the landward side."""
    rng=random.Random(404);s=c.outside;out=[];name_=lambda n:PROPS+PROP_INDEX[n]
    def put(name,i,offset,turn=0.,z=None,scale=1.,wobble=0.):
        side=1 if offset>0 else -1;x,y,road=c.at(i,offset);out.append((name_(name),x,y,land.height(x,y) if z is None else road+z,0.,yaw(c,i,side)+turn+rng.uniform(-wobble,wobble),0.,scale))
    for x,y,z,heading in crowd:out.append((name_(rng.choice(SEATED if rng.random()<.88 else STANDING)),x,y,z,0.,heading+rng.uniform(-14,14),0.,rng.uniform(.94,1.06)))
    for first,last,side in ((-150,190,s),(1000,1070,s)):
        for i in range(first,last,4):put('CatchFence',i+2,side*(c.barrier[side][i%c.count]+.38),z=-.1)
    for i in range(300,c.count-150,300):
        side=-1 if (i//300)%2 else 1;at=c.barrier[side][i]+2.3
        if land.coast.nearest(*c.at(i,side*at)[:2])[1]<10:side=-side;at=c.barrier[side][i]+2.3
        put('MarshalPost',i,side*at);put('MarshalA',i-3,side*(at-.7),wobble=30);put('MarshalB',i+3,side*(at-.4),wobble=40)
        for k in (-9,-7,7,9):put('TyreWall',i+k,side*(c.barrier[side][i]+.75))
    for first,last,side,density in ((700,760,-1,.45),(1100,1160,1,.5),(1700,1750,-1,.5),(2560,2610,1,.45)):
        for i in range(first,last,2):
            back=c.barrier[side][i]+4.6
            if land.coast.nearest(*c.at(i,side*(back+6))[:2])[1]<12:continue
            put('CrowdBarrier',i,side*(back-.9))
            for row in range(4):
                if rng.random()<density*(1-.16*row):put(rng.choice(STANDING),i,side*(back+row*1.15+rng.uniform(0,.7)),wobble=28,scale=rng.uniform(.92,1.06))
    for k,i in enumerate(range(-150,-60,11)):put('Transporter',i,s*52,turn=180 if k%3==1 else 0)
    for i in (118,146,172):put('Hospitality',i,s*42)
    for k in range(9):put('Tent',-140+k*9,s*37)
    for i in range(-140,200,46):put('LightMast',i,s*62,scale=.9)
    for i in (*range(-140,-80,9),*range(100,190,9)):put('Flag',i,s*17.6,turn=90)
    put('BigScreen',116,s*20.5);put('CameraTower',330,s*(c.barrier[s][330]+4));put('CameraTower',1080,s*(c.barrier[s][1080]+5))
    for _ in range(170):put(rng.choice(STANDING),rng.randrange(-140,195),s*rng.uniform(36,46),wobble=180,scale=rng.uniform(.93,1.06))
    for _ in range(40):put('TrafficCone',rng.randrange(-140,195),s*rng.uniform(36,60),wobble=180)
    return out

def bake(inland,land,crowd,houses):
    from tracks.cape import STACKS
    c=circuit('cape');plants=cliffs(land)+cuts(land);count=len(plants);plants+=[(INDEX[n],x,y,SEA,0.,float(a),0.,s) for n,x,y,s,a,_ in STACKS]+shore_rocks(land)+walls(land,c)+props(inland,land,crowd)
    with ProcessPoolExecutor(WORKERS,initializer=_start) as pool:grass=[p for part in pool.map(near_grass,range(0,c.count,60)) for p in part];bushes=[p for part in pool.map(scrub,range(int(1500/4.3)),chunksize=4) for p in part]
    bushes=[p for p in bushes if all(math.dist(p[1:3],h)>9 for h in houses)];write('cape',KINDS,plants+grass+bushes);print('Planting:',{'cliffs':count,'fixed':len(plants),'grass':len(grass),'scrub':len(bushes)})
