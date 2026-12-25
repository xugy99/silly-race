"""Draws dial faces, displays and small printed plates as pictures, inside Blender.

Pixels are counted from the top left. Angles are degrees clockwise from straight up. Colours are as stored in the file, 0..1.
"""
import math
from pathlib import Path
import blf,imbuf,numpy as np
import bpy

FONTS=Path('/System/Library/Fonts/Supplemental');SHARP=2      # drawn twice as large, then averaged
fonts={}

def coverage(text,font,size):
    """How much of each pixel a line of text covers, cropped to the letters; first row at the top."""
    f=fonts.setdefault(font,None) or blf.load(str(FONTS/f'{font}.ttf'));fonts[font]=f
    if f<0:raise FileNotFoundError(font)
    blf.size(f,size);w,h=blf.dimensions(f,text);w,h=int(w+size),int(size*2);image=imbuf.new((w,h),planes=32);blf.color(f,1,1,1,1);blf.position(f,size*.4,size*.6,0)
    with blf.bind_imbuf(f,image):blf.draw_buffer(f,text)
    with image.with_buffer() as b:a=np.array(b,np.float32)[::-1,:,3]/255
    rows,cols=np.nonzero(a.max(1)>.02)[0],np.nonzero(a.max(0)>.02)[0];return a[rows[0]:rows[-1]+1,cols[0]:cols[-1]+1]

class Picture:
    def __init__(self,width,height,ground=(0,0,0),alpha=1.):
        self.w,self.h=width*SHARP,height*SHARP;self.p=np.zeros((self.h,self.w,4),np.float32);self.p[...,:3]=ground;self.p[...,3]=alpha
    def lay(self,x0,y0,cover,color):
        """Put a colour over the picture where cover is above zero."""
        x0,y0=int(x0),int(y0);h,w=cover.shape;a,b,c,d=max(0,y0),min(self.h,y0+h),max(0,x0),min(self.w,x0+w)
        if a>=b or c>=d:return
        k=cover[a-y0:b-y0,c-x0:d-x0,None];self.p[a:b,c:d]=self.p[a:b,c:d]*(1-k)+np.array((*color,1.),np.float32)*k
    def shape(self,box,distance,color,soft=0.):
        """Fill where distance(x,y) is below zero. box: the area to look at."""
        s=SHARP;x0,y0,x1,y1=(int(v*s) for v in box);x0,y0,x1,y1=max(0,x0-2),max(0,y0-2),min(self.w,x1+3),min(self.h,y1+3)
        if x0>=x1 or y0>=y1:return
        y,x=np.mgrid[y0:y1,x0:x1].astype(np.float32);d=distance((x+.5)/s,(y+.5)/s)*s;self.lay(x0,y0,np.clip(.5-d/(1+soft*s),0,1),color)
    def line(self,a,b,wide,color):
        (ax,ay),(bx,by)=a,b;l=max(1e-6,(bx-ax)**2+(by-ay)**2);r=wide/2
        def far(x,y):t=np.clip(((x-ax)*(bx-ax)+(y-ay)*(by-ay))/l,0,1);return np.hypot(x-ax-t*(bx-ax),y-ay-t*(by-ay))-r
        self.shape((min(ax,bx)-r,min(ay,by)-r,max(ax,bx)+r,max(ay,by)+r),far,color)
    def disc(self,at,r,color,soft=0.):self.shape((at[0]-r-soft,at[1]-r-soft,at[0]+r+soft,at[1]+r+soft),lambda x,y:np.hypot(x-at[0],y-at[1])-r,color,soft)
    def arc(self,at,r,a0,a1,wide,color):
        """Part of a ring from angle a0 to a1."""
        m,half=math.radians((a0+a1)/2),math.radians(a1-a0)/2
        def far(x,y):dx,dy=x-at[0],y-at[1];q=np.hypot(dx,dy);turn=np.abs((np.arctan2(dx,-dy)-m+math.pi)%(2*math.pi)-math.pi);return np.maximum(np.abs(q-r)-wide/2,(turn-half)*q)
        self.shape((at[0]-r-wide,at[1]-r-wide,at[0]+r+wide,at[1]+r+wide),far,color)
    def box(self,x0,y0,x1,y1,round_,color,edge=0.):
        """Filled box with round corners, or only its outline when edge is given."""
        cx,cy,hx,hy=(x0+x1)/2,(y0+y1)/2,(x1-x0)/2-round_,(y1-y0)/2-round_
        def far(x,y):dx,dy=np.abs(x-cx)-hx,np.abs(y-cy)-hy;d=np.hypot(np.maximum(dx,0),np.maximum(dy,0))+np.minimum(np.maximum(dx,dy),0)-round_;return np.abs(d+edge/2)-edge/2 if edge else d
        self.shape((x0,y0,x1,y1),far,color)
    def text(self,s,at,size,color,font='Arial',wide=1.,align=.5):
        """One line centred on its letters. size: letter size in pixels. wide stretches it sideways."""
        c=coverage(s,font,size*SHARP)
        if wide!=1:n=int(c.shape[1]*wide);x=np.linspace(0,c.shape[1]-1,n);i=np.minimum(x.astype(int),c.shape[1]-2);t=(x-i)[None];c=c[:,i]*(1-t)+c[:,i+1]*t
        self.lay(at[0]*SHARP-c.shape[1]*align,at[1]*SHARP-c.shape[0]/2,c,color)
    def scale(self,at,r,a0,a1,steps,every,long_,short,wide,thin,color,skip=()):
        """Ticks around a dial: a long one at every n-th step."""
        for i in range(steps+1):
            if i in skip:continue
            a=math.radians(a0+(a1-a0)*i/steps);big=i%every==0;d=(math.sin(a),-math.cos(a));q=r-(long_ if big else short);self.line((at[0]+d[0]*q,at[1]+d[1]*q),(at[0]+d[0]*r,at[1]+d[1]*r),wide if big else thin,color)
    def numbers(self,at,r,a0,a1,labels,size,color,font,wide=1.,flat=1.):
        """Labels spread evenly over the scale. flat pulls the ring of numbers in from the sides."""
        for i,s in enumerate(labels):
            a=math.radians(a0+(a1-a0)*i/(len(labels)-1));self.text(s,(at[0]+math.sin(a)*r*flat,at[1]-math.cos(a)*r),size,color,font,wide)
    def noise(self,amount,seed=1):
        """Fine speckle of a printed, slightly rough face."""
        n=np.random.default_rng(seed).normal(0,amount,(self.h//SHARP,self.w//SHARP,1)).repeat(SHARP,0).repeat(SHARP,1);self.p[...,:3]=np.clip(self.p[...,:3]+n*self.p[...,3:],0,1)
    def array(self):
        s=SHARP;q=self.p.copy();q[...,:3]*=q[...,3:];q=q.reshape(self.h//s,s,self.w//s,s,4).mean((1,3));q[...,:3]/=np.maximum(q[...,3:],1e-4);return q
    def save(self,file):return write(file,self.array())

def write(file,a):
    """Save a picture with the first row at the top; 3 or 4 channels."""
    file=Path(file);file.parent.mkdir(parents=True,exist_ok=True);h,w=a.shape[:2];full=np.ones((h,w,4),np.float32);full[...,:a.shape[2]]=np.clip(a,0,1);image=bpy.data.images.new(file.stem,w,h,alpha=True);image.colorspace_settings.name='Non-Color';image.alpha_mode='CHANNEL_PACKED'
    image.pixels.foreach_set(full[::-1].ravel());image.filepath_raw=str(file);image.file_format='PNG';image.save();bpy.data.images.remove(image);return file

def clouds(size,cells,seed):
    """Soft noise that repeats at the edges, 0..1."""
    r=np.random.default_rng(seed);out=np.zeros((size,size));total=0.
    for k,weight in cells:
        g=r.random((k,k));x=np.arange(size)*k/size;i=x.astype(int);t=x-i;t=t*t*(3-2*t);j=(i+1)%k;a=g[i][:,i]*(1-t)+g[i][:,j]*t;b=g[j][:,i]*(1-t)+g[j][:,j]*t;out+=weight*(a*(1-t[:,None])+b*t[:,None]);total+=weight
    return out/total
