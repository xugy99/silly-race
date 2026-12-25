"""Flat-bottomed road steering wheel, column paddles and the driver's instruments of the Ferrari GT."""
import math
import bpy
from mathutils import Matrix
import kit
from open_wheel_geo import *
from open_wheel_steering import at,button,hand,palette,rounded,rotary,turned

def rim_path(n=150,r=.180):
    p=[]
    for i in range(24):
        a=2*math.pi*i/24;u,v=math.sin(a)*r,math.cos(a)*r;p.append((u,max(v,-.150+.012*(abs(u)/.18)**2),0))
    return curve(p,n,closed=True)

def wheel(into,m,tag=''):
    k=lambda n,*a,**e:kit.material(tag+n,*a,**e);leather=k('RimLeather','leather',(.013,.013,.014),.46);carbon=k('RimCarbon','carbon',(.02,.02,.021),.28,weave_mm=1.6);thread=k('RimThread','fabric',(.42,.15,.045),.7);alu=k('RimAlloy','metal',(.50,.50,.52),.26,1.);pal=palette(tag,(.42,.006,.006),(.42,.006,.006),None);F=at(0,0)
    path=[F@p for p in rim_path()];n=len(path);grip=lambda t:1+.10*(math.exp(-((t-.235)/.05)**2)+math.exp(-((t-.765)/.05)**2))
    tube('Rim',path,grip,leather,into,section=circle(26,.0150,.0180,2.2),closed=True,up=(1,0,0));f=frames(path,up=(1,0,0),closed=True)
    # Carbon sector on top with the shift lights, and cross stitching on the inner side.
    top=[path[(i-17)%n] for i in range(35)];tube('Sector',top,1.03,carbon,into,section=circle(26,.0150,.0180,2.2),up=(1,0,0))
    for i in range(7):p=top[8+3*i];q=turned('Led',[(0,.0012),(.0022,.0008),(.0030,0)],pal['shift'+'1112233'[i]],into,0,0,n=14);u=-p.y-0;q.data.transform(Matrix.Translation(V((p.x,p.y,p.z))-F@V((0,0,0))+V((-.0183,0,0))));base=turned('LedBase',[(.0030,.0002),(.0041,.0002)],pal['led_off'],into,0,0,n=18);base.data.transform(Matrix.Translation(V((p.x,p.y,p.z))-F@V((0,0,0))+V((-.0183,0,0))))
    for i in range(0,n,1):
        t=i/n
        if min(t,1-t)<.12:continue
        c=V((0,sum(p.y for p in path)/n,0));p=path[i];d=(c-p);d.x=0;d=d.normalized();a=p+d*.0142*grip(t)+V((-.0060,0,0));b=path[(i+1)%n]+d*.0142*grip(t)+V((.0045,0,0));tube('Stitch',[a,b],.00075,thread,into,sides=5)
    # Spokes: two on each side with a gap, one double blade at the bottom.
    for s in(-1,1):
        plate('Spoke',[(s*q,v) for q,v in((.050,.034),(.100,.030),(.150,.036),(.168,.040),(.170,.010),(.168,-.030),(.140,-.034),(.100,-.044),(.050,-.052))],.016,pal['black'],into,at(0,0,.004),bevel=.005,segments=4);plate('SpokeTrim',[(s*q,v) for q,v in((.086,.0265),(.150,.0315),(.163,.034),(.164,.012),(.120,.004),(.086,.004))],.004,carbon,into,at(0,0,.0125),bevel=.0012)
        plate('LowSpoke',[(s*.012,-.050),(s*.034,-.050),(s*.024,-.146),(s*.010,-.146)],.012,alu,into,at(0,0,.002),bevel=.004,segments=3)
        for c,label,u,v in(((('white','<',.104,.0175),('white','OK',.128,.0195)) if s<0 else (('white','MAX',.104,.0175),('white','V',.128,.0195)))):button(into,pal|{'white':pal['black'],'black':pal['white']},s*u,v,'white',label,w=.0140,ink=pal['white'])
        turned('Thumb',[(0,.0245),(.0060,.0245),(.0085,.0230),(.0088,.0150)],alu,into,s*.140,-.012,n=28);lettering('Mark','LIGHT' if s<0 else 'WIPER',.0050,pal['white'],into,at(s*.112,-.012,.0125),depth=.0003)
        plate('Horn',rounded(.020,.012,.004,4,s*.100,-.030),.004,pal['black'],into,at(0,0,.0135),bevel=.0012)
    pad=[(p.x,p.y) for p in curve([(u,v,0) for u,v in((0,.056),(.050,.052),(.080,.034),(.086,.004),(.076,-.034),(.048,-.056),(0,-.060),(-.048,-.056),(-.076,-.034),(-.086,.004),(-.080,.034),(-.050,.052))],96,closed=True)]
    plate('Pad',pad,.034,leather,into,at(0,0,.010),bevel=.012,segments=6);turned('BadgeRing',[(.0225,.0290),(.0245,.0300),(.0265,.0285),(.027,.026)],alu,into,0,0,n=64);turned('BadgeDisc',[(0,.0292),(.0150,.0290),(.0227,.0284)],kit.material(tag+'RimBadge','plastic',(.86,.55,.012),.25),into,0,0,n=64);lettering('BadgeName','GT',.0220,pal['black'],into,at(0,0,.0296),depth=.0006,bold=.05,slant=.18)
    # Drive mode switch at the lower right, start button at the lower left.
    turned('ModeBase',[(0,.0200),(.0150,.0200),(.0165,.0185),(.0170,.0130)],alu,into,.060,-.058,n=40);plate('ModeLever',rounded(.0065,.030,.003,4,cv=.004),.010,pal['red'],into,at(.060,-.058,.0240,-35),bevel=.002);turned('ModeHub',[(0,.0285),(.0060,.0280),(.0075,.0260),(.0078,.0195)],pal['red'],into,.060,-.058,n=28)
    for i,t in enumerate(('WET','SPORT','RACE','CT','ESC')):a=math.radians(-70+35*i);lettering('Mode',t,.0040,pal['white'],into,at(.060+math.sin(a)*.0225,-.058+math.cos(a)*.0225,.0140),depth=.0003,bold=.04)
    turned('StartRing',[(.0125,.0215),(.0145,.0225),(.0165,.0205),(.0170,.0130)],alu,into,-.060,-.058,n=40);turned('Start',[(0,.0220),(.0110,.0218),(.0125,.0205)],pal['red'],into,-.060,-.058,n=40);lettering('StartName','START',.0052,pal['white'],into,at(-.060,-.058,.0222),depth=.0004,bold=.05)
    turned('Boss',[(.040,-.012),(.048,-.020),(.050,-.060),(.044,-.075),(.040,-.120)],pal['black'],into,0,0,n=48)
    for s in(-1,1):hold=part('Hand',FACE_SHIFT(s));hold.parent=into;hand(hold,pal,s)

def FACE_SHIFT(s):return (0,-s*.0375,.004)

def paddles(into,m,hub,tilt):
    """Long carbon shift blades fixed to the column, with stalk switches behind."""
    hold=part('Column',hub);hold.rotation_euler.y=math.radians(tilt);hold.parent=into
    for s in(-1,1):
        plate('Blade',[(p.x,p.y) for p in curve([(s*u,v,0) for u,v in((.060,.014),(.092,.050),(.132,.076),(.150,.072),(.152,.030),(.148,-.020),(.120,-.046),(.075,-.022))],70,closed=True)],.0036,m['carbon'],hold,at(0,0,-.040),bevel=.0014);plate('BladeArm',rounded(.070,.022,.006,4,s*.066,.012),.008,m['alu'],hold,at(0,0,-.045),bevel=.002);lettering('BladeSign','+' if s>0 else '-',.022,m['alu'],hold,at(s*.128,.054,-.0378),depth=.0006,bold=.05)
    tube('Shaft',[at(0,0,-.05).translation,at(0,0,-.36).translation],.036,m['plastic'],hold,sides=40)

SWEEP,TOP=270.,9          # degrees and thousands of rev/min on the dial
LEAN=.10                  # the cluster leans away from the driver
PAGES=(('last','LAST LAP',-.130,.044,1.25),('best','BEST LAP',-.130,.012,1.25),('lap','LAP',.108,.044,1.25),('place','PLACE',.150,.044,1.25),('delta','DELTA',.130,.012,1.25))   # value, label, place, size
def cluster_frame(y):return basis((.594,y,.716),(0,-1,0),(LEAN,0,1))
def readouts(y):
    """Where the game writes the live values, in Unreal centimetres. Their labels are in instruments()."""
    M=cluster_frame(y);tilt=math.degrees(math.atan(LEAN))
    def spot(shows,v,size,u=0.):p=M@V((u,v,.0040));return {'shows':shows,'at':[round(p.x*100,3),round(-p.y*100,3),round(p.z*100,3)],'pitch':round(tilt,3),'yaw':0.,'size':size}
    return [spot('gear',.012,3.6),spot('speed',-.017,1.5)]+[spot(shows,v-.0065,size,u) for shows,_,u,v,size in PAGES]
def needle(m,y):
    """Live rev needle, drawn at zero. It runs outside the inner ring, so the numbers stay clear."""
    M=cluster_frame(y);x,u,z=(M.to_3x3().col[i] for i in(0,1,2));dial=part('Dial');dial.matrix_world=Matrix.Translation(M.translation)@Matrix((-z,u.cross(-z),u)).transposed().to_4x4();bpy.context.view_layer.update();root=kit.needle_root('rpm',dial,SWEEP,TOP*1000);R=.069
    o=plate('Needle',[(-.0016,R*.64),(.0016,R*.64),(.0007,R-.004),(-.0007,R-.004)],.0008,m['red'],None,M@Matrix.Translation((0,0,.0034))@Matrix.Rotation(math.radians(SWEEP/2),4,'Z'),bevel=.0002);o.parent=root;o.matrix_parent_inverse=root.matrix_world.inverted();return root

def instruments(into,m,y):
    """Digital cluster in the driver's hood, slim display in the passenger's. The game adds the needle, gear and speed."""
    M=cluster_frame(y);up=lambda w=0.,u=0.,v=0.,t=0.:M@Matrix.Translation((u,v,w))@Matrix.Rotation(math.radians(t),4,'Z');put=lambda t,size,c,u,v,**k:lettering('Dial',t,size,m[c],into,up(.0022,u,v),depth=.0001,**k);bar=lambda u,v,a,b,c,t=0.:plate('Dial',rounded(a,b,min(a,b)*.3,2),.0001,m[c],into,up(.0022,u,v,t),bevel=0.)
    plate('Cluster',rounded(.372,.158,.050,10),.003,m['screen'],into,M,bevel=.0006);R=.069
    lathe('DialRing',[(R+.0025,.0022),(R+.0050,.0022)][::-1],m['amber'],into,n=96,axis='Z').data.transform(M);lathe('DialRing',[(R*.60,.0022),(R*.615,.0022)][::-1],m['dim'],into,n=96,axis='Z').data.transform(M)
    for i in range(TOP*5+1):
        a=math.radians(-SWEEP/2+SWEEP*i/(TOP*5));big=i%5==0;r=R-(.0055 if big else .0030);bar(math.sin(a)*r,math.cos(a)*r,.0016 if big else .0008,.0090 if big else .0045,'red' if i>=39 else 'lit',-math.degrees(a))
        if big:put(str(i//5),.0112,'red' if i>=39 else 'lit',math.sin(a)*(R-.0185),math.cos(a)*(R-.0185),bold=.04)
    put('RPM x1000',.0044,'dim',0,.034);put('SPEED',.0050,'dim',0,-.0285)
    for shows,label,u,v,size in PAGES:put(label,.0066,'lit',u,v+.0055);bar(u,v-.0155,.032 if shows in('lap','place') else .076,.0008,'amber')
    N=basis((.594,-y,.716),(0,-1,0),(.10,0,1));plate('SidePanel',rounded(.372,.158,.050,10),.003,m['plastic'],into,N,bevel=.0006);plate('SideFrame',rounded(.236,.056,.010),.006,m['gloss'],into,N@Matrix.Translation((0,.018,.002)),bevel=.002);side=lambda t,size,c,u,v,**k:lettering('Side',t,size,m[c],into,N@Matrix.Translation((u,v+.018,.0054)),depth=.0001,**k)
    side('OCTANE GT',.0170,'lit',0,.004,spacing=1.1,slant=.12);side('PASSENGER',.0062,'dim',0,-.014);lettering('SideName','Octane GT',.022,m['alu'],into,N@Matrix.Translation((0,-.040,.0020)),depth=.0012,bold=.02,slant=.25)
