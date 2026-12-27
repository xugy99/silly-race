#!/usr/bin/env python3
"""Fetch the CC0 Poly Haven scans used by the native scene into .cache/polyhaven, verified by MD5."""
import hashlib,json,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'.cache/polyhaven'
API='https://api.polyhaven.com/files/'
AGENT={'User-Agent':'asset-fetch/1.0'}
MODELS={'fir_sapling_medium':'1k','grass_medium_01':'1k','grass_medium_02':'1k','rock_moss_set_01':'2k'}
# The glTF exports carry no alpha; the cutout masks are separate files.
MASKS={'fir_sapling_medium':'twigs_alpha','grass_medium_01':'Alpha','grass_medium_02':'Alpha'}
TEXTURES={'asphalt_track':'2k','leafy_grass':'2k','forrest_ground_01':'2k','rock_face_03':'2k','gravelly_sand':'2k'}
# Night circuits (city, neon, orbit).
TEXTURES|={'concrete_wall_006':'2k','red_brick_03':'2k','beige_wall_001':'2k','concrete_pavers_02':'2k','white_plaster_02':'2k','hangar_concrete_floor':'2k'}
MAPS={'Diffuse':'diff','nor_dx':'nor_dx','arm':'arm'}

def read(url):
    with urllib.request.urlopen(urllib.request.Request(url,headers=AGENT),timeout=120) as response:return response.read()

def fetch(job):
    target,url,digest=job
    if target.is_file() and hashlib.md5(target.read_bytes()).hexdigest()==digest:return 0
    data=read(url)
    if hashlib.md5(data).hexdigest()!=digest:raise RuntimeError('Checksum mismatch: '+url)
    target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data);return len(data)

def model_jobs(name,resolution):
    files=json.loads(read(API+name));entry=files['gltf'][resolution]['gltf'];base=(CACHE/name).resolve()
    yield base/(name+'.gltf'),entry['url'],entry['md5']
    for relative,item in entry['include'].items():
        target=(base/relative).resolve()
        if base not in target.parents:raise RuntimeError('Unsafe path in scan manifest: '+relative)
        yield target,item['url'],item['md5']
    if name in MASKS:
        mask=files[MASKS[name]]['2k']['png'];yield base/'textures'/(name+'_alpha.png'),mask['url'],mask['md5']

def texture_jobs(name,resolution):
    files=json.loads(read(API+name))
    for source,suffix in MAPS.items():
        entry=files[source][resolution]['jpg'];yield CACHE/name/f'{name}_{suffix}.jpg',entry['url'],entry['md5']

def main():
    with ThreadPoolExecutor(8) as pool:
        manifests=list(pool.map(lambda j:list(j[0](*j[1])),[(model_jobs,i) for i in MODELS.items()]+[(texture_jobs,i) for i in TEXTURES.items()]))
        jobs=[job for group in manifests for job in group];sizes=list(pool.map(fetch,jobs))
    print(f'Scans: {len(jobs)} files verified, {sum(sizes)/1e6:.1f} MB downloaded')

if __name__=='__main__':main()
