#!/usr/bin/env python3
"""Write one course's circuit frame as binary data, so physics, barriers and the visible track agree."""
import struct
from pathlib import Path
from circuit_profile import Circuit
from trackside import kerb_levels

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'Content/Generated/Data'
HEADER=struct.Struct('<4s3i3d');STATION=struct.Struct('<14f')      # Header and CircuitStation in Simcade/Circuit.h
ROADS={'asphalt':0,'gravel':1,'snow':2}

def export(c:Circuit,course:str,road:str='asphalt')->Path:
    kerbs=kerb_levels(c);data=bytearray(HEADER.pack(b'OCT1',c.count,ROADS[road],0,c.length,c.ds,c.half))
    for i in range(c.count):
        data+=STATION.pack(*c.pos[i],*c.right[i],c.curvature[i],kerbs[i],c.line[i],c.brake[i],c.barrier[-1][i],c.barrier[1][i],c.gravel(i,-1),c.gravel(i,1),float(c.bridge[i]>.02))
    path=DATA/course/'Circuit.bin';path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
    print(f'{course}: {c.count} stations, {c.length:.1f} m');return path
