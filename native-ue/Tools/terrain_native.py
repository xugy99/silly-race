"""Repair far ridge materials using exclusively foliage pixels from the existing landscape photo."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from native_materials import E,required,mesh_materials,material,WORLD
import unreal as ue

def apply(world):
    # woodland.webp is a 2172x724 photo: the full width at rows 300..650 contains trees, not sky or lake.
    # World ridge UVs already repeat azimuthally; restrict only the vertical sampling coordinates.
    mat=material('M_ForestRidge',required(WORLD+'woodland'),.98,.12,nanite=True,two_sided=True,uv_window=((1.,.48),(0.,.42)))
    ridge=world['DistantRidges']
    for slot,prior in mesh_materials(ridge):
        if prior.get_name() in ('DistantWoodland','M_ForestRidge'):ridge.set_material(slot,mat)
    if not E.save_asset(ridge.get_path_name(),only_if_is_dirty=False):raise RuntimeError('Ridge mesh save failed')
    ue.log('OCTANE_FOREST_RIDGE_OK')

if __name__=='__main__':apply({'DistantRidges':required('/Game/Generated/World/DistantRidges')})
