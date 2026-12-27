#!/usr/bin/env python3
"""Extra CC0 Poly Haven scans for the gravel and snow stages. Same cache and checks as fetch_scans.py."""
import json,sys
from concurrent.futures import ThreadPoolExecutor

from fetch_scans import API,CACHE,fetch,read,texture_jobs

# Model -> (resolution, {file suffix: cut-out mask in the manifest}).
MODELS={
    'fir_tree_01':('1k',{'twig':'twig_alpha'}),'pine_tree_01':('1k',{'twig':'twig_alpha'}),
    'fern_02':('1k',{'':'Alpha'}),'shrub_01':('1k',{'':'Alpha'}),'shrub_04':('1k',{'':'Alpha'}),'nettle_plant':('1k',{'':'Alpha'}),'celandine_01':('1k',{'':'Alpha'}),
    'tree_stump_01':('2k',{}),'tree_stump_02':('2k',{}),'dead_tree_trunk':('2k',{}),'dead_tree_trunk_02':('2k',{}),'dry_branches_medium_01':('1k',{}),'pine_roots':('1k',{}),
    'namaqualand_stones_01':('1k',{}),'boulder_01':('2k',{}),'rock_07':('1k',{}),'rock_09':('1k',{}),'mountainside':('2k',{}),
}
TEXTURES={n:'2k' for n in ('gravel_road','rocky_trail','rocky_trail_02','gravel_ground_01','gravel_floor_02','forest_ground_04','forest_leaves_02','brown_mud_leaves_01','brown_mud_03','grass_path_2','mossy_rock',
    'sakura_bark','pine_bark','japanese_cedar_planks','japanese_wooden_wall','japanese_stone_wall','grey_roof_tiles','weathered_planks','white_plaster_02',
    'snow_01','snow_02','snow_field_aerial','stone_wall_04','concrete_wall_005','concrete_layers_02','rock_face_04','wood_shutter')}

def model_jobs(name:str,resolution:str,masks:dict):
    files=json.loads(read(API+name));entry=files['gltf'][resolution]['gltf'];base=(CACHE/name).resolve()
    yield base/(name+'.gltf'),entry['url'],entry['md5']
    for relative,item in entry['include'].items():
        target=(base/relative).resolve()
        if base not in target.parents:raise RuntimeError('Unsafe path in scan manifest: '+relative)
        yield target,item['url'],item['md5']
    for part,key in masks.items():
        sizes=files[key];mask=sizes['2k' if '2k' in sizes else '1k']['png'];yield base/'textures'/f'{name}{"_"+part if part else ""}_alpha.png',mask['url'],mask['md5']

def main()->None:
    wanted=set(sys.argv[1:])
    with ThreadPoolExecutor(6) as pool:
        lists=list(pool.map(lambda j:list(j[0](*j[1])),[(model_jobs,(n,*v)) for n,v in MODELS.items() if not wanted or n in wanted]+[(texture_jobs,i) for i in TEXTURES.items() if not wanted or i[0] in wanted]))
        jobs=[job for group in lists for job in group];sizes=list(pool.map(fetch,jobs))
    print(f'Wild scans: {len(jobs)} files verified, {sum(sizes)/1e6:.1f} MB downloaded')

if __name__=='__main__':main()
