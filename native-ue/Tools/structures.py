"""Bridges, start gantry, grandstand, race control and advertising boards."""
import math,random
from mesh_glb import Mesh,vecadd
from trackside import frame,oriented,sweep

SIGN_ROWS=8      # equal horizontal strips in GeneratedInput/signage.png
START=14.5

def station(c,sample):return min(range(c.count),key=lambda i:abs(c.sample[i]-sample))

def bridges(c,g):
    concrete=Mesh('Deck',g.material('Concrete',(.5,.5,.48),.85));steel=Mesh('Pylons',g.material('BridgeSteel',(.62,.6,.56),.5));cable=Mesh('Stays',g.material('StayCable',(.5,.5,.5),.4,.6))
    for first,last in c.profile.bridges:
        a,b=station(c,first-6),station(c,last+6)
        # Haunched box girder: parapet lip, soffit and sloped webs.
        section=((-10.3,.0),(-10.3,-.55),(-6.2,-.75),(-4.2,-2.5),(4.2,-2.5),(6.2,-.75),(10.3,-.55),(10.3,.0))
        sweep(c,concrete,lambda i:section[::-1],2,a,b)
        for side in (-1,1):
            lip=((side*9.9,-.05),(side*9.9,.22),(side*10.3,.22),(side*10.3,-.02));sweep(c,concrete,lambda i:lip if side>0 else lip[::-1],2,a,b)
        middle=(a+b)//2;f,r=frame(c,middle);base=c.pos[middle];span=(b-a)//2-6
        for side in (-1,1):
            foot=c.at(middle,side*12.2,-15);knee=c.at(middle,side*12.2,2);top=c.at(middle,side*2.1,44)
            steel.tube(foot,knee,1.75,1.5,20);steel.tube(knee,top,1.5,.95,20)
            for k in range(1,12):
                t=.52+.043*k;anchor=tuple(p+(q-p)*t for p,q in zip(knee,top))
                for way in (-1,1):cable.tube(anchor,c.at(middle+way*round(span*k/11.5),side*10.05,.1),.055,.055,8)
        steel.tube(c.at(middle,-12.2,-3.4),c.at(middle,12.2,-3.4),1.2,1.2,16);steel.tube(c.at(middle,-3.4,38),c.at(middle,3.4,38),.8,.8,16)
        for i in range(a+22,b-10,34):
            if abs(i-middle)>20:
                for side in (-1,1):concrete.tube(c.at(i,side*3.4,-16),c.at(i,side*3.4,-2.4),.95,.95,18)
    g.mesh('CircuitStructures',[concrete,steel,cable])

def sign(mesh,origin,along,up,width,height,row,columns=(0.,1.)):
    """One upright textured panel; along points to the reader's right."""
    pad=.004;u0,u1=columns;v0,v1=row/SIGN_ROWS+pad,(row+1)/SIGN_ROWS-pad
    corner=lambda a,b:tuple(o+along[k]*a*width+up[k]*b*height for k,o in enumerate(origin))
    mesh.quad(mesh.v(corner(0,0),(u0,v1)),mesh.v(corner(1,0),(u1,v1)),mesh.v(corner(1,1),(u1,v0)),mesh.v(corner(0,1),(u0,v0)))

def boards(c,g,land):
    signs=Mesh('Signs',g.material('Signage',(1,1,1),.45));back=Mesh('Backs',g.material('SignBack',(.09,.1,.11),.6))
    def board(i,offset,width,height,row,lift=.0,columns=(0.,1.)):
        """Panel facing oncoming or passing traffic from the barrier line."""
        f,r=frame(c,i);s=1 if offset>0 else -1;p=c.at(i,offset,lift)
        # Unreal is left-handed: facing the right-hand barrier, the reader's right points back down the track.
        along=(-f[0]*s,-f[1]*s,0);start=tuple(p[k]-along[k]*width*.5 for k in range(3))
        sign(signs,start,along,(0,0,1),width,height,row,columns)
        middle=(p[0]+r[0]*s*.07,p[1]+r[1]*s*.07,p[2]+height*.5);oriented(back,middle,f,r,(width,.1,height+.06))
    order=random.Random(9)
    for side in (-1,1):
        for i in range(0,c.count,7):
            zone=(i//7)%41
            # Keep the lake side open along the main straight.
            if c.bridge[i]>.02 or zone>(15 if side==c.outside else 7) or (side!=c.outside and i<520):continue
            board(i,side*(c.barrier[side][i]+.42),6.6,1.02,((i//49)+(side>0)*3)%5,1.12 if c.gravel(i,side)>.5 else .98)
    # Braking markers, square to the traffic.
    zones=[i for i in range(c.count) if c.brake[i]>.5 and c.brake[i-1]<=.5]
    for i in zones:
        for k,distance in enumerate((150,100,50)):
            j=(i-distance+30)%c.count;f,r=frame(c,j);s=c.outside
            if c.bridge[j]>.02:continue
            p=c.at(j,s*(c.barrier[s][j]+1.0),1.35);sign(signs,tuple(p[q]+(r[q]*-.55 if q<2 else 0) for q in range(3)),(r[0],r[1],0),(0,0,1),1.1,1.1,5,(k/8,(k+1)/8))
            oriented(back,vecadd(p,(f[0]*.05,f[1]*.05,.55)),f,r,(.06,1.16,1.16));oriented(back,vecadd(p,(f[0]*.05,f[1]*.05,-.7)),f,r,(.08,.08,1.6))
    gantry(c,g,signs,back);g.mesh('CircuitSigns',[signs,back])

def gantry(c,g,signs,back):
    i=round(START/c.ds);f,r=frame(c,i);truss=Mesh('Truss',g.material('TrussSteel',(.55,.57,.6),.35,.9))
    for side in (-1,1):
        for df in (-.45,.45):
            for dr in (-.45,.45):
                foot=c.at(i,side*11.2+dr,-1.2);foot=(foot[0]+f[0]*df,foot[1]+f[1]*df,foot[2]);truss.tube(foot,vecadd(foot,(0,0,9.3)),.055,.055,8)
        for z in range(9):
            a=c.at(i,side*11.2-.45,z*.95-.3);b=c.at(i,side*11.2+.45,z*.95+.65)
            for df in (-.45,.45):truss.tube((a[0]+f[0]*df,a[1]+f[1]*df,a[2]),(b[0]+f[0]*df,b[1]+f[1]*df,b[2]),.03,.03,6)
    for z in (6.7,7.9):
        for df in (-.45,.45):
            a,b=c.at(i,-11.6,z),c.at(i,11.6,z);truss.tube((a[0]+f[0]*df,a[1]+f[1]*df,a[2]),(b[0]+f[0]*df,b[1]+f[1]*df,b[2]),.06,.06,8)
    for k in range(22):
        a,b=c.at(i,-11+k,6.7+1.2*(k%2)),c.at(i,-10+k,7.9-1.2*(k%2))
        for df in (-.45,.45):truss.tube((a[0]+f[0]*df,a[1]+f[1]*df,a[2]),(b[0]+f[0]*df,b[1]+f[1]*df,b[2]),.028,.028,6)
    p=c.at(i,-8.,6.55);front=(p[0]-f[0]*.56,p[1]-f[1]*.56,p[2]);sign(signs,front,(r[0],r[1],0),(0,0,1),16,1.5,0)
    middle=c.at(i,0,7.3);oriented(back,(middle[0]-f[0]*.5,middle[1]-f[1]*.5,middle[2]),f,r,(.08,16.1,1.56))
    lamp=Mesh('Lamps',g.material('StartLamp',(.5,.01,.01),.3))
    for k in range(5):
        q=c.at(i,-1.6+k*.8,6.05);oriented(back,(q[0]-f[0]*.5,q[1]-f[1]*.5,q[2]),f,r,(.2,.5,.95))
        for z in (-.22,.22):lamp.tube((q[0]-f[0]*.6,q[1]-f[1]*.6,q[2]+z),(q[0]-f[0]*.64,q[1]-f[1]*.64,q[2]+z),.15,.15,16)
    g.mesh('CircuitGantry',[truss,lamp])

def stand(c,g,land,first,length,offset,rows,seed,crowd=None):
    """Covered grandstand following the road, with seat rows and a cantilever roof. Spectators are simple meshes, or, when
    crowd is a list, places (x, y, z of the tread, heading) for the detailed people in /Game/Generated/Props."""
    concrete=Mesh('Terrace',g.material('Concrete',(.5,.5,.48),.85));seats=Mesh('Seats',g.material('Seats',(.62,.2,.03),.5));people=Mesh('People',g.material('Spectators',(.5,.5,.5),.8));steel=Mesh('Frame',g.material('TrussSteel',(.55,.57,.6),.35,.9));roof=Mesh('Roof',g.material('RoofPanel',(.75,.76,.76),.45))
    s=c.outside;random_=random.Random(seed);last=first+length
    def strip(mesh,points):sweep(c,mesh,lambda i:points if s>0 else [(o,z) for o,z in points[::-1]],2,first,last)
    profile=[(s*offset,-3.),(s*offset,1.6)]
    for k in range(rows):profile+=[(s*(offset+k*.85),1.6+k*.46),(s*(offset+(k+1)*.85),1.6+k*.46)]
    depth=offset+rows*.85;crest=1.6+rows*.46;profile+=[(s*depth,crest+1.0),(s*(depth+.25),crest+1.0),(s*(depth+.25),-3.)]
    strip(concrete,profile)
    f,r=frame(c,first+length//2)
    for k in range(rows):
        z=1.6+k*.46;o=offset+k*.85+.5
        for n in range(int(length/.56)):
            i=first+n*.56/c.ds
            if (n%22)>19:continue
            j=int(i);t=i-j;p=[a+(b-a)*t for a,b in zip(c.at(j,s*o),c.at(j+1,s*o))];ff,rr=frame(c,j)
            back=(p[0]+rr[0]*s*.2,p[1]+rr[1]*s*.2)
            oriented(seats,(p[0],p[1],p[2]+z+.4),ff,rr,(.46,.42,.05));oriented(seats,(back[0],back[1],p[2]+z+.62),ff,rr,(.46,.05,.42))
            if random_.random()<.72:
                if crowd is None:person(people,(p[0],p[1],p[2]+z+.42),ff,rr,-s,random_)
                else:crowd.append((p[0]-rr[0]*s*.05,p[1]-rr[1]*s*.05,p[2]+z,math.degrees(math.atan2(-rr[1]*s,-rr[0]*s))))
    for i in range(first,last+1,8):
        top=crest+4.6;steel.tube(c.at(i,s*(depth+.1),-2),c.at(i,s*(depth+.1),top),.16,.14,10);steel.tube(c.at(i,s*(depth+.1),top),c.at(i,s*(offset-1.5),top+1.1),.13,.08,10);steel.tube(c.at(i,s*(depth+.1),top-1.8),c.at(i,s*(offset+3.5),top+.7),.07,.07,8)
    strip(roof,[(s*(offset-2),crest+5.85),(s*(depth+.8),crest+4.72)]);strip(roof,[(s*(depth+.8),crest+4.58),(s*(offset-2),crest+5.68),(s*(offset-2),crest+5.85)])
    return [m for m in (concrete,seats,people,steel,roof) if m.tr]

def person(mesh,p,f,r,facing,rng):
    """Seated figure: legs, tapered torso, arms and head. UV holds a clothing colour cell."""
    lean=rng.uniform(-.05,.12);cell=(rng.random(),rng.random());skin=(rng.random(),2.5);q=lambda a,b,z:(p[0]+f[0]*a+r[0]*b*facing,p[1]+f[1]*a+r[1]*b*facing,p[2]+z)
    def limb(a,b,r1,r2,uv,sides=7):
        k=len(mesh.p);mesh.tube(a,b,r1,r2,sides)
        for j in range(k,len(mesh.p)):mesh.uv[j]=uv
    jeans=(cell[1],1.5);turn=rng.uniform(-.05,.05)
    limb(q(turn,-.02,.02),q(turn,lean,.48),.15,.19,cell,9);limb(q(turn,lean,.48),q(turn,lean,.57),.19,.07,cell,9)
    limb(q(turn,lean+.01,.55),q(turn,lean+.02,.70),.085,.10,skin,8);limb(q(turn,lean+.02,.70),q(turn,lean+.0,.80),.105,.045,(cell[1],3.5),8)
    for side in (-1,1):
        limb(q(side*.09,.0,.05),q(side*.11,.40,.06),.075,.06,jeans);limb(q(side*.11,.40,.06),q(side*.11,.38,-.36),.055,.045,jeans)
        limb(q(turn+side*.21,lean,.45),q(side*.17,.25,.16),.055,.04,cell)

def buildings(c,g,land,crowd=None,stands=((24,64,21.,14,5),)):
    parts=[m for s in stands for m in stand(c,g,land,*s,crowd)]
    glass=Mesh('Glass',g.material('DarkGlass',(.02,.03,.04),.08));wall=Mesh('Wall',g.material('Cladding',(.72,.73,.72),.5));dark=Mesh('Shutters',g.material('SignBack',(.09,.1,.11),.6))
    # Race control: two glazed floors over garage doors.
    i=c.count-46;s=c.outside;f,r=frame(c,i);width=62.
    def block(o,z,depth,height,mesh,w=width):p=c.at(i,s*(o+depth*.5),z+height*.5);oriented(mesh,p,f,r,(w,depth,height))
    block(22,-3,11,6.6,wall);block(21.2,3.6,12.6,.5,wall);block(22.4,4.1,10,2.6,glass);block(21.2,6.7,12.6,.45,wall);block(23,7.15,8,2.5,glass,36);block(21.6,9.65,11,.4,wall,42)
    for k in range(10):
        p=c.at(i,s*21.97,1.55);a=-27+k*6;oriented(dark,(p[0]+f[0]*a,p[1]+f[1]*a,p[2]),f,r,(4.8,.12,3.3))
    for k in range(32):
        p=c.at(i,s*22.35,5.4);a=-31+k*2;oriented(wall,(p[0]+f[0]*a,p[1]+f[1]*a,p[2]),f,r,(.09,.14,2.6))
    g.mesh('CircuitBuildings',[*parts,glass,wall,dark])
