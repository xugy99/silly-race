"""Hard-edged building blocks for the night circuits: boxes, extrusions, lattices and flat walls with depth."""
import math
from mesh_glb import Mesh

class Parts:
    """One object made of several material slots. Local axes: +X is the front, Z is up, metres."""
    def __init__(self,g,name,extra=0):self.g=g;self.name=name;self.m={};self.extra=extra;self.move=None
    def __call__(self,slot):
        if slot not in self.m:self.m[slot]=Mesh(slot,self.g.material(slot,(.5,.5,.5),.6))
        return self.m[slot]
    def emit(self):
        self.g.mesh(self.name,list(self.m.values()));return sum(len(m.tr)//3 for m in self.m.values())
    def face(self,slot,corners,uv=None,*extra):
        """Counter-clockwise from outside. uv defaults to metres along the first and last edge."""
        m=self(slot);a,b,c,d=corners
        if uv is None:
            w,h=math.dist(a,b),math.dist(a,d);uv=((0,0),(w,0),(w,h),(0,h))
        extra=extra+((0.,0.),)*(self.extra-len(extra))
        if self.move:corners=[self.move(p) for p in corners]
        m.quad(*(m.v(p,t,*extra) for p,t in zip(corners,uv)))
    def box(self,slot,lo,hi,skip='',*extra):
        """Axis box from lo to hi. skip: faces to leave out, from the letters x X y Y z Z (small letter: minus side)."""
        (a,b,c),(d,e,f)=lo,hi
        for key,q in (('Z',((a,b,f),(d,b,f),(d,e,f),(a,e,f))),('z',((a,e,c),(d,e,c),(d,b,c),(a,b,c))),('x',((a,e,c),(a,b,c),(a,b,f),(a,e,f))),
            ('X',((d,b,c),(d,e,c),(d,e,f),(d,b,f))),('y',((a,b,c),(d,b,c),(d,b,f),(a,b,f))),('Y',((d,e,c),(a,e,c),(a,e,f),(d,e,f)))):
            if key not in skip:self.face(slot,q,None,*extra)
    def soft_box(self,slot,lo,hi,bevel=.02,*extra):
        """Box with bevelled vertical and top edges, for things seen from close by."""
        (a,b,c),(d,e,f)=lo,hi;k=min(bevel,(d-a)*.45,(e-b)*.45,(f-c)*.45)
        ring=lambda s,z:[(a+s,b,z),(d-s,b,z),(d,b+s,z),(d,e-s,z),(d-s,e,z),(a+s,e,z),(a,e-s,z),(a,b+s,z)]
        low,high=ring(k,c),ring(k,f-k);top=[(min(max(x,a+k),d-k),min(max(y,b+k),e-k),f) for x,y,_ in high]
        for i in range(8):
            j=(i+1)%8;self.face(slot,(low[i],low[j],high[j],high[i]),None,*extra);self.face(slot,(high[i],high[j],top[j],top[i]),None,*extra)
        self.face(slot,((a+k,b+k,f),(d-k,b+k,f),(d-k,e-k,f),(a+k,e-k,f)),None,*extra)
    def tube(self,slot,a,b,r1,r2=None,sides=8,*extra):
        m=self(slot);k=len(m.p);m.tube(a,b,r1,r1 if r2 is None else r2,sides)
        if self.move:m.p[k:]=[self.move(p) for p in m.p[k:]]
        if self.extra:m.extra[k:]=[extra+((0.,0.),)*(self.extra-len(extra))]*(len(m.p)-k)
    def path(self,slot,points,r,sides=8):
        for a,b in zip(points,points[1:]):self.tube(slot,a,b,r,r,sides)
    def lathe(self,slot,profile,sides=24,centre=(0.,0.)):
        """Turned shape from (radius, z) pairs, listed from bottom to top."""
        m=self(slot);k=len(m.p);x,y=centre;run=0.;row=sides+1
        for n,(r,z) in enumerate(profile):
            if n:run+=math.dist(profile[n-1],(r,z))
            for i in range(row):
                t=math.tau*i/sides;p=(x+r*math.cos(t),y+r*math.sin(t),z);m.v(self.move(p) if self.move else p,(t*max(r,.01),run),*(((0.,0.),)*self.extra))
        for n in range(len(profile)-1):
            for i in range(sides):a=k+n*row+i;m.quad(a,a+1,a+row+1,a+row)
    def lattice(self,slot,a,b,half,bay,chord=.05,brace=.03,sides=6):
        """Square truss along a line: four chords with zig-zag bracing on each face."""
        axis=[q-p for p,q in zip(a,b)];length=math.hypot(*axis);axis=[v/length for v in axis]
        u=(1.,0.,0.) if abs(axis[2])>.9 else (-axis[1],axis[0],0.);n=math.hypot(*u);u=[v/n for v in u];w=[axis[1]*u[2]-axis[2]*u[1],axis[2]*u[0]-axis[0]*u[2],axis[0]*u[1]-axis[1]*u[0]]
        at=lambda t,p,q:tuple(a[k]+axis[k]*t+u[k]*p*half+w[k]*q*half for k in range(3));corners=((-1,-1),(1,-1),(1,1),(-1,1));count=max(1,round(length/bay));step=length/count
        for c in corners:self.tube(slot,at(0,*c),at(length,*c),chord,chord,sides)
        for k in range(count):
            for e in range(4):
                p,q=corners[e],corners[(e+1)%4]
                if (k+e)%2:p,q=q,p
                self.tube(slot,at(k*step,*p),at((k+1)*step,*q),brace,brace,5);self.tube(slot,at(k*step,*corners[e]),at(k*step,*corners[(e+1)%4]),brace,brace,5)

class Wall:
    """A vertical side of a building. u runs along it, out points away from it; uv is always (u, z) in metres."""
    def __init__(self,parts,normal,distance):
        self.p=parts;self.n=normal;self.t=(-normal[1],normal[0]);self.d=distance
    def at(self,u,z,out=0.):
        k=self.d+out;return (self.n[0]*k+self.t[0]*u,self.n[1]*k+self.t[1]*u,z)
    def rect(self,slot,u0,u1,z0,z1,out=0.,uv=None,*extra):
        self.p.face(slot,(self.at(u0,z0,out),self.at(u1,z0,out),self.at(u1,z1,out),self.at(u0,z1,out)),uv or ((u0,z0),(u1,z0),(u1,z1),(u0,z1)),*extra)
    def sign(self,slot,u0,u1,z0,z1,out,cell,*extra):
        """Atlas picture; the reader faces the wall, so his right is towards smaller u in Unreal's left-handed space."""
        a,b,c,d=cell;self.rect(slot,u0,u1,z0,z1,out,((c,d),(a,d),(a,b),(c,b)),*extra)
    def block(self,slot,u0,u1,z0,z1,out0,out1,ends=True,caps=True,*extra):
        """Raised bar on the wall: front, both ends, top and bottom."""
        self.rect(slot,u0,u1,z0,z1,out1,None,*extra);A=self.at
        if ends:
            self.p.face(slot,(A(u0,z0,out0),A(u0,z0,out1),A(u0,z1,out1),A(u0,z1,out0)),((out0,z0),(out1,z0),(out1,z1),(out0,z1)),*extra)
            self.p.face(slot,(A(u1,z0,out1),A(u1,z0,out0),A(u1,z1,out0),A(u1,z1,out1)),((out1,z0),(out0,z0),(out0,z1),(out1,z1)),*extra)
        if caps:
            self.p.face(slot,(A(u0,z1,out1),A(u1,z1,out1),A(u1,z1,out0),A(u0,z1,out0)),((u0,out1),(u1,out1),(u1,out0),(u0,out0)),*extra)
            self.p.face(slot,(A(u0,z0,out0),A(u1,z0,out0),A(u1,z0,out1),A(u0,z0,out1)),((u0,out0),(u1,out0),(u1,out1),(u0,out1)),*extra)
    def reveal(self,slot,u0,u1,z0,z1,depth,base=0.):
        """Inner sides of an opening cut into the wall."""
        A=self.at;i,o=base-depth,base
        for q in ((A(u0,z0,o),A(u0,z0,i),A(u0,z1,i),A(u0,z1,o)),(A(u1,z0,i),A(u1,z0,o),A(u1,z1,o),A(u1,z1,i)),(A(u0,z0,o),A(u1,z0,o),A(u1,z0,i),A(u0,z0,i)),(A(u0,z1,i),A(u1,z1,i),A(u1,z1,o),A(u0,z1,o))):self.p.face(slot,q)
    def glass(self,u0,u1,z0,z1,out,room,origin,kind,seed=0.,slot='Room'):
        """Window pane. room: size of one room behind it; origin: (u, z) where a room starts; kind: see M_Room."""
        a,b=origin;self.rect(slot,u0,u1,z0,z1,out,((u0-a,z0-b),(u1-a,z0-b),(u1-a,z1-b),(u0-a,z1-b)),room,(kind,seed))
