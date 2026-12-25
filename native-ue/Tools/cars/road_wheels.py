"""Road wheels: a tyre with cut tread and raised lettering, a cast rim, a vented disc, and the caliper that stays on the car.

Wheel space: +X points out of the car, so one builder serves both sides. wheel_root turns it into place.
"""
import math
import bmesh,bpy
from mathutils import Vector
import road_shapes as S

TAU=math.tau

def wheel_root(name,at):
    """Returns (part root, group whose +X points outward)."""
    root=S.top(name,at);left=at[1]>0;return root,S.group(root,turn=(0,0,math.pi/2 if left else -math.pi/2),name=name+'_axis')

def _sidewall(R,half,rim):
    """(radius, x) from the bead to the shoulder of the outer side."""
    h=R-rim;k=((0,.80),(.05,.86),(.10,.905),(.13,.955),(.17,.962),(.20,.935),(.32,.965),(.45,.995),(.50,1.),(.56,.998),(.585,.985),(.60,.984),(.615,.996),(.70,.985),(.78,.96),(.80,.945),(.82,.952),(.90,.915),(.955,.87))
    return [(rim+h*a,half*b) for a,b in k]

def tyre(to,material,R,width,rim,pitches=68,lettering=(),letters=None,seed=0):
    """Four rain grooves, cut shoulder blocks and sipes. lettering: (words, angle in degrees, size, radius share)."""
    half=width/2;side=_sidewall(R,half,rim);tread=half*.80;g=.0036;deep=.0068
    lands=[-tread,-tread*.52,-tread*.17,tread*.17,tread*.52,tread];pts=[]   # (x, depth, kind)
    crown=lambda x:.0045*(abs(x)/tread)**2.4
    for i in range(5):
        a,b=lands[i],lands[i+1];lo=a+(g if i else 0);hi=b-(g if i<4 else 0);shoulder=i in(0,4)
        for t in(0,.08,.5,.92,1):x=lo+(hi-lo)*t;pts.append((x,crown(x)+(.0009 if t in(0,1) and not(i==0 and t==0) and not(i==4 and t==1) else 0),'s' if shoulder else 'c%d'%(i%2)))
        if i<4:pts+=[(b-g*.72,deep,'g'),(b+g*.72,deep,'g')]
    profile=[(side[-1][0],-side[-1][1],0,'w')]+[(R,x,d,k) for x,d,k in pts]+[(side[-1][0],side[-1][1],0,'w')]
    steps=((0.,0),(.05,1),(.19,1),(.24,0),(.65,2),(.70,2),(.73,0));n=len(steps)*pitches;v=[]
    for j in range(n):
        s,cut=steps[j%len(steps)];base=(j//len(steps)+s)/pitches*TAU
        for r,x,d,k in profile:
            a=base+(0 if k=='w' else (.75 if abs(x)>tread*.52 else .45)*x/R*(1 if x>0 else -1))
            if k=='s' and cut:d=max(d,.0052 if cut==1 else .0018)
            elif k in('c0','c1') and cut==(2 if k=='c0' else 1):d=max(d,.0030)
            v.append((x,(r-d)*math.cos(a),(r-d)*math.sin(a)))
    def skin(name,v,m,n,limit):
        o=S.mesh(name,v,[(j*m+i,(j+1)%n*m+i,(j+1)%n*m+i+1,j*m+i+1) for j in range(n) for i in range(m-1)],material,to,limit,.5);b=bmesh.new();b.from_mesh(o.data)
        for f in b.faces:
            c=f.calc_center_median()
            if f.normal.dot(Vector((c.x*.5,c.y,c.z))-Vector((0,c.y,c.z)).normalized()*(rim*1.05))<0:f.normal_flip()
        b.to_mesh(o.data);b.free();return o
    o=skin('Tread',v,len(profile),n,28.)
    for sign in(1,-1):skin('Wall',[(sign*x,r*math.cos(TAU*j/112),r*math.sin(TAU*j/112)) for j in range(112) for r,x in side],len(side),112,24.)
    table=sorted((r,x) for r,x in side)
    def wall(r):
        for (a,x),(c,y) in zip(table,table[1:]):
            if a<=r<=c:return x+(y-x)*(r-a)/(c-a)
        return table[-1][1]
    for words,angle,size,share in lettering:
        t=S.text(to,letters or material,words,size,depth=.0006,name='Sidewall',bold=.0002,detail=1);r0=rim+(R-rim)*share;wide=t.scale.y
        b=bmesh.new();b.from_mesh(t.data);bmesh.ops.triangulate(b,faces=b.faces);bmesh.ops.subdivide_edges(b,edges=[e for e in b.edges if e.calc_length()>.008],cuts=1)
        for p in b.verts:
            u,w,h=-p.co.y*wide,p.co.z,-p.co.x;a=math.radians(angle)-u/r0;r=r0+w;p.co=(wall(r)+h+.0002,r*math.cos(a+math.pi/2),r*math.sin(a+math.pi/2))
        b.normal_update();b.to_mesh(t.data);b.free();t.scale=(1,1,1);t.location=(0,0,0)
        if sum(p.normal.x*p.area for p in t.data.polygons)<0:t.data.flip_normals()
    return o

def barrel(to,material,rim,width,lip=.012,face=None):
    """The rim's outer lip, drop well and inner flange. face is the x of the outer lip's edge."""
    h=width*.5*.82;x=face or h+.006;S.turned(to,material,[(rim-.012,-h),(rim+.004,-h-.002),(rim+.008,-h-.006),(rim+.008,-h-.010),(rim+.002,-h-.011),(rim-.016,-h-.006),(rim-.020,-h+.01),(rim-.034,-h+.05),(rim-.034,x-.055),(rim-.022,x-.030),(rim-.016,x-.012),(rim-lip,x-.001),(rim-lip+.003,x+.0025),(rim+.004,x+.003),(rim+.0085,x),(rim+.0085,x-.005),(rim+.003,x-.007),(rim-.002,x-.016)],seg=96,name='Barrel',smooth=30.)

def spokes(to,material,stations,count,start=0.,seg=5,name='Spoke',mirror=False,square=3.2):
    """Cast spokes. stations: (radius, half width, front x, depth, sideways offset). The front is softly crowned."""
    n=4*seg;fine=[]
    for a,b in zip(stations,stations[1:]):fine+=[tuple(a[i]+(b[i]-a[i])*t for i in range(5)) for t in(0,.34,.67)]
    fine.append(stations[-1]);smooth=[tuple(sum(fine[min(max(i+d,0),len(fine)-1)][k]*w for d,w in((-1,.25),(0,.5),(1,.25))) for k in range(5)) for i in range(len(fine))]
    for k in range(count):
        a0=start+k*TAU/count;rings=[]
        for r,w,x,d,off in smooth:
            ringp=[]
            for j in range(n):
                t=TAU*j/n;c,s=math.cos(t),math.sin(t);u=math.copysign(abs(c)**(2/square),c)*w;q=math.copysign(abs(s)**(2/square),s);h=x-d/2+q*d/2-(.0022*(u/w)**2 if q>0 else 0)
                y=u+off*(-1 if mirror else 1);rr=r;ringp.append((h,rr*math.cos(a0)-y*math.sin(a0),rr*math.sin(a0)+y*math.cos(a0)))
            rings.append(ringp)
        S.loft(to,material,rings,name,smooth=48.)

def face(to,material,outer,windows,thick,dish,bevel=.003,name='WheelFace',edge=.011):
    """A one-piece cast face: a disc with windows cut out, softened edges, bent to dish(radius)."""
    ringp=[(outer*math.cos(TAU*k/160),outer*math.sin(TAU*k/160)) for k in range(160)];o=S.slab(to,material,ringp,thick,bevel=bevel,holes=windows,name=name,seg=3)
    b=bmesh.new();b.from_mesh(o.data);bmesh.ops.triangulate(b,faces=b.faces)
    for _ in range(4):
        long=[e for e in b.edges if e.calc_length()>edge]
        if not long:break
        bmesh.ops.subdivide_edges(b,edges=long,cuts=1);bmesh.ops.triangulate(b,faces=b.faces)
    for v in b.verts:h=-v.co.x;y,z=-v.co.y,v.co.z;v.co=(h+dish(math.hypot(y,z)),y,z)
    b.normal_update();b.to_mesh(o.data);b.free();m=o.data
    if sum(p.normal.x*p.area for p in m.polygons if p.center.x>dish(.1))<0:m.flip_normals()
    q=S.finish(m,name,material,to,34.);bpy.data.objects.remove(o);return q

def bolts(to,material,dark,r,x,count=5,start=0.,size=.0085,sink=.006):
    """Wheel bolts sunk in dark seats."""
    for k in range(count):
        a=start+k*TAU/count;at=(x,r*math.cos(a),r*math.sin(a));S.disc(to,dark,at,size*1.55,.0016,turn=(0,0,math.pi),seg=28);S.turned(to,material,[(0,sink),(size*.55,sink),(size*.8,sink-.0012),(size*.86,sink-.003),(size*.95,0)],at,seg=6,smooth=10.)

def brake_disc(to,steel,hat,r,thick=.022,x=-.012,holes=0,dark=None):
    """Vented disc with worn faces and its hat."""
    S.turned(to,steel,[(r*.58,x-thick/2),(r-.001,x-thick/2),(r,x-thick/2+.001),(r,x-thick*.18),(r-.006,x-thick*.16),(r-.006,x+thick*.16),(r,x+thick*.18),(r,x+thick/2-.001),(r-.001,x+thick/2),(r*.62,x+thick/2)],seg=96,name='Disc')
    S.turned(to,hat,[(r*.62,x+thick/2-.0005),(r*.60,x+thick/2+.002),(r*.585,x+.030),(r*.56,x+.034),(0,x+.034)],seg=64,name='Hat')
    for k in range(40):   # cooling vanes seen in the gap
        a=k*TAU/40;S.box(to,hat,(x,(r-.012)*math.cos(a),(r-.012)*math.sin(a)),(thick*.34,.016,.003),0,turn=(a,0,0),name='Vane')

def caliper(to,material,dark,hub,r,left,back=False,x=-.012,size=1.,bridge=None):
    """Floating caliper fixed to the car, behind the axle at the front. hub is the wheel centre."""
    s=1 if left else -1;g=S.group(to,at=hub,turn=(0,0,math.pi/2*s));side=-1 if back else 1     # +X outward, local +Y is -forward on the left
    lean=math.radians(12);y=-s*side*-1
    c=S.group(g,turn=(0,0,0));arc=math.radians(27)*size;mid=math.pi/2 if y>0 else -math.pi/2
    def band(mat,r0,r1,x0,x1,a,bev=.004,name='Caliper'):
        k=10;out=[]
        for rr,sg in((r1,1),(r0,-1)):out+=[(-(rr*math.sin(a*(2*i/k-1)*sg)),rr*math.cos(a*(2*i/k-1)*sg)) for i in range(k+1)]
        o=S.slab(c,mat,out,x1-x0,bevel=bev,name=name);o.rotation_euler=(mid*-1+lean*(1 if y>0 else -1),0,0);o.location=((x0+x1)/2,0,0);return o
    band(material,r*.66,r*1.10,x+.016,x+.042,arc);band(material,r*1.02,r*1.12,x-.030,x+.040,arc*.72);band(material,r*.62,r*1.08,x-.058,x-.016,arc*.80);band(dark,r*.70,r*1.0,x-.015,x+.015,arc*1.1,.001,'Pads')
    return c
