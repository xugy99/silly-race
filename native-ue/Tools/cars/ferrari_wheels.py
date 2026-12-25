"""Road wheels of the Ferrari GT: five split spokes, drilled disc and road tyre. Calipers belong to the body because they do not turn."""
import math
from mathutils import Matrix
from open_wheel_geo import *
from open_wheel_tyre import _wrap

RIM=.258
def tyre(into,R,w,side,m):
    h=w/2;b=RIM+.004;groove=[(-.60,.007),(-.21,.009),(.21,.009),(.60,.007)];crown=[(-.80,R-.0035)]
    for c,half in groove:crown+=[(c-half/h,R-.0012*abs(c)),(c-half/h*.8,R-.0068),(c+half/h*.8,R-.0068),(c+half/h,R-.0012*abs(c))]
    crown+=[(.80,R-.0035)];edge=[(.90,R-.010),(.965,R-.022),(1.0,R-.036)];lathe('Tread',[(r,-k*h) for k,r in edge[::-1]]+[(r,k*h) for k,r in crown]+[(r,k*h) for k,r in edge],m['tread'],into,n=160)
    wall=[(R-.036,h),(R-.040,h*1.012),(R-.044,h*1.006),(R-.062,h*1.010),(b+.018,h*.985),(b+.014,h*1.0),(b+.008,h*.995),(b+.003,h*.94),(b-.004,h*.90)]
    for s in(-1,1):lathe('Sidewall',[(r,y*s) for r,y in(wall if s>0 else wall[::-1])],m['rubber'],into,n=160)
    face=sorted(wall);at=lambda r:table(face,r)
    for k,word in enumerate(('OCTANE','GP ROAD')):_wrap(lettering('Word',word,.022,m['relief'],into,depth=.0008,bold=.04,slant=.15,spacing=1.1,width=1.15),R-.055,at,side,k*math.pi)
    # Shoulder blocks: short cross grooves between the outer groove and the edge.
    for i in range(72):
        a=2*math.pi*i/72
        for s in(-1,1):box('Sipe',(.0030,h*.20,.0012),(math.sin(a)*(R-.0040),s*h*.83,math.cos(a)*(R-.0040)),m['gap'],into,bevel=0,turn=(s*-9,math.degrees(a),0))

def rim(into,w,side,m):
    """Everything is drawn for a face towards +Y and turned for the other side."""
    h=w/2;o=side
    lip=[(RIM-.020,h*.60),(RIM-.012,h*.84),(RIM-.006,h*.935),(RIM+.004,h*.955),(RIM+.010,h*.950),(RIM+.011,h*.90)];lathe('Lip',[(r,o*y) for r,y in(lip if o>0 else lip[::-1])],m['alloy'],into,n=128)
    ring=[(RIM-.0052,h*.938),(RIM+.0005,h*.9535),(RIM+.0045,h*.9565)];lathe('Machined',[(r,o*(y+.0004)) for r,y in(ring if o>0 else ring[::-1])],m['cut'],into,n=128)
    well=[(RIM+.010,-h*.93),(RIM+.002,-h*.94),(RIM-.006,-h*.90),(RIM-.018,-h*.3),(RIM-.020,h*.60)];lathe('Barrel',[(r,o*y) for r,y in(well if o>0 else well[::-1])],m['alloy'],into,n=96)
    lathe('BarrelBack',[(r+.004,o*y) for r,y in(well[::-1] if o>0 else well)],m['alloy'],into,n=64)
    face=lambda r:h*(.62+.30*smoothstep(.06,RIM,r)**1.3)
    def arm(k,turn,lean):
        """One half of a spoke; k = -1 or 1."""
        rows,cutline=[],[];n=26
        for i in range(n):
            t=i/(n-1);r=lerp(.040,RIM-.004,t);split=.0085+.030*smoothstep(.14,1,t);wide=lerp(.0160,.0100,smoothstep(0,.75,t))+.006*smoothstep(.86,1,t);c=k*split+lean*t*t;y=face(r)+.003*(1-t);d=lerp(.040,.024,t);flat=.0028
            sec=[(-wide,-d),(-wide,-flat*1.6),(-wide+flat,0),(wide-flat,0),(wide,-flat*1.6),(wide,-d)];rows.append([V(((c+a),y+b,r)) for a,b in sec]);edge=wide-.0008;inner=wide*.18;cutline.append([V((c+k*q,y+.0004,r)) for q in((edge-flat*.4,inner) if k>0 else (inner,edge-flat*.4))])
        A=grid('Spoke',rows,m['alloy'],into,around=True,caps=True,flip=False);B=grid('SpokeCut',cutline,m['cut'],into,flip=False,angle=0);R=Matrix.Rotation(turn,4,'Y')
        for q in(A,B):
            q.data.transform(R)
            if o<0:q.data.transform(Matrix.Diagonal((1,-1,1,1)));q.data.flip_normals()
    for i in range(5):
        for k in(-1,1):arm(k,2*math.pi*i/5,.016)
    hub=[(0,h*.60),(.026,h*.60),(.0285,h*.61),(.060,h*.605),(.066,h*.56),(.066,h*.2)];lathe('Hub',[(r,o*y) for r,y in(hub[::-1] if o>0 else hub)],m['alloy'],into,n=64)
    lathe('Cap',[(r,o*y) for r,y in([(0,h*.60+.0062),(.021,h*.60+.0058),(.0245,h*.60+.003),(.0255,h*.60)][::-1 if o>0 else 1])],m['yellow'],into,n=48);lettering('CapName','GT',.021,m['ink'],into,basis((0,o*(h*.60+.0064),0),(-o,0,0),(0,0,1)),depth=.0006,bold=.05,slant=.18)
    for i in range(5):
        a=2*math.pi*(i+.5)/5;prof=[(0,h*.60+.006),(.0050,h*.60+.006),(.0055,h*.60+.012),(.0088,h*.60+.012),(.0095,h*.60+.010),(.0095,h*.57)];lathe('Bolt',[(r,o*y) for r,y in(prof[::-1] if o>0 else prof)],m['steel'],into,n=18,at=(math.sin(a)*.047,0,math.cos(a)*.047))

def disc(into,w,side,m,r=.199):
    o=side;y0=w*.10;prof=[(.118,y0-.018),(r-.002,y0-.018),(r,y0-.016),(r,y0+.016),(r-.002,y0+.018),(.118,y0+.018)];lathe('Disc',[(q,o*y) for q,y in(prof if o>0 else prof[::-1])],m['disc'],into,n=112);hat=[(.120,y0+.012),(.116,y0+.020),(.096,y0+.022),(.090,w*.27),(.05,w*.28)];lathe('Hat',[(q,o*y) for q,y in(hat[::-1] if o>0 else hat)],m['dark'],into,n=64)
    for i in range(14):
        for j,q in enumerate((.132,.147,.163,.180)):
            a=2*math.pi*(i+j*.22)/14;lathe('Drill',[(0,o*(y0+.0182)),(.0032,o*(y0+.0182))][::-1 if o>0 else 1],m['gap'],into,n=10,at=(math.sin(a)*q,0,math.cos(a)*q))
    for i in range(10):
        a=2*math.pi*i/10;box('HatBolt',(.009,.006,.009),(math.sin(a)*.106,o*(y0+.0225),math.cos(a)*.106),m['steel'],into,bevel=.002)

def caliper(body,at,w,side,m,centre,r=.199):
    """Six-pot caliper; centre is its angle from straight up, in degrees, towards the nose."""
    o=side;y0=w*.10;x,y,z=at;rows=[]
    for i in range(27):
        t=i/26;a=math.radians(centre+lerp(-33,33,t));k=min(1,(1-abs(2*t-1))*7+.55);lump=.004*math.cos(t*math.pi*6)*k;lo,hi=.128,r+.018;sec=[(lo,-.040),(hi-.006,-.040),(hi,-.034),(hi+lump*.5,.034),(hi-.006,.046+lump),(lerp(lo,hi,.5),.050+lump),(lo+.006,.046+lump),(lo,.040)];rows.append([V((x+math.sin(a)*q,y+o*(y0+u*k),z+math.cos(a)*q)) for q,u in sec])
    grid('Caliper',rows,m['caliper'],body,around=True,caps=True,flip=o>0,angle=32);a=math.radians(centre);c=V((x+math.sin(a)*.172,y+o*(y0+.0565),z+math.cos(a)*.172));lettering('CaliperName','OCTANE',.020,m['white'],body,basis(c,V((-o*math.cos(a),0,o*math.sin(a))),V((math.sin(a),0,math.cos(a)))),depth=.001,bold=.05,slant=.15)
