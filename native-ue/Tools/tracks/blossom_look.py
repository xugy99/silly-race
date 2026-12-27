"""Unreal-side look of Blossom Pass: cherry blossom, dark timber and tiles in soft spring sun."""
import wild_look as w
from scene_materials import _pbr

SWEPT=('StageTape','StageLine')
LEAFY=('DistantFir','GroveA','GroveB','GroveC','CherryA','CherryB','CherryC','CherryD','FirFullA','FirFullB','FernA','FernB','WeedsA','WeedsB','WeedsC','Flowers','PetalsA','PetalsB')
FIELDS=.04
HALF=6.35
JAPAN={**_pbr('japanese_wooden_wall','BlackBoards'),**_pbr('japanese_stone_wall','GardenWall'),**_pbr('grey_roof_tiles','Tiles'),**_pbr('white_plaster_02','Plaster'),**_pbr('sakura_bark','Sakura'),**_pbr('weathered_planks','Planks')}

def surfaces():
    key='blossom';w.load(key,w.GROUND,w.PLANTS,w.WOOD,JAPAN);b=lambda n,*a,**k:w.bark(f'{key}/M_{n}',*a,**k);s=lambda n,*a,**k:w.solid(f'{key}/M_{n}',*a,**k)
    ground=w.gravel_ground(f'{key}/M_Ground',HALF,road=(1.,.98,.95),floor=(.62,.70,.60),verge=(.60,.74,.55),bank=(1.02,.96,.88),wet=.9,carpet=((.62,.36,.42),.95),far_wood=(.020,.033,.013),wood=170.,meadow=1.)
    # A petal is pale at the rim and deeper near the centre, with light passing through it.
    petal=s('Petal','float t=saturate(U.x);float3 k=lerp(float3(.62,.20,.29),float3(.86,.60,.68),smoothstep(.05,.55,t));k=lerp(k,float3(.90,.74,.78),smoothstep(.5,1.,t)*.7);return k*lerp(.82,1.06,U.y)*lerp(float3(1,.93,.95),float3(1,1.04,1.04),R);',.72,(.70,.62,.66),spec=.2)
    # Far groves: a little warmer, because the air in between adds blue.
    distant=s('FarPetal','return lerp(float3(.86,.50,.52),float3(.94,.72,.70),U.y)*lerp(.82,1.1,R);',.75,(.78,.62,.60),spec=.1)
    japan={'DarkTimber':b('Timber','Planks',(.52,.44,.38),.8),'BlackBoards':b('Boards','BlackBoards',(1.9,1.75,1.6),.55),'Plaster':b('Plaster','Plaster',(.92,.90,.84),.4),'GardenStone':b('Stone','GardenWall',(.85,.85,.80),.5,moss=.5),'RoofTiles':b('Tiles','Tiles',(.62,.68,.76),.42),
        'RoofRidge':s('Ridge','return float3(.085,.092,.10)*(.7+.6*N.g);',.6),'Paper':s('Paper','return float3(.74,.69,.56)*(.9+.12*N.r);',.8,(.7,.62,.45)),
        'Vermilion':s('Vermilion','float wear=smoothstep(.62,.88,N.g*.6+N.b*.4);return lerp(float3(.56,.055,.012)*(.82+.3*N.r),float3(.30,.05,.02),wear*.6);',.46,spec=.45),'BlackLacquer':s('Lacquer','return float3(.012,.012,.013)*(.8+.6*N.r);',.35,spec=.5),'GoldLeaf':s('Gold','return float3(.62,.40,.10)*(.7+.4*N.r);',.4,spec=.6),
        'PaperLantern':s('Lantern','float rib=.78+.22*abs(sin(U.y*75.));float band=step(abs(U.y),.10)*step(.55,sin(U.x*6.283*1.34)*.5+.5);return lerp(float3(.62,.035,.02),float3(.05,.012,.01),band)*rib;',.6,(.9,.25,.15)),'PaperWhite':s('LanternWhite','float rib=.80+.20*abs(sin(U.y*75.));float band=step(abs(U.y),.10)*step(.55,sin(U.x*6.283*1.34)*.5+.5);return lerp(float3(.80,.76,.66),float3(.40,.02,.02),band)*rib;',.6,(.9,.8,.6))}
    return {'StageGround':ground,'CherryPetal':petal,'FarPetal':distant,'CherryBark':b('CherryBark','Sakura',(.42,.36,.36),1.,moss=.25),'celandine_01':w.scanned(f'{key}/M_Flowers','Celandine',(1.,1.05,.85),True,'Celandine_A',.9),
        **w.conifer_slots(key),**w.undergrowth_slots(key,(1.05,1.15,.9)),**w.stone_slots(key,(.25,.22,.19)),**w.timber_slots(key),**w.furniture_slots(key,(.62,.13,.20)),**japan}

def light():
    w.daylight((-38.,128.),112000.,5700.,sky=1.7,clouds=True,bounce=1.3,fog=dict(fog_density=.010,fog_height_falloff=.05,level=0.,volumetric_fog_scattering_distribution=.55,volumetric_fog_distance=12000.))
