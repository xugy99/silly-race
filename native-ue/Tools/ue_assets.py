"""Shared Unreal import helpers. Files that did not change since the last import are reused."""
import fcntl,hashlib,json,os
from pathlib import Path
import unreal as ue
from prepare_car import read_glb

ROOT=Path(__file__).resolve().parents[1]
IN=ROOT/'GeneratedInput';RECORD=IN/'imported.json'
E=ue.EditorAssetLibrary
TOOLS=ue.AssetToolsHelpers.get_asset_tools()
ACTORS=ue.get_editor_subsystem(ue.EditorActorSubsystem)
LEVELS=ue.get_editor_subsystem(ue.LevelEditorSubsystem)
PROBE='AxisProbe'                 # off-map box that proves axes and scale survived the import

def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def imported():return json.loads(RECORD.read_text()) if RECORD.is_file() else {}
def remember(entries):
    with (IN/'imported.lock').open('w') as lock:fcntl.flock(lock,fcntl.LOCK_EX);RECORD.write_text(json.dumps(imported()|entries,indent=1,sort_keys=True))
def fresh(key,sha):return imported().get(key)==sha

def required(path):
    asset=E.load_asset(path)
    if asset is None:raise RuntimeError('Missing asset '+path)
    return asset

def pipeline(distance_fields=1.,precise_uvs=False,build_nanite=True):
    """glTF import settings, applied before the first build so nothing is built twice."""
    folder='/Game/Generated/Pipelines';name=f'GLTF_{int(distance_fields*100)}_{int(precise_uvs)}_{int(build_nanite)}';path=f'{folder}/{name}'
    assets=E.load_asset(path) if E.does_asset_exist(path) else TOOLS.duplicate_asset(name,folder,ue.load_asset('/Interchange/Pipelines/DefaultGLTFAssetsPipeline'))
    mesh=assets.get_editor_property('mesh_pipeline')
    for key,value in dict(build_nanite=build_nanite,collision=False,generate_lightmap_u_vs=False,distance_field_resolution_scale=distance_fields).items():mesh.set_editor_property(key,value)
    # Import straight to <dest>/<mesh name>: moving fifty meshes afterwards took ten minutes. Slots get their own materials later.
    for key in ('scene_name_sub_folder','asset_type_sub_folders'):assets.set_editor_property(key,False)
    material=assets.get_editor_property('material_pipeline');material.set_editor_property('import_materials',False);material.get_editor_property('texture_pipeline').set_editor_property('import_textures',False)
    assets.get_editor_property('common_meshes_properties').set_editor_property('use_full_precision_u_vs',precise_uvs)
    stack=ue.InterchangePipelineStackOverride();stack.add_pipeline(assets);stack.add_pipeline(ue.load_asset('/Interchange/Pipelines/DefaultGLTFPipeline'));return stack

def import_glb(file,dest,options=None):
    """Import every mesh of a GLB as its own asset, named like the glTF mesh. Returns name -> StaticMesh."""
    file=Path(file);names=[m['name'] for m in read_glb(file)[0]['meshes']];sha=digest(file);key=f'{file.relative_to(IN)} -> {dest}'
    if fresh(key,sha) and all(E.does_asset_exist(f'{dest}/{n}') for n in names):return {n:required(f'{dest}/{n}') for n in names}
    task=ue.AssetImportTask()
    for k,v in dict(filename=str(file),destination_path=dest,automated=True,replace_existing=True,save=True).items():task.set_editor_property(k,v)
    if options:task.set_editor_property('options',options)
    TOOLS.import_asset_tasks([task]);found={}
    for path in task.get_editor_property('imported_object_paths'):
        asset=E.load_asset(path)
        if isinstance(asset,ue.StaticMesh):found[path]=asset
    result={}
    for name in names:
        matches=[(p,a) for p,a in found.items() if a.get_name()==name or a.get_name().endswith('_'+name)];exact=[m for m in matches if m[1].get_name()==name]
        if not matches and len(names)==len(found)==1:matches=list(found.items())   # Unreal names a lone mesh after its file
        if len(exact or matches)!=1:raise RuntimeError(f'{name}: expected one static mesh, found {len(matches)} among {list(found)}')
        path,mesh=(exact or matches)[0];target=f'{dest}/{name}'
        if mesh.get_path_name().split('.')[0]!=target:
            if E.does_asset_exist(target):E.delete_asset(target)
            if not E.rename_asset(path,target):raise RuntimeError(f'Cannot rename {path} to {target}')
        result[name]=required(target)
    remember({key:sha});return result

def probe_axis(mesh):
    box=mesh.get_bounding_box();actual=(box.min.x,box.min.y,box.min.z,box.max.x,box.max.y,box.max.z);expected=(50,100,150,150,300,450)
    if any(abs(a-b)>2 for a,b in zip(actual,expected)):raise RuntimeError(f'glTF axis or scale mismatch: got {actual}, expected {expected}')

def nanite(mesh,enabled,shape=None):
    settings=mesh.get_editor_property('nanite_settings')
    if settings.get_editor_property('enabled')==enabled and (shape is None or settings.get_editor_property('shape_preservation')==shape):return
    settings.set_editor_property('enabled',enabled)
    if shape:settings.set_editor_property('shape_preservation',shape)
    mesh.set_editor_property('nanite_settings',settings)

def levels_of_detail(mesh,steps=((1.,1.),(.3,.5),(.1,.26),(.03,.11))):
    """Simpler copies for a mesh seen from far away. Each step is (share of triangles, part of the screen height below which it is used)."""
    settings=[]
    for share,size in steps:
        step=ue.StaticMeshReductionSettings();step.set_editor_property('percent_triangles',share);step.set_editor_property('screen_size',size);settings.append(step)
    options=ue.StaticMeshReductionOptions();options.set_editor_property('auto_compute_lod_screen_size',False);options.set_editor_property('reduction_settings',settings)
    editor=ue.get_default_object(ue.StaticMeshEditorSubsystem);made=editor.set_lods_with_notification(mesh,options,False)
    editor.get_number_verts(mesh,made-1)      # waits for the build; otherwise the first race with this car waits for minutes
    if made!=len(steps):raise RuntimeError(f'{mesh.get_name()}: {made} detail levels instead of {len(steps)}')

def spawn(cls,label,xyz=(0,0,0),rot=(0,0,0)):
    actor=ACTORS.spawn_actor_from_class(cls,ue.Vector(*xyz),ue.Rotator(*rot))
    if not actor:raise RuntimeError('Failed to spawn '+label)
    actor.set_actor_label(label);return actor

def open_level(path):
    """Open an empty generated level: load it and clear our actors, or create it."""
    if not E.does_asset_exist(path):
        if not LEVELS.new_level(path):raise RuntimeError('Cannot create level '+path)
        return
    if not LEVELS.load_level(path):raise RuntimeError('Cannot load level '+path)
    for actor in ACTORS.get_all_level_actors():
        if actor.get_actor_label().startswith('Octane_'):ACTORS.destroy_actor(actor)

def place(meshes,flat=()):
    """Meshes named in flat lie on the ground and cast no shadow; they would only fill shadow pages."""
    for name,mesh in meshes.items():
        if name==PROBE:continue
        part=spawn(ue.StaticMeshActor,'Octane_'+name).get_component_by_class(ue.StaticMeshComponent)
        part.set_static_mesh(mesh);part.set_collision_enabled(ue.CollisionEnabled.NO_COLLISION);part.set_mobility(ue.ComponentMobility.STATIC)
        if name in flat:part.set_cast_shadow(False)

def assign(meshes,surfaces):
    """Give every named slot its native material; unknown slots are an error, not a grey surface."""
    unknown=set()
    for mesh in meshes:
        slots=list(mesh.get_editor_property('static_materials'));changed=False
        for slot in slots:
            name=str(slot.get_editor_property('material_slot_name'))
            if name not in surfaces:
                if mesh.get_name()!=PROBE:unknown.add((mesh.get_name(),name))
            elif slot.get_editor_property('material_interface')!=surfaces[name]:slot.set_editor_property('material_interface',surfaces[name]);changed=True
        if changed:mesh.set_editor_property('static_materials',slots)      # one change, because each one rebuilds the mesh
        if not E.save_asset(mesh.get_path_name(),only_if_is_dirty=True):raise RuntimeError('Could not save '+mesh.get_name())
    if unknown:raise RuntimeError(f'Slots without a native surface: {sorted(unknown)}')
