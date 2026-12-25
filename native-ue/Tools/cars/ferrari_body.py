"""Shape of the Ferrari GT: curved limits (top, side, nose, tail), a visor cabin on top, and everything cut out of it.

Fields are in metres, negative inside, for the left half (Y >= 0). Borders are used by paint_split and as cuts.
"""
import numpy as np
from open_wheel_field import *

FRONT,REAR=1.31,-1.29;ARCH=((FRONT,.35,.388),(REAR,.36,.400))
def fair(points,width=.09):
    """Curve through the points with its bends evened out over `width` metres, so reflections run without a wobble."""
    f=curve_of(points);a,b=min(p[0] for p in points),max(p[0] for p in points);x=np.arange(a-.6,b+.6,.01);t=np.arange(-40,41)*.01;w=np.exp(-.5*(t/width)**2);y=np.convolve(np.pad(f(x.astype(np.float32)).astype(np.float64),40,'edge'),w/w.sum(),'valid')
    return lambda q:_spline(x,y,q)
def _spline(x,y,q):
    """Cubic B-spline over even samples: no jumps in the curvature."""
    u=np.clip((q-x[0])/.01,1,len(x)-3.001);i=u.astype(np.int32);t=u-i;return (((1-t)**3*y[i-1]+(3*t**3-6*t*t+4)*y[i]+(-3*t**3+3*t*t+3*t+1)*y[i+1]+t**3*y[i+2])/6).astype(np.float32)
C=fair
def pos(v,k=.03):
    """max(v, 0) with a soft start."""
    return (v+np.sqrt(v*v+k*k))*.5
def blend(a,b,k):
    """Union with a fillet that also starts and ends without a jump in curvature."""
    h=np.maximum(k-np.abs(a-b),0)/k;return np.minimum(a,b)-h*h*h*k/6
def smooth(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)

CENTRE=C([(2.34,.375),(2.26,.440),(2.16,.498),(2.02,.556),(1.80,.624),(1.50,.698),(1.20,.758),(.95,.800),(.70,.826),(.20,.846),(-.40,.862),(-1.0,.886),(-1.6,.890),(-2.0,.876),(-2.32,.856)])
FENDER=C([(2.20,0),(2.0,.016),(1.75,.066),(1.45,.114),(1.22,.116),(.95,.082),(.65,.028),(.35,0)])
HAUNCH=C([(-.26,0),(-.46,.034),(-.66,.082),(-.90,.106),(-1.15,.112),(-1.35,.104),(-1.65,.072),(-2.0,.026),(-2.28,0)])
PLAN=C([(2.32,.905),(1.31,.955),(.25,.902),(-1.30,.980),(-2.32,.915)],.14)
EDGE=C([(1.70,.655),(.80,.668),(-.40,.712),(-1.30,.800)],.14)          # height of the shoulder edge
LEAN=C([(2.0,.22),(1.31,.44),(.75,.80),(-.45,.90),(-1.0,.60),(-2.0,.24)],.12)  # how fast the body turns in above it

def crest(x,y):
    """Two soft folds on the bonnet that run from the windscreen towards the badge."""
    return .007*smooth(2.18,1.70,x)*smooth(.78,1.20,x)*np.exp(-((y-.22-.20*np.clip(1.95-x,0,1.2))/.085)**2)
def top(x,y):return crest(x,y)+CENTRE(x)+FENDER(x)*np.exp(-((y-.755)/.165)**2)+HAUNCH(x)*np.exp(-((y-.80)/.205)**2)-.024*(y/.9)**2-.40*pos(y-.60)**2*smooth(1.6,2.1,x)
CREASE=C([(1.2,.375),(.80,.400),(-.60,.485),(-1.1,.520)],.14)     # height of the fold in the door
def hollow(x,z):
    """Depth of the door below the shoulder: deepest at the fold, back to nothing just above the sill."""
    up=(EDGE(x)-z)/(EDGE(x)-CREASE(x));low=(z-CREASE(x))/.150+1;d=np.minimum(up,low)
    return .024*smooth(1.02,.62,x)*smooth(-1.02,-.62,x)*(pos(d,.03)-pos(d-1,.03))
def side(x,z):
    """A crisp shoulder edge from the front arch into the haunch, a door that sinks in to a crease below it, then the sill."""
    return PLAN(x)-hollow(x,z)-.045*pos(z-.44,.10)-LEAN(x)*pos(z-EDGE(x),.006)-.70*pos(.40-z,.06)**2
def nose(y,z):
    # The bumper leans back above and below the leading edge, and its corners sweep far round.
    return 2.2825-.050*(y/.5)**2-1.22*pos(y-.46)**2-.50*pos(z-.415,.05)-.50*pos(.24-z,.03)
def tail(y,z):
    # A concave panel under a sharp upper lip, above a full bumper.
    return -2.2825+.026*(y/.5)**2+.60*pos(y-.56)**2+.050*np.exp(-((z-.655)/.075)**2)+.46*pos(.44-z,.05)+.8*np.maximum(z-.850,0)

def lower(X,Y,Z):
    f=blend(-(Y-side(X,Z)),-(Z-top(X,Y))*.97,.150);f=blend(f,-(X-nose(Y,Z)),.080);f=blend(f,-(tail(Y,Z)-X),.030);return -join(f,-(.125-Z),.03)

ROOF=C([(1.50,.40),(1.32,.640),(1.16,.755),(1.02,.830),(.84,.930),(.62,1.040),(.42,1.120),(.24,1.168),(.06,1.186),(-.12,1.184),(-.35,1.160),(-.70,1.096),(-1.10,1.008),(-1.45,.935),(-1.75,.882),(-1.95,.80),(-2.12,.60)],.05)
GLASSHOUSE=C([(1.20,.700),(.85,.735),(.50,.755),(.10,.763),(-.30,.768),(-.70,.752),(-1.10,.722),(-1.50,.690),(-1.9,.66)])
def cabin(X,Y,Z):
    wrap=.33*np.power(np.maximum(Y,0)/.66,2.3);t=ROOF(X+wrap*smooth(-.15,.55,X))-.050*(Y/.6)**2.4;s=GLASSHOUSE(X)-.52*pos(Z-.80,.02)-.25*pos(Z-1.05,.05)
    f=blend(-(Z-t)*.86,-(Y-s)*.90,.095);return -join(f,-(.66-Z),.02)

DECK=C([(-.55,.900),(-1.0,.902),(-1.75,.886)]);BAY=C([(-.55,.500),(-.80,.500),(-1.20,.480),(-1.55,.520),(-1.85,.600)])
def bay(X,Y,Z):return meet(meet(Y-BAY(X)-.25*(Z-.90),DECK(X)-.02*(Y/.5)**2-Z,.02),meet(X+.62-.35*(Z-.92),-1.90-X,.05),.03)

MOUTH=((-.12,.330),(.12,.328),(.21,.296),(.30,.250),(.45,.228),(.61,.246),(.700,.286),(.732,.340),(.700,.380),(.58,.394),(.42,.388),(.25,.366),(.12,.356),(-.12,.354))
SLOT=((-.1,.196),(.150,.196),(.205,.222),(.160,.262),(-.1,.254))
LAMP=((2.140,.365),(2.112,.500),(2.050,.660),(1.955,.790),(1.835,.860),(1.668,.866),(1.705,.800),(1.800,.695),(1.920,.570),(2.050,.450))
TAIL_BAR=((-.1,.772),(.44,.772),(.475,.742),(.62,.735),(.80,.742),(.865,.768),(.868,.800),(.70,.808),(-.1,.812))
TAIL_MESH=((-.1,.585),(.42,.590),(.62,.612),(.745,.655),(.752,.690),(.60,.690),(.30,.672),(-.1,.668))
PLATE=((-.3,.418),(.262,.418),(.272,.428),(.272,.538),(.262,.548),(-.3,.548))
VALANCE=((-.1,.05),(.86,.05),(.835,.24),(.80,.352),(.70,.385),(.42,.378),(.33,.325),(-.1,.322))
WINDOW=((.800,.832),(.660,.905),(.460,1.003),(.260,1.072),(.06,1.100),(-.14,1.092),(-.30,1.052),(-.44,.982),(-.525,.905),(-.505,.856),(-.400,.830),(-.05,.815),(.45,.815))
SCREEN=((1.120,-.1),(1.115,.18),(1.070,.36),(.975,.520),(.850,.618),(.660,.618),(.440,.585),(.250,.548),(.290,.400),(.330,.200),(.340,-.1))
VISOR=((1.150,-.1),(1.145,.18),(1.100,.38),(1.000,.56),(.890,.690),(.800,.760),(.620,.720),(.400,.660),(.225,.600),(.235,.500),(.290,.300),(.305,-.1))
ENGINE=((-.780,-.1),(-.780,.36),(-.82,.40),(-1.10,.395),(-1.45,.420),(-1.66,.435),(-1.71,.39),(-1.735,-.1))

def polygon(points,a,b):
    """Signed distance from (a, b) to a closed outline, negative inside."""
    p=np.array(points,np.float32);q=np.roll(p,-1,0);best=np.full(a.shape,1e9,np.float32);inside=np.zeros(a.shape,bool)
    for (ax,ay),(bx,by) in zip(p,q):
        dx,dy=bx-ax,by-ay;t=np.clip(((a-ax)*dx+(b-ay)*dy)/(dx*dx+dy*dy+1e-12),0,1);best=np.minimum(best,(a-ax-t*dx)**2+(b-ay-t*dy)**2)
        inside^=((ay>b)!=(by>b))&(a<(bx-ax)*(b-ay)/(by-ay+1e-12)+ax)
    d=np.sqrt(best);return np.where(inside,-d,d)
def dense(points,n=90):
    """Round the corners of an outline that crosses the centre line (first and last point at Y < 0) or closes on itself."""
    from open_wheel_geo import curve
    open_=min(p[1] for p in points)<0 or min(p[0] for p in points)<0 and points[0][0]==points[-1][0]
    return [(q.x,q.y) for q in curve([(a,b,0) for a,b in points],n,closed=not open_)]
for _n in('MOUTH','LAMP','WINDOW','SCREEN','VISOR'):globals()[_n]=dense(globals()[_n],44)

PILLAR=.050;FRIT=.030          # black printed border of the glass
# Borders, in body coordinates.
lamp=lambda x,y,z:np.maximum(polygon(LAMP,x,y),.40-z)
def frame(x,y,z):return np.maximum(np.maximum(polygon(WINDOW,x,z),.50-y),PILLAR-polygon(SCREEN,x,y))
def window(x,y,z):return frame(x,y,z)+FRIT
def pillar(x,y,z):
    """Black frame around the windscreen, down to the cowl."""
    return np.maximum(np.minimum(polygon(SCREEN,x,y)-PILLAR,np.maximum(polygon(VISOR,x,y),.60-x)),.70-z)
def screen(x,y,z):return np.maximum(polygon(SCREEN,x,y)+FRIT,.70-z)
def rear_glass(x,y,z):return np.maximum(np.maximum(np.abs(z-1.012)-.085,y-.440-.25*(z-.92)),np.abs(x+.610)-.11)
def engine(x,y,z):return np.maximum(polygon(ENGINE,x,y),np.abs(z-.89)-.05)
def rear_frame(x,y,z):return np.maximum(np.maximum(np.abs(z-1.012)-.099,y-.462-.25*(z-.92)),np.abs(x+.610)-.13)
def deck_frame(x,y,z):return engine(x,y,z)-.020

# Shut lines: side ones as (x, z), upper ones as (x, y).
SIDE_LINES=(((.850,.800),(.893,.700),(.900,.560),(.872,.390),(.815,.225),(.780,.197),(.40,.192),(0,.194),(-.300,.204),(-.345,.225),(-.430,.350),(-.515,.520),(-.535,.690),(-.505,.790)),((1.665,.680),(1.700,.600),(1.712,.480)),((-1.650,.600),(-1.80,.630),(-2.0,.648),(-2.30,.655)))
TOP_LINES=(((2.180,-.2),(2.180,0),(2.165,.18),(2.110,.34),(1.985,.465),(1.850,.590),(1.70,.690),(1.45,.695),(1.20,.660),(1.080,.605)),((-1.86,-.1),(-1.86,.40),(-1.84,.56),(-1.72,.605),(-1.45,.580),(-1.25,.566)))
FUEL=(-.82,1.006,.040);_tracks={}
def track(name,points,a,b):
    """Signed distance from (a, b) to a smooth open line."""
    from open_wheel_geo import curve
    if name not in _tracks:_tracks[name]=np.array([(q.x,q.y) for q in curve([(*p,0) for p in points],70)],np.float32)
    p=_tracks[name];best=np.full(a.shape,1e9,np.float32);sign=np.ones(a.shape,np.float32)
    for (ax,ay),(bx,by) in zip(p,p[1:]):
        dx,dy=bx-ax,by-ay;t=np.clip(((a-ax)*dx+(b-ay)*dy)/(dx*dx+dy*dy+1e-12),0,1);d=(a-ax-t*dx)**2+(b-ay-t*dy)**2;sign=np.where(d<best,np.where(dx*(b-ay)-dy*(a-ax)<0,-1,1),sign);best=np.minimum(best,d)
    return np.sqrt(best)*sign
def shut_side(x,y,z):
    """Signed distance to the nearest shut line of a panel."""
    d=np.full(x.shape,1.,np.float32);sides=y>side(x,z)-.035;up=z>top(x,y)-.035
    def add(v,on):
        nonlocal d;v=np.where(on,v,1.);d=np.where(np.abs(v)<np.abs(d),v,d)
    for i,l in enumerate(SIDE_LINES):add(track(('s',i),l,x,z),sides&(z<.81))
    for i,l in enumerate(TOP_LINES):add(track(('t',i),l,x,y),up&~(sides&(z<EDGE(x))))
    add(np.hypot(x-FUEL[0],z-FUEL[1])-FUEL[2],(y>.555)&(z>.90)&(x<-.7));return d
def shut(x,y,z):return np.abs(shut_side(x,y,z))

def dark(x,y,z):
    """Wheel housings and underside."""
    d=z-.132
    for cx,cz,r in ARCH:d=np.minimum(d,np.maximum(np.sqrt((x-cx)**2+(z-cz)**2)-r-.004,.572-y))
    return d*20           # same border, but the floor and housings no longer count as close to it

def holes(x,y,z):
    """Inside of the intakes, the tail recesses and the valance: everything clearly below the outer limits."""
    depth=np.maximum(np.maximum(y-side(x,z),z-top(x,y)),np.maximum(x-nose(y,z),tail(y,z)-x))
    front=np.where(x>1.8,np.maximum(np.minimum(polygon(MOUTH,y,z),polygon(SLOT,y,z))-.004,depth+.012),1.)
    rear=np.where(x<-1.80,np.maximum(np.minimum(np.minimum(polygon(TAIL_BAR,y,z),polygon(TAIL_MESH,y,z)),polygon(VALANCE,y,z))-.004,depth+.007),1.)
    duct=np.where((x<-.50)&(x>-1.0)&(y>.70)&(np.abs(z-.85)<.10),np.maximum(hull(x,y,z)+.011,x+.652),1.);return np.minimum(np.minimum(front,rear),duct)

def hull(X,Y,Z):
    """Outer limits without any holes; keeps the cabin parts inside the car."""
    return blend(lower(X,Y,Z),cabin(X,Y,Z),.055)
def whole(X,Y,Z):
    f=hull(X,Y,Z);f=carve(f,bay(X,Y,Z),.022)
    for x,z,r in ARCH:f=carve(f,meet(np.sqrt((X-x)**2+(Z-z)**2)-r,.575-Y,.03),.008)
    # Side intake: the shoulder sinks into a channel that ends at a tall mouth in the front of the rear haunch.
    channel=loft(X,Y,Z,[(-.10,.900),(-.64,.846)],[(-.10,.965),(-.36,.905),(-.64,.856)],[(-.10,.040),(-.64,.088)],[(-.10,.066),(-.64,.080)],2.6,-.64,-.06,.03);f=carve(f,channel,.040)
    duct=loft(X,Y,Z,[(-.55,.838),(-.95,.780)],[(-.55,.856),(-.95,.835)],[(-.55,.080),(-.95,.055)],[(-.55,.071),(-.95,.050)],2.8,-.95,-.52,.02);f=carve(f,meet(duct,hull(X,Y,Z)+.016,.012),.006)
    return front_cuts(rear_cuts(f,X,Y,Z),X,Y,Z)

def front_cuts(f,X,Y,Z):
    if X.max()<1.5:return f
    skin=nose(Y,Z);deep=skin-.11-X;f=carve(f,meet(polygon(MOUTH,Y,Z),deep,.015),.007);f=carve(f,meet(polygon(SLOT,Y,Z),deep+.03,.015),.006)
    return f
def rear_cuts(f,X,Y,Z):
    if X.min()>-1.7:return f
    skin=tail(Y,Z)
    for outline,depth,r in((TAIL_BAR,.026,.003),(TAIL_MESH,.050,.006),(VALANCE,.16,.008)):f=carve(f,meet(polygon(outline,Y,Z),X-skin-depth,.004),r)
    return f
