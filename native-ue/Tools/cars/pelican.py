"""Pelican Sprint: a feathered pelican on a carbon track bike. Two wheels on the centre line.

Run: Tools/blender.sh Tools/cars/pelican.py
"""
import math
import numpy as np
from mathutils import Euler,Matrix,Vector
import kit
from hero_shapes import *
import hero_look as L
from hero_plumage import coat,feather_maps,feathers

KEY='pelican';AX=.79;WR=.41;CRANK=Vector((-.08,0,.43));RING=.128;COG=.052;CHAIN=-.082
STEER=(.640,0,.930);TILT=math.radians(73);HEAD=Vector((.285,0,2.165))
HIDDEN=['Plume','PlumeGrey','PlumeBlack','PlumeFine','Down','Bill','BillRidge','BillTip','Pouch','FaceSkin','BirdEye','BirdPupil','BirdGlint','CapCloth','CapStripe','Leg','OutCarbon','OutPaint','OutGrip','OutSteel','OutTip','OutWing','OutMirror']

def materials():
    M=kit.material;m=L.common();white=feather_maps(KEY,'plume',(.80,.785,.745));grey=feather_maps(KEY,'plume_grey',(.66,.655,.64),seed=4);black=feather_maps(KEY,'plume_black',(.035,.034,.038),seed=5);tipped=feather_maps(KEY,'plume_tip',(.76,.745,.71),(.030,.030,.034),seed=6)
    F=lambda n,maps,c:M(n,'fabric',c,.72,maps=maps)
    m|={'paint':M('Teal','paint',(.0,.36,.30),.3,flake=.4),'raw':M('RawCarbon','carbon',(.018,.018,.02),.3,weave_mm=5),'matte':M('MatteCarbon','carbon',(.018,.018,.02),.6,weave_mm=5),'coral':M('Coral','paint',(.80,.085,.03),.3,flake=.1),'gold':M('Gold','paint',(.85,.42,.03),.3,flake=.3),
        'grip':M('BarTape','leather',(.014,.014,.016),.6),'chain':M('Chain','metal',(.50,.47,.40),.30,1.),'brass':M('Brass','metal',(.75,.48,.15),.25,1.),'lcd':M('Readout','display',(.004,.030,.045),.2,glow=1.),'screen':M('Screen','display',(.10,.90,.80),.2,glow=1.6),'tan':M('TanWall','rubber',(.34,.17,.065),.7),
        'plume':F('Plume',white,(.8,.79,.75)),'grey':F('PlumeGrey',grey,(.6,.59,.57)),'fine':F('PlumeFine',white,(.82,.80,.76)),'black_plume':F('PlumeBlack',black,(.03,.03,.035)),'down':M('Down','fabric',(.50,.48,.44),.9),
        'bill':M('Bill','vinyl',(.78,.25,.022),.30),'ridge':M('BillRidge','vinyl',(.74,.60,.32),.30),'tip':M('BillTip','vinyl',(.72,.06,.02),.26),'pouch':M('Pouch','vinyl',(.74,.185,.022),.38),'face':M('FaceSkin','vinyl',(.86,.42,.30),.42),
        'eye':M('BirdEye','plastic',(.62,.25,.02),.06),'pupil':M('BirdPupil','plastic',(.004,.004,.005),.05),'glint':M('BirdGlint','lamp',(1,1,1),.1,glow=1.2),'cap':M('CapCloth','fabric',(.0,.33,.28),.7,weave_mm=1.),'cap2':M('CapStripe','fabric',(.80,.78,.72),.7,weave_mm=1.),'leg':M('Leg','vinyl',(.68,.165,.014),.42),
        'wing':F('WingPlume',white,(.8,.79,.75)),'wing_tip':F('WingTip',tipped,(.5,.5,.5)),'wing_down':M('WingDown','fabric',(.66,.64,.60),.9)}
    return m

# ---------- bike ----------
def aero(b,name,stations,mat,levels=2,blunt=.0):
    """Carbon tube with a wing section. stations: (centre, chord, thickness, chord direction)."""
    rows=[]
    for c,chord,thick,d in stations:
        c,d=Vector(c),Vector(d).normalized();side=Vector((0,1,0));foil=[(-.5,0),(-.44,.30),(-.28,.47),(-.05,.50),(.22,.40),(.42,.24),(.5,.10),(.5,-.10),(.42,-.24),(.22,-.40),(-.05,-.50),(-.28,-.47),(-.44,-.30)];rows.append([c+d*(-u)*chord+side*v*thick for u,v in foil])
    return skin(name,rows,[mat],b,levels=levels)
def frame(b,m):
    down=Vector((.38,0,.0));p=m['paint'];head_top,head_low=Vector((.585,0,1.045)),Vector((.648,0,.840));axis=(head_low-head_top).normalized();across=Vector((-axis.z,0,axis.x))*-1
    aero(b,'HeadTube',[(head_top-axis*.012,.110,.066,across),(head_top+axis*.05,.128,.074,across),(head_low-axis*.05,.140,.074,across),(head_low+axis*.012,.112,.068,across)],p)
    aero(b,'TopTube',[((.60,0,1.005),.115,.052,(-.0,0,1)),((.30,0,1.030),.074,.046,(0,0,1)),((-.05,0,1.040),.062,.044,(0,0,1)),((-.31,0,1.045),.075,.046,(0,0,1))],p)
    dd=(CRANK-Vector((.62,0,.89))).normalized();n=Vector((dd.z,0,-dd.x))*-1;aero(b,'DownTube',[((.630,0,.900),.125,.060,n),((.44,0,.760),.128,.062,n),((.15,0,.575),.128,.064,n),((-.055,0,.445),.115,.074,n)],p)
    # The seat tube is cut away around the rear wheel.
    aero(b,'SeatTube',[((-.075,0,.445),.115,.074,(1,0,.25)),((-.165,0,.62),.150,.058,(1,0,.30)),((-.235,0,.80),.150,.052,(1,0,.32)),((-.300,0,.985),.110,.050,(1,0,.30)),((-.318,0,1.060),.090,.050,(1,0,.30))],m['raw'])
    aero(b,'SeatPost',[((-.314,0,1.045),.078,.034,(1,0,.3)),((-.345,0,1.155),.072,.032,(1,0,.3)),((-.360,0,1.215),.066,.034,(1,0,.3))],m['matte']);lathe('SeatClamp',[(.050,-.012),(.054,-.006),(.054,.006),(.050,.012)],[m['black']],b,(-.319,0,1.066),(.29,0,-1),40)
    lathe('BottomBracket',[(.0,-.062),(.052,-.060),(.060,-.045),(.060,.045),(.052,.060),(0,.062)],[m['raw']],b,CRANK,(0,1,0),48)
    for s in (1,-1):
        e=Vector((-AX,s*.078,WR));aero(b,'ChainStay',[((-.13,s*.046,.430),.074,.022,(0,0,1)),((-.32,s*.066,.424),.062,.020,(0,0,1)),((-.58,s*.076,.415),.040,.018,(0,0,1)),((-.76,s*.078,.411),.034,.015,(0,0,1))],m['raw'])
        aero(b,'SeatStay',[((-.262,s*.020,.905),.052,.020,(1,0,.6)),((-.34,s*.052,.835),.040,.019,(1,0,.9)),((-.58,s*.072,.615),.030,.017,(1,0,1)),((-.768,s*.078,.434),.028,.015,(1,0,1))],p)
        slab('Dropout',smooth_outline([(-.045,-.022),(.050,-.024),(.062,.012),(.030,.040),(-.030,.026)],2),.009,m['steel'],b,lambda x,y,z,s=s:(-AX+x,s*.080+z,WR+y),.002)
        lathe('AxleNut',[(0,.026),(.012,.026),(.017,.020),(.018,.004),(.024,.002),(.024,-.004)],[m['steel']],b,(-AX,s*.086,WR),(0,s,0),6,sharp=20)
        # Fork blade.
        fork=[(( .650,s*.030,.835),.070,.036),((.676,s*.050,.745),.074,.024),((.722,s*.060,.590),.062,.021),((.770,s*.062,.450),.042,.018),((.789,s*.062,.405),.032,.016)];aero(b,'Fork',[(c,q,t,(1,0,.28)) for c,q,t in fork],m['raw']);lathe('ForkNut',[(0,.018),(.010,.018),(.014,.012),(.018,.002),(.018,-.004)],[m['steel']],b,(AX,s*.070,WR),(0,s,0),6,sharp=20)
        on=Surface(bpy.data.objects['DownTube']);decal('Chevron',[(.52,.87),(.40,.80),(.18,.60),(.30,.65)],SIDE(s),on,m['cap2'],b,.0012,.012);decal('Chevron',[(.16,.605),(.10,.565),(.04,.500),(.10,.525)],SIDE(s),on,m['coral'],b,.0012,.012)
        on=Surface(bpy.data.objects['TopTube']);decal('TubeLine',[(.42,1.028),(.05,1.040),(-.20,1.046),(-.20,1.036),(.05,1.028),(.42,1.012)],SIDE(s),on,m['cap2'],b,.0010,.012)
        on=Surface(bpy.data.objects['SeatTube']);decal('Number',number('5',(-.205,.72),.13,flip=-s) if '5' in DIGITS else number('7',(-.215,.72),.125,flip=-s),SIDE(s),on,m['gold'],b,.0010,.008)
    aero(b,'ForkCrown',[((.640,0,.868),.092,.072,(1,0,.28)),((.650,0,.838),.098,.100,(1,0,.28)),((.660,0,.812),.088,.108,(1,0,.28))],m['raw'])
def saddle(b,m):
    rows=[]
    for x,w,z in ((-.105,.022,1.236),(-.14,.030,1.243),(-.25,.040,1.246),(-.36,.066,1.246),(-.46,.108,1.254),(-.52,.112,1.266),(-.548,.080,1.262)):
        rows.append([(x,w*u,z+.014*(1-abs(u)**3)-.030*max(0,abs(u)-.72)*3-(.012 if abs(u)<.2 and -.45<x<-.2 else 0)) for u in (-1.08,-1,-.8,-.5,-.15,.15,.5,.8,1,1.08)])
    o=skin('Saddle',rows,[m['leather']],b,closed=False,levels=3);s=o.modifiers.new('Wall','SOLIDIFY');s.thickness=.014;bake(o)
    for s in (1,-1):tube('Rail',[(-.15,s*.012,1.225),(-.24,s*.022,1.206),(-.40,s*.024,1.206),(-.50,s*.045,1.238)],.0045,m['steel'],b,10);decal('SaddleLine',stripe([(-.16,s*.020),(-.34,s*.052),(-.50,s*.094)],.006),TOP,o,m['coral'],b,.001,.01)
    box('RailClamp',(.055,.062,.024),(-.352,0,1.206),m['dark_steel'],b,None,.006);lathe('TailLamp',[(.026,-.02),(.030,0),(.026,.010),(.012,.016),(0,.017)],[m['tail']],b,(-.555,0,1.215),(-1,0,-.1),32);tube('LampArm',[(-.40,0,1.205),(-.535,0,1.213)],.006,m['black'],b,10)
def drivetrain(b,m):
    c=Vector((CRANK.x,CHAIN,CRANK.z));teeth=lambda i,k:.0075*(k%2) if i in(1,2) else 0
    lathe('Chainring',[(RING*.80,-.0028),(RING,-.0022),(RING,.0022),(RING*.80,.0028),(RING*.80,-.0028)],[m['steel']],b,c,(0,1,0),104,wave=teeth);lathe('RingFace',[(.026,-.004),(RING*.55,-.006),(RING*.84,-.0045),(RING*.86,.003),(RING*.55,.004),(.026,.004)],[m['raw']],b,c,(0,1,0),72)
    for k in range(5):t=TAU*k/5+.3;lathe('RingBolt',[(0,.010),(.006,.010),(.008,.006),(.0085,-.004)],[m['gold']],b,c+Vector((RING*.68*math.cos(t),-.002,RING*.68*math.sin(t))),(0,-1,0),16)
    e=Vector((-AX,CHAIN,WR));lathe('Cog',[(.024,-.0025),(COG,-.0022),(COG,.0022),(.024,.0025),(.024,-.0025)],[m['steel']],b,e,(0,1,0),44,wave=teeth)
    # Block chain: outer and inner plates with rollers along the whole loop.
    d=e-c;dist=d.length;base=math.atan2(d.z,d.x);off=math.asin((RING-COG)/dist);loop=[];rr,rc=RING+.004,COG+.004
    a0=base-math.pi/2-off+math.pi;a1=base+math.pi/2+off+math.pi;top=base-math.pi/2+off;P=lambda q,r,a:q+Vector((r*math.cos(a),0,r*math.sin(a)));up,dn=base-math.pi/2+math.asin((rr-rc)/dist)*-1,base+math.pi/2+math.asin((rr-rc)/dist)
    arc=lambda q,r,a,bb,n:[P(q,r,a+(bb-a)*i/n) for i in range(n+1)];ring_=arc(c,rr,dn,up+TAU if up+TAU<dn else up,60)
    # Go the long way round the ring and the short way round the cog.
    long=[P(c,rr,dn-(dn-up-TAU*(1 if (dn-up)>0 and math.cos((dn+up)/2-base)>0 else 0))*i/60) for i in range(61)];short=[P(e,rc,up+(dn-up)*i/24) for i in range(25)];path=[*long,*short];lens=[0]
    for i in range(1,len(path)+1):lens.append(lens[-1]+(path[i%len(path)]-path[i-1]).length)
    count=int(lens[-1]/.0155)//2*2;pitch=lens[-1]/count
    def at(q):
        q%=lens[-1];i=max(0,next(k for k in range(len(lens)) if lens[k]>=q)-1);u=(q-lens[i])/max(1e-9,lens[i+1]-lens[i]);return path[i].lerp(path[(i+1)%len(path)],u)
    for i in range(count):
        p,q=at(i*pitch),at((i+1)*pitch);d=q-p;w=.0060 if i%2 else .0042;turn=Euler((0,math.atan2(-d.z,d.x),0))
        for s in (1,-1):box('Link',(pitch*1.42,.0014,.0092),(p+q)/2+Vector((0,s*w,0)),m['chain'],b,turn,.0006,1)
        lathe('Roller',[(0,.0066),(.0036,.0066),(.0036,-.0066),(0,-.0066)],[m['steel']],b,p,(0,1,0),8)
    for s,a in ((1,math.radians(205)),(-1,math.radians(25))):
        y=s*.112;d=Vector((math.cos(a),0,math.sin(a)));end=CRANK+d*.182;aero(b,'CrankArm',[(CRANK+Vector((0,y*.92,0))-d*.028,.040,.026,d.cross(Vector((0,1,0)))),(CRANK+Vector((0,y,0)),.052,.030,d.cross(Vector((0,1,0)))),(CRANK+Vector((0,y*1.05,0))+d*.09,.034,.022,d.cross(Vector((0,1,0)))),(end+Vector((0,y*1.08,0)),.034,.022,d.cross(Vector((0,1,0)))),(end+Vector((0,y*1.08,0))+d*.018,.026,.020,d.cross(Vector((0,1,0))))],m['raw'])
        lathe('CrankBolt',[(0,.012),(.010,.012),(.016,.006),(.020,-.004)],[m['gold']],b,CRANK+Vector((0,y*1.10,0)),(0,s,0),32);lathe('PedalAxle',[(.009,0),(.007,.12),(0,.122)],[m['steel']],b,end+Vector((0,y*1.10,0)),(0,s,0),20);box('Pedal',(.090,.072,.018),end+Vector((0,s*.187,0)),m['dark_steel'],b,None,.006)
        box('PedalPlate',(.060,.050,.022),end+Vector((0,s*.187,0)),m['steel'],b,None,.004);foot(b,m,end+Vector((-.01,s*.187,.016)),s,a)
def bars(parent,m,carbon,paint,grip,steel,glass):
    """Stem and sprint bars, all in car coordinates."""
    aero(parent,'Stem',[((.590,0,1.055),.080,.056,(1,0,0)),((.640,0,1.050),.074,.050,(0,0,1)),((.700,0,1.030),.056,.046,(0,0,1)),((.735,0,1.018),.046,.050,(0,0,1))],carbon);rows=[]
    for y,x,z,chord,h in ((-.300,.752,.990,.040,.026),(-.24,.750,1.004,.062,.021),(-.12,.740,1.016,.076,.020),(0,.735,1.018,.070,.028),(.12,.740,1.016,.076,.020),(.24,.750,1.004,.062,.021),(.300,.752,.990,.040,.026)):
        rows.append([Vector((x-chord*u,y,z+h*v)) for u,v in ((-.5,0),(-.40,.42),(-.10,.5),(.25,.3),(.5,.05),(.5,-.05),(.25,-.3),(-.10,-.5),(-.40,-.42))])
    skin('Bar',rows,[carbon],parent,levels=2)
    for s in (1,-1):
        drop=[(.750,s*.285,.994),(.790,s*.322,.978),(.842,s*.336,.920),(.838,s*.340,.845),(.775,s*.342,.800),(.690,s*.342,.802),(.610,s*.342,.822)];tube('Drop',drop,[.0165,.0165,.016,.0165,.0165,.0165,.0165],carbon,parent,18);tube('Tape',[Vector(drop[4])+Vector((.035,0,.004)),*[Vector(p) for p in drop[4:]]],[.0205,.0212,.0212,.0205],grip,parent,18);lathe('BarPlug',[(.021,-.004),(.0215,.002),(.016,.008),(0,.009)],[paint],parent,drop[-1],(-1,0,.24),28)
        for k in range(13):q=resample(drop[4:],15)[k+1];tube('TapeWrap',[q+Vector((0,.0215*math.cos(t),.0215*math.sin(t)))+Vector((.006*math.sin(t),0,0)) for t in (TAU*i/16 for i in range(17))],.0009,steel,parent,5,smooth=False)
    p=Vector((.770,.352,1.052));n=Vector((-.90,-.30,.36)).normalized()   # one small round mirror on the left, as riders use
    lathe('BarMirror',[(0,-.016),(.022,-.013),(.034,-.004),(.036,.003),(.033,.006)],[grip],parent,p,n,40);lathe('BarMirrorGlass',[(.033,.004),(.02,.0055),(0,.006)],[glass],parent,p,n,40);tube('BarMirrorArm',[(.765,.300,.992),(.775,.330,1.016),p-n*.014],.0055,grip,parent,10);return parent
COMPUTER=Vector((.525,0,1.071));LEAN=.62
def computer(parent,m):
    """Bike computer on the top tube. The game writes speed and gear on its screen."""
    t=Euler((0,-LEAN,0));T=Matrix.Translation(COMPUTER)@t.to_matrix().to_4x4();on=lambda x,y,z:T@Vector((x,y,z))
    box('Computer',(.092,.064,.018),on(0,0,0),m['black'],parent,t,.008);box('Screen',(.074,.052,.0012),on(0,0,.0095),m['lcd'],parent,t,0);box('Line',(.0012,.046,.0006),on(-.006,0,.0104),m['screen'],parent,t,0)
    for s in (1,-1):lathe('Key',[(0,.002),(.005,.002),(.006,-.002)],[m['steel']],parent,on(-.041,s*.016,.0095),t.to_matrix()@Vector((0,0,1)),16)
    skin('ComputerMount',[ring([(x,.018,z),(x,.018,z+.02),(x,0,z+.022),(x,0,z)]) for x,z in ((.50,1.030),(.55,1.035))],[m['black']],parent,levels=2)
def readout(shows,along,size):
    """Text facing the screen normal, a hair above the glass. along: metres up the screen."""
    p=COMPUTER+Euler((0,-LEAN,0)).to_matrix()@Vector((along,0,.0112));return {'shows':shows,'at':[p.x*100,0,p.z*100],'pitch':90-math.degrees(LEAN),'yaw':0,'size':size}
def bike_wheel(name,x,m,disc):
    """Tubular tyre on a deep carbon rim: three blades in front, a full disc behind."""
    at=(x,0,WR);top=empty(name,at);r=.0235;c=WR-r
    tyre=lathe(name+'_tyre',[(c-.019,-.0135),*[(c+r*math.sin(a),r*math.cos(a)*-1) for a in np.linspace(math.radians(-35),math.radians(215),26)],(c-.019,.0135)],[m['rubber'],m['tan']],top,at,(0,1,0),160,paint=lambda i:1 if 1<=i<=6 or 20<=i<=25 else 0)
    if disc:
        lathe(name+'_disc',[(.030,-.044),(.05,-.040),(.16,-.030),(.30,-.0165),(c-.012,-.0125),(c-.012,.0125),(.30,.0165),(.16,.030),(.05,.040),(.030,.044)],[m['raw']],top,at,(0,1,0),128,sharp=60);on=Surface(bpy.data.objects[name+'_disc'])
        for s in (1,-1):
            view=lambda u,v,s=s:((x+u,s,WR+v),(0,-s,0));ring=lambda q:[(q*math.cos(t),q*math.sin(t)) for t in (TAU*i/90 for i in range(90))];decal('DiscRing',[ring(.352),ring(.338)],view,on,m['paint'],top,.0009,.016)
            for k in range(3):
                a=TAU*k/3+.4;turn=lambda p,a=a:(p[0]*math.cos(a)-p[1]*math.sin(a),p[0]*math.sin(a)+p[1]*math.cos(a));decal('DiscBlade',[turn(p) for p in smooth_outline([(.10,-.02,1),(.20,.075),(.325,.10,1),(.31,.03),(.20,.005)],1)],view,on,m['paint'],top,.0009,.014);decal('DiscBlade',[turn(p) for p in smooth_outline([(.14,-.035,1),(.24,.0),(.332,.012,1),(.32,-.03),(.23,-.035)],1)],view,on,m['cap2'],top,.0009,.014)
    else:
        lathe(name+'_rim',[(c-.060,0),(c-.052,-.0095),(c-.030,-.0145),(c-.010,-.0125),(c-.010,.0125),(c-.030,.0145),(c-.052,.0095),(c-.060,0)],[m['raw']],top,at,(0,1,0),128,sharp=60)
        for k in range(3):
            a=TAU*k/3+.5;d=Vector((math.cos(a),0,math.sin(a)));s=Vector((-math.sin(a),0,math.cos(a)));rows=[]
            for q,w,t in ((.022,.060,.046),(.07,.052,.034),(.16,.044,.024),(.26,.050,.021),(.315,.078,.020),(c-.045,.130,.017)):rows.append([Vector(at)+d*q+s*w*u+Vector((0,t*v,0)) for u,v in ((-.5,0),(-.40,.36),(-.12,.5),(.2,.42),(.5,.08),(.5,-.08),(.2,-.42),(-.12,-.5),(-.40,-.36))])
            o=skin(name+'_blade',rows,[m['raw']],top,levels=2)
            for q in (1,-1):decal('BladeMark',[tuple((d*u+s*v)[i] for i in(0,2)) for u,v in ((.10,.008),(.24,.008),(.30,.018),(.30,.006),(.24,-.004),(.10,-.004))],lambda u,v,q=q:((x+u,q,WR+v),(0,-q,0)),o,m['paint'],top,.0009,.010)
        lathe(name+'_ring',[(c-.034,-.0150),(c-.026,-.0152),(c-.026,-.0140)],[m['paint']],top,at,(0,1,0),128);lathe(name+'_ring',[(c-.034,.0150),(c-.026,.0152),(c-.026,.0140)],[m['paint']],top,at,(0,1,0),128)
    lathe(name+'_hub',[(0,-.056),(.012,-.056),(.016,-.050),(.030,-.044),(.034,-.030),(.034,.030),(.030,.044),(.016,.050),(.012,.056),(0,.056)],[m['steel']],top,at,(0,1,0),48);tube(name+'_valve',[(x,0,WR-c+.060),(x,0,WR-c+.105)],.0035,m['brass'],top,10);return top

# ---------- bird ----------
BODY=[(-.62,0,1.40),(-.44,0,1.45),(-.22,0,1.555),(.00,0,1.665),(.13,0,1.76),(.19,0,1.88),(.215,0,2.02),(.25,0,2.13)]
GIRTH=[(.075,.050),(.205,.165),(.300,.262),(.300,.268),(.215,.215),(.150,.160),(.130,.135),(.135,.135)]
def torso(b,m):
    """Heavy body, S-shaped neck. Returns the skin that carries the feathers."""
    rows=[];pts=resample(BODY,24);g=resample([(a,c,0) for a,c in GIRTH],24)
    for i,p in enumerate(pts):
        t=(pts[min(i+1,23)]-pts[max(i-1,0)]).normalized();up=Vector((-t.z,0,t.x));w,h=g[i][0],g[i][1];rows.append([p+Vector((0,w*math.cos(q),0))+up*h*math.sin(q)*(1.10 if math.sin(q)<0 else 1) for q in (TAU*k/28 for k in range(28))])
    o=skin('Torso',rows,[m['down']],b,levels=1);on=Surface(o);back=lambda p,t:-t+Vector((0,0,-.10));L1=lambda s,p:.150-.092*min(1,s*1.18)
    whites=coat(on,BODY[0:],back,L1,.021,.030,3,width=.50,lift=.25,curl=.12);r=np.random.default_rng(8);pick=r.random(len(whites));feathers('BodyPlume',[p for p,q in zip(whites,pick) if q>.45 or p[2].z<.25],m['plume'],b);feathers('BodyPlumeGrey',[p for p,q in zip(whites,pick) if q<=.45 and p[2].z>=.25],m['grey'],b,seed=2)
    tail=[]
    for i in range(13):
        a=(i-6)/6;tail.append((Vector((-.56,a*.055,1.405-.012*abs(a))),(-1,a*.62,.16-.10*abs(a)),(.12,a*.2,1),.30-.05*abs(a),.075,.02,.03))
    feathers('TailPlume',tail,m['plume'],b,True);feathers('TailBlack',[(Vector(p)-Vector((0,0,.012)),d,n,q*1.10,w,l,c) for p,d,n,q,w,l,c in tail[::2]],m['black_plume'],b,True,seed=4);return on
def head(b,m):
    c=HEAD
    def shape(d):
        r=.148/np.sqrt((d[:,0]/1.12)**2+(d[:,1]/.98)**2+(d[:,2]/1.02)**2);r+=.022*bump(d,(.9,0,-.25),.55)
        for s in (1,-1):r+=.010*bump(d,(.62,.7*s,.42),.26)-.006*bump(d,(.72,.68*s,.12),.2)
        return r
    o=sculpt('Head',shape,[m['down']],b,c,rows=90,cols=110);on=Surface(o);view=around(c);skip=lambda p:(p-c).normalized().x>.62 or p.z>c.z+.093
    small=coat(on,[c+Vector((-.13,0,0)),c+Vector((.10,0,0))],lambda p,t:Vector((-1,0,-.35)),lambda s,p:.052,.012,.015,11,skip,.50,.27,.13);feathers('HeadPlume',small,m['fine'],b,seed=9)
    r=np.random.default_rng(3);crest=[(c+Vector((-.105,.05*q,.035-.05*abs(q)+.02*r.random())),(-1,.25*q,.10+.35*r.random()),(.2,.2*q,1),.11+.07*r.random(),.017,.15,.22) for q in np.linspace(-1,1,17)];feathers('Crest',crest,m['fine'],b,True,seed=12)
    for s in (1,-1):
        decal('FaceSkin',smooth_outline([(s*.12,.30),(s*.62,.42),(s*.98,.28),(s*.95,-.02),(s*.62,-.24),(s*.15,-.28)],2),view,on,m['face'],b,.010,.03)
        e=c+Vector((.092,s*.108,.036));t=Euler((0,-.05,s*.72));egg('BirdEye',e,(.034,.042,.044),m['eye'],b,t,28,36);look=t.to_matrix();p=e+look@Vector((.013,-s*.004,0));egg('BirdPupil',p,(.0245,.027,.029),m['pupil'],b,t,24,32)
        for y,z,q in ((.009,.012,.0070),(-.009,-.010,.0034)):egg('BirdGlint',p+look@Vector((.0236,y,z)),(q*.4,q,q),m['glint'],b,t,12,16)
        lid=[e+look@Vector((.036*math.cos(v)*math.cos(u),.045*math.cos(v)*math.sin(u),.047*math.sin(v))) for u,v in ((-1.2,.15),(-.7,.62),(0,.82),(.7,.62),(1.2,.15))];tube('BirdLid',lid,[.004,.008,.010,.008,.004],m['face'],b,sides=12)
        low=[e+look@Vector((.035*math.cos(v)*math.cos(u),.044*math.cos(v)*math.sin(u),.046*math.sin(v))) for u,v in ((-1.2,.0),(-.7,-.55),(0,-.78),(.7,-.55),(1.2,.0))];tube('BirdLid',low,[.003,.005,.006,.005,.003],m['face'],b,sides=10)
    bill(b,m,c);cap(b,m,c,on)
def bill(b,m,c):
    """Long flat upper bill with a raised ridge and red hook; soft pouch hanging from the lower one."""
    up=[];S=((.115,.074,.018,.040),(.20,.070,.012,.034),(.40,.058,-.010,.026),(.65,.055,-.036,.020),(.90,.060,-.058,.017),(1.08,.052,-.070,.015),(1.17,.030,-.077,.013),(1.205,.012,-.090,.012))
    for x,w,z,h in S:up.append([c+Vector((x,w*u,z+h*v)) for u,v in ((0,1.),(.28,.72),(.72,.42),(1,.0),(.86,-.34),(.4,-.20),(0,-.12),(-.4,-.20),(-.86,-.34),(-1,0),(-.72,.42),(-.28,.72))])
    skin('BillUpper',up,[m['bill'],m['ridge']],b,levels=3,crease_cols={3:.5,9:.5},paint=lambda i,j:1 if j in(0,11) else 0)
    skin('BillHook',[[c+Vector((x+q*.0,w*math.cos(t),z+h*math.sin(t))) for t in (TAU*k/12 for k in range(12))] for x,w,z,h,q in ((1.135,.038,-.072,.016,0),(1.185,.026,-.078,.0175,0),(1.215,.016,-.096,.016,0),(1.216,.008,-.122,.010,0),(1.208,.003,-.136,.004,0))],[m['tip']],b,levels=2);rows=[]
    for i,(x,w,d) in enumerate(((.085,.070,.13),(.16,.076,.205),(.30,.066,.245),(.46,.058,.225),(.64,.054,.150),(.82,.056,.082),(.98,.054,.040),(1.09,.040,.022),(1.14,.016,.014))):
        z=-.012-.062*min(1,x/1.05)-.010;row=[]
        for k in range(20):
            t=TAU*k/20;u,v=math.cos(t),math.sin(t);row.append(c+Vector((x-.05*max(0,-v)*(d>.1),w*u*(1+.22*max(0,-v)*(d>.1)),z+(.010*v if v>0 else d*v))))
        rows.append(row)
    o=skin('Pouch',rows,[m['pouch']],b,levels=3)
    for v in o.data.vertices:   # stretch folds run along the pouch
        q=v.co-c;deep=max(0,-.05-q.z);v.co.y+=.0055*math.sin(q.z*150+q.x*9)*min(1,deep*18)*(1 if q.y>0 else -1)
    o.data.update()
    for s in (1,-1):
        tube('LowerRim',[c+Vector((x,s*w,z)) for x,w,z in ((.085,.072,-.018),(.30,.066,-.036),(.60,.057,-.062),(.90,.060,-.084),(1.08,.044,-.094),(1.15,.008,-.098))],[.010,.0095,.009,.009,.008,.006],m['bill'],b,14);tube('BillSlit',[c+Vector((x,s*w,z)) for x,w,z in ((.20,.045,.030),(.32,.044,.018),(.44,.040,.006))],[.0015,.0032,.0012],m['pupil'],b,8)
def cap(b,m,c,on):
    """Cotton racing cap with the peak flipped up."""
    turn=Matrix.Translation(c+Vector((-.012,0,.045)))@Matrix.Rotation(-math.pi/2-.10,4,'Y');stop=1.38
    o=sculpt('Cap',lambda d:.150+.006*np.sin(np.arctan2(d[:,1],d[:,2])*6)*np.clip(np.arccos(np.clip(d[:,0],-1,1))-.4,0,1)+.004*bump(d,(1,0,0),.3),[m['cap']],None,(0,0,0),rows=70,cols=140);e=bmesh.new();e.from_mesh(o.data);bmesh.ops.delete(e,geom=[f for f in e.faces if math.acos(max(-1,min(1,f.calc_center_median().normalized().x)))>stop],context='FACES');e.to_mesh(o.data);e.free();o.data.transform(turn@Matrix.Diagonal((1,1.02,1.08,1)));o.data.shade_smooth();o.parent=b
    ring_=[turn@Vector((.150*math.cos(stop),.153*math.sin(stop)*math.cos(t),.162*math.sin(stop)*math.sin(t))) for t in (TAU*i/80 for i in range(80))];cord('CapBand',ring_,.010,m['cap2'],b,True,10);w=Surface(o)
    decal('CapStripe',[(-.16,-.026),(.13,-.026),(.13,.026),(-.16,.026)],lambda u,v:((c.x+u,v,4),(0,0,-1)),w,m['cap2'],b,.0014,.015);lathe('CapButton',[(.013,-.004),(.013,.003),(.008,.007),(0,.008)],[m['cap']],b,w.ray((c.x-.03,0,4),(0,0,-1))[0],(0,0,1),24)
    rows=[]
    for i in range(6):
        t=i/5;rows.append([c+Vector((.118+.052*t-.050*abs(math.sin(a))**2*(1-t*.2),.150*(1-.10*t)*math.sin(a),.060+.112*t-.030*abs(math.sin(a))**2)) for a in np.linspace(-1.05,1.05,13)])
    o=skin('Peak',rows,[m['cap']],b,closed=False,levels=2);s=o.modifiers.new('Wall','SOLIDIFY');s.thickness=.006;bake(o);tube('PeakEdge',[*[r[0] for r in rows[1:]],*rows[-1][1:-1],*[r[-1] for r in reversed(rows[1:])]],.0042,m['cap2'],b,8)
def wing(parent,m,s,plume,tip,down):
    """Folded wing used as an arm: covered in small feathers, flight feathers along the back edge, hand feathers round the bar."""
    a,e,h=Vector((-.02,s*.255,1.655)),Vector((.16,s*.430,1.300)),Vector((.690,s*.352,.862));path=resample([a,(a*.5+e*.5)+Vector((-.03,s*.05,.01)),e,(e+h)/2+Vector((-.02,s*.035,-.01)),h],22);rows=[];n=len(path)
    for i,p in enumerate(path):
        t=i/(n-1);d=(path[min(i+1,n-1)]-path[max(i-1,0)]).normalized();out=Vector((0,s,.25));out=(out-d*out.dot(d)).normalized();edge=d.cross(out)*s;w=.118*(1-.62*t)+.022*math.sin(math.pi*t);thick=.066*(1-.60*t);rows.append([p+edge*w*math.cos(q)+out*thick*math.sin(q) for q in (TAU*k/18 for k in range(18))])
    o=skin('Wing',rows,[down],parent,levels=1);on=Surface(o);places=coat(on,[tuple(p) for p in path[1:-1]],lambda p,t:t+Vector((-.22,0,-.12)),lambda q,p:.115-.055*q,.021,.027,21,None,.50,.25,.13);feathers('WingCoverts',places,plume,parent,seed=14);fly=[]
    for i in range(15):
        k=3+i*(n-7)/14;q=path[int(k)];d=(path[int(k)+1]-path[int(k)-1]).normalized();out=Vector((0,s,.25));out=(out-d*out.dot(d)).normalized();edge=d.cross(out)*s;edge=edge if edge.x<0 or edge.z<0 else -edge;t=i/14;fly.append((q+edge*.035+out*.006*(i%2),(edge*(.85-.25*t)+d*(.62+.5*t)+Vector((0,0,-.22))),out,.30-.09*t,.066-.012*t,.04,.10))
    feathers('FlightPlume',fly,tip,parent,True,seed=15)
def hand(parent,m,s,plume,tip):
    c=Vector((.680,s*.342,.803));places=[]
    for k in range(4):   # thick feather fingers curl round the tape
        x=c.x+.050-.033*k;q=[Vector((x,c.y+s*.033*math.cos(a),c.z-.002*k+.0345*math.sin(a))) for a in np.linspace(1.9,-2.5,9)];tube('HandFeather',q,[.012,.0165,.018,.018,.017,.016,.014,.011,.005],plume,parent,14,flat=.80)
    q=[Vector((c.x+.062,c.y-s*(.010-.012*i),c.z+.036-.004*i*i)) for i in range(4)];tube('HandThumb',q,[.014,.017,.015,.007],plume,parent,12)
    tube('HandPalm',[Vector((c.x-.075,c.y+s*.022,c.z+.052)),Vector((c.x-.01,c.y+s*.020,c.z+.050)),Vector((c.x+.060,c.y+s*.012,c.z+.044))],[.026,.034,.024],plume,parent,18,flat=.7)
def foot(b,m,p,s,angle):
    """Feathered thigh, scaly shank and a webbed foot strapped to the pedal."""
    hip=Vector((-.30,s*.165,1.350));ankle=p+Vector((-.045,0,.060));mid=(hip+ankle)/2;d=(ankle-hip);reach=.455;bend=math.sqrt(max(.0004,reach**2-(d.length/2)**2));n=Vector((-d.z,0,d.x)).normalized();n=n if n.x>0 else -n;knee=mid+n*bend+Vector((0,s*.02,0))
    path=resample([hip,(hip+knee)/2+Vector((.0,s*.012,.02)),knee],14);rows=[]
    for i,q in enumerate(path):
        t=i/13;r=.135*(1-t)**.7+.038;f=(path[min(i+1,13)]-path[max(i-1,0)]).normalized();side=Vector((0,1,0));up=f.cross(side);rows.append([q+side*r*.80*math.cos(a)+up*r*math.sin(a) for a in (TAU*k/18 for k in range(18))])
    o=skin('Thigh',rows,[m['down']],b,levels=1);feathers('ThighPlume',coat(Surface(o),[tuple(q) for q in path],lambda q,t:t+Vector((-.15,0,-.10)),lambda t,q:.100-.045*t,.022,.028,31+s,None,.50,.25,.13),m['plume'],b,seed=17)
    k=60;line=[knee.lerp(ankle,i/(k-1)) for i in range(k)];tube('Shank',line,[(.030*math.exp(-(i/6)**2)+.0205+.007*math.exp(-((k-1-i)/6)**2)+.0012*(i%3==0)) for i in range(k)],m['leg'],b,18,steps=k);rows=[]
    for i in range(8):
        t=i/7;w=.026+.062*t**.9;h=.020*(1-.62*t)+.004;scallop=.018*t*t;x=-.050+.205*t;rows.append([p+Vector((x-scallop*(1+math.cos(3*math.pi*math.cos(a)))*.5,w*math.cos(a),.022+h*math.sin(a)-.010*t)) for a in (TAU*j/24 for j in range(24))])
    skin('Web',rows,[m['leg']],b,levels=2)
    for u in (-1,0,1):tube('Toe',[p+Vector((-.045,u*.010,.040)),p+Vector((.05,u*.040,.036)),p+Vector((.168,u*.078,.020))],[.016,.0145,.009],m['leg'],b,14);egg('Claw',p+Vector((.176,u*.081,.018)),(.012,.005,.005),m['pupil'],b,rows=12,cols=16)
    strap=[p+Vector((.030,.082*math.cos(a),.010+.052*max(0,math.sin(a)))) for a in np.linspace(0,math.pi,15)];tube('ToeStrap',strap,.013,m['black'],b,10,flat=.25);box('StrapBuckle',(.020,.008,.018),p+Vector((.030,s*.082,.022)),m['steel'],b,None,.002)

def build():
    kit.reset();b=empty('Body');m=materials();M=kit.material;frame(b,m);saddle(b,m);drivetrain(b,m);torso(b,m);head(b,m)
    for s in (1,-1):wing(b,m,s,m['plume'],m['tipped_out'] if 'tipped_out' in m else kit.material('OutTip','fabric',(.5,.5,.5),.72,maps=WINGTIP(m)),m['down']);hand(b,m,s,m['fine'],None)
    bars(b,m,M('OutCarbon','carbon',(.018,.018,.02),.3,weave_mm=5),M('OutPaint','paint',(.0,.36,.30),.3,flake=.4),M('OutGrip','leather',(.014,.014,.016),.6),M('OutSteel','metal',(.2,.2,.21),.36,1.),M('OutMirror','chrome',(.80,.82,.85),.03))
    c=empty('Cockpit')
    for s in (1,-1):wing(c,m,s,m['wing'],m['wing_tip'],m['wing_down'])
    w=empty('SteeringWheel',STEER);w.rotation_euler=(0,TILT,0);bpy.context.view_layer.update();bars(w,m,m['raw'],m['paint'],m['grip'],m['dark_steel'],M('MirrorGlass','chrome',(.80,.82,.85),.03));computer(c,m)
    for s in (1,-1):hand(w,m,s,m['wing'],None)
    bike_wheel('WheelFL',AX,m,False);bike_wheel('WheelRL',-AX,m,True)
def WINGTIP(m):
    import json
    return json.loads(m['wing_tip']['octane'])['maps']
RIG=dict(readouts=[readout('speed',.014,2.4),readout('gear',-.021,1.6)],eye=[-5,0,152],eye_pitch=-19,eye_fov=84,steering_wheel_ratio=1.,steering_wheel_tilt=-73,hidden_in_cockpit=HIDDEN,size=[272.1,106.,257.8])
if __name__=='__main__':L.run(KEY,build,RIG,HIDDEN,tall=1.28)
