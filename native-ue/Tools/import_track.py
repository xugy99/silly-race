"""Unreal editor script: build one course map from its baked files. Choose it with OCTANE_TRACK=<key>."""
from pathlib import Path
import importlib,os,sys,traceback
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ue_assets import E,IN,LEVELS,PROBE,assign,import_glb,nanite,open_level,pipeline,place,probe_axis,spawn
from prepare_car import read_glb
import tracks,unreal as ue

FLAT=('RaceRoad','CircuitVerge','Lake','PaddockApron')

def apply(key):
    """The look module may define SWEPT (meshes without Nanite), surfaces(), light(), dress() and FIELDS (distance-field detail, default 1; tall buildings build ten times faster at .08).
    Meshes in Kit*.glb are only imported, for planting. LEAFY names among them keep their needle and petal area far away."""
    look=importlib.import_module(f'tracks.{key}_look');files=sorted((IN/f'tracks/{key}').glob('*.glb'));dest=f'/Game/Generated/Tracks/{key}';world={};kit={}
    if not files:raise RuntimeError(f'Nothing baked for {key}; run Tools/bake_track.py {key}')
    for file in files:
        # Skyline files hold distant relief: no distance-field lighting, which is slow to build. Works.glb holds bridges and galleries, which need fine fields to stay open inside.
        world|=import_glb(file,dest,pipeline(distance_fields=0. if file.stem.startswith(('Skyline','Kit')) else 1. if file.stem=='Works' else getattr(look,'FIELDS',1.),precise_uvs=True))
        if file.stem.startswith('Kit'):kit|={n:world.pop(n) for n in [m['name'] for m in read_glb(file)[0]['meshes']]}
    if PROBE in world:probe_axis(world[PROBE])
    for name,mesh in world.items():nanite(mesh,name not in look.SWEPT)
    for name,mesh in kit.items():nanite(mesh,True,ue.NaniteShapePreservation.PRESERVE_AREA if name in getattr(look,'LEAFY',()) else None)
    assign([*world.values(),*kit.values()],look.surfaces())
    path=f'/Game/Maps/{key.capitalize()}';open_level(path);kit=tuple(getattr(look,'KIT',()));place({n:m for n,m in world.items() if not (kit and n.startswith(kit))},FLAT);spawn(ue.PlayerStart,'Octane_Grid')
    if hasattr(look,'dress'):look.dress(world)
    look.light()
    if not LEVELS.save_current_level():raise RuntimeError('Cannot save '+path)
    E.save_directory('/Game/Generated',only_if_is_dirty=True,recursive=True);ue.log(f'OCTANE_TRACK_OK {key}')

if __name__=='__main__':
    try:
        key=os.environ['OCTANE_TRACK']
        if key not in tracks.KEYS:raise RuntimeError(f'Unknown course {key}')
        apply(key)
    except Exception:ue.log_error(traceback.format_exc());raise
