"""Road surface, kerbs, barriers and paint, all swept along the exact circuit frame."""
import math
from circuit_profile import smooth
from mesh_glb import Mesh,vecadd

KERB_CURVATURE=.0032
# Triple W-beam guardrail cross-section: (distance towards the road, height).
BEAM=((0,-.155),(.035,-.13),(.08,-.085),(.035,-.03),(.035,.03),(.08,.085),(.035,.13),(0,.155))
BEAM_HEIGHTS=(.24,.57,.90)

def sweep(c,mesh,profile,step=2,first=0,last=None,uv=None):
    """profile(i) -> [(offset,z),...]; None breaks the strip. Faces point along +cross for increasing offset."""
    last=c.count if last is None else last;previous=None
    for i in [*range(first,last,step),last]:
        points=profile(i%c.count)
        if points is None:previous=None;continue
        row=[mesh.v(c.at(i,o,z),*(uv(i%c.count,i*c.ds,k,o,z) if uv else ((k*.3,i*c.ds),))) for k,(o,z) in enumerate(points)]
        if previous:
            for a,b,d,e in zip(previous,row,row[1:],previous[1:]):mesh.quad(a,b,d,e)
        previous=row

def road(c,g):
    asphalt=Mesh('Road',g.material('Asphalt',(.1,.1,.1),.85));lines=Mesh('Lines',g.material('RoadPaint',(.8,.8,.78),.6))
    offsets=[c.half*k/6 for k in range(-6,7)]
    sweep(c,asphalt,lambda i:[(o,0.) for o in offsets],uv=lambda i,s,k,o,z:((o,s),(o-c.line[i],c.brake[i])))
    for side in (-1,1):
        a,b=sorted((side*(c.half-.32),side*(c.half-.16)));sweep(c,lines,lambda i:[(a,.006),(b,.006)],uv=lambda i,s,k,o,z:((o,s),))
    grid(c,lines);g.mesh('RaceRoad',[asphalt,lines])
    kerb=Mesh('Kerb',g.material('Kerb',(.6,.1,.08),.6))
    for side in (-1,1):kerbs(c,kerb,side)
    g.mesh('Kerbs',[kerb])

def patch(c,mesh,s0,s1,a,b,z=.007):
    i0,i1=s0/c.ds,s1/c.ds
    def corner(i,o):
        k=math.floor(i);t=i-k;p,q=c.at(k,o,z),c.at(k+1,o,z);return tuple(x+(y-x)*t for x,y in zip(p,q))
    mesh.quad(*(mesh.v(corner(i,o),(o,i*c.ds)) for i,o in ((i0,a),(i1,a),(i1,b),(i0,b))))

def grid(c,lines):
    """Start line ahead of the car's reset point, with staggered grid slots behind it."""
    for row in range(3):
        for k in range(round(c.half*4)):
            if (k+row)%2:patch(c,lines,14+row*.5,14.5+row*.5,-c.half+k*.5,-c.half+.5+k*.5)
    for slot in range(18):
        s=9-slot*8;o=0. if slot==0 else (-3.1 if slot%2 else 3.1)
        patch(c,lines,s-.1,s+.05,o-1.35,o+1.35)
        for side in (-1,1):patch(c,lines,s-1.3,s-.1,o+side*1.35-.07,o+side*1.35+.07)

def kerb_levels(c):
    if not c.profile.kerbs:return [0.]*c.count
    return [smooth(KERB_CURVATURE*.75,KERB_CURVATURE*1.3,max(abs(c.curvature[(i+j)%c.count]) for j in range(-14,15,2))) for i in range(c.count)]

def kerbs(c,mesh,side):
    level=kerb_levels(c)
    def profile(i):
        h=level[i]
        if h<.02:return None
        points=[(side*(c.half-.06),.002),(side*(c.half+.1),.012*h),(side*(c.half+.5),.045*h),(side*(c.half+.92),.06*h),(side*(c.half+1.05),.035*h),(side*(c.half+1.1),-.12)]
        return points if side>0 else points[::-1]
    sweep(c,mesh,profile,step=1,uv=lambda i,s,k,o,z:((abs(o)-c.half,s),))

def verge_drop(offset,half):return -.03-.045*smooth(half,half+4.5,abs(offset))

def verges(c,ground,concrete):
    """Exact strip between asphalt and barrier so coarse terrain never cuts through the road edge."""
    for side in (-1,1):
        def grass(i):
            if c.bridge[i]>.02:return None
            points=[(side*o,verge_drop(o,c.half)) for o in (c.half-.02,c.half+.8,c.half+1.8,c.half+3.1,c.half+4.5)];return points if side>0 else points[::-1]
        def deck(i):
            if c.bridge[i]<=.02:return None
            points=[(side*o,-.02) for o in (c.half-.02,c.half+2.9)];return points if side>0 else points[::-1]
        sweep(c,ground,grass,uv=lambda i,s,k,o,z:(c.at(i,o)[:2],(c.pos[i][2]+z,abs(o)),(c.gravel(i,side),0)))
        sweep(c,concrete,deck,uv=lambda i,s,k,o,z:((o,s),))

def barriers(c,g):
    steel=Mesh('Rail',g.material('Galvanised',(.5,.52,.54),.4,.9));post=Mesh('Posts',g.material('GalvanisedPost',(.4,.42,.44),.5,.8))
    blocks=[Mesh('Block',g.material(n,k,.55)) for n,k in (('BarrierRed',(.5,.02,.02)),('BarrierWhite',(.7,.7,.7)))]
    for side in (-1,1):
        for height in BEAM_HEIGHTS:
            def beam(i):
                points=[(side*(c.barrier[side][i]-x),height+z-.08) for x,z in BEAM];return points if side>0 else points[::-1]
            sweep(c,steel,beam)
        for i in range(0,c.count,3):
            o=side*(c.barrier[side][i]+.1);rail_box(c,post,i,o,.44,(.1,.14,1.16))
        for i in range(0,c.count-1,2):
            if c.gravel(i,side)>.75:padded_block(c,blocks[(i//2)%4==0],i,side*(c.barrier[side][i]-.52))
    g.mesh('CircuitBarriers',[steel,post,*blocks])

def frame(c,i):
    r=c.right[i%c.count];return (r[1],-r[0]),r

def oriented(mesh,center,forward,right,size,uv_scale=1.):
    """Box aligned with the track; separate corners per face for hard shading."""
    hx,hy,hz=(v*.5 for v in size)
    def corner(a,b,z):return (center[0]+forward[0]*a*hx+right[0]*b*hy,center[1]+forward[1]*a*hx+right[1]*b*hy,center[2]+z*hz)
    faces=(((-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1),size[0],size[1]),((-1,1,-1),(1,1,-1),(1,-1,-1),(-1,-1,-1),size[0],size[1]),
        ((-1,-1,-1),(1,-1,-1),(1,-1,1),(-1,-1,1),size[0],size[2]),((1,1,-1),(-1,1,-1),(-1,1,1),(1,1,1),size[0],size[2]),
        ((1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1),size[1],size[2]),((-1,1,-1),(-1,-1,-1),(-1,-1,1),(-1,1,1),size[1],size[2]))
    for a,b,d,e,u,v in faces:
        mesh.quad(*(mesh.v(corner(*q),(uv[0]*uv_scale,uv[1]*uv_scale)) for q,uv in zip((a,b,d,e),((0,0),(u,0),(u,v),(0,v)))))

def rail_box(c,mesh,i,offset,z,size):
    f,r=frame(c,i);oriented(mesh,c.at(i,offset,z),f,r,size)

def padded_block(c,mesh,i,offset):
    """Chamfered energy-absorbing block, 1.9 m long."""
    f,r=frame(c,i+1);p=c.at(i+1,offset,-.1);section=((-.36,0),(-.36,1.0),(-.27,1.09),(.27,1.09),(.36,1.0),(.36,0))
    rings=[]
    for along,shrink in ((-.95,.9),(-.88,1.),(.88,1.),(.95,.9)):
        rings.append([mesh.v((p[0]+f[0]*along+r[0]*y*shrink,p[1]+f[1]*along+r[1]*y*shrink,p[2]+z*(.5+.5*shrink)),(y,z)) for y,z in section])
    for a,b in zip(rings,rings[1:]):
        for k in range(len(section)-1):mesh.quad(a[k],b[k],b[k+1],a[k+1])
    for ring,flip in ((rings[0],True),(rings[-1],False)):
        for k in range(1,len(section)-1):mesh.tr.extend((ring[0],ring[k],ring[k+1]) if flip else (ring[0],ring[k+1],ring[k]))
