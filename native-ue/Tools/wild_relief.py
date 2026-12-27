#!/usr/bin/env python3
"""Real mountains around the gravel and snow stages, from the same open Terrain Tiles as alpine_relief.py. Usage: wild_relief.py [name ...]"""
import array,math,sys,urllib.request
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from alpine_relief import CACHE,URL,Relief,decode

# latitude, longitude, zoom, tiles across, metres above sea level at the stage
PLACES={'grindelwald':(46.6350,8.0700,13,9,1290.),'yoshino':(34.3560,135.8720,13,7,240.)}

def origin(place):
    lat,lon,zoom,*_=PLACES[place];n=2**zoom;return (lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n

def tile(job):
    zoom,x,y=job;path=CACHE/f'{zoom}_{x}_{y}.png'
    if not path.is_file():
        with urllib.request.urlopen(urllib.request.Request(URL.format(z=zoom,x=x,y=y),headers={'User-Agent':'asset-fetch/1.0'}),timeout=60) as r:path.write_bytes(r.read())
    return [array.array('f',(row[k]*256+row[k+1]+row[k+2]/256-32768 for k in range(0,768,3))) for row in decode(path.read_bytes())]

def fetch(place):
    CACHE.mkdir(parents=True,exist_ok=True);_,_,zoom,span,_=PLACES[place];cx,cy=origin(place);x0,y0=math.floor(cx)-span//2,math.floor(cy)-span//2
    with ProcessPoolExecutor(8) as pool:tiles=list(pool.map(tile,[(zoom,x0+i,y0+j) for j in range(span) for i in range(span)]))
    grid=array.array('f')
    for j in range(span):
        for y in range(256):
            for i in range(span):grid.extend(tiles[j*span+i][y])
    (CACHE/f'{place}.f32').write_bytes(grid.tobytes());print(f'{place}: {span*256}^2 samples, {min(grid):.0f}-{max(grid):.0f} m')

def smoothed(place):
    """The open data is resampled from 30 m and carries a fine grid; a small blur removes it."""
    path=CACHE/f'{place}.smooth.f32'
    if not path.is_file():
        source=CACHE/f'{place}.f32'
        if not source.is_file():fetch(place)
        g=array.array('f');g.frombytes(source.read_bytes());n=PLACES[place][3]*256
        def blur(line):q=[line[0]]*2+list(line)+[line[-1]]*2;return array.array('f',((a+e+4*(b+d)+6*c)/16 for a,b,c,d,e in zip(q,q[1:],q[2:],q[3:],q[4:])))
        for _ in range(2):
            columns=[blur(g[k::n]) for k in range(n)];g=array.array('f')
            for row in zip(*columns):g.extend(blur(row))
        path.write_bytes(g.tobytes())
    return path

class Mountains(Relief):
    """height(east, north) in metres above the stage, like Relief."""
    def __init__(self,place):
        path=smoothed(place)
        lat,_,zoom,span,self.valley=PLACES[place];self.grid=array.array('f');self.grid.frombytes(path.read_bytes());self.size=span*256;cx,cy=origin(place)
        self.cx=(cx-math.floor(cx)+span//2)*256;self.cy=(cy-math.floor(cy)+span//2)*256;self.scale=256*2**zoom/(40075016.7*math.cos(math.radians(lat)))
    def height(self,east,north):
        from alpine_relief import VALLEY
        return super().height(east,north)+VALLEY-self.valley

if __name__=='__main__':
    for p in sys.argv[1:] or PLACES:fetch(p)
