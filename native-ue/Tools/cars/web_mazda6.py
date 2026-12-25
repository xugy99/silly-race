"""Paint and cabin look of the owner's own web Mazda6 in Unreal: FAW Mazda6 GG 2.3 5AT, 2008. The shape stays the web shape.

Colours follow photos of the real car (docs/credits/mazda6.md): near-black upper dash, warm grey-beige lower half, black lacquer
with a faint brown figure, white italic numerals on charcoal dials, red displays.
"""
import numpy as np
import kit,road_dials as D

ART=kit.ROOT/'GeneratedInput/cars/mazda6/web_art'
WHITE,RED,CHARCOAL=(.93,.94,.95),(.86,.09,.07),(.085,.087,.092)
ITALIC='Arial Italic';SWEEP=(-135,135)                                     # the web needles turn over these angles
DARK,LIGHT=np.array((.028,.0293,.032)),np.array((.54,.495,.432))          # linear: soft black dash, grey-beige lower trim
FRAME=np.array((.052,.053,.056))                                          # window frames and pillars from outside: neutral dark grey
ramp=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))

def lit(name,size,draw,ground=CHARCOAL,alpha=1.,light=.75):
    """A printed face: the picture itself, and the same print on black as its light."""
    day,night=D.Picture(*size,ground,alpha),D.Picture(*size,(0,0,0),alpha);draw(day);draw(night);day.noise(.006)
    return {'color':(1.,1.,1.),'spec':.4,'rough':.55,'emissive':(light,)*3,'maps':{'base':day.save(ART/f'look_{name}.png'),'glow':night.save(ART/f'look_{name}_light.png')}}

def rpm(p):
    c=(512,512);p.arc(c,452,86,135,44,RED);p.scale(c,474,*SWEEP,40,5,62,34,8,4,WHITE);p.numbers(c,344,*SWEEP,'012345678',84,WHITE,ITALIC,1.18);p.text('x1000 r/min',(512,690),42,WHITE,ITALIC,1.1)
def speed(p):
    c=(512,512);p.scale(c,474,*SWEEP,48,4,56,32,8,4,WHITE);p.numbers(c,350,*SWEEP,[str(v) for v in range(0,241,20)],62,WHITE,ITALIC,1.12);p.text('km/h',(512,690),42,WHITE,ITALIC,1.1)
def small(p):
    """Fuel and coolant scales, in the places where the web car has them."""
    for x,low,high,hot in((250,'E','F',0),(666,'C','H',1)):
        c=(x,706);p.scale(c,186,-48,48,6,3,40,24,8,5,WHITE);p.disc(c,24,(.30,.30,.31));p.disc(c,17,(.03,.03,.032))
        for s,side in((low,-1),(high,1)):p.text(s,(x+side*134,430),58,WHITE,ITALIC,1.1)
        if hot:p.arc(c,176,34,49,18,RED)
def gear(p):p.box(6,6,506,246,26,(.30,.018,.014));p.box(6,6,506,246,26,(.42,.05,.04),6)
def display(p):
    """Red display of the centre stack. The game writes the times."""
    p.box(2,2,1022,98,10,(.15,.010,.008))
    for s,x in(('LAP',-6.35),('LAST',-3.55),('BEST',2.05)):p.text(s,((x+7.05)*1024/14.1,52),30,(.95,.12,.09),'Arial Bold')
def climate(kind):
    def draw(p):
        c=(256,256)
        if kind=='temperature':p.arc(c,212,-140,0,26,(.10,.42,.80));p.arc(c,212,0,140,26,RED)
        else:
            p.scale(c,216,-120,120,8 if kind=='mode' else 4,1,20,20,7,7,WHITE)
            if kind=='fan':p.numbers(c,168,-120,120,'01234',46,WHITE,'Arial Bold')
            else:p.arc(c,190,-120,120,5,(.6,.6,.62))
        p.disc(c,128,(.055,.056,.06));p.line((256,150),(256,350),34,(.10,.10,.105));p.line((256,146),(256,196),9,WHITE)
    return lit(kind,(512,512),draw,(.045,.046,.05))
def selector():
    """Satin plate with a black gate; the positions stand in dark oval windows."""
    p,m=D.Picture(512,640,(.72,.72,.73)),D.Picture(512,640,(1.,.34,1.));dark=(.05,.05,.055);matt=(1.,.6,0.)
    for q,c in((p,dark),(m,matt)):q.box(120,30,385,609,16,c);q.box(394,300,476,578,38,c);[q.box(26,y-36,104,y+36,34,c) for y in(84,225,366,508)]
    p.line((150,100),(150,520),26,(0,0,0));p.line((150,520),(310,520),26,(0,0,0));p.line((310,340),(310,520),26,(0,0,0))
    for s,y in zip('PRND',(84,225,366,508)):p.text(s,(65,y),46,WHITE,'Arial Bold')
    for s,y in(('+',345),('M',439),('–',533)):p.text(s,(435,y),46 if s=='M' else 40,WHITE,'Arial Bold')
    return {'color':(1.,1.,1.),'maps':{'base':p.save(ART/'look_selector.png'),'mask':m.save(ART/'look_selector_mask.png')}}
def lacquer():
    """Black lacquer with a faint brown burl below it."""
    n=D.clouds(1024,((5,1.),(11,.7),(23,.5),(61,.3)),7);vein=np.exp(-((n-.5)/.035)**2);cloud=ramp(.5,.72,D.clouds(1024,((4,1.),(9,.6)),3));k=(.75*vein*cloud+.35*cloud*ramp(.45,.6,n))[...,None]
    return D.write(ART/'look_lacquer.png',np.array((.075,.073,.072))+k*np.array((.30,.245,.19)))

def tones(p,uv,rgb):
    """The web shader's split into a dark upper and a light lower cabin, by position, and its grain laid on from outside."""
    ax,y,z=np.abs(p[:,0]),p[:,1],p[:,2];floor=ramp(.325,.35,y)
    light=np.maximum.reduce([(1-ramp(.725,.738,y))*ramp(.135,.16,ax)*(1-ramp(-.41,-.36,z))*floor,ramp(.635,.67,ax)*(1-ramp(.73,.77,y))*floor,ramp(1.055,1.10,y)*ramp(.48,.56,ax),ramp(1.22,1.27,y),ramp(.10,.14,ax)*(1-ramp(.64,.69,ax))*ramp(.40,.45,y)*ramp(-.43,-.38,z)])[:,None]
    q=p.reshape(-1,3,3);n=np.abs(np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0])).argmax(1).repeat(3);flat=np.stack((np.where(n==0,z,p[:,0]),np.where(n==1,z,y)),-1)
    face=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]);face=(face/np.maximum(np.linalg.norm(face,axis=1,keepdims=True),1e-12))[:,0].repeat(3);outside=((face*np.sign(p[:,0])>.3)&(ax>.45)&(y>.76))[:,None]
    return (flat*9).astype(np.float32),(rgb*(DARK*(1-light)+np.where(outside,FRAME,LIGHT)*light)).astype(np.float32)
def unit(n):return n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-9)
def part(e,name):
    """Places and normals of one part of the web body, in car space."""
    g=next(g for g in e.d['nodes'] if g.get('name')=='body');a=e.d['meshes'][next(e.d['nodes'][c]['mesh'] for c in g['children'] if e.d['nodes'][c]['name']==name)]['primitives'][0]['attributes'];return e.array(a['POSITION'])+np.array(g['translation']),e.array(a['NORMAL'])
PANELS=[f'FAW_flush_painted_front_fender_panel_{n}' for n in(32,37)]
def around(e,name,p,n,reach):
    """Normals of the bumper around a filler panel, carried over the panel and its rim, so that both take the same light."""
    P,N=part(e,'Paint_8');N=blended(P,N);q,m=part(e,name);out=unit(m.mean(0));lo,hi=q.min(0),q.max(0);box=lambda v,r:((v>lo-r)&(v<hi+r)).all(1)
    k=box(P,.085)&~box(P,.024)&(N@out>.78);P,N=P[k],N[k];change=np.nonzero(box(p,reach)&(n@out>.70))[0];new=n.copy()
    if len(change):w=((p[change][:,None]-P[None])**2).sum(2)+2e-4;new[change]=unit((N[None]/w[...,None]**1.5).sum(1))
    return new
def blended(p,n):
    """The front and rear corners of the web body have hard shading edges on smooth panels. Blend the normals there; true creases stay."""
    out=n.copy();y,z=p[:,1],p[:,2];rear=(z>1.82)&(y>.49)&(y<.88);front=(z<-1.80)&(y>.28)&(y<.76)
    for side in(-1,1):
        for area in(rear,front):
            k=np.nonzero((p[:,0]*side>.5)&area)[0];q,m=p[k],n[k]
            for i,j in enumerate(k):w=np.exp(-((q-q[i])**2).sum(1)/(2*.022**2))*(m@m[i]>.90);out[j]=unit((m*w[:,None]).sum(0))
    return out
def painted(e,p,n):
    out=blended(p,n)
    for name in PANELS:out=around(e,name,p,out,.022)
    return out
def figure(p,uv,rgb):return (np.stack((p[:,0],p[:,1]-p[:,2]),-1)*2.4).astype(np.float32),rgb

plastic=lambda tone,rough:{'color':tone,'rough':rough,'emissive':None,'maps':{'glow':None}}
LOOKS={
    **{f'web_ffffff_36_58{n}':{'color':(.86,.865,.875),'metal':.88,'rough':.27} for n in('','_2','_3','_4')},      # rims: bright silver lacquer over metal
    '25H_Silver_Contrail_Metallic':{'finish':'paint','color':(.475,.484,.496),'metal':.50,'rough':.36,'coat':None,'flake':.34,'sparkle':.55},
    'Cabin':{'color':(1.27,1.27,1.27),'rough':.62,'emissive':None,'maps':{'normal':ART/'web_6.png'},'normal_scale':(1.3,1.3)},
    'Cloth':{'color':(.60,.545,.475),'rough':.52,'emissive':None,'normal_scale':(1.4,1.4)},
    'Floor':{'color':(3.9,3.3,2.7),'rough':.95},
    'web_c2bdbc_27_4':{'color':(1.,1.,1.),'rough':.16,'metal':0.,'coat':1.,'coat_rough':.03,'maps':{'base':lacquer()}},
    'web_272626_72_0':{'color':(.030,.031,.033),'rough':.55,'emissive':None},'web_151414_74_0':plastic((.012,.0122,.013),.5),'web_242120_74_0':plastic((.017,.0172,.018),.42),
    'web_d2c7bc_81_0':{'color':(.80,.82,.84),'rough':.55,'emissive':None},
    'web_393532_74_0':plastic((.032,.0325,.034),.38),'web_252527_43_0':plastic((.020,.0205,.022),.45),
    'web_a6a19b_38_62':{'color':(.60,.60,.59),'rough':.30,'metal':.95},'web_b7b4ae_39_53':{'color':(.60,.605,.61),'rough':.26,'metal':.95},'web_bfc0bf_32_37':{'color':(.64,.645,.65),'rough':.24,'metal':.9},
    'web_a4a6a7_51_46':selector(),
    'Lens':{'color':(.05,.053,.056),'opacity':.10},'web_a7b5b3_14_8':{'color':(.03,.034,.034)},           # clear covers: a light tint looks milky in the sun
    'web_ffffff_100_0':{'finish':'glass','color':(.02,.02,.022),'rough':.03,'opacity':.03,'emissive':None,'blend':None,'cutout':None,'maps':{'base':None,'glow':None}},
    'web_ffffff_100_0_2':lit('rpm',(1024,1024),rpm),'web_ffffff_100_0_3':lit('speed',(1024,1024),speed),'web_ffffff_100_0_4':lit('gear',(512,252),gear,(.05,.05,.053)),
    'web_ffffff_100_0_5':{**lit('small',(1024,1024),small),'blend':None,'cutout':None},'web_ffffff_100_0_6':{**lit('display',(1024,100),display,(.02,.012,.012)),'blend':None,'cutout':None},
    'web_ffffff_100_0_23':climate('temperature'),'web_ffffff_100_0_24':climate('fan'),'web_ffffff_100_0_25':climate('mode'),
    'web_ff4326_100_0':{'color':(.75,.03,.02),'emissive':(.62,.035,.02)}}
NORMALS={'Paint_8':painted,**{name:lambda e,p,n,name=name:around(e,name,p,n,.01) for name in PANELS}}
CORNERS={'Cabin':tones,'web_c2bdbc_27_4':figure}
live=lambda shows,x,up,ahead,pitch,size:{'shows':shows,'at':[round(ahead-.08,3),x,up+.02],'pitch':pitch,'yaw':0.,'size':size,'on_wheel':False}
RIG={'readouts':[live('gear',-38.5,87.77,62.93,10.9,1.25),live('lap',-4.95,88.27,65.11,12.6,.95),live('last',-.95,88.27,65.11,12.6,.95),live('best',4.75,88.27,65.11,12.6,.95)]}
