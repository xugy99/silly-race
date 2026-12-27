"""Checks baked courses and cars before Unreal imports them. Courses and cars that are not baked yet are skipped."""
import ast,json,math,sys,unittest
from functools import lru_cache
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'Tools'))
import tracks
from export_circuit import HEADER,STATION
from landscape import WATER,Landscape
from planting import read
from prepare_car import read_glb

DATA=ROOT/'Content/Generated/Data'
CARS=('mclaren','f1','ferrari','puma','skoda','polo','mazda6','polo2009','golf','comet','manta','duck','pelican')
BAKED=[k for k in tracks.KEYS if (ROOT/f'GeneratedInput/tracks/{k}').is_dir() and (DATA/k/'Circuit.bin').is_file()]

@lru_cache(None)
def circuit(key):return tracks.circuit(key)

def per_course(check):
    def run(self):
        self.assertTrue(BAKED,'Run Tools/bake_track.py first')
        for key in BAKED:
            with self.subTest(course=key):check(self,key)
    return run

class Courses(unittest.TestCase):
    def test_every_route_is_a_closed_loop(self):
        for key in tracks.KEYS:
            with self.subTest(course=key):
                samples=tracks.route(key)['samples']
                self.assertTrue(all(b[3]>a[3] for a,b in zip(samples,samples[1:])))
                self.assertTrue(all(math.isfinite(v) for s in samples for v in s))
                self.assertLess(math.dist(samples[0][:3],samples[-1][:3]),25)

    @per_course
    def test_circuit_data_matches_the_route(self,key):
        raw=(DATA/key/'Circuit.bin').read_bytes();magic,count,_,_,length,_,half=HEADER.unpack_from(raw);c=circuit(key)
        self.assertEqual((magic,count,len(raw)),(b'OCT1',c.count,HEADER.size+count*STATION.size))
        self.assertAlmostEqual(length,c.length,places=6);self.assertAlmostEqual(half,tracks.route(key)['width'],places=6)

    @per_course
    def test_barriers_stay_outside_the_road(self,key):
        c=circuit(key);self.assertGreater(min(min(v) for v in c.barrier.values()),c.half);self.assertLess(max(map(abs,c.line)),c.half)

    @per_course
    def test_meshes_are_complete_triangles(self,key):
        files=list((ROOT/f'GeneratedInput/tracks/{key}').glob('*.glb'));self.assertTrue(files)
        for path in files:
            d,_=read_glb(path);names=[m['name'] for m in d['meshes']];self.assertEqual(len(names),len(set(names)))
            for primitive in (p for m in d['meshes'] for p in m['primitives']):
                self.assertEqual(d['accessors'][primitive['indices']]['count']%3,0)
                self.assertGreater(d['accessors'][primitive['attributes']['POSITION']]['count'],0)

    @per_course
    def test_planting_is_valid(self,key):
        path=DATA/key/'Vegetation.bin'
        if not path.is_file():return
        kinds,plants=read(path);counts=[0]*len(kinds)
        for kind,*place in plants:counts[kind]+=1;self.assertTrue(all(map(math.isfinite,place)) and place[-1]>0)
        self.assertTrue(all(counts),[k.asset for k,n in zip(kinds,counts) if not n]);self.assertLess(len(plants),200000)

class Lakeside(unittest.TestCase):
    def test_landscape_leaves_the_road_clear(self):
        """Terrain must never rise through the asphalt, and water must stay off dry circuit."""
        c=circuit('lake');land=Landscape(c);near=c.profile.barrier_near
        for i in range(0,c.count,9):
            for offset in (-c.half,-3.,0.,3.,c.half):
                x,y,z=c.at(i,offset);self.assertLess(land.height(x,y),z)
            if c.bridge[i]==0:
                for side in (-1,1):self.assertGreater(land.height(*c.at(i,side*near)[:2]),WATER)
    def test_trees_stay_behind_the_barriers(self):
        c=circuit('lake');kinds,plants=read(DATA/'lake/Vegetation.bin');trees={i for i,k in enumerate(kinds) if any(w in k.asset for w in ('Fir','Pine'))};self.assertTrue(trees)
        for kind,x,y,*_ in plants:
            if kind in trees:self.assertGreater(abs(c.nearest(x/100,y/100)[1]),c.profile.barrier_near+3)

class Cars(unittest.TestCase):
    def test_rigs_describe_a_drivable_car(self):
        rigs=list((DATA/'cars').glob('*.json'))
        if not rigs:self.skipTest('no car is imported yet')
        for path in rigs:
            with self.subTest(car=path.stem):
                self.assertIn(path.stem,CARS);self.assertTrue(json.loads(path.read_text()))

    def test_garage_paint_names_real_paint_slots(self):
        source=ast.parse((ROOT/'Tools/car_finishes.py').read_text());table=next(n for n in source.body if isinstance(n,ast.Assign) and n.targets[0].id=='REPAINT')
        colours={'PAPAYA':(1.,.216,.001)};choices=eval(compile(ast.Expression(table.value),'REPAINT','eval'),colours)
        for key,slots in choices.items():
            glb=ROOT/f'GeneratedInput/cars/{key}/car.glb'
            if not glb.is_file():continue
            finishes={m['name']:json.loads(m['extras']['octane'])['finish'] for m in read_glb(glb)[0]['materials']}
            for slot in slots:
                with self.subTest(car=key,slot=slot):self.assertIn(finishes.get(slot),('paint','surface'))

if __name__=='__main__':unittest.main(verbosity=2)
