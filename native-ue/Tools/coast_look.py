"""Unreal materials shared by the coast and canyon courses: scanned rock, sculpted rock, leaves and swell."""
from pathlib import Path
from lighting_native import configure,ensure
from shader_graph import Graph,import_textures,texture
import unreal as ue

ROOT=Path(__file__).resolve().parents[1];SCANS=ROOT/'.cache/polyhaven'
vec=lambda v:'float3('+','.join(f'{x:.4f}' for x in v)+')'
rgb=lambda n:(n,'RGB')
def noise(g,metres,axes='rg'):return (g.sample(texture('SurfaceNoise'),g.world(axes,metres),'mask'),'RGBA')
def ground_scan(scan,short):return {f'{short}_C':(f'{scan}/{scan}_diff.jpg','color',False),f'{short}_N':(f'{scan}/{scan}_nor_dx.jpg','normal',False)}
def model_scan(scan,short,res,alpha=False):
    s=f'{scan}/textures/{scan}';out={f'{short}_C':(f'{s}_diff_{res}.jpg','color',False),f'{short}_N':(f'{s}_nor_gl_{res}.jpg','normal',True),f'{short}_M':(f'{s}_arm_{res}.jpg','mask',False)}
    return out|({f'{short}_A':(f'{s}_alpha.png','mask',False)} if alpha else {})

def scan_rock(name,short,mean,colour,code='',detail='Seam',tile=9.,strength=.55,keep=.45,spec=.35,two_sided=False):
    """Scanned stone regraded from its mean to a wanted colour, with finer grain close up. The scan is stretched to cliff size, so grain comes from a second tile.
    code may change col and rough; it sees P (world cm), VN, N (metre noise), W (broad noise), O (occlusion) and R (per instance)."""
    g=Graph(name,two_sided=two_sided);uv=g.uv(0);fine=g.uv(0,tile,tile)
    c=g.custom(4,f'''float near=saturate(1-D/6000.);float3 k=C/{vec(mean)};float lum=dot(k,float3(.3,.59,.11));k=lerp(lum.xxx,k,{keep});
float grain=dot(F,float3(.3,.59,.11))/GM;float3 col={vec(colour)}*k*lerp(1.,grain,.55*near)*(.80+.40*W.r)*lerp(.88,1.12,frac(R*5.7));float rough=lerp(.86,M.g,.4);float O=M.r;
{code}
return float4(col,saturate(rough));'''.replace('GM',{'Seam':'.066','Sand':'.10'}.get(detail,'.12')),C=rgb(g.sample(texture(short+'_C'),uv)),M=rgb(g.sample(texture(short+'_M'),uv,'mask')),F=rgb(g.sample(texture(detail+'_C'),fine)),
        N=noise(g,3.1,'rb'),W=noise(g,47.),R=g.node('PerInstanceRandom'),P=g.node('WorldPosition'),VN=g.node('VertexNormalWS'),D=g.node('PixelDepth'))
    n=g.custom(3,f'float near=saturate(1-D/7000.);return normalize(float3(A.xy+B.xy*{strength}*near,A.z));',A=rgb(g.sample(texture(short+'_N'),uv,'normal')),B=rgb(g.sample(texture(detail+'_N'),fine,'normal')),D=g.node('PixelDepth'))
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),spec=spec,normal=n);return g.done('NANITE','INSTANCED_STATIC_MESHES')

# Triaxial sampling: pick the sharpest-facing plane with a noisy border instead of blending three samples of everything.
TRIAX='float3 w=pow(abs(VN),4.);w/=w.x+w.y+w.z;'
def triaxial(g,name,metres,kind='color'):
    return {axis:rgb(g.sample(texture(name),g.world(axes,metres),kind)) for axis,axes in (('X','gb'),('Y','rb'),('Z','rg'))}
def world_rock(name,short,metres,code,far=None,strength=1.,spec=.3,more=None):
    """Sculpted stone without usable UVs. code gets T (scan colour over its planes), L (broad noise), P, VN, D and sets col and rough.
    more(graph) may return further inputs for it."""
    g=Graph(name);near={f'A{k}':v for k,v in triaxial(g,short+'_C',metres).items()};wide={f'B{k}':v for k,v in triaxial(g,(far or short)+'_C',metres*7.3).items()}
    c=g.custom(4,TRIAX+f'''float3 T=AX*w.x+AY*w.y+AZ*w.z,U=BX*w.x+BY*w.y+BZ*w.z;float3 col=T;float rough=.9;{code} return float4(col,saturate(rough));''',**near,**wide,
        N=noise(g,4.7,'rb'),M=noise(g,5.3,'gb'),L=noise(g,83.),S=noise(g,29.,'rb'),Q=noise(g,31.,'gb'),R=g.node('PerInstanceRandom'),P=g.node('WorldPosition'),VN=g.node('VertexNormalWS'),D=g.node('PixelDepth'),**(more(g) if more else {}))
    # Whiteout blend of world-planar normals, so no tangents are needed.
    n=g.custom(3,TRIAX+f'''float k={strength}*saturate(1.15-D/26000.);float3 a=float3(0,NX.x,NX.y)*w.x+float3(NY.x,0,NY.y)*w.y+float3(NZ.x,NZ.y,0)*w.z;return normalize(VN+a*k);''',
        **{f'N{k}':v for k,v in triaxial(g,short+'_N',metres,'normal').items()},VN=g.node('VertexNormalWS'),D=g.node('PixelDepth'))
    g.mat.set_editor_property('tangent_space_normal',False)
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),spec=spec,normal=n);return g.done('NANITE','INSTANCED_STATIC_MESHES')

def leaf(name,short,mean,colour,dry,alpha=True,glow=.8,rough=.62,keep=.5,share=.35):
    """Leaves and blades: the scan gives shape and shade, colour runs from fresh to dry between plants and across the land."""
    g=Graph(name,'TWO_SIDED_FOLIAGE',masked=alpha,two_sided=True);uv=g.uv(0)
    c=g.custom(3,f'''float3 k=C/{vec(mean)};float lum=dot(k,float3(.3,.59,.11));k=lerp(lum.xxx,k,{keep});float old=smoothstep({1-share}-.25,{1-share}+.25,frac(R*7.31)*.55+W.r*.6);
return min(lerp({vec(colour)},{vec(dry)},old)*clamp(k,.25,2.6)*lerp(.78,1.22,R),.7);''',C=rgb(g.sample(texture(short+'_C'),uv)),R=g.node('PerInstanceRandom'),W=noise(g,61.))
    g.out(base=c,rough=rough,spec=.28,normal=rgb(g.sample(texture(short+'_N'),uv,'normal')),subsurface=g.custom(3,f'return C*{vec((1.05*glow,1.05*glow,.6*glow))};',C=c))
    if alpha:g.out(mask=(g.sample(texture(short+'_A'),uv,'mask'),'R'))
    return g.done('NANITE','INSTANCED_STATIC_MESHES')

def signs(name,image):
    """Printed boards with rain dirt."""
    g=Graph(name,two_sided=True);c=g.custom(3,'float dirt=smoothstep(.45,.9,N.r*.5+N.b*.5)*.35;return lerp(C*.86,float3(.14,.11,.08),dirt);',C=rgb(g.sample(texture(image),g.uv(0))),N=noise(g,1.9,'rb'))
    g.out(base=c,rough=.45,spec=.45);return g.done('NANITE')

def daylight(sun,lux,kelvin,sky,fog,air=None,cloud=None,angle=.55,bounce=1.1):
    """sun: (pitch, yaw) of travel. fog, air, cloud: component values; cloud None means an empty sky."""
    light=ensure(ue.DirectionalLight,'Octane_Sun');light.set_actor_rotation(ue.Rotator(pitch=sun[0],yaw=sun[1],roll=0),False)
    configure(light.get_component_by_class(ue.DirectionalLightComponent),mobility=ue.ComponentMobility.MOVABLE,intensity=lux,use_temperature=True,temperature=kelvin,atmosphere_sun_light=True,light_source_angle=angle,cast_cloud_shadows=False,contact_shadow_length=.02,volumetric_scattering_intensity=1.)
    configure(ensure(ue.SkyAtmosphere,'Octane_Atmosphere').get_component_by_class(ue.SkyAtmosphereComponent),**(air or {}))
    configure(ensure(ue.SkyLight,'Octane_Sky').get_component_by_class(ue.SkyLightComponent),mobility=ue.ComponentMobility.MOVABLE,real_time_capture=True,intensity=sky,indirect_lighting_intensity=bounce)
    mist=ensure(ue.ExponentialHeightFog,'Octane_Fog');values=dict(fog);mist.set_actor_location(ue.Vector(0,0,values.pop('level',-200)),False,False);configure(mist.get_component_by_class(ue.ExponentialHeightFogComponent),**values)
    if cloud:
        part=ensure(ue.VolumetricCloud,'Octane_Clouds').get_component_by_class(ue.VolumetricCloudComponent);material=ue.load_asset('/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst')
        if not material:raise RuntimeError('Missing bundled UE volumetric cloud material')
        configure(part,**cloud);part.set_material(material)
