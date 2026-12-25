"""The pig racing driver: head, helmet, suit, arms and gloves. Used by comet and manta with different colours."""
import math
import numpy as np
from mathutils import Euler,Matrix,Vector
import kit
from hero_shapes import *

def complexion(key):
    """Skin map over the front of the head: u is the angle left, v the angle up, both from -100 to 100 degrees."""
    n=1024;v,u=np.mgrid[0:n,0:n]/(n-1)*2-1;u=u*FIELD;v=v*FIELD;spot=lambda a,b,w,h=None:np.exp(-((np.abs(u)-a)/w)**2-((v-b)/(h or w))**2);base=np.ones((n,n,3))*np.array((.84,.37,.27))
    grain=noise(n,n,10,3,5)[...,None];rosy=np.clip(.85*spot(.62,-.36,.20,.14)+.45*np.exp(-(u/.24)**2-((v+.16)/.22)**2)+.35*spot(0,-.55,.3,.05),0,1)[...,None];dark=np.clip(spot(.082,-.156,.040,.055),0,1)[...,None]
    c=base*(1+.05*grain);c=c*(1-rosy)+np.array((.80,.17,.13))*rosy;c=c*(1-.75*dark)+np.array((.25,.03,.03))*.75*dark;r=np.random.default_rng(36)
    lips=(np.clip(1-(np.abs(u)/.29)**4,0,1)*np.exp(-((v+.50-.55*u**2)/.011)**2))[...,None];c=c*(1-.8*lips)+np.array((.20,.025,.025))*.8*lips   # the closed mouth sits in the modelled crease
    for s in (1,-1):
        for _ in range(4):
            a,b=s*(.45+r.random()*.30),-.20-r.random()*.12;c-=(np.exp(-((u-a)**2+(v-b)**2)/.011**2)*.24)[...,None]*np.array((.9,.55,.45))
    return picture(key,'pig_skin',srgb(c))
FIELD=math.radians(100)
def palette(key,suit,second,accent,iris,visor,shell,shell2):
    """Materials that belong to the driver. They all disappear in the driver's own view."""
    M=kit.material;return {
        'skin':M('PigSkin','vinyl',(.84,.37,.27),.44,maps={'base':complexion(key)}),'nostril':M('PigNostril','plastic',(.20,.03,.03),.5),'eye':M('PigEye','plastic',(.86,.85,.82),.07),
        'iris':M('PigIris','plastic',iris,.08),'iris2':M('PigIrisInner','plastic',tuple(v*.45 for v in iris),.08),'lash':M('PigLash','plastic',(.03,.012,.01),.3),'pupil':M('PigPupil','plastic',(.004,.004,.005),.06),'glint':M('PigGlint','lamp',(1,1,1),.1,glow=1.2),'brow':M('PigBrow','fabric',(.022,.012,.010),.7),
        'shell':M('HelmetShell','paint',shell,.3,flake=.25),'shell2':M('HelmetSecond','paint',shell2,.3,flake=.05),'mark':M('HelmetMark','paint',accent,.3,flake=.1),'rim':M('HelmetRim','metal',(.36,.37,.39),.32,1.),'lining':M('HelmetLining','fabric',(.018,.018,.02),.85),
        'visor':M('HelmetVisor','glass',visor,.03,opacity=.03),'suit':M('SuitMain','fabric',suit,.62,weave_mm=1.2),'suit2':M('SuitSecond','fabric',second,.62,weave_mm=1.2),'suit3':M('SuitAccent','fabric',accent,.55,weave_mm=1.2),
        'glove':M('GloveLeather','leather',tuple(v*.86 for v in accent),.50),'belt':M('PilotBelt','fabric',(.02,.02,.022),.7),'buckle':M('PilotBuckle','metal',(.6,.6,.62),.25,1.)}
NAMES=('PigSkin','PigIrisInner','PigLash','PigNostril','PigEye','PigIris','PigPupil','PigGlint','PigBrow','HelmetShell','HelmetSecond','HelmetMark','HelmetRim','HelmetLining','HelmetVisor','SuitMain','SuitSecond','SuitAccent','GloveLeather','PilotBelt','PilotBuckle')

def face(parent,at,m):
    c=Vector(at);a,b,h=.350,.372,.352
    def shape(d):
        r=1/np.sqrt((d[:,0]/a)**2+(d[:,1]/b)**2+(d[:,2]/h)**2)
        for s in (1,-1):
            r+=.030*bump(d,(.70,.62*s,-.34),.30)-.016*bump(d,(.90,.36*s,.13),.17,.05)+.010*bump(d,(.85,.34*s,.42),.14)
        r+=.060*bump(d,(1,0,-.16),.095,.165)-.004*bump(d,(1,0,-.16),.04,.13)
        for s in (1,-1):r-=.030*bump(d,(1,.082*s,-.155),.030,.022)
        az,el=np.arctan2(d[:,1],d[:,0]),np.arctan2(d[:,2],np.hypot(d[:,0],d[:,1]));line=-.50+.55*az**2;near=(np.abs(az)<.30)*(d[:,0]>0)*np.cos(np.clip(az/.30,-1,1)*math.pi/2)**.5
        r+=-.018*near*np.exp(-((el-line)/.022)**2)+.008*near*np.exp(-((el-line+.075)/.05)**2);return r
    head=sculpt('PigHead',shape,[m['skin']],parent,at,rows=170,cols=200);on=Surface(head);view=around(at)
    unwrap(head,lambda p:np.clip(np.stack([np.arctan2(p[:,1]-c.y,p[:,0]-c.x),np.arctan2(p[:,2]-c.z,np.hypot(p[:,0]-c.x,p[:,1]-c.y))],-1)/FIELD*.5+.5,.002,.998))
    for s in (1,-1):
        decal('PigNostril',[(s*.082+.021*math.cos(t),-.156+.031*math.sin(t)) for t in np.linspace(0,TAU,20,endpoint=False)],view,on,m['nostril'],parent,.0006,.012)
        eye(parent,c+Vector((.268,s*.137,.052)),s,m)
        # A thick angry brow, low toward the snout.
        path=[on.ray(*view(s*u,v)) for u,v in ((.17,.36),(.30,.445),(.46,.485),(.62,.45))];tube('PigBrow',[p+n*.010 for p,n in path],[.013,.021,.019,.007],m['brow'],parent,sides=12,flat=.7)
def eye(parent,at,s,m):
    """Eyeball turned slightly outward, with iris ring, pupil, wet shine and lashes."""
    look=Euler((0,.02,s*.20)).to_matrix();size=.094
    def paint(q):
        a=math.acos(max(-1,min(1,q.normalized().x)));return 2 if a<.27 else 4 if a<.34 else 1 if a<.50 else 3 if a<.545 else 0
    ball=sculpt('PigEye',lambda d:np.full(len(d),size)*(1+.05*bump(d,(1,0,0),.42)),[m['eye'],m['iris'],m['pupil'],m['lash'],m['iris2']],parent,(0,0,0),rows=140,cols=96,paint=paint)
    ball.data.transform(Matrix.Translation(at)@Matrix.Diagonal((.70,1,1.18,1))@look.to_4x4())
    fix=lambda y,z,r:(Vector(at)+Matrix.Diagonal((.70,1,1.18))@(look@Vector((math.sqrt(max(0,1-y*y-z*z)),y,z))*size*1.055),r)
    for y,z,r in ((.12,.24,.017),(-.16,-.20,.008)):p,r=fix(y,z,r);egg('PigGlint',p,(r*.35,r,r),m['glint'],parent,rows=16,cols=20)
    lid=[Vector(at)+Matrix.Diagonal((.70,1,1.18))@(look@Vector((math.cos(v)*math.cos(u),math.cos(v)*math.sin(u),math.sin(v)))*size*1.03) for u,v in ((-1.05*s,.34),(-.65*s,.74),(0,.92),(.65*s,.80),(1.12*s,.42))]
    tube('PigLid',lid,[.004,.0085,.0105,.010,.004],m['pupil'],parent,sides=10)

def helmet(parent,at,m,style):
    """Open-face helmet: beast brow over the visor, crest, pads and small folded pig ears."""
    c=Vector(at);A=(.415,.432,.428)
    def edge(ph):
        up=np.sin(ph);side=np.cos(ph);b=np.where(up>0,.62,.80);w=1.02;r=1/((np.abs(side)/w)**2.8+(np.abs(up)/b)**2.8)**(1/2.8);k=np.angle(np.exp(1j*(ph-math.pi/2)));return r-.15*np.exp(-(k/.20)**2)
    def shape(d,grow=0.):
        r=1/np.sqrt((d[:,0]/A[0])**2+(d[:,1]/A[1])**2+(d[:,2]/A[2])**2);top=np.clip(d[:,2]*1.6+d[:,0]*.35,0,1)
        r=r+.026*np.exp(-(d[:,1]/.13)**2)*top+.035*bump(d,(.62,0,-.62),.30,.1);r+=.020*bump(d,(.72,0,.62),.10,.05)
        for s in (1,-1):r+=.018*bump(d,(.70,.42*s,.60),.12,.06)+.016*np.exp(-((d[:,1]*s-.45)/.06)**2)*np.clip(d[:,2]*1.5,0,1)*np.clip(.6-d[:,0],0,1)
        # Tail fairing and a flat lower rim.
        r+=.035*bump(d,(-1,0,.10),.35);low=np.where(d[:,2]<-.05,.345/np.maximum(1e-6,-d[:,2]),9.);return np.minimum(r,low)+grow
    shell=sculpt('Helmet',shape,[m['shell']],parent,at,rows=110,cols=180,opening=edge);on=Surface(shell);view=around(at)
    inner=sculpt('HelmetInner',lambda d:shape(d,-.024),[m['lining']],parent,at,rows=70,cols=160,opening=edge);inner.data.flip_normals();inner['faces']='set'
    ph=np.linspace(0,TAU,120,endpoint=False);th=edge(ph);d=np.stack([np.cos(th),np.sin(th)*np.cos(ph),np.sin(th)*np.sin(ph)],-1);loop=[c+Vector(q)*float(r) for q,r in zip(d,shape(d,-.010))]
    cord('HelmetRim',[*loop],.017,m['rim'],parent,True,10)
    glass=sculpt('Visor',lambda d:shape(d,-.012)*(1-.0*d[:,0]),[m['visor']],parent,at,rows=40,cols=120)
    b=bmesh.new();b.from_mesh(glass.data);bmesh.ops.delete(b,geom=[f for f in b.faces if beyond(f.calc_center_median()-c,edge)],context='FACES');b.to_mesh(glass.data);b.free()
    L=lambda pts,mat,lift=.0012:[decal('HelmetMark',[(s*u,v) for u,v in pts],view,on,m[mat],parent,lift,.02) for s in (1,-1)]
    L([(.16,.72),(.60,.93),(.66,.80),(.30,.62)],'mark');L([(.05,1.32),(.05,.90),(.10,.82),(.14,.90),(.12,1.40)],style.get('crest','mark'))
    L([(1.02,.86),(1.5,.62),(2.2,.52),(2.7,.62),(2.2,.38),(1.45,.42)],'shell2');L([(1.42,.02),(1.9,-.12),(2.6,-.02),(2.0,-.32),(1.5,-.34)],'mark')
    for s in (1,-1):
        seam('HelmetSeam',[(s*u,v) for u,v in ((.10,1.38),(.36,1.02),(.80,.98),(1.25,.72),(1.42,.38))],view,on,m['belt'],parent,.010);seam('HelmetSeam',[(s*u,v) for u,v in ((1.12,-.30),(1.6,-.48),(2.3,-.42),(3.05,-.46))],view,on,m['belt'],parent,.010)
        for k in range(3):decal('HelmetVent',stripe([(s*(1.95+.20*k),.86-.05*k),(s*(2.06+.20*k),.66-.05*k)],.055),view,on,m['belt'],parent,.0016,.015)
        p=[on.ray(*view(s*u,v)) for u,v in ((1.75,.30),(2.2,.36),(2.65,.30),(math.pi,.26))];tube('HelmetLip',[q+n*.012 for q,n in p],[.004,.018,.024,.024],m['shell2'],parent,sides=12,flat=.45)
    # Beast nose above the visor.
    nose=decal('HelmetNose',smooth_outline([(-.15,.98),(.15,.98),(.13,.74),(0,.60),(-.13,.74)],2),view,on,m['suit2'],parent,.004,.015)
    for s in (1,-1):
        p=c+Vector((-.02,s*.415,-.02));side=Vector((0,s,0))
        lathe('HelmetPad',[(.128,-.03),(.128,.010),(.118,.028),(.092,.034),(.088,.026),(.060,.026),(.052,.036),(0,.040)],[m['shell2'],m['mark']],parent,p,side,64,paint=lambda i:1 if i in (3,4,5) else 0)
        ear(parent,c+Vector((-.10,s*.235,.335)),s,m)
def beyond(q,edge):
    d=q.normalized();return math.acos(max(-1,min(1,d.x)))>float(edge(np.array([math.atan2(d.z,d.y)]))[0])*.995
def ear(parent,at,s,m):
    """Cupped triangular ear with a soft tip bent forward."""
    def leaf(name,k,inset,mat):
        rows=[]
        for i in range(9):
            t=i/8;w=.092*k*(1-t**1.7)**.62*(1+.25*math.sin(math.pi*t))+.003;row=[]
            for j in range(16):
                a=TAU*j/16;u=math.cos(a);v=math.sin(a);x=(.030*k*v*(1-t*.6))+.055*(u*u-.5)*(1-t*.5)*.6-.0+.075*t**2.4+inset;row.append(Vector((x,w*u,.21*k*t-.02)))
            rows.append(row)
        o=skin(name,rows,[mat],parent,levels=1);o.data.transform(Matrix.Translation(at)@Euler((-s*.42,-.10,s*.25)).to_matrix().to_4x4());return o
    leaf('HelmetEar',1.,0,m['shell']);leaf('HelmetEarInner',.74,.022,m['suit2'])

def torso(parent,at,m):
    """Suit with collar, chest plates and a five-point harness. at is the middle of the chest."""
    c=Vector(at);oval=lambda z,a,b,x=0:[c+Vector((x+a*math.cos(t),b*math.sin(t),z)) for t in (TAU*k/20 for k in range(20))]
    body=skin('Suit',[oval(-.40,.15,.20,-.02),oval(-.28,.19,.235),oval(-.10,.20,.245,.02),oval(.06,.18,.245,.02),oval(.15,.14,.20,0),oval(.20,.10,.13,0),oval(.24,.09,.10,0)],[m['suit']],parent,levels=3);on=Surface(body);view=lambda u,v:(c+Vector((2,u,v)),(-1,0,0))
    decal('SuitPlate',smooth_outline([(-.085,.10),(.085,.10),(.10,.03),(0,-.05),(-.10,.03)],1),view,on,m['suit3'],parent,.003,.015)
    for s in (1,-1):
        decal('SuitSide',[(s*.13,.13),(s*.24,.16),(s*.24,-.3),(s*.17,-.3),(s*.15,-.05)],view,on,m['suit2'],parent,.0012,.02)
        decal('Belt',stripe([(s*.10,.20),(s*.105,.08),(s*.07,-.10),(s*.02,-.20)],.046),view,on,m['belt'],parent,.006,.015)
        decal('BeltPiping',stripe([(s*.122,.20),(s*.127,.08),(s*.092,-.10),(s*.04,-.20)],.005),view,on,m['suit3'],parent,.0072,.01)
        box('BeltClip',(.012,.05,.032),c+Vector((.208,s*.098,.0)),m['buckle'],parent,None,.004)
    lathe('Buckle',[(.036,0),(.036,.012),(.028,.018),(0,.018)],[m['buckle']],parent,c+Vector((.205,0,-.16)),(1,0,0),32)
    lathe('Collar',[(.105,0),(.118,.02),(.112,.055),(.095,.06),(.09,.02)],[m['suit2']],parent,c+Vector((0,0,.17)),(0,0,1),48)
def sleeve(parent,a,elbow,b,m,s,thick=.062):
    """Arm in heavy cloth; ripples gather at the elbow and the cuff."""
    n=64;pts=resample([a,elbow,b],n);r=[(thick*(1.12-.34*t)+.0042*math.sin(t*62)*(math.exp(-((t-.5)/.12)**2)+.8*math.exp(-((t-.93)/.07)**2)))for t in (i/(n-1) for i in range(n))]
    rad=[(v,) for v in r];tube('Sleeve',pts,r,m['suit'],parent,28,steps=n);egg('Shoulder',a,(thick*1.35,thick*1.3,thick*1.2),m['suit2'],parent)
    mid=pts[n//2];egg('ElbowPad',mid+Vector((-.004,s*.022,-.012)),(thick*.86,thick*.66,thick*.8),m['suit2'],parent)
    t=(pts[-1]-pts[-6]).normalized();lathe('Cuff',[(.040,-.05),(.058,-.045),(.062,-.02),(.058,.0),(.044,.004)],[m['glove']],parent,pts[-1],t,56)
    for h,q in ((-.004,.0585),(-.043,.0590)):lathe('CuffPiping',[(q-.002,-.003),(q+.0018,-.002),(q+.0018,.002),(q-.002,.003)],[m['belt']],parent,pts[-1]+t*h,t,56)
    lathe('CuffStrap',[(.0600,-.031),(.0632,-.030),(.0634,-.016),(.0600,-.015)],[m['suit2']],parent,pts[-1],t,56)
def glove(parent,at,axis,back,m,s):
    """Hand around a grip. axis runs along the grip, back points from the grip to the palm."""
    z=Vector(axis).normalized();x=(Vector(back)-z*Vector(back).dot(z)).normalized();y=z.cross(x);c=Vector(at);P=lambda a,b,h:c+x*a+y*b+z*h;turn=Matrix((x,y,z)).transposed();R=.034
    egg('Glove',P(.040,0,0),(.036,.044,.056),m['glove'],parent,turn.to_euler());egg('GlovePlate',P(.066,0,.002),(.016,.030,.038),m['suit2'],parent,turn.to_euler())
    for k in range(4):
        h=(k-1.5)*.0265;r=.0165-.001*abs(k-1.5);path=[P(R*1.15*math.cos(a)+.008*(1-i/6),s*R*1.12*math.sin(a),h+.003*i*(k-1.5)*.0) for i,a in enumerate(math.radians(q) for q in (25,58,92,128,165,200,226))]
        tube('GloveFinger',path,[r*1.12,r*1.1,r*1.12,r,r*1.02,r*.92,r*.55],m['glove'],parent,14);tube('GloveSeam',[q+(q-c).normalized()*(r*1.02) for q in path[1:5]],.0011,m['belt'],parent,6);egg('GloveKnuckle',path[1]+(path[1]-c).normalized()*.008,(.012,.012,.011),m['suit2'],parent,rows=16,cols=20)
    thumb=[P(R*1.2*math.cos(a),-s*R*1.2*math.sin(a),.030+.010*i) for i,a in enumerate(math.radians(q) for q in (20,60,100,140,165))];tube('GloveThumb',thumb,[.017,.0185,.018,.017,.009],m['glove'],parent,14)
