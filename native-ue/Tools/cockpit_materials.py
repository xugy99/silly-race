"""Unreal editor script: the two materials every cockpit shares, live wheel text and the cut-out for outside parts."""
import unreal as ue

E=ue.EditorAssetLibrary;ML=ue.MaterialEditingLibrary;FOLDER='/Game/Generated/Cockpit'

def _masked(name):
    path=f'{FOLDER}/{name}'
    mat=E.load_asset(path) if E.does_asset_exist(path) else ue.AssetToolsHelpers.get_asset_tools().create_asset(name,FOLDER,ue.Material,ue.MaterialFactoryNew())
    mat.set_editor_property('blend_mode',ue.BlendMode.BLEND_MASKED);ML.delete_all_material_expressions(mat);return mat

def _save(mat):
    ML.recompile_material(mat)
    if not E.save_loaded_asset(mat,only_if_is_dirty=False):raise RuntimeError('Could not save '+mat.get_name())

def _wheel_text():
    mat=_masked('M_InstrumentDisplay');mat.set_editor_property('shading_model',ue.MaterialShadingModel.MSM_UNLIT)
    mat.set_editor_property('has_pixel_animation',True)        # numbers change in place; without this the old digit shows through for some frames
    font=ML.create_material_expression(mat,ue.MaterialExpressionFontSampleParameter,-440,0)
    font.set_editor_property('font',E.load_asset('/Engine/EngineFonts/RobotoDistanceField'));font.set_editor_property('parameter_name','Font')
    # The distance field is a grey texture, so its shape is in red; alpha is 1 everywhere and would fill whole blocks.
    ML.connect_material_property(font,'R',ue.MaterialProperty.MP_OPACITY_MASK);mat.set_editor_property('opacity_mask_clip_value',.5)
    light=ML.create_material_expression(mat,ue.MaterialExpressionConstant3Vector,-440,160);light.set_editor_property('constant',ue.LinearColor(1.1,1.6,1.9,1.))
    shown=ML.create_material_expression(mat,ue.MaterialExpressionEyeAdaptationInverse,-240,160)      # equally readable in sun and at night
    if not ML.connect_material_expressions(light,'',shown,''):raise RuntimeError('Wheel text light not connected')
    ML.connect_material_property(shown,'',ue.MaterialProperty.MP_EMISSIVE_COLOR);_save(mat)

def _cut_out():
    mat=_masked('M_CockpitHiddenExterior');none=ML.create_material_expression(mat,ue.MaterialExpressionConstant,-200,0);none.set_editor_property('r',0)
    ML.connect_material_property(none,'',ue.MaterialProperty.MP_OPACITY_MASK);_save(mat)

def _live_mirror():
    """Mirror glass aimed like a driver sets it: straight back, a little outward. It ignores the angle of the modelled glass, which nobody adjusted."""
    from shader_graph import Graph
    g=Graph('cars/M_LiveMirror');pane=lambda name:(g.node('VectorParameter',parameter_name=name,default_value=ue.LinearColor(0.,-10000.,1.,1.)),'RGBA')
    uv=g.custom(2,'''float4 m=abs(P.y)<30?M:(P.y>0?R:L);float2 at=(P.yz-m.xy)/m.zw;float side=abs(P.y)<30?0:sign(P.y),wide=min(side==0?17.:11.,10.*m.z/m.w);  // a tall pane stays inside the picture
float2 deg=float2(side*9.+at.x*wide,-1.5+at.y*wide*m.w/m.z);
return float2(.5+deg.x/62.,.5-(deg.y+2.5)/22.7);''',P=g.node('LocalPosition'),L=pane('Left'),M=pane('Middle'),R=pane('Right'))
    picture=g.node('TextureSampleParameter2D',parameter_name='Picture',texture=E.load_asset('/Engine/EngineResources/Black'),sampler_type=ue.MaterialSamplerType.SAMPLERTYPE_COLOR);g.link(uv,picture,'UVs')
    # The picture has already been through the film curve once, so bend it back before it goes through again.
    light=g.custom(3,'float3 c=C*.93;return c*(.6+.75*c*c)*saturate(-N.x*4-2.6);',C=(picture,'RGB'),N=g.node('VertexNormalLS') if hasattr(ue,'MaterialExpressionVertexNormalLS') else _local_normal(g))
    shown=g.node('EyeAdaptationInverse');g.link(light,shown,'');g.out(emissive=shown,base=.01,metal=0.,rough=.06,spec=.5);g.mat.set_editor_property('has_pixel_animation',True);g.done()

def _local_normal(g):
    n=g.node('Transform',transform_source_type=ue.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD,transform_type=ue.MaterialVectorCoordTransform.TRANSFORM_LOCAL);g.link(g.node('VertexNormalWS'),n,'');return n

def apply():_wheel_text();_cut_out();_live_mirror();ue.log('OCTANE_COCKPIT_OK')

if __name__=='__main__':apply()
