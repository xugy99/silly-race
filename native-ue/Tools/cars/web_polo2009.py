"""Paint and cabin look of the owner's own web Polo in Unreal: Shanghai VW Polo 9N3 1.4 AT Highline, 2009. The shape stays the web shape.

Colours follow photos of the real car (docs/credits/polo2009.md): anthracite dash and centre stack, warm beige lower half,
blue lit dials with white-blue numerals and red needles, polished selector plate.
"""
import kit,road_dials as D

ART=kit.ROOT/'GeneratedInput/cars/polo2009/web_art'
ICE,BLUE,RED,BLACK=(.84,.90,1.),(.36,.50,1.),(.92,.16,.10),(.035,.036,.040)
PLAIN='Trebuchet MS';SWEEP=(-135,135)                                      # the web needles turn over these angles

def lit(name,size,draw,ground=BLACK,alpha=1.,light=.8):
    """A printed face: the picture itself, and the same print on black as its light."""
    day,night=D.Picture(*size,ground,alpha),D.Picture(*size,(0,0,0),alpha);draw(day);draw(night);day.noise(.004)
    return {'color':(1.,1.,1.),'spec':.4,'rough':.5,'emissive':(light,)*3,'maps':{'base':day.save(ART/f'look_{name}.png'),'glow':night.save(ART/f'look_{name}_light.png')}}
def dial(labels,steps,every,unit,red=None):
    def draw(p):
        c=(512,512);p.arc(c,470,-137,137,7,BLUE);p.scale(c,470,*SWEEP,steps,every,58,30,9,5,ICE)
        if red:p.arc(c,470,red,137,8,RED);p.scale(c,470,red,135,4,4,58,34,9,6,RED)
        p.numbers(c,352,*SWEEP,labels,70 if len(labels)<10 else 62,ICE,PLAIN,1.04);[p.text(s,(512,650+44*i),36,ICE,PLAIN) for i,s in enumerate(unit)]
    return draw
def gauges(p):
    """Coolant and fuel scales. The needles rest where the web car draws them."""
    for x,labels in((143,('50','90','130')),(369,('0','1/2','1/1'))):
        c=(x,176);p.arc(c,112,-60,60,4,BLUE);p.scale(c,112,-60,60,8,4,20,12,5,3,ICE)
        for s,a,b in zip(labels,(-64,27,64),(120,102,120)):p.text(s,(x+a,b),21,ICE,PLAIN)
        p.arc(c,112,47 if x<200 else -60,60 if x<200 else -47,6,RED);p.line(c,(x,72),5,RED);p.disc(c,24,(.09,.09,.095))
def window(label):
    def draw(p):
        p.box(2,2,254,126 if label!='gear' else 126,8,(.05,.11,.55))
        if label!='gear':p.text(label,(64,64),40,(.72,.80,1.),PLAIN+' Bold')
    return draw
def radio(p):
    """Green display of the radio. The game writes the times."""
    p.box(1,1,1023,143,8,(.06,.16,.08))
    for s,x in(('LAST',-4.75),('BEST',.55)):p.text(s,((x+5.31)*1024/10.62,74),42,(.45,.82,.50),'Arial Bold')
def ranges(p):
    """P R N D S in dark oval windows of the polished plate. The live gear stands in the cluster."""
    for i,s in enumerate('PRNDS'):y=61+i*98;p.box(34,y-36,94,y+36,29,(.03,.03,.033));p.text(s,(64,y),38,(.80,.80,.78),'Arial Bold')
    p.p=p.p[:,::-1].copy()                                                 # the web strip is seen from its back

beige=lambda c,rough=.62:{'color':c,'rough':rough,'emissive':None}
stack=lambda c=(.050,.0505,.053),rough=.52:{'color':c,'rough':rough,'metal':0.,'coat':None,'emissive':None}
dash=lambda:{'color':(.74,.735,.74),'rough':.6,'emissive':None}
TRIM,ROOF=(.70,.555,.375),(.66,.60,.49)                                    # linear, before the leather grain picture (average .78)
LOOKS={
    'Polo_China_2009_OEM_silver_metallic':{'finish':'paint','color':(.485,.493,.503),'metal':.50,'rough':.35,'coat':None,'flake':.34,'sparkle':.55},
    'Highline_warm_ivory_leather':beige(TRIM),'Highline_ivory_lower_trim':beige(TRIM),'web_c2b49b_77_0':beige(TRIM),'web_bfb092_82_0':beige((.55,.435,.293),.66),'web_beb19b_77_0':beige((.55,.435,.293),.66),
    'web_c5bba7_94_0':beige(ROOF,.92),'web_908a7d_92_0':beige(ROOF,.92),'web_c2b296_83_0':beige((.53,.42,.283),.66),'web_a5967b_90_0':beige((.40,.315,.21),.7),'web_e0d8ca_91_0':beige((.70,.61,.47),.85),
    'web_ffffff_76_0':{'color':(1.02,.99,.94),'coat':None,'emissive':None},'web_ffffff_84_0':{'color':(1.02,.99,.94),'coat':None,'emissive':None},'web_f0e7d8_75_0':{'emissive':None},
    'Highline_dark_textured_upper_dashboard':dash(),'Highline_dark_textured_upper_dashboard_2':dash(),'web_ffffff_78_0':dash(),
    'web_898e91_59_24':stack(),'web_898e91_65_16':stack(),'web_82878b_73_8':stack((.040,.0405,.043),.6),'web_666c70_72_17':stack(),'web_71777b_61_12':stack((.040,.0405,.043)),'web_b1b5b6_28_79':stack((.028,.0285,.030),.35),
    'web_ffffff_69_0':{'color':(.72,.70,.70),'coat':None,'emissive':None},'web_2e3133_81_0':{'rough':.6,'emissive':None},
    'V430_actual_compact_polished_neutral_automatic_s':{'color':(.62,.63,.645),'rough':.12,'metal':1.},
    'web_ffffff_100_0_12':{**lit('rpm',(1024,1024),dial([str(v) for v in range(0,71,10)],28,4,('1/min','x 100'),96.4)),'blend':None,'cutout':.5,'color':(1.,1.,1.)},
    'web_ffffff_100_0_13':{**lit('speed',(1024,1024),dial([str(v) for v in range(0,221,20)],44,4,('km/h',))),'blend':None,'cutout':.5},
    'web_ffffff_100_0_14':lit('lap',(256,128),window('LAP')),'web_ffffff_100_0_15':lit('gear',(256,128),window('gear')),'web_ffffff_100_0_16':lit('gauges',(512,212),gauges),
    'web_ffffff_100_0_8':lit('radio',(1024,144),radio),'web_ffffff_100_0_17':{**lit('ranges',(128,512),ranges,(0,0,0),0.,.25),'blend':None,'cutout':.5},
    **{name:{'color':(.05,.053,.056),'opacity':.10} for name in('Polo_OEM_clear_main_headlamp_polycarbonate_lens','Polo_OEM_clear_rear_lower_signal_lens','Polo_OEM_red_optical_rear_lens','V122_fog_lamp_clear_optical_cover')},
    'web_afb5b8_13_0':{'color':(.03,.033,.034)},                          # clear covers: a light tint looks milky in the sun
    **{f'web_b1b3b3_26_67{n}':{'color':(.66,.665,.675),'metal':.85,'rough':.27} for n in('','_2')},                  # rims: the same bright silver as in the web game
    'Original_green_backlit_radio_display':{'color':(.012,.02,.012),'rough':.3},
    'Red_instrument_needle':{'color':(.70,.03,.02),'emissive':(.60,.035,.02)}}
live=lambda shows,x,up,ahead,size:{'shows':shows,'at':[round(ahead-.08,3),x,up],'pitch':0.,'yaw':0.,'size':size,'on_wheel':False}
RIG={'readouts':[live('gear',-29.34,89.1,56.2,1.2),live('lap',-42.1,89.2,56.2,.95),live('last',-2.65,78.05,46.91,.9),live('best',2.7,78.05,46.91,.9)]}
