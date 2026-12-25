"""Orbital Run: a night race through a coastal spaceport, past fuelled rockets and their towers. Shading lives in orbit_look.py."""
import math
from pathlib import Path
from mesh_glb import GLB,Mesh
from night_mesh import Parts
from structures import stand,station
from trackside import sweep
from tracks import Profile,circuit
from tracks.city import dome,probe
import night_blocks,night_kit,night_resort,night_signs,night_space,night_street as street,night_towers,trackside
from night_scene import FAR_PROPS,Scene

PROFILE=Profile(barrier_near=10.2,barrier_far=14.)
PADS=(29,66,114,203,303,427,526,611)         # route samples of the launch pads, as in the web version
ARCHES=((96,.5),(170,.5),(236,.13),(330,.5),(395,.07),(470,.5),(560,.13),(660,.5))
STAND=(-116,84);APRON=(-150,230);LAWN='/Game/Generated/Foliage/'

def mounts(c,g,s,kinds):
    """Launch pads as close to the road as their mounds allow, with search beams and real floodlights on the rockets."""
    done=[]
    for n,k in enumerate(PADS):
        i=station(c,k)
        for side,extra in ((x,e) for e in range(0,150,6) for x in ((-1,1) if n%2 else (1,-1))):
            o=c.barrier[side][i]+44+extra;x,y,_=c.at(i,side*o);yaw=s.yaw(i,side)
            if not s.claim(x,y,yaw,84,74):continue
            kind=n%3;s.add(f'Kit_Pad{kind}',x,y,s.floor,yaw,shadow=True,field=True);a=math.radians(yaw);at=lambda u,v,z,cx=x,cy=y,ca=math.cos(a),sa=math.sin(a):(cx+u*ca-v*sa,cy+u*sa+v*ca,s.floor+z)
            for u,v in ((24,-15),(24,15)):s.lamp(at(u,v,9.5),at(0,0,34+8*(v>0)),46.,street.COOL,115.,(15.,30.),False,.8,.8,1400.)
            s.lamp(at(-4,19,9.5),at(-13,0,36),26.,(1.,.86,.66),100.,(16.,34.),False,.4,.8,1200.);s.lamp(at(2,0,7.),at(9,0,3.),1.2,(1.,.58,.22),30.,(50.,80.),False,.6,.4,500.)
            for u,v,p,q in ((26,-22,41,162),(26,22,46,-160),(-20,30,58,-70)):s.add('Kit_Beam',*at(u,v,3.),yaw+q,.62,p,shadow=False)
            done.append((i,side,x,y));break
    return done

def lagoons(c,g,s):
    """Shallow coastal water where nothing is built; it mirrors the lit rockets."""
    water=Mesh('Water',g.material('LakeWater',(.01,.03,.04),.1));bank=Mesh('Bank',g.material('Bank',(.2,.18,.13),.9));rng=s.rng;xs=[p[0] for p in c.pos];ys=[p[1] for p in c.pos];made=0
    for _ in range(900):
        r=rng.uniform(34,120) if made<26 else rng.uniform(90,260);x=rng.uniform(min(xs)-600,max(xs)+600);y=rng.uniform(min(ys)-600,max(ys)+600);_,off,_=c.nearest(x,y,12);ph=[rng.uniform(0,6.28) for _ in range(3)]
        if abs(off)<r*1.2+20:continue
        used=s.cells(x,y,0.,2.2*r,2.2*r)
        if not s.taken.isdisjoint(used):continue
        s.taken|=used;n=72;shape=lambda t,k:r*k*(1+.13*math.sin(2*t+ph[0])+.08*math.sin(3*t+ph[1])+.04*math.sin(7*t+ph[2]));z=s.floor-.075;mid=water.v((x,y,z),(x,y));ring=[];ids=[]
        for q in range(n):t=math.tau*q/n;p=(x+shape(t,.93)*math.cos(t),y+shape(t,.93)*math.sin(t),z);ids.append(water.v(p,p[:2]));ring.append(t)
        for q in range(n):water.tr.extend((mid,ids[q],ids[(q+1)%n]))
        rows=[[bank.v((x+shape(t,k)*math.cos(t),y+shape(t,k)*math.sin(t),s.floor+h),(x+shape(t,k)*math.cos(t),y+shape(t,k)*math.sin(t))) for t in ring] for k,h in ((.92,-.12),(.96,.03),(1.,.10),(1.06,-.10))]
        for a,b in zip(rows,rows[1:]):
            for q in range(n):bank.quad(a[q],b[q],b[(q+1)%n],a[(q+1)%n])
        if abs(off)<r+190:
            for q in range(int(r*2.2)):t=rng.uniform(0,math.tau);k=rng.uniform(.93,1.02);s.add('Kit_Reeds',x+shape(t,k)*math.cos(t),y+shape(t,k)*math.sin(t),s.floor-.05,rng.uniform(0,360),rng.uniform(.9,1.7),cull=(16000.,24000.),shadow=False)
        made+=1
        if made>=44:break
    g.mesh('Lagoons',[water,bank]);return made

def greenery(c,s):
    """Mown grass behind the wall, scrub and cabbage palms farther out."""
    rng=s.rng
    for side in (-1,1):
        for i in range(0,c.count,1):
            for _ in range(5):
                o=c.barrier[side][i]+rng.uniform(.9,13.);x,y,_=c.at(i,side*o);cell=(math.floor(x),math.floor(y))
                if cell in s.paved:continue
                s.add(LAWN+rng.choice(('LawnA','LawnB','MeadowA')),x,y,s.floor-.09,rng.uniform(0,360),rng.uniform(.7,1.25),cull=(5500.,8000.),shadow=False)
        for i in range(0,c.count,7):
            o=c.barrier[side][i]+rng.uniform(7,48);x,y,_=c.at(i,side*o)
            if s.claim(x,y,0,3.,3.):s.add(rng.choice(('Kit_Bush0','Kit_Bush1')),x,y,s.floor-.15,rng.uniform(0,360),rng.uniform(.8,2.),cull=(50000.,70000.))
        for i in range(0,c.count,13):
            for _ in range(rng.choice((0,1,1,2,3))):
                o=c.barrier[side][i]+rng.uniform(6,42);x,y,_=c.at(i+rng.randrange(8),side*o)
                if s.claim(x,y,0,2.4,2.4):s.add(f'Kit_Palm{rng.randrange(3)}',x,y,s.floor-.15,rng.uniform(0,360),rng.uniform(.75,1.15),cull=(90000.,120000.))

def edge_light(c,g):
    """Thin light line on top of the wall, cyan on the left and amber on the right in braking zones."""
    def build(p,a,b):
        for side in (-1,1):
            for first,last in street.runs(a,b,lambda i:True):
                n=len(p('NeonStrip').p);street.facets(c,p('NeonStrip'),side,lambda i:[(c.barrier[side][i%c.count]+.2,street.WALL),(c.barrier[side][i%c.count]+.2,street.WALL+.05),(c.barrier[side][i%c.count]+.27,street.WALL+.05)],first,last)
        m=p('NeonStrip');m.extra=[((.5,1.),(0.,0.)) for _ in m.p]
    street.sections(c,g,'EdgeLight',build)

def start_apron(c,g,s):
    """Concrete paddock on both sides of the grid."""
    p=Parts(g,'PaddockApron');s.paved=set()
    for side in (-1,1):
        w=lambda i:c.barrier[side][i%c.count];street.facets(c,p('PadConcrete'),side,lambda i:[(w(i)+.4,-.03),(w(i)+25,-.03),(w(i)+62.,-.03)],APRON[0],APRON[1],uv=lambda i,s_,o,z,run:(c.at(i,o)[:2],))
        for i in range(*APRON):
            for k in range(0,63):x,y,_=c.at(i,side*(w(i)+k));s.paved.add((math.floor(x),math.floor(y)))
    p.emit()

def bake(out:Path)->None:
    night_signs.draw();g=GLB();c=circuit('orbit');s=Scene('orbit',c,88);outer=c.outside;rng=s.rng;grand={i%c.count for i in range(STAND[0]-4,STAND[0]+STAND[1]+5)};seats=lambda i,side:side==outer and i%c.count in grand
    trackside.road(c,g);street.apron(c,g);street.barrier(c,g,brands=[4,2,5,8,14,1,9,13]);street.ground(c,g,3600.);edge_light(c,g);start_apron(c,g,s)
    fenced=lambda i,side:not (seats(i,side) or i%520<150);street.fences(s,fenced);s.reserve_road(5.)
    places=[];g.mesh('NightStand',stand(c,g,None,STAND[0],STAND[1],15.,14,5,crowd=places))
    for k in range(STAND[0]-2,STAND[0]+STAND[1]+3,3):s.reserve_strip(c.at(k,outer*13.)[:2],c.at(k,outer*30.)[:2],2.)
    for x,y,z,h in places:
        if rng.random()<.88:s.person(x,y,z,h,rng.random()<.84)
    street.footbridge(c,g,s,'Footbridge_Start',round(16.5/c.ds),ads=(31,21),start=True,colour=.5)
    for n,(k,hue) in enumerate(ARCHES):night_resort.arch(c,g,s,n,station(c,k),hue,(21,31,5,22)[n%4])
    # Paddock: hangars, mission control, the assembly hall and race gear.
    kit={n:v for n,v in night_towers.kit(g).items() if n in ('Ribbon','Offices','GlassB','Parking')};kit['Hangar']=night_space.hangar(g);kit['Hall']=night_space.hall(g);sizes={n:z for n,(p,z) in kit.items()}
    def build(name,i,side,o,near=True):
        w,d,_=sizes[name];x,y,_=c.at(i,side*(c.barrier[side][i%c.count]+o+d/2));yaw=s.yaw(i,side)
        if s.claim(x,y,yaw,d,w):night_blocks.set_building(s,sizes,name,x,y,yaw,near);return x,y,yaw
    build('Hall',150,outer,95.)
    for i in (-128,-86,150,192):build('Hangar',i%c.count,-outer,24.)
    for name,i,side,o in (('Ribbon',-40,-outer,26.),('GlassB',8,-outer,30.),('Offices',52,-outer,26.),('Offices',88,outer,26.),('Parking',44,outer,30.),('Hangar',-118,outer,40.)):build(name,i%c.count,side,o)
    pads=mounts(c,g,s,3)
    for i in range(300,c.count-200,260):
        for side in (outer,-outer):
            if build(('Hangar','Offices','Hangar','Ribbon')[(i//260)%4],i,side,38.):break
    # Pipe bridges and tank farms fill the long gaps between the pads.
    bays=round(18./c.ds);farms=0
    for n,first in enumerate(range(230,c.count-240,230)):
        side=outer if n%2 else -outer
        for k in range(9):
            i=(first+k*bays)%c.count;o=c.barrier[side][i]+10.;x,y,_=c.at(i,side*o)
            if s.claim(x,y,s.yaw(i,side),4.6,17.4):s.add('Kit_Rack',x,y,s.floor-.1,s.yaw(i,side),field=True)
            if k%3==1:s.lamp(c.at(i,side*(o-2.2),4.),c.at(i,side*(o-7.),0),1.1,(1.,.56,.22),20.,(55.,80.),False,.6,.2,220.)
        i=(first+130)%c.count;o=c.barrier[-side][i]+20.;x,y,_=c.at(i,-side*o)
        if s.claim(x,y,s.yaw(i,-side),19.,31.):s.add('Kit_Tanks',x,y,s.floor-.1,s.yaw(i,-side),field=True,shadow=True);farms+=1;s.lamp(c.at(i,-side*(o-13.),7.),c.at(i,-side*(o+2),8.),4.,(1.,.80,.56),40.,(40.,68.),False,.5,.4,420.)
    # Far pads and work lights keep the horizon alive.
    mid=(sum(p[0] for p in c.pos)/c.count,sum(p[1] for p in c.pos)/c.count);far=0
    for n in range(400):
        a=rng.uniform(0,math.tau);r=rng.uniform(700,2300);x,y=mid[0]+r*math.cos(a),mid[1]+r*math.sin(a);_,off,_=c.nearest(x,y,12)
        if abs(off)<170:continue
        if far<11 and s.claim(x,y,0,150,150):s.add(f'Kit_Pad{far%3}',x,y,s.floor,rng.uniform(0,360));s.add('Kit_Beam',x+30,y,s.floor+3,rng.uniform(0,360),.8,rng.uniform(48,68),shadow=False);far+=1
        elif s.claim(x,y,0,3,3):s.add(('Kit_Mast','Kit_LampTwin')[n%2],x,y,s.floor-.1,rng.uniform(0,360),1.2,shadow=False)
    dishes=0
    for i in range(210,c.count,330):
        for side in (-outer,outer):
            x,y,_=c.at(i,side*(c.barrier[side][i]+30.))
            if s.claim(x,y,0,22,22):s.add('Kit_Dish',x,y,s.floor-.1,rng.uniform(0,360),field=True);s.lamp(c.at(i,side*(c.barrier[side][i]+14.),1.2),(x,y,s.floor+12.),5.,(.75,.88,1.),45.,(30.,52.),False,.5,.3,500.);dishes+=1;break
    for n,i in enumerate(range(14,c.count-12,27)):
        side=outer if n%2 else -outer;o=side*(c.barrier[side][i]+1.7);s.put('Kit_Mast',i,o,0.,shadow=False);s.lamp(c.at(i,o,16.2),c.at(i,-side*1.,0),6.5,(.95,.97,1.),52.,(22.,50.),n%3==0,.6,.5,380.)
    for i in range(20,c.count,58):
        side=outer if (i//58)%2 else -outer;o=c.barrier[side][i]+16
        x,y,_=c.at(i,side*o)
        if s.claim(x,y,0,1.5,1.5):s.put('Kit_LampTwin',i,side*o,-.1,shadow=False);s.lamp(c.at(i,side*o,8.),c.at(i,side*o+.1,0),1.3,(1.,.62,.28),24.,(55.,80.),False,.6,.15,240.)
    street.fill(s,32,.8)
    look=dict(cull=(60000.,90000.))
    for k,i in enumerate(range(-140,-30,12)):s.put('Transporter',i,-outer*(c.barrier[-outer][i%c.count]+13.),0.,180 if k%3==1 else 0,**look)
    for i in (112,128,205):s.put('Hospitality',i,-outer*(c.barrier[-outer][i]+15.),0.,**look)
    for k in range(9):s.put('Tent',96+k*8,outer*(c.barrier[outer][96+k*8]+7.),0.,**look)
    for n,(i,side) in enumerate(((126,outer),(1300,outer),(2650,-outer))):s.put(f'Kit_Screen{n}',i,side*(c.barrier[side][i]+5.),0.)
    for i in range(340,c.count-100,410):s.put('MarshalPost',i,outer*(c.barrier[outer][i]+2.4),-.05,**look);s.put('MarshalA',i-3,outer*(c.barrier[outer][i]+1.6),-.05,**look);s.put('MarshalB',i+3,outer*(c.barrier[outer][i]+1.7),-.05,**look)
    street.spectators(s,[(k,k+60,side) for k,side in ((30,-outer),(560,outer),(1220,outer),(1900,-outer),(2620,-outer),(3300,outer))],rows=5)
    for _ in range(260):i=rng.randrange(*APRON);side=rng.choice((-1,1));x,y,h=c.at(i,side*(c.barrier[side][i%c.count]+rng.uniform(4,34)),-.03);s.person(x,y,h,rng.uniform(0,360)) if not seats(i,side) else None
    wet=lagoons(c,g,s);greenery(c,s);print(f'orbit: {len(pads)} launch pads, {dishes} dishes, {wet} lagoons')
    for p,_ in kit.values():p.emit()
    for k in range(3):night_space.pad(g,f'Kit_Pad{k}',k,k+5)[0].emit()
    for p in (night_space.dish(g),night_space.mast(g),night_space.beam(g),night_space.rack(g),night_space.tanks(g),*(night_space.screen(g,k,night_signs.screen_cell(n)) for k,n in enumerate((2,1,7)))):p.emit()
    leafy=GLB();night_space.bush(leafy,'Kit_Bush0',1).emit();night_space.bush(leafy,'Kit_Bush1',4,1.1).emit();night_space.reeds(leafy,'Kit_Reeds',2).emit();night_kit.kit(g,True,leafy);leafy.write(out/'Kit.glb');probe(g);g.write(out/'World.glb');far=GLB();dome(far);far.write(out/'Skyline.glb');s.write(out)
    print(f"World: {len(g.d['meshes'])} meshes, {sum(g.d['accessors'][p['indices']]['count']//3 for m in g.d['meshes'] for p in m['primitives']):,} triangles, {(out/'World.glb').stat().st_size/2**20:.1f} MiB")
