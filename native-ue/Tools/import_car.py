"""Unreal editor script: import cars built by Tools/cars/<key>.py. Choose them with OCTANE_CARS=<key>[,<key>]."""
from pathlib import Path
import json,os,sys,traceback
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ue_assets import E,IN,ROOT,assign,import_glb,levels_of_detail,nanite,pipeline,digest,fresh,remember
import car_finishes,cockpit_materials,unreal as ue
from driver_rig import split
from prepare_car import read_glb
from mirrors import mirrors

def apply(key):
    folder=IN/f'cars/{key}'
    if not (folder/'car.glb').is_file():raise RuntimeError(f'Nothing built for {key}; run Tools/blender.sh Tools/cars/{key}.py')
    r=json.loads((folder/'rig.json').read_text()); source,r=split(folder/'car.glb',folder/'driver.glb',key,r)
    dest=f'/Game/Generated/Cars/{key}'; options=pipeline(distance_fields=0.,precise_uvs=True,build_nanite=False)
    original=folder/'car.glb'; original_key=f'{original.relative_to(IN)} -> {dest}'
    old_known=fresh(original_key,digest(original))
    if source!=original and not old_known:remember({f'{source.relative_to(IN)} -> {dest}':''})
    parts=import_glb(original,dest,options)
    changed=parts
    if source!=folder/'car.glb':
        changed=import_glb(source,dest,options);parts.update(changed)
    for mesh in parts.values():nanite(mesh,False)       # moving clear-coat parts with glass; plain meshes shade more accurately
    materials={}
    for m in read_glb(folder/'car.glb')[0]['materials'] if old_known and os.environ.get('OCTANE_DRIVER_ONLY')=='1' else []:
        name=m['name']; safe=''.join(c if c.isalnum() else '_' for c in name)
        path=f'/Game/Generated/NativeMaterials/cars/M_{key}_{safe}'
        if not E.does_asset_exist(path):materials={};break
        materials[name]=materials[safe]=E.load_asset(path)
    assign(parts.values(),materials or car_finishes.surfaces(key,folder/'car.glb'))      # before the slow step, so a stopped import never leaves a grey car
    # A normal setup needs all LODs. Only the explicit local driver retest
    # may reuse previously imported and unchanged exterior assets.
    lods=(changed if source!=original else {}) if old_known and os.environ.get('OCTANE_DRIVER_ONLY')=='1' else parts
    for mesh in lods.values():      # eight cars at 800,000 triangles each cost 14 ms without this
        levels_of_detail(mesh)
        if not E.save_loaded_asset(mesh,only_if_is_dirty=False):raise RuntimeError('Could not save '+mesh.get_name())      # new levels do not mark the mesh as changed
    rig=ROOT/f'Content/Generated/Data/cars/{key}.json';rig.parent.mkdir(parents=True,exist_ok=True);rig.write_text(json.dumps(r|mirrors(folder/'car.glb',r['hidden_in_cockpit']),indent=1))
    E.save_directory(f'/Game/Generated/Cars/{key}',only_if_is_dirty=True,recursive=True);ue.log(f'OCTANE_CAR_OK {key}')

if __name__=='__main__':
    try:
        cockpit_materials.apply()
        for key in os.environ['OCTANE_CARS'].split(','):apply(key)
    except Exception:ue.log_error(traceback.format_exc());raise
