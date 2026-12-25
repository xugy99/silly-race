"""Neon Loop: resort strip and old quarter that never switch off, with three road tunnels. Shading lives in neon_look.py."""
from pathlib import Path
from mesh_glb import GLB
from structures import stand,station
from tracks import Profile,circuit
from tracks.city import dome,near,probe
import night_blocks,night_kit,night_resort,night_signs,night_street as street,night_towers,night_tunnel,trackside
from night_scene import Scene
from night_signs import screen_cell

PROFILE=Profile(barrier_near=9.4,barrier_far=13.2)
TUNNELS=((57,94,.50),(364,407,.90),(530,561,.07))        # route samples and hue, as in the web version
CROSSINGS=(52,146,245,354,458,566,681);VIADUCTS=(20,177,314,518,652)
ARCHES=((112,.90,25),(205,.5,17),(275,.07,29),(338,.9,9),(432,.5,3),(478,.13,16),(590,.9,26),(622,.07,7),(690,.5,30))
LANTERNS=((214,240),(483,512),(596,618));PINK=(1.,.42,.78);CYAN=(.42,.92,1.);AMBER=(1.,.70,.34);STAND=(-104,76)

def bake(out:Path)->None:
    night_signs.draw();g=GLB();c=circuit('neon');s=Scene('neon',c,812);outer=c.outside
    cross=[station(c,k) for k in CROSSINGS];rails=[station(c,k) for k in VIADUCTS];tubes=[(station(c,a),station(c,b)) for a,b,_ in TUNNELS];grand={i%c.count for i in range(STAND[0]-4,STAND[0]+STAND[1]+5)}
    inside=lambda i,side:any(a<=i<=b for a,b in tubes);seats=lambda i,side:side==outer and i%c.count in grand
    clear=lambda i,side:inside(i,side) or any(near(c,i,k,11) for k in cross) or any(near(c,i,k,8) for k in rails) or seats(i,side)
    trackside.road(c,g);street.apron(c,g);street.barrier(c,g,brands=[10,4,12,1,13,5,14,8]);street.pavement(c,g,skip=inside);street.ground(c,g);street.fences(s,inside)
    s.reserve_road(7.6)
    for n,k in enumerate(CROSSINGS):street.crossroad(c,g,s,n,k)
    for n,k in enumerate(VIADUCTS):street.viaduct(c,g,s,n,k,colour=(.90,.07,.5)[n%3])
    for n,((a,b),(_,_,hue)) in enumerate(zip(tubes,TUNNELS)):night_tunnel.tunnel(c,g,s,n,a,b,hue,((21,25),(9,17),(26,3))[n])
    for n,(k,hue,cell) in enumerate(ARCHES):night_resort.arch(c,g,s,n,station(c,k),hue,cell)
    for n,(a,b) in enumerate(LANTERNS):night_resort.lanterns(c,g,s,n,station(c,a),station(c,b))
    street.footbridge(c,g,s,'Footbridge_Start',round(16.5/c.ds),ads=(25,29),start=True,colour=.9);street.footbridge(c,g,s,'Footbridge_1',station(c,330),ads=(3,17),colour=.5)
    # Floodlights are softer here so the coloured light can show on the damp road.
    street.light_truss(c,g,s,outer,2.7,(1.,.95,.90),skip=lambda i:inside(i,0),every=26)
    street.fill(s,skip=lambda i:inside(i,0));street.street_lamps(s,34,skip=clear,power=.5,colour=AMBER)
    street.trees(s,12,5.4,clear,('Kit_Palm0','Kit_Palm1','Kit_Palm2'),True,(PINK,CYAN,AMBER,PINK));street.furniture(s,clear)
    for n,i in enumerate(range(40,c.count-30,46)):
        side=(-1,1)[n%2]
        if clear(i,side):continue
        colour=(PINK,CYAN,AMBER,(.62,.45,1.))[n%4];o=c.barrier[side][i];s.lamp(c.at(i,side*(o+3.),6.2),c.at(i,side*2.,0),1.35,colour,30.,(40.,72.),False,1.1,.6,230.)
        if n%3==0 and abs(c.curvature[i])<.006:s.put(f'Kit_Pylon{(n//3)%3}',i,side*(o+5.6),.12,90,field=True);x,y,_=c.at(i,side*(o+5.6));s.claim(x,y,0,3,3)
    places=[];g.mesh('NightStand',stand(c,g,None,STAND[0],STAND[1],13.6,12,5,crowd=places))
    for k in range(STAND[0]-2,STAND[0]+STAND[1]+3,3):s.reserve_strip(c.at(k,outer*12.)[:2],c.at(k,outer*27.)[:2],2.)
    for x,y,z,h in places:
        if s.rng.random()<.86:s.person(x,y,z,h,s.rng.random()<.86)
    street.spectators(s,[(k,k+50,side) for k,side in ((26,-outer),(470,outer),(700,outer),(1010,-outer),(1330,outer),(1840,-outer),(2090,outer),(2480,outer),(2700,-outer),(2860,outer))],clear);street.strollers(s,620,clear)
    kit=night_towers.kit(g,True);kit['Casino']=night_resort.casino(g);kit['Globe']=night_resort.globe(g);sizes={n:z for n,(p,z) in kit.items()}
    strip=('ScreenA','ScreenB','Houses','BrickB','Offices','Houses','BrickA','ScreenA','Hotel','Casino');tall=('GlassA','ScreenB','Hotel','GlassB','Casino','Flats');last=[None]
    def pick(i,side):
        names=list(strip if s.rng.random()<.7 else tall);s.rng.shuffle(names);names=[n for n in names if n!=last[0]]+['BrickB'];last[0]=names[0];return names
    # Blocks that stand across the tunnels, so the road really dives under the city.
    over=0
    for a,b in tubes:
        i=a+17
        while i<b-10:
            name=s.rng.choice(('Stone','Offices','ScreenA','BrickA'));w,d,_=sizes[name];half=w/2
            if i+w>b-2:break
            for side in (-1,1):x,y,_=c.at(round(i+half),side*(d/2+.3));s.taken|=s.cells(x,y,s.yaw(round(i+half),side,True),d,w);night_blocks.set_building(s,sizes,name,x,y,s.yaw(round(i+half),side,True),True,night_tunnel.ROOF);over+=1
            i+=round(w+1)
    row=night_blocks.frontage(s,sizes,pick,skip=lambda i,side:False)
    rear=('GlassA','GlassB','Flats','Hotel','Ribbon','GlassC','Offices','ScreenB','Casino','Parking');blocks=night_blocks.blocks(s,sizes,lambda away,rng:[rng.choice(rear) for _ in range(3)]+['BrickB'])
    mid=(sum(p[0] for p in c.pos)/c.count,sum(p[1] for p in c.pos)/c.count)
    for name,x,y,yaw in (('Globe',mid[0]+760,mid[1]+250,0.),('Wheel',mid[0]-700,mid[1]+560,-40.)):s.claim(x,y,yaw,*sizes[name][:2]);night_blocks.set_building(s,sizes,name,x,y,yaw,False)
    far=('GlassA','GlassB','GlassC','Hotel','Casino','ScreenB','Flats','GlassA');ring=night_blocks.skyline(s,sizes,400,mid,600.,2600.,lambda r,dense,rng:rng.choice(far[:6] if dense else far),((18,30,1),(150,25,1),(-80,30,1)))
    print(f'neon: {len(row)} street fronts, {over} over tunnels, {blocks} blocks, {ring} far towers')
    for p,_ in kit.values():p.emit()
    for n,cells in enumerate((((2.9,screen_cell(7)),(2.4,screen_cell(3)),(2.9,screen_cell(10))),((2.9,screen_cell(4)),(2.9,screen_cell(1)),(2.4,screen_cell(14))),((2.4,screen_cell(11)),(2.9,screen_cell(8)),(2.9,screen_cell(0))))):night_resort.pylon(g,f'Kit_Pylon{n}',cells,(.9,.5,.07)[n]).emit()
    street.train(g).emit();leafy=GLB();night_kit.kit(g,True,leafy);leafy.write(out/'Kit.glb');probe(g);g.write(out/'World.glb');far_=GLB();dome(far_);far_.write(out/'Skyline.glb');s.write(out)
    print(f"World: {len(g.d['meshes'])} meshes, {sum(g.d['accessors'][p['indices']]['count']//3 for m in g.d['meshes'] for p in m['primitives']):,} triangles, {(out/'World.glb').stat().st_size/2**20:.1f} MiB")
