"""Buildings, lathe shapes and kit bookkeeping shared by the coast and canyon courses."""
import math,subprocess
from pathlib import Path

from mesh_glb import Mesh
from trackside import oriented

ROOT=Path(__file__).resolve().parents[1]
BLENDER_PYTHON=ROOT/'.cache/blender/Blender.app/Contents/Resources/5.3/python/bin/python3.13'

def refresh(target:Path,sources,command)->None:
    """Rebuild a slow model kit only when one of its scripts changed."""
    newest=max((ROOT/'Tools'/s).stat().st_mtime for s in sources)
    if target.is_file() and target.stat().st_mtime>newest:return
    print('Rebuilding',target.name,flush=True);log=ROOT/f'GeneratedInput/logs/{target.parent.name}-{target.stem}.log';log.parent.mkdir(parents=True,exist_ok=True)
    with log.open('w') as out:code=subprocess.run([str(v) for v in command],cwd=ROOT,stdout=out,stderr=subprocess.STDOUT).returncode
    if code or not target.is_file():raise RuntimeError(f'{target.name} failed, see {log}')

def kits(key:str)->None:
    folder=ROOT/f'GeneratedInput/tracks/{key}'
    refresh(folder/'KitRocks.glb',('rock_kit.py','rock_sculpt.py'),[ROOT/'Tools/blender.sh',ROOT/'Tools/rock_kit.py','--',key])
    refresh(folder/'KitPlants.glb',('coast_plants.py',),['python3',ROOT/'Tools/coast_plants.py',key])
    refresh(ROOT/'GeneratedInput/CoastFoam.png',('coast_textures.py',),[BLENDER_PYTHON,ROOT/'Tools/coast_textures.py',ROOT/'GeneratedInput'])
    refresh(ROOT/'GeneratedInput/CoastSigns.png',('coast_signs.py',),['python3',ROOT/'Tools/coast_signs.py'])

def lathe(mesh,x,y,z,rings,sides=48,scale=1.):
    """Turned shape from (radius, height) rings. UV is in metres around and up."""
    previous=None
    for r,h in rings:
        row=[mesh.v((x+r*math.cos(math.tau*k/sides),y+r*math.sin(math.tau*k/sides),z+h),(math.tau*k/sides*max(r,1.)*scale,h*scale)) for k in range(sides+1)]
        if previous:
            for a,b,c,d in zip(previous,previous[1:],row[1:],row):mesh.quad(a,b,c,d)
        previous=row

class House:
    """Local frame of a building: along = its long side, across = depth."""
    def __init__(self,x,y,z,yaw):self.o=(x,y,z);self.f=(math.cos(yaw),math.sin(yaw));self.r=(-math.sin(yaw),math.cos(yaw))
    def at(self,a,b,h):return (self.o[0]+self.f[0]*a+self.r[0]*b,self.o[1]+self.f[1]*a+self.r[1]*b,self.o[2]+h)
    def box(self,mesh,at,size,uv=1.):oriented(mesh,self.at(*at),self.f,self.r,size,uv)
    def quad(self,mesh,corners,uvs):mesh.quad(*(mesh.v(self.at(*c),u) for c,u in zip(corners,uvs)))

def cottage(g,parts,x,y,z,yaw,length=9.,depth=5.6,wall=2.9,rise=2.0,chimneys=(.38,),rng=None):
    """Whitewashed house with deep windows, a door, a tiled gable roof with overhang, and chimneys."""
    stucco,tiles,glass,wood=(parts.setdefault(n,Mesh(n,g.material(n,(.8,.8,.78),.8))) for n in ('WhiteStucco','ClayTiles','DarkGlass','PaintedWood'));h=House(x,y,z,yaw);L,D=length/2,depth/2
    h.box(stucco,(0,0,wall/2-1.),(length,depth,wall+2.))
    for s in (-1,1):
        a,b,c=(s*L,-D,wall),(s*L,D,wall),(s*L,0,wall+rise);order=(a,b,c) if s>0 else (b,a,c);ids=[stucco.v(h.at(*p),(p[1],p[2])) for p in order];stucco.tr.extend(ids)
        over=.38;eave=wall-rise/D*over;slope=math.hypot(D+over,wall+rise-eave);p=[(-L-over,s*(D+over),eave),(L+over,s*(D+over),eave),(L+over,0,wall+rise+.02),(-L-over,0,wall+rise+.02)];uv=[(0,0),(length+2*over,0),(length+2*over,slope),(0,slope)]
        lift=lambda q,t:(q[0],q[1],q[2]+t);top=[lift(q,.16) for q in p];front,back=(top,p) if s<0 else (top[::-1],p[::-1]);h.quad(tiles,front,uv if s<0 else uv[::-1]);h.quad(wood,back[::-1],uv);h.quad(tiles,[p[0],p[1],top[1],top[0]][::1 if s>0 else -1][::-1],[(0,0),(length,0),(length,.16),(0,.16)])
        for e in (0,1):q=(p[0],p[3],top[3],top[0]) if e==0 else (p[1],p[2],top[2],top[1]);h.quad(wood,q,uv);h.quad(wood,q[::-1],uv)
        count=max(2,int(length/2.6))
        for k in range(count):
            a=-L+length*(k+.5)/count
            if s<0 and k==count//2:h.box(wood,(a,s*(D+.01),1.02),(.95,.1,2.05));h.box(stucco,(a,s*(D+.05),2.15),(1.25,.2,.14))
            else:
                h.box(glass,(a,s*(D+.004),1.62),(.82,.03,1.05));h.box(wood,(a,s*(D+.02),1.62),(.05,.05,1.05));h.box(wood,(a,s*(D+.02),1.62),(.82,.05,.05));h.box(stucco,(a,s*(D+.06),1.05),(1.05,.2,.08))
                for e in (-1,1):h.box(wood,(a+e*.62,s*(D+.03),1.62),(.40,.05,1.12))
    h.box(tiles,(0,0,wall+rise+.16),(length+.8,.24,.12))
    for t in chimneys:h.box(stucco,((t*2-1)*L,.0,wall+rise+.35),(.62,.5,1.3));h.box(tiles,((t*2-1)*L,.0,wall+rise+1.03),(.74,.62,.08))
