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
    def test_photographic_world_materials(self):
        d,_=read_glb(ROOT/'GeneratedInput/Lakeside.glb')
        mats={m['name']:m for m in d['materials']}
        for name in ('Asphalt','Grass','DistantWoodland','PhotoCanopy0','PhotoCanopy1','PhotoCanopy2'):
            self.assertIn('baseColorTexture',mats[name]['pbrMetallicRoughness'])
        for i in range(3):
            m=mats['PhotoCanopy'+str(i)]
            self.assertEqual(m['alphaMode'],'MASK');self.assertTrue(m['doubleSided'])
        ridge=next(m for m in d['meshes'] if m['name']=='DistantRidges')
        pos=d['accessors'][ridge['primitives'][0]['attributes']['POSITION']]
        self.assertLess(pos['min'][1],-10)  # glTF Y-up; coast descends below lake
        self.assertGreater(pos['max'][1],300)
        self.assertGreater(pos['count'],5000)
    def test_web_cockpit(self):
        d,b=read_glb(ROOT/'GeneratedInput/McLarenCockpit.glb')
        self.assertEqual({m['name'] for m in d['meshes']},{'CockpitTrim','CockpitWheelRig'})
        self.assertGreaterEqual(len(d['materials']),20);self.assertGreaterEqual(len(d['textures']),6)
        for actual,expected in zip(d['extras']['wheelAnchorCM'],[81,79.6,0]):self.assertAlmostEqual(actual,expected,delta=.1)
        for m in d['meshes']:
            self.assertGreater(sum(d['accessors'][p['indices']]['count']//3 for p in m['primitives']),10000)
            self.assertLess(len(m['primitives']),27)
        self.assertLess(len(b),12*1024**2)
    def test_route(self):
        p=ROOT/'Source/OctaneNative/LakeRoute.inl';r=load_route(p)
        self.assertEqual(len(r),720)
        self.assertTrue(all(q[3]>p[3] for p,q in zip(r,r[1:])))
        self.assertLess(math.dist(r[0][:3],r[-1][:3]),8)
        self.assertTrue(any(q[-1]==1 for q in r))
        self.assertTrue(all(math.isfinite(x) for q in r for x in q))
if __name__=='__main__':unittest.main(verbosity=2)
