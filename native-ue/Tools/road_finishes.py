"""Surface changes for the three road cars. Keep the imported meshes and rig intact."""
import unreal as ue
from shader_graph import Graph

CARS=('mazda6','polo2009','golf')

def contact():
    # The shallow DBuffer decal follows slopes and kerbs. No plane can
    # poke through the road and the projection cuts out during a jump.
    g=Graph('cars/M_RoadContact',translucent=True)
    g.mat.set_editor_property('material_domain',ue.MaterialDomain.MD_DEFERRED_DECAL)
    g.out(base=0.,rough=.92,spec=.03,opacity=g.custom(1,'''
float2 p=abs(2*UV-1);
float2 d=max(p-float2(.39,.50),0)*float2(1.76,2.1);
float body=1-smoothstep(.14,1.,length(d));
float2 wheel=(p-Hubs)*float2(5.7,8.);
return max(.70*body,.94*(1-smoothstep(.26,1.,length(wheel))));''',
        UV=g.uv(),Hubs=g.channels(g.node('VectorParameter',parameter_name='Hubs',default_value=ue.LinearColor(.58,.53,0.,1.)),'rg')))
    g.done()

def enamel(g,spec,maps):
    from car_finishes import _colour,repaint
    c=_colour(g,spec,maps)
    if spec.get('repaint') is not None:c=repaint(g,spec['repaint'],c)
    # Mica flops darker at an angle. Keep the second, sharper reflection on
    # the coat. Subpixel white-noise flakes alias badly in a moving TSR view.
    g.out(base=g.custom(3,'''
float facing=saturate(dot(N,V));
float roll=smoothstep(-.48,.28,N.z);
return C*lerp(.68,1.,roll)*lerp(.63,1.04,facing);''',
        C=c,N=g.node('PixelNormalWS'),V=g.node('CameraVectorWS')),
        rough=.265,metal=spec['metal'],spec=.5,coat=1.,coat_rough=.085)

def optic(g,spec,maps):
    from car_finishes import surface
    surface(g,spec,maps)
    # The concave housings are smaller than the Lumen scene representation.
    # Return a little fill on the facets, with a separate switched beam.
    k=g.node('ScalarParameter',parameter_name='LowBeam',default_value=0.)
    # The inner bowls are the high beams. Use the original 9N3 centres from
    # polo2009-light-art.js. Mesh-local UE coordinates here are in cm.
    if spec.get('halogen'):
        k=g.custom(1,'return K*smoothstep(52.,56.,abs(P.y));',K=k,P=g.node('LocalPosition'))
    light=g.custom(3,f'''
float3 r=reflect(-V,N);
float facet=.14+.86*smoothstep(-.18,.64,r.z);
float ribs=.5+.5*cos(50.*r.y+9.*r.z);
facet*=lerp(.58,1.28,ribs);
float glint=pow(saturate(dot(N,V)),16.);
return {spec['fill']}*facet+{spec['beam']}*(.32+.68*glint)*K*float3({spec['tint']});''',
        V=g.node('CameraVectorWS'),N=g.node('PixelNormalWS'),K=k)
    exposed=g.node('EyeAdaptationInverse');g.link(light,exposed,'');g.out(emissive=exposed)

def cover(g):
    # A little light scatters inside the clear cover, strongest over the
    # working bulb. The unlit lens retains the same transmission and gloss.
    k=g.node('ScalarParameter',parameter_name='LowBeam',default_value=0.)
    scatter=g.custom(3,'''
float2 q=(float2(abs(P.y),P.z)-float2(62.9,70.4))/float2(7.5,6.4);
float r2=dot(q,q);
return float3(1.,.82,.59)*K*(.52*exp2(-1.5*r2)+.04*exp2(-.42*r2));''',
                     K=k,P=g.node('LocalPosition'))
    exposed=g.node('EyeAdaptationInverse');g.link(scatter,exposed,'')
    g.out(emissive=exposed)

def tune(key,name,s):
    """Return whether this slot needs rebuilding in a surfaces-only import."""
    if key not in CARS:return False
    if s['finish']=='paint':
        s.update(finish='enamel',metal=.22 if key=='golf' else .64,
                 color={'mazda6':(.425,.439,.456),'polo2009':(.45,.463,.48),'golf':(.57,.59,.60)}[key])
    elif name in ('Window_out','Actual_clear_slight_neutral_tinted_windows','Glass','RearGlass','Windscreen'):
        s.update(color=(.016,.031,.038),rough=.035,two_sided=True,reflect=(.65,2.6),
                 opacity={'RearGlass':.55,'Windscreen':.27,'Window_out':.355}.get(name,.37))
    elif name in ('Polo_OEM_clear_main_headlamp_polycarbonate_lens_out','Lens','LampGlass','LampBlock'):
        s.update(rough=.04,opacity=.065,color=(.035,.045,.052))
    elif name=='Polo_OEM_red_optical_rear_lens_out':
        s.update(color=(.24,.002,.004),rough=.045,opacity=.34)
    elif name in ('Lamp','Light','Polo_headlamp_faceted_polished_aluminium_reflect_out',
                  'Polo_real_halogen_bulb_metal_and_filament_out','Polo_optical_bright_reflector_perimeter_out',
                  'DayLight','Projector'):
        fill,beam={'Lamp':(.07,.48),'Light':(.075,6.4),'DayLight':(.08,7.5),'Projector':(.06,9.2),
                   'Polo_real_halogen_bulb_metal_and_filament_out':(.12,14.),
                   'Polo_optical_bright_reflector_perimeter_out':(.18,0.)}.get(name,(.16,2.1))
        s.update(finish='optic',halogen=key=='polo2009',metal=.62,rough=.175,fill=fill,beam=beam,
                 tint='1.,.79,.53' if key=='polo2009' else '1.,.94,.86' if key=='mazda6' else '.91,.965,1.')
    elif name.startswith(('web_ffffff_36_58','web_b1b3b3_26_67')) or name=='Alloy':
        s.update(finish='surface',color=(.58,.59,.60),metal=.68,rough=.29,coat=.85,coat_rough=.155)
    elif name in ('Chrome','Polished_metallic_chrome','Polo_normal_trim_silver_satin_optical_housing_out') or name.startswith('Polo_China_factory_neutral_polished'):
        s.update(finish='surface',metal=.86,rough=.19,coat=.65,coat_rough=.09,
                 color=(.64,.655,.68) if 'housing' not in name else (.275,.286,.30))
    elif name=='Tyre' and key=='mazda6':
        s.update(color=(.48,.5,.52),rough=.72)
    elif name=='RedTrim' and key=='golf':
        s.update(color=(.57,.004,.006),rough=.25)
    else:return False
    return True
