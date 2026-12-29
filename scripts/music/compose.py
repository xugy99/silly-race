"""Original Silly Race arcade soundtrack. NumPy, scipy, FluidSynth, TimGM6mb.sf2 and ffmpeg.
The eight scores below use independent motifs, voicings, rhythmic patterns and instrumentation.
No existing composition is sampled or transcribed.
"""
import ctypes as C, math, subprocess, sys, wave
from pathlib import Path
import numpy as np
from scipy import signal

# pitch material relative to tonic; chords list bass then voicing relative to tonic.
# Motifs are 8 independent bars, each tuple (beat, scale semitone, length).
# Variants at second chorus use register and answering instrument changes.
P={
'cape':dict(title='Saltwind Avenue',bpm=148,tonic=60,seed=36,style='samba',programs=[24,13,65,61,4,12],
 chords=[(0,[4,7,9,14]),(5,[5,9,12,16]),(9,[4,7,12,14]),(7,[5,9,11,14]),(0,[4,7,9,14]),(2,[5,9,12,16]),(5,[5,9,12,16]),(7,[5,9,11,14])],
 motif=[[(0,7,.45),(.75,9,.3),(1.5,12,.5),(2.25,14,.35),(3,12,.5)],[(.25,9,.45),(1,7,.55),(2,5,.35),(2.75,9,.6)],[(0,12,.4),(.5,16,.4),(1.25,14,.5),(2,12,.65),(3.25,7,.4)],[(.5,11,.4),(1.25,14,.5),(2,17,.6),(3.25,16,.4)],[(0,16,.6),(.75,14,.3),(1.5,12,.65),(3,9,.5)],[(0,9,.4),(.75,12,.4),(1.5,14,.65),(2.75,17,.65)],[(0,16,.6),(1,12,.4),(2,9,.5),(3,7,.3)],[(.25,11,.4),(1.25,9,.3),(2,7,.65),(3.25,14,.4)]]),
'blossom':dict(title='Petal Drift',bpm=162,tonic=62,seed=59,style='jbreak',programs=[46,107,73,48,4,15],
 chords=[(0,[4,7,11,14]),(2,[5,9,12,16]),(5,[5,9,12,16]),(7,[5,9,11,14]),(9,[4,7,12,14]),(6,[4,6,9,13]),(5,[5,9,12,16]),(7,[5,9,11,14])],
 motif=[[(0,14,.25),(.5,16,.25),(1,19,.6),(2.25,16,.3),(3,14,.4)],[(0,16,.35),(.75,14,.35),(1.5,9,.55),(2.75,12,.5)],[(0,9,.35),(.5,12,.3),(1,14,.3),(1.75,19,.55),(3,16,.5)],[(0,14,.4),(.75,12,.3),(1.5,9,.4),(2.25,7,.65),(3.5,9,.25)],[(0,16,.45),(1,19,.55),(2,21,.35),(3,19,.45)],[(0,16,.4),(.5,14,.35),(1.5,9,.7),(3,12,.4)],[(0,9,.4),(.75,14,.55),(1.75,16,.35),(2.5,19,.55)],[(0,16,.35),(.75,14,.35),(1.5,12,.6),(2.75,9,.55)]]),
'forest':dict(title='Timberline Pursuit',bpm=154,tonic=55,seed=91,style='break',programs=[29,27,66,61,4,17],
 chords=[(0,[4,7,10,14]),(3,[3,7,10,14]),(5,[5,9,12,15]),(0,[4,7,10,14]),(0,[4,7,10,14]),(10,[2,5,10,14]),(5,[5,9,12,15]),(7,[5,7,11,14])],
 motif=[[(0,7,.25),(.5,7,.3),(1.5,10,.35),(2.25,14,.35),(3,12,.4)],[(0,10,.4),(1,7,.3),(1.75,3,.25),(2.25,5,.4),(3.25,7,.3)],[(.25,9,.3),(.75,12,.3),(1.5,15,.5),(2.5,12,.55),(3.5,9,.3)],[(0,10,.6),(1,7,.4),(2,4,.35),(2.75,2,.35),(3.5,7,.25)],[(0,12,.3),(.5,14,.4),(1.5,17,.5),(2.5,14,.35),(3.25,12,.4)],[(0,10,.4),(1,14,.35),(1.75,17,.6),(3,14,.3)],[(0,15,.6),(1,12,.3),(2,9,.45),(3,5,.35)],[(0,7,.35),(.5,11,.4),(1.5,14,.7),(2.75,12,.5)]]),
'mesa':dict(title='Copper Horizon',bpm=146,tonic=52,seed=125,style='rock',programs=[25,30,56,60,48,27],
 chords=[(0,[7,12,16,19]),(5,[5,12,17,21]),(3,[3,10,15,19]),(7,[7,14,17,23]),(0,[7,12,16,19]),(10,[10,17,22,26]),(5,[5,12,17,21]),(7,[7,14,17,23])],
 motif=[[(0,12,.65),(1,16,.4),(1.75,19,.45),(2.5,17,.3),(3,16,.45)],[(0,17,.6),(1,21,.35),(1.75,19,.4),(2.75,17,.6)],[(0,15,.45),(.75,19,.4),(1.5,22,.5),(2.5,19,.7)],[(0,23,.55),(1,19,.4),(1.75,17,.4),(2.5,14,.65)],[(0,12,.45),(.75,16,.65),(2,19,.55),(3,24,.5)],[(0,22,.55),(1,19,.4),(1.75,17,.35),(2.5,14,.65)],[(0,17,.55),(1,21,.45),(2,24,.6),(3.25,21,.3)],[(0,19,.7),(1.5,17,.4),(2.25,14,.55),(3.5,11,.2)]]),
'alpine':dict(title='Silver Crest',bpm=152,tonic=64,seed=193,style='trance',programs=[4,8,81,89,49,14],
 chords=[(0,[4,7,11,14]),(7,[6,11,14,16]),(9,[4,7,12,14]),(5,[4,9,12,16]),(0,[4,7,11,14]),(2,[6,9,12,16]),(5,[4,9,12,16]),(7,[6,11,14,16])],
 motif=[[(0,11,.8),(1.5,14,.4),(2.25,16,1.2)],[(.25,14,.8),(1.5,11,.45),(2.5,7,1.0)],[(0,12,.65),(1,16,.55),(2,19,1.2)],[(0,16,.6),(1,12,.55),(2,9,1.2)],[(0,14,.4),(.75,16,.4),(1.5,19,.7),(3,23,.6)],[(0,21,.65),(1.25,18,.4),(2.25,16,1.25)],[(0,19,.65),(1.25,16,.45),(2.25,12,1.1)],[(0,14,.65),(1.25,11,.4),(2.25,7,.8),(3.5,9,.3)]]),
'city':dict(title='Afterglow Express',bpm=142,tonic=57,seed=223,style='house',programs=[5,7,66,61,4,17],
 chords=[(0,[4,7,10,14]),(3,[3,7,10,14]),(5,[5,9,12,15]),(7,[5,9,11,14]),(2,[5,9,12,16]),(5,[5,9,12,16]),(10,[2,5,10,14]),(7,[5,9,11,14])],
 motif=[[(.5,7,.3),(1.25,10,.5),(2.25,14,.45),(3,16,.35)],[(0,15,.55),(1.25,12,.4),(2,10,.4),(3,7,.6)],[(.25,9,.35),(1,12,.55),(2.25,15,.35),(3,12,.5)],[(0,11,.35),(.75,14,.5),(1.75,17,.45),(2.75,14,.65)],[(0,14,.45),(1,17,.4),(1.75,21,.65),(3,17,.45)],[(0,16,.6),(1.25,12,.4),(2,9,.4),(3,12,.5)],[(.25,14,.4),(1,17,.45),(1.75,19,.55),(3,14,.6)],[(0,11,.35),(1,14,.45),(2,9,.45),(3,7,.65)]]),
'neon':dict(title='Prism Transmission',bpm=170,tonic=60,seed=281,style='dnb',programs=[80,81,88,89,98,62],
 chords=[(0,[4,7,11,14]),(9,[4,7,12,16]),(5,[5,9,12,16]),(7,[7,11,14,16]),(0,[4,7,11,14]),(4,[4,7,11,14]),(2,[5,9,12,16]),(7,[7,11,14,17])],
 motif=[[(0,19,.4),(.75,16,.3),(1.25,14,.35),(2,12,.5),(3,16,.3)],[(0,21,.65),(1,19,.4),(2,16,.4),(2.75,12,.55)],[(0,17,.4),(.75,19,.45),(1.5,24,.7),(3,21,.4)],[(0,19,.3),(.5,21,.35),(1.25,23,.6),(2.75,14,.65)],[(0,19,.4),(.75,16,.3),(1.5,12,.45),(2.5,24,.7)],[(0,23,.7),(1.25,19,.4),(2,16,.35),(3,14,.55)],[(0,17,.6),(1,21,.45),(1.75,24,.55),(3,26,.4)],[(0,23,.55),(1,19,.4),(1.75,17,.4),(2.75,14,.65)]]),
'orbit':dict(title='Escape Velocity',bpm=138,tonic=50,seed=317,style='space',programs=[95,81,62,90,101,4],
 chords=[(0,[4,7,11,18]),(2,[6,9,11,16]),(5,[5,9,12,16]),(7,[6,9,11,14]),(9,[4,7,12,16]),(4,[6,8,11,14]),(5,[5,9,12,16]),(7,[6,9,11,14])],
 motif=[[(0,18,.6),(1,16,.4),(2,11,.7),(3.5,14,.25)],[(0,16,.45),(.75,18,.45),(1.5,21,.8),(3,18,.5)],[(0,16,1.0),(1.5,12,.45),(2.5,9,.8)],[(0,14,.5),(1,18,.55),(2,23,1.1)],[(0,21,.7),(1.25,19,.5),(2.25,16,.6)],[(0,18,.75),(1.5,14,.45),(2.5,11,.7)],[(0,17,.45),(.75,21,.5),(1.75,24,.7),(3.25,21,.4)],[(0,18,.65),(1.25,14,.45),(2.25,11,.65),(3.5,9,.3)]]),
}

sr=44100
tau=2*np.pi
def f(n): return 440*2**((n-69)/12)
def render(name):
    cfg=P[name]; bpm=cfg['bpm']; tonic=cfg['tonic']; beat=60/bpm; bar=4*beat
    # 24 bars: signature phrase, variation, energetic final phrase. Different per course.
    N=round(sr*bar*24); rng=np.random.default_rng(cfg['seed']); mix=np.zeros((N,2),np.float32)
    style=cfg['style']
    def add(at,x,gain=1,pan=0):
        if x.ndim==1:x=x[:,None]*np.array([math.sqrt((1-pan)/2),math.sqrt((1+pan)/2)])
        i=round(at*sr)%N;n=min(len(x),N-i)
        mix[i:i+n]+=x[:n]*gain
        if n<len(x):mix[:len(x)-n]+=x[n:]*gain
    def tm(d):return np.arange(round(sr*d))/sr
    def filt(x,hz,kind='lowpass'):return signal.sosfilt(signal.butter(2,hz,fs=sr,btype=kind,output='sos'),x)
    def kick(at,amp=1):
        t=tm(.27); phase=tau*(47*t+66*(1-np.exp(-t*33))/33)
        y=np.sin(phase)*np.exp(-t*12)+.10*filt(rng.normal(0,1,len(t)),4500,'highpass')*np.exp(-t*90)
        add(at,np.tanh(y*1.35),.55*amp)
    def sn(at,amp=1,pan=.02):
        t=tm(.22); no=rng.normal(0,1,len(t)); y=filt(no,[900,9500],'bandpass')*.70*np.exp(-t*21)
        y+=.23*np.sin(tau*(185*t+14*(1-np.exp(-t*25))/25))*np.exp(-t*24)
        add(at,np.tanh(y*1.25),.37*amp,pan)
    def hat(at,amp=1,op=False):
        t=tm(.16 if op else .065); y=filt(rng.normal(0,1,len(t)),6900,'highpass')*np.exp(-t*(16 if op else 56))
        add(at,y,.18*amp,.39)
    def perc(at,amp=1,low=False):
        t=tm(.15);fr=138 if low else 430
        y=np.sin(tau*(fr*t+fr*.2*(1-np.exp(-t*35))/35))*np.exp(-t*34)
        y+=.2*filt(rng.normal(0,1,len(t)),[1200,5000],'bandpass')*np.exp(-t*60)
        add(at,y,.23*amp,-.43 if low else -.25)
    def bass(at,n,d,amp=1):
        t=tm(d+.05);z=tau*f(n)*t;harm=.20 if style in ('trance','dnb','space','house') else .12
        y=.72*np.sin(z)+.26*np.sin(2*z)*np.exp(-t*4)+harm*np.sin(3*z)*np.exp(-t*5)+harm*.6*np.sin(4*z)*np.exp(-t*10)
        y*=np.minimum(1,t/.006)*np.minimum(1,np.maximum(0,(d+.05-t)/.05))*np.exp(-t*1.0)
        add(at,np.tanh(y*1.3),.36*amp)
    def synthlead(at,n,d,amp=1):
        t=tm(d+.08);z=tau*f(n)*t + .10*np.sin(tau*4.7*t)
        env=np.minimum(1,t/.018)*np.minimum(1,np.maximum(0,(d+.08-t)/.09))
        y=(.62*np.sin(z+.54*np.exp(-t*4)*np.sin(2*z))+.22*np.sin(2*z)+.13*np.sin(3*z))*env
        add(at,y,.16*amp,.02);add(at+beat*.75,y,.027*amp,-.52);add(at+beat*1.5,y,.016*amp,.52)
    lib=C.CDLL('libfluidsynth.so.3')
    ptr=C.c_void_p;I=C.c_int
    def bind(n,r,args):x=getattr(lib,n);x.restype=r;x.argtypes=args;return x
    S=bind('new_fluid_settings',ptr,[])()
    setnum=bind('fluid_settings_setnum',I,[ptr,C.c_char_p,C.c_double]);setint=bind('fluid_settings_setint',I,[ptr,C.c_char_p,I])
    setnum(S,b'synth.sample-rate',sr);setnum(S,b'synth.gain',.65);setint(S,b'synth.reverb.active',0);setint(S,b'synth.chorus.active',0)
    sy=bind('new_fluid_synth',ptr,[ptr])(S);sf=bind('fluid_synth_sfload',I,[ptr,C.c_char_p,I])(sy,b'/usr/share/sounds/sf2/TimGM6mb.sf2',1)
    program=bind('fluid_synth_program_select',I,[ptr,I,I,I,I]);cc=bind('fluid_synth_cc',I,[ptr,I,I,I])
    on=bind('fluid_synth_noteon',I,[ptr,I,I,I]);off=bind('fluid_synth_noteoff',I,[ptr,I,I])
    write=bind('fluid_synth_write_float',I,[ptr,I,ptr,I,I,ptr,I,I])
    for c,pg in enumerate(cfg['programs']):
        program(sy,c,sf,0,pg);cc(sy,c,10,[42,88,62,72,30,51][c]);cc(sy,c,7,[84,74,90,70,66,73][c])
    ev=[]
    def midi(c,a,p,d,v):
        ev.append((round(a*sr),1,c,p,int(v)));ev.append((round((a+d)*sr),0,c,p,0))
    kickbeats={'samba':[0,1.5,2,3.25],'jbreak':[0,.75,2.25,2.75],'break':[0,1.5,2,2.75],'rock':[0,1.5,2,3.5],'trance':[0,1,2,3],'house':[0,1,2,3],'dnb':[0,1.5,2.5],'space':[0,1.5,2.5,3.0]}[style]
    bassbeats={'samba':[0,.75,1.5,2.25,3.25],'jbreak':[0,.5,1.25,1.75,2.25,3.0,3.5],'break':[0,.75,1.5,2,2.75,3.25],'rock':[0,.5,1,1.5,2,2.5,3,3.5],'trance':[.5,1.5,2.5,3.5],'house':[.5,1.25,1.75,2.5,3.25,3.75],'dnb':[0,1.25,1.75,2.5,3.0,3.5],'space':[0,.75,1.5,2.5,3.25]}[style]
    compbeats={'samba':[.5,1.25,2.0,2.75,3.5],'jbreak':[0,1.5,3.0],'break':[0,.75,2,3.5],'rock':[0,1.5,2.5,3.25],'trance':[.5,1.5,2.5,3.5],'house':[.5,1.25,2.5,3.25],'dnb':[0,2,3.5],'space':[0,2.5]}[style]
    for b in range(24):
        sec=b//8; k=b%8; s=b*bar; root,voicing=cfg['chords'][k]; r=tonic-24+root
        # Keep bass register playable across tonal centers.
        while r<35:r+=12
        while r>48:r-=12
        for i,p in enumerate(kickbeats):kick(s+p*beat,1 if i==0 else .8)
        if k in (3,7):kick(s+3.75*beat,.5)
        for p in (1,3):sn(s+p*beat,1.0)
        if style in ('jbreak','dnb','break'):sn(s+2.75*beat,.38)
        if k==7:
            for p,v in [(3.25,.33),(3.5,.48),(3.75,.67)]:sn(s+p*beat,v)
        for i in range(8):hat(s+i*.5*beat,.58 if i%2==0 else .73,op=i%2==1 and style in ('house','trance','space'))
        for i in range(16):
            if i%2 and (style!='rock' or sec==2):hat(s+i*.25*beat,.22 if i%4==1 else .33)
        if style in ('samba','mesa','rock','break'):
            for i,p in enumerate([.25,1.25,1.75,2.25,3.5]):perc(s+p*beat,.65 if i%2==0 else .40,low=i%2==0)
        if style in ('jbreak','dnb'):perc(s+3.25*beat,.45,False)
        for i,p in enumerate(bassbeats):
            n=r+([0,12,7,0,12,7,0,7][i%8] if style!='rock' else [0,0,7,0,12,7,0,0][i%8])
            if k==7 and i==len(bassbeats)-1:n=tonic-24+cfg['chords'][0][0]+2
            duration=min(.42,(bassbeats[i+1]-p)*.84 if i+1<len(bassbeats) else (4-p)*.84)
            bass(s+p*beat,n,duration*beat,1 if i==0 else .9)
        for i,p in enumerate(compbeats):
            for j,q in enumerate(voicing):
                note=tonic-12+q; d=(.65 if style=='space' else .23 if style in ('house','samba','rock','trance') else .4)
                midi(0,s+(p+.012*j)*beat,note,d*beat,73 if i==0 else 62)
        if style in ('rock','break'):
            for p in [0,.5,1,1.5,2,2.5,3,3.5]:
                for n in (r+12,r+19):midi(1,s+p*beat,n,.19*beat,69 if p in (0,2) else 56)
        elif style in ('trance','space','dnb','jbreak'):
            step=.25 if style in ('trance','dnb') and sec!=1 else .5
            for i in range(round(4/step)):
                ix=[0,2,1,3,2,0,3,1][i%8];midi(1,s+i*step*beat,tonic+voicing[ix],step*.55*beat,62 if sec!=1 else 54)
        else:
            for p in [.25,1.5,2.25,3.25]:
                for q in voicing[1:]:midi(1,s+p*beat,tonic+q,.15*beat,60)
        if sec!=0 or style in ('space','trance'):
            for q in voicing:midi(4,s,tonic-12+q,3.8*beat,59 if sec==2 else 46)
        if k in (1,3,5,7) or sec==2:
            for p in ([1.5,3] if sec==2 else [2.5,3.25]):
                for q in voicing[1:]:midi(3,s+p*beat,tonic+q,.25*beat,66 if sec==2 else 58)
        for i,(p,q,d) in enumerate(cfg['motif'][k]):
            # Middle section delivers lower-register answer; return at full energy.
            n=tonic+q
            if sec==1:n-=12 if i%2==0 else 0
            if style in ('trance','space','dnb'):synthlead(s+p*beat,n,d*beat,1.02 if sec==2 else .89)
            else:midi(2,s+p*beat,n,d*beat,82 if sec==2 else 74 if sec==0 else 67)
            if sec==2 and i%2==0:midi(5,s+p*beat,n-12,d*beat,62)
    # render two passes so tails naturally cross sample boundary.
    ev=sorted([(t+k*N,a,c,p,v) for k in (0,1) for t,a,c,p,v in ev])
    buf=np.zeros((2*N+sr,2),np.float32);pos=0
    for t,a,c,p,v in ev+[(len(buf),0,0,0,0)]:
        t=max(pos,min(t,len(buf)))
        if t>pos:
            d=buf[pos:t];addr=d.ctypes.data;write(sy,t-pos,addr,0,2,addr,1,2);pos=t
        if a:on(sy,c,p,v)
        else:off(sy,c,p)
    mix+=buf[N:2*N]*.66
    dry=mix.copy()
    for dt,g in [(.057,.07),(.123,.04),(.189,.025)]:mix+=np.roll(dry[:,::-1],round(dt*sr),axis=0)*g
    mix=np.column_stack([filt(mix[:,i],28,'highpass') for i in range(2)])
    mix=np.tanh(mix*1.1);mix*=.89/max(np.abs(mix).max(),.001)
    output=Path(sys.argv[2] if len(sys.argv)>2 else '/tmp/silly-bgm-render');output.mkdir(parents=True,exist_ok=True)
    out=output/(name+'.wav')
    with wave.open(str(out),'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((mix*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-y','-hide_banner','-loglevel','error','-i',str(out),'-codec:a','libmp3lame','-b:a','160k',str(out.with_suffix('.mp3'))],check=True)
    print(name,cfg['title'],bpm,round(N/sr,3),round(float(np.sqrt(np.mean(mix**2))),4),flush=True)
if __name__=='__main__':
    render(sys.argv[1])
