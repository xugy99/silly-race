"""Blender script: rock models for the coast and canyon courses. Tools/blender.sh Tools/rock_kit.py -- cape|mesa [preview folder]

Writes GeneratedInput/tracks/<key>/KitRocks.glb. Models stand on z=0 around their own origin."""
import math,sys,time
from pathlib import Path
import bpy,bmesh
import numpy as np
from mathutils import Matrix,Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
import rock_sculpt as sculpt

ROOT=Path(__file__).resolve().parents[1];CACHE=ROOT/'.cache/polyhaven'

def plain(name):
    m=bpy.data.materials.get(name+'_slot') or bpy.data.materials.new(name+'_slot');m.use_nodes=False;m['slot']=name;return m

def finish(o,name,slot,triangles=None):
    if triangles and len(o.data.polygons)>triangles:
        k=o.modifiers.new('Less','DECIMATE');k.ratio=triangles/len(o.data.polygons);bpy.context.view_layer.objects.active=o;bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.ops.object.modifier_apply(modifier='Less')
    o.data.materials.clear();o.data.materials.append(plain(slot));o.name=name;o.data.name=name;return o

def scan(source,name,triangles=None,cut=None,part=None,ground=True,turn=0.):
    """A scanned model, centred on its own origin. cut=(from x, to x) keeps one slice of a long cliff."""
    before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(CACHE/source/(source+'.gltf')));new=[o for o in bpy.data.objects if o not in before];o=next(o for o in new if o.type=='MESH' and (part is None or part in o.name))
    o.data.transform(o.matrix_world);o.parent=None;o.matrix_world=Matrix.Identity(4)
    for x in new:
        if x is not o:bpy.data.objects.remove(x)
    if cut:
        b=bmesh.new();b.from_mesh(o.data)
        for x,keep in ((cut[0],1),(cut[1],-1)):bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=(x,0,0),plane_no=(keep,0,0),clear_inner=True)
        bmesh.ops.delete(b,geom=[v for v in b.verts if not v.link_faces],context='VERTS');b.to_mesh(o.data);b.free()
    p=np.empty(len(o.data.vertices)*3,np.float32);o.data.vertices.foreach_get('co',p);p=p.reshape(-1,3);lo,hi=p.min(0),p.max(0)
    o.data.transform(Matrix.Rotation(turn,4,'Z')@Matrix.Translation((-(lo[0]+hi[0])/2,0. if not ground else -(lo[1]+hi[1])/2,-lo[2])));return finish(o,name,source,triangles)

def mesh(name,slot,data,triangles=None):
    p,q=data;m=bpy.data.meshes.new(name);m.vertices.add(len(p));m.vertices.foreach_set('co',p.astype(np.float32).ravel());m.loops.add(q.size);m.loops.foreach_set('vertex_index',q.astype(np.int32).ravel());m.polygons.add(len(q));m.polygons.foreach_set('loop_start',np.arange(0,q.size,4,dtype=np.int32));m.update(calc_edges=True)
    keep_large(m);uv=m.uv_layers.new(name='UVMap');co=np.empty(len(m.vertices)*3,np.float32);m.vertices.foreach_get('co',co);co=co.reshape(-1,3);li=np.empty(len(m.loops),np.int32);m.loops.foreach_get('vertex_index',li);uv.data.foreach_set('uv',(co[li][:,[0,2]]*.1).ravel())
    m.polygons.foreach_set('use_smooth',np.ones(len(m.polygons),bool));o=bpy.data.objects.new(name,m);bpy.context.scene.collection.objects.link(o);return finish(o,name,slot,triangles)

def keep_large(m,least=1500):
    """Drop floating crumbs that the voxel cut left behind."""
    b=bmesh.new();b.from_mesh(m);seen=set();drop=[]
    for v in b.verts:
        if v in seen:continue
        island=[];stack=[v];seen.add(v)
        while stack:
            a=stack.pop();island.append(a)
            for e in a.link_edges:
                w=e.other_vert(a)
                if w not in seen:seen.add(w);stack.append(w)
        if len(island)<least:drop+=island
    bmesh.ops.delete(b,geom=drop,context='VERTS');b.to_mesh(m);b.free()

def stone_wall():
    """4 m of dry-stone wall: a scanned face pushed out by its own height map, on both sides, with cap stones."""
    image=bpy.data.images.load(str(CACHE/'stacked_stone_wall/stacked_stone_wall_disp.png'));w,h=image.size;px=np.empty(w*h*4,np.float32);image.pixels.foreach_get(px);height=px.reshape(h,w,4)[:,:,0]
    length,top,repeat=4.,1.12,2.;nx,nz=330,96;xs=np.linspace(-length/2,length/2,nx);zs=np.linspace(-.35,top,nz);points=[];uvs=[];faces=[]
    for side in (-1,1):
        base=len(points)
        for z in zs:
            for x in xs:
                u,v=(x/repeat+.37*(side>0))%1,((z+.35)/repeat)%1;d=float(height[int(v*(h-1)),int(u*(w-1))])-.5;thick=.30-.075*(z/top)+.10*d;points.append((x,side*thick,z));uvs.append((x/repeat+.37*(side>0),(z+.35)/repeat))
        for j in range(nz-1):
            for i in range(nx-1):k=base+j*nx+i;f=(k,k+1,k+nx+1,k+nx);faces.append(f if side<0 else f[::-1])
    m=bpy.data.meshes.new('StoneWall');m.from_pydata(points,[],faces);uv=m.uv_layers.new(name='UVMap')
    for l in m.loops:uv.data[l.index].uv=uvs[l.vertex_index]
    wall=bpy.data.objects.new('StoneWall',m);bpy.context.scene.collection.objects.link(wall);rng=np.random.default_rng(8);x=-2.;parts=[wall]
    while x<1.9:
        s=rng.uniform(.17,.34);p,q=sculpt.block(int(rng.integers(1,9999)),.3);p=p*np.array([s/.3*.62,.95,.62]);o=mesh('Cap','stacked_stone_wall',(p+np.array([x+s*.5,rng.uniform(-.03,.03),top-.05]),q),1400)
        layer=o.data.uv_layers.active.data
        for l in layer:l.uv=(l.uv[0]*4.3,l.uv[1]*4.3)
        parts.append(o);x+=s*.98
    for o in parts:o.data.materials.clear();o.data.materials.append(plain('stacked_stone_wall'))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=wall;bpy.ops.object.join();return finish(wall,'StoneWall','stacked_stone_wall')

def cape():
    yield scan('coastal_cliff_01','CliffA',240000,(-45,1),ground=False);yield scan('coastal_cliff_01','CliffB',240000,(-1,46),ground=False);yield scan('coastal_cliff_02','CliffC',420000,ground=False)
    yield scan('coastal_cliff_04','CliffD',420000,(-47,-4),ground=False);yield scan('coastal_cliff_04','CliffE',460000,(-6,39),ground=False)
    yield scan('coast_land_rocks_02','ShoreA',260000);yield scan('coast_land_rocks_03','ShoreB',240000);yield scan('coast_rocks_05','ShoreC',160000)
    for n in (2,3,4,5,6):yield scan(f'namaqualand_boulder_0{n}',f'Boulder{n}',45000)
    yield mesh('StackA','SeaStack',sculpt.stack(3,13,31));yield mesh('StackB','SeaStack',sculpt.stack(8,9,19));yield mesh('StackC','SeaStack',sculpt.stack(12,11,24,True));yield mesh('SkerryA','SeaStack',sculpt.stack(21,10,5.,step=.3));yield stone_wall()

def mesa():
    B=sculpt.butte
    yield mesh('ButteA','Sandstone',B(11,40,27,46,27,42));yield mesh('ButteB','Sandstone',B(23,25,22,50,30,44,cell=11.,power=2.6))
    yield mesh('ButteC','Sandstone',B(37,27,20,48,30,42,spires=((41,2,4.2,.86),)));yield mesh('ButteD','Sandstone',B(41,10,8,52,26,36,cell=8.,spires=((-19,3,4.5,.9),(17,-3,3.6,.72),(29,1,2.8,.5)),caves=2))
    yield mesh('ButteE','Sandstone',B(57,62,24,38,22,34,cell=15.,power=4.));yield mesh('ButteF','Sandstone',B(63,18,17,40,30,40,cell=9.,ragged=.35))
    yield mesh('WallA','Sandstone',sculpt.wall(5,62,15,19));yield mesh('WallB','Sandstone',sculpt.wall(9,48,12,13));yield mesh('LedgeA','Sandstone',sculpt.wall(14,34,9,4.8,.15,170));yield mesh('LedgeB','Sandstone',sculpt.wall(19,22,7,3.2,.12,140))
    for k in range(5):yield mesh(f'Block{k}','SandBlock',sculpt.block(70+k,1.),60000)
    for n in (2,3,4,5,6):yield scan(f'namaqualand_boulder_0{n}',f'Boulder{n}',45000)
    yield scan('dead_tree_trunk_02','DeadTrunk',50000)

def preview(o,folder):
    s=bpy.context.scene;box=[o.matrix_world@Vector(c) for c in o.bound_box];lo=Vector(min(p[i] for p in box) for i in range(3));hi=Vector(max(p[i] for p in box) for i in range(3));mid=(lo+hi)/2;r=(hi-lo).length/2
    if not s.camera:
        s.render.engine='CYCLES';s.cycles.samples=20;s.render.resolution_x,s.render.resolution_y=900,560;w=bpy.data.worlds.new('w');s.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.7,1,1);w.node_tree.nodes['Background'].inputs[1].default_value=.5
        sun=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN'));sun.data.energy=4;sun.rotation_euler=(math.radians(58),0,math.radians(40));s.collection.objects.link(sun);cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));s.collection.objects.link(cam);s.camera=cam;cam.data.lens=40;cam.data.clip_end=5000
    for x in bpy.data.objects:
        if x.type=='MESH':x.hide_render=x is not o
    d=Vector((.45,-1,.28)).normalized();s.camera.location=mid+d*r*2.6;s.camera.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler();s.render.filepath=str(folder/f'{o.name}.png');bpy.ops.render.render(write_still=True)

def main():
    a=sys.argv[sys.argv.index('--')+1:];key=a[0];bpy.ops.wm.read_factory_settings(use_empty=True);made=[]
    for o in {'cape':cape,'mesa':mesa}[key]():made.append(o);print('ROCK',o.name,len(o.data.polygons),[round(v,1) for v in o.dimensions],f'{time.process_time():.0f} s',flush=True)
    if len(a)>1:
        folder=Path(a[1]);folder.mkdir(parents=True,exist_ok=True)
        for o in made:preview(o,folder)
    for m in list(bpy.data.materials):
        if 'slot' not in m:bpy.data.materials.remove(m)
    for m in bpy.data.materials:m.name=m['slot']
    out=ROOT/f'GeneratedInput/tracks/{key}';out.mkdir(parents=True,exist_ok=True);bpy.ops.object.select_all(action='DESELECT')
    for o in made:o.hide_render=False;o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/'KitRocks.glb'),export_format='GLB',use_selection=True,export_yup=True,export_apply=False,export_animations=False,export_image_format='NONE',export_tangents=False)
    print('KIT',(out/'KitRocks.glb').stat().st_size>>20,'MiB')
main()
