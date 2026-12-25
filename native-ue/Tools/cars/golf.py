"""Volkswagen Golf Mk8 GTI. Own model, built from published sizes and photos. Origin note: docs/credits/golf.md"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
import kit
import road_golf_body as G,road_golf_cabin as I,road_golf_outside as O,road_golf_wheels as W,road_shapes as S

args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
kit.reset();Body=S.top('Body');m=O.materials();P,whole=G.panels();k=O.build(Body,m,P,whole);W.build(Body,m);I.build(Body,m,whole,k)
close=[('face',(3.6,.9,.75),(1.9,.25,.55),60),('lamp',(2.75,1.25,.80),(1.85,.62,.65),70),('back',(-3.9,.9,.95),(-1.9,.2,.75),58),('wheels',(2.55,2.05,.50),(1.34,.8,.33),62),('rearwheel',(-2.55,2.05,.50),(-1.29,.8,.33),62),('mirror',(1.55,2.1,1.15),(.45,.85,.88),62)]
e=I.EYE;close+=[('cockpit',e,(e[0]+1,e[1]-.16,e[2]-.17),17),('dash',(.02,.05,1.18),(.62,.05,.86),24),('seats',(.55,.95,1.28),(-.25,-.10,.72),26)]
want=args or ['front','side','rear','face','lamp','back','mirror','wheels']
if 'export' in want:kit.export('golf',{'eye':[e[0]*100,-e[1]*100,e[2]*100],'eye_pitch':-8.5,'eye_fov':78,'steering_wheel_ratio':2.1*1.0,'steering_wheel_tilt':-I.TILT,'hidden_in_cockpit':I.HIDDEN,'readouts':I.READOUTS,'size':[428.7,178.9,146.3]})
else:S.one_sided();kit.preview(kit.ROOT/'GeneratedInput/cars/golf/preview',[a for a in want if a in('front','side','rear','top','wheel')],(1200,675),32,[c for c in close if c[0] in want])
