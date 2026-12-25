"""Places the building kit: a street wall along the circuit, city blocks around it and a far skyline."""
import math

NEAR=130.          # buildings this close to the road also light and shade the scene

def set_building(s,size,name,x,y,yaw,near,z=.0):
    s.add('Kit_'+name,x,y,s.floor+z,yaw,shadow=near,field=near)

def frontage(s,sizes,pick,setback=8.6,sides=(-1,1),skip=lambda i,side:False,z=.12):
    """Greedy row of fronts parallel to the road. pick(i, side) gives building names in order of preference."""
    c=s.c;placed=[]
    for side in sides:
        i=0
        while i<c.count:
            if skip(i,side):i+=3;continue
            for name in pick(i,side):
                w,d,_=sizes[name];m=round(i+w/2/c.ds);span=range(i,round(i+w/c.ds)+1,3)
                if skip(m,side) or any(abs(c.curvature[j%c.count])>.012 for j in span):continue
                o=max(c.barrier[side][j%c.count] for j in span)+setback+d/2;x,y,_=c.at(m,side*o);yaw=s.yaw(m,side)
                if s.claim(x,y,yaw,d,w):set_building(s,sizes,name,x,y,yaw,True,z);placed.append((name,m,side,o-d/2,w));i=round(i+w/c.ds);break
            else:i+=2
    return placed

def blocks(s,sizes,pick,pitch=46.,reach=330.,z=.12):
    """Rows of buildings on a street grid around the circuit, facing the nearest street."""
    c=s.c;xs=[p[0] for p in c.pos];ys=[p[1] for p in c.pos];rng=s.rng;n=0
    for gx in range(math.floor((min(xs)-reach)/pitch),math.ceil((max(xs)+reach)/pitch)+1):
        for gy in range(math.floor((min(ys)-reach)/pitch),math.ceil((max(ys)+reach)/pitch)+1):
            if gx%3==0 or gy%4==0:continue          # streets
            x,y=(gx+.5)*pitch,(gy+.5)*pitch;_,off,_=c.nearest(x,y,8);away=abs(off)
            if away>reach:continue
            yaw=(0. if gx%3==2 else 180.) if rng.random()<.6 else (90. if gy%4==3 else -90.)
            for name in pick(away,rng):
                w,d,_=sizes[name];done=False
                for dx,dy in ((0,0),(8,0),(-8,0),(0,8),(0,-8),(12,12),(-12,-12),(12,-12),(-12,12)):
                    for q in (yaw,yaw+90):
                        if s.claim(x+dx,y+dy,q,d,w):set_building(s,sizes,name,x+dx,y+dy,q,away<NEAR,z);done=True;n+=1;break
                    if done:break
                if done:break
    return n

def skyline(s,sizes,count,centre,first,last,pick,clusters=()):
    """Loose towers out to the horizon. clusters: (angle degrees, width, extra density)."""
    rng=s.rng;n=0
    for _ in range(count*4):
        if n>=count:break
        a=rng.uniform(-math.pi,math.pi);near=min((abs(math.remainder(a-math.radians(k),math.tau))/math.radians(w) for k,w,_ in clusters),default=9)
        if near>1 and rng.random()<.62:continue
        r=first+(last-first)*rng.random()**1.35;x,y=centre[0]+r*math.cos(a),centre[1]+r*math.sin(a);name=pick(r,near<1,rng);w,d,_=sizes[name];q=rng.choice((0,90,180,270))
        if s.claim(x,y,q,d,w):set_building(s,sizes,name,x,y,q,False);n+=1
    return n
