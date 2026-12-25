"""Comet 36: red tiger-boar racer with a beast face, fang intakes, turbine pods and butterfly fins.

Own geometry in the style of a Chinese children's racing show; see docs/credits/comet.md. Run: Tools/blender.sh Tools/cars/comet.py
"""
import math
from mathutils import Euler,Matrix,Vector
import kit
from hero_shapes import *
import hero_look as L,hero_pig as P,hero_racer as R

KEY='comet';FX,RX=.93,-.93;WY=.812;FR,RR=.267,.31;WIDTH=.23
HEAD=(-.145,0,1.275);WHEEL=(.355,0,.985);TILT=math.radians(26);EYE=(-.17,0,1.315)

def materials():
    M=kit.material;m=L.common()
    m|={'red':M('Red','paint',(.50,.008,.006),.3,flake=.35),'deep':M('DeepRed','paint',(.17,.004,.006),.3,flake=.3),'gold':M('Gold','paint',(.85,.36,.02),.3,flake=.35),'cream':M('Cream','paint',(.88,.70,.34),.3,flake=.05),
        'flame':M('FlameOrange','paint',(.80,.11,.008),.3,flake=.25),'eye':M('HeadEyeLamp','lamp',(1.,.40,.02),.15,glow=2.6,role='head'),'bezel':M('EyeBezel','paint',(.006,.006,.007),.3,flake=0.),
        'cyan':M('CyanGlow','display',(.03,.75,1.),.2,glow=4.),'jet':M('JetGlow','display',(.05,.42,1.),.2,glow=7.),'yellow':M('YellowBand','rubber',(.80,.42,.015),.6),'tail_lit':M('DashRed','display',(1.,.02,.01),.2,glow=2.),'lcd':M('Readout','display',(.004,.030,.045),.2,glow=1.),'screen':M('Screen','display',(.10,.75,1.),.2,glow=1.6)}
    return m

def monocoque(b,m):
    """Centre body: snout, brows, cowl, tub and engine cover in one skin."""
    H=[(1.655,(0,.445),(.050,.444),(.100,.425),(.128,.375),(.122,.33),(.100,.292),(.066,.278),(0,.276)),
       (1.560,(0,.478),(.070,.474),(.142,.446),(.178,.380),(.172,.315),(.152,.262),(.12,.240),(0,.236)),
       (1.340,(0,.520),(.075,.520),(.178,.500),(.226,.405),(.232,.320),(.220,.250),(.18,.212),(0,.208)),
       (1.090,(0,.575),(.090,.590),(.255,.605),(.312,.470),(.310,.340),(.296,.250),(.25,.190),(0,.186)),
       (.800,(0,.665),(.120,.678),(.298,.672),(.372,.530),(.376,.370),(.362,.250),(.31,.170),(0,.166)),
       (.460,(0,.765),(.160,.772),(.350,.742),(.438,.592),(.452,.400),(.436,.250),(.38,.150),(0,.146)),
       (.000,(0,.790),(.180,.790),(.392,.758),(.482,.604),(.500,.410),(.482,.250),(.40,.150),(0,.146)),
       (-.460,(0,.900),(.170,.890),(.372,.810),(.468,.636),(.488,.420),(.470,.260),(.40,.155),(0,.150)),
       (-.950,(0,.900),(.140,.870),(.305,.765),(.392,.606),(.410,.430),(.392,.285),(.33,.200),(0,.196)),
       (-1.400,(0,.720),(.110,.700),(.230,.630),(.292,.530),(.302,.430),(.290,.345),(.25,.300),(0,.296))]
    o=skin('Monocoque',[ring([(h[0],y,z) for y,z in h[1:]]) for h in H],[m['red'],m['gloss']],b,levels=4,crease_cols={2:.86,12:.86,3:.4,11:.4,5:.7,9:.7},crease_rows={0:.75,9:.85},paint=lambda i,j:1 if 5<=j<=8 and 0<i<8 else 0);whole=Surface(o)
    carve(o,[R.tub(.345,-.44,.40,.30,1.3,m['leather'])],m['black'],.013);return o,whole
def face(b,m,o,on):
    """Tiger-boar mask: nose pad, narrow eyes, cheek scoops, chin and pale war stripes."""
    TOPL=lambda s:(lambda u,v:((u,s*v,3),(0,0,-1)))
    cut=[]
    for s in (1,-1):
        cut.append(recess('EyeCut',[(1.400,.108),(1.325,.210),(1.09,.292),(1.000,.262),(1.165,.158)],TOPL(s),on,.018,m['bezel'],cell=.012))
        cut.append(recess('CheekCut',smooth_outline([(1.30,.39),(1.02,.45),(.98,.33),(1.24,.30)],2),SIDE(s),on,.05,m['void'],cell=.015))
    carve(o,cut,m['black'],.005);deep=lambda s:(lambda u,v:((u,s*v,3),(0,0,-1)))
    for s in (1,-1):
        decal('EyeLamp',[(1.375,.122),(1.312,.200),(1.10,.276),(1.032,.256),(1.175,.170)],deep(s),on,m['eye'],b,-.006,.012);decal('EyePupil',[(1.262,.152),(1.225,.222),(1.180,.238),(1.215,.166)],deep(s),on,m['bezel'],b,-.0035,.01)
        decal('Stripe',[(1.55,.050),(1.36,.060),(1.20,.105),(1.25,.050),(1.02,.090),(.62,.205),(.98,.045),(1.12,.030),(1.35,.030)],deep(s),on,m['cream'],b,.0012,.012)
        decal('Brow',[(.965,.300),(.90,.320),(.70,.345),(.86,.262),(.985,.245)],deep(s),on,m['gold'],b,.0012,.015)
        seam('HoodSeam',[(1.50,.120),(1.20,.140),(.98,.215),(.60,.260),(.46,.300)],deep(s),on,m['gap'],b,.005)
        R.grille(b,(1.12,s*.262,.378),(.24,.13),m['steel'],Euler((0,0,s*math.radians(78))),.020,.002)
        whisk=[on.ray(*SIDE(s)(u,v)) for u,v in ((1.52,.40),(1.36,.41),(1.20,.445),(1.0,.505))];tube('CheekLine',[p+n*.002 for p,n in whisk],[.002,.005,.005,.002],m['cream'],b,8)
    seam('NoseSeam',[(.60,-.26),(.585,0),(.60,.26)],TOP,on,m['gap'],b,.005)
    pad=skin('NosePad',[ring([(x,y*k,.372+(z-.372)*k) for y,z in ((0,.462),(.062,.460),(.118,.436),(.122,.385),(.085,.335),(.040,.318),(.02,.314),(0,.314))]) for x,k in ((1.585,.78),(1.640,.80),(1.672,.70),(1.682,.48))],[m['gloss']],b,levels=3,crease_cols={2:.8,12:.8,4:.6,10:.6},crease_rows={2:.7})
    for s in (1,-1):egg('Nostril',(1.676,s*.034,.386),(.008,.015,.010),m['void'],b,rows=16,cols=20)
    skin('Chin',[ring([(x,y,z) for y,z in ((0,.262),(.05,.262),(w,.250),(w*1.05,.215),(w*.95,.175),(w*.6,.165),(.03,.163),(0,.163))]) for x,w in ((1.25,.20),(1.50,.15),(1.62,.105),(1.665,.07))],[m['gloss']],b,levels=3)
    R.fangs(b,[(1.625,s*y,.283) for s in (1,-1) for y in (.088,)],m['chrome'],.075,.014,(.25,0,-1))

def front_fender(m,b):
    """Pontoon over the front wheel, with a fanged mouth. Built on the left and mirrored."""
    rows=[]
    for x,yc,w,top,low in ((1.600,.700,.150,.300,.175),(1.520,.720,.205,.375,.135),(1.360,.745,.232,.490,.115),(1.120,.765,.240,.625,.110),(.900,.772,.240,.662,.110),(.660,.775,.236,.640,.115),(.440,.770,.205,.555,.130),(.300,.755,.130,.450,.170)):
        h=top-low;rows.append([(x,yc+w*u,low+h*v) for u,v in ((-.62,.97),(.05,1.0),(.70,.955),(1.0,.72),(1.02,.36),(.94,.06),(.6,0),(-.55,0),(-.92,.08),(-1.0,.42),(-.95,.78))])
    o=skin('FrontFender',rows,[m['red']],b,levels=4,crease_cols={2:.88,5:.6,8:.4,0:.6},crease_rows={0:.7,7:.4});on=Surface(o)
    mouth=recess('Mouth',smooth_outline([(.565,.180),(.575,.310),(.760,.345),(.905,.300),(.900,.195),(.74,.170)],2),FRONT,on,.13,m['void'],.05,cell=.015,straight=True);made=[o]
    made+=carve(o,[mouth],m['black'],.008);made+=R.well(o,(FX,0,FR),.325,.60,1.2,m,.010)
    before=set(bpy.data.objects);R.fangs(b,[(1.500-.028*i,.628+.071*i,.348-.004*(i-1)**2) for i in range(4)],m['chrome'],.150,.0275,(.50,.05,-1));tube('MouthLight',[(1.50,.60,.178),(1.49,.74,.168),(1.44,.87,.185)],.006,m['cyan'],b,8)
    made+=[q for q in bpy.data.objects if q not in before]
    R.flames(b,on,SIDE(),m['gold'],m['flame'],[((1.53,.255),(1.26,.50),.085,.20),((1.50,.22),(1.275,.36),.07,-.25),((1.46,.185),(1.285,.215),.05,.2),((.42,.24),(.585,.54),.10,.22),((.44,.21),(.60,.36),.075,-.2),((.36,.30),(.47,.50),.07,.2)])
    R.flames(b,on,TOP,m['gold'],m['flame'],[((1.50,.665),(.86,.60),.085,.10),((1.46,.72),(.62,.735),.105,-.05),((1.40,.775),(.92,.845),.075,-.08),((1.30,.70),(.98,.66),.05,.2)],.015)
    made.append(seam('FenderSeam',[(1.38,.94),(1.36,.75),(1.38,.56)],TOP,on,m['gap'],b,.005))
    for k in range(4):made.append(decal('Louvre',stripe([(.60-.045*k,.60),(.575-.045*k,.72)],.020),TOP,on,m['void'],b,.0016,.012))
    return made
def rear_fender(m,b):
    rows=[]
    for x,yc,w,top,low in ((-.340,.745,.110,.470,.170),(-.470,.768,.190,.610,.140),(-.680,.780,.232,.735,.125),(-.930,.782,.240,.775,.120),(-1.180,.778,.236,.750,.130),(-1.400,.765,.215,.670,.170),(-1.560,.745,.160,.585,.260)):
        h=top-low;rows.append([(x,yc+w*u,low+h*v) for u,v in ((-.62,.97),(.05,1.0),(.70,.955),(1.0,.72),(1.02,.36),(.94,.06),(.6,0),(-.55,0),(-.92,.08),(-1.0,.42),(-.95,.78))])
    o=skin('RearFender',rows,[m['red']],b,levels=4,crease_cols={2:.88,5:.6,8:.4,0:.6},crease_rows={6:.8});on=Surface(o);made=[o];view=lambda u,v:((-4,u,v),(1,0,0))
    lamp=recess('LampCut',[(.625,.50),(.64,.575),(.90,.55),(.895,.47),(.80,.455)],view,on,.025,m['void'],cell=.012);made+=carve(o,[lamp],m['black'],.006);made+=R.well(o,(RX,0,RR),.370,.58,1.2,m,.010)
    for k in range(3):made.append(decal('TailVent',[(.640,.395-.052*k),(.640,.417-.052*k),(.872-.010*k,.400-.052*k),(.868-.010*k,.378-.052*k)],view,on,m['void'],b,.0016,.012))
    made.append(decal('RearLamp',[(.64,.51),(.652,.562),(.885,.54),(.882,.482),(.80,.468)],view,on,m['tail'],b,-.010,.012))
    R.flames(b,on,SIDE(),m['gold'],m['flame'],[((-.40,.22),(-.565,.50),.085,-.2),((-.42,.38),(-.66,.62),.080,-.22)])
    R.flames(b,on,TOP,m['gold'],m['flame'],[((-.46,.70),(-1.10,.655),.080,-.10),((-.50,.76),(-1.36,.785),.10,.05),((-.62,.81),(-1.10,.855),.065,.06)],.015)
    made.append(seam('FenderSeam',[(-1.36,.94),(-1.34,.75),(-1.36,.56)],TOP,on,m['gap'],b,.005));return made
def side_pod(m,b):
    rows=[]
    for x,y0,y1,top,low in ((.420,.44,.800,.520,.150),(.250,.44,.850,.555,.130),(-.050,.45,.865,.560,.125),(-.320,.46,.830,.590,.130),(-.480,.47,.770,.600,.140)):
        w=(y1-y0)/2;c=(y0+y1)/2;h=top-low;rows.append([(x,c+w*u,low+h*v) for u,v in ((-1,1.0),(0,1.0),(.72,.95),(.98,.74),(1.0,.45),(.90,.10),(.7,0),(-1,0))])
    o=skin('SidePod',rows,[m['red']],b,levels=4,crease_cols={2:.65,4:.55,5:.4},crease_rows={0:.6});on=Surface(o);made=[o]
    intake=recess('PodIntake',smooth_outline([(.52,.24),(.52,.46),(.70,.47),(.775,.40),(.77,.24)],2),FRONT,on,.10,m['void'],.05,cell=.015,straight=True);made+=carve(o,[intake],m['black'],.007)
    disc=lambda r:[(-.045+r*math.cos(t),.345+r*math.sin(t)) for t in (TAU*i/56 for i in range(56))]
    made+=[decal('Roundel',disc(.142),SIDE(),on,m['gold'],b,.0012,.015),decal('Roundel',disc(.128),SIDE(),on,m['white'],b,.0020,.015)]
    made+=[decal('PodStripe',[(.36,.19),(.16,.185),(.12,.165),(.36,.165)],SIDE(),on,m['gold'],b,.0012,.012),decal('PodStripe',[(-.22,.185),(-.42,.19),(-.42,.165),(-.20,.165)],SIDE(),on,m['gold'],b,.0012,.012)]
    p=[on.ray(*SIDE()(u,v)) for u,v in ((.34,.478),(.10,.486),(-.15,.492),(-.42,.505))];made.append(tube('PodLight',[q+n*.001 for q,n in p],.005,m['cyan'],b,8));made.append(seam('PodSeam',[(.235,.15),(.225,.35),(.215,.55)],SIDE(),on,m['gap'],b));return made

def fins(m,b):
    """Butterfly tail: a tall splayed fin and a lower winglet per side, white and gold edges."""
    before=set(bpy.data.objects);o=Vector((-.98,.50,.985));up=Vector((-.40,.62,.68)).normalized();along=Vector((-1,0,0))
    big=[(-.30,-.02),(-.02,.16),(.20,.50),(.52,.66),(.40,.44),(.46,.34),(.32,.24),(.34,.0)]
    R.blade(b,'Fin',big,.026,m['gloss'],o,along,up,.010);n=along.cross(up).normalized()
    for s in (1,-1):
        R.blade(b,'FinPanel',[(-.18,.02),(.02,.15),(.22,.44),(.40,.55),(.31,.40),(.37,.32),(.24,.22),(.24,.02)],.004,m['red'],o+n*s*.0145,along,up,.0015);R.blade(b,'FinEdge',[(.10,.20),(.27,.46),(.44,.585),(.355,.43),(.40,.345),(.30,.285),(.335,.40),(.24,.36)],.003,m['cream'],o+n*s*.0175,along,up,.001)
    tube('FinLight',[o+along*u+up*v for u,v in ((-.29,-.01),(-.02,.165),(.195,.505),(.51,.665))],.0055,m['cyan'],b,8,smooth=False)
    low=Vector((-1.30,.70,.72));R.blade(b,'Winglet',[(-.10,0),(.06,.20),(.26,.27),(.20,.12),(.22,0)],.018,m['gloss'],low,along,Vector((-.1,.86,.42)).normalized(),.007)
    return [q for q in bpy.data.objects if q not in before]

def tail(b,m):
    """Engine deck, exhausts, diffuser and rain light."""
    skin('Headrest',[ring([(x,y*w,z0+(z1-z0)*v) for y,v in ((0,1),(.45,.985),(.82,.80),(1,.45),(1.02,.15),(.98,0),(.6,0),(0,0))]) for x,w,z0,z1 in ((-.40,.215,.72,1.00),(-.48,.235,.72,1.115),(-.70,.20,.72,1.10),(-1.05,.12,.72,.965),(-1.36,.045,.66,.76))],[m['red']],b,levels=3,crease_cols={2:.5,12:.5},crease_rows={0:.7});on=Surface(bpy.data.objects['Headrest'])
    R.blade(b,'Spine',[(.44,.0),(.62,.20),(1.02,.30),(1.10,.24),(1.02,.0)],.018,m['gloss'],(0,0,.93),(-1,0,-.16),(0,0,1),.007);R.blade(b,'SpineEdge',[(.70,.21),(1.02,.285),(1.07,.24),(1.03,.20),(1.0,.25)],.021,m['gold'],(0,0,.93),(-1,0,-.16),(0,0,1),.002)
    skin('HeadPad',[[Vector((x,.17*k*math.cos(t),.955+.12*k*math.sin(t))) for t in (TAU*i/16 for i in range(16))] for x,k in ((-.40,1.),(-.375,1.),(-.365,.8))],[m['leather']],b,levels=2)
    for s in (1,-1):
        for k in range(4):decal('DeckVent',stripe([(-.66-.075*k,s*.225),(-.70-.075*k,s*.315)],.030),TOP,Surface(bpy.data.objects['Monocoque']),m['void'],b,.0016,.012)
        lathe('Exhaust',[(.062,.03),(.064,-.10),(.070,-.115),(.066,-.122),(.054,-.115),(.052,.0),(0,.0)],[m['steel']],b,(-1.42,s*.135,.500),(1,0,0),48);lathe('ExhaustRing',[(.075,.012),(.082,.0),(.075,-.012)],[m['gold']],b,(-1.45,s*.135,.500),(1,0,0),48)
        decal('SpineStripe',[(-.55,s*.030),(-.80,s*.030),(-1.10,s*.022),(-1.0,s*.045),(-.75,s*.075),(-.56,s*.085)],TOP,on,m['cream'],b,.0012,.012)
    box('RainLight',(.02,.10,.045),(-1.425,0,.400),m['tail'],b,None,.008)
    skin('Diffuser',[[(x,-w,z),(x,-w*.5,z+.012),(x,0,z+.014),(x,w*.5,z+.012),(x,w,z),(x,w,z-.014),(x,0,z-.002),(x,-w,z-.014)] for x,w,z in ((-1.05,.52,.095),(-1.30,.54,.13),(-1.56,.55,.235))],[m['under']],b,levels=2)
    for i in range(-3,4):R.blade(b,'Strake',[(.05,.0),(.50,.05),(.52,.16),(.30,.055),(.05,.02)],.010,m['under'],(-1.05,i*.145,.075),(-1,0,0),(0,0,1),.003)
def ground(b,m):
    half=[(1.60,.10),(1.62,.42),(1.55,.94),(1.40,1.018),(1.27,1.018),(1.24,.62),(.62,.60),(.55,.95),(.30,.955),(-.42,.94),(-.55,.60),(-1.20,.55),(-1.24,0)]
    R.floor(b,[*half,*[(x,-y) for x,y in reversed(half[:-1])]],.092,m['under'],.016);lip=[(1.60,.10),(1.625,.42),(1.557,.94),(1.40,1.024),(1.27,1.024)]
    tube('SplitterEdge',[(x,-y,.092) for x,y in reversed(lip)]+[(x,y,.092) for x,y in lip],.0065,m['gold'],b,8,smooth=False)
    for s in (1,-1):
        R.blade(b,'Canard',[(0,0),(.26,0),(.30,.15),(.16,.055),(0,.03)],.010,m['gloss'],(1.27,s*1.014,.095),(1,0,0),(0,0,1),.004)
        for y in (.32,.52,.74,.92):tube('SplitterStay',[(1.50,s*y*.98,.10),(1.44,s*y*.96,.19)],.005,m['steel'],b,8)
        R.blade(b,'SkirtFin',[(.05,0),(.40,0),(.33,.085),(.10,.06)],.010,m['gloss'],(-.42,s*.94,.09),(1,0,0),(0,0,1),.004)
def scoop(m,b):
    """Raised air scoop beside the cowl; from the front the pair reads as the tiger's ears."""
    rows=[]
    for x,k in ((.905,1.),(.86,1.03),(.62,.96),(.36,.62),(.16,.16)):
        z=.665+.10*min(1,(.905-x)/.45);rows.append([(x+dx*k,.300+u*k,z+v*k) for dx,u,v in ((0,-.085,-.03),(.0,-.095,.045),(-.030,-.060,.115),(-.055,.030,.155),(-.050,.075,.130),(-.02,.100,.045),(0,.095,-.04),(0,.01,-.05))])
    o=skin('Scoop',rows,[m['red']],b,levels=4,crease_cols={3:.6,1:.5,5:.5},crease_rows={0:.75});on=Surface(o)
    carve(o,[recess('ScoopCut',[(.232,.665),(.225,.715),(.255,.765),(.325,.795),(.358,.775),(.378,.70),(.370,.655),(.31,.645)],FRONT,on,.09,m['void'],.04,cell=.012,straight=True)],m['black'],.006)
    R.grille(b,(.845,.302,.715),(.16,.145),m['steel'],None,.020,.0022);decal('ScoopStripe',[(.80,.27),(.40,.285),(.22,.305),(.45,.335),(.78,.34)],TOP,on,m['gold'],b,.0012,.015)
def build():
    kit.reset();b=empty('Body');m=materials();R.pilot_trim();p=P.palette(KEY,(.48,.008,.006),(.012,.012,.014),(.82,.36,.02),(.10,.045,.012),(.9,.95,1.),(.50,.008,.006),(.012,.012,.014))
    o,whole=monocoque(b,m);face(b,m,o,whole);both(lambda:front_fender(m,b));both(lambda:rear_fender(m,b));both(lambda:side_pod(m,b))
    for s in (1,-1):decal('Number',number('36',(-.045,.345),.145,flip=-s),SIDE(s),bpy.data.objects['SidePod' if s>0 else 'SidePod_r'],m['gloss'],b,.0028,.008)
    both(lambda:scoop(m,b));both(lambda:fins(m,b));tail(b,m);ground(b,m);R.screen(b,m)
    for s in (1,-1):
        R.turbine(b,(-.80,s*.455,.955),.135,.72,m,m['red'],m['gold'],m['jet'],s);L.caliper(b,(FX,s*WY,FR),FR,m['gold'],s);L.caliper(b,(RX,s*WY,RR),RR,m['gold'],s,2.5)
        R.blade(b,'PodPylon',[(-.20,0),(.20,0),(.16,.12),(-.12,.12)],.05,m['gloss'],(-.80,s*.44,.74),(-1,0,0),(0,s*.12,1),.012)
    both(lambda:R.mirror_pod(b,(.38,.38,.775),(.53,.555,.965),m,m['red']));R.wishbones(b,FX,.33,.70,FR+.03,m['dark_steel'],m['gold']);R.wishbones(b,RX,.36,.68,RR+.02,m['dark_steel'])
    R.pilot(b,p,HEAD,WHEEL,TILT);R.cockpit(m,p,WHEEL,TILT)
    for n,x,y,r,s in (('WheelFL',FX,WY,FR,1),('WheelFR',FX,-WY,FR,-1),('WheelRL',RX,WY,RR,1),('WheelRR',RX,-WY,RR,-1)):L.wheel(n,(x,y,r),r,WIDTH,m,s,m['steel'],m['gloss'],m['yellow'],7,twist=.25*s)
    return m
RIG=dict(wheel_display=True,readouts=R.READOUTS,eye=[-17,0,131.5],eye_pitch=-14,eye_fov=86,steering_wheel_ratio=1.8,steering_wheel_tilt=-26,hidden_in_cockpit=R.HIDDEN,size=[326.1,205.2,177.])
if __name__=='__main__':L.run(KEY,build,RIG,R.HIDDEN)
