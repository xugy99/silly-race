"""Unreal side of night: brightness scale, sky glow, haze, lamps and lens settings for the night circuits."""
import json,math
from pathlib import Path
import unreal as ue
from lighting_native import LEVELS,configure,ensure
from ue_assets import IN,spawn

# The game cameras use a fixed daylight exposure (ISO 100, 1/250 s, f/8, +0.8 = EV 13.17). All night values are
# written relative to picture white and scaled to it here. For a real night exposure change only this number.
EV=13.17
WHITE=1.2*2**EV                    # cd/m2 that lands on picture white
LAMPS=.80                          # all lamps together: puts floodlit damp asphalt at a dark grey and pale walls near middle grey

def lamps(key):
    """Spawn the lamps the bake has placed."""
    for n,l in enumerate(json.loads((IN/f'tracks/{key}/lamps.json').read_text())):
        at=ue.Vector(*(v*100 for v in l['at']));spot=l['target'] is not None
        actor=spawn(ue.SpotLight if spot else ue.PointLight,f'Octane_Lamp_{n:03d}');actor.set_actor_location(at,False,False)
        part=actor.get_component_by_class(ue.SpotLightComponent if spot else ue.PointLightComponent)
        if spot:actor.set_actor_rotation(ue.MathLibrary.find_look_at_rotation(at,ue.Vector(*(v*100 for v in l['target']))),False)
        c=l['colour'];configure(part,mobility=ue.ComponentMobility.MOVABLE,intensity_units=ue.LightUnits.CANDELAS,intensity=l['power']*LAMPS*math.pi*100*WHITE,light_color=ue.Color(r=round(c[0]*255),g=round(c[1]*255),b=round(c[2]*255),a=255),
            attenuation_radius=l['radius']*100,source_radius=l['size']*100,soft_source_radius=l['size']*60,cast_shadows=l['shadow'],volumetric_scattering_intensity=l['haze'],max_draw_distance=l['reach']*100,max_distance_fade_range=l['reach']*22,indirect_lighting_intensity=1.)
        if spot:configure(part,inner_cone_angle=l['cone'][0],outer_cone_angle=l['cone'][1])

def apply(key,moon=(.008,(.62,.74,1.)),glow=(.006,(1.,.74,.60)),haze=.0045,ambient=1.,moon_yaw=-60.,moon_pitch=-38.):
    """moon and glow: (brightness of a white surface or of the haze, colour)."""
    colour=lambda c:ue.Color(r=round(c[0]*255),g=round(c[1]*255),b=round(c[2]*255),a=255)
    sun=ensure(ue.DirectionalLight,'Octane_Sun');sun.set_actor_rotation(ue.Rotator(pitch=moon_pitch,yaw=moon_yaw,roll=0),False)
    configure(sun.get_component_by_class(ue.DirectionalLightComponent),mobility=ue.ComponentMobility.MOVABLE,intensity=moon[0]*math.pi*WHITE,light_color=colour(moon[1]),atmosphere_sun_light=False,cast_shadows=False,volumetric_scattering_intensity=.15,light_source_angle=.6)
    configure(ensure(ue.SkyLight,'Octane_Sky').get_component_by_class(ue.SkyLightComponent),mobility=ue.ComponentMobility.MOVABLE,real_time_capture=True,intensity=ambient)
    fog=ensure(ue.ExponentialHeightFog,'Octane_Fog');fog.set_actor_location(ue.Vector(0,0,0),False,False);g=glow[0]*WHITE
    configure(fog.get_component_by_class(ue.ExponentialHeightFogComponent),fog_density=haze,fog_height_falloff=.09,fog_max_opacity=.92,start_distance=0.,fog_cutoff_distance=600000.,fog_inscattering_luminance=ue.LinearColor(*(g*v for v in glow[1]),1.),
        enable_volumetric_fog=True,volumetric_fog_scattering_distribution=.55,volumetric_fog_extinction_scale=1.,volumetric_fog_distance=12000.,volumetric_fog_albedo=ue.Color(r=235,g=238,b=245,a=255))
    lens();lamps(key)
    if not LEVELS.save_current_level():raise RuntimeError('Could not save the night level')
    ue.log(f'OCTANE_NIGHT_OK {key}')

def lens():
    """Unbound volume. The game cameras override exposure, bloom size and vignette, so those only count once they stop doing so."""
    volume=ensure(ue.PostProcessVolume,'Octane_NightLens');volume.set_editor_property('unbound',True);s=volume.get_editor_property('settings')
    for name,value in dict(auto_exposure_method=ue.AutoExposureMethod.AEM_MANUAL,auto_exposure_apply_physical_camera_exposure=True,camera_iso=100.,camera_shutter_speed=250.,depth_of_field_fstop=8.,auto_exposure_bias=.8,bloom_intensity=.6,bloom_threshold=-1.,lens_flare_intensity=0.,
        film_toe=.52,film_slope=.90,color_saturation=ue.Vector4(1.06,1.06,1.06,1.),lumen_scene_lighting_quality=1.,lumen_scene_detail=1.,lumen_max_trace_distance=20000.).items():
        s.set_editor_property('override_'+name,True);s.set_editor_property(name,value)
    volume.set_editor_property('settings',s)
