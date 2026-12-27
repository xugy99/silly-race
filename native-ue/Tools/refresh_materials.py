"""Rebuild every native surface on already imported meshes; the quick loop for look development."""
import os,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from shader_graph import E,required
from import_native import CAR,LEVELS,OFF_MAP
import car_materials,lighting_native,scene_materials
import unreal as ue

if os.environ.get('OCTANE_TEXTURES')=='1':scene_materials.load_textures()
surfaces=scene_materials.build();meshes=[]
for folder in ('World','Foliage'):
    for path in E.list_assets(f'/Game/Generated/{folder}',recursive=False):
        mesh=E.load_asset(path)
        if isinstance(mesh,ue.StaticMesh) and mesh.get_name() not in OFF_MAP:meshes.append(mesh)
scene_materials.assign(meshes,surfaces)
for mesh in meshes:E.save_asset(mesh.get_path_name())
car_materials.apply({n:required('/Game/Generated/Car/'+n) for n in CAR})
if not LEVELS.load_level('/Game/Maps/Lakeside'):raise RuntimeError('Lake map missing')
lighting_native.apply();ue.log('OCTANE_MATERIAL_REFRESH_OK')
