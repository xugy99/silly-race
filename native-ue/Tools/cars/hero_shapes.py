"""Shape helpers for the cartoon racers: skins from cage rings, clean cuts with trim, and graphics laid on a surface.

Every object keeps its origin at the world origin unless a wheel moves it, so all points are car coordinates in metres.
"""
import math
import bmesh,bpy,numpy as np
from mathutils import Matrix,Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt
from mathutils.interpolate import poly_3d_calc

LEFT,RIGHT=1,-1
TAU=2*math.pi

# ---------- objects ----------
def link(name,mesh,mats,parent=None,smooth=True):
    o=bpy.data.objects.new(name,mesh);bpy.context.scene.collection.objects.link(o)
    for m in mats if isinstance(mats,(list,tuple)) else [mats]:mesh.materials.append(m)
    if smooth:mesh.shade_smooth()
    if parent:o.parent=parent;o.matrix_parent_inverse=parent.matrix_world.inverted()
    return o
def empty(name,at=(0,0,0)):
    o=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(o);o.location=at;bpy.context.view_layer.update();return o
def raw(name,verts,faces,mats,parent=None,smooth=True):
    m=bpy.data.meshes.new(name);m.from_pydata([tuple(v) for v in verts],[],faces);m.validate();return link(name,m,mats,parent,smooth)
def bake(o):
    """Apply the modifiers, so later cuts and projections see the final surface."""
    bpy.context.view_layer.update();graph=bpy.context.evaluated_depsgraph_get()
    mesh=bpy.data.meshes.new_from_object(o.evaluated_get(graph),preserve_all_data_layers=True,depsgraph=graph);old=o.data;o.modifiers.clear();o.data=mesh;bpy.data.meshes.remove(old);return o
def outward(mesh):
    b=bmesh.new();b.from_mesh(mesh);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(mesh);b.free()
def face_out(objects):
    """Unreal draws only front faces. Turn every inside-out piece; open shells are judged as if their holes were capped.
    Pieces marked o['faces']='set' are left alone. Returns what was turned."""
    turned=[]
    for o in objects:
        if o.type!='MESH' or o.get('faces')=='set':continue
        b=bmesh.new();b.from_mesh(o.data);b.faces.ensure_lookup_table();left=set(b.faces);wrong=[];pieces=0
        while left:
            piece=[left.pop()];k=0;pieces+=1
            while k<len(piece):
                for e in piece[k].edges:
                    for f in e.link_faces:
                        if f in left:left.remove(f);piece.append(f)
                k+=1
            origin=piece[0].verts[0].co.copy();size=0.;area=sum(f.calc_area() for f in piece);rims={}
            for f in piece:
                v=[l.vert.co-origin for l in f.loops]
                for i in range(1,len(v)-1):size+=v[0].dot(v[i].cross(v[i+1]))/6
                for l in f.loops:
                    if len(l.edge.link_faces)==1:rims[l.vert]=(l.link_loop_next.vert)
            while rims:
                start,nxt=rims.popitem();loop=[start]
                while nxt in rims:loop.append(nxt);nxt=rims.pop(nxt)
                v=[q.co-origin for q in loop];c=sum(v,Vector())/len(v)
                for i in range(len(v)):size+=c.dot(v[(i+1)%len(v)].cross(v[i]))/6
            if size<-1e-5*area**1.5:wrong+=piece
        if wrong:
            turned.append(f'{o.name} {len(wrong)}/{len(o.data.polygons)}')
            if len(wrong)==len(o.data.polygons):o.data.flip_normals()
            else:
                bmesh.ops.reverse_faces(b,faces=wrong);b.to_mesh(o.data)
        b.free()
    return turned
def mirror(o,name=None):
    """A copy on the other side of the car."""
    mesh=o.data.copy();mesh.transform(Matrix.Scale(-1,4,(0,1,0)));mesh.flip_normals();c=bpy.data.objects.new(name or o.name+'_r',mesh);bpy.context.scene.collection.objects.link(c)
    for m in o.modifiers:
        n=c.modifiers.new(m.name,m.type)
        for p in m.bl_rna.properties:
            if not p.is_readonly and p.identifier!='name':setattr(n,p.identifier,getattr(m,p.identifier))
    c.parent=o.parent;c.matrix_parent_inverse=o.matrix_parent_inverse.copy();return c
def both(make):
    """Build the left part with make(), then mirror every object it added."""
    before=set(bpy.data.objects);make();made=[o for o in bpy.data.objects if o not in before];return [*made,*[mirror(o) for o in made]]

# ---------- skins ----------
def skin(name,rows,mats,parent=None,closed=True,caps=(True,True),levels=3,crease_cols=None,crease_rows=None,paint=None,do_bake=True):
    """Surface through rows of points. crease_cols / crease_rows: index -> 0..1. paint(row,col) gives a material index."""
    n=len(rows[0]);assert all(len(r)==n for r in rows),name;first=0
    if closed and levels:   # a smaller ring in each end keeps the flat end from pulling the outline into waves
        inner=lambda r:[sum((Vector(q) for q in r),Vector())/n*.3+Vector(p)*.7 for p in r];rows=[*([inner(rows[0])] if caps[0] else []),*rows,*([inner(rows[-1])] if caps[1] else [])];first=int(bool(caps[0]))
        old=paint;last=len(rows)-2;paint=(lambda i,j:old(max(0,min(last-first-int(bool(caps[1])),i-first)),j)) if old else None;crease_rows={k+first:v for k,v in (crease_rows or {}).items()}
    verts=[p for r in rows for p in r];faces=[];slots=[]
    for i in range(len(rows)-1):
        for j in range(n if closed else n-1):
            k=(j+1)%n;faces.append((i*n+j,i*n+k,(i+1)*n+k,(i+1)*n+j));slots.append(paint(i,j) if paint else 0)
    if closed:
        for end,on in ((0,caps[0]),(len(rows)-1,caps[1])):
            if on:faces.append(tuple(end*n+j for j in range(n)) if end else tuple(reversed(range(n))));slots.append(paint(end if end==0 else end-1,-1) if paint else 0)
    mesh=bpy.data.meshes.new(name);mesh.from_pydata([tuple(v) for v in verts],[],faces)
    for p,s in zip(mesh.polygons,slots):p.material_index=s
    if crease_cols or crease_rows:
        layer=mesh.attributes.new('crease_edge','FLOAT','EDGE')
        for e in mesh.edges:
            a,b=e.vertices;ra,ca,rb,cb=a//n,a%n,b//n,b%n;v=0
            if ca==cb and crease_cols:v=crease_cols.get(ca,0);v=v(min(ra,rb)) if callable(v) else v
            if ra==rb and crease_rows:v=max(v,crease_rows.get(ra,0))
            layer.data[e.index].value=v
    if closed:outward(mesh)
    o=link(name,mesh,mats,parent)
    if levels:
        s=o.modifiers.new('Smooth','SUBSURF');s.levels=s.render_levels=levels;s.boundary_smooth='PRESERVE_CORNERS'
        if do_bake:bake(o)
    return o
def ring(half):
    """Closed cross-section from the left half, given as (x,y,z) from top centre to bottom centre."""
    return [*half,*[(x,-y,z) for x,y,z in reversed(half[1:-1])]]
def resample(points,n):
    """Smooth curve through 2D or 3D points."""
    p=[Vector(q) for q in points];p=[p[0]*2-p[1],*p,p[-1]*2-p[-2]];out=[]
    for i in range(n):
        t=i/(n-1)*(len(p)-3);k=min(int(t),len(p)-4);t-=k;a,b,c,d=p[k:k+4]
        out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return out
def tube(name,points,radius,mat,parent=None,sides=12,steps=None,flat=1.,caps=True,smooth=True):
    """Round bar along a path; radius is one number or one per point. flat squeezes it into an oval."""
    pts=resample(points,steps or max(2,8*(len(points)-1)+1)) if smooth and len(points)>2 else [Vector(p) for p in points]
    rad=[radius]*len(pts) if isinstance(radius,(int,float)) else [v[0] for v in resample([(r,0,0) for r in radius],len(pts))]
    ends=[(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized() for i in range(len(pts))];up=Vector((0,0,1)) if abs(ends[0].z)<.9 else Vector((1,0,0));side=ends[0].cross(up).normalized();rows=[]
    for p,t,r in zip(pts,ends,rad):
        side=(side-t*side.dot(t)).normalized();other=t.cross(side);rows.append([p+(side*math.cos(a)+other*math.sin(a)*flat)*r for a in (TAU*k/sides for k in range(sides))])
    v=[q for r in rows for q in r];n=sides;f=[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(len(rows)-1) for j in range(n)]
    if caps:f+=[tuple(reversed(range(n))),tuple((len(rows)-1)*n+j for j in range(n))]
    o=raw(name,v,f,mat,parent);outward(o.data);sharpen(o,50);return o
def lathe(name,profile,mat,parent=None,at=(0,0,0),axis=(0,1,0),steps=64,wave=None,sharp=35,paint=None):
    """Turn (radius, offset along axis) around an axis. wave(point index, step) adds to the radius."""
    axis=Vector(axis).normalized();u=axis.orthogonal().normalized();w=axis.cross(u);at=Vector(at);v=[];f=[];s=[]
    for k in range(steps):
        d=u*math.cos(TAU*k/steps)+w*math.sin(TAU*k/steps)
        for i,(r,o) in enumerate(profile):v.append(at+d*(r+(wave(i,k) if wave else 0))+axis*o)
    n=len(profile)
    for k in range(steps):
        for i in range(n-1):
            a,b=k*n+i,(k+1)%steps*n+i;ra,rb=profile[i][0],profile[i+1][0];q=(a,b,b+1,a+1)
            f.append((a,b+1,a+1) if ra<1e-7 else (a,b,a+1) if rb<1e-7 else q);s.append(paint(i) if paint else 0)
    mesh=bpy.data.meshes.new(name);mesh.from_pydata([tuple(q) for q in v],[],f)
    for p,m in zip(mesh.polygons,s):p.material_index=m
    b=bmesh.new();b.from_mesh(mesh);bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-6);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(mesh);b.free();o=link(name,mesh,mat,parent);sharpen(o,sharp);return o
def sculpt(name,radius,mats,parent=None,at=(0,0,0),rows=120,cols=180,opening=None,paint=None,squash=(1,1,1)):
    """Star-shaped solid: radius(direction array Nx3) -> distance. The pole axis is +X, so faces look forward.
    opening(angle array) gives the angle from +X where the surface starts, which leaves a clean hole."""
    ph=np.linspace(0,TAU,cols,endpoint=False);start=opening(ph) if opening else np.full(cols,.0);t=np.linspace(0,1,rows)[:,None];th=start[None,:]*(1-t)+math.pi*t
    d=np.stack([np.cos(th),np.sin(th)*np.cos(ph)[None,:],np.sin(th)*np.sin(ph)[None,:]],-1).reshape(-1,3);p=d*radius(d)[:,None]*np.array(squash)+np.array(at)
    f=[(i*cols+j,i*cols+(j+1)%cols,(i+1)*cols+(j+1)%cols,(i+1)*cols+j) for i in range(rows-1) for j in range(cols)];o=raw(name,p,f,mats,parent)
    b=bmesh.new();b.from_mesh(o.data);bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-6);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(o.data);b.free();o.data.shade_smooth()
    if paint:
        for q in o.data.polygons:q.material_index=paint(q.center-Vector(at))
    return o
def bump(d,direction,width,flat=0.):
    """Soft hill around a direction, 1 in the middle; flat widens the top into a plateau."""
    c=np.array(Vector(direction).normalized());a=np.arccos(np.clip(d@c,-1,1));a=np.maximum(0,a-flat);return np.exp(-(a/width)**2)
def egg(name,at,size,mat,parent=None,turn=None,rows=40,cols=56):
    o=sculpt(name,lambda d:np.ones(len(d)),mat,None,rows=rows,cols=cols);m=Matrix.Translation(at)@(turn.to_matrix().to_4x4() if turn else Matrix())@Matrix.Diagonal((*size,1));o.data.transform(m)
    if parent:o.parent=parent;o.matrix_parent_inverse=parent.matrix_world.inverted()
    return o
def slab(name,outline,thick,mat,parent=None,place=None,bevel=.004,round=0,segments=3):
    """Flat panel with soft edges. outline is in its own XY plane; place(x,y,z) moves points to the car. round smooths corners."""
    pts=outline
    for _ in range(round):pts=[q for i in range(len(pts)) for a,b in [(Vector(pts[i]),Vector(pts[(i+1)%len(pts)]))] for q in (a.lerp(b,.25),a.lerp(b,.75))]
    m=bpy.data.meshes.new(name);b=bmesh.new();lo=[b.verts.new((p[0],p[1],-thick/2)) for p in pts];face=b.faces.new(lo);top=bmesh.ops.extrude_face_region(b,geom=[face])
    for v in top['geom']:
        if isinstance(v,bmesh.types.BMVert):v.co.z=thick/2
    bmesh.ops.recalc_face_normals(b,faces=b.faces);rims=[e for e in b.edges if abs(e.verts[0].co.z-e.verts[1].co.z)<1e-6]
    if bevel:bmesh.ops.bevel(b,geom=rims,offset=min(bevel,thick*.48),segments=segments,profile=.5,affect='EDGES',clamp_overlap=True)
    if place:
        bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>4])
        for v in b.verts:v.co=Vector(place(*v.co))
        bmesh.ops.recalc_face_normals(b,faces=b.faces)
    b.to_mesh(m);b.free();o=link(name,m,mat,parent);sharpen(o,40);return o
def box(name,size,at,mat,parent=None,turn=None,bevel=.006,segments=3):
    x,y,z=[s/2 for s in size];o=slab(name,[(-x,-y),(x,-y),(x,y),(-x,y)],size[2],mat,parent,None,0);b=bmesh.new();b.from_mesh(o.data)
    if bevel:bmesh.ops.bevel(b,geom=list(b.edges),offset=min(bevel,min(size)*.45),segments=segments,profile=.5,affect='EDGES')
    b.transform(Matrix.Translation(at)@(turn.to_matrix().to_4x4() if turn else Matrix()));b.to_mesh(o.data);b.free();o.data.shade_smooth();sharpen(o,35);return o
def sharpen(o,degrees):o.data.set_sharp_from_angle(angle=math.radians(degrees))
def airfoil(chord,thick,camber=.0,n=14):
    """(along, up) points of a wing section, nose at 0."""
    x=[.5-.5*math.cos(math.pi*i/n) for i in range(n+1)];t=lambda q:5*thick*(.2969*math.sqrt(q)-.126*q-.3516*q*q+.2843*q**3-.1036*q**4);c=lambda q:camber*4*q*(1-q)
    return [(q*chord,(c(q)+t(q))*chord) for q in x]+[(q*chord,(c(q)-t(q))*chord) for q in reversed(x[1:-1])]

# ---------- cuts ----------
class Surface:
    """Ray and normal queries on a finished object."""
    def __init__(self,o):
        me=o.data;me.calc_loop_triangles();self.v=[v.co.copy() for v in me.vertices];self.n=[v.normal.copy() for v in me.vertices];self.t=[tuple(t.vertices) for t in me.loop_triangles];self.tree=BVHTree.FromPolygons(self.v,self.t)
    def smooth(self,p,i):
        a,b,c=self.t[i];w=poly_3d_calc([self.v[a],self.v[b],self.v[c]],p);return (self.n[a]*w[0]+self.n[b]*w[1]+self.n[c]*w[2]).normalized()
    def ray(self,origin,direction):
        p,_,i,_=self.tree.ray_cast(Vector(origin),Vector(direction).normalized());return None if p is None else (p,self.smooth(p,i))
    def near(self,p,limit=1e9):
        q,_,i,_=self.tree.find_nearest(p,limit);return None if q is None else (q,self.smooth(q,i))
def carve(o,cutters,trim=None,bead=.006,keep_shape=True):
    """Subtract closed cutters; their material lines the hole. trim puts a round bead along the new edges."""
    before=Surface(o);own={m.name for m in o.data.materials};size=volume(o)
    for c in cutters:
        for m in c.data.materials:
            if m.name not in [k.name for k in o.data.materials]:o.data.materials.append(m)
        b=o.modifiers.new('Cut','BOOLEAN');b.operation='DIFFERENCE';b.object=c;b.solver='EXACT';b.use_self=False;b.material_mode='TRANSFER';bake(o)
    for c in cutters:bpy.data.objects.remove(c,do_unlink=True)
    if not .2*size<volume(o)<1.01*size:raise ValueError(f'cut of {o.name} failed: {size:.4f} -> {volume(o):.4f} m3')
    me=o.data;outer={i for i,m in enumerate(me.materials) if m and m.name in own};edge={}
    for p in me.polygons:
        for k in p.edge_keys:edge.setdefault(k,set()).add(p.material_index in outer)
    rim=[k for k,v in edge.items() if len(v)==2];sharp=set(rim)
    for e in me.edges:
        if tuple(sorted(e.vertices)) in sharp or e.key in sharp:e.use_edge_sharp=True
    normals=[Vector() for _ in me.loops]
    for p in me.polygons:
        for li in p.loop_indices:
            if p.material_index in outer:hit=before.near(me.vertices[me.loops[li].vertex_index].co);normals[li]=hit[1] if hit and hit[1].dot(p.normal)>.2 else p.normal.copy()
            else:normals[li]=me.corner_normals[li].vector.copy()
    me.normals_split_custom_set([tuple(n) for n in normals]);beads=[]
    if trim and rim:
        for i,path in enumerate(chains(rim)):
            pts=[me.vertices[k].co.copy() for k in path];pts=thin(pts,bead*1.4);loop=path[0]==path[-1]
            if len(pts)>4:beads.append(cord(f'{o.name}_trim{i}',pts,bead,trim,o.parent,loop))
    return beads
def volume(o):b=bmesh.new();b.from_mesh(o.data);v=b.calc_volume();b.free();return abs(v)
def chains(edges):
    near={}
    for a,b in edges:near.setdefault(a,[]).append(b);near.setdefault(b,[]).append(a)
    left={tuple(sorted(e)) for e in edges};out=[]
    while left:
        a,b=min(left,key=lambda e:min(len(near[e[0]]),len(near[e[1]])));path=[a,b] if len(near[a])<=len(near[b]) else [b,a];left.discard((a,b))
        while True:
            step=[c for c in near[path[-1]] if tuple(sorted((path[-1],c))) in left]
            if not step:break
            left.discard(tuple(sorted((path[-1],step[0]))));path.append(step[0])
        out.append(path)
    return out
def thin(pts,gap):
    out=[pts[0]]
    for p in pts[1:]:
        if (p-out[-1]).length>gap:out.append(p)
    return out
def cord(name,pts,r,mat,parent,loop=False,sides=8):
    """Bead along scattered points; averages neighbours so cut noise does not show."""
    if loop and (pts[0]-pts[-1]).length<r*1.4:pts=pts[:-1]
    n=len(pts)
    for _ in range(2):pts=[(pts[(i-1)%n]+pts[i]*2+pts[(i+1)%n])/4 if loop or 0<i<n-1 else pts[i] for i in range(n)]
    if loop:
        rows=[];t0=None
        for i in range(n):
            t=(pts[(i+1)%n]-pts[i-1]).normalized();side=(t0 if t0 else t.orthogonal());side=(side-t*side.dot(t)).normalized();t0=side;up=t.cross(side);rows.append([pts[i]+(side*math.cos(TAU*k/sides)+up*math.sin(TAU*k/sides))*r for k in range(sides)])
        # The frame turns along the loop, so join the last ring to the best matching start.
        shift=min(range(sides),key=lambda s:sum((rows[-1][k]-rows[0][(k+s)%sides]).length for k in range(sides)));v=[q for q in rows for q in q];m=sides
        f=[(i*m+k,i*m+(k+1)%m,(i+1)*m+(k+1)%m,(i+1)*m+k) for i in range(n-1) for k in range(m)]+[((n-1)*m+k,(n-1)*m+(k+1)%m,(k+1+shift)%m,(k+shift)%m) for k in range(m)]
        o=raw(name,v,f,mat,parent);outward(o.data);return o
    return tube(name,pts,r,mat,parent,sides,smooth=False)

# ---------- graphics on a surface ----------
SIDE=lambda s=LEFT:(lambda u,v:((u,3*s,v),(0,-s,0)))          # u=x, v=z, seen from one side
TOP=lambda u,v:((u,v,3),(0,0,-1))                             # u=x, v=y, seen from above
FRONT=lambda u,v:((4,u,v),(-1,0,0))                           # u=y, v=z, seen from the nose
REAR=lambda u,v:((-4,u,v),(1,0,0))
def around(c):
    """Decal view from outside toward a centre: u turns left, v lifts, in radians from straight ahead."""
    c=Vector(c)
    def view(u,v):d=Vector((math.cos(v)*math.cos(u),math.cos(v)*math.sin(u),math.sin(v)));return c+d*2,-d
    return view
def inside(p,outlines):
    """Even-odd test, so an outline inside another one is a hole."""
    odd=False
    for line in outlines:
        for i in range(len(line)):
            (x0,y0),(x1,y1)=line[i-1][:2],line[i][:2]
            if (y0>p.y)!=(y1>p.y) and p.x<(x1-x0)*(p.y-y0)/(y1-y0)+x0:odd=not odd
    return odd
def decal(name,outlines,view,on,mat,parent=None,lift=.0012,cell=.02):
    """Lay flat outlines (outer ones and holes) on a surface. It takes the surface's own normals, so it reads as paint."""
    on=on if isinstance(on,Surface) else Surface(on);outlines=[outlines] if not isinstance(outlines[0][0],(list,tuple,Vector)) else outlines;pts=[];edges=[]
    for line in outlines:
        dense=[]
        for i in range(len(line)):
            a,b=Vector(line[i]),Vector(line[(i+1)%len(line)]);k=max(1,int((b-a).length/cell));dense+=[a.lerp(b,j/k) for j in range(k)]
        s=len(pts);pts+=dense;edges+=[(s+i,s+(i+1)%len(dense)) for i in range(len(dense))]
    lo=[min(p[i] for p in pts) for i in(0,1)];hi=[max(p[i] for p in pts) for i in(0,1)];nx,ny=[max(1,int((hi[i]-lo[i])/cell)) for i in(0,1)]
    if nx*ny<60000:pts+=[Vector((lo[0]+(i+.5)*cell,lo[1]+(j+.5)*cell)) for i in range(nx) for j in range(ny)]
    v,_,f,*_=delaunay_2d_cdt([Vector((p[0],p[1])) for p in pts],edges,[],1,1e-5);f=[q for q in f if inside(sum((v[i] for i in q),Vector((0,0)))/len(q),outlines)] if len(outlines)>1 else f;hits=[on.ray(*view(p.x,p.y)) for p in v];new={};co=[];no=[]
    for i,h in enumerate(hits):
        if h:new[i]=len(co);co.append(h[0]+h[1]*lift);no.append(h[1])
    faces=[tuple(new[i] for i in q) for q in f if all(i in new for i in q)];faces=[q for q in faces if max((co[q[i]]-co[q[i-1]]).length for i in range(len(q)))<cell*7]
    if not faces:raise ValueError(f'decal {name} misses its surface')
    o=raw(name,co,faces,mat,parent)
    for p in o.data.polygons:
        if p.normal.dot(no[p.vertices[0]])<0:p.flip()
    o.data.normals_split_custom_set_from_vertices([tuple(n) for n in no]);o['faces']='set';return o
def recess(name,outline,view,on,depth,mat,out=.02,cell=.02,straight=False):
    """Cutter for carve: sinks an outline into a surface by an even depth, with mat on the floor and walls.
    straight pushes along the view instead of the surface normal, for deep holes."""
    o=decal(name,outline,view,on,mat,None,0,cell);me=o.data;n=[v.normal.copy() for v in me.vertices];v=[p.co.copy() for p in me.vertices];n=[-Vector(view(0,0)[1]).normalized()]*len(v) if straight else n;k=len(v);faces=[tuple(p.vertices) for p in me.polygons];count={}
    for f in faces:
        for i in range(len(f)):e=(f[i-1],f[i]);count[e]=1
    wall=[(b,a,a+k,b+k) for a,b in count if (b,a) not in count];bpy.data.objects.remove(o,do_unlink=True)
    c=raw(name,[p+q*out for p,q in zip(v,n)]+[p-q*depth for p,q in zip(v,n)],faces+[tuple(i+k for i in reversed(f)) for f in faces]+wall,mat,None,False);outward(c.data);return c
def stripe(points,width,taper=(1,1)):
    """Closed outline of a line with thickness, for decals and panel gaps."""
    p=resample([(x,y,0) for x,y in points],10*(len(points)-1)+1);l=[];r=[]
    for i,q in enumerate(p):
        t=(p[min(i+1,len(p)-1)]-p[max(i-1,0)]).normalized();k=i/(len(p)-1);w=width/2*(taper[0]*(1-k)+taper[1]*k)*(1);s=Vector((-t.y,t.x,0))*w;l.append((q+s)[:2]);r.append((q-s)[:2])
    return [*l,*reversed(r)]
def seam(name,points,view,on,mat,parent=None,width=.0045,lift=.0008):return decal(name,stripe(points,width),view,on,mat,parent,lift,cell=.012)
def smooth_outline(points,times=2):
    """Round a polygon by corner cutting; a point given as (x,y,1) stays sharp."""
    p=[(Vector(q[:2]),len(q)>2) for q in points]
    for _ in range(times):
        out=[]
        for i in range(len(p)):
            (z,_),(a,hard),(b,_)=p[i-1],p[i],p[(i+1)%len(p)]
            if hard:out.append((a,True))
            else:out+=[(a.lerp(z,.25),False),(a.lerp(b,.25),False)]
        p=out
    return [tuple(q) for q,_ in p]
DIGITS={  # blocky racing numerals in a 1 x 1.5 box, slanted when placed
    '3':[[(0,0),(.8,0),(1,.2),(1,.62),(.86,.76),(1,.9),(1,1.3),(.8,1.5),(0,1.5),(.14,1.2),(.68,1.2),(.68,.92),(.3,.92),(.3,.62),(.68,.62),(.68,.3),(0,.3)]],
    '6':[[(.2,0),(.8,0),(1,.2),(1,.72),(.8,.92),(.32,.92),(.32,1.2),(.96,1.2),(.82,1.5),(.2,1.5),(0,1.3),(0,.2)],[(.32,.3),(.68,.3),(.68,.62),(.32,.62)]],
    '8':[[(.2,0),(.8,0),(1,.2),(1,.62),(.86,.76),(1,.9),(1,1.3),(.8,1.5),(.2,1.5),(0,1.3),(0,.9),(.14,.76),(0,.62),(0,.2)],[(.32,.3),(.68,.3),(.68,.62),(.32,.62)],[(.32,.9),(.68,.9),(.68,1.2),(.32,1.2)]],
    '2':[[(0,0),(1,0),(.88,.3),(.42,.3),(1,.84),(1,1.3),(.8,1.5),(.1,1.5),(.1,1.2),(.68,1.2),(.68,.96),(0,.34)]],
    '7':[[(.2,0),(.55,0),(1,1.15),(1,1.5),(0,1.5),(.13,1.2),(.62,1.2)]]}
def number(text,at,height,slant=.18,gap=.16,flip=1):
    """Outlines of a race number centred on `at` in decal coordinates. flip=-1 for views where u runs to the left."""
    k=height/1.5;w=len(text)+gap*(len(text)-1);out=[]
    for i,c in enumerate(text):
        for line in DIGITS[c]:out.append([(at[0]+flip*k*(x+i*(1+gap)-w/2+(y-.75)*slant),at[1]+k*(y-.75)) for x,y in line])
    return out

# ---------- textures ----------
def picture(key,name,pixels):
    """Save an H x W x 3 array (0..1, row 0 at the bottom) as a PNG next to the car's other build files. Colours are already sRGB."""
    from kit import ROOT
    out=ROOT/f'GeneratedInput/cars/{key}/textures';out.mkdir(parents=True,exist_ok=True);h,w=pixels.shape[:2];im=bpy.data.images.new(name,w,h,alpha=False);im.colorspace_settings.name='Non-Color'
    im.pixels.foreach_set(np.concatenate([np.clip(pixels,0,1),np.ones((h,w,1))],2).astype(np.float32).ravel());im.filepath_raw=str(out/f'{name}.png');im.file_format='PNG';im.save();bpy.data.images.remove(im);return out/f'{name}.png'
def srgb(c):c=np.clip(np.asarray(c,float),0,1);return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def noise(h,w,cells,seed=0,octaves=4):
    """Smooth tiling noise around 0, roughly -1..1."""
    r=np.random.default_rng(seed);out=np.zeros((h,w));amp=1.
    for _ in range(octaves):
        g=r.random((cells,cells))*2-1;y=np.arange(h)/h*cells;x=np.arange(w)/w*cells;i,j=y.astype(int),x.astype(int);fy,fx=[(f*f*(3-2*f)) for f in (y-i,x-j)];a=lambda p,q:g[np.ix_((i+p)%cells,(j+q)%cells)]
        out+=amp*((a(0,0)*(1-fx)+a(0,1)*fx)*(1-fy)[:,None]+(a(1,0)*(1-fx)+a(1,1)*fx)*fy[:,None]);amp*=.5;cells*=2
    return out/1.6
def unwrap(o,fn):
    """Set UVs from positions: fn(array Nx3) -> array Nx2."""
    me=o.data;co=np.empty(len(me.vertices)*3);me.vertices.foreach_get('co',co);uv=fn(co.reshape(-1,3));idx=np.empty(len(me.loops),int);me.loops.foreach_get('vertex_index',idx)
    layer=me.uv_layers.active or me.uv_layers.new(name='UVMap');layer.data.foreach_set('uv',uv[idx].astype(np.float32).ravel());return o
