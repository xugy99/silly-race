"""Collects what a night circuit is made of: instanced props, real lamps and occupied ground."""
import json,math,random
from planting import Kind,write

PROPS='/Game/Generated/Props/';FAR_PROPS=(30000.,45000.)
SEATED=tuple(f'Sit{p}{v}' for p in 'ABCD' for v in (1,2));STANDING=tuple(f'Stand{p}{v}' for p in 'ABCD' for v in (1,2))

class Scene:
    def __init__(self,key,c,seed):
        self.key=key;self.c=c;self.rng=random.Random(seed);self.kinds=[];self.index={};self.plants=[];self.lamps=[];self.taken=set();self.floor=c.pos[0][2]
    # Instances ----------------------------------------------------------------------------------------------
    def kind(self,name,cull=(0.,0.),shadow=True,field=False):
        """Kit_* meshes belong to this course; a full path is used as it is; every other name is a shared prop."""
        key=(name,cull,shadow,field)
        if key not in self.index:self.index[key]=len(self.kinds);self.kinds.append(Kind(name if name[0]=='/' else (f'/Game/Generated/Tracks/{self.key}/' if name.startswith('Kit_') else PROPS)+name,*cull,shadow,field))
        return self.index[key]
    def add(self,name,x,y,z,yaw,scale=1.,pitch=0.,roll=0.,**look):self.plants.append((self.kind(name,**look),x,y,z,pitch,yaw,roll,scale))
    def yaw(self,i,side,away=False):
        """Heading that points +X at the road, from the given side."""
        r=self.c.right[i%self.c.count];s=side if away else -side;return math.degrees(math.atan2(r[1]*s,r[0]*s))
    def along(self,i):r=self.c.right[i%self.c.count];return math.degrees(math.atan2(-r[0],r[1]))
    def put(self,name,i,offset,z=0.,turn=0.,scale=1.,**look):
        x,y,h=self.c.at(i,offset,z);self.add(name,x,y,h,self.yaw(i,1 if offset>0 else -1)+turn,scale,**look)
    def person(self,x,y,z,heading,seated=False):
        self.add(self.rng.choice(SEATED if seated else STANDING),x,y,z,heading,self.rng.uniform(.93,1.06),cull=FAR_PROPS)
    # Lamps --------------------------------------------------------------------------------------------------
    def lamp(self,at,target,power,colour=(1.,1.,1.),radius=45.,cone=(38.,62.),shadow=False,haze=1.,size=.25,reach=260.):
        """Real light. power: brightness of a white wall 10 m away, where 1 is picture white. target None: point light."""
        self.lamps.append(dict(at=at,target=target,power=power,colour=colour,radius=radius,cone=cone,shadow=shadow,haze=haze,size=size,reach=reach))
    # Ground use ---------------------------------------------------------------------------------------------
    def reserve_road(self,extra):
        c=self.c
        for i in range(c.count):
            low,high=-(c.barrier[-1][i]+extra),c.barrier[1][i]+extra;n=math.ceil((high-low)/.7)
            for k in range(n+1):x,y,_=c.at(i,low+(high-low)*k/n);self.taken.add((math.floor(x),math.floor(y)))
    def reserve_strip(self,a,b,half):
        """Keep a straight corridor free of buildings."""
        l=math.dist(a,b);t=((b[0]-a[0])/l,(b[1]-a[1])/l)
        for p in range(math.ceil(l/.7)+1):
            for q in range(math.ceil(2*half/.7)+1):s,o=min(l,p*.7),min(half,-half+q*.7);self.taken.add((math.floor(a[0]+t[0]*s-t[1]*o),math.floor(a[1]+t[1]*s+t[0]*o)))
    def cells(self,x,y,yaw,depth,width,inset=.6):
        a=math.radians(yaw);f=(math.cos(a),math.sin(a));hx,hy=depth/2-inset,width/2-inset;nx,ny=math.ceil(2*hx/.9),math.ceil(2*hy/.9)
        return {(math.floor(x+f[0]*u-f[1]*v),math.floor(y+f[1]*u+f[0]*v)) for u in (-hx+2*hx*i/nx for i in range(nx+1)) for v in (-hy+2*hy*j/ny for j in range(ny+1))}
    def claim(self,x,y,yaw,depth,width):
        """Reserve a rectangle if all of it is free."""
        used=self.cells(x,y,yaw,depth,width)
        if not self.taken.isdisjoint(used):return False
        self.taken|=used;return True
    def write(self,out):
        write(self.key,self.kinds,self.plants);(out/'lamps.json').write_text(json.dumps(self.lamps));print(f'{self.key}: {len(self.plants):,} instances of {len(self.kinds)} kinds, {len(self.lamps)} lamps')
