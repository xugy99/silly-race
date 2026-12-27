"""Meshes for items, powers, particles and weather. Run: Tools/blender.sh Tools/effects/build.py [-- preview FOLDER]

Each one is its own mesh in GeneratedInput/Effects.glb. +X is forward, metres, origin at the centre or on the ground.
Unreal path after Tools/ue.py effects: /Game/Generated/Effects/<Name>. Slots get their look in Tools/import_effects.py.
"""
import math,random,sys
from pathlib import Path
import bmesh,bpy
from mathutils import Matrix,Vector
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'cars'))
import kit

OUT=kit.ROOT/'GeneratedInput/Effects.glb'
COLOURS={'BoxFrame':(.05,.055,.065),'BoxEdge':(.05,.8,1.),'BoxGlass':(.35,.75,1.),'BoxCore':(1.,.65,.15),'Egg':(.9,.52,.08),'EggShell':(.9,.7,.35),'MissileBody':(.72,.72,.7),'MissileRed':(.7,.03,.02),'MissileDark':(.03,.032,.036),'MissileSeeker':(.02,.03,.05),
    'Ice':(.6,.85,1.),'Shield':(.2,.7,1.),'Plume':(.1,.6,1.),'Bolt':(.6,.7,1.),'Ring':(1,1,1),'Ball':(1,.4,.05),'Card':(.6,.6,.6),'Mark':(.02,.02,.02),'Chunk':(.2,.18,.16),'Rain':(.7,.8,.9)}
M={}

def finish(o,slot,bevel=0.,smooth=True):
    o.data.materials.clear();o.data.materials.append(M[slot])
    if bevel:b=o.modifiers.new('Edge','BEVEL');b.width=bevel;b.segments=3;b.limit_method='ANGLE'
    for p in o.data.polygons:p.use_smooth=smooth
    if smooth:n=o.modifiers.new('Normals','WEIGHTED_NORMAL');n.keep_sharp=True
    return o
def box(at,size,slot,bevel=.012,turn=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=at,rotation=turn);o=bpy.context.object;o.scale=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return finish(o,slot,bevel)
def lathe(profile,slot,sides=40,axis='X'):
    """Surface of revolution from (along, radius) pairs, with UVs: u around, v along."""
    mesh=bpy.data.meshes.new('Lathe');n=len(profile);verts=[];faces=[]
    for a,r in profile:
        for k in range(sides+1):t=2*math.pi*k/sides;verts.append((a,r*math.cos(t),r*math.sin(t)) if axis=='X' else (r*math.cos(t),r*math.sin(t),a))
    for i in range(n-1):
        for k in range(sides):q=(i*(sides+1)+k,i*(sides+1)+k+1,(i+1)*(sides+1)+k+1,(i+1)*(sides+1)+k);faces.append(q if axis=='X' else q)
    mesh.from_pydata(verts,[],faces);uv=mesh.uv_layers.new(name='UVMap')
    for loop,d in zip(mesh.loops,uv.data):i,k=divmod(loop.vertex_index,sides+1);d.uv=(k/sides,i/(n-1))
    o=bpy.data.objects.new('Lathe',mesh);bpy.context.scene.collection.objects.link(o);shape=bmesh.new();shape.from_mesh(mesh);bmesh.ops.recalc_face_normals(shape,faces=shape.faces);shape.to_mesh(mesh);shape.free();return finish(o,slot)
def sheet(verts,faces,uvs,slot):
    mesh=bpy.data.meshes.new('Sheet');mesh.from_pydata(verts,[],faces);layer=mesh.uv_layers.new(name='UVMap')
    for loop,d in zip(mesh.loops,layer.data):d.uv=uvs[loop.vertex_index]
    o=bpy.data.objects.new('Sheet',mesh);bpy.context.scene.collection.objects.link(o);return finish(o,slot,smooth=False)
def group(name,parts):
    root=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(root)
    for p in parts:p.parent=root
    return root

def item_box():
    """A 1.1 m floating crate: bevelled frame, lit inner rail, thin glass and a faceted core."""
    h=.55;parts=[]
    for a in (-1,1):
        for b in (-1,1):
            bar=.105;inner=.022
            for axis in range(3):
                at=[a*(h-bar/2),b*(h-bar/2)];size=[bar,bar];at.insert(axis,0);size.insert(axis,2*h);parts.append(box(at,size,'BoxFrame',.022))
                e=h-bar-inner*.3;line=[a*e,b*e];ls=[inner,inner];line.insert(axis,0);ls.insert(axis,2*(h-bar));parts.append(box(line,ls,'BoxEdge',.004))
    for axis in range(3):
        for s in (-1,1):
            size=[2*(h-.09)]*3;size[axis]=.012;at=[0,0,0];at[axis]=s*(h-.05);parts.append(box(at,size,'BoxGlass',.002))
            # Corner bolts on every face keep the frame from looking like plain bars.
            for u in (-1,1):
                for v in (-1,1):
                    c=[u*(h-.0525),v*(h-.0525)];c.insert(axis,s*h);turn=[(0,math.pi/2,0),(math.pi/2,0,0),(0,0,0)][axis]
                    bpy.ops.mesh.primitive_cylinder_add(vertices=6,radius=.026,depth=.02,location=c,rotation=turn);parts.append(finish(bpy.context.object,'BoxEdge',.003))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.23,location=(0,0,0));core=bpy.context.object;core.scale=(.8,.8,1.25);parts.append(finish(core,'BoxCore',.008,False));return group('ItemBox',parts)
def egg():
    profile=[]
    for i in range(33):t=math.pi*i/32;z=-math.cos(t);r=math.sin(t)*(1-.17*z);profile.append((.46*(z+1),.345*r+1e-5))
    return group('Egg',[lathe(profile,'Egg',48,'Z')])
def egg_shell():
    """One curved shell piece with thickness and a torn edge."""
    rng=random.Random(4);bpy.ops.mesh.primitive_uv_sphere_add(segments=36,ring_count=20,radius=.17);o=bpy.context.object;shape=bmesh.new();shape.from_mesh(o.data)
    bmesh.ops.delete(shape,geom=[v for v in shape.verts if v.co.z<.095+.028*math.sin(math.atan2(v.co.y,v.co.x)*7)+rng.uniform(-.006,.006)],context='VERTS');shape.to_mesh(o.data);shape.free();o.location=(0,0,-.12);bpy.ops.object.transform_apply(location=True)
    s=o.modifiers.new('Thick','SOLIDIFY');s.thickness=.008;return group('EggShell',[finish(o,'EggShell')])
def missile():
    """1.5 m body: seeker nose, painted bands, cruciform fins, nozzle."""
    body=lathe([(-.62,.0001),(-.62,.075),(-.60,.092),(-.20,.095),(.36,.095),(.38,.095)],'MissileBody');nose=lathe([(.38,.095),(.46,.093),(.56,.082),(.66,.060),(.72,.034),(.745,.0001)],'MissileSeeker')
    bands=[lathe([(a,.0955),(a+.002,.0985),(a+w-.002,.0985),(a+w,.0955)],slot) for a,w,slot in ((-.5,.05,'MissileRed'),(.2,.11,'MissileRed'),(.335,.045,'MissileDark'),(-.08,.012,'MissileDark'),(.05,.012,'MissileDark'))]
    nozzle=lathe([(-.60,.07),(-.68,.055),(-.74,.075),(-.755,.078),(-.75,.066),(-.69,.04),(-.64,.0001)],'MissileDark');fins=[]
    for k in range(4):
        t=math.pi/4+k*math.pi/2
        for root,tip,span,chord,slot in ((-.60,-.66,.17,.24,'MissileRed'),(.02,-.05,.10,.12,'MissileDark')):
            mesh=bpy.data.meshes.new('Fin');w=.006;pts=[(root+chord,.09),(root,.09),(tip,.09+span),(tip+chord*.45,.09+span)];mesh.from_pydata([(x,s*w,z) for s in (-1,1) for x,z in pts],[],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)])
            o=bpy.data.objects.new('Fin',mesh);bpy.context.scene.collection.objects.link(o);o.rotation_euler=(t,0,0);shape=bmesh.new();shape.from_mesh(mesh);bmesh.ops.recalc_face_normals(shape,faces=shape.faces);shape.to_mesh(mesh);shape.free();fins.append(finish(o,slot,.002))
    return group('Missile',[body,nose,*bands,nozzle,*fins])
def crystal(at,direction,length,radius,rng,slot='Ice'):
    """Six-sided pointed prism with uneven facets."""
    sides=6;verts=[];turn=rng.uniform(0,1);pinch=[rng.uniform(.75,1.2) for _ in range(sides)]
    for z,r in ((-.12,.75),(.62,1.),(.80,.62)):
        for k in range(sides):t=2*math.pi*(k+turn)/sides;verts.append((radius*r*pinch[k]*math.cos(t),radius*r*pinch[k]*math.sin(t),length*(z+rng.uniform(-.03,.03)*(z>0))))
    verts.append((radius*rng.uniform(-.25,.25),radius*rng.uniform(-.25,.25),length));faces=[(i*sides+k,i*sides+(k+1)%sides,(i+1)*sides+(k+1)%sides,(i+1)*sides+k) for i in range(2) for k in range(sides)]+[(2*sides+k,2*sides+(k+1)%sides,3*sides) for k in range(sides)]
    mesh=bpy.data.meshes.new('Crystal');mesh.from_pydata(verts,[],faces);o=bpy.data.objects.new('Crystal',mesh);bpy.context.scene.collection.objects.link(o);o.matrix_world=Matrix.Translation(at)@Vector(direction).to_track_quat('Z','Y').to_matrix().to_4x4();return finish(o,slot,radius*.05,False)
def crystals():
    rng=random.Random(9);spike=[crystal((0,0,0),(0,0,1),1.,.15,rng),*[crystal((.16*math.cos(t),.16*math.sin(t),0),(.55*math.cos(t),.55*math.sin(t),1),rng.uniform(.4,.72),.09,rng) for t in (0.4,1.7,2.9,4.1,5.3)]]
    # Growth around a car, for a body of 5 x 2 x 1.2 m. The middle stays free, so the car remains visible.
    shell=[]
    for k in range(74):
        t=2*math.pi*(k+rng.random()*.8)/74;x,y=2.55*math.cos(t),1.06*math.sin(t);k2=max(abs(math.cos(t))**.4,abs(math.sin(t))**.4);x/=k2;y/=k2;shell.append(crystal((x,y,rng.uniform(-.03,.12)),(math.cos(t)*rng.uniform(.3,1.1),math.sin(t)*rng.uniform(.3,1.1),1),rng.uniform(.25,.85),rng.uniform(.045,.10),rng))
    return [group('IceSpike',spike),group('IceShell',shell)]
def shield():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5,radius=1);return group('Bubble',[finish(bpy.context.object,'Shield')])
def ball():
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5,radius=1);return group('Ball',[finish(bpy.context.object,'Ball')])
def plume():
    """Unit exhaust cone towards -X; the material shapes it."""
    return group('Plume',[lathe([(-i/28,.35+.65*math.sin(math.pi*min(1,i/28*.9+.1))) for i in range(29)],'Plume',28)])
def bolt():
    n=64;return group('Bolt',[sheet([(i/n,s*.5,0) for i in range(n+1) for s in (-1,1)],[(2*i,2*i+2,2*i+3,2*i+1) for i in range(n)],[(i/n,(s+1)/2) for i in range(n+1) for s in (-1,1)],'Bolt')])
def ring():
    n=72;return group('Ring',[sheet([(r*math.cos(2*math.pi*k/n),r*math.sin(2*math.pi*k/n),0) for k in range(n+1) for r in (.55,.8,1.)],[(3*k+j,3*k+j+1,3*k+j+4,3*k+j+3) for k in range(n) for j in range(2)],[(k/n*8,v) for k in range(n+1) for v in (0.,.55,1.)],'Ring')])
def card():return group('Card',[sheet([(0,-.5,-.5),(0,.5,-.5),(0,.5,.5),(0,-.5,.5)],[(0,1,2,3)],[(0,1),(1,1),(1,0),(0,0)],'Card')])
def mark():return group('Mark',[sheet([(0,-.5,0),(1,-.5,0),(1,.5,0),(0,.5,0)],[(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],'Mark')])
def splat():return group('Splat',[sheet([(-.5,-.5,0),(.5,-.5,0),(.5,.5,0),(-.5,.5,0)],[(0,1,2,3)],[(0,0),(1,0),(1,1),(0,1)],'Mark')])
def chunk():
    rng=random.Random(2);bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=.5);o=bpy.context.object
    for v in o.data.vertices:v.co*=rng.uniform(.72,1.1);v.co.x*=1.3;v.co.z*=.7
    return group('Chunk',[finish(o,'Chunk',0,False)])
DROPS=5200  # the same number as in Tools/import_effects.py
def rain(name,count):
    """Tiny cards in a row. The place in the row is the number of the drop; the material spreads them around the camera."""
    verts=[];faces=[];uvs=[];e=.0004
    for i in range(count):
        p=((i+.5)/count-.5,0,0)
        for y,z in ((-1,-1),(1,-1),(1,1),(-1,1)):verts.append((p[0],p[1]+y*e,p[2]+z*e));uvs.append(((y+1)/2,(z+1)/2))
        faces.append((4*i,4*i+1,4*i+2,4*i+3))
    return group(name,[sheet(verts,faces,uvs,'Rain')])

def export(roots):
    made=[]
    for root in roots:name=root.name;part=kit._merged(root);root.name=name+'_root';part.name=part.data.name=name;made.append(part)
    bpy.ops.object.select_all(action='DESELECT')
    for p in made:p.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',use_selection=True,export_yup=True,export_image_format='NONE',export_animations=False);print('EFFECTS',{p.data.name:len(p.data.polygons) for p in made});return made
def preview(parts,folder):
    x=0.
    for p in parts:
        if p.name in('RainField','Bolt','Card','Mark','Splat'):p.hide_render=True;continue
        w=max(.6,p.dimensions.y+.4);p.location=(0,x+w/2,p.dimensions.z/2);x+=w
    bpy.context.view_layer.update();y=lambda n:bpy.data.objects[n].location.y
    kit.preview(folder,views=(),size=(900,600),samples=32,interior=[(n.lower(),(d*.8,y(n)+d*.55,d*.5+.3),(0,y(n),h),55) for n,d,h in (('ItemBox',3.4,.55),('Egg',2.6,.45),('Missile',2.8,.1),('IceSpike',3.,.45),('IceShell',11,.4))])

if __name__=='__main__':
    kit.reset()
    for name,colour in COLOURS.items():
        m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*colour,1);b.inputs['Roughness'].default_value=.3
        if name in('BoxEdge','BoxCore'):b.inputs['Emission Color'].default_value=(*colour,1);b.inputs['Emission Strength'].default_value=3
        if name in('BoxGlass','Ice'):b.inputs['Transmission Weight'].default_value=1.
        if name in('BoxFrame','MissileBody','Egg'):b.inputs['Metallic'].default_value=.8
        M[name]=m
    parts=export([item_box(),egg(),egg_shell(),missile(),*crystals(),shield(),ball(),plume(),bolt(),ring(),card(),mark(),splat(),chunk(),rain('RainField',DROPS)])
    if 'preview' in sys.argv:preview(parts,sys.argv[sys.argv.index('preview')+1])
