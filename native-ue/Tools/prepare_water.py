"""Procedural seamless two-channel-style tangent normal for the native lake."""
import math,struct,zlib
from pathlib import Path
def generate(path,n=512):
    rows=[]
    for y in range(n):
        row=bytearray([0])
        for x in range(n):
            u=2*math.pi*x/n;v=2*math.pi*y/n
            dx=.18*math.cos(3*u+2*v)+.1*math.cos(7*u-5*v)+.075*math.sin(12*u+9*v)
            dy=.12*math.cos(3*u+2*v)-.1*math.cos(7*u-5*v)+.056*math.sin(12*u+9*v)
            length=math.sqrt(1+dx*dx+dy*dy)
            row.extend(round(255*(.5+.5*a/length)) for a in (-dx,-dy,1))
        rows.append(bytes(row))
    def chunk(k,b):return struct.pack('>I',len(b))+k+b+struct.pack('>I',zlib.crc32(k+b)&0xffffffff)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',n,n,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(b''.join(rows),9))+chunk(b'IEND',b''))
if __name__=='__main__':generate(Path(__file__).resolve().parents[1]/'GeneratedInput/LakeNormals.png')
