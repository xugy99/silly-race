"""Small textures drawn for the open-wheel cars: livery clean-up, tyre rubber and screens. Needs only Blender's numpy."""
from pathlib import Path
import bpy,numpy as np

def read(file):
    """RGB float array, first row at the top, values as stored in the file."""
    i=bpy.data.images.load(str(file),check_existing=False);i.colorspace_settings.name='Non-Color';w,h=i.size;a=np.empty(w*h*4,np.float32);i.pixels.foreach_get(a);bpy.data.images.remove(i);return a.reshape(h,w,4)[::-1,:,:3].copy()

def write(file,a):
    file=Path(file);file.parent.mkdir(parents=True,exist_ok=True);a=np.clip(a,0,1).astype(np.float32)
    if a.ndim==2:a=np.repeat(a[...,None],3,2)
    h,w=a.shape[:2];i=bpy.data.images.new(file.stem,w,h);i.colorspace_settings.name='Non-Color';full=np.ones((h,w,4),np.float32);full[...,:3]=a[::-1];i.pixels.foreach_set(full.ravel());i.filepath_raw=str(file);i.file_format='PNG';i.save();bpy.data.images.remove(i);return file

def _axis(n,size):
    x=(np.arange(size)+.5)*n/size-.5;i=np.floor(x).astype(int);return i,x-i

def enlarge(a,size,crisp=True):
    """Resize to size x size. crisp snaps each new pixel to a nearby original colour, so flat artwork keeps hard edges."""
    h,w=a.shape[:2];iy,fy=_axis(h,size);ix,fx=_axis(w,size)
    def cubic(t):return [((-.5*t+1)*t-.5)*t,(1.5*t-2.5)*t*t+1,((-1.5*t+2)*t+.5)*t,(.5*t-.5)*t*t]
    wy,wx=cubic(fy),cubic(fx);out=np.zeros((size,size,3),np.float32)
    rows=sum(wy[k][:,None,None]*a[np.clip(iy+k-1,0,h-1)] for k in range(4))
    out=sum(wx[k][None,:,None]*rows[:,np.clip(ix+k-1,0,w-1)] for k in range(4)).astype(np.float32)
    if not crisp:return out
    best=out.copy();score=np.full((size,size),9.,np.float32)
    for dy in(-1,0,1,2):
        for dx in(-1,0,1,2):
            c=a[np.clip(iy+dy,0,h-1)][:,np.clip(ix+dx,0,w-1)];d=((c-out)**2).sum(2);hit=d<score;score[hit]=d[hit];best[hit]=c[hit]
    return best*.8+out*.2

def livery(source,file,size=4096,recolour=None):
    """Sharper copy of a colour sheet. The grey facet pattern on bare parts becomes one flat black, which the shader reads as carbon."""
    a=enlarge(read(source),size);hi,lo=a.max(2),a.min(2);a[(hi<.16)&(hi-lo<.05)]=.045
    if recolour:a=recolour(a)
    return write(file,a)

def noise(size,cells,seed,stretch=(1,1)):
    """Tileable smooth noise, 0..1."""
    r=np.random.default_rng(seed);cy,cx=max(1,cells//stretch[0]),max(1,cells//stretch[1]);g=r.random((cy,cx)).astype(np.float32)
    def lerp(n,c):x=np.arange(n)*c/n;i=np.floor(x).astype(int);t=x-i;return i%c,(i+1)%c,(t*t*(3-2*t)).astype(np.float32)
    a,b,t=lerp(size,cy);c,d,u=lerp(size,cx);top=g[a][:,c]*(1-u)+g[a][:,d]*u;low=g[b][:,c]*(1-u)+g[b][:,d]*u;return top*(1-t[:,None])+low*t[:,None]

def tread(folder,size=1024):
    """Scrubbed slick rubber. U runs across the tyre, V around it."""
    fine=noise(size,512,1);streak=noise(size,256,2,(16,1));patch=noise(size,24,3);u=np.abs(np.linspace(-1,1,size,dtype=np.float32))[None,:]
    worn=np.clip(1.25-u**4*1.6,0,1);v=.5*streak+.3*patch+.2*fine
    base=.105+.045*worn*v+.012*fine;rough=.60+.22*worn*(.4+.6*v);mask=np.stack([np.ones_like(base),rough/2/.6*np.ones_like(base),np.zeros_like(base)],2)
    h=.55*fine+.45*streak;dx=(np.roll(h,-1,1)-np.roll(h,1,1))*worn;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*worn;normal=np.stack([.5-dx*.35,.5+dy*.35,np.full_like(h,.98)],2)
    return {'base':write(folder/'tread_base.png',np.stack([base*1.02,base,base*.975],2)),'mask':write(folder/'tread_mask.png',mask),'normal':write(folder/'tread_normal.png',normal)}
