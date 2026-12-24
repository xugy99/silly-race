"""Import the exact web-game cockpit geometry as two native meshes, and create an invisible exterior override."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from import_native import import_glb,nanite,E,TOOLS
import unreal as ue

NAMES=['CockpitTrim','CockpitWheelRig']
DEST='/Game/Generated/Cockpit'

def apply():
    meshes=import_glb('McLarenCockpit.glb',DEST,NAMES)
    for mesh in meshes.values():nanite(mesh,False)
    path=DEST+'/M_CockpitHiddenExterior'
    mat=E.load_asset(path) if E.does_asset_exist(path) else TOOLS.create_asset('M_CockpitHiddenExterior',DEST,ue.Material,ue.MaterialFactoryNew())
    mat.set_editor_property('blend_mode',ue.BlendMode.BLEND_MASKED)
    ml=ue.MaterialEditingLibrary;ml.delete_all_material_expressions(mat)
    n=ml.create_material_expression(mat,ue.MaterialExpressionConstant,-200,0);n.set_editor_property('r',0)
    ml.connect_material_property(n,'',ue.MaterialProperty.MP_OPACITY_MASK);ml.recompile_material(mat)
    if not E.save_asset(path,only_if_is_dirty=False):raise RuntimeError('Hidden exterior mask save failed')
    ue.log('OCTANE_COCKPIT_READY')
    return meshes

if __name__=='__main__':apply()
