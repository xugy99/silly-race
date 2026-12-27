"""Blender helpers shared by the car builders. Run a builder with Tools/blender.sh Tools/cars/<key>.py

Axes while modelling, in metres: +X is the nose, +Y is the car's LEFT, +Z is up, ground at Z=0.
Name the top objects Body, Cockpit, SteeringWheel, WheelFL, WheelFR, WheelRL, WheelRR. A wheel's or the
steering wheel's object origin is its turning centre. Everything parented to them is merged into them.
Live dials: make the needle with needle_root(); live numbers on a screen go in the rig as readouts.
"""
import json,math,os
from pathlib import Path
import bmesh,bpy
from mathutils import Matrix,Vector

ROOT=Path(__file__).resolve().parents[2]
FINISHES=('paint','carbon','metal','chrome','glass','rubber','plastic','leather','fabric','lamp','display','vinyl','surface')
PARTS=('Body','Cockpit','SteeringWheel','WheelFL','WheelFR','WheelRL','WheelRR','NeedleSpeed','NeedleRpm')

def reset()->None:
    bpy.ops.wm.read_factory_settings(use_empty=True)

def _surface_colour(tree,shader,color,maps,shade)->None:
    """Colour times picture times vertex colour, which finish surface reads from the UV sets shade_rg and shade_b."""
    node=tree.nodes.new;link=tree.links.new;factors=[]
    if 'base' in maps:factors.append(next(n for n in tree.nodes if n.type=='TEX_IMAGE' and Path(bpy.path.abspath(n.image.filepath))==Path(maps['base'])).outputs['Color'])
    if shade:
        rg,b,join=node('ShaderNodeUVMap'),node('ShaderNodeUVMap'),node('ShaderNodeCombineColor');rg.uv_map,b.uv_map='shade_rg','shade_b';parts=[node('ShaderNodeSeparateXYZ') for _ in range(2)];flip=node('ShaderNodeMath');flip.operation='SUBTRACT';flip.inputs[0].default_value=1.
        link(rg.outputs[0],parts[0].inputs[0]);link(b.outputs[0],parts[1].inputs[0]);link(parts[0].outputs['Y'],flip.inputs[1]);link(parts[0].outputs['X'],join.inputs[0]);link(flip.outputs[0],join.inputs[1]);link(parts[1].outputs['X'],join.inputs[2]);factors.append(join.outputs[0])
    result=None
    for f in factors:
        mix=node('ShaderNodeMix');mix.data_type='RGBA';mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1.;link(f,mix.inputs[6]);result and link(result,mix.inputs[7])
        if not result:mix.inputs[7].default_value=(*color,1)
        result=mix.outputs[2]
    if result:link(result,shader.inputs['Base Color'])

def material(name,finish,color=(.5,.5,.5),rough=.5,metal=0.,glow=0.,opacity=1.,maps=None,**extra):
    """One surface for the preview and for Unreal. color is linear. maps: base, normal, mask -> PNG or JPG path.

    mask packs occlusion, roughness, metallic in R, G, B. extra goes to Unreal: flake=0..1 for paint,
    finish surface: the plain material model of the web game, with extras coat, coat_rough, emissive, cutout, blend, two_sided, shade, tile, normal_scale, spec and map glow.
    role='head'|'brake'|'reverse'|'indicator'|'dash' for lamps, weave_mm for carbon and fabric.
    """
    if finish not in FINISHES:raise ValueError(f'{name}: unknown finish {finish}')
    m=bpy.data.materials.get(name)
    if m:return m
    m=bpy.data.materials.new(name);m.use_nodes=True;tree=m.node_tree;b=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=(*color,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    if finish in('paint','carbon'):b.inputs['Coat Weight'].default_value=1.;b.inputs['Coat Roughness'].default_value=.04
    if finish=='vinyl':b.inputs['Subsurface Weight'].default_value=.35;b.inputs['Subsurface Radius'].default_value=(1.,.45,.25);b.inputs['Subsurface Scale'].default_value=.02;b.inputs['IOR'].default_value=1.5
    if finish=='glass':b.inputs['Transmission Weight'].default_value=1.;b.inputs['Roughness'].default_value=min(rough,.05);b.inputs['IOR'].default_value=1.12
    if glow:b.inputs['Emission Color'].default_value=(*color,1);b.inputs['Emission Strength'].default_value=glow
    if finish=='surface' and any(extra.get('emissive',())):b.inputs['Emission Color'].default_value=(*extra['emissive'],1);b.inputs['Emission Strength'].default_value=1.
    if extra.get('blend'):b.inputs['Alpha'].default_value=opacity
    for role,file in (maps or {}).items():
        image=tree.nodes.new('ShaderNodeTexImage');image.image=bpy.data.images.load(str(file),check_existing=True)
        if role not in('base','glow'):image.image.colorspace_settings.name='Non-Color'
        if role=='base':
            if finish!='surface':tree.links.new(image.outputs['Color'],b.inputs['Base Color'])
            if glow:tree.links.new(image.outputs['Color'],b.inputs['Emission Color'])
            if extra.get('cutout') or extra.get('blend'):tree.links.new(image.outputs['Alpha'],b.inputs['Alpha'])
        elif role=='glow':b.inputs['Emission Strength'].default_value=max(extra.get('emissive',(1.,)));tree.links.new(image.outputs['Color'],b.inputs['Emission Color'])
        elif role=='normal':n=tree.nodes.new('ShaderNodeNormalMap');tree.links.new(image.outputs['Color'],n.inputs['Color']);tree.links.new(n.outputs['Normal'],b.inputs['Normal'])
        elif role=='mask':s=tree.nodes.new('ShaderNodeSeparateColor');tree.links.new(image.outputs['Color'],s.inputs['Color']);tree.links.new(s.outputs['Green'],b.inputs['Roughness']);tree.links.new(s.outputs['Blue'],b.inputs['Metallic'])
        else:raise ValueError(f'{name}: unknown map {role}')
    if finish=='surface':_surface_colour(tree,b,color,maps or {},extra.get('shade'))
    m['octane']=json.dumps({'finish':finish,'color':list(color),'rough':rough,'metal':metal,'glow':glow,'opacity':opacity,'maps':{k:str(v) for k,v in (maps or {}).items()},**extra});return m

def needle_root(shows,dial,sweep,top):
    """Empty for the moving needle of a dial that faces the dial object's -X. Parent the needle to it, drawn at zero.

    shows: 'speed' or 'rpm'. sweep: degrees, clockwise for the driver, from zero to top (km/h or rev/min).
    """
    root=bpy.data.objects.new('Needle'+shows.title(),None);bpy.context.scene.collection.objects.link(root);bpy.context.view_layer.update()
    root.matrix_world=dial.matrix_world.copy();root['gauge']=json.dumps({'shows':shows,'sweep':sweep,'max':top});bpy.context.view_layer.update();return root

def _family(top):return [top,*[c for c in top.children_recursive]]

def _merged(top):
    """One evaluated mesh in the part's own space, with modifiers applied."""
    graph=bpy.context.evaluated_depsgraph_get();inverse=(Matrix.Translation(top.matrix_world.translation) if top.name.startswith('Needle') else top.matrix_world).inverted();made=[]
    for o in _family(top):
        if o.type not in('MESH','CURVE','FONT','SURFACE'):continue
        mesh=bpy.data.meshes.new_from_object(o.evaluated_get(graph),preserve_all_data_layers=True,depsgraph=graph)
        if not mesh.polygons:continue
        change=inverse@o.matrix_world;mesh.transform(change)
        if change.determinant()<0:mesh.flip_normals()
        while len(mesh.uv_layers)>top.get('uv_layers',1):mesh.uv_layers.remove(mesh.uv_layers[-1])
        if not mesh.uv_layers:mesh.uv_layers.new(name='UVMap')
        mesh.uv_layers[0].name='UVMap'
        if any(m is None for m in mesh.materials) or not mesh.materials:raise ValueError(f'{o.name} has no material')
        copy=bpy.data.objects.new(top.name+'_part',mesh);bpy.context.scene.collection.objects.link(copy);made.append(copy)
    if not made:raise ValueError(f'{top.name} is empty')
    bpy.ops.object.select_all(action='DESELECT')
    for o in made:o.select_set(True)
    bpy.context.view_layer.objects.active=made[0]
    if len(made)>1:bpy.ops.object.join()
    shape=bmesh.new();shape.from_mesh(made[0].data);bmesh.ops.triangulate(shape,faces=shape.faces);shape.to_mesh(made[0].data);shape.free();return made[0]

def export(key,rig)->Path:
    """Write GeneratedInput/cars/<key>/car.glb and rig.json. rig holds eye, eye_pitch, eye_fov, steering_wheel_ratio,
    steering_wheel_tilt, hidden_in_cockpit (material names), size and, if wanted, readouts: a list of
    {shows:'gear'|'speed'|'rpm', at, pitch, yaw, size} for live numbers on a dash screen, all in Unreal centimetres (+Y is right)."""
    out=Path(os.environ.get('OCTANE_CAR_OUTPUT',str(ROOT/f'GeneratedInput/cars/{key}')));out.mkdir(parents=True,exist_ok=True);tops=[bpy.data.objects[n] for n in PARTS if n in bpy.data.objects]
    if 'Body' not in bpy.data.objects:raise ValueError('Body is missing')
    unreal=lambda v:[round(v.x*100,3),round(-v.y*100,3),round(v.z*100,3)];folder=f'/Game/Generated/Cars/{key}';data={'body':f'{folder}/Body','cockpit':'','steering_wheel':'','wheels':[],**rig};exported=[]
    for top in tops:
        place=top.matrix_world.translation.copy();part=_merged(top);part.data.name=top.name
        if top.name.startswith('Wheel'):data['wheels'].append({'mesh':f'{folder}/{top.name}','at':unreal(place),'front':top.name[5]=='F',**({'lean':top['lean']} if top.get('lean') else {})})
        elif top.name=='Cockpit':data['cockpit']=f'{folder}/Cockpit'
        elif top.name=='SteeringWheel':data['steering_wheel']=f'{folder}/SteeringWheel';data['steering_wheel_at']=unreal(place)
        elif top.name.startswith('Needle'):
            axis=top.matrix_world.to_3x3()@Vector((-1,0,0));data.setdefault('needles',[]).append({'mesh':f'{folder}/{top.name}','at':unreal(place),'axis':[round(v,5) for v in(axis.x,-axis.y,axis.z)],**json.loads(top['gauge'])})
        if top.name in('Body','Cockpit') and place.length>1e-6:raise ValueError(f'{top.name} must sit at the world origin')
        exported.append((top.name,part))
    axles=[[w['at'][0] for w in data['wheels'] if w['front']==f] for f in(True,False)];data['axle_midpoint']=round((sum(axles[0])/len(axles[0])+sum(axles[1])/len(axles[1]))/2,3)
    data['hidden_in_cockpit']=[f'M_{key}_{n}' for n in data.get('hidden_in_cockpit',[])]
    bpy.ops.object.select_all(action='DESELECT')
    for name,part in exported:part.name='Export_'+name;part.data.name=name;part.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/'car.glb'),export_format='GLB',use_selection=True,export_extras=True,export_yup=True,export_image_format='NONE',export_animations=False,export_tangents=True)
    (out/'rig.json').write_text(json.dumps(data,indent=1));counts={n:len(p.data.loop_triangles) or sum(len(f.vertices)-2 for f in p.data.polygons) for n,p in exported};print('EXPORTED',key,counts)
    for _,part in exported:bpy.data.objects.remove(part,do_unlink=True)
    return out

def preview(out,views=('front','side','rear','top'),size=(1600,900),samples=48,interior=()):
    """Quick path-traced stills on a studio floor. interior: extra (name, eye, target, lens) cameras, in metres."""
    scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=samples;scene.cycles.use_denoising=True;scene.render.resolution_x,scene.render.resolution_y=size;scene.view_settings.view_transform='AgX'
    prefs=bpy.context.preferences.addons.get('cycles')
    if prefs:
        prefs.preferences.compute_device_type='METAL';prefs.preferences.refresh_devices()
        for d in prefs.preferences.devices:d.use=d.type=='METAL'
        scene.cycles.device='GPU'
    world=bpy.data.worlds.new('Studio');scene.world=world;world.use_nodes=True;tree=world.node_tree;sky=tree.nodes.new('ShaderNodeTexSky');sky.sun_elevation=math.radians(32);sky.sun_rotation=math.radians(140);background=next(n for n in tree.nodes if n.type=='BACKGROUND');tree.links.new(sky.outputs[0],background.inputs[0]);background.inputs[1].default_value=.09
    bpy.ops.mesh.primitive_plane_add(size=80);floor=bpy.context.object;tarmac=bpy.data.materials.new('StudioFloor');tarmac.use_nodes=True;tarmac.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.09,.09,.095,1);tarmac.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.55;floor.data.materials.append(tarmac)
    length=max((o.matrix_world@Vector(c)).x for o in bpy.data.objects if o.type=='MESH' and o is not floor for c in o.bound_box)*2;k=length/5.5
    shots={'front':((6.4*k,3.9*k,1.25*k),(.2,0,.5*k),50),'side':((0,9*k,1.0*k),(0,0,.5*k),50),'rear':((-6.2*k,-4.1*k,1.5*k),(-.2,0,.5*k),50),'top':((3.2*k,3.6*k,5*k),(0,0,.4),45),'wheel':((2.6*k,2.6*k,.6),(1.5*k,.8,.35),60)}
    camera=bpy.data.objects.new('Preview',bpy.data.cameras.new('Preview'));scene.collection.objects.link(camera);scene.camera=camera;camera.data.clip_start=.02;Path(out).mkdir(parents=True,exist_ok=True)
    for name,eye,target,lens in [(v,*shots[v]) for v in views]+list(interior):
        camera.location=eye;camera.data.lens=lens;camera.rotation_euler=(Vector(target)-Vector(eye)).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(Path(out)/f'{name}.png');bpy.ops.render.render(write_still=True);print('PREVIEW',scene.render.filepath)
    bpy.data.objects.remove(floor,do_unlink=True);bpy.data.objects.remove(camera,do_unlink=True)
