"""Unreal-side look of Alpine Pass: cold clear light, blue shadows, timber, stone and concrete under snow."""
import wild_look as w
from scene_materials import _model,_pbr
from wild_snow import snow_ground

SWEPT=('StageTape','StageLine')
LEAFY=('DistantFir','SnowFirTallA','SnowFirFullA','SnowFirFullB')
FIELDS=.04
HALF=5.9
ALPS={**_pbr('snow_02','SnowSoft'),**_pbr('snow_01','SnowCrust'),**_pbr('rock_face_04','AlpRock'),**_pbr('stone_wall_04','AlpStone'),**_pbr('concrete_layers_02','Boarded'),**_pbr('white_plaster_02','Plaster'),**_pbr('weathered_planks','Planks'),**_pbr('wood_shutter','Shutter'),**_model('mountainside','','Crag','2k'),**_model('boulder_01','','Boulder','2k')}

def surfaces():
    key='alpine';w.load(key,w.PLANTS,ALPS);b=lambda n,*a,**k:w.bark(f'{key}/M_{n}',*a,**k);s=lambda n,*a,**k:w.solid(f'{key}/M_{n}',*a,**k)
    snow='float v=.55*N.r+.45*N.g;return lerp(float3(.77,.81,.86),float3(.87,.89,.91),v);'
    town={'ChaletPlaster':s('Plaster','float dirt=smoothstep(.55,.9,N.r*.5+N.b*.5);return lerp(float3(.74,.72,.675),float3(.50,.47,.42),dirt*.5)*(.92+.12*N.g);',.85),'ChaletTimber':b('ChaletTimber','Shutter',(.42,.36,.33),.7,snow=.25),'RoofShingle':b('Shingle','Planks',(.7,.7,.72),.9),'SpireShingle':b('Spire','Planks',(.62,.66,.72),1.1,snow=.3),'RoofSnow':s('RoofSnow',snow,.82,scale=1.7),
        'WindowFrame':s('Frame','return float3(.62,.60,.55)*(.85+.2*N.r);',.6),'ShutterRed':b('ShutterRed','Shutter',(.75,.10,.09),.8),'ShutterGreen':b('ShutterGreen','Shutter',(.12,.34,.20),.8),'Glass':s('Glass','return lerp(float3(.012,.016,.022),float3(.20,.13,.05),step(.72,frac(R*13.7))*.35);',.08,spec=.7),
        'DoorWood':b('Door','Shutter',(.40,.34,.30),.8),'ClockFace':s('Clock','return float3(.74,.71,.62);',.6),'DarkOpening':s('Opening','return float3(.010,.010,.012);',.9),'GoldLeaf':s('Gold','return float3(.62,.42,.12);',.4,spec=.6),'BlackLacquer':s('Iron','return float3(.012,.012,.014);',.45),
        'PoleRed':s('PoleRed','return float3(.60,.03,.015);',.5),'PoleWhite':s('PoleWhite','return float3(.74,.74,.73);',.5),'GardenStone':b('HouseStone','AlpStone',(.80,.80,.80),.5,snow=.7)}
    works={'ViaductStone':b('Viaduct','AlpStone',(1.75,1.82,1.90),.36,snow=.8),'Concrete':b('Concrete','Boarded',(.80,.82,.84),.33,snow=.75),'GalleryLamp':s('Lamp','return float3(.95,.85,.62);',.4),'Cable':s('Cable','return float3(.03,.03,.034);',.5),'CabinPaint':s('Cabin','return float3(.52,.022,.016)*(.85+.2*N.r);',.3,spec=.5)}
    return {'StageGround':snow_ground(f'{key}/M_Ground',HALF),'SnowClump':s('Clump',snow.replace('return','v=saturate(v*.7+W.y*.35);return'),.82,(.70,.76,.86)),'mountainside':b('Crag','Crag',(.8,.86,.95),snow=1.),'boulder_01':b('Boulder','Boulder',(.62,.70,.80),snow=1.),**w.conifer_slots(key,True),**w.furniture_slots(key,(.62,.05,.03)),**town,**works}

def light():
    w.daylight((-31.,128.),66000.,7300.,sky=2.3,clouds=False,bounce=1.2,angle=.5,fog=dict(fog_density=.0022,fog_height_falloff=.012,level=0.,volumetric_fog_scattering_distribution=.5))
