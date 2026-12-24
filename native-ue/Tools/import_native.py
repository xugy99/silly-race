"""Run only in Unreal Editor Python, after Tools/setup-mac.sh builds the module."""
import json
import os
from pathlib import Path
import traceback
import unreal as ue

ROOT=Path(__file__).resolve().parents[1]
IN=ROOT/'GeneratedInput'
E=ue.EditorAssetLibrary
TOOLS=ue.AssetToolsHelpers.get_asset_tools()
ACTORS=ue.get_editor_subsystem(ue.EditorActorSubsystem)
MESH=ue.get_editor_subsystem(ue.StaticMeshEditorSubsystem)
LEVELS=ue.get_editor_subsystem(ue.LevelEditorSubsystem)

def put(obj, key, value):
    try: obj.set_editor_property(key,value)
    except Exception as exc: ue.log_warning(f'Optional setting {key}: {exc}')

def import_glb(filename, dest, names):
    if os.environ.get('OCTANE_REUSE_IMPORTED')=='1' or (filename=='McLarenRig.glb' and os.environ.get('OCTANE_REUSE_CAR')=='1'):
        assets={name:E.load_asset(dest+'/'+name) for name in names}
        if not all(isinstance(a,ue.StaticMesh) for a in assets.values()):
            raise RuntimeError('Cannot reuse: expected imported meshes are missing')
        return assets
    task=ue.AssetImportTask()
    task.set_editor_property('filename',str(IN/filename))
    task.set_editor_property('destination_path',dest)
    task.set_editor_property('automated',True)
    task.set_editor_property('replace_existing',True)
    task.set_editor_property('save',True)
    # The UE GLTF default pipeline imports separate static mesh assets. Verify
    # every name rather than accidentally accepting a combined mesh.
    TOOLS.import_asset_tasks([task])
    imported={}
    for path in task.get_editor_property('imported_object_paths'):
        a=E.load_asset(path)
        if isinstance(a,ue.StaticMesh): imported[path]=a
    result={}
    for key in names:
        matches=[(path,a) for path,a in imported.items() if a.get_name()==key or a.get_name().endswith('_'+key)]
        if len(matches)!=1:
            raise RuntimeError(f'{key}: expected one separate static mesh; found {len(matches)} among {list(imported)}. Check Interchange Combine Static Meshes is disabled.')
        orig,mesh=matches[0]
        target=dest+'/'+key
        if mesh.get_name()!=key or mesh.get_path_name().split('.')[0]!=target:
            if E.does_asset_exist(target): E.delete_asset(target)
            if not E.rename_asset(orig,target): raise RuntimeError(f'Cannot rename {orig} to {target}')
            mesh=E.load_asset(target)
        if mesh is None: raise RuntimeError(f'Missing mesh {target}')
        result[key]=mesh
    return result

def bounds(mesh):
    b=mesh.get_bounding_box()
    return b.min,b.max

def probe_axis(m):
    lo,hi=bounds(m)
    expected=(50,100,150,150,300,450)
    actual=(lo.x,lo.y,lo.z,hi.x,hi.y,hi.z)
    if any(abs(a-b)>2 for a,b in zip(actual,expected)):
        raise RuntimeError(f'Unreal GLTF axis/scale mismatch: got {actual}, expected {expected}. Do not launch a rotated track.')

def nanite(mesh,enabled):
    try:
        if MESH:
            settings=MESH.get_nanite_settings(mesh)
            settings.set_editor_property('enabled',enabled)
            MESH.set_nanite_settings(mesh,settings,True)
        else:
            settings=mesh.get_editor_property('nanite_settings')
            settings.set_editor_property('enabled',enabled)
            mesh.set_editor_property('nanite_settings',settings)
            E.save_asset(mesh.get_path_name())
    except Exception as exc:
        ue.log_warning(f'Nanite fallback for {mesh.get_name()}: {exc}')

def spawn(cls, label, xyz=(0,0,0), rot=(0,0,0)):
    a=ACTORS.spawn_actor_from_class(cls,ue.Vector(*xyz),ue.Rotator(*rot))
    if not a: raise RuntimeError('Failed to spawn '+label)
    a.set_actor_label(label)
    return a

def water_material():
    target='/Game/Generated/Water'
    task=ue.AssetImportTask()
    task.set_editor_property('filename',str(IN/'LakeNormals.png'))
    task.set_editor_property('destination_path',target)
    task.set_editor_property('automated',True)
    task.set_editor_property('replace_existing',True)
    TOOLS.import_asset_tasks([task])
    texture=E.load_asset(target+'/LakeNormals')
    if texture is None: raise RuntimeError('Lake normal texture import failed')
    texture.set_editor_property('compression_settings',ue.TextureCompressionSettings.TC_NORMALMAP)
    texture.set_editor_property('srgb',False)
    E.save_asset(target+'/LakeNormals')
    mat=E.load_asset(target+'/M_Lake')
    if mat is None:mat=TOOLS.create_asset('M_Lake',target,ue.Material,ue.MaterialFactoryNew())
    ml=ue.MaterialEditingLibrary
    ml.delete_all_material_expressions(mat)
    def constant(v,x,y):
        n=ml.create_material_expression(mat,ue.MaterialExpressionConstant,x,y)
        n.set_editor_property('r',v);return n
    c=ml.create_material_expression(mat,ue.MaterialExpressionConstant3Vector,-380,-250)
    c.set_editor_property('constant',ue.LinearColor(.009,.043,.055,1))
    ml.connect_material_property(c,'',ue.MaterialProperty.MP_BASE_COLOR)
    ml.connect_material_property(constant(.14,-380,-100),'',ue.MaterialProperty.MP_ROUGHNESS)
    ml.connect_material_property(constant(.5,-380,0),'',ue.MaterialProperty.MP_SPECULAR)
    waves=[]
    for i,(sx,sy) in enumerate(((.008,.013),(-.016,.006))):
        p=ml.create_material_expression(mat,ue.MaterialExpressionPanner,-650,130+i*190)
        p.set_editor_property('speed_x',sx);p.set_editor_property('speed_y',sy)
        t=ml.create_material_expression(mat,ue.MaterialExpressionTextureSample,-380,130+i*190)
        t.set_editor_property('texture',texture)
        t.set_editor_property('sampler_type',ue.MaterialSamplerType.SAMPLERTYPE_NORMAL)
        ml.connect_material_expressions(p,'',t,'UVs')
        waves.append(t)
    blend=ml.create_material_expression(mat,ue.MaterialExpressionAdd,-130,150)
    ml.connect_material_expressions(waves[0],'RGB',blend,'A')
    ml.connect_material_expressions(waves[1],'RGB',blend,'B')
    norm=ml.create_material_expression(mat,ue.MaterialExpressionNormalize,40,150)
    ml.connect_material_expressions(blend,'',norm,'VectorInput')
    ml.connect_material_property(norm,'',ue.MaterialProperty.MP_NORMAL)
    ml.recompile_material(mat);E.save_asset(target+'/M_Lake')
    return mat

def main():
    names=[f'Terrain_{x}_{y}' for x in range(4) for y in range(4)]
    names+=['RaceRoad','Lake','CircuitStructures','DistantRidges','Pine0','Pine1','Pine2','AxisProbe','SteeringWheel']
    # The source mesh manifest defines exact names; ensure we're not guessing.
    import prepare_car
    manifest,_=prepare_car.read_glb(IN/'Lakeside.glb')
    actual=[m['name'] for m in manifest['meshes']]
    names=[n for n in actual if n.startswith('Terrain_') or n in names or n.startswith('Circuit')]
    if len(names)!=len(actual):
        raise RuntimeError(f'Mesh manifest changed: {set(actual)-set(names)}')
    world=import_glb('Lakeside.glb','/Game/Generated/World',names)
    probe_axis(world['AxisProbe'])
    car=import_glb('McLarenRig.glb','/Game/Generated/Car',['McLarenBody','WheelFL','WheelFR','WheelRL','WheelRR'])
    for k,m in car.items():
        lo,hi=bounds(m)
        if k.startswith('Wheel') and max(abs(lo.x),abs(hi.x),abs(lo.y),abs(hi.y),abs(lo.z),abs(hi.z))>60:
            raise RuntimeError(f'Wheel pivot/scale invalid for {k}: {lo} / {hi}')
        # Car preserves translucent glass and decals; avoid forcing Nanite on
        # material sections that don't yet support it.
        nanite(m,False)
    for key,m in world.items():
        if key.startswith('Terrain_') or key in ('CircuitStructures','DistantRidges'):
            nanite(m,True)
    from native_materials import apply
    apply(world,car)
    from terrain_native import apply as ridge_pass
    ridge_pass(world)
    from import_cockpit import apply as cockpit
    cockpit_meshes=cockpit()
    path='/Game/Maps/Lakeside'
    if E.does_asset_exist(path):
        if not LEVELS.load_level(path): raise RuntimeError('Cannot load generated lake level')
        for a in ACTORS.get_all_level_actors():
            if a.get_actor_label().startswith('Octane_'): ACTORS.destroy_actor(a)
    elif not LEVELS.new_level(path): raise RuntimeError('Cannot create generated lake level')
    lake_material=water_material()
    for key,m in world.items():
        if key.startswith('Pine') or key in ('AxisProbe','SteeringWheel'): continue
        a=spawn(ue.StaticMeshActor,'Octane_'+key)
        component=a.get_component_by_class(ue.StaticMeshComponent)
        component.set_static_mesh(m)
        if key=='Lake': component.set_material(0,lake_material)
        component.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION)
        component.set_mobility(ue.ComponentMobility.STATIC)
    sun=spawn(ue.DirectionalLight,'Octane_Sun')
    sun.set_actor_rotation(ue.Rotator(pitch=-34,yaw=-38,roll=0),False)
    light=sun.get_component_by_class(ue.DirectionalLightComponent)
    put(light,'mobility',ue.ComponentMobility.MOVABLE)
    put(light,'intensity',58000.0)
    put(light,'use_temperature',True)
    put(light,'temperature',5900.0)
    put(light,'atmosphere_sun_light',True)
    put(light,'light_source_angle',0.65)
    spawn(ue.SkyAtmosphere,'Octane_Atmosphere')
    sky=spawn(ue.SkyLight,'Octane_Sky')
    sc=sky.get_component_by_class(ue.SkyLightComponent)
    put(sc,'mobility',ue.ComponentMobility.MOVABLE)
    put(sc,'real_time_capture',True)
    put(sc,'intensity',1.0)
    fog=spawn(ue.ExponentialHeightFog,'Octane_Fog',xyz=(0,0,-200))
    fc=fog.get_component_by_class(ue.ExponentialHeightFogComponent)
    put(fc,'fog_density',.012)
    put(fc,'fog_height_falloff',.25)
    put(fc,'enable_volumetric_fog',True)
    put(fc,'volumetric_fog_scattering_distribution',.23)
    pp=spawn(ue.PostProcessVolume,'Octane_Film')
    pp.set_editor_property('unbound',True)
    s=pp.get_editor_property('settings')
    for key,val in [('auto_exposure_min_brightness',11.0),('auto_exposure_max_brightness',15.0),('auto_exposure_bias',0.0),('motion_blur_amount',.15),('motion_blur_max',3.0),('bloom_intensity',.26),('vignette_intensity',.08)]:
        put(s,'override_'+key,True);put(s,key,val)
    pp.set_editor_property('settings',s)
    spawn(ue.PlayerStart,'Octane_Grid')
    from lighting_native import apply as light_pass,lcd_material
    light_pass();lcd_material()
    if not LEVELS.save_current_level():raise RuntimeError('Cannot save map')
    E.save_directory('/Game/Generated',only_if_is_dirty=False,recursive=True)
    (IN/'import-success.json').write_text(json.dumps({'level':path,'car':list(car),'world':list(world),'cockpit':list(cockpit_meshes)},indent=2))
    ue.log('OCTANE_NATIVE_IMPORT_OK')

if __name__=='__main__':
    try:
        import sys
        sys.path.insert(0,str(ROOT/'Tools'))
        main()
    except Exception:
        ue.log_error(traceback.format_exc())
        raise
