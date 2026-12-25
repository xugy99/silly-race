"""Refresh only native ridge material and far forest meshes in one editor session."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from native_materials import required
from terrain_native import apply as ridge
from import_forest import apply as forest
import unreal as ue
ridge({'DistantRidges':required('/Game/Generated/World/DistantRidges')})
forest()
ue.log('OCTANE_FOREST_REFRESH_OK')
