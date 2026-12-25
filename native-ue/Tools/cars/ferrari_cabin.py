"""Cabin of the Ferrari GT: lining, dual-hood dash, console, doors and seats. The driver sits on the left."""
import math
import bmesh,bpy
import numpy as np
import kit,ferrari_body as shape,open_wheel_cockpit as pit
from ferrari_steering import instruments,needle,paddles,readouts,wheel
from open_wheel_field import carve,join,meet,paint_split,shade,skin,slab,slope,curve_of
from open_wheel_geo import *
from open_wheel_steering import palette,rounded

SEAT=.36;HUB=(.285,SEAT,.722);TILT=22.;EYE=(-.215,SEAT,.950);PITCH=-6.;FOV=78.;TAN=(.235,.070,.018)
smooth=shape.smooth

def rig():return {'eye':[EYE[0]*100,-EYE[1]*100,EYE[2]*100],'eye_pitch':PITCH,'eye_fov':FOV,'steering_wheel_ratio':2.2,'steering_wheel_tilt':-TILT,'size':[456.5,195.8,118.7],'hidden_in_cockpit':pit.hidden(),'readouts':readouts(SEAT)}

def finishes():
    m=kit.material
    return {'black':m('LeatherBlack','leather',(.014,.014,.015),.52),'tan':m('LeatherTan','leather',TAN,.5),'suede':m('Suede','fabric',(.016,.016,.017),.92,weave_mm=.6),'carpet':m('Carpet','fabric',(.012,.012,.013),.95,weave_mm=2.),'thread':m('Thread','fabric',(.42,.15,.045),.7),'carbon':m('CabinCarbon','carbon',(.02,.02,.021),.3),'alu':m('CabinAlloy','metal',(.50,.50,.52),.28,1.),'dark':m('CabinDark','metal',(.05,.05,.055),.38,1.),'trim':m('PillarTrim','plastic',(.022,.022,.023),.6),'plastic':m('CabinBlack','plastic',(.012,.012,.013),.45),'gloss':m('PianoBlack','plastic',(.004,.004,.005),.12),'gap':m('CabinGap','plastic',(.002,.002,.002),.9),
        'screen':m('ClusterGlass','display',(.002,.0025,.003),.12,glow=.02),'lit':m('ClusterWhite','display',(.80,.86,.92),glow=.9),'amber':m('ClusterAmber','display',(.95,.45,.03),glow=.9),'red':m('ClusterRed','display',(.95,.03,.02),glow=.9),'blue':m('ClusterBlue','display',(.06,.42,.90),glow=.8),'dim':m('ClusterDim','display',(.10,.12,.14),glow=.6),'mirror':m('InnerMirror','chrome',(.78,.80,.83),.03),'strap':m('SeatBelt','fabric',(.30,.008,.008),.75,weave_mm=1.2),'button':m('BuckleRed','plastic',(.60,.012,.01),.4),'yellow':m('CabinYellow','plastic',(.86,.55,.012),.3),'ink':m('CabinInk','plastic',(.006,.006,.006),.3)}

def lining(shell,into,m,trim_m):
    """Inner face of roof and pillars: the outer skin moved inwards, with reveals around every window."""
    names=[x.name for x in shell.data.materials];glass={i for i,n in enumerate(names) if n in('Glass','Windscreen','RearGlass')};b=bmesh.new();b.from_mesh(shell.data);b.verts.ensure_lookup_table();g=slope(shape.whole,np.array([v.co for v in b.verts],np.float32));g/=np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-6);normal={v:V(n) for v,n in zip(b.verts,g.tolist())}
    for _ in range(10):normal={v:(n+sum((normal[e.other_vert(v)] for e in v.link_edges),V((0,0,0)))/max(1,len(v.link_edges))).normalized() for v,n in normal.items()}  # calm pillars
    inside=lambda c:-.70<c.x<1.13 and c.z>(.760 if c.x>-.25 else .56) and abs(c.y)<(.80 if c.x>-.50 and c.z>.74 else .735 if c.z>.74 else .96);keep=[f for f in b.faces if f.material_index not in glass and inside(f.calc_center_median())];chosen=set(keep);out,rim=bmesh.new(),bmesh.new();low,high,deep={},{},{};depth=.030
    def under(v):
        if v not in low:low[v]=out.verts.new(v.co-normal[v]*depth)
        return low[v]
    def edge(v,store,d):
        if v not in store:store[v]=rim.verts.new(v.co-normal[v]*d)
        return store[v]
    for f in keep:face(out,[under(v) for v in f.verts][::-1])
    for f in keep:
        for loop in f.loops:
            other=[g for g in loop.edge.link_faces if g is not f]
            if other and other[0].material_index in glass:p,q=loop.vert,loop.link_loop_next.vert;face(rim,(edge(p,high,.0004),edge(p,deep,depth),edge(q,deep,depth),edge(q,high,.0004)))
    b.free();from_bmesh('Reveal',rim,m['gap'],into,angle=50);return from_bmesh('Lining',out,m['suede'],into,angle=50)

def pillars(shell,into,m):
    """Moulded covers over the windscreen pillars, one clean sweep from the dash to the roof."""
    on=Skin(shell);line=[p for p in shape.SCREEN if p[1]>.30 and p[0]>.24];cx,cy=.60,.0
    for s in(-1,1):
        path,ups=[],[]
        for x,y in line:
            d=V((0,1,0)) if y>.545 else V((x-cx,y-cy,0)).normalized();q=V((x,y,0))+d*(shape.PILLAR*.5);h=on.hit((q.x,s*q.y,1.6),(0,0,-1))
            if h and h[0].z>.76:path.append(h[0]-h[1]*.040);ups.append(h[1])
        if len(path)<4:print('PILLAR',len(path));continue
        path=curve(path,70);ups=[ups[min(len(ups)-1,round(i*(len(ups)-1)/69))] for i in range(70)]
        for _ in range(3):path=[path[0]]+[(a+b*2+c)/4 for a,b,c in zip(path,path[1:],path[2:])]+[path[-1]]
        ups=[sum(ups[max(0,i-9):i+10],V((0,0,0))).normalized() for i in range(len(ups))];n=len(path);rows=[]
        for i,(p,u) in enumerate(zip(path,ups)):
            t=(path[min(n-1,i+1)]-path[max(0,i-1)]).normalized();side=t.cross(u).normalized();rows.append([p+side*a+u*b for a,b in circle(24,.034,.013,3.)])
        smoothed=[[(rows[max(0,i-1)][j]+rows[i][j]*2+rows[min(n-1,i+1)][j])/4 for j in range(24)] for i in range(n)];grid('PillarTrim',smoothed,m['trim'],into,around=True,caps=True)

def dash(into,m):
    """Two hoods, one for each seat, melted into a full-width shelf, with a centre stack."""
    def field(X,Y,Z):
        shelf=slab(X,Y,Z,.60,1.10,-1,.735,.60,.795,.05)+.05*smooth(.55,.75,Y)*0;lowpart=slab(X,Y,Z,.66,1.0,-1,.735,.42,.66,.05);f=join(shelf,lowpart,.05)
        u=np.abs(Y-SEAT)/.225;v=np.abs(Z-.715)/.118;hood=(np.power(np.power(u,2.8)+np.power(v,2.8)+1e-9,1/2.8)-1)*.118;hood=meet(meet(hood,.500+.9*np.maximum(.80-Z,0)*.45-X,.012),X-1.0,.05);f=join(f,hood,.055)
        u=np.abs(Y-SEAT)/.198;v=np.abs(Z-.717)/.094;hole=(np.power(np.power(u,3.2)+np.power(v,3.2)+1e-9,1/3.2)-1)*.094;f=carve(f,meet(hole,X-.612,.01),.008)
        stack=slab(X+.42*(Z-.60),Y,Z,.560,.80,-1,.088,.42,.775,.022);f=join(f,stack,.03)
        for y,z,r,x in((.655,.700,.043,.70),):f=carve(f,meet(np.sqrt((Y-y)**2+(Z-z)**2)-r,X-x,.01),.006)
        return meet(f,shape.hull(X,Y,Z)+.022,.01)
    o=skin('Dash',field,(.42,1.12,.75,.40,.86),.0055,m['black'],into,keep=.095);paint_split(o,lambda x,y,z:np.maximum(z-.635,.105-y),m['tan']);paint_split(o,lambda x,y,z:np.maximum(np.maximum(((np.abs(y-SEAT)/.194)**3.2+(np.abs(z-.717)/.090)**3.2)-1,.505-x),x-.9),m['plastic']);shade(o,field);bpy.context.view_layer.update();on=Skin(o)
    for s in(-1,1):
        on.line('Stitch',[(-.2,s*(.115+.60*i/40),.647) for i in range(41)],(1,0,0),m['thread'],into,.0022,.0010,n=110);on.line('Blade',[(-.2,s*(.110+.61*i/40),.628) for i in range(41)],(1,0,0),m['alu'],into,.0060,.0012,n=110)
        ring=[(-.2,s*(SEAT+.212*math.cos(a)*abs(math.cos(a))**(-.28)),.715+.106*math.sin(a)*abs(math.sin(a))**(-.28)) for a in [2*math.pi*(i+.37)/90 for i in range(90)]];on.line('HoodStitch',ring,(1,0,0),m['thread'],into,.0020,.0010,closed=True,n=140)
        # Turbine vents at the outer ends.
        at=lambda r,y,x:None;c=V((.612,s*.655,.700))
        for prof,mat in(([(.046,0),(.046,-.008),(.0435,-.010),(.040,-.006),(.039,.030)],m['alu']),([(.014,-.004),(.012,-.008),(0,-.009)],m['alu']),([(.039,.034),(0,.034)],m['gap'])):lathe('Vent',prof[::-1],mat,into,n=56,axis='X',at=c)
        for i in range(12):
            a=2*math.pi*i/12;box('Vane',(.020,.0022,.026),c+V((.008,math.sin(a)*.026,math.cos(a)*.026)),m['dark'],into,bevel=.0006,segments=1,turn=(-math.degrees(a),0,24))
        on.line('Top',[(x,s*.035,1.2) for x in(.62,.8,1.02)],(0,0,-1),m['thread'],into,.0020,.0008)
    return on

def stack(into,m):
    """Portrait touch screen, switch row, gated selector and carbon console."""
    M=basis((.492,0,.690),(0,-1,0),(.40,0,1));plate('TabletFrame',rounded(.150,.186,.012),.012,m['alu'],into,M,bevel=.003);plate('Tablet',rounded(.144,.180,.010),.0135,m['gloss'],into,M,bevel=.003);plate('TabletGlass',rounded(.132,.166,.006),.0010,m['screen'],into,M@Matrix.Translation((0,0,.0070)),bevel=.0002)
    put=lambda t,size,c,u,v,**k:lettering('Text',t,size,m[c],into,M@Matrix.Translation((u,v,.0078)),depth=.0001,**k);bar=lambda u,v,a,b,c:plate('Bar',rounded(a,b,min(a,b)*.3,3,u,v),.0001,m[c],into,M@Matrix.Translation((0,0,.0078)),bevel=0.)
    put('OCTANE GT',.0085,'lit',0,.071,spacing=1.2);bar(0,.0625,.118,.0005,'dim')
    for i,(a,b,c) in enumerate((('MEDIA','RADIO','lit'),('MAP','CIRCUIT','lit'),('CAR','SETTINGS','amber'))):
        v=.047-.0245*i;bar(-.050,v,.015,.015,('blue','red','amber')[i]);put(a,.0060,'dim',-.037,v+.0045,align='LEFT');put(b,.0078,c,-.037,v-.0040,align='LEFT')
    put('CLIMATE',.0085,'lit',0,-.028);put('AUTO',.0065,'amber',0,-.0385)
    for i in range(5):bar(-.046+.023*i,-.064,.0185,.0165,'dim')
    for i,t in enumerate(('AC','FAN','REC','SEAT','MENU')):lettering('Text',t,.0048,m['lit'],into,M@Matrix.Translation((-.046+.023*i,-.064,.0082)),depth=.0001)
    # Console between the seats.
    top=curve_of([(-.56,.505),(-.30,.480),(0,.440),(.30,.430),(.52,.470),(.60,.500)]);wide=curve_of([(-.56,.105),(.1,.092),(.60,.082)])
    def field(X,Y,Z):return meet(meet(meet(Y-wide(X),Z-top(X),.030),X-.66,.02),-.56-X,.02)
    o=skin('Console',field,(-.60,.68,.14,.14,.56),.006,m['black'],into,keep=.3);paint_split(o,lambda x,y,z:np.maximum(np.maximum(y-.062,.03-x),.38-z),m['carbon']);paint_split(o,lambda x,y,z:np.maximum(np.maximum(y-.075,x+.13),.40-z),m['tan']);shade(o,field);bpy.context.view_layer.update();on=Skin(o)
    for s in(-1,1):on.line('ConsoleEdge',[(x,s*.0655,.8) for x in(.03,.2,.4,.56)],(0,0,-1),m['alu'],into,.0055,.0010);on.line('ConsoleStitch',[(x,s*.0800,.8) for x in(-.52,-.3,0,.3,.55)],(0,0,-1),m['thread'],into,.0020,.0010)
    z=float(top(np.float32(.26)));G=basis((.255,0,z+.0035),(0,-1,0),(1,0,.02));slot=lambda u:rounded(.0095,.052,.0045,5,u,0);plate('Gate',rounded(.076,.112,.014),.006,m['alu'],into,G,bevel=.0015,holes=[slot(u) for u in(-.022,0,.022)]);plate('GateBase',rounded(.070,.106,.010),.002,m['gap'],into,G@Matrix.Translation((0,0,-.0035)))
    for u,v,t in((-.022,.012,'M'),(0,-.012,'A'),(.022,.012,'R')):plate('Lever',rounded(.0082,.026,.0036,4,u,v),.022,m['alu'],into,G@Matrix.Translation((0,0,.008)),bevel=.002);lettering('Gear',t,.0080,m['ink'],into,G@Matrix.Translation((u,-.042,.0031)),depth=.0004,bold=.04)
    for i,y in enumerate((-.034,.034)):
        zz=float(top(np.float32(.12)));lathe('Cup',[(.029,.002),(.031,.003),(.033,.001),(.0335,-.002)][::-1],m['alu'],into,n=48,axis='Z',at=(.13,y,zz+.002));lathe('CupHole',[(.0,.0012),(.0290,.0012)][::-1],m['gap'],into,n=48,axis='Z',at=(.13,y,zz+.001))
    for i in range(4):zz=float(top(np.float32(.365)));box('Key',(.020,.0215,.007),(.365,-.036+.024*i,zz+.003),m['gloss'],into,bevel=.002)

def doors(into,m):
    """Door cards that follow the outer skin, with armrest, pull, pocket and speaker."""
    face=lambda X,Z:shape.PLAN(X)-.125-.10*np.maximum(Z-.56,0)-.028*np.exp(-((Z-.44)/.10)**2)*0
    def field(X,Y,Z):
        f=meet(meet(face(X,Z)-Y,Z-.800,.018),.17-Z,.02);rest=slab(X,Y,Z,-.42,.42,.63,1.,.500,.560,.022);f=join(f,rest+.20*np.maximum(X-.1,0),.045);pocket=slab(X,Y,Z,-.30,.50,.5,.835,.235,.385,.030);f=carve(f,pocket,.012);grip=slab(X,Y,Z,-.02,.17,.5,.800,.590,.640,.020);f=carve(f,grip,.010);f=meet(meet(f,-.57-X,.01),X-.93,.01);return meet(f,shape.hull(X,Y,Z)+.022,.01)
    o=skin('Doors',field,(-.60,.95,.90,.15,.82),.007,m['black'],into,keep=.10);paint_split(o,lambda x,y,z:np.maximum(np.abs(z-.455-.10*x)-.055-.02*smooth(.1,-.4,x),y-.80),m['tan']);paint_split(o,lambda x,y,z:np.maximum(z-.238,.17-z),m['carpet']);shade(o,field);bpy.context.view_layer.update();on=Skin(o)
    for s in(-1,1):
        way=(0,s,0);on.line('DoorStitch',[(x,s*.3,.740-.03*x) for x in(-.55,-.2,.2,.6,.9)],way,m['thread'],into,.0022,.0010);on.line('DoorBlade',[(x,s*.3,.572+.035*max(0,x)) for x in(-.50,-.2,.2,.5,.85)],way,m['alu'],into,.0085,.0015)
        h=on.hit((.62,s*.3,.40),way);M=basis(h[0]-V((0,s*.002,0)),(s,0,0),(0,0,1));plate('Speaker',rounded(.17,.17,.080,10),.006,m['alu'],into,M,bevel=.002);plate('Grille',rounded(.158,.158,.076,10),.0068,m['plastic'],into,M,bevel=.001)
        for i in range(-7,8):
            for j in range(-7,8):
                if i*i+j*j<52:lathe('Dot',[(0,.0036),(.0022,.0036)][::-1],m['gap'],into,n=6,axis='Z').data.transform(M@Matrix.Translation((i*.0095+(j%2)*.0047,j*.0088,0)))
        h=on.hit((.075,s*.3,.655),way);tube('Pull',curve([V((.17,s*.755,.610)),V((.15,s*.722,.628)),V((.075,s*.712,.632)),V((0,s*.722,.624)),V((-.02,s*.755,.606))],30),1,m['alu'],into,section=circle(16,.0055,.011,3))
        for i in range(3):box('Window',(.032,.018,.008),(.33+.045*i,s*.690,.5665-.012*0),m['alu'],into,bevel=.0025)

LEAN=math.radians(13);BASE=(-.395,.285)
def seats(into,m):
    c,sn=math.cos(LEAN),math.sin(LEAN)
    def field(X,Y,Z):
        u=Y-SEAT;a=np.abs(u);t=(X-BASE[0])*-sn+(Z-BASE[1])*c;n=(X-BASE[0])*c+(Z-BASE[1])*sn
        pleat=.0045*(np.abs(np.sin(t*math.pi/.052))**.6-1)*smooth(.125,.110,a);w=np.interp(t,[0,.30,.46,.60,.72],[.215,.235,.215,.150,.125]).astype(np.float32);edge=np.interp(t,[0,.06,.42,.54],[.045,.085,.075,.0]).astype(np.float32)
        back=meet(meet(np.maximum(a-w,0)-.0+np.maximum(-w,a-w)*0+(a-w),n-.020-pleat-edge*smooth(.105,.185,a),.040),meet(-.055-n+.035*np.maximum(t-.4,0),meet(t-.700,-.06-t,.04),.03),.030)
        head=meet(slab(n,a,t,-.05,.052,-1,.112,.565,.695,.030),n-.060+.35*np.maximum(.60-t,0),.02);back=join(back,head,.03)
        seat_pleat=.0045*(np.abs(np.sin((X+.40)*math.pi/.060))**.6-1)*smooth(.125,.110,a);rise=.055*smooth(-.20,.14,X)+.060*smooth(.115,.195,a)*smooth(.20,.02,X)
        cushion=meet(meet(a-.245,Z-.318-seat_pleat-rise,.045),meet(meet(X-.145,-.42-X,.05),.19-Z,.02),.03);f=join(back,cushion,.030)
        for y0 in(.060,):f=carve(f,slab(n,a,t,-.2,.2,.038,.092,.508,.545,.010),.006)
        return f
    o=skin('Seats',field,(-.66,.18,.63,.17,1.04),.0055,m['black'],into,keep=.095)
    insert=lambda x,y,z:np.maximum(np.abs(y-SEAT)-.128,((x-BASE[0])*-sn+(z-BASE[1])*c)-.485);paint_split(o,lambda x,y,z:np.maximum(insert(x,y,z),np.minimum(-((x-BASE[0])*c+(z-BASE[1])*sn),.0)*0-.001+np.where(((x-BASE[0])*c+(z-BASE[1])*sn)<-.01,1.,0.)),m['tan']);shade(o,field);bpy.context.view_layer.update();on=Skin(o);d=(-c,0,-sn);p=lambda t,n:(BASE[0]-sn*t+c*n,BASE[1]+c*t+sn*n)
    for s in(-1,1):
        for e in(-1,1):
            line=[(p(t,.30)[0],s*SEAT+e*.1300,p(t,.30)[1]) for t in(.05,.15,.25,.35,.47)];on.line('Seam',line,d,m['thread'],into,.0022,.0010);on.line('Seam',[(x,s*SEAT+e*.1300,.62) for x in(-.33,-.2,-.05,.10)],(0,0,-1),m['thread'],into,.0022,.0010)
        x,z=p(.63,.30);on.decal(lettering('SeatName','GT',.046,m['thread'],into,basis((x,s*SEAT,z),(0,1,0),(-sn,0,c)),depth=.0008,bold=.03,slant=.18),d,lift=.0010)
        # Seat belt over the shoulder side and buckle by the tunnel.
        w=[V((-.565,s*.62,.93)),V((-.50,s*.605,.80)),V((-.44,s*.600,.55)),V((-.40,s*.615,.30))];rows=[[q+V((dx,0,0)) for dx in(-.022,.022)] for q in curve(w,30)];grid('BeltStrap',rows,m['strap'],into,flip=s<0,angle=0);grid('BeltStrap',rows,m['strap'],into,flip=s>0,angle=0);box('Buckle',(.030,.020,.062),(-.285,s*.128,.405),m['plastic'],into,bevel=.006,turn=(0,12,0));box('BuckleKey',(.016,.012,.006),(-.279,s*.128,.437),m['button'],into,bevel=.0015,turn=(0,12,0))
        box('Rail',(.52,.030,.020),(-.13,s*(SEAT+.19),.182),m['dark'],into,bevel=.004);box('Rail',(.52,.030,.020),(-.13,s*(SEAT-.19),.182),m['dark'],into,bevel=.004)

def shell(into,m):
    """Floor, footwell, bulkhead, pedals and mirror."""
    grid('Floor',[[V((x,y,.168+.16*smoothstep(.75,1.12,x))) for y in [-.80+1.6*j/16 for j in range(17)]] for x in [-.62+1.75*i/28 for i in range(29)]],m['carpet'],into,flip=True);grid('Firewall',[[V((1.02,y,z)) for y in(-.8,0,.8)] for z in(.16,.5,.80)],m['carpet'],into,flip=True)
    rows=[[V((-.605-.02*(y/.7)**2,y*(1. if z<.72 else .90),z)) for y in [-.80+1.6*j/16 for j in range(17)]] for z in(.16,.4,.6,.70,.74,.86,.915)]+[[V((-.66,y*.90,.918)) for y in [-.80+1.6*j/16 for j in range(17)]]];grid('Bulkhead',rows,m['suede'],into,flip=False)
    for y in(SEAT,-SEAT):box('Mat',(.52,.36,.012),(.50,y,.180),m['carpet'],into,bevel=.004)
    for y,w,h,x in((SEAT-.085,.050,.135,.860),(SEAT+.015,.075,.070,.850),(SEAT+.150,.075,.190,.880)):
        o=plate('Pedal',rounded(w,h,.012),.007,m['alu'],into,basis((x,y,.300 if h<.15 else .270),(0,-1,0),(.45,0,1)),bevel=.002)
        for i in range(int(h/.020)-1):
            for j in(-1,0,1):lathe('Stud',[(0,.0060),(.0040,.0060),(.0050,.003)][::-1],m['plastic'],into,n=10,axis='Z').data.transform(basis((x,y,.300 if h<.15 else .270),(0,-1,0),(.45,0,1))@Matrix.Translation((j*w*.30,-h/2+.020*(i+1),0)))
        tube('PedalArm',[V((x+.03,y,.33)),V((x+.10,y,.46))],.009,m['dark'],into)
    M=basis((.405,.0,1.052),(-.18,-1,0),(-.12,0,1));plate('MirrorBody',rounded(.235,.062,.024,8),.024,m['plastic'],into,M,bevel=.008,segments=4);plate('MirrorFace',rounded(.222,.050,.019,8),.0010,m['mirror'],into,M@Matrix.Translation((0,0,.0126)),bevel=.0002);tube('MirrorArm',curve([V((.425,0,1.06)),V((.440,0,1.082)),V((.425,0,1.100))],12),.009,m['plastic'],into)
    for s in(-1,1):box('Visor',(.11,.30,.012),(.215,s*.34,1.104),m['suede'],into,bevel=.005,turn=(s*-3,11,0));quarter(s,into,m)

def quarter(s,into,m):
    """Panel behind the door; its front edge turns out to the skin so no gap shows between panel and door."""
    def out(x,y,z):
        while y<.96 and float(shape.whole(*(np.array([v],np.float32) for v in(x,y+.002,z)))[0])<-.004:y+=.002
        return y
    rows=[]
    for x in(-.80,-.72,-.62,-.530,-.515):
        row=[]
        for z in(.16,.5,.80,.88,.96,1.02):
            z=min(z,.97) if x<-.75 else z;y=float(shape.GLASSHOUSE(x))-.52*max(z-.80,0)-.036;row.append(V((x,s*(out(x,y,z) if x>-.52 else y),z)))
        rows.append(row)
    grid('Quarter',rows,m['suede'],into,flip=s>0)

def build(tops,skinned,trim_m):
    """Everything both views share goes into Body. The driver's own hands are in SteeringWheel, the outside driver in Body."""
    body=tops['Body'];m=finishes();lining(skinned,body,m,trim_m);pillars(skinned,body,m);shell(body,m);dash(body,m);stack(body,m);doors(body,m);seats(body,m);instruments(body,m,SEAT);tops['NeedleRpm']=needle(m,SEAT)
    paddles(tops['Cockpit'],m,HUB,TILT);top=tops['SteeringWheel'];wheel(top,m,'');top.rotation_euler.y=math.radians(TILT)
    hold=part('OutsideWheel',HUB);hold.rotation_euler.y=math.radians(TILT);hold.parent=body;wheel(hold,m,pit.OUTSIDE);seat=part('OutsideDriver',(-.345,SEAT,.105));seat.parent=body;pit.driver(seat,(.42,.006,.006),(.80,.80,.78),stripe=(.42,.006,.006),number='59')

def show(folder,samples=32):
    out=[o for o in bpy.data.objects if o.type=='MESH' and any(x and x.name.startswith(pit.OUTSIDE) for x in o.data.materials)];E=V(EYE);a=math.radians(PITCH)
    for o in out:o.hide_render=True
    clear=[next(n for n in bpy.data.materials[k].node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Alpha'] for k in('Glass','Windscreen','RearGlass')]
    for c in clear:c.default_value=.04
    kit.preview(folder,size=(1200,675),samples=samples,views=(),interior=[('in_driver',E,E+V((math.cos(a),0,math.sin(a))),18/math.tan(math.radians(FOV/2))),('in_right',E,(.45,-.35,.66),22),('in_seats',(.45,.05,1.0),(-.45,-.25,.55),20),('in_dash',(-.30,0,.98),(.6,.05,.66),24),('in_tunnel',(-.10,.0,.98),(-.25,0,.45),24)])
    for c in clear:c.default_value=1.
    for o in out:o.hide_render=False
