"""Unreal-side look of Pine Ridge Rally: damp gravel, moss and low sun through morning mist."""
import wild_look as w
from scene_materials import plants,props

SWEPT=('StageTape','StageLine')
LEAFY=('DistantFir','FirFullA','FirFullB','FirTallA','FirTallB','FirTallC','PineTallA','PineTallB','PineTallC','FernA','FernB','FernC','WeedsA','WeedsB','WeedsC')
FIELDS=.04
HALF=5.65

def surfaces():
    w.load('forest',w.GROUND,w.PLANTS,w.WOOD)
    ground=w.gravel_ground('forest/M_Ground',HALF,road=(1.10,1.05,.99),floor=(.42,.62,.60),verge=(.40,.62,.48),bank=(.95,.95,.98),wet=1.)
    return {'StageGround':ground,**w.conifer_slots('forest'),**w.undergrowth_slots('forest'),**w.stone_slots('forest'),**w.timber_slots('forest'),**w.furniture_slots('forest',(.03,.16,.10))}

def light():
    w.daylight((-27.,142.),118000.,5200.,sky=3.0,clouds=True,bounce=1.5,fog=dict(fog_density=.028,fog_height_falloff=.10,level=300.,volumetric_fog_scattering_distribution=.72,volumetric_fog_extinction_scale=1.6,volumetric_fog_distance=12000.))
