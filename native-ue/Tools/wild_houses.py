"""Buildings and gates for the stages: farmhouses, torii, lanterns, chalets, a church. Local X runs along the ridge, +Y is the front, Z up, metres."""
import math,random
from mesh_glb import GLB,Mesh,cross,sub,unit,vecadd

class Builder:
    """Chamfered timber, walls and roofs collected by material slot."""
    def __init__(self,g,seed=1):self.g=g;self.m={};self.rng=random.Random(seed)
    def mesh(self,slot):
        if slot not in self.m:self.m[slot]=Mesh(slot,self.g.material(slot,(.5,.5,.5),.8))
        return self.m[slot]
    def done(self,name):self.g.mesh(name,list(self.m.values()));self.m={}
    def face(self,slot,points,uv=None,normal=None):
        """Flat polygon with metre UVs; the winding follows `normal` when given."""
        n=unit(cross(sub(points[1],points[0]),sub(points[-1],points[0])))
        if normal and sum(a*b for a,b in zip(n,normal))<0:points=points[::-1];uv=uv[::-1] if uv else None;n=tuple(-v for v in n)
        m=self.mesh(slot)
        if uv is None:
            if abs(n[2])>.75:uv=[(p[0],p[1]) for p in points]
            else:t=unit((-n[1],n[0],0));uv=[(p[0]*t[0]+p[1]*t[1],-p[2]) for p in points]
        k=[m.v(p,q) for p,q in zip(points,uv)]
        for i in range(1,len(k)-1):m.tr.extend((k[0],k[i],k[i+1]))
    def box(self,slot,center,size,chamfer=.012,yaw=0.,grain=None):
        """Box with cut edges. grain: axis (0, 1, 2) that the wood runs along."""
        h=[s*.5 for s in size];c=min(chamfer,*(v*.45 for v in h));co,si=math.cos(yaw),math.sin(yaw);place=lambda p:(center[0]+p[0]*co-p[1]*si,center[1]+p[0]*si+p[1]*co,center[2]+p[2])
        def poly(points,normal):
            a=max(range(3),key=lambda k:abs(normal[k]));u,v=[k for k in range(3) if k!=a];along=grain if grain in (u,v) else max((u,v),key=lambda k:size[k]);other=u if along==v else v
            uv=[(p[other]+center[0]*.37,p[along]+center[1]*.61) for p in points];n=(normal[0]*co-normal[1]*si,normal[0]*si+normal[1]*co,normal[2]);self.face(slot,[place(p) for p in points],uv,n)
        for a in range(3):
            u,v=(a+1)%3,(a+2)%3
            for s in (-1,1):
                pts=[]
                for q,w in ((-1,-1),(1,-1),(1,1),(-1,1)):p=[0,0,0];p[a]=s*h[a];p[u]=q*(h[u]-c);p[v]=w*(h[v]-c);pts.append(tuple(p))
                n=[0,0,0];n[a]=s;poly(pts,n)
            if c>.004:
                for s in (-1,1):
                    for t in (-1,1):
                        pts=[]
                        for w,q in ((-1,0),(1,0),(1,1),(-1,1)):p=[0,0,0];p[a]=w*(h[a]-c);p[u]=s*(h[u]-(c if q else 0));p[v]=t*(h[v]-(0 if q else c));pts.append(tuple(p))
                        n=[0,0,0];n[u]=s*.7;n[v]=t*.7;poly(pts,n)
    def beam(self,slot,a,b,width,depth,chamfer=.012):
        """Rectangular timber between two points; width is horizontal."""
        d=unit(sub(b,a));side=unit(cross((0,0,1),d)) if abs(d[2])<.95 else (1,0,0);up=cross(d,side);l=math.dist(a,b);w,h=width/2,depth/2;c=min(chamfer,w*.45,h*.45);ring=[(-w+c,-h),(w-c,-h),(w,-h+c),(w,h-c),(w-c,h),(-w+c,h),(-w,h-c),(-w,-h+c)];p=lambda q,e:tuple(e[k]+side[k]*q[0]+up[k]*q[1] for k in range(3));u=0.
        for i in range(8):
            q,r=ring[i],ring[(i+1)%8];s=math.dist(q,r);n=tuple(side[k]*(q[0]+r[0])+up[k]*(q[1]+r[1]) for k in range(3));self.face(slot,[p(q,a),p(r,a),p(r,b),p(q,b)],[(u,0),(u+s,0),(u+s,l),(u,l)],n);u+=s
        for e,s in ((a,-1),(b,1)):self.face(slot,[p(q,e) for q in ring],[(q[0]+.5,q[1]+.5) for q in ring],tuple(v*s for v in d))
    def roof(self,slot,y0,z0,y1,z1,x0,x1,thick=.12,curve=0.,under='DarkTimber',steps=6,uv=1.,waves=0.):
        """One slope from the eave (y0, z0) up to the ridge (y1, z1), optionally sagging like a tiled roof."""
        length=math.hypot(y1-y0,z1-z0);line=[]
        for k in range(steps+1):t=k/steps;line.append((y0+(y1-y0)*t,z0+(z1-z0)*t-curve*4*t*(1-t)))
        n=(0,-(z1-z0)/length*(1 if y1>y0 else -1),abs(y1-y0)/length);m=self.mesh(slot);cols=max(2,int((x1-x0)/.5)) if waves else 1;grid=[]
        for k,(y,z) in enumerate(line):grid.append([m.v((x0+(x1-x0)*i/cols+n[0]*thick,y+n[1]*thick,z+n[2]*thick+(waves*math.sin(i*1.9+k*2.3) if waves else 0)),((x0+(x1-x0)*i/cols)*uv,(1-k/steps)*length*uv)) for i in range(cols+1)])
        for a,b in zip(grid,grid[1:]):
            for i in range(cols):m.quad(*((a[i],a[i+1],b[i+1],b[i]) if y1>y0 else (a[i+1],a[i],b[i],b[i+1])))
        for (ya,za),(yb,zb) in zip(line,line[1:]):
            self.face(under,[(x0,ya,za),(x1,ya,za),(x1,yb,zb),(x0,yb,zb)],None,(0,-n[1],-n[2]))
            for x,s in ((x0,-1),(x1,1)):self.face(under,[(x,ya,za),(x,yb,zb),(x,yb+n[1]*thick,zb+n[2]*thick),(x,ya+n[1]*thick,za+n[2]*thick)],None,(s,0,0))
        self.face(under,[(x0,y0,z0),(x1,y0,z0),(x1,y0+n[1]*thick,z0+n[2]*thick),(x0,y0+n[1]*thick,z0+n[2]*thick)],None,(0,-1 if y1>y0 else 1,0))
    def snow(self,y0,z0,y1,z1,x0,x1,depth,over=.12):
        """Rounded snow blanket on a roof slope, thicker at the ridge and curling over the eave."""
        m=self.mesh('RoofSnow');length=math.hypot(y1-y0,z1-z0);ny,nz=-(z1-z0)/length*(1 if y1>y0 else -1),abs(y1-y0)/length;rows=9;cols=max(6,int((x1-x0)/.7));grid=[];rng=self.rng;phase=rng.uniform(0,6)
        profile=[(-over,-.10),(-over*1.25,.35),(-over*.9,.8),(0.,.97)]+[(length*k/rows,1.) for k in range(1,rows+1)]
        for s,h in profile:
            row=[]
            for i in range(cols+3):
                t=min(1,max(0,(i-1)/cols));rim=0 if i in (0,cols+2) else 1;x=x0-over*.5+(x1-x0+over)*t+(-.05 if i==0 else .05 if i==cols+2 else 0);round_=.72+.28*min(1,min(t,1-t)*cols/1.6);d=(depth*h*round_*(1+.16*math.sin(x*1.1+phase)+.10*math.sin(x*2.7+s*1.9+phase)) if rim else -.03);u=min(length,s);row.append(m.v((x,y0+(y1-y0)*u/length+ny*d,z0+(z1-z0)*u/length+nz*d),(x,s)))
            grid.append(row)
        for a,b in zip(grid,grid[1:]):
            for i in range(cols+2):m.quad(*((a[i],a[i+1],b[i+1],b[i]) if y1>y0 else (a[i+1],a[i],b[i],b[i+1])))
    def window(self,x,y,z,w,h,out,frame='WindowFrame',shutters=None,panes=(2,2),axis=1):
        """Recessed glass with frame, sill and optional shutters. axis 1: wall faces +-Y; axis 0: wall faces +-X."""
        p=(lambda a,o,c:(x+a,y+out*o,c)) if axis==1 else (lambda a,o,c:(x+out*o,y+a,c));s=(lambda a,o,c:(a,o,c)) if axis==1 else (lambda a,o,c:(o,a,c))
        self.box('Glass',p(0,.01,z),s(w,.03,h),0);t=.055
        for k in (-1,1):self.box(frame,p(k*(w/2+t/2),.03,z),s(t,.09,h+2*t),.008);self.box(frame,p(0,.03,z+k*(h/2+t/2)),s(w,.09,t),.008)
        for k in range(1,panes[0]):self.box(frame,p(-w/2+w*k/panes[0],.03,z),s(.028,.04,h),.004)
        for k in range(1,panes[1]):self.box(frame,p(0,.03,z-h/2+h*k/panes[1]),s(w,.04,.028),.004)
        self.box(frame,p(0,.07,z-h/2-t-.02),s(w+.24,.17,.045),.01)
        if shutters:
            for k in (-1,1):
                self.box(shutters,p(k*(w*.75+t+.03),.045,z),s(w*.5,.045,h+.08),.008,grain=2)
                for q in (-1,1):self.box(frame,p(k*(w*.75+t+.03),.075,z+q*h*.3),s(w*.46,.02,.06),.004)

# ---------------------------------------------------------------- Japan
def farmhouse(b,name,length=13.,depth=8.,wall=2.9,storeys=1):
    """Old farmhouse: dark timber frame, white plaster, tiled roof with a lower skirt roof and a raised veranda."""
    hx,hy=length/2,depth/2;top=wall+(2.1 if storeys>1 else .55);b.box('GardenStone',(0,0,-.75),(length+1.1,depth+1.1,2.1),.05)
    for y,s in ((hy,1),(-hy,-1)):
        n=round(length/1.82);step=length/n
        for k in range(n+1):b.box('DarkTimber',(-hx+k*step,y,.3+wall/2),(.16,.16,wall),.012,grain=2)
        for z in (.42,.3+wall*.72,.3+wall-.08):b.box('DarkTimber',(0,y,z),(length,.13,.15),.012,grain=0)
        for k in range(n):
            x=-hx+(k+.5)*step;kind=(k*7+int(length)+(3 if s>0 else 0))%5
            b.box('Plaster',(x,y-s*.03,.3+wall*.86),(step-.16,.06,wall*.24),0)
            if s>0 and kind in (0,1,2):
                b.box('Paper',(x,y-s*.05,.3+wall*.39),(step-.18,.03,wall*.62),0)
                for q in range(1,4):b.box('DarkTimber',(x-step/2+step*q/4,y,.3+wall*.39),(.03,.04,wall*.62),.004,grain=2)
                for q in range(1,6):b.box('DarkTimber',(x,y,.45+wall*.62*q/6),(step-.16,.035,.022),.003,grain=0)
            else:b.box('BlackBoards',(x,y-s*.03,.3+wall*.38),(step-.16,.06,wall*.64),0,grain=2)
    for x,s in ((hx,1),(-hx,-1)):
        n=round(depth/1.82);step=depth/n
        for k in range(1,n):b.box('DarkTimber',(x,-hy+k*step,.3+wall/2),(.16,.16,wall),.012,grain=2)
        for z in (.42,.3+wall*.72,.3+wall-.08):b.box('DarkTimber',(x,0,z),(.13,depth,.15),.012,grain=1)
        for k in range(n):y=-hy+(k+.5)*step;b.box('Plaster',(x-s*.03,y,.3+wall*.86),(.06,step-.16,wall*.24),0);b.box('BlackBoards',(x-s*.03,y,.3+wall*.38),(.06,step-.16,wall*.64),0,grain=2)
    # Veranda, skirt roof, then the main gable roof.
    b.box('DarkTimber',(0,hy+.62,.42),(length-1.,1.15,.07),.01,grain=0)
    for k in range(7):x=-hx+1.+(length-2.)*k/6;b.box('DarkTimber',(x,hy+1.15,1.55),(.11,.11,2.4),.01,grain=2);b.box('GardenStone',(x,hy+1.15,.2),(.3,.3,.3),.05)
    base=.3+wall
    for s in (-1,1):b.roof('RoofTiles',s*(hy+1.75),base-.35,s*(hy-.1),base+.42,-hx-.9,hx+.9,.10,.03)
    for s in (-1,1):
        m=b.mesh('RoofTiles');k=[m.v(p,u) for p,u in (((s*(hx+1.),-hy-1.7,base-.3),(0,0)),((s*(hx+1.),hy+1.7,base-.3),(depth+3.4,0)),((s*(hx-.1),hy-.1,base+.46),(depth+1.6,1.4)),((s*(hx-.1),-hy+.1,base+.46),(1.6,1.4)))];m.quad(*(k if s>0 else k[::-1]))
    if storeys>1:
        for y,s in ((hy-.12,1),(-hy+.12,-1)):
            b.box('Plaster',(0,y,base+1.15),(length-.3,.1,1.9),0);n=round(length/1.82)
            for k in range(n+1):b.box('DarkTimber',(-hx+.1+k*(length-.2)/n,y+s*.04,base+1.15),(.13,.13,1.9),.01,grain=2)
            for k in range(0,n,2):
                x=-hx+(k+.5)*length/n
                for q in range(9):b.box('DarkTimber',(x-.62+q*.155,y+s*.08,base+1.2),(.045,.05,1.05),.004,grain=2)
    crest=top+depth*.33;eave=top-.28
    for s in (-1,1):b.roof('RoofTiles',s*(hy+1.),eave,0,crest,-hx-.7,hx+.7,.13,.16,steps=8)
    for x,s in ((hx-.1,1),(-hx+.1,-1)):
        b.face('Plaster',[(x,-hy+.1,base),(x,hy-.1,base),(x,hy-.1,top),(x,0,crest-.2),(x,-hy+.1,top)],None,(s,0,0));b.box('DarkTimber',(x+s*.05,0,(top+crest)/2-.1),(.1,.16,crest-top),.01,grain=2)
        for z in (top,top+(crest-top)*.45):w=2*(hy-.1)*(1-(z-top)/(crest-top))-.1;b.box('DarkTimber',(x+s*.05,0,z),(.1,w,.15),.01,grain=1)
        for t in (-1,1):b.beam('DarkTimber',(x+s*.72,t*(hy+1.02),eave+.03),(x+s*.72,0,crest+.06),.06,.28)
    b.box('RoofRidge',(0,0,crest+.27),(length+1.5,.34,.30),.07,grain=0);b.box('RoofRidge',(0,0,crest+.47),(length+1.6,.24,.12),.05,grain=0)
    for s in (-1,1):b.box('RoofRidge',(s*(hx+.82),0,crest+.42),(.14,.52,.62),.09)
    b.done(name)

def torii(b,name,half=9.,height=6.9):
    """Vermilion gate over the road; origin at the road centre, X across it."""
    for s in (-1,1):
        foot=(s*(half+.25),0,-1.);head=(s*(half-.12),0,height-.7);b.mesh('Vermilion').tube(foot,head,.36,.31,28);b.mesh('BlackLacquer').tube((s*(half+.25),0,-1.),(s*(half+.20),0,.75),.42,.41,28);b.box('GardenStone',(s*(half+.24),0,-.55),(1.5,1.5,1.2),.12)
        b.mesh('BlackLacquer').tube(vecadd(head,(0,0,-.12)),vecadd(head,(0,0,.08)),.46,.50,28)
    b.box('Vermilion',(0,0,height-2.),(2*half+2.3,.26,.52),.03)
    for s in (-1,1):b.box('BlackLacquer',(s*(half+1.17),0,height-2.),(.05,.3,.56),.01);b.box('Vermilion',(s*(half-.62),0,height-2.),(.5,.42,.16),.02)
    n=24;L=half+2.1
    for slot,z,h,w,ends in (('Vermilion',height-.60,.42,.56,.0),('Vermilion',height-.16,.40,.72,.15),('BlackLacquer',height+.10,.13,.98,.35)):
        curve=lambda x:.62*abs(x/L)**2.6
        for k in range(n):
            x0,x1=-(L+ends)+2*(L+ends)*k/n,-(L+ends)+2*(L+ends)*(k+1)/n;b.beam(slot,(x0,0,z+curve(x0)),(x1,0,z+curve(x1)),w,h,.02)
    b.box('Vermilion',(0,0,height-1.3),(.34,.24,.95),.02);b.box('BlackLacquer',(0,-.17,height-1.28),(.86,.07,1.12),.02);b.box('GoldLeaf',(0,-.215,height-1.28),(.68,.03,.94),.01)
    # Straw rope with paper streamers under the tie beam.
    rope=b.mesh('Straw');sag=lambda t:height-2.42-.42*4*t*(1-t);pts=[(-half+.4+(2*half-.8)*k/40,-.02,sag(k/40)) for k in range(41)]
    for k,(p,q) in enumerate(zip(pts,pts[1:])):r=.055+.075*math.sin(math.pi*(k+.5)/40);rope.tube(p,q,r*(1.12 if k%2 else .9),r*(.9 if k%2 else 1.12),12)
    for k in range(5,40,6):
        x,_,z=pts[k]
        for j in range(4):o=.09*(1 if j%2 else -1);b.face('Paper',[(x+o-.09,-.05,z-.1-j*.17),(x+o+.09,-.05,z-.1-j*.17),(x+o+.09,-.02,z-.29-j*.17),(x+o-.09,-.02,z-.29-j*.17)],None,(0,-1,0))
    b.done(name)

def lathe(b,slot,profile,at=(0,0,0),sides=20):
    """Turned shape from (radius, height) pairs."""
    m=b.mesh(slot);rows=[[m.v((at[0]+r*math.cos(math.tau*k/sides),at[1]+r*math.sin(math.tau*k/sides),at[2]+z),(k/sides*3,z)) for k in range(sides+1)] for r,z in profile]
    for a,c in zip(rows,rows[1:]):
        for k in range(sides):m.quad(a[k],a[k+1],c[k+1],c[k])

def lantern_post(b,name,slot='PaperLantern'):
    b.box('DarkTimber',(0,0,1.25),(.11,.11,3.3),.012,grain=2);b.beam('DarkTimber',(0,-.12,2.72),(0,.62,2.72),.07,.08);b.roof('DarkTimber',-.32,2.86,.2,3.04,-.32,.32,.025);b.roof('DarkTimber',.72,2.86,.2,3.04,-.32,.32,.025)
    lathe(b,slot,[(.10,-.30),(.17,-.24)]+[(.20+.018*(k%2)+.03*math.sin(math.pi*k/12),-.20+.40*k/12) for k in range(13)]+[(.17,.24),(.10,.30)],(0,.44,2.32),24)
    for z in (-.32,.32):b.mesh('BlackLacquer').tube((0,.44,2.32+z-.03),(0,.44,2.32+z+.03),.125,.125,20)
    b.mesh('BlackLacquer').tube((0,.44,2.6),(0,.44,2.72),.008,.008,6);b.done(name)

def stone_lantern(b,name):
    lathe(b,'GardenStone',[(.0,-.3),(.46,-.3),(.46,.05),(.40,.14),(.22,.20),(.17,.30),(.155,.75),(.17,1.18),(.24,1.24),(.36,1.36),(.36,1.44),(.0,1.44)],sides=12)
    for a in range(4):t=math.pi/4+a*math.pi/2;b.box('GardenStone',(.2*math.cos(t),.2*math.sin(t),1.62),(.09,.09,.38),.02,t)
    lathe(b,'GardenStone',[(.0,1.80),(.52,1.80),(.55,1.86),(.36,2.0),(.16,2.12),(.09,2.16),(.13,2.24),(.12,2.34),(.0,2.44)],sides=12);b.done(name)

def arched_bridge(b,name,span=11.,width=2.4,rise=1.9):
    """Red garden bridge with curved deck and railings, along X."""
    arc=lambda t:(-span/2+span*t,rise*math.sin(math.pi*t)-.0);n=30
    for k in range(n):
        (x0,z0),(x1,z1)=arc(k/n),arc((k+1)/n);b.beam('DarkTimber',((x0+x1)/2,-width/2,(z0+z1)/2),((x0+x1)/2,width/2,(z0+z1)/2),(x1-x0)*.93,.07,.01)
        for s in (-1,1):
            y=s*(width/2-.05);b.beam('Vermilion',(x0,y,z0-.22),(x1,y,z1-.22),.20,.32,.01);b.beam('Vermilion',(x0,y,z0+.98),(x1,y,z1+.98),.13,.11,.02);b.beam('Vermilion',(x0,y,z0+.5),(x1,y,z1+.5),.07,.09,.01)
    for k in range(9):
        x,z=arc(k/8)
        for s in (-1,1):
            y=s*(width/2-.05);b.box('Vermilion',(x,y,z+.42),(.15,.15,1.3),.015,grain=2)
            if k in (0,4,8):lathe(b,'GoldLeaf',[(.09,1.05),(.10,1.12),(.055,1.17),(.10,1.25),(.085,1.33),(0,1.44)],(x,y,z),14)
    b.done(name)

def fence(b,name,length=4.,rails=(.35,.8),height=1.1,slot='StakeWood',round_=False):
    """Rough post and rail fence along X."""
    rng=b.rng
    for x in (-length/2,0):b.box(slot,(x+rng.uniform(-.03,.03),0,height/2-.2),(.11,.10,height+.4),.02,rng.uniform(-.1,.1),grain=2)
    for z in rails:b.beam(slot,(-length/2,.075,z+rng.uniform(-.03,.03)),(length/2,.075,z+rng.uniform(-.03,.03)),.04,.13,.012)
    b.done(name)

def japan(out):
    g=GLB();b=Builder(g,5);farmhouse(b,'FarmhouseA');farmhouse(b,'FarmhouseB',10.9,7.3,2.8,2);farmhouse(b,'Barn',7.3,5.5,2.6);torii(b,'Torii');torii(b,'ToriiSmall',1.7,3.3);lantern_post(b,'LanternPost');lantern_post(b,'LanternWhite','PaperWhite');stone_lantern(b,'StoneLantern');arched_bridge(b,'RedBridge');fence(b,'Fence');g.write(out)

# ---------------------------------------------------------------- the Alps
def chalet(b,name,length=11.,depth=9.,shutters='ShutterRed',storeys=2,snow=.42):
    """Farm chalet: plastered base, log upper floor, balcony, wide gable roof with deep snow. The gable faces +Y."""
    hx,hy=length/2,depth/2;base=2.7;top=base+2.55*(storeys-1)+.35;ridge=top+hx*.46;b.box('ChaletPlaster',(0,0,(base-1.6)/2),(length,depth,base+1.6),.04);b.box('GardenStone',(0,0,-.75),(length+.16,depth+.16,1.9),.05)
    for k in range(round((top-base)/.21)):
        z=base+.105+k*.21;b.box('ChaletTimber',(0,0,z),(length-.02+.03*(k%2),depth-.02+.03*(k%2),.2),.03,grain=0)
        for sx in (-1,1):
            for sy in (-1,1):b.box('ChaletTimber',(sx*(hx-.16),sy*(hy+.13),z),(.17,.3,.18),.03,grain=1);b.box('ChaletTimber',(sx*(hx+.13),sy*(hy-.16),z+.04),(.3,.17,.18),.03,grain=0)
    for y,s in ((hy-.02,1),(-hy+.02,-1)):
        rows=int((ridge-top)/.21)
        for k in range(rows):w=2*hx*(1-(k+.5)*.21/(ridge-top));b.box('ChaletTimber',(0,y-s*.12,top+.105+k*.21),(max(.3,w-.12),.22,.2),.03,grain=0)
    # Purlins, roof boards and snow.
    out=1.35;eave=hx+1.25;drop=(ridge-top)/hx
    for x in (-hx-.6,-hx*.5,0,hx*.5,hx+.6):z=ridge-abs(x)*drop-.13;b.beam('ChaletTimber',(x,-hy-out+.15,z),(x,hy+out-.15,z),.19,.24,.02)
    swap=_Turned(b)
    for s in (-1,1):swap.roof('RoofShingle',s*eave,ridge-eave*drop,0,ridge,-hy-out,hy+out,.14,0.,'ChaletTimber');swap.snow(s*eave,ridge-eave*drop+.14,0,ridge+.16,-hy-out,hy+out,snow)
    for y in (hy+out,-hy-out):
        for s in (-1,1):b.beam('ChaletTimber',(s*(eave+.02),y,ridge-eave*drop+.03),(0,y,ridge+.06),.05,.26,.01)
    # Front: balcony, doors and windows.
    z=base+.12;b.box('ChaletTimber',(0,hy+.62,z),(length-.3,1.25,.12),.02,grain=0)
    for x in [-hx+.35+k*(length-.7)/4 for k in range(5)]:b.beam('ChaletTimber',(x,hy,z-.75),(x,hy+1.1,z-.08),.13,.15,.015);b.box('ChaletTimber',(x,hy+1.18,z+.55),(.1,.1,1.1),.012,grain=2)
    b.box('ChaletTimber',(0,hy+1.18,z+1.06),(length-.3,.12,.08),.015,grain=0);b.box('ChaletTimber',(0,hy+1.18,z+.18),(length-.3,.06,.07),.01,grain=0);b.box('RoofSnow',(0,hy+1.18,z+1.13),(length-.36,.13,.08),.035)
    n=int((length-.5)/.17)
    for k in range(n):b.box('ChaletTimber',(-hx+.3+k*(length-.6)/(n-1),hy+1.18,z+.62),(.105,.028,.84),.006,grain=2)
    for x in (-hx*.62,0,hx*.62):b.window(x,hy+.01,base+1.45,.95,1.15,1,'WindowFrame',shutters)
    for x in (-hx*.62,hx*.62):b.window(x,hy+.01,1.45,.95,1.1,1,'WindowFrame',shutters)
    b.box('DoorWood',(0,hy+.02,1.05),(1.1,.1,2.1),.01,grain=2);b.box('WindowFrame',(0,hy+.05,2.15),(1.35,.12,.12),.015);b.box('GardenStone',(0,hy+.6,-.02),(1.8,1.2,.14),.03);b.window(0,hy-.0,top+.75,.8,.8,1,'WindowFrame')
    for s in (-1,1):
        for y in (-hy*.45,hy*.45):
            b.window(s*(hx+.01),y,1.45,.9,1.05,s,'WindowFrame',shutters,axis=0);b.window(s*(hx+.02),y,base+1.4,.9,1.1,s,'WindowFrame',shutters,axis=0)
    cx,cy=hx*.42,-hy*.35;cz=ridge-cx*drop;b.box('GardenStone',(cx,cy,cz+.75),(.75,.75,2.),.04);b.box('GardenStone',(cx,cy,cz+1.8),(.95,.95,.14),.03);b.box('RoofSnow',(cx,cy,cz+1.98),(.9,.9,.24),.1)
    # Firewood against the wall.
    rng=b.rng;wood=b.mesh('ChaletTimber')
    for row in range(6):
        for k in range(13):y=-hy*.1+k*.15-1.;r=rng.uniform(.055,.075);wood.tube((hx+.03,y,.08+row*.135),(hx+.42,y,.08+row*.135),r,r,9)
    b.done(name)

class _Turned:
    """Runs roof functions with X and Y exchanged, for gables that face +Y."""
    def __init__(self,b):self.b=b
    def _run(self,method,*a,**k):
        marks={s:(len(m.p),len(m.tr)) for s,m in self.b.m.items()};getattr(self.b,method)(*a,**k)
        for s,m in self.b.m.items():
            p,t=marks.get(s,(0,0));m.p[p:]=[(q[1],q[0],q[2]) for q in m.p[p:]];tri=m.tr[t:]
            m.tr[t:]=[i for j in range(0,len(tri),3) for i in (tri[j],tri[j+2],tri[j+1])]
    def roof(self,*a,**k):self._run('roof',*a,**k)
    def snow(self,*a,**k):self._run('snow',*a,**k)

def church(b,name):
    """Village church: nave with a steep roof and a bell tower with a pointed, shingled spire. Tower at -X."""
    b.box('ChaletPlaster',(3.5,0,2.),(14.,8.,8.),.05);b.box('GardenStone',(3.5,0,-1.1),(14.3,8.3,2.6),.06)
    for s in (-1,1):b.roof('RoofShingle',s*4.7,5.75,0,10.4,-3.2,11.2,.14,0.,'ChaletTimber');b.snow(s*4.7,5.9,0,10.56,-3.2,11.2,.34)
    for x,s in ((10.5,1),(-3.4,-1)):b.face('ChaletPlaster',[(x,-4,5.9),(x,4,5.9),(x,0,10.2)],None,(s,0,0))
    for s in (-1,1):
        for x in (-.6,2.6,5.8,9.):
            b.window(x,s*4.01,3.3,.9,2.1,s,'WindowFrame',None,(2,4));lathe_arch(b,x,s*4.03,4.38,.5,s)
        for x in (1.,4.2,7.4):b.box('ChaletPlaster',(x,s*4.25,1.6),(.6,.6,6.2),.05)
    x=-5.6;b.box('ChaletPlaster',(x,0,6.),(4.6,4.6,18.),.06);b.box('GardenStone',(x,0,-1.),(4.9,4.9,3.),.06)
    for z in (5.6,10.4,14.9):b.box('GardenStone',(x,0,z),(4.86,4.86,.24),.05)
    for axis,s in ((0,1),(0,-1),(1,1),(1,-1)):
        for k in (-.75,.75):
            if axis:b.box('DarkOpening',(x+k,s*2.3,12.7),(.95,.06,2.1),0);[b.box('ChaletTimber',(x+k,s*2.33,11.85+j*.24),(.95,.09,.05),.006) for j in range(8)]
            else:b.box('DarkOpening',(x+s*2.3,k,12.7),(.06,.95,2.1),0);[b.box('ChaletTimber',(x+s*2.33,k,11.85+j*.24),(.09,.95,.05),.006) for j in range(8)]
    # Clock faces, spire, ball and cross.
    for axis,s in ((1,1),(1,-1),(0,-1)):
        ring=[(1.02*math.cos(math.tau*k/40),1.02*math.sin(math.tau*k/40)) for k in range(40)];p=(lambda u,v,o:(x+u,s*(2.31+o),8.6+v)) if axis else (lambda u,v,o:(x+s*(2.31+o),u,8.6+v));n=(0,s,0) if axis else (s,0,0);b.face('ClockFace',[p(u,v,.03) for u,v in ring],None,n)
        for k in range(12):a=math.tau*k/12;b.face('BlackLacquer',[p(.86*math.cos(a+e)*q,.86*math.sin(a+e)*q,.045) for q,e in ((1,-.03),(1,.03),(.86,.035),(.86,-.035))],None,n)
        for a,l,w in ((1.05,.80,.05),(2.6,.55,.07)):d=(math.cos(a),math.sin(a));b.face('BlackLacquer',[p(d[0]*l-d[1]*w*.4,d[1]*l+d[0]*w*.4,.05),p(d[0]*l+d[1]*w*.4,d[1]*l-d[0]*w*.4,.05),p(d[1]*w,-d[0]*w,.05),p(-d[1]*w,d[0]*w,.05)],None,n)
    eave=2.75;z0=15.;tip=(x,0,28.5);mid=1.75;zm=17.6;corners=[(1,1),(-1,1),(-1,-1),(1,-1)]
    for k in range(4):
        a,c=corners[k],corners[(k+1)%4];low=[(x+q[0]*eave,q[1]*eave,z0) for q in (a,c)];high=[(x+q[0]*mid,q[1]*mid,zm) for q in (a,c)];n=(a[0]+c[0],a[1]+c[1],.6)
        b.face('SpireShingle',[low[0],low[1],high[1],high[0]],None,n);b.face('SpireShingle',[high[0],high[1],tip],None,n);b.face('ChaletTimber',[low[0],low[1],(x,0,z0)],None,(0,0,-1))
        b.face('RoofSnow',[vecadd(p,(n[0]*.03,n[1]*.03,.05)) for p in (low[0],low[1],tuple(q+(r-q)*.55 for q,r in zip(low[1],high[1])),tuple(q+(r-q)*.6 for q,r in zip(low[0],high[0])))],None,n)
    lathe(b,'GoldLeaf',[(.0,28.3),(.16,28.4),(.24,28.62),(.16,28.84),(.03,28.95),(.03,30.4),(0,30.4)],(x,0,0),16);b.box('GoldLeaf',(x,0,29.9),(.05,.75,.07),.01)
    b.box('DoorWood',(x-2.32,0,1.5),(.12,1.7,3.),.02,grain=2);b.done(name)

def lathe_arch(b,x,y,z,r,s):
    pts=[(x+r*math.cos(math.pi*k/14),y,z+r*math.sin(math.pi*k/14)) for k in range(15)];b.face('Glass',pts,None,(0,s,0))
    for p,q in zip(pts,pts[1:]):b.beam('WindowFrame',p,q,.1,.09,.01)

def barn(b,name):
    """Weathered hay barn on stone feet."""
    for x in (-2.6,2.6):
        for y in (-2.,2.):b.box('GardenStone',(x,y,-.3),(.6,.6,1.3),.08)
    for k in range(13):b.box('ChaletTimber',(0,0,.5+k*.2),(6.,4.8,.18),.03,grain=0)
    for y,s in ((2.4,1),(-2.4,-1)):b.box('DarkOpening',(0,y+s*.01,1.5),(1.1,.03,1.5),0)
    for s in (-1,1):b.roof('RoofShingle',s*3.5,2.5,0,4.4,-3.9,3.9,.1,0.,'ChaletTimber');b.snow(s*3.5,2.62,0,4.52,-3.9,3.9,.5)
    for x,s in ((2.95,1),(-2.95,-1)):b.face('ChaletTimber',[(x,-2.4,2.9),(x,2.4,2.9),(x,0,4.3)],None,(s,0,0))
    b.done(name)

def snow_pole(b,name):
    """Red and white marker pole for the plough."""
    for k in range(6):b.mesh('PoleRed' if k%2==0 else 'PoleWhite').tube((0,0,-.4+k*.48),(0,0,.08+k*.48),.03,.029,10)
    b.done(name)

def alps(out):
    g=GLB();b=Builder(g,8);chalet(b,'ChaletA');chalet(b,'ChaletB',9.4,8.2,'ShutterGreen');chalet(b,'ChaletC',12.6,9.6,'ShutterRed',3,.5);church(b,'Church');barn(b,'HayBarn');snow_pole(b,'SnowPole');fence(b,'Fence');g.write(out)
