"""Unreal-side look of Orbital Run: floodlit rockets, dark coast, stars and a low moon."""
import unreal as ue
from night_light import WHITE,apply
from night_surfaces import G,_pbr,finish,foliage,glow,noise,panel,paint,rgb,sky,solid,surfaces as night,tiled
from scene_materials import lake
from shader_graph import import_textures,texture
from night_surfaces import ROOT

SWEPT=('RaceRoad','Kerbs','RoadApron','NightGround','NightDome','Lagoons','Kit_Beam')
KIT=('Kit_',);FIELDS=.08
LEAFY=('Kit_Palm0','Kit_Palm1','Kit_Palm2','Kit_Planter','Kit_Bush0','Kit_Bush1','Kit_Reeds')

def ground():
    """Coastal scrub: dry grass, sand patches and darker low spots."""
    g=G('M_Coast');c=g.custom(4,'''float n=N2.r*.6+N.r*.4;float3 col=lerp(A*float3(.50,.62,.36),S*float3(.52,.50,.44),smoothstep(.52,.72,n));col=lerp(col,col*.45,smoothstep(.40,.28,N2.g*.5+n*.5));return float4(col*(.75+.4*N.g),.92);''',
        A=rgb(g.sample(texture('Grass_C'),g.world('rg',2.9))),S=rgb(g.sample(texture('Gravel_C'),g.world('rg',2.3))),N=noise(g,23.),N2=noise(g,190.));return finish(g,c,False,spec=.2,normal=rgb(g.sample(texture('Grass_N'),g.world('rg',2.9),'normal')))

def rocket(name,colour,rough=.34,metal=0.):
    """Painted tank skin: ring welds, frost and soot low down."""
    g=G(name);t=','.join(map(str,colour));c=g.custom(4,f'''float ring=smoothstep(.018,.006,abs(frac(U.y/3.4)-.5)*3.4-1.66);float seam=smoothstep(.02,.006,abs(frac(U.x/2.6)-.5)*2.6-1.27);float frost=smoothstep(.45,.8,N.r*.5+S.b*.5);return float4(float3({t})*(.86+.2*N.r)*(1-.25*max(ring,seam*.5))+frost*.03,{rough}+.25*frost);''',U=g.uv(0),N=noise(g,7.,'rb'),S=noise(g,13.,'rb'))
    # Floodlight pools that the pad lamps would give, painted in so that far rockets shine without real lamps.
    g.out(emissive=g.custom(3,f'float lit=.42+.30*abs(V.x)+.22*saturate(V.y);float up=.55+.45*cos(clamp((U.y-22.)/34.,-2.2,2.2));return C.rgb*float3(1.,.97,.90)*lit*up*{WHITE*.62:.1f}*(GetRayTracingQualitySwitch()?.3f:1.f);',C=c,V=g.node('VertexNormalWS'),U=g.uv(0)));return finish(g,c,spec=.5,metal=metal)

def beam():
    """Additive search beam: brightest near the lamp and in the middle of the shaft."""
    g=G('M_Beam',shading='UNLIT',two_sided=True,translucent=True);g.mat.set_editor_property('blend_mode',ue.BlendMode.BLEND_ADDITIVE)
    e=g.custom(3,f'float core=pow(saturate(abs(dot(V,N))),2.4);float dust=.75+.5*A.r;return float3(.72,.84,1.)*core*dust*pow(saturate(1-U.y),1.7)*saturate(U.y*40.)*{WHITE*.055:.1f};',V=g.node('CameraVectorWS'),N=g.node('VertexNormalWS'),U=g.uv(0),A=noise(g,71.,'rb'));g.out(emissive=e,opacity=1.);return g.done('INSTANCED_STATIC_MESHES')

def surfaces():
    import_textures(ROOT/'.cache/polyhaven',{**_pbr('hangar_concrete_floor','NightHangar')});p=solid
    slab=tiled('M_PadConcrete','NightHangar',5.,(.9,.9,.88),.35);seams=panel('M_HallSkin',(.40,.41,.42),.55,.1,8.)
    return night(.92)|{'NightSky':sky((.012,.013,.019),(.0010,.0016,.0042),.35,.9,(.80,.47,.30,.021),'M_CoastSky'),'CityGround':ground(),'LakeWater':lake(),'Bank':p('M_Bank',(.12,.105,.075),.9,dirt=.6),'PadConcrete':slab,'HangarFloor':slab,
        'RocketWhite':rocket('M_RocketWhite',(.72,.72,.70)),'RocketBlack':rocket('M_RocketBlack',(.018,.018,.02),.4),'RocketOrange':rocket('M_RocketOrange',(.50,.165,.030),.75),'Engine':p('M_Engine',(.10,.095,.09),.38,.85),
        'TowerSteel':p('M_TowerSteel',(.23,.052,.030),.55,dirt=.45),'TowerGrey':p('M_TowerGrey',(.24,.26,.27),.5,dirt=.4),'Hazardrail':p('M_Hazardrail',(.62,.40,.02),.45),'Grating':p('M_Grating',(.12,.125,.13),.5,.6),
        'HallSkin':seams,'HallRib':panel('M_HallRib',(.33,.34,.35),.5,.1,4.),'HallDark':p('M_HallDark',(.05,.052,.055),.7),'HallBay':p('M_HallBay',(.20,.20,.19),.7),'HallDoor':panel('M_HallDoor',(.30,.31,.32),.45,.2,3.),'HallMark':p('M_HallMark',(.02,.07,.20),.45),
        'HangarSkin':panel('M_HangarSkin',(.46,.47,.48),.45,.2,2.),'HangarInside':p('M_HangarInside',(.52,.52,.50),.6),'LampSodium':glow('M_LampSodium',(1.,.46,.10),7.),'Beam':beam(),'Reed':foliage('M_Reed',(.05,.055,.018),(.15,.13,.055))}
def light():apply('orbit',moon=(.018,(.66,.78,1.)),glow=(.005,(.58,.72,1.)),haze=.0028,moon_yaw=-150.,moon_pitch=-24.)
