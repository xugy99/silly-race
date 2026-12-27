"""Small builder for UE material graphs, so each surface reads as a few samples plus one HLSL expression."""
import unreal as ue

E=ue.EditorAssetLibrary;ML=ue.MaterialEditingLibrary;TOOLS=ue.AssetToolsHelpers.get_asset_tools()
TARGET='/Game/Generated/NativeMaterials';TEXTURES='/Game/Generated/Textures'
OUT={1:ue.CustomMaterialOutputType.CMOT_FLOAT1,2:ue.CustomMaterialOutputType.CMOT_FLOAT2,3:ue.CustomMaterialOutputType.CMOT_FLOAT3,4:ue.CustomMaterialOutputType.CMOT_FLOAT4}
SAMPLER={'color':ue.MaterialSamplerType.SAMPLERTYPE_COLOR,'normal':ue.MaterialSamplerType.SAMPLERTYPE_NORMAL,'mask':ue.MaterialSamplerType.SAMPLERTYPE_MASKS,'linear':ue.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR}
PIN={name:getattr(ue.MaterialProperty,'MP_'+tag) for name,tag in dict(base='BASE_COLOR',metal='METALLIC',spec='SPECULAR',rough='ROUGHNESS',emissive='EMISSIVE_COLOR',normal='NORMAL',mask='OPACITY_MASK',subsurface='SUBSURFACE_COLOR',coat='CUSTOM_DATA0',coat_rough='CUSTOM_DATA1',opacity='OPACITY').items()}

def required(path):
    asset=E.load_asset(path)
    if asset is None:raise RuntimeError('Missing asset '+path)
    return asset
def texture(name):return required(f'{TEXTURES}/{name}')

class Graph:
    def __init__(self,name,shading='DEFAULT_LIT',masked=False,two_sided=False,translucent=False):
        # A name such as 'cape/M_Ground' keeps one course's materials in their own folder.
        path=f'{TARGET}/{name}';folder,leaf=path.rsplit('/',1);self.path=path;self.y=-900
        self.mat=E.load_asset(path) if E.does_asset_exist(path) else TOOLS.create_asset(leaf,folder,ue.Material,ue.MaterialFactoryNew())
        ML.delete_all_material_expressions(self.mat)
        for key,value in (('blend_mode',ue.BlendMode.BLEND_TRANSLUCENT if translucent else ue.BlendMode.BLEND_MASKED if masked else ue.BlendMode.BLEND_OPAQUE),('two_sided',two_sided),('shading_model',getattr(ue.MaterialShadingModel,'MSM_'+shading))):self.mat.set_editor_property(key,value)
        if translucent:self.mat.set_editor_property('translucency_lighting_mode',ue.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
        if masked:self.mat.set_editor_property('opacity_mask_clip_value',.36)
    def node(self,kind,**properties):
        self.y+=70;n=ML.create_material_expression(self.mat,getattr(ue,'MaterialExpression'+kind),-900,self.y)
        for k,v in properties.items():n.set_editor_property(k,v)
        return n
    def link(self,source,target,pin):
        node,out=source if isinstance(source,tuple) else (source,'')
        if not ML.connect_material_expressions(node,out,target,pin):raise RuntimeError(f'{self.path}: cannot link pin {pin!r}')
    def number(self,v):return self.node('Constant',r=v)
    def uv(self,channel=0,u=1.,v=1.):return self.node('TextureCoordinate',coordinate_index=channel,u_tiling=u,v_tiling=v)
    def world(self,axes,metres):
        """World-planar coordinates; precise at any distance from the origin, unlike packed mesh UVs."""
        mask=self.node('ComponentMask',**{c:c in axes for c in 'rgba'});self.link(self.node('WorldPosition'),mask,'')
        scale=self.node('Multiply',const_b=.01/metres);self.link(mask,scale,'A');return scale
    def sample(self,asset,uv,kind='color'):
        n=self.node('TextureSample',texture=asset,sampler_type=SAMPLER[kind],sampler_source=ue.SamplerSourceMode.SSM_WRAP_WORLD_GROUP_SETTINGS)
        if uv is not None:self.link(uv,n,'UVs')
        return n
    def custom(self,size,code,**inputs):
        pins=[]
        for name in inputs:
            pin=ue.CustomInput();pin.set_editor_property('input_name',name);pins.append(pin)
        n=self.node('Custom',code=code,output_type=OUT[size],inputs=pins)
        for name,source in inputs.items():self.link(source,n,name)
        return n
    def channels(self,source,axes):
        m=self.node('ComponentMask',**{c:c in axes for c in 'rgba'});self.link(source,m,'');return m
    def out(self,**pins):
        for name,source in pins.items():
            if isinstance(source,(int,float)):source=self.number(float(source))
            node,output=source if isinstance(source,tuple) else (source,'')
            if not ML.connect_material_property(node,output,PIN[name]):raise RuntimeError(f'{self.path}: cannot connect {name}')
    def done(self,*usages):
        for u in usages:ML.set_base_material_usage(self.mat,getattr(ue.MaterialUsage,'MATUSAGE_'+u),True)
        ML.recompile_material(self.mat)
        if not E.save_asset(self.path,only_if_is_dirty=False):raise RuntimeError('Could not save '+self.path)
        return self.mat

def import_textures(folder,entries):
    """entries: name -> (file, kind, flip_green). Colour maps are sRGB, everything else linear."""
    from ue_assets import digest,fresh,remember
    stamp={f'texture {n}':digest(folder/f)+f'{k}{int(g)}' for n,(f,k,g) in entries.items()}
    entries={n:v for n,v in entries.items() if not (fresh(f'texture {n}',stamp[f'texture {n}']) and E.does_asset_exist(f'{TEXTURES}/{n}'))};tasks=[]
    if not entries:return
    for name,(file,_,_) in entries.items():
        t=ue.AssetImportTask()
        for k,v in dict(filename=str(folder/file),destination_path=TEXTURES,destination_name=name,automated=True,replace_existing=True,save=True).items():t.set_editor_property(k,v)
        tasks.append(t)
    TOOLS.import_asset_tasks(tasks);C=ue.TextureCompressionSettings
    for name,(_,kind,flip) in entries.items():
        t=texture(name);t.set_editor_property('srgb',kind=='color');t.set_editor_property('compression_settings',{'color':C.TC_DEFAULT,'normal':C.TC_NORMALMAP,'mask':C.TC_MASKS}[kind]);t.set_editor_property('flip_green_channel',flip)
        if not E.save_asset(f'{TEXTURES}/{name}',only_if_is_dirty=False):raise RuntimeError('Could not save texture '+name)
    remember({k:v for k,v in stamp.items() if k[8:] in entries})
