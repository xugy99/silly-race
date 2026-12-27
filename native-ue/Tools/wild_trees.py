"""Trees, undergrowth, stones and timber for wild_kit.py. Needles and petals are real geometry, so no cut-out masks are needed on trees."""
import math
import numpy as np
from wild_kit import Part,Scan,add,centred,decimate,join,patch,unit

UP=np.array([0,1,0],np.float32)

# ---------------------------------------------------------------- scanned conifers
def components(part):
    """Label connected pieces after welding by position; returns a label per vertex."""
    q=np.round(part.p*1e5).astype(np.int64);key=q[:,0]*73856093^q[:,1]*19349663^q[:,2]*83492791;_,weld=np.unique(key,return_inverse=True)
    label=np.arange(weld.max()+1);t=weld[part.tri.astype(np.int64)]
    while True:
        low=label[t].min(1);new=label.copy()
        for k in range(3):np.minimum.at(new,t[:,k],low)
        new=new[new]
        if (new==label).all():break
        label=new
    _,dense=np.unique(label,return_inverse=True);return dense[weld]

def strips(part,label,pick,wide,taper,snow,rng):
    """Replace each picked piece with one flat blade along its longest axis, a little wider so fewer blades cover the same area."""
    ids=np.flatnonzero(pick);index=np.full(label.max()+1,-1);index[ids]=np.arange(len(ids));l=index[label];keep=l>=0;l=l[keep];p=part.p[keep].astype(np.float64);uv=part.uv[keep];n=len(ids)
    count=np.bincount(l,minlength=n)[:,None];mid=np.stack([np.bincount(l,p[:,k],n) for k in range(3)],1)/count;q=p-mid[l]
    cov=np.stack([np.bincount(l,q[:,a]*q[:,b],n) for a in range(3) for b in range(3)],1).reshape(-1,3,3)/count[:,:,None];_,axes=np.linalg.eigh(cov)
    along,across=axes[:,:,2],axes[:,:,1];face=axes[:,:,0]
    t=(q*along[l]).sum(1);w=np.abs((q*across[l]).sum(1));lo=np.full(n,1e9);hi=-lo.copy();np.minimum.at(lo,l,t);np.maximum.at(hi,l,t);half=np.zeros(n);np.maximum.at(half,l,w)
    # The base of a needle is the end nearer to its twig: the pieces are written base first.
    first=np.zeros(n);first[l[::-1]]=t[::-1];flip=first>(lo+hi)/2;base=np.where(flip,hi,lo)[:,None];tip=np.where(flip,lo,hi)[:,None];half=np.maximum(half,.0006)[:,None]*wide
    cu=np.stack([np.bincount(l,uv[:,k],n) for k in range(2)],1)/count
    face*=np.where(face[:,1:2]<0,-1,1);corners=np.stack([mid+along*base-across*half,mid+along*base+across*half,mid+along*tip+across*half*taper,mid+along*tip-across*half*taper],1)
    white=np.repeat((rng.random(n)<snow*(.35+.65*np.abs(face[:,1]))).astype(np.float32),4);shade=np.repeat(rng.random(n).astype(np.float32),4)
    k=np.arange(n)[:,None]*4;tri=np.concatenate([k+[0,1,2],k+[0,2,3]],1).reshape(-1,3)
    return Part(part.slot.replace('twig','needles'),corners.reshape(-1,3),np.repeat(face,4,0),np.repeat(cu,4,0),tri,np.stack([white,shade],1))

def pillows(part,label,sizes,rng,share,sink):
    """Snow lying along the twigs: a soft hexagonal ridge on each stem, sagging at the ends."""
    out_p,out_n,tri=[],[],[];chosen=np.flatnonzero(sizes>=60);chosen=chosen[rng.random(len(chosen))<share];order=np.argsort(label,kind='stable');starts=np.searchsorted(label[order],chosen);ends=np.searchsorted(label[order],chosen,side='right');base=0
    for a,b in zip(starts,ends):
        p=part.p[order[a:b]];mid=p.mean(0);q=p-mid;axis=np.linalg.svd(q[::max(1,len(q)//24)],full_matrices=False)[2][0];t=q@axis;length=(t.max()-t.min())*.5
        if length<.05:continue
        side=np.cross(axis,UP);m=np.linalg.norm(side)
        if m<.35:continue
        side/=m;r=float(np.clip(length*.34,.03,.12))*rng.uniform(.7,1.25);rings=5
        for j in range(rings):
            s=j/(rings-1)*2-1;fat=max(.12,1-s**4)*r;c=mid+axis*s*length*.95+UP*(-sink*r+.25*r*(1-s*s));wob=rng.uniform(.8,1.2)
            for u,h in ((-1.1,-.28),(-.8,.30),(-.25,.62),(.35,.58),(.85,.24),(1.1,-.28)):out_p.append(c+side*u*fat*wob+UP*h*fat);out_n.append(side*u*.7+UP*(h+.35))
        for j in range(rings-1):
            for k in range(5):o=base+j*6+k;tri+=[(o,o+1,o+7),(o,o+7,o+6)]
        base+=rings*6
    p=np.array(out_p,np.float32);return Part('SnowClump',p,unit(np.array(out_n,np.float32)),p[:,[0,2]]*.5,tri)

def conifer(name,node,keep,wide,rng,taper=.45,snow=0.,stems=.3,trunk=.4,small=60):
    parts=[]
    for part in Scan(name).parts(node):
        if not part.slot.endswith('_twig'):parts.append(decimate(part,trunk) if 'trunk' in part.slot else part);continue
        label=components(part);sizes=np.bincount(label[part.tri[:,0]],minlength=label.max()+1);needle=(sizes>0)&(sizes<small)
        parts.append(strips(part,label,needle&(rng.random(len(sizes))<keep),wide,taper,snow,rng))
        stem=~needle[label[part.tri[:,0]]];parts.append(decimate(Part(part.slot,part.p,part.n,part.uv,part.tri[stem]),stems))
        if snow:parts.append(pillows(part,label,sizes,rng,.85,.1))
    mid=np.concatenate([p.p for p in parts if 'trunk' in p.slot]);foot=mid[mid[:,1]<mid[:,1].min()+.6].mean(0)
    return [p.moved(at=(-foot[0],0,-foot[2])) for p in parts]

def clothed(parts,rng,wide=1.32,low=1.1):
    """Firs in the open keep their lower branches: repeat the middle of the crown further down, wider."""
    leaves=np.concatenate([p.p[:,1] for p in parts if p.slot.endswith('_needles')]);base,top=np.percentile(leaves,3),leaves.max();span=min((top-base)*.62,base-low+.8);shift=base-low;out=list(parts);a=rng.uniform(1.4,2.4);c,s=math.cos(a),math.sin(a);turn=np.array([[c,0,s],[0,1,0],[-s,0,c]],np.float32)
    for p in parts:
        if 'trunk' in p.slot or 'dead' in p.slot:continue
        y=p.p[:,1][p.tri].mean(1);tri=p.tri[(y>base-.4)&(y<base+span)]
        if not len(tri):continue
        used,back=np.unique(tri,return_inverse=True);q=p.p[used]@turn.T;t=np.clip((q[:,1]-base)/span,0,1);q[:,[0,2]]*=(wide-(wide-1.05)*t)[:,None];q[:,1]-=shift;out.append(Part(p.slot,q,p.n[used]@turn.T,p.uv[used],back.reshape(-1,3),p.extra[used]))
    return join(out)

# ---------------------------------------------------------------- undergrowth
def ribbon(points,width,slot,rng,shade,flat=UP):
    """Leaf strip through points; width(t) in metres."""
    p=np.asarray(points,np.float32);n=len(p);t=np.linspace(0,1,n);d=unit(np.gradient(p,axis=0));s=np.cross(d,flat);s=unit(np.where(np.linalg.norm(s,axis=1,keepdims=True)<.05,[[1,0,0]],s));w=np.array([width(x) for x in t],np.float32)[:,None]
    v=np.concatenate([p-s*w,p+s*w]);k=np.arange(n-1);tri=np.concatenate([np.stack([k,k+n,k+n+1],1),np.stack([k,k+n+1,k+1],1)]);normal=unit(np.cross(s,d));return Part(slot,v,np.concatenate([normal,normal]),np.concatenate([np.stack([t*0,t],1),np.stack([t*0+1,t],1)]),tri,np.tile([[0,shade]],(2*n,1)))

def bracken(rng,fronds=9,size=.95):
    """One fern: arching fronds with paired leaflets that are cut into lobes."""
    out=[]
    for f in range(fronds):
        yaw=math.tau*f/fronds+rng.uniform(-.35,.35);length=size*rng.uniform(.7,1.15);rise=rng.uniform(.55,.95);d=np.array([math.cos(yaw),0,math.sin(yaw)]);side=np.array([-d[2],0,d[0]]);shade=rng.random()
        spine=lambda t:d*length*(t*.95)+UP*length*(rise*math.sin(t*2.05)*.72)
        out.append(ribbon([spine(t) for t in np.linspace(0,1,7)],lambda t:.005*(1-t)+.001,'Bracken',rng,shade))
        for k in range(17):
            t=.2+.8*(k+.5)/17;p=spine(t);ahead=unit(spine(min(1,t+.03))-p) if t<.97 else d;reach=length*.34*math.sin(min(1,(1.05-t)*1.25)*math.pi/2)*rng.uniform(.85,1.1)
            for s in (-1,1):
                tip=p+side*s*reach+ahead*reach*.35-UP*reach*.22;q=p+(tip-p)*.5+UP*reach*.05;wide=reach*.17
                out.append(ribbon([p,p+(q-p)*.5,q,q+(tip-q)*.5,tip],lambda x:wide*(1.02-x)**.7*(.72+.28*math.cos(x*22)),'Bracken',rng,shade*.7+.3*rng.random(),flat=ahead*.15+UP))
    return join(out)

def scans(name,nodes,scale=1.):return [[p.moved(scale) for p in centred(list(Scan(name).parts(n)))] for n in nodes]
def split(parts,limit):
    """Separate a scan that holds several plants side by side."""
    part=parts[0];label=np.floor((part.p[:,0]-part.p[:,0].min())/limit).astype(int);out=[]
    for k in range(label.max()+1):
        tri=part.tri[(label[part.tri]==k).all(1)]
        if len(tri)<200:continue
        used,inv=np.unique(tri,return_inverse=True);out.append(centred([Part(part.slot,part.p[used],part.n[used],part.uv[used],inv.reshape(-1,3))]))
    return out

# ---------------------------------------------------------------- stones, timber and straw
def stone(rng,detail=2,slot='LooseStone',cuts=9):
    """Broken rock: a ball sliced by random planes, flat-sided like crushed gravel."""
    import bpy
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail,radius=1);o=bpy.context.object;m=o.data;p=np.empty(len(m.vertices)*3,np.float32);m.vertices.foreach_get('co',p);p=p.reshape(-1,3)[:,[0,2,1]].copy();tri=np.array([t.vertices[:] for t in m.polygons])[:,[0,2,1]];bpy.data.objects.remove(o)
    for _ in range(cuts):
        d=unit(rng.normal(size=3));h=rng.uniform(.5,.85);over=np.maximum(p@d-h,0);p-=over[:,None]*d
    p*=rng.uniform(.65,1.15,3);p*=[1,.72,1];flat=p[tri].reshape(-1,3);n=np.repeat(unit(np.cross(p[tri[:,1]]-p[tri[:,0]],p[tri[:,2]]-p[tri[:,0]])),3,0);smooth=unit(p)
    return [Part(slot,flat,unit(n+smooth[tri].reshape(-1,3)*.6),flat[:,[0,2]]*.5,np.arange(len(flat)).reshape(-1,3),np.tile([[0,rng.random()]],(len(flat),1)))]

def gravel_patch(rng,count,radius,sizes):
    """Loose stones on and beside the road; many small, few large."""
    items=[stone(rng,1) for _ in range(14)];out=[]
    for _ in range(count):
        r=radius*math.sqrt(rng.random());a=rng.uniform(0,math.tau);s=sizes[0]+(sizes[1]-sizes[0])*rng.random()**3;out+=[p.moved(s,rng.uniform(0,math.tau),(r*math.cos(a),s*.18,r*math.sin(a)),tuple(rng.uniform(-.5,.5,2))) for p in items[rng.integers(14)]]
    return join(out)

def cylinder(a,b,r1,r2,slot,sides=14,wobble=0.,rng=None,steps=1,caps=None,scale=1.):
    a,b=np.asarray(a,np.float32),np.asarray(b,np.float32);d=unit(b-a);u=unit(np.cross(d,UP if abs(d[1])<.9 else [1,0,0]));v=np.cross(d,u);length=float(np.linalg.norm(b-a));ang=np.linspace(0,math.tau,sides+1);ring=np.cos(ang)[:,None]*u+np.sin(ang)[:,None]*v;p,n,uv=[],[],[];phase=rng.uniform(0,6) if rng is not None else 0
    for j in range(steps+1):
        t=j/steps;r=(r1+(r2-r1)*t)*(1+wobble*np.sin(ang*3+phase+t*5)+wobble*.6*np.sin(ang*5-phase*2+t*3))[:,None];p.append(a+(b-a)*t+ring*r);n.append(ring);uv.append(np.stack([ang*max(r1,r2)*scale,np.full_like(ang,t*length*scale)],1))
    k=np.arange(sides);w=sides+1;tri=np.concatenate([np.concatenate([np.stack([j*w+k,j*w+k+w+1,j*w+k+w],1),np.stack([j*w+k,j*w+k+1,j*w+k+w+1],1)]) for j in range(steps)]);out=[Part(slot,np.concatenate(p),np.concatenate(n),np.concatenate(uv),tri)]
    if caps:
        for centre,ring_,normal in ((a,p[0],-d),(b,p[-1],d)):
            q=np.concatenate([[centre],ring_]);uv=np.concatenate([[[.5,.5]],np.stack([.5+.5*np.cos(ang),.5+.5*np.sin(ang)],1)]);out.append(Part(caps,q,np.tile(normal,(len(q),1)),uv,np.stack([np.zeros(sides,int),k+1,k+2],1),np.tile([[0,.5]],(len(q),1))))
    return out

def log_pile(rng,length=4.8):
    """Stacked spruce logs along local X, with stakes."""
    out=[];rows=((6,.0),(5,.29),(4,.58),(3,.86))
    for n,h in rows:
        for k in range(n):
            r=rng.uniform(.135,.185);z=(k-(n-1)/2)*.36+rng.uniform(-.02,.02);x=rng.uniform(-.18,.18);out+=cylinder((-length/2+x,h+.17,z),(length/2+x,h+.17+rng.uniform(-.02,.02),z+rng.uniform(-.03,.03)),r,r*rng.uniform(.86,.97),'LogBark',18,.035,rng,7,'LogEnd',.9)
    for x in (-1.5,1.5):
        for s in (-1,1):out+=cylinder((x,-.3,s*1.2),(x,1.35,s*1.24),.05,.045,'LogBark',8,.05,rng,2,'LogEnd')
    return join(out)

def fallen(rng,length=9.):
    """Wind-blown trunk with broken branch stubs, lying along X."""
    out=cylinder((-length/2,.24,0),(length/2,.13,.25),.27,.09,'LogBark',18,.05,rng,14,'LogEnd',.9)
    for _ in range(26):
        x=rng.uniform(-length*.25,length*.5);a=rng.uniform(-1.9,1.9);l=rng.uniform(.15,.9)*(1-abs(x)/length);d=np.array([.35,math.cos(a),math.sin(a)]);p=np.array([x,.2,.1]);out+=cylinder(p,p+d*l,.022,.007,'LogBark',6,.06,rng,2)
    return join(out)

def bale(rng):
    """Straw bale 1.05 x .48 x .5 m: a soft lumpy block covered in loose straws and tied with two strings."""
    import bpy
    bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.scale=(1.05,.5,.48);bpy.ops.object.transform_apply(scale=True);m=o.modifiers.new('b','BEVEL');m.width=.05;m.segments=3;m=o.modifiers.new('s','SUBSURF');m.subdivision_type='SIMPLE';m.levels=m.render_levels=3
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();e.calc_loop_triangles();p=np.array([v.co[:] for v in e.vertices],np.float32)[:,[0,2,1]];tri=np.array([t.vertices[:] for t in e.loop_triangles])[:,[0,2,1]];n=np.array([v.normal[:] for v in e.vertices],np.float32)[:,[0,2,1]];bpy.data.objects.remove(o)
    waves=sum(np.sin(p@rng.normal(size=3)*w+rng.uniform(0,6)) for w in (9,17,31))/3;pinch=np.exp(-((np.abs(p[:,0])-.27)/.03)**2);p=p+n*(waves*.012-pinch*.02)[:,None];p[:,1]+=.24
    out=[Part('Straw',p,n,np.stack([p[:,0]+p[:,2]*.3,p[:,1]+p[:,2]],1)*1.4,tri,np.tile([[0,.5]],(len(p),1)))]
    pick=rng.integers(len(tri),size=2600);c=p[tri[pick]].mean(1);normal=n[tri[pick,0]];d=unit(rng.normal(size=(2600,3))*[1.6,.5,1]);d=unit(d-normal*(d*normal).sum(1,keepdims=True)*.8+normal*rng.uniform(0,.35,(2600,1)));l=rng.uniform(.04,.14,(2600,1));w=np.cross(d,normal)*.0022;c=c+normal*.004
    q=np.stack([c-d*l*.5-w,c-d*l*.5+w,c+d*l*.5+w,c+d*l*.5-w],1).reshape(-1,3);k=np.arange(2600)[:,None]*4;out.append(Part('Straw',q,np.repeat(normal,4,0),np.repeat(rng.random((2600,2)),4,0),np.concatenate([k+[0,1,2],k+[0,2,3]],1).reshape(-1,3),np.repeat(np.stack([np.zeros(2600),rng.random(2600)],1),4,0)))
    return join(out)

# ---------------------------------------------------------------- the three kits
WOOD=('_twig','_bark','_trunk','_dead')
def conifers(g,rng,names,snow=0.):
    table={'FirTallA':('fir_tree_01','fir_tree_01_a_LOD0',.34,2.6,.45),'FirTallB':('fir_tree_01','fir_tree_01_b_LOD0',.40,2.4,.45),'FirTallC':('fir_tree_01','fir_tree_01_c_LOD0',.75,2.0,.45),
        'FirFullA':('fir_tree_01','fir_tree_01_b_LOD0',.34,2.6,.45),'FirFullB':('fir_tree_01','fir_tree_01_c_LOD0',.70,2.1,.45),
        'PineTallA':('pine_tree_01','pine_tree_01_a_LOD0',.42,1.35,.5),'PineTallB':('pine_tree_01','pine_tree_01_b_LOD0',.46,1.35,.5),'PineTallC':('pine_tree_01','pine_tree_01_c_LOD0',.40,1.4,.5)}
    for name in names:                   # planting.py expects the two meshes of each tree
        scan,node,keep,wide,taper=table[name];full='Full' in name;tree=conifer(scan,node,keep,wide,rng,taper,snow,stems=.45 if 'A' in name else .6);tree=clothed(tree,rng) if full else tree;label=('Snow' if snow else '')+name;is_wood=lambda p:any(w in p.slot for w in WOOD)
        add(g,label,[p for p in tree if not is_wood(p)]);add(g,label+'_Wood',[p for p in tree if is_wood(p)])
        if name=='FirFullB':add(g,'DistantFir',[p for p in tree if not is_wood(p)])     # planted far from the road, where wood does not show

def undergrowth(g,rng):
    ferns=[bracken(rng,int(rng.integers(7,11)),rng.uniform(.75,1.05)) for _ in range(5)];add(g,'FernA',ferns[0]);add(g,'FernB',patch(ferns,4,.55,(.55,.95),rng,.12));add(g,'FernC',patch(ferns,7,.95,(.5,1.),rng,.15))
    tall=[*split(list(Scan('shrub_01').parts('shrub_01_a')),.52),*split(list(Scan('shrub_04').parts('shrub_04')),.15)];nettles=scans('nettle_plant',['nettle_plant_tall_a_LOD0','nettle_plant_tall_b_LOD0','nettle_plant_medium_a_LOD0'],1.)
    add(g,'WeedsA',patch(nettles,16,.6,(3.4,5.2),rng,.16));add(g,'WeedsB',patch(tall[:5],9,.55,(1.8,2.9),rng,.2));add(g,'WeedsC',patch(tall[5:] or tall,14,.6,(2.6,4.6),rng,.2))

def timber(g,rng):
    add(g,'LogPile',log_pile(rng));add(g,'FallenA',fallen(rng));add(g,'FallenB',fallen(rng,6.5));add(g,'Bale',bale(rng))
    for name,scan,ratio in (('StumpA','tree_stump_01',.5),('StumpB','tree_stump_02',.4),('DeadwoodA','dead_tree_trunk',.35),('DeadwoodB','dead_tree_trunk_02',.4)):add(g,name,[decimate(p,ratio) for p in Scan(scan).parts(scan)])
    sticks=scans('dry_branches_medium_01',[f'dry_branches_medium_01_{k}' for k in 'abc']);add(g,'Sticks',patch(sticks,9,1.1,(.6,1.2),rng,.1,0.))

def stones(g,rng):
    add(g,'GravelA',gravel_patch(rng,150,.9,(.008,.034)));add(g,'GravelB',gravel_patch(rng,110,.8,(.010,.055)))
    add(g,'CobbleA',gravel_patch(rng,16,.7,(.05,.15)));add(g,'Boulder',[decimate(p,.6) for p in Scan('boulder_01').parts('boulder_01')])

def forest(g,rng):conifers(g,rng,('FirTallA','FirTallB','FirTallC','PineTallA','PineTallB','PineTallC'));undergrowth(g,rng);timber(g,rng);stones(g,rng);conifers(g,rng,('FirFullA','FirFullB'))
def lake(g,rng):conifers(g,rng,('FirFullA','FirFullB','FirTallB','FirTallC','PineTallB'));undergrowth(g,rng)
def blossom(g,rng):
    import wild_cherry
    wild_cherry.kit(g,rng);conifers(g,rng,('FirFullA','FirFullB'));undergrowth(g,rng);stones(g,rng)
    flowers=scans('celandine_01',[f'celandine_01_{k}_LOD0' for k in 'abcde']);add(g,'Flowers',patch(flowers,16,.6,(.8,1.35),rng,.1));add(g,'Bale',bale(rng));add(g,'StumpA',[decimate(p,.4) for p in Scan('tree_stump_01').parts('tree_stump_01')])
def alpine(g,rng):
    conifers(g,rng,('FirTallA','FirFullA','FirFullB'),snow=.62)
    lumps=[]
    for name in ('SnowLumpA','SnowLumpB'):
        items=[stone(rng,2,'SnowClump',5) for _ in range(6)];out=[]
        for _ in range(22):
            r=.75*math.sqrt(rng.random());a=rng.uniform(0,math.tau);s=.04+.19*rng.random()**2.5;out+=[p.moved(s,rng.uniform(0,6),(r*math.cos(a),s*.3,r*math.sin(a)),tuple(rng.uniform(-.4,.4,2))) for p in items[rng.integers(6)]]
        add(g,name,join(out))
    add(g,'Boulder',[decimate(p,.6) for p in Scan('boulder_01').parts('boulder_01')]);add(g,'Crag',[decimate(p,.7) for p in Scan('mountainside').parts('mountainside')])
