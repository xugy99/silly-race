"""Unreal-side look of Cape Zephyr: clear sun, sea haze, turf, granite cliffs and an Atlantic swell."""
import coast_look as look
from coast_look import SCANS,ROOT,ground_scan,leaf,model_scan,noise,rgb,scan_rock,signs,vec
from scene_materials import circuit_surfaces,load_textures,painted
from shader_graph import Graph,import_textures,texture
import unreal as ue

FIELDS=.02                # wide smooth ground: coarse distance fields are enough and build over ten times faster
SWEPT=('RaceRoad','Kerbs','CircuitSigns','CircuitVerge',*(f'Ocean_{k}' for k in range(8)))
LEAFY=('TurfA','TurfB','TussockA','TussockB','MarramA','ThriftA','ThriftB','ScrubA','ScrubB','ScrubC')
SEA=-1600.                 # cm
GROUND={**ground_scan('withered_grass','Straw'),**ground_scan('sparse_grass','Sward'),**ground_scan('coast_sand_01','Beach'),**ground_scan('coast_land_rocks_01','Seam'),**ground_scan('rock_2','Slab')}
MODELS={**model_scan('coastal_cliff_01','CliffOne','4k'),**model_scan('coastal_cliff_02','CliffTwo','4k'),**model_scan('coastal_cliff_04','CliffFour','4k'),**model_scan('coast_land_rocks_02','ShoreOne','2k'),**model_scan('coast_land_rocks_03','ShoreTwo','2k'),
    **model_scan('coast_rocks_05','ShoreThree','2k'),**{k:v for n in range(2,7) for k,v in model_scan(f'namaqualand_boulder_0{n}',f'Boulder{n}','2k').items()},**model_scan('searsia_lucida','Lucida','1k',True),**model_scan('leipoldtia_schultzei','Thrift','1k')}
BUILT={**ground_scan('stacked_stone_wall','DryWall'),**ground_scan('white_stucco_02','Stucco'),**ground_scan('clay_roof_tiles_02','RoofClay')}

def ground():
    g=Graph('cape/M_Ground')
    c=g.custom(4,'''
float h=M.x,d=M.y,beach=saturate(K.y);float far=saturate(D/45000.);float broad=N2.r*.62+N1.r*.38;
// Grazed turf: green in the damp hollows, straw on the open crowns, worn beside the road.
float blades=lerp(dot(A,float3(.3,.59,.11))/.335,1.,far*.7),short_=lerp(dot(B,float3(.3,.59,.11))/.056,1.,far*.8);
float3 green=lerp(float3(.060,.088,.022),float3(.105,.125,.036),N2.g)*lerp(.75,1.25,saturate(short_*.5))*short_;
float3 dry=lerp(float3(.185,.155,.072),float3(.235,.185,.095),N1.g)*blades;
float straw=smoothstep(.40,.68,broad+(N1.b-.5)*.18+saturate(h/260.)*.12);float3 grass=lerp(green,dry,straw*.80);
// Tufts and trodden gaps keep the turf from looking like velvet.
grass*=lerp(.66,1.26,saturate(N0.r*.75+N0.b*.6-.15))*lerp(.80,1.16,N1.b);
float bare=smoothstep(.64,.80,N1.g*.45+N1.r*.55)*.55;grass=lerp(grass,E*float3(1.55,1.75,2.2),bare);
// Heather and gorse colour the high ground beyond the planted scrub.
float heath=smoothstep(.36,.54,N3.r*.55+N2.g*.45)*smoothstep(24000.,52000.,D);grass=lerp(grass,lerp(float3(.026,.036,.012),float3(.050,.062,.022),N2.r),heath*.9);
// Single dark bushes, seen from beyond the planted ones.
float bush=smoothstep(.53,.61,N1.g*.55+N2.b*.45)*smoothstep(9000.,26000.,D)*(1-saturate(D/400000.));grass=lerp(grass,float3(.030,.042,.014),bush*.75);
float crag=dot(R,float3(.3,.59,.11))/.17;float steep=smoothstep(.80,.62,VN.z+(N1.g-.5)*.22);steep=lerp(steep,smoothstep(.74,.60,VN.z+(N2.r-.5)*.20+(crag-1)*.10+(N1.r-.5)*.12),far);
float3 stone=E*float3(1.50,1.62,1.72)*(.7+.6*N2.r);stone=lerp(stone,S*float3(.42,.46,.50),smoothstep(.4,.7,N1.r)*.5);stone=lerp(stone,float3(.150,.138,.110)*clamp(crag,.35,1.9)*(.75+.5*N2.g),far);
float3 col=lerp(grass,stone,steep);
float trap=smoothstep(.35,.6,K.x+(N1.g-.5)*.25);col=lerp(col,G*float3(.98,1.30,1.9),trap);
// Beaches: dry sand, damp sand that turns glossy, dark rock floor under water.
float level=h+16.;float sand=smoothstep(.30,.62,beach+(N1.r-.5)*.4)*(1-steep*.8);float3 shore=C*lerp(1.35,1.6,N1.r)*float3(1.,1.02,1.08);
float damp=smoothstep(2.3,.9,level+(N1.g-.5)*.8+(N2.r-.5)*1.1);shore*=lerp(1.,.46,damp);col=lerp(col,shore,sand);
float low=smoothstep(3.,-.5,level+(N1.g-.5)*2.)*(1-sand);col=lerp(col,float3(.035,.034,.026),low*.85);
float dust=smoothstep(8.6,6.9,d)*(.35+.65*N1.g)*(1-trap);col=lerp(col,G*float3(.50,.62,.86),dust*.6);
return float4(col,lerp(lerp(.94,.82,steep),lerp(.8,.26,damp),max(sand,low)*.9));''',
        A=rgb(g.sample(texture('Straw_C'),g.world('rg',2.9))),B=rgb(g.sample(texture('Sward_C'),g.world('rg',2.3))),C=rgb(g.sample(texture('Beach_C'),g.world('rg',3.1))),E=rgb(g.sample(texture('Seam_C'),g.world('rg',5.3))),S=rgb(g.sample(texture('Slab_C'),g.world('rb',9.))),
        G=rgb(g.sample(texture('Gravel_C'),g.world('rg',2.1))),R=rgb(g.sample(texture('Slab_C'),g.world('rg',85.))),N0=noise(g,7.7),N1=noise(g,31.),N2=noise(g,283.),N3=noise(g,2100.),M=g.uv(1),K=g.uv(2),VN=g.node('VertexNormalWS'),D=g.node('PixelDepth'))
    n=g.custom(3,'''float k=saturate(1-D/9000.);float sand=smoothstep(.35,.6,K.y);float steep=smoothstep(.80,.62,VN.z);float damp=smoothstep(2.3,.9,M.x+16.);
float3 n=lerp(lerp(A,E,steep),C*float3(1-.8*damp,1-.8*damp,1),sand);
// Far slopes keep their shape from two very wide layers.
float m=smoothstep(4000.,22000.,D);float2 wide=(R.xy*(1-saturate(D/250000.))+Q.xy*.9)*lerp(.10,1.15,steep)*m*(1-sand);return normalize(float3(n.xy*k+wide,max(n.z,.2)));''',A=rgb(g.sample(texture('Sward_N'),g.world('rg',2.3),'normal')),E=rgb(g.sample(texture('Seam_N'),g.world('rg',5.3),'normal')),C=rgb(g.sample(texture('Beach_N'),g.world('rg',3.1),'normal')),R=rgb(g.sample(texture('Slab_N'),g.world('rg',85.),'normal')),Q=rgb(g.sample(texture('Slab_N'),g.world('rg',430.),'normal')),
        M=g.uv(1),K=g.uv(2),VN=g.node('VertexNormalWS'),D=g.node('PixelDepth'))
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),spec=.22,normal=n);return g.done('NANITE')

# Three long waves running to the shore: direction, length m, height m, speed m/s.
SWELL='''float2 q=P.xy*.01;float calm=saturate(1.35-length(q-float2(170,440))/1000.);float3 sum=0;
{float2 k=normalize(float2(.62,.78))*(6.2832/71.);float a=dot(k,q)-T*.93;sum+=float3(k*cos(a),sin(a))*.42;}
{float2 k=normalize(float2(.90,.43))*(6.2832/43.);float a=dot(k,q)-T*1.2+1.3;sum+=float3(k*cos(a),sin(a))*.24;}
{float2 k=normalize(float2(.25,.97))*(6.2832/26.);float a=dot(k,q)-T*1.54+4.;sum+=float3(k*cos(a),sin(a))*.13;}
'''
def ocean():
    g=Graph('cape/M_Ocean','SINGLE_LAYER_WATER');waves=texture('CoastWaves');time=g.node('Time');place=g.node('WorldPosition');n={}
    for key,size,speed in (('A',5.3,(.045,.031)),('B',21.,(.020,.026)),('C',97.,(.0075,.0062)),('E',610.,(.0011,.0016))):
        pan=g.node('Panner',speed_x=speed[0],speed_y=speed[1]);g.link(g.world('rg',size),pan,'Coordinate');n[key]=rgb(g.sample(waves,pan,'normal'))
    lace=[]
    for size,speed in ((13.,(.010,.007)),(37.,(-.004,.005))):
        pan=g.node('Panner',speed_x=speed[0],speed_y=speed[1]);g.link(g.world('rg',size),pan,'Coordinate');lace.append((g.sample(texture('CoastFoam'),pan,'mask'),'RGBA'))
    # Foam: wash against rock, rollers that move in and fade, torn streaks and a few whitecaps outside.
    foam=g.custom(1,SWELL+'''float d=S.x,depth=S.y;float wob=(N.r-.5)*9.+(N.g-.5)*4.;float e=d+wob;
float wash=smoothstep(6.5,.5,e+1.6*sin(T*.55+N.r*9.));float phase=e/15.+T*.075;float roll=pow(saturate(frac(phase)),5.)*smoothstep(46.,8.,e)*smoothstep(.25,.6,N.r+.25);
float trail=smoothstep(34.,3.,e)*.42;float body=saturate(wash+roll+trail);
float torn=saturate(F.r*1.15+.35*G.r);float near=saturate(body*1.35-(1-torn)*(1.15-body*.55));
float cap=smoothstep(.36,.62,sum.z*.7*calm+(G.b-.45)*.6+(H.r-.5)*.8)*smoothstep(.45,.8,F.r*.6+F.g*.5)*.65*saturate(1.2-D/160000.);
return saturate(max(near*(.55+.6*F.g),cap));''',S=g.uv(1),P=place,T=time,N=noise(g,53.),H=noise(g,340.),F=lace[0],G=lace[1],D=g.node('PixelDepth'))
    normal=g.custom(3,SWELL+'''float k=saturate(1-D/25000.),m=saturate(1-D/110000.);float2 s=A.xy*.30*k+B.xy*.34*m+C.xy*.30+E.xy*.16-sum.xy*calm;s*=lerp(1.,.55,F);return normalize(float3(s,1.));''',**n,P=place,T=time,F=foam,D=g.node('PixelDepth'))
    rough=g.custom(1,'return lerp(lerp(.055,.22,saturate(D/140000.)),.75,F);',D=g.node('PixelDepth'),F=foam)
    volume=g.node('SingleLayerWaterMaterialOutput')
    for pin,value in (('ScatteringCoefficients',(.00006,.00024,.00030)),('AbsorptionCoefficients',(.0042,.00105,.00062))):g.link(g.node('Constant3Vector',constant=ue.LinearColor(*value,1.)),volume,pin)
    g.link(g.number(.1),volume,'PhaseG');g.out(base=g.custom(3,'return float3(.78,.81,.82);'),rough=rough,spec=.255,normal=normal,opacity=foam)
    lift=g.custom(3,SWELL+'return float3(0,0,sum.z*100.*calm*smoothstep(0.,14.,S.x+4.));',P=place,T=time,S=g.uv(1))
    if not ue.MaterialEditingLibrary.connect_material_property(lift,'',ue.MaterialProperty.MP_WORLD_POSITION_OFFSET):raise RuntimeError('Ocean swell not connected')
    return g.done()

# Weather on every sea rock: grass and lichen on ledges, pale guano streaks, a black wet band at the waterline.
WEATHER=f'''float level=(P.z-({SEA}))*.01;float ledge=smoothstep(.62,.88,VN.z+(N.g-.5)*.35);
col=lerp(col,col*float3(1.14,1.02,.86),smoothstep(.45,.75,N.r)*.5);
col=lerp(col,float3(.30,.25,.05)*(.6+.6*N.g),smoothstep(.66,.80,N.b*.45+N.g*.55)*smoothstep(3.,7.,level)*.55);
float sod=ledge*smoothstep(LOW,LOW+4.,level)*TOP;col=lerp(col,lerp(float3(.085,.10,.030),float3(.19,.155,.07),W.g)*(.7+.6*N.r),sod);
float wet=smoothstep(3.6,1.5,level+(N.r-.5)*2.4);col*=lerp(1.,.30,wet);col=lerp(col,float3(.020,.026,.010),wet*ledge*.6);rough=lerp(lerp(rough,.92,sod),.34,wet);'''
weather=lambda top,low=8.:WEATHER.replace('LOW',f'{low}').replace('TOP',f'{top}')

def tiled(name,short,mean,colour,size,strength=1.,u=1.,v=1.,rough=.85):
    g=Graph(name);uv=g.uv(0,u,v);c=g.custom(3,f'float3 k=C/{vec(mean)};return {vec(colour)}*lerp(dot(k,.3333).xxx,k,.7)*(.82+.36*N.r)*lerp(1.,.72,smoothstep(.5,.85,V.b*.6+N.g*.4));',C=rgb(g.sample(texture(short+'_C'),uv)),N=noise(g,size,'rb'),V=noise(g,2.7,'rb'))
    g.out(base=c,rough=rough,spec=.3,normal=rgb(g.sample(texture(short+'_N'),uv,'normal')));return g.done('NANITE','INSTANCED_STATIC_MESHES')

def surfaces():
    load_textures();import_textures(SCANS,GROUND);import_textures(SCANS,MODELS);import_textures(SCANS,BUILT)
    import_textures(ROOT/'GeneratedInput',{'CoastWaves':('CoastWaves.png','normal',False),'CoastFoam':('CoastFoam.png','mask',False),'CoastSigns':('CoastSigns.png','color',False)})
    granite=(.215,.190,.152);cliff=lambda n,s,mean:scan_rock(f'cape/M_{n}',s,mean,granite,weather(1.),tile=13.,two_sided=True);stone=lambda n,s,mean:scan_rock(f'cape/M_{n}',s,mean,(.19,.165,.125),weather(.15,5.),tile=3.,strength=.4)
    return circuit_surfaces()|{'Ground':ground(),'Ocean':ocean(),'Signage':signs('cape/M_Signage','CoastSigns'),
        'coastal_cliff_01':cliff('CliffOne','CliffOne',(.054,.043,.026)),'coastal_cliff_02':cliff('CliffTwo','CliffTwo',(.090,.080,.054)),'coastal_cliff_04':cliff('CliffFour','CliffFour',(.087,.067,.033)),
        'coast_land_rocks_02':stone('ShoreOne','ShoreOne',(.093,.067,.037)),'coast_land_rocks_03':stone('ShoreTwo','ShoreTwo',(.093,.067,.037)),'coast_rocks_05':stone('ShoreThree','ShoreThree',(.093,.075,.050)),
        **{f'namaqualand_boulder_0{n}':stone(f'Boulder{n}',f'Boulder{n}',(.18,.102,.05)) for n in range(2,7)},
        'SeaStack':look.world_rock('cape/M_SeaStack','Slab',5.,f'float W_=L.r;float4 W=L;col=float3(.235,.212,.178)*lerp(.80,1.10,smoothstep(.25,.6,frac(P.z*.0034+P.x*.0007+L.g*.5)))*lerp(dot(T,float3(.3,.59,.11)).xxx,T,.4)/.30*lerp(.7,1.35,dot(U,.3333)/.297)*(.75+.5*L.r);'+weather(1.,9.)),
        'stacked_stone_wall':tiled('cape/M_StoneWall','DryWall',(.119,.062,.031),(.20,.180,.148),1.7),
        'WhiteStucco':tiled('cape/M_Stucco','Stucco',(.426,.42,.402),(.70,.69,.65),3.3,u=.4,v=.4),'ClayTiles':tiled('cape/M_ClayTiles','RoofClay',(.312,.087,.027),(.30,.105,.045),2.3,u=.5,v=.5),
        'PaintedWood':painted('cape/M_PaintedWood',(.035,.11,.16),.55,dirt=.4),'BeaconRed':painted('cape/M_BeaconRed',(.42,.022,.016),.42,dirt=.3),'TurbineWhite':painted('cape/M_Turbine',(.72,.73,.73),.4,dirt=.1),
        'CapeTurf':leaf('cape/M_Turf','Lawn',(.017,.017,.005),(.085,.115,.030),(.215,.175,.085),glow=.6),'CapeTussock':leaf('cape/M_Tussock','Blade',(.032,.031,.014),(.125,.135,.050),(.27,.22,.115),share=.6,glow=.5),
        'CapeShrub':leaf('cape/M_Shrub','Lucida',(.092,.078,.046),(.050,.070,.022),(.095,.088,.034),share=.3),'CapeThrift':leaf('cape/M_Thrift','Thrift',(.10,.08,.05),(.09,.12,.035),(.30,.10,.16),alpha=False,keep=.9,share=.4)}

def light():
    look.daylight((-38.,52.),112000.,5900.,1.6,dict(fog_density=.0075,fog_height_falloff=.035,enable_volumetric_fog=True,volumetric_fog_scattering_distribution=.4,volumetric_fog_extinction_scale=.5,volumetric_fog_distance=9000.,level=-1600.),
        cloud=dict(layer_bottom_altitude=2.4,layer_height=2.6,view_sample_count_scale=.6,shadow_view_sample_count_scale=.4))
