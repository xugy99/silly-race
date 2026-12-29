import ctypes as C, numpy as np, wave, math, subprocess, sys
from scipy import signal
from pathlib import Path
# Original composition: "Slipstream Social", 16-bar electro-funk loop.
sr=44100; bpm=126; beat=60/bpm; bar=beat*4; N=round(sr*bar*16)
rng=np.random.default_rng(1926); mix=np.zeros((N,2),np.float32)
tau=2*np.pi
def f(n): return 440*2**((n-69)/12)
def stereo_add(at, x, gain=1, pan=0):
    idx=(np.arange(len(x))+round(at*sr))%N
    if x.ndim==1: x=x[:,None]*np.array([math.sqrt((1-pan)/2),math.sqrt((1+pan)/2)])
    np.add.at(mix,idx,x*gain)
def time(d): return np.arange(round(sr*d))/sr
def filt(x,hz,kind='lowpass'):
    return signal.sosfilt(signal.butter(2,hz,fs=sr,btype=kind,output='sos'),x)
def kick(at,amp=1):
    t=time(.33); phase=tau*(47*t+67*(1-np.exp(-t*36))/36)
    y=np.sin(phase)*np.exp(-t*12)+.06*filt(rng.normal(0,1,len(t)),5000,'highpass')*np.exp(-t*95)
    stereo_add(at,np.tanh(y*1.35),.58*amp)
def snare(at,amp=1):
    t=time(.24); no=rng.normal(0,1,len(t))
    y=filt(no,[850,9000],'bandpass')*.72*np.exp(-t*19)
    y+=.20*np.sin(tau*(175*t+12*(1-np.exp(-t*20))/20))*np.exp(-t*24)
    y+=.12*filt(no,3300,'highpass')*np.exp(-t*65)
    stereo_add(at,np.tanh(y*1.3),.40*amp,.04)
def hat(at,amp=1,open=False,pan=.32):
    t=time(.22 if open else .10); y=filt(rng.normal(0,1,len(t)),6800,'highpass')*np.exp(-t*(12 if open else 48))
    stereo_add(at,y,.17*amp,pan)
def shaker(at,amp=1):
    t=time(.08); y=filt(rng.normal(0,1,len(t)),[3500,11500],'bandpass')*np.sin(np.pi*np.minimum(t/.079,1))**2
    stereo_add(at,y,.08*amp,-.44)
def bass(at,n,d,vol=1):
    t=time(d+.08); z=tau*f(n)*t
    # Analogue-style plucked bass with decaying upper harmonics and a solid sub.
    y=np.sin(z)*.72+np.sin(2*z)*.24*np.exp(-t*5)+np.sin(3*z)*.19*np.exp(-t*8)+np.sin(4*z)*.11*np.exp(-t*10)
    y*=np.minimum(1,t/.007)*np.minimum(1,np.maximum(0,(d+.08-t)/.06))*np.exp(-t*1.4)
    stereo_add(at,np.tanh(y*1.25),.37*vol)
def lead(at,n,d,vol=1):
    t=time(d+.1); z=tau*f(n)*t + .12*np.sin(tau*5.1*t)
    env=np.minimum(1,t/.022)*np.minimum(1,np.maximum(0,(d+.1-t)/.13))
    # Rounded, slightly gritty FM lead rather than a toy bell.
    y=(.65*np.sin(z+.50*np.exp(-t*4)*np.sin(2*z))+.20*np.sin(2*z+.3)+.11*np.sin(3*z))*env
    stereo_add(at,y,.20*vol,.09)
    stereo_add(at+beat*.75,y,.037*vol,-.43)
    stereo_add(at+beat*1.5,y,.022*vol,.42)

lib=C.CDLL('libfluidsynth.so.3')
def bind(n,rest,args):
    p=getattr(lib,n);p.restype=rest;p.argtypes=args;return p
ptr=C.c_void_p; I=C.c_int
newsettings=bind('new_fluid_settings',ptr,[])
setnum=bind('fluid_settings_setnum',I,[ptr,C.c_char_p,C.c_double])
setint=bind('fluid_settings_setint',I,[ptr,C.c_char_p,I])
newsynth=bind('new_fluid_synth',ptr,[ptr])
load=bind('fluid_synth_sfload',I,[ptr,C.c_char_p,I])
program=bind('fluid_synth_program_select',I,[ptr,I,I,I,I])
on=bind('fluid_synth_noteon',I,[ptr,I,I,I])
off=bind('fluid_synth_noteoff',I,[ptr,I,I])
cc=bind('fluid_synth_cc',I,[ptr,I,I,I])
write=bind('fluid_synth_write_float',I,[ptr,I,ptr,I,I,ptr,I,I])
S=newsettings();setnum(S,b'synth.sample-rate',sr);setnum(S,b'synth.gain',.65);setint(S,b'synth.reverb.active',0);setint(S,b'synth.chorus.active',0)
sy=newsynth(S);sf=load(sy,b'/usr/share/sounds/sf2/TimGM6mb.sf2',1)
# Rhodes-like electric piano, clavinet, muted rhythm guitar, and brass section.
for ch,pg,pan,vol in [(0,4,39,87),(1,7,91,75),(2,28,77,78),(3,61,64,88),(4,89,44,64)]:
    program(sy,ch,sf,0,pg);cc(sy,ch,10,pan);cc(sy,ch,7,vol)
events=[]
def midi(ch,at,n,d,v):
    events.append((round(at*sr),1,ch,n,int(v)));events.append((round((at+d)*sr),0,ch,n,0))
progress=[
(38,[54,57,61,64]),(43,[54,57,59,62]),(47,[54,57,62,66]),(45,[55,59,61,66]),
(38,[54,57,59,64]),(47,[54,57,62,66]),(40,[55,59,62,66]),(45,[55,59,61,66]),
(43,[54,57,59,62]),(42,[54,57,61,64]),(40,[55,59,62,66]),(45,[55,59,61,66]),
(38,[54,57,61,64]),(47,[54,57,62,66]),(43,[54,57,59,64]),(45,[55,59,61,66])]
# Newly voiced D major funk melody, syncopation remains unchanged.
phrases=[
[(66,.5,.55),(69,1.25,.38),(71,1.75,.35),(69,2.5,.55),(64,3.25,.35)],
[(66,.5,.48),(67,1.25,.45),(71,2.25,.7)],
[(69,.25,.4),(71,1.0,.8),(74,2.25,.4),(69,3.0,.4)],
[(73,.5,.4),(71,1.25,.35),(69,2,.75)],
[(66,.5,.55),(69,1.25,.38),(71,1.75,.35),(69,2.5,.55),(64,3.25,.35)],
[(66,.25,.45),(69,1.25,.5),(71,2.0,.75)],
[(67,.25,.45),(71,1,.48),(74,1.75,.7),(73,3.0,.35)],
[(71,.5,.45),(69,1.25,.4),(66,2,.4),(64,2.75,.75)],
[(71,0,.72),(74,1,.5),(78,1.75,.75),(76,3,.4)],
[(73,.25,.4),(69,1,.7),(66,2.5,.65)],
[(67,.5,.45),(71,1.25,.6),(74,2.25,.45),(76,3.25,.35)],
[(73,.25,.4),(71,1,.45),(69,1.75,.4),(64,2.5,.72)],
[(66,.5,.55),(69,1.25,.38),(71,1.75,.35),(69,2.5,.55),(64,3.25,.35)],
[(66,.25,.45),(69,1,.6),(74,2,.75),(71,3.25,.35)],
[(71,.5,.45),(69,1.25,.45),(67,2,.5),(66,3,.42)],
[(64,.25,.4),(66,1,.4),(69,1.75,.6),(73,3,.6)]
]
for b,(r,chord) in enumerate(progress):
    s=b*bar
    swing=.035
    for k in [0,1.75,2.5,3.5] if b%4!=3 else [0,1.5,2.0,3.25]: kick(s+k*beat,.92 if k==0 else .72)
    for k in [1,3]:snare(s+(k+.012)*beat,1)
    if b%4==3:snare(s+3.75*beat,.45)
    for k in range(8):
        offb=k*.5+(swing if k%2 else 0)
        hat(s+offb*beat, .72 if k%2==0 else .47,open=(k in (3,7)))
    for k in range(16):
        if k%2:shaker(s+(k*.25+swing)*beat,.65 if k%4==3 else .35)
    # Off-grid bass groove; rests breathe around the kick.
    bassline=[(0,r,.55),(0.75,r+12,.19),(1.25,r+7,.36),(1.75,r,.50),(2.5,r+12,.23),(3.0,r+7,.22),(3.5,r,.3)]
    if b%4==3: bassline[-1]=(3.5,progress[(b+1)%16][0]+2,.3)
    for pos,p,d in bassline:bass(s+pos*beat,p,d*beat,1 if pos==0 else .83)
    for k,d in [(0,.7),(1.75,.38),(2.5,.48),(3.25,.32)]:
        for i,p in enumerate(chord):midi(0,s+(k+i*.014)*beat,p,d*beat,72 if k==0 else 63)
    for k in [.5,1.25,2.25,3.5]:
        for i,p in enumerate(chord[1:]):midi(1,s+(k+i*.012)*beat,p+12,.13*beat,57+(i*4))
    for k in [.25,1.5,2.75,3.5]:
        for i,p in enumerate(chord[:3]):midi(2,s+(k+i*.012)*beat,p,.12*beat,55)
    # Brass responses, with space left for the main lead.
    if b%4 in (1,3):
        for k in [2.75,3.25] if b%4==1 else [0,1.5]:
            for p in chord[1:]:midi(3,s+k*beat,p+12,.27*beat,66)
    if 8<=b<12:
        for p in chord:midi(4,s,p+12,3.8*beat,49)
    for p,k,dur in phrases[b]:
        lead(s+k*beat,p,dur*beat,.88 if b<8 else 1.02)
# Render the MIDI instrumentation twice to capture wraparound releases.
events=[(t+n*N,a,c,p,v) for n in (0,1) for t,a,c,p,v in events]
events.sort();pos=0;sample=np.zeros((2*N+sr,2),np.float32)
for t,a,ch,n,v in events+[(len(sample),0,0,0,0)]:
    t=max(pos,min(t,len(sample)))
    if t>pos:
        dst=sample[pos:t];addr=dst.ctypes.data
        write(sy,t-pos,addr,0,2,addr,1,2);pos=t
    if a:on(sy,ch,n,v)
    else:off(sy,ch,n)
inst=sample[N:2*N]
mix+=inst*.62
# Wide restrained room reflections, bus compression, and a tiny wrap-safe ramp.
dry=mix.copy()
for dt,g in [(0.061,.065),(.118,.038),(.181,.022)]:
    mix+=np.roll(dry[:,::-1],int(dt*sr),axis=0)*g
mix=filt(mix.T,28,'highpass').T if False else np.column_stack([filt(mix[:,i],28,'highpass') for i in range(2)])
mix=np.tanh(mix*1.15)
mix*=.91/max(np.abs(mix).max(),.001)
output=Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/silly-bgm-render');output.mkdir(parents=True,exist_ok=True)
out=str(output/'menu.wav')
with wave.open(out,'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((mix*32767).astype('<i2').tobytes())
print('duration',N/sr,'peak',np.max(np.abs(mix)),'rms',np.sqrt(np.mean(mix**2)))
subprocess.run(['ffmpeg','-y','-hide_banner','-loglevel','error','-i',out,'-codec:a','libmp3lame','-b:a','192k',str(output/'menu.mp3')],check=True)
