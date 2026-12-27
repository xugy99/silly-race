"""Guarded look development on existing meshes. Also built by the full car import."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import car_finishes,road_finishes,unreal as ue
from ue_assets import IN
for key in road_finishes.CARS:
    changed=car_finishes.surfaces(key,IN/'cars'/key/'car.glb',road_only=True)
    if not changed:raise RuntimeError('No surfaces found for '+key)
    ue.log('OCTANE_SURFACES '+key+' '+str(len(changed)))
ue.log('OCTANE_ROAD_FINISHES_OK')
