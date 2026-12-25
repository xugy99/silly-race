#!/usr/bin/env python3
"""Real alpine relief for the skyline: open Terrain Tiles elevation around the Upper Engadine lakes, at true scale."""
import array,math,struct,urllib.request,zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

CACHE=Path(__file__).resolve().parents[1]/'.cache/relief'
URL='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
LATITUDE,LONGITUDE,ZOOM,SPAN=46.4365,9.7650,13,9      # valley floor by Lake Sils; SPAN x SPAN tiles
VALLEY=1797.                                         # metres above sea level mapped to the circuit's lake shore

def decode(data):
    """8-bit RGB PNG without interlacing, which is all the terrain tiles use."""
    at=8;body=b''
    while at<len(data):
        size,tag=struct.unpack_from('>I4s',data,at)
        if tag==b'IHDR':w,h,depth,kind,_,_,lace=struct.unpack_from('>IIBBBBB',data,at+8)
        if tag==b'IDAT':body+=data[at+8:at+8+size]
        at+=size+12
    if (depth,kind,lace)!=(8,2,0):raise RuntimeError('Unexpected elevation tile format')
    raw=zlib.decompress(body);stride=w*3;prior=bytearray(stride);rows=[]
    for y in range(h):
        kind=raw[y*(stride+1)];row=bytearray(raw[y*(stride+1)+1:(y+1)*(stride+1)])
        for i in range(stride):
            a=row[i-3] if i>2 else 0;b=prior[i];c=prior[i-3] if i>2 else 0
            if kind==1:row[i]=row[i]+a&255
            elif kind==2:row[i]=row[i]+b&255
            elif kind==3:row[i]=row[i]+(a+b>>1)&255
            elif kind==4:
                p=a+b-c;q=min((abs(p-a),0,a),(abs(p-b),1,b),(abs(p-c),2,c))[2];row[i]=row[i]+q&255
        rows.append(row);prior=row
    return rows

def origin():
    n=2**ZOOM;phi=math.radians(LATITUDE);return (LONGITUDE+180)/360*n,(1-math.asinh(math.tan(phi))/math.pi)/2*n

def fetch():
    CACHE.mkdir(parents=True,exist_ok=True);cx,cy=origin();x0,y0=math.floor(cx)-SPAN//2,math.floor(cy)-SPAN//2
    def tile(key):
        path=CACHE/f'{ZOOM}_{key[0]}_{key[1]}.png'
        if not path.is_file():
            with urllib.request.urlopen(urllib.request.Request(URL.format(z=ZOOM,x=key[0],y=key[1]),headers={'User-Agent':'asset-fetch/1.0'}),timeout=60) as r:path.write_bytes(r.read())
        return decode(path.read_bytes())
    with ThreadPoolExecutor(8) as pool:tiles=list(pool.map(tile,[(x0+i,y0+j) for j in range(SPAN) for i in range(SPAN)]))
    grid=array.array('f')
    for j in range(SPAN):
        for y in range(256):
            for i in range(SPAN):
                row=tiles[j*SPAN+i][y];grid.extend(row[k]*256+row[k+1]+row[k+2]/256-32768 for k in range(0,768,3))
    (CACHE/'grid.f32').write_bytes(grid.tobytes());print(f'Relief: {SPAN*256}^2 samples, {min(grid):.0f}-{max(grid):.0f} m')

class Relief:
    def __init__(self):
        path=CACHE/'grid.f32'
        if not path.is_file():raise RuntimeError('Run Tools/alpine_relief.py first')
        self.grid=array.array('f');self.grid.frombytes(path.read_bytes());self.size=SPAN*256
        cx,cy=origin();self.cx=(cx-math.floor(cx)+SPAN//2)*256;self.cy=(cy-math.floor(cy)+SPAN//2)*256
        self.scale=256*2**ZOOM/(40075016.7*math.cos(math.radians(LATITUDE)))
    def height(self,east,north):
        """Metres above the valley floor, smoothly interpolated (Catmull-Rom) between 13 m samples."""
        u=self.cx+east*self.scale-.5;v=self.cy-north*self.scale-.5;i,j=math.floor(u),math.floor(v);s,t=u-i,v-j;n=self.size
        if not (1<=i<n-2 and 1<=j<n-2):raise RuntimeError('Outside downloaded relief')
        cubic=lambda a,b,c,d,x:b+.5*x*(c-a+x*(2*a-5*b+4*c-d+x*(3*(b-c)+d-a)))
        g=self.grid;return cubic(*(cubic(*g[(j+k)*n+i-1:(j+k)*n+i+3],s) for k in (-1,0,1,2)),t)-VALLEY

if __name__=='__main__':fetch()
