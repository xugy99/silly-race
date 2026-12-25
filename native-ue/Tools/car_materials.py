"""Clear-coated paint and carbon, satin metals and real rubber for the imported McLaren, using its own artwork."""
from shader_graph import E,ML,Graph,required,texture
import unreal as ue

CAR='/Game/Generated/Car'
PAINTED=('main_body','front_wing','front_wing_c','rear_wing','mirror','halo','front_wheel_windlet','cam_tbone_misc','front_wheel_cover','rear_wheel_cover','drs_puller')
METAL=('wheel_rim','wheel_nut','wheel_screw','wheel_screw.001','exthaust')
TIRES=('front_tire','rear_tire')

def source_maps(name):
    """Textures bound to the originally imported glTF material instance."""
    registry=ue.AssetRegistryHelpers.get_asset_registry();safe=name.replace('.','_')
    found=[a for a in registry.get_assets_by_path(CAR,recursive=True) if str(a.asset_name) in (name,safe) and str(a.asset_class_path.asset_name)=='MaterialInstanceConstant']
    if len(found)!=1:raise RuntimeError(f'Expected one imported car material {name}, found {len(found)}')
    instance=found[0].get_asset();maps={}
    for parameter in ML.get_texture_parameter_names(instance):
        key=str(parameter).lower().replace('_','').replace(' ','');value=ML.get_material_instance_texture_parameter_value(instance,parameter)
        for role,words in (('base',('basecolor','diffuse')),('orm',('metallicroughness','roughness')),('normal',('normal',))):
            if role not in maps and value and any(w in key for w in words) and 'coat' not in key:maps[role]=value
    if set(maps)!={'base','orm','normal'}:raise RuntimeError(f'{name}: incomplete source maps {list(maps)}')
    return maps

def kind(asset,fallback):
    """Sampler type must match how Interchange compressed the texture."""
    compression=asset.get_editor_property('compression_settings')
    if compression==ue.TextureCompressionSettings.TC_NORMALMAP:return 'normal'
    if asset.get_editor_property('srgb'):return 'color'
    return 'mask' if compression==ue.TextureCompressionSettings.TC_MASKS else fallback

def maps(g,name):
    m=source_maps(name);return (g.sample(m['base'],g.uv(0),kind(m['base'],'linear')),'RGB'),(g.sample(m['orm'],g.uv(0),kind(m['orm'],'linear')),'RGB'),(g.sample(m['normal'],g.uv(0),'normal'),'RGB')

def bodywork(name):
    g=Graph('M_Car_'+name,'CLEAR_COAT');base,orm,normal=maps(g,name)
    # The artwork is flat colour: saturated or bright texels are paint, the rest is exposed carbon.
    paint=g.custom(1,'float hi=max(C.r,max(C.g,C.b));return smoothstep(.035,.12,hi);',C=base)
    local=g.node('LocalPosition')
    weave=g.custom(1,'''float3 p=P/.16;float3 n=abs(N);float2 q=n.z>max(n.x,n.y)?p.xy:(n.y>n.x?p.xz:p.yz);
float2 f=frac(q*.25)*4;float twill=step(1.999,fmod(floor(f.x)+floor(f.y),4.));float fade=saturate(1-D/260.);return lerp(.5,twill,fade);''',P=local,N=g.node('VertexNormalWS'),D=g.node('PixelDepth'))
    color=g.custom(3,'float3 carbon=lerp(.012,.021,W)*float3(1.,1.02,1.06);float3 k=C;float orange=saturate((k.r-k.b)*2.)*step(k.b,k.g)*step(k.g,k.r);k=lerp(k,k*float3(1.04,.86,.55),orange);return lerp(carbon,k*.92,T);',C=base,T=paint,W=weave)
    g.out(base=color,metal=0.,spec=.5,normal=normal,rough=g.custom(1,'return lerp(lerp(.38,.52,W),.33,T);',W=weave,T=paint),coat=g.custom(1,'return lerp(.75,1.,T);',T=paint),coat_rough=g.custom(1,'return lerp(.13,.045,T);',T=paint))
    return g.done()

def metal(name):
    g=Graph('M_Car_'+name.replace('.','_'));base,orm,normal=maps(g,name)
    g.out(base=g.custom(3,'return max(C,.055)*1.6;',C=base),metal=.9,rough=g.custom(1,'return clamp(R.g,.24,.55);',R=orm),normal=normal);return g.done()

def tire(name):
    g=Graph('M_Car_'+name);base,orm,normal=maps(g,name)
    # Lettering stays saturated; rubber keeps a warm, slightly scuffed charcoal tone.
    c=g.custom(3,'float mark=smoothstep(.05,.18,max(C.r,max(C.g,C.b)));float3 rubber=float3(.030,.029,.028)*lerp(.75,1.5,saturate(R.g*1.15-.15));return lerp(rubber,C*.85,mark);',C=base,R=orm)
    g.out(base=c,metal=0.,spec=.34,rough=g.custom(1,'return clamp(R.g*.45+.46,.62,.94);',R=orm),normal=g.custom(3,'return normalize(float3(N.xy*.32,N.z));',N=normal));return g.done()

def satin(name):
    g=Graph('M_Car_'+name,'CLEAR_COAT');base,orm,normal=maps(g,name);g.out(base=g.custom(3,'return max(C,.014);',C=base),metal=0.,rough=.42,spec=.5,normal=normal,coat=.55,coat_rough=.16);return g.done()

def apply(car):
    surfaces={**{n:bodywork(n) for n in PAINTED},**{n:metal(n) for n in METAL},**{n:tire(n) for n in TIRES},'suspensions':satin('suspensions')}
    # Unreal replaces dots in imported slot names.
    surfaces={k.replace('.','_'):v for k,v in surfaces.items()};applied=set()
    for mesh in car.values():
        for i,slot in enumerate(mesh.get_editor_property('static_materials')):
            name=str(slot.get_editor_property('material_slot_name')).replace('.','_')
            if name in surfaces:mesh.set_material(i,surfaces[name]);applied.add(name)
        if not E.save_asset(mesh.get_path_name(),only_if_is_dirty=False):raise RuntimeError('Could not save '+mesh.get_name())
    if set(surfaces)-applied:raise RuntimeError(f'Car slots not found: {sorted(set(surfaces)-applied)}')
    ue.log('OCTANE_CAR_MATERIALS_OK')

if __name__=='__main__':apply({n:required(f'{CAR}/{n}') for n in ('McLarenBody','WheelFL','WheelFR','WheelRL','WheelRR')})
