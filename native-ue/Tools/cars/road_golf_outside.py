"""Golf GTI: everything fixed to the skin. Lamps, grille, bumper parts, mirrors, handles, spoiler, badges, exhaust."""
import math
from types import SimpleNamespace
import numpy as np
import kit
import road_body as B,road_golf_body as G,road_shapes as S,road_trim as T
from mathutils import Vector

def materials():
    M=kit.material;return SimpleNamespace(paint=M('Paint','paint',(.68,.70,.72),.30,.06,flake=.14,sparkle=.5),gloss=M('GlossBlack','plastic',(.006,.006,.007),.10),dark=M('Plastic','plastic',(.018,.018,.019),.55),rubber=M('Seal','rubber',(.012,.012,.012),.7),pit=M('Shadow','plastic',(.004,.004,.004),.9),
        chrome=M('Chrome','chrome',(.78,.79,.80),.06,1.),satin=M('Satin','metal',(.55,.56,.57),.28,1.),mirror=M('MirrorGlass','chrome',(.70,.74,.76),.02,1.),red=M('RedTrim','plastic',(.42,.006,.008),.22),glass=T.clear_glass('Glass',(.010,.014,.013),.20,(.80,.84,.83)),screen=T.clear_glass('Windscreen',(.010,.014,.013),.10,(.80,.84,.83)),tint=T.clear_glass('RearGlass',(.008,.010,.010),0.62,(.10,.11,.115)),clear=T.clear_glass('LampGlass',(.02,.02,.022),.06,(.95,.96,.97)),
        redlens=M('RedLens','glass',(.20,.008,.010),.03,opacity=.42),smoke=M('SmokeLens','glass',(.12,.006,.008),.03,opacity=.50),drl=M('DayLight','lamp',(1,.98,.95),.2,glow=.40,role='head'),beam=M('Projector','lamp',(.42,.45,.50),.08,glow=.10,role='head'),tail=M('TailLight','lamp',(.9,.012,.010),.25,glow=0.077,role='brake'),reflector=M('Reflector','plastic',(.22,.006,.008),.18),amber=M('Repeater','lamp',(1,.42,.04),.25,glow=.02,role='indicator'),white=M('White','plastic',(.80,.80,.79),.35),blue=M('PlateBlue','plastic',(.012,.05,.30),.32),block=T.clear_glass('LampBlock',(.10,.105,.11),.12,(.86,.90,.94)),lining=M('Bowl','chrome',(.30,.31,.32),.22,1.))

def head_lamp(to,m,k,left):
    """Black housing, two bright-edged projector units, the white signature and the red line that runs on from the grille."""
    side=1 if left else -1
    at=lambda s,z,depth=0.:k.round(s,z,left,depth)
    T.ribbon(to,m.red,T.along(lambda s,z:at(s,z,.010),((.352,.706),(.60,.7145),(.85,.7265),(1.04,.7395),(1.13,.747))),.0045,.004,'RedLine')
    T.ribbon(to,m.drl,T.along(lambda s,z:at(s,z,.016),((.375,.695),(.60,.702),(.84,.7135),(1.03,.727),(1.115,.739))),.0055,.004,'Signature')
    for s0,s1,z0,z1 in((.470,.650,.628,.692),(.690,.900,.618,.703)):
        c,n=at((s0+s1)/2,(z0+z1)/2,.036 if s0>.6 else .044);g=S.group(to,c,T.turn_to((n+Vector((.25 if s0>.6 else .7,0,0))).normalized()),'Unit');w=(s1-s0)*.92;h=z1-z0
        o=[(-w/2,-h/2),(w/2*.80,-h/2),(w/2,h/2*.35),(w/2*.94,h/2),(-w/2*.90,h/2),(-w/2,h/2*.4)];o=[(x*-side,y) for x,y in o];i=[(x*.955,y*.90) for x,y in o]
        S.slab(g,m.satin,o,.012,bevel=.0015,holes=(i,));S.slab(g,m.pit,i,.004,at=(.040,0,0))
        for e in(-1,0,1):                                               # three deep reflector cells behind clear blocks
            cell=S.rounded_outline(w*.285,h*.74,.006);x0=e*w*.300-side*h*.05;rows=[[(x,-(a*q+x0),b*q) for a,b in cell] for x,q in((-.002,1.),(.012,.93),(.026,.70),(.032,.45))];S.loft(g,m.lining,rows,'Cell',False,True,30.);S.turned(g,m.beam,[(0,.015),(h*.085,.017),(h*.15,.022),(h*.17,.029)],(0,-x0,0),seg=28);S.ring(g,m.chrome,(.027,-x0,0),h*.185,h*.022,seg=28,sides=6)
            for q in(-.17,.17):S.slab(g,m.block,S.rounded_outline(w*.24,h*.26,.004),.016,at=(.012,-x0,q*h*1.1),bevel=.004,seg=4)
            if e<1:S.box(g,m.gloss,(.006,-(x0+w*.15),0),(.026,.005,h*.86),.001)
        foot=[at(s,z,.022) for s,z in((s0-.018,z0+.040),(s0-.012,z0+.012),(s0+.002,z0+.001),(s0+.05,z0-.003),(s1-.05,z0-.003),(s1-.02,z0-.001))];T.ribbon(to,m.drl,foot,.0060,.005,'Signature')
    p=T.along(lambda s,z:at(s,z,.024),((.93,.640),(1.00,.668),(1.07,.710)));T.ribbon(to,m.lining,p,.020,.004,'Fin');T.ribbon(to,m.amber,[(q+n*.004,n) for q,n in p],.006,.004,'Turn')
    for s,z in((.44,.665),(.455,.665),(.47,.665)):p,n=at(s,z,.03);S.box(to,m.gloss,p,(.03,.003,.040),.001)

def tail_lamp(to,m,k,left):
    """Red light guides in a smoked housing: a hooked bar outside, three blocks inside."""
    at=lambda s,z,depth=0.:k.round(s,z,left,depth);bar=lambda pts,w,d,mat=m.tail,t=.008:T.ribbon(to,mat,T.along(lambda s,z:at(s,z,d),pts),w,t,'Guide')
    bar(((5.10,.955),(4.92,.966)),.006,.014);bar(((4.875,.967),(4.70,.969),(4.56,.969)),.006,.014)
    bar(((4.845,.862),(4.65,.860),(4.50,.866),(4.462,.880),(4.468,.905),(4.486,.940),(4.500,.957)),.021,.014);bar(((4.845,.842),(4.60,.845),(4.435,.862)),.010,.016,m.white,.004)
    for s in(4.565,4.655,4.745,4.835,4.945,5.005,5.060):
        w=.030 if s<4.9 else .022;p,n=at(s,.922 if s<4.9 else .930,.026);g=S.group(to,p,T.turn_to(n));S.slab(g,m.satin,S.rounded_outline(w*2,w*1.36,.006),.012,at=(.004,0,0),bevel=.001,holes=(S.rounded_outline(w*1.82,w*1.18,.005),));S.slab(g,m.tail,S.rounded_outline(w*1.74,w*1.1,.005),.010,at=(.006,0,0),bevel=.003,seg=3)
    for z in(.892,.902,.944):bar(((4.845,z),(4.62,z),(4.54,z+.002)),.0022,.018,m.pit,.006)

def front(to,m,k,P):
    y=lambda s:k.round(s,.6)[0]
    # upper strip with the red line, badge and letters
    B.solid(B.panel(P['strip'].pushed(-.006),.0005,.012),'Strip',m.gloss,to);line=lambda z,e,d:[k.round(abs(a),z,a>=0,d) for a in np.linspace(-e,e,61)]
    T.ribbon(to,m.red,line(.7045,.346,.004),.0050,.004,'RedLine');T.ribbon(to,m.drl,line(.6935,.350,.005),.0050,.003,'LightBar');T.ribbon(to,m.gloss,line(.6745,.352,.006),.011,.006,'Bar')
    p,n=k.front(0,.668,-.004);S.disc(to,m.gloss,p-n*.006,.071,.030,T.turn_to(n),72,.006);T.vw_badge(to,m.chrome,m.gloss,p+n*.010,n,.0645,.008)
    p,n=k.round(.285,.679,False,-.002);S.text(to,m.chrome,'GTI',.0165,at=p+n*.002,turn=T.turn_to(n),depth=.004,wide=1.45,bold=.0010)
    # honeycomb: cells follow the bumper, with dark ducts behind it
    skin=P['mouth'];B.solid(B.panel(skin.pushed(-.075),.0,.001),'MouthBack',m.pit,to);line2=B.smooth_outline(G.MOUTH)
    test=lambda a,z:B.inside(line2,np.array([[T.round_at(k,abs(a),z),z]]))[0]<.012 if abs(a)<.80 else False
    place=lambda a,z:k.front(max(-.795,min(.795,a)),z,.014)[0].x
    hexes=B.honeycomb(to,m.gloss,test,place,.080,.0065,.022,.56,(-.80,.80,.255,.500))
    T.rim_wall(to,m.gloss,P['mouth'],.030,.004)
    for s in np.linspace(-.52,.52,40):p,n=k.round(abs(s),.37,s>0,.070);S.box(to,m.dark,p,(.004,.0025,.19),.0008,name='Fin')
    for z in np.linspace(.285,.455,9):T.ribbon(to,m.satin,[k.round(abs(a),z,a>=0,.068) for a in np.linspace(-.50,.50,31)],.004,.004,'Radiator')
    for side in(True,False):                                            # five fog lamps in the cells, as on the real car
        for s,z in((.595,.424),(.695,.424),(.645,.3963),(.595,.3685),(.695,.3685)):
            p,n=k.round(s,z,side,.020);n=(n+Vector((1.2,0,0))).normalized();g=S.group(to,p,T.turn_to(n));S.loft(g,m.lining,[[(x,-a*q,b*q) for a,b in S.rounded_outline(.056,.027,.011)] for x,q in((0,1.),(.010,.90),(.020,.55))],'Fog',False,True,30.);S.look_at(g.children[-1],(-.2,0,0));S.slab(g,m.lining,S.rounded_outline(.032,.016,.007),.002,at=(.020,0,0));S.turned(g,m.beam,[(0,.006),(.005,.007),(.0065,.012),(.0065,.019)],seg=20);S.slab(g,m.clear,S.rounded_outline(.052,.024,.010),.003,at=(-.001,0,0),bevel=.001)
    B.solid(B.panel(P['blade'].pushed(.003),.0008,.02,.003),'Blade',m.gloss,to)
    lip=[k.round(abs(a),.202,a>=0) for a in np.linspace(-1.0,1.0,91)];T.ribbon(to,m.gloss,[(p+n*.004-Vector((0,0,.018)),n) for p,n in lip],.026,.012,'Splitter');under=[[p+n*.010-Vector((0,0,.030)) for p,n in lip],[p-n*.10-Vector((0,0,.038)) for p,n in lip],[Vector((1.20,p.y*.9,.150)) for p,n in lip]];S.loft(to,m.dark,[[tuple(q) for q in r] for r in under],'UnderNose',False,False)
    p,n=k.front(0,.468,-.012);T.plate(to,m.blue,m.white,p+n*.008,(1,0,.03),holder=m.dark)
    for a in(-.60,-.28,.28,.60):p,n=k.round(abs(a),.590,a>0,-.0004);S.ring(to,m.pit,p,.0088,.0006,T.turn_to(n),28,6);S.disc(to,m.paint,p,.0080,.0016,T.turn_to(n),28)

def rear(to,m,k,P):
    back=k.rear
    p,n=back(0,.848,-.002);T.vw_badge(to,m.chrome,m.gloss,p+n*.005,n,.0555,.008);p,n=back(0,.757,-.0015);S.text(to,m.chrome,'GTI',.026,at=p+n*.002,turn=T.turn_to(n),depth=.005,wide=1.55,bold=.0016)
    p,n=back(0,.470,-.004);T.plate(to,m.blue,m.white,p+n*.008,(-1,0,.02),holder=m.dark)
    for side in(1,-1):
        T.exhaust(to,m.chrome,m.pit,(-2.026,side*.621,.262),.050,.20);S.ring(to,m.pit,(-1.945,side*.621,.262),.058,.010,(0,0,0),48,8)
        for y in(.27,.60):p,n=back(side*y,.600,-.0004);S.ring(to,m.pit,p,.0088,.0006,T.turn_to(n),28,6);S.disc(to,m.paint,p,.0080,.0016,T.turn_to(n),28)
    lip=[k.round(s,.232,left) for left,ss in((True,np.linspace(4.42,5.47,34)),(False,np.linspace(5.47,4.42,34))) for s in ss];floor=[[tuple(p+n*.002) for p,n in lip],[tuple(p-n*.03-Vector((0,0,.012))) for p,n in lip],[tuple(p-n*.16-Vector((0,0,.022))) for p,n in lip],[(-1.10,p.y*.8,.195) for p,n in lip]];S.loft(to,m.dark,floor,'UnderTail',False,False,40.)
    for y in(-.36,-.18,0,.18,.36):S.loft(to,m.dark,[[(x,y+q,z) for q,z in((-.004,a),(.004,a),(.004,b),(-.004,b))] for x,a,b in((-2.035,.240,.226),(-1.96,.222,.180),(-1.75,.212,.180))],'Fin')
    # roof spoiler: carries the roof line back over the glass, with gloss blades at its ends
    rows=[]
    for t in np.linspace(-1,1,41):
        y=t*.535;edge=1-abs(t)**6*.35;x0=-1.50+.02*abs(t);p,_=k.above(x0,y*.97);tip=-1.730+.060*abs(t)**2.4;z0=p.z;zt=1.350-.020*t*t-.012*abs(t)**6
        top=[(x0+(tip-x0)*q,y,z0+.0015*min(1,q*8)+(zt-z0)*q**1.12) for q in(0,.04,.25,.5,.75,.95)];rows.append(top+[(tip-.004,y,zt-.004),(tip-.002,y,zt-.015),(tip+.012,y,zt-.021),(tip+.06,y,zt-.022),(-1.615,y,zt-.040),(-1.55,y,zt-.055)])
    S.loft(to,m.paint,rows,'Spoiler',True,True,38.);S.slab(to,m.redlens,S.rounded_outline(.30,.011,.005),.006,at=(-1.727,0,1.3355),bevel=.002)
    glass=lambda y,z:back(y,z);T.wiper(to,m.dark,m.rubber,glass,(0,1.085),(-.17,1.118),((-.02,1.112),(-.33,1.118)))
    fin=[(-1.235,0,.030),(-1.27,.020,.016),(-1.32,.045,.012),(-1.365,.066,.007),(-1.392,.072,.003)];base=k.above(-1.31,0)[0].z
    rings=[];
    for q in np.linspace(0,1,9):
        x0,x1=-1.215-.150*q**1.1,-1.390-.022*q;rings.append([((x0+x1)/2+(x0-x1)/2*math.cos(a),(.030*(1-q)**1.4+.004)*math.sin(a)*(1-.35*math.cos(a)),base-.006+.070*q) for a in(math.tau*i/20 for i in range(20))])
    S.loft(to,m.gloss,rings,'Antenna',smooth=60.)

def sides(to,m,k,P):
    for left in(True,False):
        s=1 if left else -1
        for x0,x1,z0,z1 in((.075,-.150,.838,.848),(-.845,-1.070,.878,.892)):
            T.door_handle(to,k,m.paint,x0,x1,z0,z1,left)
        # belt strip, window dividers and roof strip
        T.ribbon(to,m.gloss,T.along(lambda x,z:k.side(x,z,left,-.0005),((.955,.927),(.45,.943),(0,.982),(-.40,1.012),(-.80,1.034),(-1.23,1.058))),.013,.005,'Belt')
        for a,b in(((.775,.940),(.775,1.062)),((-.985,1.054),(-.952,1.352))):T.ribbon(to,m.gloss,T.along(lambda x,z:k.side(x,z,left,-.0002),(a,((a[0]+b[0])/2+.002,(a[1]+b[1])/2),b)),.022,.004,'Divider')
        rail=[];
        for x in np.linspace(.17,-1.44,60):y=float(np.interp(x,[-1.7,-1.55,-1.42,-1.18,-.82,-.42,-.12,.06,.19,.3],[.51,.512,.540,.560,.574,.581,.577,.568,.552,.54]));rail.append(k.above(x,s*y,.002))
        T.ribbon(to,m.dark,rail,.010,.0035,'RoofStrip')
        # wing flash with GTI, and the sill blade
        w=T.along(lambda x,z:k.side(x,z,left,-.0004),((1.105,.752),(1.02,.764),(.952,.773)));T.ribbon(to,m.gloss,w,lambda t:.024-.004*t,.003,'Flash');T.ribbon(to,m.red,[(p+n*.0022-Vector((0,0,.0075)),n) for p,n in w[2:]],.004,.0015,'FlashLine');p,n=k.side(1.000,.7685,left,-.0032);S.text(to,m.chrome,'GTI',.010,at=p,turn=T.turn_to(n),depth=.0015,wide=1.4,bold=.0006)
        blade=[[],[],[],[]]
        for x in np.linspace(.985,-.935,40):
            p,n=k.side(x,.262,left);e=min(1,(.985-x)*8+.2,(x+.935)*8+.2)
            for r,(d,z) in zip(blade,((.002,.268),(.020*e,.240),(.026*e,.205),(-.02,.176))):r.append((x,p.y+s*d,z))
        S.loft(to,m.dark,blade,'SillBlade',False,False,30.)
        T.mirror(to,m,k,left)

def build(to,m,P,whole):
    k=T.Skin(whole)
    for name in('bonnet','front_bumper','rear_bumper','wing','side','roof','front_door','rear_door','fuel','tailgate'):B.solid(B.panel(P[name]),name,m.paint,to);B.backing(P[name],name+'_back',m.pit,to)
    for name,mat in(('diffuser',m.dark),('sill',m.dark),('cowl',m.dark),('flank_trim',m.gloss),('frame',m.gloss)):B.solid(B.panel(P[name].pushed(-.0015),.0008),name,mat,to)
    T.cups(to,m,P['cup'])
    B.solid(B.panel(P['reflector'],.0008,.01),'Reflectors',m.reflector,to)
    for name,mat in(('windscreen',m.screen),('pane0',m.glass),('pane3',m.glass),('pane1',m.tint),('pane2',m.tint),('rear_glass',m.tint)):B.solid(P[name].pushed(-.0035),'Glass_'+name,mat,to)
    for left in(True,False):
        half=lambda sh:B.cut(sh,lambda q:-q.v[:,1]*(1 if left else -1)+.05)[0]
        B.bowl(half(P['headlamp']),'LampHouse',m.gloss,to,.085,.90,(-1,0,0));B.lens(half(P['headlamp']),'LampLens',m.clear,to);head_lamp(to,m,k,left)
        for name in('taillamp','taillamp_in'):B.bowl(half(P[name]),'TailHouse',m.gloss,to,.045,.94,(1,0,0));B.lens(half(P[name]),'TailLens',m.redlens if name=='taillamp' else m.smoke,to)
        tail_lamp(to,m,k,left)
        for x,z in(G.FRONT,G.REAR):T.wheel_house(to,m.pit,k,x,z,G.ARCH,.50,left)
    front(to,m,k,P);rear(to,m,k,P);sides(to,m,k,P)
    screen=lambda a,z:k.front(a,z);T.wiper(to,m.dark,m.rubber,screen,(.40,.984),(.12,1.006),((.50,.992),(-.12,1.010)));T.wiper(to,m.dark,m.rubber,screen,(-.16,.990),(-.42,1.000),((-.10,1.0),(-.60,.982)))
    return k
