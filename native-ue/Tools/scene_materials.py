"""Landscape, track, vegetation and structure surfaces built from CC0 scans plus shared masks."""
from pathlib import Path
from shader_graph import Graph,import_textures,texture
import unreal as ue

ROOT=Path(__file__).resolve().parents[1]
def _pbr(scan,short):return {f'{short}_C':(f'{scan}/{scan}_diff.jpg','color',False),f'{short}_N':(f'{scan}/{scan}_nor_dx.jpg','normal',False),f'{short}_M':(f'{scan}/{scan}_arm.jpg','mask',False)}
def _model(scan,part,short,res,rough='arm'):
    stem=f'{scan}/textures/{scan}{part}';return {f'{short}_C':(f'{stem}_diff_{res}.jpg','color',False),f'{short}_N':(f'{stem}_nor_gl_{res}.jpg','normal',True),f'{short}_M':(f'{stem}_{rough}_{res}.jpg','mask',False)}
SCANS={**_pbr('asphalt_track','Asphalt'),**_pbr('leafy_grass','Grass'),**_pbr('forrest_ground_01','Forest'),**_pbr('gravelly_sand','Gravel'),**_pbr('rock_face_03','Cliff'),
    **_model('fir_sapling_medium','_twigs','Twig','1k'),**_model('fir_sapling_medium','_branches','Bark','1k'),**_model('grass_medium_01','','Lawn','1k'),**_model('grass_medium_02','','Blade','1k'),**_model('rock_moss_set_01','','Rock','2k','rough'),
    **{f'{n}_A':(f'{s}/textures/{s}_alpha.png','mask',False) for n,s in (('Twig','fir_sapling_medium'),('Lawn','grass_medium_01'),('Blade','grass_medium_02'))}}

def load_textures():
    import_textures(ROOT/'.cache/polyhaven',SCANS)
    import_textures(ROOT/'GeneratedInput',{'SurfaceNoise':('SurfaceNoise.png','mask',False),'Signage':('signage.png','color',False),'LakeNormals':('LakeNormals.png','normal',False)})

def ground():
    g=Graph('M_Ground');noise=texture('SurfaceNoise')
    near=g.world('rg',37.);far=g.world('rg',310.)
    c=g.custom(4,'''
float h=M.x,d=M.y;float far=saturate(D/45000.);
float broad=N2.r*.62+N1.r*.38;
// Scan luminance drives detail; colour is graded to a temperate alpine meadow.
float3 blades=lerp(A/float3(.316,.235,.099),1.,far*.8);
float3 grass=lerp(float3(.058,.108,.024),float3(.125,.145,.048),smoothstep(.36,.66,broad))*lerp(dot(blades,.3333),blades,.35);
grass=lerp(grass,B*float3(.36,.36,.30),smoothstep(.52,.74,N1.g*.35+N1.r*.65)*lerp(.18,.75,smoothstep(11.,30.,d)));
float side=saturate((abs(VN.x)-abs(VN.y))*2.+.5);
// Metre-scale rock close up, broad strata far away: no visible repeats on the skyline.
float3 massif=lerp(LX,LY,side);float3 cliff=lerp(lerp(RX,RY,side)*lerp(.6,1.5,dot(massif,.333)/.149),massif,smoothstep(9000.,42000.,D));
cliff=lerp(dot(cliff,float3(.3,.59,.11)),cliff,.35)*float3(.92,1.02,1.14)*(.55+.55*N1.r+.35*N2.g);
float steep=smoothstep(.83,.66,VN.z+(N1.g-.5)*.22-smoothstep(380.,620.,h)*.16);
// Closed canopy tone where individual trees are no longer planted.
float wooded=smoothstep(120000.,230000.,D)*smoothstep(520.,380.,h+N2.g*90.);
grass=lerp(grass,float3(.020,.036,.013)*(.7+.6*N1.g),wooded*.85);
float3 col=lerp(grass,cliff,steep*(1-wooded*.6));
float snow=smoothstep(640.,860.,h+(N2.r-.5)*220.+(N1.g-.5)*60.)*smoothstep(.50,.70,VN.z);
col=lerp(col,float3(.74,.78,.84),snow);
float trap=smoothstep(.35,.6,K.x+(N1.g-.5)*.25);
float3 stones=G*float3(.95,1.12,1.45);
col=lerp(col,stones,trap);
float shore=smoothstep(.55,-.35,h+(N1.g-.5)*.9),wet=smoothstep(-.35,-1.0,h);
col=lerp(col,stones*float3(.62,.62,.6)*(1-.55*wet),shore);
float dust=smoothstep(7.7,7.0,d)*(.25+.6*N1.g);
col=lerp(col,G*float3(.55,.6,.68),dust*.7*(1-trap));
return float4(col,lerp(lerp(.93,.80,steep),.42,max(snow*.4,wet*shore)));''',
        A=(g.sample(texture('Grass_C'),g.world('rg',2.7)),'RGB'),B=(g.sample(texture('Forest_C'),g.world('rg',4.3)),'RGB'),G=(g.sample(texture('Gravel_C'),g.world('rg',2.1)),'RGB'),
        RX=(g.sample(texture('Cliff_C'),g.world('rb',11.)),'RGB'),RY=(g.sample(texture('Cliff_C'),g.world('gb',11.)),'RGB'),LX=(g.sample(texture('Cliff_C'),g.world('rb',143.)),'RGB'),LY=(g.sample(texture('Cliff_C'),g.world('gb',143.)),'RGB'),N1=(g.sample(noise,near,'mask'),'RGBA'),N2=(g.sample(noise,far,'mask'),'RGBA'),
        M=g.uv(1),K=g.uv(2),VN=g.node('VertexNormalWS'),D=g.node('PixelDepth'))
    n=g.custom(3,'float k=saturate(1-D/9000.);float trap=smoothstep(.35,.6,K.x);float3 n=lerp(A,G,trap);return normalize(float3(n.xy*k,max(n.z,.2)));',A=(g.sample(texture('Grass_N'),g.world('rg',2.7),'normal'),'RGB'),G=(g.sample(texture('Gravel_N'),g.world('rg',2.1),'normal'),'RGB'),K=g.uv(2),D=g.node('PixelDepth'))
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),spec=.22,normal=n);return g.done('NANITE')

def asphalt():
    g=Graph('M_Track');noise=texture('SurfaceNoise')
    c=g.custom(4,'''
float across=U.x,line_=L.x,brake=saturate(L.y);float far=saturate(D/22000.);
float grain=lerp(dot(A.rgb,.3333)/.0096*.55+dot(B.rgb,.3333)/.0096*.45,1.,far*.85);
float tone=lerp(.052,.080,N2.r)*(.90+.20*N1.r);
// Separate paving lanes, sealed joints and a few repaired panels.
tone*=1.+.07*sign(across)*(N2.g-.35);
float joint=smoothstep(.045,.012,abs(across+.06+(N1.g-.5)*.05))+.7*smoothstep(.03,.01,abs(abs(across)-3.72));
float crack=N1.a*.6*smoothstep(.60,.78,N2.g*.4+N2.r*.6);
float3 col=tone*lerp(1.,grain,.85)*float3(.93,.99,1.08);
// Rubber: a broad polished groove, twin tyre tracks and heavy marks into braking zones.
float groove=exp(-pow(line_/2.1,2.))*(.42+.34*S.b);
float twin=exp(-pow((abs(line_+(N2.g-.5)*.5)-.80)/.24,2.))*(.30+.55*brake)*smoothstep(.22,.72,S.b+.25*brake);
float lock=exp(-pow((abs(line_-.55+(S2.r-.5)*2.4)-.80)/.10,2.))*brake*smoothstep(.52,.68,S2.r);
float rubber=saturate(groove+twin+lock*.8);
col=lerp(col,float3(.019,.019,.020)*lerp(1.,grain,.35),rubber*.80);
col*=1-.55*saturate(joint*.8+crack);
float edge=smoothstep(5.2,7.0,abs(across));
col=lerp(col,float3(.100,.098,.092)*lerp(1.,grain,.4),edge*(.08+.30*N1.g));
return float4(col,saturate(.86-.27*rubber-.10*joint+.05*N1.g));''',
        A=(g.sample(texture('Asphalt_C'),g.world('rg',2.3)),'RGB'),B=(g.sample(texture('Asphalt_C'),g.world('rg',.93)),'RGB'),N1=(g.sample(noise,g.world('rg',7.3),'mask'),'RGBA'),N2=(g.sample(noise,g.world('rg',61.),'mask'),'RGBA'),
        S=(g.sample(noise,g.uv(0,1/9.,1/97.),'mask'),'RGBA'),S2=(g.sample(noise,g.uv(0,1/900.,1/133.),'mask'),'RGBA'),U=g.uv(0),L=g.uv(1),D=g.node('PixelDepth'))
    n=g.custom(3,'float k=.62*saturate(1-D/5500.);return normalize(float3(A.xy*k,A.z));',A=(g.sample(texture('Asphalt_N'),g.world('rg',2.3),'normal'),'RGB'),D=g.node('PixelDepth'))
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),spec=.38,normal=n);return g.done()

def painted_track(name,code):
    """Kerb and line paint share worn edges, rubber smears and asphalt showing through."""
    g=Graph(name);noise=texture('SurfaceNoise')
    c=g.custom(4,code+'''
float worn=smoothstep(.60,.86,N.g*.55+N.b*.45);float smear=smoothstep(.45,.95,S.b)*.5;
col=lerp(col,float3(.06,.058,.055),saturate(worn*.75+smear));
return float4(col*(.84+.22*N.r),lerp(.50,.78,worn));''',U=g.uv(0),N=(g.sample(noise,g.world('rg',2.9),'mask'),'RGBA'),S=(g.sample(noise,g.uv(0,1/3.,1/41.),'mask'),'RGBA'))
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),spec=.45);return g.done()

def painted(name,color,rough,metal=0.,dirt=.35,spec=.5):
    """Painted, metal or concrete structure with grime that settles by world position."""
    g=Graph(name);noise=texture('SurfaceNoise')
    c=g.custom(4,f'float m=N.r*.55+N.g*.45;float run=smoothstep(.45,.9,V.b);float w={dirt}*saturate(m*.8+run*.5);float3 k=float3{tuple(color)};return float4(lerp(k,k*float3(.42,.38,.33)+.008,w),saturate({rough}+w*.30));',N=(g.sample(noise,g.world('rg',3.7),'mask'),'RGBA'),V=(g.sample(noise,g.world('rb',5.3),'mask'),'RGBA'))
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),metal=metal,spec=spec);return g.done('NANITE')

def scanned(name,short,tint=(1,1,1),foliage=False,alpha=None,glow=1.,repeat=1.,rough=None):
    g=Graph(name,'TWO_SIDED_FOLIAGE' if foliage else 'DEFAULT_LIT',masked=alpha is not None,two_sided=foliage);uv=g.uv(0,repeat,repeat)
    c=g.custom(3,f'float v=lerp(.78,1.24,R);float warm=frac(R*7.31);return C*float3{tuple(tint)}*v*lerp(float3(.93,1.,.97),float3(1.08,1.02,.90),warm);',C=(g.sample(texture(short+'_C'),uv),'RGB'),R=g.node('PerInstanceRandom'))
    masks=g.sample(texture(short+'_M'),uv,'mask');g.out(base=c,rough=rough if rough is not None else (masks,'R' if short=='Rock' else 'G'),spec=.28 if foliage else .4,normal=(g.sample(texture(short+'_N'),uv,'normal'),'RGB'))
    if foliage:g.out(subsurface=g.custom(3,f'return C*float3(1.05,1.12,.55)*{glow};',C=c))
    if alpha:g.out(mask=(g.sample(texture(alpha),uv,'mask'),'R'))
    return g.done('NANITE','INSTANCED_STATIC_MESHES')

def spectators():
    """Clothing, denim, skin and hair colours keyed by the UV cell written per figure."""
    g=Graph('M_Spectators');c=g.custom(3,'''
float a=frac(U.x),k=floor(U.y);float3 pal[8]={float3(.62,.17,.02),float3(.60,.19,.03),float3(.55,.55,.53),float3(.03,.035,.05),float3(.05,.10,.26),float3(.35,.03,.035),float3(.16,.18,.19),float3(.42,.36,.24)};
if(k<1)return pal[(int)(a*8)%8]*(.75+.4*frac(U.y));if(k<2)return lerp(float3(.018,.026,.05),float3(.09,.08,.07),a);
if(k<3)return lerp(float3(.50,.29,.19),float3(.12,.06,.035),a*a);return lerp(float3(.02,.014,.01),float3(.24,.15,.07),a*a);''',U=g.uv(0));g.out(base=c,rough=.82,spec=.3);return g.done('NANITE')

def lake():
    g=Graph('M_LakeSurface');normals=texture('LakeNormals');waves={}
    for key,axes,size,speed in (('A','rg',7.3,(.021,.016)),('B','rg',23.7,(-.011,.008)),('C','rg',131.,(.0016,-.0021))):
        pan=g.node('Panner',speed_x=speed[0],speed_y=speed[1]);g.link(g.world(axes,size),pan,'Coordinate');waves[key]=(g.sample(normals,pan,'normal'),'RGB')
    calm=(g.sample(texture('SurfaceNoise'),g.world('rg',420.),'mask'),'R')
    n=g.custom(3,'float k=saturate(1-D/60000.);float gust=lerp(.35,1.,smoothstep(.35,.7,W));return normalize(float3((A.xy*.16*k+B.xy*.13+C.xy*.05)*gust,1.));',**waves,W=calm,D=g.node('PixelDepth'))
    rough=g.custom(1,'return lerp(.045,.16,saturate(D/70000.))+.035*smoothstep(.35,.7,W);',W=calm,D=g.node('PixelDepth'))
    volume=g.node('SingleLayerWaterMaterialOutput')
    for pin,value in (('ScatteringCoefficients',(.00008,.00026,.00028)),('AbsorptionCoefficients',(.0068,.0019,.0016))):g.link(g.node('Constant3Vector',constant=ue.LinearColor(*value,1.)),volume,pin)
    g.link(g.number(.2),volume,'PhaseG');g.out(base=0.,rough=rough,spec=.255,normal=n,opacity=0.);g.mat.set_editor_property('shading_model',ue.MaterialShadingModel.MSM_SINGLE_LAYER_WATER);return g.done()

def signage():
    g=Graph('M_Signage',two_sided=True);g.out(base=(g.sample(texture('Signage'),g.uv(0)),'RGB'),rough=.42,spec=.45);return g.done()

def circuit_surfaces():
    """Road, paint, barriers and buildings shared by the asphalt courses."""
    kerb='float3 col=frac(U.y/3.2)<.5?float3(.46,.018,.014):float3(.70,.69,.66);\n';line='float3 col=float3(.72,.72,.69);\n'
    return {'Asphalt':asphalt(),'Kerb':painted_track('M_Kerb',kerb),'RoadPaint':painted_track('M_RoadPaint',line),'Concrete':painted('M_Concrete',(.36,.35,.33),.78,dirt=.55,spec=.35),'Signage':signage(),'Spectators':spectators(),
        'Galvanised':painted('M_Galvanised',(.56,.58,.60),.36,.92,.45),'GalvanisedPost':painted('M_GalvanisedPost',(.42,.44,.45),.48,.85,.5),'TrussSteel':painted('M_Truss',(.60,.61,.63),.30,.95,.2),'BridgeSteel':painted('M_BridgeSteel',(.55,.53,.49),.46,0.,.45),'StayCable':painted('M_StayCable',(.42,.43,.44),.4,.3,.2),
        'BarrierRed':painted('M_BarrierRed',(.40,.016,.014),.46,0.,.4),'BarrierWhite':painted('M_BarrierWhite',(.62,.62,.60),.46,0.,.4),'SignBack':painted('M_SignBack',(.035,.037,.041),.55),'Seats':painted('M_Seats',(.030,.052,.085),.42,0.,.25),'RoofPanel':painted('M_RoofPanel',(.60,.61,.61),.38,.1,.3),
        'DarkGlass':painted('M_DarkGlass',(.008,.011,.013),.06,0.,.08,.7),'Cladding':painted('M_Cladding',(.55,.56,.55),.42,0.,.3),'StartLamp':painted('M_StartLamp',(.30,.006,.004),.2,0.,.05)}

def plants():
    return {'fir_sapling_medium_twigs':scanned('M_FirTwigs','Twig',(.92,1.22,1.12),True,'Twig_A',.75),'fir_sapling_medium_branches':scanned('M_FirBark','Bark',(1.15,1.05,.95)),'fir_sapling_medium_branches_dead':scanned('M_FirDead','Bark',(1.2,1.1,1.)),
        'grass_medium_01':scanned('M_Lawn','Lawn',(.98,1.34,.80),True,'Lawn_A',1.1),'grass_medium_02':scanned('M_Meadow','Blade',(.74,.82,.60),True,'Blade_A',.9),'rock_moss_set_01':scanned('M_Rock','Rock',(1.05,1.08,1.1))}

def _people(name,code,rough=.85):
    """Clothing, skin and hair change from person to person."""
    g=Graph(name);noise=texture('SurfaceNoise');c=g.custom(3,'float a=frac(R*7.13),b=frac(R*23.7),d=frac(R*61.3);float3 col;'+code+'return col*lerp(.86,1.12,N.r);',R=g.node('PerInstanceRandom'),N=(g.sample(noise,g.world('rb',.31),'mask'),'RGBA'))
    g.out(base=c,rough=rough,spec=.3);return g.done('NANITE','INSTANCED_STATIC_MESHES')

def _prop(name,color,rough,metal=0.,dirt=.25,glow=0.):
    g=Graph(name);noise=texture('SurfaceNoise');c=g.custom(4,f'float3 k=float3{tuple(color)};float w={dirt}*saturate(N.r*.7+smoothstep(.5,.9,V.b)*.5);return float4(lerp(k,k*float3(.42,.38,.33)+.008,w),saturate({rough}+w*.3));',N=(g.sample(noise,g.world('rg',3.1),'mask'),'RGBA'),V=(g.sample(noise,g.world('rb',2.3),'mask'),'RGBA'))
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),metal=metal,spec=.45)
    if glow:g.out(emissive=g.custom(3,f'return C*{glow};',C=g.channels(c,'rgb')))
    return g.done('NANITE','INSTANCED_STATIC_MESHES')

def _flag():
    """Team flag: one of four colours per flag, with a pale band."""
    g=Graph('props/M_Flag','TWO_SIDED_FOLIAGE',two_sided=True)
    c=g.custom(3,'float a=frac(R*7.13);float3 k=a<.4?float3(.56,.13,.012):a<.6?float3(.02,.05,.16):a<.8?float3(.55,.55,.53):float3(.30,.012,.014);float3 band=a>=.6&&a<.8?float3(.56,.13,.012):float3(.55,.55,.53);return lerp(k,band,step(abs(U.y-.5),.11));',R=g.node('PerInstanceRandom'),U=g.uv(0))
    g.out(base=c,rough=.8,spec=.2,subsurface=g.custom(3,'return C*.6;',C=c));return g.done('NANITE','INSTANCED_STATIC_MESHES')

def wire_mesh():
    """Diamond wire that turns into an even veil before the strands get thinner than a pixel."""
    g=Graph('props/M_WireMesh',masked=True,two_sided=True);g.mat.set_editor_property('dither_opacity_mask',True)
    m=g.custom(1,'float2 q=float2(U.x+U.y,U.x-U.y)/.076;float2 e=abs(frac(q)-.5);float width=.045;float px=max(fwidth(q.x),fwidth(q.y));float wire=max(smoothstep(.5-width-px,.5-width+px*.2,e.x),smoothstep(.5-width-px,.5-width+px*.2,e.y));return lerp(wire,.30,saturate(px*2.2-.35));',U=g.uv(0))
    g.out(base=g.custom(3,'return float3(.30,.31,.32);'),metal=.7,rough=.5,mask=m);return g.done('INSTANCED_STATIC_MESHES')

def props():
    """Slots of Tools/props/build.py."""
    return {'Cloth':_people('props/M_Cloth','float3 p[9]={float3(.52,.13,.014),float3(.09,.10,.11),float3(.58,.58,.56),float3(.025,.028,.04),float3(.04,.09,.27),float3(.36,.025,.03),float3(.14,.16,.17),float3(.40,.35,.24),float3(.05,.17,.10)};col=p[(int)(a*9)%9]*(.75+.4*b);'),
        'Denim':_people('props/M_Denim','col=a<.6?lerp(float3(.018,.028,.06),float3(.09,.13,.21),b):a<.85?float3(.03,.03,.033)*(1+b):float3(.26,.21,.14)*(.7+.5*b);'),'Shoe':_people('props/M_Shoe','col=a<.5?float3(.02,.02,.021):a<.8?float3(.55,.54,.51):float3(.10,.05,.025);',.6),
        'Skin':_people('props/M_Skin','col=lerp(float3(.52,.30,.20),float3(.13,.065,.038),d*d);',.52),'Hair':_people('props/M_Hair','col=lerp(float3(.018,.012,.009),float3(.22,.13,.06),b*b*b);',.55),'Cap':_people('props/M_Cap','col=a<.28?float3(.52,.13,.014):a<.62?float3(.02,.022,.028):float3(.55,.55,.53);'),
        'HiVis':_prop('props/M_HiVis',(.85,.13,.008),.8,dirt=.15),'PropWhite':_prop('props/M_White',(.66,.66,.64),.32),'PropDark':_prop('props/M_Dark',(.022,.024,.028),.42),'PropSteel':_prop('props/M_Steel',(.55,.57,.59),.38,.9),'PropOrange':_prop('props/M_Orange',(.60,.12,.008),.34),'PropBlue':_prop('props/M_Blue',(.014,.05,.18),.35),
        'PropGlass':_prop('props/M_Glass',(.008,.011,.014),.05,0.,.05),'PropCanvas':_prop('props/M_Canvas',(.60,.59,.56),.75),'PropRubber':_prop('props/M_Rubber',(.017,.017,.018),.78,dirt=.7),'PropLamp':_prop('props/M_Lamp',(.9,.88,.8),.2,dirt=0.),'PropScreen':_prop('props/M_Screen',(.03,.12,.22),.25,dirt=0.,glow=9000.),
        'PropConcrete':_prop('props/M_PropConcrete',(.35,.34,.32),.8,dirt=.5),'FlagCloth':_flag(),'WireMesh':wire_mesh()}
