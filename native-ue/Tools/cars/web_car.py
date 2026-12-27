"""Turn an exported car of the web game into an Unreal car without changing its shape.

  python3 Tools/export_web_car.py ~/src/silly-race puma      writes GeneratedInput/cars/puma/web.glb
  Tools/blender.sh Tools/cars/web_car.py -- puma             writes car.glb and rig.json next to it (add: preview, list)
  Tools/ue.py car puma

Shapes, UVs, colours, pictures, roughness and metalness come from the web car. A file Tools/cars/web_<key>.py may adjust a car:
  LOOKS={'<material name>':{...}}  any of finish, color (linear), rough, metal, coat, coat_rough, emissive, opacity, normal_scale,
                                   tile={'normal':[u,v,u0,v0]}, maps={'base'|'normal'|'mask'|'glow': file or None}, or skip=True
  CORNERS={'<material name>':fn}   fn(p,uv,rgb)->(uv,rgb), one row per triangle corner: p is the place in the car (web axes, metres);
                                   changes only the UVs and vertex colours, for colours the web shader picks by position
  NORMALS={'<part name>':fn}       fn(e,p,n)->n, one row per vertex in web axes: smooths the shading of a panel into its neighbour; the shape stays
  ADD=fn({'Body':object,...})      only for lights that are live in the web car too, laid over their painted picture; never for new shapes
  RIG={...}                        rig entries that replace the ones taken from the web car
'list' prints the material names with their web values.
"""
import importlib,json,math,sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix,Vector
import kit
from prepare_car import read_glb

WHEEL_LOCK=1.65*180/math.pi/34          # steering wheel radians at full lock over 34 degrees of road wheel, as in the web game
RATIO={'mclaren':1.65*180/math.pi/22,'mazda6':16.1,'polo2009':16.5}
FLAT={'scale':[1,-1],'offset':[0,1]}    # tiling of a material without pictures
LEADS=('map','normalMap','roughnessMap','bumpMap','emissiveMap')   # which picture the mesh UVs follow; same order as the exporter
SHADE=('shade_rg','shade_b')            # extra UV sets that carry the web car's vertex colours
GLASS_BELOW=.9

kit_axes=lambda v:np.stack((-v[...,2],-v[...,0],v[...,1]),-1)
unreal=lambda p:[round(-p[2]*100,3),round(p[0]*100,3),round(p[1]*100,3)]

class Export:
    """The web GLB as numpy arrays and plain dictionaries."""
    def __init__(self,key):
        self.key=key;self.folder=kit.ROOT/f'GeneratedInput/cars/{key}';self.art=self.folder/'web_art';self.art.mkdir(parents=True,exist_ok=True)
        self.d,self.b=read_glb(self.folder/'web.glb');self.info=self.d['extras'];self.web=[json.loads(m['extras']['web']) for m in self.d['materials']];self.pixels={}
    def array(self,index):
        a=self.d['accessors'][index];v=self.d['bufferViews'][a['bufferView']];width={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
        return np.frombuffer(self.b,np.uint32 if a['componentType']==5125 else np.float32,a['count']*width,v['byteOffset']).reshape(-1,width)
    def picture(self,index):
        file=self.art/f'web_{index}.png'
        if index not in self.pixels:
            v=self.d['bufferViews'][self.d['images'][index]['bufferView']];data=bytes(self.b[v['byteOffset']:v['byteOffset']+v['byteLength']])
            if not file.is_file() or file.read_bytes()!=data:file.write_bytes(data)
            image=bpy.data.images.load(str(file));w,h=image.size;p=np.empty(w*h*4,np.float32);image.pixels.foreach_get(p);self.pixels[index]=p.reshape(h,w,4);bpy.data.images.remove(image)
        return file,self.pixels[index]
    def save(self,name,rgb):
        h,w=rgb.shape[:2];image=bpy.data.images.new(name,w,h,alpha=False);image.colorspace_settings.name='Non-Color';image.pixels.foreach_set(np.concatenate((rgb,np.ones((h,w,1))),-1).astype(np.float32).ravel())
        file=self.art/f'{name}.png';image.filepath_raw=str(file);image.file_format='PNG';image.save();bpy.data.images.remove(image);return file

def lead(web):return next((web['maps'][r] for r in LEADS if r in web['maps']),FLAT)
def tile(web,role):
    """Scale and offset from the mesh UVs, which follow the lead picture, to the UVs of another picture."""
    a,b=lead(web),web['maps'][role];s=[b['scale'][i]/a['scale'][i] for i in(0,1)];return [round(v,5) for v in(*s,*[b['offset'][i]-a['offset'][i]*s[i] for i in(0,1)])]

def resized(p,shape):
    """Nearest pixels, to pack two pictures of different size into one."""
    if p.shape[:2]==shape:return p
    return p[np.arange(shape[0])*p.shape[0]//shape[0]][:,np.arange(shape[1])*p.shape[1]//shape[1]]
def relief(height,strength):
    """Normal map from a bump picture. strength: metres of relief times texels per metre."""
    dx=(np.roll(height,-1,1)-np.roll(height,1,1))*.5*strength;dy=(np.roll(height,-1,0)-np.roll(height,1,0))*.5*strength
    n=np.stack((-dx,-dy,np.ones_like(dx)),-1);return n/np.linalg.norm(n,axis=-1,keepdims=True)*.5+.5

def look(e,index,tag,density):
    """Name, finish and values of one Unreal material, from the web material alone."""
    w=e.web[index];name=e.d['materials'][index]['name'];maps,tiles={},{};has=w['maps'].get
    s=dict(finish='surface',color=w['color'],rough=min(1,w['rough']),metal=min(1,w['metal']),coat=w['coat'],coat_rough=w['coatRough'],emissive=[round(v*min(1,4/max(4,*w['emissive'])),6) for v in w['emissive']],opacity=w['opacity'],two_sided=w['doubleSided'],shade=w['vertexColors'],spec=round(.5*min(1,max(.3,w['env']/.5)),3))
    def use(role,source,file):maps[role]=file;t=tile(w,source);t!=[1,1,0,0] and tiles.update({role:t})
    alpha=None
    if has('map'):file,p=e.picture(has('map')['image']);use('base','map',file);alpha=p[...,3]
    if has('emissiveMap'):use('glow','emissiveMap',e.picture(has('emissiveMap')['image'])[0])
    if has('normalMap'):use('normal','normalMap',e.picture(has('normalMap')['image'])[0]);s['normal_scale']=w['normalScale']
    elif has('bumpMap') and w['bumpScale']:
        p=e.picture(has('bumpMap')['image'])[1];strength=w['bumpScale']*density*p.shape[1]*abs(tile(w,'bumpMap')[0]);use('normal','bumpMap',e.save(f'{name}_relief',relief(p[...,0],strength)))
    if has('roughnessMap') or has('metalnessMap'):
        r=e.picture(has('roughnessMap')['image'])[1][...,1] if has('roughnessMap') else np.ones((4,4));m=e.picture(has('metalnessMap')['image'])[1][...,2] if has('metalnessMap') else np.ones((4,4))
        shape=max(r.shape,m.shape);r,m=resized(r,shape),resized(m,shape);use('mask','roughnessMap' if has('roughnessMap') else 'metalnessMap',e.save(f'{name}_mask',np.stack((np.ones(shape),np.clip(r*w['rough'],0,1),np.clip(m*w['metal'],0,1)),-1)))
    if w['type']=='MeshBasicMaterial':                                      # lit by itself: the colour is the light
        s.update(emissive=w['color'],color=[0,0,0],spec=.25)
        if 'base' in maps:maps['glow']=maps['base'];tiles.update({'glow':tiles['base']} if 'base' in tiles else {})
    s['maps']=maps;s['tile']=tiles
    if w['alphaTest']:s['cutout']=w['alphaTest']
    elif w['transparent'] and alpha is not None and alpha.min()<.98:
        edge=np.mean((alpha>.1)&(alpha<.9));s.update({'blend':True} if edge>.12*np.mean(alpha>.1) else {'cutout':.5})
    elif w['transparent'] and w['opacity']<GLASS_BELOW and ('base' in maps or w['rough']>.5):s['blend']=True  # a printed or frosted cover
    elif w['transmission'] or w['transparent'] and w['opacity']<GLASS_BELOW:s.update(finish='glass',color=[v*(1-s['metal']) for v in s['color']],opacity=w['opacity'] if w['transparent'] else round(1-.9*w['transmission'],3))
    if tag=='mirror':s.update(finish='chrome',color=[.8,.8,.8],maps={},tile={});name='mirror_'+name
    if tag in('brake','head'):
        top=max(w['emissive']) or 1;s.update(finish='lamp',glow=1.2 if tag=='brake' else 20,color=[v/top for v in w['emissive']] if any(w['emissive']) else w['color'],maps={'base':maps['glow']} if 'glow' in maps else {},tile={});name=f'{tag}_{name}'
    return name+('_out' if tag=='out' else ''),s

def material(e,index,tag,density,looks,made):
    """The Blender material of a web material. Equal web materials share one."""
    w=e.web[index];same=json.dumps({k:v for k,v in w.items() if k!='shader'},sort_keys=True)+tag;own=e.d['materials'][index]['name']
    key=own+tag if own in looks else same
    if key in made:return made[key]
    name,s=look(e,index,tag,density);change=dict(looks.get(own,{}))
    if change.pop('skip',False):made[key]=None;return None
    maps={k:v for k,v in {**s.pop('maps'),**change.pop('maps',{})}.items() if v}
    if ('rough' in change or 'metal' in change) and 'mask' not in looks[own].get('maps',{}):maps.pop('mask',None)
    s={**s,**change};s={k:v for k,v in s.items() if v is not None and v is not False and v!={}}
    finish,color,rough,metal=(s.pop(k) for k in('finish','color','rough','metal'));made[key]=kit.material(name[:60],finish,color,rough,metal,s.pop('glow',0.),s.pop('opacity',1.),maps,**s);return made[key]

def density(e,part):
    """UV units per metre of one mesh, for bump maps."""
    p=e.array(part['attributes']['POSITION']);t=e.array(part['attributes']['TEXCOORD_0']);i=e.array(part['indices']).reshape(-1,3);cross=lambda a,b:a[:,0]*b[:,1]-a[:,1]*b[:,0]
    size=np.linalg.norm(np.cross(p[i[:,1]]-p[i[:,0]],p[i[:,2]]-p[i[:,0]]),axis=1).sum();return math.sqrt(np.abs(cross(t[i[:,1]]-t[i[:,0]],t[i[:,2]]-t[i[:,0]])).sum()/max(size,1e-9))

def mesh_object(e,node,part,surface,turn,shaded,at,corners=None,normals=None):
    """One web mesh with its own normals, in kit axes. turn: extra rotation around the pivot."""
    a=part['attributes'];p,n=(e.array(a[k]) for k in('POSITION','NORMAL'));i=e.array(part['indices']).reshape(-1,3).astype(np.int32)
    if normals:n=np.asarray(normals(e,p+np.array(at),n.copy())).reshape(p.shape)
    p,n=kit_axes(p),kit_axes(n)
    if turn is not None:r=np.array(turn);p,n=p@r.T,n@r.T
    if surface.name.startswith('mirror_') and n[:,0].mean()>.5:i,n=i[:,::-1],-n     # glass that faces forward, away from the driver
    i=i[(i[:,0]!=i[:,1])&(i[:,1]!=i[:,2])&(i[:,0]!=i[:,2])];mesh=bpy.data.meshes.new(node['name']);mesh.vertices.add(len(p));mesh.vertices.foreach_set('co',p.astype(np.float32).ravel());mesh.loops.add(i.size);mesh.loops.foreach_set('vertex_index',i.ravel());mesh.polygons.add(len(i));mesh.polygons.foreach_set('loop_start',np.arange(0,i.size,3,dtype=np.int32));mesh.polygons.foreach_set('use_smooth',np.ones(len(i),bool));mesh.update(calc_edges=True)
    flat=i.ravel();t=e.array(a['TEXCOORD_0'])[flat];c=e.array(a['COLOR_0'])[flat] if 'COLOR_0' in a else np.ones((len(flat),3),np.float32)
    if corners:t,c=corners(e.array(a['POSITION'])[flat]+np.array(at),t.copy(),c.copy())
    for name,uv in [('UVMap',(t[:,0],1-t[:,1])),*([(SHADE[0],(c[:,0],1-c[:,1])),(SHADE[1],(c[:,2],np.zeros(len(flat))))] if shaded else [])]:mesh.uv_layers.new(name=name).data.foreach_set('uv',np.stack(uv,-1).astype(np.float32).ravel())
    mesh.normals_split_custom_set_from_vertices(n.tolist());mesh.materials.append(surface);o=bpy.data.objects.new(node['name'],mesh);bpy.context.scene.collection.objects.link(o);return o

def top(name,at=(0,0,0),lean=0.,layers=1):
    if name in bpy.data.objects:return bpy.data.objects[name]
    o=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(o);o.matrix_world=Matrix.Translation(at)@Matrix.Rotation(lean,4,'Y');o['uv_layers']=layers;bpy.context.view_layer.update();return o

def dial(name,p,layers):
    """Needle root: its -X is the axis that turns clockwise for the driver."""
    clockwise=-Vector(kit_axes(np.array(p['axis'],float)));face=bpy.data.objects.new(name+'_dial',None);face.matrix_world=Matrix.Translation(kit_axes(np.array(p['at'])))@(-clockwise if clockwise.x>0 else clockwise).to_track_quat('-X','Z').to_matrix().to_4x4()
    bpy.context.scene.collection.objects.link(face);bpy.context.view_layer.update();limit=250 if p['shows']=='speed' else 9000;turned=kit.needle_root(p['shows'],face,math.degrees(p['angle'])*limit/p['reading']*(1 if clockwise.x<0 else -1),limit);turned['uv_layers']=layers;return turned

def build(key):
    e=Export(key);custom=importlib.import_module('web_'+key) if (Path(__file__).parent/f'web_{key}.py').is_file() else None;looks=dict(getattr(custom,'LOOKS',{}));corners=getattr(custom,'CORNERS',{});normals=getattr(custom,'NORMALS',{});made={};pivots=e.info['pivots'];steering=pivots['steering']
    axis=Vector(kit_axes(np.array(steering['axis'])));lean=math.asin((axis if axis.x<0 else -axis).z);shaded=bool(corners) or any(w['vertexColors'] for w in e.web);layers=3 if shaded else 1
    for name in corners:looks[name]={'shade':True,**looks.get(name,{})}     # also keeps the material apart from equal ones
    unknown=set(looks)-{m['name'] for m in e.d['materials']}
    if unknown:raise ValueError(f'web_{key}.py names unknown materials: {sorted(unknown)}')
    unknown=set(normals)-{n['name'] for n in e.d['nodes'] if 'mesh' in n}
    if unknown:raise ValueError(f'web_{key}.py names unknown parts: {sorted(unknown)}')
    body=top('Body',layers=layers);cockpit=top('Cockpit',layers=layers);wheel=top('SteeringWheel',kit_axes(np.array(steering['at'])),lean,layers)
    for group in(e.d['nodes'][i] for i in e.d['scenes'][0]['nodes']):
        name=group['name'];at=Vector(kit_axes(np.array(group['translation'])))
        for node in(e.d['nodes'][i] for i in group['children']):
            part=e.d['meshes'][node['mesh']]['primitives'][0];index=part['material'];x=node['extras'];w=e.web[index]
            if w['transparent'] and w['opacity']<.01:continue
            scale=density(e,part) if 'bumpMap' in w['maps'] and 'normalMap' not in w['maps'] else 1.;front=at.x+float(kit_axes(e.array(part['attributes']['POSITION'])).mean(0)[0])>1
            tag='mirror' if x['mirror'] else 'brake' if x['brake'] else 'head' if front and max(w['emissive'])>=1.5 and name=='body' else ''
            homes=[]                                                        # (part, material tag): the cabin is seen through the windows too
            if name.startswith('wheel_'):homes=[(top('Wheel'+name[-2:],at,layers=layers),tag)]
            elif name=='steering':homes=[(wheel,tag)]*(x['seen']!='outside')+[(body,'out')]*(x['seen']!='cockpit')
            elif name.startswith('needle'):homes=[(bpy.data.objects.get('Needle'+{'speed':'Speed','rpm':'Rpm'}[pivots[name]['shows']]) or dial(name,pivots[name],layers),tag)]
            elif x['seen']=='outside':homes=[(body,tag or 'out')]
            elif x['seen']=='both':homes=[(body,tag)]
            elif name=='arms' and not x['mirror']:homes=[(wheel,tag)]
            else:homes=[(cockpit,tag)]
            turn=Matrix.Rotation(pivots[name]['lean'],3,'X') if name in pivots and pivots[name].get('lean') else None
            for home,kind in homes:
                surface=material(e,index,kind,scale,looks,made)
                if surface is None:continue
                if turn is not None:home['lean']=round(-math.degrees(pivots[name]['lean']),3)
                o=mesh_object(e,node,part,surface,turn,shaded,group['translation'],corners.get(e.d['materials'][index]['name']),normals.get(node['name']));o.matrix_world=Matrix.Translation(at);bpy.context.view_layer.update();o.parent=home;o.matrix_parent_inverse=home.matrix_world.inverted()
    if not cockpit.children:bpy.data.objects.remove(cockpit)
    if hasattr(custom,'ADD'):custom.ADD({n:bpy.data.objects[n] for n in kit.PARTS if n in bpy.data.objects});bpy.context.view_layer.update()
    return e,rig(e,lean,[m.name for m in made.values() if m and m.name.endswith('_out')],getattr(custom,'RIG',{}))

def rig(e,lean,hidden,custom):
    """Eye, view, steering and live numbers from the web car's own values, in Unreal centimetres."""
    i=e.info;s=i['pivots']['steering'];tilt=math.degrees(lean);numbers=[]
    for r in i['readouts']:
        n=Vector(kit_axes(np.array(r['normal'])));at=Vector(kit_axes(np.array(r['at'])))+n*.0008;pitch=math.degrees(math.asin(n.z));yaw=math.degrees(math.atan2(n.y,-n.x))
        if r['on_wheel']:at=Matrix.Rotation(lean,3,'Y').transposed()@(at-Vector(kit_axes(np.array(s['at']))));pitch-=tilt
        numbers.append({'shows':r['shows'],'at':[round(at.x*100,3),round(-at.y*100,3),round(at.z*100,3)],'pitch':round(pitch,2),'yaw':round(yaw,2),'size':round(r['size']*100*1.1,3),'on_wheel':r['on_wheel']})
    points=np.array([o.matrix_world@Vector(c) for o in bpy.data.objects if o.type=='MESH' for c in o.bound_box])
    return {'eye':unreal(i['eye']),'eye_pitch':round(math.degrees(i['pitch']),2),'eye_fov':round(math.degrees(2*math.atan(math.tan(math.radians(i['fov'])/2)*16/9)),1),
        'steering_wheel_ratio':round(s['ratio']*RATIO.get(e.key,WHEEL_LOCK),3),'steering_wheel_tilt':round(-tilt,2),'readouts':numbers,'hidden_in_cockpit':sorted(set(hidden)),'size':[round(float(v),1) for v in np.ptp(points,axis=0)*100],**custom}

def listing(e):
    for m,w in zip(e.d['materials'],e.web):print(m['name'],w['type'],'color',[round(v,3) for v in w['color']],'rough',round(w['rough'],2),'metal',round(w['metal'],2),'coat',round(w['coat'],2),'emissive',[round(v,2) for v in w['emissive']],'opacity',round(w['opacity'],2),{k:f"web_{t['image']}.png" for k,t in w['maps'].items()},'(has its own web shader)' if 'shader' in w else '')

if __name__=='__main__':
    key,*want=sys.argv[sys.argv.index('--')+1:];kit.reset()
    if 'list' in want:listing(Export(key))
    else:
        e,values=build(key)
        if 'preview' in want:
            x,y,z=e.info['eye'];eye=(-z,-x,y);aim=(eye[0]+1,eye[1],eye[2]+math.tan(e.info['pitch']))
            for o in list(bpy.data.objects['Body'].children):o.hide_render='inside' in want and any(m.name.endswith('_out') for m in o.data.materials)
            kit.preview(e.folder/'preview',() if 'inside' in want else ('front','rear','side'),(1200,675),32,[('inside',eye,aim,36/(2*math.tan(math.radians(values['eye_fov'])/2)))] if 'inside' in want else ())
        else:kit.export(key,values)
