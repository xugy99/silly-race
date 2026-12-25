"""Road tunnel under a city block: enamel panels, ribs, strip lights, fans, cable trays, escape doors and lit portals."""
import math
from night_mesh import Parts
from night_signs import fascia_cell
from night_street import COOL,facets,runs
from trackside import frame

CLEAR=6.6;ROOF=8.3                 # ceiling and deck height above the road

def tunnel(c,g,s,index,first,last,hue,names=(21,12)):
    p=Parts(g,f'Tunnel_{index}',2);w=lambda i,side:c.barrier[side][i%c.count]+.44
    def lining(side):
        o=lambda i:w(i,side)
        facets(c,p('TunnelTile'),side,lambda i:[(o(i),.95),(o(i)+.02,3.7)],first,last,uv=lambda i,s_,off,z,run:((s_,z),))
        facets(c,p('TunnelConcrete'),side,lambda i:[(o(i)+.02,3.7),(o(i)+.02,5.2),(o(i)-1.3,CLEAR)],first,last,uv=lambda i,s_,off,z,run:((s_,z),))
    def ceiling(i):return [(-w(i,-1)+1.3,CLEAR),(0,CLEAR+.08),(w(i,1)-1.3,CLEAR)][::-1]
    for side in (-1,1):lining(side)
    from trackside import sweep
    sweep(c,p('TunnelConcrete'),ceiling,2,first,last,lambda i,s_,k,o,z:((s_,o),(0.,0.),(0.,0.)))
    for m in p.m.values():m.extra=[(tuple(e)+((0.,0.),)*2)[:2] for e in m.extra]
    f0=lambda i:frame(c,i);o0=lambda i:c.pos[i%c.count]
    def at(i):
        f,r=f0(i);o=o0(i);p.move=lambda q:(o[0]+f[0]*q[0]+r[0]*q[1],o[1]+f[1]*q[0]+r[1]*q[1],o[2]+q[2])
    def arch(slot,i,thick,deep,extra=()):
        """Rib that follows the lining, thick along the road and standing deep out of it."""
        at(i);a,b=-w(i,-1),w(i,1);line=[(a,1.05),(a,5.2),(a+1.3,CLEAR),(b-1.3,CLEAR),(b,5.2),(b,1.05)];inner=[(a+deep,1.05),(a+deep,5.2-deep*.4),(a+1.3+deep*.4,CLEAR-deep),(b-1.3-deep*.4,CLEAR-deep),(b-deep,5.2-deep*.4),(b-deep,1.05)];t=thick/2
        for (q,u),(n,v) in zip(zip(line,inner),list(zip(line,inner))[1:]):
            p.face(slot,((-t,*u),(-t,*v),(t,*v),(t,*u)),None,*extra);p.face(slot,((-t,*q),(-t,*n),(-t,*v),(-t,*u)),None,*extra);p.face(slot,((t,*n),(t,*q),(t,*u),(t,*v)),None,*extra)
    ribs=range(first+3,last-2,6)
    for n,i in enumerate(ribs):
        arch('Slab',i,.5,.32)
        if n%2==0:arch('NeonStrip',i,.14,.37,((hue,1.15),))
    for i in range(first+1,last-3,4):
        at(i)
        for y in (-3.6,3.6):p.box('Frame',(0,y-.22,CLEAR-.2),(3.2,y+.22,CLEAR+.02),'Z');p.box('LampTube',(.08,y-.15,CLEAR-.225),(3.1,y+.15,CLEAR-.2),'Z')
        for side in (-1,1):
            y=side*(w(i,side)-.02);a,b=sorted((y,y-side*.07));p.box('NeonStrip',(0,a,3.68),(4.2,b,3.8),'xX',(hue,1.3));a,b=sorted((y,y-side*.35));p.box('Duct',(0,a,4.55),(4.2,b,4.6),'xX')
            for k in range(4):p.tube('Frame',(0,y-side*(.08+k*.075),4.64),(4.2,y-side*(.08+k*.075),4.64),.03,.03,6)
        if (i-first)%8==1:s.lamp(c.at(i,(-3.6 if (i-first)%16==1 else 3.6),CLEAR-.35),c.at(i,0,0),.9,COOL,17.,(62.,86.),False,.35,.4,240.)
    for i in range(first+14,last-10,44):
        at(i)
        for y in (-1.7,1.7):
            p.tube('Duct',(-1.6,y,CLEAR-.72),(1.6,y,CLEAR-.72),.55,.55,24);p.tube('Frame',(-1.75,y,CLEAR-.72),(-1.6,y,CLEAR-.72),.6,.55,24);p.tube('Frame',(1.6,y,CLEAR-.72),(1.75,y,CLEAR-.72),.55,.6,24)
            for x in (-1.72,1.72):
                m=p('Frame')
                for k in range(8):t=k*math.pi/8;p.box('Frame',(x-.02,y-.5*abs(math.cos(t))-.02,CLEAR-.72-.02),(x+.02,y+.5*abs(math.cos(t))+.02,CLEAR-.70)) if k<2 else None
            for x in (-1.,1.):p.box('Rail',(x-.04,y-.04,CLEAR-.2),(x+.04,y+.04,CLEAR+.05))
    for n,i in enumerate(range(first+20,last-10,36)):
        at(i);side=1 if n%2 else -1;y=side*(w(i,side)-.01);a,b=sorted((y,y-side*.1))
        p.box('EscapeDoor',(-.6,a,1.0),(.6,b,3.2));p.box('NeonStrip',(-.75,a,1.),(-.65,b,3.35),'',(.39,1.));p.box('NeonStrip',(.65,a,1.),(.75,b,3.35),'',(.39,1.));p.box('NeonStrip',(-.75,a,3.25),(.75,b,3.35),'',(.39,1.));a,b=sorted((y,y-side*.9));p.box('ExitSign',(-.03,a,3.95),(.03,b,4.4))
        p.box('Hazard',(2.,*sorted((y,y-side*.3))[:1],1.2),(2.8,sorted((y,y-side*.3))[1],2.5));p.box('LampWarm',(2.1,*sorted((y,y-side*.32))[:1],2.55),(2.7,sorted((y,y-side*.32))[1],2.62))
    for i in range(first+30,last-10,58):
        at(i)
        for y in (-4.6,0,4.6):
            p.soft_box('Frame',(-.12,y-.42,CLEAR-1.15),(.12,y+.42,CLEAR-.3),.04);p.box('SignalGreen',(-.14,y-.05,CLEAR-1.0),(-.12,y+.05,CLEAR-.45));p.face('SignalGreen',((-.135,y+.25,CLEAR-.8),(-.135,y-.25,CLEAR-.8),(-.135,y-.05,CLEAR-1.04),(-.135,y+.05,CLEAR-1.04)))
    # Deck over the road, wide enough to meet the fronts on both sides, and the two portals.
    for a,b in runs(first,last,lambda i:True):
        ids=[*range(a,b,6),b]
        for i,j in zip(ids,ids[1:]):
            q=[c.at(i,-w(i,-1)-10,ROOF),c.at(j,-w(j,-1)-10,ROOF),c.at(j,w(j,1)+10,ROOF),c.at(i,w(i,1)+10,ROOF)];p.move=None;p.face('RoofDeck',q)
    for i,way,name in ((first,-1,names[0]),(last,1,names[1])):
        at(i);a,b=-w(i,-1),w(i,1);x0,x1=sorted((0,way*.9))
        for lo,hi in (((x0,a-10.5,-.1),(x1,a+.0,ROOF+2.2)),((x0,b,-.1),(x1,b+10.5,ROOF+2.2)),((x0,a,CLEAR),(x1,b,ROOF+2.2))):p.box('StoneGrey',lo,hi)
        t=way*.92;d=way*1.02;lo,hi=sorted((t,d));edge=((hue,1.7),)
        p.box('NeonStrip',(lo,a-.45,.2),(hi,a-.2,CLEAR+.3),'',*edge);p.box('NeonStrip',(lo,b+.2,.2),(hi,b+.45,CLEAR+.3),'',*edge);p.box('NeonStrip',(lo,a-.45,CLEAR+.3),(hi,b+.45,CLEAR+.52),'',*edge);p.box('LampWarm',(lo,a-10,ROOF+1.6),(hi,b+10,ROOF+1.7))
        u0,v0,u1,v1=fascia_cell(name);x=way*1.35;half=6.6;h=1.65;z=CLEAR+.75;lo,hi=sorted((way*.9,way*1.33));p.box('Frame',(lo,-half-.15,z-.12),(hi,half+.15,z+h+.12))
        y0,y1=(half,-half) if way<0 else (-half,half);p.face('Screen',((x,y0,z),(x,y1,z),(x,y1,z+h),(x,y0,z+h)),((u1,v1),(u0,v1),(u0,v0),(u1,v0)),(1.15,0.))
        for y in (a-5.,b+5.):s.lamp(p.move((way*4.5,y,.4)),p.move((way*1.,y,7.)),.35,(1.,.45,.75) if hue>.8 else (.4,.9,1.) if hue>.3 else (1.,.6,.3),16.,(40.,66.),False,.4,.1,200.)
    p.move=None;p.emit()
