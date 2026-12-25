"""Modelling helpers for the road cars: soft-edged boxes, turned parts, tubes, lofts, raised text, projection on the body.

All lengths are metres in the car frame of kit.py (+X nose, +Y left, +Z up). Every helper returns an object parented to `to`.
"""
import json,math
import bmesh,bpy
from mathutils import Euler,Matrix,Vector
from mathutils.bvhtree import BVHTree

TAU=math.tau
GRAIN={'leather':.07,'plastic':.2,'fabric':.3,'rubber':.3}                 # the game's grain tile is larger than real grain: 4 mm is right

def top(name,at=(0,0,0),turn=(0,0,0)):
    """A part's root. kit.export merges everything below it."""
    o=bpy.data.objects.new(name,None);o.location=at;o.rotation_euler=turn;bpy.context.scene.collection.objects.link(o);bpy.context.view_layer.update();return o

def group(to,at=(0,0,0),turn=(0,0,0),name='Group'):
    o=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(o);o.parent=to;o.location=at;o.rotation_euler=turn;return o

def mesh(name,verts,faces,material,to,smooth=35.,uv=1.):
    """uv is metres per texture repeat for a box projection; None keeps the mesh without one."""
    m=bpy.data.meshes.new(name);m.from_pydata([tuple(v) for v in verts],[],[tuple(f) for f in faces]);m.validate();return finish(m,name,material,to,smooth,uv)

def finish(m,name,material,to,smooth=35.,uv=1.,weld=0.):
    b=bmesh.new();b.from_mesh(m)
    if weld:bmesh.ops.remove_doubles(b,verts=b.verts,dist=weld)
    b.normal_update()
    if smooth is not None:
        limit=math.radians(smooth)
        for f in b.faces:f.smooth=True
        for e in b.edges:e.smooth=len(e.link_faces)==2 and e.calc_face_angle(0.)<limit
    if uv:project_uv(b,uv*GRAIN.get(json.loads(material.get('octane','{}')).get('finish'),1.))
    b.to_mesh(m);b.free();m.materials.clear();m.materials.append(material);o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o);o.parent=to;return o

def project_uv(b,size=1.):
    """Box projection in metres, so the grain of leather and plastic keeps its real size."""
    layer=b.loops.layers.uv.verify()
    for f in b.faces:
        n=f.normal;axis=max(range(3),key=lambda i:abs(n[i]));u,v=((1,2),(0,2),(0,1))[axis]
        for l in f.loops:l[layer].uv=(l.vert.co[u]/size,l.vert.co[v]/size)

def reproject(o,size=1.):
    b=bmesh.new();b.from_mesh(o.data);b.normal_update();project_uv(b,size);b.to_mesh(o.data);b.free()

def outward(b):bmesh.ops.recalc_face_normals(b,faces=b.faces)

def box(to,material,at,size,r=.002,turn=(0,0,0),seg=3,name='Box'):
    """Box with rounded edges. r is limited to just under half the smallest side."""
    b=bmesh.new();bmesh.ops.create_cube(b,size=1.);bmesh.ops.scale(b,vec=size,verts=b.verts);r=min(r,min(size)*.49)
    if r>0:bmesh.ops.bevel(b,geom=b.edges[:],offset=r,segments=seg,profile=.5,affect='EDGES',clamp_overlap=True)
    m=bpy.data.meshes.new(name);b.to_mesh(m);b.free();o=finish(m,name,material,to,50.);o.location=at;o.rotation_euler=turn;return o

def turned(to,material,profile,at=(0,0,0),turn=(0,0,0),seg=48,name='Turned',smooth=32.,closed=False):
    """Revolve (radius, x) points around local X. The outside is on the left of the point order seen along +X."""
    v=[];f=[];n=len(profile);ring=[]
    for r,x in profile:
        if r<1e-6:ring.append([len(v)]*seg);v.append((x,0,0));continue
        ring.append(list(range(len(v),len(v)+seg)));v+=[(x,r*math.cos(TAU*k/seg),r*math.sin(TAU*k/seg)) for k in range(seg)]
    for i in range(n if closed else n-1):
        a,b=ring[i],ring[(i+1)%n]
        for k in range(seg):
            q=[a[k],a[(k+1)%seg],b[(k+1)%seg],b[k]];q=[p for j,p in enumerate(q) if p not in q[:j]]
            if len(q)>2:f.append(q)
    o=mesh(name,v,f,material,to,None);b=bmesh.new();b.from_mesh(o.data);outward(b);b.to_mesh(o.data);b.free();o2=finish(o.data,name,material,to,smooth);bpy.data.objects.remove(o);o2.location=at;o2.rotation_euler=turn;return o2

def catmull(points,steps=8,closed=False):
    p=[Vector(q) for q in points];n=len(p);out=[]
    for i in range(n if closed else n-1):
        a,b,c,d=(p[(i-1)%n],p[i],p[(i+1)%n],p[(i+2)%n]) if closed else (p[max(i-1,0)],p[i],p[i+1],p[min(i+2,n-1)])
        for k in range(steps):
            t=k/steps;out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    if not closed:out.append(p[-1])
    return out

def tube(to,material,points,radius,seg=10,steps=8,closed=False,flat=1.,up=(0,0,1),name='Tube',at=(0,0,0),turn=(0,0,0),raw=False):
    """Round bar along a smooth curve. radius may be a function of 0..1; flat squashes it along `up`."""
    path=[Vector(p) for p in points] if raw else catmull(points,steps,closed);n=len(path);v=[];f=[];up=Vector(up)
    for i,p in enumerate(path):
        t=(path[(i+1)%n]-path[i-1]) if closed else path[min(i+1,n-1)]-path[max(i-1,0)]
        side=t.cross(up);side=(side if side.length>1e-9 else t.cross(Vector((0,1,.01)))).normalized();u=side.cross(t).normalized();r=radius(i/max(1,n-1)) if callable(radius) else radius
        v+=[p+side*(r*math.cos(TAU*k/seg))+u*(r*flat*math.sin(TAU*k/seg)) for k in range(seg)]
    for i in range(n if closed else n-1):
        j=(i+1)%n;f+=[(i*seg+k,i*seg+(k+1)%seg,j*seg+(k+1)%seg,j*seg+k) for k in range(seg)]
    if not closed:f+=[tuple(range(seg))[::-1],tuple(range((n-1)*seg,n*seg))]
    o=mesh(name,v,f,material,to,40.);b=bmesh.new();b.from_mesh(o.data);outward(b);b.to_mesh(o.data);b.free();o.location=at;o.rotation_euler=turn;return o

def loft(to,material,rings,name='Loft',caps=True,closed=True,smooth=40.,uv=1.):
    """Skin over rings of equal point count. closed joins the last point of a ring to its first."""
    n=len(rings[0]);v=[p for r in rings for p in r];f=[]
    for i in range(len(rings)-1):
        for k in range(n if closed else n-1):f.append((i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k))
    if caps and closed:f+=[tuple(range(n))[::-1],tuple(range((len(rings)-1)*n,len(rings)*n))]
    o=mesh(name,v,f,material,to,smooth,uv)
    if closed and caps:
        b=bmesh.new();b.from_mesh(o.data);outward(b);b.to_mesh(o.data);b.free()
    return o

def look_at(o,point):
    """Turn an open surface so that its visible side looks at a point: Unreal does not draw back faces."""
    c=Vector(point)
    if sum(p.normal.dot(c-p.center)*p.area for p in o.data.polygons)<0:o.data.flip_normals()
    return o

def one_sided():
    """Previews only: hide back faces, as Unreal does, so that wrong or missing sides show up here."""
    for m in bpy.data.materials:
        t=m.node_tree;out=next((n for n in t.nodes if n.type=='OUTPUT_MATERIAL'),None) if t else None
        if not out or not out.inputs[0].links or json.loads(m.get('octane','{}')).get('finish')=='glass':continue
        old=out.inputs[0].links[0].from_socket;mix=t.nodes.new('ShaderNodeMixShader');clear=t.nodes.new('ShaderNodeBsdfTransparent');side=t.nodes.new('ShaderNodeNewGeometry')
        t.links.new(side.outputs['Backfacing'],mix.inputs[0]);t.links.new(old,mix.inputs[1]);t.links.new(clear.outputs[0],mix.inputs[2]);t.links.new(mix.outputs[0],out.inputs[0])

def soft(o,levels=2,render=None):
    """Smooth a coarse cage into a cushion-like surface."""
    m=o.modifiers.new('soft','SUBSURF');m.levels=m.render_levels=levels;return o

def rounded_outline(w,h,r,seg=5):
    """Corner-rounded rectangle, anticlockwise, centred on zero."""
    r=min(r,w/2-1e-5,h/2-1e-5);out=[]
    for cx,cy,a in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,1),(-w/2+r,-h/2+r,2),(w/2-r,-h/2+r,3)):
        out+=[(cx+r*math.cos((a+k/seg)*math.pi/2),cy+r*math.sin((a+k/seg)*math.pi/2)) for k in range(seg+1)]
    return out

def slab(to,material,outline,depth,at=(0,0,0),turn=(0,0,0),bevel=.0008,holes=(),name='Slab',seg=2):
    """Flat plate cut from an outline (right, up), facing -X towards the driver, with softened front edges."""
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='2D';c.fill_mode='BOTH';c.extrude=max(1e-5,depth/2-bevel);c.bevel_depth=bevel;c.bevel_resolution=seg
    for ring in (outline,*holes):
        s=c.splines.new('POLY');s.points.add(len(ring)-1);s.use_cyclic_u=True
        for p,q in zip(s.points,ring):p.co=(q[0],q[1],0,1)
    return _curve(c,name,material,to,at,turn)

# A curve lies in its own XY plane; this turns it to face the driver: right -> -Y, up -> +Z, normal -> -X.
FACE=Matrix(((0,0,-1),(-1,0,0),(0,1,0)))
def _curve(c,name,material,to,at,turn):
    o=bpy.data.objects.new(name,c);bpy.context.scene.collection.objects.link(o);graph=bpy.context.evaluated_depsgraph_get();graph.update();m=bpy.data.meshes.new_from_object(o.evaluated_get(graph));bpy.data.objects.remove(o);m.transform(FACE.to_4x4())
    o=finish(m,name,material,to,40.,weld=1e-6);o.location=at;o.rotation_euler=turn;return o

def text(to,material,words,size,at=(0,0,0),turn=(0,0,0),depth=.0004,align='CENTER',name='Text',shear=0.,wide=1.,bold=0.,detail=2):
    """Raised lettering that reads correctly from behind the car or from the driver's seat. size is the letter height."""
    c=bpy.data.curves.new(name,'FONT');c.body=words;c.size=size/.7;c.align_x=align;c.align_y='CENTER';c.extrude=depth/2;c.resolution_u=detail;c.shear=shear;c.offset=bold;c.space_character=1.05
    o=_curve(c,name,material,to,at,turn);o.scale=(1,wide,1);return o

def ring(to,material,at,r,thick,turn=(0,0,0),seg=56,sides=10,name='Ring',flat=1.):
    p=[(r+thick*math.cos(TAU*k/sides),thick*flat*math.sin(TAU*k/sides)) for k in range(sides)];return turned(to,material,p,at,turn,seg,name,60.,True)
def disc(to,material,at,r,depth,turn=(0,0,0),seg=48,edge=None,name='Disc'):
    """Round button or cap. Its front faces -X."""
    e=min(edge if edge is not None else depth*.25,depth*.49,r*.5);return turned(to,material,[(0,-depth/2),(r-e,-depth/2),(r-e*.3,-depth/2+e*.3),(r,-depth/2+e),(r,depth/2),(0,depth/2)],at,turn,seg,name)

def mirrored(o,to=None):
    """A copy on the other side of the car."""
    c=o.copy();c.data=o.data.copy();bpy.context.scene.collection.objects.link(c);c.parent=to or o.parent;c.matrix_world=Matrix.Diagonal((1,-1,1,1))@o.matrix_world;return c

class Surface:
    """Rays against finished parts, to seat trim on the body."""
    def __init__(self,objects):
        v=[];f=[]
        for o in objects:
            n=len(v);v+=[o.matrix_world@p.co for p in o.data.vertices];f+=[[i+n for i in p.vertices] for p in o.data.polygons]
        self.tree=BVHTree.FromPolygons(v,f)
    def hit(self,origin,direction,far=5.):
        p,n,_,_=self.tree.ray_cast(Vector(origin),Vector(direction).normalized(),far);return (p,n if n is None or n.dot(Vector(direction))<0 else -n)
    def side(self,x,z,left=True,out=0.):
        s=1 if left else -1;p,n=self.hit((x,s*1.6,z),(0,-s,0));return p+n*out if p else None
    def front(self,y,z,out=0.,x=3.):
        p,n=self.hit((x,y,z),(-1 if x>0 else 1,0,0));return p+n*out if p else None
    def above(self,x,y,out=0.):
        p,n=self.hit((x,y,2.5),(0,0,-1));return p+n*out if p else None

def drape(o,surface,direction,out=.001):
    """Move every vertex of a thin part along `direction` until it sits on the body, keeping its own thickness."""
    d=Vector(direction).normalized();inverse=o.matrix_world.inverted();base=min((o.matrix_world@v.co).dot(-d) for v in o.data.vertices)
    for v in o.data.vertices:
        w=o.matrix_world@v.co;h=w.dot(-d)-base;p,_=surface.hit(w-d*2,d,8)
        if p:v.co=inverse@(p-d*(h+out))
    o.data.update();return o
