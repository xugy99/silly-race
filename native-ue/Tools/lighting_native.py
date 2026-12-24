"""Calibrated daylight setup, using UE's own sky, atmosphere and cloud volume."""
import unreal as ue

E=ue.EditorAssetLibrary
ACTORS=ue.get_editor_subsystem(ue.EditorActorSubsystem)
LEVELS=ue.get_editor_subsystem(ue.LevelEditorSubsystem)
TOOLS=ue.AssetToolsHelpers.get_asset_tools()


def apply():
    actors={a.get_actor_label():a for a in ACTORS.get_all_level_actors()}
    sun=actors['Octane_Sun'];sun.set_actor_rotation(ue.Rotator(pitch=-48,yaw=-38,roll=0),False)
    d=sun.get_component_by_class(ue.DirectionalLightComponent)
    d.set_editor_property('intensity',44000.)
    d.set_editor_property('temperature',6500.)
    d.set_editor_property('light_source_angle',1.3)
    sky=actors['Octane_Sky'].get_component_by_class(ue.SkyLightComponent)
    sky.set_editor_property('intensity',2.6)
    sky.set_editor_property('indirect_lighting_intensity',1.15)
    fog=actors['Octane_Fog'].get_component_by_class(ue.ExponentialHeightFogComponent)
    fog.set_editor_property('fog_density',.008)
    cloud=actors.get('Octane_Clouds')
    if cloud is None:
        cloud=ACTORS.spawn_actor_from_class(ue.VolumetricCloud,ue.Vector(0,0,0),ue.Rotator(0,0,0))
        cloud.set_actor_label('Octane_Clouds')
    component=cloud.get_component_by_class(ue.VolumetricCloudComponent)
    component.set_editor_property('layer_bottom_altitude',1.7)
    component.set_editor_property('layer_height',3.0)
    component.set_editor_property('view_sample_count_scale',.38)
    component.set_editor_property('shadow_view_sample_count_scale',.32)
    material=E.load_asset('/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst')
    if not material:raise RuntimeError('Missing bundled UE volumetric cloud material')
    component.set_material(material)
    if not LEVELS.save_current_level():raise RuntimeError('Could not save calibrated level')
    ue.log('OCTANE_DAYLIGHT_OK')


def lcd_material():
    path='/Game/Generated/Cockpit/M_InstrumentDisplay'
    mat=E.load_asset(path) if E.does_asset_exist(path) else TOOLS.create_asset('M_InstrumentDisplay','/Game/Generated/Cockpit',ue.Material,ue.MaterialFactoryNew())
    mat.set_editor_property('blend_mode',ue.BlendMode.BLEND_MASKED)
    mat.set_editor_property('shading_model',ue.MaterialShadingModel.MSM_UNLIT)
    ml=ue.MaterialEditingLibrary;ml.delete_all_material_expressions(mat)
    font=ml.create_material_expression(mat,ue.MaterialExpressionFontSampleParameter,-440,0)
    font.set_editor_property('font',E.load_asset('/Engine/EngineFonts/RobotoDistanceField'))
    font.set_editor_property('parameter_name','Font')
    ml.connect_material_property(font,'A',ue.MaterialProperty.MP_OPACITY_MASK)
    emissive=ml.create_material_expression(mat,ue.MaterialExpressionConstant3Vector,-440,160)
    emissive.set_editor_property('constant',ue.LinearColor(380.,550.,660.,1.))
    ml.connect_material_property(emissive,'',ue.MaterialProperty.MP_EMISSIVE_COLOR)
    ml.recompile_material(mat)
    if not E.save_asset(path,only_if_is_dirty=False):raise RuntimeError('Could not save cockpit display material')

if __name__=='__main__':
    if not LEVELS.load_level('/Game/Maps/Lakeside'):raise RuntimeError('Lake map missing')
    apply();lcd_material()
