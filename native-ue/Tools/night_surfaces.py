"""Materials for the night circuits: damp asphalt, facades, rooms seen through windows, signs, foliage and sky."""
from pathlib import Path
import unreal as ue
from night_light import WHITE
from scene_materials import _pbr,painted,spectators
from shader_graph import Graph,import_textures,texture

ROOT=Path(__file__).resolve().parents[1]
SCANS={**_pbr('concrete_wall_006','NightConcrete'),**_pbr('red_brick_03','NightBrick'),**_pbr('beige_wall_001','NightStone'),**_pbr('concrete_pavers_02','NightPaving'),**_pbr('white_plaster_02','NightPlaster')}
G=lambda name,**k:Graph('night/'+name,**k)

def load_textures():
    import_textures(ROOT/'.cache/polyhaven',SCANS)
    import_textures(ROOT/'GeneratedInput/night',{'NightAds':('NightAds.png','color',False),'NightSigns':('NightSigns.png','color',False)})

def bounce(share):
    """HLSL factor: how much of an emissive surface Lumen may use as a light. Small bright lamps smear over its coarse cards and would light whole streets."""
    return f'*(GetRayTracingQualitySwitch()?{float(share)}f:1.f)'
def noise(g,metres,axes='rg'):return (g.sample(texture('SurfaceNoise'),g.world(axes,metres),'mask'),'RGBA')
def lap(g,u,v):return (g.sample(texture('SurfaceNoise'),g.uv(0,1/u,1/v),'mask'),'RGBA')
def rgb(source):return (source,'RGB')
def finish(g,c,instanced=True,nanite=True,**pins):
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),**pins);return g.done(*(['NANITE'] if nanite else []),*(['INSTANCED_STATIC_MESHES'] if instanced else []))

def solid(name,*a,**k):
    """painted() for parts that are placed as instances; without this usage flag Unreal draws its grey default grid."""
    mat=painted('night/'+name,*a,**k);ue.MaterialEditingLibrary.set_base_material_usage(mat,ue.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES)
    ue.MaterialEditingLibrary.recompile_material(mat);ue.EditorAssetLibrary.save_asset('/Game/Generated/NativeMaterials/night/'+name,only_if_is_dirty=False);return mat

# Road ---------------------------------------------------------------------------------------------------------

def asphalt(name,wet=.55):
    """Street-circuit asphalt after a shower: dark, sealed joints, a drier racing line and shallow standing water."""
    g=G(name)
    c=g.custom(4,f'''
float across=U.x,line_=L.x,brake=saturate(L.y),far=saturate(D/20000.);
float grain=lerp(dot(A.rgb,.3333)/.0096*.6+dot(B.rgb,.3333)/.0096*.4,1.,far*.85);
float tone=lerp(.044,.062,N2.r)*(.88+.24*N1.r);
tone*=1.+.10*sign(across)*(N2.g-.35);
// Resurfaced patches with sealed edges, as on public streets.
float2 cell=floor(float2((across+8.)/3.6,U.y/23.));float h=frac(sin(dot(cell,float2(12.98,78.23)))*43758.5);float2 q=float2(frac((across+8.)/3.6)*3.6,frac(U.y/23.)*23.);
float rim=min(min(q.x,3.6-q.x),min(q.y,23.-q.y));float patch=step(.80,h);tone*=lerp(1.,.62,patch);
float seal=patch*smoothstep(.07,.03,rim+(N1.g-.5)*.05);
float joint=smoothstep(.045,.012,abs(across+.06+(N1.g-.5)*.05))+.7*smoothstep(.03,.01,abs(abs(across)-3.5));
float crack=N1.a*.7*smoothstep(.55,.75,N2.g*.4+N2.r*.6)*(1-patch);
float3 col=tone*lerp(1.,grain,.85)*float3(.98,.99,1.02);
float groove=exp(-pow(line_/2.1,2.))*(.42+.34*S.b);
float twin=exp(-pow((abs(line_+(N2.g-.5)*.5)-.80)/.24,2.))*(.30+.55*brake)*smoothstep(.22,.72,S.b+.25*brake);
float lock=exp(-pow((abs(line_-.55+(S2.r-.5)*2.4)-.80)/.10,2.))*brake*smoothstep(.52,.68,S2.r);
float rubber=saturate(groove+twin+lock*.8);
col=lerp(col,float3(.017,.017,.018)*lerp(1.,grain,.35),rubber*.78);col*=1-.6*saturate(joint*.8+crack+seal);
// Damp film everywhere, thinner on the line; puddles only in the low spots.
float damp={wet}*saturate(.90+.22*(N2.r-.45)+.18*(N1.r-.5)-.20*groove);
float pool=smoothstep(.66,.84,N2.r*.62+N1.r*.38+.05*smoothstep(4.5,7.,abs(across)))*(1-groove)*{min(1.,wet*1.5)};
col*=1-.42*damp-.25*pool;
float rough=lerp(.72-.20*rubber,.17,damp)+.05*(N1.g-.5);rough=lerp(rough,.07,pool);
return float4(col,saturate(rough));''',
        A=rgb(g.sample(texture('Asphalt_C'),g.world('rg',2.3))),B=rgb(g.sample(texture('Asphalt_C'),g.world('rg',.93))),N1=noise(g,7.3),N2=noise(g,61.),S=lap(g,9.,97.),S2=lap(g,900.,133.),U=g.uv(0),L=g.uv(1),D=g.node('PixelDepth'))
    n=g.custom(3,f'float pool=smoothstep(.64,.83,N2.r*.62+N1.r*.38);float k=.55*saturate(1-D/5200.)*(1-.55*{wet})*(1-pool);return normalize(float3(A.xy*k,A.z));',A=rgb(g.sample(texture('Asphalt_N'),g.world('rg',2.3),'normal')),N1=noise(g,7.3),N2=noise(g,61.),D=g.node('PixelDepth'))
    return finish(g,c,False,False,spec=.42,normal=n)

def paint(name,code,wet=.5,instanced=False):
    """Road paint with wear, rubber and the same damp film."""
    g=G(name);c=g.custom(4,code+f'''
float worn=smoothstep(.62,.86,N.g*.55+N.b*.45),smear=smoothstep(.45,.95,S.b)*.45;
col=lerp(col,float3(.045,.045,.046),saturate(worn*.75+smear));return float4(col*(.80+.22*N.r)*(1-.2*{wet}),lerp(lerp(.5,.72,worn),.22,{wet}*saturate(.5+W.r)));''',U=g.uv(0),N=noise(g,2.9),S=lap(g,3.,41.),W=noise(g,61.))
    return finish(g,c,instanced,False,spec=.45)

RUNOFF='float k=U.x-1.1;float3 col=k<.9?float3(.40,.33,.014):k<2.4?float3(.33,.016,.017):float3(.36,.36,.35);col=lerp(col,float3(.38,.38,.37),step(.5,frac(U.y/4.))*step(k,.45));\n'

def barrier_wall():
    """White-painted precast wall: joints every 4 m, scuffs, tyre marks and drips."""
    g=G('M_BarrierWall');c=g.custom(4,'''
float s=U.x,run=U.y;float joint=smoothstep(.03,.012,abs(frac(s/4.)-.5)*4.-1.985+.0);joint=smoothstep(.02,.008,min(frac(s/4.),1-frac(s/4.))*4.);
float3 col=lerp(float3(.43,.43,.41),float3(.25,.245,.23),smoothstep(.35,.75,N.g*.6+N.b*.4)*.6)*(.55+.45*C.g/.4);
float low=smoothstep(.75,.05,run);col*=1-.45*low*(.4+.6*N.r);
float mark=smoothstep(.60,.75,S.b)*smoothstep(.15,.3,run)*smoothstep(.95,.6,run);col=lerp(col,float3(.03,.03,.032),mark*.6);
float pocket=step(abs(frac(s/2.)-.5)*2.,.16)*step(run,.10);col*=1-.8*max(joint,pocket);
return float4(col,.62+.2*N.g-.12*low);''',U=g.uv(0),N=noise(g,3.1),S=lap(g,23.,2.7),C=rgb(g.sample(texture('NightConcrete_C'),g.uv(0,1/2.6,1/2.6))))
    n=g.custom(3,'return normalize(float3(A.xy*.6,A.z));',A=rgb(g.sample(texture('NightConcrete_N'),g.uv(0,1/2.6,1/2.6),'normal')))
    return finish(g,c,False,spec=.4,normal=n)

def printed(name,sheet,rough=.38,wear=.35):
    g=G(name,two_sided=True);c=g.custom(4,f'float w={wear}*smoothstep(.5,.85,N.g*.6+N.b*.4);return float4(lerp(T*.82,T*.35+.02,w),{rough}+.3*w);',T=rgb(g.sample(texture(sheet),g.uv(0))),N=noise(g,3.3))
    return finish(g,c,spec=.45)

# Buildings ----------------------------------------------------------------------------------------------------

HASH='#define H(p) frac(sin(dot(p,float2(12.9898,78.233)))*43758.5453)\n'

def masonry(name,scan,tint,size,wash=.5,normal=.8,tinted=''):
    """Wall mapped in metres. Some buildings carry warm uplights that fade up the facade."""
    g=G(name);uv=g.uv(0,1/size,1/size);t=','.join(map(str,tint))
    c=g.custom(4,f'''float3 col=C*float3({t})*lerp(.75,1.2,R);{tinted}
float2 p=U+R*41.;float grime=smoothstep(3.5,.0,U.y)*.35+smoothstep(.55,.85,N.r*.5+N.g*.5)*.25;return float4(col*(1-grime),saturate(M.g*.9+.05));''',
        C=rgb(g.sample(texture(scan+'_C'),uv)),M=rgb(g.sample(texture(scan+'_M'),uv,'mask')),U=g.uv(0),K=g.uv(1),N=noise(g,9.,'rb'),R=g.node('PerInstanceRandom'))
    e=g.custom(3,f'''float on=step(.60,frac(R*17.3));float z=U.y-5.3;float lampx=abs(frac(U.x/3.3)-.5)*3.3;float cone=exp(-pow(lampx/(.30+.10*max(z,0.)),2.));
float w=step(0.,z)*exp(-z/4.2)*cone*(1-exp(-z*2.5));float3 tone=lerp(float3(1.,.66,.34),float3(1.,.86,.70),frac(R*5.7));return B.rgb*tone*w*on*{wash*WHITE*1.3:.1f}{bounce(.15)};''',U=g.uv(0),B=c,R=g.node('PerInstanceRandom'))
    n=g.custom(3,f'return normalize(float3(A.xy*{normal},A.z));',A=rgb(g.sample(texture(scan+'_N'),uv,'normal')))
    return finish(g,c,spec=.35,emissive=e,normal=n)

def panel(name,colour,rough,metal=0.,seam=1.5):
    """Coated metal or dark glass panels with fine joints and slight tone changes."""
    g=G(name);t=','.join(map(str,colour))
    c=g.custom(4,HASH+f'float2 k=U/{seam};float2 q=abs(frac(k)-.5);float j=smoothstep(.49,.498,max(q.x,q.y));float v=H(floor(k)+R*9.);return float4(float3({t})*(.8+.35*v)*(1-.6*j),saturate({rough}+.10*(N.g-.4)+.06*v));',U=g.uv(0),N=noise(g,6.1,'rb'),R=g.node('PerInstanceRandom'))
    return finish(g,c,metal=metal,spec=.5)

def room():
    """Window with a furnished room behind it: walls, ceiling lights, desks or shelves, blinds and curtains by ray casting. Bare literals in ?: become doubles, which Metal refuses, so they carry an f."""
    g=G('M_Room');c=g.custom(3,HASH+f'''
float2 sz=max(S,.5);float2 cell=floor(U/sz);float2 f=U-cell*sz;float kind=K.x;float seed=R*91.7+K.y*13.1;
float3 T=normalize(float3(-N.y,N.x,1e-5));float3 v=-V;float3 d=float3(dot(v,T),v.z,max(-dot(v,N),.02));
float a=H(cell+seed),b=H(cell.yx*1.7+seed+3.1),e=H(cell*2.3+seed+7.7),fl=H(float2(cell.y,seed));
bool shop=kind>1.5&&kind<2.5,home=kind>.5&&kind<1.5,lobby=kind>2.5;
float deep=shop?6.f:lobby?8.f:home?4.2f:6.5f;
float tx=(d.x>0?sz.x-f.x:-f.x)/(abs(d.x)<1e-4?1e-4:d.x),ty=(d.y>0?sz.y-f.y:-f.y)/(abs(d.y)<1e-4?1e-4:d.y),tz=deep/d.z;
float t=min(tz,min(tx,ty));float3 p=float3(f,0)+d*t;
float on=lobby?1.f:shop?step(.06,a):home?step(.60,a):max(step(.72,a),step(.70,fl)*step(.12,a));
float3 warm=lerp(float3(1.,.62,.30),float3(1.,.80,.58),b),cool=lerp(float3(1.,.93,.82),float3(.84,.95,1.),b);
float3 tone=home?(e>.90?float3(.35,.55,1.):warm):shop?lerp(warm,cool,step(.5,e)):lobby?float3(1.,.80,.56):lerp(lerp(warm,float3(1.,.90,.74),step(.28,e)),cool,step(.62,e))*(.45+.9*frac(a*7.3+fl));
float3 paint=lerp(float3(.62,.58,.52),float3(.42,.46,.50),e);if(home)paint=lerp(float3(.62,.50,.38),float3(.45,.52,.50),e);if(shop)paint=lerp(float3(.75,.72,.68),float3(.35,.20,.16),step(.55,b));
float3 col;float fall=.35+.65*exp(-max(sz.y-p.y,0)*.35);
if(ty<=tx&&ty<=tz){{
  if(d.y>0){{float2 g2=frac(float2(p.x/1.6,p.z/1.8));float lampm=home?exp(-dot(p.xz-float2(sz.x*.5,deep*.5),p.xz-float2(sz.x*.5,deep*.5))*3.):step(abs(g2.x-.5),.36)*step(abs(g2.y-.5),.12);col=paint*.55+lampm*float3(1.,1.,1.)*(home?1.6f:2.6f);}}
  else col=lerp(float3(.16,.12,.09),float3(.20,.20,.21),step(.5,b))*(.6+.4*H(floor(p.xz*2.)))*.8;
}}else{{
  bool side=tx<=tz;float2 w=side?float2(p.z,p.y):float2(p.x,p.y);col=paint*fall*(side?.62+.25*(1-p.z/deep):.8);
  if(shop){{float r=H(float2(seed+cell.x*5.+side*3.,d.x>0));
    if(r>.35){{float2 s2=w/float2(.23,.40);float h=H(floor(s2)+seed),h2=H(floor(s2.yx)*1.3+seed);float2 q=frac(s2);float item=step(.08,q.x)*step(q.x,.90)*step(q.y,.35+.5*h);float3 goods=lerp(float3(.52,.36,.22),float3(.60,.58,.53),h2)*(.35+.75*h);if(h2>.80)goods=.38+.30*cos(6.283*(h+float3(0,.33,.67)));
      float shelf=step(.08,q.y);float3 rack=lerp(lerp(float3(.30,.24,.18),goods*.8,item*shelf),float3(.33,.27,.21),saturate(D/3500.-.5));if(w.y<2.3)col=rack*fall*(.8+.35*frac(w.y/.4));}}
    else{{float2 q=abs(frac(w/float2(1.7,9.))-float2(.5,.19))*float2(1.7,9.);if(q.x<.50&&q.y<.36)col=lerp(float3(.04,.04,.04),lerp(float3(.55,.30,.18),float3(.25,.40,.48),b)*(.5+.6*frac(w.x*.7+w.y)),step(q.x,.45)*step(q.y,.31));if(w.y<.95)col*=.55;}}}}
  else if(side){{}}
  else if(home){{float2 q=abs(w-float2(sz.x*(.3+.4*b),1.75));if(q.x<.42&&q.y<.32)col=lerp(float3(.05,.05,.06),float3(.5,.35,.2)*(.5+H(floor(w*9.))),step(q.x,.36)*step(q.y,.26));if(e<.35&&w.x<.95&&w.y<2.1)col=float3(.12,.08,.05);}}
  else if(lobby){{col=lerp(float3(.30,.17,.08),float3(.42,.26,.13),frac(w.x*.9))*fall*1.3;if(w.y<1.1&&abs(w.x-sz.x*.5)<1.8)col=float3(.5,.45,.38);}}
  else{{float2 q=frac(w/float2(1.2,sz.y));if(w.y<2.1&&q.x<.9)col=lerp(col,float3(.10,.10,.11),step(.35,H(floor(float2(w.x/1.2,2.)))));}}
}}
// Things standing in the middle of the room.
float zm=lobby?3.5f:shop?2.4f:home?2.f:1.5f;float tm=zm/d.z;if(tm<t){{float2 w=f+d.xy*tm;float i=floor(w.x/.9);float h=H(float2(i,seed+cell.x*3.+cell.y));float q=frac(w.x/.9);float top=home?.45f+.5*h:shop?.78f+.35*h*step(.45,h):lobby?.5f*step(.6,h):.74f;
  if(w.y>0&&w.y<top&&q>.05&&q<.95)col=(home?float3(.22,.13,.09):shop?lerp(float3(.26,.18,.11),float3(.42,.40,.37),step(.78,w.y))*(.6+.5*h):float3(.13,.12,.12))*(.5+.5*w.y/top);
  if(!home&&!shop&&!lobby&&h>.4&&w.y>.86&&w.y<1.22&&q>.25&&q<.8)col=float3(.35,.55,.8)*1.3;
  if(h>.80&&!home){{float2 m=float2((q-.5)*.9,w.y);float body=max(step(abs(m.x),.2)*step(m.y,1.45)*step(top*.0,m.y),step(length(m-float2(0,1.62)),.12));col=lerp(col,float3(.05,.05,.07)*(.6+h),body);}}}}
float3 light=tone*on*(shop?1.25f:lobby?1.1f:home?.62f:.78f)*(.65+.7*b);col*=light;
// Curtains and blinds hang right behind the pane and glow a little.
float2 w0=f+d.xy*(.14/d.z);
if(home){{float open=e<.25?.0f:.16f+.3*b;float edge=min(w0.x,sz.x-w0.x)/sz.x;if(edge<.5-open)col=light*float3(.50,.42,.34)*(.30+.12*sin(w0.x*38.))*(e<.25?1.f:.8f);}}
else if(!shop&&!lobby){{float drop=step(.38,b)*(.12+.80*frac(e*5.1));if(w0.y>sz.y*(1-drop)){{float s3=frac(w0.y/.09);col=lerp(col,light*lerp(float3(.42,.41,.38),float3(.46,.34,.20),step(.7,frac(e*3.7)))*.6,lerp(step(.25,s3),.75,saturate(D/1800.-.4)));}}}}
col+=float3(.0025,.003,.004);
return col*{WHITE*.65:.1f}{bounce(.07)};''',D=g.node('PixelDepth'),U=g.uv(0),S=g.uv(1),K=g.uv(2),V=g.node('CameraVectorWS'),N=g.node('VertexNormalWS'),R=g.node('PerInstanceRandom'))
    g.out(base=.012,rough=.035,spec=.6,emissive=c);return g.done('NANITE','INSTANCED_STATIC_MESHES')

def glow(name,colour,strength):
    """Lamp glass or tube of one colour. strength 1 is picture white."""
    g=G(name);t=','.join(f'{v*strength*WHITE:.1f}' for v in colour);g.out(base=.6,rough=.3,emissive=g.custom(3,f'return float3({t}){bounce(.02)};'));return g.done('NANITE','INSTANCED_STATIC_MESHES')

def lantern(name,colour,strength):
    """Paper lantern: hot in the middle where the bulb is, coloured towards the rim, with thin wire ribs."""
    g=G(name);t=','.join(map(str,colour));g.out(base=.4,rough=.7,emissive=g.custom(3,f'float k=pow(saturate(dot(V,N)),2.6);float rib=smoothstep(.10,.25,abs(frac(U.y/.085)-.5));float3 c=float3({t});return (c*(.30+.70*k)*lerp(.72,1.,rib)+lerp(c,float3(1.,.86,.62),.75)*pow(k,3.)*1.5)*{strength*WHITE:.1f}{bounce(.1)};',V=g.node('CameraVectorWS'),N=g.node('VertexNormalWS'),U=g.uv(0)));return g.done('NANITE','INSTANCED_STATIC_MESHES')

def neon_strip(strength=2.6):
    """UV1 holds hue and brightness."""
    g=G('M_NeonStrip');e=g.custom(3,f'float3 h=saturate(abs(frac(K.x+float3(1.,.6667,.3333))*6.-3.)-1.);h=lerp(1.,h,.90);h*=h;return h*K.y*{strength*WHITE:.1f}{bounce(.35)};',K=g.uv(1));g.out(base=.5,rough=.3,emissive=e);return g.done('NANITE','INSTANCED_STATIC_MESHES')

def sign(name,strength,pixels=False):
    """Lit sign from the atlas; UV1.x is its brightness. Video walls show their pixel grid from close by."""
    g=G(name);dots='float2 q=frac(U*float2(4096.,4096.)/2.)-.5;t*=lerp(lerp(.45,1.5,step(dot(q,q),.16)),1.,saturate(D/2600.));' if pixels else ''
    e=g.custom(3,f'float3 t=T*T*.35+T*.65;{dots}return t*max(K.x,.2)*{strength*WHITE:.1f}{bounce(.2)};',T=rgb(g.sample(texture('NightSigns'),g.uv(0))),U=g.uv(0),K=g.uv(1),D=g.node('PixelDepth'));g.out(base=.02,rough=.18,spec=.5,emissive=e);return g.done('NANITE','INSTANCED_STATIC_MESHES')

def beacon():
    g=G('M_Beacon');g.out(base=.3,rough=.3,emissive=g.custom(3,f'float k=.35+.65*step(0.,sin(Q*2.4+R*6.));return float3(1.,.03,.015)*k*{WHITE*5.:.1f};',Q=g.node('Time'),R=g.node('PerInstanceRandom')));return g.done('NANITE','INSTANCED_STATIC_MESHES')

def palette(name,code,rough=.6,metal=0.,spec=.4,glow_=0.):
    """Colour from UV1.x."""
    g=G(name,two_sided=True);c=g.custom(4,f'float k=frac(K.x+R*3.);float3 col;{code} return float4(col*(.75+.4*N.r),{rough}+.2*N.g);',U=g.uv(0),K=g.uv(1),N=noise(g,4.1,'rb'),R=g.node('PerInstanceRandom'))
    if glow_:g.out(emissive=g.custom(3,f'return B.rgb*{glow_*WHITE:.1f};',B=c))
    return finish(g,c,metal=metal,spec=spec)

def foliage(name,low,high,glow_=.55):
    g=G(name,shading='TWO_SIDED_FOLIAGE',two_sided=True);a,b=(','.join(map(str,v)) for v in (low,high))
    c=g.custom(4,f'float3 col=lerp(float3({a}),float3({b}),U.x)*lerp(.75,1.2,R)*lerp(.30,1.,U.y*U.y);return float4(col,.5);',U=g.uv(0),R=g.node('PerInstanceRandom'));g.out(subsurface=g.custom(3,f'return C.rgb*float3(1.15,1.1,.5)*{glow_};',C=c));return finish(g,c,spec=.35)

def tiled(name,scan,size,tint=(1,1,1),wet=.4,spec=.4):
    """Paving in world space with a damp film."""
    g=G(name);uv=g.world('rg',size);t=','.join(map(str,tint))
    c=g.custom(4,f'float damp={wet}*smoothstep(.3,.7,N2.r*.6+N.r*.4);return float4(C*float3({t})*(.72+.45*N.r)*(1-.4*damp),lerp(saturate(M.g),.20,damp));',C=rgb(g.sample(texture(scan+'_C'),uv)),M=rgb(g.sample(texture(scan+'_M'),uv,'mask')),N=noise(g,6.7),N2=noise(g,43.))
    return finish(g,c,spec=spec,normal=rgb(g.sample(texture(scan+'_N'),uv,'normal')))

def tarmac(name='M_Tarmac',wet=.5):
    g=G(name);c=g.custom(4,f'float damp={wet}*smoothstep(.35,.65,N2.r*.6+N.r*.4);float t=.055*(.8+.4*N.r)*dot(A,.333)/.0096*.8;return float4(t.xxx*(1-.4*damp),lerp(.8,.2,damp));',A=rgb(g.sample(texture('Asphalt_C'),g.world('rg',2.3))),N=noise(g,7.1),N2=noise(g,47.));return finish(g,c,False,spec=.4)

def city_ground(pitch=46.):
    """City floor beyond the pavement: a street grid with pools of lamp light, matching night_blocks.blocks."""
    g=G('M_CityGround');k=100*pitch
    c=g.custom(4,f'''float2 p=W.xy/{k};float2 i=floor(p);float sx=step(abs(i.x-3.*floor(i.x/3.)),.5),sy=step(abs(i.y-4.*floor(i.y/4.)),.5);float street=max(sx,sy);
float2 q=frac(p);float lane=max(sx*(1-sy)*step(abs(q.x-.5),.0016)*step(.5,frac(q.y*5.)),sy*(1-sx)*step(abs(q.y-.5),.0016)*step(.5,frac(q.x*5.)));
float3 col=lerp(float3(.060,.058,.055),float3(.030,.030,.032),street)*(.7+.6*N.r);col=lerp(col,.45,lane);return float4(col,lerp(.75,.34,street));''',W=g.node('WorldPosition'),N=noise(g,17.))
    e=g.custom(3,f'''float2 p=W.xy/{k};float2 i=floor(p);float sx=step(abs(i.x-3.*floor(i.x/3.)),.5),sy=step(abs(i.y-4.*floor(i.y/4.)),.5);float2 q=(frac(p*2.)-.5)*{pitch/2.};
float pool=exp(-dot(q,q)/42.);float far=smoothstep(9000.,26000.,D);return B.rgb*float3(1.,.66,.36)*pool*max(sx,sy)*far*{WHITE*1.6:.1f};''',W=g.node('WorldPosition'),B=c,D=g.node('PixelDepth'))
    return finish(g,c,False,spec=.4,emissive=e)

def road_sign():
    """Direction boards: blue-green field, white border and arrow bars, reflective enough to read at night."""
    g=G('M_RoadSign');c=g.custom(4,'''float2 q=U;float2 b=min(q,1e3);float3 col=float3(.004,.075,.10);float edge=step(min(q.x,q.y),.06);float bar=step(abs(q.y-.62),.11)*step(.35,q.x)*step(q.x,2.5)*step(.18,frac(q.x*3.1+sin(floor(q.x*3.1))));float arrow=step(abs(q.x-1.5),.20-abs(q.y-.25)*.9)*step(q.y,.42);
col=lerp(col,.62,saturate(edge+bar+arrow));return float4(col,.4);''',U=g.uv(0));g.out(emissive=g.custom(3,f'return B.rgb*{WHITE*.5:.1f};',B=c));return finish(g,c)

def sky(horizon=(.028,.0165,.0125),zenith=(.0010,.0013,.0030),cloud=.4,stars=0.,moon=None,name='M_NightSky'):
    """City or coastal night sky on a dome around the camera: haze glow, lit clouds, stars and a moon."""
    g=G(name,shading='UNLIT',two_sided=True);g.mat.set_editor_property('is_sky',True);h,z=(','.join(map(str,v)) for v in (horizon,zenith));tex=texture('SurfaceNoise')
    v=g.node('CameraVectorWS');uv=lambda k,o:g.custom(2,f'float3 d=-V;return d.xy/max(d.z+.09,.05)*{k}+{o};',V=v)
    disc='' if not moon else f'''float3 m=normalize(float3({','.join(map(str,moon[:3]))}));float cd=dot(d,m);float r=acos(clamp(cd,-1.,1.))/{moon[3]};float3 e1=normalize(cross(m,float3(0,0,1))),e2=cross(e1,m);float2 mp=float2(dot(d,e1),dot(d,e2))/{moon[3]};float mare=.62+.38*smoothstep(.3,.7,frac(sin(dot(floor(mp*3.),float2(3.1,7.7)))*9.)*.35+.35*sin(mp.x*4.+1.)*cos(mp.y*5.)+.4);
c+=(smoothstep(1.03,.97,r)*mare*1.5*float3(1.,.95,.86)+.055*exp(-r*.35)+.10*exp(-r*1.3))*(1-cl*.7);'''
    e=g.custom(3,f'''float3 d=-V;float up=saturate(d.z);float3 c=lerp(float3({h}),float3({z}),1-exp(-up*4.6));
float n=A.r*.6+B.r*.3+B.g*.1;float cl=smoothstep(.44,.74,n)*smoothstep(.02,.16,up)*{cloud};c=lerp(c,float3({h})*(.75+.5*A.g)*lerp(1.1,.5,up),cl);
float3 g3=floor(d*420.);float s=frac(sin(dot(g3,float3(12.9,78.2,37.7)))*43758.5);c+=step(.9986,s)*pow(frac(s*7919.),2.f)*smoothstep(.34,.06,length(d-normalize(g3+.5))*420.)*{stars}*smoothstep(.04,.3,up)*(1-cl);{disc}
return c*{WHITE:.1f};''',V=v,A=(g.sample(tex,uv(.05,.13),'mask'),'RGBA'),B=(g.sample(tex,uv(.17,.4),'mask'),'RGBA'));g.out(emissive=e);return g.done()

def surfaces(wet=.55):
    """All slots used by the shared night modules."""
    load_textures();p=solid
    kerb='float3 col=frac(U.y/3.2)<.5?float3(.46,.018,.014):float3(.70,.69,.66);\n';line='float3 col=float3(.74,.74,.71);\n'
    return {'Asphalt':asphalt(f'M_Asphalt{round(wet*100)}',wet),'Kerb':paint('M_Kerb',kerb),'RoadPaint':paint('M_RoadPaint',line),'Runoff':paint('M_Runoff',RUNOFF),'BarrierWall':barrier_wall(),'BarrierAd':printed('M_BarrierAd','NightAds'),'Banner':printed('M_Banner','NightSigns',.6,.1),
        'Tarmac':tarmac(),'KerbStone':p('M_KerbStone',(.34,.33,.31),.6,dirt=.5),'Pavement':tiled('M_Pavement','NightPaving',2.4,(.75,.74,.73)),'CityGround':city_ground(),
        'StoneWarm':masonry('M_StoneWarm','NightStone',(1.15,1.0,.82),4.),'StoneGrey':masonry('M_StoneGrey','NightStone',(.82,.84,.88),4.,.3),'Brick':masonry('M_Brick','NightBrick',(.85,.80,.78),2.2,.4),'Plaster':masonry('M_Plaster','NightPlaster',(.80,.74,.66),3.,.5),'ConcreteWall':masonry('M_ConcreteWall','NightConcrete',(.95,.95,.95),3.2,.3),
        'Stucco':masonry('M_Stucco','NightPlaster',(1,1,1),3.,.35,.8,'float3 pal[7]={float3(.55,.80,.78),float3(.95,.72,.38),float3(.92,.50,.44),float3(.50,.62,.82),float3(.90,.86,.70),float3(.62,.78,.52),float3(.86,.62,.70)};col*=pal[(int)(frac(K.x+R)*7.)%7]*.8;'),
        'PlasterTrim':p('M_PlasterTrim',(.62,.60,.56),.6),'Slab':p('M_Slab',(.36,.355,.34),.72,dirt=.5),'PanelDark':panel('M_PanelDark',(.030,.033,.038),.35,.4),'PanelWhite':panel('M_PanelWhite',(.58,.58,.57),.4),'Spandrel':panel('M_Spandrel',(.012,.018,.024),.12,0.,3.),
        'Fin':p('M_Fin',(.42,.43,.45),.34,.85,.2),'Frame':p('M_Frame',(.022,.023,.026),.42,.3,.2),'Rail':p('M_Rail',(.55,.56,.58),.28,.95,.15),'Stall':p('M_Stall',(.05,.055,.06),.3),'Balustrade':p('M_Balustrade',(.03,.045,.05),.08,0.,.1),'Room':room(),
        'RoofDeck':p('M_RoofDeck',(.10,.10,.105),.85,dirt=.6),'RoofPanel':p('M_RoofPanel',(.45,.46,.47),.4,.2),'Duct':p('M_Duct',(.50,.52,.53),.42,.8),'Timber':p('M_Timber',(.20,.105,.05),.6),'Seat':p('M_Seat',(.12,.13,.14),.6),'Granite':p('M_Granite',(.20,.195,.19),.4),'Soil':p('M_Soil',(.03,.022,.016),.95),
        'PoleSteel':p('M_PoleSteel',(.16,.17,.18),.38,.6),'TrussSteel':p('M_Truss',(.58,.59,.61),.32,.9,.2),'StayWire':p('M_StayWire',(.4,.41,.42),.4,.4),'HydrantRed':p('M_HydrantRed',(.42,.02,.014),.35),'Hazard':paint('M_Hazard','float3 col=frac((U.x+U.y)/.6)<.5?float3(.72,.50,.02):float3(.03,.03,.032);\n',.2,instanced=True),'TrainSkin':p('M_TrainSkin',(.55,.57,.60),.25,.8,.15),
        'Awning':palette('M_Awning','float3 p[6]={float3(.40,.03,.03),float3(.05,.18,.12),float3(.55,.50,.42),float3(.06,.09,.22),float3(.55,.30,.04),float3(.06,.06,.07)};col=p[(int)(k*6.)%6];',.75),
        'Shutter':palette('M_Shutter','float3 p[4]={float3(.04,.16,.13),float3(.24,.09,.04),float3(.05,.09,.18),float3(.30,.27,.20)};col=p[(int)(k*4.)%4];',.55),'CarPaint':palette('M_CarPaint','float3 p[6]={float3(.5,.5,.5),float3(.03,.03,.035),float3(.3,.02,.02),float3(.03,.07,.2),float3(.2,.21,.22),float3(.62,.62,.6)};col=p[(int)(k*6.)%6];',.2),
        'NeonStrip':neon_strip(),'SignLight':sign('M_SignLight',1.5),'Screen':sign('M_Screen',1.2,True),'Beacon':beacon(),'LampHead':glow('M_LampHead',(.88,.95,1.),14.),'LampWarm':glow('M_LampWarm',(1.,.68,.36),3.4),'LampCool':glow('M_LampCool',(.84,.94,1.),3.4),
        'SignalRed':glow('M_SignalRed',(1.,.03,.02),4.),'SignalAmber':glow('M_SignalAmber',(1.,.42,.02),4.),'SignalGreen':glow('M_SignalGreen',(.05,1.,.45),4.),'SignalDark':p('M_SignalDark',(.03,.03,.03),.25),'RoadSign':road_sign(),
        'Leaf':foliage('M_Leaf',(.030,.060,.014),(.085,.125,.030)),'Bark':p('M_Bark',(.13,.10,.075),.9),'Frond':foliage('M_Frond',(.045,.075,.020),(.10,.13,.045)),'PalmBark':p('M_PalmBark',(.19,.155,.12),.9),
        'Concrete':p('M_Concrete',(.34,.335,.32),.76,dirt=.5),'Seats':p('M_Seats',(.05,.16,.34),.45),'Spectators':spectators()}
