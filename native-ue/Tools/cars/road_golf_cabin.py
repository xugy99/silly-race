"""Golf Mk8 GTI cabin: twin screens in one gloss panel, honeycomb sport seats with red piping, flat-bottomed wheel."""
import math
from types import SimpleNamespace
import numpy as np
from mathutils import Vector
import kit
import road_body as B,road_cabin as C,road_golf_body as G,road_interior as N,road_shapes as S,road_trim as T

EYE=(-.03,.350,1.200);WHEEL=(.405,.350,.905);TILT=24.;SEAT_Y=.350
BELT=([.95,.45,0,-.40,-.80,-1.23],[.925,.938,.980,1.010,1.032,1.056]);SPANS=((-.175,.900,.02,.60,.925),(-1.02,-.215,-.78,-.32,.985))
READOUTS=[]                                                              # live gear and speed, filled by screens()
HIDDEN=['WheelLeather','WheelBlack','WheelSatin','WheelGloss','WheelRed','Glass','Windscreen']

def materials(m):
    M=kit.material;return SimpleNamespace(soft=M('DashSkin','leather',(.013,.0135,.0145),.62),hard=M('HardTrim','plastic',(.016,.0165,.0175),.56),door=M('HardTrim','plastic',(.016,.0165,.0175),.56),door_top=M('DashSkin','leather',(.013,.0135,.0145),.62),leather=M('Leather','leather',(.015,.0155,.017),.46),suede=M('Suede','fabric',(.032,.033,.036),.92),honey=M('HoneyCloth','fabric',(.050,.052,.056),.88),gloss=M('PianoBlack','plastic',(.004,.004,.005),.07),carpet=M('Carpet','fabric',(.010,.010,.011),.97),lining=M('RoofCloth','fabric',(.030,.030,.032),.95),
        decor=M('Decor','plastic',(.060,.062,.066),.34),red=M('RedStitch','fabric',(.46,.012,.014),.6),piping=M('RedPiping','leather',(.40,.010,.012),.45),satin=M('SatinTrim','metal',(.58,.59,.60),.26,1.),chrome=m.chrome,dark=m.pit,screen=M('ScreenDark','display',(.0016,.0018,.0022),.10,glow=.10),ring=M('ScreenRing','display',(.10,.16,.26),.10,glow=.35),blue=M('ScreenBlue','display',(.010,.050,.16),.10,glow=0.45),white=M('ScreenWhite','display',(.80,.88,1.),.10,glow=0.90),lit=M('ScreenRed','display',(1.,.035,.02),.10,glow=0.90),map=M('ScreenMap','display',(.30,.32,.30),.10,glow=0.40),road=M('ScreenRoad','display',(.95,.72,.22),.10,glow=0.67),print=M('Print','plastic',(.62,.62,.62),.5),amber=M('ScreenAmber','display',(1.,.36,.03),.10,glow=0.72),
        belt=M('SeatBelt','fabric',(.012,.012,.013),.7),orange=M('BeltButton','plastic',(.62,.05,.02),.4),mirror=m.mirror,ambient=M('AmbientLine','lamp',(1.,.06,.04),.3,glow=.06,role='dash'))

def seat(to,c,y,left):
    """Sport seat in one piece with its headrest."""
    recline=math.radians(21);base=np.array([-.335,y,.545]);up=np.array([-math.sin(recline),0,math.cos(recline)]);nose=np.array([math.cos(recline),0,math.sin(recline)]);tall=.800
    f=lambda keys:(lambda t:float(np.interp(t,[k[0] for k in keys],[k[1] for k in keys])));sm=lambda keys:(lambda t,g=f(keys):(g(max(0,t-.035))+2*g(t)+g(min(1,t+.035)))/4)
    back=lambda t:(tuple(base+up*tall*t+nose*(.028*math.sin(math.pi*min(1,t/.62))-.018*max(0,t-.62)*2+(.02 if t>.8 else .02*max(0,(t-.6)/.2)))),tuple(nose))
    made,line=C.cushion(to,(c.suede,c.leather,c.piping,c.hard),back,sm(((0,.225),(.15,.262),(.45,.280),(.62,.262),(.74,.185),(.84,.142),(.95,.128),(1,.105))),sm(((0,.045),(.18,.095),(.45,.100),(.62,.060),(.75,.020),(1,.012))),sm(((0,.60),(.45,.58),(.62,.56),(.76,.70),(1,.80))),sm(((0,.10),(.5,.115),(.75,.09),(1,.07))),'SeatBack',((.03,.40,c.honey),))
    for s in(-1,1):
        C.piping(to,c.piping,line(lambda t,s=s:s*.93,.0008,.05,.93),.0026);C.piping(to,c.piping,line(lambda t,s=s:s*sm(((0,.60),(.45,.58),(.62,.56),(.76,.70),(1,.80)))(t),.004,.04,.70),.0016);C.stitches(to,c.red,line(lambda t,s=s:s*(sm(((0,.60),(.45,.58),(.62,.56),(.76,.70),(1,.80)))(t)+.045),.0012,.04,.70))
    row=lambda t,l=.004:[tuple(np.array(back(t)[0])+np.array(back(t)[1])*(l+.012*(1-(u/.55)**2))+np.array([0,u*.262,0])) for u in np.linspace(-.52,.52,15)]
    S.tube(to,c.piping,row(.40,.002),.0040,8,2,flat=.5,name='Band');p,n=back(.615);S.text(to,c.red,'GTI',.020,at=tuple(np.array(p)+np.array(n)*.0185),turn=(0,-recline,math.pi),depth=.004,wide=1.5,bold=.0008)
    honeycomb(to,c,lambda u,t:np.array(back(t)[0])+np.array(back(t)[1])*(.0125*(1-(u/.58)**2)+.0004)+np.array([0,u*.272,0]),(.05,.385),.50,tall)
    # base: from the back rest to the front edge, which rolls down
    seat0=np.array([-.385,y,.485]);L=.53
    def pan(t):
        x=t*L;drop=.085*max(0,(t-.80)/.20)**2.2;return (tuple(seat0+np.array([x,0,.115*t-drop])),(-.20+(1.0 if t>.93 else 0)*(t-.93)*9,0,1) if t<.93 else (.45*(t-.93)/.07-.20*(1-(t-.93)/.07),0,1))
    made,line=C.cushion(to,(c.suede,c.leather,c.piping,c.hard),pan,sm(((0,.245),(.4,.262),(.8,.262),(1,.235))),sm(((0,.050),(.4,.066),(.8,.050),(1,.018))),sm(((0,.60),(1,.62))),sm(((0,.13),(1,.12))),'SeatBase',((.70,.97,c.honey),))
    for s in(-1,1):C.piping(to,c.piping,line(lambda t,s=s:s*.93,.0008,.05,.95),.0026);C.stitches(to,c.red,line(lambda t,s=s:s*.655,.0015,.05,.9))
    S.tube(to,c.piping,[tuple(np.array(pan(.70)[0])+np.array([0,u*.262,.002+.012*(1-(u/.6)**2)])) for u in np.linspace(-.56,.56,15)],.0040,8,2,flat=.5,name='Band');honeycomb(to,c,lambda u,t:np.array(pan(t)[0])+np.array([0,u*.262,.0125*(1-(u/.6)**2)+.0004]),(.72,.93),.52,L)
    S.box(to,c.hard,(-.12,y,.40),(.52,.46,.10),.03);side=1 if left else -1
    for q in(-.19,.19):S.box(to,c.dark,(-.10,y+q,.315),(.60,.040,.05),.006)
    S.tube(to,c.belt,[(-.30,y+side*.285,1.10),(-.26,y+side*.290,.80),(-.27,y+side*.285,.42)],.003,8,4,flat=9.,up=(1,0,0),name='Belt');S.box(to,c.hard,(-.30,y+side*.292,1.115),(.05,.02,.07),.006);S.box(to,c.hard,(-.26,y-side*.262,.56),(.045,.022,.10),.006,(0,-.2,0));S.box(to,c.orange,(-.250,y-side*.262,.610),(.018,.017,.004),.001)

def honeycomb(to,c,place,span,half,length):
    """Raised hexagon quilting on the cloth."""
    v=[];f=[];cell=.030;done=set();rows=int((span[1]-span[0])*length/(cell*.866))+1
    for r in range(rows):
        for q in range(-9,10):
            u=(q+.5*(r%2))*cell/.262;t=span[0]+r*cell*.866/length
            if abs(u)>half or t>span[1]:continue
            p=[place(u+cell*.55/.262*math.sin(a)*.98,t+cell*.55/length*math.cos(a)) for a in(k*math.pi/3 for k in range(6))]
            for i in range(6):
                a,b=p[i],p[(i+1)%6];key=tuple(sorted((tuple(np.round(a*250).astype(int)),tuple(np.round(b*250).astype(int)))))
                if key in done:continue
                done.add(key);d=b-a;n=np.cross(d,np.array([0,1.,0])) if abs(d[1])<abs(np.linalg.norm(d))*.9 else np.array([0,0,1.]);w=np.cross(d,place(0,(span[0]+span[1])/2)-place(0,span[0]));w=place(u,t);side=np.cross(d/np.linalg.norm(d),_normal(place,u,t));k=len(v);up=_normal(place,u,t);v+=[tuple(a+side*.0011),tuple(a+up*.0009),tuple(a-side*.0011),tuple(b+side*.0011),tuple(b+up*.0009),tuple(b-side*.0011)];f+=[(k,k+1,k+4,k+3),(k+1,k+2,k+5,k+4)]
    if f:S.mesh('Quilt',v,f,c.suede,to,60.)

def _normal(place,u,t):
    e=.004;n=np.cross(place(u+e,t)-place(u-e,t),place(u,t+e)-place(u,t-e));n/=np.linalg.norm(n);return n if n[2]>0 or n[0]>.3 else -n

def screens(to,c):
    """Gloss panel across the driver's half, with the instrument screen and the centre screen in it."""
    turn=(0,-.10,0);x=.640;outline=lambda pts:B.smooth_outline(pts,6)
    o=[(-.640,-.030,'c'),(-.625,.055,'c'),(-.500,.076),(-.35,.083),(-.20,.076),(-.115,.066,'c'),(.155,.066,'c'),(.172,.050,'c'),(.150,-.088,'c'),(-.10,-.088,'c'),(-.130,-.058),(-.45,-.050)];g=S.group(to,(x,0,.918),turn);S.slab(g,c.gloss,[tuple(p) for p in outline(o)],.014,bevel=.0025,seg=3)
    # instruments
    s=S.group(g,(-.0085,.350,.014));w,h=.258,.100;S.slab(s,c.screen,S.rounded_outline(w,h,.006),.0016,bevel=.0004);S.slab(s,c.blue,S.rounded_outline(w-.006,h-.006,.005),.0004,at=(-.0009,0,0),bevel=.0001)
    READOUTS.clear()
    for y,words,shows,top,unit in((.080,'0 1 2 3 4 5 6 7 8'.split(),'rpm',8000,'x1000/min'),(-.080,'0 40 80 120 160 200 240 280'.split(),'speed',280,'km/h')):
        d=C.Dial(s,(-.0012,y,.002),.041);d.arc(c.screen,-130,130,1.02,.36);d.ticks(c.white,len(words)*2-1,-128,128,.98,.07,.018);d.numbers(c.white,words,-128,128,.80,.145);d.arc(c.ring,-128,128,1.05,.035,.0008);d.live(c.lit,None,shows,-128,128,top,tail=-.42,length=.96,wide=.022,lift=.0012)
        C.readout(READOUTS,d.g,'gear' if shows=='rpm' else 'speed',(-.0030,0,-.005),2.0 if shows=='rpm' else 1.7,c.white);S.text(d.g,c.white,unit,.0042,at=(-.0006,0,-.022),depth=.0002)
        if unit[0]=='x':d.arc(c.lit,96,128,.98,.05,.0006)
    for k,(t,size,z) in enumerate((('GTI',.012,.026),('LAP',.0052,.004),('DELTA',.0052,-.022))):S.text(s,c.white if t!='GTI' else c.lit,t,size,at=(-.0014,0,z),depth=.0002)
    C.readout(READOUTS,s,'lap',(-.0030,0,-.007),1.5,c.white);C.readout(READOUTS,s,'delta',(-.0030,0,-.033),1.2,c.white)
    # centre screen: lap timing page, menu keys
    s=S.group(g,(-.0085,-.018,-.004));w,h=.232,.118;S.slab(s,c.screen,S.rounded_outline(w,h,.005),.0016,bevel=.0004);
    for k,(word,shows) in enumerate((('LAST','last'),('BEST','best'),('PLACE','place'))):
        z=.030-k*.0235;S.slab(s,c.blue,[(-.070,z-.0105),(.108,z-.0105),(.108,z+.0105),(-.070,z+.0105)],.0004,at=(-.0009,0,0),bevel=.0001);S.text(s,c.white,word,.0066,at=(-.0014,.046,z),depth=.0002);C.readout(READOUTS,s,shows,(-.0030,-.050,z),1.7,c.white)
    for k,t in enumerate(('NAV','MEDIA','TEL','CAR','APP')):S.text(s,c.white,t,.0050,at=(-.0012,.094,.040-k*.019),depth=.0002)
    S.text(s,c.white,'LAP TIMER',.0056,at=(-.0012,-.019,.050),depth=.0002)
    for k in range(-2,3):S.box(g,c.satin,(-.0085,-.018+k*.040,-.079),(.002,.024,.0012),.0003)
    # light switch at the door end
    for k,t in enumerate(('AUTO','OFF','FOG','REAR')):S.text(g,c.print,t,.0046,at=(-.0072,.590-(k%2)*.035,.030-(k//2)*.024),depth=.0002)

def dashboard(to,c):
    ys=(-.735,-.55,-.28,0,.25,.45,.735);top=[]
    for y in ys:
        front=1.075-.155*(abs(y)/.735)**2.6;edge=.655+.012*(abs(y)/.7)**2;hood=.030*math.exp(-((y-.35)/.24)**4)
        top.append([(front,y,.972-.012*(abs(y)/.7)),(front-.10,y,.985),((front+edge)/2,y,.997+hood*.35),(edge+.07,y,1.000+hood*.85),(edge+.018,y,.996+hood),(edge,y,.984+hood),(edge+.006,y,.968+hood),(edge+.030,y,.955+hood)])
    C.panel(to,c.soft,top,72,64,'DashTop',(-.2,0,1),50.)
    for y0,y1 in((-.70,.70),):C.stitches(to,c.red,[(.664+.012*(abs(y)/.7)**2,y,.9965+.030*math.exp(-((y-.35)/.24)**4)) for y in np.linspace(y0,y1,120)],.009,.0055,.0006)
    # face below the pad: passenger pad, decor strip, vent band, knee panels
    face=lambda y:.648+.030*(abs(y)/.72)**3
    C.panel(to,c.soft,[[(face(y)+.026,y,.965),(face(y)+.004,y,.945),(face(y)-.004,y,.915),(face(y)+.004,y,.895)] for y in(-.735,-.6,-.45,-.3,-.16)],40,16,'PadRight')
    C.panel(to,c.decor,[[(face(y)+.004,y,.892),(face(y)-.018,y,.884),(face(y)-.026,y,.862),(face(y)-.018,y,.838),(face(y)+.000,y,.832)] for y in(-.735,-.5,-.25,0,.25,.5,.735)],80,18,'DecorStrip')
    C.panel(to,c.dark,[[(face(y)+.012,y,.836),(face(y)+.014,y,.800)] for y in(-.735,-.4,0,.4,.735)],40,4,'VentBand')
    for z,mat in((.8335,c.satin),(.7985,c.satin)):T.ribbon(to,mat,[(Vector((face(y)-.008,y,z)),Vector((-1,0,0))) for y in np.linspace(-.725,.725,60)],.0026,.004,'Line')
    for z in(.809,.816,.823):T.ribbon(to,c.gloss,[(Vector((face(y)-.002,y,z)),Vector((-1,0,0))) for y in np.linspace(-.725,.725,60)],.0030,.010,'Slat')
    T.ribbon(to,c.ambient,[(Vector((face(y)-.0205,y,.8785)),Vector((-1,0,.2)).normalized()) for y in np.linspace(-.725,-.17,30)],.0022,.0015,'Ambient')
    for y,w in((-.61,.19),(-.115,.15),(.075,.15),(.63,.17)):C.slot_vent(to,c.hard,c.gloss,c.dark,(face(y)-.012,y,.816),w,.030,(0,0,0),2,c.satin)
    g=S.group(to,(face(0)-.016,-.018,.816));S.slab(g,c.gloss,S.rounded_outline(.070,.034,.004),.012,bevel=.001);S.slab(g,c.lit,[(-.0058,-.004),(.0058,-.004),(0,.0065)],.0006,at=(-.0065,0,.003),bevel=.0001,holes=([(-.0032,-.0024),(.0032,-.0024),(0,.0032)],))
    for a,t in((-.024,'P'),(.024,'MODE')):S.text(g,c.print,t,.0050,at=(-.0062,-a,.004),depth=.0002)
    C.panel(to,c.hard,[[(face(y)+.012,y,.796),(face(y)-.008,y,.784),(face(y)+.000,y,.70),(face(y)+.035,y,.60),(face(y)+.075,y,.52),(face(y)+.16,y,.46)] for y in(-.735,-.55,-.35,-.19)],36,40,'Glovebox');C.panel(to,c.hard,[[(face(y)+.012,y,.796),(face(y)-.004,y,.784),(face(y)+.010,y,.70),(face(y)+.050,y,.60),(face(y)+.10,y,.52),(face(y)+.18,y,.46)] for y in(.17,.35,.55,.735)],36,40,'KneePanel')
    for a,b in(((-.715,.772),(-.205,.772)),((-.715,.772),(-.715,.600)),((-.205,.772),(-.205,.600))):S.tube(to,c.dark,[(face(p[0])-.0065+(.784-p[1])*.10+max(0,.7-p[1])*.35,p[0],p[1]) for p in[(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t) for t in np.linspace(0,1,9)]],.0016,6,2)
    S.box(to,c.gloss,(face(-.46)-.012,-.46,.745),(.010,.075,.018),.003);C.key(to,c.hard,c.print,(.648,.62,.748),.034,.020,'START',(0,0,0))

def console(to,c):
    """Tray, gloss surround with the small gear lever, cup holders and arm rest."""
    for s in(-1,1):
        C.panel(to,c.hard,[[(x,s*.115,z),(x,s*.127,z-.010),(x,s*.132,z-.09),(x,s*.142,.36)] for x,z in((.66,.735),(.58,.690),(.45,.655),(.28,.630),(.05,.618),(-.30,.610))],50,20,'ConsoleSide',(0,s,.1))
    top=[(.66,.728),(.58,.685),(.45,.650),(.28,.626),(.05,.614),(-.30,.606)];z_at=lambda x:float(np.interp(-x,[-p[0] for p in top],[p[1] for p in top]))
    C.panel(to,c.hard,[[(x,s,z+.004*(1-abs(s)/.115)) for s in(-.117,-.06,0,.06,.117)] for x,z in top],50,10,'ConsoleTop',(0,0,1))
    flat=lambda pts,h,mat,name,b=.0012,holes=():N.flat_plate(to,mat,pts,h,z_at,name,b,holes)
    flat([(.40,-.090),(.40,.090),(.10,.100),(.10,-.100)],.008,c.gloss,'Surround',.003);flat([(.402,-.092),(.402,.092),(.098,.102),(.098,-.102)],.0035,c.satin,'SurroundEdge',.001)
    flat([(.300,-.030),(.300,.030),(.170,.030),(.170,-.030)],.0095,c.dark,'Gate',.001);lever=(.235,0,z_at(.235)+.010);S.box(to,c.leather,(lever[0],0,lever[2]+.016),(.030,.030,.032),.006,(0,-.12,0));S.box(to,c.gloss,(lever[0]-.004,0,lever[2]+.034),(.046,.040,.014),.005,(0,-.10,0));S.box(to,c.satin,(lever[0]-.004,0,lever[2]+.0275),(.047,.041,.002),.0008,(0,-.10,0))
    for k,t in enumerate('RNDS'):C.key(to,c.gloss,c.white if t!='D' else c.lit,(.292-k*.036,.048,z_at(.292-k*.036)+.0088),.012,.012,t,(0,math.pi/2,0),.0008,.0070)
    for k,(t,y) in enumerate((('START',-.062),('P',-.062),('(P)',-.062),('A',-.062))):x=.355-k*.062;C.key(to,c.gloss,c.print if k else c.lit,(x,y,z_at(x)+.0105),.030,.030,t,(0,math.pi/2,0),.003,.0060)
    for y in(-.050,.050):                                              # cup holders
        S.turned(to,c.dark,[(0,.070),(.036,.070),(.037,.0)],(-.005,y,z_at(0)+.004),(0,math.pi/2,0),40);S.ring(to,c.satin,(-.005,y,z_at(0)+.005),.038,.0022,(0,math.pi/2,0),48,8)
    rest=[[(x,(.088+.0*x)*math.copysign(abs(math.cos(a))**.35,math.cos(a)),z+h*math.copysign(abs(math.sin(a))**.45,math.sin(a))) for a in(math.tau*k/28 for k in range(28))] for x,z,h in((-.088,.708,.012),(-.095,.706,.030),(-.14,.704,.038),(-.30,.700,.040),(-.385,.696,.036),(-.395,.694,.016))];S.loft(to,c.leather,rest,'ArmRest',smooth=60.);S.box(to,c.hard,(-.24,0,.63),(.30,.17,.10),.012)
    for s in(-1,1):C.stitches(to,c.red,[(x,s*.080,.7335-.02*(-.1-x)) for x in np.linspace(-.12,-.37,20)],.008,.005,.0006)
    S.box(to,c.hard,(-.50,0,.52),(.26,.20,.22),.02)

def wheel(c):
    """Three spokes, flat bottom, touch pads, red insets."""
    root=S.top('SteeringWheel',WHEEL,(0,math.radians(TILT),0));M=kit.material;leather=M('WheelLeatherIn','leather',(.013,.0135,.0145),.42)
    C.rim(root,leather,c.red,.172,.0168,.17,.0045);g=S.group(root)
    pad=B.smooth_outline([(-.066,.036),(-.040,.056),(0,.060),(.040,.056),(.066,.036),(.070,.004),(.050,-.034),(.028,-.056),(0,-.060),(-.028,-.056),(-.050,-.034),(-.070,.004)],6);rows=[[(x,-a*q,b*q) for a,b in pad] for x,q in((.020,1.02),(-.004,1.),(-.013,.96),(-.019,.86),(-.0225,.60),(-.024,.30))];S.loft(root,leather,rows,'Airbag',smooth=60.)
    T.vw_badge(root,c.satin,c.gloss,(-.0235,0,.004),(-1,0,0),.0245,.004)
    for s in(-1,1):
        arm=[(s*q[0],q[1]) for q in((.058,.036),(.105,.030),(.152,.026),(.156,.008),(.150,-.020),(.110,-.030),(.066,-.026))];arm=arm if s>0 else arm[::-1];S.slab(root,c.satin,arm,.016,at=(.000,0,0),bevel=.003);inner=[(s*q[0],q[1]) for q in((.066,.0295),(.105,.0245),(.143,.021),(.146,.006),(.141,-.0145),(.108,-.0235),(.072,-.020))];inner=inner if s>0 else inner[::-1];S.slab(root,c.gloss,inner,.004,at=(-.0085,0,0),bevel=.0012)
        for u,w,t in((.082,.008,'+'),(.082,-.010,'-'),(.106,.004,'<'),(.128,.004,'>'),(.112,-.013,'OK'),(.112,.0165,'VIEW')):S.text(root,c.print,t,.0060 if len(t)<2 else .0040,at=(-.0108,-s*u,w),depth=.0002,name='Print')
        low=[(s*q[0],q[1]) for q in((.030,-.052),(.052,-.034),(.046,-.085),(.036,-.142),(.012,-.146),(.018,-.090))];low=low if s>0 else low[::-1];S.slab(root,c.satin,low,.014,at=(.001,0,0),bevel=.0025);red=[(s*q[0],q[1]) for q in((.0265,-.062),(.0305,-.060),(.0275,-.100),(.0205,-.137),(.0165,-.137),(.0215,-.098))];S.slab(root,c.piping,red if s>0 else red[::-1],.004,at=(-.007,0,0),bevel=.0008)
        S.slab(root,c.satin,[(s*a,b) for a,b in(((.128,.048),(.160,.062),(.150,.020),(.132,.012)) if s>0 else ((.132,.012),(.150,.020),(.160,.062),(.128,.048)))],.004,at=(.030,0,0),bevel=.001,name='Paddle');S.text(root,c.print,'+' if s>0 else '-',.010,at=(.0275,-s*.143,.040),depth=.0002,name='Print')
    S.slab(root,c.gloss,[(-.020,-.075),(.020,-.075),(.014,-.140),(-.014,-.140)],.010,at=(.004,0,0),bevel=.002);S.text(root,c.satin,'GTI',.0085,at=(-.0018,0,-.128),depth=.0014,wide=1.4,bold=.0004)
    S.turned(root,c.hard,[(.050,.020),(.056,.040),(.054,.12),(.050,.20)],seg=40,name='Shroud');return root

def build(body,m,whole,k):
    c=materials(m)
    for left in(True,False):seat(body,c,SEAT_Y if left else -SEAT_Y,left)
    dashboard(body,c);screens(body,c);console(body,c);N.doors(body,c,k,BELT,SPANS);N.column(body,c,WHEEL,TILT);N.rear_bench(body,c);N.roof_parts(body,c,m,whole,G,k);N.floor(body,c);N.tuck(body,k);root=wheel(c);M=kit.material
    outside={'WheelLeatherIn':M('WheelLeather','leather',(.013,.0135,.0145),.42),'SatinTrim':M('WheelSatin','metal',(.58,.59,.60),.26,1.),'PianoBlack':M('WheelGloss','plastic',(.004,.004,.005),.07),'RedPiping':M('WheelRed','leather',(.40,.010,.012),.45)};black=M('WheelBlack','plastic',(.016,.0165,.0175),.56);C.outside_copy(root,lambda n:outside.get(n,black),body)
    cockpit=S.top('Cockpit');S.box(cockpit,c.dark,(.9,0,.60),(.02,.02,.02),.001);return root
