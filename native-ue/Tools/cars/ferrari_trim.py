"""Outside details of the Ferrari GT: lamps, meshes, tail, aero parts, mirrors, badges and panel gaps."""
import math
import bmesh,bpy
from mathutils import Matrix
import ferrari_body as shape
import kit
from open_wheel_field import slope
from open_wheel_geo import *
from open_wheel_steering import rounded

RED=(.33,.0028,.0045);YELLOW=(.86,.55,.012)

def finishes():
    m=kit.material
    return {'red':m('Red','paint',RED,.28,.35,flake=.6),'black':m('GlossBlack','paint',(.005,.005,.006),.2),'carbon':m('Carbon','carbon',(.02,.02,.021),.3),'bare':m('BareCarbon','carbon',(.02,.02,.021),.6,weave_mm=2.4,dry=True),'matt':m('MattBlack','plastic',(.010,.010,.011),.62),'inner':m('Housing','plastic',(.004,.004,.004),.85),'mesh':m('Mesh','plastic',(.012,.012,.013),.45),
        'glass':m('Glass','glass',(.010,.013,.014),.02,opacity=.58,reflect=(.60,2.2)),'tint':m('RearGlass','glass',(.006,.007,.008),.02,opacity=.72,reflect=(.40,2.2)),'screen':m('Windscreen','glass',(.010,.014,.014),.02,opacity=.40,reflect=(.65,2.0)),'lens':m('LampLens','glass',(.02,.02,.022),.02,opacity=.10),'smoke':m('TailLens','glass',(.09,.004,.004),.02,opacity=.26),'mirror':m('MirrorGlass','chrome',(.80,.82,.85),.03),
        'day':m('DayLight','lamp',(.95,.97,1.),.2,glow=3.,role='head'),'beam':m('Projector','lamp',(.85,.90,1.),.1,glow=1.5,role='head'),'tail':m('TailLight','lamp',(.95,.012,.008),.25,glow=2.4,role='brake'),'bowl':m('Reflectors','chrome',(.72,.73,.75),.08,1.),'reflector':m('Reflector','lamp',(.60,.01,.008),.25,glow=.05),
        'steel':m('Steel','metal',(.55,.55,.57),.24,1.),'dark':m('DarkMetal','metal',(.06,.06,.065),.36,1.),'titan':m('Exhaust','metal',(.30,.27,.25),.3,1.),'gap':m('PanelGap','plastic',(.003,.003,.003),.8),'yellow':m('Badge','plastic',YELLOW,.25),'ink':m('BadgeInk','plastic',(.006,.006,.006),.3),
        'white':m('White','plastic',(.80,.80,.78),.35),'green':m('BadgeGreen','plastic',(.01,.22,.04),.3),'rubber':m('Rubber','rubber',(.012,.012,.0125),.6)}

def patch(o,mat):
    """Copy of the faces of one material as a bmesh."""
    i=o.data.materials.find(mat.name);b=bmesh.new();b.from_mesh(o.data);bmesh.ops.delete(b,geom=[f for f in b.faces if f.material_index!=i],context='FACES');return b

def pocket(o,mat,depth,fill,into,name='Bucket'):
    """Closed housing under every face of a material: a floor sunk straight in by depth and walls up to the border."""
    b=patch(o,mat);b.normal_update();rim=[e for e in b.edges if len(e.link_faces)==1];mean={k:sum((f.normal*f.calc_area() for f in b.faces if (f.calc_center_median().y>0)==k),V((0,0,0))).normalized() for k in(True,False)};normal={v:mean[v.co.y>0] for v in b.verts};out=bmesh.new();low={v:out.verts.new(v.co-normal[v]*depth) for v in b.verts};high={v:out.verts.new(v.co) for e in rim for v in e.verts}
    for f in b.faces:face(out,[low[v] for v in f.verts])
    for e in rim:
        loop=e.link_loops[0];p,q=loop.vert,loop.link_loop_next.vert;face(out,(high[p],high[q],low[q],low[p]))
    b.free();return from_bmesh(name,out,fill,into,angle=50)

def groove(o,mat,into,field,line,half,depth=.009):
    """Turn the faces of a shut line into a real dark slot, and round the paint edges next to it."""
    import numpy as np
    from mathutils import Vector
    m=o.data;i=m.materials.find(mat.name);b=bmesh.new();b.from_mesh(m);b.verts.ensure_lookup_table();p=np.array([v.co for v in b.verts],np.float32);n=slope(field,p);n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6)
    band=[f for f in b.faces if f.material_index==i];chosen=set(band);out=bmesh.new();low,high={},{}
    def at(v,store,d):
        if v not in store:store[v]=out.verts.new(v.co-Vector(n[v.index].tolist())*d)
        return store[v]
    for f in band:
        face(out,[at(v,low,depth) for v in f.verts])
        for l in f.loops:
            if any(g not in chosen for g in l.edge.link_faces):p0,p1=l.vert,l.link_loop_next.vert;face(out,(at(p0,high,.0004),at(p1,high,.0004),at(p1,low,depth),at(p0,low,depth)))
    decimate(from_bmesh('Gap',out,mat,into,angle=50),.4);bmesh.ops.delete(b,geom=band,context='FACES');b.verts.ensure_lookup_table();p=np.array([v.co for v in b.verts],np.float32);b.to_mesh(m);b.free()
    n=slope(field,p);n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6);d=line(p[:,0],np.abs(p[:,1]),p[:,2]);g=slope(line,p,e=.0004);g-=n*(g*n).sum(1,keepdims=True);g/=np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-6)
    n=np.where((np.abs(d-half)<2.5e-4)[:,None],n*.62-g*.78,n);n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6);m.shade_smooth();m.normals_split_custom_set_from_vertices([Vector(v) for v in n.tolist()])

def honeycomb(name,outline,pitch,web,place,mat,into,depth=.010,skip=None):
    """Real six-sided cells inside a flat outline. place(u, v, sunk) gives the point in the car."""
    import numpy as np
    r=pitch/math.sqrt(3);k=1-web/pitch;us=[p[0] for p in outline];vs=[p[1] for p in outline];verts,faces=[],[];row=0;v=min(vs)
    while v<max(vs)+pitch:
        u=min(us)+(pitch/2 if row%2 else 0)
        while u<max(us)+pitch:
            if shape.polygon(outline,np.array([u],np.float32),np.array([v],np.float32))[0]<pitch*.4 and not(skip and skip(u,v)):
                n=len(verts);ring=[(math.cos(math.pi*(i/3+1/6)),math.sin(math.pi*(i/3+1/6))) for i in range(6)]
                verts+=[place(u+r*c,v+r*s,0) for c,s in ring]+[place(u+r*k*c,v+r*k*s,0) for c,s in ring]+[place(u+r*k*c,v+r*k*s,depth) for c,s in ring]
                for i in range(6):j=(i+1)%6;faces+=[(n+i,n+j,n+6+j,n+6+i),(n+6+i,n+6+j,n+12+j,n+12+i)]
            u+=pitch
        v+=r*1.5;row+=1
    return mesh(name,verts,faces,mat,into,smooth=False)

def on_tail(sunk=0.):return lambda u,v,d=0.:V((float(shape.tail(abs(u),v))+sunk+d,u,v))
def on_nose(sunk=0.):return lambda u,v,d=0.:V((float(shape.nose(abs(u),v))-sunk-d,-u,v))
def full(half):
    """Whole outline from a half that starts and ends on the centre line."""
    half=[p for p in half if p[0]>0];return half+[(-a,b) for a,b in half[::-1]]
def flipped(points):return [(-a,b) for a,b in points][::-1]

def headlamps(shell,body,m):
    pocket(shell,m['lens'],.055,m['black'],body,'LampHousing');lens=patch(shell,m['lens']);o=from_bmesh('LensProbe',lens,m['lens']);bpy.context.view_layer.update();skin=Skin(o)
    def under(x,y,d):h=skin.hit((x,y,1.5),(0,0,-1));return h[0]-h[1]*d if h else None
    for s in(-1,1):
        # Day light: a thin blade along the lower edge that turns up at the outer end.
        path=[under(x,s*y,.016) for x,y in((2.085,.500),(2.025,.645),(1.940,.765),(1.850,.828),(1.760,.852))];path=curve([p for p in path if p],48);tube('DayLight',path,1,m['day'],body,section=[(a,b) for a,b in circle(10,.0065,.0042,3)]);tube('DayFrame',[p-V((0,0,.008)) for p in path],1,m['dark'],body,section=[(a,b) for a,b in circle(10,.012,.005,4)])
        # Lens modules, each with a bezel, a deep barrel and a dome.
        for x,y,r in((2.000,.585,.0240),(1.925,.675,.0265),(1.835,.760,.0265)):
            c=under(x,s*y,.036)
            if not c:continue
            turn=basis(c,(0,1,0),(-.35,0,1))
            for name,prof,mat in(('Bezel',[(r*1.35,-.02),(r*1.35,.004),(r*1.22,.008),(r*1.33,.004)],m['dark']),('Ring',[(r*1.08,.0052),(r*1.13,.0072),(r*1.18,.0062)],m['steel']),('Bowl',[(r*1.32,.0045),(r*1.05,-.004),(r*.72,-.016),(r*.5,-.020)],m['bowl']),('Dome',[(r*.62,-.018),(r*.60,-.006),(r*.42,.002),(0,.005)],m['beam'])):
                q=lathe(name,prof[::-1],mat,body,n=32,axis='Z');q.data.transform(turn)
        # Ribs in the pointed inner end.
        for i in range(5):
            c=under(2.075+.006*i,s*(.425+.022*i),.034)
            if c:box('Rib',(.050,.0025,.016),c,m['dark'],body,bevel=.0008,segments=1)
    bpy.data.objects.remove(o)

def front(body,m):
    honeycomb('FrontMesh',full(shape.MOUTH),.021,.0032,on_nose(.052),m['mesh'],body)
    honeycomb('SlotMesh',full(shape.SLOT),.021,.0032,on_nose(.055),m['mesh'],body)
    # Splitter: a thin blade that follows the chin and turns up at the ends.
    rows=[]
    for i in range(65):
        y=-.915+1.83*i/64;a=abs(y);x=float(shape.nose(a,.24))-.03;x=min(x,2.2);lift=.055*smoothstep(.72,.915,a);rows.append([V((x-.16,y,.121+lift)),V((x+.028,y*1.012,.117+lift)),V((x+.034,y*1.014,.121+lift)),V((x+.028,y*1.012,.126+lift)),V((x-.16,y,.134+lift))])
    grid('Splitter',rows,m['carbon'],body,around=True,caps=True,flip=True)
    for s in(-1,1):plate('Canard',[(1.86,.155),(1.72,.150),(1.715,.225),(1.745,.215)],.006,m['carbon'],body,basis((0,s*.942,0),(1,0,0),(0,0,1)),bevel=.002)

def skirts(body,m):
    def make():
        rows=[]
        for i in range(70):
            x=.915-1.80*i/69;out=float(shape.PLAN(x))+.004+.024*smoothstep(.5,-.55,x);z=.108+.020*smoothstep(.2,-.85,x);h=.070+.045*smoothstep(-.35,-.82,x);k=float(shape.side(x,z+h))
            rows.append([V((x,k-.09,z)),V((x,out-.004,z)),V((x,out,z+.004)),V((x,out-.002,z+.020)),V((x,lerp(out,k,.30),z+h*.45)),V((x,k+.007,z+h*.86)),V((x,k+.001,z+h)),V((x,k-.05,z+h))])
        return grid('Skirt',rows,m['bare'],body,around=True,caps=True)
    both(make)

def rear(body,m):
    honeycomb('TailMesh',full(shape.TAIL_MESH),.0155,.0030,on_tail(.026),m['mesh'],body,skip=lambda u,v:abs(u)<.128 and v<.668)
    # Tail lamps: smoked cover over two lit blocks on each side, joined by a black bar.
    cover=lambda pts,sunk,name,mat,n=60:plate_on(name,pts,on_tail(sunk),mat,body)
    cover([(.0,.779),(.445,.779),(.445,.806),(.0,.806)],.012,'TailBar',m['black']);cover([(-.445,.779),(0,.779),(0,.806),(-.445,.806)],.012,'TailBar',m['black'])
    for s in(-1,1):
        way=(lambda p:p) if s>0 else flipped
        cover(way([(.478,.750),(.620,.744),(.640,.752),(.640,.796),(.492,.798)]),.004,'TailCover',m['smoke']);cover(way([(.660,.748),(.795,.750),(.845,.772),(.850,.792),(.660,.796)]),.004,'TailCover',m['smoke'])
        for box_ in([(.492,.758),(.618,.753),(.626,.788),(.504,.790)],[(.674,.756),(.790,.758),(.835,.776),(.836,.786),(.674,.788)]):
            c=(sum(p[0] for p in box_)/len(box_),sum(p[1] for p in box_)/len(box_));ring=[(c[0]+(a-c[0])*.94,c[1]+(b-c[1])*.80) for a,b in box_];cover(way(box_),.018,'TailBlock',m['dark']);tube('TailRing',[on_tail(.012)(a,b) for a,b in way(resampled(ring,40))],.0040,m['tail'],body,sides=8,closed=True)
    # Exhaust: one wide pipe in the middle of the mesh.
    out=[(p.x,p.y) for p in curve([(a,b,0) for a,b in((-.135,.662),(0,.665),(.135,.662),(.150,.650),(.122,.604),(.102,.596),(0,.595),(-.102,.596),(-.122,.604),(-.150,.650))],72,closed=True)];mid=(0,.632);rows=[]
    for k,x in((1.10,.05),(1.10,-.016),(1.07,-.022),(1.0,-.020),(.97,-.010),(.95,.06),(.90,.12)):rows.append([V((-2.232+x,mid[0]+(a-mid[0])*k,mid[1]+(b-mid[1])*k)) for a,b in out])
    grid('Pipe',rows,m['titan'],body,around=True,flip=False);plate('PipeEnd',[(-a*.92,mid[1]+(b-mid[1])*.92) for a,b in out],.002,m['inner'],body,basis((-2.125,0,0),(0,-1,0),(0,0,1)));plate('PipeSplit',[(-.004,.597),(.004,.597),(.004,.662),(-.004,.662)],.08,m['titan'],body,basis((-2.17,0,0),(0,-1,0),(0,0,1)))
    # Diffuser: tray, two pods with reflectors, and fins.
    rows=[[V((lerp(-1.72,-2.235,t),y,lerp(.128,.268,t**1.5)-.010*abs(y))) for t in [i/16 for i in range(17)]] for y in [-.80+1.6*j/30 for j in range(31)]];grid('Tray',[r+[p+V((0,0,.014)) for p in r[::-1]] for r in rows],m['matt'],body,around=True,caps=True)
    honeycomb('LowMesh',full([(-.1,.22),(.80,.22),(.80,.352),(.70,.385),(.42,.378),(.33,.325),(-.1,.322)]),.020,.0034,on_tail(.115),m['mesh'],body)
    for s in(-1,1):
        way=(lambda p:p) if s>0 else flipped
        rows=[]
        for i in range(41):
            t=i/40;y=lerp(.355,.835,t);x=float(shape.tail(y,.33));z=.300-.012*math.sin(math.pi*t)+.018*t;h=.030*min(1,(1-abs(2*t-1))*5+.25);rows.append([V((x+.10,s*y,z-h)),V((x-.040,s*y,z-h)),V((x-.052,s*y,z-h*.6)),V((x-.050,s*y,z+h*.6)),V((x-.036,s*y,z+h)),V((x+.10,s*y,z+h))])
        grid('Pod',rows,m['carbon'],body,around=True,caps=True,flip=s>0);plate_on('Reflector',way([(.475,.288),(.715,.294),(.720,.312),(.475,.306)]),lambda u,v,d=0:V((float(shape.tail(abs(u),.33))-.0530+d,u,v)),m['reflector'],body)
        for y,h,k in((.345,.215,.16),(.500,.200,.11),(.655,.195,.11),(.835,.200,.15)):
            x=float(shape.tail(y,.33));plate('Fin',[(x-.045,.285),(x-.050,.27),(x-.020,.285-k),(x+.10,.128),(x+.42,.120),(x+.42,.15),(x+.16,.24),(x+.10,.30)],.0075,m['carbon'],body,basis((0,s*y,0),(1,0,0),(0,0,1)),bevel=.003)
    plate_on('PlateFrame',[(-.272,.418),(.272,.418),(.272,.548),(-.272,.548)],on_tail(-.0035),m['black'],body);tube('PlateEdge',[on_tail(-.0030)(a,b) for a,b in resampled(rounded(.544,.130,.010,6,0,.483),120)],.0042,m['black'],body,sides=8,closed=True);plate_on('PlateBack',[(-.262,.426),(.262,.426),(.262,.540),(-.262,.540)],on_tail(-.0055),m['matt'],body)
    lettering('RearName','OCTANE GT',.040,m['steel'],body,basis((float(shape.tail(0,.48))-.0065,0,.483),(0,-1,0),(0,0,1)),depth=.003,bold=.03,spacing=1.25,width=1.2)
    box('BrakeBar',(.010,.30,.007),(-.640,0,1.083),m['tail'],body,bevel=.002)

def swell(points,d):
    """Outline moved outwards by d metres."""
    n=len(points);area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(points,points[1:]+points[:1]));out=[]
    for i,p in enumerate(points):
        a,b=points[i-1],points[(i+1)%n];u=V((p[0]-a[0],p[1]-a[1],0)).normalized();w=V((b[0]-p[0],b[1]-p[1],0)).normalized();t=(u+w).normalized();k=d*math.copysign(1,area)/max(.5,t.dot(w));out.append((p[0]+t.y*k,p[1]-t.x*k))
    return out
def resampled(points,n):return [(p.x,p.y) for p in resample([V((a,b,0)) for a,b in [*points,points[0]]],n,True)]
def plate_on(name,outline,place,mat,into):
    """Thin sheet that follows a curved face, cut to an outline."""
    b=bmesh.new();vs=[b.verts.new((a,c,0)) for a,c in outline];f=b.faces.new(vs)
    if f.normal.z==0:f.normal_update()
    if f.normal.z<0:f.normal_flip()
    bmesh.ops.triangulate(b,faces=b.faces)
    for _ in range(7):
        long=[e for e in b.edges if e.calc_length()>.035]
        if not long:break
        bmesh.ops.subdivide_edges(b,edges=long,cuts=1);bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>3])
    pts=[(v,place(v.co.x,v.co.y)) for v in b.verts]
    for v,p in pts:v.co=p
    b.normal_update();out=place(outline[0][0],outline[0][1],-.01)-place(outline[0][0],outline[0][1],0)
    if sum(f.normal.dot(out) for f in b.faces)<0:bmesh.ops.reverse_faces(b,faces=b.faces)
    return from_bmesh(name,b,mat,into)

def intakes(body,m):
    import numpy as np
    cell=[(a,b) for a,b in circle(48,.085,.064,2.8)];h=lambda u,v:float(shape.hull(*(np.array([q],np.float32) for q in(-.715,.822-u,.850+v)))[0])
    for s in(-1,1):honeycomb('SideMesh',cell,.0155,.0028,lambda u,v,d:V((-.715-d,s*(.822-u),.850+v)),m['mesh'],body,skip=lambda u,v:h(u,v)>-.026)

def mirrors(body,m):
    def make(name,fn):
        o=fn();return [o,mirrored(o)]
    def shell():
        # Teardrop pod, blunt towards the driver.
        rows=[]
        for i in range(25):
            t=i/24;x=.735-.155*t;r=math.sin(math.pi*min(1,.06+t*.62))**.62;r=max(.03,r);cy=.985-.006*t;cz=.905;rows.append([V((x,cy+a*r,cz+b*r+.004*a/.1)) for a,b in circle(40,.105,.056,2.7)])
        return grid('MirrorPod',rows,m['red'],body,around=True,caps=True,flip=True)
    make('Pod',shell)
    r=math.sin(math.pi*.68)**.62
    def back(name,k,x,mat,fill=False):
        ring=[(a*k*r,b*k*r) for a,b in circle(48,.105,.056,2.7)];return plate(name,ring,.004,mat,body,basis((x,.979,.905),(0,-1,0),(0,0,1)),bevel=.001)
    make('Frame',lambda:back('MirrorFrame',.995,.5805,m['black']));make('Glass',lambda:back('MirrorGlass',.90,.5782,m['mirror']))
    def stalk():return tube('MirrorStalk',curve([V((.700,.780,.800)),V((.690,.830,.812)),V((.672,.885,.846)),V((.665,.930,.872))],24),lambda t:1-.25*math.sin(math.pi*t),m['black'],body,section=circle(20,.030,.011,2.4),up=(0,-.6,1))
    make('Stalk',stalk);make('Strip',lambda:box('MirrorLed',(.002,.085,.004),(.7365,.995,.902),m['dark'],body,bevel=.0008))

def badge(body,m,at,x,y,size=.055,on=None,way=None):
    """House shield: yellow, three colours on top, own monogram."""
    w=size*.36;h=size*.5;form=[(-w,h),(w,h),(w,-h*.30),(w*.80,-h*.68),(0,-h),(-w*.80,-h*.68),(-w,-h*.30)];M=basis(at,x,y);parts=[plate('BadgeRim',[(a*1.10,b*1.06) for a,b in form],.0030,m['steel'],body,M,bevel=.0008),plate('BadgeFace',form,.0040,m['yellow'],body,M,bevel=.0006)]
    for i,c in enumerate(('green','white','red')):parts.append(plate('BadgeStripe',[(-w+2*w*i/3,h*.80),(-w+2*w*(i+1)/3,h*.80),(-w+2*w*(i+1)/3,h*.99),(-w+2*w*i/3,h*.99)],.0044,m[c],body,M,bevel=0.))
    parts.append(lettering('BadgeName','GT',size*.36,m['ink'],body,M@Matrix.Translation((0,-size*.03,.0022)),depth=.0005,bold=.05,slant=.18))
    if on:
        for o in parts:on.decal(o,way,lift=.0004 if o.name.startswith('BadgeRim') else .0006 if o.name.startswith('BadgeFace') else .0014 if o.name.startswith('BadgeStripe') else .0032)
    return parts

def gaps(shell,body,m):
    bpy.context.view_layer.update();on=Skin(shell);g=m['gap'];up=(0,0,-1)
    for s in(-1,1):
        on.line('LampSeal',[(x,s*y,1.6) for x,y in shape.LAMP[::3]],up,m['rubber'],body,.0075,closed=True,n=110)
        # Dark lips around the openings hide where paint meets mesh.
        # Flush door handle: a painted blade over a finger recess.
        side=(0,-s,0);form=lambda k,dx=0,dz=0:[(-.405+dx+(a+.405)*k,.665+dz+(b-.665)*k) for a,b in((-.330,.655),(-.336,.672),(-.470,.682),(-.482,.674),(-.476,.660),(-.340,.648))]
        for name,mat,k,dz,lift in(('HandleRecess',g,1.13,-.004,.0006),('Handle',m['red'],1.,0,.0040)):on.decal(plate(name,form(k,0,dz),.0024,mat,body,basis((0,s*1.4,0),(1,0,0),(0,0,1)),bevel=.001),side,lift=lift)
    for outline,x,way in((shape.MOUTH,2.8,(-1,0,0)),(shape.SLOT,2.8,(-1,0,0)),(shape.TAIL_BAR,-2.8,(1,0,0)),(shape.TAIL_MESH,-2.8,(1,0,0))):
        ring=swell(full(outline),.0062);on.line('Lip',[(x,a,b) for a,b in resampled(ring,160)],way,m['black'],body,.0100,.0008,closed=True,n=200)
    badge(body,m,(2.215,0,1.5),(0,1,0),(-1,0,0),.060,on,(0,0,-1))
    for s in(-1,1):badge(body,m,(1.005,s*1.4,.665),(-s,0,0),(0,0,1),.095,on,(0,-s,0))
    lettered=lettering('TailBadge','GT',.075,m['steel'],body,basis((-2.8,0,.722),(0,-1,0),(0,0,1)),depth=.003,bold=.05,slant=.2,width=1.2);on.decal(lettered,(1,0,0),lift=.0015)

def wipers(shell,body,m):
    on=Skin(shell)
    for x0,y0,x1,y1 in((1.075,.18,.905,-.40),(1.070,-.34,.985,.12)):
        a=[on.hit((lerp(x0,x1,t),lerp(y0,y1,t),1.6),(0,0,-1)) for t in[i/20 for i in range(21)]];path=[h[0]+h[1]*(.014) for h in a];tube('WiperArm',path[:13],lambda t:1-.4*t,m['matt'],body,section=circle(8,.0065,.004,3));tube('WiperBlade',[h[0]+h[1]*.006 for h in a[5:]],1,m['rubber'],body,section=circle(8,.003,.006,3))

def engine_bay(body,m):
    """What shows through the cover: tray, two red plenums, pipes and struts."""
    crackle=kit.material('Crackle','plastic',(.30,.008,.006),.6);box('Tray',(1.02,.98,.01),(-1.25,0,.735),m['inner'],body,bevel=0.)
    ring=[(b,a) for a,b in resampled(swell(full([(y,x) for x,y in shape.ENGINE]),.012),90)];grid('BayWall',[[V((x,y,min(z,float(shape.DECK(x))-.014))) for x,y in ring] for z in(.95,.82,.735)],m['matt'],body,around=True)
    for s in(-1,1):
        box('Plenum',(.46,.175,.075),(-1.13,s*.130,.795),crackle,body,bevel=.022,segments=4)
        for i in range(6):box('Rib',(.30,.006,.006),(-1.13,s*(.080+.020*i),.834),crackle,body,bevel=.002)
        tube('Runner',curve([V((-.90,s*.13,.790)),V((-.84,s*.20,.800)),V((-.86,s*.33,.790)),V((-1.05,s*.375,.775))],30),.026,m['dark'],body,sides=20);tube('Strut',[V((-.80,s*.40,.835)),V((-1.62,s*.12,.815))],.012,m['steel'],body,sides=16)
        for i in range(4):box('Bolt',(.012,.012,.008),(-.94-.125*i,s*.205,.834),m['steel'],body,bevel=.003)
    box('Heat',(.24,.62,.050),(-1.52,0,.785),m['titan'],body,bevel=.018);lettering('EngineName','OCTANE V6',.034,m['white'],body,basis((-1.40,0,.8125),(0,-1,0),(1,0,0)),depth=.002,bold=.04,spacing=1.1)
