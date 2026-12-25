"""Duck Kart: a glossy rubber duck driving a real little racing kart with a two-stroke engine.

Run: Tools/blender.sh Tools/cars/duck.py
"""
import math
import numpy as np
from mathutils import Euler,Matrix,Vector
import kit
from hero_shapes import *
import hero_look as L,hero_racer as R

KEY='duck';FX,RX=.59,-.56;WY=.54;FR,RR=.15,.17;WIDTH=.13
HEAD=(-.140,0,1.285);WHEEL=(.300,0,.900);TILT=math.radians(34)
HIDDEN=['DuckVinyl','DuckBelly','DuckLimb','DuckWing','DuckSeam','DuckBill','DuckMouth','DuckEye','DuckWhite','DuckLid','DuckHelmet','DuckStripe','GoggleRim','GoggleLens','GoggleStrap','OutWheel','OutSpoke']

def skin_maps(part):
    """Colour, micro relief and gloss of the soft rubber. u runs from front (0) to back (1), v from below to above; both sides share it."""
    if part in MAPS:return MAPS[part]
    n=2048;seed={'head':7,'belly':8,'wing':9}[part];v,u=np.mgrid[0:n,0:n]/(n-1);spot=lambda a,b,w,h:np.exp(-((u-a)/w)**2-((v-b)/h)**2);mix=lambda c,k,t:c*(1-k[...,None])+np.array(t)*k[...,None]
    cloud=noise(n,n,5,seed,5);c=np.ones((n,n,3))*np.array((.74,.36,.010))*(1+.07*cloud[...,None]);warm,pale=(.78,.17,.018),(.84,.62,.20)
    if part=='head':c=mix(c,.80*spot(.27,.41,.085,.080),warm);c=mix(c,.55*spot(0,.18,.30,.16),pale);c=mix(c,.35*spot(1,.45,.35,.5),(.66,.27,.006))
    if part=='belly':c=mix(c,np.clip(1.0*spot(0,.52,.27,.32),0,1),pale);c=mix(c,.40*spot(1,.5,.40,.6),(.66,.27,.006));c=mix(c,.45*spot(.3,.93,.6,.09),warm)
    if part=='wing':c=mix(c,.60*np.clip((u-.62)/.38,0,1)**1.5,warm);c=mix(c,.45*spot(.35,.80,.35,.16),pale)
    # The two halves of the mould meet half way round: a fine raised line with a little flash.
    at=(.44 if part=='head' else .50)+.004*np.sin(v*9) if part!='wing' else None;line=np.exp(-((u-at)/.0022)**2) if at is not None else np.exp(-((v-.5)/.006)**2)*(u<.9);c=c*(1-.16*line[...,None])
    r=np.random.default_rng(seed);fine=r.random((n,n));fine=sum(np.roll(fine,(i,j),(0,1)) for i in range(-1,2) for j in range(-1,2))/9-.5;height=fine*1.5+.10*noise(n,n,160,seed+1,2)+1.6*line+.5*cloud;gy,gx=np.gradient(height)
    normal=np.stack([-gx*.55,-gy*.55,np.ones((n,n))],-1);normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
    rub=np.clip(.5+.13*noise(n,n,9,seed+2,5)+.10*fine-.05*line,.3,.8);mask=np.stack([np.ones((n,n)),rub,np.zeros((n,n))],-1)
    MAPS[part]={'base':picture(KEY,f'duck_{part}',srgb(c)),'normal':picture(KEY,f'duck_{part}_n',normal*.5+.5),'mask':picture(KEY,f'duck_{part}_m',mask)};return MAPS[part]
MAPS={}
def half_round(c):
    """Map a round body: angle from the nose to the back, and angle upward."""
    def uv(p):d=p-np.array(c);d/=np.linalg.norm(d,axis=1,keepdims=True);return np.stack([np.arctan2(np.abs(d[:,1]),d[:,0])/math.pi,np.arcsin(np.clip(d[:,2],-1,1))/math.pi+.5],-1)
    return uv
def materials():
    M=kit.material;m=L.common();yellow=(.74,.36,.010);orange=(.74,.125,.006)
    m|={'yellow':M('Vinyl','vinyl',yellow,.16),'orange':M('VinylOrange','vinyl',orange,.2),'blue':M('Blue','paint',(.012,.075,.36),.3,flake=.2),'frame':M('Frame','paint',(.012,.075,.36),.3,flake=.25),'alloy':M('CastAlloy','metal',(.42,.42,.43),.48,1.),
        'brass':M('Brass','metal',(.75,.48,.15),.25,1.),'pipe':M('Pipe','chrome',(.72,.70,.67),.12,1.),'cable':M('RedCable','plastic',(.55,.012,.008),.35),'fuel':M('FuelTank','glass',(.80,.62,.30),.05,opacity=.45),'seat':M('SeatShell','plastic',(.02,.02,.022),.28),
        'pad':M('SeatPad','fabric',(.012,.075,.36),.75,weave_mm=1.5),'head':M('HeadLamp','lamp',(1.,.86,.60),.1,glow=3.,role='head'),'lcd':M('Readout','display',(.004,.030,.045),.2,glow=1.),'screen':M('Screen','display',(.20,.85,1.),.2,glow=1.4),'band':M('YellowBand','rubber',(.80,.42,.015),.6),
        'duck':M('DuckVinyl','vinyl',yellow,.21,maps=skin_maps('head')),'belly':M('DuckBelly','vinyl',yellow,.21,maps=skin_maps('belly')),'limb':M('DuckLimb','vinyl',(.76,.39,.018),.24),'outwing':M('DuckWing','vinyl',yellow,.21,maps=skin_maps('wing')),'seam':M('DuckSeam','vinyl',(.70,.33,.010),.3),'bill':M('DuckBill','vinyl',orange,.18),'mouth':M('DuckMouth','plastic',(.20,.02,.01),.5),'eye':M('DuckEye','plastic',(.004,.004,.005),.05),'dwhite':M('DuckWhite','plastic',(.88,.87,.84),.10),
        'lid':M('DuckLid','vinyl',(.62,.29,.008),.25),'helmet':M('DuckHelmet','paint',(.012,.075,.36),.3,flake=.2),'stripe':M('DuckStripe','paint',(.86,.82,.70),.3,flake=0.),'rim':M('GoggleRim','chrome',(.8,.8,.8),.08,1.),'lens':M('GoggleLens','glass',(.80,.42,.10),.03,opacity=.35),'strap':M('GoggleStrap','leather',(.09,.035,.015),.5),
        'wing':M('WingVinyl','vinyl',yellow,.21,maps=skin_maps('wing'))}
    return m

# ---------- the duck ----------
def head(b,m):
    c=Vector(HEAD)
    def shape(d):
        r=.292/np.sqrt((d[:,0]/1.02)**2+(d[:,1]/1.0)**2+(d[:,2]/1.0)**2)
        for s in (1,-1):r+=.026*bump(d,(.62,.62*s,-.42),.34)-.012*bump(d,(.82,.52*s,.22),.16,.04)
        r+=.018*bump(d,(1,0,-.18),.22,.1)-.02*bump(d,(0,0,-1),.5);return r
    o=sculpt('DuckHead',shape,[m['duck']],b,c,rows=130,cols=160);on=Surface(o);view=around(c)
    unwrap(o,half_round(c))
    # Upper and lower bill, smiling at the corners.
    up=[];low=[]
    for x,w,z,h in ((.235,.085,-.050,.052),(.285,.118,-.058,.050),(.340,.132,-.066,.042),(.400,.128,-.066,.032),(.445,.100,-.058,.022),(.468,.045,-.050,.012)):
        up.append([c+Vector((x-.02*abs(math.cos(t))**2,w*math.cos(t),z+h*(math.sin(t) if math.sin(t)>0 else .30*math.sin(t))+.020*math.cos(t)**2)) for t in (TAU*i/20 for i in range(20))])
    for x,w,z,h in ((.225,.070,-.085,.040),(.280,.096,-.095,.036),(.330,.104,-.099,.030),(.378,.092,-.097,.022),(.405,.050,-.093,.012)):
        low.append([c+Vector((x,w*math.cos(t),z+h*(.35*math.sin(t) if math.sin(t)>0 else math.sin(t))+.018*math.cos(t)**2)) for t in (TAU*i/20 for i in range(20))])
    skin('BillUp',up,[m['bill']],b,levels=2,crease_cols={0:.45,10:.45});skin('BillLow',low,[m['bill']],b,levels=2)
    skin('BillGap',[[p*.0+c+(p-c)*Vector((1,1,1))+Vector((-.012,0,.010)) for p in r] for r in low],[m['mouth']],b,levels=2)
    for s in (1,-1):
        egg('BillHole',c+Vector((.330,s*.045,-.028)),(.014,.007,.006),m['mouth'],b,Euler((0,.15,0)),16,20)
        e=c+Vector((.205,s*.158,.062));t=Euler((0,-.10,s*.62));egg('DuckEyeWhite',e,(.040,.066,.080),m['dwhite'],b,t);look=t.to_matrix();p=e+look@Vector((.012,-s*.010,-.004));egg('DuckPupil',p,(.034,.043,.056),m['eye'],b,t)
        for y,z,r in ((.016,.022,.0125),(-.016,-.020,.006)):q=p+look@Vector((.0335*math.sqrt(max(0,1-(y/.043)**2-(z/.056)**2)),y,z));egg('DuckGlint',q,(r*.4,r,r),m['dwhite'],b,t,14,18)
        lid=[e+look@Vector((.041*math.cos(v)*math.cos(u),.068*math.cos(v)*math.sin(u),.082*math.sin(v))) for u,v in ((-1.25,.10),(-.8,.62),(0,.90),(.8,.70),(1.25,.20))];tube('DuckLid',lid,[.004,.010,.013,.011,.004],m['lid'],b,sides=12)
def helmet(b,m):
    """Old-school half helmet with goggles pushed up."""
    c=Vector(HEAD)+Vector((-.012,0,.012))
    # Pole on top: turn the sculpt so its axis points up and back.
    turn=Matrix.Rotation(-math.pi/2-.16,4,'Y')
    def dome(name,grow,stop,mat,flip=False):
        o=sculpt(name,lambda d:np.full(len(d),.322+grow)+.010*np.exp(-((np.arccos(np.clip(d[:,0],-1,1))-stop)/.06)**2)*(grow>=0),[mat],None,(0,0,0),rows=90,cols=140);bm=bmesh.new();bm.from_mesh(o.data)
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if math.acos(max(-1,min(1,f.calc_center_median().normalized().x)))>stop],context='FACES');bm.to_mesh(o.data);bm.free();o.data.transform(Matrix.Translation(c)@turn);o.data.shade_smooth()
        if flip:o.data.flip_normals();o['faces']='set'
        o.parent=b;return o
    shell=dome('DuckHelmet',0,1.36,m['helmet']);dome('DuckHelmetIn',-.012,1.36,m['strap'],True);ringpts=[c+(turn.to_3x3()@Vector((math.cos(1.36),math.sin(1.36)*math.cos(t),math.sin(1.36)*math.sin(t))))*.330 for t in (TAU*i/90 for i in range(90))];cord('DuckHelmetRim',ringpts,.0125,m['stripe'],b,True,10)
    on=Surface(shell);view=around(c);skull=Surface(bpy.data.objects['DuckHead'])
    for s in (1,-1):decal('DuckStripe',[(s*.055+u,v) for u,v in ((-.028,.46),(.028,.46),(.055,1.2),(-.055,1.2))],view,on,m['stripe'],b,.0014,.02)
    decal('DuckStripeTop',[(-.33,-.083),(.10,-.083),(.10,-.027),(-.33,-.027)],lambda u,v:((c.x+u,c.y+v,3),(0,0,-1)),on,m['stripe'],b,.0012,.015);decal('DuckStripeTop',[(-.33,.083),(.10,.083),(.10,.027),(-.33,.027)],lambda u,v:((c.x+u,c.y+v,3),(0,0,-1)),on,m['stripe'],b,.0012,.015)
    for s in (1,-1):
        p,n=on.ray(*view(s*.36,.62));q=p+n*.022;lathe('GoggleRim',[(.050,-.026),(.082,-.024),(.086,-.004),(.078,.008),(.066,.010),(.064,-.002)],[m['rim']],b,q,n,56);lathe('GoggleLens',[(.066,.004),(.045,.013),(0,.018)],[m['lens']],b,q,n,40);lathe('GoggleBack',[(.066,-.004),(0,-.004)],[m['strap']],b,q,n,40)
        band=[on.ray(*view(s*u,v)) for u,v in ((.60,.60),(.95,.55),(1.4,.46),(2.0,.36),(2.6,.31),(3.14,.30))];tube('GoggleStrap',[p+n*.004 for p,n in band],.016,m['strap'],b,10,flat=.3)
        chin=[p+n*.003 for p,n in (skull.near(Vector(HEAD)+Vector((.02+.05*max(0,a-.8),s*.6*math.cos(a),-.6*math.sin(a)+.02))) for a in np.linspace(-.55,math.pi/2,18))];tube('ChinStrap',chin,.010,m['strap'],b,10,flat=.4)
    a,n=on.ray(*view(.10,.60));b2,n2=on.ray(*view(-.10,.60));tube('GoggleBridge',[a+n*.022,(a+b2)/2+n*.034,b2+n2*.022],.008,m['rim'],b,12)
def body(b,m):
    """Plump torso in the seat."""
    c=Vector((-.17,0,.74))
    def shape(d):
        r=1/np.sqrt((d[:,0]/.245)**2+(d[:,1]/.275)**2+(d[:,2]/.36)**2);r+=.055*bump(d,(.9,0,.15),.5)+.010*bump(d,(0,0,1),.45)+.020*bump(d,(.5,0,-.7),.5);return r
    o=sculpt('DuckBody',shape,[m['belly']],b,c,rows=90,cols=120);on=Surface(o);unwrap(o,half_round(c))
    ring_=[c+Vector((.172*math.cos(t)+.015,.182*math.sin(t),.292+.012*math.cos(t))) for t in (TAU*i/60 for i in range(60))];cord('NeckRing',ring_,.022,m['stripe'],b,True,12)
    for s in (1,-1):
        lap=[on.near(c+Vector((.6*math.cos(a),s*.6*math.sin(a),-.13-.05*a))) for a in np.linspace(.04,1.7,12)];tube('LapBelt',[p+n*.003 for p,n in lap],.019,m['strap'],b,10,flat=.22)
        # Short legs and webbed feet on the pedals.
        tube('Leg',[c+Vector((.10,s*.12,-.30)),(.12,s*.155,.425),(.215,s*.158,.385),(.255,s*.156,.372)],[.105,.092,.070,.036],m['limb'],b,20);tube('Shin',[(.21,s*.157,.385),(.40,s*.150,.340),(.590,s*.125,.260)],[.034,.026,.029],m['bill'],b,18)
        toes=[]
        for i in range(9):
            t=i/8;w=.030+.052*t**.8;h=.017*(1-.55*t);x=.565+.030*t;z=.235+.150*t;toes.append([Vector((x-h*math.sin(q),s*.122+w*math.cos(q)*(1+.0*t),z+(.016*math.cos(q*3)**2*t if i==8 else 0))) for q in (TAU*k/18 for k in range(18))])
        skin('Foot',toes,[m['bill']],b,levels=2)
        for k in (-1,0,1):tube('Toe',[(.560,s*.122+k*.012,.245),(.580,s*.122+k*.042,.320),(.584,s*.122+k*.062,.392)],[.008,.012,.010],m['bill'],b,12)
        p=[on.ray(c+Vector((2,s*y,z)),(-1,0,0)) for y,z in ((.105,.24),(.10,.12),(.06,-.02),(.02,-.12))];tube('ShoulderBelt',[q+n*.004 for q,n in p],.019,m['strap'],b,10,flat=.22)
    p,n=on.near(c+Vector((.6,0,-.13)));box('DuckBuckle',(.018,.055,.045),p+n*.008,m['rim'],b,Euler((0,.15,0)),.006)
def wing_arm(parent,m,mat,s):
    """Moulded wing reaching from the shoulder to the wheel rim. It ends in one mitten of three joined feathers and a thumb."""
    T=R.turned(WHEEL,TILT);wrist=T@Vector((-.052,s*.212,-.004));a=Vector((-.14,s*.235,.93));mid=Vector((.05,s*.335,.80));path=resample([a,(a+mid)/2+Vector((0,s*.03,.0)),mid,(mid+wrist)/2+Vector((.0,s*.02,-.005)),wrist],15);rows=[]
    for i,p in enumerate(path):
        t=i/14;w=(.115+.050*math.sin(math.pi*min(1,t*1.15)))*(1-.56*t);thick=.052*(1-.55*t)+.010;d=(path[min(i+1,14)]-path[max(i-1,0)]).normalized();side=d.cross(Vector((0,0,1))).normalized()*s;up=side.cross(d)*s
        w*=1-.28*max(0,(t-.70)/.30)**2;thick*=1-.34*max(0,(t-.70)/.30)**2;rows.append([p+up*w*math.cos(q)+side*thick*math.sin(q) for q in (TAU*k/14 for k in range(14))])
    fine=np.array([tuple(p) for p in resample(path,240)])
    def along(p):k=np.linalg.norm(p[:,None]-fine[None],axis=2).argmin(1);return np.stack([k/239*.86,.5+(p[:,2]-fine[k,2])/.36],-1)
    unwrap(skin('Wing',rows,[mat],parent,levels=2),along)
    for k in range(3):
        q=Vector(path[3+3*k])+Vector((0,s*.030,-.085+.014*k));d=(path[7+2*k]-path[4+2*k]).normalized()+Vector((-.25,0,-.30));d.normalize();unwrap(tube('FeatherLobe',[q-d*.075+Vector((0,0,.03)),q,q+d*.080,q+d*.125],[.026,.046-.005*k,.036-.004*k,.010],mat,parent,16,flat=.45),along)
    # The mitten curls over the rim: shallow valleys part the feathers and their tips end at different lengths.
    curl=[Vector((-.058,.232)),Vector((-.046,.196))]+[Vector((-.037*math.cos(f),.150-.037*math.sin(f))) for f in (0,.75,1.5,2.2,2.75)];curl=resample([(*q,0) for q in curl],23);rows=[]
    for i in range(20):
        t=i/19;w=(.042+.014*math.sin(math.pi*min(1,t*1.1))**.8)*(1-.18*t**3)*(.60+.40*min(1,t/.22)**.5);h=.0235*(1-.35*t);row=[]
        for k in range(36):
            q=TAU*k/36;z=math.copysign(abs(math.cos(q))**.72,math.cos(q));valley=max(math.exp(-((z-o)/.13)**2) for o in (-.36,.36));grow=min(1,max(0,(t-.22)/.35));reach=t*(1-grow*(.10*valley+.10*max(0,abs(z)-.55)/.45+.05*(z<-.36)));e=reach*21;j=int(e);p=curl[j].lerp(curl[j+1],e-j);d=(curl[j+1]-curl[j]).normalized();out=Vector((-d.y,d.x,0));tipped=h*(1-.75*max(0,(t-.80)/.20)**2)
            p=p+out*tipped*math.copysign(abs(math.sin(q))**.85,math.sin(q))*(1-.34*valley*grow);row.append(T@Vector((p.x,s*p.y,z*w+.004+.010*t)))
        rows.append(row)
    back=T.inverted()
    def flat(p):q=np.array([tuple(back@Vector(v)) for v in p]);return np.stack([.98-(np.abs(q[:,1])-.10)/.6,.62+q[:,2]/.36],-1)
    unwrap(skin('Mitten',rows,[mat],parent,levels=1),flat)
    unwrap(tube('Thumb',[T@Vector((x,s*y,z)) for x,y,z in ((-.052,.196,.012),(-.049,.172,.044),(-.038,.150,.072),(-.026,.137,.088))],[.017,.021,.018,.008],mat,parent,18,flat=.8),flat)

# ---------- the kart ----------
def wheel_disc(parent,m,rim,spoke):
    """Small round racing wheel; axis X, hub at the origin."""
    pts=[Vector((0,.150*math.cos(t),max(-.112,.150*math.sin(t)))) for t in (TAU*i/72 for i in range(72))];cord('Rim',pts,.0165,rim,parent,True,14)
    for a in (0,180,270):
        d=Vector((0,math.cos(math.radians(a)),math.sin(math.radians(a))));r=.112 if a==270 else .14;skin('Spoke',[[d*q+Vector((x,0,0))+d.cross(Vector((1,0,0)))*w for x,w in ((.004,-h),(.004,h),(.010,h),(.010,-h))] for q,h in ((.02,.018),(.07,.011),(r,.017))],[spoke],parent,levels=1)
    lathe('Hub',[(0,-.012),(.026,-.010),(.034,-.002),(.034,.016),(.020,.030),(.018,.10)],[spoke],parent,(0,0,0),(1,0,0),40)
    for k in range(6):t=TAU*k/6;lathe('HubBolt',[(0,.004),(.0045,.004),(.005,-.002)],[m['steel']],parent,(-.007,.024*math.cos(t),.024*math.sin(t)),(-1,0,0),6)
def pipe(b,m,pts,r=.016,mat=None,sides=14):return tube('FrameTube',pts,r,mat or m['frame'],b,sides)
def chassis(b,m):
    z=.105
    for s in (1,-1):
        pipe(b,m,[(.80,s*.16,z),(.62,s*.20,z),(.42,s*.30,z),(.10,s*.33,z),(-.30,s*.31,z),(-.62,s*.27,z+.015),(-.80,s*.25,z+.03)]);pipe(b,m,[(.40,s*.31,z),(.34,s*.50,z-.005),(.10,s*.565,z),(-.18,s*.565,z),(-.32,s*.47,z),(-.34,s*.32,z)],.013,m['steel'])
        pipe(b,m,[(.36,s*.52,z+.10),(.10,s*.590,z+.115),(-.20,s*.590,z+.115),(-.33,s*.50,z+.10)],.011,m['steel'])
        for x in (.22,-.14):pipe(b,m,[(x,s*.565,z),(x,s*.590,z+.115)],.010,m['steel'])
        # Front axle: kingpin, stub and tie rod.
        lathe('Kingpin',[(0,.055),(.016,.055),(.020,.045),(.020,-.045),(.016,-.055),(0,-.055)],[m['alloy']],b,(FX,s*.405,FR),(0,0,1),24);tube('Stub',[(FX,s*.40,FR),(FX,s*.50,FR)],.012,m['steel'],b,16);tube('AxleYoke',[(FX-.01,s*.22,z+.01),(FX,s*.33,FR+.03),(FX,s*.40,FR+.035)],.014,m['frame'],b,12);tube('AxleYoke',[(FX-.01,s*.22,z),(FX,s*.33,FR-.035),(FX,s*.40,FR-.038)],.014,m['frame'],b,12)
        tube('TieRod',[(FX-.10,s*.03,FR+.02),(FX-.095,s*.375,FR)],.007,m['steel'],b,10);egg('RodEnd',(FX-.095,s*.38,FR),(.013,.013,.013),m['brass'],b,rows=14,cols=18)
        tube('Pedal',[(.60,s*.115,z+.02),(.655,s*.115,.22),(.63,s*.115,.30)],.009,m['steel'],b,10);box('PedalPad',(.012,.075,.055),(.635,s*.115,.295),m['rubber'],b,Euler((0,-.35,0)),.006)
    for x,w in ((.70,.18),(.40,.31),(-.30,.31),(-.72,.26)):pipe(b,m,[(x,-w,z),(x,w,z)])
    slab('FloorTray',[(.74,-.17),(.44,-.30),(.05,-.325),(-.28,-.31),(-.28,.31),(.05,.325),(.44,.30),(.74,.17)],.005,m['alloy'],b,lambda x,y,q:(x,y,z-.018+q),.0015)
    R.bolts(b,[(x,s*w,z-.014) for s in (1,-1) for x,w in ((.60,.21),(.38,.29),(.10,.31),(-.20,.29))],(0,0,1),m['steel'],.007)
    tube('RearAxle',[(RX,-.50,RR),(RX,.50,RR)],.0165,m['steel'],b,20)
    for y in (.27,-.27,.05):box('AxleBearing',(.075,.030,.085),(RX,y,RR),m['alloy'],b,None,.010);lathe('Collar',[(.026,-.024),(.028,-.02),(.028,.02),(.026,.024)],[m['dark_steel']],b,(RX,y,RR),(0,1,0),28)
    lathe('RearBrake',[(.03,-.004),(.092,-.004),(.092,.004),(.03,.004),(.03,-.004)],[m['brake']],b,(RX,.17,RR),(0,1,0),64);box('BrakeCaliper',(.060,.045,.070),(RX+.075,.17,RR+.055),m['cable'],b,Euler((0,-.7,0)),.012)
    # Bumpers and roll bar.
    pipe(b,m,[(.74,-.17,z),(.90,-.20,z+.01),(.985,-.12,z+.02),(.995,0,z+.02),(.985,.12,z+.02),(.90,.20,z+.01),(.74,.17,z)],.014,m['steel']);pipe(b,m,[(-.76,-.25,z+.03),(-.96,-.30,.17),(-1.035,-.18,.18),(-1.05,0,.18),(-1.035,.18,.18),(-.96,.30,.17),(-.76,.25,z+.03)],.014,m['steel'])
    pipe(b,m,[(-.42,-.31,z),(-.45,-.325,.60),(-.47,-.315,1.10),(-.48,-.235,1.42),(-.48,-.10,1.50),(-.48,.10,1.50),(-.48,.235,1.42),(-.47,.315,1.10),(-.45,.325,.60),(-.42,.31,z)],.021)
    for s in (1,-1):pipe(b,m,[(-.475,s*.27,1.34),(-.66,s*.27,.80),(-.80,s*.25,z+.04)],.015);tube('RollPad',[(-.47,s*.316,1.08),(-.478,s*.250,1.39),(-.48,s*.11,1.497)],.034,m['leather'],b,16)
    tube('RollPad',[(-.48,-.10,1.5),(-.48,.10,1.5)],.034,m['leather'],b,16);tube('Antenna',[(-.47,.31,1.22),(-.50,.325,1.50),(-.56,.335,1.725)],[.0045,.003,.002],m['steel'],b,8);egg('AntennaBall',(-.562,.336,1.725),(.013,.013,.013),m['cable'],b,rows=14,cols=18)
    flag=[[Vector((-.525-.012*j-.0-.030*i,.330+.010*math.sin(i*.9)*i*.3,1.565+.105*(j/4)-.0+(.0525-.105*j/4)*(i/8))) for j in range(5)] for i in range(9)];o=skin('Pennant',flag,[m['orange']],b,closed=False,levels=2);s=o.modifiers.new('Wall','SOLIDIFY');s.thickness=.002;bake(o)
def seat(b,m):
    rows=[]
    for x,z,w,h in ((.16,.215,.185,.07),(.02,.165,.225,.11),(-.16,.150,.250,.17),(-.30,.21,.262,.20),(-.385,.42,.262,.20),(-.425,.66,.240,.16),(-.445,.86,.195,.10)):
        rows.append([Vector((x+k*.10*(z>.3)+(k*.05 if z<=.3 else 0),w*math.sin(t),z+(h*k if z<.4 else .02*k))) for t,k in ((q,abs(math.sin(q))**2.2) for q in np.linspace(-1.45,1.45,11))])
    o=skin('Seat',rows,[m['seat']],b,closed=False,levels=3);s=o.modifiers.new('Wall','SOLIDIFY');s.thickness=.010;bake(o);sharpen(o,50);pad=skin('SeatPad',[[p+Vector((.014,0,.010)) if 2<=j<=8 else p for j,p in enumerate(r)][2:9] for r in rows[1:6]],[m['pad']],b,closed=False,levels=3);s=pad.modifiers.new('Wall','SOLIDIFY');s.thickness=-.016;s.offset=1;bake(pad)
def engine(b,m):
    """Air-cooled single on the right, driving the axle by chain."""
    c=Vector((-.52,-.405,.255));box('Crankcase',(.17,.13,.14),c,m['alloy'],b,None,.028,5);lathe('ClutchCover',[(0,.020),(.034,.018),(.052,.008),(.056,-.01),(.056,-.03)],[m['dark_steel']],b,c+Vector((0,-.066,0)),(0,-1,0),48)
    R.bolts(b,[c+Vector((.045*math.cos(t),-.076,.045*math.sin(t))) for t in (TAU*k/6 for k in range(6))],(0,-1,0),m['steel'],.006);lean=Matrix.Translation(c+Vector((0,0,.06)))@Matrix.Rotation(.16,4,'Y');P=lambda *v:lean@Vector(v)
    axis=(lean.to_3x3()@Vector((0,0,1)));lathe('Barrel',[(.046,0),(.046,.18)],[m['alloy']],b,P(0,0,0),axis,40)
    for k in range(9):
        o=box('Fin',(.150-.004*abs(k-4),.128-.003*abs(k-4),.0045),(0,0,0),m['alloy'],b,None,.0015,1);o.data.transform(lean@Matrix.Translation((0,0,.022+.0165*k)))
    lathe('HeadCap',[(.052,.172),(.056,.180),(.050,.192),(.020,.198),(.018,.205),(0,.205)],[m['brass']],b,P(0,0,0),axis,40);lathe('SparkPlug',[(.010,.20),(.010,.216),(.007,.218),(.007,.240),(0,.242)],[m['dwhite_part']],b,P(0,0,0),axis,24)
    tube('PlugCap',[P(0,0,.232),P(0,0,.258),P(-.02,.03,.270)],[.013,.013,.010],m['black'],b,14);tube('PlugLead',[P(-.02,.03,.270),P(-.05,.09,.27),P(-.02,.13,.17),c+Vector((.02,.10,.03))],.0055,m['cable'],b,10)
    tube('Intake',[P(.07,0,.05),P(.13,0,.06)],[.024,.021],m['rubber'],b,20);box('Carburettor',(.06,.060,.080),P(.155,0,.06),m['alloy'],b,Euler((0,.16,0)),.012);lathe('AirFilter',[(.022,0),(.046,.012),(.050,.075),(.044,.088),(0,.090)],[m['cable']],b,P(.185,0,.062),(1,0,.1),36,wave=lambda i,k:-.004*(k%2) if 1<=i<=2 else 0)
    pts=[P(-.065,0,.055),P(-.14,-.01,.05),(-.80,-.40,.33),(-.90,-.30,.33),(-.93,-.10,.335),(-.925,.10,.335),(-.90,.26,.34),(-.89,.34,.345)];tube('Exhaust',pts,[.017,.019,.028,.044,.050,.047,.026,.016],m['pipe'],b,24);tube('Silencer',[(-.905,.24,.34),(-.875,.44,.352)],[.034,.034],m['dark_steel'],b,24);tube('TailPipe',[(-.877,.43,.352),(-.868,.49,.355)],.012,m['pipe'],b,14)
    for y in (-.12,.10):tube('PipeHanger',[(-.80,y,.14),(-.93,y,.29)],.006,m['steel'],b,8)
    n=34;sp=Vector((RX,-.345,RR));lathe('Sprocket',[(.03,-.003),(.088,-.003),(.088,.003),(.03,.003),(.03,-.003)],[m['brass']],b,sp,(0,1,0),n*2,wave=lambda i,k:.008*(k%2) if 1<=i<=2 else 0)
    a=c+Vector((0,.06,0));top=Vector((0,0,1))
    for sgn,rad,r2 in ((1,.030,.092),(-1,.030,.092)):
        p,q=a+top*sgn*rad,sp+top*sgn*r2;p.y=q.y=-.345;k=26
        for i in range(k):
            u=p.lerp(q,i/(k-1));box('ChainLink',(.010,.012 if i%2 else .008,.007),u,m['dark_steel'],b,Euler((0,math.atan2(-(q-p).z,(q-p).x),0)),.001,1)
def tank(b,m):
    skin('Tank',[ring([(x,y*w,.135+h*v) for y,v in ((0,1),(.7,.98),(1,.8),(1,.2),(.8,0),(0,0))]) for x,w,h in ((.40,.055,.11),(.37,.075,.15),(.25,.080,.16),(.21,.065,.13))],[m['fuel']],b,levels=2);lathe('TankCap',[(.026,-.01),(.026,.012),(.022,.018),(0,.018)],[m['cable']],b,(.31,0,.293),(0,0,1),24,wave=lambda i,k:-.002*(k%2) if i==1 else 0)
def bodywork(b,m):
    """Rubber-duck panels: beak nose, number panel, side pods with moulded wings, curled tail."""
    nose=skin('NoseCone',[ring([(x+dx,y*w,z0+(z1-z0)*v) for y,v,dx in ((0,1,0),(.5,.97,0),(.88,.78,-.005),(1.0,.45,-.01),(.94,.15,-.01),(.6,0,0),(0,0,0))]) for x,w,z0,z1 in ((1.075,.150,.125,.235),(1.045,.235,.100,.290),(.950,.330,.090,.350),(.820,.350,.095,.400),(.700,.300,.120,.420),(.640,.235,.150,.400))],[m['yellow']],b,levels=3);on=Surface(nose)
    lip=skin('BillBumper',[[Vector((x+.0,y,z))+Vector((r*math.cos(t)*1.25,0,r*.62*math.sin(t))) for t in (TAU*k/12 for k in range(12))] for x,y,z,r in ((.86,-.430,.150,.022),(.96,-.385,.142,.034),(1.045,-.24,.135,.042),(1.070,0,.132,.045),(1.045,.24,.135,.042),(.96,.385,.142,.034),(.86,.430,.150,.022))],[m['orange']],b,levels=2)
    panel=skin('NumberPanel',[ring([(x+dx*lean,y*w,.40+.40*v) for y,v,dx in ((0,1.03,1),(.55,1.0,1),(.92,.90,.9),(1.02,.6,.6),(.95,.2,.2),(.70,0,0),(0,0,0))]) for x,w,lean in ((.560,.165,-.12),(.585,.190,-.12),(.625,.190,-.12),(.650,.150,-.12))],[m['yellow']],b,levels=3);face=Surface(panel)
    disc=lambda r:[(r*math.cos(t),.615+r*math.sin(t)) for t in (TAU*i/64 for i in range(64))];decal('Disc',disc(.122),FRONT,face,m['blue'],b,.0014,.012);decal('Disc',disc(.105),FRONT,face,m['white'],b,.0022,.012);decal('Seven',number('7',(0,.615),.135),FRONT,face,m['blue'],b,.0030,.008)
    decal('NoseStripe',[(.72,-.040),(1.06,-.028),(1.06,.028),(.72,.040)],TOP,on,m['blue'],b,.0014,.012)
    for s in (1,-1):
        p=Vector((.985,s*.262,.318));n=Vector((.95,s*.18,.16)).normalized();lathe('LampShell',[(.0,-.085),(.035,-.075),(.058,-.03),(.062,.0),(.060,.010)],[m['blue']],b,p,n,40);lathe('LampRing',[(.056,.004),(.066,.006),(.066,.016),(.055,.020),(.052,.012)],[m['chrome']],b,p,n,48);lathe('LampGlass',[(.053,.010),(.036,.019),(0,.024)],[m['head']],b,p,n,40)
        R.bolts(b,[on.ray(*TOP(x,s*y))[0] for x,y in ((.86,.27),(.72,.20))],(0,0,1),m['steel'],.007)
    for s in (1,-1):   # round mirrors on the number panel
        p=Vector((.505,s*.375,.940));n=Vector((-.95,-s*.22,.16)).normalized();tube('MirrorStay',[(.535,s*.13,.74),(.52,s*.26,.83),(.515,s*.362,.930)],.0065,m['chrome'],b,10)
        lathe('MirrorShell',[(0,-.034),(.030,-.028),(.050,-.010),(.054,.004),(.050,.008)],[m['blue']],b,p,n,48);lathe('MirrorGlass',[(.050,.0055),(.049,.0065),(0,.0065)],[R.mirror_glass()],b,p,n,48)
    def side():
        rows=[]
        for x,y0,y1,z0,z1 in ((.390,.44,.500,.16,.25),(.330,.40,.575,.115,.330),(.120,.38,.622,.105,.385),(-.120,.38,.622,.105,.390),(-.290,.40,.580,.120,.340),(-.345,.44,.510,.16,.27)):
            c=(y0+y1)/2;w=(y1-y0)/2;rows.append([(x,c+w*u,z0+(z1-z0)*v) for u,v in ((-1,.9),(-.4,1),(.45,1),(1,.80),(1.03,.45),(.9,.10),(.4,0),(-1,.05))])
        o=skin('SidePod',rows,[m['yellow']],b,levels=3);on=Surface(o)
        for k in range(3):   # layered wing feathers pressed into the vinyl
            pts=[on.near(Vector((x,.66,z)))[0]+Vector((0,.003-.002*k,0)) for x,z in ((.24-.02*k,.315-.055*k),(.08-.03*k,.330-.058*k),(-.10-.05*k+.03*k*k,.318-.052*k),(-.245+.045*k,.300-.045*k))];tube('PodFeather',pts,[.026,.034,.032,.009],m['yellow'],b,16,flat=.55)
        tube('PodPiping',[on.near(Vector((x,.52,.45)))[0]+Vector((0,0,.001)) for x in (.31,.15,0,-.15,-.27)],.006,m['blue'],b,10)
    both(side)
    tail=skin('Tail',[[Vector((x,w*math.cos(t),z+h*math.sin(t))) for t in (TAU*k/14 for k in range(14))] for x,z,w,h in ((-.62,.60,.20,.075),(-.74,.575,.255,.105),(-.88,.590,.235,.105),(-.98,.655,.175,.082),(-1.045,.745,.105,.050),(-1.085,.835,.040,.020))],[m['yellow']],b,levels=3);on=Surface(tail)
    for k in (-1,0,1):tube('TailCrease',[on.ray(*TOP(x,k*.075*(1.1+x*.0)*(-(x+1.25)*-2.2)))[0]+Vector((0,0,.0)) for x in (-.80,-.90,-.99)],[.002,.006,.002],m['orange'] if k==9 else m['yellow'],b,10)
    for s in (1,-1):tube('TailStay',[(-.70,s*.20,.13),(-.76,s*.17,.50)],.010,m['steel'],b,10);lathe('TailLamp',[(.036,-.03),(.040,.0),(.034,.012),(.022,.018),(0,.020)],[m['tail']],b,(-.985,s*.165,.600),(-1,s*.25,.1),32);lathe('TailLampRing',[(.040,-.012),(.046,-.006),(.046,.004),(.038,.008)],[m['chrome']],b,(-.985,s*.165,.600),(-1,s*.25,.1),40)
def column(b,m,steer):
    tube('Column',[Vector(WHEEL)+Vector((.05,0,-.035)),(.49,0,.62),(.53,0,.20)],.012,m['steel'],b,14)
    tube('ColumnStay',[(.44,-.02,.68),(.50,-.17,.40),(.52,-.20,.12)],.009,m['frame'],b,10);tube('ColumnStay',[(.44,.02,.68),(.50,.17,.40),(.52,.20,.12)],.009,m['frame'],b,10)
def cockpit(m):
    c=empty('Cockpit')
    for s in (1,-1):wing_arm(c,m,m['wing'],s)
    skin('DashPod',[ring([(x,y*w,.930+.052*v+(x-.40)*-.35) for y,v in ((0,1),(.7,.9),(1,.2),(.9,-.7),(.5,-1),(0,-1))]) for x,w in ((.48,.085),(.43,.105),(.385,.105),(.37,.095))],[m['blue']],c,levels=3);lathe('Dial',[(.049,-.034),(.047,.006),(.041,.010),(.040,.004),(0,.004)],[m['chrome'],m['black']],c,(.357,0,.951),(-1,0,.42),48,paint=lambda i:1 if i>=3 else 0)
    face=turned_face((.3525,0,.953),.40);[tube('Tick',[face@Vector((0,.034*math.cos(a),.034*math.sin(a))),face@Vector((0,.028*math.cos(a),.028*math.sin(a)))],.0012,m['white'],c,6) for a in (math.radians(-40+260*i/10) for i in range(11))];box('DialScreen',(.001,.030,.0125),face@Vector((-.0005,0,-.0185)),m['lcd'],c,Euler((0,.40,0)),0)
    dial=empty('DialFrame');dial.matrix_world=face@Matrix.Translation((-.0022,0,0));bpy.context.view_layer.update();root=kit.needle_root('rpm',dial,260,16000);bpy.data.objects.remove(dial);a=math.radians(-40)
    o=tube('Needle',[root.matrix_world@Vector((0,k*math.cos(a),k*math.sin(a))) for k in (-.008,.033)],[.0022,.0008],m['cable'],None,8);o.parent=root;o.matrix_parent_inverse=root.matrix_world.inverted();lathe('NeedleCap',[(0,.004),(.004,.0035),(.005,0)],[m['chrome']],c,face@Vector((-.002,0,0)),(-1,0,.42),24)
    w=empty('SteeringWheel',WHEEL);w.rotation_euler=(0,TILT,0);bpy.context.view_layer.update();before=set(bpy.data.objects);wheel_disc(None,m,m['leather'],m['dark_steel'])
    for o in [o for o in bpy.data.objects if o not in before]:o.parent=w
def turned_face(at,tilt):return R.turned(at,tilt)

def build():
    kit.reset();b=empty('Body');m=materials();m['dwhite_part']=kit.material('Ceramic','plastic',(.8,.79,.76),.2)
    head(b,m);helmet(b,m);body(b,m);chassis(b,m);seat(b,m);engine(b,m);tank(b,m);bodywork(b,m);column(b,m,None)
    for s in (1,-1):wing_arm(b,m,m['outwing'],s)
    cockpit(m);before=set(bpy.data.objects);M=kit.material;wheel_disc(b,{'steel':M('OutSpoke','metal',(.15,.15,.16),.36,1.)},M('OutWheel','leather',(.02,.019,.02),.55),M('OutSpoke','metal',(.15,.15,.16),.36,1.));R.move([o for o in bpy.data.objects if o not in before],R.turned(WHEEL,TILT))
    for n,x,y,r,s in (('WheelFL',FX,WY,FR,1),('WheelFR',FX,-WY,FR,-1),('WheelRL',RX,WY,RR,1),('WheelRR',RX,-WY,RR,-1)):L.wheel(n,(x,y,r),r,WIDTH,m,s,m['chrome'],m['blue'],m['band'],5,rim=.60)
TEXT=R.turned((.3525,0,.953),.40)@Vector((-.0022,0,-.0185))
RIG=dict(readouts=[{'shows':'speed','at':[TEXT.x*100,0,TEXT.z*100],'pitch':math.degrees(.40),'yaw':0,'size':1.05}],eye=[-20,0,122],eye_pitch=-15,eye_fov=84,steering_wheel_ratio=1.6,steering_wheel_tilt=-34,hidden_in_cockpit=HIDDEN,size=[222.2,126.,173.7])
if __name__=='__main__':L.run(KEY,build,RIG,HIDDEN,tall=.80)
