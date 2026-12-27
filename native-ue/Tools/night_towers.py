"""Kit of city buildings with real facade depth. Front is +X, origin at street level in the middle of the footprint."""
import math,random
from night_mesh import Parts,Wall
from night_signs import blade_cell,fascia_cell,screen_cell

OFFICE,HOME,SHOP,LOBBY=0.,1.,2.,3.          # room kinds in M_Room
UP=lambda z,poly:[(x,y,z) for x,y in poly]

def rect(w,d):return [(-d/2,-w/2),(d/2,-w/2),(d/2,w/2),(-d/2,w/2)]          # w along the street, d away from it
def chamfer(w,d,c):
    x,y=d/2,w/2;return [(-x+c,-y),(x-c,-y),(x,-y+c),(x,y-c),(x-c,y),(-x+c,y),(-x,y-c),(-x,-y+c)]
def round_(r,n):return [(r*math.cos(math.tau*(i+.5)/n),r*math.sin(math.tau*(i+.5)/n)) for i in range(n)]
def scaled(poly,k):return [(x*k,y*k) for x,y in poly]

def walls(p,poly):
    for a,b in zip(poly,poly[1:]+poly[:1]):
        l=math.dist(a,b);t=((b[0]-a[0])/l,(b[1]-a[1])/l);n=(t[1],-t[0]);w=Wall(p,n,a[0]*n[0]+a[1]*n[1]);u=a[0]*w.t[0]+a[1]*w.t[1];yield w,u,u+l

def cap(p,slot,poly,z):
    m=p(slot);ids=[m.v((x,y,z),(x,y),*(((0.,0.),)*p.extra)) for x,y in poly]
    for i in range(1,len(ids)-1):m.tr.extend((ids[0],ids[i],ids[i+1]))

def reach(w,o):
    """Extra length of a ledge at the corners: only one of two meeting sides fills the corner."""
    return o if abs(w.n[0])>.99 else 0.

def parapet(p,slot,poly,z,rise=1.1,lip=.12):
    for w,a,b in walls(p,poly):
        e=reach(w,lip)
        w.block(slot,a,b,z,z+rise,-.3,0,False);w.block(slot,a-e,b+e,z+rise-.16,z+rise+.02,-.36,lip)
        q=w.at;p.face(slot,(q(b,z,-.3),q(a,z,-.3),q(a,z+rise,-.3),q(b,z+rise,-.3)))

# Upper floors -------------------------------------------------------------------------------------------------

def punched(w,a,b,z,floors,fh,bay,wall,rng,kind=HOME,wide=.56,tall=.60,sill=.24,deep=.28,trim=None):
    """Masonry with cut-in windows, frames, sills and lintels."""
    n=max(1,round((b-a)/bay));s=(b-a)/n;trim=trim or wall;ww=s*wide;hh=fh*tall
    for f in range(floors+1):
        low=z if f==0 else z+(f-1)*fh+sill*fh+hh;high=z+floors*fh if f==floors else z+f*fh+sill*fh;w.rect(wall,a,b,low,high)
    for f in range(floors):
        z0=z+(f+sill)*fh;z1=z0+hh;edge=a
        for k in range(n):
            u0=a+k*s+(s-ww)/2;u1=u0+ww;w.rect(wall,edge,u0,z0,z1);edge=u1;w.reveal(trim,u0,u1,z0,z1,deep);w.glass(u0,u1,z0,z1,-deep,(s,fh),(a,z),kind,rng.random())
            m=(u0+u1)/2;w.block('Frame',m-.035,m+.035,z0,z1,-deep,-deep+.06,caps=False);w.block('Frame',u0,u1,z0+hh*.70,z0+hh*.70+.06,-deep,-deep+.055,False)
            for e in (u0,u1-.06):w.block('Frame',e,e+.06,z0,z1,-deep,-deep+.07,caps=False)
            w.block(trim,u0-.1,u1+.1,z0-.13,z0,0,.13);w.block(trim,u0-.06,u1+.06,z1,z1+.2,0,.06)
        w.rect(wall,edge,b,z0,z1)

def curtain(w,a,b,z,floors,fh,bay,rng,fin=.2,spandrel=.85,kind=OFFICE,slot='Fin',every=1):
    """Glass office wall: panes, opaque floor bands, slim transoms and vertical fins."""
    n=max(1,round((b-a)/bay));s=(b-a)/n;top=z+floors*fh
    for f in range(floors):
        y=z+f*fh;w.rect('Spandrel',a,b,y,y+spandrel);w.block('Frame',a,b,y+spandrel-.04,y+spandrel+.04,0,.05,False);w.glass(a,b,y+spandrel,y+fh,-.02,(s*2,fh),(a,z),kind,rng.random())
        w.block('Frame',a,b,y+spandrel+(fh-spandrel)*.72,y+spandrel+(fh-spandrel)*.72+.05,0,.04,False)
    for k in range(n+1):
        u=a+k*s;t=fin if k%every==0 else .06;w.block(slot if k%every==0 else 'Frame',u-.045,u+.045,z,top,-.03,t,caps=False)

def ribbon(w,a,b,z,floors,fh,bay,wall,rng,out=.35):
    """Projecting solid bands with continuous windows between them."""
    n=max(1,round((b-a)/bay));s=(b-a)/n
    for f in range(floors+1):
        y=z+f*fh;w.block(wall,a,b,y-.25 if f else y,min(y+1.05,z+floors*fh+.2),-.05,out)
    for f in range(floors):
        y=z+f*fh;w.glass(a,b,y+1.05,y+fh-.25,-.12,(s*2,fh),(a,z),OFFICE,rng.random())
        for k in range(n*2+1):u=a+k*s/2;w.block('Frame',u-.035,u+.035,y+1.05,y+fh-.25,-.12,.0,caps=False)

def balconies(w,a,b,z,floors,fh,bay,wall,rng,deep=1.5):
    """Hotel or flats: floor slabs, glass balustrades, party walls, chairs and air units."""
    n=max(1,round((b-a)/bay));s=(b-a)/n
    for f in range(floors):
        y=z+f*fh;w.block('Slab',a,b,y-.2,y,-.1,deep);w.glass(a,b,y,y+fh-.2,-.1,(s,fh),(a,z),HOME,rng.random())
        w.block('Balustrade',a+.05,b-.05,y+.08,y+1.02,deep-.08,deep-.04);w.block('Rail',a,b,y+1.02,y+1.08,deep-.1,deep-.02)
        w.block('LampWarm',a+.4,b-.4,y+fh-.235,y+fh-.2,.02,.07,False) if f%3==1 and rng.random()<.4 else None
        for k in range(n):
            u=a+k*s
            for q in (.33,.66):w.block('Frame',u+s*q-.03,u+s*q+.03,y,y+fh-.2,-.1,-.03,caps=False)
            if rng.random()<.35:
                x=u+s*rng.uniform(.2,.7);w.block('Duct',x,x+.85,y+.05,y+.7,.05,.4)
            elif rng.random()<.5:x=u+s*rng.uniform(.2,.7);w.block('Seat',x,x+.6,y+.02,y+.45,.5,1.1);w.block('Seat',x,x+.6,y+.45,y+.9,.5,.58)
    for k in range(n+1):u=a+k*s;w.block(wall,min(max(u-.11,a),b-.22),min(max(u-.11,a),b-.22)+.22,z,z+floors*fh,-.1,deep if k%2==0 else .25,caps=False)

# Street level -------------------------------------------------------------------------------------------------

def shops(w,a,b,h,wall,rng,bay=7.,neon=False):
    """Row of shop fronts with glazing bars, doors, lit fascias, awnings, downlights and blade signs."""
    n=max(1,round((b-a)/bay));s=(b-a)/n
    for k in range(n):
        u0=a+k*s;u1=u0+s;x0=u0+.35;x1=u1-.35;top=h-1.25;side=rng.random()<.5;door=(x0+.2,x0+1.4) if side else (x1-1.4,x1-.2);sign=rng.randrange(32);seed=rng.random()
        for e in ((u0,x0),(x1,u1)):w.block(wall,*e,0,h,-.4,.12,caps=False);w.block(wall,e[0],e[1],0,.5,0,.2)
        w.rect(wall,x0,x1,top,h);w.reveal('Frame',x0,x1,0,top,.35);w.block('Stall',x0,x1,0,.45,-.35,-.22,False)
        w.glass(x0,x1,.03,top,-.34,(s,h),(u0,0),SHOP,seed);bars=max(2,round((x1-x0)/1.7))
        for j in range(bars+1):u=x0+(x1-x0)*j/bars;w.block('Frame',u-.035,u+.035,0,top,-.34,-.24,caps=False)
        w.block('Frame',x0,x1,2.45,2.53,-.34,-.24,False);w.block('Frame',door[0],door[1],0,.18,-.34,-.2);w.block('Rail',door[0]+.12,door[0]+.16,.8,1.7,-.24,-.16)
        bright=rng.uniform(.6,1.3);w.block('Frame',x0-.05,x1+.05,top+.12,h-.12,0,.16)
        room=min((x1-x0)-.1,8*(h-top-.42));m=(x0+x1)/2;w.sign('SignLight',m-room/2,m+room/2,top+.2,h-.2,.17,fascia_cell(sign),(bright,0.))
        w.block('LampWarm',x0+.1,x1-.1,top-.02,top+.02,-.2,-.12,False)
        if rng.random()<.42:awning(w,x0,x1,top+.05,rng)
        if rng.random()<(.75 if neon else .3):blade(w,u0+.2 if side else u1-.2,h+.3,rng)

def awning(w,a,b,z,rng):
    out=rng.uniform(1.1,1.6);drop=.55;A=w.at;c=(rng.randrange(6)/6.,0.);w.p.face('Awning',(A(a,z-drop,out),A(b,z-drop,out),A(b,z,.05),A(a,z,.05)),((a,0),(b,0),(b,1),(a,1)),c)
    w.p.face('Awning',(A(b,z-drop-.01,out),A(a,z-drop-.01,out),A(a,z-.01,.05),A(b,z-.01,.05)),((b,0),(a,0),(a,1),(b,1)),c)
    w.rect('Awning',a,b,z-drop-.28,z-drop,out,((a,0),(b,0),(b,.3),(a,.3)),c);w.block('Rail',a,b,z-drop-.02,z-drop+.02,out-.04,out,True)

def blade(w,u,z,rng,height=None,cell=None):
    """Lit sign standing out from the wall, readable from both directions."""
    h=height or rng.uniform(3.2,5.6);d=h/4;c=blade_cell(rng.randrange(16) if cell is None else cell);A=w.at;x0,y0,x1,y1=c;b=(rng.uniform(.8,1.5),0.);t=.11
    w.p.face('SignLight',(A(u+t,z,.35+d),A(u+t,z,.35),A(u+t,z+h,.35),A(u+t,z+h,.35+d)),((x1,y1),(x0,y1),(x0,y0),(x1,y0)),b)
    w.p.face('SignLight',(A(u-t,z,.35),A(u-t,z,.35+d),A(u-t,z+h,.35+d),A(u-t,z+h,.35)),((x1,y1),(x0,y1),(x0,y0),(x1,y0)),b)
    w.block('Frame',u-t+.01,u+t-.01,z-.05,z+h+.05,.33,.37+d)
    for q in (.15,.85):w.block('Frame',u-.03,u+.03,z+h*q,z+h*q+.06,0,.36)

def lobby(w,a,b,h,rng,bay=4.5,canopy=False):
    n=max(1,round((b-a)/bay));s=(b-a)/n;w.glass(a,b,.05,h-.5,-1.4,(s*2,h),(a,0),LOBBY,rng.random());w.rect('Slab',a,b,h-.5,h);A=w.at
    w.p.face('Slab',(A(a,h-.5,-1.4),A(b,h-.5,-1.4),A(b,h-.5,0),A(a,h-.5,0)))
    for k in range(n+1):u=min(max(a+k*s,a+.35),b-.35);w.block('Fin',u-.32,u+.32,0,h-.5,-.7,-.05);w.block('Frame',u-.04,u+.04,0,h-.5,-1.4,-1.28,caps=False)
    w.block('LampWarm',a+.4,b-.4,h-.53,h-.5,-1.1,-.95,False)
    if canopy:m=(a+b)/2;w.block('Fin',m-5,m+5,h-1.5,h-1.15,-.1,3.4);w.block('LampWarm',m-4.7,m+4.7,h-1.54,h-1.5,.4,3.2);w.sign('SignLight',m-4,m+4,h-1.05,h-.05,3.2,fascia_cell(rng.choice((15,21,31))),(1.2,0.));w.block('Frame',m-4,m+4,h-1.05,h-.05,3.0,3.19)

# Roofs --------------------------------------------------------------------------------------------------------

def plant(p,w,d,z,rng,tall=False):
    """Stair core, air handlers, ducts, fans, tank and mast."""
    p.box('PanelDark',(-d*.18,-w*.22,z),(d*.16,w*.02,z+3.4));p.box('Slab',(-d*.18-.15,-w*.22-.15,z+3.4),(d*.16+.15,w*.02+.15,z+3.55),'z');p.box('LampWarm',(d*.16,-w*.12,z+2.35),(d*.16+.08,-w*.12+.3,z+2.5))
    for k in range(3):
        y=w*(.12+.1*k);x=-d*.25+k*.6;p.box('Duct',(x,y,z+.35),(x+3.,y+1.7,z+2.1));p.box('Frame',(x+.1,y-.02,z+.6),(x+2.9,y+.0,z+1.9),'Y');p.lathe('Frame',[(.62,z+2.1),(.62,z+2.32),(.5,z+2.32),(.5,z+2.15),(0,z+2.15)],14,(x+.8,y+.85));p.lathe('Frame',[(.62,z+2.1),(.62,z+2.32),(.5,z+2.32),(.5,z+2.15),(0,z+2.15)],14,(x+2.2,y+.85))
        for q in (.2,2.6):p.box('Frame',(x+q,y+.1,z),(x+q+.15,y+1.6,z+.35))
    p.path('Duct',[(d*.1,w*.1,z+.6),(d*.1,w*.36,z+.6),(-d*.2,w*.36,z+.6)],.3,10)
    if rng.random()<.6 and not tall:
        c=(d*.22,-w*.34);p.lathe('Timber',[(1.5,z+1.8),(1.55,z+4.6)],18,c);p.lathe('Frame',[(1.65,z+4.6),(0,z+5.5)],18,c)
        for q in range(4):x=c[0]+1.1*math.cos(q*math.pi/2+.8);y=c[1]+1.1*math.sin(q*math.pi/2+.8);p.tube('Frame',(x,y,z),(x,y,z+1.8),.07,.07,6)
    if tall:
        p.lattice('Frame',(-d*.05,-w*.1,z+3.5),(-d*.05,-w*.1,z+17),.28,1.2,.04,.022)
        for h in (10,17.2):p.box('Beacon',(-d*.05-.22,-w*.1-.22,z+h),(-d*.05+.22,-w*.1+.22,z+h+.5))
        p.box('Fin',(d*.2,w*.2,z+1.),(d*.2+1.4,w*.2+5.,z+1.5));p.tube('Fin',(d*.2+.7,w*.2+1,z+1.5),(d*.2+.7,w*.2+1,z+4),.25,.2,8);p.tube('Fin',(d*.2+.7,w*.2+1,z+3.6),(d*.5+2.,w*.2+4,z+4.2),.18,.1,8)

def crown(p,poly,z,rise,rng,slot='NeonStrip'):
    """Screen wall around the roof plant with a line of light."""
    for w,a,b in walls(p,poly):
        n=max(1,round((b-a)/1.6))
        for k in range(n+1):u=a+(b-a)*k/n;w.block('Fin',u-.07,u+.07,z,z+rise,-.25,.05)
        w.block('Fin',a,b,z+rise-.2,z+rise,-.3,.1);w.block(slot,a,b,z+.15,z+.4,-.28,-.12,True,True,(rng.random(),1.))

def cornice(p,slot,poly,z,deep=.6):
    for w,a,b in walls(p,poly):
        for h,o in ((0,.18),(.28,.36),(.55,deep)):e=reach(w,o);w.block(slot,a-e,b+e,z+h,z+h+.3,-.05,o)
        n=max(1,round((b-a)/1.1))
        for k in range(n):u=a+(b-a)*(k+.5)/n;w.block(slot,u-.12,u+.12,z-.35,z+.28,0,.32)

def escape(p,w,u,z,floors,fh):
    """Steel fire escape: landings, rails and stairs on the street side."""
    for f in range(floors):
        y=z+f*fh+.2;w.block('Frame',u,u+3.4,y,y+.07,.05,1.15)
        for h in (.5,1.):w.block('Frame',u,u+3.4,y+h,y+h+.04,1.1,1.15)
        for k in range(9):w.block('Frame',u+k*.42,u+k*.42+.03,y,y+1.,1.1,1.14,caps=False)
        if f+1<floors:
            for o in (.35,.95):p.tube('Frame',w.at(u+.4,y,o),w.at(u+3.,y+fh,o),.04,.04,5)
            for k in range(9):q=(k+.5)/9;w.block('Frame',u+.3+2.6*q,u+.55+2.6*q,y+fh*q,y+fh*q+.03,.35,.95)

# Kit ----------------------------------------------------------------------------------------------------------

def block(g,name,w,d,floors,fh,style,wall,seed,ground=4.8,bay=3.2,poly=None,tiers=(),front=shops,neon=False,top='plant',lines=False):
    """One building. tiers: (floor, scale) set-backs. Returns (footprint width, depth, height)."""
    p=Parts(g,name,2);rng=random.Random(seed);poly=poly or rect(w,d);trim='StoneWarm' if wall in ('Brick','Plaster') else wall
    for q,a,b in walls(p,poly):
        if b-a<3:q.block(wall if style!='curtain' else 'Fin',a,b,0,ground,-.3,0);continue
        front(q,a,b,ground,wall,rng,neon=neon) if front is shops else lobby(q,a,b,ground,rng,canopy=q.n[0]>.9)
        e=reach(q,.25);q.block(trim if style!='curtain' else 'Fin',a-e,b+e,ground,ground+.35,-.2,.25)
    z=ground+.35;levels=[(0,1.),*tiers,(floors,None)]
    for (f0,k),(f1,_) in zip(levels,levels[1:]):
        shape=scaled(poly,k)
        for q,a,b in walls(p,shape):
            n=f1-f0
            if style=='punched':punched(q,a,b,z,n,fh,bay,wall,rng,trim=trim)
            elif style=='curtain':curtain(q,a,b,z,n,fh,bay,rng,every=2 if lines else 1)
            elif style=='ribbon':ribbon(q,a,b,z,n,fh,bay,wall,rng)
            elif style=='deco':
                punched(q,a,b,z,n,fh,bay,wall,rng,OFFICE,.46,.74,.14,.4);c=max(1,round((b-a)/bay))
                for j in range(c+1):u=a+(b-a)*j/c;q.block(wall,max(a,u-.32),min(b,u+.32),z,z+n*fh+1.6,0,.42)
            elif style=='balcony':(balconies if abs(q.n[0])>.5 else punched)(q,a,b,z,n,fh,bay if abs(q.n[0])>.5 else 5.,wall,rng)
            if lines and abs(q.n[0])+abs(q.n[1])>.99 and b-a>3:
                for u in (a+.3,b-.3):q.block('NeonStrip',u-.09,u+.09,z,z+n*fh,.2,.3,True,True,(.5 if lines is True else lines,2.))
        z+=(f1-f0)*fh;cap(p,'RoofDeck',shape,z);parapet(p,wall if style!='curtain' else 'Fin',shape,z)
    last=scaled(poly,levels[-2][1])
    if top=='crown':crown(p,scaled(last,.86),z,5.5,rng)
    if top=='cornice':cornice(p,trim,last,z-.4)
    if top=='spire':
        for k,(s,h) in enumerate(((.62,6.),(.4,6.),(.2,5.))):
            shape=scaled(last,s)
            for q,a,b in walls(p,shape):q.block(wall if style!='curtain' else 'Fin',a,b,z,z+h,-.4,0,False);q.block('NeonStrip',a,b,z+h-.3,z+h-.1,0,.12,True,True,(.13,1.5))
            z+=h;cap(p,'RoofDeck',shape,z)
        p.tube('Fin',(0,0,z),(0,0,z+24),.5,.08,10);p.box('Beacon',(-.25,-.25,z+24),(.25,.25,z+24.6));z+=24
    else:plant(p,w*levels[-2][1]*.8,d*levels[-2][1]*.8,z,rng,floors*fh>74)
    return p,(w,d,z)

def parking(g,name,w,d,decks,seed):
    """Open car park: slabs, columns, lit ceilings and ramps."""
    p=Parts(g,name,2);rng=random.Random(seed);fh=3.1
    for q,a,b in walls(p,rect(w,d)):
        shops(q,a,b,4.6,'Slab',rng) if q.n[0]>.9 else q.rect('Slab',a,b,0,4.6)
        for f in range(decks):
            z=4.6+f*fh;q.block('Slab',a,b,z,z+1.05,-.2,.0);q.block('Rail',a,b,z+1.25,z+1.3,-.1,-.05)
            for k in range(round((b-a)/6)+1):u=min(max(a+k*6,a+.3),b-.3);q.block('Slab',u-.3,u+.3,z+1.05,z+fh,-.8,-.2,caps=False)
        q.block('Slab',a,b,4.6+decks*fh,4.6+decks*fh+1.1,-.2,0);u=a+4;blade(q,u,8,rng,9,11) if q.n[0]>.9 else None
    for f in range(decks):
        z=4.6+f*fh;p.box('Slab',(-d/2+.25,-w/2+.25,z-.12),(d/2-.25,w/2-.25,z+.12),'xXyY')
        for k in range(int(w/5)):
            for x in (-d*.28,d*.28):p.box('LampCool',(x-.8,-w/2+2+k*5,z+fh-.2),(x+.8,-w/2+2.12+k*5,z+fh-.13))
        for k in range(int(w/3)):
            if rng.random()<.62:parked(p,d*.5-3.2,-w/2+2+k*3,z+.12,rng)
        p.box('Slab',(-d*.1,-w*.3,z),(d*.1,w*.3,z+fh))
    p.box('Slab',(-d/2+.25,-w/2+.25,4.6+decks*fh-.12),(d/2-.25,w/2-.25,4.6+decks*fh+.05),'xXyY');return p,(w,d,4.6+decks*fh)

def parked(p,x,y,z,rng):
    """Simple parked car body, only seen between car-park slabs."""
    c=(rng.randrange(6)/6.,1.);side=[(-2.1,.3),(-2.15,.75),(-1.5,.9),(-.8,1.4),(.7,1.42),(1.5,.95),(2.1,.85),(2.2,.35)]
    for a,b in zip(side,side[1:]):p.face('CarPaint',((x+b[0],y-.85,z+b[1]),(x+b[0],y+.85,z+b[1]),(x+a[0],y+.85,z+a[1]),(x+a[0],y-.85,z+a[1])),None,c)
    for s in (-1,1):
        for a,b in zip(side[1:-1],side[2:]):
            q=[(x+a[0],y+s*.85,z+.3),(x+b[0],y+s*.85,z+.3),(x+b[0],y+s*.85,z+b[1]),(x+a[0],y+s*.85,z+a[1])];p.face('CarPaint',q if s<0 else q[::-1],None,c)

def shophouses(g,name,units,seed):
    """Row of narrow three-storey houses with shutters, arcades and different colours."""
    p=Parts(g,name,2);rng=random.Random(seed);w,d,fh=6.2,14.,3.7
    for n in range(units):
        y0=(n-units/2)*w;high=2+rng.randrange(2);colour=((rng.randrange(7)+.5)/7.,0.);z=4.4;poly=[(-d/2,y0),(d/2,y0),(d/2,y0+w),(-d/2,y0+w)]
        for q,a,b in walls(p,poly):
            if q.n[0]<.9:q.rect('Plaster',a,b,0,z+high*fh+.8,0.,None,colour);continue
            shops(q,a,b,4.4,'Plaster',rng,neon=True)
            for f in range(high):
                y=z+f*fh;q.rect('Stucco',a,b,y,y+.7,0.,None,colour);q.rect('Stucco',a,b,y+3.,y+fh,0.,None,colour);s=(b-a)/3;q.block('PlasterTrim',a,b,y-.05,y+.12,0,.2)
                for k in range(3):
                    u0=a+k*s+.42;u1=a+(k+1)*s-.42;e0=a+k*s;q.rect('Stucco',e0,u0,y+.7,y+3.,0.,None,colour);q.rect('Stucco',u1,e0+s,y+.7,y+3.,0.,None,colour);q.reveal('PlasterTrim',u0,u1,y+.7,y+3.,.22);q.glass(u0,u1,y+.7,y+3.,-.22,(s,fh),(a,z),HOME,rng.random())
                    m=(u0+u1)/2;q.block('Frame',m-.03,m+.03,y+.7,y+3.,-.22,-.15,caps=False);q.block('PlasterTrim',u0-.08,u1+.08,y+3.,y+3.18,0,.12)
                    for e in (u0-.4,u1+.02):
                        q.block('Shutter',e,e+.38,y+.72,y+2.98,0,.05,True,True,colour)
                        for j in range(14):q.block('Shutter',e+.05,e+.33,y+.85+j*.15,y+.92+j*.15,.05,.075,False,True,colour)
            top=z+high*fh;q.rect('Stucco',a,b,top,top+.8,0.,None,colour);q.block('PlasterTrim',a,b,top+.75,top+1.,-.2,.3)
            for k in range(8):q.block('PlasterTrim',a+.3+k*.72,a+.5+k*.72,top+.4,top+.75,0,.18)
        cap(p,'RoofDeck',poly,z+high*fh+.3);p.box('Duct',(-1,y0+2,z+high*fh+.3),(1,y0+3.4,z+high*fh+1.6))
    return p,(units*w,d,4.4+3*fh)

def screen_block(g,name,w,d,floors,seed,cells=(1,3)):
    """Media building: glass box behind video walls on the street and side fronts."""
    p,size=block(g,name,w,d,floors,4.,'curtain','PanelDark',seed,5.2,3.,front=shops,neon=True,top='crown');h=floors*4
    for q,a,b in walls(p,rect(w,d)):
        if q.n[0]<-.5:continue
        wide=(b-a)*.82;high=min(wide/2,h*.8);wide=high*2;m=(a+b)/2;z=6.4+(h-high)*.45;q.block('Frame',m-wide/2-.3,m+wide/2+.3,z-.3,z+high+.3,.1,.7);q.sign('Screen',m-wide/2,m+wide/2,z,z+high,.72,screen_cell(cells[0] if q.n[0]>.5 else cells[1]),(1.,0.))
    return p,size

def wheel(g,name,radius=62.):
    """Observation wheel for the skyline."""
    p=Parts(g,name,2);n=56;at=lambda t,r,x:(x,r*math.sin(t),radius+14+r*math.cos(t))
    for x in (-2.,2.):
        for r in (radius,radius-3.2):
            for i in range(n):p.tube('NeonStrip' if r==radius else 'Fin',at(math.tau*i/n,r,x),at(math.tau*(i+1)/n,r,x),.28,.28,6,(.62,1.6))
        for i in range(n):p.tube('Fin',at(math.tau*i/n,radius,x),at(math.tau*(i+.5)/n,radius-3.2,x),.1,.1,5);p.tube('Fin',at(math.tau*(i+.5)/n,radius-3.2,x),at(math.tau*(i+1)/n,radius,x),.1,.1,5)
    for i in range(28):
        t=math.tau*i/28;p.tube('StayWire',at(t,radius-3.2,0),at(0,0,2.*(-1)**i),.05,.05,4);c=at(t,radius+3.,0);p.tube('PanelWhite',(-3.4,c[1],c[2]),(3.4,c[1],c[2]),1.7,1.7,12);p.tube('LampWarm',(-3.,c[1],c[2]+.2),(3.,c[1],c[2]+.2),1.72,1.72,12)
    p.tube('Fin',(-4.5,0,radius+14),(4.5,0,radius+14),2.2,2.2,20)
    for s in (-1,1):
        for y in (-26,26):p.tube('PanelWhite',(s*16,y,0),(s*4,0,radius+14),1.3,.8,14)
    p.box('Slab',(-22,-40,0),(22,40,5));p.box('LampWarm',(22,-38,3.2),(22.1,38,3.6));return p,(80,44,2*radius+17)

def kit(g,neon=False):
    """name -> (Parts, (width, depth, height)); emitted into the course file as Kit_<name>."""
    B=lambda name,*a,**k:block(g,'Kit_'+name,*a,**k);tint=.86 if neon else .56
    made=dict(GlassA=B('GlassA',30,30,33,3.9,'curtain','PanelDark',1,7.,3.,chamfer(30,30,5),((26,.88),),lobby,top='crown',lines=tint if neon else False),
        GlassB=B('GlassB',38,24,23,3.9,'curtain','PanelDark',2,7.,3.2,tiers=((15,.8),),front=lobby,top='crown'),
        GlassC=B('GlassC',28,28,46,3.9,'curtain','PanelDark',3,8.,2.8,round_(14.5,12),((38,.84),),lobby,top='spire'),
        Deco=B('Deco',30,30,30,3.7,'deco','StoneWarm',4,6.5,3.3,tiers=((14,.82),(23,.62)),front=lobby,top='spire'),
        Hotel=B('Hotel',46,17,20,3.3,'balcony','PanelWhite',5,6.,4.2,front=lobby,top='crown'),
        Ribbon=B('Ribbon',40,22,13,3.8,'ribbon','StoneGrey',6,5.2,3.4),
        Flats=B('Flats',24,18,16,3.2,'punched','ConcreteWall',7,4.8,3.4),
        BrickA=B('BrickA',22,16,6,3.6,'punched','Brick',8,4.9,2.75,top='cornice'),
        BrickB=B('BrickB',18,16,5,3.7,'punched','Plaster',9,4.7,3.,top='cornice',neon=True),
        Stone=B('Stone',30,18,8,3.9,'deco','StoneWarm',10,5.6,3.3,top='cornice'),
        Offices=B('Offices',32,20,9,3.8,'curtain','PanelDark',11,5.4,3.2,top='crown',neon=neon),
        Parking=parking(g,'Kit_Parking',38,18,6,12),Houses=shophouses(g,'Kit_Houses',4,13),ScreenA=screen_block(g,'Kit_ScreenA',30,20,8,14,(1,11)),ScreenB=screen_block(g,'Kit_ScreenB',24,18,10,15,(7,3) if neon else (0,14)),Wheel=wheel(g,'Kit_Wheel'))
    p=made['BrickA'][0];front=next(q for q,_,_ in walls(p,rect(22,16)) if q.n[0]>.9);escape(p,front,-1.7,5.2,6,3.6)
    return made
