"""Unreal editor script: meshes and surfaces for items, powers, particles, skid marks and weather.

Particles move on the GPU: an instance stores when and how it started, and the material works out the rest. The layout of
the instance data must match FOctaneParticles in Source/OctaneNative/Render/OctaneEffects.h.
"""
from pathlib import Path
import sys,traceback
sys.path.insert(0,str(Path(__file__).resolve().parent))
import shader_graph
from shader_graph import E,ML,TOOLS,Graph,texture
from ue_assets import IN,assign,import_glb,nanite,pipeline
import unreal as ue

DROPS=5200  # cards in the rain field, the same number as in Tools/effects/build.py
HOME='/Game/Generated/Effects';WEATHER='MPC_Weather'
# How far (cm) a material can carry an instance away from its place.
REACH={'Card':700.,'Chunk':700.,'EggShell':300.,'Mark':250.,'IceSpike':150.,'Plume':80.}
SCALARS={'Wet':0.,'Rain':0.,'Night':0.}
shader_graph.PIN.update(wpo=ue.MaterialProperty.MP_WORLD_POSITION_OFFSET)
ADDITIVE=ue.BlendMode.BLEND_ADDITIVE;DECAL=ue.MaterialDomain.MD_DEFERRED_DECAL

def weather():
    path=f'{HOME}/{WEATHER}';c=E.load_asset(path) if E.does_asset_exist(path) else TOOLS.create_asset(WEATHER,HOME,ue.MaterialParameterCollection,ue.MaterialParameterCollectionFactoryNew())
    if [str(p.get_editor_property('parameter_name')) for p in c.get_editor_property('scalar_parameters')]!=list(SCALARS):
        rows=[]
        for name,value in SCALARS.items():p=ue.CollectionScalarParameter();p.set_editor_property('parameter_name',name);p.set_editor_property('default_value',value);rows.append(p)
        c.set_editor_property('scalar_parameters',rows);E.save_asset(path,only_if_is_dirty=False)
    return c

class Effect(Graph):
    """Graph with the few extra nodes that effects need. All of them switch off shadows of the material itself."""
    def __init__(self,name,additive=False,decal=False,**options):
        super().__init__('effects/'+name,translucent=options.pop('translucent',additive or decal),**options);m=self.mat
        m.set_editor_property('material_domain',DECAL if decal else ue.MaterialDomain.MD_SURFACE)
        if additive:m.set_editor_property('blend_mode',ADDITIVE)
        self.weather=E.load_asset(f'{HOME}/{WEATHER}')
    def data(self,i):return self.node('PerInstanceCustomData',data_index=i,const_default_value=0.)
    def data3(self,i):return self.node('PerInstanceCustomData3Vector',data_index=i)
    def scalar(self,name,value=0.):return self.node('ScalarParameter',parameter_name=name,default_value=float(value))
    def vector(self,name,value=(0,0,0)):return (self.node('VectorParameter',parameter_name=name,default_value=ue.LinearColor(*value,1.)),'RGB')
    def shared(self,name):return self.node('CollectionParameter',collection=self.weather,parameter_name=name)
    def vertex(self,source):n=self.node('VertexInterpolator');self.link(source,n,'');return n
    def exposed(self,source):
        """Brightness relative to the picture: 1 is white by day and by night."""
        n=self.node('EyeAdaptationInverse');self.link(source,n,'');return n
    def noise(self,uv):return (self.sample(texture('SurfaceNoise'),uv,'mask'),'RGBA')
    def soft(self,cm):return self.node('DepthFade',opacity_default=1.,fade_distance_default=float(cm))
    def local(self):return self.node('PreSkinnedPosition')
    def finish(self,*usage):return self.done(*usage)

# ------------------------------------------------------------------ particles
DEAD='if(T<0||T>L)return -P;'
MOVE='float3 v0=float3(V.x,V.y,V.z);float slow=K>.001?(1-exp(-K*T))/K:T;float3 at=v0*slow+float3(0,0,.5*G*T*T);'
def _moving(g):
    age=g.custom(1,'return Now-B;',Now=g.node('Time'),B=g.data(0));return dict(P=g.local(),T=age,L=g.data(1),V=g.data3(2),G=g.data(5),K=g.data(6),S0=g.data(7),S1=g.data(8),Q=g.data(13),U=g.uv())
def _carried(g):
    """Age 0..1, seed, colour and strength for the pixel stage."""
    return dict(A=g.vertex(g.custom(1,'return saturate((Now-B)/max(L,.001));',Now=g.node('Time'),B=g.data(0),L=g.data(1))),Q=g.vertex(g.data(13)),C=g.vertex(g.data3(9)),W=g.vertex(g.data(12)))

def smoke():
    """Tyre smoke, dust, spray and frost mist: soft lit puffs that break up while they grow. Thin near the camera, so the road stays in view."""
    g=Effect('M_Smoke',translucent=True,two_sided=True);g.mat.set_editor_property('translucency_lighting_mode',ue.TranslucencyLightingMode.TLM_VOLUMETRIC_NON_DIRECTIONAL)
    m=_moving(g);g.out(wpo=g.custom(3,DEAD+MOVE+'''float a=saturate(T/L);float size=lerp(S0,S1,1-(1-a)*(1-a));float spin=Q*6.283+T*(Q-.5)*1.6;float2 c=U-.5;float2 r=float2(c.x*cos(spin)-c.y*sin(spin),c.x*sin(spin)+c.y*cos(spin));
at+=float3(sin(T*2.1+Q*20.),cos(T*1.7+Q*31.),0)*size*.10;float3 off=(ResolvedView.ViewRight*r.x+ResolvedView.ViewUp*r.y)*size;float3 now=v0*exp(-K*T);float speed=length(now);
off+=now/max(speed,1.)*dot(off,now/max(speed,1.))*clamp(speed*.0016,0,1.5);return at+off-P;''',**m))
    c=_carried(g);n1=g.noise(g.custom(2,'return U*.55+float2(Q*7.1,Q*3.7+A*.12);',U=g.uv(),Q=c['Q'],A=c['A']));n2=g.noise(g.custom(2,'return U*1.7+float2(Q*3.3-A*.2,Q*9.1);',U=g.uv(),Q=c['Q'],A=c['A']))
    a=g.custom(1,'''float2 c=U*2-1;float r=length(c);float n=N1.r*.62+N2.g*.38;float body=saturate(1-r);body=smoothstep(.05,.62,body+(n-.5)*1.5*(.6+A)*saturate(r*1.6));
float torn=smoothstep(A*.75-.15,A*.75+.35,n+.18*(1-r));return saturate(body*torn*smoothstep(0,.06,A)*pow(1-A,1.4)*W*F*saturate((D-120.)/330.)*lerp(.30,1.,smoothstep(500.,2400.,D)));''',U=g.uv(),N1=n1,N2=n2,A=c['A'],W=c['W'],F=g.soft(55.),D=g.node('PixelDepth'))
    g.out(base=g.custom(3,'return C*(.82+.36*N.r);',C=c['C'],N=n1),opacity=a,rough=1.,spec=0.);return g.finish('INSTANCED_STATIC_MESHES')

def spark():
    """Hot streaks: they follow their own path, cool from white to their colour, and fall."""
    g=Effect('M_Spark',additive=True,shading='UNLIT',two_sided=True);m=_moving(g)
    g.out(wpo=g.custom(3,DEAD+MOVE+'''float3 now=v0*exp(-K*T)+float3(0,0,G*T);float speed=length(now);float3 along=now/max(speed,1.);float3 look=normalize(ResolvedView.ViewForward);float3 side=normalize(cross(along,look)+1e-4);
float reach=clamp(speed*.022,S0*1.5,S1*14.);float2 c=U-.5;return at+along*c.x*reach+side*c.y*S0-P;''',**m))
    c=_carried(g);e=g.custom(3,'''float2 c=abs(U*2-1);float core=pow(saturate(1-c.y),2.2)*pow(saturate(1-c.x),.7);float heat=pow(1-A,1.5)*(.75+.5*frac(Q*17.+A*9.));return lerp(C,float3(1,.93,.8),saturate(heat*heat*1.1-.25)*core)*core*heat*W;''',U=g.uv(),**c)
    g.out(emissive=g.exposed(e));return g.finish('INSTANCED_STATIC_MESHES')

def fire():
    """Rolling fire for explosions and jet ends: turns from white through its colour into dark soot."""
    g=Effect('M_Fire',additive=True,shading='UNLIT',two_sided=True);m=_moving(g)
    g.out(wpo=g.custom(3,DEAD+MOVE+'float a=saturate(T/L);float size=lerp(S0,S1,1-pow(1-a,3));float spin=Q*6.283+T*(Q-.5)*3.;float2 c=U-.5;float2 r=float2(c.x*cos(spin)-c.y*sin(spin),c.x*sin(spin)+c.y*cos(spin));return at+(ResolvedView.ViewRight*r.x+ResolvedView.ViewUp*r.y)*size-P;',**m))
    c=_carried(g);n=g.noise(g.custom(2,'return U*.8+float2(Q*5.3,Q*8.9-A*.55);',U=g.uv(),Q=c['Q'],A=c['A']));n2=g.noise(g.custom(2,'return U*2.1+float2(Q*2.3+A*.3,Q*6.1);',U=g.uv(),Q=c['Q'],A=c['A']))
    e=g.custom(3,'''float r=length(U*2-1);float n=N.r*.6+M.g*.4;float body=smoothstep(0,.5,1-r+(n-.55)*.9);float hot=saturate(body*(1.35-A*1.7)+(n-.5)*.8);
float3 col=C*hot*1.3+lerp(C,1,.75)*pow(hot,4)*3.;return col*body*smoothstep(1.,.55,A)*W*F;''',U=g.uv(),N=n,M=n2,F=g.soft(40.),**c)
    g.out(emissive=g.exposed(e));return g.finish('INSTANCED_STATIC_MESHES')

def debris():
    """Solid pieces that tumble: stones, egg shell, carbon and ice."""
    g=Effect('M_Debris',two_sided=True);m=_moving(g);m.pop('U')
    g.out(wpo=g.custom(3,DEAD+MOVE+'''float spin=(Q-.5)*34.*(1-exp(-2.5*T));float3 axis=normalize(float3(Q-.3,frac(Q*7.)-.5,frac(Q*13.)-.4));float3 p=P*S0*.01;float c=cos(spin),s=sin(spin);
float3 r=p*c+cross(axis,p)*s+axis*dot(axis,p)*(1-c);r*=saturate((L-T)*4.);at.z=max(at.z,-S1);return at+r-P;''',**m))
    c=_carried(g);g.out(base=c['C'],rough=.75,spec=.3,normal=g.node('Constant3Vector',constant=ue.LinearColor(0,0,1,1)));return g.finish('INSTANCED_STATIC_MESHES')

# ------------------------------------------------------------------ marks on the road
def skid():
    """Rubber, ruts or packed snow. Data: 0-2 direction, 3-4 end shears, 5-6 strength at both ends, 7 birth, 8 kind, 9-11 colour."""
    g=Effect('M_Skid',decal=True)
    g.out(wpo=g.custom(3,'float e=P.x>50?B:A;return D*e*(P.y/50.)+float3(0,0,1.2);',P=g.local(),D=g.data3(0),A=g.data(3),B=g.data(4)))
    power=g.vertex(g.custom(1,'return lerp(A,B,saturate(P.x/100))*saturate(1-(T-K)/150.);',P=g.local(),A=g.data(5),B=g.data(6),T=g.node('Time'),K=g.data(7)));kind=g.vertex(g.data(8));n=g.noise(g.world('rg',.9));f=g.noise(g.world('rg',.13))
    g.out(base=g.vertex(g.data3(9)),rough=g.custom(1,'return lerp(.55,.95,K);',K=kind),
        opacity=g.custom(1,'''float x=abs(V.y*2-1);float edge=smoothstep(1.,.72,x);float ribs=lerp(1,.62+.38*step(.35,frac(V.y*4.)),.5);float grit=lerp(.55+.75*N.r,.7+.5*F.g,.5);float berm=lerp(1.,smoothstep(.2,.9,x)*.6+.55,K);return saturate(P*edge*ribs*grit*berm);''',V=g.uv(),N=n,F=f,P=power,K=kind))
    return g.finish('INSTANCED_STATIC_MESHES')

def ground_marks():
    """Projected decals that fade with the parameter Fade: scorch, frost and egg."""
    g=Effect('M_Scorch',decal=True);n=g.noise(g.uv(0,1.4,1.4));n2=g.noise(g.uv(0,4.,4.));fade=g.scalar('Fade',1.);heat=g.scalar('Heat',0.)
    mask=g.custom(1,'float2 c=U*2-1;float r=length(c);float a=atan2(c.y,c.x);float rays=.5+.5*sin(a*13.+N.r*9.);float edge=.52+.22*N.r+.2*rays*M.g;return smoothstep(edge+.12,edge-.38,r);',U=g.uv(),N=n,M=n2)
    g.out(base=g.custom(3,'return lerp(float3(.006,.005,.005),float3(.05,.045,.04),M.g*.4);',M=n2),rough=.92,opacity=g.custom(1,'return saturate(K*(.7+.4*M.r)*F*.92);',K=mask,M=n2,F=fade),
        emissive=g.exposed(g.custom(3,'float crack=pow(saturate(1-abs(N.g-.5)*5),3)*K;return float3(1.,.22,.03)*crack*H*3.;',N=n2,K=mask,H=heat)));g.finish()
    g=Effect('M_Frost',decal=True);n=g.noise(g.uv(0,1.1,1.1));n2=g.noise(g.uv(0,6.,6.));fade=g.scalar('Fade',1.)
    mask=g.custom(1,'float r=length(U*2-1);float a=atan2(U.y*2-1,U.x*2-1);float fern=pow(abs(sin(a*17.+N.r*7.)),3)*.25;return smoothstep(.98,.45,r+(N.r-.5)*.5-fern*.4);',U=g.uv(),N=n)
    g.out(base=g.custom(3,'return lerp(float3(.55,.72,.86),float3(.86,.93,.98),M.r);',M=n2),rough=g.custom(1,'return lerp(.16,.6,M.g);',M=n2),opacity=g.custom(1,'return saturate(K*(.35+.8*M.r)*F);',K=mask,M=n2,F=fade));g.finish()
    g=Effect('M_Yolk',decal=True);n=g.noise(g.uv(0,.9,.9));fade=g.scalar('Fade',1.)
    g.out(base=g.custom(3,'float r=length(U*2-1+(N.rg-.5)*.3);return lerp(float3(.95,.38,.01),float3(.82,.80,.70),smoothstep(.30,.36,r));',U=g.uv(),N=n),rough=.08,
        opacity=g.custom(1,'float2 c=U*2-1;float r=length(c);float a=atan2(c.y,c.x);float lobes=.62+.16*sin(a*5.+N.r*6.)+.12*sin(a*9.+2.);float yolk=smoothstep(.36,.30,length(c+(N.rg-.5)*.3));return saturate(max(yolk,.72*smoothstep(lobes+.05,lobes-.03,r))*F);',U=g.uv(),N=n,F=fade));g.finish()

# ------------------------------------------------------------------ items and powers
def crate():
    out={}
    g=Effect('M_BoxFrame');n=g.noise(g.uv(0,2.,2.));g.out(base=g.custom(3,'return float3(.045,.05,.06)*(.8+.4*N.r);',N=n),metal=.9,rough=g.custom(1,'return .24+.2*N.g;',N=n),spec=.5);out['BoxFrame']=g.finish('INSTANCED_STATIC_MESHES')
    g=Effect('M_BoxEdge');v=g.node('LocalPosition');g.out(base=.0,rough=.3,emissive=g.exposed(g.custom(3,'float run=.5+.5*sin(dot(P,float3(.09,.09,.13))-T*5.);return float3(.03,.62,1.)*(3.+6.*pow(run,6));',P=v,T=g.node('Time'))));out['BoxEdge']=g.finish('INSTANCED_STATIC_MESHES')
    g=Effect('M_BoxGlass',translucent=True);f=g.node('Fresnel',exponent=2.6,base_reflect_fraction=.04)
    g.out(base=g.node('Constant3Vector',constant=ue.LinearColor(.02,.16,.24,1)),rough=.06,spec=.6,metal=0.,opacity=g.custom(1,'return .10+.55*F;',F=f),emissive=g.exposed(g.custom(3,'float scan=pow(saturate(sin(P.z*.055-T*2.2)),24);return float3(.02,.42,.75)*(F*.42+scan*.35);',F=f,P=g.node('LocalPosition'),T=g.node('Time'))));out['BoxGlass']=g.finish('INSTANCED_STATIC_MESHES')
    g=Effect('M_BoxCore');f=g.node('Fresnel',exponent=1.5,base_reflect_fraction=.1);g.out(base=g.node('Constant3Vector',constant=ue.LinearColor(.4,.12,.01,1)),rough=.2,emissive=g.exposed(g.custom(3,'return lerp(float3(1.,.34,.02)*2.2,float3(1.,.8,.35)*5.,F)*(.85+.15*sin(T*7.));',F=f,T=g.node('Time'))));out['BoxCore']=g.finish('INSTANCED_STATIC_MESHES')
    return out
def egg():
    out={};g=Effect('M_Egg',shading='CLEAR_COAT');n=g.noise(g.uv(0,5.,5.));p=g.vertex(g.local())
    g.out(base=g.custom(3,'''float a=atan2(P.y,P.x);float zig=abs(frac(a*2.2282)-.5)*7.;float band=smoothstep(1.4,.9,abs(P.z-44.-zig+1.7))+smoothstep(1.4,.9,abs(P.z-52.-zig+1.7));float speck=smoothstep(.70,.76,N.g)*.6;
float3 c=lerp(float3(.86,.40,.045),float3(.95,.88,.70),saturate(band));return lerp(c,float3(.35,.13,.02),speck*(1-saturate(band)));''',P=p,N=n),metal=.35,rough=.32,spec=.5,coat=1.,coat_rough=.05);out['Egg']=g.finish('INSTANCED_STATIC_MESHES')
    g=Effect('M_EggShell',two_sided=True);g.out(base=g.node('Constant3Vector',constant=ue.LinearColor(.85,.62,.30,1)),rough=.45);out['EggShell']=g.finish('INSTANCED_STATIC_MESHES');return out
def missile():
    out={}
    for name,colour,metal,rough in (('MissileBody',(.62,.62,.60),.75,.30),('MissileRed',(.62,.015,.01),.1,.28),('MissileDark',(.02,.021,.024),.6,.4),('MissileSeeker',(.01,.014,.022),.3,.06)):
        g=Effect('M_'+name);n=g.noise(g.uv(0,3.,3.));g.out(base=g.custom(3,'return C*(.82+.3*N.r)*(1-.25*smoothstep(.62,.8,N.g));',C=g.node('Constant3Vector',constant=ue.LinearColor(*colour,1)),N=n),metal=metal,rough=g.custom(1,f'return {rough}+.18*N.g;',N=n));out[name]=g.finish('INSTANCED_STATIC_MESHES')
    return out
def ice():
    """Clear hard ice: bright rims, cracks inside, cold light from within. Data 0 birth, 1 life: it shoots up and then sinks."""
    g=Effect('M_Ice',shading='SUBSURFACE');n=g.noise(g.uv(0,2.,2.));f=g.node('Fresnel',exponent=2.2,base_reflect_fraction=.06);w=g.noise(g.world('rb',.5))
    g.out(wpo=g.custom(3,'float t=N-B;float up=saturate(t/.16);up=1-pow(1-up,3);float down=saturate((B+L-N)/.5);return L>0?float3(0,0,P.z*(up*down-1)*Z-8*(1-down)):0;',N=g.node('Time'),B=g.data(0),L=g.data(1),Z=g.data(2),P=g.local()))
    g.out(base=g.custom(3,'return lerp(float3(.22,.46,.62),float3(.80,.92,.98),saturate(F*.8+smoothstep(.6,.75,W.a+W.g*.4)*.6));',F=f,W=w),subsurface=g.node('Constant3Vector',constant=ue.LinearColor(.18,.55,.85,1)),opacity=.35,rough=g.custom(1,'return .05+.22*W.g;',W=w),spec=.7,
        emissive=g.exposed(g.custom(3,'float crack=pow(saturate(1-abs(W.r-.5)*7),2);return float3(.05,.38,.75)*(.05+.35*F+.16*crack);',F=f,W=w)));return g.finish('INSTANCED_STATIC_MESHES')
def shield():
    """Energy bubble: hexagon cells, bright rim, and a wave from the last hit. Parameters: Power 0..1, Hit 0..1."""
    g=Effect('M_Shield',additive=True,shading='UNLIT',two_sided=True);f=g.node('Fresnel',exponent=3.2,base_reflect_fraction=.02);p=g.vertex(g.local())
    e=g.custom(3,'''float3 n=normalize(P);float3 w=pow(abs(n),6);w/=w.x+w.y+w.z;float cell=0;
for(int k=0;k<3;k++){float2 q=(k==0?n.yz:k==1?n.xz:n.xy)*7.;float2 s=float2(1,1.7320508);float2 a=fmod(abs(q)+s*50.,s)-s*.5,b=fmod(abs(q)+s*50.+s*.5,s)-s*.5;float2 g2=dot(a,a)<dot(b,b)?a:b;g2=abs(g2);float d=.5-max(dot(g2,s*.5),g2.x);cell+=smoothstep(.055,.01,d)*(k==0?w.x:k==1?w.y:w.z);}
float wave=pow(saturate(1-abs(n.z*.5+.5-frac(T*.55))*7.),2);float hit=H*pow(saturate(1-abs(length(n-D)-(1-H)*2.)*3.2),2);
float ground=saturate(n.z*3.+.9);return (float3(.03,.42,1.)*(F*1.5+cell*(.10+.55*wave+.35*F))+float3(.45,.85,1.)*(hit*(1.2+cell*3.)))*K*ground;''',P=p,F=f,T=g.node('Time'),K=g.scalar('Power',1.),H=g.scalar('Hit',0.),D=g.vector('Side',(1,0,0)))
    g.out(emissive=g.exposed(e));return g.finish()
def plume():
    """Jet flame: narrow supersonic core with shock diamonds, ragged coloured mantle. The mesh is a unit cone towards -X.
    Seen along its axis a shell is only rings, so it fades there and the fire puffs of the jet take over."""
    g=Effect('M_Plume',additive=True,shading='UNLIT',two_sided=True);t=g.node('Time');seed=g.scalar('Seed',0.)
    sway=g.custom(3,'float u=-P.x/100.;float a=u*21-T*34+S*9;float2 bend=float2(sin(a*.41),cos(a*.53))*u*u*34.;float swell=.12*sin(a)+.09*sin(a*2.3+1.);return float3(0,P.y*swell+bend.x,P.z*swell+bend.y);',P=g.local(),T=t,S=seed)
    world=g.node('Transform',transform_source_type=ue.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_LOCAL,transform_type=ue.MaterialVectorCoordTransform.TRANSFORM_WORLD);g.link(sway,world,'');g.out(wpo=world)
    axis=g.node('Transform',transform_source_type=ue.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_LOCAL,transform_type=ue.MaterialVectorCoordTransform.TRANSFORM_WORLD);g.link(g.node('Constant3Vector',constant=ue.LinearColor(1,0,0,1)),axis,'')
    n=g.noise(g.custom(2,'return float2(U.x*2.,U.y*.55-T*1.9)+S;',U=g.uv(),T=t,S=seed));n2=g.noise(g.custom(2,'return float2(U.x*4.+U.y,U.y*1.6-T*4.3)+S*3.;',U=g.uv(),T=t,S=seed))
    e=g.custom(3,'''float u=U.y;float along=abs(dot(normalize(X),V));float face=pow(saturate(abs(dot(N,V))),lerp(1.6,3.,along))*lerp(1.,.12,smoothstep(.55,.95,along));float flame=saturate(.35+1.1*(A.r*.6+B.g*.4)-u*.62);float body=face*flame*smoothstep(1.,.35,u)*smoothstep(-.02,.05,u);
float diamond=pow(.5+.5*cos(u*34.),5)*smoothstep(.62,.05,u);float3 mantle=C*body*5.2;float3 core=lerp(C,1.,.55)*pow(face,3)*(smoothstep(.6,.0,u)*2.2+diamond*4.);return lerp(mantle,core,M)*K;''',
        X=axis,U=g.uv(),N=g.node('PixelNormalWS'),V=g.node('CameraVectorWS'),A=n,B=n2,C=g.vector('Color',(.1,.5,1)),M=g.scalar('Core',0.),K=g.scalar('Power',1.))
    g.out(emissive=g.exposed(e));return g.finish()
def bolt():
    """Lightning between two points: the unit strip is bent along Delta (cm) by a jagged path that jumps 24 times a second."""
    g=Effect('M_Bolt',additive=True,shading='UNLIT',two_sided=True);t=g.node('Time')
    common='float u=saturate(P.x/100.);float tick=floor(T*24.)+S*13.7;'
    g.out(wpo=g.custom(3,common+'''float len=max(length(D),1.);float3 d=D/len;float3 a=normalize(cross(d,float3(.31,.17,.93)));float3 b=cross(d,a);float2 j=0;float amp=1,f=5.;
for(int k=0;k<4;k++){float x=u*f;float i=floor(x),r=frac(x);float2 h0=frac(sin(float2(i,i+7.3)*127.1+tick*311.7+k*17.)*43758.5)-.5,h1=frac(sin(float2(i+1,i+8.3)*127.1+tick*311.7+k*17.)*43758.5)-.5;j+=lerp(h0,h1,r)*amp;amp*=.52;f*=2.3;}
float ends=saturate(u*(1-u)*7.);float3 at=D*u+(a*j.x+b*abs(j.y)*1.2)*len*J*ends;float3 side=normalize(cross(d,ResolvedView.ViewForward)+1e-3);return at+side*(P.y/50.)*W-P;''',P=g.local(),T=t,S=g.scalar('Seed',0.),D=g.vector('Delta',(100,0,0)),J=g.scalar('Jag',.13),W=g.scalar('Width',9.)))
    g.out(emissive=g.exposed(g.custom(3,common+'float x=abs(U.y*2-1);float core=smoothstep(.16,.04,x),halo=pow(saturate(1-x),3);float blink=.55+.45*frac(sin(tick*91.7)*4375.5);return (C*halo*1.5+lerp(C,1.,.85)*core*9.)*K*blink;',P=g.custom(3,'return float3(U.x*100.,0,0);',U=g.uv()),T=t,S=g.scalar('Seed',0.),U=g.uv(),C=g.vector('Color',(.25,.45,1)),K=g.scalar('Power',1.))))
    return g.finish()
def burst():
    """Shock wave ring and fire ball. Parameter Fade runs from 1 to 0."""
    g=Effect('M_Ring',additive=True,shading='UNLIT',two_sided=True);n=g.noise(g.uv(0,1.,.7));g.out(emissive=g.exposed(g.custom(3,'float v=U.y;float rim=smoothstep(0,.75,v)*smoothstep(1.,.86,v);return C*(rim*(.5+N.r)+pow(rim,6)*2.)*K*K*2.;',U=g.uv(),N=n,C=g.vector('Color',(1,.5,.2)),K=g.scalar('Fade',1.))));g.finish()
    g=Effect('M_Flash',additive=True,shading='UNLIT');g.out(emissive=g.exposed(g.custom(3,'float f=pow(saturate(dot(N,V)),2.2);return lerp(C,1,f)*f*K*K*7.;',N=g.node('PixelNormalWS'),V=g.node('CameraVectorWS'),C=g.vector('Color',(1,.5,.2)),K=g.scalar('Fade',1.))));g.finish()

# ------------------------------------------------------------------ weather
def rain():
    """Drops or flakes in a box that follows the camera. Every card wraps around, so the field never ends."""
    for name,snow in (('M_Rain',0),('M_Snow',1)):
        g=Effect(name,shading='UNLIT',translucent=True,two_sided=True)
        inputs=dict(P=g.local(),U=g.uv(),T=g.node('Time'),A=g.vector('Anchor'),V=g.vector('Fall',(0,0,-900)),C=g.vector('Travel'))
        wrap='float3 size=float3(2600,2600,1500);float2 c=U-.5;float id=floor((P.x/100.+.5)*%d.);float4 h=frac(sin(id*float4(12.9898,78.233,39.425,4.898)+1.7)*43758.5453);float3 seed=h.xyz;float k=h.w;'%DROPS+'float3 drift=V*(.8+.4*k)*T;'
        sway='drift+=float3(sin(T*1.3+k*40.),cos(T*1.1+k*23.),0)*42.;' if snow else ''
        shape='float d=length(at);float s=lerp(1.8,4.4,k)*(1+d/1100.);return at+(ResolvedView.ViewRight*c.x+ResolvedView.ViewUp*c.y)*s-P;' if snow else 'float3 move=V-C;float speed=length(move);float3 along=move/max(speed,1.);float3 side=normalize(cross(along,normalize(at+.1))+1e-4);float far=length(at);return at+along*c.y*clamp(speed*.014,16.,95.)+side*c.x*(.32+far/2600.)-P;'
        g.out(wpo=g.custom(3,wrap+sway+'float3 at=(frac(seed+(drift-A)/size)-.5)*size;'+shape,**inputs))
        fade=g.custom(1,'return saturate((D-%d.)/250.)*saturate(2.2-D/900.);'%(60 if snow else 150),D=g.node('PixelDepth'))
        if snow:g.out(emissive=g.exposed(g.custom(3,'return lerp(float3(.98,1.,1.04),float3(.16,.18,.22),N);',N=g.scalar('Dark'))),opacity=g.custom(1,'float r=length(U*2-1);return smoothstep(1.,.25,r)*F*.9;',U=g.uv(),F=fade))
        else:g.out(emissive=g.exposed(g.custom(3,'return lerp(float3(.60,.66,.74),float3(.16,.19,.26),N);',N=g.scalar('Dark'))),opacity=g.custom(1,'float x=1-abs(U.x*2-1),y=1-abs(U.y*2-1);return x*sqrt(y)*F*.12;',U=g.uv(),F=fade))
        g.finish()
def night():
    """Star sky for circuits made for daylight, and the lamps and screens that glow in it."""
    g=Effect('M_StarSky',shading='UNLIT',two_sided=True);g.mat.set_editor_property('is_sky',True);v=g.node('CameraVectorWS')
    uv=lambda k:g.custom(2,f'float3 d=-V;return d.xy/max(d.z+.12,.06)*{k};',V=v)
    g.out(emissive=g.custom(3,'''float3 d=-V;float up=saturate(d.z);float3 c=lerp(float3(.017,.026,.046),float3(.0016,.0026,.0062),1-exp(-up*5.));
float n=A.r*.6+B.r*.3+B.g*.1;float cover=lerp(smoothstep(.50,.74,n),1.,O)*smoothstep(.0,.10,up);
float3 q=d*260.,cell=floor(q);float3 h=frac(sin(float3(dot(cell,float3(12.9,78.2,37.7)),dot(cell,float3(39.3,11.1,83.1)),dot(cell,float3(73.1,52.2,9.7))))*43758.5);float dotted=smoothstep(.30,.0,length(frac(q)-.25-.5*h));
c+=step(.988,h.x)*dotted*(.05+.55*pow(h.y,6.))*lerp(float3(1.,.86,.72),float3(.74,.86,1.),h.z)*smoothstep(.03,.25,up);
return lerp(c,float3(.0052,.0072,.0115)*(1-.5*up),cover)*K;''',V=v,A=g.noise(uv(.06)),B=g.noise(uv(.21)),O=g.scalar('Overcast'),K=g.scalar('White',12.7)));g.finish()
    g=Effect('M_NightGlow',shading='UNLIT');g.out(emissive=g.exposed(g.custom(3,'return C*K;',C=g.vector('Color',(1,1,1)),K=g.scalar('Power',1.))));g.finish('NANITE','INSTANCED_STATIC_MESHES')
def wet():
    """Water on the road, as two thin layers over the road mesh: one darkens the asphalt, one makes it shine."""
    puddle='float low=N.r*.6+M.g*.4;float pool=smoothstep(.50,.64,low);'
    for name,gloss in (('M_WetDark',0),('M_WetGloss',1)):
        g=Effect(name,decal=True);n=g.noise(g.world('rg',19.));m=g.noise(g.world('rg',4.7));w=g.shared('Wet')
        g.out(wpo=g.node('Constant3Vector',constant=ue.LinearColor(0,0,.6+.5*gloss,1)))
        if not gloss:g.out(base=g.node('Constant3Vector',constant=ue.LinearColor(.004,.0045,.005,1)),opacity=g.custom(1,puddle+'return W*(.34+.26*pool);',N=n,M=m,W=w))
        else:
            rings=g.custom(3,'''float2 n=0;for(int k=0;k<2;k++){float2 q=P.xy/(k?17.:26.)+k*.37;float2 id=floor(q),f=frac(q)-.5;float h=frac(sin(dot(id,float2(127.1,311.7)))*43758.5);float t=frac(T*(1.3+h)+h*7.);float2 o=(float2(h,frac(h*57.))-.5)*.5;float r=length(f-o);
float ring=sin((r-t*.5)*52.)*smoothstep(.10,0.,abs(r-t*.5))*(1-t);n+=normalize(f-o+1e-3)*ring;}return normalize(float3(n*.42*R*saturate(1-D/1800.),1));''',P=g.node('WorldPosition'),T=g.node('Time'),R=g.shared('Rain'),D=g.node('PixelDepth'))
            g.out(normal=rings,rough=g.custom(1,puddle+'return lerp(.20,.035,pool);',N=n,M=m),spec=.5,metal=0.,opacity=g.custom(1,puddle+'return W*lerp(.72,.97,pool);',N=n,M=m,W=w))
        g.finish()

def apply():
    weather();surfaces={**crate(),**egg(),**missile(),'Ice':ice(),'Shield':shield(),'Plume':plume(),'Bolt':bolt(),'Card':smoke(),'Mark':skid(),'Chunk':debris()}
    spark();fire();ground_marks();burst();rain();night();wet()
    surfaces.update({name:E.load_asset(f'{shader_graph.TARGET}/effects/{asset}') for name,asset in (('Ring','M_Ring'),('Ball','M_Flash'),('Rain','M_Rain'))})
    parts=import_glb(IN/'Effects.glb',HOME,pipeline(distance_fields=0.,precise_uvs=True,build_nanite=False))
    for name,mesh in parts.items():
        nanite(mesh,False);reach=REACH.get(name)
        if reach:  # the material moves these, so the engine must not cull them by the size of the bare mesh
            for side in ('positive','negative'):mesh.set_editor_property(side+'_bounds_extension',ue.Vector(reach,reach,reach))
    assign(parts.values(),surfaces);ue.log('OCTANE_EFFECTS_OK')

if __name__=='__main__':
    try:apply()
    except Exception:ue.log_error(traceback.format_exc());raise
