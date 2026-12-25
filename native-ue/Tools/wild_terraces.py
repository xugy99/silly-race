"""Dry-stone walls that hold the terraces of Blossom Pass. They follow the contour lines where the land steps up."""
import math
from mesh_glb import Mesh
import wild_land

CELL=2.4;LINE=.80;REACH=(17.,105.)              # grid step; place of the wall inside one step; metres from the road
CASES={1:((3,0),),2:((0,1),),3:((3,1),),4:((1,2),),5:((3,0),(1,2)),6:((0,2),),7:((3,2),),8:((2,3),),9:((2,0),),10:((0,1),(2,3)),11:((2,1),),12:((1,3),),13:((1,0),),14:((0,3),)}

def _strip(job):
    """Wall pieces ((x, y), (x, y), step number) of a few grid rows."""
    j0,rows,x0,y0,count=job;land=wild_land._land;c=land.c;grid=[]
    for j in range(j0,j0+rows+1):
        row=[]
        for i in range(count+1):
            x,y=x0+i*CELL,y0+j*CELL;_,offset,_=c.nearest(x,y);d=abs(offset);row.append((x,y,*land.step(x,y,d)) if REACH[0]<d<REACH[1] else None)
        grid.append(row)
    out=[]
    for low,high in zip(grid,grid[1:]):
        for i in range(count):
            q=(low[i],low[i+1],high[i+1],high[i])
            if any(p is None or p[3]<.93 for p in q):continue
            v=[p[2]-LINE for p in q]
            for k in range(math.ceil(min(v)),math.floor(max(v))+1):
                case=sum((w>k)<<n for n,w in enumerate(v))
                for a,b in CASES.get(case,()):
                    ends=[]
                    for e in (a,b):p,r=q[e],q[(e+1)%4];s,t=v[e],v[(e+1)%4];f=(k-s)/(t-s);ends.append((p[0]+(r[0]-p[0])*f,p[1]+(r[1]-p[1])*f))
                    if math.dist(*ends)>.05:out.append((*ends,k))
    return out

def walls(land,g,ground,pool,slot='GardenStone',thick=.5):
    """The ground behind a wall rises a little later than the wall, so its coarse grid never shows in front; a strip of turf closes the gap."""
    size=int(2*land.NEAR/CELL);x0,y0=land.CENTER[0]-land.NEAR,land.CENTER[1]-land.NEAR;rows=16;m=Mesh('Terraces',g.material(slot,(.3,.3,.28),.9));turf=Mesh('TerraceTurf',ground);total=0.
    for part in pool.map(_strip,[(j,rows,x0,y0,size) for j in range(0,size,rows)]):
        for a,b,k in part:
            # Uphill side: the land rises towards it.
            l=math.dist(a,b);d=((b[0]-a[0])/l,(b[1]-a[1])/l);n=(-d[1],d[0]);mid=((a[0]+b[0])/2,(a[1]+b[1])/2)
            rise=lambda s:(lambda x,y:land.step(x,y,abs(land.c.nearest(x,y)[1]))[0])(mid[0]+n[0]*s,mid[1]+n[1]*s)
            if rise(1)<rise(-1):a,b=b,a;d=(-d[0],-d[1]);n=(-n[0],-n[1])
            top=(k+1)*land.STEP+.10;low=k*land.STEP-1.1;s=a[0]*d[0]+a[1]*d[1];total+=l;e=.03
            def p(q,out,z,along=0.):return (q[0]+n[0]*out+d[0]*along,q[1]+n[1]*out+d[1]*along,z)
            for x,y,u0,u1,z0,z1,v0,v1 in ((-.32,-.20,0,0,low,top,0,top-low),(-.20,thick,0,0,top,top+.02,0,thick+.2),(thick,thick,0,0,top+.02,low,0,top-low)):
                m.quad(m.v(p(a,x,z0,-e),(s,v0)),m.v(p(b,x,z0,e),(s+l,v0)),m.v(p(b,y,z1,e),(s+l,v1)),m.v(p(a,y,z1,-e),(s,v1)))
            _,offset,_=land.c.nearest(*mid);wide=min(9.,(1.02-LINE)*land.STEP/max(.02,land.steep(*mid,abs(offset))))
            def q(end,out,along):x,y,_=p(end,out,0.,along);return turf.v((x,y,(k+1)*land.STEP+.04+.008*(len(turf.tr)//6%7)),*land.vertex(x,y)[1:])
            turf.quad(q(a,thick-.1,-.25),q(b,thick-.1,.25),q(b,wide,wide*.3),q(a,wide,-wide*.3))
    g.mesh('Terraces',[m]);g.mesh('TerraceTurf',[turf]);print(f'Terrace walls: {total:.0f} m')
