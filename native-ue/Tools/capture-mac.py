#!/usr/bin/env python3
"""Silent real-viewport capture, guarded against a visible game window or focus theft."""
import argparse, json, os, subprocess, tempfile, time
from pathlib import Path
from mac_pressure import PressureGuard

ROOT=Path(__file__).resolve().parents[1]

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('directory',type=Path);ap.add_argument('--check',choices=('stills','car','tour','drive','items','film','race','camera'),default='stills');ap.add_argument('--track',default='lake');ap.add_argument('--car',default='mclaren')
    ap.add_argument('--at',default='0.0015,0.333,0.764',help='Stills: lap fractions, each seen from the cockpit and from behind');ap.add_argument('--quality',choices=('balanced','maximum','cinematic'),default='maximum');ap.add_argument('--timeout',type=int,default=900);ap.add_argument('--exec',default='',help='Extra console commands, split by commas, such as "ShowFlag.SkyLighting 0"');ap.add_argument('--max-fps',type=int,help='Default 30, and no real limit for a drive, which measures speed')
    ap.add_argument('--size',default='1600x900',help='Viewport WIDTHxHEIGHT');ap.add_argument('--option',action='append',default=[],help='Any game option, for example mode=Pro or time=Dusk');args=ap.parse_args();width,height=map(int,args.size.split('x'))
    out=args.directory.resolve();out.mkdir(parents=True,exist_ok=True)
    if any(out.glob('*.png')):raise SystemExit('Use a fresh capture directory')
    if not (ROOT/f'Content/Maps/{args.track.capitalize()}.umap').is_file():raise SystemExit(f'Import the course first: Tools/ue.py track {args.track}')
    expected={'stills':3*len(args.at.split(',')),'car':7,'tour':7,'drive':6,'items':17,'film':9,'race':7,'camera':9}[args.check]
    pressure=PressureGuard();failure=pressure.check()
    if failure:raise SystemExit('Not starting: '+failure)
    ue=Path(os.environ.get('UE_ROOT','/Users/Shared/Epic Games/UE_5.9'))
    editor=ue/'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'
    with tempfile.TemporaryDirectory(prefix='octane-guard-') as temp:
        guard=Path(temp)/'guard';subprocess.run(['nice','-n','10','swiftc',str(ROOT/'Tools/guard_windows.swift'),'-o',str(guard)],check=True)
        cmd=[str(editor),str(ROOT/'OctaneNative.uproject'),f'/Game/Maps/{args.track.capitalize()}','-NSAppSleepDisabled','YES','-game','-RenderOffScreen','-windowed',f'-ResX={width}',f'-ResY={height}','-ForceRes','-nosplash','-nosound','-unattended','-NoCrashDialog','-nocrashreports','-nop4','-DefaultViewportMouseCaptureMode=NoCapture',
            f'-graphics={args.quality}',f'-car={args.car}',*(f'-{o}' for o in args.option),f'-OctaneCheck={args.check}',f'-OctaneOut={out}',f'-OctaneAt={args.at}',f'-ExecCmds=t.IdleWhenNotForeground 0,t.MaxFPS {args.max_fps or (240 if args.check in('drive','race') else 30)}{","+args.exec if args.exec else ""}']
        checks=0;started=time.monotonic();failure=None
        with (out/'run.log').open('w') as log:
            process=subprocess.Popen(cmd,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT)
            try:
                while process.poll() is None:
                    if time.monotonic()-started>args.timeout:failure='capture deadline';break
                    failure=pressure.check()
                    if failure:break
                    state=subprocess.check_output([str(guard),str(process.pid)],text=True).strip();checks+=1
                    if state!='0 0':failure='foreground/window detected: '+state;break
                    time.sleep(.6)
            finally:
                if process.poll() is None:
                    process.terminate()
                    try:process.wait(timeout=8)
                    except subprocess.TimeoutExpired:process.kill();process.wait()
        shots=len(list(out.glob('*.png')));print(f'Window/focus checks: {checks}; exit code: {process.returncode}; screenshots: {shots}/{expected} in {time.monotonic()-started:.0f} s')
        errors=sorted({l.split(']',2)[-1].strip()[:260] for l in (out/'run.log').read_text(errors='replace').splitlines() if 'Error:' in l})
        for line in errors[:12]:print('  '+line)
        if args.check in('drive','race') and (out/'drive-report.json').is_file():print(json.dumps(json.loads((out/'drive-report.json').read_text()),indent=1))
        if failure or process.returncode or shots!=expected:raise SystemExit(failure or 'Incomplete capture')

if __name__=='__main__':main()
