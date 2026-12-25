"""Cherry trees for wild_kit.py: branches grown towards light (space colonisation), bark tubes and geometric flowers."""
import math
import numpy as np
from wild_kit import Part,add,join,unit

UP=np.array([0,1,0.])

def crown(rng,count,radius,low,high,lean,droop):
    """Attraction points in a wide umbrella, denser near its surface."""
    out=[]
    while len(out)<count:
        p=rng.uniform(-1,1,3);r=math.hypot(p[0],p[2])
        if r>1 or p[1]<-.55 or r*r+max(p[1],0)**2>1 or rng.random()>.25+.75*(r*r+p[1]**2):continue
        lobes=1+.16*math.sin(3*math.atan2(p[2],p[0])+1.3)+.1*math.sin(5*math.atan2(p[2],p[0]));x,z=p[0]*radius*lobes,p[2]*radius*lobes;y=low+(high-low)*(.38+.62*p[1])-droop*r**3*(high-low)
        if y>low*.55:out.append((x+lean[0],y,z+lean[1]))
    return np.array(out)

def grow(rng,points,trunk,step=.16,reach=2.4,stop=.36,rounds=170):
    """Returns node positions and parents."""
    nodes=[np.array(p,float) for p in trunk];parent=[-1,*range(len(trunk)-1)];near=np.full(len(points),1e9);who=np.zeros(len(points),int);alive=np.ones(len(points),bool);seen=0
    for _ in range(rounds):
        new=np.array(nodes[seen:])
        if len(new):
            d=np.linalg.norm(points[:,None]-new[None],axis=2);k=d.argmin(1);better=d[np.arange(len(points)),k]<near;near=np.where(better,d[np.arange(len(points)),k],near);who=np.where(better,k+seen,who);seen=len(nodes)
        alive&=near>stop;use=alive&(near<reach*(3 if _<25 else 1))
        if not use.any():break
        pull=np.zeros((len(nodes),3));here=np.array(nodes);d=unit(points[use]-here[who[use]]);np.add.at(pull,who[use],d);ids=np.unique(who[use]);added=0
        for i in ids:
            back=here[i]-here[parent[i]] if parent[i]>=0 else UP;v=unit(unit(pull[i])+.35*unit(back)+rng.normal(size=3)*.16);q=here[i]+v*step
            if near.size and any(np.linalg.norm(q-nodes[j])<step*.3 for j in range(max(0,len(nodes)-4),len(nodes))):continue
            nodes.append(q);parent.append(int(i));added+=1
        if not added:break
    return np.array(nodes),np.array(parent)

def spurs(nodes,parent,rng,share=.75):
    """Short flowering side shoots on the outer branches."""
    n=len(nodes);thin=np.flatnonzero((radii(parent)<.03)&(parent>=0));thin=thin[rng.random(len(thin))<share];P=[nodes];K=[parent];base=n
    way=unit(nodes[thin]-nodes[parent[thin]]);side=unit(unit(rng.normal(size=(len(thin),3)))*1.1+way*.55+[0,.28,0]);last=thin;length=rng.uniform(.09,.2,(len(thin),1))
    for k in range(1,4):P.append(nodes[thin]+side*length*k+[0,-.01*k*k,0]+rng.normal(size=(len(thin),3))*.012);K.append(last);last=base+np.arange(len(thin));base+=len(thin)
    return np.concatenate(P),np.concatenate(K)

def radii(parent,tip=.0055,power=2.35,foot=.2):
    n=len(parent);area=np.zeros(n);kids=np.bincount(parent[parent>=0],minlength=n)
    for i in range(n-1,-1,-1):
        if kids[i]==0:area[i]=tip**power
        if parent[i]>=0:area[parent[i]]+=area[i]
    r=area**(1/power);return r*min(1.,foot/r[0]) if r[0]>foot else r

def limbs(nodes,parent,r,rng):
    """Follow the thickest child from each fork and sweep one smooth tube per limb."""
    n=len(nodes);kids=[[] for _ in range(n)]
    for i,p in enumerate(parent):
        if p>=0:kids[p].append(i)
    parts=[];stack=[(0,None)]
    while stack:
        i,start=stack.pop();chain=[start] if start is not None else [];chain.append(i)
        while kids[chain[-1]]:
            order=sorted(kids[chain[-1]],key=lambda k:-r[k]);stack+=[(k,chain[-1]) for k in order[1:]];chain.append(order[0])
        if len(chain)>=2:parts.append(tube(nodes[chain],np.r_[min(r[chain[0]],r[chain[1]]*1.15) if start is not None else r[chain[0]],r[chain[1:]]],rng,start is None))
    return parts

def tube(p,r,rng,is_trunk):
    if len(p)>3:
        for _ in range(2):p=np.concatenate([p[:1],(p[:-2]+2*p[1:-1]+p[2:])/4,p[-1:]])
    fine=is_trunk and len(p)<200;sides=16 if r[0]>.09 else 9 if r[0]>.035 else 5 if r[0]>.013 else 3
    if r[0]<=.013 and len(p)>4:keep=np.unique(np.r_[np.arange(0,len(p),2),len(p)-1]);p,r=p[keep],r[keep]
    d=unit(np.gradient(p,axis=0));u=np.cross(d[0],[.3,.1,1.]);u=unit(u);ang=np.linspace(0,math.tau,sides+1);ring_p,ring_n,uv=[],[],[];along=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))];phase=rng.uniform(0,6)
    for j in range(len(p)):
        u=unit(u-d[j]*(u@d[j]));v=np.cross(d[j],u);ring=np.cos(ang)[:,None]*u+np.sin(ang)[:,None]*v;q=np.full(sides+1,r[j])
        if r[0]>.05:q*=1+.10*np.sin(ang*3+phase+along[j]*1.9)+.07*np.sin(ang*5-phase+along[j]*4.1)+.05*math.sin(along[j]*9+phase)
        if is_trunk:q*=1+.75*math.exp(-along[j]/.22)*(1+.35*np.sin(ang*5+phase))
        ring_p.append(p[j]+ring*q[:,None]);ring_n.append(ring);uv.append(np.stack([ang/math.tau*max(1,round(r[0]*7)),np.full_like(ang,along[j]*.9)],1))
    k=np.arange(sides);w=sides+1;tri=np.concatenate([np.concatenate([np.stack([j*w+k,j*w+k+w+1,j*w+k+w],1),np.stack([j*w+k,j*w+k+1,j*w+k+w+1],1)]) for j in range(len(p)-1)])
    return Part('CherryBark',np.concatenate(ring_p),np.concatenate(ring_n),np.concatenate(uv),tri)

def flowers(at,facing,size,rng,spread=None):
    """Five notched petals per flower, slightly cupped. UV: distance from the centre, shade of the flower."""
    n=len(at);n0=unit(facing+rng.normal(size=(n,3))*.45);a=unit(np.cross(n0,rng.normal(size=(n,3))));b=np.cross(n0,a);turn=rng.uniform(0,math.tau,n);size=size*rng.uniform(.8,1.2,n);open_=rng.uniform(.10,.42,n);V,N,U,E=[],[],[],[];shade=rng.random(n)
    for k in range(5):
        t=turn+k*math.tau/5
        def ray(angle):return at+(a*np.cos(angle)[:,None]+b*np.sin(angle)[:,None])*size[:,None]+n0*(size*open_)[:,None]
        side=a*np.cos(t)[:,None]+b*np.sin(t)[:,None];normal=unit(n0-side*open_[:,None]*.8)
        for q,u in ((at,0),(ray(t-.53),1),(ray(t+.53),1)):V.append(q);N.append(normal);U.append(np.full(n,u))
    V=np.stack(V,1).reshape(-1,3);N=np.stack(N,1).reshape(-1,3);U=np.stack(U,1).reshape(-1);s=np.repeat(shade,15)
    return Part('CherryPetal',V,N,np.stack([U,s],1),np.arange(len(V)).reshape(-1,3),np.stack([np.zeros(len(V)),s],1))

def tree(rng,radius,low,high,trunk_height,lean,count,bunches,droop=.25,foot=.19):
    trunk=[(lean[0]*t*t*.5,trunk_height*t,lean[1]*t*t*.5) for t in np.linspace(0,1,max(4,int(trunk_height/.16)))];p=crown(rng,count,radius,low,high,lean,droop);nodes,parent=grow(rng,p,trunk);nodes,parent=spurs(nodes,parent,rng);r=radii(parent,foot=foot);parts=limbs(nodes,parent,r,rng)
    # Flowers sit in round bunches all along the thin wood.
    thin=np.flatnonzero((r<.021)&(nodes[:,1]>low*.5)&(parent>=0));kids=np.bincount(parent[parent>=0],minlength=len(nodes));w=np.where(kids[thin]==0,3.2,1.);w[r[thin]>.012]*=.6;pick=rng.choice(thin,bunches,p=w/w.sum());t=np.where(kids[pick]==0,rng.uniform(.75,1.15,bunches),rng.random(bunches))[:,None];mid=nodes[pick]*t+nodes[parent[pick]]*(1-t);per=rng.integers(8,15,bunches);who=np.repeat(np.arange(bunches),per);out=unit(rng.normal(size=(len(who),3))+[0,.25,0]);ball=rng.uniform(.04,.115,bunches)[who][:,None]
    parts.append(flowers(mid[who]+out*ball,out,.029,rng));wood=sum(len(q.tri) for q in parts[:-1]);print(f'  {len(nodes)} nodes, {wood} bark, {len(who)} flowers',flush=True);return parts

def fallen(rng,count,radius):
    """Loose petals lying on the ground, thicker in the middle of a drift."""
    r=radius*rng.random(count)**.6;a=rng.uniform(0,math.tau,count);c=np.stack([r*np.cos(a),rng.uniform(.002,.012,count),r*np.sin(a)],1);up=unit(np.array([[0,1,0]])+rng.normal(size=(count,3))*.28);s=unit(np.cross(up,rng.normal(size=(count,3))));f=np.cross(up,s);l=rng.uniform(.008,.014,(count,1));shade=rng.random(count)
    V=np.stack([c-f*l,c+s*l*.62,c+f*l,c-s*l*.62],1).reshape(-1,3);k=np.arange(count)[:,None]*4;return [Part('CherryPetal',V,np.repeat(up,4,0),np.stack([np.tile([.4,.8,1,.8],count),np.repeat(shade,4)],1),np.concatenate([k+[0,1,2],k+[0,2,3]],1).reshape(-1,3),np.stack([np.zeros(count*4),np.repeat(shade,4)],1))]

def coarse(petals,rng,share=.16,grow=2.3):
    """Fewer, larger flowers for trees that are only seen from far away."""
    p=petals.p.reshape(-1,15,3);pick=np.flatnonzero(rng.random(len(p))<share);mid=p[pick].mean(1,keepdims=True);cut=lambda a:a.reshape(len(p),15,-1)[pick].reshape(len(pick)*15,-1)
    return Part('FarPetal',((p[pick]-mid)*grow+mid).reshape(-1,3),cut(petals.n),cut(petals.uv),np.arange(len(pick)*15).reshape(-1,3),cut(petals.extra))

def grove(trees,count,wide,rng):
    """Crowns that grow into each other, of different size and height."""
    out=[]
    for k in range(count):
        a=k*2.39996+rng.uniform(-.5,.5);d=wide*math.sqrt((k+.3)/count);out.append(trees[rng.integers(len(trees))].moved(rng.uniform(.65,1.35),rng.uniform(0,6),(d*math.cos(a)*1.4,rng.uniform(-1.6,.2),d*math.sin(a)*.8)))
    return join(out)

def kit(g,rng):
    far=[]
    #                         radius low  high trunk lean        points bunches
    for name,args in (('CherryA',(4.6,2.9,8.0,2.2,(.3,.2),2300,9000)),('CherryB',(3.7,2.6,7.0,2.0,(-.5,.3),1700,6600)),('CherryC',(5.4,3.1,9.2,2.5,(.6,-.5),2700,11000)),('CherryD',(2.7,1.9,5.2,1.5,(.2,.3),1200,5200))):
        parts=join(tree(rng,*args,droop=.3 if name!='CherryB' else .5,foot={'CherryA':.21,'CherryB':.16,'CherryC':.26,'CherryD':.11}[name]));add(g,name,[p for p in parts if p.slot=='CherryPetal']);add(g,name+'_Wood',[p for p in parts if p.slot!='CherryPetal'])
        far.append(coarse(next(p for p in parts if p.slot=='CherryPetal'),rng))
    for name,count,wide in (('GroveA',8,11.),('GroveB',5,7.5),('GroveC',11,15.)):add(g,name,grove(far,count,wide,rng))
    add(g,'PetalsA',fallen(rng,420,1.1));add(g,'PetalsB',fallen(rng,260,.9))
