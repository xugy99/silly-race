"""Parts both pig racers share: yoke, dash, tub, turbine pods, fender wells, floor and lights."""
import math
from mathutils import Euler,Matrix,Vector
from hero_shapes import *
import kit
import hero_pig as P

def turned(at,tilt):return Matrix.Translation(at)@Matrix.Rotation(tilt,4,'Y')
def move(objects,m):
    for o in objects:o.data.transform(m)
READOUT=math.radians(31.5)
def yoke(parent,at,tilt,m,glow,screen,pilot_colours,hands=True):
    """Two-handled racing yoke built around its hub; the turning axis is X. Returns the parts so a caller can move them."""
    before=set(bpy.data.objects);T=m
    box('YokeHub',(.045,.15,.060),(0,0,-.022),T['black'],parent,None,.016);box('YokeFace',(.006,.132,.044),(-.025,0,-.024),T['gloss'],parent,None,.010)
    n=Vector((-math.cos(READOUT),0,math.sin(READOUT)));c=Vector((-.0015,0,.035));t=Euler((0,READOUT,0))   # the game writes gear and speed at c, facing n
    box('YokePod',(.030,.142,.060),c-n*.0185,T['black'],parent,t,.010);box('YokeGlass',(.003,.122,.042),c-n*.0045,T['gloss'],parent,t,.004);box('YokeScreen',(.001,.108,.030),c-n*.0024,screen,parent,t,0)
    for s in (1,-1):box('YokeBar',(.001,.0035,.024),c-n*.0017+Vector((0,s*.0485,0)),glow,parent,t,0)
    for i,y in enumerate((-.045,-.0225,0,.0225,.045)):lathe(f'YokeButton{i}',[(0,.006),(.006,.006),(.0075,.003),(.0075,-.002)],[T['tail'] if i==2 else T['steel']],parent,(-.028,y,-.026),(-1,0,0),20)
    lathe('YokeColumn',[(.028,0),(.022,.05),(.022,.11),(.030,.115),(.030,.135),(.0,.137)],[T['dark_steel']],parent,(.02,0,0),(1,0,0),32)
    for s in (1,-1):
        skin('YokeArm',[[Vector((x+a,s*y,z+b)) for a,b in ((-.013,-.022),(.013,-.022),(.013,.022),(-.013,.022))] for x,y,z in ((0,.055,0),(-.004,.10,-.006),(-.006,.142,-.004))],[T['carbon']],parent,levels=2)
        path=[(-.012,s*.112,-.088),(-.010,s*.148,-.066),(-.006,s*.160,0),(-.002,s*.156,.062),(.004,s*.136,.098)];tube('YokeGrip',path,[.014,.019,.0215,.020,.013],T['leather'],parent,20)
        tube('YokeLight',[(x-.020,y+s*.004,z) for x,y,z in path[1:4]],.0032,glow,parent,8);lathe('YokeCap',[(0,.012),(.014,.010),(.017,0),(.015,-.012)],[T['steel']],parent,(.007,s*.128,.107),(.1,-s*.45,1),32)
        box('YokePaddle',(.004,.055,.030),(.030,s*.085,.030),T['steel'],parent,None,.002)
        if hands:P.glove(parent,(-.006,s*.158,.0),(.0,-s*.05,1),(-.75,s*.70,0),pilot_colours,s)
    return [o for o in bpy.data.objects if o not in before]
def wrist(at,tilt,s,reach=.075):
    """Where a sleeve meets the glove on the yoke."""
    return turned(at,tilt)@Vector((-.006-reach*.86,s*(.158+reach*.62),-.030))

def tub(half,x0,x1,floor,top,mat):
    """Rounded cutter that hollows out the cockpit."""
    rows=[]
    for z,k in ((floor,.80),(floor+.05,.93),(floor+.2,1.),(top,1.06)):
        c=(x0+x1)/2;a=(x1-x0)/2*k;b=half*k;rows.append([Vector((c+a*math.copysign(abs(math.cos(t))**.62,math.cos(t)),b*math.copysign(abs(math.sin(t))**.62,math.sin(t)),z)) for t in (TAU*i/40 for i in range(40))])
    return skin('Tub',rows,[mat],levels=1)
def drum(at,radius,y0,y1,mat):
    """Wheel-well cutter, open to the outside."""
    x,_,z=at;return lathe('Well',[(0,y0),(radius*.93,y0),(radius,y0+radius*.07),(radius,y1),(0,y1)],[mat],None,(x,0,z),(0,1,0),96)
def well(o,at,radius,y0,y1,mats,bead=.008):
    c=drum(at,radius,y0,y1,mats['black']);return carve(o,[c],mats['black'],bead)
def fangs(parent,points,mat,length=.10,thick=.020,lean=(.5,0,-1)):
    """Curved steel teeth hanging in an intake."""
    for i,p in enumerate(points):
        p=Vector(p);d=Vector(lean).normalized();b=Vector((-.35,0,-.1));tube('Fang',[p,p+d*length*.5-b*.02,p+d*length+b*length*.28],[thick,thick*.78,.002],mat,parent,16)
def grille(parent,at,size,mat,turn=None,pitch=.016,thick=.0022):
    """Crossed wire mesh filling an oval, centred on at, facing +X before the turn."""
    w,h=size;R=turn.to_matrix().to_4x4() if turn else Matrix();M=Matrix.Translation(at)@R;made=[]
    n=int((w+h)/pitch)
    for s in (1,-1):
        for i in range(n):
            c=(i-n/2)*pitch;A,B=4/w**2+4/h**2,8*s*c/h**2;D=B*B-4*A*(4*c*c/h**2-1)
            if D<=0:continue
            lo,hi=(-B-D**.5)/(2*A),(-B+D**.5)/(2*A)
            made.append(tube('Mesh',[(0,lo,s*lo+c),(0,hi,s*hi+c)],thick,mat,parent,5))
    move(made,M);return made

def turbine(parent,at,r,length,mats,shell,ring,glow,side,blades=13):
    """Jet pod: lip, spinning-look fan, ribbed body, glowing core at the back."""
    c=Vector(at);ax=(1,0,0);a=length*.5
    lathe('PodShell',[(r*.86,a-.05),(r*.90,a-.012),(r*.95,a),(r*1.0,a-.012),(r*1.05,a-.07),(r*1.09,a*.35),(r*1.05,-a*.25),(r*.93,-a*.68),(r*.88,-a*.70)],[shell],parent,c,ax,96)
    lathe('PodRing',[(r*1.06,a*.40),(r*1.115,a*.37),(r*1.115,a*.27),(r*1.07,a*.24)],[ring],parent,c,ax,96)
    duct=lathe('PodInner',[(r*.87,a-.03),(r*.80,a*.5),(r*.80,a*.1),(0,a*.1)],[mats['black']],parent,c,ax,64);duct.data.flip_normals();duct['faces']='set'   # seen from inside
    lathe('PodNose',[(0,a*.80),(r*.10,a*.76),(r*.20,a*.62),(r*.25,a*.42),(r*.25,a*.2)],[mats['steel']],parent,c,ax,48);lathe('PodGlow',[(r*.70,a*.30),(r*.78,a*.34),(r*.795,a*.28),(r*.70,a*.26)],[glow],parent,c,ax,96)
    for k in range(blades):
        t=TAU*k/blades;rows=[]
        for q,h in ((.22,.35),(.5,.20),(.79,.05)):
            d=Vector((0,math.cos(t+q*.5),math.sin(t+q*.5)));s=Vector((0,-math.sin(t+q*.5),math.cos(t+q*.5)));w=r*(.10+.13*q);u=Vector((1,0,0));base=c+u*a*.42+d*r*q;rows.append([base+s*w+u*h*w*1.2,base+u*.004,base-s*w-u*h*w*1.2,base-u*.004])
        skin('PodBlade',rows,[mats['steel']],parent,levels=1)
    lathe('Nozzle',[(r*.92,-a*.62),(r*.90,-a*.80),(r*.76,-a*1.0),(r*.71,-a*1.0),(r*.74,-a*.75),(r*.60,-a*.70)],[mats['dark_steel']],parent,c,ax,64);lathe('NozzleCore',[(0,-a*.86),(r*.30,-a*.82),(r*.55,-a*.72),(r*.74,-a*.72)],[glow],parent,c,ax,64)
    for k in range(18):
        t=TAU*k/18;d=Vector((0,math.cos(t),math.sin(t)));box('Petal',(a*.24,.012,r*.20),c+Vector((-a*.88,0,0))+d*r*.845,mats['steel'],parent,Euler((t-math.pi/2,0,0)),.003,1)
def blade(parent,name,outline,thick,mat,origin,along,up,bevel=.006,round=0):
    """Flat fin: outline (u,v) is mapped to origin + along*u + up*v."""
    o,a,b=Vector(origin),Vector(along),Vector(up);n=a.cross(b).normalized();return slab(name,outline,thick,mat,parent,lambda x,y,z:o+a*x+b*y+n*z,bevel,round)
def floor(parent,outline,z,mat,thick=.014):return slab('Floor',outline,thick,mat,parent,lambda x,y,q:(x,y,z+q),.004)
def wishbones(parent,x,y0,y1,z,mat,spring=None):
    for s in (1,-1):
        for h in (.055,-.055):
            for d in (.17,-.17):tube('Wishbone',[(x+d,s*y0,z+h*1.2),(x,s*y1,z+h)],.013,mat,parent,10,flat=.6)
        if spring:
            a,b=Vector((x-.03,s*y0,z+.17)),Vector((x-.03,s*(y1-.02),z-.03));tube('Damper',[a,b],.014,mat,parent,12);n=90;d=(b-a).normalized();u=d.orthogonal().normalized();w=d.cross(u)
            tube('Spring',[a+(b-a)*(.12+.7*i/n)+(u*math.cos(i*.52)+w*math.sin(i*.52))*.026 for i in range(n+1)],.0055,spring,parent,8,smooth=False)
def mirror_glass():
    """Flat silvered pane. The game shows the live rear view on it, found by its name."""
    return kit.material('MirrorGlass','chrome',(.80,.82,.85),.03,1.)
def mirror_pod(parent,root,at,mats,shell,name='Mirror'):
    """Left door mirror on a thin stay. The glass faces backward."""
    p=Vector(at);tube(name+'Stay',[root,(Vector(root)+p)/2+Vector((.02,0,.02)),p],[.011,.008,.010],mats['carbon'],parent,12,flat=.5)
    q=(p-Vector((-.17,p.y*.75,1.10))).to_track_quat('X','Z');turn=q.to_euler();n=q@Vector((-1,0,0))   # the glass looks back past the driver's shoulder
    oval=lambda x,r,k=48:[p+q@Vector((x,.088*r*math.copysign(abs(math.cos(a))**.8,math.cos(a)),.046*r*math.copysign(abs(math.sin(a))**.8,math.sin(a)))) for a in (TAU*i/k for i in range(k))]
    skin(name,[oval(.050,.30),oval(.040,.62),oval(.016,.92),oval(-.012,1.),oval(-.020,.97)],[shell],parent,closed=True,levels=1);tube(name+'Rim',[*oval(-.020,.95),oval(-.020,.95)[0]],.0042,mats['gloss'],parent,10,smooth=False)
    return [skin(name+'Glass',[oval(-.0205,.95),oval(-.0222,.93),oval(-.0222,.2)],[mirror_glass()],parent,closed=True,levels=1)]
def bolts(parent,points,normal,mat,r=.008):
    for p in points:lathe('Bolt',[(0,r*.45),(r*.55,r*.45),(r*.65,r*.15),(r*.95,r*.45),(r*1.1,0),(r*1.1,-r)],[mat],parent,p,normal,12)
def tongue(root,tip,width,bend=.25,n=14):
    """One flame lick: wide at the root, curled, needle-sharp at the tip. 2D decal outline."""
    a,b=Vector(root),Vector(tip);d=b-a;s=Vector((-d.y,d.x));l=[];r=[]
    for i in range(n+1):
        t=i/n;c=a+d*t+s*bend*math.sin(math.pi*t)*(1-.35*t);w=width*min(1,t/.10+.02)**.5*(1-t)**.85*(1+.35*math.sin(math.pi*min(1,t*1.6)))*.5;q=s.normalized()*w;l.append(tuple(c+q));r.append(tuple(c-q))
    return [*l,*reversed(r[:-1])]
def flames(parent,on,view,outer,inner,licks,cell=.012,lift=.0012):
    """Two-tone fire: every lick gets a smaller, brighter copy. licks: (root, tip, width, bend)."""
    for i,(root,tip,w,bend) in enumerate(licks):
        a,b=Vector(root),Vector(tip);decal('Flame',tongue(a,b,w,bend),view,on,outer,parent,lift,cell);decal('FlameCore',tongue(a+(b-a)*.02,a+(b-a)*.72,w*.50,bend),view,on,inner,parent,lift+.0014,cell)

# ---------- driver and cockpit ----------
HIDDEN=[*P.NAMES,'YokeBlack','YokeGloss','YokeSteel','YokeDark','YokeRed','YokeCarbon','YokeLeather','YokeGlow','YokeScreen']
def screen(b,m,tint=(.10,.13,.16)):
    """Low wind deflector with a black frame, open above so the pig looks over it."""
    glass=kit.material('Deflector','glass',tint,.03,opacity=.30);rows=[]
    for i in range(13):
        a=math.radians(-62+124*i/12);r=Vector((.60+.0*i,0,0));base=Vector((.30+.235*math.cos(a),.36*math.sin(a),.758));top=Vector((.20+.215*math.cos(a),.335*math.sin(a),.925-.05*abs(math.sin(a))**2));rows.append([base,(base+top)/2+Vector((.012*math.cos(a),.012*math.sin(a),0)),top])
    o=skin('Deflector',rows,[glass],b,closed=False,levels=2);s=o.modifiers.new('Wall','SOLIDIFY');s.thickness=.004;bake(o)
    tube('DeflectorEdge',[r[2] for r in rows],.0065,m['black'],b,10);tube('DeflectorBase',[r[0] for r in rows],.012,m['black'],b,10)
def pilot(b,p,HEAD,WHEEL,TILT,crest='mark'):
    """The whole pig with an outside copy of the yoke."""
    P.face(b,HEAD,p);P.helmet(b,HEAD,p,{'crest':crest});P.torso(b,(-.16,0,.765),p);T=turned(WHEEL,TILT);move(yoke(b,(0,0,0),0,PILOT_TRIM,PILOT_TRIM['glow'],PILOT_TRIM['screen'],p),T)
    joint=Vector(WHEEL)+Vector((math.cos(TILT),0,-math.sin(TILT)))*.145;tube('LowerColumn',[joint,joint+Vector((.02,0,-.12)),joint+Vector((.05,0,-.30))],.018,PILOT_TRIM['dark_steel'],b,20)
    for s in (1,-1):P.sleeve(b,(-.16,s*.255,.875),(.06,s*.325,.765),wrist(WHEEL,TILT,s),p,s)
PILOT_TRIM={}
def pilot_trim(glow=(.03,.75,1.)):
    """The outside copy of the yoke has its own slots, so it can vanish in the driver's view."""
    M=kit.material;PILOT_TRIM.update(black=M('YokeBlack','plastic',(.012,.012,.014),.42),gloss=M('YokeGloss','plastic',(.006,.006,.008),.12),steel=M('YokeSteel','metal',(.55,.56,.58),.28,1.),dark_steel=M('YokeDark','metal',(.11,.11,.12),.36,1.),tail=M('YokeRed','plastic',(.6,.01,.01),.3),carbon=M('YokeCarbon','carbon',(.018,.018,.02),.3),leather=M('YokeLeather','leather',(.02,.019,.02),.55),glow=M('YokeGlow','display',glow,.2,glow=4.),screen=M('YokeScreen','display',(.10,.75,1.),.2,glow=1.2))
def cockpit(m,p,WHEEL,TILT):
    """Only for the driver's eye: dash, sleeves, belts and mirror arms."""
    c=empty('Cockpit');dash=[]
    skin('Dash',[ring([(x,y*w,z+h*v) for y,v in ((0,1.0),(.5,.98),(.9,.70),(1.0,.2),(.98,-.5),(.8,-1.),(0,-1.))]) for x,w,z,h in ((.50,.30,.80,.05),(.42,.315,.80,.065),(.37,.30,.79,.055))],[m['black']],c,levels=3)
    pod=skin('Binnacle',[ring([(x,y,z) for y,z in ((0,.915),(.10,.910),(.135,.88),(.135,.83),(.11,.80),(0,.80))]) for x in (.52,.46,.425)],[m['black']],c,levels=3,crease_rows={2:.8});dashboard(c,m)
    for s in (1,-1):
        P.sleeve(c,(-.13,s*.285,.93),(.07,s*.335,.79),wrist(WHEEL,TILT,s),p,s)
        tube('DashLight',[(.375,s*.06,.775),(.36,s*.20,.775),(.26,s*.315,.765),(.05,s*.352,.77),(-.20,s*.355,.785)],.005,m['cyan'],c,8)
        for i in range(3):lathe('Switch',[(0,.022),(.006,.020),(.007,.0),(.012,-.002),(.012,-.01)],[m['steel']],c,(.385,s*(.185+.032*i),.852-.012*i),(-1,0,.5),16)
        lathe('Vent',[(.034,0),(.034,.012),(.028,.014),(.026,.004),(0,.004)],[m['steel']],c,(.382,s*.25,.795),(-1,0,.25),32)
    w=empty('SteeringWheel',WHEEL);w.rotation_euler=(0,TILT,0);bpy.context.view_layer.update();made=yoke(None,(0,0,0),0,m,m['cyan'],m['lcd'],p)
    for o in made:o.parent=w
    return c
DASH=(.409,0,.862);LEAN=.45
READOUTS=[{'shows':'rpm','at':[(DASH[0]-math.cos(LEAN)*.0042)*100,0,(DASH[2]+math.sin(LEAN)*.0042)*100],'pitch':math.degrees(LEAN),'yaw':0,'size':2.1}]
def dashboard(c,m):
    """Engine speed screen below the yoke. The game writes the number between the light bars."""
    turn=Euler((0,LEAN,0));on=lambda y,z,h=.0032:Vector(DASH)+turn.to_matrix()@Vector((-h,y,z))
    box('DashScreen',(.012,.215,.056),on(0,0,-.0042),m['black'],c,turn,.005);box('DashGlass',(.0012,.196,.040),on(0,0,.0022),m['lcd'],c,turn,0)
    for s in (1,-1):
        for k in range(5):box('DashMark',(.0008,.0045,.010+.004*k),on(s*(.088-.0095*k),-.013+.002*k),m['tail_lit'] if k==4 else m['cyan'],c,turn,0)
