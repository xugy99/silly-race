"""Migrate only stale local cockpit assets; never regenerate source vehicle art."""
import argparse,json,sys
from pathlib import Path
import ue
from driver_rig import CARS,driver_version

ROOT=Path(__file__).resolve().parents[1]
def stale():
    data=ROOT/'Content/Generated/Data/cars'
    # Fresh worktree setup builds the editor before generating the cars.
    if not data.is_dir():return []
    result=[]
    for key in CARS:
        path=data/f'{key}.json'
        if not path.is_file():continue
        rig=json.loads(path.read_text())
        missing=any(not (ROOT/'Content/Generated/Cars'/key/(p['mesh'].rsplit('/',1)[-1]+'.uasset')).is_file() for p in rig.get('driver_parts',[]))
        if rig.get('driver_rig_version')!=driver_version(key) or missing:result.append(key)
    return result
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--build-if-needed',action='store_true');args=parser.parse_args()
    pending=stale()
    if not pending:return 0
    absent=[key for key in pending if not (ROOT/'GeneratedInput/cars'/key/'car.glb').is_file()]
    if absent:raise RuntimeError('Rebuild these existing car assets first: '+', '.join(absent))
    print('Migrating cockpit driver rigs:',', '.join(pending),flush=True)
    if args.build_if_needed and ue.build():return 1
    with ue.turn('car',pending):
        if ue.script('import_car.py',f'OCTANE_CAR_OK {pending[-1]}',{'OCTANE_CARS':','.join(pending),'OCTANE_DRIVER_ONLY':'1'},'driver-migration'):return 1
    if stale():raise RuntimeError('Incomplete driver migration')
    return 0
if __name__=='__main__':sys.exit(main())
