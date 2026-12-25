"""Import small far foliage meshes; reuse existing validated native masked pine materials."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from import_native import import_glb,nanite,E
from native_materials import required,mesh_materials,TARGET

NAMES=['FarPine0','FarPine1','FarPine2']
def apply():
    forest=import_glb('FarForest.glb','/Game/Generated/Forest',NAMES)
    for i,name in enumerate(NAMES):
        mesh=forest[name];nanite(mesh,False)
        mat=required(TARGET+f'/M_Pine{i}')
        for slot,_ in mesh_materials(mesh):mesh.set_material(slot,mat)
        if not E.save_asset(mesh.get_path_name(),only_if_is_dirty=False):raise RuntimeError(f'Missing far forest {name}')
    return forest

if __name__=='__main__':apply()
