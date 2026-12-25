"""Native material overrides, reusable after first GLB import or for a material-only iteration."""
import unreal as ue

E=ue.EditorAssetLibrary
ML=ue.MaterialEditingLibrary
TOOLS=ue.AssetToolsHelpers.get_asset_tools()
TARGET='/Game/Generated/NativeMaterials'
WORLD='/Game/Generated/World/Lakeside/Textures/'

def required(path):
    obj=E.load_asset(path)
    if obj is None: raise RuntimeError('Missing material input '+path)
    return obj

def usage(mat, name):
    flag=getattr(ue.MaterialUsage,name)
    if isinstance(mat,ue.MaterialInstanceConstant):
        ML.set_material_usage_override(mat,flag,True,True)
    elif isinstance(mat,ue.Material):
        ML.set_base_material_usage(mat,flag,True)
    else: raise TypeError(str(mat))
    if not ML.has_material_usage(mat,flag): raise RuntimeError(f'{mat.get_name()} missing {name}')
    E.save_asset(mat.get_path_name())

def material(name,base,rough,spec,normal=None,masked=False,instanced=False,nanite=False,uv_window=None,two_sided=False,world_uv=None):
    path=TARGET+'/'+name
    mat=E.load_asset(path) if E.does_asset_exist(path) else None
    if not mat: mat=TOOLS.create_asset(name,TARGET,ue.Material,ue.MaterialFactoryNew())
    ML.delete_all_material_expressions(mat)
    mat.set_editor_property('blend_mode',ue.BlendMode.BLEND_MASKED if masked else ue.BlendMode.BLEND_OPAQUE)
    mat.set_editor_property('two_sided',masked or two_sided)
    if masked: mat.set_editor_property('opacity_mask_clip_value',.45)
    def const(val,prop,y):
        n=ML.create_material_expression(mat,ue.MaterialExpressionConstant,-350,y);n.set_editor_property('r',val)
        ML.connect_material_property(n,'',prop)
    def texture(tex,typ,y):
        n=ML.create_material_expression(mat,ue.MaterialExpressionTextureSample,-350,y);n.set_editor_property('texture',tex);n.set_editor_property('sampler_type',typ);return n
    n=texture(base,ue.MaterialSamplerType.SAMPLERTYPE_COLOR,-400)
    ML.connect_material_property(n,'RGB',ue.MaterialProperty.MP_BASE_COLOR)
    if uv_window:
        # Sample only the chosen region of the photo: no baked sky or lake pixels on 3D mountains.
        scale,offset=uv_window
        if world_uv:
            # Project in metric world XY, not the stretched radial mesh UVs. Fractional repeats remain inside the photo's valid forest band.
            world=ML.create_material_expression(mat,ue.MaterialExpressionWorldPosition,-1450,-400)
            mask=ML.create_material_expression(mat,ue.MaterialExpressionComponentMask,-1230,-400)
            mask.set_editor_property('r',True);mask.set_editor_property('g',True);mask.set_editor_property('b',False);mask.set_editor_property('a',False)
            ML.connect_material_expressions(world,'',mask,'Input')
            repeat=ML.create_material_expression(mat,ue.MaterialExpressionConstant2Vector,-1450,-240)
            repeat.set_editor_property('r',1/world_uv[0]);repeat.set_editor_property('g',1/world_uv[1])
            projected=ML.create_material_expression(mat,ue.MaterialExpressionMultiply,-1050,-400)
            ML.connect_material_expressions(mask,'',projected,'A');ML.connect_material_expressions(repeat,'',projected,'B')
            frac=ML.create_material_expression(mat,ue.MaterialExpressionFrac,-850,-400)
            ML.connect_material_expressions(projected,'',frac,'Input')
            crop=ML.create_material_expression(mat,ue.MaterialExpressionConstant2Vector,-1050,-240)
            crop.set_editor_property('r',scale[0]);crop.set_editor_property('g',scale[1])
            uv=ML.create_material_expression(mat,ue.MaterialExpressionMultiply,-675,-400)
            ML.connect_material_expressions(frac,'',uv,'A');ML.connect_material_expressions(crop,'',uv,'B')
        else:
            uv=ML.create_material_expression(mat,ue.MaterialExpressionTextureCoordinate,-950,-400)
            uv.set_editor_property('u_tiling',scale[0]);uv.set_editor_property('v_tiling',scale[1])
        bias=ML.create_material_expression(mat,ue.MaterialExpressionConstant2Vector,-950,-230)
        bias.set_editor_property('r',offset[0]);bias.set_editor_property('g',offset[1])
        add=ML.create_material_expression(mat,ue.MaterialExpressionAdd,-675,-400)
        ML.connect_material_expressions(uv,'',add,'A');ML.connect_material_expressions(bias,'',add,'B')
        ML.connect_material_expressions(add,'',n,'UVs')
    if masked: ML.connect_material_property(n,'A',ue.MaterialProperty.MP_OPACITY_MASK)
    const(rough,ue.MaterialProperty.MP_ROUGHNESS,-60)
    const(0,ue.MaterialProperty.MP_METALLIC,40)
    const(spec,ue.MaterialProperty.MP_SPECULAR,140)
    if normal:
        n=texture(normal,ue.MaterialSamplerType.SAMPLERTYPE_NORMAL,240)
        ML.connect_material_property(n,'RGB',ue.MaterialProperty.MP_NORMAL)
    if instanced: usage(mat,'MATUSAGE_INSTANCED_STATIC_MESHES')
    if nanite: usage(mat,'MATUSAGE_NANITE')
    ML.recompile_material(mat);E.save_asset(mat.get_path_name())
    return mat

def mesh_materials(mesh):
    return [(i,slot.get_editor_property('material_interface')) for i,slot in enumerate(mesh.get_editor_property('static_materials'))]

def disable_nanite(mesh):
    settings=mesh.get_editor_property('nanite_settings');settings.set_editor_property('enabled',False);mesh.set_editor_property('nanite_settings',settings)

def apply(world,car):
    # The Interchange material parent did not compile a valid HISM masked shader on Metal.
    # Make the alpha-test explicit instead of depending on a glTF parent material.
    seen=set()
    for i in range(3):
        pine=world[f'Pine{i}'];disable_nanite(pine)
        canopy=material(f'M_Pine{i}',required(WORLD+f'pine{i}'),.96,.18,masked=True,instanced=True)
        for slot,mat in mesh_materials(pine):
            name=mat.get_name()
            if name.startswith('PhotoCanopy') or name.startswith('M_Pine'):
                pine.set_material(slot,canopy)
            elif mat.get_path_name() not in seen:
                usage(mat,'MATUSAGE_INSTANCED_STATIC_MESHES');seen.add(mat.get_path_name())
        E.save_asset(pine.get_path_name(),only_if_is_dirty=False)
    sw=world['SteeringWheel'];disable_nanite(sw);E.save_asset(sw.get_path_name(),only_if_is_dirty=False)
    road=world['RaceRoad']
    asphalt=material('M_DryAsphalt',required(WORLD+'tarmac'),.96,.21,normal=required(WORLD+'asphalt-nor_gl'),nanite=True)
    for slot,mat in mesh_materials(road):
        if mat.get_name() in ('Asphalt','M_DryAsphalt'):road.set_material(slot,asphalt)
    E.save_asset(road.get_path_name(),only_if_is_dirty=False)
    # Use original tire artwork rather than replacing the manufacturer's sidewall.
    tire_mats={}
    for mesh in car.values():
        for slot,mat in mesh_materials(mesh):
            n=mat.get_name()
            if n not in ('front_tire','rear_tire','M_front_tire','M_rear_tire'):continue
            if n.startswith('M_'):continue
            if n not in tire_mats:
                if not isinstance(mat,ue.MaterialInstanceConstant):
                    ue.log_warning(f'OCTANE_TIRE_MATERIAL_SKIPPED {n}: not an instance');continue
                names=ML.get_texture_parameter_names(mat)
                ue.log(f'OCTANE_TIRE_TEXTURES {n}: {names}')
                base=next((ML.get_material_instance_texture_parameter_value(mat,k) for k in names if 'basecolor' in str(k).lower().replace('_','').replace(' ','') or 'diffuse' in str(k).lower()),None)
                if base is None:
                    ue.log_warning(f'OCTANE_TIRE_MATERIAL_SKIPPED {n}: no base color');continue
                tire_mats[n]=material('M_'+n,base,.91,.21)
            mesh.set_material(slot,tire_mats[n]);E.save_asset(mesh.get_path_name(),only_if_is_dirty=False)
    ue.log('OCTANE_NATIVE_MATERIALS_OK')

if __name__=='__main__':
    world={n:required('/Game/Generated/World/'+n) for n in ('Pine0','Pine1','Pine2','RaceRoad','SteeringWheel')}
    car={n:required('/Game/Generated/Car/'+n) for n in ('McLarenBody','WheelFL','WheelFR','WheelRL','WheelRR')}
    apply(world,car)
