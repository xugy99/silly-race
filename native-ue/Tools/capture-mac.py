#!/usr/bin/env python3
"""Silent real-viewport capture, guarded against a visible game window or focus theft."""
import argparse, os, subprocess, tempfile, time
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

def main():
    ap=argparse.ArgumentParser();ap.add_argument('directory',type=Path);ap.add_argument('--quality',choices=('balanced','maximum','cinematic'),default='balanced');ap.add_argument('--timeout',type=int,default=180);args=ap.parse_args()
    out=args.directory.resolve();out.mkdir(parents=True,exist_ok=True)
    if any(out.glob('*.png')):raise SystemExit('Use a fresh capture directory')
    if not (ROOT/'GeneratedInput/import-success.json').is_file():raise SystemExit('Run Tools/setup-mac.sh first')
    ue=Path(os.environ.get('UE_ROOT','/Users/Shared/Epic Games/UE_5.9'))
    editor=ue/'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'
    with tempfile.TemporaryDirectory(prefix='octane-guard-') as temp:
        guard=Path(temp)/'guard';subprocess.run(['nice','-n','10','swiftc',str(ROOT/'Tools/guard_windows.swift'),'-o',str(guard)],check=True)
        cmd=['nice','-n','15',str(editor),str(ROOT/'OctaneNative.uproject'),'/Game/Maps/Lakeside','-game','-RenderOffScreen','-windowed','-ResX=960','-ResY=540','-ForceRes','-nosplash','-nosound','-unattended','-NoCrashDialog','-nocrashreports','-nop4','-DefaultViewportMouseCaptureMode=NoCapture',f'-quality={args.quality}',f'-OctaneCaptureDir={out}','-ExecCmds=t.IdleWhenNotForeground 0,t.MaxFPS 24']
        checks=0;started=time.monotonic();failure=None
        with (out/'run.log').open('w') as log:
            process=subprocess.Popen(cmd,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT)
            try:
                while process.poll() is None:
                    if time.monotonic()-started>args.timeout:failure='capture deadline';break
                    state=subprocess.check_output([str(guard),str(process.pid)],text=True).strip();checks+=1
                    if state!='0 0':failure='foreground/window detected: '+state;break
                    time.sleep(.6)
            finally:
                if process.poll() is None:
                    process.terminate()
                    try:process.wait(timeout=8)
                    except subprocess.TimeoutExpired:process.kill();process.wait()
        print(f'Window/focus checks: {checks}; result: {process.returncode}; screenshots: {len(list(out.glob("*.png")))}')
        if failure or process.returncode or len(list(out.glob('*.png')))!=6:raise SystemExit(failure or 'Incomplete offscreen capture')

if __name__=='__main__':main()
