"""Outside trim for the road cars, seated on the finished skin: lamps' insides, strips, badges, mirrors, handles, plates."""
import math
import bmesh,bpy
import numpy as np
from mathutils import Matrix,Vector
from mathutils.bvhtree import BVHTree
import kit,road_body as B,road_shapes as S

TAU=math.tau

class Skin:
    """Finds points on the uncut body. depth is measured inward from the surface."""
    def __init__(self,sheet):
        v=sheet.v;f=sheet.f;self.n=sheet.normals();self.sheet=sheet;self.tree=BVHTree.FromPolygons(v.tolist(),f.tolist());self.flat={}
        for side in(1,-1):
            pick=f[((v[f][:,:,1]*side>-1e-6)&(sheet.s[f]<15)).all(1)];self.flat[side]=(pick,BVHTree.FromPolygons([(s,z,0) for s,z in zip(sheet.s,v[:,2])],pick.tolist()))
    def round(self,s,z,left=True,depth=0.):
        """Point and normal at distance s round the car, height z."""
        side=1 if left else -1;pick,tree=self.flat[side];p,_,i,_=tree.ray_cast((s,z,1),(0,0,-1))
        if i is None:p,_,i,_=tree.find_nearest((s,z,0))
        t=pick[i];a,b,c=(np.array([self.sheet.s[k],self.sheet.v[k,2]]) for k in t);w=np.linalg.lstsq(np.array([[*a,1],[*b,1],[*c,1]]).T,np.array([p.x,p.y,1]),rcond=None)[0];n=Vector(w@self.n[t]).normalized();return Vector(w@self.sheet.v[t])-n*depth,n
    def ray(self,origin,direction,depth=0.):
        p,n,_,_=self.tree.ray_cast(Vector(origin),Vector(direction).normalized(),6.)
        if p is None:raise ValueError(f'no body at {origin}')
        n=n if n.dot(Vector(direction))<0 else -n;return p-n*depth,n
    def side(self,x,z,left=True,depth=0.):s=1 if left else -1;return self.ray((x,s*1.8,z),(0,-s,0),depth)
    def front(self,y,z,depth=0.):return self.ray((3,y,z),(-1,0,0),depth)
    def rear(self,y,z,depth=0.):return self.ray((-3,y,z),(1,0,0),depth)
    def above(self,x,y,depth=0.):return self.ray((x,y,2.5),(0,0,-1),depth)

def turn_to(normal,up=(0,0,1)):
    """Rotation that makes a part's -X side look along `normal` (slabs, text and discs face -X)."""
    x=-Vector(normal).normalized();z=Vector(up);z=(z-x*z.dot(x)).normalized();y=z.cross(x);return Matrix((x,y,z)).transposed().to_euler()

def ribbon(to,material,path,width,thick,name='Ribbon',closed=False,round_=.35):
    """Flat bar on a surface. path: (point, normal) pairs. width may be a function of 0..1."""
    n=len(path);v=[];f=[];k=8
    for i,(p,normal) in enumerate(path):
        a,b=(path[(i+1)%n][0],path[i-1][0]) if closed else (path[min(i+1,n-1)][0],path[max(i-1,0)][0]);t=(a-b).normalized();side=t.cross(normal).normalized();w=(width(i/(n-1)) if callable(width) else width)/2;e=min(w,thick)*round_
        for u,h in((-w,0),(-w,thick-e),(-w+e*.3,thick-e*.3),(-w+e,thick),(w-e,thick),(w-e*.3,thick-e*.3),(w,thick-e),(w,0)):v.append(p+side*u+normal*h)
    for i in range(n if closed else n-1):
        j=(i+1)%n;f+=[(i*k+q,i*k+(q+1)%k,j*k+(q+1)%k,j*k+q) for q in range(k)]
    if not closed:f+=[tuple(range(k)),tuple(range((n-1)*k,n*k))]
    o=S.mesh(name,v,f,material,to,40.);b=bmesh.new();b.from_mesh(o.data);S.outward(b);b.to_mesh(o.data);b.free();return o

def along(at,points,steps=6,**k):
    """Smooth (point, normal) path from a few (a,b) pairs. at: a Skin method."""
    p=S.catmull([(a,b,0) for a,b in points],steps);return [at(q.x,q.y,**k) for q in p]

def stroke(a,b,w,ea=0.,eb=0.):
    d=(Vector(b)-Vector(a)).normalized();n=Vector((-d.y,d.x))*w/2;a=Vector(a)-d*ea;b=Vector(b)+d*eb;return [tuple(a+n),tuple(a-n),tuple(b-n),tuple(b+n)]

def vw_badge(to,bright,dark,at,normal,r,depth=.006,line=.115):
    """Roundel: ring, V over W."""
    g=S.group(to,at,turn_to(normal),'Badge');S.disc(g,dark,(.001,0,0),r*.965,depth*.8);S.ring(g,bright,(-depth*.3,0,0),r*(1-line*.55),r*line*.55,seg=72,sides=12,flat=.8)
    q=lambda *p:[(x*r,y*r) for x,y in p];w=line*1.25
    v=q((-.44,.80),(-.44+w*1.12,.86),(0,.155),(.44-w*1.12,.86),(.44,.80),(.075,-.015+.03),(-.075,-.015+.03))
    u=q((-.90,.28),(-.79,.46),(-.375,-.46),(-.085,.0-.075),(.085,.0-.075),(.375,-.46),(.79,.46),(.90,.28),(.44,-.82),(.31,-.82),(0,-.255),(-.31,-.82),(-.44,-.82))
    for k,p in enumerate((v,u)):S.slab(g,bright,p,depth*.45,at=(-depth*.42,0,0),bevel=depth*.12,name='Letter')
    return g

def plate(to,blue,white,at,normal,words='OCTANE',size=(.44,.14),holder=None):
    """Blue plate with a word on it, never a real number."""
    g=S.group(to,at,turn_to(normal),'Plate');w,h=size
    if holder:S.slab(g,holder,S.rounded_outline(w+.018,h+.018,.012),.010,at=(.006,0,0),bevel=.002)
    S.slab(g,blue,S.rounded_outline(w,h,.010),.0016,at=(-.0005,0,0),bevel=.0005);o=S.rounded_outline(w-.012,h-.012,.007);i=S.rounded_outline(w-.018,h-.018,.005);S.slab(g,white,o,.0010,at=(-.0015,0,0),bevel=.0003,holes=(i,));S.text(g,white,words,h*.50,at=(-.0016,0,0),depth=.0014,wide=.80,bold=.0012,detail=6)
    for y in(-w*.28,w*.28):S.disc(g,white,(-.002,y,h*.41),.004,.002,seg=16)
    return g

def shell(to,material,rings,name='Shell',levels=2):
    """Closed soft shape through a few rings of points."""
    o=S.loft(to,material,rings,name);S.soft(o,levels);return o

def pod(y0,y1,sections,steps=16):
    """Rings for a mirror housing. sections: (t 0..1, centre x, centre z, half length, half height)."""
    out=[]
    for t,x,z,a,b in sections:
        y=y0+(y1-y0)*t;out.append([(x+a*math.copysign(abs(math.cos(TAU*k/steps))**.72,math.cos(TAU*k/steps)),y,z+b*math.copysign(abs(math.sin(TAU*k/steps))**.72,math.sin(TAU*k/steps))) for k in range(steps)])
    return out

def door_handle(to,skin,paint,x0,x1,z0,z1,left):
    """Grip bar with rounded ends, standing clear of its cup."""
    n=26;rings=[];s=1 if left else -1
    for i in range(n+1):
        t=i/n;x=x0+(x1-x0)*t;z=z0+(z1-z0)*t;p,_=skin.side(x,z,left);end=min(1,min(t,1-t)*8)**.5;lift=-.002+.0265*min(1,max(0,min(t,1-t)*5.5))**.7;h=.0145*(.50+.50*end);d=.0075*(.55+.45*end)
        rings.append([(x,p.y+s*(lift+d*math.copysign(abs(math.cos(a))**.7,math.cos(a))),z+h*math.copysign(abs(math.sin(a))**.7,math.sin(a))) for a in(TAU*k/20 for k in range(20))])
    S.loft(to,paint,rings,'Handle',smooth=50.)

def wiper(to,dark,rubber,skin_point,pivot,tip,reach,name='Wiper'):
    """Arm and flat blade lying on the glass. skin_point(a,b) gives (point, normal); pivot, tip and the blade's ends are (a,b)."""
    arm=[skin_point(pivot[0]+(tip[0]-pivot[0])*t,pivot[1]+(tip[1]-pivot[1])*t) for t in[i/12 for i in range(13)]];ribbon(to,dark,[(p+n*(.018-.012*i/12),n) for i,(p,n) in enumerate(arm)],lambda t:.020-.009*t,.007,name)
    blade=[skin_point(reach[0][0]+(reach[1][0]-reach[0][0])*t,reach[0][1]+(reach[1][1]-reach[0][1])*t) for t in[i/20 for i in range(21)]];ribbon(to,dark,[(p+n*.008,n) for p,n in blade],lambda t:.006+.008*math.sin(math.pi*t),.007,name+'Blade');ribbon(to,rubber,[(p+n*.001,n) for p,n in blade],.0022,.008,name+'Lip')
    p,n=skin_point(*pivot);S.disc(to,dark,p+n*.012,.016,.024,turn_to(n))

def exhaust(to,chrome,soot,at,r,length=.16,tilt=0.):
    """Rolled tailpipe with a black inside."""
    S.turned(to,chrome,[(r*.90,length),(r*.97,length*.5),(r,.012),(r,.004),(r-.002,.0005),(r-.0045,.0005),(r-.0065,.004),(r-.007,.03)],at,(0,tilt,0),56);S.turned(to,soot,[(r-.007,.03),(r-.0075,length*.9),(0,length*.9)],at,(0,tilt,0),40)

def wheel_house(to,material,skin,x,z,radius,inner,left):
    """Dark arch lining that starts just behind the edge of the opening, whatever the body does there."""
    s=1 if left else -1;rows=[[],[],[],[]]
    for a in np.linspace(-.40,math.pi+.40,57):
        u,w=x+(radius+.006)*math.cos(a),max(.205,z+(radius+.006)*math.sin(a));p,_=skin.side(u,max(w,.285),left);y=abs(p.y)-.017
        for r,(q,k) in zip(rows,((y,1.),(y-.05,1.02),(inner,1.),(inner,.05))):r.append((x+(u-x)*k,s*q,z+(w-z)*k))
    return S.look_at(S.loft(to,material,rows,'WheelHouse',False,False,40.),(x,s*inner,z))

def clear_glass(name,tint,opacity,see):
    """Window glass: a dark tint in the game, where pale glass looks fogged. see is the colour that the preview lets through."""
    m=kit.material(name,'glass',tint,.02,opacity=opacity);next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Base Color'].default_value=(*see,1);return m

def inner_shell(sheet,depth):
    """The skin moved inward and turned round, for headlining and pillar trims."""
    c=sheet.pushed(-depth);c.f=c.f[:,::-1];return c

def mirror(to,m,k,left,x=.690,z=.968,y0=.868,y1=1.037,scale=1.,repeater=True,foot=(.745,.940)):
    """Two-tone housing with a repeater line, a deep-set glass and a flat arm on the door."""
    s=1 if left else -1;split=-.026
    cap=[(0,x+.000,z-.012,.036,.036),(.07,x+.006,z-.008,.060,.055),(.30,x+.008,z,.071,.066),(.62,x+.000,z+.001,.066,.064),(.88,x-.014,z-.003,.050,.052),(1,x-.024,z-.006,.028,.032)];cap=[(t,x+(a-x)*scale,z+(b-z)*scale,c*scale,d*scale) for t,a,b,c,d in cap];rings=pod(s*y0,s*y1,cap,24);back=x-.044*scale
    top=[[(max(a,back),b,max(c,z+split)) for a,b,c in r] for r in rings];low=[[(max(a*.98+x*.02,back+.001),b,min(c,z+split-.003)) for a,b,c in r] for r in rings];shell(to,m.paint,top,'MirrorCap',2);shell(to,m.gloss,low,'MirrorBase',2)
    line=[]
    for t in np.linspace(.12,.97,18):
        q=[np.interp(t,[c[0] for c in cap],[c[i] for c in cap]) for i in range(1,5)];a=q[2]*max(0,1-abs((split-(q[1]-z))/q[3])**2.8)**(1/2.8);line.append(Vector((q[0]+a-.0045,s*(y0+(y1-y0)*t),z+split-.002)))
    if repeater:ribbon(to,m.amber,[(p,(Vector((1,0,0))+Vector((0,s*(i/17)**3,0))).normalized()) for i,p in enumerate(line)],.006,.0035,'Repeater')
    g=S.group(to,(back-.003,s*(y0+y1)/2,z-.004),(0,0,s*-.05));o=S.rounded_outline((y1-y0)*.92,.112*scale,.036*scale,8);S.slab(g,m.gloss,o,.012,at=(.003,0,0),bevel=.003,holes=([(a*.92,b*.89) for a,b in o],));S.slab(g,m.mirror,[(a*.925,b*.895) for a,b in o],.003,at=(.0035,0,0),bevel=.0006)
    p,_=k.side(*foot,left);a=abs(p.y);S.tube(to,m.gloss,[(foot[0],s*(a-.010),foot[1]+.004),(foot[0]*.6+x*.4,s*(a*.55+y0*.45+.008),z-.040),(x+.018,s*(y0+.020),z-.042),(x+.012,s*(y0+.070),z-.030)],lambda t:.030-.008*t,16,6,flat=.50,name='MirrorArm')


def cups(to,m,sheet):
    """Finger recesses behind the door handles: deepest in the middle."""
    n=sheet.normals();e=B.loops(sheet);edge=sheet.v[np.unique(e)];d=np.array([np.linalg.norm(edge-p,axis=1).min() for p in sheet.v]);B.solid(sheet.pushed(-.022*np.clip(d/.013,0,1)**.6-.0005),'Cup',m.paint,to,60.)


def rim_wall(to,material,sheet,depth,wall):
    """Inner wall round an opening."""
    e=B.loops(sheet);n=sheet.normals();border=np.unique(e);at=np.full(len(sheet.v),-1);at[border]=np.arange(len(border));a=sheet.v[border];b=a-n[border]*depth;v=np.concatenate([a,b]);i,j=at[e[:,0]],at[e[:,1]];k=len(border);B.solid(B.Sheet(v,np.concatenate([np.stack([j,i,i+k],1),np.stack([j,i+k,j+k],1)])),'Wall',material,to)


def round_at(k,y,z):
    """Distance round the car of the front point at y, z."""
    lo,hi=0.,1.05
    for _ in range(12):
        mid=(lo+hi)/2
        if abs(k.round(mid,z)[0].y)<y:lo=mid
        else:hi=mid
    return lo


def round_lamp(to,m,at,normal,r,lens='clear',depth=.030,core=None):
    """A round reflector unit: bright collar, stepped bowl, and a domed lens in front."""
    g=S.group(to,at,turn_to(normal),'RoundLamp');S.turned(g,m.lining,[(r*1.08,.004),(r*1.06,-.001),(r*.97,-.002),(r*.93,.004),(r*.84,depth*.55),(r*.55,depth*.9),(0,depth)],seg=56,smooth=28.);S.ring(g,m.chrome,(-.001,0,0),r*1.02,r*.055,seg=56,sides=8)
    dome=[(r*.90*math.sin(a),-r*.30*math.cos(a)+r*.12) for a in(math.pi/2*i/7 for i in range(8))]
    if lens=='projector':S.turned(g,m.gloss,[(r*.90,.004),(r*.70,.002),(r*.66,.012)],seg=56);S.turned(g,m.block,[(q*.70,x*1.5) for q,x in dome[::-1]],seg=40);S.disc(g,core or m.beam,(r*.40,0,0),r*.42,.003)
    elif lens:S.turned(g,getattr(m,lens),dome[::-1],seg=40)
    if lens!='projector':S.disc(g,core or m.beam,(depth*.55,0,0),r*.22,.012)
    return g

def black_band(to,material,sheet,width):
    """Printed black border along the inside edge of a window."""
    e=B.loops(sheet);edge=sheet.v[np.unique(e)];d=np.empty(len(sheet.v))
    for k in range(0,len(d),2000):d[k:k+2000]=np.sqrt(((sheet.v[k:k+2000,None]-edge[None])**2).sum(2)).min(1)
    band=B.cut(sheet,d-width)[0];return B.solid(band.pushed(-.0052),'Band',material,to)
