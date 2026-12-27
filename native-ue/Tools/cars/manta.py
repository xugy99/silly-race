"""Manta 82: blue and purple ray-shaped racer with black horn wings, cyan light lines and tall butterfly fins.

Own geometry in the style of a Chinese children's racing show; see docs/credits/manta.md. Run: Tools/blender.sh Tools/cars/manta.py
"""
import math
from mathutils import Euler,Matrix,Vector
import kit
from hero_shapes import *
import hero_look as L,hero_pig as P,hero_racer as R

KEY='manta';FX,RX=1.03,-1.03;WY=.856;FR,RR=.28,.32;WIDTH=.24
HEAD=(-.145,0,1.275);WHEEL=(.355,0,.985);TILT=math.radians(26)

def materials():
    M=kit.material;m=L.common()
    m|={'blue':M('Blue','paint',(.012,.050,.46),.3,flake=.45),'purple':M('Purple','paint',(.145,.016,.40),.3,flake=.5),'ice':M('IceBlue','paint',(.05,.44,.80),.3,flake=.3),'pale':M('PaleBolt','paint',(.66,.86,.92),.3,flake=.05),'gold':M('Gold','paint',(.86,.42,.03),.3,flake=.35),
        'eye':M('HeadEyeLamp','lamp',(.10,.90,1.),.15,glow=2.6,role='head'),'cyan':M('CyanGlow','display',(.02,.80,.95),.2,glow=4.),'jet':M('JetGlow','display',(.30,.10,1.),.2,glow=7.),'violet':M('VioletGlow','display',(.50,.05,1.),.2,glow=5.),
        'band':M('CyanBand','rubber',(.02,.46,.58),.6),'tail_lit':M('DashRed','display',(1.,.02,.01),.2,glow=2.),'lcd':M('Readout','display',(.004,.030,.045),.2,glow=1.),'screen':M('Screen','display',(.10,.90,.95),.2,glow=1.6)}
    return m
TOPS=lambda s:(lambda u,v:((u,s*v,3),(0,0,-1)))

def monocoque(b,m):
    """Low pointed ray head that swells into the cowl, then narrows to a sting tail."""
    H=[(1.850,(0,.330),(.020,.330),(.055,.318),(.070,.290),(.064,.265),(.050,.248),(.03,.240),(0,.238)),
       (1.700,(0,.392),(.050,.388),(.135,.360),(.180,.315),(.172,.272),(.140,.235),(.10,.215),(0,.212)),
       (1.450,(0,.480),(.075,.474),(.215,.430),(.300,.360),(.290,.292),(.245,.225),(.18,.190),(0,.186)),
       (1.150,(0,.575),(.095,.570),(.270,.520),(.352,.425),(.345,.325),(.305,.235),(.23,.175),(0,.172)),
       (.800,(0,.685),(.130,.684),(.325,.640),(.405,.510),(.400,.370),(.370,.245),(.30,.165),(0,.162)),
       (.460,(0,.765),(.170,.772),(.372,.738),(.450,.590),(.462,.400),(.440,.250),(.38,.150),(0,.146)),
       (.000,(0,.780),(.190,.784),(.404,.752),(.490,.600),(.506,.410),(.486,.250),(.40,.150),(0,.146)),
       (-.460,(0,.880),(.180,.872),(.384,.800),(.476,.630),(.494,.420),(.474,.260),(.40,.155),(0,.150)),
       (-1.000,(0,.860),(.140,.835),(.310,.740),(.392,.590),(.408,.430),(.388,.285),(.32,.200),(0,.196)),
       (-1.520,(0,.640),(.090,.625),(.190,.575),(.245,.500),(.250,.430),(.238,.370),(.20,.330),(0,.326))]
    o=skin('Monocoque',[ring([(h[0],y,z) for y,z in h[1:]]) for h in H],[m['blue'],m['gloss'],m['purple']],b,levels=4,crease_cols={2:.86,12:.86,3:.5,11:.5,5:.7,9:.7},crease_rows={0:.75,9:.85},paint=lambda i,j:(1 if 5<=j<=8 else 2 if j in(0,1,12,13) and i<5 else 0) if 0<i<8 else 0);whole=Surface(o)
    carve(o,[R.tub(.345,-.44,.40,.30,1.3,m['leather'])],m['black'],.013);return whole,o
def head(b,m,o,on):
    """Shield on the nose, slanted lamps, gill slots and lightning."""
    cut=[]
    for s in (1,-1):
        cut.append(recess('LampCut',[(1.515,.120),(1.40,.255),(1.15,.330),(1.105,.290),(1.30,.180)],TOPS(s),on,.018,m['gloss'],cell=.012))
        for k in range(3):cut.append(recess('GillCut',smooth_outline([(.99-.13*k,.30),(1.02-.13*k,.46),(.955-.13*k,.47),(.925-.13*k,.31)],1),SIDE(s),on,.035,m['void'],cell=.012))
    carve(o,cut,m['black'],.005)
    for s in (1,-1):
        v=TOPS(s);decal('Lamp',[(1.488,.134),(1.392,.245),(1.165,.314),(1.135,.288),(1.305,.194)],v,on,m['eye'],b,-.006,.012);decal('LampLid',[(1.42,.150),(1.33,.200),(1.20,.275),(1.17,.262),(1.31,.180)],v,on,m['gloss'],b,-.0032,.01)
        decal('Bolt',[(1.72,.030),(1.38,.075),(1.42,.045),(1.02,.130),(1.09,.085),(.60,.235),(.92,.060),(.86,.095),(1.24,.024),(1.18,.050),(1.60,.012)],v,on,m['pale'],b,.0012,.012)
        decal('BoltSide',[(.62,.62),(.30,.52),(.38,.57),(.02,.50),(.12,.58),(-.36,.60),(.10,.64),(.04,.60),(.38,.655),(.32,.61)],SIDE(s),on,m['ice'],b,.0012,.014)
        line=[on.ray(*v(x,y)) for x,y in ((1.80,.045),(1.55,.180),(1.10,.335),(.70,.365),(.46,.376))];tube('ShieldLight',[p+n*.002 for p,n in line],.0048,m['cyan'],b,8);seam('NoseSeam',[(1.60,.0),(1.58,.10),(1.55,.19)],v,on,m['gap'],b,.005)
    seam('CowlSeam',[(.60,-.28),(.585,0),(.60,.28)],TOP,on,m['gap'],b,.005)
def beak(b,m):
    """Black cap on the nose with a lit chevron."""
    o=skin('Beak',[ring([(x,y*k,.288+(z-.288)*k) for y,z in ((0,.336),(.024,.336),(.060,.323),(.077,.290),(.070,.260),(.054,.242),(.03,.234),(0,.232))]) for x,k in ((1.800,1.30),(1.850,1.08),(1.888,.62),(1.900,.25))],[m['gloss']],b,levels=3,crease_cols={2:.8,12:.8});on=Surface(o)
    for s in (1,-1):tube('BeakLight',[(1.893,0,.292),(1.862,s*.050,.297),(1.815,s*.088,.306)],.0045,m['cyan'],b,8)
def horns(b,m):
    """Black horn wings that sweep forward around the nose, like the head lobes of a ray."""
    rows=[]
    for x,y,z,w,h in ((1.02,.40,.350,.055,.080),(1.30,.44,.300,.085,.085),(1.55,.47,.225,.095,.062),(1.72,.43,.165,.085,.040),(1.81,.33,.140,.058,.026),(1.835,.22,.140,.018,.012)):
        rows.append([(x+.45*w*c,y+w*c,z+h*s) for c,s in ((math.cos(t),math.sin(t)) for t in (TAU*i/12 for i in range(12)))])
    skin('Horn',rows,[m['gloss']],b,levels=3,crease_cols={0:.8,6:.8});tube('HornLight',[(x+.45*w+.004,y+w+.003,z) for x,y,z,w,h in ((1.10,.41,.334,.063,0),(1.30,.44,.300,.085,0),(1.55,.47,.225,.095,0),(1.72,.43,.165,.085,0))],.005,m['cyan'],b,8)

def front_fender(b,m):
    rows=[]
    for x,yc,w,top,low in ((1.735,.815,.120,.290,.150),(1.620,.810,.175,.390,.122),(1.420,.805,.210,.520,.112),(1.200,.812,.232,.660,.108),(1.000,.815,.236,.700,.110),(.740,.812,.226,.650,.115),(.500,.800,.190,.530,.130),(.320,.785,.110,.420,.170)):
        h=top-low;rows.append([(x,yc+w*u,low+h*v) for u,v in ((-.82,.94),(.0,.97),(.62,1.0),(1.0,.74),(1.02,.36),(.94,.06),(.6,0),(-.55,0),(-.92,.08),(-1.0,.42),(-.97,.70))])
    o=skin('FrontFender',rows,[m['blue'],m['purple']],b,levels=4,crease_cols={2:.92,5:.6,8:.4,0:.6},crease_rows={0:.6,7:.4},paint=lambda i,j:1 if j in (0,1,9,10) else 0);on=Surface(o)
    mouth=recess('Mouth',smooth_outline([(.715,.172),(.725,.255),(.81,.300),(.915,.310),(.930,.205),(.84,.160)],2),FRONT,on,.10,m['void'],.06,cell=.015,straight=True);carve(o,[mouth],m['black'],.008);R.well(o,(FX,0,FR),.340,.68,1.3,m,.010)
    R.fangs(b,[(1.640-.012*i,.750+.049*i,.288+.007*i) for i in range(4)],m['chrome'],.112,.0205,(.48,.0,-1));tube('MouthLight',[(1.665,.735,.172),(1.665,.82,.165),(1.63,.91,.185)],.006,m['cyan'],b,8)
    ridge=[on.ray(*TOP(x,y)) for x,y in ((1.62,.880),(1.42,.925),(1.20,.948),(1.00,.955),(.74,.942),(.52,.910))];tube('RidgeLight',[p+n*.001 for p,n in ridge],[.002,.005,.0055,.0055,.005,.002],m['cyan'],b,8)
    decal('Bolt',[(1.58,.76),(1.30,.70),(1.36,.75),(1.02,.68),(1.10,.75),(.52,.70),(1.00,.80),(.94,.755),(1.30,.835),(1.26,.785)],TOP,on,m['pale'],b,.0012,.014)
    decal('Swirl',R.tongue((.46,.20),(.62,.56),.10,.25),SIDE(),on,m['ice'],b,.0012,.012);decal('Swirl',R.tongue((.44,.36),(.47,.53),.06,.2),SIDE(),on,m['ice'],b,.0012,.012);decal('Swirl',R.tongue((1.62,.19),(1.42,.45),.085,.2),SIDE(),on,m['ice'],b,.0012,.012);decal('Swirl',R.tongue((1.56,.17),(1.40,.29),.055,-.2),SIDE(),on,m['pale'],b,.0024,.012)
    seam('FenderSeam',[(1.47,1.00),(1.45,.80),(1.47,.62)],TOP,on,m['gap'],b,.005)
    for k in range(4):decal('Louvre',stripe([(.68-.045*k,.66),(.655-.045*k,.78)],.020),TOP,on,m['void'],b,.0016,.012)
def side_wing(b,m):
    """Pod with a flat wing on its outer edge: the body of the ray between the wheels."""
    rows=[]
    for x,y1,top,low in ((.480,.800,.490,.150),(.280,.880,.530,.130),(-.050,.905,.545,.125),(-.360,.860,.580,.130),(-.560,.790,.600,.140)):
        w=(y1-.45)/2;c=(y1+.45)/2;h=top-low;rows.append([(x,c+w*u,low+h*v) for u,v in ((-1,1.0),(0,1.0),(.62,.93),(1.0,.60),(.86,.42),(.90,.10),(.7,0),(-1,0))])
    o=skin('SidePod',rows,[m['purple'],m['blue']],b,levels=4,crease_cols={2:.5,3:.92,4:.5,5:.5},crease_rows={0:.6},paint=lambda i,j:1 if j in(3,4,5) else 0);on=Surface(o)
    carve(o,[recess('PodIntake',smooth_outline([(.53,.24),(.53,.43),(.70,.44),(.79,.36),(.78,.24)],2),FRONT,on,.10,m['void'],.05,cell=.015,straight=True)],m['black'],.007)
    edge=[(.46,.800),(.28,.882),(-.05,.908),(-.36,.862),(-.54,.796)];pts=[on.near(Vector((x,y+.02,.13+.6*.40)))[0] for x,y in edge];tube('WingLight',pts,.0065,m['cyan'],b,8);seam('PodSeam',[(.235,.15),(.225,.32),(.215,.55)],SIDE(),on,m['gap'],b)
    decal('PodBolt',[(.30,.62),(.06,.70),(.14,.66),(-.20,.77),(-.12,.71),(-.50,.72),(-.16,.64),(-.22,.68),(.04,.585),(-.02,.625)],TOP,on,m['ice'],b,.0012,.014)
def rear_fender(b,m):
    rows=[]
    for x,yc,w,top,low in ((-.420,.795,.110,.480,.170),(-.560,.812,.190,.640,.140),(-.780,.820,.232,.780,.125),(-1.030,.822,.238,.830,.120),(-1.280,.815,.232,.800,.130),(-1.500,.800,.200,.690,.180),(-1.680,.780,.130,.560,.300)):
        h=top-low;rows.append([(x,yc+w*u,low+h*v) for u,v in ((-.82,.94),(.0,.97),(.62,1.0),(1.0,.74),(1.02,.36),(.94,.06),(.6,0),(-.55,0),(-.92,.08),(-1.0,.42),(-.97,.70))])
    o=skin('RearFender',rows,[m['blue'],m['purple']],b,levels=4,crease_cols={2:.92,5:.6,8:.4,0:.6},crease_rows={6:.8},paint=lambda i,j:1 if j in (0,1,9,10) else 0);on=Surface(o);back=lambda u,v:((-4,u,v),(1,0,0))
    carve(o,[recess('LampCut',[(.69,.49),(.70,.535),(.90,.52),(.885,.42),(.83,.39),(.845,.47)],back,on,.022,m['void'],cell=.012)],m['black'],.006);R.well(o,(RX,0,RR),.385,.66,1.3,m,.010)
    for k in range(3):decal('TailVent',[(.690,.345-.050*k),(.690,.365-.050*k),(.862-.012*k,.353-.050*k),(.858-.012*k,.333-.050*k)],back,on,m['void'],b,.0016,.012)
    decal('RearLamp',[(.70,.500),(.708,.524),(.888,.510),(.876,.428),(.845,.408),(.858,.480)],back,on,m['tail'],b,-.008,.01)
    ridge=[on.ray(*TOP(x,y)) for x,y in ((-.56,.925),(-.78,.960),(-1.03,.966),(-1.28,.955),(-1.50,.920))];tube('RidgeLight',[p+n*.001 for p,n in ridge],[.002,.0055,.0055,.0055,.002],m['cyan'],b,8)
    for r,t,w,k in (((-.46,.22),(-.645,.55),.090,-.2),((-.48,.40),(-.80,.74),.075,-.25),((-.44,.46),(-.62,.64),.045,-.2)):decal('Swirl',R.tongue(r,t,w,k),SIDE(),on,m['ice'],b,.0012,.012)
    decal('Bolt',[(-.52,.80),(-.82,.72),(-.76,.78),(-1.10,.70),(-1.03,.77),(-1.50,.72),(-1.10,.84),(-1.15,.79),(-.78,.87),(-.84,.82)],TOP,on,m['pale'],b,.0012,.014);seam('FenderSeam',[(-1.45,1.00),(-1.43,.80),(-1.45,.60)],TOP,on,m['gap'],b,.005)
def fins(b,m):
    """Tall ear-shaped fins: purple outside, glowing cyan web inside, black leading edge."""
    o=Vector((-1.02,.70,.775));up=Vector((-.30,.36,.88)).normalized();along=Vector((-1,0,0));n=along.cross(up).normalized()
    R.blade(b,'Fin',smooth_outline([(-.42,-.03),(-.12,.17),(.12,.46),(.42,.70,1),(.40,.50),(.55,.36,1),(.44,.20),(.50,-.03)],1),.028,m['gloss'],o,along,up,.010)
    for s,mat in ((1,m['purple']),(-1,m['ice'])):R.blade(b,'FinSkin',smooth_outline([(-.27,.015),(-.06,.17),(.15,.42),(.345,.575,1),(.325,.47),(.455,.345,1),(.36,.19),(.40,.015)],1),.004,mat,o+n*s*.0155,along,up,.0015)
    for k in range(4):tube('FinRib',[o-n*.019+along*(-.14+.12*k)+up*.03,o-n*.019+along*(.02+.095*k)+up*(.22+.03*k),o-n*.019+along*(.20+.055*k)+up*(.42+.03*k-.02*k*k)],[.006,.005,.002],m['cyan'],b,8)
    tube('FinLight',[o+along*u+up*v for u,v in ((-.38,-.01),(-.13,.168),(.11,.458),(.40,.683))],.0058,m['cyan'],b,8)
def tail(b,m):
    """Spine, one large jet, sting light, diffuser."""
    o=skin('Headrest',[ring([(x,y*w,z0+(z1-z0)*v) for y,v in ((0,1),(.45,.985),(.82,.80),(1,.45),(1.02,.15),(.98,0),(.6,0),(0,0))]) for x,w,z0,z1 in ((-.40,.215,.72,1.00),(-.48,.240,.72,1.13),(-.74,.225,.72,1.15),(-.98,.190,.72,1.11),(-1.06,.165,.72,1.06))],[m['blue']],b,levels=3,crease_cols={2:.6,12:.6},crease_rows={0:.7,4:.7});on=Surface(o)
    R.turbine(b,(-1.16,0,.905),.155,.62,m,m['purple'],m['pale'],m['jet'],1,15);skin('HeadPad',[[Vector((x,.17*k*math.cos(t),.955+.12*k*math.sin(t))) for t in (TAU*i/16 for i in range(16))] for x,k in ((-.40,1.),(-.375,1.),(-.365,.8))],[m['leather']],b,levels=2)
    R.blade(b,'Spine',[(.46,.02),(.66,.20),(1.02,.26),(1.30,.21),(1.12,.15),(1.04,.02)],.018,m['gloss'],(0,0,1.07),(-1,0,-.04),(0,0,1),.007);tube('SpineLight',[(-.52,0,1.12),(-.665,0,1.245),(-1.02,0,1.292),(-1.29,0,1.232)],.005,m['cyan'],b,8)
    deck=Surface(bpy.data.objects['Monocoque'])
    for s in (1,-1):
        decal('SpineStripe',[(-.52,s*.05),(-.78,s*.04),(-1.02,s*.05),(-.90,s*.09),(-.70,s*.12),(-.54,s*.12)],TOP,on,m['pale'],b,.0012,.012)
        for k in range(4):decal('DeckVent',stripe([(-.66-.075*k,s*.235),(-.70-.075*k,s*.325)],.030),TOP,deck,m['void'],b,.0016,.012)
        lathe('Exhaust',[(.044,.03),(.046,-.10),(.052,-.115),(.048,-.122),(.037,-.115),(.035,.0),(0,.0)],[m['steel']],b,(-1.53,s*.105,.490),(1,0,0),48)
    tube('Sting',[(-1.40,0,.62),(-1.56,0,.60),(-1.70,0,.555)],[.045,.030,.006],m['gloss'],b,20);box('RainLight',(.02,.16,.030),(-1.545,0,.395),m['tail'],b,None,.008)
    skin('Diffuser',[[(x,-w,z),(x,-w*.5,z+.012),(x,0,z+.014),(x,w*.5,z+.012),(x,w,z),(x,w,z-.014),(x,0,z-.002),(x,-w,z-.014)] for x,w,z in ((-1.15,.56,.095),(-1.42,.58,.14),(-1.70,.60,.255))],[m['under']],b,levels=2)
    for i in range(-3,4):R.blade(b,'Strake',[(.05,.0),(.52,.055),(.55,.18),(.30,.060),(.05,.02)],.010,m['under'],(-1.15,i*.155,.075),(-1,0,0),(0,0,1),.003)
def ground(b,m):
    half=[(1.62,.0),(1.70,.36),(1.72,.62),(1.66,.96),(1.50,1.050),(1.38,1.050),(1.34,.66),(.68,.64),(.60,.98),(.34,.995),(-.50,.975),(-.62,.64),(-1.30,.58),(-1.34,0)]
    R.floor(b,[*half,*[(x,-y) for x,y in reversed(half[1:-1])]],.092,m['under'],.016);lip=[(1.62,.0),(1.705,.36),(1.725,.62),(1.665,.965),(1.50,1.056),(1.38,1.056)]
    tube('SplitterEdge',[(x,-y,.092) for x,y in reversed(lip[1:])]+[(x,y,.092) for x,y in lip],.0062,m['cyan'],b,8,smooth=False)
    for s in (1,-1):
        R.blade(b,'Canard',[(0,0),(.27,0),(.33,.17),(.17,.06),(0,.03)],.010,m['gloss'],(1.38,s*1.046,.095),(1,0,0),(0,0,1),.004);R.blade(b,'SkirtFin',[(.05,0),(.44,0),(.36,.10),(.10,.07)],.010,m['gloss'],(-.50,s*.975,.09),(1,0,0),(0,0,1),.004)
        for y in (.58,.76,.93):tube('SplitterStay',[(1.62,s*y*.98,.10),(1.56,s*y*.97,.17)],.005,m['steel'],b,8)
def numbers(b,m):
    """The number sits on the flat inner face of the door, one per side so it reads the right way round."""
    for s in (1,-1):
        on=bpy.data.objects['RearFender' if s>0 else 'RearFender_r'];decal('Number',number('82',(-1.545,.42),.150,flip=-s),SIDE(s),on,m['pale'],b,.0012,.008)

def build():
    kit.reset();b=empty('Body');m=materials();R.pilot_trim((.02,.80,.95));p=P.palette(KEY,(.014,.050,.40),(.030,.010,.085),(.03,.50,.66),(.02,.17,.20),(.85,.95,1.),(.014,.060,.48),(.130,.016,.36))
    whole,o=monocoque(b,m);head(b,m,o,whole);beak(b,m);both(lambda:horns(b,m));both(lambda:front_fender(b,m));both(lambda:side_wing(b,m));both(lambda:rear_fender(b,m));both(lambda:fins(b,m));numbers(b,m);tail(b,m);ground(b,m);R.screen(b,m,(.06,.16,.22))
    both(lambda:R.mirror_pod(b,(.38,.39,.770),(.53,.565,.965),m,m['blue']));R.wishbones(b,FX,.36,.74,FR+.03,m['dark_steel'],m['ice']);R.wishbones(b,RX,.36,.72,RR+.02,m['dark_steel'])
    for s in (1,-1):L.caliper(b,(FX,s*WY,FR),FR,m['ice'],s);L.caliper(b,(RX,s*WY,RR),RR,m['ice'],s,2.5)
    R.pilot(b,p,HEAD,WHEEL,TILT);R.cockpit(m,p,WHEEL,TILT)
    for n,x,y,r,s in (('WheelFL',FX,WY,FR,1),('WheelFR',FX,-WY,FR,-1),('WheelRL',RX,WY,RR,1),('WheelRR',RX,-WY,RR,-1)):L.wheel(n,(x,y,r),r,WIDTH,m,s,m['steel'],m['gloss'],m['band'],6,cover=6,twist=-.35*s)
RIG=dict(wheel_display=True,readouts=R.READOUTS,eye=[-17,0,131.5],eye_pitch=-14,eye_fov=86,steering_wheel_ratio=1.8,steering_wheel_tilt=-26,hidden_in_cockpit=R.HIDDEN,size=[358.2,212.,177.])
if __name__=='__main__':L.run(KEY,build,RIG,R.HIDDEN)
