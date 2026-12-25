"""Geometry helpers for the hand-built cars: grids, tubes, turned parts, plates and lettering.

Every maker returns a mesh object parented to `into` (a car part such as Body). Units are metres,
+X nose, +Y left, +Z up. Paths and outlines are plain lists of points.
"""
import math
from pathlib import Path
import bmesh,bpy
from mathutils import Matrix,Quaternion,Vector

V=Vector
FONT=Path(bpy.utils.resource_path('LOCAL'))/'datafiles/fonts/Inter.woff2'

def part(name,at=(0,0,0)):
    """An empty that becomes one exported part."""
    o=bpy.data.objects.new(name,None);o.location=at;bpy.context.scene.collection.objects.link(o);return o

def mesh(name,verts,faces,mat,into=None,smooth=True,uvs=None,angle=40):
    """angle: edges sharper than this stay sharp while the rest is shaded smooth."""
    m=bpy.data.meshes.new(name);m.from_pydata([tuple(v) for v in verts],[],faces);m.validate();m.materials.append(mat)
    if uvs:
        layer=m.uv_layers.new(name='UVMap')
        for loop in m.loops:layer.data[loop.index].uv=uvs[loop.vertex_index]
    o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o)
    if smooth:m.shade_smooth()
    if smooth and angle:m.set_sharp_from_angle(angle=math.radians(angle))
    if into:o.parent=into
    return o

def from_bmesh(name,b,mat,into=None,angle=40):
    m=bpy.data.meshes.new(name);b.to_mesh(m);b.free();m.materials.append(mat);o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o)
    m.shade_smooth();m.set_sharp_from_angle(angle=math.radians(angle))
    if into:o.parent=into
    return o

def grid(name,rows,mat,into=None,around=False,along=False,flip=False,angle=40,caps=False):
    """Skin over rows of points. around closes each row; along joins the last row to the first."""
    r,c=len(rows),len(rows[0]);verts=[p for row in rows for p in row];faces=[]
    for i in range(r if along else r-1):
        for j in range(c if around else c-1):
            q=(i*c+j,i*c+(j+1)%c,((i+1)%r)*c+(j+1)%c,((i+1)%r)*c+j);faces.append(q[::-1] if flip else q)
    if caps:
        first=tuple(range(c));last=tuple((r-1)*c+j for j in range(c));faces+=[first if flip else first[::-1],last[::-1] if flip else last]
    uv=[(j/max(1,c-1),i/max(1,r-1)) for i in range(r) for j in range(c)];return mesh(name,verts,faces,mat,into,uvs=uv,angle=angle)

def curve(points,n,closed=False,power=.5):
    """Centripetal Catmull-Rom through the points, resampled to n evenly spaced points."""
    p=[V(q) for q in points];k=len(p)
    if k==2:return [p[0].lerp(p[1],i/(n-1)) for i in range(n)]
    get=(lambda i:p[i%k]) if closed else (lambda i:p[i] if 0<=i<k else (2*p[0]-p[1] if i<0 else 2*p[-1]-p[-2]))
    fine=[]
    for i in range(k if closed else k-1):
        a,b,c,d=get(i-1),get(i),get(i+1),get(i+2);t=[0.]
        for u,v in((a,b),(b,c),(c,d)):t.append(t[-1]+max(1e-6,(v-u).length)**power)
        for s in range(24):
            x=t[1]+(t[2]-t[1])*s/24;L=lambda u,v,i,j:u*((t[j]-x)/(t[j]-t[i]))+v*((x-t[i])/(t[j]-t[i]))
            A,B,C=L(a,b,0,1),L(b,c,1,2),L(c,d,2,3);fine.append(L(L(A,B,0,2),L(B,C,1,3),1,2))
    fine.append(get(0) if closed else p[-1]);return resample(fine,n,closed)

def resample(fine,n,closed=False):
    """n evenly spaced points on a polyline. A closed line must repeat its first point at the end."""
    walk=[0.]
    for a,b in zip(fine,fine[1:]):walk.append(walk[-1]+(b-a).length)
    out=[];j=0
    for i in range(n):
        s=walk[-1]*i/(n if closed else n-1)
        while j<len(walk)-2 and walk[j+1]<s:j+=1
        out.append(fine[j].lerp(fine[j+1],min(1,(s-walk[j])/max(1e-9,walk[j+1]-walk[j]))))
    return out

def frames(path,up=(0,0,1),closed=False):
    """(tangent, side, up) for each point, without twist."""
    n=len(path);out=[];normal=None
    for i in range(n):
        a=path[i-1] if i or closed else path[i];b=path[(i+1)%n] if i<n-1 or closed else path[i];t=(b-a).normalized()
        if normal is None:
            normal=V(up)-V(up).dot(t)*t
            if normal.length<1e-3:normal=V((1,0,0))-V((1,0,0)).dot(t)*t
        else:normal=normal-normal.dot(t)*t
        normal=normal.normalized();out.append((t,t.cross(normal).normalized(),normal))
    return out

def circle(n,a=1.,b=None,power=2.,start=0.):
    """Superellipse: power 2 is an ellipse, larger is boxier."""
    b=a if b is None else b;out=[]
    for i in range(n):
        t=start+2*math.pi*i/n;c,s=math.cos(t),math.sin(t);out.append((a*math.copysign(abs(c)**(2/power),c),b*math.copysign(abs(s)**(2/power),s)))
    return out

def tube(name,path,radius,mat,into=None,sides=16,section=None,closed=False,up=(0,0,1),caps=True,angle=40):
    """Sweep a round or given section (list of (side, up) points in metres) along a path. radius may be a function of 0..1."""
    f=frames(path,up,closed);rows=[]
    for i,(p,(t,s,u)) in enumerate(zip(path,f)):
        k=radius(i/(len(path)-1)) if callable(radius) else radius;shape=section or circle(sides);rows.append([p+s*(a*k)+u*(b*k) for a,b in shape])
    return grid(name,rows,mat,into,around=True,along=closed,caps=caps and not closed,angle=angle)

def lathe(name,profile,mat,into=None,n=96,at=(0,0,0),axis='Y',closed=False,angle=30):
    """Turn (radius, along) points about an axis through at."""
    rows=[];at=V(at)
    for i in range(n):
        a=2*math.pi*i/n;c,s=math.cos(a),math.sin(a)
        rows.append([at+V({'Y':(r*c,h,r*s),'X':(h,r*c,r*s),'Z':(r*c,r*s,h)}[axis]) for r,h in profile])
    flip={'Y':False,'X':True,'Z':True}[axis];o=grid(name,rows,mat,into,around=closed,along=True,flip=flip,angle=angle)
    if any(r<1e-6 for r,_ in profile):weld(o,angle)
    return o

def face(b,verts):
    """New bmesh face, or None when the same corners already carry one or two corners coincide."""
    return b.faces.new(verts) if len(set(verts))==len(verts) and b.faces.get(verts) is None else None

def weld(o,angle=30):
    """Merge points that coincide, such as the centre of a turned face."""
    b=bmesh.new();b.from_mesh(o.data);bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-6);b.to_mesh(o.data);b.free();o.data.shade_smooth();o.data.set_sharp_from_angle(angle=math.radians(angle));return o

def box(name,size,at,mat,into=None,bevel=.003,turn=(0,0,0),segments=3,taper=None):
    """Rounded box. taper=(sx, sy) scales the top face."""
    b=bmesh.new();bmesh.ops.create_cube(b,size=1)
    for v in b.verts:
        v.co=V((v.co.x*size[0],v.co.y*size[1],v.co.z*size[2]))
        if taper and v.co.z>0:v.co.x*=taper[0];v.co.y*=taper[1]
    if bevel:bmesh.ops.bevel(b,geom=b.edges[:],offset=min(bevel,min(size)*.49),segments=segments,profile=.5,affect='EDGES')
    b.transform(Matrix.Translation(at)@euler(turn));return from_bmesh(name,b,mat,into)

def euler(turn):
    """Degrees about X, then Y, then Z."""
    return Matrix.Rotation(math.radians(turn[2]),4,'Z')@Matrix.Rotation(math.radians(turn[1]),4,'Y')@Matrix.Rotation(math.radians(turn[0]),4,'X')

def plate(name,outline,thickness,mat,into=None,matrix=None,bevel=.0015,segments=2,holes=()):
    """Flat outline in local XY with rounded rims, thickness along local Z, centred on Z=0."""
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='2D';c.fill_mode='BOTH';bevel=min(bevel,thickness*.49);c.extrude=thickness/2-bevel;c.bevel_depth=bevel;c.bevel_resolution=segments;c.offset=-bevel
    for loop in (outline,*holes):
        s=c.splines.new('POLY');s.points.add(len(loop)-1);s.use_cyclic_u=True
        for q,p in zip(s.points,loop):q.co=(p[0],p[1],0,1)
    return _curve_mesh(name,c,mat,into,matrix or Matrix())

def _curve_mesh(name,c,mat,into,matrix):
    o=bpy.data.objects.new(name,c);bpy.context.scene.collection.objects.link(o);m=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));bpy.data.objects.remove(o);bpy.data.curves.remove(c)
    m.transform(matrix);m.materials.clear();m.materials.append(mat);m.shade_smooth();m.set_sharp_from_angle(angle=math.radians(35));r=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(r)
    if into:r.parent=into
    return r

def lettering(name,words,size,mat,into=None,matrix=None,depth=.0004,bold=.03,slant=0.,spacing=1.,align='CENTER',width=1.):
    """Words in local XY, readable from +Z. Inter (SIL Open Font License), shipped with Blender."""
    c=bpy.data.curves.new(name,'FONT');c.body=words;c.font=bpy.data.fonts.load(str(FONT),check_existing=True);c.size=size;c.align_x=align;c.align_y='CENTER';c.extrude=depth/2;c.offset=bold*size;c.shear=slant;c.space_character=spacing;c.resolution_u=4
    return _curve_mesh(name,c,mat,into,(matrix or Matrix())@Matrix.Diagonal((width,1,1,1)))

def bend(o,radius,side=1,centre=0.):
    """Wrap flat lettering around the Y axis: local X becomes the arc, local Y the outward radius. side=+1 reads from +Y."""
    for v in o.data.vertices:
        a=centre-v.co.x/radius;r=radius+v.co.y;z=v.co.z;v.co=(-side*r*math.sin(-a),side*z,r*math.cos(a)) if side>0 else (r*math.sin(-a),-z,r*math.cos(a))
    return o

def basis(at,x,y):
    """Matrix whose local X and Y run along the given directions."""
    x=V(x).normalized();z=x.cross(V(y)).normalized();y=z.cross(x);return Matrix.Translation(at)@Matrix((x,y,z)).transposed().to_4x4()

def mirrored(o,name=None):
    """A copy on the other side of the car."""
    m=o.data.copy();m.transform(Matrix.Diagonal((1,-1,1,1)));m.flip_normals();c=bpy.data.objects.new(name or o.name+'_R',m);bpy.context.scene.collection.objects.link(c);c.parent=o.parent;c.matrix_world=o.matrix_world.copy()
    for mod in o.modifiers:
        n=c.modifiers.new(mod.name,mod.type)
        for p in mod.bl_rna.properties:
            if not p.is_readonly and p.identifier not in('name','type'):setattr(n,p.identifier,getattr(mod,p.identifier))
    return c

def both(make,*args,**kw):
    left=make(*args,**kw);return left,mirrored(left)

def subdivide(o,levels=2):
    m=o.modifiers.new('Subsurf','SUBSURF');m.levels=m.render_levels=levels;m.use_limit_surface=False;return o
def thicken(o,t,offset=-1.):
    m=o.modifiers.new('Solidify','SOLIDIFY');m.thickness=t;m.offset=offset;m.use_even_offset=True;return o
def soften(o,width,segments=2,angle=30):
    m=o.modifiers.new('Bevel','BEVEL');m.width=width;m.segments=segments;m.limit_method='ANGLE';m.angle_limit=math.radians(angle);m.harden_normals=False;return o

def apply(o):
    """Bake the modifiers into the mesh."""
    g=bpy.context.evaluated_depsgraph_get();m=bpy.data.meshes.new_from_object(o.evaluated_get(g),preserve_all_data_layers=True,depsgraph=g);o.modifiers.clear();old=o.data;o.data=m;bpy.data.meshes.remove(old);return o

def cut(o,cutter,mode='DIFFERENCE',solver='EXACT',keep=False):
    """Boolean with a closed cutter; the cutter's own material shows on the cut faces."""
    m=o.modifiers.new('Cut','BOOLEAN');m.operation=mode;m.object=cutter;m.solver=solver
    if solver=='EXACT':m.material_mode='TRANSFER'
    apply(o)
    if not keep:bpy.data.objects.remove(cutter,do_unlink=True)
    return o

def decimate(o,ratio):
    m=o.modifiers.new('Decimate','DECIMATE');m.ratio=ratio;return apply(o)

def crease(o,depth,size):
    """Soft cloth folds."""
    t=bpy.data.textures.new('Folds','CLOUDS');t.noise_scale=size;t.noise_depth=1;m=o.modifiers.new('Folds','DISPLACE');m.texture=t;m.strength=depth;m.mid_level=.5;m.texture_coords='LOCAL';apply(o);o.data.shade_smooth();return o

def split(o,planes):
    """Add clean edges where planes (point, normal) cross the skin."""
    b=bmesh.new();b.from_mesh(o.data)
    for p,n in planes:bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=p,plane_no=n,dist=1e-6)
    b.to_mesh(o.data);b.free();o.data.shade_smooth();return o

def recolour(o,mat,where):
    """Second material on every face whose centre passes the test."""
    if mat.name not in o.data.materials:o.data.materials.append(mat)
    i=o.data.materials.find(mat.name)
    for f in o.data.polygons:
        if where(f.center):f.material_index=i
    return o

def seams(o,radius,mat,into=None):
    """Piping along every border between two materials."""
    b=bmesh.new();b.from_mesh(o.data);keep={e for e in b.edges if len(e.link_faces)==2 and e.link_faces[0].material_index!=e.link_faces[1].material_index};bmesh.ops.delete(b,geom=[f for f in b.faces],context='FACES_ONLY');bmesh.ops.delete(b,geom=[e for e in b.edges if e not in keep],context='EDGES')
    m=bpy.data.meshes.new('Seam');b.to_mesh(m);b.free();w=bpy.data.objects.new('Seam',m);bpy.context.scene.collection.objects.link(w)
    if not m.edges:bpy.data.objects.remove(w);return None
    bpy.ops.object.select_all(action='DESELECT');w.select_set(True);bpy.context.view_layer.objects.active=w;bpy.ops.object.convert(target='CURVE');w.data.bevel_depth=radius;w.data.bevel_resolution=1;bpy.ops.object.convert(target='MESH');w.data.materials.clear();w.data.materials.append(mat);w.data.shade_smooth()
    if into:w.parent=into
    return w

class Skin:
    """Finds the visible surface of finished objects, to lay lines, bolts and lettering on it."""
    def __init__(self,*objects):
        from mathutils.bvhtree import BVHTree
        verts,faces=[],[]
        for o in objects:
            k=len(verts);change=o.matrix_world;verts+=[change@v.co for v in o.data.vertices];faces+=[[k+i for i in f.vertices] for f in o.data.polygons]
        self.tree=BVHTree.FromPolygons(verts,faces)
    def hit(self,p,way):
        """(point, normal towards the viewer) of the first surface from p along way, or None."""
        at,n,_,_=self.tree.ray_cast(V(p),V(way).normalized())
        return None if at is None else (at,n if n.dot(V(way))<0 else -n)
    def line(self,name,points,way,mat,into=None,width=.003,lift=.0003,closed=False,n=80):
        """Thin painted or dark ribbon, for panel gaps and coach lines."""
        hits=[self.hit(p,way) for p in curve(points,n,closed)];runs,run=[],[]
        for h in hits:
            if h and not(run and (h[0]-run[-1][0]).length>.09):run.append(h)
            else:
                if len(run)>2:runs.append(run)
                run=[h] if h else []
        if len(run)>2:runs.append(run)
        for run in runs:
            loop=closed and len(runs)==1 and len(run)==n;rows=[]
            for (p,nor),(t,_,_) in zip(run,frames([h[0] for h in run],closed=loop)):side=t.cross(nor).normalized();rows.append([p+nor*lift-side*(width/2),p+nor*lift+side*(width/2)])
            grid(name,rows,mat,into,along=loop,flip=True,angle=0)
    def decal(self,o,way,lift=.0004,step=.02):
        """Press flat lettering or a plate onto the surface; its own depth is kept."""
        b=bmesh.new();b.from_mesh(o.data);b.transform(o.matrix_world);bmesh.ops.triangulate(b,faces=b.faces)
        for _ in range(8):
            long=[e for e in b.edges if e.calc_length()>step]
            if not long:break
            bmesh.ops.subdivide_edges(b,edges=long,cuts=1);bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>3])
        w=V(way).normalized();plane=sum((v.co.dot(w) for v in b.verts),0.)/len(b.verts);miss=0
        for v in b.verts:
            h=self.hit(v.co-w*(v.co.dot(w)-plane+1.5),way)
            if h:v.co=h[0]+h[1]*(lift+max(0,plane-v.co.dot(w)))
            else:miss+=1
        if miss:print('DECAL',o.name,'missed',miss,'of',len(b.verts))
        b.transform(o.matrix_world.inverted());b.to_mesh(o.data);b.free();return o
    def bolts(self,points,way,mat,into=None,radius=.0045):
        """Flush quarter-turn fasteners."""
        for p in points:
            h=self.hit(p,way)
            if not h:continue
            o=lathe('Fastener',[(0,-.0002),(radius*.35,-.0002),(radius*.42,.0004),(radius*.86,.0004),(radius,.0001)][::-1],mat,into,n=18,axis='Z');side=h[1].cross(V((.3,.5,.8))).normalized();o.data.transform(basis(h[0]+h[1]*.0003,side,h[1].cross(side)))

def airfoil(n=14,camber=.06,thick=.1):
    """Closed wing section, chord 0..1 from leading edge, y up. Negative camber gives downforce."""
    up,low=[],[]
    for i in range(n+1):
        x=.5-.5*math.cos(math.pi*i/n);t=5*thick*(.2969*math.sqrt(x)-.126*x-.3516*x*x+.2843*x**3-.1015*x**4)+.004*x;c=camber*4*x*(1-x);up.append((x,c+t));low.append((x,c-t))
    return up[::-1]+low[1:]

def wing(name,stations,mat,into=None,camber=-.08,thick=.09,n=14,angle=50):
    """Lofted wing. stations: (leading edge point, chord, pitch degrees[, camber]) from one tip to the other. Pitch lifts the trailing edge."""
    rows=[];sign=1 if V(stations[-1][0]).y>V(stations[0][0]).y else -1
    for at,chord,pitch,*own in stations:
        a=math.radians(pitch);at=V(at);rows.append([at+V((-chord*(x*math.cos(a)-y*math.sin(a)),0,chord*(x*math.sin(a)+y*math.cos(a)))) for x,y in airfoil(n,own[0] if own else camber,thick)])
    return grid(name,rows,mat,into,around=True,caps=True,flip=sign<0,angle=angle)

def lerp(a,b,t):return a+(b-a)*t
def smoothstep(a,b,x):t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def table(points,x):
    """Smooth (monotone cubic) value from sorted (x, value) pairs."""
    if x<=points[0][0]:return points[0][1]
    if x>=points[-1][0]:return points[-1][1]
    i=next(i for i in range(len(points)-1) if points[i+1][0]>=x);h=lambda j:points[j+1][0]-points[j][0];d=lambda j:(points[j+1][1]-points[j][1])/h(j)
    def slope(j):
        if j==0:return d(0)
        if j==len(points)-1:return d(j-1)
        a,b=d(j-1),d(j);return 0. if a*b<=0 else 2*a*b/(a+b)
    t=(x-points[i][0])/h(i);m0,m1=slope(i)*h(i),slope(i+1)*h(i);return (2*t**3-3*t*t+1)*points[i][1]+(t**3-2*t*t+t)*m0+(-2*t**3+3*t*t)*points[i+1][1]+(t**3-t*t)*m1
