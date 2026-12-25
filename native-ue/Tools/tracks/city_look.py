"""Unreal-side look of Midnight Heights: damp streets under race floodlights and a warm city glow."""
from night_light import apply
from night_surfaces import sky
from night_surfaces import surfaces as night

SWEPT=('RaceRoad','Kerbs','RoadApron','NightGround','NightDome')   # flat strips with lap-length UVs
KIT=('Kit_',);FIELDS=.08
LEAFY=('Kit_Tree0','Kit_Tree1','Kit_Tree2','Kit_Planter')

def surfaces():return night(.85)|{'NightSky':sky()}
def light():apply('city')
