import ctypes as C, numpy as np, wave, math, subprocess, sys
from scipy import signal
from pathlib import Path
# Original composition: "Sunburst Sprint", 24-bar race electro-funk loop.
sr=44100; bpm=156; beat=60/bpm; bar=beat*4; N=round(sr*bar*24)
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
    y=np.sin(z)*.72+np.sin(2*z)*.24*np.exp(-t*5)+np.sin(3*z)*.27*np.exp(-t*7)+np.sin(4*z)*.16*np.exp(-t*10)+np.sin(5*z)*.08*np.exp(-t*11)
    y*=np.minimum(1,t/.007)*np.minimum(1,np.maximum(0,(d+.08-t)/.06))*np.exp(-t*1.4)
    stereo_add(at,np.tanh(y*1.25),.37*vol)
def lead(at,n,d,vol=1):
    t=time(d+.1); z=tau*f(n)*t + .12*np.sin(tau*5.1*t)
    env=np.minimum(1,t/.022)*np.minimum(1,np.maximum(0,(d+.1-t)/.13))
    # Rounded, slightly gritty FM lead rather than a toy bell.
    y=(.65*np.sin(z+.50*np.exp(-t*4)*np.sin(2*z))+.20*np.sin(2*z+.3)+.16*np.sin(3*z))*env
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
for ch,pg,pan,vol in [(0,4,39,90),(1,7,91,70),(2,29,77,87),(3,61,64,91),(4,89,44,65),(5,27,18,83),(6,81,61,82)]:
    program(sy,ch,sf,0,pg);cc(sy,ch,10,pan);cc(sy,ch,7,vol)
events=[]
def midi(ch,at,n,d,v):
    events.append((round(at*sr),1,ch,n,int(v)));events.append((round((at+d)*sr),0,ch,n,0))
progress=[
(38,[54,57,61,64]),(45,[55,59,61,64]),(47,[54,57,62,66]),(43,[54,57,59,62]),
(38,[54,57,61,64]),(45,[55,59,61,64]),(40,[55,59,62,66]),(43,[54,57,59,62]),
(47,[54,57,62,66]),(43,[54,57,59,62]),(38,[54,57,61,64]),(45,[55,59,61,64]),
(47,[54,57,62,66]),(42,[54,57,61,64]),(43,[54,57,59,62]),(45,[55,59,61,64]),
(38,[54,57,61,64]),(43,[54,57,59,62]),(40,[55,59,62,66]),(45,[55,59,61,64]),
(47,[54,57,62,66]),(43,[54,57,59,62]),(40,[55,59,62,66]),(45,[55,59,61,64])]
# New and independent racing motif; fast syncopated phrases and a wider second section.
phrases=[
[(69,0,.55),(66,.75,.25),(69,1.25,.25),(71,1.75,.45),(73,2.5,.35),(74,3.25,.5)],
[(76,0,.75),(73,1,.35),(71,1.5,.4),(69,2.25,.4),(73,3,.5)],
[(74,0,.4),(71,.5,.4),(66,1,.65),(69,2,.45),(71,2.75,.8)],
[(71,0,.65),(67,1,.35),(69,1.75,.4),(74,2.5,.75)],
[(69,0,.55),(66,.75,.25),(69,1.25,.25),(71,1.75,.45),(73,2.5,.35),(74,3.25,.5)],
[(76,0,.65),(78,1,.35),(76,1.75,.4),(73,2.5,.75)],
[(71,0,.3),(74,.5,.35),(76,1,.5),(78,1.75,.65),(74,3,.65)],
[(71,0,.75),(67,1.25,.5),(69,2.25,.65),(66,3.5,.3)],
[(66,.25,.65),(69,1.25,.4),(71,2.0,.65)],
[(67,.25,.55),(71,1.25,.45),(74,2.0,.8)],
[(73,0,.5),(76,.75,.35),(81,1.5,.7),(78,2.5,.65)],
[(76,0,.65),(73,1.0,.4),(71,1.75,.45),(69,2.5,.65)],
[(74,0,.4),(71,.5,.4),(78,1,.75),(76,2.25,.5),(74,3.0,.4)],
[(73,0,.75),(69,1.25,.4),(66,2.0,.7)],
[(67,0,.5),(71,.75,.5),(74,1.5,.5),(79,2.5,.75)],
[(76,0,.65),(73,1,.45),(71,1.75,.45),(69,2.75,.65)],
[(69,0,.55),(66,.75,.25),(69,1.25,.25),(71,1.75,.45),(73,2.5,.35),(74,3.25,.5)],
[(71,0,.45),(74,.75,.4),(78,1.5,.5),(79,2.5,.65)],
[(76,0,.55),(74,.75,.4),(71,1.5,.5),(78,2.5,.75)],
[(76,0,.65),(73,1,.35),(71,1.75,.4),(69,2.25,.8)],
[(78,0,.55),(74,.75,.25),(71,1.25,.35),(69,1.75,.4),(71,2.5,.75)],
[(74,0,.55),(76,1,.35),(79,1.75,.5),(78,2.75,.65)],
[(76,0,.4),(74,.5,.4),(71,1.0,.5),(67,2.0,.65),(71,3,.45)],
[(73,0,.55),(76,.75,.35),(73,1.5,.5),(69,2.5,.65)]
]
for b,(r,chord) in enumerate(progress):
    s=b*bar; build=8<=b<12; final=16<=b
    # Driving pulse, little fills every fourth bar, no stop during the race.
    for k in [0,1,2,3]:kick(s+k*beat,1.0 if k%2==0 else .80)
    if b%4==3:kick(s+3.75*beat,.58)
    for k in [1,3]:snare(s+(k+.006)*beat,1.08)
    for k in ([2.75,3.5,3.75] if b%4==3 else [2.75]):snare(s+k*beat,.29)
    for k in range(8):
        hat(s+k*.5*beat,.56 if k%2==0 else .71,open=k%2==1,pan=.32)
    for k in range(16):
        if k%2:shaker(s+k*.25*beat,.72 if final else .48)
    # Interlocking 16th-note bass, octave lifts, and chromatically approached transitions.
    bassline=[(0,r,.31),(.5,r+12,.16),(.75,r,.16),(1.25,r+7,.20),(1.5,r+12,.19),(1.75,r,.16),(2,r,.32),(2.5,r+12,.19),(2.75,r,.16),(3.25,r+7,.20),(3.5,r+12,.18),(3.75,r,.14)]
    if b%4==3:bassline[-1]=(3.75,progress[(b+1)%24][0]+2,.13)
    for pos,p,d in bassline:bass(s+pos*beat,p,d*beat,1 if pos in (0,2) else .77)
    # Sustained harmonic backing and rapid funk guitar offbeats.
    for k,d in [(0,.8),(1.5,.4),(2,.7),(3.5,.33)]:
        for i,p in enumerate(chord):midi(0,s+(k+i*.009)*beat,p,d*beat,73 if k==0 else 65)
    for k in [.5,1.25,1.75,2.5,3.25,3.75]:
        for i,p in enumerate(chord[1:]):midi(1,s+(k+i*.008)*beat,p+12,.11*beat,57+i*4)
    for k in [.25,.75,1.25,1.75,2.25,2.75,3.25,3.75]:
        for p in (r+12,r+19): midi(2,s+k*beat,p,.13*beat,68 if k in (.25,2.25) else 58)
    for k in (0,1.5,2,3.0):
        midi(5,s+k*beat,chord[1]+12,.24*beat,62)
        midi(5,s+(k+.01)*beat,chord[2]+12,.23*beat,56)
    if b%4 in (1,3) or final:
        for k in [1.5,3.0] if final else [0,2.5]:
            for p in chord[1:]:midi(3,s+k*beat,p+12,.31*beat,72 if final else 65)
    if 8<=b<16 or final:
        for p in chord:midi(4,s,p+12,3.8*beat,52 if final else 48)
    if build or final:
        for k,p in enumerate([chord[0],chord[1],chord[2],chord[3],chord[2],chord[1],chord[0],chord[2]]):
            midi(6,s+k*.5*beat,p+12,.19*beat,55 if build else 49)
    for p,k,dur in phrases[b]:
        lead(s+k*beat,p,dur*beat,.92 if build else 1.2)
        if final:midi(3,s+k*beat,p-12,dur*beat,66)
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
out=str(output/'lake.wav')
with wave.open(out,'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((mix*32767).astype('<i2').tobytes())
print('duration',N/sr,'peak',np.max(np.abs(mix)),'rms',np.sqrt(np.mean(mix**2)))
subprocess.run(['ffmpeg','-y','-hide_banner','-loglevel','error','-i',out,'-codec:a','libmp3lame','-b:a','192k',str(output/'lake.mp3')],check=True)
