#!/usr/bin/env python3
"""Self-driven laps on every course, or on the ones named: Tests/circuits.py [lake alpine ...]. Prints every lap and fails on a mistake.
Tests/circuits.py --write FOLDER [lake ...] only writes the circuit data, for the other tests.

Uses the baked circuit when there is one. Otherwise it makes the same data from the course definition, without baking the scenery.
"""
import shutil,subprocess,sys,tempfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'Tools'))
import export_circuit,tracks
from circuit_profile import Circuit

def circuit(key,folder):
    baked=ROOT/'Content/Generated/Data'/key/'Circuit.bin'
    if baked.exists():return baked
    data=tracks.route(key);road=tracks.road_kind(data)
    try:profile=tracks.course(key).PROFILE
    except ModuleNotFoundError:profile=tracks.Profile(kerbs=road=='asphalt')
    export_circuit.DATA=folder;export_circuit.export(Circuit([tuple(s) for s in data['samples']],data['width'],profile),key,road)
    return folder/key/'Circuit.bin'

def main():
    if sys.argv[1:2]==['--write']:
        for key in sys.argv[3:] or tracks.KEYS:
            source=circuit(key,Path(sys.argv[2]));target=Path(sys.argv[2])/key/'Circuit.bin';target.parent.mkdir(parents=True,exist_ok=True)
            if source!=target:shutil.copyfile(source,target)
        return 0
    with tempfile.TemporaryDirectory() as name:
        folder=Path(name);test=folder/'circuit-test'
        subprocess.run(['c++','-std=c++20','-O2','-Wall','-Wextra',str(ROOT/'Tests/circuit_test.cpp'),'-o',str(test)],check=True)
        jobs=[(k,subprocess.Popen([test,circuit(k,folder)],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)) for k in sys.argv[1:] or tracks.KEYS]
        failed=[]
        for key,job in jobs:
            text=job.communicate()[0];print(f'== {key}\n{text}',end='')
            if job.returncode:failed.append(key)
    print('Failed: '+', '.join(failed) if failed else 'All courses passed');return 1 if failed else 0

if __name__=='__main__':raise SystemExit(main())
