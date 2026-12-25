"""Planting for the gravel and snow stages. Dense and detailed near the road, cheaper meshes behind."""
import math,random
from circuit_profile import smooth
from landscape import fbm,noise
from planting import Kind,write
import wild_land

SHARED='/Game/Generated/Foliage/'
_clear=()
class Table:
    """Kinds by name; keeps the order used in the file."""
    def __init__(self):self.kinds=[];self.index={}
    def add(self,path,*names,**options):
        for n in names:
            if path+n not in self.index:self.index[path+n]=len(self.kinds);self.kinds.append(Kind(path+n,**options))
    def id(self,name):return self.index[name]

def begin(make,clear):
    global _clear;wild_land.start(make);cells={}
    for x,y,r in clear:cells.setdefault((int(x//8),int(y//8)),[]).append((x,y,r))
    _clear=cells
def free(x,y,extra=0.):
    """No furniture here. A negative radius keeps only trees away: those ask for some extra room."""
    a,b=int(x//8),int(y//8)
    return not any((x-p)**2+(y-q)**2<(abs(r)+extra)**2 and (r>0 or extra>0) for i in (-1,0,1) for j in (-1,0,1) for p,q,r in _clear.get((a+i,b+j),()))

def finish(key,table,groups,stage):
    plants=[(table.id(n),x,y,z,p,yaw,r,s) for group in groups for part in group for n,x,y,z,p,yaw,r,s in part]
    for path,x,y,z,yaw,s in stage.props:
        if path not in table.index:folder,name=path.rsplit('/',1);table.add(folder+'/',name,fade=30000.,cull=42000.)
        plants.append((table.id(path),x,y,z,0.,yaw,0.,s))
    write(key,table.kinds,plants);count={}
    for p in plants:count[p[0]]=count.get(p[0],0)+1
    print('Planting:',len(plants),{table.kinds[k].asset.rsplit('/',1)[1]:v for k,v in sorted(count.items())})

# ---------------------------------------------------------------- forest
F='/Game/Generated/Tracks/forest/'
def forest_trees(job):
    """Jittered grid of tall trees. Pines on dry rises, firs in damp hollows."""
    strip,strips,step=job;land=wild_land._land;c=land.c;cx,cy=land.CENTER;n=int(2*land.NEAR/step);rng=random.Random(5000+strip);out=[]
    for row in range(strip,n,strips):
        for k in range(n):
            x=cx-land.NEAR+(k+rng.uniform(-.42,.42))*step;y=cy-land.NEAR+(row+rng.uniform(-.42,.42))*step;pick=rng.random();chance=rng.random();size=rng.random();yaw=rng.uniform(0,360);lean=rng.uniform(-1.6,1.6),rng.uniform(-1.6,1.6)
            if math.dist((x,y),land.CENTER)>land.NEAR-6:continue
            i,offset,road=c.nearest(x,y);d=abs(offset);side=1 if offset>=0 else -1;b=c.barrier[side][i];gap=b+2.4+3.4*(noise(i/19.,side*3.,44)+.5)
            if d<gap or not free(x,y,.5):continue
            thin=smooth(70,190,d);cover=.90+1.7*fbm(x/46,y/46,2,61)-.15*thin
            if chance>cover:continue
            h=land.at(x,y,i,offset,road)-.16;dry=fbm(x/85,y/85,2,71)>.02;scale=1.12+.5*size
            if d<b+6 and pick<.34:out.append((SHARED+('FirA','FirB','FirC')[int(pick*8.8)%3],x,y,h,0,yaw,0,.35+.75*size));continue
            if d<b+13 and pick>.55:out.append((F+('FirFullA' if pick>.76 else 'FirFullB'),x,y,h,lean[0],yaw,lean[1],.7+.75*size));continue
            if d>75:name='FirTallC' if pick<.62 else 'FirTallB' if not dry else 'PineTallB'
            elif dry:name=('PineTallA','PineTallC','PineTallB','FirTallA')[0 if pick<.32 else 1 if pick<.62 else 2 if pick<.82 else 3]
            else:name=('FirTallA','FirTallB','FirTallC')[0 if pick<.55 else 1 if pick<.88 else 2]
            out.append((F+name,x,y,h,lean[0],yaw,lean[1],scale))
    return out
def far_trees(job):
    land=wild_land._land;rng=random.Random(9100+job);out=[]
    for _ in range(1800):
        r=math.sqrt(rng.uniform(land.NEAR**2,1700.**2));a=rng.uniform(0,math.tau);x=land.CENTER[0]+r*math.cos(a);y=land.CENTER[1]+r*math.sin(a);out.append((F+'DistantFir',x,y,land.height(x,y)-.4,0,rng.uniform(0,360),0,rng.uniform(1.2,1.9)))
    return out
def forest_floor(first):
    """Verge grass, weeds and ferns on the banks, dead wood and stones under the trees."""
    land=wild_land._land;c=land.c;rng=random.Random(3300+first);out=[]
    for i in range(first,min(first+60,c.count)):
        for side in (-1,1):
            b=c.barrier[side][i];lush=.5+.8*noise(i/26.,side*5.,51)
            def plant(name,offset,scale,spread=.5,sink=.03,tilt=0.):
                x,y,_=c.at(i,side*offset);x+=rng.uniform(-spread,spread);y+=rng.uniform(-spread,spread);k,o,road=c.nearest(x,y)
                if abs(o)<c.half+.25 or not free(x,y):return
                out.append((name,x,y,land.at(x,y,k,o,road)-sink*scale,rng.uniform(-tilt,tilt),rng.uniform(0,360),rng.uniform(-tilt,tilt),scale))
            o=c.half+.45
            while o<b+7:
                near=smooth(c.half,c.half+1.4,o)
                if rng.random()<.92:plant(SHARED+rng.choice(('LawnA','LawnB') if rng.random()>near*.75 else ('MeadowA','MeadowB')),o,rng.uniform(.6,.95)+.5*near*lush,.35)
                o+=.62+.05*max(0,o-b)
            for _ in range(3):
                if rng.random()<.30+.45*lush:plant(F+rng.choice(('WeedsA','WeedsB','WeedsC')),b+rng.uniform(-.7,3.6),rng.uniform(.6,1.15),.4)
            for _ in range(3):
                if rng.random()<.62-.25*lush:plant(F+rng.choice(('FernA','FernB','FernB','FernC')),b+rng.uniform(.3,1.)+rng.random()**1.5*17,rng.uniform(.75,1.35),.5)
            if rng.random()<.22:plant(F+'Sticks',b+rng.uniform(1.5,12),rng.uniform(.7,1.3),.5,0.)
            if rng.random()<.045:plant(F+rng.choice(('StumpA','StumpB')),b+rng.uniform(1.6,13),rng.uniform(.7,1.25),.5,.02)
            if rng.random()<.02:plant(F+rng.choice(('DeadwoodA','DeadwoodB')),b+rng.uniform(2.,14),rng.uniform(1.,1.7),.5,.0)
            if rng.random()<.018:plant(F+rng.choice(('FallenA','FallenB')),b+rng.uniform(5.5,20),rng.uniform(.8,1.25),.5,.05)
            if rng.random()<.11:plant(SHARED+f'Rock{rng.randrange(6)}',b+rng.uniform(.4,14),.3+1.1*rng.random()**2,.4,.12,9)
            if rng.random()<.012:plant(F+'Boulder',b+rng.uniform(2.,12),rng.uniform(.5,1.1),.4,.2,20)
            # Loose stones thrown to the edges, and a thin line between the wheel tracks.
            for _ in range(2):
                q=c.half+rng.uniform(-.75,.55);x,y,z=c.at(i,side*q);out.append((F+('GravelA' if rng.random()<.6 else 'GravelB'),x,y,z-.012,0,rng.uniform(0,360),0,rng.uniform(.7,1.2)))
        if rng.random()<.55:x,y,z=c.at(i,c.line[i]+rng.uniform(-.25,.25));out.append((F+'GravelA',x,y,z-.004,0,rng.uniform(0,360),0,rng.uniform(.4,.75)))
        if rng.random()<.10:x,y,z=c.at(i,rng.choice((-1,1))*(c.half+rng.uniform(-.1,.8)));out.append((F+'CobbleA',x,y,z-.02,0,rng.uniform(0,360),0,rng.uniform(.5,1.)))
    return out
def forest(land,pool,stage):
    from concurrent.futures import ProcessPoolExecutor
    from tracks import WORKERS
    from tracks.forest import make
    t=Table();t.add(F,'DistantFir','FirFullA','FirFullB','FirTallA','FirTallB','FirTallC','PineTallA','PineTallB','PineTallC');t.add(SHARED,'FirA','FirB','FirC')
    t.add(F,'FernA','FernB','FernC','WeedsA','WeedsB','WeedsC',fade=7000.,cull=9500.,shadow=False);t.add(SHARED,'LawnA','LawnB','MeadowA','MeadowB',fade=6000.,cull=8500.,shadow=False)
    t.add(F,'GravelA','GravelB','CobbleA',fade=3500.,cull=5000.,shadow=False);t.add(F,'Sticks',fade=6000.,cull=9000.,shadow=False);t.add(F,'StumpA','StumpB','DeadwoodA','DeadwoodB','FallenA','FallenB','Boulder',fade=16000.,cull=22000.);t.add(SHARED,*(f'Rock{k}' for k in range(6)),fade=12000.,cull=18000.)
    with ProcessPoolExecutor(WORKERS,initializer=begin,initargs=(make,stage.clear)) as p:
        finish('forest',t,[p.map(forest_trees,[(k,24,4.7) for k in range(24)]),p.map(far_trees,range(6)),p.map(forest_floor,range(0,land.c.count,60))],stage)

# ---------------------------------------------------------------- blossom
B='/Game/Generated/Tracks/blossom/'
def cherries(job):
    """Two loose rows along the road, then groves on the slopes."""
    first,last=job;land=wild_land._land;c=land.c;rng=random.Random(700+first);out=[]
    def tree(i,o,scale):
        x,y,_=c.at(i,o);k,q,road=c.nearest(x,y);side=1 if q>=0 else -1
        if abs(q)<c.barrier[side][k]+1.5 or not free(x,y,1.2):return
        out.append((B+rng.choice(('CherryA','CherryB','CherryC','CherryD')),x,y,land.at(x,y,k,q,road)-.12,0,rng.uniform(0,360),0,scale))
    for i in range(first,last):
        for side in (-1,1):
            b=c.barrier[side][i];bunch=.5+.7*noise(i/55.,side*6.,31)
            if (i+side*3)%9==0 and rng.random()<.12+.95*(bunch-.25):tree(i,side*(b+rng.uniform(2.4,4.4)),rng.uniform(1.,1.42))
            if (i+side*2)%13==0 and rng.random()<.10+.55*bunch:tree(i,side*(b+rng.uniform(10,17)),rng.uniform(.95,1.4))
    return out
def groves(job):
    strip,strips,step=job;land=wild_land._land;c=land.c;cx,cy=land.CENTER;n=int(2*land.NEAR/step);rng=random.Random(8000+strip);out=[]
    for row in range(strip,n,strips):
        for k in range(n):
            x=cx-land.NEAR+(k+rng.uniform(-.42,.42))*step;y=cy-land.NEAR+(row+rng.uniform(-.42,.42))*step;pick=rng.random();chance=rng.random();size=rng.random();yaw=rng.uniform(0,360)
            if math.dist((x,y),land.CENTER)>land.NEAR-6:continue
            i,offset,road=c.nearest(x,y);d=abs(offset);side=1 if offset>=0 else -1
            if d<c.barrier[side][i]+19 or not free(x,y,1.5):continue
            fields=land.fields(x,y,d);pink=fbm(x/70,y/70,2,61)+.55*(1-smooth(40,170,d));h=land.at(x,y,i,offset,road)
            if fields>.5:
                if chance<.05:out.append((B+'CherryB',x,y,h-.15,0,yaw,0,.7+.35*size))
                continue
            if pink>.18:
                if chance<.42:out.append((B+('CherryC','CherryD','CherryA','CherryB')[int(pick*3.99)],x,y,h-.15,0,yaw,0,.8+.4*size))
            elif chance<.86:out.append((B+('FirFullA' if pick<.4 else 'FirFullB'),x,y,h-.2,0,yaw,0,.75+.5*size))
    return out
def rape_fields(job):
    """Yellow flowers in rows on some of the terraces."""
    strip,strips,step=job;land=wild_land._land;c=land.c;cx,cy=land.CENTER;n=int(2*land.NEAR/step);rng=random.Random(8800+strip);out=[]
    for row in range(strip,n,strips):
        for k in range(n):
            x=cx-land.NEAR+(k+rng.uniform(-.3,.3))*step;y=cy-land.NEAR+row*step+rng.uniform(-.12,.12)
            if fbm(x/52,y/52,2,57)<.22:continue
            i,offset,road=c.nearest(x,y);d=abs(offset)
            if not 19<d<80 or not free(x,y):continue
            q,t=land.step(x,y,d)
            if t>.8 and .02<q%1<.70:out.append((B+'Flowers',x,y,land.at(x,y,i,offset,road)-.03,0,rng.uniform(0,360),0,rng.uniform(1.7,2.5)))
    return out
def far_hills(job):
    """Cedars and a few cherries on the first hills behind the course."""
    land=wild_land._land;rng=random.Random(9400+job);out=[]
    for _ in range(5200):
        r=math.sqrt(rng.uniform((land.NEAR-10)**2,1650.**2));a=rng.uniform(0,math.tau);x=land.CENTER[0]+r*math.cos(a);y=land.CENTER[1]+r*math.sin(a);pink=fbm(x/150,y/150,3,61)+.05>rng.uniform(.10,.42);out.append((B+(rng.choice(('GroveA','GroveB','GroveC')) if pink else 'DistantFir'),x,y,land.height(x,y)-.4,0,rng.uniform(0,360),0,rng.uniform(.8,1.7) if not pink else rng.uniform(.75,1.25)))
    return out
def blossom_floor(first):
    land=wild_land._land;c=land.c;rng=random.Random(3600+first);out=[]
    for i in range(first,min(first+60,c.count)):
        for side in (-1,1):
            b=c.barrier[side][i];lush=.5+.8*noise(i/26.,side*5.,51);meadow=.5+.9*noise(i/34.,side*7.,53)
            def plant(name,offset,scale,spread=.5,sink=.03,tilt=0.):
                x,y,_=c.at(i,side*offset);x+=rng.uniform(-spread,spread);y+=rng.uniform(-spread,spread);k,o,road=c.nearest(x,y)
                if abs(o)<c.half+.25 or not free(x,y):return
                out.append((name,x,y,land.at(x,y,k,o,road)-sink*scale,rng.uniform(-tilt,tilt),rng.uniform(0,360),rng.uniform(-tilt,tilt),scale))
            o=c.half+.45
            while o<b+8:
                near=smooth(c.half,c.half+1.4,o)
                if rng.random()<.93:plant(SHARED+rng.choice(('LawnA','LawnB') if rng.random()>near*.6 else ('MeadowA','MeadowB')),o,rng.uniform(.55,.9)+.35*near*lush,.35)
                o+=.62+.05*max(0,o-b)
            for _ in range(2):
                if rng.random()<.15+.6*meadow:plant(B+'Flowers',c.half+rng.uniform(.7,9.),rng.uniform(.7,1.2),.4)
            if rng.random()<.20+.35*lush:plant(B+rng.choice(('WeedsA','WeedsB','WeedsC')),b+rng.uniform(-.4,5),rng.uniform(.5,.95),.4)
            if rng.random()<.12:plant(B+rng.choice(('FernA','FernB')),b+rng.uniform(1.,9),rng.uniform(.6,1.),.4)
            for _ in range(2):
                if rng.random()<.75:plant(B+('PetalsA' if rng.random()<.5 else 'PetalsB'),c.half+rng.uniform(-.6,8.),rng.uniform(.8,1.3),.5,-.012)
            if rng.random()<.07:plant(SHARED+f'Rock{rng.randrange(6)}',b+rng.uniform(.4,10),.3+.8*rng.random()**2,.4,.12,9)
            for _ in range(2):
                q=c.half+rng.uniform(-.75,.55);x,y,z=c.at(i,side*q);out.append((B+('GravelA' if rng.random()<.6 else 'GravelB'),x,y,z-.012,0,rng.uniform(0,360),0,rng.uniform(.7,1.2)))
        if rng.random()<.5:x,y,z=c.at(i,c.line[i]+rng.uniform(-.25,.25));out.append((B+'GravelA',x,y,z-.004,0,rng.uniform(0,360),0,rng.uniform(.4,.75)))
        if rng.random()<.4:x,y,z=c.at(i,rng.uniform(-c.half,c.half));out.append((B+'PetalsB',x,y,z+.012,0,rng.uniform(0,360),0,rng.uniform(.7,1.2)))
    return out
def blossom(land,stage):
    from concurrent.futures import ProcessPoolExecutor
    from tracks import WORKERS
    from tracks.blossom import make
    t=Table();t.add(B,'DistantFir','GroveA','GroveB','GroveC','CherryA','CherryB','CherryC','CherryD','FirFullA','FirFullB')
    t.add(B,'FernA','FernB','WeedsA','WeedsB','WeedsC',fade=7000.,cull=9500.,shadow=False);t.add(B,'Flowers',fade=9000.,cull=12000.,shadow=False);t.add(SHARED,'LawnA','LawnB','MeadowA','MeadowB',fade=6000.,cull=8500.,shadow=False)
    t.add(B,'PetalsA','PetalsB','GravelA','GravelB',fade=3500.,cull=5000.,shadow=False);t.add(SHARED,*(f'Rock{k}' for k in range(6)),fade=12000.,cull=18000.)
    for n in ('Torii','ToriiSmall','FarmhouseA','FarmhouseB','Barn'):t.add(B,n,distance_field=True)
    n=land.c.count
    with ProcessPoolExecutor(WORKERS,initializer=begin,initargs=(make,stage.clear)) as p:
        finish('blossom',t,[p.map(cherries,[(k,min(k+60,n)) for k in range(0,n,60)]),p.map(groves,[(k,24,8.) for k in range(24)]),p.map(rape_fields,[(k,24,1.25) for k in range(24)]),p.map(far_hills,range(6)),p.map(blossom_floor,range(0,n,60))],stage)

# ---------------------------------------------------------------- alpine
A='/Game/Generated/Tracks/alpine/'
def alpine_trees(job):
    """Snowy firs: dense on the lower slopes, open groups higher up, with rocks where the slope is steep."""
    strip,strips,step=job;land=wild_land._land;c=land.c;cx,cy=land.CENTER;n=int(2*land.NEAR/step);rng=random.Random(6100+strip);out=[]
    for row in range(strip,n,strips):
        for k in range(n):
            x=cx-land.NEAR+(k+rng.uniform(-.42,.42))*step;y=cy-land.NEAR+(row+rng.uniform(-.42,.42))*step;pick=rng.random();chance=rng.random();size=rng.random();yaw=rng.uniform(0,360)
            if math.dist((x,y),land.CENTER)>land.NEAR-6:continue
            i,offset,road=c.nearest(x,y);d=abs(offset);side=1 if offset>=0 else -1
            if d<c.barrier[side][i]+3.2 or c.bridge[i]>.02 and d<16 or land.cover(i)>0 and d<14 or not free(x,y,1.):continue
            high=smooth(95,150,road);thin=smooth(60,260,d);cover=.80+1.5*fbm(x/95,y/95,3,61)-.45*high-.18*thin
            if chance>cover:continue
            h=land.at(x,y,i,offset,road)
            if chance<.012:out.append((A+'Boulder',x,y,h-.5,rng.uniform(-15,15),yaw,0,.9+1.6*size));continue
            if d<70:name=('SnowFirTallA','SnowFirFullA','SnowFirFullB')[0 if pick<.5 else 1 if pick<.82 else 2]
            else:name='SnowFirFullB' if pick<.7 else 'SnowFirFullA'
            out.append((A+name,x,y,h-.25,rng.uniform(-1.5,1.5),yaw,rng.uniform(-1.5,1.5),(.5 if pick>.88 else .9)+.7*size))
    return out
def far_firs(job):
    land=wild_land._land;rng=random.Random(9700+job);out=[]
    for _ in range(15000):
        r=math.sqrt(rng.uniform(land.NEAR**2,2100.**2));a=rng.uniform(0,math.tau);x=land.CENTER[0]+r*math.cos(a);y=land.CENTER[1]+r*math.sin(a)
        grove=fbm(x/170,y/170,3,61)
        if grove<rng.uniform(-.06,.10):continue
        h=land.height(x,y)
        if h<300+520*grove and land.slope(x,y,h,6.)<1.2:out.append((A+'DistantFir',x,y,h-.6,0,rng.uniform(0,360),0,rng.uniform(1.,1.9)))
    return out
def alpine_floor(first):
    """Broken snow at the foot of the walls, half-buried rocks and crags on the uphill side."""
    land=wild_land._land;c=land.c;rng=random.Random(3900+first);out=[]
    for i in range(first,min(first+60,c.count)):
        if c.bridge[i]>.02:continue
        for side in (-1,1):
            b=c.barrier[side][i]
            def plant(name,offset,scale,sink=.03,tilt=0.,yaw=None):
                x,y,_=c.at(i,side*offset);k,o,road=c.nearest(x,y)
                if free(x,y):out.append((name,x,y,land.at(x,y,k,o,road)-sink*scale,rng.uniform(-tilt,tilt),rng.uniform(0,360) if yaw is None else yaw,rng.uniform(-tilt,tilt),scale))
            if land.cover(i)<.01:
                if rng.random()<.30:plant(A+rng.choice(('SnowLumpA','SnowLumpB')),b-.38+rng.uniform(-.22,.22),rng.uniform(.3,.7))
                if rng.random()<.14:plant(A+rng.choice(('SnowLumpA','SnowLumpB')),b+rng.uniform(.5,2.),rng.uniform(.5,.9),.07)
                if rng.random()<.02:plant(A+'Boulder',b+rng.uniform(3.,14),rng.uniform(.6,1.4),.35,16)
                if rng.random()<.014:
                    q=b+rng.uniform(9.,17);x,y,_=c.at(i,side*q)
                    if land.height(x,y)>c.pos[i][2]+.45:plant(A+'Crag',q+2,rng.uniform(.45,1.),2.8,7)
    return out
def alpine(land,stage):
    from concurrent.futures import ProcessPoolExecutor
    from tracks import WORKERS
    from tracks.alpine import make
    t=Table();t.add(A,'DistantFir','SnowFirTallA','SnowFirFullA','SnowFirFullB');t.add(A,'SnowLumpA','SnowLumpB',fade=7000.,cull=9500.);t.add(A,'Crag');t.add(A,'Boulder',fade=30000.,cull=42000.)
    for n in ('ChaletA','ChaletB','ChaletC','Church','HayBarn'):t.add(A,n,distance_field=True)
    n=land.c.count
    with ProcessPoolExecutor(WORKERS,initializer=begin,initargs=(make,stage.clear)) as p:
        finish('alpine',t,[p.map(alpine_trees,[(k,24,7.4) for k in range(24)]),p.map(far_firs,range(6)),p.map(alpine_floor,range(0,n,60))],stage)
