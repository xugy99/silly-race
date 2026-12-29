import numpy as np
from scipy.signal import butter,sosfilt
from scipy.io import wavfile
from pathlib import Path
import argparse, json
parser=argparse.ArgumentParser(description='Render the original Silly Race kawaii effects and audition.')
parser.add_argument('--out', type=Path, required=True, help='Output directory for generated WAVs')
out=parser.parse_args().out
out.mkdir(parents=True, exist_ok=True)
S=48000; rng=np.random.default_rng(78622)
def t(d):return np.arange(round(S*d))/S
def env(tt,a=.015,dec=.12,r=.04):
 x=np.minimum(tt/a,1)*np.exp(-np.maximum(tt-a,0)/dec);return x*np.minimum((tt[-1]-tt)/r,1)
def tone(d,f0,f1=None,amp=1,shape='sine',attack=.008,dec=.12,release=.04):
 tt=t(d);f=np.geomspace(f0,f1 or f0,len(tt)); ph=2*np.pi*np.cumsum(f)/S
 if shape=='round':x=np.sin(ph)+.24*np.sin(2*ph)+.09*np.sin(3*ph)
 elif shape=='rubber':x=np.sin(ph)+.33*np.sin(2*ph)+.14*np.sin(3*ph)+.07*np.sin(5*ph)
 else:x=np.sin(ph)
 return amp*x*env(tt,attack,dec,release)
def noise(d,low=400,high=6500,amp=1,attack=.003,dec=.12,release=.04):
 tt=t(d);w=rng.normal(0,1,len(tt));w=sosfilt(butter(2,[low,high],btype='bandpass',fs=S,output='sos'),w);return amp*w*env(tt,attack,dec,release)
def ring(d,f,amp=1,bright=.45):
 a=tone(d,f,amp=amp,dec=d*.3)
 for r,g in [(2.01,.31),(2.76,.12),(4.17,.06)]:a+=tone(d,f*r,amp=amp*g*bright,dec=d*.13)
 return a
def mix(d,*parts):
 a=np.zeros(round(S*d))
 for at,x in parts:
  i=round(at*S); n=min(len(x),len(a)-i)
  if n>0:a[i:i+n]+=x[:n]
 return a
def chirp(d,f0,f1,a=1):
 x=tone(d,f0,f1,a,'round',.009,d*.45,.035)
 return mix(d,(0,x),(0,noise(d,1250,4800,a*.09,.012,d*.26,.038)))
def pop(f=185,d=.18,a=.65):return mix(d,(0,tone(d,f*1.85,f,a,'rubber',.003,.047,.025)),(0,noise(d,650,6800,a*.11,.001,.023,.02)))
def twinkle(d=0.28,f=1400,amp=.4):return mix(d,(0,ring(d,f,amp)),(.04,ring(d-.04,f*1.34,amp*.25)),(.075,noise(d-.075,3400,10000,.035,dec=.085)))
def sweep(d,f0,f1,amp=.5):
 tt=t(d);a=tone(d,f0,f1,amp,'round',.09,d*.6,.08)
 return mix(d,(0,a),(0,noise(d,350,5900,amp*.28,.025,d*.5,.09)))
# Independent short UI/foley cues, not musical tracks.
fx={
'01_menu_hover':mix(.25,(0,pop(510,.16,.42)),(.018,chirp(.19,860,1320,.20))),
'02_select_confirm':mix(.42,(0,pop(320,.2,.54)),(.035,chirp(.29,520,1060,.40)),(.09,twinkle(.25,1750,.30))),
'03_item_pickup':mix(.68,(0,pop(285,.22,.65)),(.055,ring(.31,920,.34)),(.125,chirp(.35,740,1490,.44)),(.225,twinkle(.32,1800,.29))),
'04_rare_item':mix(.91,(0,pop(195,.26,.65)),(.07,sweep(.60,410,1680,.29)),(.22,ring(.5,1310,.38)),(.33,twinkle(.45,2250,.38)),(.46,ring(.4,2980,.12))),
'05_boost_charge':mix(.84,(0,sweep(.78,160,980,.56)),(.03,pop(110,.30,.37)),(.24,chirp(.47,420,1520,.3)),(.56,noise(.25,3500,8500,.2,.015,.07))),
'06_boost_burst':mix(.65,(0,pop(115,.28,.80)),(.01,noise(.45,90,1600,.5,.002,.12,.06)),(.035,sweep(.52,250,2100,.45)),(.12,ring(.33,1380,.22))),
'07_shield_on':mix(.78,(0,sweep(.54,370,1260,.35)),(.065,ring(.62,930,.35)),(.14,ring(.55,1490,.24)),(.23,twinkle(.43,2100,.25))),
'08_skid_drift':mix(.70,(0,noise(.62,400,4500,.34,.045,.29,.11)),(.02,tone(.55,480,255,.22,'rubber',.035,.28,.08)),(.38,chirp(.28,950,480,.18))),
'09_bumper_bonk':mix(.50,(0,pop(115,.33,.90)),(.012,noise(.23,130,2200,.38,.002,.065,.04)),(.042,chirp(.29,710,260,.44)),(.18,pop(175,.13,.22))),
'10_ice_power':mix(.74,(0,noise(.40,1600,9300,.31,.002,.09,.04)),(.035,ring(.27,1260,.29)),(.13,ring(.40,2010,.24)),(.21,noise(.47,2500,11000,.24,.04,.14,.07))),
'11_soft_missile':mix(.82,(0,pop(210,.2,.65)),(.04,sweep(.49,290,1600,.35)),(.44,noise(.34,160,2600,.36,.008,.1)),(.48,pop(125,.27,.65)),(.49,chirp(.21,1000,430,.18))),
'12_warning':mix(.52,(0,chirp(.18,1130,670,.35)),(.22,chirp(.24,980,600,.31)),(.01,pop(200,.13,.26))),
'13_cheer_finish':mix(1.05,(0,chirp(.35,380,960,.42)),(.13,pop(275,.26,.42)),(.21,ring(.55,1470,.29)),(.31,chirp(.44,530,1440,.34)),(.57,twinkle(.4,2100,.25)),(.08,noise(.7,500,6000,.17,.04,.29,.13))),
'14_countdown_go':mix(1.16,(0,pop(250,.22,.4)),(.19,pop(315,.22,.47)),(.38,pop(375,.25,.51)),(.62,sweep(.42,280,1850,.48)),(.68,twinkle(.39,1570,.33))),
}
# Level matching, soft limiting, no hard clipped transients. individual files mono PCM.
def adjust(a,peak=.78):
 a=np.tanh(a*1.3); mx=np.max(np.abs(a))
 if mx>0:a=a*(peak/mx)
 return a
for k,a in fx.items():
 fx[k]=adjust(a,.72 if k in ('01_menu_hover','12_warning') else .87)
 wavfile.write(out/(k+'.wav'),S,np.round(fx[k]*32767).astype(np.int16))
# Single audition in fixed order, timestamped at 1.55 s intervals, silence between cues.
interval=1.55; dur=interval*len(fx)+.2; a=np.zeros(round(S*dur))
timeline=[]
for i,(k,x) in enumerate(fx.items()):
 offset=round((.15+i*interval)*S); a[offset:offset+len(x)]+=x
 timeline.append({'time':round(offset/S,2),'name':k,'duration':round(len(x)/S,2)})
wavfile.write(out/'audition.wav',S,np.round(a*32767).astype(np.int16))
(out/'timeline.json').write_text(json.dumps(timeline,indent=2))
print('duration',len(a)/S,'max',max(abs(a)),'effects',len(fx))
