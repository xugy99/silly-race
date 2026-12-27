"""F1 Prototype: an original red house car in the style of the ground-effect rules. Everything here is modelled for this game."""
import math,sys
from pathlib import Path
import bpy
from mathutils import Matrix,Vector
import kit,open_wheel_aero as aero,open_wheel_art as art,open_wheel_body as shape,open_wheel_cockpit as pit
from open_wheel_field import paint_split,shade,skin
from open_wheel_facing import face_out
from open_wheel_geo import *
from open_wheel_steering import palette,steering_wheel
from open_wheel_tyre import cover,rim,slick

OUT=kit.ROOT/'GeneratedInput/cars/f1';RED=(.60,.006,.004);AMBER=(.86,.42,.012);WHITE=(.80,.80,.78);NUMBER='59'
WHEELS={'WheelFL':(1.78,.7875,.36),'WheelFR':(1.78,-.7875,.36),'WheelRL':(-1.82,.7875,.36),'WheelRR':(-1.82,-.7875,.36)}
def opening(x):return table([(-.105,.225),(.0,.242),(.2,.256),(.4,.248),(.6,.205),(.72,.165),(.85,.185),(1.12,.16)],x)

def finishes():
    m=kit.material
    return {'red':m('Red','paint',RED,.28,flake=.3),'amber':m('Amber','paint',AMBER,.3,flake=.1),'white':m('White','paint',WHITE,.32),'black':m('GlossBlack','paint',(.006,.006,.007),.3),'carbon':m('BodyCarbon','carbon',(.02,.02,.021),.33),'matt':m('MattCarbon','carbon',(.02,.02,.021),.6,weave_mm=2.4),'dark':m('DarkMetal','metal',(.05,.05,.055),.4,1.),'steel':m('Steel','metal',(.45,.45,.47),.3,1.),'titan':m('Exhaust','metal',(.42,.34,.30),.34,1.),
        'glass':m('MirrorGlass','chrome',(.80,.82,.85),.03),'gap':m('PanelGap','plastic',(.003,.003,.003),.7),'inner':m('Inlets','plastic',(.006,.006,.006),.8),'light':m('RainLight','lamp',(.9,.02,.01),.3,glow=.6,role='brake'),'wood':m('Plank','plastic',(.10,.07,.045),.7),'rubber':m('Sidewall','rubber',(.012,.012,.0125),.58),'ink':m('TyreInk','rubber',(.80,.80,.78),.55)}

def wheels(tops,m):
    tread=kit.material('Tread','rubber',(.02,.02,.02),.6,maps=art.tread(OUT/'textures'))
    for key,at in WHEELS.items():
        side=1 if key[6]=='L' else -1;w=.300 if key[5]=='F' else .380;slick(tops[key],at[2],w,side,m['rubber'],tread,m['ink'],('OCTANE','GP SPORT'));rim(tops[key],w,side,m['dark'],m['dark'],m['steel']);cover(tops[key],w,side,m['black'],m['steel'],m['steel'],((.126,.148,m['red']),(.098,.106,m['amber'])))

def coachwork(body,m,step=.006):
    o=skin('Shell',shape.bodywork,(-2.42,2.80,.79,.04,1.03),step,m['red'],body,keep=.29)
    for border,mat in((shape.tail,'carbon'),(shape.slash,'amber'),(shape.band,'amber'),(shape.bare,'carbon'),(shape.inside,'inner')):paint_split(o,border,m[mat])
    shade(o,shape.bodywork);h=skin('Halo',shape.halo,(-.36,.96,.37,.62,.96),.004,m['carbon'],body,keep=.45);return o,h

def markings(body,m,shell,halo):
    """Lettering, numbers, panel gaps and fasteners pressed onto the finished skin."""
    bpy.context.view_layer.update();on=Skin(shell)
    def word(text,at,size,way,x,up,mat,**k):on.decal(lettering('Word',text,size,mat,body,basis(at,x,up),**k),way)
    for s in(-1,1):
        side=(0,-s,0);p=lambda *q:[(x,s*1.3,z) for x,z in q];top=lambda *q:[(x,s*y,1.5) for x,y in q];d=(-s,0,0)
        word('OCTANE',(-.27,s*1.2,.500),.150,side,d,(0,0,1),m['white'],slant=.22,width=1.18,bold=.05,spacing=1.05);word('GP',(-1.02,s*1.2,.735),.105,side,d,(0,0,1),m['white'],slant=.22,width=1.2,bold=.05);word(NUMBER,(-.60,s*1.2,.800),.170,side,d,(0,0,1),m['white'],slant=.18,bold=.06)
        word('OCTANE GP',(1.36,s*1.2,.525),.080,side,d,(0,0,1),m['white'],slant=.22,width=1.15,bold=.04)
        on.line('Gap',p((-.19,.97),(-.26,.84),(-.36,.745),(-.58,.690)),side,m['gap'],body,.0024);on.line('Gap',p((-1.30,.74),(-1.33,.60),(-1.36,.46)),side,m['gap'],body,.0024);on.line('Gap',top((.36,.33),(.30,.50),(.26,.66)),(0,0,-1),m['gap'],body,.0024);on.line('Gap',top((-.95,.30),(-1.0,.45),(-1.02,.60)),(0,0,-1),m['gap'],body,.0024)
        on.bolts(top((.31,.40),(.27,.58),(.05,.66),(-.25,.68),(-.97,.38),(-1.01,.54),(1.50,.10),(1.10,.16),(2.16,.075)),(0,0,-1),m['steel'],body);on.bolts(p((-.22,.905),(-.30,.79),(-.46,.715),(-1.315,.67),(-1.35,.53),(1.20,.60),(.95,.62),(2.22,.33)),side,m['steel'],body)
    for x in(2.18,1.02):on.line('Gap',[(x,y,1.5) for y in(-.20,-.1,0,.1,.20)],(0,0,-1),m['gap'],body,.0024)
    word(NUMBER,(1.86,0,1.2),.150,(0,0,-1),(0,1,0),(-1,0,0),m['white'],slant=.0,bold=.06);word('OCTANE',(1.45,0,1.2),.062,(0,0,-1),(0,1,0),(-1,0,0),m['white'],width=1.15,bold=.05)
    # Partners share their made-up names with the boards around the circuits.
    get=lambda n:[o for o in body.children if o.name.split('.')[0] in(n,n+'_R')];ends,feet,flap=Skin(*get('RearEnd')),Skin(*get('EndPlate')),Skin(*get('RearFlap'))
    for s in(-1,1):
        side=(0,-s,0);d=(-s,0,0);up=(0,0,1);partner=lambda skin,text,x,z,size,mat,**k:skin.decal(lettering('Partner',text,size,mat,body,basis((x,s*1.2,z),d,up),bold=.04,**k),side)
        partner(on,'NORDSEE',-.93,.440,.070,m['white'],slant=.2,width=1.15);partner(on,'ALPENGLOW',2.10,.350,.052,m['white'],width=1.1)
        partner(ends,'TORRENT',-2.50,.78,.080,m['white'],slant=.2,width=1.1);partner(ends,'FUELS',-2.46,.655,.066,m['amber'],slant=.2,width=1.1);partner(feet,'ALPENGLOW',2.36,.165,.058,m['white'],width=1.05)
    flap.decal(lettering('Partner','OCTANE',.115,m['white'],body,basis((-2.62,0,1.3),(0,1,0),(-1,0,0)),slant=.2,width=1.5,spacing=1.1,bold=.05),(0,0,-1))
    bow=Skin(halo)
    for s in(-1,1):bow.decal(lettering('HaloWord','OCTANE',.026,m['white'],body,basis((.02,s*.6,.825),(-s,0,0),(0,0,1)),slant=.2,width=1.2,bold=.04),(0,-s,0))
    bow.line('HaloStripe',[(.05,.306,1.3),(.22,.290,1.3),(.38,.240,1.3),(.50,.150,1.3),(.552,0,1.3),(.50,-.150,1.3),(.38,-.240,1.3),(.22,-.290,1.3),(.05,-.306,1.3)],(0,0,-1),m['amber'],body,.010,n=120)
    fin=[(-1.05,.80),(-1.30,.792),(-1.75,.700),(-2.06,.655),(-2.10,.520),(-1.75,.55),(-1.30,.68)];plate('Fin',fin,.005,m['red'],body,basis((0,0,0),(1,0,0),(0,0,1)),bevel=.002)

def cockpit(tops):
    body=tops['Body'];m=pit.fittings(AMBER);pit.tub(body,m,opening,lambda x:table([(-.10,.67),(.3,.668),(.6,.665),(.75,.665),(1.12,.58)],x));pit.dash(body,m);pit.sides(body,m,opening);pit.belts(body,m);pit.rest(body,m)
    word=lambda tag:kit.material(tag+'Word','plastic',AMBER,.4);wheel=tops['SteeringWheel'];steering_wheel(wheel,palette('',AMBER,RED,word('')),'OCTANE');wheel.rotation_euler.y=math.radians(pit.TILT)
    hold=part('OutsideWheel',pit.HUB);hold.rotation_euler.y=math.radians(pit.TILT);hold.parent=body;steering_wheel(hold,palette(pit.OUTSIDE,AMBER,RED,word(pit.OUTSIDE)),'OCTANE')
    pit.driver(body,RED,(.80,.80,.78),stripe=RED,number=NUMBER);box('Lining',(.02,.02,.02),(.4,0,.25),m['carbon'],tops['Cockpit'])

def build():
    kit.reset();tops={n:part(n,WHEELS.get(n,pit.HUB if n=='SteeringWheel' else (0,0,0))) for n in kit.PARTS if not n.startswith('Needle')};m=finishes();body=tops['Body'];shell,halo=coachwork(body,m);wheels(tops,m)
    aero.front_wing(body,m['red'],m['carbon'],m['steel'],m['amber']);aero.rear_wing(body,m['red'],m['carbon'],m['steel'],m['amber'],m['light']);aero.exhaust(body,m['titan'],m['dark']);aero.floor(body,m['matt'],m['carbon'],m['steel'],m['wood']);aero.suspension(body,m['carbon'],m['steel'],m['dark']);aero.furniture(body,m['red'],m['carbon'],m['steel'],m['glass'],m['amber'])
    markings(body,m,shell,halo);cockpit(tops);face_out(tops.values(),keep=('Shell','Halo'));return tops

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [];build();
    if 'quiet' not in args:pit.show(next((a for a in args if a not in ('export','quiet')),str(OUT/'preview')))
    kit.export('f1',pit.rig(size=[562.5,200,113.4],hidden_in_cockpit=pit.hidden()))
