#!/usr/bin/env python3
"""Tileable shader masks. R: broad variation, G: fine variation, B: lengthwise streaks, A: hairline cracks."""
import argparse,math,random,struct,zlib
from pathlib import Path

SIZE=512
def lattice(rng,w,h):return [[rng.random() for _ in range(w)] for _ in range(h)]
def periodic(grid,u,v):
    h,w=len(grid),len(grid[0]);x,y=u*w,v*h;i,j=int(x),int(y);s,t=x-i,y-j;s=s*s*(3-2*s);t=t*t*(3-2*t)
    a,b=grid[j%h],grid[(j+1)%h];p,q=i%w,(i+1)%w
    return (a[p]+(a[q]-a[p])*s)*(1-t)+(b[p]+(b[q]-b[p])*s)*t
def stretch(values):
    lo,hi=min(values),max(values);return [(v-lo)/(hi-lo) for v in values]
def layer(rng,sizes,gain=.55):
    grids=[lattice(rng,*s) for s in sizes]
    return stretch([sum(gain**k*periodic(g,x/SIZE,y/SIZE) for k,g in enumerate(grids)) for y in range(SIZE) for x in range(SIZE)])
def cracks(rng,cells=7):
    """Distance to jittered Voronoi borders, broken up so only some seams open."""
    seeds=[[(i+rng.random(),j+rng.random()) for i in range(cells)] for j in range(cells)];gate=lattice(rng,9,9);warp=lattice(rng,31,31);out=[]
    for y in range(SIZE):
        for x in range(SIZE):
            u,v=x/SIZE,y/SIZE;k=periodic(warp,u,v)-.5;px,py=u*cells+k*.35,v*cells-k*.3;i,j=math.floor(px),math.floor(py)
            near=sorted(math.hypot(seeds[(j+b)%cells][(i+a)%cells][0]+(i+a)-(i+a)%cells-px,seeds[(j+b)%cells][(i+a)%cells][1]+(j+b)-(j+b)%cells-py) for a in (-1,0,1) for b in (-1,0,1))
            out.append(max(0.,1-(near[1]-near[0])*22)*max(0.,min(1.,(periodic(gate,u,v)-.5)*5)))
    return out
def write_png(path,planes):
    rows=bytearray()
    for y in range(SIZE):
        rows.append(0)
        for x in range(SIZE):rows.extend(min(255,max(0,round(p[y*SIZE+x]*255))) for p in planes)
    chunk=lambda tag,data:struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',SIZE,SIZE,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(bytes(rows),6))+chunk(b'IEND',b''))
def main(out):
    rng=random.Random(515)
    write_png(out/'SurfaceNoise.png',[layer(rng,[(4,4),(9,9),(19,19),(41,41)]),layer(rng,[(24,24),(53,53),(117,117),(251,251)],.7),layer(rng,[(61,3),(127,5),(251,11)],.7),cracks(rng)])
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('out',type=Path);main(p.parse_args().out)
