"""Feathers as small curved cards with a barb texture, laid over a surface like real contour feathers."""
import math
import numpy as np
from mathutils import Vector
import kit
from hero_shapes import *

def feather_maps(key,name,color,tip=None,seed=0):
    """Base colour and normal map of one feather: shaft in the middle, slanted barbs, shaded root. v runs from root to tip."""
    h,w=512,256;v,u=np.mgrid[0:h,0:w];v=v/(h-1);u=u/(w-1)*2-1;grain=noise(h,w,6,seed,5);slant=v+np.abs(u)*.30;barb=np.sin((slant*64+grain*.9)*math.pi);split=np.clip(np.sin((slant*5.5+np.sign(u)*.4+grain*.5)*TAU)*9-8.2,0,1)*np.clip((np.abs(u)-.35)/.5,0,1)   # barbs slant to the edge and part in a few places
    c=np.ones((h,w,3))*np.array(color);
    if tip is not None:k=np.clip((v-.52+.08*grain)/.16,0,1)[...,None];c=c*(1-k)+np.array(tip)*k
    shade=(.42+.58*np.clip(v/.42,0,1)**.8)*(1+.10*barb+.035*grain)*(1-.30*split)*(1-.34*np.clip((np.abs(u)-.55)/.45,0,1)**2)*(1-.30*np.clip((v-.86)/.14,0,1)**1.5);shaft=np.exp(-(u/.035)**2);c=c*shade[...,None]*(1-.18*shaft[...,None])
    height=barb*.55+shaft*2.4-split*1.2;gy,gx=np.gradient(height);n=np.stack([-gx*1.4,-gy*1.4,np.ones_like(height)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
    return {'base':picture(key,name,srgb(c)),'normal':picture(key,name+'_n',n*.5+.5)}

def feathers(name,places,mat,parent,backs=False,rows=8,seed=1):
    """One mesh of many feathers. places: (root, direction, normal, length, width, lift, curl)."""
    r=np.random.default_rng(seed);u=np.array((-1,-.55,0,.55,1.));t=np.linspace(0,1,rows);co=[];uv=[];faces=[];nc=len(u);shape=np.sqrt(np.sin(np.pi*np.clip(.05+.93*t**1.15,0,1)))
    quad=[((i+1)*nc+j,(i+1)*nc+j+1,i*nc+j+1,i*nc+j) for i in range(rows-1) for j in range(nc-1)]
    for p,d,n,L,W,lift,curl in places:
        p,d,n=np.array(p),np.array(d),np.array(n);d=d-n*d.dot(n);d/=np.linalg.norm(d)+1e-9;s=np.cross(n,d);w=W*.5*shape*(1+r.uniform(-.09,.09,rows));bend=r.uniform(-.10,.10)*L
        pos=(p+d*(L*t)[:,None]+n*(lift*L*t-curl*L*t*t+.0015)[:,None]+s*(bend*t*t)[:,None])[:,None,:]+s*(u[None,:]*w[:,None])[...,None]-n*((u*u)[None,:]*w[:,None]*.30)[...,None]
        base=len(co)*rows*nc;co.append(pos.reshape(-1,3));uv.append(np.stack([np.broadcast_to(u*.5+.5,(rows,nc)),np.broadcast_to(t[:,None],(rows,nc))],-1).reshape(-1,2));faces+=[tuple(base+k for k in q) for q in quad]
    count=len(co);co=np.concatenate(co);uv=np.concatenate(uv)
    if backs:shift=len(co);co=np.concatenate([co,co-np.repeat(np.array([n for _,_,n,*_ in places],float),rows*nc,0)*.0008]);uv=np.concatenate([uv,uv]);faces+=[tuple(k+shift for k in reversed(q)) for q in faces]
    m=bpy.data.meshes.new(name);m.from_pydata(co.tolist(),[],faces);idx=np.empty(len(m.loops),int);m.loops.foreach_get('vertex_index',idx);m.uv_layers.new(name='UVMap').data.foreach_set('uv',uv[idx].astype(np.float32).ravel());o=link(name,m,mat,parent);o['faces']='set';return o

def coat(on,spine,flow,length,step,around_step,seed=3,skip=None,width=.55,lift=.10,curl=.10):
    """Places for body feathers: staggered rings along a spine, each root found by a ray from the inside.
    length(s,angle) in metres; flow is the feather direction, a vector or a function of (point, spine tangent)."""
    r=np.random.default_rng(seed);pts=[Vector(p) for p in spine];total=sum((a-b).length for a,b in zip(pts,pts[1:]));n=max(2,int(total/step));line=resample(pts,n+1);out=[]
    for i,c in enumerate(line):
        t=(line[min(i+1,n)]-line[max(i-1,0)]).normalized();a=t.orthogonal().normalized();b=t.cross(a);probe=on.ray(c,a);radius=(probe[0]-c).length if probe else .1;k=max(6,int(TAU*radius/around_step))
        for j in range(k):
            q=TAU*(j+.5*(i%2)+r.uniform(-.22,.22))/k;d=a*math.cos(q)+b*math.sin(q);hit=on.ray(c+t*r.uniform(-.3,.3)*step,d)
            if not hit:continue
            p,nrm=hit
            if nrm.dot(d)<0:nrm=-nrm
            if skip and skip(p):continue
            L=length(i/n,p)*r.uniform(.85,1.15);f=flow(p,t) if callable(flow) else Vector(flow);f=f+Vector(r.normal(0,.10,3));out.append((p+nrm*.003,f,nrm,L,L*width*r.uniform(.9,1.1),lift*r.uniform(.6,1.5),curl))
    return out
