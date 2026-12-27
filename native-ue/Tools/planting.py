"""Writes instanced scenery for one course. Read by Source/OctaneNative/World/OctaneVegetation.cpp."""
import struct
from dataclasses import dataclass,replace
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'Content/Generated/Data'
# These trees are two meshes, <name> for the needles and <name>_Wood. Only the needles keep their area far away;
# Unreal would blow open twig ends up into large dark shards.
TWO_PART=('FirFull','FirTall','PineTall','/blossom/Cherry','/cape/Scrub','/mesa/Sage','/mesa/Juniper','/mesa/Broom')
KIND=struct.Struct('<128s2f2i')            # asset path; fade start and cull distance in cm (0: never); shadow; distance field
RECORD=struct.Struct('<I7f')               # kind; x,y,z cm; pitch,yaw,roll degrees; scale

@dataclass(frozen=True)
class Kind:
    asset:str                              # package path, for example /Game/Generated/Foliage/FirA
    fade:float=0.
    cull:float=0.
    shadow:bool=True
    distance_field:bool=False

def write(course:str,kinds:list[Kind],plants:list[tuple])->Path:
    """plants: (kind index, x, y, z in metres, pitch, yaw, roll, scale)."""
    kinds=list(kinds);plants=list(plants)
    wood={k:len(kinds)+n for n,k in enumerate(k for k,kind in enumerate(kinds) if any(t in kind.asset for t in TWO_PART))}
    kinds+=[replace(kinds[k],asset=kinds[k].asset+'_Wood') for k in wood];plants+=[(wood[p[0]],*p[1:]) for p in plants if p[0] in wood]
    data=bytearray(b'OVG1'+struct.pack('<2i',len(kinds),len(plants)))
    for k in kinds:data+=KIND.pack(k.asset.encode(),k.fade,k.cull,k.shadow,k.distance_field)
    for v,x,y,z,*rest in plants:data+=RECORD.pack(v,x*100,y*100,z*100,*rest)
    path=DATA/course/'Vegetation.bin';path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data);return path

def read(path:Path)->tuple[list[Kind],list[tuple]]:
    raw=path.read_bytes();count,total=struct.unpack_from('<2i',raw,4);at=12
    assert raw[:4]==b'OVG1' and len(raw)==at+count*KIND.size+total*RECORD.size
    kinds=[Kind(a.rstrip(b'\0').decode(),f,c,bool(s),bool(d)) for a,f,c,s,d in KIND.iter_unpack(raw[at:at+count*KIND.size])]
    return kinds,list(RECORD.iter_unpack(raw[at+count*KIND.size:]))
