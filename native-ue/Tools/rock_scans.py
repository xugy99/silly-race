#!/usr/bin/env python3
"""Extra CC0 Poly Haven scans for the coast and canyon courses. Same cache and checks as fetch_scans.py."""
import json,sys
from concurrent.futures import ThreadPoolExecutor

from fetch_scans import API,CACHE,fetch,read,texture_jobs
from wild_scans import model_jobs

# Model -> (resolution, {file suffix: cut-out mask in the manifest}).
COAST={'coastal_cliff_01':('4k',{}),'coastal_cliff_02':('4k',{}),'coastal_cliff_04':('4k',{}),'coast_land_rocks_02':('2k',{}),'coast_land_rocks_03':('2k',{}),'coast_rocks_05':('2k',{}),
    'searsia_lucida':('1k',{'':'Alpha'}),'leipoldtia_schultzei':('1k',{})}
CANYON={**{f'namaqualand_boulder_0{n}':('2k',{}) for n in (2,3,4,5,6)},'dead_tree_trunk_02':('2k',{}),
    'searsia_burchellii':('1k',{'':'Alpha'}),'othonna_cerarioides':('1k',{'':'Alpha'}),'wild_rooibos_bush':('1k',{'':'Alpha'}),'shrub_02':('1k',{'':'Alpha'})}
TEXTURES={n:'2k' for n in ('withered_grass','sparse_grass','coast_sand_01','coast_land_rocks_01','rock_2','stacked_stone_wall','white_stucco_02','clay_roof_tiles_02',
    'red_sand','red_mud_stones','red_dirt_mud_01','rocky_trail_02','cliff_side')}

def relief_job():
    """Height map of the dry-stone wall, used to push its stones out of the mesh."""
    name='stacked_stone_wall';entry=json.loads(read(API+name))['Displacement']['1k']['png'];return CACHE/name/f'{name}_disp.png',entry['url'],entry['md5']

def main()->None:
    wanted=set(sys.argv[1:]);models=COAST|CANYON
    with ThreadPoolExecutor(6) as pool:
        lists=list(pool.map(lambda j:list(j[0](*j[1])),[(model_jobs,(n,*v)) for n,v in models.items() if not wanted or n in wanted]+[(texture_jobs,i) for i in TEXTURES.items() if not wanted or i[0] in wanted]))
        jobs=[job for group in lists for job in group]+[relief_job()];sizes=list(pool.map(fetch,jobs))
    print(f'Rock scans: {len(jobs)} files verified, {sum(sizes)/1e6:.1f} MB downloaded')

if __name__=='__main__':main()
