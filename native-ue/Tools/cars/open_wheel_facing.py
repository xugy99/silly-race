"""Turns every surface to its visible side. The game draws faces from the front only, Blender draws both sides."""
import math
import bmesh,bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

FAR=1.          # metres a ray may travel before the side counts as open

def _tree(objects):
    """Everything solid. Glass lets the sky through."""
    verts,faces=[],[]
    for o in objects:
        k=len(verts);change=o.matrix_world;clear={i for i,m in enumerate(o.data.materials) if m and any(w in m.name.lower() for w in('glass','lens','screen'))};verts+=[change@v.co for v in o.data.vertices];faces+=[[k+i for i in p.vertices] for p in o.data.polygons if p.material_index not in clear]
    return BVHTree.FromPolygons(verts,faces)

def _shells(b):
    """Groups of faces that hang together."""
    left=set(b.faces)
    while left:
        stack=[left.pop()];shell=list(stack)
        while stack:
            for e in stack.pop().edges:
                for f in e.link_faces:
                    if f in left:left.remove(f);stack.append(f);shell.append(f)
        yield shell

def _volume(shell):
    middle=shell[0].verts[0].co.copy();total=0.
    for f in shell:
        a=f.verts[0].co-middle
        for v,w in zip(f.verts[1:],f.verts[2:]):total+=a.dot((v.co-middle).cross(w.co-middle))
    return total

def _fan(n):
    """Directions over the half ball around n."""
    a=n.orthogonal().normalized();b=n.cross(a);yield n
    for tilt,count in((.5,5),(1.05,7)):
        for i in range(count):t=2*math.pi*(i+tilt)/count;yield n*math.cos(tilt)+(a*math.cos(t)+b*math.sin(t))*math.sin(tilt)
def _open_side(shell,change,tree):
    """Positive when the front of these faces sees more sky than the back. Hollow space inside the car sees none."""
    turn=change.to_3x3();step=max(1,len(shell)//70);sky=near=0.
    for f in shell[::step]:
        n=(turn@f.normal).normalized();p=change@f.calc_center_median();area=f.calc_area()
        for sign in(1,-1):
            for i,way in enumerate(_fan(n*sign)):
                hit=tree.ray_cast(p+n*sign*4e-5,way,6.)[3];sky+=sign*area*(hit is None)
                if i==0:near+=sign*area*min(hit or FAR,FAR)
    return sky if abs(sky)>1e-9 else near

def face_out(parts,keep=()):
    """parts: the exported empties. keep: names of objects that already face the right way."""
    bpy.context.view_layer.update();everything=[o for t in parts for o in t.children_recursive if o.type=='MESH' and len(o.data.polygons)];tree=_tree(everything);turned=[]
    for o in everything:
        if o.name.split('.')[0] in keep:continue
        b=bmesh.new();b.from_mesh(o.data);b.normal_update();wrong,sheets=[],[]
        for shell in _shells(b):
            if all(len(e.link_faces)==2 for f in shell for e in f.edges):
                if _volume(shell)<0:wrong+=shell
            else:sheets.append(shell)
        # Many small sheets of one object, such as the cells of a mesh, are built alike and vote together.
        for group in ([[f for s in sheets for f in s]] if len(sheets)>12 else sheets):
            if _open_side(group,o.matrix_world,tree)<0:wrong+=group
        if wrong:bmesh.ops.reverse_faces(b,faces=wrong);b.to_mesh(o.data);turned.append(o.name)
        b.free()
    print('TURNED',len(turned),'of',len(everything),sorted({n.split('.')[0] for n in turned}))
