"""Unreal-side look of Red Mesa Rally: red sand, driven dirt, varnished sandstone and a low sun through dust."""
import coast_look as look,wild_look
from coast_look import SCANS,ROOT,ground_scan,leaf,model_scan,noise,rgb,scan_rock,vec
from scene_materials import load_textures
from shader_graph import Graph,import_textures,texture

FIELDS=.02                # wide smooth ground: coarse distance fields are enough and build over ten times faster
SWEPT=('StageTape','StageLine')
LEAFY=('BunchA','BunchB','SparseA','SageA','SageB','SageC','JuniperA','JuniperB','BroomA')
HALF=6.6
SAND={**ground_scan('red_sand','Sand'),**ground_scan('red_mud_stones','RedStones'),**ground_scan('rocky_trail_02','Packed'),**ground_scan('cliff_side','Canyon'),**ground_scan('red_dirt_mud_01','Clay')}
MODELS={**{k:v for n in range(2,7) for k,v in model_scan(f'namaqualand_boulder_0{n}',f'Boulder{n}','2k').items()},**model_scan('dead_tree_trunk_02','DeadB','2k'),
    **model_scan('searsia_burchellii','Burchell','1k',True),**model_scan('othonna_cerarioides','Othonna','1k',True),**model_scan('wild_rooibos_bush','Rooibos','1k',True),**model_scan('shrub_02','ShrubTwo','1k',True)}

def ground():
    """M: height above the road and distance from its centre; K: offset from the driven line."""
    g=Graph('mesa/M_Ground')
    masks=f'''float d=M.y,o=K.x;float far=saturate((D-1200.)/9000.);float edge=smoothstep({HALF}-.7,{HALF}+.5,d+(N1.g-.5)*1.5+(N1.r-.5)*.8);
float wander=(N2.r-.5)*.8;float wear=exp(-pow((abs(o-wander*.4)-.82)/.33,2.))+.55*exp(-pow((abs(o+1.6+wander)-.82)/.36,2.))*smoothstep(.35,.65,N2.g);wear=saturate(wear*(.75+.6*S.b));
// Cars sweep the whole racing width; loose stone collects outside it.
float swept=smoothstep(4.6,2.2,abs(o)+(N1.g-.5)*1.8);float pack=saturate(max(wear,swept*(.62+.35*S.r)));
'''
    c=g.custom(4,masks+f'''
// Driven dirt: pale, polished wheel tracks and darker loose stone on the crown and the sides.
float3 loose=A/{vec((.228,.100,.043))};loose=lerp(dot(loose,float3(.3,.59,.11)).xxx,loose,.45)*float3(.370,.205,.125);float3 packed=B/{vec((.248,.151,.086))}*float3(.415,.262,.170);
float3 way=lerp(loose*(.82+.36*N1.r),packed*(.84+.22*N1.g+.12*wear),pack);
// Desert floor: wind-rippled sand, crusted clay flats and stony patches.
float3 sand=C/{vec((.218,.101,.061))}*float3(.440,.185,.090)*(.84+.34*N2.g);
float3 clay=E/{vec((.228,.100,.043))}*float3(.360,.142,.068);float3 stony=F/{vec((.162,.060,.024))}*float3(.300,.130,.068);
float3 land=lerp(sand,clay,smoothstep(.48,.66,N2.r*.65+N1.g*.35));land=lerp(land,stony,smoothstep(.56,.72,N2.b*.4+N1.r*.6)*.85);
// Seen from far away the brush reads as an olive veil over the sand.
float veil=smoothstep(.38,.60,N3.r*.55+N2.g*.45)*smoothstep(22000.,70000.,D);land=lerp(land,float3(.120,.098,.048),veil*.72);
float steep=smoothstep(.90,.72,VN.z+(N1.g-.5)*.2)*smoothstep({HALF}+1.5,{HALF}+3.,d);
float bands=smoothstep(.35,.65,frac(P.z*.0021+(N2.r-.5)*.5));float3 shale=lerp(float3(.215,.072,.036),float3(.340,.150,.080),bands)*(.75+.5*N1.r);
land=lerp(land,shale,steep*saturate(.35+.65*smoothstep(8000.,60000.,D)));
float berm=smoothstep(3.5,.6,abs(d-{HALF}-2.2))*(1-far);land=lerp(land,loose*1.02,berm*.55*N1.r*2.);
float3 col=lerp(way,land,edge);return float4(min(col,.6),lerp(lerp(.95,.82,wear),.95,edge));''',
        A=rgb(g.sample(texture('Clay_C'),g.world('rg',1.7))),B=rgb(g.sample(texture('Packed_C'),g.world('rg',3.1))),C=rgb(g.sample(texture('Sand_C'),g.world('rg',3.7))),E=rgb(g.sample(texture('Clay_C'),g.world('rg',4.3))),F=rgb(g.sample(texture('RedStones_C'),g.world('rg',3.3))),
        N1=noise(g,6.1),N2=noise(g,47.),N3=noise(g,1300.),S=noise(g,2.3),M=g.uv(1),K=g.uv(2),VN=g.node('VertexNormalWS'),P=g.node('WorldPosition'),D=g.node('PixelDepth'))
    n=g.custom(3,masks+'''float k=saturate(1-D/9000.);float stony=smoothstep(.56,.72,N2.b*.4+N1.r*.6);float3 land=lerp(C,F,stony);
// Wind ripples about 14 cm apart, in patches on open sand.
float2 q=P.xy*.01;float phase=dot(q,float2(.93,.37))*45.+N1.g*7.+N1.r*4.;float ripple=smoothstep(.45,.70,N2.g+.25*N1.b)*(1-stony)*saturate(1-D/3500.)*edge*smoothstep(8.5,11.,d);land.xy+=float2(.93,.37)*cos(phase)*.30*ripple;
float3 n=lerp(lerp(A,B*float3(1.15,1.15,1.),pack),land,edge);return normalize(float3(n.xy*k,max(n.z,.2)));''',
        A=rgb(g.sample(texture('Clay_N'),g.world('rg',1.7),'normal')),B=rgb(g.sample(texture('Packed_N'),g.world('rg',3.1),'normal')),C=rgb(g.sample(texture('Sand_N'),g.world('rg',3.7),'normal')),F=rgb(g.sample(texture('RedStones_N'),g.world('rg',3.3),'normal')),
        N1=noise(g,6.1),N2=noise(g,47.),S=noise(g,2.3),M=g.uv(1),K=g.uv(2),P=g.node('WorldPosition'),D=g.node('PixelDepth'))
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),spec=.22,normal=n);return g.done('NANITE')

# Cliff faces are orange sandstone: beds with hairline joints, and dark varnish that runs down from the rim. Below them lies red scree.
SANDSTONE='''float3 k=T/float3(.213,.092,.034);k=lerp(dot(k,float3(.3,.59,.11)).xxx,k,.45);float3 v=U/float3(.213,.092,.034);float up=VN.z;
float z=P.z*.01+(L.r-.5)*9.;float bed=frac(z*.071+R*3.);float thin=frac(z*.43);
float3 cliff=lerp(float3(.430,.190,.105),float3(.510,.262,.158),smoothstep(.3,.7,bed));cliff*=lerp(1.,.72,smoothstep(.86,.95,thin)*.7);float face=smoothstep(.45,.15,abs(up));
float varnish=smoothstep(.47,.66,V.r*.60+V.b*.25+L.g*.25)*face;cliff=lerp(cliff,float3(.135,.068,.048),varnish*.66);
float wash=smoothstep(.60,.78,V.g*.7+N.r*.3)*face*(1-varnish);cliff=lerp(cliff,float3(.590,.370,.240),wash*.45);
// Joints: every bed is split at its own places, lines get wider with distance so they do not shimmer.
float along=(abs(VN.x)>abs(VN.y)?P.y:P.x)*.01+(N.b-.5)*.5;float line_=max(.035,D*.0000085);float lines=0;
{float b=z*.27+(N.r-.5)*.10;float id=floor(b),f=frac(b);float h=frac(sin(id*12.99+3.1)*43758.5);float wide=1.6+3.4*h;float q=along/wide+h*7.;float j=frac(sin((floor(q)+id*17.)*78.23)*43758.5);
lines=max(exp(-pow((frac(q)-.2-.6*j)*wide/line_,2.))*step(.25,j),exp(-pow(min(f,1-f)*3.7/line_,2.))*step(.35,h));}
{float q=along/8.5+5.;float j=frac(sin(floor(q)*78.23)*43758.5);lines=max(lines,exp(-pow((frac(q)-.2-.6*j)*8.5/(line_*2.2),2.)));}
cliff*=1-.62*lines*face*saturate(1.3-D/70000.);
// Scree: shale rubble in bands, with the grain of real gravel instead of the cliff.
float3 scree=G/float3(.228,.100,.043);scree=lerp(dot(scree,float3(.3,.59,.11)).xxx,scree,.35);float3 grain=H/float3(.162,.060,.024);
float3 shale=lerp(float3(.330,.135,.078),float3(.420,.200,.118),smoothstep(.35,.65,frac(z*.17+N.r*.25)))*lerp(clamp(scree,.3,2.2),clamp(dot(grain,.3333),.5,1.6),saturate(D/16000.)*.75);
float ledge=smoothstep(.30,.52,up+(N.g-.5)*.22);float dust=smoothstep(.72,.95,up+(M.r-.5)*.3);
col=lerp(cliff*clamp(lerp(k,1.,saturate(D/90000.)*.6),.45,1.8)*lerp(.80,1.20,dot(v,.3333)*.5),shale,ledge);col=lerp(col,float3(.450,.195,.098),dust*.6);
col=min(col*(.86+.28*N.r),.62);rough=lerp(.92,.66,varnish*.5*(1-ledge));'''
def cliff_inputs(g):
    """V: noise pulled into vertical streaks; G, H: gravel seen from above, near and wide."""
    down=g.custom(2,'float a=(abs(VN.x)>abs(VN.y)?P.y:P.x)*.01;return float2(a/13.,P.z*.01/95.+a*.004);',P=g.node('WorldPosition'),VN=g.node('VertexNormalWS'))
    return dict(V=(g.sample(texture('SurfaceNoise'),down,'mask'),'RGBA'),G=rgb(g.sample(texture('Clay_C'),g.world('rg',3.6))),H=rgb(g.sample(texture('RedStones_C'),g.world('rg',19.))))
BLOCK='''float3 k=T/float3(.213,.092,.034);k=lerp(dot(k,float3(.3,.59,.11)).xxx,k,.4);col=lerp(float3(.400,.180,.100),float3(.500,.270,.170),frac(R*7.3))*clamp(k,.5,1.7);
float bands=frac(P.z*.045+R*5.);col*=lerp(1.,.80,smoothstep(.80,.95,bands)*.6);col=lerp(col,float3(.450,.200,.100),smoothstep(.55,.95,VN.z+(N.r-.5)*.4)*.45);rough=.9;'''

def surfaces():
    load_textures();import_textures(SCANS,SAND);import_textures(SCANS,MODELS);import_textures(ROOT/'GeneratedInput/tracks/mesa',{'Signs_mesa':('Signs.png','color',False)})
    red=(.38,.180,.100);dusty='col=lerp(col,float3(.42,.18,.082),smoothstep(.55,.95,VN.z+(N.g-.5)*.5)*.45);'
    return {'CanyonGround':ground(),'Sandstone':look.world_rock('mesa/M_Sandstone','Canyon',6.,SANDSTONE,strength=1.1,spec=.25,more=cliff_inputs),'SandBlock':look.world_rock('mesa/M_SandBlock','Canyon',2.6,BLOCK,strength=.8,spec=.25),**wild_look.furniture_slots('mesa',(.60,.085,.012)),
        **{f'namaqualand_boulder_0{n}':scan_rock(f'mesa/M_Boulder{n}',f'Boulder{n}',(.18,.102,.05),red,dusty,detail='Sand',tile=3.,strength=.3) for n in range(2,7)},
        'dead_tree_trunk_02':scan_rock('mesa/M_DeadTrunk','DeadB',(.15,.12,.09),(.26,.215,.165),detail='Sand',tile=2.,strength=.1),
        'MesaGrass':leaf('mesa/M_Grass','Blade',(.032,.031,.014),(.205,.165,.080),(.300,.240,.140),share=.6,keep=.3,glow=.45),'MesaSage':leaf('mesa/M_Sage','Othonna',(.162,.130,.075),(.150,.165,.105),(.230,.215,.135),share=.4,keep=.35),
        'MesaJuniper':leaf('mesa/M_Juniper','Burchell',(.068,.054,.035),(.048,.062,.024),(.085,.085,.034),share=.35,keep=.4,glow=.6),'MesaBroom':leaf('mesa/M_Broom','Rooibos',(.034,.026,.016),(.130,.135,.045),(.235,.190,.080),share=.5,keep=.3),
        'MesaTwigs':leaf('mesa/M_Twigs','ShrubTwo',(.120,.093,.049),(.215,.165,.110),(.290,.235,.170),share=.5,keep=.3,glow=.4),'MesaBark':wild_look.bark('mesa/M_JuniperBark','Bark',(1.5,1.25,1.05))}

def light():
    # The air reddens the low sun by itself; a warm lamp would turn the whole sky grey.
    look.daylight((-18.,-112.),200000.,5700.,1.55,dict(fog_density=.0055,fog_height_falloff=.05,enable_volumetric_fog=True,volumetric_fog_scattering_distribution=.72,volumetric_fog_extinction_scale=1.,volumetric_fog_distance=14000.,level=-300.),angle=.6)

def dress(world):
    """The road strips lie flat: without shadows they save a lot of shadow pages under the low sun."""
    import unreal as ue
    for actor in ue.get_editor_subsystem(ue.EditorActorSubsystem).get_all_level_actors():
        if actor.get_actor_label().startswith('Octane_RallyRoad'):actor.get_component_by_class(ue.StaticMeshComponent).set_cast_shadow(False)
