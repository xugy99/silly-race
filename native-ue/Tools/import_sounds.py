"""Unreal editor script: every sound of Tools/make_sounds.mjs as a SoundWave, and the table the game reads.

The waves stay uncompressed and in memory: the engine voice reads their samples itself, at any speed.
"""
from pathlib import Path
import json,sys,traceback
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ue_assets import E,IN,ROOT,TOOLS,digest,fresh,remember,required
import unreal as ue

SOURCE=IN/'sounds';FOLDER='/Game/Generated/Sounds';TABLE=ROOT/'Content/Generated/Data/sounds.json'

def names(table):return [row['name'] for rows in (*table['banks'].values(),table['beds'],table['shots']) for row in rows]

def apply():
    text=(SOURCE/'sounds.json').read_text();wanted=names(json.loads(text));hashes={f'sound/{n}':digest(SOURCE/f'{n}.wav') for n in wanted}
    changed=[n for n in wanted if not (fresh(f'sound/{n}',hashes[f'sound/{n}']) and E.does_asset_exist(f'{FOLDER}/{n}'))];tasks=[]
    for name in changed:
        task=ue.AssetImportTask()
        for key,value in dict(filename=str(SOURCE/f'{name}.wav'),destination_path=FOLDER,destination_name=name,automated=True,replace_existing=True,save=False).items():task.set_editor_property(key,value)
        tasks.append(task)
    TOOLS.import_asset_tasks(tasks)
    for name in changed:
        wave=required(f'{FOLDER}/{name}')
        for key,value in dict(sound_asset_compression_type=ue.SoundAssetCompressionType.PCM,loading_behavior=ue.SoundWaveLoadingBehavior.FORCE_INLINE,looping=not name.startswith('shot_')).items():wave.set_editor_property(key,value)
        if wave.get_editor_property('num_channels')!=1:raise RuntimeError(f'{name} is not mono')
        if not E.save_loaded_asset(wave,False):raise RuntimeError(f'Cannot save {name}')
    for old in E.list_assets(FOLDER):
        if (name:=old.rsplit('.',1)[-1]) not in wanted:E.delete_asset(f'{FOLDER}/{name}')
    TABLE.parent.mkdir(parents=True,exist_ok=True);TABLE.write_text(text);remember(hashes);ue.log(f'OCTANE_SOUNDS_OK {len(changed)} of {len(wanted)} imported')

if __name__=='__main__':
    try:apply()
    except Exception:ue.log_error(traceback.format_exc());raise
