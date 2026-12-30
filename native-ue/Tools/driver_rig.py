"""Derive independent cockpit hands and sleeves from baked steering/cockpit meshes.
The input and exterior meshes remain unchanged. Coordinates are glTF X,Z,Y,
in metres, and the rig exposes anchors in Unreal cm. Mesh variants are local
generated data, imported using the same materials as the original.
"""
from collections import defaultdict
from copy import deepcopy
from math import radians, sin, cos, sqrt
from prepare_car import read_glb, write_glb, accessor, add

# Authoring material names, NOT display colors. Hand-specific primitives on
# these exact authored meshes; never filter body/exterior material slots.
WEB = {
    'mazda6': (('web_d2d0cd_97_0',), ('web_b9b6b2_100_0',)),
    'polo2009': (('web_c1c3c4_77_0','web_45494d_78_0','web_e3e4e4_72_0','web_b3b5b8_82_0'),()),
    'mclaren': (('web_ffffff_75_0','web_49464a_73_0'), ('web_28292c_79_0',)),
    'puma': (('web_ffffff_81_0','web_ffffff_81_0_2','web_394e93_78_0'),('web_3a5194_80_0',)),
    'polo': (('web_202127_80_0','web_ffffff_82_0','web_39363b_79_0','web_16548d_82_0','web_216134_82_0'),('web_383940_85_0',)),
    'skoda': (('web_202127_80_0','web_ffffff_82_0','web_39363b_79_0','web_16548d_82_0','web_216134_82_0'),('web_383940_85_0',)),
}
PIG = ('comet','manta')
VERSION=2
def driver_version(key):return 3 if key=='duck' else VERSION
CARS=('mclaren','f1','ferrari','puma','skoda','polo','mazda6','polo2009','golf','comet','manta','duck','pelican')

SHARED_HAND = {
    'mazda6': {'web_d2c7bc_81_0','web_393532_74_0'},
    'puma': {'web_252329_74_3'},
    'mclaren': {'web_323133_89_1'},
}
def components(pos, indices):
    # Mesh exporters duplicate vertices at seams. Weld for connectivity only,
    # preserving original attributes in every emitted triangle.
    parent={}
    def find(i):
        parent.setdefault(i,i)
        while parent[i]!=i:
            parent[i]=parent[parent[i]];i=parent[i]
        return i
    first={}
    for i in set(indices):
        v=tuple(round(x,5) for x in pos[i])
        if v in first:parent[find(i)]=find(first[v])
        else:first[v]=i
    for t in range(0,len(indices),3):
        a,b,c=indices[t:t+3]
        parent[find(a)]=find(b);parent[find(b)]=find(c)
    groups=defaultdict(list)
    for t in range(0,len(indices),3):
        tri=indices[t:t+3];groups[find(tri[0])].extend(tri)
    return list(groups.values())

def hand_triangles(pos,indices):
    hand=[];wheel=[]
    for ind in components(pos,indices):
        pts=[pos[i] for i in set(ind)]
        # Hand detail occupies only one lateral grip, behind the wheel face.
        lateral=mean(pts)[2];width=max(p[2] for p in pts)-min(p[2] for p in pts)
        (hand if abs(lateral)>.11 and width<.14 and len(ind)>=288 else wheel).extend(ind)
    return hand,wheel

def role(key, mesh, mat):
    if key=='polo2009' and mesh=='Body' and mat in ('web_ffffff_76_0_2','web_d64336_82_0'):return 'Sleeve'
    if key in WEB and mesh=='SteeringWheel':
        return 'Hand' if mat in WEB[key][0] else 'Sleeve' if mat in WEB[key][1] else None
    if key in ('f1','ferrari') and mesh=='SteeringWheel':
        return 'Hand' if mat in ('Glove','GloveAccent') else 'Sleeve' if mat=='Sleeve' else None
    if key in PIG:
        if mesh=='SteeringWheel' and mat in ('GloveLeather','SuitSecond','PilotBelt'):return 'Hand'
        if mesh=='Cockpit' and mat in ('GloveLeather','SuitSecond','SuitMain','PilotBelt'):return 'Sleeve'
    if key=='pelican':
        if mesh=='SteeringWheel' and mat=='WingPlume':return 'Hand'
        if mesh=='Cockpit' and mat in ('WingPlume','WingTip','WingDown'):return 'Sleeve'
    if key=='duck' and mesh=='Cockpit' and mat=='WingVinyl':return 'Sleeve'
    return None

def ue(p):return (100*p[0],100*p[2],100*p[1])
def transform_point(p, source, rig):
    p=ue(p)
    if source!='SteeringWheel':return p
    tilt=radians(rig.get('steering_wheel_tilt',0))
    # UE positive pitch raises +X, positive roll rolls Y towards -Z.
    x,y,z=p;c,s=cos(tilt),sin(tilt)
    return tuple(a+b for a,b in zip((c*x-s*z,y,s*x+c*z),rig['steering_wheel_at']))

def sub(a,b):return tuple(x-y for x,y in zip(a,b))
def dot(a,b):return sum(x*y for x,y in zip(a,b))
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(a):
    norm=sqrt(dot(a,a));return tuple(x/norm for x in a)
def local_sleeve(d,b,prims,source,rig,shoulder,wrist):
    # Align the authored sleeve with its own longitudinal X. Runtime can then
    # change reach along X only, preserving forearm thickness and silhouette.
    x=unit(sub(wrist,shoulder));y=unit(cross((0,0,1),x));z=cross(x,y)
    def project(v):return (dot(v,x),dot(v,z),dot(v,y)) # glTF coords
    for p in prims:
        for attr in ('POSITION','NORMAL','TANGENT'):
            if attr not in p['attributes']:continue
            i=p['attributes'][attr];a=d['accessors'][i];values=[]
            for v in accessor(d,b,i):
                if attr=='POSITION':v3=tuple(q/100 for q in sub(transform_point(v,source,rig),shoulder))
                else:
                    v3=ue(v[:3]);v3=tuple(q/100 for q in v3)
                    if source=='SteeringWheel':
                        tilt=radians(rig.get('steering_wheel_tilt',0));c,s=cos(tilt),sin(tilt)
                        v3=(c*v3[0]-s*v3[2],v3[1],s*v3[0]+c*v3[2])
                values.append(project(v3)+((v[3],) if attr=='TANGENT' else ()))
            p['attributes'][attr]=add(d,b,values,a['type'],5126)

def mean(points):return [sum(p[i] for p in points)/len(points) for i in range(3)]
def endpoint(points, axis, front):
    pts=sorted(points,key=lambda p:p[axis],reverse=front)
    return mean(pts[:max(5,len(pts)//15)])

def split(src,out,key,rig):
    d,b=read_glb(src); partmap=defaultdict(list); positions=defaultdict(list); sleeve_core=defaultdict(list)
    for mesh in d['meshes'][:]:
        name=mesh['name']
        if name not in ('Cockpit','SteeringWheel') and not (key=='polo2009' and name=='Body'):continue
        keep=[]
        for prim in mesh['primitives']:
            mat=d['materials'][prim['material']]['name'];kind=role(key,name,mat)
            shared=name=='SteeringWheel' and mat in SHARED_HAND.get(key,())
            if kind is None and not shared:keep.append(prim);continue
            if name=='Body':
                keep.append(prim);hidden=f'M_{key}_{mat}';rig['hidden_in_cockpit']=sorted(set(rig['hidden_in_cockpit']+[hidden]))
            pos=accessor(d,b,prim['attributes']['POSITION'])
            indices=[i[0] for i in accessor(d,b,prim['indices'])]
            if shared:
                indices,retained=hand_triangles(pos,indices)
                if retained:
                    remaining=deepcopy(prim);remaining['indices']=add(d,b,retained,'SCALAR',5125);keep.append(remaining)
                kind='Hand'
            per_kind={kind:indices}
            if kind=='Sleeve' and name=='SteeringWheel':
                # A few exporters share the sleeve material with the small
                # glove wrist cuff or stitching. They must move with the
                # hand, never as loose ornaments on the stretched sleeve.
                per_kind={'Hand':[],'Sleeve':[]}
                for segment in components(pos,indices):
                    pts=[transform_point(pos[i],name,rig) for i in set(segment)]
                    extent=max(p[0] for p in pts)-min(p[0] for p in pts)
                    per_kind['Sleeve' if extent>12 or len(segment)<=120 else 'Hand'].extend(segment)
            if key=='duck' and kind=='Sleeve':
                # The duck's wing, feather lobes, mitten and thumb all share
                # WingVinyl. The latter two are disconnected meshes wholly
                # within the wheel's forward grip region. Keep them rigid
                # to the wheel; deform only the wing/feathers.
                per_kind={'Hand':[],'Sleeve':[]}
                for segment in components(pos,indices):
                    pts=[ue(pos[i]) for i in set(segment)]
                    is_hand=min(p[0] for p in pts)>rig['steering_wheel_at'][0]-10
                    per_kind['Hand' if is_hand else 'Sleeve'].extend(segment)
            for kind,indices in per_kind.items():
                groups={-1:[],1:[]}
                for i in range(0,len(indices),3):
                    tri=indices[i:i+3]
                    y=sum(pos[v][2] for v in tri)/3
                    # car-local Y, subtract actual driver seat/steering centre for cockpit meshes
                    if name!='SteeringWheel':y-=rig['steering_wheel_at'][1]/100
                    groups[1 if y>=0 else -1].extend(tri)
                for side,ind in groups.items():
                    if not ind:continue
                    part=(kind,side,name);new=deepcopy(prim)
                    unique=sorted(set(ind));remap={old:i for i,old in enumerate(unique)}
                    new['indices']=add(d,b,[remap[i] for i in ind],'SCALAR',5125)
                    for attr,idx in prim['attributes'].items():
                        acc=d['accessors'][idx];vals=accessor(d,b,idx)
                        if acc['componentType']!=5126:raise ValueError(f'{key} {mat} unsupported attribute {attr}')
                        new['attributes'][attr]=add(d,b,[vals[i] for i in unique],acc['type'],5126)
                    partmap[part].append(new)
                    positions[part].extend(transform_point(pos[i],name,rig) for i in unique)
                    if kind=='Sleeve':
                        for segment in components(pos,ind):
                            pts=[transform_point(pos[i],name,rig) for i in set(segment)]
                            extent=max(p[0] for p in pts)-min(p[0] for p in pts)
                            if extent>12:sleeve_core[part].extend(pts)
        mesh['primitives']=keep
    arms=[]
    for (kind,side,source),prims in partmap.items():
        n=f'Driver{kind}{"L" if side<0 else "R"}'
        mid=len(d['meshes']);d['meshes'].append({'name':n,'primitives':prims})
        node=len(d['nodes']);d['nodes'].append({'name':'Export_'+n,'mesh':mid})
        d['scenes'][d.get('scene',0)]['nodes'].append(node)
        pts=sleeve_core[kind,side,source] or positions[kind,side,source]
        wrist=endpoint(pts,0,kind=='Sleeve')
        shoulder=endpoint(pts,0,False)
        if key in PIG:
            # Exact wrist() endpoint from Tools/cars/hero_racer.py.
            wrist=transform_point((-.006-.075*.86,-.030,side*(.158+.075*.62)),'SteeringWheel',rig)
        elif key=='pelican':
            # Exact wing() endpoint from Tools/cars/pelican.py.
            wrist=(69.,side*35.2,86.2)
        elif key=='duck':
            wrist=transform_point((-.052,-.004,side*.212),'SteeringWheel',rig)
        if kind=='Sleeve':local_sleeve(d,b,prims,source,rig,shoulder,wrist)
        arms.append({'mesh':f'/Game/Generated/Cars/{key}/{n}','kind':kind,'side':side,
                     'wheel_space':source=='SteeringWheel' and kind!='Sleeve','longitudinal':kind=='Sleeve','wrist':wrist,'shoulder':shoulder})
    rig["driver_rig_version"]=driver_version(key)
    if not arms:return src,rig
    # Import only changed cockpit pieces; avoid re-cooking the exterior.
    wanted={a['mesh'].rsplit('/',1)[1] for a in arms}|{source for _,_,source in partmap if source!='Body'}
    old=d['meshes'];d['meshes']=[m for m in old if m['name'] in wanted]
    d['nodes']=[{'name':'Export_'+m['name'],'mesh':i} for i,m in enumerate(d['meshes'])]
    d['scenes'][d.get('scene',0)]['nodes']=list(range(len(d['nodes'])))
    write_glb(out,d,b)
    return out,{**rig,'driver_parts':arms,'driver_regrip':key in ('mazda6','polo2009','puma','polo','skoda','ferrari')}
