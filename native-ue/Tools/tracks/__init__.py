"""One module per course. Each has a PROFILE and a bake(out) that writes its GLB files and runtime data."""
from dataclasses import dataclass
import importlib,json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
WORKERS=6                     # processes per bake; several bakes may run side by side
KEYS=('lake','cape','blossom','orbit','forest','city','mesa','alpine','neon')

@dataclass(frozen=True)
class Profile:
    """How the roadside is laid out. Distances are metres from the road centre."""
    bridges:tuple=()              # web route sample ranges with no ground under the road
    barrier_near:float=9.7        # straights and bridges
    barrier_far:float=17.         # outside of corners, behind a run-off area
    kerbs:bool=True
    line_limit:float=4.9          # widest racing line offset

def route(key:str)->dict:
    path=ROOT/f'GeneratedInput/routes/{key}.json'
    if not path.is_file():raise SystemExit(f'Missing {path}; run: node Tools/export_route.mjs')
    return json.loads(path.read_text())
def road_kind(data:dict)->str:return 'snow' if data['snow'] else 'gravel' if data['gravel'] else 'asphalt'
def course(key:str):return importlib.import_module(f'tracks.{key}')
def circuit(key:str):
    from circuit_profile import Circuit
    data=route(key);return Circuit([tuple(s) for s in data['samples']],data['width'],course(key).PROFILE)
