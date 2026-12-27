"""Verify shared-model conversion using the real Unreal GLB importer, without replacing production cars."""
from pathlib import Path
import json, os, sys, uuid
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ue_assets import E, IN, import_glb, pipeline
import unreal as ue

keys=os.environ['OCTANE_SHARED_KEY_LIST'].split(',')
root='/Game/Generated/QA/Shared_'+uuid.uuid4().hex
try:
    for key in keys:
        source=IN/'shared-validation'/key
        rig=json.loads((source/'rig.json').read_text())
        meshes=import_glb(source/'car.glb',root+'/'+key,pipeline(distance_fields=0.,precise_uvs=True,build_nanite=False))
        required={rig['body'].split('/')[-1],*(w['mesh'].split('/')[-1] for w in rig['wheels'])}
        for slot in ('cockpit','steering_wheel'):
            if rig.get(slot):required.add(rig[slot].split('/')[-1])
        if not required.issubset(meshes):raise RuntimeError(f'{key}: missing {required-set(meshes)}')
        if any(not mesh or mesh.get_num_sections(0)<1 for mesh in meshes.values()):raise RuntimeError(f'{key}: empty static mesh')
        ue.log(f'OCTANE_SHARED_MODEL {key} {len(meshes)} meshes')
    ue.log('OCTANE_SHARED_MODELS_OK')
finally:
    # Only this unique validation namespace; never touch actual player assets.
    E.delete_directory(root)
