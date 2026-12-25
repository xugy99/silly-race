#!/usr/bin/env python3
"""Checks the sound without playing it: Tests/test_sound.py [folder for the WAV files]. Run `node Tools/make_sounds.mjs` first.

Loops must close without a click, engines must have the right pitch, nothing may clip, and volume 0 must be silent.
"""
import array,json,math,subprocess,sys,tempfile,wave
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1];SOUNDS=ROOT/'GeneratedInput/sounds';RATE=48000
# Bangs per turn of the crank, which is the lowest strong note of an engine.
BEATS={'mclaren':3,'puma':2,'v8':4,'road':2,'rally':2,'kart':2}
failures=[]

def require(ok,text):
    if not ok:failures.append(text);print('FAILED:',text)

def read(path):
    with wave.open(str(path),'rb') as f:data=array.array('h',f.readframes(f.getnframes()));return data[::f.getnchannels()],f.getframerate()

def decibels(value):return 20*math.log10(max(value,1e-9)/32768)
def rms(data):return math.sqrt(sum(v*v for v in data)/max(1,len(data)))
def tone(data,hz,rate):
    """Strength of one note, with a smooth window."""
    n=len(data);step=2*math.pi*hz/rate;re=im=0
    for i,v in enumerate(data):w=v*(.5-.5*math.cos(2*math.pi*i/n));re+=w*math.cos(step*i);im+=w*math.sin(step*i)
    return math.hypot(re,im)/n

def check_loops(table):
    loops=[row['name'] for rows in table['banks'].values() for row in rows]+[b['name'] for b in table['beds']];worst=0
    for name in loops:
        data,_=read(SOUNDS/f'{name}.wav');steps=sorted(abs(b-a) for a,b in zip(data,data[1:]));usual=max(steps[int(len(steps)*.999)],30);seam=abs(data[0]-data[-1])/usual;worst=max(worst,seam)
        require(seam<1.6,f'{name} clicks at its seam: {seam:.2f} times its steepest step');require(max(map(abs,data))<32767,f'{name} is clipped')
    print(f'{len(loops)} loops close cleanly; worst seam is {worst:.2f} of the steepest normal step')

def check_pitch(cars,folder):
    worst=0
    for car,(bank,top) in cars.items():
        data,_=read(folder/f'{car}_steady.wav');line=[]
        for n,part in enumerate((.3,.45,.6,.75,.9)):
            piece=data[int((n+.4)*RATE):int((n+.4)*RATE)+16384];wanted=top*part/60*BEATS[bank]
            # The best match of a note and its first overtones near the wanted pitch.
            best=max((sum(tone(piece,wanted*k*(1+shift/1000),RATE) for k in (1,2,3)),shift) for shift in range(-60,61,4))[1]/10
            line.append(best);worst=max(worst,abs(best))
        print(f'{car:9} {BEATS[bank]} beats per turn, pitch error in % at five speeds: {line}')
        # The speed of the Puma recordings is an estimate (`estimatedRpm` in their list); the voice keeps that error.
        require(max(map(abs,line))<=(4 if bank=='puma' else 1.2),f'{car} is out of tune')
    print(f'Largest pitch error {worst:.1f} %')

def check_levels(folder):
    for path in sorted(folder.glob('*.wav')):
        data,_=read(path);top=max(map(abs,data));loud=rms(data);step=max(abs(b-a) for a,b in zip(data,data[1:]))
        print(f'{path.stem:20} peak {decibels(top):6.1f} dB, loudness {decibels(loud):6.1f} dB, steepest step {step/32768:.2f}')
        if path.stem=='volume0':require(top==0,'volume 0 is not silent');continue
        require(top<32700,f'{path.stem} clips')
        if path.stem.endswith('_sweep'):require(-32<decibels(loud)<-8,f'{path.stem} loudness')
        if path.stem.startswith(('bed_','place_')):require(decibels(loud)>-58,f'{path.stem} cannot be heard')

def main():
    table=json.loads((SOUNDS/'sounds.json').read_text());lines=[]
    for bank,rows in table['banks'].items():lines+=[f"bank {bank} {SOUNDS}/{r['name']}.wav {r['rpm']} {r['nativeRpm']} {r['load']} {r['gain']}" for r in rows]
    for kind in ('bed','shot'):lines+=[f"{kind} {r['kind']} {SOUNDS}/{r['name']}.wav 0 0 0 0" for r in table[kind+'s']]
    with tempfile.TemporaryDirectory() as name:
        folder=Path(sys.argv[1]) if len(sys.argv)>1 else Path(name);folder.mkdir(parents=True,exist_ok=True);test=Path(name)/'sound-test'
        subprocess.run(['c++','-std=c++20','-O2','-Wall','-Wextra',str(ROOT/'Tests/sound_test.cpp'),'-o',str(test)],check=True)
        print(subprocess.run([test,folder],input='\n'.join(lines),text=True,check=True,stdout=subprocess.PIPE).stdout,end='')
        check_loops(table)
        check_pitch({'mclaren':('mclaren',12200),'ferrari':('v8',8500),'puma':('puma',7500),'skoda':('rally',6900),'mazda6':('road',6500),'comet':('kart',14500)},folder);check_levels(folder)
    print(f'{len(failures)} problems' if failures else 'Sound checks passed');return 1 if failures else 0

if __name__=='__main__':raise SystemExit(main())
