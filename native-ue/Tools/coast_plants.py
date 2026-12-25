#!/usr/bin/env python3
"""Pack the scanned plants of the coast and canyon courses into GeneratedInput/tracks/<key>/KitPlants.glb.

glTF axes here: x, up, z. Usage: coast_plants.py cape|mesa"""
import array,math,random,sys
from pathlib import Path

from mesh_glb import GLB
from prepare_foliage import Scan,add_mesh

ROOT=Path(__file__).resolve().parents[1]
WOOD='|wood'               # marks stems: they go to a second mesh <name>_Wood, see planting.TWO_PART

def turned(v,q):
    x,y,z,w=q;a,b,c=v;tx,ty,tz=2*(y*c-z*b),2*(z*a-x*c),2*(x*b-y*a);return (a+w*tx+y*tz-z*ty,b+w*ty+z*tx-x*tz,c+w*tz+x*ty-y*tx)

def plant(scan,node,rename,seat=.02):
    """Parts of one scanned plant with its node turn applied, standing on the origin."""
    info=next(n for n in scan.d['nodes'] if n['name']==node);q=info.get('rotation',(0,0,0,1));s=info.get('scale',(1,1,1));parts=[]
    for material,p,n,uv,index in scan.parts(node):
        P,N=array.array('f'),array.array('f')
        for i in range(0,len(p),3):P.extend(turned((p[i]*s[0],p[i+1]*s[1],p[i+2]*s[2]),q));N.extend(turned((n[i],n[i+1],n[i+2]),q))
        parts.append((rename.get(material,material),P,N,uv,index))
    xs=[v for x in parts for v in x[1][0::3]];ys=[v for x in parts for v in x[1][1::3]];zs=[v for x in parts for v in x[1][2::3]]
    # The stem is where the lowest points are, not the middle of the crown.
    low=min(ys);limit=low+.12*(max(ys)-low);foot=[(a,c) for a,b,c in zip(xs,ys,zs) if b<limit];cx,cz=sum(a for a,_ in foot)/len(foot),sum(c for _,c in foot)/len(foot)
    return [(m,array.array('f',[v-(cx,low+seat,cz)[i%3] for i,v in enumerate(P)]),N,uv,index) for m,P,N,uv,index in parts]

def merged(pieces):
    """pieces: (parts, x, z, yaw, scale, lean). Lean tips the plant outwards, in radians."""
    out={}
    for parts,x0,z0,yaw,scale,lean in pieces:
        co,si,cl,sl=math.cos(yaw),math.sin(yaw),math.cos(lean),math.sin(lean)
        for material,p,n,uv,index in parts:
            P,N,U,I=out.setdefault(material,(array.array('f'),array.array('f'),array.array('f'),array.array('I')));base=len(P)//3
            for src,dst,shift,k in ((p,P,(x0,0.,z0),scale),(n,N,(0.,0.,0.),1.)):
                for i in range(0,len(src),3):
                    a,b,c=src[i],src[i+1],src[i+2];a,b=a*cl+b*sl,b*cl-a*sl;dst.extend((shift[0]+k*(a*co+c*si),shift[1]+k*b,shift[2]+k*(c*co-a*si)))
            U.extend(uv);I.extend(base+i for i in index)
    return [(m,*v) for m,v in out.items()]

def bent(parts,wind,flat=1.):
    """Lean everything the same way, more towards the tips, like plants that grew up in a steady wind."""
    out=[]
    for m,p,n,uv,index in parts:
        P=array.array('f',p)
        for i in range(0,len(p),3):h=max(0.,p[i+1]);P[i]=p[i]+wind*h**1.6;P[i+1]=p[i+1]*flat/(1+.35*wind*h)
        out.append((m,P,n,uv,index))
    return out

def patch(tufts,count,radius,scale,rng):
    pieces=[]
    for k in range(count):r=radius*math.sqrt((k+.5)/count);a=k*2.399963+rng.uniform(-.4,.4);pieces.append((rng.choice(tufts),r*math.cos(a),r*math.sin(a),rng.uniform(0,math.tau),rng.uniform(*scale)*(1-.35*(r/radius)**2),rng.uniform(0,.25)))
    return merged(pieces)

def cape():
    rng=random.Random(61);short,tall,shrub,flower=(Scan(n) for n in ('grass_medium_01','grass_medium_02','searsia_lucida','leipoldtia_schultzei'))
    low=[plant(short,f'grass_medium_01_{n}_LOD0',{'grass_medium_01':'CapeTurf'}) for n in ('small_a','small_b','mid_a','mid_b','mid_c','large_b')];blades=[plant(tall,f'grass_medium_02_{n}',{'grass_medium_02':'CapeTussock'}) for n in 'abcde'];stalks=[plant(short,f'grass_medium_01_{n}_LOD0',{'grass_medium_01':'CapeTurf'}) for n in ('tall_a','tall_b','tall_c')]
    yield 'TurfA',patch(low,40,.80,(.62,1.0),rng);yield 'TurfB',patch(low,40,.80,(.62,1.0),rng)
    yield 'TussockA',bent(patch(blades*2+stalks,30,.62,(1.2,2.1),rng),.75);yield 'TussockB',bent(patch(blades,26,.5,(1.5,2.5),rng),.95);yield 'MarramA',bent(patch(blades,24,.7,(2.0,3.1),rng),.62)
    names={'searsia_lucida':'CapeShrub'+WOOD,'searsia_lucida_leaves':'CapeShrub','searsia_lucida_twigs':'CapeShrub'+WOOD};a,b,c,d,e=(plant(shrub,f'searsia_lucida_{k}_LOD0',names) for k in 'abcde')
    yield 'ScrubA',bent(merged([(b,0,0,.4,1.,0),(d,.8,.3,2.1,1.,.2),(e,-.7,-.5,4.,1.1,.25)]),.28,.72);yield 'ScrubB',bent(merged([(c,0,0,1.9,1.,.1),(d,-.7,.5,.3,1.1,.2),(e,.6,-.6,3.3,1.2,.2)]),.34,.66);yield 'ScrubC',bent(merged([(a,0,0,0,1.,0),(c,1.1,-.4,2.6,.9,.15)]),.3,.7)
    thrift={'leipoldtia_schultzei':'CapeThrift'};yield 'ThriftA',plant(flower,'leipoldtia_schultzei_Large_LOD0',thrift);yield 'ThriftB',plant(flower,'leipoldtia_schultzei_Medium_LOD0',thrift)

def mesa():
    rng=random.Random(67);tall,sage,juniper,broom,twigs=(Scan(n) for n in ('grass_medium_02','othonna_cerarioides','searsia_burchellii','wild_rooibos_bush','shrub_02'))
    blades=[plant(tall,f'grass_medium_02_{n}',{'grass_medium_02':'MesaGrass'}) for n in 'abcde'];yield 'BunchA',patch(blades,20,.32,(1.2,2.0),rng);yield 'BunchB',patch(blades,14,.24,(1.4,2.3),rng);yield 'SparseA',patch(blades,16,1.1,(.8,1.7),rng)
    names={'othonna_cerarioides':'MesaSage'+WOOD,'othonna_cerarioides_leaves':'MesaSage'};s=[plant(sage,f'othonna_cerarioides_{k}',names) for k in 'cdefg']
    for name,count,spread in (('SageA',7,.42),('SageB',9,.55),('SageC',5,.30)):yield name,merged([(rng.choice(s),spread*math.sqrt(k/count)*math.cos(k*2.4),spread*math.sqrt(k/count)*math.sin(k*2.4),-k*2.4,rng.uniform(.62,.95),.12+.75*math.sqrt(k/count)) for k in range(count)])
    names={'searsia_burchellii_leaves':'MesaJuniper','searsia_burchellii':'MesaBark'+WOOD,'searsia_burchellii_twigs':'MesaJuniper'+WOOD};large,medium=(plant(juniper,f'searsia_burchellii_{k}_LOD0',names) for k in ('large','medium'))
    yield 'JuniperA',merged([(large,0,0,0,1.,0),(medium,.5,.4,2.2,1.05,.08)]);yield 'JuniperB',merged([(medium,0,0,0,1.,0),(medium,-.3,.35,2.4,.92,.12)])
    names={'wild_rooibos_bush_leaves':'MesaBroom','wild_rooibos_bush':'MesaBroom'+WOOD,'wild_rooibos_bush_twigs':'MesaBroom'+WOOD};w=[plant(broom,f'wild_rooibos_bush_{k}',names) for k in 'abcd'];yield 'BroomA',merged([(w[k%4],.26*math.sqrt(k/6)*math.cos(k*2.4),.26*math.sqrt(k/6)*math.sin(k*2.4),k*1.7,rng.uniform(1.,1.5),.1*k) for k in range(6)])
    yield 'DeadBrushA',plant(twigs,'shrub_02_a',{'shrub_02':'MesaTwigs'});yield 'DeadBrushB',plant(twigs,'shrub_02_c',{'shrub_02':'MesaTwigs'})

def split(named):
    for name,parts in named:
        leaves,wood=[p for p in parts if not p[0].endswith(WOOD)],[(p[0].removesuffix(WOOD),*p[1:]) for p in parts if p[0].endswith(WOOD)];yield name,leaves
        if wood:yield name+'_Wood',wood

def bake(key):
    g=GLB();sizes={name:add_mesh(g,name,parts) for name,parts in split({'cape':cape,'mesa':mesa}[key]())};out=ROOT/f'GeneratedInput/tracks/{key}/KitPlants.glb';out.parent.mkdir(parents=True,exist_ok=True);g.write(out);print(f'{key} plants:',sizes,f'{out.stat().st_size/2**20:.0f} MiB')

if __name__=='__main__':
    for k in sys.argv[1:]:bake(k)
