"""Geometry partition regression, against real generated car GLBs."""
import json,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'Tools'))
from driver_rig import split
from prepare_car import read_glb

class DriverParts(unittest.TestCase):
    def test_authored_grips_are_separate(self):
        with tempfile.TemporaryDirectory() as folder:
            for key in ('mazda6','polo2009','puma','polo','skoda','mclaren','f1','ferrari','comet','manta','pelican','duck','golf'):
                with self.subTest(key=key):
                    base=ROOT/'GeneratedInput/cars'/key
                    r=json.loads((base/'rig.json').read_text())
                    src=base/'car.glb'; original=src.stat().st_size
                    out,rig=split(src,Path(folder)/f'{key}.glb',key,r)
                    self.assertEqual(src.stat().st_size,original)
                    if key=='golf':self.assertEqual(out,src);continue
                    d,_=read_glb(out);names={m['name'] for m in d['meshes']}
                    initial,_=read_glb(src)
                    count=lambda doc,m:sum(doc['accessors'][p['indices']]['count'] for p in m['primitives'])
                    old=sum(count(initial,m) for m in initial['meshes'] if m['name'] in names)
                    new=sum(count(d,m) for m in d['meshes'])
                    if key!='polo2009':self.assertEqual(new,old)
                    else:self.assertGreater(new,old) # body-only sleeve duplicate retained for chase
                    self.assertEqual(len(names),len(d['meshes']))
                    self.assertIn('DriverSleeveL',names);self.assertIn('DriverSleeveR',names)
                    self.assertIn('DriverHandL',names);self.assertIn('DriverHandR',names)
                    for p in rig['driver_parts']:
                        if p['kind']=='Sleeve':self.assertGreater(sum((x-y)**2 for x,y in zip(p['wrist'],p['shoulder'])),160)
if __name__=='__main__':unittest.main()
