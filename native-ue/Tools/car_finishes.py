"""Unreal surfaces for the finishes declared in Tools/cars/kit.py. One material per slot, built from the car's GLB."""
import json
from pathlib import Path
import unreal as ue
import road_finishes
from prepare_car import read_glb
from shader_graph import Graph,import_textures,texture

# Slots that follow the paint chosen in the garage. () repaints the whole slot; a colour repaints only that hue of a livery.
PAPAYA=(1.,.216,.001)
REPAINT={'mclaren':{**{n:PAPAYA for n in ('cam_tbone_misc','drs_puller','front_wing','front_wing_c','headrest','main_body','mirror','rear_wing','front_wheel_cover','rear_wheel_cover','front_wheel_windlet_out','halo_out')},'web_e16509_26_18':()},
    'f1':{'Red':()},'ferrari':{'Red':()},'golf':{'Paint':()},'puma':{'Puma_livery':(0.,.06,.2)},'skoda':{'skoda_livery':(.024,.523,.051)},
    'polo':{'polo_livery':(0.,.02,.15)},'comet':{'Red':()},'manta':{'Blue':()},'duck':{'Blue':(),'Frame':()},'pelican':{'Teal':(),'OutPaint':()}}

KIND={'base':'color','normal':'normal','mask':'mask','glow':'color'}

def _picture(key,name,role,file):
    """Texture asset of a slot. Cars from the web game share one asset between the slots that use the same picture."""
    return f"{key}_{Path(file).stem if Path(file).parent.name=='web_art' else name}_{role}"
def _maps(g,key,name,spec):
    """Samples of the slot's own textures, or None for each role it does not have."""
    return {role:(g.sample(texture(_picture(key,name,role,spec['maps'][role])),g.uv(0),KIND[role]),'RGB') if role in spec['maps'] else None for role in KIND}
def _colour(g,spec,maps):
    base=g.node('Constant3Vector',constant=ue.LinearColor(*spec['color'],1.));return maps['base'] or base
def _surface(g,spec,maps,metal=None):
    """Roughness and metalness, from the mask map when there is one; the factor scales the map."""
    if maps['mask']:g.out(rough=g.custom(1,f"return clamp(M.g*{spec['rough']*2:.3f},.03,1);",M=maps['mask']),metal=g.channels(maps['mask'],'b') if metal is None else metal)
    else:g.out(rough=spec['rough'],metal=spec['metal'] if metal is None else metal)
    if maps['normal']:g.out(normal=maps['normal'])

def repaint(g,key,c):
    """Lets the garage change the colour. Paint.rgb is the new colour and Paint.a switches it on."""
    new=g.node('VectorParameter',parameter_name='Paint',default_value=ue.LinearColor(0.,0.,0.,0.));tone=(new,'RGB'),(new,'A')
    if not key:return g.custom(3,'return lerp(C,P,A);',C=c,P=tone[0],A=tone[1])
    return g.custom(3,f'''float3 k=float3({key[0]:.4f},{key[1]:.4f},{key[2]:.4f});float m=max(C.r,max(C.g,C.b));
float same=smoothstep(.93,.985,dot(normalize(C+1e-5),normalize(k)))*smoothstep(.02,.07,m);return lerp(C,P*min(1.3,m/{max(key):.4f}),same*A);''',C=c,P=tone[0],A=tone[1])

def bare_carbon(g,spec,c,flake):
    """carbon_dark=True: near-black texels of a painted sheet are bare lacquered twill instead of black paint."""
    paint=g.custom(1,'return smoothstep(.008,.03,max(C.r,max(C.g,C.b)));',C=c)
    weave=g.custom(1,'''float3 p=P/.2;float3 n=abs(N);float2 q=n.z>max(n.x,n.y)?p.xy:(n.y>n.x?p.xz:p.yz);float2 f=frac(q*.25)*4;
float twill=step(1.999,fmod(floor(f.x)+floor(f.y),4.));return lerp(.5,twill,saturate(1-D/260.));''',P=g.node('LocalPosition'),N=g.node('VertexNormalWS'),D=g.node('PixelDepth'))
    g.out(base=g.custom(3,'return lerp(lerp(.005,.018,W)*float3(1.,1.02,1.06),C,T);',W=weave,C=c,T=paint),metal=g.custom(1,f'return {.35*flake:.3f}*T;',T=paint),rough=g.custom(1,f"return lerp(lerp(.36,.52,W),{max(.28,spec['rough']):.3f},T);",W=weave,T=paint),spec=g.custom(1,'return lerp(.16,.5,T);',T=paint),coat=g.custom(1,'return lerp(.45,1.,T);',T=paint),coat_rough=g.custom(1,'return lerp(.12,.05,T);',T=paint))

def paint(g,spec,maps):
    """Base coat with fine metal flakes under a clear lacquer with slight orange peel."""
    flake=spec.get('flake',.25);local=g.node('LocalPosition');c=_colour(g,spec,maps)
    if spec.get('repaint') is not None:c=repaint(g,spec['repaint'],c)
    n=g.sample(texture('SurfaceNoise'),g.uv(0,37.,37.),'mask')
    g.out(base=g.custom(3,f'''float3 q=floor(P/.035);float h=frac(sin(dot(q,float3(12.99,78.23,37.72)))*43758.55);
float fade=saturate(1-D/420.);float grazing=1-saturate(dot(V,N));float spark=smoothstep(.93,1.,h)*fade*{flake:.3f};
return C*lerp(1.12,.72,grazing*grazing)+C*spark*1.8+spark*.05;''',P=local,D=g.node('PixelDepth'),V=g.node('CameraVectorWS'),N=g.node('PixelNormalWS'),C=c),metal=.35*flake+(spec['metal'] if spec['metal']<1 else .6),rough=max(.28,spec['rough']),spec=.5,coat=1.,
        coat_rough=g.custom(1,'return .035+.05*M.g*M.r;',M=(n,'RGB')))
    if spec.get('sparkle'):                                                # optional: clumped flakes of uneven brightness under a sharper lacquer
        g.out(base=g.custom(3,f'''float3 a=floor(P/.028),b=floor(P/.061);float h=frac(sin(dot(a,float3(12.99,78.23,37.72)))*43758.55),t=frac(sin(dot(b,float3(39.35,11.14,83.16)))*24634.63);
float fade=saturate(1-D/420.);float grazing=1-saturate(dot(V,N));float spark=smoothstep(.90,1.,h)*fade*{flake:.3f}*lerp(.35,1.65,M.r);
return C*lerp(1.16,.62,grazing*grazing)*lerp(1.,lerp(.86,1.14,t),fade*{spec['sparkle']:.2f})+C*spark*2.4;''',P=local,D=g.node('PixelDepth'),V=g.node('CameraVectorWS'),N=g.node('PixelNormalWS'),C=c,M=(n,'RGB')),coat_rough=g.custom(1,'return .016+.02*M.g*M.r;',M=(n,'RGB')))
    if maps['mask']:                                                       # dust and mud: rougher, and no lacquer shine
        dust=g.custom(1,f"return saturate((M.g-{max(.28,spec['rough']):.3f})*2.2);",M=maps['mask']);g.out(rough=g.custom(1,f"return max({max(.28,spec['rough']):.3f},M.g);",M=maps['mask']),coat=g.custom(1,'return 1-.92*D;',D=dust))
    if maps['normal']:g.out(normal=maps['normal'])
    if spec.get('carbon_dark'):bare_carbon(g,spec,c,flake)

def carbon(g,spec,maps):
    """Two-by-two twill under lacquer, projected from the car so it needs no unwrapping."""
    cell=spec.get('weave_mm',2.)/10
    weave=g.custom(1,f'''float3 p=P/{cell:.3f};float3 n=abs(N);float2 q=n.z>max(n.x,n.y)?p.xy:(n.y>n.x?p.xz:p.yz);float2 f=frac(q*.25)*4;
float twill=step(1.999,fmod(floor(f.x)+floor(f.y),4.));return lerp(.5,twill,saturate(1-D/260.));''',P=g.node('LocalPosition'),N=g.node('VertexNormalWS'),D=g.node('PixelDepth'))
    gloss=1. if spec['rough']<.5 else .25
    g.out(base=g.custom(3,'return lerp(.012,.024,W)*float3(1.,1.02,1.06);',W=weave),metal=0.,spec=.5,rough=g.custom(1,'return lerp(.36,.52,W);',W=weave),coat=gloss,coat_rough=.07 if gloss==1 else .4)
    if spec.get('dry'):g.out(spec=.22,rough=.68,coat=0.)                    # optional: no lacquer, so a low sun leaves it dark

def metal(g,spec,maps):
    _surface(g,spec,maps,None if maps['mask'] else max(.85,spec['metal']));g.out(base=_colour(g,spec,maps),spec=.5)
def chrome(g,spec,maps):g.out(base=_colour(g,spec,maps),metal=1.,rough=min(.12,spec['rough']),spec=.5)

def grain(g,size,depth):
    """Fine moulded or stitched relief from the shared noise, faded out with distance."""
    n=g.sample(texture('SurfaceNoise'),g.uv(0,1/size,1/size),'mask')
    return g.custom(3,f'float k={depth:.3f}*saturate(1-D/220.);return normalize(float3((M.r-.5)*k,(M.g-.5)*k,1));',M=(n,'RGB'),D=g.node('PixelDepth'))
def soft(depth,size,spec_level,sheen=0.):
    def build(g,spec,maps):
        _surface(g,spec,maps,0.);c=_colour(g,spec,maps)
        if not maps['normal']:g.out(normal=grain(g,size,depth))
        if sheen:c=g.custom(3,f'float e=pow(1-saturate(dot(V,N)),3);return C*(1+{sheen:.2f}*e);',C=c,V=g.node('CameraVectorWS'),N=g.node('PixelNormalWS'))
        g.out(base=c,spec=spec_level)
    return build
def lamp(g,spec,maps):
    """Lens and light source. Glow is a parameter so brake and head lamps can switch in the game."""
    glow=g.node('ScalarParameter',parameter_name='Glow',default_value=float(spec['glow']));_surface(g,spec,maps,0.);c=_colour(g,spec,maps)
    g.out(base=g.custom(3,'return C*.5;',C=c),spec=.5,emissive=g.custom(3,'return C*K*400;',C=c,K=glow))
def display(g,spec,maps):
    """Lit screen or dial. Its light follows the camera exposure, so it reads the same in sun and at night, as with an automatic dimmer."""
    c=_colour(g,spec,maps);light=g.custom(3,f"return C*{1.6*(spec['glow'] or 1.)**.35:.3f};",C=c);shown=g.node('EyeAdaptationInverse');g.link(light,shown,'')
    g.out(base=0.,rough=.18,spec=.5,emissive=shown)
def glass(g,spec,maps):
    """Thin tinted window: clear head on, mirror-like at grazing angles. Optional reflect=(strength, power) shows more sky at an angle."""
    strength,power=spec.get('reflect',(.55,4))
    g.out(base=_colour(g,spec,maps),metal=0.,rough=max(.015,min(.12,spec['rough'])),spec=1. if spec.get('reflect') else .5,opacity=g.custom(1,f"float e=pow(1-abs(dot(V,N)),{power});return saturate({spec['opacity']:.3f}+{strength}*e);",V=g.node('CameraVectorWS'),N=g.node('PixelNormalWS')))

def vinyl(g,spec,maps):
    """Soft moulded rubber or skin: light bleeds through the surface, under a smooth skin with a faint mould grain."""
    _surface(g,spec,maps,0.);c=_colour(g,spec,maps)
    if not maps['normal']:g.out(normal=grain(g,.35,.05))
    g.out(base=g.custom(3,'return C*.80;',C=c),spec=.5,subsurface=g.custom(3,'return C*float3(.62,.34,.22);',C=c),opacity=.62)

def surface(g,spec,maps):
    """The plain material model of the web game: colour times picture, own roughness and metalness, clear lacquer, light and cut-out edges.
    shade reads the vertex colours of the web car from the second and third UV set; tile gives a picture its own scale and offset."""
    def own(role):
        if role not in spec['maps']:return None
        u,v,u0,v0=spec.get('tile',{}).get(role,(1,1,0,0));uv=g.uv(0) if (u,v,u0,v0)==(1,1,0,0) else g.custom(2,f'return T*float2({u},{v})+float2({u0},{v0});',T=g.uv(0))
        return g.sample(maps[role][0].get_editor_property('texture'),uv,KIND[role])
    base,normal,mask,glow=(own(r) for r in('base','normal','mask','glow'));r,m,b=spec['color'];c=g.node('Constant3Vector',constant=ue.LinearColor(r,m,b,1.))
    if base:c=g.custom(3,'return C*T;',C=c,T=(base,'RGB'))
    if spec.get('shade'):c=g.custom(3,'return C*float3(A,B.x);',C=c,A=g.uv(1),B=g.uv(2))
    if spec.get('repaint') is not None:c=repaint(g,spec['repaint'],c)
    g.out(base=c,spec=spec.get('spec',.5))
    if mask:g.out(rough=g.channels((mask,'RGB'),'g'),metal=g.channels((mask,'RGB'),'b'))
    else:g.out(rough=max(.03,spec['rough']),metal=spec['metal'])
    if normal:
        x,y=spec.get('normal_scale',(1,1));g.out(normal=g.custom(3,f'return normalize(float3(N.x*{x:.4f},N.y*{y:.4f},max(N.z,.05)));',N=(normal,'RGB')))
    if spec.get('coat'):g.out(coat=min(1.,spec['coat']),coat_rough=max(.02,spec.get('coat_rough',0.)))
    if any(spec.get('emissive',())):                                         # screen brightness, as in the web game, at any exposure
        light=g.node('Constant3Vector',constant=ue.LinearColor(*spec['emissive'],1.));shown=g.node('EyeAdaptationInverse');g.link(g.custom(3,'return C*T;',C=light,T=(glow,'RGB')) if glow else light,shown,'');g.out(emissive=shown)
    if spec.get('cutout'):g.out(mask=g.custom(1,f"return A-{spec['cutout']:.3f}+.36;",A=(base,'A')))
    if spec.get('blend'):g.out(opacity=g.custom(1,f"return A*{spec['opacity']:.3f};",A=(base,'A')) if base else spec['opacity'])

BUILD={'enamel':(road_finishes.enamel,'CLEAR_COAT'),'optic':(road_finishes.optic,'DEFAULT_LIT'),'surface':(surface,'DEFAULT_LIT'),'paint':(paint,'CLEAR_COAT'),'carbon':(carbon,'CLEAR_COAT'),'metal':(metal,'DEFAULT_LIT'),'chrome':(chrome,'DEFAULT_LIT'),'glass':(glass,'DEFAULT_LIT'),'lamp':(lamp,'DEFAULT_LIT'),'display':(display,'DEFAULT_LIT'),'vinyl':(vinyl,'SUBSURFACE'),
    'rubber':(soft(.35,.05,.32),'DEFAULT_LIT'),'plastic':(soft(.22,.02,.42),'DEFAULT_LIT'),'leather':(soft(.55,.06,.42),'DEFAULT_LIT'),'fabric':(soft(.8,.012,.2,1.4),'DEFAULT_LIT')}

def surfaces(key:str,glb:Path,*,road_only=False)->dict:
    """slot name -> material asset for every material in the car file."""
    result={}
    if key=='mazda6':road_finishes.contact()
    for m in read_glb(glb)[0]['materials']:
        name=m['name'];spec={**json.loads(m['extras']['octane']),'repaint':REPAINT.get(key,{}).get(name)};safe=''.join(c if c.isalnum() else '_' for c in name)
        if not road_finishes.tune(key,name,spec) and road_only:continue
        for role,file in spec['maps'].items():import_textures(Path(file).parent,{_picture(key,safe,role,file):(Path(file).name,KIND[role],role=='normal')})
        build,shading=BUILD[spec['finish']];shading='CLEAR_COAT' if spec['finish']=='surface' and spec.get('coat') and not spec.get('blend') else shading
        g=Graph(f'cars/M_{key}_{safe}',shading,masked=bool(spec.get('cutout')),two_sided=bool(spec.get('two_sided')),translucent=spec['finish']=='glass' or bool(spec.get('blend')));build(g,spec,_maps(g,key,safe,spec))
        if key=='polo2009' and name=='Polo_OEM_clear_main_headlamp_polycarbonate_lens_out':road_finishes.cover(g)
        result[name]=result[safe]=g.done()
    return result
