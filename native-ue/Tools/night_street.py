"""Street-race infrastructure swept along a night circuit: walls, adverts, run-off paint, pavement, lights and crossings."""
import math
from mesh_glb import Mesh
from night_mesh import Parts
from night_scene import FAR_PROPS
from night_signs import ad_cell,screen_cell
from structures import station
from trackside import frame,patch,sweep

COOL=(.86,.94,1.);WARM=(1.,.72,.42)
WALL=1.0;RIG=11.2                       # barrier and light truss heights
SECTIONS=12

def facets(c,mesh,side,points,first=0,last=None,step=2,uv=None):
    """Sweep each edge of a profile on its own, so made corners stay crisp. points(i) lists (offset, z) outwards from the road."""
    count=len(points(0) or points(first))
    for k in range(count-1):
        def edge(i):
            q=points(i)
            if q is None:return None
            pair=[(side*o,z) for o,z in q[k:k+2]];return pair if side>0 else pair[::-1]
        def coords(i,s,j,o,z):
            q=points(i);t=k+(j if side>0 else 1-j);run=sum(math.dist(q[n],q[n+1]) for n in range(t));return uv(i,s,o,z,run) if uv else ((s,run),)
        sweep(c,mesh,edge,step,first,last,coords)

def sections(c,g,name,build):
    """Split a lap-long part so each piece is culled and lit on its own."""
    for k in range(SECTIONS):
        a,b=round(c.count*k/SECTIONS),round(c.count*(k+1)/SECTIONS);p=Parts(g,f'{name}_{k:02d}');build(p,a,b);p.emit()

def apron(c,g,skip=lambda i,side:False):
    """Asphalt between the road edge and the wall, painted where cars can run wide."""
    tar=Mesh('Apron',g.material('Asphalt',(.1,.1,.1),.6));paint=Mesh('Runoff',g.material('Runoff',(.5,.1,.1),.6))
    for side in (-1,1):
        def strip(i):
            b=c.barrier[side][i]+.12;q=[(side*(c.half-.02+(b-c.half)*k/4),-.004) for k in range(5)];return q if side>0 else q[::-1]
        sweep(c,tar,strip,uv=lambda i,s,k,o,z:((o,s),(o-c.line[i],c.brake[i])))
        def bands(i):
            b=c.barrier[side][i]
            if b<c.half+3.4:return None
            q=[(side*(c.half+1.12),.006),(side*(b-.5),.006)];return q if side>0 else q[::-1]
        sweep(c,paint,bands,uv=lambda i,s,k,o,z:((abs(o)-c.half,s),(c.barrier[side][i]-c.half,0.)))
    g.mesh('RoadApron',[tar,paint])

def barrier(c,g,skip=lambda i,side:False,brands=None):
    """Precast concrete wall with lifting pockets and printed boards."""
    order=brands or list(range(16))
    def build(p,a,b):
        for side in (-1,1):
            def shape(i):
                if skip(i%c.count,side):return None
                o=c.barrier[side][i%c.count];return [(o,-.1),(o,.13),(o+.07,.21),(o+.07,WALL-.04),(o+.11,WALL),(o+.4,WALL),(o+.44,WALL-.04),(o+.44,-.1)]
            if shape(a) or any(shape(i) for i in range(a,b,8)):
                base=lambda i:shape(i) or [(0,0)]*8
                for first,last in runs(a,b,lambda i:shape(i) is not None):facets(c,p('BarrierWall'),side,base,first,last)
            i=a
            while i<b-6:
                group=i//44;row=order[(group*5+(side>0)*3)%len(order)]
                if not skip(i%c.count,side) and not skip((i+6)%c.count,side) and group%4!=3:board(c,p,i,side,row)
                i+=6
    sections(c,g,'NightBarrier',build)

def runs(a,b,ok):
    out=[];start=None
    for i in range(a,b+1):
        if ok(i) and start is None:start=i
        if start is not None and (not ok(i) or i==b):
            if i-start>1:out.append((start,i))
            start=None
    return out

def board(c,p,i,side,row,z0=.24,z1=.9,n=4,length=5.4,out=.055,slot='BarrierAd'):
    """Printed board that follows the wall. The reader stands on the road; his right is back down the track on the right side."""
    u0,v0,u1,v1=ad_cell(row)
    for k in range(n):
        q=[]
        for t in (k/n,(k+1)/n):
            s=i+t*length/c.ds;j=math.floor(s);f=s-j;o=lambda m:side*(c.barrier[side][m%c.count]+out);a,b=c.at(j,o(j)),c.at(j+1,o(j+1));q.append([x+(y-x)*f for x,y in zip(a,b)])
        near,far=((q[0][0],q[0][1]),k/n),((q[1][0],q[1][1]),(k+1)/n);base=q[0][2]
        # Seen from the road, travel runs right to left on the right-hand side and left to right on the left-hand side.
        left,right=(far,near) if side>0 else (near,far);tu=lambda t:u0+(u1-u0)*((1-t) if side>0 else t)
        corners=((*right[0],base+z0),(*left[0],base+z0),(*left[0],base+z1),(*right[0],base+z1));p.face(slot,corners,((tu(right[1]),v1),(tu(left[1]),v1),(tu(left[1]),v0),(tu(right[1]),v0)))

def pavement(c,g,wide=11.5,skip=lambda i,side:False):
    """Service strip, kerb stone and paving up to the buildings."""
    def build(p,a,b):
        for side in (-1,1):
            def limit(i,o):
                k=side*c.curvature[i%c.count];return min(o,.86/k) if k>1e-4 else o
            for first,last in runs(a,b,lambda i:not skip(i%c.count,side)):
                w=lambda i:c.barrier[side][i%c.count]
                facets(c,p('Tarmac'),side,lambda i:[(limit(i,w(i)+.4),-.02),(limit(i,w(i)+2.),-.02)],first,last,uv=lambda i,s,o,z,run:(c.at(i,o)[:2],))
                facets(c,p('KerbStone'),side,lambda i:[(limit(i,w(i)+2.),-.05),(limit(i,w(i)+2.02),.11),(limit(i,w(i)+2.05),.13),(limit(i,w(i)+2.3),.13)],first,last)
                facets(c,p('Pavement'),side,lambda i:[(limit(i,w(i)+2.3),.125),(limit(i,w(i)+6.),.125),(limit(i,w(i)+wide),.125)],first,last,uv=lambda i,s,o,z,run:(c.at(i,o)[:2],))
    sections(c,g,'NightPavement',build)

def ground(c,g,reach=3600.,tiles=12):
    m=Mesh('Ground',g.material('CityGround',(.05,.05,.05),.8));cx=sum(p[0] for p in c.pos)/c.count;cy=sum(p[1] for p in c.pos)/c.count;z=c.pos[0][2]-.09;row=tiles+1
    for j in range(row):
        for i in range(row):x,y=cx-reach+2*reach*i/tiles,cy-reach+2*reach*j/tiles;m.v((x,y,z),(x,y))
    for j in range(tiles):
        for i in range(tiles):a=j*row+i;m.quad(a,a+1,a+row+1,a+row)
    g.mesh('NightGround',[m])

def fences(s,skip=lambda i,side:False,step=4):
    c=s.c
    for side in (-1,1):
        i=0.
        while i<c.count-2:
            j=round(i+2);o=c.barrier[side][j%c.count]+.24
            if not skip(j%c.count,side):s.put('CatchFence',j,side*o,cull=(25000.,42000.),shadow=False)
            i+=step/(c.ds*max(.4,1-side*c.curvature[j%c.count]*o))

def light_truss(c,g,s,side,power=1.,colour=COOL,skip=lambda i:False,every=24,pole=32,shadows=True,reach=1.35):
    """Floodlit truss on posts beside the road, as at real street night races."""
    o=lambda i:side*(c.barrier[side][i%c.count]+reach)
    def build(p,a,b):
        chords=((-.3,-.25),(.3,-.25),(0,.27))
        for first,last in runs(a,b,lambda i:not skip(i%c.count)):
            ids=[*range(first,last,4),last]
            for i,j in zip(ids,ids[1:]):
                q=[[c.at(k,o(k)+side*dx,RIG+dz) for dx,dz in chords] for k in (i,j)]
                for a_,b_ in zip(*q):p.tube('TrussSteel',a_,b_,.045,.045,6)
                m=[tuple((x+y)/2 for x,y in zip(a_,b_)) for a_,b_ in zip(*q)]
                for k in range(3):n=(k+1)%3;p.tube('TrussSteel',q[0][k],m[n],.022,.022,4);p.tube('TrussSteel',m[n],q[1][k],.022,.022,4);p.tube('TrussSteel',q[0][k],q[0][n],.022,.022,4)
    sections(c,g,'NightTruss',build)
    for i in range(0,c.count-1,4):
        if not skip(i):s.put('Kit_Flood',i,o(i),RIG-.2,shadow=False)
    for i in range(8,c.count-6,pole):
        if not skip(i):s.put('Kit_Pole',i,o(i)+side*.05,.0,shadow=False)
    for n,i in enumerate(range(6,c.count-6,every)):
        if skip(i):continue
        at=c.at(i,o(i),RIG-1.);target=c.at(i,o(i)-side*7.5,0.);s.lamp(at,target,power,colour,42.,(20.,45.),shadows,.5,.3,330.)   # aimed low: a pool on the road, dark facades above

def fill(s,every=28,power=1.,colour=(.92,.95,1.),high=10.4,skip=lambda i:False):
    """Weak wide light above the road, so that a car keeps its form between the pools. No shadows, short range."""
    for i in range(18,s.c.count-6,every):
        if not skip(i):s.lamp(s.c.at(i,0,high),s.c.at(i,0,0),power,colour,25.,(48.,82.),False,.15,1.2,200.)

def street_lamps(s,every=30,offset=3.4,skip=lambda i,side:False,power=.34,real=2,name='Kit_LampTwin',colour=WARM):
    c=s.c;n=0
    for side in (-1,1):
        for i in range(12+(side>0)*every//2,c.count-4,every):
            if skip(i,side):continue
            o=c.barrier[side][i]+offset;s.put(name,i,side*o,.12,shadow=False);n+=1
            if n%real==0:s.lamp(c.at(i,side*(o-.6),8.),c.at(i,side*(o+.8),0.),power,colour,20.,(34.,60.),False,.6,.12,170.)

def trees(s,every=13,offset=5.2,skip=lambda i,side:False,names=('Kit_Tree0','Kit_Tree1','Kit_Tree2'),planted=True,uplight=None):
    c=s.c;rng=s.rng;n=0
    for side in (-1,1):
        for i in range(5,c.count-4,every):
            if skip(i,side) or rng.random()<.12:continue
            o=c.barrier[side][i]+offset;k=rng.uniform(.86,1.1);s.put(rng.choice(names),i,side*o,.6 if planted else .1,rng.uniform(0,360),k,cull=(60000.,90000.),shadow=True);n+=1
            if planted:s.put('Kit_Planter',i,side*o,.12,cull=FAR_PROPS)
            if uplight and n%3==0:s.lamp(c.at(i,side*(o-.9),.7),c.at(i,side*(o+.1),6.),.045,uplight[(n//3)%len(uplight)],13.,(40.,66.),False,.3,.05,130.)

def spectators(s,zones,skip=lambda i,side:False,rows=4,density=.75,offset=2.5):
    """Standing fans behind crowd barriers. zones: (first, last, side)."""
    c=s.c;rng=s.rng
    for first,last,side in zones:
        for i in range(first,last):
            j=i%c.count
            if skip(j,side):continue
            b=c.barrier[side][j]+offset
            if i%2==0:s.put('CrowdBarrier',j,side*b,.12,cull=FAR_PROPS,shadow=False)
            for row in range(rows):
                if rng.random()<density*(1-.17*row):
                    x,y,h=c.at(j,side*(b+.5+row*.8+rng.uniform(-.2,.3)),.125);s.person(x+rng.uniform(-.3,.3),y+rng.uniform(-.3,.3),h,s.yaw(j,side)+rng.uniform(-38,38))

def strollers(s,count,skip=lambda i,side:False,low=3.,high=8.):
    c=s.c;rng=s.rng
    for _ in range(count):
        i=rng.randrange(c.count);side=rng.choice((-1,1))
        if not skip(i,side):x,y,h=c.at(i,side*(c.barrier[side][i]+rng.uniform(low,high)),.125);s.person(x,y,h,rng.uniform(0,360))

def furniture(s,skip=lambda i,side:False,offset=4.2):
    c=s.c;rng=s.rng;names=('Kit_Bin','Kit_Hydrant','Kit_Cabinet','Kit_Bench','Kit_Bollard','Kit_Bollard','Kit_Shelter')
    for side in (-1,1):
        for i in range(9,c.count-6,11):
            if skip(i,side) or rng.random()<.25:continue
            n=rng.choice(names);s.put(n,i,side*(c.barrier[side][i]+(6.4 if n=='Kit_Shelter' else offset)),.125,180 if n=='Kit_Bench' and rng.random()<.5 else 0,cull=FAR_PROPS)

# Crossings ----------------------------------------------------------------------------------------------------

def crossroad(c,g,s,index,at,length=150.,half=8.):
    """Side street that meets the circuit: lane paint, stop lines, zebra, signals and its own lamps."""
    i=station(c,at);p=Parts(g,f'Crossroad_{index}');f,r=frame(c,i);z=s.floor;paint=Mesh('RoadPaint',g.material('RoadPaint',(.8,.8,.78),.6));p.m['RoadPaint']=paint
    for k in range(-8,9):patch(c,paint,i*c.ds-1.7,i*c.ds+1.7,k*.82-.24,k*.82+.24,.006)
    patch(c,paint,i*c.ds-4.2,i*c.ds-3.8,-c.half+.4,c.half-.4,.006)
    for side in (-1,1):
        b=c.barrier[side][i]+2.;q=lambda along,out,h:(c.pos[i][0]+f[0]*along+r[0]*side*out,c.pos[i][1]+f[1]*along+r[1]*side*out,z+h)
        def slab(slot,a0,a1,o0,o1,h):
            v=[q(a0,o0,h),q(a1,o0,h),q(a1,o1,h),q(a0,o1,h)];v=v if side>0 else v[::-1];p.face(slot,v,[w[:2] for w in v])
        slab('Tarmac',-half,half,b,b+length,.135)
        for n in range(int(length/9)):slab('RoadPaint',-.07,.07,b+4+n*9,b+8+n*9,.145)
        for e in (-half+.3,half-.42):slab('RoadPaint',e,e+.12,b,b+length,.145)
        slab('RoadPaint',.6,half-.8,b+2.6,b+3.,.145)
        s.reserve_strip(q(0,b,0)[:2],q(0,b+length,0)[:2],half+2.5);head=math.degrees(math.atan2(r[1]*side,r[0]*side))
        for n in range(5):
            for e in (-1,1):x,y,h=q(e*(half+1.),b+16+n*28,.12);s.add('Kit_Lamp',x,y,h,head+(-90 if e*side>0 else 90),shadow=False)
        x,y,_=q(0,b+22,0);s.lamp(q(0,b+20,9),q(0,b+20,0),.4,WARM,34.,(52.,80.),False,.8,.2,220.)
        s.put('Kit_Signal',i+5,side*(c.barrier[side][i]+1.1),.0,cull=FAR_PROPS)
        s.plants[-1]=(*s.plants[-1][:5],s.along(i)+180,*s.plants[-1][6:])
        if side<0:s.plants.pop()          # one mast arm reaches over from the right
    p.emit()

def viaduct(c,g,s,index,at,length=190.,colour=.52,train=True):
    """Elevated metro line across the circuit on portal piers, with a lit train."""
    i=station(c,at);f,r=frame(c,i);p=Parts(g,f'Viaduct_{index}',2);o=c.pos[i];p.move=lambda q:(o[0]+r[0]*q[0]-f[0]*q[1],o[1]+r[1]*q[0]-f[1]*q[1],o[2]+q[2]);L=length
    # Local x runs along the rail line, y points back at the approaching cars.
    section=((-4.6,11.9),(-4.6,10.9),(-3.2,10.5),(-1.9,9.3),(1.9,9.3),(3.2,10.5),(4.6,10.9),(4.6,11.9),(4.35,11.9),(4.35,11.1),(-4.35,11.1),(-4.35,11.9),(-4.6,11.9))
    pieces=16
    for k in range(pieces):
        a,b=-L+2*L*k/pieces,-L+2*L*(k+1)/pieces-.03
        for (y0,z0),(y1,z1) in zip(section,section[1:]):p.face('Slab',((a,y0,z0),(b,y0,z0),(b,y1,z1),(a,y1,z1)))
    for y in (-4.64,4.6):p.box('NeonStrip',(-L,y,11.55),(L,y+.04,11.67),'',(colour,1.6))
    for y in (-2.9,-1.45,1.45,2.9):p.box('Rail',(-L,y-.04,11.1),(L,y+.04,11.26),'xXz')
    for y in (-4.45,4.4):
        for z in (12.3,12.75):p.box('PoleSteel',(-L,y,z),(L,y+.05,z+.05),'xX')
    for k in range(int(2*L/6)):
        for y in (-4.45,4.4):p.box('PoleSteel',(-L+k*6,y,11.9),(-L+k*6+.06,y+.05,12.8),'zZ')
    left,right=c.barrier[-1][i]+1.75,c.barrier[1][i]+1.75;spots=[-left,right]+[right+27*k for k in range(1,int((L-right)/27)+1)]+[-left-27*k for k in range(1,int((L-left)/27)+1)]
    for x in spots:
        w=p.move((x,0,0));_,off,_=c.nearest(w[0],w[1],6)
        if x not in (-left,right) and abs(off)<13:continue
        p.box('Slab',(x-1.15,-1.5,-.1),(x+1.15,1.5,.35));p.lathe('Slab',[(.95,.35),(.95,7.6),(1.5,9.35)],20,(x,0));p.lathe('Hazard',[(.965,.4),(.965,1.5)],20,(x,0))
    for side in (-1,1):s.reserve_strip(p.move((side*12,0,0))[:2],p.move((side*L,0,0))[:2],6.)
    head=math.degrees(math.atan2(r[1],r[0]))
    if train:
        for k in range(4):q=p.move((-26+k*18.6,-2.2,11.25));s.add('Kit_Train',*q,head)
    for x in (-5,5):q=p.move((x,0,9.1));s.lamp(q,(q[0],q[1],q[2]-9),.3,COOL,20.,(55.,80.),False,.5,.2,150.);p.box('LampCool',(x-.5,-.3,9.22),(x+.5,.3,9.3))
    # Direction boards for the traffic below.
    for x in (-4.1,1.):p.box('RoadSign',(x,4.85,9.55),(x+3.1,4.95,10.85));p.box('Frame',(x+.4,4.6,9.7),(x+.5,4.86,10.7));p.box('Frame',(x+2.6,4.6,9.7),(x+2.7,4.86,10.7))
    p.emit()

def train(g):
    """One metro car along +X with lit saloon windows."""
    from night_mesh import Wall
    p=Parts(g,'Kit_Train',2);l,w=9.1,1.4;p.soft_box('TrainSkin',(-l,-w,.35),(l,w,1.35),.08);p.soft_box('TrainSkin',(-l,-w,2.45),(l,w,3.45),.25);p.box('Frame',(-l+.3,-w+.15,0),(l-.3,w-.15,.4))
    for n in (-1,1):
        q=Wall(p,(0,n),w);q.glass(-l+.2,l-.2,1.35,2.45,-.05,(18.,2.6),(-l,.45),3.,.93);q.block('NeonStrip',-l,l,1.12,1.2,0,.015,False,False,(.08 if n>0 else .08,.9))
        for k in range(10):u=-l+k*2*l/9;q.block('TrainSkin',max(-l,u-.22),min(l,u+.22),1.3,2.5,-.06,0,caps=False)
    return p

def footbridge(c,g,s,name,i,cells=(1,11),ads=(4,14),start=False,colour=.07):
    """Steel bridge across the road that carries adverts, a video wall each way and, on the grid, the start lights."""
    p=Parts(g,name,2);f,r=frame(c,i);o=c.pos[i%c.count];p.move=lambda q:(o[0]+f[0]*q[0]+r[0]*q[1],o[1]+f[1]*q[0]+r[1]*q[1],o[2]+q[2]);wl,wr=c.barrier[-1][i]+1.2,c.barrier[1][i]+1.2
    for y in (-wl,wr):
        e=-1 if y<0 else 1
        for x in (-1.5,1.5):
            for d in (0,2.4):p.soft_box('TrussSteel',(x-.14,y+e*d-.14,0),(x+.14,y+e*d+.14,9.9),.03)
        for z in range(0,9,3):
            for x in (-1.5,1.5):p.tube('TrussSteel',(x,y,z),(x,y+e*2.4,z+3),.05,.05,6);p.box('TrussSteel',(x-.05,min(y,y+e*2.4),z+2.95),(x+.05,max(y,y+e*2.4),z+3.05))
            for k in range(12):p.box('Duct',(-1.4+2.8*(k/12 if z%2==0 else 1-(k+1)/12),min(y+e*.3,y+e*2.1),z+3*(k+.5)/12),(-1.4+2.8*((k+1)/12 if z%2==0 else 1-k/12),max(y+e*.3,y+e*2.1),z+3*(k+.5)/12+.05))
    a,b=-wl-2.4,wr+2.4;p.box('Slab',(-1.6,a,6.55),(1.6,b,6.8));p.box('RoofPanel',(-1.9,a-.2,9.75),(1.9,b+.2,9.92));p.box('LampCool',(-.1,a+1,9.68),(.1,b-1,9.75))
    for x in (-1.6,1.5):
        for z in (6.8,9.6):p.box('TrussSteel',(x,a,z),(x+.1,b,z+.14))
        n=round((b-a)/2.2)
        for k in range(n):y=a+(b-a)*k/n;p.tube('TrussSteel',(x+.05,y,6.9),(x+.05,y+(b-a)/n,9.6) ,.04,.04,6);p.box('TrussSteel',(x,y-.04,6.8),(x+.1,y+.04,9.7))
    def panel(x,face,y0,y1,z0,z1,slot,cell):
        u0,v0,u1,v1=cell;q=[(x,y0,z0),(x,y1,z0),(x,y1,z1),(x,y0,z1)];t=[(u0,v1),(u1,v1),(u1,v0),(u0,v0)]
        # The driver looks along +x: his right is +y. The other face is mirrored.
        if face>0:q=[(x,y1,z0),(x,y0,z0),(x,y0,z1),(x,y1,z1)]
        p.face(slot,[q[1],q[0],q[3],q[2]],[t[1],t[0],t[3],t[2]],(1.,0.))
    w=17.6;m=(wr-wl)/2
    for face,x,ad in ((-1,-1.82,ads[0]),(1,1.82,ads[1])):
        p.box('Frame',(min(x,x-face*.16),m-w/2-.1,6.35),(max(x,x-face*.16)-(.01 if face>0 else 0)+(0 if face>0 else 0),m+w/2+.1,8.65),'');panel(x+face*.012,face,m-w/2,m+w/2,6.4,8.6,'Screen',ad_screen(ad))
        for y in (m-w/2-.25,m+w/2+.05):p.box('NeonStrip',(min(x,x-face*.1),y,6.3),(max(x,x-face*.1),y+.2,9.7),'',(colour,1.6))
    if start:
        for k in range(5):
            y=-1.8+k*.9;p.soft_box('Frame',(-2.2,y-.3,5.05),(-1.85,y+.3,6.3),.03)
            for z in (5.4,5.95):p.tube('SignalRed',(-2.21,y,z),(-2.24,y,z),.17,.17,18)
    for y in (-4.,4.):p.box('LampCool',(-.4,y-.6,6.5),(.4,y+.6,6.55))
    s.lamp(c.at(i,0,6.4),c.at(i,0,0),.35,COOL,18.,(58.,82.),False,.4,.3,140.);p.emit()

def ad_screen(n):
    """An 8:1 barrier advert lives in the other sheet, so screens use fascias; n picks one."""
    from night_signs import fascia_cell
    return fascia_cell(n)
