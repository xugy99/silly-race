"""Gates, lanterns, farms and villages placed along Blossom Pass and Alpine Pass."""
import math
from wild_stage import Stage
from trackside import frame

GATES=(24,61,107,175,229,303,350,432,534,620,666)          # route samples, as in the web game

def at_sample(c,k):return min(range(c.count),key=lambda i:abs(c.sample[i]-k))
def heading(c,i,turn=0.):f=frame(c,i%c.count)[0];return math.degrees(math.atan2(f[1],f[0]))+turn

def house(s,name,path,i,offset,size,turn=0.,sink=.35,limit=2.0):
    """Stand a building beside the road, front towards it, where the ground is level enough. Returns True when placed."""
    c=s.c;i%=c.count;side=1 if offset>0 else -1;x,y,_=c.at(i,offset);f=frame(c,i)[0];yaw=math.degrees(math.atan2(f[1],f[0]))+(180 if side>0 else 0)+turn
    # Local +Y is the front. With yaw on the driving direction it points to the right, so a house on the left looks at the road.
    a=math.radians(yaw);u=(math.cos(a),math.sin(a));v=(-u[1],u[0]);hx,hy=size[0]/2,size[1]/2;spots=[(x+u[0]*p*hx+v[0]*q*hy,y+u[1]*p*hx+v[1]*q*hy) for p in (-1,0,1) for q in (-1,0,1)]
    near=min(abs(c.nearest(p,q)[1])-c.barrier[1 if c.nearest(p,q)[1]>=0 else -1][c.nearest(p,q)[0]] for p,q in spots)
    if near<1.6:return False
    levels=[s.land.height(p,q) for p,q in spots]
    if max(levels)-min(levels)>limit:return False
    s.props.append((path+name,x,y,sum(sorted(levels)[-4:])/4-sink+.25,yaw,1.));r=max(hx,hy)
    for p in (-.6,0,.6):s.clear.append((x+u[0]*p*hx,y+u[1]*p*hx,hy+2.2))
    s.clear.append((x,y,r*.9));return True

def village(s,path,kinds,i,side,count,first,gap,rows=2,limit=2.0):
    """A loose group of buildings along the road and behind it."""
    placed=0;c=s.c
    for row in range(rows):
        for k in range(count):
            name,size=kinds[s.rng.randrange(len(kinds))];j=i+round((k-(count-1)/2)*gap+s.rng.uniform(-2.,2.)+row*gap*.45);o=c.barrier[side][j%c.count]+first+size[1]/2+row*(size[1]+9)+s.rng.uniform(0,2.5)
            placed+=house(s,name,path,j,side*o,size,s.rng.uniform(-9,9),limit=limit)
    return placed

def blossom(s):
    path='/Game/Generated/Tracks/blossom/';c=s.c;rng=s.rng;homes=0;kinds=(('FarmhouseA',(15.,12.5)),('FarmhouseB',(13.,11.5)),('FarmhouseA',(15.,12.5)),('Barn',(9.5,9.)))
    gates=[at_sample(c,k) for k in GATES]
    for k,i in enumerate(gates):
        wide=max(c.barrier[1][i],c.barrier[-1][i]);scale=max(1.,(wide+.55)/8.95);x,y,z=c.at(i,0.);s.props.append((path+'Torii',x,y,z-.02,heading(c,i,-90),scale))
        for side in (-1,1):
            x,y,_=c.at(i,side*9.2*scale);s.clear+=[(x,y,1.6),(x,y,-4.6)]
            for d in (-5,5):
                j=(i+d)%c.count;o=side*(c.barrier[side][j]+.8);s.put('StoneLantern',j,o,path=path,sink=.05);x,y,_=c.at(j,o);s.clear.append((x,y,.9))
        if k%3==1:s.put('ToriiSmall',i+16,(c.barrier[1][(i+16)%c.count]+5.2),90,path=path,sink=.1)
    # Paper lanterns every 25 m, white and red in turn.
    step=round(25/c.ds)
    for k,i in enumerate(range(12,c.count-6,step)):
        side=1 if k%2 else -1;o=side*(c.barrier[side][i]+.55)
        if any(abs(i-g)<7 for g in gates):continue
        s.put('LanternPost' if k%4<2 else 'LanternWhite',i,o,-90,path=path,sink=.05);x,y,_=c.at(i,o);s.clear.append((x,y,.6))
    for k in (12,84,140,205,262,330,392,470,560,642,700):
        i=at_sample(c,k)
        for side in ((1,-1) if k%2 else (-1,1)):homes+=village(s,path,kinds,i,side,2,6.5,20,2,2.4)
    print('Farm buildings:',homes)
    runs=[(c.count-62,c.count+66,1),(c.count-62,c.count+66,-1)]
    for apex,side,k,first,last in s.corners(.011):
        if last-first>14:s.bales(apex-6,apex+7,side,path)
        runs.append((apex+10,apex+36,side))
    for j in s.jumps:
        runs+=[(j-16,j+50,1),(j-16,j+50,-1)];s.crowd(j+2,j+42,1,.5);s.crowd(j+10,j+38,-1,.36,2)
    # Rail fences on the calm parts.
    busy=[r for r in runs];gap=round(4/c.ds)
    for side in (-1,1):
        for i in range(70,c.count-70,gap):
            if math.sin(i*.013+side*1.7)<.15 or any(a-6<i<b+6 and w==side for a,b,w in busy) or any(abs(i-g)<8 for g in gates):continue
            x,y,_=c.at(i,side*(c.barrier[side][i]+.28));f=frame(c,i)[0];a,b=(c.at((i+d)%c.count,side*(c.barrier[side][(i+d)%c.count]+.28)) for d in (-2,2));za,zb=s.land.height(*a[:2]),s.land.height(*b[:2])
            if abs(za-zb)<.35:s.props.append((path+'Fence',x,y,(za+zb)/2-.03,math.degrees(math.atan2(b[1]-a[1],b[0]-a[0])),1.))
    s.crowd(c.count-40,c.count+46,1,.42);s.crowd(c.count-26,c.count+36,-1,.3,2);s.tapes(runs);s.arch(cell=0);s.signs();s.marshals();s.finish()

def alpine(s):
    path='/Game/Generated/Tracks/alpine/';c=s.c;rng=s.rng;kinds=(('ChaletA',(14.,12.5)),('ChaletB',(12.5,11.8)),('ChaletC',(15.6,13.)),('ChaletA',(14.,12.5)),('HayBarn',(8.,7.2)))
    calm=lambda i:c.bridge[i%c.count]<.02 and s.land.cover(i%c.count)<.01
    i=at_sample(c,24)
    church=any(house(s,'Church',path,i+d,side*(c.barrier[side][(i+d)%c.count]+o),(21.,9.5),180 if side<0 else 0,limit=3.6) for side in (1,-1) for o in (16,21,27,34) for d in (0,10,-10,20,-20,35,-35))
    homes=0
    for k,n in ((1880,3),(1900,3),(8,3),(40,3),(1722,3),(1752,2),(1784,3),(707,2),(1195,2),(300,1),(560,1),(1330,1)):
        j=at_sample(c,k)
        for side in (1,-1):homes+=village(s,path,kinds,j,side,n,4.6,21,2 if n>1 else 1,3.4)
    print('Church:',church,'Chalets:',homes)
    runs=[(c.count-62,c.count+66,1),(c.count-62,c.count+66,-1)]
    for apex,side,k,first,last in s.corners(.011):runs.append((apex-14,apex+30,side))
    for j in s.jumps:runs+=[(j-16,j+50,1),(j-16,j+50,-1)];s.crowd(j+2,j+40,1,.42,3,2.2);s.crowd(j+10,j+36,-1,.3,2,2.2)
    s.crowd(c.count-40,c.count+46,1,.42,3,2.2);s.crowd(c.count-26,c.count+36,-1,.3,2,2.2)
    for k,i in enumerate(range(6,c.count,round(22/c.ds))):
        for side in (-1,1):
            if calm(i):s.put('SnowPole',i,side*(c.barrier[side][i]+.55),path=path,sink=.15)
    for i in range(0,c.count,4):
        side=1 if math.sin(i*.011)>0 else -1
        if calm(i) and any(abs(c.sample[i]-k)<22 for k in (1885,1722,1784,707,1195,30)):s.put('Fence',i,side*(c.barrier[side][i]+2.6),90,path=path,sink=.12)
    s.tapes([r for r in runs if calm(r[0]) and calm(r[1])]);s.arch(cell=0);s.signs();s.marshals();s.finish()
