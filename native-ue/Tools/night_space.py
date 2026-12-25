"""Spaceport kit: rockets on their pads, service towers, assembly hall, hangars, tanks, dishes and light masts."""
import math,random
from night_kit import flood
from night_mesh import Parts,Wall
from night_signs import screen_cell

def ogive(r,z,h,n=10):return [(r*math.sqrt(max(0.,1-(k/n)**2.1)),z+h*k/n) for k in range(n+1)]
def bell(p,x,y,z,r,h):p.lathe('Engine',[(r,z-h),(r*.93,z-h*.75),(r*.72,z-h*.4),(r*.38,z-h*.12),(r*.3,z)],20,(x,y));p.lathe('LampWarm',[(r*.25,z-h*.3),(0,z-h*.3)][::-1],12,(x,y))
def bands(p,x,y,r,heights,slot='RocketBlack',thick=.28):
    for h in heights:p.lathe(slot,[(r+.015,h),(r+.03,h+.02),(r+.03,h+thick-.02),(r+.015,h+thick)],32,(x,y))
def raceway(p,x,y,r,a,z0,z1):
    c,s=math.cos(a),math.sin(a);p.tube('RocketWhite',(x+(r+.06)*c,y+(r+.06)*s,z0),(x+(r+.06)*c,y+(r+.06)*s,z1),.16,.16,8)
def stage(p,x,y,r,z0,z1,slot='RocketWhite',sides=36):p.lathe(slot,[(r,z0),(r,z1)],sides,(x,y))
def fins(p,x,y,r,z,size,n=4,slot='RocketBlack',turn=.785):
    for k in range(n):
        a=turn+k*math.tau/n;c,s=math.cos(a),math.sin(a);q=lambda o,h,t:(x+c*(r+o)-s*t,y+s*(r+o)+c*t,z+h)
        for t in (-.07,.07):f=(q(0,0,t),q(size,-size*.3,t),q(size,size*.5,t),q(0,size*1.5,t));p.face(slot,f if t<0 else f[::-1])
        for a_,b_ in ((q(size,-size*.3,0),q(size,size*.5,0)),(q(0,size*1.5,0),q(size,size*.5,0))):p.tube(slot,a_,b_,.075,.075,6)

def rocket(p,kind,z):
    """Rocket standing on level z. Returns its height."""
    if kind==0:     # heavy lifter: three white cores
        for y in (-3.9,0,3.9):
            top=z+(41 if y else 47);stage(p,0,y,1.83,z+2.2,top);bands(p,0,y,1.83,(z+2.3,z+15,z+26,z+39.5),thick=.35);raceway(p,0,y,1.83,.6,z+4,top-2);raceway(p,0,y,1.83,2.8,z+4,top-2);fins(p,0,y,1.83,top-5.,1.3,4,'Engine')
            for k in range(9):a=math.tau*k/8;bell(p,(1.25*math.cos(a) if k<8 else 0),y+(1.25*math.sin(a) if k<8 else 0),z+2.2,.5,1.3)
            if y:p.lathe('RocketWhite',[(r,h) for r,h in ogive(1.83,top,4.6)],36,(0,y));p.tube('Engine',(0,y*.45,z+9),(0,y*.55,z+9),.2,.2,8);p.tube('Engine',(0,y*.45,top-2),(0,y*.55,top-2),.2,.2,8)
        p.lathe('RocketBlack',[(1.83,z+47),(1.83,z+50.5)],36);stage(p,0,0,1.83,z+50.5,z+58);p.lathe('RocketWhite',[(1.83,z+58),(2.6,z+59.8),(2.6,z+66)]+ogive(2.6,z+66,6.2),36);return z+72
    if kind==1:     # orange core with two solid boosters
        stage(p,0,0,3.2,z+4,z+44,'RocketOrange');bands(p,0,0,3.2,(z+4.2,z+12,z+28,z+43.4),'RocketWhite',.5);raceway(p,0,0,3.2,.2,z+6,z+42);raceway(p,0,0,3.2,3.3,z+6,z+42)
        for k in range(4):a=math.pi/4+k*math.pi/2;bell(p,1.7*math.cos(a),1.7*math.sin(a),z+4,1.05,2.6)
        for y in (-5.2,5.2):
            stage(p,0,y,1.75,z+2.5,z+44);bands(p,0,y,1.75,[z+3+k*8.2 for k in range(6)],thick=.4);p.lathe('RocketWhite',ogive(1.75,z+44,5.2,8),32,(0,y));p.lathe('Engine',[(2.0,z+.6),(1.8,z+2.5)],28,(0,y));raceway(p,0,y,1.75,0,z+4,z+42)
            for h in (z+8,z+40):p.tube('Engine',(0,y*.6,h),(0,y*.68,h),.22,.22,8)
        p.lathe('RocketWhite',[(3.2,z+44),(3.0,z+46),(2.55,z+50),(2.55,z+58),(2.4,z+59),(2.5,z+61),(2.5,z+63.5),(1.5,z+67),(.6,z+68),(.45,z+71),(.45,z+75),(0,z+76.5)],36);bands(p,0,0,2.55,(z+50.5,z+57.4));return z+76
    # Slim two-stage launcher with a checkered base.
    for k in range(12):
        a0,a1=math.tau*k/12,math.tau*(k+1)/12
        for n in range(2):
            m=p('RocketBlack' if (k+n)%2 else 'RocketWhite');i=len(m.p)
            for h in (z+2+n*4.5,z+6.5+n*4.5):
                for t in range(4):a=a0+(a1-a0)*t/3;m.v((2.2*math.cos(a),2.2*math.sin(a),h),(a,h),*(((0.,0.),)*p.extra))
            for t in range(3):m.quad(i+t,i+t+1,i+t+5,i+t+4)
    stage(p,0,0,2.2,z+11,z+38);bands(p,0,0,2.2,(z+11,z+24,z+37));raceway(p,0,0,2.2,1.2,z+11,z+37);fins(p,0,0,2.2,z+2.6,2.6,4,'RocketBlack')
    for k in range(5):a=math.tau*k/4;bell(p,1.25*math.cos(a)*(k<4),1.25*math.sin(a)*(k<4),z+2,.75,1.8)
    p.lathe('RocketWhite',[(2.2,z+38),(1.6,z+40.5),(1.6,z+53),(1.95,z+55),(1.95,z+59)]+ogive(1.95,z+59,6.),32);bands(p,0,0,1.6,(z+41,z+52));p.lathe('RocketBlack',[(1.63,z+44),(1.63,z+46.5)],32);return z+65

def service_tower(p,x,y,z,high,arms,rng,slot='TowerSteel',half=4.2):
    """Open steel tower with floors, stairs, pipes, cabins, swing arms, a crane and many work lamps."""
    n=round(high/5.5);step=high/n
    for a in (-1,1):
        for b in (-1,1):p.box(slot,(x+a*half-.3,y+b*half-.3,z),(x+a*half+.3,y+b*half+.3,z+high),'zZ')
    for k in range(n+1):
        h=z+k*step;p.box('Slab',(x-half,y-half,h-.1),(x+half,y+half,h+.06))
        for a in (-1,1):p.box(slot,(x-half,y+a*half-.16,h-.45),(x+half,y+a*half+.16,h-.1),'xX');p.box(slot,(x+a*half-.16,y-half,h-.45),(x+a*half+.16,y+half,h-.1),'yY')
        for a in (-1,1):
            for e in (.55,1.1):p.box('Hazardrail',(x-half-.6,y+a*(half+.6)-.03,h+e),(x+half+.6,y+a*(half+.6)+.03,h+e+.05),'xX');p.box('Hazardrail',(x+a*(half+.6)-.03,y-half-.6,h+e),(x+a*(half+.6)+.03,y+half+.6,h+e+.05),'yY')
            p.box('Grating',(x-half-.7,*sorted((y+a*half,y+a*(half+.7)))[:1],h-.05),(x+half+.7,sorted((y+a*half,y+a*(half+.7)))[1],h+.03));p.box('Grating',(*sorted((x+a*half,x+a*(half+.7)))[:1],y-half,h-.05),(sorted((x+a*half,x+a*(half+.7)))[1],y+half,h+.03))
        if k==n:break
        for a in (-1,1):
            u,v=(1,-1) if k%2 else (-1,1);p.tube(slot,(x+u*half,y+a*half,h),(x+v*half,y+a*half,h+step),.17,.17,8);p.tube(slot,(x+a*half,y+u*half,h),(x+a*half,y+v*half,h+step),.17,.17,8)
        for s in range(14):t=s/14;p.box('Grating',(x-half+1+(2*half-2.6)*t,y-half+.4,h+step*t),(x-half+1.7+(2*half-2.6)*t,y-half+1.5,h+step*t+.05))
        for a in (-1,1):
            for b in (-.55,.55):
                l='LampSodium' if rng.random()<.72 else 'LampCool';p.box('Frame',(x+a*(half+.62)-.1,y+b*half-.14,h+2.35),(x+a*(half+.62)+.1,y+b*half+.14,h+2.5));p.box(l,(x+a*(half+.62)-.09,y+b*half-.13,h+2.22),(x+a*(half+.62)+.09,y+b*half+.13,h+2.35))
                if rng.random()<.8:p.box('LampSodium',(x+b*half-.13,y+a*(half+.62)-.09,h+2.22),(x+b*half+.13,y+a*(half+.62)+.09,h+2.35))
        if rng.random()<.45:w=rng.uniform(1.4,2.6);p.box(rng.choice(('PanelWhite','Duct','StoneGrey')),(x-half+.5,y+half-w-.3,h+.06),(x+half-1.6,y+half-.3,h+step*.62))
    p.box('PanelDark',(x-1.5,y-1.2,z),(x+1.,y+1.3,z+high+2.5))                     # lift shaft
    for k in range(5):p.tube('Duct' if k%2 else 'PanelWhite',(x-half-.35-.3*(k%2),y-half+.8+k*.55,z),(x-half-.35-.3*(k%2),y-half+.8+k*.55,z+high*(.6+.08*k)),.14+.05*(k%2),None,10)
    for h,reach,wide in arms:
        a=(x+half,y-wide/2,h);p.lattice(slot,(x+half,y,h+1.1),(x+reach,y,h+1.1),wide/2,1.6,.09,.05);p.box('Grating',(x+half,y-wide/2+.1,h+.15),(x+reach,y+wide/2-.1,h+.22));p.box('PanelWhite',(x+reach-1.9,y-wide*.62,h-.2),(x+reach-.1,y+wide*.62,h+2.6));p.box('LampSodium',(x+half+1,y-.1,h+2.35),(x+reach-2,y+.1,h+2.43));p.tube('Duct',(x+half,y+wide*.3,h+.5),(x+reach,y+wide*.3,h+.5),.18,None,10)
    top=z+high;p.lattice(slot,(x,y,top+2.5),(x,y,top+8),1.,1.8,.1,.05);p.lattice(slot,(x-5,y,top+8.6),(x+11,y,top+8.6),.6,1.4,.08,.04);p.box('Duct',(x-5.4,y-.9,top+7.6),(x-3.4,y+.9,top+9.4));p.tube('PanelWhite',(x,y,top+9),(x,y,top+27),.55,.35,14);p.tube('Rail',(x,y,top+27),(x,y,top+30),.05,None,6)
    for h in (top+9.6,top+27.):p.box('Beacon',(x-.35,y-.35,h),(x+.35,y+.35,h+.5))
    return top+30

def pad(g,name,kind,seed):
    """Whole launch pad: ramped concrete mound, platform, rocket, tower, lightning masts, tanks and floodlights. +X faces the track."""
    p=Parts(g,name,2);rng=random.Random(seed);base=3.2;mount=9.
    q=[(24,17),(24,-17),(-24,-17),(-24,17)];low=[(x*1.32,y*1.45) for x,y in q]
    for i in range(4):j=(i+1)%4;p.face('PadConcrete',((*low[j],-.15),(*low[i],-.15),(*q[i],base),(*q[j],base)))
    p.face('PadConcrete',[(*v,base) for v in q[::-1]]);p.box('Frame',(5,-3.6,base),(24.2,3.6,base+.03),'xXyYz')
    p.box('TowerGrey',(-8,-9.5,base+2.2),(8,9.5,mount));p.box('Frame',(-2.6,-2.6,mount),(2.6,2.6,mount+.04),'xXyYz')
    for x in (-7,7):
        for y in (-8.4,0,8.4):p.box('TowerGrey',(x-.7,y-.7,base),(x+.7,y+.7,base+2.4))
    for a in (-1,1):
        for e in (.55,1.1):p.box('Hazardrail',(-8,a*9.4-.03,mount+e),(8,a*9.4+.03,mount+e+.05));p.box('Hazardrail',(a*7.9-.03,-9.4,mount+e),(a*7.9+.03,9.4,mount+e+.05))
        for k in range(6):p.box('LampSodium',(-7.+k*2.7,a*9.55-.05,mount-1.2),(-6.7+k*2.7,a*9.55+.05,mount-1.05))
        for k in range(5):p.box('Duct',(-6+k*2.8,a*9.5-.12,base+3.),(-4.2+k*2.8,a*9.5+.12,mount-2.))
    high=rocket(p,kind,mount);tx,gap=-13.5,3.5 if kind==1 else 2.4;levels=((16,33,50),(14,31,47,60),(15,34,48))[kind]
    service_tower(p,tx,0,base,high-base-6,[(mount+h,-tx-gap,2.4) for h in levels],rng)
    for x,y in ((-26,-27),(-26,27),(20,-27)):
        p.lattice('TowerSteel',(x,y,-.1),(x,y,58),1.6,3.2,.14,.07);p.tube('PanelWhite',(x,y,58),(x,y,78),.3,.12,10);p.box('Beacon',(x-.3,y-.3,58),(x+.3,y+.3,58.5));p.box('Beacon',(x-.2,y-.2,78),(x+.2,y+.2,78.4))
    for a,b in (((-26,-27,77),(-26,27,77)),((-26,-27,77),(20,-27,77))):p.tube('StayWire',a,b,.04,None,4)
    sphere(p,-37,-16,5.2);sphere(p,-37,14,4.2);p.tube('Duct',(-37,-10,1.6),(-24,-6,3.6),.22,None,10)
    for x,y,a in ((22,-15.4,0),(22,15.4,0),(-6,16.4,0)):
        p.lattice('Rail',(x,y,base),(x,y,base+5.5),.35,.9,.04,.02)
        for k in (-.75,0,.75):head(p,(x,y+k,base+5.9),math.atan2(-y,-x),-34)
    return p,high

def head(p,at,yaw,tilt,slot='LampHead',size=(.66,.6)):
    """Floodlight turned to any heading; positive tilt looks down."""
    c,s=math.cos(yaw),math.sin(yaw);old=p.move;p.move=lambda q:(at[0]+q[0]*c-q[1]*s,at[1]+q[0]*s+q[1]*c,at[2]+q[2]);flood(p,(0,0,0),tilt,slot,size);p.move=old

def sphere(p,x,y,r,slot='RocketWhite'):
    z=r+2.4;p.lathe(slot,[(r*math.cos(a),z+r*math.sin(a)) for a in (math.pi*(k/18-.5) for k in range(19))],32,(x,y));p.box('PadConcrete',(x-r,y-r,-.1),(x+r,y+r,.25))
    for k in range(8):a=math.tau*k/8;p.tube('TowerGrey',(x+r*.92*math.cos(a),y+r*.92*math.sin(a),0),(x+r*.92*math.cos(a),y+r*.92*math.sin(a),z-.2),.16,None,8)
    p.lathe('Rail',[(r+.45,z),(r+.45,z+.05)],32,(x,y));p.box('LampSodium',(x+r+.1,y-.15,z+1.5),(x+r+.3,y+.15,z+1.65))

def hall(g):
    """Vertical assembly hall with ribbed cladding, tall doors standing open on lit bays, and a low office wing."""
    p=Parts(g,'Kit_Hall',2);w,d,h=118.,94.,128.
    for n,wide,deep in (((1,0),w,d),((-1,0),w,d),((0,1),d,w),((0,-1),d,w)):
        q=Wall(p,n,deep/2);a,b=-wide/2,wide/2
        if n[0]==1:
            doors=((-41,-23),(23,41));edge=a
            for u0,u1 in doors:
                q.rect('HallSkin',edge,u0,0,h);q.rect('HallSkin',u0,u1,104,h);q.reveal('HallDark',u0,u1,0,104,9.);q.rect('HallBay',u0,u1,0,104,-9.)
                for k in range(8):
                    for u in (u0+.4,u1-1.2):q.block('LampSodium',u,u+.8,8+k*12,8.25+k*12,-6.,-5.8)
                    q.block('TowerSteel',u0,u1,6+k*12,6.6+k*12,-8.9,-6.6);q.block('LampCool',u0+2,u1-2,5.7+k*12,5.95+k*12,-7.2,-6.8,False)
                for k in range(7):q.block('HallDoor',u0-1.,u1+1.,104-k*2.1-2.,104-k*2.1,.1,.5+.14*k)
                edge=u1
            q.rect('HallSkin',edge,b,0,h);q.block('HallMark',-16,16,30,96,.0,.35)
            q.sign('Screen',-14.5,14.5,99,113.5,.5,screen_cell(1),(.7,0.))
        else:q.rect('HallSkin',a,b,0,h)
        for k in range(int(wide/6)+1):
            u=a+k*6
            if n[0]!=1 or not any(u0-1<u<u1+1 for u0,u1 in ((-41,-23),(23,41),(-16,16))):q.block('HallRib',u-.35,u+.35,0,h,0,.6,caps=False)
        for z in (32,64,96,h-1.2):q.block('HallRib',a,b,z,z+1.2,0,.25,False) if n[0]!=1 else None
        for u in (a+2,b-2.6):
            for z in (h-3,h*.5):q.block('Beacon',u,u+.6,z,z+.6,.6,1.1)
    p.box('RoofDeck',(-d/2,-w/2,h-.2),(d/2,w/2,h),'xXyYz')
    for k in range(6):p.box('Duct',(-30+k*10,-8,h),(-24+k*10,8,h+4.5))
    p.box('PanelWhite',(6,60,0),(46,112,4.2));q=Wall(p,(1,0),46.)
    for f in range(3):p.box('PanelWhite',(6,60,4.2+f*4+2.9),(46.5,112.5,8.2+f*4));q.glass(60.3,111.7,4.2+f*4,4.2+f*4+2.9,-.4,(6.,4.),(60.,4.2+f*4),0.,.3+f*.2);p.box('Spandrel',(6.4,60.4,4.2+f*4),(45.5,111.7,7.1+f*4))
    return p,(224,94,h)

def hangar(g):
    """Arched rocket hangar, doors open, a stage on its cradle inside."""
    p=Parts(g,'Kit_Hangar',2);w,d,h=36.,46.,9.;n=18;arc=[(-w/2*math.cos(math.pi*k/n),h+7.5*math.sin(math.pi*k/n)) for k in range(n+1)]
    for (y0,z0),(y1,z1) in zip(arc,arc[1:]):
        p.face('HangarSkin',((d/2,y0,z0),(d/2,y1,z1),(-d/2,y1,z1),(-d/2,y0,z0))[::-1]);p.face('HangarInside',((d/2,y0,z0-.3),(d/2,y1,z1-.3),(-d/2,y1,z1-.3),(-d/2,y0,z0-.3)))
        for x in (d/2,):p.face('HangarSkin',((x+.05,y0,z0-.9),(x+.05,y1,z1-.9),(x+.05,y1,z1+.25),(x+.05,y0,z0+.25)))
    for s in (-1,1):p.box('HangarSkin',(-d/2,*sorted((s*w/2,s*(w/2-.4)))[:1],0),(d/2,sorted((s*w/2,s*(w/2-.4)))[1],h));p.box('HallDoor',(d/2+.2,*sorted((s*w/2+s*1.,s*(w/2-6)))[:1],0),(d/2+.7,sorted((s*w/2+s*1.,s*(w/2-6)))[1],h+4))
    p.box('HangarInside',(-d/2,-w/2,0),(-d/2+.3,w/2,h+7.6),'x');p.box('HangarFloor',(-d/2,-w/2,-.05),(d/2+6,w/2,.06),'z')
    for k in range(7):
        x=-d/2+4+k*6.4;p.lattice('Rail',(x,-w/2+.6,h),(x,w/2-.6,h),.4,1.6,.06,.03)
        for y in (-10,-3.4,3.4,10):p.box('LampCool',(x+1.4,y-.9,h+.6),(x+1.8,y+.9,h+.72))
    x0=-18.;p.move=lambda q:(q[2]+x0,q[1],4.2+q[0]);r=1.83;p.lathe('RocketWhite',[(0,0),(r,0),(r,30)]+ogive(r,30,5),32);bands(p,0,0,r,(2,14,27));bell(p,.0,.0,0,.9,1.8);p.move=None
    for x in (-12,2):p.box('Hazard',(x-1,-2.4,0),(x+1,2.4,.7));p.box('TowerGrey',(x-.5,-2,.7),(x+.5,2,2.5))
    for y in (-w/2-.6,w/2+.1):p.box('LampSodium',(d/2+.1,y,h-1),(d/2+.5,y+.5,h-.8))
    return p,(w+2,d,17)

def dish(g):
    p=Parts(g,'Kit_Dish',2);p.lathe('TowerGrey',[(3.2,0),(2.4,4.5),(2.4,7)],20);p.box('TowerGrey',(-1.6,-3.2,7),(1.6,3.2,9));t=.9;c,s=math.cos(t),math.sin(t);p.move=lambda q:(q[0]*c+q[2]*s,q[1],11.5-q[0]*s+q[2]*c);f=[(9.*k/9,2.7*(k/9)**2) for k in range(10)]
    p.lathe('RocketWhite',f,40);p.lathe('TowerGrey',[(r,z-.18) for r,z in f][::-1],40)
    for k in range(4):a=k*math.pi/2+.4;p.tube('Rail',(6*math.cos(a),6*math.sin(a),1.2),(0,0,7.4),.07,None,6)
    p.lathe('RocketWhite',[(.5,7.),(.7,7.6),(0,8.)],14);p.move=None;p.box('Beacon',(-.2,-.2,20.6),(.2,.2,21));return p

def mast(g,high=17.):
    """Six-head circuit floodlight; heads look along +X."""
    p=Parts(g,'Kit_Mast');p.soft_box('Slab',(-.6,-.6,-.1),(.6,.6,.5),.05);p.lathe('PoleSteel',[(.24,.5),(.13,high),(0,high+.05)],16);p.box('Frame',(-.1,-1.9,high-.1),(.1,1.9,high+.1))
    for k in range(5):flood(p,(.25,-1.5+k*.75,high-.45),42,'LampHead',(.64,.56))
    p.box('Beacon',(-.1,-.1,high+.1),(.1,.1,high+.3));return p

def screen(g,n,cell):
    """Trackside video board, 10 by 5 m, on a braced stand. It faces +X."""
    p=Parts(g,f'Kit_Screen{n}');p.soft_box('Slab',(-1.5,-3.6,-.1),(1.1,3.6,.5),.05);q=Wall(p,(1,0),0.);q.block('Frame',-5.2,5.2,2.3,7.7,-.4,.1);q.sign('Screen',-5.,5.,2.5,7.5,.13,cell,(.9,0.))
    for y in (-2.8,2.8):p.box('PoleSteel',(-.3,y-.12,.5),(-.06,y+.12,2.4));p.tube('PoleSteel',(-1.3,y,.5),(-.3,y,4.6),.07,.07,8)
    return p

def beam(g,name='Kit_Beam',length=420.,r0=1.1,r1=15.):
    """Shaft of light along +X; brightness fades along v."""
    p=Parts(g,name);m=p('Beam');n=24
    for j in range(13):
        t=j/12
        for i in range(n+1):a=math.tau*i/n;r=r0+(r1-r0)*t;m.v((length*t,r*math.cos(a),r*math.sin(a)),(i/n,t))
    for j in range(12):
        for i in range(n):a=j*(n+1)+i;m.quad(a,a+1,a+n+2,a+n+1)
    return p

def bush(g,name,seed,r=.8,slot='Leaf'):
    from night_kit import leaf_cloud
    p=Parts(g,name);rng=random.Random(seed)
    for k in range(5):a=math.tau*k/5;leaf_cloud(p,rng,(r*.6*math.cos(a),r*.6*math.sin(a),r*.55),r*rng.uniform(.6,.9),420,.17,slot)
    return p
def reeds(g,name,seed,slot='Reed'):
    p=Parts(g,name);rng=random.Random(seed);m=p(slot)
    for _ in range(420):
        x,y=rng.gauss(0,.55),rng.gauss(0,.55);a=rng.uniform(0,math.tau);h=rng.uniform(.45,1.15);l=rng.uniform(.05,.35);w=.012;c,s=math.cos(a),math.sin(a);v=rng.random();i=len(m.p)
        for t,k in ((0,1.),(.55,.8),(1.,.1)):
            for e in (-1,1):m.v((x+c*l*t*t-s*w*k*e,y+s*l*t*t+c*w*k*e,h*t*(1-.12*t)),(v,.4+.6*t))
        m.quad(i,i+1,i+3,i+2);m.quad(i+2,i+3,i+5,i+4)
    return p

def rack(g,name='Kit_Rack',long=18.):
    """One bay of a pipe bridge along the road: portal frames, two decks of pipes, a walkway and work lamps. Runs along Y."""
    p=Parts(g,name);h=long/2
    for y in (-h+.2,0.):
        for x in (-1.9,1.9):p.box('TowerGrey',(x-.16,y-.16,-.1),(x+.16,y+.16,7.4));p.box('PadConcrete',(x-.4,y-.4,-.1),(x+.4,y+.4,.35))
        for z in (4.4,6.,7.3):p.box('TowerGrey',(-2.1,y-.13,z-.3),(2.1,y+.13,z))
        p.tube('TowerGrey',(-1.8,y,1.),(1.8,y,4.1),.07,None,8)
    for x in (-1.9,1.9):
        for z in (4.4,7.3):p.box('TowerGrey',(x-.1,-h,z-.28),(x+.1,h,z-.04),'yY')
        for a,b in ((-h+.2,0.),(0.,h+.2)):p.tube('TowerGrey',(x,a,4.4),(x,b,7.2),.06,None,6)
    for x,z,r,m in ((-1.35,4.4,.3,'PanelWhite'),(-.55,4.4,.2,'Duct'),(.0,4.4,.14,'Duct'),(.55,4.4,.2,'RocketOrange'),(1.3,4.4,.32,'PanelWhite'),(-1.2,6.,.24,'Duct'),(-.45,6.,.24,'PanelWhite'),(.3,6.,.12,'Hazardrail'),(.7,6.,.12,'Duct'),(1.25,6.,.2,'Duct')):
        p.tube(m,(x,-h,z+r),(x,h,z+r),r,None,14)
        for y in (-h*.62,h*.4):p.tube('Rail',(x,y,z+r),(x,y+.14,z+r),r+.05,None,14)
    p.box('Grating',(-2.,-h,7.3),(2.,h,7.36),'yY')
    for x in (-1.98,1.98):
        for z in (7.9,8.4):p.box('Hazardrail',(x-.025,-h,z),(x+.025,h,z+.05),'yY')
        for k in range(8):p.box('Hazardrail',(x-.025,-h+.1+k*long/8,7.36),(x+.025,-h+.15+k*long/8,8.4),'zZ')
    for y in (-h*.5,h*.5):p.box('Frame',(2.0,y-.5,3.95),(2.35,y+.5,4.1));p.box('LampSodium',(2.05,y-.42,3.88),(2.3,y+.42,3.95))
    return p

def tanks(g,name='Kit_Tanks'):
    """Tank farm: three tall cryogenic tanks and a lying one, with ladders, ring decks and lamps. +X faces the track."""
    p=Parts(g,name);p.box('PadConcrete',(-9,-15,-.1),(9,15,.2))
    for y,r,h in ((-10.,3.3,17.),(-1.8,3.3,17.),(6.,2.7,13.)):
        p.lathe('PanelWhite',[(r,1.6),(r,h)]+[(r*math.cos(a),h+r*.45*math.sin(a)) for a in (math.pi/2*k/8 for k in range(1,9))],36,(-2.5,y));p.lathe('TowerGrey',[(r-.4,.2),(r-.4,1.6),(r+.05,1.6),(r+.05,1.9)],36,(-2.5,y))
        for z in (h*.45,h):
            p.lathe('Grating',[(r,z-.06),(r+.9,z-.06),(r+.9,z),(r,z)],36,(-2.5,y))
            for e in (.55,1.1):p.lathe('Hazardrail',[(r+.86,z+e),(r+.9,z+e),(r+.9,z+e+.05),(r+.86,z+e+.05)],36,(-2.5,y))
        for e in (-.25,.25):p.tube('Rail',(-2.5+r+.25,y+e,.2),(-2.5+r+.25,y+e,h+1.1),.03,None,6)
        for k in range(int(h/.35)):p.tube('Rail',(-2.5+r+.25,y-.25,.5+k*.35),(-2.5+r+.25,y+.25,.5+k*.35),.018,None,5)
        for z in (h*.45-.3,h-.3):
            for a in (-.8,.0,.8):c,s=math.cos(a),math.sin(a);q=(-2.5+(r+.9)*c,y+(r+.9)*s);p.box('LampSodium',(q[0]-.14,q[1]-.14,z),(q[0]+.14,q[1]+.14,z+.14))
        p.path('Duct',[(-2.5+r*.4,y,1.),(3.6,y,1.),(3.6,11.,1.)],.16,10);p.tube('Duct',(-2.5,y-r-.2,.6),(-2.5,y-r-.2,h),.1,None,8);p.box('Beacon',(-2.6,y-.1,h+r*.45),(-2.4,y+.1,h+r*.45+.25))
    old=p.move;p.move=lambda q:(q[0]+5.4,q[2]-13.5,2.4-q[1]);p.lathe('PanelWhite',[(0,-.9)]+[(1.5*math.sin(a),-.9*math.cos(a)) for a in (math.pi/2*k/6 for k in range(1,6))]+[(1.5,0),(1.5,12)]+[(1.5*math.cos(a),12+.9*math.sin(a)) for a in (math.pi/2*k/6 for k in range(1,7))],28);p.move=old
    for y in (-11.5,-4.):p.box('TowerGrey',(4.2,y-.25,.2),(6.6,y+.25,1.5))
    p.box('PanelWhite',(2.,10.6,.2),(7.,14.4,3.2));p.box('LampCool',(7.,11.6,2.6),(7.05,13.4,2.8));p.box('PanelDark',(7.,12.,.2),(7.04,13.,2.3));return p
