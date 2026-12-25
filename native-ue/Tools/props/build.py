"""Trackside props shared by every course. Run: Tools/blender.sh Tools/props/build.py [-- preview FOLDER]

Each prop is its own mesh in GeneratedInput/Props.glb, origin on the ground, +X facing the track.
Unreal path after Tools/ue.py props: /Game/Generated/Props/<Name>
"""
import math,sys
from pathlib import Path
import bmesh,bpy
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
import kit
from people import person

OUT=kit.ROOT/'GeneratedInput/Props.glb'
COLOURS={'Cloth':(.42,.09,.02),'Denim':(.03,.045,.09),'Shoe':(.02,.02,.022),'Skin':(.45,.24,.15),'Hair':(.04,.025,.015),'Cap':(.45,.12,.01),'HiVis':(.75,.16,.01),'PropWhite':(.68,.68,.66),'PropDark':(.03,.032,.036),'PropSteel':(.5,.52,.54),'PropOrange':(.62,.14,.01),'PropBlue':(.02,.07,.22),
    'PropGlass':(.01,.013,.016),'PropCanvas':(.62,.61,.57),'PropRubber':(.02,.02,.021),'PropLamp':(1,.93,.8),'PropScreen':(.05,.2,.35),'PropConcrete':(.36,.35,.33),'WireMesh':(.45,.46,.47),'FlagCloth':(.6,.1,.03)}
M={}

def finish(o,slot,bevel=.012):
    o.name='part'
    o.data.materials.clear();o.data.materials.append(M[slot])
    if bevel:b=o.modifiers.new('Edge','BEVEL');b.width=bevel;b.segments=2;b.limit_method='ANGLE';b.harden_normals=False
    for p in o.data.polygons:p.use_smooth=True
    n=o.modifiers.new('Normals','WEIGHTED_NORMAL');n.keep_sharp=True
    return o
def box(at,size,slot,bevel=.012,turn=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=at,rotation=turn);o=bpy.context.object;o.scale=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return finish(o,slot,min(bevel,min(size)*.3))
def tube(a,b,radius,slot,sides=12):
    a,b=Vector(a),Vector(b);bpy.ops.mesh.primitive_cylinder_add(vertices=sides,radius=radius,depth=(b-a).length,location=(a+b)/2,rotation=(b-a).to_track_quat('Z','Y').to_euler());return finish(bpy.context.object,slot,0)
def ring(at,major,minor,slot,axis='Z'):
    turn={'Z':(0,0,0),'X':(0,math.pi/2,0),'Y':(math.pi/2,0,0)}[axis];bpy.ops.mesh.primitive_torus_add(location=at,rotation=turn,major_radius=major,minor_radius=minor,major_segments=28,minor_segments=12);return finish(bpy.context.object,slot,0)
def sheet(corners,slot,cells=1):
    mesh=bpy.data.meshes.new('Sheet');mesh.from_pydata(corners,[],[(0,1,2,3)]);uv=mesh.uv_layers.new(name='UVMap');w=(Vector(corners[1])-Vector(corners[0])).length;h=(Vector(corners[3])-Vector(corners[0])).length
    for loop,p in zip(uv.data,((0,0),(w,0),(w,h),(0,h))):loop.uv=(p[0]*cells,p[1]*cells)
    o=bpy.data.objects.new('Sheet',mesh);bpy.context.scene.collection.objects.link(o);mesh.materials.append(M[slot]);return o
def group(name,parts):
    root=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(root)
    for p in parts:p.parent=root
    return root

def catch_fence():
    """4 m bay: posts lean over the track, wire mesh and tension cables."""
    parts=[tube((0,-2,0),(0,-2,2.6),.045,'PropSteel'),tube((0,-2,2.6),(.55,-2,3.3),.045,'PropSteel'),box((0,-2,.03),(.24,.24,.06),'PropSteel')]
    parts+=[sheet([(.05,-2,.95),(.05,2,.95),(.05,2,2.6),(.05,-2,2.6)],'WireMesh'),sheet([(.05,-2,2.6),(.05,2,2.6),(.6,2,3.3),(.6,-2,3.3)],'WireMesh')]
    return group('CatchFence',parts+[tube((.06,-2,z),(.06,2,z),.009,'PropSteel',6) for z in (1.0,1.5,2.05,2.6)]+[tube((.6,-2,3.3),(.6,2,3.3),.009,'PropSteel',6)])
def tyre_wall():
    parts=[]
    for row in range(2):
        for k in range(3):
            for level in range(4):parts.append(ring((-.3-row*.6,-.62+k*.62,.12+level*.215),.215,.105,'PropRubber'))
    belt=box((.03,0,.46),(.025,1.86,.9),'PropWhite',.008);return group('TyreWall',parts+[belt]+[box((.045,0,z),(.012,1.86,.05),'PropDark',.004) for z in (.2,.72)])
def flag():
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=22,y_subdivisions=10,size=1,location=(0,0,0));o=bpy.context.object
    for v in o.data.vertices:
        u=v.co.x+.5;x,z=u*1.9,v.co.y*1.15;v.co=((.10+.20*u)*u**.4*math.sin(u*8.5+z*1.1)+.05*u*math.sin(u*19-z*3),x*(.95-.03*math.sin(u*8)),6.0+z*(1-.06*u)-.30*u*u)
    finish(o,'FlagCloth',0);o.modifiers.new('Thick','SOLIDIFY').thickness=.004;return group('Flag',[tube((0,0,0),(0,0,6.7),.035,'PropSteel'),_ball((0,0,6.73),.06,'PropSteel'),o])
def _ball(at,radius,slot):bpy.ops.mesh.primitive_uv_sphere_add(segments=14,ring_count=8,radius=radius,location=at);return finish(bpy.context.object,slot,0)
def marshal_post():
    parts=[box((0,0,.12),(2.4,3.2,.24),'PropConcrete',.03),box((-.95,0,1.35),(.08,3.0,2.2),'PropOrange'),box((0,-1.46,1.35),(1.9,.08,2.2),'PropOrange'),box((0,1.46,1.35),(1.9,.08,2.2),'PropOrange'),box((.92,0,.75),(.08,2.9,1.0),'PropOrange'),box((0,0,2.56),(2.5,3.4,.1),'PropWhite',.03)]
    parts+=[tube((.92,y,1.2),(.92,y,2.5),.035,'PropSteel') for y in (-1.4,1.4)]+[box((1.02,0,2.86),(.12,1.15,.62),'PropDark',.03),box((1.09,0,2.86),(.02,1.0,.5),'PropScreen',.004),box((-.4,.9,.62),(.5,.5,.8),'PropBlue'),tube((.6,-1.2,.25),(.6,-1.2,.75),.085,'PropOrange',16)];return group('MarshalPost',parts)
def light_mast():
    parts=[tube((0,0,0),(0,0,18),.16,'PropSteel',14),box((0,0,.25),(.8,.8,.5),'PropConcrete',.04),tube((0,-1.5,17.6),(0,1.5,17.6),.06,'PropSteel')]
    for k in range(4):
        for z in (17.3,17.95):parts+=[box((.18,-1.2+.8*k,z),(.3,.62,.42),'PropDark',.03,(0,.5,0)),box((.33,-1.2+.8*k,z-.08),(.015,.54,.34),'PropLamp',.003,(0,.5,0))]
    return group('LightMast',parts)
def camera_tower():
    parts=[tube((x,y,0),(x*.85,y*.85,5.2),.035,'PropSteel',8) for x in (-.8,.8) for y in (-.8,.8)]
    for z in range(5):
        for s in (-1,1):parts+=[tube((.8*s,-.8,z),(.8*s,.8,z+1),.018,'PropSteel',6),tube((-.8,.8*s,z),(.8,.8*s,z+1),.018,'PropSteel',6),tube((.8*s,-.8,z+1),(.8*s,.8,z+1),.022,'PropSteel',6),tube((-.8,.8*s,z+1),(.8,.8*s,z+1),.022,'PropSteel',6)]
    parts+=[box((0,0,5.25),(1.9,1.9,.09),'PropDark'),tube((.35,0,5.3),(.35,0,6.5),.045,'PropDark'),box((.42,0,6.68),(.62,.26,.34),'PropDark',.03),tube((.7,0,6.68),(1.0,0,6.68),.09,'PropDark',18),box((-.1,0,7.35),(1.9,1.9,.04),'PropCanvas',.01)]
    parts+=[tube((s*.9,-.9,z),(s*.9,.9,z),.02,'PropSteel',6) for s in (-1,1) for z in (5.8,6.3)]+[tube((s*.9,t*.9,5.3),(s*.9*(1 if s<0 else 1),t*.9,7.35),.022,'PropSteel',6) for s in (-1,1) for t in (-1,1)];return group('CameraTower',parts)
def wheel_pair(x,y,r=.5,width=.32):
    out=[]
    for s in (-1,1):bpy.ops.mesh.primitive_cylinder_add(vertices=30,radius=r,depth=width,location=(x,s*y,r),rotation=(math.pi/2,0,0));out.append(finish(bpy.context.object,'PropRubber',.05));bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=r*.56,depth=width+.02,location=(x,s*y,r),rotation=(math.pi/2,0,0));out.append(finish(bpy.context.object,'PropSteel',.03))
    return out
def transporter():
    """Race transporter, cab at +X, 16 m long."""
    parts=[box((-2.2,0,2.55),(12.6,2.5,2.9),'PropWhite',.08),box((-2.2,0,1.0),(12.4,2.46,.35),'PropDark',.03),box((-2.2,-1.262,2.2),(12.0,.012,.5),'PropOrange',.003),box((-2.2,1.262,2.2),(12.0,.012,.5),'PropOrange',.003),box((-2.2,-1.262,3.1),(5.2,.012,.7),'PropBlue',.003),box((-2.2,1.262,3.1),(5.2,.012,.7),'PropBlue',.003)]
    cab=box((5.65,0,2.15),(2.2,2.45,2.9),'PropOrange',.22);parts+=[cab,box((6.72,0,2.65),(.06,2.15,1.05),'PropGlass',.02),box((5.75,-1.225,2.75),(1.15,.03,.8),'PropGlass',.01),box((5.75,1.225,2.75),(1.15,.03,.8),'PropGlass',.01),box((6.77,0,1.25),(.08,2.2,.85),'PropDark',.03),box((5.4,0,3.85),(1.7,2.2,.6),'PropOrange',.2),box((6.72,0,.55),(.25,2.45,.42),'PropDark',.08)]
    parts+=[box((6.8,s*.88,.82),(.06,.42,.2),'PropLamp',.02) for s in (-1,1)]+[box((6.85,s*1.42,2.75),(.16,.2,.75),'PropDark',.05) for s in (-1,1)]
    for x in (5.6,2.7,-4.6,-5.95,-7.3):parts+=wheel_pair(x,1.04)
    return group('Transporter',parts)
def hospitality():
    parts=[box((0,0,1.7),(5.2,13,3.1),'PropDark',.05),box((0,0,3.42),(6.6,14,.35),'PropWhite',.08),box((-.3,0,5.0),(4.4,12,2.8),'PropDark',.05),box((.1,0,6.62),(6.0,13.4,.32),'PropWhite',.08),box((3.24,0,3.6),(.03,13.4,.12),'PropOrange',.005)]
    for floor,x in ((1.75,2.62),(5.05,1.92)):
        for k in range(8):parts.append(box((x,-5.4+k*1.54,floor),(.05,1.42,2.35),'PropGlass',.01))
    parts+=[tube((3.15,-6.6+k*1.2,3.6),(3.15,-6.6+k*1.2,4.65),.022,'PropSteel',8) for k in range(12)]+[tube((3.15,-6.6,z),(3.15,6.6,z),.024,'PropSteel',8) for z in (4.15,4.65)]
    return group('Hospitality',parts)
def tent():
    parts=[tube((x,y,0),(x,y,2.5),.04,'PropSteel') for x in (-2.4,2.4) for y in (-2.4,2.4)];mesh=bpy.data.meshes.new('Roof');e=2.55;ringp=[(-e,-e,2.45),(e,-e,2.45),(e,e,2.45),(-e,e,2.45)];mid=[(x*.45,y*.45,3.15) for x,y,_ in ringp];mesh.from_pydata([*ringp,*mid,(0,0,4.3)],[],[(k,(k+1)%4,4+(k+1)%4,4+k) for k in range(4)]+[(4+k,4+(k+1)%4,8) for k in range(4)])
    roof=bpy.data.objects.new('Roof',mesh);bpy.context.scene.collection.objects.link(roof);finish(roof,'PropCanvas',0);s=roof.modifiers.new('Thick','SOLIDIFY');s.thickness=.02;parts.append(roof);parts+=[box((0,s*2.52,2.32),(5.05,.02,.3),'PropOrange',.004) for s in (-1,1)]+[box((s*2.52,0,2.32),(.02,5.05,.3),'PropOrange',.004) for s in (-1,1)];return group('Tent',parts)
def crowd_barrier():
    parts=[tube((0,-1.1,.18),(0,-1.1,1.1),.02,'PropSteel',8),tube((0,1.1,.18),(0,1.1,1.1),.02,'PropSteel',8),tube((0,-1.1,1.1),(0,1.1,1.1),.02,'PropSteel',8),tube((0,-1.1,.18),(0,1.1,.18),.02,'PropSteel',8)]+[tube((0,-1+k*.125,.18),(0,-1+k*.125,1.1),.007,'PropSteel',6) for k in range(17)]
    return group('CrowdBarrier',parts+[box((0,s*.85,.03),(.55,.05,.03),'PropSteel',.004) for s in (-1,1)])
def big_screen():
    parts=[box((0,0,4.6),(.5,7.2,4.2),'PropDark',.05),box((.262,0,4.6),(.02,6.9,3.9),'PropScreen',.003),box((-.6,0,.4),(2.4,6.6,.8),'PropDark',.05)]+[tube((-.4,s*2.6,.6),(-.1,s*2.6,2.6),.12,'PropSteel') for s in (-1,1)];return group('BigScreen',parts)
def cone():
    bpy.ops.mesh.primitive_cone_add(vertices=20,radius1=.15,radius2=.035,depth=.68,location=(0,0,.38));body=finish(bpy.context.object,'PropOrange',0);bpy.ops.mesh.primitive_cone_add(vertices=20,radius1=.118,radius2=.088,depth=.17,location=(0,0,.42));band=finish(bpy.context.object,'PropWhite',0);return group('TrafficCone',[body,band,box((0,0,.025),(.4,.4,.05),'PropDark',.015)])

def people():
    made=[];n=0
    for pose in ('StandA','StandB','StandC','StandD','SitA','SitB','SitC','SitD'):
        for variant in range(2):made.append(person(f'{pose}{variant+1}',pose,M,17+n,cap=(n%3==1)));n+=1
    return made+[person('MarshalA','StandA',M,91,cap=True,vest=True),person('MarshalB','StandB',M,92,cap=True,vest=True)]

def export(roots):
    made=[]
    for root in roots:name=root.name;part=kit._merged(root);root.name=name+'_root';part.name=part.data.name=name;made.append(part)
    counts={p.data.name:len(p.data.polygons) for p in made};bpy.ops.object.select_all(action='DESELECT')
    for p in made:p.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',use_selection=True,export_yup=True,export_image_format='NONE',export_animations=False);print('PROPS',counts);return made

def preview(parts,folder):
    x=0.
    for p in parts:w=max(1.1,p.dimensions.y+.8);p.location=(0,x+w/2,0);x+=w
    bpy.context.view_layer.update()
    kit.preview(folder,views=(),size=(1600,560),samples=24,interior=[('people',(10.5,5.2,1.7),(0,5.2,.95),34),('seated',(8,15,1.7),(0,15,.8),34),('faces',(2.6,2.6,1.6),(0,2.2,1.2),40),('props',(34,48,7),(0,48,2.6),28)])

if __name__=='__main__':
    kit.reset()
    for name,colour in COLOURS.items():
        m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*colour,1);b.inputs['Roughness'].default_value=.6;M[name]=m
    parts=export([*people(),catch_fence(),tyre_wall(),flag(),marshal_post(),light_mast(),camera_tower(),transporter(),hospitality(),tent(),crowd_barrier(),big_screen(),cone()])
    if 'preview' in sys.argv:preview(parts,sys.argv[sys.argv.index('preview')+1])
