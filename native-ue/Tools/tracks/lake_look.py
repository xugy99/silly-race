"""Unreal-side look of Lakeside GP: surfaces and late-afternoon light."""
from lighting_native import apply as light
from scene_materials import circuit_surfaces,ground,lake,painted
import wild_look as w

SWEPT=('PaddockApron','RaceRoad','Kerbs','CircuitSigns','CircuitVerge','Lake')   # flat strips with lap-length UVs

LEAFY=('FirFullA','FirFullB','FirTallB','FirTallC','PineTallB','FernA','FernB','FernC','WeedsA','WeedsB','WeedsC')

def surfaces():
    w.import_textures(w.SCANS,w.PLANTS)
    return circuit_surfaces()|w.conifer_slots('lake',shade=.62)|w.undergrowth_slots('lake')|{'Ground':ground(),'LakeWater':lake(),'PaddockTarmac':painted('M_PaddockTarmac',(.075,.076,.078),.84,dirt=.6)}
