"""Runs the Blender part of a gravel or snow stage when its scripts are newer than its result."""
import subprocess
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SOURCES=('wild_kit.py','wild_trees.py')
EXTRA={'blossom':('wild_cherry.py',)}

def ensure_kit(key:str)->None:
    out=ROOT/f'GeneratedInput/tracks/{key}/Kit.glb';newest=max((ROOT/'Tools'/p).stat().st_mtime for p in SOURCES+EXTRA.get(key,()))
    if out.is_file() and out.stat().st_mtime>newest:return
    log=ROOT/f'GeneratedInput/logs/kit-{key}.log';log.parent.mkdir(parents=True,exist_ok=True)
    with log.open('w') as f:code=subprocess.run([str(ROOT/'Tools/blender.sh'),str(ROOT/'Tools/wild_kit.py'),'--',key],stdout=f,stderr=subprocess.STDOUT).returncode
    if code or not out.is_file():raise SystemExit(f'Plants for {key} failed, see {log}')
