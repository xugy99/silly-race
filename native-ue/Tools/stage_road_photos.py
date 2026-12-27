"""Encode the 27 original UE viewport frames for the native setup page on Mac."""
import argparse
from pathlib import Path
import struct
import subprocess
import tempfile
from tracks import KEYS

ROOT=Path(__file__).resolve().parents[1]
MODELS=('mazda6','polo2009','golf')

def stage(source,output):
    files=[source/f'{track}-{car}.png' for track in KEYS for car in MODELS]
    for frame in files:
        with frame.open('rb') as f:header=f.read(24)
        if not header.startswith(b'\x89PNG\r\n\x1a\n') or struct.unpack('>II',header[16:24])!=(1920,1080):
            raise ValueError(f'Expected a 1920 x 1080 native frame: {frame}')
    output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as tmp:
        for frame in files:
            jpg=Path(tmp)/frame.with_suffix('.jpg').name
            subprocess.run(['sips','-s','format','jpeg','-s','formatOptions','96',frame,'--out',jpg],
                           stdout=subprocess.DEVNULL,check=True)
        for jpg in Path(tmp).glob('*.jpg'):jpg.replace(output/jpg.name)
    print(f'Staged {len(files)} native road photos in {output}')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path)
    stage(p.parse_args().source,ROOT/'Content/UI/CarPreviews')
