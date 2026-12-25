"""Unreal editor script: import cars built by Tools/cars/<key>.py. Choose them with OCTANE_CARS=<key>[,<key>]."""
from pathlib import Path
import json,os,sys,traceback
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ue_assets import E,IN,ROOT,assign,import_glb,levels_of_detail,nanite,pipeline
import car_finishes,cockpit_materials,unreal as ue
from mirrors import mirrors

def apply(key):
    folder=IN/f'cars/{key}'
    if not (folder/'car.glb').is_file():raise RuntimeError(f'Nothing built for {key}; run Tools/blender.sh Tools/cars/{key}.py')
    parts=import_glb(folder/'car.glb',f'/Game/Generated/Cars/{key}',pipeline(distance_fields=0.,precise_uvs=True,build_nanite=False))
    for mesh in parts.values():nanite(mesh,False)       # moving clear-coat parts with glass; plain meshes shade more accurately
    assign(parts.values(),car_finishes.surfaces(key,folder/'car.glb'))      # before the slow step, so a stopped import never leaves a grey car
    for mesh in parts.values():      # eight cars at 800,000 triangles each cost 14 ms without this
        levels_of_detail(mesh)
        if not E.save_loaded_asset(mesh,only_if_is_dirty=False):raise RuntimeError('Could not save '+mesh.get_name())      # new levels do not mark the mesh as changed
    rig=ROOT/f'Content/Generated/Data/cars/{key}.json';rig.parent.mkdir(parents=True,exist_ok=True);r=json.loads((folder/'rig.json').read_text());rig.write_text(json.dumps(r|mirrors(folder/'car.glb',r['hidden_in_cockpit']),indent=1))
    E.save_directory(f'/Game/Generated/Cars/{key}',only_if_is_dirty=True,recursive=True);ue.log(f'OCTANE_CAR_OK {key}')

if __name__=='__main__':
    try:
        cockpit_materials.apply()
        for key in os.environ['OCTANE_CARS'].split(','):apply(key)
    except Exception:ue.log_error(traceback.format_exc());raise
