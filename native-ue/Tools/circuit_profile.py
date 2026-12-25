"""Smooth circuit frame shared by road, barriers, terrain and planting. The driven route is unchanged."""
import math
from bisect import bisect_right

CELL=32.

def smooth(a,b,x):
    t=max(0.,min(1.,(x-a)/(b-a)));return t*t*(3-2*t)

def blur(values,radius):
    n=len(values);size=2*radius+1;total=sum(values[i%n] for i in range(-radius,radius+1));out=[]
    for i in range(n):
        out.append(total/size);total+=values[(i+radius+1)%n]-values[(i-radius)%n]
    return out

class Circuit:
    """Stations every STEP metres along a Catmull-Rom curve through the route samples."""
    STEP=1.
    def __init__(self,route,half,profile):
        self.route=route;self.half=half;self.profile=profile;n=len(route);self.closing=math.dist(route[-1][:3],route[0][:3])
        self.length=route[-1][3]+self.closing;self.count=round(self.length/self.STEP);self.ds=self.length/self.count
        starts=[r[3] for r in route];self.pos=[];self.sample=[]
        for k in range(self.count):
            s=k*self.ds;i=bisect_right(starts,s)-1;span=(starts[i+1] if i+1<n else self.length)-starts[i];t=(s-starts[i])/span
            a,b,c,d=(route[j%n][:3] for j in (i-1,i,i+1,i+2))
            self.pos.append(tuple(.5*(2*q+(r-p)*t+(2*p-5*q+4*r-w)*t*t+(3*q-p-3*r+w)*t**3) for p,q,r,w in zip(a,b,c,d)))
            self.sample.append(i+t)
        m=self.count;self.right=[]
        for i in range(m):
            a,b=self.pos[i-1],self.pos[(i+1)%m];dx,dy=b[0]-a[0],b[1]-a[1];h=math.hypot(dx,dy);self.right.append((-dy/h,dx/h))
        turn=[math.remainder(self.heading(i+4)-self.heading(i-4),math.tau)/(8*self.ds) for i in range(m)]
        self.curvature=blur(turn,6)
        area=sum(self.pos[i][0]*self.pos[(i+1)%m][1]-self.pos[(i+1)%m][0]*self.pos[i][1] for i in range(m))
        # "right" is the left-hand normal in a counter-clockwise loop, so it then points inside.
        self.outside=-1 if area>0 else 1
        self.bridge=blur([float(any(a<=self.sample[i]<=b for a,b in profile.bridges)) for i in range(m)],12)
        self.line=self._racing_line(min(profile.line_limit,half-1.4));self.brake=self._braking()
        self.barrier={side:self._barrier(side) for side in (-1,1)}
        self.bins={}
        for i,p in enumerate(self.pos):self.bins.setdefault((math.floor(p[0]/CELL),math.floor(p[1]/CELL)),[]).append(i)
    def heading(self,i):
        r=self.right[i%self.count];return math.atan2(-r[0],r[1])
    def at(self,i,offset,z=0.):
        i%=self.count;p,r=self.pos[i],self.right[i];return (p[0]+r[0]*offset,p[1]+r[1]*offset,p[2]+z)
    def _racing_line(self,limit):
        """Minimum-curvature path between the kerbs, solved on a coarse closed chain."""
        stride=8;ids=list(range(0,self.count-stride//2,stride));m=len(ids);off=[0.]*m
        base=[self.pos[i] for i in ids];nor=[self.right[i] for i in ids]
        pt=[list(b[:2]) for b in base]
        for _ in range(1800):
            for i in range(m):
                a,b,c,d=pt[i-2],pt[i-1],pt[(i+1)%m],pt[(i+2)%m];r=nor[i]
                target=[(4*(b[k]+c[k])-a[k]-d[k])/6 for k in (0,1)]
                o=(target[0]-base[i][0])*r[0]+(target[1]-base[i][1])*r[1]
                off[i]=max(-limit,min(limit,off[i]+1.35*(o-off[i])));pt[i]=[base[i][k]+r[k]*off[i] for k in (0,1)]
        dense=[]
        for i in range(self.count):
            f=min(i/stride,m-1e-9) if i<ids[-1] else (m-1)+(i-ids[-1])/(self.count-ids[-1]);k=int(f);t=f-k
            dense.append(off[k%m]*(1-t)+off[(k+1)%m]*t)
        return blur(dense,5)
    def _braking(self):
        n=self.count;speed=[min(88.,math.sqrt(30/max(abs(k),1e-4))) for k in self.curvature];goal=list(speed)
        for i in range(2*n,-1,-1):goal[i%n]=min(goal[i%n],math.sqrt(goal[(i+1)%n]**2+2*32*self.ds))
        return blur([1. if goal[i]<speed[i]-1.5 else 0. for i in range(n)],9)
    def _barrier(self,side):
        """Barrier offset: opens up on the outside of real corners, never on a bridge."""
        near,far=self.profile.barrier_near,self.profile.barrier_far
        want=[smooth(.0035,.0075,-side*k) for k in self.curvature]
        want=blur([max(want[(i+j)%self.count] for j in range(-25,40,5)) for i in range(self.count)],22)
        return [near+(far-near)*w*(1-min(1,b*3)) for w,b in zip(want,self.bridge)]
    def gravel(self,i,side):
        """0..1 run-off area between the verge and a barrier that has moved out."""
        near,far=self.profile.barrier_near,self.profile.barrier_far
        return 0. if far-near<4 else smooth(near+1.5,far-1.5,self.barrier[side][i%self.count])
    def nearest(self,x,y,reach=5):
        """(station, signed offset, road height) of the closest road point; positive offset is on the right normal."""
        bx,by=math.floor(x/CELL),math.floor(y/CELL);best=(1e18,-1)
        for ring in range(reach+1):
            for dx in range(-ring,ring+1):
                for dy in ((-ring,ring) if abs(dx)<ring else range(-ring,ring+1)):
                    for i in self.bins.get((bx+dx,by+dy),()):
                        p=self.pos[i];d=(x-p[0])**2+(y-p[1])**2
                        if d<best[0]:best=(d,i)
            if best[1]>=0 and best[0]<(ring*CELL)**2:break
        if best[1]<0:return self._coarse(x,y)
        i=best[1];p,r=self.pos[i],self.right[i];return i,math.copysign(math.sqrt(best[0]),(x-p[0])*r[0]+(y-p[1])*r[1]),p[2]
    def _coarse(self,x,y):
        d,i=min(((x-self.pos[i][0])**2+(y-self.pos[i][1])**2,i) for i in range(0,self.count,12))
        p,r=self.pos[i],self.right[i];return i,math.copysign(math.sqrt(d),(x-p[0])*r[0]+(y-p[1])*r[1]),p[2]
