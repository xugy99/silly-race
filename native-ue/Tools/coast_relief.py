#!/usr/bin/env python3
"""Open Terrain Tiles elevation around any place, at true scale. Reuses the tile decoder of alpine_relief.py."""
import array,math,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from alpine_relief import URL,decode

CACHE=Path(__file__).resolve().parents[1]/'.cache/relief'
EARTH=40075016.7

class Survey:
    """Metres above sea level around (latitude, longitude); height(east,north) is smoothly interpolated."""
    def __init__(self,name,latitude,longitude,zoom=13,span=9):
        self.name=name;self.zoom=zoom;self.span=span;self.latitude=latitude;self.size=span*256;n=2**zoom;phi=math.radians(latitude)
        x,y=(longitude+180)/360*n,(1-math.asinh(math.tan(phi))/math.pi)/2*n;self.first=(math.floor(x)-span//2,math.floor(y)-span//2)
        self.cx,self.cy=(x-self.first[0])*256,(y-self.first[1])*256;self.scale=256*n/(EARTH*math.cos(phi));self._grid=None
    @property
    def path(self):return CACHE/f'{self.name}.f32'
    def fetch(self):
        folder=CACHE/self.name;folder.mkdir(parents=True,exist_ok=True)
        def tile(key):
            path=folder/f'{self.zoom}_{key[0]}_{key[1]}.png'
            if not path.is_file():
                with urllib.request.urlopen(urllib.request.Request(URL.format(z=self.zoom,x=key[0],y=key[1]),headers={'User-Agent':'asset-fetch/1.0'}),timeout=60) as r:path.write_bytes(r.read())
            return decode(path.read_bytes())
        x0,y0=self.first;s=self.span
        with ThreadPoolExecutor(8) as pool:tiles=list(pool.map(tile,[(x0+i,y0+j) for j in range(s) for i in range(s)]))
        grid=array.array('f')
        for j in range(s):
            for y in range(256):
                for i in range(s):
                    row=tiles[j*s+i][y];grid.extend(row[k]*256+row[k+1]+row[k+2]/256-32768 for k in range(0,768,3))
        self.path.write_bytes(grid.tobytes());print(f'{self.name}: {self.size}^2 samples, {min(grid):.0f} to {max(grid):.0f} m, {1/self.scale:.1f} m apart')
    @property
    def grid(self):
        if self._grid is None:
            if not self.path.is_file():self.fetch()
            self._grid=array.array('f');self._grid.frombytes(self.path.read_bytes())
        return self._grid
    def height(self,east,north):
        u=self.cx+east*self.scale-.5;v=self.cy-north*self.scale-.5;i,j=math.floor(u),math.floor(v);s,t=u-i,v-j;n=self.size
        if not (1<=i<n-2 and 1<=j<n-2):raise RuntimeError(f'Outside the {self.name} survey')
        cubic=lambda a,b,c,d,x:b+.5*x*(c-a+x*(2*a-5*b+4*c-d+x*(3*(b-c)+d-a)))
        g=self.grid;return cubic(*(cubic(*g[(j+k)*n+i-1:(j+k)*n+i+3],s) for k in (-1,0,1,2)),t)

BIG_SUR=Survey('big_sur',36.3300,-121.8900)
MONUMENT_VALLEY=Survey('monument_valley',36.9700,-110.0900)
if __name__=='__main__':
    for survey in (BIG_SUR,MONUMENT_VALLEY):survey.fetch()
    for survey,step in ((BIG_SUR,700),(MONUMENT_VALLEY,700)):
        for r in range(12,-13,-1):print(''.join(f'{survey.height(c*step,r*step):6.0f}' for c in range(-12,13)))
        print()
