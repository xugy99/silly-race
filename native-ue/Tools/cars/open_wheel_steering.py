"""Formula steering wheel with screen, shift lights, buttons, rotaries, paddles and gloved hands.

Built around its hub in the driver's view: u right, v up, w towards the driver. The game draws gear, speed
and lap data on the screen, and switches the three groups of shift lights with the engine speed.
"""
import math
import bmesh,bpy
from mathutils import Matrix
import kit
from open_wheel_geo import *

FACE=basis((0,0,0),(0,-1,0),(0,0,1))      # local u, v, w -> car axes
FRONT=.012;SCREEN_V=.036

def at(u,v,w=0.,turn=0.):return FACE@Matrix.Translation((u,v,w))@Matrix.Rotation(math.radians(turn),4,'Z')

def palette(tag,accent,glove,word):
    """tag keeps the copy for outside views apart, so the game can hide it from the driver."""
    m=lambda n,*a,**k:kit.material(tag+n,*a,**k);glow=1.1
    return {'carbon':m('WheelCarbon','carbon',(.02,.02,.021),.38,weave_mm=1.6),'grip':m('WheelGrip','rubber',(.028,.028,.030),.66),'black':m('WheelBlack','plastic',(.016,.016,.017),.42),'steel':m('WheelSteel','metal',(.42,.43,.45),.3,1.),'dark':m('WheelDark','metal',(.05,.05,.055),.36,1.),
        'white':m('WheelWhite','plastic',(.78,.78,.76),.4),'red':m('WheelRed','plastic',(.66,.018,.012),.36),'green':m('WheelGreen','plastic',(.03,.42,.06),.36),'blue':m('WheelBlue','plastic',(.012,.10,.55),.36),'yellow':m('WheelYellow','plastic',(.80,.50,.01),.36),'orange':m('WheelOrange','plastic',(.80,.16,.008),.36),'purple':m('WheelPurple','plastic',(.27,.03,.42),.36),'cyan':m('WheelCyan','plastic',(.02,.40,.55),.36),
        'glass':m('ScreenGlass','display',(.002,.0025,.003),.12,glow=.02),'lit':m('ScreenWhite','display',(.80,.86,.90),glow=glow),'lit_green':m('ScreenGreen','display',(.05,.85,.16),glow=glow),'lit_red':m('ScreenRed','display',(.95,.04,.03),glow=glow),'lit_cyan':m('ScreenCyan','display',(.05,.62,.95),glow=glow),'lit_yellow':m('ScreenYellow','display',(.95,.66,.03),glow=glow),'lit_purple':m('ScreenPurple','display',(.62,.10,.95),glow=glow),
        'led_off':m('LedOff','plastic',(.10,.10,.10),.2),
        **{f'shift{i+1}':m(n,'display',c,.12,glow=2.4) if not tag else m('LedOff','plastic',(.10,.10,.10),.2) for i,(n,c) in enumerate((('ShiftGreen',(.05,.85,.12)),('ShiftRed',(.95,.03,.02)),('ShiftBlue',(.06,.16,1.))))},'accent':m('WheelAccent','plastic',accent,.4),'glove':m('Glove','fabric',(.022,.022,.024),.82),'glove_accent':m('GloveAccent','fabric',glove,.8),'suit':m('Sleeve','fabric',glove,.86),'word':word}

def outline(points,n=160):return [(p.x,p.y) for p in curve([(u,v,0) for u,v in points],n,closed=True)]
def rounded(w,h,r,n=8,cu=0.,cv=0.):
    out=[]
    for sx,sy,a0 in((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)):
        for i in range(n+1):a=math.radians(a0+90*i/n);out.append((cu+sx*(w/2-r)+r*math.cos(a),cv+sy*(h/2-r)+r*math.sin(a)))
    return out

def turned(name,profile,m,into,u,v,n=32):
    """profile: (radius, w) from the centre outwards, seen from the driver."""
    o=lathe(name,profile[::-1],m,into,n=n,axis='Z');o.data.transform(at(u,v));return o
def screw(into,m,u,v,w=FRONT,r=.0028):
    turned('Screw',[(0,w-.0004),(r*.45,w-.0004),(r*.5,w+.0008),(r*.9,w+.0008),(r,w+.0002)],m['steel'],into,u,v,n=16)

def button(into,m,u,v,colour,label,w=FRONT,ink=None):
    turned('Bezel',[(.0076,w+.0022),(.0080,w+.0042),(.0094,w+.0042),(.0102,w+.0030),(.0104,w)],m['black'],into,u,v)
    turned('Cap',[(0,w+.0062),(.0050,w+.0061),(.0064,w+.0055),(.0071,w+.0040),(.0072,w+.001)],m[colour],into,u,v)
    if label:lettering('Label',label,.0062 if len(label)<3 else .0044,ink or (m['black'] if colour in('white','yellow','green','cyan','orange') else m['white']),into,at(u,v,w+.0063),depth=.0003,bold=.05)

def rotary(into,m,u,v,r=.0098,marks=12,point=30,w=FRONT):
    turned('RotaryBase',[(r+.0002,w+.0020),(r+.0016,w+.0018),(r+.0024,w)],m['black'],into,u,v)
    ring=[]
    for i in range(48):
        a=2*math.pi*i/48;k=r*(1. if i%4<2 else .94);ring.append((k*math.cos(a),k*math.sin(a)))
    plate('Knob',ring,.0075,m['black'],into,at(u,v,w+.0055),bevel=.0008)
    plate('KnobBar',rounded(r*.62,r*1.86,r*.2,4),.0085,m['black'],into,at(u,v,w+.0105,point),bevel=.0009)
    plate('Pointer',rounded(r*.16,r*.8,r*.07,3,cv=r*.46),.0006,m['white'],into,at(u,v,w+.0149,point),bevel=.0001)
    for i in range(marks):
        a=math.radians(-135+270*i/(marks-1));lettering('Mark',str(i+1),.0036,m['white'],into,at(u+math.sin(a)*(r+.0052),v+math.cos(a)*(r+.0052),w+.0001),depth=.0002,bold=.04)

def face(into,m,name):
    top=[(0,.0935),(.060,.0915),(.092,.083),(.106,.064),(.108,.040),(.101,.018),(.0965,-.010),(.0985,-.040),(.097,-.066),(.084,-.084),(.050,-.0895)];shape=outline([*top,(0,-.0905),*[(-u,v) for u,v in top[:0:-1]]]);window=rounded(.126,.071,.005,cv=SCREEN_V)
    plate('Plate',shape,.026,m['carbon'],into,at(0,0,-.001),bevel=.004,segments=4,holes=(window,))
    plate('Shroud',[(u*.93,v*.93) for u,v in shape],.020,m['black'],into,at(0,0,-.022),bevel=.005,segments=4)
    # Moulded frame around the screen, with an anti-glare lip above.
    plate('Frame',rounded(.134,.079,.008,cv=SCREEN_V),.004,m['black'],into,at(0,0,FRONT+.0006),bevel=.0012,holes=(rounded(.120,.065,.004,cv=SCREEN_V),))
    plate('Well',rounded(.127,.072,.005,cv=SCREEN_V),.0015,m['black'],into,at(0,0,-.0062));plate('Glass',rounded(.122,.067,.003,cv=SCREEN_V),.001,m['glass'],into,at(0,0,-.0046),bevel=.0002)
    for u in(-.0645,.0645):
        for v in(SCREEN_V-.036,SCREEN_V+.036):screw(into,m,u,v,FRONT+.0026,.0022)
    # Shift lights: green, red, blue like the real cars.
    for i in range(15):
        u=-.056+.008*i;c=('shift1','shift2','shift3')[i//5];turned('LedRim',[(.0024,FRONT+.0024),(.0033,FRONT+.0026),(.0035,FRONT)],m['black'],into,u,.0815,n=16);turned('Led',[(0,FRONT+.0034),(.0014,FRONT+.0031),(.0024,FRONT+.0022)],m[c],into,u,.0815,n=16)
    for i in range(3):
        for s,c in((-1,'lit_yellow'),(1,'lit_cyan')):turned('Led',[(0,FRONT+.0032),(.0014,FRONT+.0029),(.0024,FRONT+.002)],m['led_off'],into,s*.0715,.0225+.010*i,n=16)
    if name:lettering('Name',name,.0125,m['word'],into,at(0,-.0125,FRONT+.0002),depth=.0005,bold=.05,slant=.2,width=1.25,spacing=1.08)
    left=(('red','PIT',.073,.0845),('yellow','DRS',.0535,.0862),('green','OT',.034,.0862),('white','-1',-.010,.0815),('purple','PL',-.032,.0835),('cyan','DRK',-.054,.0835));right=(('orange','RCH',.073,.0845),('blue','OK',.0535,.0862),('white','N',.034,.0862),('white','+1',-.010,.0815),('green','BO',-.032,.0835),('yellow','RAD',-.054,.0835))
    for s,group in((-1,left),(1,right)):
        for c,label,v,u in group:button(into,m,s*u,v,c,label)
        for u,v in((.095,-.074),(.0995,.0155),(.050,-.0805),(.0675,-.0745)):screw(into,m,s*u,v)
        # Thumb wheels next to the grips.
        o=lathe('Thumb',[(.0100,-.0052),(.0112,-.0046),(.0112,.0046),(.0100,.0052)],m['black'],into,n=36,axis='X');o.data.transform(at(s*.0998,.0,FRONT-.0035)@Matrix.Rotation(0,4,'Z'))
        for i in range(18):
            a=2*math.pi*i/18;box('Knurl',(.0088,.0012,.0014),(0,.0112*math.cos(a),.0112*math.sin(a)),m['dark'],into,bevel=.0003,turn=(math.degrees(a),0,0),segments=1).data.transform(at(s*.0998,0,FRONT-.0035))
    rotary(into,m,-.049,-.040,point=35);rotary(into,m,.049,-.040,point=-60);rotary(into,m,-.030,-.0685,r=.0085,marks=10,point=-20);rotary(into,m,.030,-.0685,r=.0085,marks=10,point=70)
    # Central mode dial with a coloured ring.
    names=(('MODE','red'),('TYRE','orange'),('BBAL','yellow'),('DIFF','green'),('SOC','cyan'),('PU','blue'),('MIX','purple'),('INFO','white'),('ALARM','white'));k=len(names)
    for i,(label,c) in enumerate(names):
        a0,a1=2*math.pi*(i-.47)/k,2*math.pi*(i+.47)/k;arc=[(math.sin(lerp(a0,a1,t/8)),math.cos(lerp(a0,a1,t/8))) for t in range(9)];plate('Segment',[(x*.0212,y*.0212) for x,y in arc]+[(x*.0128,y*.0128) for x,y in arc[::-1]],.0008,m[c],into,at(0,-.040,FRONT+.0004),bevel=.0001,segments=1)
        a=2*math.pi*i/k;flip=180 if math.cos(a)<-.2 else 0;lettering('Mode',label,.0036,m['black'] if c not in('red','blue','purple') else m['white'],into,at(math.sin(a)*.0172,-.040+math.cos(a)*.0172,FRONT+.0009,-math.degrees(a)+flip),depth=.0002,bold=.05)
    ring=[(.0118*(1 if i%4<2 else .95)*math.cos(2*math.pi*i/64),.0118*(1 if i%4<2 else .95)*math.sin(2*math.pi*i/64)) for i in range(64)];plate('Dial',ring,.010,m['black'],into,at(0,-.040,FRONT+.005),bevel=.001);plate('DialBar',rounded(.0074,.0222,.0024,4),.009,m['black'],into,at(0,-.040,FRONT+.0125,-40),bevel=.001);plate('DialMark',rounded(.0016,.009,.0007,3,cv=.0055),.0006,m['red'],into,at(0,-.040,FRONT+.0171,-40),bevel=.0001)

def screen(into,m):
    """Lines and labels only. The game writes the live values into the gaps (see readouts)."""
    w=-.0036;put=lambda words,c,u,v:lettering('Read',words,.0036,m[c],into,at(u,v,w),depth=.0001,bold=.02)
    bar=lambda u,v,a,b,c:plate('Bar',rounded(a,b,min(a,b)*.2,2,u,v),.0001,m[c],into,at(0,0,w),bevel=0.)
    for v in(.0215,.0505):bar(0,v,.116,.0004,'lit_cyan')
    for u in(-.0195,.0195):
        for v in(.0600,.0120):bar(u,v,.0004,.013,'lit_cyan')
    for u,top,low in((-.039,'LAST','BEST'),(0,'LAP','RPM'),(.039,'DELTA','PLACE')):put(top,'lit_cyan',u,.0650);put(low,'lit_yellow',u,.0165)
    put('GEAR','lit_cyan',-.045,.0360);put('SPEED','lit_cyan',.045,.0360)

def readouts():
    """Live values on the wheel, in the wheel's own centimetres."""
    line=lambda shows,u,v,size:{'shows':shows,'on_wheel':True,'at':[.30,u*100,v*100],'pitch':0.,'yaw':0.,'size':size}
    return [line('gear',-.022,.0362,2.9),line('speed',.018,.0362,2.3),line('last',-.039,.0575,.86),line('lap',0,.0575,.95),line('delta',.039,.0575,.86),line('best',-.039,.0085,.86),line('rpm',0,.0085,.95),line('place',.039,.0085,.95)]

def grips(into,m):
    for s in(-1,1):
        path=curve([(s*.094,.071,-.004),(s*.118,.064,-.004),(s*.136,.040,-.002),(s*.1425,.006,0),(s*.139,-.030,0),(s*.126,-.060,-.002),(s*.104,-.078,-.004),(s*.088,-.081,-.004)],64);bulge=lambda t:1+.16*math.exp(-((t-.36)/.10)**2)+.10*math.exp(-((t-.62)/.12)**2)-.10*smoothstep(.93,1,t)-.14*(1-smoothstep(0,.07,t))
        o=tube('Grip',[FACE@p for p in path],bulge,m['grip'],into,section=[(a,b) for a,b in circle(28,.0150,.0172,2.3)],up=(1,0,0));o.data.shade_smooth()
        seam=[FACE@(p+V((s*-.0138*(1 if .1<i/63<.9 else .9),0,.004))) for i,p in enumerate(path) if 6<i<56];tube('Seam',seam,.0009,m['dark'],into,sides=6)
        for i in range(24):
            p=path[10+int(i*1.75)];box('Pore',(.0016,.0060,.0010),FACE@(p+V((s*.004,0,.0168))),m['black'],into,bevel=.0004,turn=(0,0,0),segments=1)
        # Paddles: gear shift above, clutch below, each a thin carbon blade on a metal arm.
        plate('Shift',outline([(s*.060,.046),(s*.098,.052),(s*.128,.044),(s*.137,.024),(s*.130,.004),(s*.100,-.002),(s*.062,.010)],60),.0030,m['carbon'],into,at(0,0,-.047),bevel=.0012);plate('Clutch',outline([(s*.060,-.018),(s*.100,-.018),(s*.126,-.030),(s*.128,-.050),(s*.108,-.062),(s*.066,-.050)],60),.0030,m['carbon'],into,at(0,0,-.052),bevel=.0012)
        for v in(.028,-.036):plate('Arm',rounded(.052,.016,.004,4,s*.050,v),.006,m['dark'],into,at(0,0,-.043),bevel=.0015)

def hub(into,m):
    turned('Hub',[(.0,-.034),(.030,-.034),(.034,-.038),(.034,-.058),(.030,-.062),(.024,-.064),(.024,-.110)],m['dark'],into,0,0,n=64);turned('Collar',[(.0345,-.044),(.0395,-.045),(.0395,-.053),(.0345,-.054)],m['steel'],into,0,0,n=64)
    for i in range(6):a=math.pi*i/3;screw(into,m,.027*math.cos(a),.027*math.sin(a),-.033)

def _blob(name,limbs,mat,into,voxel=.0022,smooth=10):
    """Union of round limbs [(point, radius), ...] melted into one soft skin."""
    b=bmesh.new()
    for limb in limbs:
        for (p,r),(q,s) in zip(limb,limb[1:]):
            n=max(2,int((q-p).length/min(r,s)*3))
            for i in range(n+1):t=i/n;bmesh.ops.create_icosphere(b,subdivisions=2,radius=lerp(r,s,t),matrix=Matrix.Translation(p.lerp(q,t)))
    o=from_bmesh(name,b,mat,into,angle=80);r=o.modifiers.new('Remesh','REMESH');r.mode='VOXEL';r.voxel_size=voxel;r.use_smooth_shade=True;k=o.modifiers.new('Smooth','SMOOTH');k.iterations=smooth;k.factor=.6;apply(o);o.data.shade_smooth();return o

def hand(into,m,s,sleeve=True):
    """Racing glove around one grip, with cuff and sleeve. Given as (outwards, up, towards the driver) in metres."""
    q=lambda a,v,w:FACE@V((s*a,v,w));limbs=[]
    palm=[(q(.160,.030,.010),.0165),(q(.1645,.006,.012),.019),(q(.162,-.020,.014),.0185),(q(.158,-.040,.018),.018)];limbs+=[palm,[(q(.150,-.034,.024),.016),(q(.146,-.010,.022),.014)]]
    for v,curl,r in((.040,.0,.0098),(.0195,.003,.0103),(-.0015,.002,.0100),(-.0215,-.002,.0092)):limbs.append([(q(.166,v,.008),r*1.12),(q(.1745+curl,v+.002,-.012),r*1.06),(q(.163+curl,v+.003,-.033),r),(q(.143,v+.002,-.037),r*.95),(q(.127,v,-.029),r*.9)])
    limbs.append([(q(.156,-.018,.026),.0145),(q(.146,.010,.031),.0128),(q(.130,.034,.029),.0112),(q(.117,.047,.022),.0098)])
    limbs.append([(q(.158,-.040,.018),.0195),(q(.162,-.062,.034),.0215),(q(.168,-.082,.058),.0245)])
    o=_blob('Glove',limbs,m['glove'],into);crease(o,.0011,.018);local=FACE@Matrix.Diagonal((s,1,1,1))
    # Clean colour borders: cut the skin along planes first, then colour each side.
    panels=(((.1655,0,0),(1,0,0)),((0,0,-.002),(0,0,1)),((0,-.030,0),(0,1,0)),((0,-.056,.030),(0,1,.62)))
    split(o,[(local@V(p),(local.to_3x3()@V(n))) for p,n in panels]);inv=local.inverted()
    def accent(c):a,v,w=inv@c;return v+.62*(w-.030)<-.056 or (a>.1655 and w>-.002 and v>-.030)
    recolour(o,m['glove_accent'],accent);seams(o,.00055,m['suit'],into)
    if not sleeve:return
    tube('Cuff',curve([q(.1655,-.070,.044),q(.169,-.084,.060)],8),1,m['glove'],into,section=circle(32,.0272,.0282),up=(1,0,0))
    path=curve([q(.1675,-.078,.053),q(.178,-.112,.110),q(.195,-.150,.185),q(.215,-.185,.290),q(.225,-.20,.40)],110)
    def width(t):return .029+.020*t+.0008*math.sin(t*37)*math.sin(t*9+1)+.0005*math.sin(t*61+2)*(1-t)
    crease(tube('Sleeve',path,width,m['suit'],into,section=circle(48,1.,1.08),up=(1,0,0)),.004,.03)

def steering_wheel(into,m,name='',hands=True):
    """hands=False leaves the wheel alone, for a car shown without a driver."""
    face(into,m,name);screen(into,m);grips(into,m);hub(into,m)
    if hands:
        for s in(-1,1):hand(into,m,s)
