"""Repeated street furniture for the night circuits: lamps, floodlights, signals, trees, palms, stops and planters."""
import math,random
from night_mesh import Parts
from night_signs import blade_cell,fascia_cell

def flood(p,at,tilt,slot='LampHead',size=(.62,.5)):
    """Floodlight head facing +X and down by tilt degrees."""
    a=math.radians(tilt);cx,sz=math.cos(a),math.sin(a);w,h=size;x,y,z=at
    q=lambda f,s,u:(x+f*cx+u*sz,y+s,z-f*sz+u*cx);w/=2;h/=2
    F=[(.0,-w,-h),(.0,w,-h),(.0,w,h),(.0,-w,h)];B=[(-.32,-w*.6,-h*.6),(-.32,w*.6,-h*.6),(-.32,w*.6,h*.6),(-.32,-w*.6,h*.6)]
    p.face(slot,[q(-.02,s*.92,u*.92) for _,s,u in F]);p.face('Frame',[q(*B[i]) for i in (1,0,3,2)])
    for i in range(4):j=(i+1)%4;p.face('Frame',[q(*v) for v in (F[j],F[i],B[i],B[j])]);p.face('Frame',[q(*v) for v in (F[i],F[j],(.0,F[j][1]*.92,F[j][2]*.92),(.0,F[i][1]*.92,F[i][2]*.92))])
    p.face('Frame',[q(0,-w,h),q(0,w,h),q(.22,w,h+.03),q(.22,-w,h+.03)]);p.face('Frame',[q(0,w,h-.01),q(0,-w,h-.01),q(.22,-w,h+.02),q(.22,w,h+.02)])

def rig_head(g):
    """Two floodlights under a truss; origin at the truss centre line."""
    p=Parts(g,'Kit_Flood');p.box('Frame',(-.06,-.55,-.42),(.06,.55,-.34));p.tube('Frame',(0,0,-.36),(0,0,0),.04)
    for y in (-.42,.42):flood(p,(.16,y,-.72),38)
    return p

def rig_pole(g,high=11.):
    p=Parts(g,'Kit_Pole');p.soft_box('Slab',(-.75,-.75,-.1),(.75,.75,.75),.05);p.box('PoleSteel',(-.32,-.32,.75),(.32,.32,.8));p.lathe('PoleSteel',[(.2,.8),(.19,3.),(.15,high-1.2),(.15,high-1.2)],16)
    for a in range(4):t=a*math.pi/2+.78;p.box('PoleSteel',(.24*math.cos(t)-.03,.24*math.sin(t)-.03,.8),(.24*math.cos(t)+.03,.24*math.sin(t)+.03,.9))
    p.box('Frame',(.18,-.16,1.4),(.36,.16,2.1));p.tube('PoleSteel',(0,0,high-1.2),(0,0,high+.35),.15,.15,16);p.box('Beacon',(-.08,-.08,high+.35),(.08,.08,high+.5));return p

def street_lamp(g,name,arms=1,warm=True,high=8.4):
    """Slim city lamp with curved arm, flat head, banner and base door."""
    p=Parts(g,name,2);p.lathe('PoleSteel',[(.17,0),(.17,.9),(.13,1.),(.075,high-1.),(.07,high-1.)],14);p.box('Frame',(.13,-.06,.35),(.18,.06,.75))
    for s in (1,-1)[:arms]:
        pts=[(0,0,high-1.),(s*.12,0,high-.45),(s*.5,0,high-.12),(s*1.2,0,high),(s*2.,0,high+.04)];p.path('PoleSteel',pts,.045,8);x0,x1=sorted((s*1.75,s*2.6));p.soft_box('Frame',(x0,-.17,high-.02),(x1,.17,high+.1),.03);p.box('LampWarm' if warm else 'LampCool',(x0+.06,-.13,high-.035),(x1-.06,.13,high-.02),'Z')
    n=random.Random(name).randrange(16);x0,y0,x1,y1=blade_cell(n)
    for s in (-1,1):p.face('Banner',[(0+s*.0,0,0)]*4 if False else ((s*.012,.1 if s>0 else .8,3.6),(s*.012,.8 if s>0 else .1,3.6),(s*.012,.8 if s>0 else .1,5.9),(s*.012,.1 if s>0 else .8,5.9)),((x1,y1),(x0,y1),(x0,y0),(x1,y0)))
    for z in (3.58,5.92):p.tube('PoleSteel',(0,0,z),(0,.84,z),.02,.02,6)
    return p

def signal(g):
    """Traffic light on a mast arm that reaches over the road; +X faces the traffic."""
    p=Parts(g,'Kit_Signal',2);p.lathe('PoleSteel',[(.2,0),(.2,.5),(.12,.6),(.09,7.2),(0,7.25)],14);p.path('PoleSteel',[(0,0,6.),(0,1.2,6.45),(0,4.,6.7),(0,8.4,6.75)],.07,10)
    def head(x,y,z,lit):
        p.soft_box('Frame',(x-.12,y-.17,z-.55),(x+.12,y+.17,z+.55),.03);p.box('Frame',(x-.14,y-.32,z-.72),(x-.12,y+.32,z+.72))
        for k in range(3):
            c=z+.35-.35*k;p.tube(('SignalRed','SignalAmber','SignalGreen')[k] if k==lit else 'SignalDark',(x+.12,y,c),(x+.135,y,c),.115,.115,16)
            for t in range(7):
                a=math.pi*t/7;b=math.pi*(t+1)/7;r=.135;q=lambda v,f:(x+.12+f,y+r*math.cos(v),c+r*math.sin(v));p.face('Frame',(q(a,.0),q(a,.2),q(b,.2),q(b,.0)));p.face('Frame',(q(a,.2),q(a,.0),q(b,.0),q(b,.2)))
    head(.12,4.4,6.1,2);head(.12,7.9,6.1,2);head(.2,0,3.2,2);p.box('RoadSign',(.06,1.6,6.75),(.1,3.6,7.35));return p

def leaf_cloud(p,rng,centre,radius,count,size,slot='Leaf'):
    m=p(slot)
    for _ in range(count):
        a=rng.uniform(0,math.tau);z=rng.uniform(-1,1);r=radius*rng.random()**.42;h=math.sqrt(1-z*z);n=(h*math.cos(a),h*math.sin(a),z);c=tuple(q+v*r*(.72 if k==2 else 1.) for k,(q,v) in enumerate(zip(centre,n)))
        t=rng.uniform(0,math.tau);tilt=rng.uniform(-.7,.35);d=(math.cos(t)*math.cos(tilt),math.sin(t)*math.cos(tilt),math.sin(tilt));s=(-math.sin(t),math.cos(t),rng.uniform(-.5,.5));l=size*rng.uniform(.7,1.3);w=l*.3;v=rng.random();depth=r/radius
        k=m.v(c,(v,depth));m.v(tuple(q+x*l*.5+y*w for q,x,y in zip(c,d,s)),(v,depth));m.v(tuple(q+x*l for q,x in zip(c,d)),(v,depth));m.v(tuple(q+x*l*.5-y*w for q,x,y in zip(c,d,s)),(v,depth));m.quad(k,k+1,k+2,k+3)

def tree(g,name,seed,high=9.,spread=3.6,leaves=24000):
    """Broad city tree: bent limbs carrying clouds of separate leaves."""
    p=Parts(g,name);rng=random.Random(seed);tips=[]
    def grow(a,d,length,r,level):
        pts=[a];v=d
        for _ in range(3):
            v=tuple(x+rng.uniform(-.16,.16) for x in v);v=(v[0],v[1],v[2]+.05);n=math.hypot(*v);v=tuple(x/n for x in v);pts.append(tuple(x+y*length/3 for x,y in zip(pts[-1],v)))
        for k,(q,w) in enumerate(zip(pts,pts[1:])):p.tube('Bark',q,w,r*(1-.12*k),r*(1-.12*(k+1)),max(5,10-2*level))
        if level==3:tips.append((pts[-1],1.));return
        for k in range(3 if level else 5):
            t=math.tau*(k+rng.random()*.6)/(3 if level else 5);s=.62 if level else .7;grow(pts[-1] if k else pts[-2],(v[0]*.5+math.cos(t)*s,v[1]*.5+math.sin(t)*s,v[2]*.55+.22),length*rng.uniform(.62,.8),r*.56,level+1)
        if level==2:tips.append((pts[-1],.8))
    grow((0,0,-.1),(0,0,1),high*.34,.17,0);k=spread/max(math.hypot(q[0],q[1]) for q,_ in tips) if tips else 1
    tips=[(q,s*rng.uniform(.45,1.2)) for q,s in tips if rng.random()<.80];total=sum(s*s for _,s in tips)
    for q,s in tips:
        r=.92*s*high/9
        for _ in range(3):d=[rng.gauss(0,.62*r) for _ in range(3)];leaf_cloud(p,rng,(q[0]+d[0],q[1]+d[1],q[2]+d[2]*.6),r*rng.uniform(.35,.8),round(leaves*s*s/total/3),.17)
    return p

def palm(g,name,seed,high=9.5,fronds=30):
    """Fan of drooping fronds with single leaflets on a ringed, slightly bent trunk."""
    p=Parts(g,name);rng=random.Random(seed);bend=rng.uniform(.4,1.1);at=lambda t:(bend*t*t,0,high*t);n=26
    for k in range(n):a,b=at(k/n),at((k+1)/n);r=.2-.07*k/n+(.07 if k==0 else 0);p.tube('PalmBark',a,b,r*1.06,r*.95,12)
    top=at(1.);m=p('Frond');p.tube('PalmBark',top,(top[0],0,top[2]+.7),.17,.08,10)
    for f in range(fronds):
        t=math.tau*f*.382+rng.uniform(-.1,.1);lift=1.15-1.75*(f/fronds)+rng.uniform(-.1,.1);length=rng.uniform(2.5,3.2);d=(math.cos(t),math.sin(t));side=(-d[1],d[0]);pts=[]
        for j in range(15):s=j/14;x=length*s*math.cos(lift*(1-s*.4)) ;z=length*(math.sin(lift)*s-.62*s*s*(1.15-lift*.25));pts.append((top[0]+d[0]*x,top[1]+d[1]*x,top[2]+.6+z))
        for a,b in zip(pts,pts[1:]):p.tube('Frond',a,b,.022,.016,4)
        for j in range(1,29):
            s=j/29*14;k=int(s);q=[u+(v-u)*(s-k) for u,v in zip(pts[k],pts[k+1])];l=.85*math.sin(math.pi*min(1,.12+j/33))+.12
            for e in (-1,1):
                tip=(q[0]+side[0]*e*l*.82+d[0]*l*.42,q[1]+side[1]*e*l*.82+d[1]*l*.42,q[2]-l*(.32+rng.random()*.25));w=(d[0]*.055,d[1]*.055,0);v=rng.random();i=m.v(tuple(q),(v,1));m.v(tuple(x+y for x,y in zip(q,w)),(v,1));m.v(tuple(x+y*.3 for x,y in zip(tip,w)),(v,1));m.v(tip,(v,1));m.quad(i,i+1,i+2,i+3)
    return p

def planter(g):
    """Square raised bed with a low hedge and four small ground lights."""
    p=Parts(g,'Kit_Planter');p.soft_box('Granite',(-1.05,-1.05,0),(1.05,1.05,.52),.04);p.box('Soil',(-.9,-.9,.5),(.9,.9,.535),'z');leaf_cloud(p,random.Random(5),(0,0,.72),.95,1500,.16)
    for s in (-1,1):p.box('LampWarm',(s*.8-.06,-.06,.54),(s*.8+.06,.06,.6))
    return p

def shelter(g):
    """Glass tram and bus stop with an advert light box."""
    p=Parts(g,'Kit_Shelter',2);p.soft_box('Frame',(-.9,-3.,2.5),(.9,3.,2.64),.03);p.box('LampCool',(-.5,-2.8,2.47),(-.4,2.8,2.5));p.box('Balustrade',(-.78,-2.9,.25),(-.75,1.5,2.4))
    for y in (-2.9,-.7,1.5,2.9):p.tube('PoleSteel',(-.77,y,0),(-.77,y,2.5),.04)
    p.soft_box('Timber',(-.6,-2.4,.42),(-.2,1.,.48),.01)
    for y in (-2.2,.8):p.box('Frame',(-.5,y,0),(-.3,y+.06,.42))
    p.soft_box('Frame',(-.8,1.65,.15),(.75,1.85,2.3),.02);x0,y0,x1,y1=.0,.5,.25,.625
    for s in (-1,1):p.face('SignLight',((-.72 if s<0 else .67,1.75+s*.105,.3),(.67 if s<0 else -.72,1.75+s*.105,.3),(.67 if s<0 else -.72,1.75+s*.105,2.15),(-.72 if s<0 else .67,1.75+s*.105,2.15)),((.36,y1),(.26,y1),(.26,y0),(.36,y0)),(.9,0.))
    return p

def small_things(g):
    out=[];p=Parts(g,'Kit_Bin');p.lathe('Frame',[(.24,0),(.27,.1),(.27,.85),(.23,.95),(0,.98)],18);p.box('Rail',(.2,-.14,.66),(.275,.14,.78));out.append(p)
    p=Parts(g,'Kit_Hydrant');p.lathe('HydrantRed',[(.17,0),(.17,.05),(.11,.07),(.1,.5),(.14,.52),(.14,.56),(.11,.6),(.07,.7),(0,.73)],16);p.tube('HydrantRed',(0,-.2,.38),(0,.2,.38),.05,.05,10);p.tube('HydrantRed',(0,0,.38),(.18,0,.38),.06,.06,10);out.append(p)
    p=Parts(g,'Kit_Bollard');p.lathe('PoleSteel',[(.08,0),(.08,.86),(.06,.92),(0,.93)],14);p.lathe('LampCool',[(.083,.72),(.083,.76)],14);out.append(p)
    p=Parts(g,'Kit_Cabinet');p.soft_box('PoleSteel',(-.22,-.6,.0),(.22,.6,1.3),.03);p.box('Frame',(.22,-.012,.1),(.225,.012,1.2));p.box('Frame',(-.25,-.63,1.3),(.25,.63,1.34));out.append(p)
    p=Parts(g,'Kit_Bench')
    for k in range(4):p.soft_box('Timber',(-.25+k*.13,-.95,.42),(-.15+k*.13,.95,.47),.01)
    for k in range(3):p.soft_box('Timber',(-.33-k*.03,-.95,.56+k*.13),(-.3-k*.03,.95,.66+k*.13),.01)
    for y in (-.7,.7):p.box('Frame',(-.35,y-.03,0),(-.29,y+.03,.9));p.box('Frame',(.18,y-.03,0),(.24,y+.03,.42));p.box('Frame',(-.3,y-.03,.38),(.24,y+.03,.42))
    out.append(p);return out

def kit(g,palms=False,plants=None):
    """Emits every piece as Kit_<name>. plants: separate file for leafy pieces, which need no distance fields."""
    leafy=plants or g
    made=[rig_head(g),rig_pole(g),street_lamp(g,'Kit_Lamp'),street_lamp(g,'Kit_LampTwin',2),signal(g),planter(leafy),shelter(g),*small_things(g)]
    made+=[palm(leafy,f'Kit_Palm{k}',k+3,h,30) for k,h in ((0,9.),(1,11.5),(2,7.2))] if palms else [tree(leafy,f'Kit_Tree{k}',k+11,h) for k,h in ((0,8.6),(1,10.),(2,7.4))]
    return {p.name:p.emit() for p in made}
