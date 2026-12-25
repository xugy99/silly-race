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
LEVELS=ue.get_editor_subsystem(ue.LevelEditorSubsystem)

def put(obj, key, value):
    try: obj.set_editor_property(key,value)
    except Exception as exc: ue.log_warning(f'Optional setting {key}: {exc}')

def pipeline(distance_fields=1.,precise_uvs=False,build_nanite=True):
    """glTF import settings, applied before the first build so nothing is built twice."""
    folder='/Game/Generated/Pipelines';name=f'GLTF_{int(distance_fields*100)}_{int(precise_uvs)}_{int(build_nanite)}';path=f'{folder}/{name}'
    assets=E.load_asset(path) if E.does_asset_exist(path) else TOOLS.duplicate_asset(name,folder,ue.load_asset('/Interchange/Pipelines/DefaultGLTFAssetsPipeline'))
    mesh=assets.get_editor_property('mesh_pipeline')
    for key,value in dict(build_nanite=build_nanite,collision=False,generate_lightmap_u_vs=False,distance_field_resolution_scale=distance_fields).items():mesh.set_editor_property(key,value)
    assets.get_editor_property('common_meshes_properties').set_editor_property('use_full_precision_u_vs',precise_uvs)
    stack=ue.InterchangePipelineStackOverride();stack.add_pipeline(assets);stack.add_pipeline(ue.load_asset('/Interchange/Pipelines/DefaultGLTFPipeline'));return stack

def import_glb(filename, dest, names, options=None):
    if filename in os.environ.get('OCTANE_REUSE','').split(','):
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
    if options:task.set_editor_property('options',options)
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

def nanite(mesh,enabled,shape=None):
    settings=mesh.get_editor_property('nanite_settings')
    if settings.get_editor_property('enabled')==enabled and not shape:return
    settings.set_editor_property('enabled',enabled)
    if shape:settings.set_editor_property('shape_preservation',shape)
    mesh.set_editor_property('nanite_settings',settings)

def spawn(cls, label, xyz=(0,0,0), rot=(0,0,0)):
    a=ACTORS.spawn_actor_from_class(cls,ue.Vector(*xyz),ue.Rotator(*rot))
    if not a: raise RuntimeError('Failed to spawn '+label)
    a.set_actor_label(label)
    return a

CAR=['McLarenBody','WheelFL','WheelFR','WheelRL','WheelRR']
SWEPT=('RaceRoad','Kerbs','CircuitSigns','CircuitVerge')   # flat strips with lap-length UVs, no Nanite needed
OFF_MAP=('AxisProbe','SteeringWheel')

def clear_level(path):
    if E.does_asset_exist(path):
        if not LEVELS.load_level(path):raise RuntimeError('Cannot load generated lake level')
        for a in ACTORS.get_all_level_actors():
            if a.get_actor_label().startswith('Octane_'):ACTORS.destroy_actor(a)
    elif not LEVELS.new_level(path):raise RuntimeError('Cannot create generated lake level')

def import_world():
    import prepare_car
    manifest,_=prepare_car.read_glb(IN/'Lakeside.glb');names=[m['name'] for m in manifest['meshes']]
    world=import_glb('Lakeside.glb','/Game/Generated/World',names,pipeline(precise_uvs=True));probe_axis(world['AxisProbe'])
    for key,mesh in world.items():
        nanite(mesh,key not in SWEPT+OFF_MAP+('Lake',))
    # Mountains are too far away to matter for distance-field lighting.
    return world|import_glb('Skyline.glb','/Game/Generated/World',[f'DistantRidges_{i}' for i in range(16)],pipeline(distance_fields=0.))

def import_foliage():
    from prepare_foliage import FIRS,GRASS,ROCKS
    foliage=import_glb('Foliage.glb','/Game/Generated/Foliage',[*FIRS,*ROCKS,*GRASS],pipeline(distance_fields=0.))
    # Distant crowns become voxels; grass is culled before that matters and only needs its blade area kept.
    for key,mesh in foliage.items():nanite(mesh,True,ue.NaniteShapePreservation.VOXELIZE if key in FIRS else ue.NaniteShapePreservation.PRESERVE_AREA if key in GRASS else None)
    return foliage

def import_car():
    car=import_glb('McLarenRig.glb','/Game/Generated/Car',CAR)
    for k,m in car.items():
        lo,hi=bounds(m)
        if k.startswith('Wheel') and max(abs(lo.x),abs(hi.x),abs(lo.y),abs(hi.y),abs(lo.z),abs(hi.z))>60:raise RuntimeError(f'Wheel pivot/scale invalid for {k}: {lo} / {hi}')
        nanite(m,False)
    return car

def place(world):
    for key,m in world.items():
        if key in OFF_MAP:continue
        component=spawn(ue.StaticMeshActor,'Octane_'+key).get_component_by_class(ue.StaticMeshComponent)
        component.set_static_mesh(m);component.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION);component.set_mobility(ue.ComponentMobility.STATIC)

def main():
    from scene_materials import assign,build,load_textures
    from import_cockpit import apply as cockpit
    from lighting_native import apply as light_pass,lcd_material
    import car_materials
    path='/Game/Maps/Lakeside';clear_level(path)
    world,foliage,car=import_world(),import_foliage(),import_car()
    if 'textures' not in os.environ.get('OCTANE_REUSE','').split(','):load_textures()
    unknown=assign([*world.values(),*foliage.values()],build())
    unknown={u for u in unknown if u[0] not in OFF_MAP}
    if unknown:raise RuntimeError(f'Mesh slots without a native surface: {sorted(unknown)}')
    car_materials.apply(car);cockpit_meshes=cockpit();place(world)
    spawn(ue.PlayerStart,'Octane_Grid');light_pass();lcd_material()
    if not LEVELS.save_current_level():raise RuntimeError('Cannot save map')
    E.save_directory('/Game/Generated',only_if_is_dirty=True,recursive=True)
    (IN/'import-success.json').write_text(json.dumps({'level':path,'car':list(car),'world':list(world),'cockpit':list(cockpit_meshes),'foliage':list(foliage)},indent=2))
    ue.log('OCTANE_NATIVE_IMPORT_OK')

if __name__=='__main__':
    try:
        import sys
        sys.path.insert(0,str(ROOT/'Tools'))
        main()
    except Exception:
        ue.log_error(traceback.format_exc())
        raise
