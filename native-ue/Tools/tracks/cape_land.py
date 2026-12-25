"""Cape Zephyr landform: a headland with cliffs, two beaches and a narrow cove, joined to the surveyed Big Sur coast."""
import math

from circuit_profile import CELL,smooth
from coast_ground import RoadField
from coast_relief import BIG_SUR
from landscape import fbm,noise

CENTER=(170.,440.)
NEAR=950.                 # near tiles end here; the radial skyline takes over
SEA=-16.                  # sea level below the start line, in metres
SURVEY_EAST=1230.         # moves the surveyed shore line to the landward side of the circuit
TOWER=(552.,-84.)         # lighthouse, straight ahead of the main straight
# Shore line: start south, cove, west side of the main straight, lighthouse point, north shore. It keeps 10 to 40 m behind the barriers.
SHORE=[(-2400,700),(-1500,760),(-900,820),(-640,950),(-480,1010),(-390,985),(-345,930),(-285,800),(-262,712),(-236,650),(-212,606),(-240,560),(-236,510),(-214,446),(-172,376),(-128,342),(-104,328),(-62,322),(-18,316),(34,330),(84,322),(110,290),(84,256),(48,216),(-10,228),(-72,259),
    (-120,276),(-170,266),(-226,250),(-290,212),(-322,160),(-324,80),(-296,14),(-236,-34),(-170,-30),(-117,-23),(-60,-30),(0,-22),(50,-25),(92,-52),(128,-66),(160,-46),(204,-27),(262,-23),(318,-17),(362,-14),(404,-4),(424,-16),(424,-60),(418,-104),(434,-150),
    (486,-176),(560,-166),(622,-134),(650,-72),(632,-10),(576,30),(520,58),(484,92),(500,146),(526,180),(556,212),(560,246),(524,276),(484,306),(446,364),(430,424),(448,462),(486,486),(494,520),(474,546),(506,590),(552,624),(580,656),(568,700),
    (560,740),(570,784),(556,824),(566,872),(604,930),(660,980),(740,1030),(860,1040),(1000,1020),(1200,1000),(1500,900),(2500,900)]
BEACHES=((-320,116,104.),(104,290,40.))       # x, y, reach
# Road cuts on the landward side: first and last station, side, height of the rock face.
TERRACE=(1037,1)             # middle station and side of the second grandstand: the hill steps back there
CUTS=((530,800,1,7.),(860,965,1,10.),(1210,1390,1,7.),(1400,1590,-1,10.),(1900,2070,1,6.),(2130,2340,1,6.),(2420,2600,1,7.),(3170,3400,1,7.))

class Coast:
    """Dense shore line with a signed distance: positive inland, negative at sea."""
    STEP=4.
    def __init__(self):
        raw=[];n=len(SHORE)
        for k in range(n-1):
            a,b,c,d=(SHORE[max(0,min(n-1,j))] for j in (k-1,k,k+1,k+2));count=max(2,int(math.dist(b,c)/self.STEP))
            for q in range(count):
                t=q/count;raw.append(tuple(.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t**3) for j in (0,1)))
        raw.append(SHORE[-1]);self.pos=[];self.inland=[]
        for i,p in enumerate(raw):
            a,b=raw[max(0,i-1)],raw[min(len(raw)-1,i+1)];h=math.dist(a,b);normal=(-(b[1]-a[1])/h,(b[0]-a[0])/h)
            wobble=2.6*noise(p[0]/61,p[1]/61,301)+2.*noise(p[0]/19,p[1]/19,302);self.pos.append((p[0]+normal[0]*wobble,p[1]+normal[1]*wobble))
        for i in range(len(self.pos)):
            a,b=self.pos[max(0,i-2)],self.pos[min(len(self.pos)-1,i+2)];h=math.dist(a,b);self.inland.append((-(b[1]-a[1])/h,(b[0]-a[0])/h))
        # The list runs with the sea on one side; make the normal point at the circuit centre side.
        middle=min(range(len(self.pos)),key=lambda i:math.dist(self.pos[i],(120,-44)))
        if self.inland[middle][1]<0:self.inland=[(-x,-y) for x,y in self.inland]
        self.beach=[max(1-smooth(r*.55,r,math.dist(p,(x,y))) for x,y,r in BEACHES) for p in self.pos]
        self.bins={}
        for i,p in enumerate(self.pos):self.bins.setdefault((math.floor(p[0]/CELL),math.floor(p[1]/CELL)),[]).append(i)
    def nearest(self,x,y,reach=5):
        """(index, signed distance); beyond about 150 m the distance is only approximate."""
        bx,by=math.floor(x/CELL),math.floor(y/CELL);best=(1e18,-1)
        for ring in range(reach+1):
            for dx in range(-ring,ring+1):
                for dy in ((-ring,ring) if abs(dx)<ring else range(-ring,ring+1)):
                    for i in self.bins.get((bx+dx,by+dy),()):
                        p=self.pos[i];d=(x-p[0])**2+(y-p[1])**2
                        if d<best[0]:best=(d,i)
            if best[1]>=0 and best[0]<(ring*CELL)**2:break
        if best[1]<0:best=min(((x-p[0])**2+(y-p[1])**2,i) for i,p in list(enumerate(self.pos))[::6])
        d,i=best;p,n=self.pos[i],self.inland[i];return i,math.copysign(math.sqrt(d),(x-p[0])*n[0]+(y-p[1])*n[1])

class CapeLand:
    def __init__(self,circuit):self.circuit=circuit;self.coast=Coast();self.field=RoadField(circuit)
    def height(self,x,y):return self.sample(x,y)[0]
    def upland(self,x,y):
        """Ground before the sea cuts into it: road level nearby, a raised lighthouse point, downs rising inland."""
        base=self.field(x,y);swell=1.5*fbm(x/84,y/84,3,311)+.45*fbm(x/17,y/17,3,312)
        point=11*math.exp(-((x-TOWER[0])**2+(y-TOWER[1])**2)/88**2)+7*math.exp(-((x-318)**2+(y-566)**2)/120**2)
        downs=smooth(930,1450,y+90*noise(x/260,y/260,313));return base+swell+point+downs*(24+26*(fbm(x/190,y/190,3,314)+.6))
    def hill(self,x,y,offset,shore):
        """Rough downs between the parts of the lap, so the road seems to wind around a rocky headland."""
        rise=smooth(15,72,abs(offset))*smooth(35,115,shore)
        return rise*(19+14*fbm(x/95,y/95,3,318)+2.6*(1-2*abs(noise(x/27,y/27,319)))) if rise else 0.
    def cut(self,i,offset):
        """Hillside that the road was cut into; cape_plants covers its face with rock."""
        side=1 if offset>=0 else -1;d=abs(offset);b=self.circuit.barrier[side][i];total=0.
        for first,last,which,height in CUTS:
            if side==which and first-30<i<last+30 and d<b+130:total=max(total,height*smooth(first-30,first+25,i)*(1-smooth(last-25,last+30,i))*(1-smooth(45,130,d-b)))
        return total*(.86+.3*noise(i/19.,side*2.7,320))
    def sample(self,x,y):
        """(height, station, signed road offset, signed distance to the shore, beach share)."""
        c=self.circuit;i,offset,road=c.nearest(x,y);k,shore=self.coast.nearest(x,y);beach=self.coast.beach[k];radius=math.dist((x,y),CENTER)
        room=(1-smooth(48,85,abs(i-TERRACE[0])))*(1-smooth(40,75,abs(offset))) if offset*TERRACE[1]>0 else 0.
        land=self.upland(x,y)+(self.hill(x,y,offset,shore)+self.cut(i,offset))*(1-room);away=max(0.,abs(offset)-c.barrier[1 if offset>=0 else -1][i]-6)
        if shore>0:
            # Cliff land stops at a rounded lip; the beaches run down to the water behind low dunes.
            lip=land-LIP*(1-smooth(2,30,shore));run=SEA+.25+.085*shore+max(0.,shore-46)*.42
            dune=min(land,run+1.6*smooth(34,62,shore)*(1+noise(x/14,y/14,315)));h=lip+(dune-lip)*beach
            if beach<1:
                drop=1-smooth(-1,7.,shore);h+=(SEA-7-h)*drop*(1-beach)
        else:
            out=-shore;bed=SEA-6.5-.10*out-2.2*fbm(x/23,y/23,3,316);sand=SEA+.25-.055*out-.6*smooth(0,30,out);h=max(-46.,bed+(sand-bed)*beach)
        if away<SHOULDER_REACH and shore>-4:
            # Little room between the barrier and the edge: the turf falls away at once, so the sea shows over the rail.
            side=1 if offset>=0 else -1;flat=c.barrier[side][i]+.8;room=max(4.5,min(SHOULDER_REACH-4,shore+abs(offset)-flat));blend=smooth(flat,flat+room*.95,abs(offset))
            if any(a-12<i<b+12 and side==q for a,b,q,_ in CUTS):blend=smooth(flat+3.2,flat+8.,abs(offset))
            h=(road-.1-.45*(1-smooth(c.half-1.6,c.half+.4,abs(offset))))*(1-blend)+h*blend
        # Level paddock and grandstand ground on the landward side of the main straight.
        along=i if i<c.count/2 else i-c.count;pad=smooth(-190,-150,along)*(1-smooth(180,215,along))*smooth(13,17,offset)*(1-smooth(66,90,offset))
        if pad:h+=(road-.15-h)*pad
        far=smooth(700,1250,radius)
        if far:
            relief=BIG_SUR.height(y-SURVEY_EAST,x);gully=1-2*abs(noise(x/170+.7*noise(x/70,y/70,322),y/170,321));wild=SEA+relief+min(relief,60.)*.12*fbm(x/70,y/70,4,317)+min(relief,240.)*.11*gully if relief>2.5 else SEA-24
            h+=(wild-h)*far
        return h,i,offset,shore,beach
SHOULDER_REACH=30.;LIP=3.4
