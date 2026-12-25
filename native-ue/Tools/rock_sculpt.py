"""Sculpts sandstone buttes, canyon walls, blocks and sea stacks as voxel volumes, so faces overhang and joints cut deep.

Runs inside Blender's Python (numpy, openvdb). Units are metres, z=0 is the ground at the toe."""
import math
import numpy as np
import openvdb

F=np.float32
def smooth(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)

def lattice(axes,cell,rng):
    """Value noise on a regular grid: a random lattice interpolated along one axis at a time. Range about -1..1."""
    counts=[int((a[-1]-a[0])/c)+3 for a,c in zip(axes,cell)];out=rng.uniform(-1,1,counts).astype(F)
    for k,(a,c) in enumerate(zip(axes,cell)):
        u=(a-a[0])/c;i=u.astype(int);t=(u-i).astype(F);t=t*t*(3-2*t);shape=[1]*out.ndim;shape[k]=-1;out=np.take(out,i,k)*(1-t.reshape(shape))+np.take(out,i+1,k)*t.reshape(shape)
    return out

def points_noise(p,cell,seed):
    """Value noise at free points."""
    q=p/cell;i=np.floor(q).astype(np.int64);t=(q-i).astype(F);t=t*t*(3-2*t);out=np.zeros(len(p),F)
    def value(a,b,c):
        n=(a*374761393+b*668265263+c*2147483647%982451653+seed*974634777)&0xffffffff;n=((n^(n>>13))*1274126177)&0xffffffff;return ((n^(n>>16))&0xffff).astype(F)/32767.5-1
    for a in (0,1):
        for b in (0,1):
            for c in (0,1):out+=value(i[:,0]+a,i[:,1]+b,i[:,2]+c)*(t[:,0] if a else 1-t[:,0])*(t[:,1] if b else 1-t[:,1])*(t[:,2] if c else 1-t[:,2])
    return out

def surface(field,axes,step,fine=.05,seed=1):
    """Voxel field to (vertices, quads), with small relief pushed along the surface normal. Loose crumbs are dropped."""
    grid=openvdb.FloatGrid(background=float(3*step));grid.copyFromArray(np.clip(field,-3*step,3*step).astype(F));points,quads=grid.convertToQuads(0.)
    p=points.astype(F)*step+np.array([a[0] for a in axes],F);quads=np.asarray(quads,np.int64)
    n=np.cross(p[quads[:,2]]-p[quads[:,0]],p[quads[:,3]]-p[quads[:,1]]);normal=np.zeros_like(p)
    for k in range(4):np.add.at(normal,quads[:,k],n)
    normal/=np.linalg.norm(normal,axis=1,keepdims=True)+1e-9
    flat=1-.6*np.abs(normal[:,2]);move=sum(points_noise(p*np.array([1,1,1.8],F),c,seed+k)*a for k,(c,a) in enumerate(((1.7,1.),(.8,.6),(.43,.35))))*fine*flat
    return p+normal*move[:,None],quads[:,::-1]

def _hash(a,b,c,k):
    n=(a*374761393+b*668265263+c*1440662683+k*974634777)&0xffffffff;n=((n^(n>>13))*1274126177)&0xffffffff;return ((n^(n>>16))&0xffff).astype(F)/65535.

def facets(field,axes,cell,amount,seed,flat=1.):
    """Broken, planar faces: every random cell near the surface gets its own tilted plane. Changes the field in place."""
    ids=np.nonzero(np.abs(field)<amount*2.2);p=np.stack([axes[k][ids[k]] for k in range(3)],1)*np.array([1,1,1/flat],F);q=np.floor(p/cell).astype(np.int64);best=np.full(len(p),1e9,F);value=np.zeros(len(p),F)
    for a in (-1,0,1):
        for b in (-1,0,1):
            for c in (-1,0,1):
                i,j,k=q[:,0]+a,q[:,1]+b,q[:,2]+c;d=p-np.stack([(i+_hash(i,j,k,seed)),(j+_hash(i,j,k,seed+1)),(k+_hash(i,j,k,seed+2))],1)*cell;m=(d*d).sum(1);near=m<best
                tilt=np.stack([_hash(i,j,k,seed+3)-.5,_hash(i,j,k,seed+4)-.5,(_hash(i,j,k,seed+5)-.5)*.6],1);best=np.where(near,m,best);value=np.where(near,(d*tilt).sum(1)/cell*1.7+_hash(i,j,k,seed+6)-.5,value)
    field[ids]+=value*amount

def columns(X,Y,inside,cell,rng,gap=(.45,1.3),step_back=2.4):
    """Vertical joints: Voronoi columns kept where `inside(x,y)` is negative. Some joints are open, most are hairlines, and
    each column stands a little further out or back. Returns signed distance, joint depth and column number."""
    x0,x1,y0,y1=X.min()-3*cell,X.max()+3*cell,Y.min()-3*cell,Y.max()+3*cell;nx,ny=int((x1-x0)/cell)+1,int((y1-y0)/cell)+1
    sx=(x0+(np.arange(nx)[:,None]+rng.uniform(.05,.95,(nx,ny)))*cell).astype(F);sy=(y0+(np.arange(ny)[None,:]+rng.uniform(.05,.95,(nx,ny)))*cell).astype(F);keep=inside(sx,sy)<0;back=(step_back*rng.random((nx,ny))**1.6).astype(F);weight=rng.random((nx,ny)).astype(F)
    ci,cj=((X-x0)/cell).astype(int),((Y-y0)/cell).astype(int);around=[(a,b) for a in range(-2,3) for b in range(-2,3)]
    at=lambda a,b:(np.clip(ci+a,0,nx-1),np.clip(cj+b,0,ny-1));best=np.full(X.shape,1e9,F);bi=np.zeros(X.shape,int);bj=bi.copy()
    for a,b in around:
        i,j=at(a,b);d=(X-sx[i,j])**2+(Y-sy[i,j])**2;m=d<best;best=np.where(m,d,best);bi=np.where(m,i,bi);bj=np.where(m,j,bj)
    own=keep[bi,bj];edge=np.full(X.shape,3*cell,F);crack=np.zeros(X.shape,F)
    for a,b in around:
        i,j=at(a,b);same=(i==bi)&(j==bj);d=((X-sx[i,j])**2+(Y-sy[i,j])**2-best)/(2*np.sqrt((sx[i,j]-sx[bi,bj])**2+(sy[i,j]-sy[bi,bj])**2)+1e-6);other=keep[i,j]!=own
        edge=np.where(~same&other,np.minimum(edge,d),edge);open_=np.clip((weight[i,j]*weight[bi,bj]-.22)*3.2,.10,1.6);crack=np.where(~same&~other,np.maximum(crack,open_*gap[1]*np.exp(-(d/(gap[0]*(.6+open_)))**2)),crack)
    return np.where(own,back[bi,bj]-edge,edge),np.where(own,crack,0),bi*ny+bj,nx*ny

def beds(z,rng,thick=(1.6,6.5),relief=.45,seam=.55):
    """Outline change per height: hard beds stand proud, thin seams between them are cut back."""
    out=np.zeros_like(z);at=z[0]-1
    while at<z[-1]:
        t=rng.uniform(*thick);m=(z>=at)&(z<at+t);out[m]=rng.uniform(-relief,relief);out+=seam*rng.uniform(.4,1.2)*np.exp(-((z-at)/.28)**2);at+=t
    kernel=np.array([.2,.6,.2]);return np.convolve(out,kernel,'same').astype(F)

def boxes(field,axes,step,items):
    """Union of worn, turned blocks: (centre, half size, yaw, tilt)."""
    for c,h,yaw,tilt in items:
        r=float(np.linalg.norm(h))+2*step;ids=[slice(max(0,int((c[k]-r-axes[k][0])/step)),max(0,int((c[k]+r-axes[k][0])/step)+1)) for k in range(3)];part=field[tuple(ids)]
        if not part.size:continue
        x,y,z=np.meshgrid(*(axes[k][ids[k]]-c[k] for k in range(3)),indexing='ij');cy,sy,ct,st=math.cos(yaw),math.sin(yaw),math.cos(tilt),math.sin(tilt)
        u,v=x*cy+y*sy,-x*sy+y*cy;u,w=u*ct+z*st,-u*st+z*ct;q=[np.abs(a)-b for a,b in zip((u,v,w),h)];d=np.maximum.reduce(q)+.18*np.maximum(0,q[0]+q[1]+.6*h[0])*.5
        np.minimum(part,d.astype(F),out=part)

def talus_slope(field,axes,height,gap=.8):
    """Join a loose slope given as a height map; low parts fall well below the ground so no edge shows."""
    np.minimum(field,(axes[2][None,None,:]-height[:,:,None])*gap,out=field)

def butte(seed,rx,ry,cliff,talus,run,step=.5,cell=13.,power=3.,spires=(),caves=4,blocks=330,ragged=.2):
    """A Monument Valley butte. rx, ry: half size of the cliff; talus: height of the slope below; run: its width."""
    rng=np.random.default_rng(seed);top=talus+cliff;edge=run*1.25+8;x=np.arange(-rx-edge,rx+edge,step,F);y=np.arange(-ry-edge,ry+edge,step,F);z=np.arange(-4,top+5,step,F);axes=(x,y,z);X,Y=np.meshgrid(x,y,indexing='ij')
    wide=lattice((x,y),(31,31),rng);mid=lattice((x,y),(11,11),rng);small=lattice((x,y),(3.7,3.7),rng)
    def outline(a,b):
        r=(np.abs(a/rx)**power+np.abs(b/ry)**power)**(1/power);angle=np.arctan2(b,a);wave=.10*np.sin(3*angle+seed)+.07*np.sin(7*angle+2*seed)+.05*np.sin(13*angle+seed*.7);d=(r-1-wave*1.1)*min(rx,ry)
        return d
    far=outline(X,Y)
    for sx,sy,sr,_ in spires:far=np.minimum(far,np.hypot(X-sx,Y-sy)-sr)
    plan,crack,number,count=columns(X,Y,outline,cell,rng);plan2,crack2,_,_=columns(X,Y,outline,cell*.42,rng,(.3,.7),0.);tall=talus+cliff*(1-ragged*rng.random(count).astype(F)**2.4)[number]
    alive=lattice(axes,(17,17,21),rng);seams=beds(z,rng,(3.,11.),.4,.5);h=(z-talus)/cliff
    # Thin-bedded cap rock steps back; the soft bed under the cliff is hollowed out.
    cap=np.clip((h-.87)/.13,0,1);thin=beds(z,rng,(.8,2.),.55,.45);profile=np.where(cap>0,seams*.3+thin+np.floor(cap*3)*1.5,seams)+np.exp(-((z-talus-1.6)/1.9)**2)*2.4+h*1.5
    field=plan[:,:,None]+crack[:,:,None]*np.clip(.75+alive*1.1,0,1.5)+crack2[:,:,None]*np.clip(.1-alive*1.4,0,1)+profile[None,None,:]*np.clip(.75+.5*alive[:,:,:],.2,1.3)+(wide*1.3+mid*.7)[:,:,None]
    field+=lattice(axes,(6,6,10),rng)*.6
    for _ in range(caves):
        # Shallow spall hollows with an arched roof.
        a=rng.uniform(0,math.tau);c=(math.cos(a)*rx*1.0,math.sin(a)*ry*1.0,talus+cliff*rng.uniform(.0,.35));r=(rng.uniform(5,11),rng.uniform(5,11),cliff*rng.uniform(.18,.42));d=((X-c[0])/r[0])[:,:,None]**2+((Y-c[1])/r[1])[:,:,None]**2+(np.maximum(0,z-c[2])/r[2])[None,None,:]**2+(np.minimum(0,z-c[2])/3.)[None,None,:]**2
        field=np.where(d<1.6,np.maximum(field,field+np.clip(1.15-np.sqrt(d),0,.35)*7.),field)
    field=np.maximum(field,z[None,None,:]-tall[:,:,None]+.6*mid[:,:,None]+.4*small[:,:,None])
    for sx,sy,sr,sh in spires:
        # Lone pillars: four-sided, thinner towards a blocky top.
        a=rng.uniform(0,1.5);u,v=(X-sx)*math.cos(a)+(Y-sy)*math.sin(a),(Y-sy)*math.cos(a)-(X-sx)*math.sin(a);round_=(np.abs(u)**4+np.abs(v*1.25)**4)**.25;width=sr*(1.12-.42*h+.10*np.sin(h*17+seed)+.07*np.sign(np.sin(h*31)))
        field=np.minimum(field,np.maximum(round_[:,:,None]-width[None,None,:]+profile[None,None,:]*.35+(mid*.5+small*.4)[:,:,None],z[None,None,:]-(talus+cliff*sh)))
    facets(field,axes,4.6,1.25,seed*10,1.5);facets(field,axes,1.7,.42,seed*10+9,1.3)
    # Shale slope: a rough rubble cone with washes and a few broken ledges.
    angle=np.arctan2(Y,X);wash=np.abs(lattice((x,y),(15,15),rng)+.45*small)*.9+np.abs(np.interp((angle*9+wide*2.2).ravel(),np.arange(-60,60),rng.uniform(-1,1,120)).reshape(X.shape))*.5
    reach=1-(np.maximum(0,far+2)/run)*(1+.16*wide);level=np.clip(reach,0,1);slope=talus*(.82*level**1.35+.18*level)+(wash-.55)*2.6*np.sin(np.pi*level)*talus/30+small*.35
    for height in rng.uniform(.18,.86,4):lip=talus*height+wide*2.2+mid*.8;slope+=1.5*np.clip(.6+mid,0,1.3)*(smooth(lip-.5,lip+.4,slope)-smooth(lip+.4,lip+6,slope))
    slope=np.where(reach>0,slope,0)-9*smooth(.0,-.12,reach)-.4;rubble=lattice(axes,(1.6,1.6,1.4),rng)*.4;talus_slope(field,axes,slope);field+=np.where(np.abs(field)<1.5,rubble*.6,0);items=[]
    for _ in range(blocks):
        i,j=rng.integers(0,len(x)),rng.integers(0,len(y))
        if not .03<reach[i,j]<.99:continue
        s=float(.55+3.1*rng.random()**4)*cliff/45;b=np.array([s,s*rng.uniform(.55,1),s*rng.uniform(.4,.85)]);items.append(((x[i],y[j],float(slope[i,j])+b[2]*.3),b,rng.uniform(0,math.tau),rng.uniform(-.6,.6)))
    boxes(field,axes,step,items);facets(field,axes,1.1,.22,seed*10+20);field[:,:,0]=1;return surface(field,axes,step,.10,seed)

def wall(seed,length,depth,height,step=.26,rubble=320):
    """A canyon wall that can be seen from all sides. Every bed is split by its own joints, so the face is a stack of
    square-cut ledges with shadow lines where soft layers have weathered back, above a bank of fallen blocks."""
    rng=np.random.default_rng(seed);k=min(1.15,height/19);apron=3+7*k;x=np.arange(-length/2-apron-4,length/2+apron+4,step,F);y=np.arange(-depth/2-apron-4,depth/2+apron+4,step,F);z=np.arange(-2.5,height+2,step,F);axes=(x,y,z);X,Y=np.meshgrid(x,y,indexing='ij')
    knots=np.arange(-length,length,9.);bend=rng.uniform(-2.6,2.6,len(knots))*k;cuts=np.sort(rng.uniform(-length*.55,length*.55,int(length/6.5)));proud=rng.uniform(-3.4,2.,len(cuts)+1)*k;behind=rng.uniform(-3.4,2.,len(cuts)+1)*k
    def inside(a,b):
        flat=np.ravel(a);middle=np.interp(flat,knots,bend).reshape(np.shape(a));part=np.searchsorted(cuts,flat).reshape(np.shape(a));d=b-middle
        return np.maximum(np.abs(d)-depth/2-np.where(d>0,proud[part],behind[part]),np.abs(a)-length/2+.3*np.abs(b))
    far=np.maximum(np.abs(Y-np.interp(X.ravel(),knots,bend).reshape(X.shape))-depth/2,np.abs(X)-length/2+.3*np.abs(Y));mid=lattice((x,y),(8,8),rng);small=lattice((x,y),(2.6,2.6),rng);field=np.full((len(x),len(y),len(z)),3.,F);at=-3.
    ends=np.clip((length*.52-np.abs(X))/(length*.30),0,1);crest=height*(.42+.58*smooth(0,1,ends));plan,crack,number,count=columns(X,Y,inside,6.5*min(1,k+.25),rng,(.16,.9*k),1.1*k);drop=rng.random(count).astype(F)[number];crest=crest*(1-.34*drop**1.5);soft=False;lamina=np.interp(z,np.arange(-3,height+3,.42),rng.uniform(-.17,.17,len(np.arange(-3,height+3,.42)))*k).astype(F);bite=np.maximum(0,lattice((x,y),(13,13),rng)-.25)*4.2*k
    while at<height:
        # Massive beds with thin soft partings between them; the partings weather back and throw a shadow line.
        soft=not soft and rng.random()<.8;thick=rng.uniform(.22,.60)*(.5+.5*k) if soft else rng.uniform(1.5,5.2)*(.30+.70*k);ids=np.nonzero((z>=at)&(z<at+thick))[0];up=max(0.,at/height);back=1.9*k*up**1.4+(rng.uniform(.45,1.1)*k if soft else rng.uniform(-.45,.55)*k)+3.4*k*max(0.,up-.70)/.30
        if len(ids):
            _,joint,cell,cells=columns(X,Y,lambda a,b:inside(a,b)-9,float(np.clip(thick*1.5,1.3,5.)),rng,(.11,.5*k),0.);pick=rng.random(cells).astype(F)[cell];layer=plan+crack+back+(0 if soft else joint*.8)+np.where(pick>.90,.9*k,0)-np.where(pick<.10,.35*k,0)+mid*.35*k+bite*(1-.6*up)
            layer=np.where(at+thick*.45>crest,1.5,layer).astype(F)
            for i in ids:field[:,:,i]=layer+.05*(z[i]-at)+lamina[i]
        at+=thick
    # Weather the arrises a little; the faces keep their planes.
    for axis in range(3):field=np.roll(field,1,axis)*.09+field*.82+np.roll(field,-1,axis)*.09
    facets(field,axes,2.3,.55*k,seed*10,1.2);facets(field,axes,.8,.17,seed*10+9)
    level=1-np.maximum(0,far)/apron;bank=height*.17*np.clip(level,0,1)**1.4*(1+.5*mid)+small*.24+lattice((x,y),(.9,.9),rng)*.13-6*smooth(.05,-.2,level)-.3;talus_slope(field,axes,bank);items=[]
    for _ in range(rubble):
        i,j=rng.integers(0,len(x)),rng.integers(0,len(y))
        if not .12<level[i,j]<.98:continue
        s=float(.22+1.9*rng.random()**4.5)*min(1.2,k+.3);b=np.array([s,s*rng.uniform(.6,1),s*rng.uniform(.4,.85)]);items.append(((x[i],y[j],float(bank[i,j])+b[2]*.45),b,rng.uniform(0,math.tau),rng.uniform(-.5,.5)))
    boxes(field,axes,step,items);facets(field,axes,.6,.10,seed*10+20);field[:,:,0]=1;return surface(field,axes,step,.045,seed)

def block(seed,size=1.):
    """One fallen sandstone block with split faces and worn edges, about 2 m across at size 1."""
    rng=np.random.default_rng(seed);step=.035*size;h=np.array([1.,rng.uniform(.6,.95),rng.uniform(.42,.75)])*size;axis=np.arange(-1.7*size,1.7*size,step,F);axes=(axis,axis,axis);x,y,z=np.meshgrid(*axes,indexing='ij');field=np.maximum.reduce([np.abs(x)-h[0],np.abs(y)-h[1],np.abs(z)-h[2]]).astype(F)
    for _ in range(9):
        n=rng.normal(size=3)*(1,1,.8);n/=np.linalg.norm(n);reach=float(np.abs(n)@h);field=np.maximum(field,x*n[0]+y*n[1]+z*n[2]-reach*rng.uniform(.62,.86))
    layer=np.interp(axis,np.linspace(-1.8*size,1.8*size,26),rng.uniform(-.028,.028,26)*size).astype(F);field+=layer[None,None,:]+lattice(axes,(.5*size,)*3,rng)*.03*size+lattice(axes,(.17*size,)*3,rng)*.014*size;facets(field,axes,.42*size,.10*size,seed*7);facets(field,axes,.15*size,.03*size,seed*7+9)
    p,q=surface(field,axes,step,.006*size,seed);p[:,2]+=h[2]*.72;return p,q

def stack(seed,radius,height,arch=False,step=.35):
    """Sea stack: tilted beds, a notch at the waterline, a broken top and boulders around the foot. z=0 is the sea."""
    rng=np.random.default_rng(seed);long=2.2 if arch else 1.15;pad=9;x=np.arange(-radius*long-pad,radius*long+pad,step,F);y=np.arange(-radius-pad,radius+pad,step,F);z=np.arange(-5,height+3,step,F);axes=(x,y,z);X,Y=np.meshgrid(x,y,indexing='ij')
    def outline(a,b):t=np.arctan2(b,a);return np.hypot(a/long,b)-radius*.8*(1+.16*np.sin(3*t+seed)+.1*np.sin(5*t+2*seed))
    plan,crack,number,count=columns(X,Y,outline,min(7.5,radius*.7),rng,(.35,1.2),1.8);spread=np.clip(np.hypot(X/long,Y)/radius,0,1);tall=height*(1-.38*spread**2.2)*(1-.3*rng.random(count).astype(F)[number]**1.5);alive=lattice(axes,(9,9,11),rng)
    knots=np.linspace(-30,height+30,70);tilted=(z[None,None,:]+.24*X[:,:,None]+.1*Y[:,:,None]);bed=np.interp(tilted.ravel(),knots,rng.uniform(-.55,.55,70)).reshape(tilted.shape).astype(F)
    field=plan[:,:,None]+crack[:,:,None]*np.clip(.7+alive,0,1.4)+bed+(z/height*radius*.22+1.5*np.exp(-((z-1.6)/1.4)**2))[None,None,:]+lattice(axes,(5,5,6),rng)*.6;field=np.maximum(field,z[None,None,:]-tall[:,:,None])
    if arch:
        c=radius*.55;hole=((X-c)/(radius*.62))[:,:,None]**2+((z-.5)/(height*.52))[None,None,:]**2;field=np.maximum(field,(1-np.sqrt(hole))*radius*.5)
    facets(field,axes,3.6,1.15,seed*10,.8);facets(field,axes,1.3,.36,seed*10+9);foot=outline(X,Y);skirt=2.4-1.1*np.maximum(0,foot)+lattice((x,y),(3.4,3.4),rng)*1.1;talus_slope(field,axes,np.where(foot<7,skirt,-8)-(3.5*np.clip(1-np.abs(X-radius*.55)/(radius*.6),0,1) if arch else 0));items=[]
    for _ in range(46):
        a=rng.uniform(0,math.tau);r=radius*.8+rng.uniform(0,5);s=float(.6+2.2*rng.random()**2.4);b=np.array([s,s*rng.uniform(.6,1),s*rng.uniform(.5,.9)]);items.append(((math.cos(a)*r*long,math.sin(a)*r,rng.uniform(-1.2,1.1)),b,rng.uniform(0,math.tau),rng.uniform(-.6,.6)))
    boxes(field,axes,step,items);facets(field,axes,.9,.2,seed*10+20);field[:,:,0]=1;return surface(field,axes,step,.09,seed)
