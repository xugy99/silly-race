"""Golf GTI wheels: 225/40 R18 on five split-spoke alloys, turned faces over dark pockets, red calipers."""
import math
import kit
import road_shapes as S,road_trim as T,road_wheels as W

R,RIM,WIDTH=.325,.2400,.225
PLACES={'WheelFL':(1.34,.758,R),'WheelFR':(1.34,-.758,R),'WheelRL':(-1.291,.758,R),'WheelRR':(-1.291,-.758,R)}

def build(body,m):
    M=kit.material;rubber=M('Tyre','rubber',(.016,.016,.017),.78);print_=M('TyrePrint','rubber',(.040,.040,.042),.65);alloy=M('Alloy','metal',(.60,.61,.62),.24,1.);cast=M('AlloyDark','metal',(.055,.057,.062),.36,.8);steel=M('Disc','metal',(.42,.41,.40),.34,1.);hat=M('DiscHat','metal',(.16,.16,.16),.55,.8);red=M('Caliper','plastic',(.42,.010,.010),.30)
    for name,at in PLACES.items():
        root,g=W.wheel_root(name,at);front=name[5]=='F'
        W.tyre(g,rubber,R,WIDTH,RIM,60,(('OCTANE',90,.022,.52),('SPORT GT',270,.016,.52),('225/40 R18',0,.010,.40),('225/40 R18',180,.010,.40)),print_);W.barrel(g,cast,RIM,WIDTH,face=WIDTH*.5*.86)
        x=WIDTH*.5*.86-.004;hub=.068                                     # spokes: a dark cast body and a turned face just above it
        for mirror in(False,True):
            path=[(.052,.021,x-.022,.030,.013),(.085,.0185,x-.018,.036,.0185),(.135,.0165,x-.010,.034,.029),(.180,.0155,x-.003,.028,.043),(.2300,.0190,x-.001,.022,.062)];W.spokes(g,cast,path,5,0,4,'SpokeBody',mirror,4.);W.spokes(g,alloy,[(r,w*.74,f+.0012,.004,o) for r,w,f,d,o in path[0:]],5,0,3,'SpokeFace',mirror,5.)
        S.ring(g,alloy,(x+.001,0,0),RIM-.0135,.0032,seg=112,sides=8,flat=.8)
        S.turned(g,cast,[(hub+.004,x-.070),(hub,x-.040),(hub-.004,x-.028),(hub-.014,x-.0205),(.036,x-.0185),(0,x-.0185)],seg=60,name='Hub');W.bolts(g,m.satin,m.pit,.056,x-.021,5,math.pi/5,.0085,.007);T.vw_badge(g,m.satin,m.gloss,(x-.012,0,0),(1,0,0),.031,.005)
        S.disc(g,m.gloss,(x-.016,0,0),.034,.012,(0,0,math.pi),40)
        W.brake_disc(g,steel,hat,.156 if front else .150,.025 if front else .014,-.016);S.box(g,m.rubber,(x-.006,0,-(RIM-.030)),(.020,.007,.007),.002,(0,.35,0),name='Valve')
        W.caliper(body,red,hat,at,.156 if front else .150,at[1]>0,not front,-.016,1. if front else .72)
