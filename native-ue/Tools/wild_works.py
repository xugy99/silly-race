"""Mountain road structures for Alpine Pass: stone viaduct, avalanche gallery and gondola lifts."""
import math
from mesh_glb import Mesh,unit
from trackside import frame,oriented

LIFTS=(49,346,662,1134,1756)                     # route samples, as in the web game
WALL=.55                                         # parapet thickness

FRESH=((.3,30.),(9.,0.))                       # ground masks of untouched snow

def stations(c,first,last):return [i for i in range(c.count) if first<=c.sample[i]<=last]

class Sweep:
    """Strips along the road between stations; corners are (offset, height) with metre UVs."""
    def __init__(self,c,mesh,masks=()):self.c=c;self.m=mesh;self.masks=masks
    def strip(self,ids,profile,flip=False):
        """profile(i) -> [(offset, z), ...]. Every pair of points is its own flat face, so edges stay sharp."""
        c=self.c;last=None
        for i in ids:
            pts=profile(i)
            if pts is None:last=None;continue
            row=[];u=0.
            for a,b in zip(pts,pts[1:]):l=math.dist(a,b);row+=[self.m.v(c.at(i,*a),(i*c.ds,u),*self.masks),self.m.v(c.at(i,*b),(i*c.ds,u+l),*self.masks)];u+=l
            if last:
                for k in range(0,len(row),2):a,b,d,e=last[k],row[k],row[k+1],last[k+1];self.m.quad(*((a,e,d,b) if flip else (a,b,d,e)))
            last=row

def viaduct(land,g,ground,first,last,span=24,pier=3.2):
    """One mesh per arch, so that light finds its way under and over the bridge."""
    c=land.c;ids=stations(c,first-1.5,last+1.5);count=round(len(ids)*c.ds/span)
    for k in range(count):_arch(land,g,ground,ids,k,count,pier)

def _arch(land,g,ground,every,part,count,pier):
    """Stone arches on tapered piers. Deck and parapets follow the road curve exactly."""
    c=land.c;length=len(every)/count;ids=every[round(part*length):round((part+1)*length)+1];stone=Mesh('Viaduct',g.material('ViaductStone',(.33,.32,.30),.9));coping=Mesh('Coping',g.material('Concrete',(.4,.4,.38),.85));snow=Mesh('DeckSnow',ground);cap=Mesh('Caps',g.material('RoofSnow',(.8,.84,.9),.8));s=Sweep(c,stone);t=Sweep(c,coping);w=c.barrier[1][ids[0]];outer=w+WALL
    radius=(length*c.ds-pier)/2;crown=-1.25
    def soffit(i):
        x=((i-every[0])%length-length/2)*c.ds
        return None if abs(x)>=radius else crown-(radius-math.sqrt(max(0.,radius*radius-x*x)))*.92
    deep=lambda i,o:min(land.height(*c.at(i,o)[:2]),land.height(*c.at(i,o*.5)[:2]))-c.pos[i%c.count][2]-1.5
    for side in (-1,1):
        # Snow lies between the road edge and the wall, higher against the stone.
        Sweep(c,snow,FRESH).strip(ids,lambda i:[(side*(c.half-.05),-.004),(side*(c.half+.4),-.02),(side*(w-.35),.10),(side*(w+.02),.27)],flip=side<0)
        s.strip(ids,lambda i:[(side*w,-.1),(side*w,1.02)],flip=side<0);s.strip(ids,lambda i:[(side*outer,.95),(side*outer,-.62)],flip=side<0)
        t.strip(ids,lambda i:[(side*(w-.07),1.0),(side*(w-.07),1.13),(side*(w+.05),1.17),(side*(outer-.05),1.17),(side*(outer+.07),1.13),(side*(outer+.07),1.0),(side*(w-.07),1.0)],flip=side<0)
        t.strip(ids,lambda i:[(side*outer,-.42),(side*(outer+.16),-.46),(side*(outer+.16),-.68),(side*outer,-.76)],flip=side<0)
        Sweep(c,snow,FRESH).strip(ids,lambda i:[(side*(w-.04),1.17),(side*(w+.06),1.27),(side*(outer-.06),1.27),(side*(outer+.04),1.17)],flip=side<0)
        # Spandrel walls: up to eight points per metre near the springing of an arch.
        def wall(i,k):
            z=soffit(i);return [(side*outer,-.62),(side*outer,z if z is not None else deep(i,side*outer))]
        s.strip(ids,lambda i:wall(i,0),flip=side<0)
        ring=[i for i in ids];t.strip(ring,lambda i:None if soffit(i) is None else [(side*(outer+.05),soffit(i)+.62),(side*(outer+.05),soffit(i)-.0)],flip=side<0)
    s.strip(ids,lambda i:None if soffit(i) is None else [(-outer,soffit(i)),(-outer/2,soffit(i)),(0,soffit(i)),(outer/2,soffit(i)),(outer,soffit(i))],flip=True)
    for k in ((part,count) if part==count-1 else (part,)):
        i=round(every[0]+k*length);i=min(max(i,every[0]),every[-1]);f,r=frame(c,i);x,y,z=c.pos[i];top=crown-radius*.92-.0;foot=min(deep(i,o) for o in (-outer,0,outer))
        if foot>top-.5:continue
        # Tapered shaft with a string course at the springing.
        rings=[]
        for h,grow in ((top+.25,0.),(top-.0,.0),(foot,-(foot-top)*.028)):
            a,b=pier/2+grow,outer+grow;rings.append([(x+f[0]*p*a+r[0]*q*b,y+f[1]*p*a+r[1]*q*b,z+h) for p,q in ((-1,-1),(1,-1),(1,1),(-1,1))])
        for low,high in zip(rings[1:],rings):
            for n in range(4):
                a,b=low[n],low[(n+1)%4];d,e=high[(n+1)%4],high[n];l=math.dist(a,b);stone.quad(stone.v(a,(0,-a[2])),stone.v(b,(l,-b[2])),stone.v(d,(l,-d[2])),stone.v(e,(0,-e[2])))
        oriented(coping,(x,y,z+top+.12),r,f,(2*outer+.34,pier+.34,.36))
    # Pillars close the ends of the walls.
    for i in {every[0],every[-1]}&set(ids):
        f,r=frame(c,i)
        for side in (-1,1):x,y,z=c.at(i,side*(w+WALL/2+.05));oriented(stone,(x,y,z-.4),r,f,(1.05,1.05,3.6));oriented(coping,(x,y,z+1.46),r,f,(1.25,1.25,.18));oriented(cap,(x,y,z+1.62),r,f,(1.1,1.1,.16))
    g.mesh(f'Viaduct_{part}',[m for m in (stone,coping,snow,cap) if m.tr])

def gallery(land,g,first,last):
    every=stations(land.c,first,last);parts=round(len(every)/20)
    for k in range(parts):_bay(land,g,every[round(k*len(every)/parts):round((k+1)*len(every)/parts)+1],k,k==0,k==parts-1)

def _bay(land,g,ids,part,opening,closing,wall=7.12,high=5.7):
    """Concrete avalanche gallery: solid wall on the hill side, columns on the valley side, a sloping roof under deep snow."""
    c=land.c;con=Mesh('Gallery',g.material('Concrete',(.42,.42,.40),.85));s=Sweep(c,con);snow=Mesh('GallerySnow',g.material('RoofSnow',(.8,.84,.9),.7));steel=Mesh('Lamps',g.material('GalvanisedPost',(.4,.42,.44),.5,.8));lamp=Mesh('LampGlass',g.material('GalleryLamp',(1,.85,.6),.4));open_=wall+1.15
    roof=lambda o:high+.5-.05*(o+wall)                  # falls gently towards the valley
    s.strip(ids,lambda i:[(-wall,-.4),(-wall,roof(-wall))],flip=True);s.strip(ids,lambda i:[(-wall,roof(-wall)),(-2.5,roof(-2.5)),(2.5,roof(2.5)),(open_+.9,roof(open_+.9))],flip=True)
    s.strip(ids,lambda i:[(-wall-.6,roof(-wall)+.75),(open_+1.3,roof(open_+1.3)+.75)],flip=False);s.strip(ids,lambda i:[(open_+1.3,roof(open_+1.3)+.75),(open_+1.3,roof(open_+1.3)-.35),(open_+.9,roof(open_+.9)-.35),(open_+.9,roof(open_+.9))],flip=False)
    Sweep(c,snow).strip(ids,lambda i:[(-wall-2.2,roof(-wall)+1.0),(-wall-.6,roof(-wall)+1.75),(-2.,roof(-2)+1.65+.12*math.sin(i*.37)),(4.,roof(4)+1.5+.1*math.sin(i*.23)),(open_+1.,roof(open_+1)+1.35),(open_+1.38,roof(open_+1.4)+1.05),(open_+1.4,roof(open_+1.4)+.7)],flip=False)
    s.strip(ids,lambda i:[(wall+.1,-.4),(wall+.1,.62),(wall+.45,.62),(wall+.45,-1.5)],flip=False)
    # Shutter-board joints in the wall and columns every five metres.
    for i in ids[::5]:
        f,r=frame(c,i);z=c.pos[i][2];p=c.at(i,open_);h=roof(open_)
        oriented(con,(p[0],p[1],z+h/2-1.),r,f,(.62,.62,h+2.));q=c.at(i,0.);w=wall+open_
        m=c.at(i,(open_-wall)/2);tilt=(r[0],r[1],-.05);oriented(con,(m[0],m[1],z+roof((open_-wall)/2)-.22),unit(tilt),f,(w,.42,.5))
        n=c.at(i,-wall+.09);oriented(con,(n[0],n[1],z+2.7),r,f,(.22,.42,6.2))
    for i in ids[2::10]:
        f,r=frame(c,i);p=c.at(i,-wall+1.3,roof(-wall+1.3)-.32);oriented(steel,p,r,f,(.22,1.5,.12));oriented(lamp,(p[0],p[1],p[2]-.075),r,f,(.16,1.4,.04))
    for i,way in [(ids[0],-1)]*opening+[(ids[-1],1)]*closing:
        # Portal frame with a thick edge and a snow cap.
        f,r=frame(c,i);p=c.at(i,(open_-wall)/2);z=c.pos[i][2];oriented(con,(p[0]+f[0]*way*.3,p[1]+f[1]*way*.3,z+roof(0)+.42),unit((r[0],r[1],-.05)),f,(wall+open_+2.6,.7,1.5));q=c.at(i,-wall-.65);oriented(con,(q[0]+f[0]*way*.3,q[1]+f[1]*way*.3,z+2.6),r,f,(1.3,.7,8.));oriented(snow,(p[0]+f[0]*way*.25,p[1]+f[1]*way*.25,z+roof(0)+1.5),unit((r[0],r[1],-.05)),f,(wall+open_+2.6,.8,1.1))
    g.mesh(f'Gallery_{part}',[con,snow,steel,lamp])

def lifts(land,g,high=19.):
    """Gondola lines that cross high above the road, with steel pylons and cabins."""
    c=land.c;steel=Mesh('LiftSteel',g.material('GalvanisedPost',(.4,.42,.44),.5,.8));cable=Mesh('Cable',g.material('Cable',(.03,.03,.035),.5,.6));cabin=Mesh('Cabin',g.material('CabinPaint',(.55,.03,.02),.35));glass=Mesh('CabinGlass',g.material('Glass',(.02,.03,.04),.1))
    for k,sample in enumerate(LIFTS):
        i=min(range(c.count),key=lambda j:abs(c.sample[j]-sample));f,r=frame(c,i);d=unit((r[0]+f[0]*.35,r[1]+f[1]*.35,0));side=(-d[1],d[0],0.);x,y,z=c.pos[i];tops=[]
        for t in (-190,-95,-32,34,105,200):
            p=(x+d[0]*t,y+d[1]*t);h=land.height(*p);top=max(h+13.,z+high-6+.10*(t+190));tops.append((*p,top))
            if c.nearest(*p)[1] and abs(c.nearest(*p)[1])<c.barrier[1][0]+2:continue
            steel.tube((*p,h-1.),(*p,top),.46,.30,16);oriented(steel,(*p,top+.1),side,d,(6.4,.42,.42))
            for s in (-1,1):oriented(steel,(p[0]+side[0]*s*2.9,p[1]+side[1]*s*2.9,top-.12),d,side,(2.6,.16,.22))
        for s in (-1,1):
            for a,b in zip(tops,tops[1:]):
                a,b=((q[0]+side[0]*s*2.9,q[1]+side[1]*s*2.9,q[2]) for q in (a,b));n=12;sag=math.dist(a,b)*.022;line=[tuple(a[j]+(b[j]-a[j])*m/n-(sag*4*(m/n)*(1-m/n) if j==2 else 0) for j in range(3)) for m in range(n+1)]
                for p,q in zip(line,line[1:]):cable.tube(p,q,.028,.028,6)
                p=line[3 if s>0 else 8]
                steel.tube(p,(p[0],p[1],p[2]-1.9),.045,.045,8);oriented(cabin,(p[0],p[1],p[2]-2.1),d,side,(1.9,1.7,.18));oriented(cabin,(p[0],p[1],p[2]-3.75),d,side,(1.95,1.75,.75));oriented(glass,(p[0],p[1],p[2]-2.8),d,side,(1.86,1.66,1.25))
                for u in (-.93,.93):
                    for v in (-.83,.83):oriented(steel,(p[0]+d[0]*u+side[0]*v,p[1]+d[1]*u+side[1]*v,p[2]-2.8),d,side,(.08,.08,1.3))
    g.mesh('Lifts',[steel,cable,cabin,glass])
