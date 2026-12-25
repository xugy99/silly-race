"""Cockpit parts for the road cars: seats, soft panels, dials, vents, wheel rim, door cards, linings."""
import math,sys
import bmesh,bpy
import numpy as np
from mathutils import Vector
import kit,road_body as B,road_shapes as S,road_trim as T
TAU=math.tau

def mazda_mark(to,material,at,r,turn=(0,0,0)):
    """The winged M in its oval."""
    g=S.group(to,at,turn);S.tube(g,material,[(0,r*1.12*math.cos(TAU*k/28),r*.92*math.sin(TAU*k/28)) for k in range(28)],r*.105,8,2,True,name='Oval')
    wing=[(-1.0,.30),(-.80,.42),(-.45,.36),(-.18,.10),(0,-.32),(.18,.10),(.45,.36),(.80,.42),(1.0,.30)]
    S.tube(g,material,[(0,-u*r,v*r) for u,v in wing],lambda t:r*(.07+.10*abs(math.sin(TAU*t))),8,5,name='Wing');return g

def _spline(rows,n):
    """Natural cubic through rows (k,...) resampled to n; repeated points make a sharp edge."""
    p=np.asarray(rows,float);d=np.linalg.norm(np.diff(p,axis=0).reshape(len(p)-1,-1),axis=1)/max(1,np.sqrt(p[0].size/3));out=[];start=0;stops=[i for i in range(len(d)) if d[i]<1e-6]+[len(d)];total=d.sum()
    for stop in stops:
        q=p[start:stop+1];t=np.concatenate([[0],np.cumsum(d[start:stop])]);m=max(2,int(round(n*t[-1]/total)));x=np.linspace(0,t[-1],m+1);r=B.cubic(t,q,x) if len(q)>2 else q[0]+(q[-1]-q[0])*(x/t[-1]).reshape((-1,)+(1,)*(q.ndim-1));out.append(r if not out else r);start=stop+1
    return np.concatenate(out)

def panel(to,material,rows,n=40,m=40,name='Panel',face=(-1,0,.4),smooth=42.,uv=1.,thick=0.):
    """Smooth surface through a net of points. rows: list of rows; face: rough direction it should look."""
    g=_spline(np.array(rows,float),n);g=_spline(g.transpose(1,0,2),m).transpose(1,0,2);a,b=g.shape[:2];i=np.arange(a-1)[:,None];j=np.arange(b-1)[None];p=i*b+j;f=np.stack([p,p+1,p+b+1,p+b],-1).reshape(-1,4);v=g.reshape(-1,3);nrm=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,3]]-v[f[:,0]]).sum(0)
    if nrm@np.array(face)<0:f=f[:,::-1]
    o=S.mesh(name,v.tolist(),f.tolist(),material,to,smooth,uv)
    if thick:m_=o.modifiers.new('thick','SOLIDIFY');m_.thickness=thick;m_.offset=-1
    return o

def cushion(to,mats,path,width,bolster,insert,thick,name='Seat',split=(),flat=.88,groove=.006,crown=.012,seg=88):
    """A seat back or base. path(t)->(centre point, outward normal); the rest are functions of t in 0..1.
    mats: (insert, bolster, piping, back). split: (t from, t to, material) bands of the insert."""
    rows=46;N=seg;pts=[];ts=np.linspace(0,1,rows)
    ends=lambda t:min(1,min(t,1-t)*16+.0)**.5
    for t in ts:
        p,n=path(t);w,b,c,d=width(t),bolster(t),insert(t),thick(t);e=ends(t);ring=[]
        for k in range(N):
            u=-1+2*k/(N-1);a=abs(u);q=min(1,max(0,(a-c)/(flat-c)));lift=b*q*q*(3-2*q);roll=max(0,(a-flat)/(1-flat));front=(lift+crown*(1-min(1,a/c)**2))*(1-roll**2)-d*.5*roll**2-groove*math.exp(-((a-c)/.022)**2)-(1-e)*d*.45
            ring.append((np.array(p)+np.array(n)*front)+np.array([0,1,0])*w*u*(1-.05*(1-e)))
        for k in range(1,14):
            u=1-2*k/14;ring.append(np.array(p)-np.array(n)*(d*(.5+.5*(1-u**4))*(.55+.45*e))+np.array([0,1,0])*w*u*.97)
        pts.append(ring)
    v=[tuple(q) for r in pts for q in r];M=len(pts[0]);groups={}
    for i in range(rows-1):
        for k in range(M):
            u=abs(-1+2*(k+.5)/(N-1)) if k<N-1 else 2;t=(ts[i]+ts[i+1])/2;mat=mats[3] if u>1 else mats[1] if u>insert(t) else next((m for a,b,m in split if a<=t<b),mats[0]);groups.setdefault(mat.name,(mat,[]))[1].append((i*M+k,i*M+(k+1)%M,(i+1)*M+(k+1)%M,(i+1)*M+k))
    for i in(0,rows-1):groups[mats[3].name][1].append(tuple(i*M+k for k in range(M))[::1 if i else -1])
    whole=bpy.data.meshes.new('t');whole.from_pydata(v,[],[f for _,fs in groups.values() for f in fs]);b=bmesh.new();b.from_mesh(whole);S.outward(b);b.normal_update();b.faces.ensure_lookup_table();normals=[tuple(q.normal) for q in b.verts];b.verts.ensure_lookup_table();index=0;made=[]
    for mat,fs in groups.values():
        order=[tuple(q.index for q in b.faces[index+j].verts) for j in range(len(fs))];index+=len(fs);used=sorted({i for f in order for i in f});at={i:j for j,i in enumerate(used)};o=S.mesh(name,[v[i] for i in used],[tuple(at[i] for i in f) for f in order],mat,to,60.);o.data.normals_split_custom_set_from_vertices([normals[i] for i in used]);made.append(o)
    b.free();bpy.data.meshes.remove(whole);line=lambda u,lift=0.,t0=.03,t1=.97:[tuple(np.array(pts[int(round(t*(rows-1)))][int(round((u(t)+1)/2*(N-1)))])+np.array(path(t)[1])*lift) for t in np.linspace(t0,t1,34)]
    return made,line

def piping(to,material,points,r=.0022,name='Piping'):return S.tube(to,material,points,r,8,2,name=name)

def stitches(to,material,points,pitch=.0075,length=.0048,r=.00055,lift=None,name='Stitches'):
    """A row of short thread stitches along a path of points."""
    p=[Vector(q) for q in points];d=[0.]
    for a,b in zip(p,p[1:]):d.append(d[-1]+(b-a).length)
    def at(s):
        i=min(max(np.searchsorted(d,s)-1,0),len(p)-2);return p[i].lerp(p[i+1],(s-d[i])/max(d[i+1]-d[i],1e-9))
    v=[];f=[];s=pitch/2
    while s+length<d[-1]:
        a,b=at(s),at(s+length);t=(b-a).normalized();side=t.cross(Vector((.3,.2,.93))).normalized();up=side.cross(t);k=len(v)
        for q,e in((a,.55),(a.lerp(b,.25),1),(a.lerp(b,.75),1),(b,.55)):v+=[q+side*r*e,q+up*r*e*1.3,q-side*r*e,q-up*r*e]
        f+=[(k+4*i+j,k+4*i+(j+1)%4,k+4*i+4+(j+1)%4,k+4*i+4+j) for i in range(3) for j in range(4)]+[(k+3,k+2,k+1,k),(k+12,k+13,k+14,k+15)];s+=pitch
    o=S.mesh(name,v,f,material,to,80.);b=bmesh.new();b.from_mesh(o.data);S.outward(b);b.to_mesh(o.data);b.free();return o

class Dial:
    """Round instrument lying in a plane that faces -X. Angles in degrees, clockwise from the top."""
    def __init__(self,to,at,r,turn=(0,0,0)):self.g=S.group(to,at,turn,'Dial');self.r=r
    def spot(self,share,deg):a=math.radians(deg);return (self.r*share*math.sin(a),self.r*share*math.cos(a))
    def ticks(self,mat,values,start,end,share=.96,long=.10,wide=.018,depth=.0004,lift=.0004):
        v=[];f=[]
        for k in range(values):
            a=math.radians(start+(end-start)*k/(values-1));u,w=math.sin(a),math.cos(a);h=self.r*wide/2;i=len(v)
            for rr in(share,share-long):
                for e in(-1,1):v.append((-lift,-(self.r*rr*u+e*h*w),self.r*rr*w-e*h*u))
            f.append((i,i+1,i+3,i+2))
        o=S.mesh('Ticks',v,f,mat,self.g,None);
        if o.data.polygons[0].normal.x>0:o.data.flip_normals()
    def numbers(self,mat,words,start,end,share=.72,size=.14,lift=.0005,**k):
        for i,w in enumerate(words):
            if not w:continue
            x,z=self.spot(share,start+(end-start)*i/(len(words)-1));S.text(self.g,mat,w,self.r*size,at=(-lift,-x,z),depth=.0003,detail=2,**k)
    def needle(self,mat,cap,deg,tail=.18,length=.86,wide=.035,lift=.004):
        a=math.radians(deg);S.slab(self.g,mat,[(-self.r*wide,-self.r*tail),(self.r*wide,-self.r*tail),(self.r*wide*.35,self.r*length),(-self.r*wide*.35,self.r*length)],.0012,at=(-lift,0,0),turn=(a,0,0),bevel=.0003)
        if cap:S.disc(self.g,cap,(-lift-.001,0,0),self.r*.13,.006)
    def live(self,mat,cap,shows,start,end,top,**k):
        """Needle that the game turns: drawn at zero, sweeping from start to end degrees at the reading top."""
        face=self.g;self.g=kit.needle_root(shows,face,end-start,top)
        try:self.needle(mat,cap,start,**k)
        finally:self.g=face
    def arc(self,mat,a0,a1,share,wide,lift=.0003):
        n=max(8,int(abs(a1-a0)/4));o=[self.spot(share,a0+(a1-a0)*i/n) for i in range(n+1)]+[self.spot(share-wide,a1+(a0-a1)*i/n) for i in range(n+1)];S.slab(self.g,mat,o,.0002,at=(-lift,0,0),bevel=.00002,name='Arc')

SAMPLE={'gear':'4','speed':'142','lap':'2','last':'1:08.792','best':'1:08.792','place':'3/8','delta':'-0.21'}
def readout(out,face,shows,at,size,sample=None):
    """Live figure written by the game on a face that looks along its own -X. Previews show a sample of the same size; the export has none."""
    bpy.context.view_layer.update();M=face.matrix_world;p=M@Vector(at);n=(M.to_3x3()@Vector((-1,0,0))).normalized()
    out.append({'shows':shows,'at':[p.x*100,-p.y*100,p.z*100],'pitch':math.degrees(math.asin(n.z)),'yaw':math.degrees(math.asin(n.y)),'size':size})
    if sample and 'export' not in sys.argv:S.text(face,sample,SAMPLE[shows],size*.0072,at=at,depth=.0001)

def rim(to,leather,thread,r=.170,tube=.0165,flat=0.,thumb=.0035,accent=None,name='Rim'):
    """Leather steering-wheel rim around local X, with grips at ten and two, an optional flat bottom and inner stitching."""
    n=144;k=20;v=[];inner=[];path=[]
    for i in range(n):
        a=TAU*i/n;c,s=math.sin(a),math.cos(a);z=r*s;y=r*c
        if flat and z<-r*(1-flat):z=-r*(1-flat)-(abs(z)-r*(1-flat))*.12
        path.append(Vector((0,y,z)))
    for _ in range(3):path=[(path[i-1]+path[i]*2+path[(i+1)%n])/4 for i in range(n)]
    for i,p in enumerate(path):
        t=(path[(i+1)%n]-path[i-1]).normalized();o=t.cross(Vector((1,0,0)));o=o if o.dot(p)>0 else -o;deg=abs((i*360/n+180)%360-180);g=thumb*math.exp(-((deg-62)/13)**2);R=tube+g*.5
        for j in range(k):
            a=TAU*j/k;v.append(p+o*(R*.93*math.cos(a)-g*.6*(math.cos(a)<0))+Vector((1,0,0))*(R*1.04*math.sin(a)))
        inner.append(p-o*(R*.93+g*.6))
    o=S.mesh(name,v,[(i*k+j,i*k+(j+1)%k,(i+1)%n*k+(j+1)%k,(i+1)%n*k+j) for i in range(n) for j in range(k)],leather,to,70.);b=bmesh.new();b.from_mesh(o.data);S.outward(b);b.to_mesh(o.data);b.free();loop=inner+inner[:1]
    for off,lean in((-.0022,1),(.0022,-1)):stitches(to,thread,[p+Vector((off,0,0)) for p in loop],.0062,.0042,.0006)
    S.tube(to,accent or leather,[p*1.001 for p in inner[::2]],.0009,6,1,True,name='Seam');return path

def outside_copy(root,material_map,body):
    """Copies the wheel onto the body for outside views. material_map names stand-in materials that the cockpit hides."""
    for o in list(root.children_recursive):
        if o.type!='MESH' or 'Stitch' in o.name:continue
        c=o.copy();c.data=o.data.copy();bpy.context.scene.collection.objects.link(c);c.parent=None;bpy.context.view_layer.update();c.matrix_world=o.matrix_world;c.parent=body;name=c.data.materials[0].name;c.data.materials[0]=material_map(name)

def slot_vent(to,frame,blade,dark,at,w,h,turn=(0,0,0),blades=3,bright=None,tab=True,deep=.040):
    """Rectangular air vent: deep dark box, slim blades, optional bright line and thumb tab."""
    g=S.group(to,at,turn,'Vent');o=S.rounded_outline(w,h,min(h*.3,.006));i=S.rounded_outline(w-.007,h-.007,min(h*.25,.004));S.slab(g,frame,o,.012,at=(.002,0,0),bevel=.0012,holes=(i,));S.slab(g,dark,i,.002,at=(deep,0,0));S.loft(g,dark,[[(x,-a,b) for a,b in i] for x in(.0,deep)],'Duct',False)
    for k in range(blades):z=(k-(blades-1)/2)*(h-.008)/blades;S.box(g,blade,(min(.010,deep*.45),0,z),(min(.017,deep*.7),w-.008,.0022),.0008,(0,.10,0),name='Blade')
    for y in np.linspace(-w/2+.02,w/2-.02,max(2,int(w/.022))):S.box(g,dark,(deep*.65,y,0),(deep*.35,.0018,h-.008),.0005,name='Fin')
    if bright:S.box(g,bright,(.0035,0,0),(.004,w-.012,.0022),.0007,name='Line')
    if tab:S.box(g,frame,(.002,0,0),(.012,.016,min(.010,h*.5)),.0015,name='Tab')
    return g

def round_vent(to,frame,blade,dark,at,r,turn=(0,0,0),deep=.04):
    g=S.group(to,at,turn,'Vent');S.ring(g,frame,(0,0,0),r,r*.10,seg=56);S.turned(g,dark,[(r*.93,0),(r*.9,deep),(0,deep)],seg=40)
    for k in range(-2,3):h=k*r*.34;w=2*math.sqrt(max(0,(r*.9)**2-h*h));S.box(g,blade,(.008,0,h),(.016,w,.0022),.0008,(0,.15,0),name='Blade')
    S.box(g,blade,(.004,0,0),(.010,.010,r*1.5),.002);return g

def knob(to,body,ring,mark,at,r,depth=.018,turn=(0,0,0),ribs=0,deg=0):
    g=S.group(to,at,turn,'Knob');S.turned(g,body,[(0,-depth),(r*.80,-depth),(r*.90,-depth+.0015),(r*.96,-.002),(r,0)],seg=48)
    if ring:S.ring(g,ring,(-.0015,0,0),r*1.05,r*.07,seg=48,sides=8)
    a=math.radians(deg);S.box(g,mark,(-depth-.0002,-r*.55*math.sin(a),r*.55*math.cos(a)),(.0008,r*.09,r*.42),.0002,(a,0,0));return g

def key(to,cap,mark,at,w,h,word='',turn=(0,0,0),depth=.006,size=None,r=.0015):
    """Push button with a printed word or sign."""
    g=S.group(to,at,turn,'Key');S.slab(g,cap,S.rounded_outline(w,h,r),depth,bevel=min(.0008,r*.8))
    if word:S.text(g,mark,word,size or h*.42,at=(-depth/2-.0001,0,0),depth=.0002,name='Print')
    return g

def lining(to,material,whole,cuts,low=.955,depth=.026,name='Lining',x=(-1.75,1.05),faces=1):
    """Roof lining and pillar trims from the outer skin, open at the windows. cuts: regions to leave out."""
    sheet=B.cut(whole,lambda s:np.maximum(low-s.v[:,2],np.maximum(x[0]-s.v[:,0],s.v[:,0]-x[1])))[0]
    for c in cuts:sheet=B.cut(sheet,c)[1]
    i=T.inner_shell(sheet,depth);e=B.loops(sheet);k=len(i.v);v=np.concatenate([i.v,sheet.v-sheet.normals()*.006]);f=np.concatenate([i.f,np.stack([e[:,0],e[:,1],e[:,1]+k],1),np.stack([e[:,0],e[:,1]+k,e[:,0]+k],1)]);return B.solid(B.Sheet(v,f).tidy(),name,material,to,50.)

def door_card(to,mats,skin,left,x0,x1,z0,z1,offset,name='DoorCard',split=(),nx=70,nz=80,uv=1.):
    """Trim panel shaped by offset(x,z) from the outer skin. mats[0] is the base; split: (test(x,z), material)."""
    s=1 if left else -1;v=[];zs=np.linspace(z0,z1,nz);xs=np.linspace(x0,x1,nx)
    for x in xs:
        for z in zs:p,_=skin.side(x,z,left);v.append((x,p.y-s*offset(x,z),z))
    groups={}
    for i in range(nx-1):
        for j in range(nz-1):
            x,z=(xs[i]+xs[i+1])/2,(zs[j]+zs[j+1])/2;m=next((q for test,q in split if test(x,z)),mats[0]);q=(i*nz+j,(i+1)*nz+j,(i+1)*nz+j+1,i*nz+j+1);groups.setdefault(m.name,(m,[]))[1].append(q[::-1] if left else q)
    for m,fs in groups.values():
        used=sorted({i for f in fs for i in f});at={i:j for j,i in enumerate(used)};o=S.mesh(name,[v[i] for i in used],[tuple(at[i] for i in f) for f in fs],m,to,45.,uv)
        if sum(p.normal.y*p.area for p in o.data.polygons)*s>0:o.data.flip_normals()

def pedals(to,rubber,metal,dark,x,y,z,automatic=True):
    """Brake and accelerator with rubber pads, and the foot rest."""
    for dy,w,h,lift in(((.0,.105,.052,.0),(-.125,.050,.125,-.01)) if automatic else((.075,.062,.055,0),(-.02,.062,.055,0),(-.125,.050,.125,-.01))):
        g=S.group(to,(x,y+dy,z+lift),(0,.62,0));S.slab(g,metal,S.rounded_outline(w,h,.008),.005,bevel=.001);
        for k in range(3 if h<.1 else 6):S.box(g,rubber,(-.004,0,(k-(1 if h<.1 else 2.5))*.017),(.004,w*.78,.008),.0015)
        S.tube(to,dark,[(x+.01,y+dy,z+lift+h*.2),(x+.10,y+dy,z+.16),(x+.12,y+dy,z+.26)],.008,8,4)
    S.box(to,rubber,(x+.03,y+.17,z-.01),(.012,.085,.20),.004,(0,.75,0))
