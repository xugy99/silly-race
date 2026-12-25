"""Car bodies from measured curves. One smooth ring runs round the car (nose, flank, tail), one round the cabin,
and patches close the bonnet, the roof and the boot. Panels, lamps and windows are then cut out of those surfaces, so
every highlight runs on across a shut line and every lens or pane is flush.

A Sheet is a triangle mesh in numpy with one value `s` per vertex: the distance round the car from the nose.
"""
import math
import bmesh,bpy
import numpy as np
import road_shapes as S

class Sheet:
    def __init__(self,v,f,s=None):self.v=np.asarray(v,float);self.f=np.asarray(f,int);self.s=np.zeros(len(self.v)) if s is None else np.asarray(s,float)
    def copy(self):return Sheet(self.v.copy(),self.f.copy(),self.s.copy())
    def normals(self):
        a,b,c=(self.v[self.f[:,i]] for i in range(3));n=np.cross(b-a,c-a);out=np.zeros_like(self.v)
        for i in range(3):np.add.at(out,self.f[:,i],n)
        return out/np.maximum(np.linalg.norm(out,axis=1,keepdims=True),1e-12)
    def pushed(self,d):
        """A copy moved along its own normals; d may be one number per vertex."""
        c=self.copy();c.v=c.v+c.normals()*(d if np.isscalar(d) else np.asarray(d)[:,None]);return c
    def tidy(self):
        used=np.unique(self.f);back=np.full(len(self.v),-1);back[used]=np.arange(len(used));self.v=self.v[used];self.s=self.s[used];self.f=back[self.f];return self

def spline_ring(stations,where,count,smooth):
    """Fair closed curves through mirrored stations. stations: (m,k,3) nose centre to tail centre; where: (m,) positions."""
    m,k,_=stations.shape;length=where[-1];other=stations[1:-1][::-1]*np.array([1,-1,1]);data=np.concatenate([stations,other]);t=np.concatenate([where,2*length-where[1:-1][::-1]]);period=2*length;knots=84
    def basis(x):
        u=np.asarray(x)/period*knots;i=np.floor(u).astype(int);w=u-i;b=np.zeros((len(u),knots))
        for j,c in enumerate(((1-w)**3/6,(3*w**3-6*w*w+4)/6,(-3*w**3+3*w*w+3*w+1)/6,w**3/6)):b[np.arange(len(u)),(i+j-1)%knots]+=c
        return b
    D=np.eye(knots);
    for _ in range(3):D=np.roll(D,-1,0)-D
    B=basis(t);c=np.linalg.solve(B.T@B*1e3+smooth*D.T@D+1e-9*np.eye(knots),B.T@data.reshape(len(data),-1)*1e3);x=np.arange(count)*period/count;return (basis(x)@c).reshape(count,k,3),x

def cubic(t,p,x):
    """Natural cubic through p at t, evaluated at x. p: (n, ...)."""
    n=len(t);h=np.diff(t);A=np.eye(n);r=np.zeros_like(p)
    for i in range(1,n-1):
        A[i,i-1]=h[i-1];A[i,i]=2*(h[i-1]+h[i]);A[i,i+1]=h[i];r[i]=6*((p[i+1]-p[i])/h[i]-(p[i]-p[i-1])/h[i-1])
    m=np.linalg.solve(A,r.reshape(n,-1)).reshape(r.shape);i=np.clip(np.searchsorted(t,x,side='right')-1,0,n-2);e=(slice(None),)+(None,)*(p.ndim-1);a=((t[i+1]-x)/h[i])[e];b=((x-t[i])/h[i])[e];H=(h[i]**2/6)[e]
    return a*p[i]+b*p[i+1]+((a**3-a)*m[i]+(b**3-b)*m[i+1])*H

def ring_surface(levels,where,step=.012,smooth=.02,creases=(),pillow=0.):
    """levels: list of rows, each a list of (x,y,z) at the stations, from the bottom up. creases: rows with a sharp fold."""
    data=np.array(levels,float).transpose(1,0,2);count=int(round(2*where[-1]/step));rows,s=spline_ring(data,np.asarray(where,float),count,smooth);k=rows.shape[1]
    gap=np.linalg.norm(np.diff(rows,axis=1),axis=2).mean(0);t=np.concatenate([[0],np.cumsum(gap)]);cuts=[0,*sorted(creases),k-1];out=[];tt=[]
    for a,b in zip(cuts,cuts[1:]):
        n=max(2,int(round((t[b]-t[a])/step)));x=np.linspace(t[a],t[b],n+1)
        if a in creases:x=np.insert(x,1,t[a]+step*.35)
        if b in creases:x=np.insert(x,-1,t[b]-step*.35)
        x=x if not out else x[1:];seg=rows[:,a:b+1].transpose(1,0,2);out.append(cubic(t[a:b+1],seg,x) if b-a>1 else seg[0]+(seg[1]-seg[0])*((x-t[a])/(t[b]-t[a]))[:,None,None]);tt.append(x)
    g=np.concatenate(out).transpose(1,0,2)
    nv=g.shape[1]
    for j in range(1,nv-1):                                       # a fold keeps a small radius, like pressed steel
        if any(abs(np.concatenate(tt)[j]-t[c])<1e-9 for c in creases):g[:,j]=g[:,j]*.88+(g[:,j-1]+g[:,j+1])*.06
    i=np.arange(count)[:,None];j=np.arange(nv-1)[None];a=i*nv+j;b=(i+1)%count*nv+j;f=np.concatenate([np.stack([a,b,b+1],-1).reshape(-1,3),np.stack([a,b+1,a+1],-1).reshape(-1,3)])
    sheet=Sheet(g.reshape(-1,3),f,np.repeat(np.minimum(s,2*where[-1]-s),nv));return outward(sheet),g

def outward(sheet,centre=(0,0,.6)):
    a,b,c=(sheet.v[sheet.f[:,i]] for i in range(3));n=np.cross(b-a,c-a);m=(a+b+c)/3-np.array(centre)
    if np.einsum('ij,ij->i',n,m*np.array([.25,1,1])).sum()<0:sheet.f=sheet.f[:,::-1]
    return sheet

def patch(near,far,left,right,centre=None,power=2.2,count=(90,110),lines=()):
    """Coons patch over four boundary curves (each an (n,3) array); near and far run left to right, left and right run
    near to far. centre lifts the middle line onto a measured profile. lines: (a from, a to, height, width) pressed creases."""
    def re(c,n):
        c=np.asarray(c,float);d=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))]);x=np.linspace(0,d[-1],n);return np.stack([np.interp(x,d,c[:,i]) for i in range(3)],1)
    na,nb=count;N,F=re(near,na),re(far,na);L,R=re(left,nb),re(right,nb);a=np.linspace(0,1,na)[:,None,None];b=np.linspace(0,1,nb)[None,:,None]
    g=(1-b)*N[:,None]+b*F[:,None]+(1-a)*L[None]+a*R[None]-((1-a)*(1-b)*N[0]+a*(1-b)*N[-1]+(1-a)*b*F[0]+a*b*F[-1]);q=np.abs(2*a-1)
    if centre is not None:
        C=re(centre,nb);mid=g[na//2] if na%2 else (g[na//2-1]+g[na//2])/2;g=g+(C-mid)[None]*(1-q**power)
    for y0,y1,h,w in lines:                                        # a raised middle with soft pressed edges, fading at both ends
        v=b[...,0];d=(np.abs(g[...,1])-(y0+(y1-y0)*v))/w;g[...,2]+=h*.5*(1-np.tanh(d))*np.clip(np.minimum(v,1-v)*7,0,1)
    i=np.arange(na-1)[:,None];j=np.arange(nb-1)[None];p=i*nb+j;r=p+nb;f=np.concatenate([np.stack([p,r,r+1],-1).reshape(-1,3),np.stack([p,r+1,p+1],-1).reshape(-1,3)]);s=Sheet(g.reshape(-1,3),f)
    n=np.cross(s.v[s.f[:,1]]-s.v[s.f[:,0]],s.v[s.f[:,2]]-s.v[s.f[:,0]])
    if n[:,2].sum()<0:s.f=s.f[:,::-1]
    return s

def trimmed(sheet,layers=1):
    """Without the outermost row of triangles, to leave room for a stitched strip."""
    for _ in range(layers):
        border=np.zeros(len(sheet.v),bool);border[np.unique(loops(sheet))]=True;sheet=Sheet(sheet.v,sheet.f[~border[sheet.f].any(1)],sheet.s).tidy()
    return sheet

def near(sheet,ids,reach):
    """Which vertices lie within reach of the given vertices."""
    out=np.zeros(len(sheet.v),bool);q=sheet.v[ids];lo,hi=q.min(0)-reach,q.max(0)+reach;pick=np.flatnonzero(((sheet.v>lo)&(sheet.v<hi)).all(1))
    for k in range(0,len(pick),4000):
        c=pick[k:k+4000];out[c]=((sheet.v[c][:,None]-q[None])**2).sum(2).min(1)<reach*reach
    return out

def rim_path(sheet,start,end,long=False):
    """Vertex numbers along the open border from the vertex nearest start to the one nearest end (the shorter way unless long)."""
    e=loops(sheet);after={int(i):int(j) for i,j in e};border=np.array(list(after));near=lambda p:int(border[np.argmin(np.linalg.norm(sheet.v[border]-np.array(p),axis=1))]);a,b=near(start),near(end);best=None
    for x,y,flip in((a,b,False),(b,a,True)):
        path=[x]
        while path[-1]!=y and len(path)<20000:path.append(after[path[-1]])
        l=np.linalg.norm(np.diff(sheet.v[path],axis=0),axis=1).sum()
        if best is None or (l>best[0])==long:best=(l,path[::-1] if flip else path)
    return best[1]

def joined(a,b):
    """Both sheets in one, not yet stitched. Vertex numbers of b move up by len(a.v)."""
    return Sheet(np.concatenate([a.v,b.v]),np.concatenate([a.f,b.f+len(a.v)]),np.concatenate([a.s,b.s]))

def stitched(sheet,p,q):
    """Fill the narrow strip between two vertex paths that run the same way."""
    v=sheet.v;along=lambda k:np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(v[k],axis=0),axis=1))]);s,t=along(p),along(q);s/=s[-1];t/=t[-1];i=j=0;f=[]
    while i<len(p)-1 or j<len(q)-1:
        if j==len(q)-1 or (i<len(p)-1 and s[i+1]<=t[j+1]):f.append((p[i],p[i+1],q[j]));i+=1
        else:f.append((p[i],q[j+1],q[j]));j+=1
    f=np.array(f);n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);m=v[f].mean(1)-np.array([0,0,.6])
    if (n*m*np.array([.25,1,1])).sum()<0:f=f[:,::-1]
    return Sheet(v,np.concatenate([sheet.f,f]),sheet.s)

def faired(sheet,free,rounds=1):
    """Smooth the marked vertices so that they join their neighbours without a kink (least bending)."""
    ids=np.flatnonzero(free);
    if len(ids)>7000:raise ValueError(f'{len(ids)} vertices are too many to smooth at once')
    f=sheet.f;ring=np.zeros(len(sheet.v),bool);ring[ids]=True
    for _ in range(2):hit=ring[f].any(1);ring[np.unique(f[hit])]=True
    all_=np.flatnonzero(ring);at=np.full(len(sheet.v),-1);at[all_]=np.arange(len(all_));g=at[f[ring[f].all(1)]];v=sheet.v[all_]
    for _ in range(rounds):
        n=len(all_);W=np.zeros((n,n));area=np.zeros(n)
        for k in range(3):
            a,b,c=g[:,k],g[:,(k+1)%3],g[:,(k+2)%3];u,w=v[a]-v[c],v[b]-v[c];x=np.linalg.norm(np.cross(u,w),axis=1);cot=np.clip((u*w).sum(1)/np.maximum(x,1e-12),.02,20)/2;np.add.at(W,(a,b),cot);np.add.at(W,(b,a),cot);np.add.at(area,a,x/6)
        L=np.diag(W.sum(1))-W;edge=np.ones(n,bool);core=at[ids];near=np.zeros(n,bool);near[core]=True;hit=near[g].any(1);near[np.unique(g[hit])]=True;L=L[near];K=(L[:,core]/np.maximum(area[near],1e-9)[:,None]).T;fixed=np.setdiff1d(np.arange(n),core)
        v=v.copy();v[core]=np.linalg.solve(K@L[:,core],-K@(L[:,fixed]@v[fixed]))
    out=sheet.copy();out.v[all_]=v;return out

def lengths(points):return np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(np.array(points,float),axis=0),axis=1))])

def curve(points,n=80):
    p=np.array(points,float);t=lengths(p);return cubic(t,p,np.linspace(0,t[-1],n))

def cabin_levels(cabin):
    """Five heights of the glasshouse. cabin: (foot, roof edge, bow) at stations from the windscreen's middle to the rear glass's."""
    rows=[[] for _ in range(5)]
    for foot,edge,bow in cabin:
        a,b=np.array(foot),np.array(edge);d=b-a;flat=np.array([d[0],d[1],0]);n=np.cross(np.cross(d,flat),d);n/=-max(np.linalg.norm(n),1e-9);n=n if n[2]>0 else -n
        for k,t in enumerate((0,.27,.54,.79,1)):rows[k].append(tuple(a+d*t+n*bow*4*t*(1-t)*(.75+.5*t)))
    return rows

def whole_skin(D,step=.0125):
    """The outer surface of a car in one piece. D gives STATIONS (18 x 7 points), CABIN, ROOF, BONNET, and the numbers of the corner stations:
    NOSE (bonnet's front corner), FOOT and CROWN (windscreen pillar), TAIL (rear roof corner). A saloon adds BOOT, LID (boot's rear corner) and HEEL (rear glass's foot)."""
    flank=[p[3] for p in D.STATIONS];low,_=ring_surface([[p[k] for p in D.STATIONS] for k in range(7)],lengths(flank),step,.004,creases=getattr(D,'CREASES',(4,)));top,_=ring_surface(cabin_levels(D.CABIN),lengths([c[0] for c in D.CABIN]),step,.004)
    top.s+=20                                                         # so that a cut by s on the lower body never finds the cabin
    flip=np.array([1,-1,1]);foot=np.array(D.CABIN[D.FOOT][0]);crown=np.array(D.CABIN[D.CROWN][1]);tail=np.array(D.CABIN[D.TAIL][1]);nose=np.array(D.STATIONS[D.NOSE][6]);line=lambda sh,a,b:sh.v[rim_path(sh,a,b)];saloon=hasattr(D,'BOOT')
    side=line(low,nose,foot);parts=[low,top,patch(line(low,nose*flip,nose),line(top,foot*flip,foot),side*flip,side,curve(D.BONNET),2.4,(131,96),getattr(D,'LINES',()))];side=line(top,crown,tail);parts.append(patch(line(top,crown*flip,crown),line(top,tail*flip,tail),side*flip,side,curve(D.ROOF),2.6,(91,150)))
    if saloon:lid=np.array(D.STATIONS[D.LID][6]);heel=np.array(D.CABIN[D.HEEL][0]);side=line(low,heel,lid);parts.append(patch(line(top,heel*flip,heel),line(low,lid*flip,lid),side*flip,side,curve(D.BOOT),2.6,(115,56)))
    parts=[trimmed(q) for q in parts];base=np.concatenate([[0],np.cumsum([len(q.v) for q in parts])]);body=parts[0]
    for q in parts[1:]:body=joined(body,q)
    rim=lambda k,a,b,long=False:[i+base[k] for i in rim_path(parts[k],a,b,long)]
    front=(rim(0,foot*flip,foot),rim(2,foot*flip,foot,True));cowl=(rim(1,foot*flip,foot),rim(2,foot*flip,foot));header=(rim(1,crown*flip,crown),rim(3,crown*flip,crown));rails=(rim(1,crown*flip,crown,True),rim(3,crown*flip,crown,True));pairs=[front,cowl,header,rails];corners=[]
    if saloon:
        belts=[(rim(0,foot*f,heel*f),rim(1,foot*f,heel*f)) for f in(1,flip)];deck=(rim(0,heel*flip,heel),rim(4,heel*flip,heel,True));glass=(rim(1,heel*flip,heel),rim(4,heel*flip,heel));pairs+=[*belts,deck,glass]
        for n,q in enumerate(belts):corners+=[[q[0][0],q[1][0],front[1][-1 if n==0 else 0]],[q[0][-1],q[1][-1],deck[1][-1 if n==0 else 0]]]
        belt=[i for q in belts for w in q for i in w];soft=deck[0]+deck[1]
    else:belt_=(rim(0,foot*flip,foot,True),rim(1,foot*flip,foot,True));pairs.append(belt_);corners=[[front[0][k],belt_[1][k],front[1][k]] for k in(0,-1)];belt=belt_[0]+belt_[1];soft=[]
    for p,q in pairs:body=stitched(body,p,q)
    v=body.v;body.f=np.concatenate([body.f,[t if np.cross(v[t[1]]-v[t[0]],v[t[2]]-v[t[0]])[2]>0 else t[::-1] for t in np.array(corners)]]);left=v[:,1]>0;ids=np.array(belt);band=near(body,ids[v[ids,0]<.2],.045)&(v[:,0]<.1);split=getattr(D,'BACK',-1.45)
    for part in(band&left&(v[:,0]>split),band&~left&(v[:,0]>split),band&(v[:,0]<=split)):
        if part.any():body=faired(body,part)
    for ids,reach in((front[0]+front[1],.045),(header[0]+header[1],.05),(rails[0]+rails[1],.035),(soft,.03)):
        if not ids:continue
        band=near(body,np.array(ids),reach)&~near(body,np.array(belt),.03)
        for part in(band&left,band&~left):body=faired(body,part)
    for line in getattr(D,'FOLDS',()):body=fold(body,*line)
    size=getattr(D,'SIZE',None)                                         # published length and width, less the arch flare
    if size:body=body.copy();lo,hi=body.v.min(0),body.v.max(0);body.v[:,0]*=np.where(body.v[:,0]>0,size[0]/2/hi[0],-size[0]/2/lo[0]);body.v[:,1]*=size[1]/2/hi[1]
    print('OPEN EDGES',len(np.unique(loops(body)[:,0])),'SIZE',(body.v.max(0)-body.v.min(0)).round(3));return body

# ---- regions: signed distance, negative inside -------------------------------------------------------------------
def smooth_outline(points,round_=6):
    """Closed outline. A point given as (a,b,'c') is a corner; the rest are smoothed."""
    n=len(points);out=[]
    corner=lambda i:len(points[i%n])>2
    for i in range(n):
        p0,p1,p2,p3=(np.array(points[(i+k)%n][:2],float) for k in(-1,0,1,2));p0=2*p1-p2 if corner(i) else p0;p3=2*p2-p1 if corner(i+1) else p3
        for k in range(round_):t=k/round_;out.append(.5*(2*p1+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t*t+(3*p1-p0-3*p2+p3)*t**3))
    return np.array(out)

def inside(outline,q):
    """Signed distance of points q (n,2) to a closed outline."""
    a=outline;b=np.roll(outline,-1,0);best=np.full(len(q),1e9);odd=np.zeros(len(q),bool)
    for p,r in zip(a,b):
        d=r-p;l=d@d
        if l<1e-14:continue
        t=np.clip(((q-p)@d)/l,0,1);best=np.minimum(best,np.hypot(*(q-p-t[:,None]*d).T));hit=(p[1]>q[:,1])!=(r[1]>q[:,1])
        if d[1]!=0:odd^=hit&(q[:,0]<p[0]+(q[:,1]-p[1])*d[0]/d[1])
    return np.where(odd,-best,best)

def region(points,axes='xz',side=0,keep=None,raw=False):
    """A cutter for cut(). axes picks the view: xz side, yz front or rear (left half mirrored), xy top, sz unrolled."""
    line=np.array([p[:2] for p in points],float) if raw else smooth_outline(points)
    def f(sheet):
        pick={'x':sheet.v[:,0],'y':np.abs(sheet.v[:,1]) if side==0 else sheet.v[:,1]*side,'z':sheet.v[:,2],'s':sheet.s};d=inside(line,np.stack([pick[axes[0]],pick[axes[1]]],1));gate=np.ones(len(d),bool)
        if side:gate&=sheet.v[:,1]*side>0
        if keep:gate&=keep(sheet.v)
        return np.where(gate,d,np.maximum(np.abs(d),.02))
    return f

def cut(sheet,f):
    """Split along f=0. Returns (inside, outside)."""
    d=np.asarray(f(sheet) if callable(f) else f,float).copy();v,s,t=sheet.v,sheet.s,sheet.f;e=np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1),axis=0);cross=e[(d[e[:,0]]*d[e[:,1]])<0]
    if len(cross):                                                 # move near vertices onto the line, so no slivers appear
        for a,b in((0,1),(1,0)):
            i,j=cross[:,a],cross[:,b];w=np.abs(d[i])/np.maximum(np.abs(d[i])+np.abs(d[j]),1e-12);near=w<np.where(d[i]>0,.22,.05)
            if near.any():
                k,first=np.unique(i[near],return_index=True);jj=j[near][first];ww=w[near][first];keep=d[jj]*d[k]<0;k,jj,ww=k[keep],jj[keep],ww[keep];v=v.copy();s=s.copy();v[k]+=(v[jj]-v[k])*ww[:,None];s[k]+=(s[jj]-s[k])*ww;d[k]=0.
    new={};V=list(v);SS=list(s)
    def mid(i,j):
        key=(min(i,j),max(i,j))
        if key not in new:w=abs(d[i])/(abs(d[i])+abs(d[j]));new[key]=len(V);V.append(v[i]+(v[j]-v[i])*w);SS.append(s[i]+(s[j]-s[i])*w)
        return new[key]
    side=np.sign(d);lo=side[t].min(1);hi=side[t].max(1);whole_in=t[(hi<=0)&(lo<0)];whole_out=t[(lo>=0)];ins=[];outs=[]
    for tri in t[(lo<0)&(hi>0)]:
        for sign,bag in((-1,ins),(1,outs)):
            poly=[]
            for k in range(3):
                i,j=tri[k],tri[(k+1)%3]
                if side[i]*sign>=0:poly.append(i)
                if side[i]*side[j]<0:poly.append(mid(i,j))
            for k in range(2,len(poly)):bag.append((poly[0],poly[k-1],poly[k]))
    V=np.array(V);SS=np.array(SS);make=lambda a,b:Sheet(V,np.concatenate([a.reshape(-1,3),np.array(b,int).reshape(-1,3)]),SS).tidy()
    return make(whole_in,ins),make(whole_out,outs)

def loops(sheet):
    """Boundary edges in face order: (i,j) with the panel on the left."""
    f=sheet.f;e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]);key=np.sort(e,1);_,inv,n=np.unique(key,axis=0,return_inverse=True,return_counts=True);return e[n[inv.ravel()]==1]

def panel(sheet,gap=.0017,depth=.014,roll=.0016,back=None):
    """Pull the borders in by half a shut line and fold them inward over a small radius."""
    e=loops(sheet);n=sheet.normals();move=np.zeros_like(sheet.v);d=sheet.v[e[:,1]]-sheet.v[e[:,0]];d/=np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-9)
    for c in(0,1):np.add.at(move,e[:,c],np.cross(n[e[:,c]],d))
    border=np.unique(e);l=np.linalg.norm(move[border],axis=1,keepdims=True);into=np.zeros_like(move);into[border]=move[border]/np.maximum(l,1e-9);v=sheet.v+into*(gap+roll);n0=n[border];i0=into[border];rows=[v[border]]
    for a,b in((.35,.30),(.75,.70),(1.,1.6)):rows.append(v[border]-i0*roll*a-n0*roll*b)
    rows.append(rows[-1]-n0*depth);back=np.full(len(v),-1);back[border]=np.arange(len(border));m=len(border);base=len(v);V=[v,*rows[1:]];f=[sheet.f];i,j=back[e[:,0]],back[e[:,1]]
    index=lambda r,k:border[k] if r==0 else base+(r-1)*m+k
    for r in range(len(rows)-1):a,b,c,q=index(r,i),index(r,j),index(r+1,j),index(r+1,i);f+=[np.stack([b,a,q],1),np.stack([b,q,c],1)]
    return Sheet(np.concatenate(V),np.concatenate(f))

def backing(sheet,name,material,to,reach=.011,sink=.0135):
    """Dark strip behind a panel's border, so no light comes through a shut line."""
    e=loops(sheet);n=sheet.normals();move=np.zeros_like(sheet.v);d=sheet.v[e[:,1]]-sheet.v[e[:,0]];d/=np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-9)
    for c in(0,1):np.add.at(move,e[:,c],np.cross(n[e[:,c]],d))
    border=np.unique(e);at=np.full(len(sheet.v),-1);at[border]=np.arange(len(border));w=move[border]/np.maximum(np.linalg.norm(move[border],axis=1,keepdims=True),1e-9);a=sheet.v[border]-n[border]*sink;k=len(border);i,j=at[e[:,0]],at[e[:,1]]
    return solid(Sheet(np.concatenate([a+w*reach*1.2,a-w*reach]),np.concatenate([np.stack([i,i+k,j+k],1),np.stack([i,j+k,j],1)])),name,material,to,40.)

def solid(sheet,name,material,to,smooth=32.,uv=1.):
    """The finished Blender object."""
    m=bpy.data.meshes.new(name);m.from_pydata(sheet.v.tolist(),[],sheet.f.tolist());m.update();b=bmesh.new();b.from_mesh(m);bmesh.ops.dissolve_degenerate(b,edges=b.edges,dist=1e-6);b.to_mesh(m);b.free();return S.finish(m,name,material,to,smooth,uv)

def lens(sheet,name,material,to,thick=.0025,gap=.0015):
    """A flush cover with a visible edge."""
    return solid(panel(sheet,gap,thick,.0008),name,material,to,40.)

def welded(a,b):
    """Two sheets that share a cut line, as one surface again. The cut leaves vertices exactly on the line."""
    s=joined(a,b);_,first,at=np.unique(np.round(s.v*1e7).astype(np.int64),axis=0,return_index=True,return_inverse=True);f=at.ravel()[s.f];f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,2]!=f[:,0])];return Sheet(s.v[first],f,s.s[first]).tidy()

def fold(sheet,axes,path,high,up,down,ends=.25):
    """Press a sharp ridge into the skin along a line. axes 'xz': z over x on the flanks; 'xy': |y| over x on the bonnet.
    up and down are the lengths over which it fades above (outside) and below (inside) the line."""
    p=curve(sorted(path),200);lo,hi=p[0,0],p[-1,0];side=axes=='xz'
    def f(sh):
        n=sh.normals();v=sh.v;gate=(v[:,0]>lo)&(v[:,0]<hi)&((np.abs(n[:,1])>.35)&(np.abs(v[:,1])>.45) if side else (n[:,2]>.45)&(v[:,2]>.55));return np.where(gate,(v[:,2] if side else np.abs(v[:,1]))-np.interp(v[:,0],p[:,0],p[:,1]),9.)
    for shift in(0.,.005,-.005):near=f(sheet);sheet=welded(*cut(sheet,np.where(near>8,.05,near-shift)))      # a line of vertices on the ridge and close beside it
    q=f(sheet);d=np.where(q>8,9.,q);x=sheet.v[:,0];ease=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1))
    h=high*ease((x-lo)/ends)*ease((hi-x)/ends)*np.where(d>8,0,np.exp(-np.abs(d)/np.where(d>0,up,down)));out=sheet.copy();out.v[:,1 if side else 2]+=h*(np.sign(out.v[:,1]) if side else 1);return out

def bowl(sheet,name,material,to,depth,taper=.86,floor=None):
    """Housing behind an opening: its walls narrow toward a floor that follows the outer shape. depth is along `floor` or the normal."""
    n=sheet.normals();e=loops(sheet);border=np.unique(e);c=sheet.v.mean(0);d=np.array(floor,float) if floor is not None else -n[border].mean(0);d/=np.linalg.norm(d);inner=c+(sheet.v-c)*taper+d*depth;v=np.concatenate([sheet.v,inner]);k=len(sheet.v)
    w=np.concatenate([np.stack([e[:,1],e[:,0],e[:,0]+k],1),np.stack([e[:,1],e[:,0]+k,e[:,1]+k],1)]);a=v[w];m=a.mean(1)
    if (np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0])*(c+d*depth*.5-m)).sum()<0:w=w[:,::-1]               # the walls look inward
    f=np.concatenate([sheet.f+k,w]);return solid(Sheet(v,f).tidy(),name,material,to,30.)

def arches(sheet,wheels,radius,flare,width,lip=0.,band=.020):
    """Swell the panel round each wheel opening, then cut the opening. wheels: (x,z). lip: height of a flat rim, band wide, with a sharp edge."""
    n=sheet.normals()
    for x,z in wheels:
        r=np.hypot(sheet.v[:,0]-x,sheet.v[:,2]-z);k=np.clip((r-radius)/width,0,1);sheet.v[:,1]+=np.sign(sheet.v[:,1])*flare*(1-k*k*(3-2*k))*(np.abs(sheet.v[:,1])>.5)
    for x,z in wheels if lip else ():
        far=lambda sh,x=x,z=z:np.where(np.abs(sh.v[:,1])>.45,np.hypot(sh.v[:,0]-x,sh.v[:,2]-z)-radius-band,.05)
        for shift in(0.,.006):sheet=welded(*cut(sheet,far(sheet)-shift))
        q=far(sheet);out=np.abs(sheet.v[:,1])>.45;sheet.v[:,1]+=np.sign(sheet.v[:,1])*out*lip*np.exp(-np.maximum(q,0)/.005)
    openings=[]
    for x,z in wheels:
        def f(sh,x=x,z=z):
            d=np.hypot(sh.v[:,0]-x,sh.v[:,2]-z)-radius;low=sh.v[:,2]<z;d=np.where(low,np.maximum(np.abs(sh.v[:,0]-x)-radius,-9),d);return np.where(np.abs(sh.v[:,1])>.45,d,.05)
        _,sheet=cut(sheet,f)
    return sheet

def liner(to,material,x,z,radius,y_in,y_out,left):
    """Dark wheel house so no light shows past the tyre."""
    s=1 if left else -1;rows=[]
    for y,r in((y_out,radius),(y_out-.03,radius+.012),(y_in,radius+.004),(y_in,.02)):rows.append([(x+r*math.cos(a),s*y,max(.16,z+r*math.sin(a))) for a in np.linspace(-.42,math.pi+.42,49)])
    return S.loft(to,material,rows,'WheelHouse',False,False,40.)

def honeycomb(to,material,test,place,cell,bar=.0035,depth=.016,squash=.62,bounds=(-.8,.8,.1,.7),name='Honeycomb'):
    """Flattened hexagon mesh. test(y,z) says where cells go; place(y,z) returns the x of the front face."""
    v=[];f=[];w=cell;h=cell*squash;done=set();rows=int((bounds[3]-bounds[2])/(h*.75))+2;cols=int((bounds[1]-bounds[0])/w)+2
    for r in range(rows):
        for c in range(cols):
            cy=bounds[0]+(c+.5*(r%2))*w;cz=bounds[2]+r*h*.75
            if not test(cy,cz):continue
            p=[(cy+w*.5*a,cz+h*.5*b) for a,b in((0,1),(1,.5),(1,-.5),(0,-1),(-1,-.5),(-1,.5))]
            for i in range(6):
                a,b=p[i],p[(i+1)%6];key=tuple(sorted(((round(a[0]*2e3),round(a[1]*2e3)),(round(b[0]*2e3),round(b[1]*2e3)))))
                if key in done:continue
                done.add(key);d=np.array(b)-np.array(a);l=np.hypot(*d);q=np.array((-d[1],d[0]))/l*bar/2;k=len(v)
                for e in(a,b):
                    x=place(*e);t=q*.45;v+=[(x,e[0]+t[0],e[1]+t[1]),(x,e[0]-t[0],e[1]-t[1]),(x-depth*.3,e[0]-q[0],e[1]-q[1]),(x-depth,e[0]-q[0],e[1]-q[1]),(x-depth,e[0]+q[0],e[1]+q[1]),(x-depth*.3,e[0]+q[0],e[1]+q[1])]
                f+=[(k+j,k+(j+1)%6,k+6+(j+1)%6,k+6+j) for j in range(6)]
    o=S.mesh(name,v,f,material,to,30.);b=bmesh.new();b.from_mesh(o.data);S.outward(b);b.to_mesh(o.data);b.free();return o
