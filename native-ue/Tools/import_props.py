"""Unreal editor script: shared trackside props and people."""
from pathlib import Path
import sys,traceback
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ue_assets import IN,assign,import_glb,nanite,pipeline
import scene_materials,unreal as ue

def apply():
    parts=import_glb(IN/'Props.glb','/Game/Generated/Props',pipeline(distance_fields=1.))
    for name,mesh in parts.items():nanite(mesh,name!='CatchFence')
    assign(parts.values(),scene_materials.props());ue.log('OCTANE_PROPS_OK')

if __name__=='__main__':
    try:apply()
    except Exception:ue.log_error(traceback.format_exc());raise
