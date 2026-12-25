"""Neon Loop's own landmarks: casino hotel, sign pylon, media globe, light arch and lantern strings."""
import math,random
from night_mesh import Parts,Wall
from night_signs import blade_cell,fascia_cell,screen_cell
from night_towers import cap,curtain,lobby,parapet,plant,rect,walls

def casino(g):
    """Curved hotel tower with light ribs over a porte-cochere and a running-light marquee."""
    p=Parts(g,'Kit_Casino',2);rng=random.Random(77);w,d,fh,floors=64.,26.,3.4,26;n=10;R=70.
    front=[(R*math.cos(a)-R+d/2-4,R*math.sin(a)) for a in (math.radians(-26+52*k/n) for k in range(n+1))];poly=[(x-14,y) for x,y in front[:1]]+front+[(front[-1][0]-14,front[-1][1])]
    back=[(x-14.5,y) for x,y in front[::-1]];poly=front+back
    for q,a,b in walls(p,poly):
        curtain(q,a,b,9.,floors,fh,3.2,rng,fin=.12,kind=1.) if b-a>2 else None
        if q.n[0]>.3:
            for u in (a,):q.block('NeonStrip',u-.12,u+.12,9.,9.+floors*fh,.12,.3,True,True,(.115,1.5))
        q.block('NeonStrip',a,b,9.+floors*fh+.3,9.+floors*fh+.8,.0,.25,True,True,(.115,1.8))
    top=9.+floors*fh;cap(p,'RoofDeck',poly,top);parapet(p,'Fin',poly,top,2.4)
    for q,a,b in walls(p,rect(66,34)):lobby(q,a,b,8.4,rng,6.,q.n[0]>.9);q.block('Fin',a,b,8.4,9.,-.2,.5)
    cap(p,'RoofDeck',rect(66,34),9.)
    q=Wall(p,(1,0),17.);q.block('Frame',-13.3,13.3,9.3,12.8,.2,1.);q.sign('Screen',-13,13,9.45,12.65,1.02,fascia_cell(15),(1.3,0.))
    for k in range(54):u=-13.2+k*.5;q.block('LampWarm',u-.08,u+.08,9.32,9.44,1.,1.08);q.block('LampWarm',u-.08,u+.08,12.66,12.78,1.,1.08)
    for y in (-9.,9.):p.lathe('StoneWarm',[(1.,0),(1.,.6),(.7,.8),(.65,6.6),(1.,7.)],20,(20.6,y));p.lathe('LampWarm',[(.74,.62),(.74,.8)],20,(20.6,y))
    return p,(68,38,top)

def pylon(g,name,cells,hue):
    """Tall roadside sign with stacked video walls and light tubes. +X and -X are the readable sides."""
    p=Parts(g,name,2);p.soft_box('Granite',(-1.6,-3.6,0),(1.6,3.6,1.1),.06)
    for y in (-2.9,2.9):p.box('Fin',(-.5,y-.35,1.1),(.5,y+.35,23.));p.box('NeonStrip',(-.56,y-.08,1.4),(.56,y+.08,23.2),'',(hue,1.8))
    z=5.2
    for k,(h,cell) in enumerate(cells):
        for f in (1,-1):q=Wall(p,(f,0),.7);q.block('Frame',-h-.2,h+.2,z-.2,z+h+.2,-.3,0);q.sign('Screen',-h,h,z,z+h,.02,cell,(1.15,0.));q.block('NeonStrip',-h-.3,h+.3,z-.32,z-.2,-.2,.05,True,True,(hue,1.6))
        z+=h+.8
    q=Wall(p,(1,0),0.);p.lathe('NeonStrip',[(0,23.2),(1.5,24.3),(1.9,25.8),(1.5,27.3),(0,28.4)],20) if False else p.box('Beacon',(-.3,-.3,23.4),(.3,.3,24.));return p

def globe(g,r=56.):
    """Giant media sphere on the horizon; M_Globe draws its moving picture."""
    p=Parts(g,'Kit_Globe');p.lathe('Globe',[(r*math.cos(a),r*.86+r*math.sin(a)) for a in (-1.05+(math.pi/2+1.05)*k/28 for k in range(29))],72);p.lathe('Slab',[(r*.8,0),(r*.8,8.)],48);p.lathe('LampWarm',[(r*.81,5.),(r*.81,6.)],48);return p,(2*r,2*r,2*r)

def arch(c,g,s,index,i,hue,cell):
    """Light arch over the road with a name board."""
    from trackside import frame
    p=Parts(g,f'Arch_{index}',2);f,r=frame(c,i);o=c.pos[i];p.move=lambda q:(o[0]+f[0]*q[0]+r[0]*q[1],o[1]+f[1]*q[0]+r[1]*q[1],o[2]+q[2]);a,b=-c.barrier[-1][i]-1.3,c.barrier[1][i]+1.3;m,h=(a+b)/2,(b-a)/2;n=30
    pts=[(0,m-h*math.cos(math.pi*k/n),2.+9.*math.sin(math.pi*k/n)**.8) for k in range(n+1)]
    for y in (a,b):p.soft_box('Granite',(-.7,y-.6,0),(.7,y+.6,2.),.05)
    for x,slot,w in ((-.42,'Fin',.14),(.42,'Fin',.14)):p.path(slot,[(x,*q[1:]) for q in pts],w,8)
    for x in (-.45,.45):
        for q0,q1 in zip(pts,pts[1:]):p.tube('NeonStrip',(x,q0[1],q0[2]-.2),(x,q1[1],q1[2]-.2),.075,.075,8,(hue,2.2))
    for q in pts[1:-1]:p.tube('Fin',(-.42,*q[1:]),(.42,*q[1:]),.05,.05,6)
    u0,v0,u1,v1=fascia_cell(cell);z,w,t=7.9,6.4,1.6;p.box('Frame',(-.3,m-w-.15,z-.12),(.3,m+w+.15,z+t+.12));p.box('Rail',(-.05,m-.05,z+t),(.05,m+.05,11.));p.face('Screen',((-.31,m+w,z),(-.31,m-w,z),(-.31,m-w,z+t),(-.31,m+w,z+t)),((u1,v1),(u0,v1),(u0,v0),(u1,v0)),(1.3,0.))
    p.face('Screen',((.31,m-w,z),(.31,m+w,z),(.31,m+w,z+t),(.31,m-w,z+t)),((u1,v1),(u0,v1),(u0,v0),(u1,v0)),(1.3,0.));p.move=None;p.emit()

def lanterns(c,g,s,index,first,last,step=9):
    """Sagging cables with warm bulbs and paper lanterns between poles on both sides."""
    p=Parts(g,f'Lanterns_{index}',2);rng=random.Random(index)
    for i in range(first,last,step):
        a,b=c.barrier[-1][i%c.count]+2.6,c.barrier[1][i%c.count]+2.6
        for y in (-a,b):s.put('Kit_Bollard',i,y,.12);p.tube('PoleSteel',c.at(i,y,.1),c.at(i,y,8.6),.08,.06,8)
        n=26;pts=[c.at(i,-a+(a+b)*k/n,8.5-1.5*math.sin(math.pi*k/n)) for k in range(n+1)]
        for q0,q1 in zip(pts,pts[1:]):p.tube('Frame',q0,q1,.018,.018,4)
        for k,q in enumerate(pts[1:-1]):
            if k%4==1:
                x,y,z=q;r=.27;slot='LanternRed' if (k//4+index)%2 else 'LanternGold';h=.27 if k%8==1 else .34;p.lathe(slot,[(r*math.cos(t),z-.40+h*math.sin(t)) for t in (math.pi*(-.40+.8*j/10) for j in range(11))],22,(x,y));p.lathe('Frame',[(r*.34,z-.40+h*.94),(r*.34,z-.36+h),(0,z-.36+h)],14,(x,y));p.lathe('Frame',[(0,z-.45-h),(r*.34,z-.45-h),(r*.34,z-.40-h*.94)],14,(x,y))
            else:p.lathe('LampWarm',[(.05*math.cos(t),q[2]-.09+.06*math.sin(t)) for t in (math.pi*(-.5+j/6) for j in range(7))],10,(q[0],q[1]))
    p.emit()
