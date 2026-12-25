"""Shape and paint lines of the F1 Prototype: nose, tub, side pods, engine cover and halo as blended volumes."""
import numpy as np
from open_wheel_field import *

def column(top,low):
    """Centre and half height tables from top and bottom lines given at the same X."""
    return [(x,(t+b)/2) for (x,t),(_,b) in zip(top,low)],[(x,(t-b)/2) for (x,t),(_,b) in zip(top,low)]

OPENING=[(-.105,.05),(-.095,.13),(-.06,.20),(.0,.238),(.2,.252),(.4,.244),(.58,.208),(.70,.165),(.76,.115),(.785,.06),(.795,.01)]

def bodywork(X,Y,Z):
    xs=(2.755,2.5,2.2,1.78,1.3,.9,.6,.2,-.3);cz,b=column(list(zip(xs,(.262,.345,.438,.560,.652,.692,.694,.696,.70))),list(zip(xs,(.160,.180,.215,.255,.250,.165,.120,.105,.10))))
    f=loft(X,Y,Z,0,cz,list(zip(xs,(.082,.105,.132,.165,.208,.252,.288,.316,.325))),b,[(2.755,2.4),(1.8,3.2),(.9,3.8),(-.3,3.2)],-.35,2.755,.045)
    f=carve(f,loft(X,Y,Z,.42,.20,[(1.9,.20),(.9,.185),(.5,.10)],[(1.9,.10),(.9,.20),(.5,.05)],2.2,.45,2.0,.05),.04)
    # Side pod: letterbox inlet, undercut below, ramp down towards the gearbox.
    ps=(.66,.45,.1,-.4,-.9,-1.35,-1.75);out=(.640,.715,.742,.735,.660,.505,.345);cz,b=column(list(zip(ps,(.655,.668,.664,.622,.530,.415,.318))),list(zip(ps,(.485,.395,.290,.200,.130,.100,.090))))
    pod=loft(X,Y,Z,[(x,(o+.12)/2) for x,o in zip(ps,out)],cz,[(x,(o-.12)/2) for x,o in zip(ps,out)],b,[(.66,3.4),(0,3.3),(-1.3,2.5)],-1.80,.66,.035)
    pod=carve(pod,loft(X,Y,Z,.80,.115,[(.9,.42),(.2,.33),(-.5,.20),(-1.2,.12)],[(.9,.33),(.2,.23),(-.5,.13),(-1.2,.07)],2.1,-1.3,1.0,.08),.05)
    pod=carve(pod,loft(X,Y,Z,.465,.578,.152,[(.72,.056),(.3,.038)],3.6,.25,.80,.02),.014);f=join(f,pod,.055)
    base=(.30,-.10,-.6,-1.1,-1.6,-2.0,-2.36);cz,b=column(list(zip(base,(.60,.735,.700,.600,.480,.415,.375))),list(zip(base,(.12,.10,.10,.10,.13,.20,.27))))
    f=join(f,loft(X,Y,Z,0,cz,list(zip(base,(.26,.325,.335,.255,.165,.115,.080))),b,2.5,-2.36,.30,.05),.09)
    spine=(-.10,-.45,-.9,-1.35,-1.8,-2.15);cz,b=column(list(zip(spine,(.990,.985,.905,.760,.600,.480))),[(x,.45 if x>-1 else .36) for x in spine])
    f=join(f,loft(X,Y,Z,0,cz,list(zip(spine,(.112,.128,.108,.074,.045,.030))),b,[(-.10,2.8),(-.8,2.2),(-2.15,2)],-2.15,-.10,.025),.10)
    f=carve(f,loft(X,Y,Z,0,.892,[(0,.074),(-.35,.050)],[(0,.070),(-.35,.05)],2.7,-.42,.10,.02),.012)
    # Cockpit opening, open at the top.
    side=Y-curve_of(OPENING)(X);hole=meet(meet(meet(side,X-.795,.03),-.105-X,.03),.30-Z,.04);f=carve(f,hole,.016)
    # Hot-air slots on the pod shoulder.
    for i in range(6):f=carve(f,slab(X,Y,Z,-.62-.075*i,-.59-.075*i,.33,.52,.40,.80,.012),.006)
    return f

def halo(X,Y,Z):
    f=rod(X,Y,Z,[(-.235,.318,.690),(-.17,.315,.750),(-.08,.311,.792),(.03,.306,.823),(.13,.298,.844),(.23,.284,.861),(.32,.262,.875),(.40,.230,.886),(.46,.190,.894),(.505,.145,.900),(.537,.095,.904),(.553,.045,.906),(.557,0,.907)],[.040,.037,.034,.031,.029,.0275,.027,.027,.0275,.028,.029,.030,.031])
    pillar=rod(X,Y*1.35,Z,[(.548,0,.900),(.66,0,.842),(.78,0,.758),(.905,0,.675)],[.026,.0195,.0195,.034]);f=join(f,pillar,.055)
    fin=loft(X,Y,Z,.316,[(-.30,.70),(.05,.76)],[(-.30,.014),(.05,.008)],[(-.30,.065),(-.1,.085),(.05,.05)],2.6,-.32,.06,.02);return join(f,fin,.03)

LOW=curve_of([(2.76,.02),(2.3,.235),(1.6,.36),(1.0,.44),(.66,.40),(.3,.40),(-.4,.335),(-1.1,.235),(-1.7,.25),(-2.4,.45)])
def bare(x,y,z):
    """Below this line the car is unpainted carbon."""
    return z-LOW(x)
def band(x,y,z):return z-LOW(x)-.020*np.clip((2.6-x)*2,0,1)
def tail(x,y,z):
    """Diagonal cut at the back of the engine cover."""
    return x+1.62-.75*(z-.5)
def slash(x,y,z):return np.abs(x+1.50-.75*(z-.5))-.030
def inside(x,y,z):
    """Cockpit walls and the throats of the inlets stay dark."""
    hole=np.maximum(np.maximum(y-curve_of(OPENING)(x)-.010,z-.682),np.maximum(x-.80,-.115-x));duct=np.maximum(np.maximum(np.abs(y-.465)-.150,np.abs(z-.578)-.053),np.maximum(x-.636,.2-x));air=np.maximum(np.maximum(y-.073,np.abs(z-.892)-.069),np.maximum(x+.122,-.5-x));return np.minimum(hole,np.minimum(duct,air))
