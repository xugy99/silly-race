"""Red Mesa Rally planting: buttes, canyon walls, fallen blocks, sage, juniper, dry grass and stones thrown from the road."""
import math,random
from concurrent.futures import ProcessPoolExecutor

import wild_land
from circuit_profile import smooth
from landscape import fbm,noise
from tracks import WORKERS
from wild_plants import Table,begin,finish,free

KIT='/Game/Generated/Tracks/mesa/'
SIZE={'ButteA':(201,156),'ButteB':(159,133),'ButteC':(175,134),'ButteD':(126,87),'ButteE':(225,119),'ButteF':(125,121),'WallA':(83,42),'WallB':(64,33),'LedgeA':(44,20),'LedgeB':(31,17)}
# Landmarks beside the lap: kind, x, y, heading, largest scale.
BUTTES=(('ButteF',77,-92,20,1.),('ButteC',133,92,140,1.),('ButteD',294,-70,70,1.1),('ButteA',440,62,30,1.),('ButteD',452,205,10,1.1),('ButteE',244,150,95,.9),('ButteB',628,600,60,1.),('ButteF',480,655,15,1.),('ButteC',565,735,200,1.),
    ('ButteD',392,850,40,1.1),('ButteA',95,430,75,1.),('ButteB',-165,585,20,1.),('ButteE',-270,322,170,.9),('ButteF',-52,75,50,1.),('ButteC',360,560,250,1.),('ButteB',-420,40,0,1.2),('ButteA',250,900,20,1.3),('ButteD',-60,860,65,1.2),
    ('ButteE',640,320,30,1.2),('ButteF',-330,700,0,1.3),('ButteD',-40,300,120,1.),('ButteF',200,620,80,1.))
# Canyon stretches: first and last station, side, extra gap to the road edge.
WALLS=((1040,1330,-1,0.),(1090,1300,1,2.),(1560,1690,1,1.),(2060,2330,-1,0.),(2110,2290,1,3.),(2480,2640,-1,1.),(3230,3440,-1,0.),(3290,3420,1,2.),(420,570,-1,2.),(480,600,1,1.),(700,820,-1,4.))
LEDGES=((240,400,1),(640,700,1),(880,1010,-1),(900,1000,1),(1360,1500,-1),(1760,1980,1),(1800,1900,-1),(2360,2460,1),(2680,2900,-1),(2700,2860,1),(3010,3200,1),(3060,3180,-1))

def fits(c,x,y,name,yaw,scale,gap):
    """True when the whole footprint stays behind the barrier line."""
    a,b=(v*.5*scale for v in SIZE[name]);t=math.radians(yaw)
    for k in range(24):
        s=math.tau*k/24;u,v=a*abs(math.cos(s))**.6*math.copysign(1,math.cos(s)),b*abs(math.sin(s))**.6*math.copysign(1,math.sin(s));i,o,_=c.nearest(x+u*math.cos(t)-v*math.sin(t),y+u*math.sin(t)+v*math.cos(t))
        if abs(o)<c.barrier[1 if o>=0 else -1][i]+gap:return False
    # The road must not run through the middle either.
    for u in (-.6,-.3,0,.3,.6):
        i,o,_=c.nearest(x+u*a*math.cos(t),y+u*a*math.sin(t))
        if abs(o)<b*.8:return False
    return True

def rocks(land):
    """[(name,x,y,z,pitch,yaw,roll,scale)] for large rock, plus circles that plants keep clear of."""
    c=land.c;rng=random.Random(907);out=[];clear=[]
    def put(name,x,y,yaw,scale,sink):
        a,b=(v*.38*scale for v in SIZE[name]);t=math.radians(yaw);h=min(land.height(x+u*a*math.cos(t)-v*b*math.sin(t),y+u*a*math.sin(t)+v*b*math.cos(t)) for u,v in ((0,0),(1,0),(-1,0),(0,1),(0,-1)))
        out.append((name,x,y,h-sink*scale,0.,yaw,0.,scale))
        for u in (-.9,-.6,-.3,0,.3,.6,.9):clear.append((x+u*a*1.1*math.cos(t),y+u*a*1.1*math.sin(t),b*1.05))
    for name,x,y,yaw,scale in BUTTES:
        while scale>.34 and not fits(c,x,y,name,yaw,scale,2.):scale*=.94
        if scale>.34:put(name,x,y,yaw,scale,1.0)
        else:print('No room for',name,x,y)
    def along(first,last,side,names,gap,limits):
        i=first
        while i<last:
            name=rng.choice(names);scale=rng.uniform(*limits);long=SIZE[name][0]*scale;k=int(i+long*.42)%c.count;done=False
            for extra in (0,3,7,12):
                o=side*(c.barrier[side][k]+gap+extra+SIZE[name][1]*.5*scale);x,y,_=c.at(k,o);r=c.right[k];yaw=math.degrees(math.atan2(-r[0],r[1]))+rng.uniform(-5,5)+(180 if rng.random()<.5 else 0)
                if fits(c,x,y,name,yaw,scale,.6) and all(math.dist((x,y),q[1:3])>(SIZE[name][0]*scale+SIZE[q[0]][0]*q[7])*.33 for q in out):put(name,x,y,yaw,scale,1.0);done=True;break
            i+=long*(.74 if done else .3)
    for first,last,side,gap in WALLS:along(first,last,side,('WallA','WallB'),gap,(.62,1.05))
    for first,last,side in LEDGES:along(first,last,side,('LedgeA','LedgeB'),rng.uniform(1.,7.),(.6,1.1))
    # Distant buttes stand where the real ones stand in the surveyed valley.
    cx,cy=land.CENTER;peaks=sorted(((land.survey(cx+u*120,cy+v*120),cx+u*120,cy+v*120) for u in range(-78,79) for v in range(-78,79) if 950<math.hypot(u,v)*120<9300),reverse=True);far=[]
    for rise,x,y in peaks:
        if rise<95 or len(far)>=60:break
        if any(math.dist((x,y),q[1:3])<330*q[7]/2.4 for q in far):continue
        name=rng.choice(('ButteA','ButteB','ButteC','ButteD','ButteE','ButteF'));s=min(4.2,(rise+25)/82)*rng.uniform(.9,1.1);far.append((name,x,y,land.height(x,y)-9*s,0.,rng.uniform(0,360),0.,s))
    print('Distant buttes:',len(far));out+=far
    return out,clear

def stones(first):
    """Loose stones on the crown and edges, a few larger ones on the berm, and roadside brush."""
    land=wild_land._land;c=land.c;rng=random.Random(4100+first);out=[];small=('Boulder5','Boulder6','Block0','Block2','Block3');any_=lambda:rng.uniform(0,360)
    for i in range(first,min(first+60,c.count)):
        for side in (-1,1):
            b=c.barrier[side][i];bend=smooth(.004,.014,-side*c.curvature[i])
            for _ in range(5+int(4*bend)):
                q=c.half+rng.gauss(-.25,.55);s=.022+.055*rng.random()**3;x,y,z=c.at(i,side*q);x+=rng.uniform(-.5,.5);y+=rng.uniform(-.5,.5);k,o,road=c.nearest(x,y);out.append((rng.choice(small),x,y,land.at(x,y,k,o,road)-.35*s,rng.uniform(-20,20),any_(),rng.uniform(-20,20),s))
            for _ in range(2):
                if rng.random()<.8:
                    q=b+rng.uniform(-.5,2.6);s=.05+.22*rng.random()**2.6;x,y,_=c.at(i,side*q);k,o,road=c.nearest(x,y);out.append((rng.choice(small),x,y,land.at(x,y,k,o,road)-.30*s,rng.uniform(-20,20),any_(),rng.uniform(-20,20),s))
            def plant(name,offset,scale):
                x,y,_=c.at(i,side*offset);x+=rng.uniform(-.5,.5);y+=rng.uniform(-.5,.5);k,o,road=c.nearest(x,y)
                if abs(o)>c.half+.7 and free(x,y):out.append((name,x,y,land.at(x,y,k,o,road)-.04*scale,0,any_(),0,scale))
            lush=.5+.9*noise(i/24.,side*5.,81)
            for _ in range(3):
                if rng.random()<.16+.42*lush:plant(rng.choice(('BunchA','BunchB','SparseA')),b+rng.uniform(-1.,7.)*rng.uniform(.4,1.6),rng.uniform(.55,1.15))
            if rng.random()<.10+.22*lush:plant(rng.choice(('SageA','SageB','SageC','BroomA')),b+rng.uniform(.6,8.),rng.uniform(.6,1.15))
            if rng.random()<.018:plant(rng.choice(('DeadBrushA','DeadBrushB')),b+rng.uniform(1.,9.),rng.uniform(.7,1.1))
            if rng.random()<.05:s=.25+.7*rng.random()**2;x,y,_=c.at(i,side*(b+rng.uniform(2.,12.)));out.append((rng.choice(('Block0','Block1','Block2','Block3','Block4')),x,y,land.height(x,y)-.3*s,rng.uniform(-14,14),any_(),rng.uniform(-14,14),s))
        if rng.random()<.9:x,y,z=c.at(i,c.line[i]+rng.uniform(-.3,.3));out.append((rng.choice(small),x,y,z-.006,0,any_(),0,rng.uniform(.015,.035)))
    return out

def desert(strip):
    """Sage flats, bunch grass on the sand and scattered junipers."""
    land=wild_land._land;c=land.c;rng=random.Random(6600+strip);out=[];step=3.1;n=int(2*land.NEAR/step);cx,cy=land.CENTER
    for k in range(n):
        x=cx-land.NEAR+(k+rng.uniform(-.45,.45))*step;y=cy-land.NEAR+(strip+rng.uniform(-.45,.45))*step;chance,pick=rng.random(),rng.random();size=rng.random();yaw=rng.uniform(0,360)
        if math.dist((x,y),(cx,cy))>land.NEAR-4:continue
        cover=.54+.55*fbm(x/47,y/47,3,83)+.2*noise(x/9,y/9,84)
        if chance>cover:continue
        i,o,road=c.nearest(x,y);b=c.barrier[1 if o>=0 else -1][i];d=abs(o)
        if d<b+4 or not free(x,y,.4) or d>260 and chance>cover*.40:continue
        h=land.at(x,y,i,o,road);sage=fbm(x/90,y/90,2,85)
        if pick<.022 and d>b+7:name,s='JuniperA' if size<.5 else 'JuniperB',.7+.6*size
        elif pick<.045:name,s=rng.choice(('DeadBrushA','DeadBrushB')),.7+.4*size
        elif pick<.075:name,s=rng.choice(('Block0','Block1','Block2','Block3','Block4')),.2+1.0*size**3;h-=.3*s
        elif pick<.50+.5*sage:name,s=rng.choice(('SageA','SageB','SageC')),.65+.6*size
        elif pick<.58+.5*sage:name,s='BroomA',.7+.5*size
        else:name,s=rng.choice(('BunchA','BunchB','SparseA')),.6+.7*size
        out.append((name,x,y,h-.05*s,0,yaw,0,s))
    return out

def bake(make,land,stage):
    big,clear=rocks(land);t=Table();t.add(KIT,'ButteA','ButteB','ButteC','ButteD','ButteE','ButteF','WallA','WallB','LedgeA','LedgeB');t.add(KIT,*(f'Block{k}' for k in range(5)),'Boulder5','Boulder6',fade=14000.,cull=22000.)
    t.add(KIT,'BunchA','BunchB','SparseA',fade=9000.,cull=13000.,shadow=False);t.add(KIT,'SageA','SageB','SageC','BroomA','DeadBrushA','DeadBrushB',fade=30000.,cull=42000.);t.add(KIT,'JuniperA','JuniperB','DeadTrunk',fade=90000.,cull=120000.)
    circles=stage.clear;rng=random.Random(33);logs=[]
    for _ in range(26):
        i=rng.randrange(land.c.count);side=rng.choice((-1,1));x,y,_=land.c.at(i,side*(land.c.barrier[side][i]+rng.uniform(4,20)));logs.append(('DeadTrunk',x,y,land.height(x,y)-.05,0,rng.uniform(0,360),0,rng.uniform(.8,1.3)))
    solid=[(x,y,r) for x,y,r in clear]
    named=lambda parts:[[(KIT+p[0],*p[1:]) for p in part if not blocked(solid,p)] for part in parts]
    with ProcessPoolExecutor(WORKERS,initializer=begin,initargs=(make,circles)) as pool:
        near=list(pool.map(stones,range(0,land.c.count,60)));wild=list(pool.map(desert,range(int(2*land.NEAR/3.1)),chunksize=6))
    finish('mesa',t,[[[(KIT+p[0],*p[1:]) for p in big]],named(near),named(wild),named([logs])],stage)

def blocked(circles,p):return any((p[1]-x)**2+(p[2]-y)**2<r*r for x,y,r in circles)
