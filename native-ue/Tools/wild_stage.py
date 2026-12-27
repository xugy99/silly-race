"""Rally furniture beside a stage: start arch, tapes, boards, bales, crowd and marshals."""
import math,random
from circuit_profile import smooth
from mesh_glb import Mesh,unit,vecadd
from tracks import route
from trackside import frame,oriented
from wild_signs import banner,draw,square

PROPS='/Game/Generated/Props/'
STANDING=tuple(f'Stand{p}{v}' for p in 'ABCD' for v in (1,2))
START=14.5
TAPE=.35                         # tape stakes stand this far behind the barrier line

class Stage:
    """Collects placed meshes and planted props. `props` holds (name, x, y, z, yaw, scale)."""
    def __init__(self,land,g,key):
        self.land=land;self.c=land.c;self.g=g;self.key=key;self.rng=random.Random(sum(map(ord,key)));self.props=[];self.clear=[];draw(key)
        data=route(key);self.jumps=[min(range(self.c.count),key=lambda i:abs(self.c.sample[i]-j[0])) for j in data['jumps']]
        m=lambda name,slot,color,rough=.6,metal=0.:Mesh(name,g.material(slot,color,rough,metal))
        self.board=m('Boards','StageSigns',(1,1,1));self.back=m('Backs','SignBack',(.09,.1,.11));self.stake=m('Stakes','StakeWood',(.4,.28,.16),.8);self.tape=m('Tape','StageTape',(.8,.1,.05),.4);self.cloth=m('Arch','ArchCloth',(.7,.1,.05),.5);self.steel=m('Steel','GalvanisedPost',(.4,.42,.44),.5,.8);self.paint=m('Paint','RoadPaint',(.8,.8,.78))
    def ground(self,i,offset):x,y,_=self.c.at(i,offset);return x,y,self.land.height(x,y)
    def corners(self,limit=.0085):
        """(apex station, side outside, curvature) of each real bend."""
        c=self.c;out=[];i=0
        while i<c.count:
            if abs(c.curvature[i])>limit:
                j=i
                while j<c.count and abs(c.curvature[j%c.count])>limit*.7 and c.curvature[j%c.count]*c.curvature[i]>0:j+=1
                apex=max(range(i,j),key=lambda k:abs(c.curvature[k%c.count]));out.append((apex,-1 if c.curvature[apex%c.count]>0 else 1,c.curvature[apex%c.count],i,j));i=j+20
            else:i+=1
        return out
    # ---- boards
    def panel(self,i,offset,width,height,cell,lift,turn=0.,posts=2):
        """Board on wooden posts facing the driver; `turn` swings it towards the road."""
        c=self.c;f,r=frame(c,i);a=turn;along=(r[0]*math.cos(a)-f[0]*math.sin(a),r[1]*math.cos(a)-f[1]*math.sin(a),0.);out=(-along[1],along[0]);x,y,z=self.ground(i,offset);z+=lift
        if out[0]*f[0]+out[1]*f[1]>0:out=(-out[0],-out[1])
        u0,v0,u1,v1=cell;p=lambda s,h,o=0.:(x+along[0]*s*width+out[0]*o,y+along[1]*s*width+out[1]*o,z+h*height)
        b=self.board;b.quad(b.v(p(-.5,0,.02),(u0,v1)),b.v(p(.5,0,.02),(u1,v1)),b.v(p(.5,1,.02),(u1,v0)),b.v(p(-.5,1,.02),(u0,v0)))
        oriented(self.back,p(0,.5,0),out,along,(.025,width+.02,height+.02))
        for k in range(posts):
            s=0 if posts==1 else (k/(posts-1)-.5)*.72;q=p(s,0,-.05);oriented(self.stake,(q[0],q[1],z+(height-lift-.5)/2),out,along,(.06,.07,height+lift+.55))
    def signs(self):
        c=self.c
        for j in self.jumps:
            for side in (-1,1):
                b=c.barrier[side][(j-62)%c.count];self.panel((j-62)%c.count,side*(b+.75),1.15,1.15,square('jump'),1.05,side*.12)
            self.panel((j-150)%c.count,(c.barrier[1][(j-150)%c.count]+.8),1.05,1.05,square('caution'),1.0,.12)
        for apex,side,k,first,last in self.corners(.012):
            name='right' if k>0 else 'left'
            for d in (-9,-2,5,12):
                i=(apex+d)%c.count
                if c.bridge[i]<.02:self.panel(i,side*(c.barrier[side][i]+.7),1.3,1.3,square(name),.75,-side*.55)
        self.panel(c.count-160,c.barrier[1][c.count-160]+.8,1.1,1.1,square('finish'),1.1,.1);self.panel(60,c.barrier[1][60]+.8,1.1,1.1,square('number'),1.1,.1)
        order=self.rng
        for i in range(110,c.count-60,190):
            i+=order.randrange(60);side=order.choice((-1,1))
            if c.bridge[i%c.count]>.02 or abs(c.curvature[i%c.count])>.006:continue
            self.advert(i,side,1+order.randrange(3))
    def advert(self,i,side,k,length=5.2):
        """Cloth banner along the road side, held by stakes."""
        c=self.c;f,r=frame(c,i);o=side*(c.barrier[side][i%c.count]+.5);u0,v0,u1,v1=banner(k);s=side;n=8;row=[]
        for j in range(n+1):
            t=j/n-.5;q=c.at(i,o);x,y=q[0]+f[0]*t*length*-s,q[1]+f[1]*t*length*-s;z=self.land.height(x,y)+.28+.02*math.sin(j*2.3);bulge=.03*math.sin(j*1.7);e=(x+r[0]*bulge,y+r[1]*bulge)
            row.append((self.board.v((*e,z),(u0+(u1-u0)*j/n,v1)),self.board.v((x,y,z+.68),(u0+(u1-u0)*j/n,v0))))
            if j in (0,4,8):self.stake.tube((x+r[0]*.05*s,y+r[1]*.05*s,z-.7),(x+r[0]*.05*s,y+r[1]*.05*s,z+.85),.028,.024,6)
        for a,b in zip(row,row[1:]):self.board.quad(a[0],b[0],b[1],a[1])
        for t in (-2,-1,0,1,2):x,y,_=c.at(i+t,o);self.clear.append((x,y,.55))
    # ---- tape
    def tapes(self,runs):
        """Two sagging bands between stakes. runs: (first, last, side)."""
        c=self.c;gap=4
        for first,last,side in runs:
            previous=None
            for i in range(first,last+1,gap):
                k=i%c.count;o=side*(c.barrier[side][k]+TAPE+self.rng.uniform(0,.12));x,y,z=self.ground(k,o)
                if c.bridge[k]>.02:previous=None;continue
                self.stake.tube((x,y,z-.3),(x+self.rng.uniform(-.04,.04),y+self.rng.uniform(-.04,.04),z+1.12),.022,.019,6);here=(x,y,z)
                if previous:
                    for h in (.62,1.02):self.band((previous[0],previous[1],previous[2]+h),(x,y,z+h))
                previous=here
    def band(self,a,b,width=.075,parts=6):
        m=self.tape;row=[];length=math.dist(a,b);twist=self.rng.uniform(-1.2,1.2);sag=self.rng.uniform(.05,.12)
        for j in range(parts+1):
            t=j/parts;p=[q+(w-q)*t for q,w in zip(a,b)];p[2]-=sag*4*t*(1-t);lean=math.sin(t*math.pi)*twist;s=(math.sin(lean)*.7,math.cos(lean));d=(b[0]-a[0])/length,(b[1]-a[1])/length
            row.append((m.v((p[0]-d[1]*s[0]*width/2,p[1]+d[0]*s[0]*width/2,p[2]-s[1]*width/2),(t*length,0)),m.v((p[0]+d[1]*s[0]*width/2,p[1]-d[0]*s[0]*width/2,p[2]+s[1]*width/2),(t*length,1))))
        for p,q in zip(row,row[1:]):m.quad(p[0],q[0],q[1],p[1])
    # ---- start
    def arch(self,radius=.52,rise=5.6,cell=0):
        """Inflated start arch with a printed cloth, tie ropes and ballast."""
        c=self.c;i=round(START/c.ds);f,r=frame(c,i);wide=c.barrier[1][i]+.9;base=c.pos[i];path=[];n=40
        for k in range(n+1):
            t=k/n*math.pi;path.append((-math.copysign(abs(math.cos(t))**.42,math.cos(t))*wide,math.sin(t)**.42*rise if 0<k<n else -.4))
        rings=[];sides=20
        for k,(o,z) in enumerate(path):
            p,q=path[max(0,k-1)],path[min(n,k+1)];d=unit((q[0]-p[0],q[1]-p[1],0));fat=radius*(1+.035*math.cos(k*math.pi/2.5));ring=[]
            for s in range(sides+1):
                a=math.tau*s/sides;x,y=math.cos(a)*fat,math.sin(a)*fat;oo=o-d[1]*x;zz=z+d[0]*x;ring.append(self.cloth.v((base[0]+r[0]*oo+f[0]*y,base[1]+r[1]*oo+f[1]*y,base[2]+zz),(k/n*18,s/sides)))
            rings.append(ring)
        for a,b in zip(rings,rings[1:]):
            for s in range(sides):self.cloth.quad(a[s],b[s],b[s+1],a[s+1])
        u0,v0,u1,v1=banner(cell);span=wide-1.6;m=self.board
        for face in (-1,1):# one sheet for each side, so the words read right from both
            row=[]
            for k in range(17):
                t=k/16;o=-span+2*span*t;z=rise-1.55+.03*math.sin(k*1.3);u=u0+(u1-u0)*(t if face<0 else 1-t)
                p=lambda zz:(base[0]+r[0]*o+f[0]*face*(radius+.05),base[1]+r[1]*o+f[1]*face*(radius+.05),base[2]+zz);row.append((m.v(p(z),(u,v1)),m.v(p(z+span/4.2),(u,v0))))
            for a,b in zip(row,row[1:]):m.quad(*((a[0],b[0],b[1],a[1]) if face<0 else (b[0],a[0],a[1],b[1])))
        for side in (-1,1):
            for way in (-1,1):
                a=c.at(i,side*(wide+.2),4.2);x,y,z=self.ground((i+way*4)%c.count,side*(wide+2.2));self.stake.tube(a,(x,y,z),.012,.012,5)
        for row_ in range(2):
            for k in range(round(c.half*2)):
                if (k+row_)%2:self._line(14+row_*.5,-c.half+k)
    def _line(self,s,o):
        c=self.c
        def corner(d,off):
            i=(s+d)/c.ds;k=math.floor(i);t=i-k;p,q=c.at(k,off,.022),c.at(k+1,off,.022);return tuple(a+(b-a)*t for a,b in zip(p,q))
        m=self.paint;m.quad(*(m.v(corner(d,off),(off,s+d)) for d,off in ((0,o),(.5,o),(.5,o+1),(0,o+1))))
    # ---- people and bales
    def put(self,name,i,offset,turn=0.,z=None,scale=1.,path=PROPS,sink=0.):
        c=self.c;i%=c.count;side=1 if offset>0 else -1;x,y,h=self.ground(i,offset) if z is None else c.at(i,offset,z);r=c.right[i];self.props.append((path+name,x,y,h-sink,math.degrees(math.atan2(-r[1]*side,-r[0]*side))+turn,scale))
    def crowd(self,first,last,side,density=.5,rows=3,back=1.5):
        c=self.c;rng=self.rng
        for i in range(first,last):
            for row in range(rows):
                if rng.random()<density*(1-.25*row) and c.bridge[i%c.count]<.02:self.put(rng.choice(STANDING),i,side*(c.barrier[side][i%c.count]+back+row*1.1+rng.uniform(0,.7)),rng.uniform(-28,28),scale=rng.uniform(.93,1.06),sink=.03)
        for i in range(first,last,3):x,y,_=c.at(i,side*(c.barrier[side][i%c.count]+back+1.2));self.clear.append((x,y,2.6))
    def bales(self,first,last,side,kit):
        c=self.c
        for i in range(first,last):
            if c.bridge[i%c.count]>.02:continue
            o=c.barrier[side][i%c.count]+.32;self.put('Bale',i,side*o,90+self.rng.uniform(-6,6),path=kit,sink=.03)
            if self.rng.random()<.72:self.put('Bale',i,side*(o+self.rng.uniform(-.04,.05)),90+self.rng.uniform(-9,9),z=self.land.height(*c.at(i,side*o)[:2])-c.pos[i%c.count][2]+.43,path=kit)
            x,y,_=c.at(i,side*o);self.clear.append((x,y,1.4))
    def marshals(self,step=390):
        c=self.c
        for i in range(120,c.count-60,step):
            side=1 if c.curvature[i%c.count]<=0 else -1
            if c.bridge[i%c.count]>.02:continue
            b=c.barrier[side][i%c.count];self.put('MarshalA',i,side*(b+1.3),20);self.put('MarshalB',i+2,side*(b+1.6),-25);x,y,_=c.at(i,side*(b+1.5));self.clear.append((x,y,2.4))
    def finish(self):self.g.mesh('StageBoards',[self.board,self.back,self.stake,self.steel]);self.g.mesh('StageTape',[self.tape]);self.g.mesh('StageArch',[self.cloth]);self.g.mesh('StageLine',[self.paint])
    # ---- one method per stage
    def forest(self):
        kit='/Game/Generated/Tracks/forest/';c=self.c;runs=[(c.count-70,c.count+75,1),(c.count-70,c.count+75,-1)]
        for apex,side,k,first,last in self.corners(.011):
            if last-first>14:self.bales(apex-7,apex+8,side,kit)
            runs.append((apex+12,apex+44,side))
        for j in self.jumps:
            runs+=[(j-20,j+56,1),(j-20,j+56,-1)];self.crowd(j+2,j+46,1,.55);self.crowd(j+12,j+40,-1,.38,2)
        self.crowd(c.count-46,c.count+52,1,.42);self.crowd(c.count-30,c.count+40,-1,.3,2);self.tapes(runs);self.arch();self.signs();self.marshals()
        for i in range(95,c.count-80,150):
            i+=self.rng.randrange(70);side=self.rng.choice((-1,1));b=c.barrier[side][i%c.count]
            if abs(c.curvature[i%c.count])>.01:continue
            self.put('LogPile',i,side*(b+2.4),90+self.rng.uniform(-6,6),path=kit,sink=.12);x,y,_=c.at(i,side*(b+2.4))
            for d in (-2,0,2):f=frame(c,i)[0];self.clear.append((x+f[0]*d,y+f[1]*d,1.9))
        self.finish()
    def blossom(self):
        from wild_villages import blossom
        blossom(self)
    def alpine(self):
        from wild_villages import alpine
        alpine(self)
