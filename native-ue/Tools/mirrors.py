"""Finds the mirror glass of a car, so the game can show a live picture in it.

  python3 Tools/mirrors.py      adds the mirrors to every installed car rig without a new import
"""
import json
from pathlib import Path
from prepare_car import accessor,read_glb

MIDDLE=30.       # cm from the centre line: nearer glass is the inner mirror
FACING=-.9       # the flat glass looks back; its bevelled rim does not count

def mirrors(glb:Path,hidden:list[str]=())->dict:
    """Slot names that the driver can see, and Y, Z, half width, half height in cm of the left, middle and right pane."""
    d,b=read_glb(glb);slots=[];points=[[],[],[]]
    for mesh in d['meshes']:
        if mesh['name'] not in('Body','Cockpit'):continue
        for part in mesh['primitives']:
            m=d['materials'][part['material']]
            if 'mirror' not in m['name'].lower() or json.loads(m['extras']['octane'])['finish']!='chrome' or any(h.endswith('_'+m['name']) or h==m['name'] for h in hidden):continue
            at=accessor(d,b,part['attributes']['POSITION']);facing=accessor(d,b,part['attributes']['NORMAL']);slots.append(m['name'])
            for p,n in zip(at,facing):
                y=p[2]*100
                if n[0]<FACING:points[1 if abs(y)<MIDDLE else 2 if y>0 else 0].append((y,p[1]*100))
    def pane(side):
        if not side:return [0.,-1e4,1.,1.]
        (y0,y1),(z0,z1)=((min(v),max(v)) for v in zip(*side));return [round(v,2) for v in ((y0+y1)/2,(z0+z1)/2,(y1-y0)/2,(z1-z0)/2)]
    return {'mirror_slots':slots,'mirror_panes':[pane(p) for p in points]} if slots else {}

if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    for rig in sorted((root/'Content/Generated/Data/cars').glob('*.json')):
        glb=root/f'GeneratedInput/cars/{rig.stem}/car.glb'
        if not glb.is_file():continue
        old=json.loads(rig.read_text());found=mirrors(glb,old['hidden_in_cockpit']);rig.write_text(json.dumps({k:v for k,v in old.items() if not k.startswith('mirror_')}|found,indent=1));print(rig.stem,found)
