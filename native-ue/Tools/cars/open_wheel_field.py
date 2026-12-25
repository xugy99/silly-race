"""Bodywork from blended volumes: write a signed distance (negative inside), get a smooth skin with exact shading.

Functions take numpy arrays X, Y, Z in metres. Y is mirrored, so describe the left side only (Y >= 0).
"""
import numpy as np
import bmesh,bpy
from mathutils import Vector

def curve_of(points):
    """Smooth value along X from (x, value) pairs, monotone between the points."""
    p=sorted(points);x=np.array([q[0] for q in p],np.float32);y=np.array([q[1] for q in p],np.float32);h=np.diff(x);d=np.diff(y)/h;m=np.empty_like(y);m[0],m[-1]=d[0],d[-1]
    a,b=d[:-1],d[1:];s=a+b;m[1:-1]=np.where(a*b>0,2*a*b/np.where(np.abs(s)<1e-9,1,s),0)
    def f(q):
        i=np.clip(np.searchsorted(x,q)-1,0,len(h)-1);t=np.clip((q-x[i])/h[i],0,1);return ((2*t**3-3*t*t+1)*y[i]+(t**3-2*t*t+t)*h[i]*m[i]+(3*t*t-2*t**3)*y[i+1]+(t**3-t*t)*h[i]*m[i+1]).astype(np.float32)
    return f

def join(a,b,k=.03):
    """Union with a fillet of about k metres."""
    h=np.maximum(k-np.abs(a-b),0)/k;return np.minimum(a,b)-h*h*k*.25
def carve(a,b,k=.01):
    """a without b, edges rounded by k."""
    return -join(-a,b,k)
def meet(a,b,k=.01):return -join(-a,-b,k)

def loft(X,Y,Z,cy,cz,a,b,n,x0,x1,round_ends=.05):
    """Super-ellipse section whose centre, half sizes and squareness change along X. Every value is a number or (x, value) pairs."""
    get=lambda q:curve_of(q)(X) if isinstance(q,(list,tuple)) else np.float32(q)
    a,b,n=get(a),get(b),get(n);u=np.abs(Y-get(cy))/a;v=np.abs(Z-get(cz))/b;r=np.power(np.power(u,n)+np.power(v,n)+1e-9,1/n)
    # Dividing by the local slope turns the shape value into a good distance.
    f=(r-1)*np.minimum(a,b)*np.float32(1.);return meet(meet(f,X-x1,round_ends),x0-X,round_ends)

def slab(X,Y,Z,x0,x1,y0,y1,z0,z1,r=.01):
    dx=np.maximum(x0-X,X-x1)+r;dy=np.maximum(y0-Y,Y-y1)+r;dz=np.maximum(z0-Z,Z-z1)+r;return np.sqrt(np.maximum(dx,0)**2+np.maximum(dy,0)**2+np.maximum(dz,0)**2)+np.minimum(np.maximum(dx,np.maximum(dy,dz)),0)-r

def rod(X,Y,Z,points,radii):
    """Smooth bent rod through points with a radius at each."""
    from open_wheel_geo import curve
    line=curve(points,44);walk=[0.]
    for a,b in zip(points,points[1:]):walk.append(walk[-1]+float(np.linalg.norm(np.subtract(b,a))))
    radii=np.interp(np.linspace(0,walk[-1],44),walk,radii);points=[tuple(p) for p in line];out=None
    for (p,q),(r,s) in zip(zip(points,points[1:]),zip(radii,radii[1:])):
        d=np.subtract(q,p).astype(np.float32);t=np.clip(((X-p[0])*d[0]+(Y-p[1])*d[1]+(Z-p[2])*d[2])/float(d@d),0,1);f=np.sqrt((X-p[0]-t*d[0])**2+(Y-p[1]-t*d[1])**2+(Z-p[2]-t*d[2])**2)-(r+(s-r)*t);out=f if out is None else np.minimum(out,f)
    return out

def skin(name,field,bounds,step,mat,into=None,keep=.4,thin=1e-3):
    """Mesh of field = 0. bounds: (x0, x1, y1, z0, z1). keep: share of the triangles that stays after thinning flat areas."""
    import openvdb
    x0,x1,y1,z0,z1=bounds;nx,ny,nz=(int((b-a)/step)+1 for a,b in((x0,x1),(0,y1),(z0,z1)));half=np.empty((nx,ny+2,nz),np.float32);ys=(np.arange(ny+2)-0)*step;zs=z0+np.arange(nz)*step
    for i in range(0,nx,48):
        xs=x0+np.arange(i,min(nx,i+48))*step;X,Y,Z=np.meshgrid(xs.astype(np.float32),ys.astype(np.float32),zs.astype(np.float32),indexing='ij');half[i:i+48]=field(X,Y,Z)
    full=np.concatenate([half[:,:0:-1],half],1);g=openvdb.FloatGrid(4*step);g.copyFromArray(np.clip(full,-4*step,4*step),tolerance=0);pts,quads=g.convertToQuads(0.)
    pts=pts*step+np.array([x0,-(ny+1)*step,z0]);m=bpy.data.meshes.new(name);m.from_pydata(pts.tolist(),[],quads.tolist());m.materials.append(mat);o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o)
    if into:o.parent=into
    b=bmesh.new();b.from_mesh(m);bmesh.ops.triangulate(b,faces=b.faces);b.to_mesh(m);b.free()
    if keep<1:
        d=o.modifiers.new('Thin','DECIMATE');d.ratio=keep;from open_wheel_geo import apply;apply(o)
    settle(o,field,step);return o

def slope(field,p,e=.0015):
    x,y,z=(p[:,i].astype(np.float32) for i in range(3));s=np.where(y<0,-1,1).astype(np.float32);y=np.abs(y);g=np.stack([field(x+e,y,z)-field(x-e,y,z),field(x,y+e,z)-field(x,np.abs(y-e),z),field(x,y,z+e)-field(x,y,z-e)],1)/(2*e);g[:,1]*=s;return g

def settle(o,field,step):
    """Put every point exactly on the surface and shade it with the true normal."""
    m=o.data;p=np.empty(len(m.vertices)*3,np.float32);m.vertices.foreach_get('co',p);p=p.reshape(-1,3).astype(np.float64)
    for _ in range(3):
        f=field(p[:,0].astype(np.float32),np.abs(p[:,1]).astype(np.float32),p[:,2].astype(np.float32));g=slope(field,p);q=(g*g).sum(1);p-=np.clip(f/np.maximum(q,.05),-step*.5,step*.5)[:,None]*g
    m.vertices.foreach_set('co',p.astype(np.float32).ravel());m.update();shade(o,field)

def shade(o,field):
    m=o.data;p=np.empty(len(m.vertices)*3,np.float32);m.vertices.foreach_get('co',p);g=slope(field,p.reshape(-1,3));g/=np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-6);m.shade_smooth();m.normals_split_custom_set_from_vertices([Vector(v) for v in g.tolist()])

def paint_split(o,scalar,mat,field=None,fine=.05,near_only=False):
    """Give the part where scalar(x, y, z) < 0 its own material, with a clean cut along the border. No material: only the cut.
    near_only: scalar is a signed distance to an open line; ignore jumps of its sign away from the line."""
    m=o.data
    if mat and mat.name not in m.materials:m.materials.append(mat)
    index=m.materials.find(mat.name) if mat else -1;b=bmesh.new();b.from_mesh(m)
    def values():b.verts.ensure_lookup_table();co=np.array([v.co for v in b.verts],np.float32);return dict(zip(b.verts,(float(s) for s in scalar(co[:,0],np.abs(co[:,1]),co[:,2]))))
    value=values()
    # Large flat triangles near the border could hide a corner of it, so they get finer first.
    for _ in range(5):
        near=[e for e in b.edges if (n:=e.calc_length())>fine and min(abs(value[v]) for v in e.verts)<n]
        if not near:break
        bmesh.ops.subdivide_edges(b,edges=near,cuts=1);bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>3]);value=values()
    value={v:(0. if abs(s)<1e-5 else s) for v,s in value.items()}
    for e in list(b.edges):
        u,w=e.verts;p,q=value[u],value[w]
        if p*q<0 and not(near_only and abs(p)+abs(q)>1.6*e.calc_length()):_,n=bmesh.utils.edge_split(e,u,p/(p-q));value[n]=0.
    for f in list(b.faces):
        z=[v for v in f.verts if value[v]==0.]
        if len(z)==2 and not b.edges.get(z) and any(value[v]>0 for v in f.verts) and any(value[v]<0 for v in f.verts):bmesh.utils.face_split(f,z[0],z[1])
    bmesh.ops.triangulate(b,faces=[f for f in b.faces if len(f.verts)>3])
    for f in b.faces if mat else ():
        if sum(value.get(v,0.) for v in f.verts)<0:f.material_index=index
    b.to_mesh(m);b.free();m.validate()
    if field:shade(o,field)
    return o
