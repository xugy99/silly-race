import json,math,re,sys,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'Tools'))
from prepare_car import read_glb
from prepare_world import load_route
class Assets(unittest.TestCase):
    def test_car(self):
        d,b=read_glb(ROOT/'GeneratedInput/McLarenRig.glb')
        rig=json.loads((ROOT/'GeneratedInput/rig.json').read_text())
        self.assertEqual(set(rig['triangles']),{'McLarenBody','WheelFL','WheelFR','WheelRL','WheelRR'})
        self.assertGreater(sum(rig['triangles'].values()),1_000_000)
        self.assertTrue(d['textures'] and d['materials'])
        c=rig['wheel_centers_cm']
        self.assertAlmostEqual(c['WheelFL'][0]-c['WheelRL'][0],360,delta=1)
        self.assertAlmostEqual(c['WheelFR'][1],-c['WheelFL'][1],delta=1)
        self.assertEqual(len(d['meshes']),5)
        self.assertLess(len(b),180*1024**2)
    def test_world(self):
        d,b=read_glb(ROOT/'GeneratedInput/Lakeside.glb')
        names={m['name'] for m in d['meshes']}
        self.assertEqual(len([n for n in names if n.startswith('Terrain_')]),16)
        self.assertTrue({'RaceRoad','Lake','DistantRidges','CircuitStructures','AxisProbe','SteeringWheel','Pine0','Pine1','Pine2'}<=names)
        for m in d['meshes']:
          for p in m['primitives']:
            self.assertEqual(d['accessors'][p['indices']]['count']%3,0)
            self.assertGreater(d['accessors'][p['attributes']['POSITION']]['count'],0)
        self.assertLess(len(b),60*1024**2)
        trees=json.loads((ROOT/'GeneratedInput/trees.json').read_text())
        self.assertGreater(len(trees),1000);self.assertLess(len(trees),4200)
        self.assertTrue(all(0<=t[0]<3 and .5<=t[-1]<=1.3 for t in trees))
    def test_route(self):
        p=ROOT/'Source/OctaneNative/LakeRoute.inl';r=load_route(p)
        self.assertEqual(len(r),720)
        self.assertTrue(all(q[3]>p[3] for p,q in zip(r,r[1:])))
        self.assertLess(math.dist(r[0][:3],r[-1][:3]),8)
        self.assertTrue(any(q[-1]==1 for q in r))
        self.assertTrue(all(math.isfinite(x) for q in r for x in q))
if __name__=='__main__':unittest.main(verbosity=2)
