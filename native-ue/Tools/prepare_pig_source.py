"""Stage the exact reviewed, shared Blender-authored GLB for the UE importer."""
from pathlib import Path
import json, sys
from prepare_car import read_glb,write_glb
ROOT=Path(__file__).resolve().parents[1]
def prepare(key):
    if key not in ('comet','manta'):raise ValueError(key)
    source=ROOT.parent/'assets/vehicle-previews'/f'pig-{key}.glb'
    out=ROOT/'GeneratedInput/cars'/key;out.mkdir(parents=True,exist_ok=True)
    d,b=read_glb(source)
    meta=d['scenes'][d.get('scene',0)]['extras']
    rig=meta['pigRig']
    textures=out/'textures';textures.mkdir(exist_ok=True)
    for m in d['materials']:
        spec=json.loads(m['extras']['octane'])
        for role,ref in list(spec['maps'].items()):
            if not ref.startswith('embedded:'):raise ValueError('Expected embedded texture')
            im=d['images'][int(ref.split(':')[1])]
            view=d['bufferViews'][im['bufferView']]
            start=view.get('byteOffset',0)
            to=textures/f'review-{int(ref.split(":")[1])}.png'
            to.write_bytes(b[start:start+view['byteLength']])
            spec['maps'][role]=str(to)
        m['extras']['octane']=json.dumps(spec)
    write_glb(out/'car.glb',d,b)
    (out/'rig.json').write_text(json.dumps(rig,indent=2))
    print('PIG_SHARED_READY',key,meta['artVersion'],flush=True)
if __name__=='__main__':
    for key in sys.argv[1:]:prepare(key)
