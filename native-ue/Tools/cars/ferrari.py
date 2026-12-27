"""Ferrari GT: a mid-engined road car modelled from photos for this game. Steps: body, trim, wheels, cabin, preview, export."""
import math,sys
import bpy
import kit,ferrari_body as shape,ferrari_trim as trim,ferrari_wheels as wheel
from open_wheel_field import paint_split,shade,skin
from open_wheel_facing import face_out
from open_wheel_geo import *

OUT=kit.ROOT/'GeneratedInput/cars/ferrari';WHEELS={'WheelFL':(1.31,.804,.35,.24),'WheelFR':(1.31,-.804,.35,.24),'WheelRL':(-1.29,.804,.36,.30),'WheelRR':(-1.29,-.804,.36,.30)}

GAP=.0027
def coachwork(body,m,step,keep=.045):
    o=skin('Shell',shape.whole,(-2.36,2.36,1.03,.08,1.22),step,m['red'],body,keep=keep)
    for border,mat in((shape.dark,'inner'),(shape.frame,'black'),(shape.rear_frame,'black'),(shape.deck_frame,'black'),(shape.pillar,'black'),(shape.screen,'screen'),(shape.window,'glass'),(shape.rear_glass,'tint'),(shape.engine,'glass'),(shape.lamp,'lens'),(shape.holes,'inner')):paint_split(o,border,m[mat],fine=.03)
    paint_split(o,shape.shut_side,None,fine=.022,near_only=True);paint_split(o,lambda x,y,z:shape.shut(x,y,z)-GAP-.0026,None,fine=.03);paint_split(o,lambda x,y,z:shape.shut(x,y,z)-GAP,m['gap'],fine=.03);shade(o,shape.whole);trim.groove(o,m['gap'],body,shape.whole,shape.shut,GAP);return o

def running_gear(tops,m):
    k=kit.material;m=m|{'tread':k('Tread','rubber',(.017,.017,.017),.72),'relief':k('TyreRelief','rubber',(.030,.030,.031),.5),'alloy':k('Alloy','paint',(.022,.022,.024),.32,flake=.5),'cut':k('Machined','metal',(.62,.62,.64),.22,1.),'disc':k('Disc','metal',(.20,.20,.205),.36,1.),'caliper':k('Caliper','paint',trim.YELLOW,.3)}
    for key,(x,y,r,w) in WHEELS.items():
        s=1 if y>0 else -1;top=tops[key];wheel.tyre(top,r,w,s,m);wheel.rim(top,w,s,m);wheel.disc(top,w,s,m);wheel.caliper(tops['Body'],(x,y,r),w,s,m,-82 if x>0 else 78)

def build(step=.006,cabin=True):
    kit.reset();names=[n for n in kit.PARTS if not n.startswith('Needle') and (cabin or n not in('Cockpit','SteeringWheel'))]
    if cabin:import ferrari_cabin as inside
    tops={n:part(n,WHEELS[n][:3] if n in WHEELS else inside.HUB if n=='SteeringWheel' else (0,0,0)) for n in names};body=tops['Body'];m=trim.finishes();shell=coachwork(body,m,step)
    trim.headlamps(shell,body,m);trim.front(body,m);trim.skirts(body,m);trim.rear(body,m);trim.intakes(body,m);trim.mirrors(body,m);trim.gaps(shell,body,m);trim.wipers(shell,body,m);trim.engine_bay(body,m);running_gear(tops,m)
    if cabin:inside.build(tops,shell,m)
    face_out(tops.values(),keep=('Shell','Quarter'))
    for n in tops:print('PART',n,sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in tops[n].children_recursive if o.type=='MESH'))
    big=sorted(((len(o.data.polygons),o.name) for o in tops['Body'].children_recursive if o.type=='MESH'),reverse=True);print('LARGEST',big[:16]);return tops

VIEWS=[('q1',(5.2,3.4,1.45),(.35,0,.5),58),('side',(0,9,.9),(0,0,.55),62),('q2',(-5.2,-3.6,1.6),(-.35,0,.5),58),('nose',(5.8,.9,1.05),(0,0,.5),60),('tail',(-6,-.5,1.1),(0,0,.55),60),('lamp',(3.6,1.6,1.05),(1.9,.45,.5),58),('arch',(3.1,2.6,.75),(1.55,.80,.40),62),('wheel',(1.6,3.6,1.5),(-.45,.7,.75),62),('stern',(-3.9,-1.5,.95),(-2.0,-.30,.55),58),('intake',(.6,2.6,1.35),(-.62,.80,.86),95),('high',(-3.4,3.0,2.6),(-.6,0,.7),58)]
if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [];folder=next((a for a in args if a not in ('export','quiet','shape')),str(OUT/'preview'));quick='shape' in args;build(.0055 if quick else .005,not quick)
    if 'quiet' not in args:kit.preview(folder,views=(),size=(1200,675),samples=32,interior=VIEWS)
    if not quick:
        import ferrari_cabin as inside
        if 'quiet' not in args:inside.show(folder)
        kit.export('ferrari',inside.rig())
