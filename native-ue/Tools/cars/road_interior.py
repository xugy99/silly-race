"""Cabin parts that every road car needs: floor, linings, door cards, rear bench, column, console plates, plain seats.

`c` is a car's set of cabin materials (see road_golf_cabin.materials).
"""
import math
import bmesh,bpy
import numpy as np
from mathutils import Vector
import road_body as B,road_cabin as C,road_shapes as S,road_trim as T

def flat_plate(to,mat,pts,h,z_at,name,b,holes=()):
    """Plate that follows the sloping console top. pts: (x,y) from above."""
    o=S.slab(to,mat,[(-p[1],p[0]) for p in pts],h,bevel=b,name=name);m=bmesh.new();m.from_mesh(o.data);bmesh.ops.triangulate(m,faces=m.faces);bmesh.ops.subdivide_edges(m,edges=[e for e in m.edges if e.calc_length()>.05],cuts=2,use_grid_fill=True)
    for v in m.verts:up,y,x=-v.co.x,v.co.y,v.co.z;v.co=(x,y,z_at(x)+up+.002)
    m.normal_update();S.outward(m);m.to_mesh(o.data);m.free();r=S.finish(o.data,name,mat,to,40.);bpy.data.objects.remove(o);return r


def doors(to,c,k,belts,spans,tweeter=(.86,.955),speaker=True):
    """Door cards. belts: (x list falling, z list) of the window sill; spans: front and rear (x from, x to, arm from, arm to, top z)."""
    for left in(True,False):
        s=1 if left else -1
        for x0,x1,a0,a1,bz in spans:
            belt=lambda x:float(np.interp(-x,[-q for q in belts[0]],belts[1]))
            def offset(x,z,x0=x0,x1=x1,a0=a0,a1=a1,belt=belt):
                h=(belt(x)-z);o=.052+.050*min(1,max(0,h)/.05)**.6-.018*min(1,max(0,h-.10)/.10);arm=max(0,1-abs((x-(a0+a1)/2)/((a1-a0)/2+.05))**4);o+=.052*arm*math.exp(-((z-.690)/.030)**4);o+=.018*math.exp(-((z-.38)/.085)**4)*min(1,max(0,(x-x0)*6));edge=min(x-x0,x1-x);return max(.012,min(o,.02+edge*2.2) if edge<.05 else o)*(1 if h>0 else .4)
            C.door_card(to,(c.door,),k,left,x0,x1,.300,bz,offset,'DoorCard',((lambda x,z,belt=belt:belt(x)-z<.085,c.door_top),(lambda x,z,belt=belt,a0=a0,a1=a1:.125<belt(x)-z<.200 and a0-.02<x<a1+.08,c.suede),(lambda x,z:.655<z<.735,c.leather)),64 if x0>-.5 else 48,84)
            at=lambda x,z,extra=0.,offset=offset:(lambda p:Vector((x,p.y-s*(offset(x,z)+extra),z)))(k.side(x,z,left)[0]);face=Vector((0,-s,0))
            line=[(at(x,belt(x)-.098,.001),face) for x in np.linspace(max(x0+.05,a0-.08),min(x1-.06,a1+.16),30)];T.ribbon(to,c.decor,line,.022,.004,'DoorDecor');T.ribbon(to,c.ambient,[(p+Vector((0,-s*.0045,.0085)),n) for p,n in line],.0022,.0015,'DoorLine')
            C.stitches(to,c.red,[tuple(at(x,belt(x)-.030,.0008)) for x in np.linspace(x0+.06,x1-.08,60)],.009,.0055,.0006)
            hx=a1-.02;g=S.group(to,at(hx,belt(hx)-.155,.004));S.slab(g,c.gloss,S.rounded_outline(.13,.042,.012),.008,turn=(0,0,-s*math.pi/2),bevel=.002);S.tube(g,c.satin,[(.050,-s*.006,.004),(.0,-s*.022,.003),(-.052,-s*.020,.000)],.0065,10,6,flat=.7,name='Pull')
            top=lambda x:at(x,.722,.0)+Vector((0,-s*.004,.004))
            for i,x in enumerate(np.linspace(a1-.05,a1-.16,4 if x0>-.5 and left else 1)):p=at(x,.700,-.030);S.box(to,c.gloss,(p.x,p.y,.7285),(.022,.024,.007),.002,(0,.15,0),name='Window switch')
            centre=at((x1-.17 if x0>-.5 else x1-.12),.415,.002);S.disc(to,c.dark,centre,.066,.006,(0,0,s*-math.pi/2+math.pi),48);S.ring(to,c.hard,centre,.068,.004,(0,0,math.pi/2),56,8)
            for r in(.014,.026,.038,.050):
                for q in range(int(r*420)):a=math.tau*q/int(r*420);S.box(to,c.hard,(centre.x+r*math.cos(a),centre.y-s*.0035,centre.z+r*math.sin(a)),(.0052,.002,.0052),.0006,(0,0,0),1,'Mesh')
        if tweeter:                                         # tweeter plate at the foot of the pillar
            p,_=k.side(*tweeter,left);S.slab(to,c.hard,[(-.055,-.030),(.050,-.030),(.045,.004),(-.045,.060)] if left else [(.055,-.030),(-.050,-.030),(-.045,.004),(.045,.060)],.008,(p.x-.03,p.y-s*.040,.975),(0,0,-s*math.pi/2),.002)


def column(to,c,at,tilt):
    a=math.radians(tilt);f=lambda d,y=0.,u=0.:(at[0]+d*math.cos(a)+u*math.sin(a),at[1]+y,at[2]-d*math.sin(a)+u*math.cos(a));S.loft(to,c.hard,[[(f(d,w*math.cos(q),h*math.sin(q)-.01)) for q in(math.tau*i/24 for i in range(24))] for d,w,h in((.035,.050,.046),(.05,.056,.052),(.16,.062,.058),(.30,.070,.070))],'Cowl',smooth=60.)
    for s,words in((1,'LIGHT'),(-1,'WIPE')):
        S.tube(to,c.hard,[f(.055,s*.045,.012),f(.050,s*.110,.024),f(.045,s*.165,.034)],lambda t:.0075+.0025*t,12,5,flat=.75,name='Stalk');S.tube(to,c.gloss,[f(.045,s*.165,.034),f(.043,s*.192,.039)],.0105,12,3,flat=.75,name='StalkTip')


def rear_bench(to,c,shift=0.,tall=0.):
    path=lambda t:((-1.02+shift-.215*t,0,.56+(.50+tall)*t),(.92,0,.39));flat=lambda v:(lambda t:v);C.cushion(to,(c.suede,c.leather,c.piping,c.hard),path,flat(.615),flat(.030),flat(.86),flat(.12),'RearBack',flat=.95)
    base=lambda t:((-1.09+shift+.47*t,0,.500+.050*t-.05*max(0,(t-.85)/.15)**2),(-.1,0,1));C.cushion(to,(c.suede,c.leather,c.piping,c.hard),base,flat(.60),flat(.022),flat(.86),flat(.14),'RearBase',flat=.95)
    for y in(-.36,0,.36):
        wide=.125 if y else .10;rest=[[(-1.262+shift+dx*math.copysign(abs(math.sin(a))**.7,math.sin(a))-.06*z,y+wide*q*math.copysign(abs(math.cos(a))**.5,math.cos(a)),1.075+tall+z) for a in(math.tau*i/24 for i in range(24))] for z,q,dx in((0,.70,.020),(.012,.92,.036),(.07,1.,.042),(.125,.95,.036),(.140,.72,.018))];S.loft(to,c.leather,rest,'HeadRest',smooth=70.)
        for q in(-.045,.045):S.tube(to,c.satin,[(-1.245+shift,y+q,1.03+tall),(-1.262+shift,y+q,1.08+tall)],.005,8,2)


def tuck(to,k,names=('DashTop','Slab','Box'),margin=.012):
    """Pull interior corners that reach through the body back inside it."""
    bpy.context.view_layer.update()
    for o in to.children_recursive:
        if o.type!='MESH' or not o.name.startswith(names) or o.data.materials[0].name not in('DashSkin','Shadow','HardTrim'):continue
        back=o.matrix_world.inverted()
        for v in o.data.vertices:
            p=o.matrix_world@v.co
            if p.z<.5 or p.x<.5:continue
            at,n,_,_=k.tree.find_nearest(p)
            if (p-at).dot(n)>-margin*.3:v.co=back@(at-n*margin)

def pillars(to,c,k,G):
    """Inner trims of the front pillars, from the edge of the windscreen to the front edge of the side window."""
    screen=B.smooth_outline(G.WINDSCREEN);panes=[B.smooth_outline(p) for p in(G.PANES[0],G.PANES[3])];top=max(p[1] for p in G.PANES[0])-.004
    def crossing(line,z,axis=0):
        a,b=line,np.roll(line,-1,0);hit=(a[:,1]-z)*(b[:,1]-z)<=0;a,b=a[hit],b[hit];return float((a[:,0]+(b[:,0]-a[:,0])*(z-a[:,1])/np.where(np.abs(b[:,1]-a[:,1])<1e-9,1e-9,b[:,1]-a[:,1])).max()) if len(a) else -9.
    for left in(True,False):
        s=1 if left else -1;rows=[]
        for z in np.linspace(.935,top,34):
            a,na=k.front(s*(crossing(screen,max(z,.985))-.004),max(z,.985));a.z=z;x=max(crossing(p,z) for p in panes);x=max(min(x,a.x-.012),a.x-.17) if x>-5 else a.x-.05;b,nb=k.side(x,z,left);n=-(na+nb);n.z=0;n.normalize();t=(b-a)*.12
            rows.append([a+n*.007,a+n*.024+t,(a+b)/2+n*.036,b+n*.024-t,b+n*.007])
        S.loft(to,c.lining,rows,'Pillar',True,True,50.)
    return top

def roof_parts(to,c,m,whole,G,k,mirror=(.425,1.300),visor=(.225,1.388),hatch=True):
    front=lambda v:v[:,0]>.05;back=lambda v:v[:,0]<-.9;mx,mz=mirror;C.lining(to,c.lining,whole,[B.region(G.WINDSCREEN,'yz',keep=front),B.region(G.REAR_GLASS,'yz',keep=back),*[B.region(p,'xz') for p in G.PANES],lambda s,z=pillars(to,c,k,G):np.maximum(.10-s.v[:,0],s.v[:,2]-z)])
    low=B.cut(whole,lambda s:np.maximum(s.v[:,2]-.955,np.abs(s.v[:,0]+.35)-1.42))[0]
    for x,z in(G.FRONT,G.REAR):low=B.cut(low,lambda s,x=x,z=z:np.hypot(s.v[:,0]-x,s.v[:,2]-z)-.385)[1]
    B.solid(T.inner_shell(low,.034),'InnerWall',c.hard,to)
    v=whole.v;q=v[(np.abs(v[:,1])<.04)&(v[:,2]>mz-.1)&(v[:,0]>.05)];q=q[q[:,2].argsort()];foot=float(np.interp(mz+.052,q[:,2],q[:,0]))-.016
    S.box(to,c.hard,(foot,0,mz+.018),(.115,.10,.040),.013,(0,.42,0),name='MirrorFoot')      # stuck to the inside of the glass
    S.tube(to,c.hard,[(foot,0,mz+.014),(mx+.030,0,mz+.012),(mx+.012,0,mz+.010)],.010,10,4);g=S.group(to,(mx,0,mz),(0,.10,-.22));o=B.smooth_outline([(-.120,-.026),(-.112,.026),(0,.034),(.112,.026),(.120,-.026),(.09,-.036),(0,-.036),(-.09,-.036)],5);S.slab(g,c.gloss,[tuple(p) for p in o],.022,bevel=.006,seg=4);S.slab(g,c.mirror,[(a*.94,b*.88) for a,b in o],.002,at=(-.0112,0,0),bevel=.0004)
    for s in(1,-1):                                                       # visors lie just under the skin, clear of the pillars
        f,r=(min(k.above(visor[0]+q,s*y)[0].z for y in(.11,.45)) for q in(.045,-.095));S.box(to,c.lining,(visor[0]-.025,s*.28,(f+r)/2-.040),(.140,.335,.014),.006,(0,math.atan2(r-f,.14),0),name='Visor')
    S.box(to,c.hard,(visor[0]-.165,0,visor[1]+.028),(.13,.17,.022),.008,(0,.08,0));
    for y in(-.045,.045):S.box(to,m.block,(visor[0]-.17,y,visor[1]+.016),(.045,.045,.004),.002)
    for y in(-.51,.51):
        for x in(-.02,-.72):S.tube(to,c.hard,[(x+.10,y*1.02,visor[1]-.033),(x+.07,y*.97,visor[1]-.063),(x-.07,y*.97,visor[1]-.063),(x-.10,y*1.02,visor[1]-.033)],.008,10,5,name='Grab')


def floor(to,c,wheel_y=.35,shelf=(-1.50,.82)):
    S.box(to,c.carpet,(-.20,0,.255),(2.5,1.56,.05),.01);S.box(to,c.carpet,(.86,0,.50),(.06,1.55,.62),.02,(0,.45,0));S.box(to,c.dark,(1.02,0,.80),(.05,1.50,.36),.02);S.box(to,c.hard,(-.45,0,.33),(1.9,.27,.14),.02)
    for x,z in((1.30,.225),(-1.36,.345)):S.box(to,c.dark,(x,0,z),(.86 if x>0 else .60,1.00,.012),.003,name='Undertray')   # no daylight through the engine bay or boot
    for s in(-1,1):
        S.box(to,c.hard,(-.30,s*.755,.315),(1.75,.08,.07),.012);S.box(to,c.carpet,(.33,s*.42,.296),(.62,.50,.012),.004)
        C.piping(to,c.red,[(.02,s*.18,.302),(.62,s*.18,.302),(.62,s*.66,.302),(.02,s*.66,.302)],.0022)
    C.pedals(to,c.hard,c.satin,c.dark,.66,wheel_y,.40);S.box(to,c.hard,(shelf[0],0,shelf[1]),(.50,1.30,.03),.008);S.box(to,c.carpet,(-1.25,0,.62),(.05,1.2,.5),.02)


def plain_seat(to,c,y,left,x=-.335,z=.545,tall=.600,wide=.255,recline=22.,thread=None,panels=(.34,.62)):
    """Leather seat with side bolsters, sewn cross seams and a separate head rest."""
    a=math.radians(recline);base=np.array([x,y,z]);up=np.array([-math.sin(a),0,math.cos(a)]);nose=np.array([math.cos(a),0,math.sin(a)]);side=1 if left else -1;thread=thread or c.thread
    f=lambda *keys:(lambda t:float(sum(w*np.interp(min(1,max(0,t+d)),[k[0] for k in keys],[k[1] for k in keys]) for d,w in((-.05,.25),(0,.5),(.05,.25)))))
    back=lambda t:(tuple(base+up*tall*t+nose*(.026*math.sin(math.pi*min(1,t/.8))-.03*max(0,t-.7))),tuple(nose));w=f((0,wide*.92),(.2,wide*1.02),(.55,wide*1.05),(.85,wide*.90),(1,wide*.72));b=f((0,.040),(.2,.075),(.6,.070),(.85,.030),(1,.012));i=f((0,.62),(1,.60))
    made,line=C.cushion(to,(c.seat,c.bolster,c.thread,c.seat_back),back,w,b,i,f((0,.12),(.6,.125),(1,.08)),'SeatBack',seg=72)
    def seams(line,place,width,rows,insert):
        for s in(-1,1):C.stitches(to,thread,line(lambda t:s*(insert+.045),.0012,.05,.95),.0085,.0055,.0007)
        for t in rows:p=[tuple(np.array(place(t)[0])+np.array(place(t)[1])*(.0015+.012*(1-(u/insert)**2))+np.array([0,u*width(t),0])) for u in np.linspace(-insert*.94,insert*.94,17)];S.tube(to,c.seam,p,.0022,6,2,flat=.45,name='Seam');C.stitches(to,thread,[(q[0],q[1],q[2]+.007) for q in p],.0085,.0055,.0007)
    seams(line,back,w,panels,.60);seat0=np.array([x-.05,y,z-.06]);L=.52
    pan=lambda t:(tuple(seat0+np.array([t*L,0,.110*t-.080*max(0,(t-.80)/.20)**2.2])),(-.20+.65*max(0,(t-.85)/.15),0,1));w2=f((0,wide*.96),(.4,wide*1.02),(.85,wide),(1,wide*.92))
    made,line=C.cushion(to,(c.seat,c.bolster,c.thread,c.seat_back),pan,w2,f((0,.040),(.4,.050),(.85,.036),(1,.014)),f((0,.62),(1,.62)),f((0,.13),(1,.12)),'SeatBase',seg=72);seams(line,pan,w2,(.36,.68),.62)
    top=np.array(back(1.)[0])-nose*.035;centre=top+up*.110+nose*.030;rings=[]
    for h,q,d in((-.078,.62,.026),(-.066,.86,.045),(-.030,.98,.056),(.020,1.,.055),(.058,.90,.045),(.076,.66,.026)):rings.append([tuple(centre+up*h+nose*d*math.copysign(abs(math.sin(r))**.75,math.sin(r))+np.array([0,.132*q*math.copysign(abs(math.cos(r))**.55,math.cos(r)),0])) for r in(math.tau*k/36 for k in range(36))])
    S.loft(to,c.seat,rings,'HeadRest',smooth=75.);C.stitches(to,thread,[tuple(centre+up*.0+nose*(.0555*abs(math.sin(r))**.75+.0008)+np.array([0,.1325*math.copysign(abs(math.cos(r))**.55,math.cos(r)),0])) for r in np.linspace(.15,math.pi-.15,40)],.0085,.0055,.0007)
    for q in(-.055,.055):S.tube(to,c.satin,[tuple(top+np.array([0,q,0])-up*.03),tuple(centre+np.array([0,q,0])-up*.05-nose*.01)],.0055,8,2)
    S.box(to,c.seat_back,(x+.215,y,z-.145),(.50,.44,.10),.03)
    for q in(-.19,.19):S.box(to,c.dark,(x+.235,y+q,z-.235),(.60,.040,.05),.006)
    S.tube(to,c.belt,[(-.30,y+side*.285,1.08),(-.26,y+side*.290,.80),(-.27,y+side*.285,.42)],.003,8,4,flat=9.,up=(1,0,0),name='Belt');S.box(to,c.hard,(-.30,y+side*.292,1.095),(.05,.02,.07),.006);S.box(to,c.hard,(-.26,y-side*.262,.56),(.045,.022,.10),.006,(0,-.2,0));S.box(to,c.orange,(-.250,y-side*.262,.610),(.018,.017,.004),.001)
