"""Looks of the web McLaren in Unreal. Shape, tyres, cockpit and wheel stay as in the web game; see web_car.py.

The livery is the web car's own picture, enlarged with sharp edges and with the orange that its web shader makes.
"""
import json,math
import bmesh,bpy,numpy as np
import kit,open_wheel_art as art
from prepare_car import read_glb

FOLDER=kit.ROOT/'GeneratedInput/cars/mclaren';ART=FOLDER/'web_art'
WIDTH=2/2.117                                                              # the web car is narrowed by this factor
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
linear=lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
stored=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,1)**(1/2.4)-.055)

def pictures():
    """Material name -> its web pictures as files. web_car.py unpacks some of them later, so unpack them here."""
    d,b=read_glb(FOLDER/'web.glb');out={}
    for m in d['materials']:
        for role,texture in json.loads(m['extras']['web'])['maps'].items():
            file=ART/f"web_{texture['image']}.png";v=d['bufferViews'][d['images'][texture['image']]['bufferView']]
            data=bytes(b[v['byteOffset']:v['byteOffset']+v['byteLength']])
            if not file.is_file() or file.read_bytes()!=data:file.write_bytes(data)
            out.setdefault(m['name'],{})[role]=file
    return out
FILES=pictures()

def fresh(target,source,make):
    """Make a picture only when its source changed."""
    if not target.is_file() or target.stat().st_mtime<max(source.stat().st_mtime,(kit.ROOT/'Tools/cars/web_mclaren.py').stat().st_mtime):make(target)
    return target
def lacquer(a):
    """The web shader's papaya: deeper red, less blue, only where the picture is orange."""
    c=linear(a)*np.array((1.12,.98,.94));orange=smooth(.07,.4,c[...,0]-np.maximum(c[...,1],c[...,2]))[...,None];lit=stored(c*(1+orange*(np.array((1.5,.81,.34))-1)))
    return np.where(a.max(2,keepdims=True)<.05,a,lit).astype(np.float32)      # bare parts stay flat black: the paint shader turns them into carbon
def livery(name,size,papaya):
    source=FILES[name]['map'];return fresh(ART/f'{name}_livery.png',source,lambda f:art.livery(source,f,size,lacquer if papaya else None))
def tyre(name):
    """Roughness of the web tyre shader: rougher walls, a slightly polished tread."""
    source=FILES[name]['roughnessMap'];return fresh(ART/f'{name}_worn.png',source,lambda f:art.write(f,(lambda a:np.stack((np.ones(a.shape[:2]),np.clip(.39+.75*a[...,1],.31,.87),np.zeros(a.shape[:2])),-1))(art.read(source))))

PAPAYA={'main_body':4096,'front_wing':4096,'rear_wing':4096,'halo':4096,'front_wheel_windlet':4096,'mirror':2048,'cam_tbone_misc':2048}
PLAIN={'drs_puller':2048,'headrest':2048,'front_wing_c':2048,'front_wheel_cover':2048,'rear_wheel_cover':2048}
def painted(name,size,papaya):return dict(finish='paint',rough=.3,flake=.12,metal=0.,coat=None,coat_rough=None,normal_scale=None,carbon_dark=True,maps={'base':livery(name,size,papaya),'normal':None,'mask':None})
LOOKS={**{n:painted(n,s,True) for n,s in PAPAYA.items()},**{n:painted(n,s,n=='drs_puller') for n,s in PLAIN.items()},
    'front_tire':dict(maps={'mask':tyre('front_tire')}),'rear_tire':dict(maps={'mask':tyre('rear_tire')}),
    'web_e16509_26_18':dict(finish='paint',color=[.90,.155,.003],rough=.28,metal=0.,flake=.12,coat=None,coat_rough=None)}   # cockpit rim, same orange as the nose
# The web camera shifts its lens by .108 of the picture height; this pitch puts the horizon and the wheel at the same place.
RIG={'eye_pitch':-5.2}

def ADD(tops):
    """Live lamps over the 15 painted shift dots of the wheel screen: the game lights the slots ShiftGreen, ShiftRed and ShiftBlue."""
    glow=lambda name,color:kit.material(name,'display',color,.12,glow=2.4)
    lit=(glow('ShiftGreen',(.014,1.,.12)),glow('ShiftRed',(1.,.55,.036)),glow('ShiftBlue',(1.,.036,.017)));off=kit.material('LedOff','plastic',(.016,.018,.021),.3)
    pixel=.122/512
    def disc(name,surface,i,radius,lift):
        b=bmesh.new();c=(-.015-lift,-(25+33*i-256)*pixel*WIDTH,.031+(144-24)*pixel);turn=[2*math.pi*k/20 for k in range(20)]
        b.faces.new([b.verts.new((c[0],c[1]-radius*WIDTH*math.sin(t),c[2]+radius*math.cos(t))) for t in turn]);b.normal_update()
        if next(iter(b.faces)).normal.x>0:bmesh.ops.reverse_faces(b,faces=list(b.faces))
        m=bpy.data.meshes.new(name);b.to_mesh(m);b.free();m.uv_layers.new(name='UVMap');m.materials.append(surface);o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o);o.parent=tops['SteeringWheel']
    for i in range(15):disc('ShiftRing',off,i,.0026,.0002);disc('ShiftDot',lit[i//5],i,.0022,.0004)
