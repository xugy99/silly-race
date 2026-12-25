"""Distant slopes use photographed ground and their own instanced forest, not a tiled panorama."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from native_materials import E,ML,TOOLS,TARGET,WORLD,required,mesh_materials,usage
import unreal as ue

def ridge_material():
    name='M_ForestRidge';path=TARGET+'/'+name
    mat=E.load_asset(path) if E.does_asset_exist(path) else TOOLS.create_asset(name,TARGET,ue.Material,ue.MaterialFactoryNew())
    ML.delete_all_material_expressions(mat)
    mat.set_editor_property('two_sided',True)
    mat.set_editor_property('blend_mode',ue.BlendMode.BLEND_OPAQUE)
    def node(cls,x,y):return ML.create_material_expression(mat,cls,x,y)
    def link(a,output,b,target):
        if not ML.connect_material_expressions(a,output,b,target):raise RuntimeError(f'Ridge shader link {target} failed')
    def scalar(value,x,y):
        n=node(ue.MaterialExpressionConstant,x,y);n.set_editor_property('r',value);return n
    def color(values,x,y):
        n=node(ue.MaterialExpressionConstant3Vector,x,y);n.set_editor_property('constant',ue.LinearColor(*values,1.));return n
    wp=node(ue.MaterialExpressionWorldPosition,-1550,-450)
    xy=node(ue.MaterialExpressionComponentMask,-1330,-450)
    xy.set_editor_property('r',True);xy.set_editor_property('g',True);xy.set_editor_property('b',False);xy.set_editor_property('a',False);link(wp,'',xy,'Input')
    # Two incommensurate metric scales remove obvious repeats and panorama seams.
    maps=[]
    for j,scale in enumerate((8400.,37100.)):
        y=-450+j*400
        tiled=node(ue.MaterialExpressionMultiply,-1040,y);link(xy,'',tiled,'A');link(scalar(1/scale,-1250,y+140),'',tiled,'B')
        tex=node(ue.MaterialExpressionTextureSample,-820,y);tex.set_editor_property('texture',required(WORLD+'mountain'));tex.set_editor_property('sampler_type',ue.MaterialSamplerType.SAMPLERTYPE_COLOR);link(tiled,'',tex,'UVs');maps.append(tex)
    blended=node(ue.MaterialExpressionLinearInterpolate,-530,-320);link(maps[0],'RGB',blended,'A');link(maps[1],'RGB',blended,'B');link(scalar(.46,-800,300),'',blended,'Alpha')
    tint=node(ue.MaterialExpressionMultiply,-260,-320);link(blended,'',tint,'A');link(color((.52,.69,.64),-530,20),'RGB',tint,'B')
    ML.connect_material_property(tint,'',ue.MaterialProperty.MP_BASE_COLOR)
    ML.connect_material_property(scalar(.98,-350,160),'',ue.MaterialProperty.MP_ROUGHNESS)
    ML.connect_material_property(scalar(.10,-350,250),'',ue.MaterialProperty.MP_SPECULAR)
    ML.connect_material_property(scalar(0.,-350,340),'',ue.MaterialProperty.MP_METALLIC)
    usage(mat,'MATUSAGE_NANITE');ML.recompile_material(mat)
    if not E.save_asset(path,only_if_is_dirty=False):raise RuntimeError('Ridge material save failed')
    return mat

def apply(world):
    mat=ridge_material();ridge=world['DistantRidges']
    for slot,prior in mesh_materials(ridge):
        if prior.get_name() in ('DistantWoodland','M_ForestRidge'):ridge.set_material(slot,mat)
    if not E.save_asset(ridge.get_path_name(),only_if_is_dirty=False):raise RuntimeError('Ridge mesh save failed')
    ue.log('OCTANE_FOREST_RIDGE_OK')

if __name__=='__main__':apply({'DistantRidges':required('/Game/Generated/World/DistantRidges')})
