"""Unreal snow materials: ploughed road, banks, slopes and distant relief in one surface."""
from shader_graph import Graph,texture

def snow_ground(name,half,wall=1.1):
    """Masks as in wild_look.gravel_ground. The damp mask is clear ice here."""
    g=Graph(name);noise=texture('SurfaceNoise')
    c=g.custom(4,f'''
float d=M.y,h=M.x,o=K.x,ice=saturate(L.y);float edge=smoothstep({half}-.55,{half}+.30,d+(N1.g-.5)*.9);
float near=saturate(1-D/12000.);
// Fresh snow with a little blue in the hollows.
float3 fresh=lerp(float3(.76,.80,.86),float3(.87,.89,.91),saturate(A.r*1.25-.1))*lerp(1.,.90+.2*lerp(H.g,N2.r,saturate(1.-D/45000.)),.7);
// Packed road: grey-white crust, two polished tracks, tyre-torn streaks and grit from the plough.
float wander=(N2.r-.5)*.7;float wear=exp(-pow((abs(o-wander*.4)-.80)/.33,2.))+.6*exp(-pow((abs(o+1.4+wander)-.80)/.38,2.))*smoothstep(.35,.7,N2.g);wear=saturate(wear*(.6+.7*S.b));
float streak=T.g*.6+T.b*.4;
float3 crust=lerp(float3(.69,.725,.77),float3(.82,.845,.875),saturate(B.r*1.2-.15))*(.90+.16*N1.r);
float3 glaze=lerp(float3(.43,.51,.60),float3(.62,.69,.76),streak);
float3 way=lerp(crust,glaze,wear*.72);
way=lerp(way,float3(.42,.41,.40),smoothstep(.60,.86,N1.b*.55+streak*.45)*.30*(1-edge)*near);
// Clear blue ice with trapped air and cracks.
float crack=smoothstep(.035,.0,abs(S.r-.5))*.6+smoothstep(.02,.0,abs(N1.r-.52))*.5;
float gl=smoothstep(.36,.60,ice*(.62+.5*N1.r+.35*S.g)+(N1.g-.5)*.55*saturate(ice*3.));float3 clear=lerp(float3(.10,.185,.25),float3(.30,.42,.50),saturate(N1.b*.8+crack));way=lerp(way,clear,gl*.9);
float rough=lerp(lerp(.80,.46,wear*(.6+.5*S.g)),.10+.10*N1.r,gl);
// Ploughed wall: layers of older snow with dirt, bright broken crest.
float wall=smoothstep({half}+.75,{half}+1.05,d)*(1-smoothstep({half}+1.9,{half}+3.4,d))*smoothstep(.93,.70,VN.z);
float layer=sin(h*21.+N1.r*3.+N2.g*5.)*.5+.5;float3 side=lerp(float3(.52,.565,.62),float3(.76,.80,.84),layer*.65+.35*N1.g);side=lerp(side,float3(.33,.30,.26),smoothstep(.62,.9,layer*.5+N1.b*.5)*.38*smoothstep(1.3,.2,h));
float3 land=lerp(fresh,side,wall);
// Rock where the slope is too steep to hold snow, and dark firs on the far lower slopes.
float detail=saturate(1.-D/45000.);float up=VN.z+(N2.g-.5)*.22*detail+(N1.g-.5)*.10*near+((F.g-.5)*.20+(H.r-.5)*.24)*(1-detail);float farther=saturate((D-60000.)/160000.);
float3 side3=pow(abs(VN),5.);side3/=dot(side3,1.);R=RX*side3.x+R*side3.y+RZ*side3.z;
float bare=smoothstep(.72,.50,up)*smoothstep({half}+4.,{half}+9.,d);float ledge=smoothstep(.35,.62,F.r*.6+F.g*.4);
float3 stone=lerp(R*float3(.75,.86,1.02),dot(R,float3(.33,.34,.33)).xxx,.55)*(.7+.6*F.g);stone=lerp(stone,float3(.115,.12,.135)*(.55+.9*F.g),farther);
land=lerp(land,lerp(stone,fresh,ledge*.45),bare);
float wood=smoothstep(560.,380.,WP.z/100.+(F.b-.5)*170.)*smoothstep(.45,.75,up)*smoothstep(130000.,185000.,D);float trees=smoothstep(.34,.56,F.g*.5+F.b*.5);
land=lerp(land,lerp(float3(.022,.034,.038),float3(.17,.20,.235),N2.r*.35),wood*trees*.93);
float3 col=lerp(way,land,edge);rough=lerp(rough,lerp(.78,.88,bare),edge);return float4(col,rough);''',
        A=(g.sample(texture('SnowSoft_C'),g.world('rg',3.1)),'RGB'),B=(g.sample(texture('SnowCrust_C'),g.world('rg',1.5)),'RGB'),R=(g.sample(texture('AlpRock_C'),g.world('rb',7.5)),'RGB'),RX=(g.sample(texture('AlpRock_C'),g.world('gb',7.5)),'RGB'),RZ=(g.sample(texture('AlpRock_C'),g.world('rg',7.5)),'RGB'),T=(g.sample(noise,g.uv(0,.53,.021),'mask'),'RGBA'),
        N1=(g.sample(noise,g.world('rg',4.3),'mask'),'RGBA'),N2=(g.sample(noise,g.world('rg',37.),'mask'),'RGBA'),F=(g.sample(noise,g.world('rg',410.),'mask'),'RGBA'),S=(g.sample(noise,g.world('rg',1.7),'mask'),'RGBA'),H=(g.sample(noise,g.world('rg',1370.),'mask'),'RGBA'),
        M=g.uv(1),K=g.uv(2),L=g.uv(2),VN=g.node('VertexNormalWS'),D=g.node('PixelDepth'),WP=g.node('WorldPosition'))
    n=g.custom(3,f'''float d=M.y;float edge=smoothstep({half}-.55,{half}+.30,d);float k=saturate(1-D/7000.);float ice=smoothstep(.30,.62,L.y);
float wear=saturate(exp(-pow((abs(L.x)-.80)/.34,2.)));float3 n=lerp(lerp(B,A,.25),A,edge);n.xy*=lerp(lerp(.55,.25,wear),1.15,edge)*k*(1-ice*.9*(1-edge));
float3 side3=pow(abs(VN),5.);side3/=dot(side3,1.);R=RX*side3.x+R*side3.y+RZ*side3.z;float bare=smoothstep(.72,.50,VN.z)*smoothstep({half}+4.,{half}+9.,d);n.xy=lerp(n.xy,R.xy*1.3*saturate(1-D/60000.),bare);return normalize(n);''',
        A=(g.sample(texture('SnowSoft_N'),g.world('rg',3.1),'normal'),'RGB'),B=(g.sample(texture('SnowCrust_N'),g.world('rg',1.5),'normal'),'RGB'),R=(g.sample(texture('AlpRock_N'),g.world('rb',7.5),'normal'),'RGB'),RX=(g.sample(texture('AlpRock_N'),g.world('gb',7.5),'normal'),'RGB'),RZ=(g.sample(texture('AlpRock_N'),g.world('rg',7.5),'normal'),'RGB'),M=g.uv(1),L=g.uv(2),VN=g.node('VertexNormalWS'),D=g.node('PixelDepth'))
    g.out(base=g.channels(c,'rgb'),rough=g.channels(c,'a'),spec=.30,normal=n);return g.done('NANITE')
