"""Calibrated daylight setup, using UE's own sky, atmosphere and cloud volume."""
import unreal as ue

E=ue.EditorAssetLibrary
ACTORS=ue.get_editor_subsystem(ue.EditorActorSubsystem)
LEVELS=ue.get_editor_subsystem(ue.LevelEditorSubsystem)
TOOLS=ue.AssetToolsHelpers.get_asset_tools()


SUN=(-33.,-128.)     # pitch, yaw: low side light across the main straight

def ensure(cls,label):
    found=next((a for a in ACTORS.get_all_level_actors() if a.get_actor_label()==label),None)
    if found is None:
        found=ACTORS.spawn_actor_from_class(cls,ue.Vector(0,0,0),ue.Rotator(0,0,0));found.set_actor_label(label)
    return found

def configure(target,**values):
    for key,value in values.items():target.set_editor_property(key,value)

def apply():
    sun=ensure(ue.DirectionalLight,'Octane_Sun');sun.set_actor_rotation(ue.Rotator(pitch=SUN[0],yaw=SUN[1],roll=0),False)
    configure(sun.get_component_by_class(ue.DirectionalLightComponent),mobility=ue.ComponentMobility.MOVABLE,intensity=118000.,use_temperature=True,temperature=6600.,atmosphere_sun_light=True,light_source_angle=.6,cast_cloud_shadows=False,contact_shadow_length=.02,volumetric_scattering_intensity=1.)
    ensure(ue.SkyAtmosphere,'Octane_Atmosphere')
    configure(ensure(ue.SkyLight,'Octane_Sky').get_component_by_class(ue.SkyLightComponent),mobility=ue.ComponentMobility.MOVABLE,real_time_capture=True,intensity=1.35,indirect_lighting_intensity=1.1)
    fog=ensure(ue.ExponentialHeightFog,'Octane_Fog');fog.set_actor_location(ue.Vector(0,0,-200),False,False)
    configure(fog.get_component_by_class(ue.ExponentialHeightFogComponent),fog_density=.0055,fog_height_falloff=.045,enable_volumetric_fog=True,volumetric_fog_scattering_distribution=.45,volumetric_fog_extinction_scale=.7,volumetric_fog_distance=9000.)
    cloud=ensure(ue.VolumetricCloud,'Octane_Clouds').get_component_by_class(ue.VolumetricCloudComponent)
    configure(cloud,layer_bottom_altitude=2.6,layer_height=3.2,view_sample_count_scale=.6,shadow_view_sample_count_scale=.4)
    material=E.load_asset('/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst')
    if not material:raise RuntimeError('Missing bundled UE volumetric cloud material')
    cloud.set_material(material)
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
