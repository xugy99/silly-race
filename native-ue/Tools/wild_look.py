"""Unreal materials and light shared by the gravel and snow stages."""
from pathlib import Path
from lighting_native import configure,ensure
from scene_materials import _model,_pbr,painted,scanned,spectators
from shader_graph import Graph,import_textures,texture
import scene_materials,unreal as ue

ROOT=Path(__file__).resolve().parents[1];SCANS=ROOT/'.cache/polyhaven'
def _tree(scan,short):
    out={}
    for part,tag in (('_twig','Twig'),('_bark','Bark'),('_trunk_a','Trunk')):out|=_model(scan,part,short+tag,'1k')
    return out
PLANTS={**_tree('fir_tree_01','Fir'),**_tree('pine_tree_01','Pine'),**_model('nettle_plant','','Nettle','1k'),**_model('shrub_01','','ShrubA','1k'),**_model('shrub_04','','ShrubB','1k'),**_model('celandine_01','','Celandine','1k'),
    **{f'{n}_A':(f'{s}/textures/{s}_alpha.png','mask',False) for n,s in (('Nettle','nettle_plant'),('ShrubA','shrub_01'),('ShrubB','shrub_04'),('Celandine','celandine_01'))}}
WOOD={**_model('tree_stump_01','','StumpA','2k'),**_model('tree_stump_02','','StumpB','2k'),**_model('dead_tree_trunk','','DeadA','2k'),**_model('dead_tree_trunk_02','','DeadB','2k'),**_model('dry_branches_medium_01','','Sticks','1k'),**_model('boulder_01','','Boulder','2k'),**_pbr('pine_bark','PineBark')}
GROUND={**_pbr('gravel_floor_02','Grit'),**_pbr('rocky_trail','Trail'),**_pbr('rocky_trail_02','Packed'),**_pbr('forest_leaves_02','Moss'),**_pbr('forest_ground_04','Earth')}

def load(key,*groups):
    scene_materials.load_textures()
    for group in groups:import_textures(SCANS,group)
    import_textures(ROOT/f'GeneratedInput/tracks/{key}',{f'Signs_{key}':('Signs.png','color',False)})

# ---------------------------------------------------------------- ground
def gravel_ground(name,half,road,floor,verge,bank,wet=1.,carpet=None,far_wood=(.020,.030,.013),wood=260.,meadow=0.):
    """Road, verge, bank and floor in one material, so edges can wander. Masks: UV1 height and distance; UV2 offset from the driven line and damp.
    road, floor, verge, bank: linear colour grades. carpet: optional (colour, amount) of fallen petals. wood: metres from the road where the hills turn into forest. meadow: 0 leaf litter, 1 green grass."""
    g=Graph(name);noise=texture('SurfaceNoise');f3=lambda v:f'float3{tuple(v)}'
    petals=f'''float fall=smoothstep(.30,.80,N1.r*.5+N2.g*.5)*{carpet[1]};float fleck=(step(1.-fall*.62,P1.g*.6+P1.b*.4)*saturate(1-far*.6)+fall*.40*far)*smoothstep(24.,9.,d+(N2.r-.5)*14.);
col=lerp(col,{f3(carpet[0])}*(.75+.5*P1.r),fleck*lerp(.14,1.,smoothstep({half}-1.6,{half}+.4,d))*(1-pool));rough=lerp(rough,.7,fleck);''' if carpet else ''
    c=g.custom(4,f'''
float d=M.y,h=M.x,o=K.x;float far=saturate((D-1500.)/9000.),dist=saturate(D/60000.);
float edge=smoothstep({half}-.75,{half}+.35,d+(N1.g-.5)*1.5+(N1.r-.5)*.8);
// Driven ground: two polished tracks on the line, loose stone between them and at the sides.
float wander=(N2.r-.5)*.8;float wear=exp(-pow((abs(o-wander*.4)-.80)/.30,2.))+.5*exp(-pow((abs(o+1.5+wander)-.80)/.34,2.))*smoothstep(.4,.7,N2.g);
wear=saturate(wear*(.65+.7*S.b));
float stony=smoothstep(.24,.50,N1.g*.50+S.g*.25+.40*smoothstep({half}-2.8,{half}-.3,d)+.10*exp(-pow((abs(o)-1.75)/.5,2.)));
float3 grit=pow(A,1.35)*float3(.50,.415,.325);float3 loose=lerp(grit,T*lerp(.55,1.35,smoothstep(.10,.42,T.g))*float3(.70,.71,.72),stony)*{f3(road)};
float3 packed=B*{f3(road)}*float3(.72,.98,1.32);packed=lerp(packed,dot(packed,float3(.3,.59,.11)).xxx,.25);
float3 way=lerp(loose*(.80+.40*N1.r),packed*(.46+.22*N1.g),wear*.9);
way*=lerp(1.,.84+.32*N2.r,.9);
// Damp ruts, with standing water in the deepest parts.
float moist=saturate(L.y*1.5+(N2.g-.5)*.5)*{wet};float damp=smoothstep(.30,.75,moist);float pool=smoothstep(.76,.90,moist*.85+(S.b-.5)*.32+(N1.r-.5)*.34)*(1-edge);
way*=lerp(1.,.40,damp);way=lerp(way,float3(.030,.026,.020),pool*.8);
float rough=lerp(lerp(.94,.80,wear),.52,damp);rough=lerp(rough,.035,pool);
// Beside the road: short grass and soil, a cut earth bank, then moss, needles and litter.
C=lerp(C,dot(C,float3(.3,.59,.11))*float3(.66,1.,.26),{meadow}*(.75+.25*N1.b));float turf=smoothstep({half}+.1,{half}+1.1,d+(N1.r-.5)*1.4);
float3 soil=E*{f3(bank)}*(.75+.5*N1.r);
float3 lawn=lerp(soil,C*{f3(verge)}*(.8+.5*N2.r),turf*saturate(.55+N1.g));
float steep=smoothstep(.93,.78,VN.z+(N1.g-.5)*.16)*smoothstep({half}+1.,{half}+2.2,d);
float3 deep=C*{f3(floor)}*(.7+.65*N2.g);deep=lerp(deep,soil*.8,smoothstep(.62,.80,N1.r*.6+N2.r*.4-.10*{meadow})*.8);
float3 land=lerp(lawn,deep,smoothstep({half}+1.8,{half}+4.5,d+(N2.r-.5)*3.));land=lerp(land,soil,steep*.85);
land=lerp(land,{f3(far_wood)}*(.65+.7*N2.g),max(smoothstep({wood}*.55,{wood},d+(N2.g-.5)*90.),smoothstep(.45,.9,saturate(D/90000.)))*.94);
float3 col=lerp(way,land,edge);rough=lerp(rough,.92,edge);{petals}
return float4(col,rough);''',
        A=(g.sample(texture('Grit_C'),g.world('rg',2.1)),'RGB'),T=(g.sample(texture('Trail_C'),g.world('rg',1.7)),'RGB'),B=(g.sample(texture('Packed_C'),g.world('rg',3.3)),'RGB'),C=(g.sample(texture('Moss_C'),g.world('rg',2.9)),'RGB'),E=(g.sample(texture('Earth_C'),g.world('rg',2.2)),'RGB'),
        N1=(g.sample(noise,g.world('rg',5.7),'mask'),'RGBA'),N2=(g.sample(noise,g.world('rg',43.),'mask'),'RGBA'),P1=(g.sample(noise,g.world('rg',.62),'mask'),'RGBA'),S=(g.sample(noise,g.world('rg',2.3),'mask'),'RGBA'),
        M=g.uv(1),K=g.uv(2),L=g.uv(2),VN=g.node('VertexNormalWS'),D=g.node('PixelDepth'))
    n=g.custom(3,f'''float d=M.y;float edge=smoothstep({half}-.75,{half}+.35,d);float k=saturate(1-D/9000.);
float wear=saturate(exp(-pow((abs(K.x)-.80)/.32,2.)));float moist=saturate(K.y*1.5+(N2.g-.5)*.5)*{wet};float pool=smoothstep(.76,.90,moist*.85+(S.b-.5)*.32+(N1.r-.5)*.34)*(1-edge);
float stony=smoothstep(.24,.50,N1.g*.50+S.g*.25+.40*smoothstep({half}-2.8,{half}-.3,d)+.10*exp(-pow((abs(K.x)-1.75)/.5,2.)));float3 n=lerp(lerp(lerp(A,T,stony*.8),B,wear*.8),C,edge);n.xy*=lerp(.95,1.,edge)*k*(1-pool*.97)*(1-.35*smoothstep(.3,.75,moist)*(1-edge));return normalize(n);''',
        A=(g.sample(texture('Grit_N'),g.world('rg',2.1),'normal'),'RGB'),T=(g.sample(texture('Trail_N'),g.world('rg',1.7),'normal'),'RGB'),N1=(g.sample(noise,g.world('rg',5.7),'mask'),'RGBA'),B=(g.sample(texture('Packed_N'),g.world('rg',3.3),'normal'),'RGB'),C=(g.sample(texture('Moss_N'),g.world('rg',2.9),'normal'),'RGB'),N2=(g.sample(noise,g.world('rg',43.),'mask'),'RGBA'),S=(g.sample(noise,g.world('rg',2.3),'mask'),'RGBA'),M=g.uv(1),K=g.uv(2),D=g.node('PixelDepth'))
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),spec=.35,normal=n);return g.done('NANITE')

# ---------------------------------------------------------------- plants
def needles(name,short,tint,glow=.8,snow=False,plain=None):
    """Solid needle geometry. UV1: snow amount and a shade per blade. plain: colour without the scan's texture, which fades to brown far away."""
    g=Graph(name,'TWO_SIDED_FOLIAGE',two_sided=True)
    c=g.custom(3,(f'C=lerp(float3{tuple(plain)},float3(.16,.095,.035),step(.955,frac(W.y*7.7)));' if plain else '')+f'float v=lerp(.72,1.25,frac(R*3.71))*lerp(.75,1.3,W.y);float3 k=C*float3{tuple(tint)}*v*lerp(float3(.90,1.,.98),float3(1.12,1.02,.82),frac(R*7.31)*.8);'+('return lerp(k*.8,float3(.74,.79,.86),W.x*step(W.y,lerp(.38,.92,frac(R*5.17))));' if snow else 'return k;'),C=(g.sample(texture(short+'Twig_C'),g.uv(0)),'RGB'),W=g.uv(1),R=g.node('PerInstanceRandom'))
    g.out(base=c,rough=.62,spec=.3,subsurface=g.custom(3,f'return C*float3(1.1,1.15,.6)*{glow};',C=c));return g.done('NANITE','INSTANCED_STATIC_MESHES')

def bark(name,scan,tint=(1,1,1),repeat=1.,moss=0.,snow=0.):
    g=Graph(name);uv=g.uv(0,repeat,repeat);noise=texture('SurfaceNoise')
    c=g.custom(3,f'float3 k=C*float3{tuple(tint)}*lerp(.75,1.2,R);float up=saturate(VN.z*1.6);k=lerp(k,float3(.075,.10,.022)*(.6+N.g),{moss}*smoothstep(.35,.7,N.r+up*.35));return lerp(k,float3(.74,.79,.87),{snow}*smoothstep(.25,.6,VN.z+(N.g-.5)*.5));',C=(g.sample(texture(scan+'_C'),uv),'RGB'),R=g.node('PerInstanceRandom'),VN=g.node('VertexNormalWS'),N=(g.sample(noise,g.world('rb',1.7),'mask'),'RGBA'))
    g.out(base=c,rough=(g.sample(texture(scan+'_M'),uv,'mask'),'G'),spec=.35,normal=(g.sample(texture(scan+'_N'),uv,'normal'),'RGB'));return g.done('NANITE','INSTANCED_STATIC_MESHES')

def solid(name,code,rough=.85,glow=None,spec=.3,two=False,scale=1.1):
    """Untextured kit surface. HLSL may use W (UV1: free, shade), U (UV0), R (per instance), N (noise) and VN."""
    g=Graph(name,'TWO_SIDED_FOLIAGE' if glow else 'DEFAULT_LIT',two_sided=two or bool(glow));c=g.custom(3,code,W=g.uv(1),U=g.uv(0),R=g.node('PerInstanceRandom'),VN=g.node('VertexNormalWS'),N=(g.sample(texture('SurfaceNoise'),g.world('rb',scale),'mask'),'RGBA'))
    g.out(base=c,rough=rough,spec=spec)
    if glow:g.out(subsurface=g.custom(3,f'return C*float3{tuple(glow)};',C=c))
    return g.done('NANITE','INSTANCED_STATIC_MESHES')

def signs(key):
    g=Graph(f'{key}/M_Signs',two_sided=True);n=(g.sample(texture('SurfaceNoise'),g.world('rb',1.9),'mask'),'RGBA');c=g.custom(3,'float dirt=smoothstep(.45,.9,N.r*.5+N.b*.5)*.45;return lerp(C*.86,float3(.12,.09,.06),dirt);',C=(g.sample(texture(f'Signs_{key}'),g.uv(0)),'RGB'),N=n)
    g.out(base=c,rough=.5,spec=.4);return g.done('NANITE')

def conifer_slots(key,snow=False,shade=1.):
    f=1. if snow else 0.;t=(.70,1.02,.80) if not snow else (.62,.85,.78);m=0. if snow else .35;out={}
    for scan,short in (('fir_tree_01','Fir'),('pine_tree_01','Pine')):
        if snow and short=='Pine':continue
        twig=tuple(v*shade for v in (t if short=='Fir' else (1.15,1.62,1.12)))
        out|={f'{scan}_needles':needles(f'{key}/M_{short}Needles',short,twig,snow=snow,plain=(.048,.057,.036) if short=='Pine' else None),f'{scan}_twig':bark(f'{key}/M_{short}Twig',short+'Twig',(.8,.8,.8),snow=f*.6),f'{scan}_bark':bark(f'{key}/M_{short}Bark',short+'Bark',snow=f*.8),f'{scan}_dead_branches':bark(f'{key}/M_{short}Dead',short+'Bark',(.8,.8,.82),snow=f*.6)}
        out|={f'{scan}_trunk_{k}':bark(f'{key}/M_{short}Trunk',short+'Trunk',moss=m,snow=f*.5) for k in 'abc'}
    return out
def undergrowth_slots(key,tint=(1,1,1)):
    s=lambda *v:tuple(a*b for a,b in zip(v,tint))
    return {'Bracken':solid(f'{key}/M_Bracken',f'float3 k=lerp(float3{s(.050,.105,.018)},float3{s(.135,.185,.035)},W.y);k=lerp(k,float3(.20,.13,.045),step(.86,frac(R*9.7+W.y*.37)));return k*lerp(.7,1.2,U.y);',.6,(1.3,1.35,.55)),
        'nettle_plant':scanned(f'{key}/M_Nettle','Nettle',s(.80,1.05,.75),True,'Nettle_A',1.1),'shrub_01':scanned(f'{key}/M_ShrubA','ShrubA',s(.70,.85,.62),True,'ShrubA_A',1.),'shrub_04':scanned(f'{key}/M_ShrubB','ShrubB',s(.72,.95,.70),True,'ShrubB_A',1.)}
def stone_slots(key,colour=(.23,.20,.17)):
    return {'LooseStone':solid(f'{key}/M_LooseStone',f'float3 k=float3{colour}*lerp(.55,1.55,W.y)*(.7+.6*N.g);return lerp(k,k*float3(1.12,.98,.82),frac(W.y*7.3));',.88,scale=.17),'boulder_01':bark(f'{key}/M_Boulder','Boulder',(.75,.82,.88),moss=.6)}
def timber_slots(key):
    return {'LogBark':bark(f'{key}/M_LogBark','PineBark',(.75,.78,.8),1.),'LogEnd':solid(f'{key}/M_LogEnd','float r=length(U-.5)*2;float ring=.5+.5*sin(r*78+N.r*7);float3 k=lerp(float3(.44,.27,.125),float3(.30,.165,.07),ring*.55);return lerp(k,float3(.10,.07,.045),smoothstep(.90,.97,r))*(.7+.5*N.g);',.8,scale=.4),
        'Straw':solid(f'{key}/M_Straw','float2 q=float2(U.x*9.+U.y*2.,U.y*110.);float stalk=frac(sin(dot(floor(q),float2(12.9,78.2)))*43758.5);float s=N.g*.35+W.y*.25+stalk*.4;float tie=smoothstep(.012,.004,abs(abs(U.x)-.40));return lerp(lerp(float3(.20,.130,.045),float3(.66,.49,.20),s),float3(.05,.04,.03),tie*.6)*lerp(.62,1.12,R)*(.6+.55*N.r);',.85,(.5,.45,.25),scale=.23),
        'tree_stump_01':bark(f'{key}/M_StumpA','StumpA',moss=.5),'tree_stump_02':bark(f'{key}/M_StumpB','StumpB',moss=.5),'dead_tree_trunk':bark(f'{key}/M_DeadA','DeadA',moss=.4),'dead_tree_trunk_02':bark(f'{key}/M_DeadB','DeadB',moss=.4),'dry_branches_medium_01':bark(f'{key}/M_Sticks','Sticks',(.8,.75,.7))}
def furniture_slots(key,arch=(.62,.10,.012)):
    p=lambda n,*a:painted(f'{key}/M_{n}',*a)
    return {'StageSigns':signs(key),'SignBack':p('SignBack',(.05,.05,.05),.6),'StakeWood':p('StakeWood',(.30,.20,.11),.82,0.,.6),'GalvanisedPost':p('Post',(.42,.44,.45),.48,.85,.5),'RoadPaint':p('Paint',(.55,.54,.50),.8,0.,.8),
        'StageTape':solid(f'{key}/M_Tape','return lerp(float3(.62,.03,.02),float3(.74,.74,.71),step(.5,frac(U.x/.5+U.y*.12)));',.4,(.9,.9,.9)),'ArchCloth':solid(f'{key}/M_Arch',f'float seam=smoothstep(.03,.0,abs(frac(U.x*.5)-.5)*2);return float3{arch}*(.8+.25*N.r)*(1-.5*seam);',.42,spec=.4)}

# ---------------------------------------------------------------- light
def daylight(sun,lux,kelvin,sky=1.3,fog=None,clouds=True,bounce=1.1,angle=.55,rayleigh=None):
    """sun: (pitch, yaw) of the light's travel. fog: overrides for the height fog."""
    light=ensure(ue.DirectionalLight,'Octane_Sun');light.set_actor_rotation(ue.Rotator(pitch=sun[0],yaw=sun[1],roll=0),False)
    configure(light.get_component_by_class(ue.DirectionalLightComponent),mobility=ue.ComponentMobility.MOVABLE,intensity=lux,use_temperature=True,temperature=kelvin,atmosphere_sun_light=True,light_source_angle=angle,cast_cloud_shadows=False,contact_shadow_length=.02,volumetric_scattering_intensity=1.)
    air=ensure(ue.SkyAtmosphere,'Octane_Atmosphere')
    if rayleigh:configure(air.get_component_by_class(ue.SkyAtmosphereComponent),mie_scattering_scale=rayleigh)
    configure(ensure(ue.SkyLight,'Octane_Sky').get_component_by_class(ue.SkyLightComponent),mobility=ue.ComponentMobility.MOVABLE,real_time_capture=True,intensity=sky,indirect_lighting_intensity=bounce)
    mist=ensure(ue.ExponentialHeightFog,'Octane_Fog');values=dict(fog_density=.0055,fog_height_falloff=.045,enable_volumetric_fog=True,volumetric_fog_scattering_distribution=.45,volumetric_fog_extinction_scale=.7,volumetric_fog_distance=9000.)|(fog or {});mist.set_actor_location(ue.Vector(0,0,values.pop('level',-200)),False,False)
    configure(mist.get_component_by_class(ue.ExponentialHeightFogComponent),**values)
    if clouds:
        cloud=ensure(ue.VolumetricCloud,'Octane_Clouds').get_component_by_class(ue.VolumetricCloudComponent);material=ue.load_asset('/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst')
        if not material:raise RuntimeError('Missing bundled UE volumetric cloud material')
        configure(cloud,layer_bottom_altitude=2.6,layer_height=3.2,view_sample_count_scale=.6,shadow_view_sample_count_scale=.4);cloud.set_material(material)
