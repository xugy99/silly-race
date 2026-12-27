"""Wings, floor, suspension and small parts of a formula car. All sides are built for Y > 0 and mirrored."""
import math
import kit
from open_wheel_geo import *

def swept_wing(name,path,chord,pitch,mat,into,camber=-.07,thick=.085,n=16,count=60):
    """Wing whose span follows a curved path (nose edge points). chord and pitch are functions of 0..1 along it."""
    p=curve(path,count);rows=[]
    for i,q in enumerate(p):
        t=i/(count-1);a=p[max(0,i-1)];b=p[min(count-1,i+1)];s=(b-a);s.x=0;s.normalize();up=V((1,0,0)).cross(s)*1.;up=up if up.dot(V((0,-.35,1)))>0 else -up;w=math.radians(pitch(t));c=chord(t)
        rows.append([q+V((-1,0,0))*(c*(x*math.cos(w)-y*math.sin(w)))+up*(c*(x*math.sin(w)+y*math.cos(w))) for x,y in airfoil(n,camber,thick)])
    return grid(name,rows,mat,into,around=True,caps=True,flip=False,angle=50)

def sheet(name,rows,mat,into,t=.004,levels=1):
    """Curved plate of even thickness."""
    o=grid(name,rows,mat,into,angle=0);thicken(o,t,0.);soften(o,t*.35,2,50);apply(o);o.data.shade_smooth();o.data.set_sharp_from_angle(angle=math.radians(40));return o

def front_wing(into,paint,carbon,metal,accent):
    """Four stacked elements under the nose, ending in outwashing end plates."""
    span=lambda y:y/.935
    def element(k,y0,back,rise,chord,pitch,mat):
        ys=[lerp(y0,.935,i/14) for i in range(15)];st=[]
        for y in ys:
            s=span(y);root=smoothstep(y0,y0+.22,y) if k else 1.;x=2.812-.30*s**1.8-back*(1-.18*s);z=.098+.040*math.exp(-(y/.20)**2)-.010*s+rise*(.55+.45*root)*(1-.12*s);st.append(((x,y,z),chord*(.62+.38*root)*(1-.10*s),pitch*(.45+.55*root)*(1-.25*s)))
        both(wing,f'FrontWing{k}',st,mat,into,camber=-.075,thick=.075 if k else .06,n=16)
    element(0,0.,.0,.0,.235,3,carbon);element(1,.085,.185,.022,.170,13,carbon);element(2,.10,.312,.062,.150,24,paint);element(3,.12,.418,.128,.125,34,accent)
    def end(side=1):
        rows=[]
        for i in range(25):
            t=i/24;x=lerp(2.62,2.13,t);top=lerp(.165,.345,smoothstep(0,.45,t))-.05*smoothstep(.75,1,t);rows.append([V((x-.02*h,.940+.050*smoothstep(.15,1,t)*(1-.55*h)-.018*h*h,lerp(.045,top,h))) for h in [j/10 for j in range(11)]])
        return sheet('EndPlate',rows,paint,into,.007)
    o,_=both(end);both(lambda:sheet('Foot',[[V((lerp(2.60,2.15,i/12),.925+.085*j/4,.040+.020*(j/4)**2)) for j in range(5)] for i in range(13)],carbon,into,.005));both(lambda:sheet('DivePlane',[[V((lerp(2.42,2.16,i/12),.955+.05*j/4+.02*i/12,lerp(.17,.235,i/12)+.012*(j/4)**2)) for j in range(5)] for i in range(13)],carbon,into,.004))
    for y in(.30,.56,.80):
        s=span(y);x=2.80-.30*s**1.8
        for b,z in((.205,.115),(.33,.160),(.435,.225)):both(box,'SlotBracket',(.050,.004,.026),(x-b,y,z+.012),metal,into,bevel=.0015,turn=(0,-22,0),segments=1)
    both(lambda:tube('Adjuster',[V((2.50,.115,.235)),V((2.36,.150,.300))],.006,metal,into,sides=12))

def rear_wing(into,paint,carbon,metal,accent,light):
    tip=[(-2.30,0,.822),(-2.30,.20,.822),(-2.30,.36,.830),(-2.30,.440,.838),(-2.30,.492,.842)]
    both(swept_wing,'RearMain',tip,lambda t:.285,lambda t:lerp(9,6,t),carbon,into,-.085,.085);flap=[(-2.520,0,.905),(-2.520,.20,.905),(-2.520,.36,.908),(-2.520,.492,.910)]
    both(swept_wing,'RearFlap',flap,lambda t:.215,lambda t:lerp(31,27,t),paint,into,-.07,.075)
    def end():
        # Rounded shoulder at the top, pinched waist lower down, like the wings of the ground-effect rules.
        lead=lambda h:table([(0,-2.330),(.16,-2.262),(.45,-2.235),(.75,-2.150),(1,-2.075)],h);trail=lambda h:table([(0,-2.745),(.22,-2.752),(.42,-2.690),(.62,-2.560),(.8,-2.450),(1,-2.350)],h);out=lambda h:table([(0,.470),(.05,.492),(.14,.503),(.45,.500),(.75,.470),(1,.440)],h);up=lambda h:table([(0,1.000),(.05,.992),(.14,.955),(1,.225)],h);rows=[]
        for i in range(33):
            t=i/32;rows.append([V((lerp(lead(h),trail(h),t),out(h)+.014*math.sin(math.pi*t)*(1-h),up(h)-(.115*(1-smoothstep(.0,.62,t))+.012*t)*(1-h)**2)) for h in [j/26 for j in range(27)]])
        return sheet('RearEnd',rows,paint,into,.007)
    both(end);both(lambda:sheet('RearLip',[[V((lerp(-2.36,-2.74,i/20),.506+.016*j/3,lerp(.70,.705,i/20)+.016*(j/3)**2)) for j in range(4)] for i in range(21)],carbon,into,.004))
    for k,(x,z,c,a) in enumerate(((-2.16,.335,.17,14),(-2.285,.402,.13,30))):both(swept_wing,f'Beam{k}',[(x,0,z+.02),(x,.2,z+.012),(x+.01,.38,z),(x+.02,.470,z-.010)],lambda t:c,lambda t:a,carbon,into,-.07,.08)
    # Swan-neck pylon, flap actuator and rain light.
    neck=curve([(-2.13,0,.44),(-2.16,0,.62),(-2.20,0,.80),(-2.27,0,.885),(-2.36,0,.868)],40);tube('Pylon',neck,1,carbon,into,section=[(a,b) for a,b in circle(20,.0065,.034,2.2)],up=(-1,0,0));tube('Actuator',[V((-2.33,0,.885)),V((-2.42,0,.925)),V((-2.53,0,.945))],.017,carbon,into,sides=20);tube('ActuatorRod',[V((-2.50,0,.94)),V((-2.64,0,.985))],.0055,metal,into,sides=12)
    box('CrashBox',(.42,.105,.100),(-2.36,0,.335),carbon,into,bevel=.022,taper=(1,.8),turn=(0,0,0));box('LightHouse',(.020,.080,.110),(-2.575,0,.335),carbon,into,bevel=.006)
    for i in range(3):
        for j in range(5):box('RainLight',(.006,.018,.013),(-2.586,-.022+.022*i,.295+.020*j),light,into,bevel=.002,segments=2)
    for s in(-1,1):
        for j in range(4):box('EndLight',(.006,.004,.030),(-2.735,s*.487,.72+.045*j),light,into,bevel=.0015,segments=1)

def exhaust(into,metal,dark,x=-2.18,z=.475):
    lathe('Exhaust',[(.052,-.20),(.054,-.02),(.0575,.0),(.0595,-.002),(.060,-.02),(.058,-.20)],metal,into,n=64,axis='X').data.transform(Matrix.Translation((x,0,z))@Matrix.Diagonal((-1,1,1,1))@Matrix.Rotation(math.radians(5),4,'Y'));

def floor(into,carbon,edge,metal,wood):
    line=[(1.02,.30),(.98,.52),(.86,.70),(.60,.775),(.10,.790),(-.50,.795),(-1.00,.780),(-1.30,.715),(-1.42,.600),(-1.52,.540)];o=curve([(x,y,0) for x,y in line],64);loop=[(p.x,p.y) for p in o]+[(p.x,-p.y) for p in o[::-1]];plate('Floor',loop,.012,carbon,into,Matrix.Translation((0,0,.062)),bevel=.004)
    both(lambda:tube('FloorLip',[V((p.x,p.y-.006,.074+.030*smoothstep(.4,-1.0,p.x))) for p in o[8:56]],1,carbon,into,section=[(-.020,-.012),(.012,-.003),(.016,.002),(.012,.005),(-.018,-.004)],angle=60))
    both(lambda:sheet('EdgeWing',[[V((lerp(.35,-.95,i/40),.800+.018*j/3,.108+.012*math.sin(i*.6)*.3+.018*(j/3)+.012*smoothstep(.3,1,i/40))) for j in range(4)] for i in range(41)],edge,into,.0035))
    for x in [.25-.19*i for i in range(7)]:both(box,'EdgeStay',(.030,.004,.050),(x,.800,.092),metal,into,bevel=.0012,segments=1)
    for k,(y0,y1,h) in enumerate(((.34,.42,.21),(.46,.56,.185),(.57,.69,.165),(.66,.775,.14))):both(lambda:sheet('Fence',[[V((lerp(1.10-.05*k,.52-.02*k,i/16),lerp(y0,y1,smoothstep(0,1,i/16))+.016*(j/5),lerp(.055,.055+h*(.75+.25*math.sin(math.pi*min(1,i/9))),j/5))) for j in range(6)] for i in range(17)],carbon,into,.005))
    def ramp():return sheet('Diffuser',[[V((lerp(-1.42,-2.16,i/20),lerp(0,.500,j/12),.058+.275*smoothstep(0,1.25,i/20)-.020*(j/12)**4)) for j in range(13)] for i in range(21)],carbon,into,.008)
    both(ramp)
    for y,z in((.505,.33),(.34,.30),(.18,.27)):both(lambda:sheet('Strake',[[V((lerp(-1.45,-2.18,i/16),y+.012*(i/16),lerp(.050,.058+(z-.04)*smoothstep(0,1.2,i/16)+.02,j/4))) for j in range(5)] for i in range(17)],carbon,into,.005))
    box('Plank',(2.75,.30,.012),(.02,0,.050),wood,into,bevel=.003)

def blade(name,a,b,mat,into,chord=.050,thick=.0125,lift=0.):
    """Suspension arm with a wing-shaped section."""
    a,b=V(a),V(b);rows=[]
    for i in range(9):
        t=i/8;p=a.lerp(b,t)+V((0,0,lift*math.sin(math.pi*t)));s=1+.25*(abs(t-.5)*2)**4;rows.append([p+V((-chord*s*(x-.45),0,0))+V((0,0,thick*s*y)) for x,y in [(x,y/.06*.5) for x,y in airfoil(9,0.,.12)]])
    return grid(name,rows,mat,into,around=True,caps=True,flip=b.y<a.y,angle=50)

def suspension(into,carbon,metal,dark,front=1.78,rear=-1.82,z=.36):
    F,R=front,rear
    for name,a,b,c in(('FU1',(F+.17,.150,z+.155),(F+.01,.625,z+.115),.052),('FU2',(F-.40,.190,z+.245),(F-.03,.625,z+.115),.052),('FL1',(F+.20,.135,z-.050),(F+.02,.625,z-.105),.048),('FL2',(F-.36,.195,z-.035),(F-.03,.625,z-.110),.048),('FPush',(F-.10,.165,z+.215),(F+.0,.605,z-.070),.040),('FSteer',(F+.23,.140,z+.030),(F+.13,.625,z+.030),.036),
        ('RU1',(R+.36,.150,z+.155),(R+.03,.575,z+.120),.052),('RU2',(R-.12,.085,z+.145),(R-.02,.575,z+.120),.048),('RL1',(R+.42,.175,z-.090),(R+.03,.575,z-.110),.052),('RL2',(R-.14,.095,z-.075),(R-.03,.575,z-.110),.048),('RPull',(R+.34,.170,z-.060),(R+.05,.575,z+.095),.036),('RToe',(R-.20,.090,z-.010),(R-.11,.575,z-.015),.034),('RShaft',(R,.090,z),(R,.575,z),.050)):both(blade,name,a,b,dark if name=='RShaft' else carbon,into,c,.030 if name=='RShaft' else .0135)
    for x,y0,y1,r in((F,.585,.80,.198),(R,.545,.80,.200)):
        both(lathe,'BrakeDrum',[(.0,y0),(.095,y0),(r*.86,y0+.020),(r,y0+.050),(r,y1-.01),(r-.012,y1),(.0,y1)],carbon,into,n=96,at=(x,0,z));both(lambda:sheet('DuctScoop',[[V((x+lerp(.235,.02,i/8),lerp(y0-.055,y0+.012,(i/8)**2)-.012*math.sin(math.pi*j/6),z+lerp(-.10,.13,j/6)*(1-.12*i/8))) for j in range(7)] for i in range(9)],carbon,into,.005));both(box,'Caliper',(.055,.050,.150),(x-.150,y0+.035,z),dark,into,bevel=.014)
        for k in range(3):both(tube,'BrakeLine',curve([(x-.12,y0-.02,z+.05+.02*k),(x-.17,y0-.12,z+.10+.012*k),(x-.24,.20,z+.16+.010*k)],20),.0032,metal if k==1 else dark,into,sides=8)
    def guard():
        rows=[]
        for i in range(37):
            a=math.radians(lerp(30,136,i/36));edge=min(1,math.sin(math.pi*(i/36*.96+.02))*2.2);rows.append([V((F+math.cos(a)*r,y,z+math.sin(a)*r)) for r,y in((lerp(.385,.250,edge),.600),(lerp(.392,.325,edge),.604),(.392,.610),(.402,.622),(.408,.640),(.411,lerp(.655,.690,edge)))])
        return sheet('WheelGuard',rows,carbon,into,.005)
    both(guard)

def furniture(into,paint,carbon,metal,glass,accent,hoop=(-.13,.985)):
    """Mirrors, camera pods, aerials and sensors."""
    def mirror():
        rows=[]
        for x,k in((.690,.25),(.684,.62),(.665,.88),(.630,1.),(.585,1.),(.578,.985),(.579,.94),(.592,.93)):rows.append([V((x,.575+a*k,.755+b*k)) for a,b in circle(40,.098,.030,3.4)])
        o=grid('Mirror',rows,paint,into,around=True,flip=True,angle=55);return o
    both(mirror);both(lambda:plate('MirrorGlass',[(a,b) for a,b in circle(40,.090,.0272,3.4)],.002,glass,into,basis((.592,.575,.755),(0,-1,0),(0,0,1)),bevel=.0005));both(blade,'MirrorStem',(.63,.315,.655),(.64,.485,.745),carbon,into,.060,.011,.012);both(blade,'MirrorFoot',(.635,.560,.665),(.635,.575,.728),carbon,into,.045,.009)
    x,z=hoop;box('CameraNeck',(.070,.030,.060),(x-.02,0,z+.018),carbon,into,bevel=.010)
    rows=[]
    for i in range(29):t=-1+2*i/28;k=max(.02,(1-abs(t)**6))**.5;rows.append([V((x-.02+a*k,t*.155,z+.062+b*k)) for a,b in [(-.105*(u-.42),.105*w) for u,w in airfoil(12,.0,.26)]])
    grid('Camera',rows,accent,into,around=True,caps=True,flip=True,angle=50)
    for s in(-1,1):lathe('Lens',[(0,.004),(.0075,.004),(.0095,.002),(.0095,-.01)][::-1],glass,into,n=24,axis='X',at=(x+.022,s*.118,z+.062))
    for px,py,pz,h in((1.52,.0,.60,.085),(1.44,.0,.62,.055)):tube('Aerial',[V((px,py,pz)),V((px-.006,py,pz+h))],lambda t:.0035-.0015*t,carbon,into,sides=10)
    for y in(-.035,0,.035):tube('Pitot',curve([(2.02,y,.49),(2.03,y,.545),(2.075,y,.55)],14),.0022,metal,into,sides=8)
