"""Eighteen-inch racing wheel: slick with moulded sidewall, printed band and lettering, rim, cover and nut. Origin at the hub, axle along Y."""
import math
import bmesh
from mathutils import Matrix
from open_wheel_geo import *

BEAD=.2365          # radius where the tyre leaves the rim

def slick(into,radius,width,side,rubber,tread,ink,words=('PIRELLI','P ZERO'),inner_ink=True):
    """side: +1 for the left of the car, where the outer face looks to +Y."""
    h=width/2;R=radius;shoulder=[(R,h*.66),(R-.0012,h*.76),(R-.0052,h*.86),(R-.0125,h*.945),(R-.0225,h*.99)]
    wall=[(R-.0225,h*.99),(R-.030,h*1.006),(R-.0325,h*1.012),(R-.0335,h*1.006),(R-.045,h*1.008),(R-.057,h*1.003),(R-.070,h*.991),(R-.083,h*.974),(R-.0885,h*.965),(R-.0895,h*.969),(R-.0925,h*.966),(R-.0935,h*.955),(R-.100,h*.944),(BEAD+.007,h*.905),(BEAD+.004,h*.875),(BEAD-.004,h*.865),(BEAD-.012,h*.80)]
    crown=[(R+.0012*(1-(i/8)**2),h*.66*i/8) for i in range(-7,8)]
    lathe('Tread',[(r,-y) for r,y in shoulder[::-1]]+crown+shoulder,tread,into,n=144)
    for s in(-1,1):
        w=lathe('Sidewall',[(r,y*s) for r,y in (wall if s>0 else wall[::-1])],rubber,into,n=144)
    face=sorted(wall);at=lambda r:table(face,r)
    faces=(side,-side) if inner_ink else (side,)
    for s in faces:
        r0=R-.0615
        made=[]
        for k,word in enumerate(words):
            size=.064;t=lettering('Ink',word,size,ink,into,depth=.0006,bold=.045,slant=.18 if k else 0,spacing=1.06,width=1.30);_wrap(t,r0,at,s,k*math.pi);made.append(t)
        gap=.075+max(max(abs(V((0,0,1)).angle(V((o.x,0,o.z*(1 if k==0 else -1))))) for o in (v.co for v in t.data.vertices)) for k,t in enumerate(made))
        # The compound band runs between the words.
        for k in range(2):
            a0=k*math.pi+gap;a1=(k+1)*math.pi-gap;n=48;rows=[]
            for i in range(n+1):
                a=a0+(a1-a0)*i/n;rows.append([V((-s*math.sin(a)*r,s*(at(r)+dy),math.cos(a)*r)) for r,dy in((R-.0705,.0002),(R-.0700,.0010),(R-.0605,.0011),(R-.0510,.0010),(R-.0505,.0002))])
            grid('Band',rows,ink,into,flip=False)

def _wrap(o,r,y,s,centre):
    """Lay flat lettering on the sidewall; s is the side it faces."""
    b=bmesh.new();b.from_mesh(o.data);bmesh.ops.triangulate(b,faces=b.faces)
    for _ in range(4):
        long=[e for e in b.edges if e.calc_length()>.022]
        if not long:break
        bmesh.ops.subdivide_edges(b,edges=long,cuts=1);bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>3])
    b.to_mesh(o.data);b.free()
    for v in o.data.vertices:
        a=centre+v.co.x/r;q=r+v.co.y;v.co=(-s*math.sin(a)*q*1.,s*(y(q)+v.co.z+.0007),math.cos(a)*q)
    return o

def rim(into,width,side,metal,dark,nut_mat,radius=.2285):
    """Barrel with flanges, inner drop well and centre-lock nut."""
    h=width/2;lathe('Barrel',[(radius+.010,-h*.86),(radius+.0115,-h*.90),(radius+.009,-h*.925),(radius+.003,-h*.92),(radius-.004,-h*.88),(radius-.010,-h*.5),(radius-.018,0),(radius-.010,h*.5),(radius-.004,h*.88),(radius+.003,h*.92),(radius+.009,h*.925),(radius+.0115,h*.90),(radius+.010,h*.86)][::1],metal,into,n=128)
    lathe('BarrelOuter',[(radius+.010,h*.86),(radius-.004,h*.5),(radius-.012,0),(radius-.004,-h*.5),(radius+.010,-h*.86)],dark,into,n=96)

def cover(into,width,side,skin,trim,nut_mat,rings=(),radius=.2285,depth=.012):
    """Flush wheel cover with a dished centre; rings are (inner, outer, material) printed bands."""
    h=side*width/2;y=lambda k:h*k;prof=[(radius-.002,h*.90),(radius-.005,h*.915),(radius-.012,h*.92),(radius-.030,h*.905),(.150,h*.90),(.120,h*.885),(.090,h*.85),(.072,h*.80),(.066,h*.72),(.050,h*.70),(.0,h*.70)]
    lathe('Cover',prof if side<0 else prof[::-1],skin,into,n=128);at=lambda r:table(sorted((a,b) for a,b in prof),r)
    for a,b,m in rings:
        n=6;p=[(a+(b-a)*i/n,at(a+(b-a)*i/n)+side*.0005) for i in range(n+1)];lathe('Print',p if side>0 else p[::-1],m,into,n=128,angle=60)
    for i in range(10):
        a=2*math.pi*i/10;lathe('Screw',[(0,h*.92+side*.0012),(.0042,h*.92+side*.0012),(.0050,h*.92-side*.0004)][::side],trim,into,n=12,at=(math.cos(a)*(radius-.017),0,math.sin(a)*(radius-.017)))
    lathe('Nut',[(.0,h*.70+side*.036),(.014,h*.70+side*.036),(.016,h*.70+side*.033),(.017,h*.70+side*.010),(.026,h*.70+side*.009),(.029,h*.70+side*.006),(.030,h*.70)][::side],nut_mat,into,n=48)
    for i in range(6):
        a=2*math.pi*i/6;box('NutLug',(.009,.014,.007),(math.cos(a)*.024,h*.70+side*.012,math.sin(a)*.024),nut_mat,into,bevel=.0012,turn=(0,-math.degrees(a),0),segments=2)
