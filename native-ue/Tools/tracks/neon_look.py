"""Unreal-side look of Neon Loop: wet streets, coloured light, enamel tunnels and a magenta haze."""
from night_light import WHITE,apply
from night_surfaces import G,finish,glow,lantern,noise,rgb,sky,solid,surfaces as night
from shader_graph import texture

SWEPT=('RaceRoad','Kerbs','RoadApron','NightGround','NightDome')
KIT=('Kit_',);FIELDS=.08
LEAFY=('Kit_Palm0','Kit_Palm1','Kit_Palm2','Kit_Planter')

def tunnel_tile():
    """Cream enamel panels with a dark lower band, thin joints and road film near the ground."""
    g=G('M_TunnelTile');c=g.custom(4,'''float2 q=abs(frac(U/float2(2.4,.92))-.5);float j=smoothstep(.485,.496,max(q.x,q.y));float band=step(U.y,1.86);float3 col=lerp(float3(.56,.55,.50),float3(.03,.06,.09),band);float film=smoothstep(2.4,.9,U.y)*(.3+.6*N.r)+.35*smoothstep(.5,.8,N.g*.5+N.b*.5);
return float4(lerp(col,float3(.07,.065,.06),saturate(film)*.55)*(1-.7*j),.16+.30*film);''',U=g.uv(0),N=noise(g,4.3,'rb'));return finish(g,c,False,spec=.5)

def tunnel_concrete():
    g=G('M_TunnelConcrete');c=g.custom(4,'float run=smoothstep(.45,.85,S.b);return float4(C*(.50+.25*N.r)*(1-.45*run),.72);',C=rgb(g.sample(texture('NightConcrete_C'),g.uv(0,1/3.,1/3.))),N=noise(g,9.),S=(g.sample(texture('SurfaceNoise'),g.uv(0,1/11.,1/3.1),'mask'),'RGBA'));return finish(g,c,False,spec=.3)

def globe():
    """Slow colour waves on the media sphere."""
    g=G('M_Globe');e=g.custom(3,f'''float a=U.x/56.,z=U.y/56.;float w=sin(a*5.+Q*.25+sin(z*4.-Q*.4)*1.6)+sin(z*7.+Q*.3+sin(a*3.)*2.);float3 col=.5+.5*cos(6.283*(w*.16+float3(.92,.12,.36)+z*.12));col*=col;float2 q=frac(U*.8)-.5;return col*(.55+.45*step(dot(q,q),.18))*{WHITE*.9:.1f}*(GetRayTracingQualitySwitch()?.3f:1.f);''',U=g.uv(0),Q=g.node('Time'));g.out(base=.02,rough=.3,emissive=e);return g.done('NANITE','INSTANCED_STATIC_MESHES')

def surfaces():
    return night(.9)|{'NightSky':sky((.024,.0095,.018),(.0014,.0011,.0036),.45,name='M_NeonSky'),'TunnelTile':tunnel_tile(),'TunnelConcrete':tunnel_concrete(),'LampTube':glow('M_LampTube',(.93,.97,1.),6.),'EscapeDoor':solid('M_EscapeDoor',(.02,.24,.10),.4),
        'ExitSign':glow('M_ExitSign',(.03,.8,.25),2.),'Globe':globe(),'LanternRed':lantern('M_LanternRed',(1.,.11,.04),2.2),'LanternGold':lantern('M_LanternGold',(1.,.50,.12),2.2)}
def light():apply('neon',moon=(.003,(.72,.66,1.)),glow=(.007,(1.,.48,.76)),haze=.0035)
