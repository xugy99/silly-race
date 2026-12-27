"""Spectators and marshals from the CC0 Human Base Meshes, dressed and posed. Result: +X is where they look, origin on the ground."""
import random
import bmesh,bpy
from mathutils import Matrix,Vector,noise

SOURCE='.cache/people/base.blend'
# Joints of the base bodies in metres (they look along -Y), left side; the right side mirrors X.
JOINTS={'male':dict(hips=(0,.02,.90),waist=(0,.02,1.08),neck=(0,.03,1.40),head=(0,-.02,1.50),top=(0,-.03,1.69),shoulder=(.165,.03,1.345),elbow=(.285,.02,1.10),wrist=(.385,-.05,.87),hand=(.42,-.11,.73),hip=(.092,.0,.89),knee=(.135,.02,.47),ankle=(.175,.06,.09),toe=(.215,-.08,.02)),
    'female':dict(hips=(0,.02,.88),waist=(0,.0,1.05),neck=(0,.02,1.36),head=(0,-.02,1.46),top=(0,-.03,1.64),shoulder=(.145,.02,1.30),elbow=(.245,.02,1.07),wrist=(.345,-.04,.84),hand=(.41,-.09,.72),hip=(.085,.0,.87),knee=(.115,.02,.46),ankle=(.125,.05,.09),toe=(.155,-.11,.02))}
BONES=(('spine',None,'hips','waist'),('chest','spine','waist','neck'),('neck','chest','neck','head'),('skull','neck','head','top'))
LIMBS=(('arm','chest','shoulder','elbow'),('forearm','arm','elbow','wrist'),('hand','forearm','wrist','hand'),('thigh','spine','hip','knee'),('shin','thigh','knee','ankle'),('foot','shin','ankle','toe'))
# Bone directions as (outward, forward, up).
DOWN={'thigh':(.06,.02,-1),'shin':(.03,-.05,-1),'foot':(.25,.95,-.3)}
SEATED={'chest':(0,.10,1),'thigh':(.18,1,-.03),'shin':(.03,-.08,-1),'foot':(.15,1,-.2)}
POSES={'StandA':DOWN|{'arm':(.20,.02,-1),'forearm':(.06,.22,-1),'hand':(.0,.2,-1)},'StandB':DOWN|{'arm':(.22,.18,-1),'forearm':(-.72,.72,.12),'hand':(-1,.25,.1)},
    'StandC':DOWN|{'arm':(.55,.25,.75),'forearm':(-.05,.15,1),'hand':(.1,.1,1)},'StandD':DOWN|{'arm':(.30,.62,-.62),'forearm':(-.42,.45,.85),'hand':(-.3,.4,.6)},
    'SitA':SEATED|{'arm':(.15,.38,-1),'forearm':(-.12,.95,-.18),'hand':(-.1,1,-.3)},'SitB':SEATED|{'chest':(0,.42,1),'arm':(.12,.75,-.8),'forearm':(-.45,.75,-.1),'hand':(-.6,.7,-.1)},
    'SitC':SEATED|{'arm':(.60,.25,.70),'forearm':(-.05,.2,1),'hand':(.1,.1,1)},'SitD':SEATED|{'arm':(.28,.65,-.6),'forearm':(-.42,.45,.85),'hand':(-.3,.4,.6)}}

def _body(kind):
    """The untouched body with an armature and automatic weights, looking along -Y."""
    name=f'GEO-body_{kind}_realistic'
    with bpy.data.libraries.load(str(_root()/SOURCE)) as (_,to):to.objects=[name]
    o=to.objects[0];bpy.context.scene.collection.objects.link(o);o.modifiers.clear();o.location=(0,0,0);o.data.materials.clear();joints=JOINTS[kind]
    bpy.ops.object.armature_add();rig=bpy.context.object;bpy.ops.object.mode_set(mode='EDIT');bones=rig.data.edit_bones;bones.remove(bones[0])
    def add(label,parent,a,b,s=1):
        e=bones.new(label);e.head=Vector(joints[a])*Vector((s,1,1));e.tail=Vector(joints[b])*Vector((s,1,1));e.parent=bones.get(parent) if parent else None
    for label,parent,a,b in BONES:add(label,parent,a,b)
    for s,mark in ((1,'L'),(-1,'R')):
        for label,parent,a,b in LIMBS:add(label+mark,parent if parent in('chest','spine') else parent+mark,a,b,s)
    bpy.ops.object.mode_set(mode='OBJECT');bpy.ops.object.select_all(action='DESELECT');o.select_set(True);rig.select_set(True);bpy.context.view_layer.objects.active=rig;bpy.ops.object.parent_set(type='ARMATURE_AUTO');return o,rig
def _root():
    from pathlib import Path
    return Path(__file__).resolve().parents[2]

def _regions(o,kind,long_sleeves,long_hair):
    """Which vertices each garment covers, from the strongest bone and the height."""
    j=JOINTS[kind];names={g.index:g.name.rstrip('LR') for g in o.vertex_groups};out={k:set() for k in('Cloth','Denim','Shoe','Hair')};chin=j['head'][2]
    for v in o.data.vertices:
        if not v.groups:continue
        bone=names[max(v.groups,key=lambda g:g.weight).group];x,y,z=v.co;belt=j['hips'][2]+.055
        if bone in('spine','chest','thigh') and z>belt or bone=='neck' and z<j['neck'][2]-.01:
            if not(z>j['neck'][2]-.005 and abs(x)<.062):out['Cloth'].add(v.index)
        if bone=='arm' and (long_sleeves or abs(x)<j['shoulder'][0]+.075) or bone=='forearm' and long_sleeves and abs(x)<j['wrist'][0]-.015:out['Cloth'].add(v.index)
        if bone in('spine','thigh','shin') and .075<z<belt+.03:out['Denim'].add(v.index)
        if bone=='foot' or bone=='shin' and z<.11:out['Shoe'].add(v.index)
        if bone in('skull','neck') and (z>chin+.135 or y>-.035 and z>chin+(.0 if long_hair else .045) and not(abs(x)>.066 and y<.015 and z<chin+.09)):out['Hair'].add(v.index)
    return out

def _garment(o,indices,offset,relax,folds,slot,seed):
    """A loose layer over part of the body: pushed out, relaxed so anatomy disappears, with soft folds."""
    shape=bmesh.new();shape.from_mesh(o.data);shape.verts.ensure_lookup_table();shape.faces.ensure_lookup_table()
    bmesh.ops.delete(shape,geom=[f for f in shape.faces if not all(v.index in indices for v in f.verts)],context='FACES');shape.normal_update()
    normals={v:v.normal.copy() for v in shape.verts}
    for v,n in normals.items():v.co+=n*offset
    for _ in range(relax):bmesh.ops.smooth_vert(shape,verts=[v for v in shape.verts if not v.is_boundary],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    shape.normal_update()
    for v in shape.verts:v.co+=v.normal*(folds*noise.noise(Vector((v.co.x*13+seed,v.co.y*13,v.co.z*24)))+offset*.35)
    edge=bmesh.ops.extrude_edge_only(shape,edges=[e for e in shape.edges if e.is_boundary]);
    for v in (g for g in edge['geom'] if isinstance(g,bmesh.types.BMVert)):v.co-=v.normal*offset*.9 if v.normal.length else Vector()
    mesh=bpy.data.meshes.new(slot);shape.to_mesh(mesh);shape.free();g=bpy.data.objects.new(slot,mesh);bpy.context.scene.collection.objects.link(g)
    for group in o.vertex_groups:g.vertex_groups.new(name=group.name)
    mesh.materials.clear();mesh.materials.append(slot if not isinstance(slot,str) else bpy.data.materials[slot]);return g

def _pose(rig,pose,rng):
    directions=dict(POSES[pose]);bpy.context.view_layer.objects.active=rig
    for bone in rig.pose.bones:
        label=bone.name.rstrip('LR') if bone.name[-1] in 'LR' else bone.name
        if label not in directions:
            if label=='skull':bone.rotation_mode='XYZ';bone.rotation_euler=(rng.uniform(-.12,.10),rng.uniform(-.45,.45),0)
            continue
        out,ahead,up=directions[label];side=0 if label=='chest' else (-1 if bone.name.endswith('R') else 1);wobble=.07;want=Vector((out*side+rng.uniform(-wobble,wobble),-ahead+rng.uniform(-wobble,wobble),up)).normalized()
        now=bone.matrix.copy();axis=(now.to_3x3()@Vector((0,1,0))).normalized();turn=axis.rotation_difference(want).to_matrix().to_4x4();bone.matrix=Matrix.Translation(now.translation)@turn@Matrix.Translation(-now.translation)@now;bpy.context.view_layer.update()

def person(name,pose,mats,seed,cap=False,vest=False):
    rng=random.Random(seed);kind='female' if seed%2 and not vest else 'male';long_sleeves=vest or rng.random()<.5;long_hair=kind=='female';o,rig=_body(kind)
    regions=_regions(o,kind,long_sleeves,long_hair);layers=[_garment(o,regions['Cloth'],.013,9,.012,'HiVis' if vest else 'Cloth',seed),_garment(o,regions['Denim'],.009,6,.009,'HiVis' if vest else 'Denim',seed+5),_garment(o,regions['Shoe'],.013,16,0.,'Shoe',seed),_garment(o,regions['Hair'],.017 if not cap else .021,5,.007 if not cap else 0.,'Cap' if cap else 'Hair',seed)]
    if cap:
        j=JOINTS[kind];bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=10,radius=1,location=(0,-.135,j['top'][2]-.052),rotation=(.12,0,0));brim=bpy.context.object;brim.scale=(.078,.078,.006);bpy.ops.object.transform_apply(location=True,rotation=True,scale=True);brim.data.materials.append(mats['Cap']);group=brim.vertex_groups.new(name='skull');group.add(range(len(brim.data.vertices)),1.,'REPLACE');layers.append(brim)
    # Skin under a garment is removed, except near its edges.
    covered=set();shape=bmesh.new();shape.from_mesh(o.data);shape.verts.ensure_lookup_table()
    for region in regions.values():covered|={v for v in region if all(e.other_vert(shape.verts[v]).index in region for e in shape.verts[v].link_edges)}
    bmesh.ops.delete(shape,geom=[f for f in shape.faces if all(v.index in covered for v in f.verts)],context='FACES');shape.to_mesh(o.data);shape.free();o.data.materials.append(mats['Skin'])
    parts=[o,*layers]
    for p in parts:
        for polygon in p.data.polygons:polygon.use_smooth=True
        if p is not o:p.parent=rig;p.modifiers.new('Rig','ARMATURE').object=rig
    _pose(rig,pose,rng);graph=bpy.context.evaluated_depsgraph_get();made=[bpy.data.meshes.new_from_object(p.evaluated_get(graph),preserve_all_data_layers=True,depsgraph=graph) for p in parts]
    low=min(v.co.z for m in made for v in m.vertices);change=Matrix.Rotation(1.5707963,4,'Z')@Matrix.Translation((0,0,-low))@Matrix.Scale(rng.uniform(.97,1.05),4)
    top=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(top)
    for m in made:m.transform(change);part=bpy.data.objects.new(name+'_part',m);bpy.context.scene.collection.objects.link(part);part.parent=top
    if pose in('StandD','SitD'):
        hand=next(b for b in rig.pose.bones if b.name=='handL').tail;h=change@hand;bpy.ops.mesh.primitive_cube_add(size=1,location=(h.x+.0,0,h.z+.0));phone=bpy.context.object;phone.scale=(.010,.15,.074);phone.data.materials.append(mats['Shoe']);phone.parent=top
    for p in (*parts,rig):bpy.data.objects.remove(p,do_unlink=True)
    return top
