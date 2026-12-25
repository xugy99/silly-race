"""Deterministic planting of scanned firs, pines, rocks and grass on the exact Lakeside landscape."""
import math,random
from concurrent.futures import ProcessPoolExecutor
from circuit_profile import smooth
from landscape import CENTER,NEAR_RADIUS,WATER,Landscape,fbm,noise
from planting import Kind,write
from prepare_foliage import GRASS,ROCKS
from tracks import WORKERS,circuit
from trackside import verge_drop
from tracks.lake_dress import BANKS,KINDS as PROPS,STANDS,Dresser

# Open-grown firs keep their skirts, so they stand at the edges; tall bare stems fill the inside of the wood.
TREES=('FirFullA','FirFullB','FirTallB','FirTallC','PineTallB');SHRUBS=('WeedsA','WeedsB','WeedsC','FernB','FernC')
KINDS=[Kind(f'/Game/Generated/Tracks/lake/{n}') for n in TREES]+[Kind(f'/Game/Generated/Foliage/{n}',40000,55000,True,True) for n in ROCKS]+[Kind(f'/Game/Generated/Foliage/{n}',9000,14000,False) for n in GRASS]+[Kind(f'/Game/Generated/Tracks/lake/{n}',14000,22000,False) for n in SHRUBS]
FIR,ROCK,LAWN,MEADOW,SHRUB=0,5,11,13,15
TREELINE=400.
_land=None

def _start():
    global _land;_land=Landscape(circuit('lake'))

def slope(x,y,h,step=2.):return math.hypot(_land.height(x+step,y)-h,_land.height(x,y+step)-h)/step

def reserved(i,out):
    """Clear ground for the paddock, grandstands and viewing banks."""
    c=_land.circuit;return out>0 and (_land.paddock(i,out)>.02 or any(first-6<i<first+length+6 and out<offset+rows+5 for first,length,offset,rows,_ in STANDS) or any(a<i<b and out<c.barrier[c.outside][i]+13 for a,b in BANKS))

def forest_cover(x,y):return .38+1.5*fbm(x/135,y/135,3,91)

def near_trees(strip):
    rng=random.Random(7000+strip);out_=[];spacing=6.4;x=CENTER[0]-NEAR_RADIUS+strip*spacing
    for k in range(int(2*NEAR_RADIUS/spacing)):
        px=x+rng.uniform(-2.7,2.7);py=CENTER[1]-NEAR_RADIUS+k*spacing+rng.uniform(-2.7,2.7);chance=rng.random();pick=rng.random();yaw=rng.uniform(0,360);size=rng.random()
        if math.dist((px,py),CENTER)>NEAR_RADIUS:continue
        h,i,out=_land.sample(px,py);c=_land.circuit;d=abs(out);side=c.outside if out>0 else -c.outside;clear=c.barrier[side][i]+5
        if h<WATER+.9 or d<clear or reserved(i,out):continue
        cover=forest_cover(px,py)+(.18 if out>60 else 0)-(.42 if out<0 and d<45 else 0)+(.42 if out<0 and d>75 else 0);thin=1-.45*smooth(250,700,out)
        if chance>cover*thin or slope(px,py,h)>.85:continue
        inside=smooth(.45,.9,cover);kind=(2+int(size*2) if pick>.12 else 4) if chance<inside*.34 else (0 if pick<.46 else 1 if pick<.92 else 4);out_.append((FIR+kind,px,py,h-.15,0,yaw,0,.62+.62*rng.random()+.22*inside))
    return out_

def skyline_trees(job):
    rng=random.Random(9100+job);out_=[]
    for _ in range(7000):
        r=math.sqrt(rng.uniform(NEAR_RADIUS**2,3000**2));a=rng.uniform(0,math.tau);x=CENTER[0]+r*math.cos(a);y=CENTER[1]+r*math.sin(a);chance=rng.random();h=_land.height(x,y)
        if h>TREELINE*(1+.2*noise(x/120,y/120)) or chance>forest_cover(x,y)+.45 or slope(x,y,h,6.)>1.0:continue
        out_.append((FIR+rng.randrange(4),x,y,h-.5,0,rng.uniform(0,360),0,rng.uniform(.85,1.5)))
    return out_

def ground_cover(first):
    """Dense lawn beside the asphalt, meadow behind the barriers, scattered stones by the shore."""
    rng=random.Random(3300+first);c=_land.circuit;out_=[]
    for i in range(first,min(first+60,c.count)):
        if c.bridge[i]>.02:continue
        for side in (-1,1):
            barrier=c.barrier[side][i];gravel=c.gravel(i,side)
            def plant(variant,offset,scale):
                o=side*offset;p=c.at(i,o);p=(p[0]+rng.uniform(-.5,.5),p[1]+rng.uniform(-.5,.5))
                h=c.pos[i][2]+verge_drop(offset,c.half) if offset<11.2 else _land.height(*p)
                if h<WATER+.35:return
                out_.append((variant,p[0],p[1],h-.015,0,rng.uniform(0,360),0,scale))
            kerb=max(abs(c.curvature[(i+j)%c.count]) for j in (-14,0,14))>.0024
            for offset in (8.55 if kerb else 7.75,8.65,9.4,10.1):
                if gravel<.25 or offset<8.6:plant(LAWN+rng.randrange(2),offset+rng.uniform(-.2,.2),rng.uniform(.75,1.05))
            offset=barrier+.8
            while offset<barrier+27:
                if rng.random()<1-.75*smooth(5,27,offset-barrier):plant((MEADOW if rng.random()<.72 else LAWN)+rng.randrange(2),offset,rng.uniform(.8,1.35)*(1+.35*smooth(3,20,offset-barrier)))
                offset+=.95+.05*(offset-barrier)
            for _ in range(2):
                offset=barrier+rng.uniform(3.4,24);x,y,_=c.at(i,side*offset);tall=noise(x/14,y/14,97)
                if tall>.12 and not reserved(i,offset*side*c.outside):plant(SHRUB+rng.randrange(5),offset,rng.uniform(.6,1.1)*(1+tall*.5))
            if rng.random()<.16:
                offset=barrier+rng.uniform(3,34);x,y,_=c.at(i,side*offset);h=_land.height(x,y)
                if h>WATER-.8 and not reserved(i,offset*side*c.outside):
                    scale=rng.uniform(.25,1.0)**1.5*(1.5 if h<.6 else 1.);out_.append((ROCK+rng.randrange(6),x,y,h-.05*scale,rng.uniform(-9,9),rng.uniform(0,360),rng.uniform(-9,9),scale))
    return out_

def bake(crowd=())->None:
    c=circuit('lake')
    with ProcessPoolExecutor(WORKERS,initializer=_start) as pool:
        groups=(pool.map(near_trees,range(int(2*NEAR_RADIUS/6.4)+1)),pool.map(skyline_trees,range(12)),pool.map(ground_cover,range(0,c.count,60)))
        plants=[[t for part in group for t in part] for group in groups]
    props=Dresser(c,Landscape(c)).all(crowd);plants.append([(len(KINDS)+k,*rest) for k,*rest in props])
    write('lake',KINDS+PROPS,[t for group in plants for t in group]);print('Planting:',dict(zip(('trees','skyline','ground','props'),map(len,plants))))
