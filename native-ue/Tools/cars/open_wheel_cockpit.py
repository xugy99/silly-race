"""Inside of a formula car: carbon tub, dash bulkhead, headrest, belts and, for outside views, the driver.

Both open-wheel cars share these places: hub of the steering wheel at HUB, driver's eye at EYE.
"""
import math
import bpy
import kit
from open_wheel_geo import *
from open_wheel_steering import _blob,palette,readouts,steering_wheel,rounded

HUB=(.600,0,.600);TILT=17.;EYE=(.135,0,.805);PITCH=-7.;FOV=80.
OUTSIDE='Out'              # material prefix of everything the driver must not see

def rig(**extra):return {'eye':[EYE[0]*100,0,EYE[2]*100],'eye_pitch':PITCH,'eye_fov':FOV,'steering_wheel_ratio':4.,'steering_wheel_tilt':-TILT,'readouts':readouts(),**extra}

def hidden():
    """Names of every material that must vanish in the driver's own view."""
    return sorted(m.name for m in bpy.data.materials if m.name.startswith(OUTSIDE))

def fittings(accent,tag=''):
    m=lambda n,*a,**k:kit.material(tag+n,*a,**k)
    return {'carbon':m('TubCarbon','carbon',(.02,.02,.021),.6,weave_mm=2.4),'gloss':m('TrimCarbon','carbon',(.02,.02,.021),.3),'pad':m('PadLeather','leather',(.020,.020,.022),.62),'accent':m('PadAccent','leather',accent,.6),'belt':m('Belt','fabric',(.018,.018,.020),.75,weave_mm=1.2),'belt_edge':m('BeltEdge','fabric',accent,.75),'steel':m('CockpitSteel','metal',(.46,.47,.49),.28,1.),'dark':m('CockpitDark','metal',(.06,.06,.065),.4,1.),'black':m('CockpitBlack','plastic',(.018,.018,.019),.5),'loom':m('Loom','rubber',(.02,.02,.022),.55),
        'red':m('CockpitRed','plastic',(.62,.02,.012),.4),'yellow':m('CockpitYellow','plastic',(.80,.50,.01),.4),'white':m('CockpitWhite','plastic',(.76,.76,.74),.45),'gold':m('HeatFoil','metal',(.72,.46,.14),.32,1.)}

def tub(into,m,width,rim,floor=.215,front=1.12,back=-.10):
    """Open shell under the cockpit rim. width(x) and rim(x) give its half width and height."""
    rows=[]
    for i in range(41):
        x=lerp(back,front,i/40);w,z=width(x),rim(x);f=lerp(floor,.33,smoothstep(.55,1.1,x));r=.09
        half=[(w,z),(w+.004,z-.02),(w+.006,lerp(z,f,.35)),(w+.002,lerp(z,f,.7)),(w-.012,f+r),(w-.035,f+r*.42),(w-r,f+.008),(w*.35,f)];rows.append([V((x,y,h)) for y,h in half]+[V((x,-y,h)) for y,h in half[::-1]])
    o=grid('Tub',rows,m['carbon'],into,flip=False,angle=70);subdivide(o,1);apply(o);o.data.flip_normals()
    # Bulkhead in front of the feet and seat back behind the driver.
    grid('Bulkhead',[[V((front-.002,y,z)) for y in(-.16,0,.16)] for z in(.2,.4,.58)],m['carbon'],into,flip=True)
    seat=[]
    for i in range(17):
        t=i/16;z=lerp(.23,.70,t);x=lerp(.16,-.075,smoothstep(0,.95,t)) ;seat.append([V((x+.09*(abs(y)/.21)**3,y*(1-.10*t),z)) for y in(-.225,-.19,-.14,-.07,0,.07,.14,.19,.225)])
    s=grid('Seat',seat,m['pad'],into,flip=True);subdivide(s,2);apply(s)

def dash(into,m):
    """What the driver sees behind the wheel: column, crash roll, loom and instruments under the cowl."""
    column=[V((HUB[0]+.02+i*.045*math.cos(math.radians(TILT)),0,HUB[2]-.006-i*.045*math.sin(math.radians(TILT)))) for i in range(11)];tube('Column',column,.0215,m['dark'],into,sides=32);tube('Boot',column[4:7],lambda t:.034-.004*abs(math.sin(t*math.pi*5)),m['loom'],into,sides=32)
    box('Rack',(.13,.19,.060),(1.00,0,.49),m['dark'],into,bevel=.010);box('Beam',(.040,.38,.050),(.82,0,.585),m['gloss'],into,bevel=.012)
    for s in(-1,1):
        box('Bracket',(.05,.012,.09),(.80,s*.075,.56),m['steel'],into,bevel=.003);box('Module',(.10,.075,.050),(.83,s*.145,.625),m['black'],into,bevel=.006)
        for i in range(3):lathe('Connector',[(.0,.030),(.0085,.030),(.0095,.027),(.0095,.012),(.0115,.010),(.0115,0)],m['steel'],into,n=24,axis='X',at=(.776,s*(.120+i*.022),.627)).data.transform(Matrix.Translation((0,0,0)))
        for k in range(4):
            y=s*(.112+.017*k);tube('Wire',curve([(.782,y,.622),(.755,y+s*.012,.600),(.772,y*.8+s*.03,.545),(.86,s*.17,.47)],28),.0036-.0004*k,m['loom'] if k%2 else m['accent'],into,sides=10)
    lettering('Warn','HIGH VOLTAGE',.0085,m['yellow'],into,basis((.7615,0,.606),(0,-1,0),(0,0,1)),bold=.04);tube('Hose',curve([(.70,.10,.56),(.64,.17,.52),(.50,.20,.50),(.30,.205,.52),(.10,.19,.60)],50),.0062,m['loom'],into,sides=14)

def sides(into,m,width):
    """Knee and elbow pads, switches and labels on the tub walls."""
    for s in(-1,1):
        rows=[]
        for i in range(25):
            t=i/24;x=lerp(.22,.72,t);h=.062*min(1,math.sin(math.pi*min(1,max(0,t*.94+.03)))**.4);e=.022*min(1,math.sin(math.pi*(t*.96+.02))**.3);w=width(x);rows.append([V((x,s*(w-e*k),.53+h*j)) for j,k in((-1,0),(-.92,.75),(-.6,1),(0,1.06),(.6,1),(.92,.75),(1,0))])
        p=grid('KneePad',rows,m['pad'],into,flip=s>0);subdivide(p,1);apply(p)
        y=lambda x:s*(width(x)-.004);b=lambda x,z:basis((x,y(x),z),(s,0,0),(0,0,1))
        plate('Panel',rounded(.13,.052,.008),.006,m['black'],into,b(.50,.632),bevel=.0015)
        for i,(c,t) in enumerate((('red','FIRE'),('yellow','RADIO'),('white','PUMP')) if s>0 else (('white','MASTER'),('red','KILL'),('yellow','ERS'))):
            x=.50+s*(-.040+.040*i)
            for r,h,k in((.0085,.0055,'steel'),(.0062,.013,c)):
                o=lathe('Switch',[(0,h),(r*.86,h),(r,h-.0012),(r,0)][::-1],m[k],into,n=24,axis='Z');o.data.transform(b(x,.636)@Matrix.Translation((0,0,.003)))
            lettering('Tag',t,.0050,m['white'],into,b(x,.616)@Matrix.Translation((0,0,.0032)),bold=.03)
        for i in range(7):o=lathe('Bolt',[(0,.0022),(.0030,.0022),(.0042,.0012),(.0044,0)][::-1],m['steel'],into,n=16,axis='Z');o.data.transform(b(.16+.10*i,.655))

def belts(into,m,worn=False):
    """Six-point harness lying on the seat, or on the driver when worn."""
    lift=.10 if worn else .0
    def strap(name,pts,width=.044):
        p=curve(pts,48);rows=[]
        for q,(t,sv,u) in zip(p,frames(p,up=(1,0,.3))):rows.append([q+sv*(a*width/2)+u*(.0012*c) for a,c in((-1,-1),(-.96,1),(0,1.3),(.96,1),(1,-1))])
        return grid(name,rows,m['belt'],into,angle=60)
    c=V((.215+lift*.72,0,.315+lift*.25))
    for s in(-1,1):
        strap('Shoulder',[(-.075+lift*.35,s*.075,.695),(-.02+lift*.9,s*.075,.65),(.075+lift,s*.062,.50),(.15+lift*.8,s*.045,.39),c+V((-.018,s*.016,.018))]);strap('Lap',[(.16,s*.205,.245),(.19+lift*.4,s*.13,.285+lift*.3),c+V((.004,s*.03,-.004))]);strap('Crotch',[(.36,s*.035,.225),(.30+lift*.2,s*.030,.25+lift*.2),c+V((.02,s*.012,-.02))],.030)
        box('Adjuster',(.012,.054,.030),(.105+lift*.95,s*.055,.452),m['steel'],into,bevel=.003,turn=(0,38,0))
    o=lathe('Buckle',[(0,.020),(.018,.020),(.022,.017),(.026,.012),(.030,.010),(.031,0)][::-1],m['steel'],into,n=48,axis='Z');o.data.transform(Matrix.Translation(c)@Matrix.Rotation(math.radians(58),4,'Y'))

def rest(into,m):
    """Horseshoe head surround: tall behind the helmet, low along the sides."""
    line=curve([(.50,.215,.640),(.34,.212,.655),(.18,.205,.700),(.06,.185,.735),(-.045,.12,.760),(-.075,0,.765),(-.045,-.12,.760),(.06,-.185,.735),(.18,-.205,.700),(.34,-.212,.655),(.50,-.215,.640)],90);rows=[]
    for i,(p,(t,sv,u)) in enumerate(zip(line,frames(line))):
        k=i/(len(line)-1);back=math.exp(-((k-.5)/.20)**2);h=.030+.032*back;w=.030+.022*back;end=min(1,min(k,1-k)/.03);end=math.sqrt(max(0,1-(1-end)**2))*.92+.08
        rows.append([p+sv*(a*w*end)+u*(b*h*end) for a,b in circle(20,1,1,3.2)])
    o=grid('HeadRest',rows,m['pad'],into,around=True,caps=True,flip=False,angle=60)
    for s in(-1,1):tube('Piping',[p+V((0,0,.031+.030*math.exp(-((i/89-.5)/.20)**2)))+(V((0,0,0))) for i,p in enumerate(line)][3:-3],.0022,m['accent'],into,sides=8) if s>0 else None

def driver(into,accent,helmet,stripe=(.82,.82,.80),visor_tint=(.012,.014,.02),number=''):
    """Seated driver for outside views. Every material carries the OUTSIDE prefix."""
    n=lambda name,*a,**k:kit.material(OUTSIDE+name,*a,**k);suit=n('Suit','fabric',accent,.85);dark=n('SuitDark','fabric',(.02,.02,.022),.85);shell=n('Helmet','paint',helmet,.28,flake=.3);trim=n('HelmetTrim','paint',(.015,.015,.017),.3);visor=n('Visor','chrome',visor_tint,.06);metal=n('HelmetMetal','metal',(.4,.4,.42),.3,1.);white=n('HelmetStripe','paint',stripe,.3)
    o=_blob('Torso',[[(V((.05,0,.32)),.13),(V((.055,0,.45)),.140),(V((.040,0,.56)),.128),(V((.02,0,.63)),.09)],[(V((.03,.13,.575)),.075),(V((.03,-.13,.575)),.075)]]+[[(V((.03,s*.165,.57)),.066),(V((.16,s*.215,.49)),.055),(V((.27,s*.225,.45)),.050),(V((.40,s*.19,.50)),.042),(V((.52,s*.165,.555)),.034)] for s in(-1,1)]+[[(V((.12,s*.09,.33)),.09),(V((.45,s*.11,.42)),.075),(V((.75,s*.09,.36)),.055)] for s in(-1,1)],suit,into,voxel=.0075,smooth=6);crease(o,.012,.06);decimate(o,.45)
    recolour(split(o,[((0,.105,0),(0,1,0)),((0,-.105,0),(0,1,0))]),dark,lambda c:abs(c.y)<.105 and c.x<.35)
    # Helmet: egg-shaped shell with visor port, chin bar, vents and rear spoiler.
    C=V((.055,0,.790))
    def skin(a,b,k=1.):
        """a: around from the nose (0) to the back (pi), b: up from the equator."""
        c=math.cos(b);x=math.cos(a)*c;y=math.sin(a)*c;z=math.sin(b);front=max(0,x);L=.140+.012*front*max(0,-z*1.6+.2);low=1-.10*max(0,-z)**2
        return C+V((x*L*low,y*.1165*low*(1-.05*front),z*(.128 if z>0 else .118)))*k
    rows=[[skin(2*math.pi*j/96,math.pi*(-.36+.86*i/60)) for j in range(96)] for i in range(61)];h=grid('Shell',rows,shell,into,around=True,flip=False,angle=80);weld(h,80);h.data.shade_smooth()
    port=lambda a,b:abs(a)<1.18 and -.30-.10*math.cos(a)<b<.34
    vis=[[skin(lerp(-1.22,1.22,j/48),lerp(-.33-.09*math.cos(lerp(-1.22,1.22,j/48)),.36,i/14),1.018) for j in range(49)] for i in range(15)];thicken(grid('VisorPlate',vis,visor,into,flip=False,angle=80),.003)
    for b0,b1,mat in((.40,.47,trim),(-.52,-.45,trim),(.80,.92,white)):grid('Stripe',[[skin(2*math.pi*j/96,lerp(b0,b1,i/3),1.004) for j in range(96)] for i in range(4)],mat,into,around=True,angle=80)
    grid('Crown',[[skin(0. if t<math.pi/2 else math.pi,t if t<math.pi/2 else math.pi-t,1.010)+V((0,y,-abs(y)*.09)) for y in(-.024,-.012,0,.012,.024)] for t in [lerp(.50,2.75,i/60) for i in range(61)]],white,into,flip=True,angle=80)
    for s in(-1,1):o=lathe('Pivot',[(0,.007),(.013,.007),(.016,.004),(.016,0)][::-1],metal,into,n=28,axis='Z');o.data.transform(basis(skin(s*1.27,.03,1.01),(s*1,0,0),(0,0,1)))
    for y in(-.028,.028):box('Vent',(.030,.020,.008),(C.x+.075,y,C.z+.112),trim,into,bevel=.003,turn=(0,32,0))
    box('Spoiler',(.045,.15,.006),(C.x-.135,0,C.z+.035),trim,into,bevel=.0025,turn=(0,-24,0),taper=(1,.8));box('Hans',(.060,.24,.022),(-.03,0,.662),trim,into,bevel=.009,turn=(0,20,0))
    if number:
        mark=lettering('Number',number,.066,trim,into,basis(C+V((-.030,0,.16)),(0,-1,0),(1,0,0)),bold=.012,spacing=1.08);bpy.context.view_layer.update();Skin(h).decal(mark,(0,0,-1),lift=.0036)
    belts(into,fittings(accent,OUTSIDE),worn=True)

def show(folder,samples=24):
    """Outside stills with the driver, then the driver's own view without him."""
    out=[o for o in bpy.data.objects if o.type=='MESH' and any(m.name.startswith(OUTSIDE) for m in o.data.materials)];inner=[o for n in('SteeringWheel','Cockpit') for o in bpy.data.objects[n].children_recursive];E=Vector(EYE);a=math.radians(PITCH)
    for o in inner:o.hide_render=True
    kit.preview(folder,size=(1200,675),samples=samples,views=('front','rear','side'),interior=[('driver',(1.5,.75,1.25),(.25,0,.72),50),('above',(.0,.35,1.7),(.35,0,.6),40),('mirror',(-.3,.95,1.0),(.62,.55,.78),50)])
    for o in inner:o.hide_render=False
    for o in out:o.hide_render=True
    kit.preview(folder,size=(1200,675),samples=samples,views=(),interior=[('cockpit',E,E+Vector((math.cos(a),0,math.sin(a))),18/math.tan(math.radians(FOV/2)))])
    for o in out:o.hide_render=False
