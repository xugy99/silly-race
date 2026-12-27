"""Seamless ocean textures, drawn with numpy by Blender's own Python: wave normals and sea foam.

CoastWaves.png: normals of a wind sea. CoastFoam.png: R lacy foam, G fine bubbles, B wind streaks."""
import struct,sys,zlib
from pathlib import Path
import numpy as np

SIZE=1024
def png(path,image):
    h,w,n=image.shape;raw=b''.join(b'\0'+image[y].tobytes() for y in range(h));chunk=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,{3:2,4:6}[n],0,0,0))+chunk(b'IDAT',zlib.compress(raw,6))+chunk(b'IEND',b''))
def spectrum(rng,low,high,slope,wind=None):
    k=np.fft.fftfreq(SIZE,1/SIZE);kx,ky=np.meshgrid(k,k);r=np.hypot(kx,ky);r[0,0]=1;a=np.where((r>=low)&(r<=high),r**-slope,0)
    if wind:t=np.arctan2(ky,kx);a*=np.abs(np.cos(t-wind[0]))**wind[1]*.9+.1
    f=np.fft.ifft2(a*np.exp(1j*rng.uniform(0,2*np.pi,r.shape))).real;return f/f.std()
def cells(rng,count):
    """Distance to the borders of jittered cells: thin foam threads around round holes."""
    seeds=rng.random((count,count,2));u=np.arange(SIZE)/SIZE*count;warp=spectrum(rng,2,40,1.6)*.16;x,y=np.meshgrid(u,u);x=x+warp;y=y+np.roll(warp,300,0);i,j=np.floor(x).astype(int),np.floor(y).astype(int);a=np.full(x.shape,9.);b=a.copy()
    for dx in range(-1,2):
        for dy in range(-1,2):
            s=seeds[(j+dy)%count,(i+dx)%count];d=np.hypot(i+dx+s[...,0]-x,j+dy+s[...,1]-y);b=np.where(d<a,a,np.minimum(b,d));a=np.minimum(a,d)
    return b-a
unit=lambda v:np.clip(v,0,1)
def main(out):
    rng=np.random.default_rng(77);h=spectrum(rng,3,14,1.9,(.6,2))*1.+spectrum(rng,14,70,2.1,(.75,1.2))*.42+spectrum(rng,70,300,2.0)*.12
    # Sharper crests than troughs.
    h=h+.22*(h*h-1);dx=(np.roll(h,-1,1)-np.roll(h,1,1));dy=(np.roll(h,-1,0)-np.roll(h,1,0));k=.32/np.sqrt((dx*dx+dy*dy).mean());n=np.stack([-dx*k,-dy*k,np.ones_like(h)],2);n/=np.linalg.norm(n,axis=2,keepdims=True);png(out/'CoastWaves.png',np.round((n*.5+.5)*255).astype(np.uint8))
    big,small,tiny=cells(rng,13),cells(rng,34),cells(rng,90);patches=unit(.5+.42*spectrum(rng,2,18,1.3));lace=np.maximum(unit(1-big*3.6),unit(1-small*3.2)*.75)*unit(patches*1.6)+unit(1-tiny*2.4)*.35*unit(patches*1.5-.3);streak=unit(.5+.3*spectrum(rng,2,200,1.25,(np.pi/2,14)))
    bubbles=unit(.5+.28*spectrum(rng,24,300,.7));png(out/'CoastFoam.png',np.round(np.stack([unit(lace),bubbles,streak],2)*255).astype(np.uint8));print('Ocean textures written')
if __name__=='__main__':main(Path(sys.argv[1]))
