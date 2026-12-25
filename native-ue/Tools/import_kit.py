"""Unreal editor script: shared scanned plants, rocks and textures used by several courses."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ue_assets import IN,import_glb,nanite,pipeline,assign
from prepare_foliage import FIRS,GRASS
import scene_materials,unreal as ue

def apply():
    scene_materials.load_textures();plants=import_glb(IN/'Foliage.glb','/Game/Generated/Foliage',pipeline(distance_fields=0.))
    # Keep crown and blade area far away. VOXELIZE was stopped after ten minutes on a single fir.
    for name,mesh in plants.items():nanite(mesh,True,ue.NaniteShapePreservation.PRESERVE_AREA if name in FIRS+GRASS else None)
    assign(plants.values(),scene_materials.plants());ue.log('OCTANE_KIT_OK')

if __name__=='__main__':apply()
