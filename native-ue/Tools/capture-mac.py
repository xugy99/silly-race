#!/usr/bin/env python3
"""Silent real-viewport capture, guarded against a visible game window or focus theft."""
import argparse, contextlib, json, os, plistlib, shutil, subprocess, tempfile, time
from pathlib import Path
from mac_pressure import PressureGuard

ROOT=Path(__file__).resolve().parents[1]

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    entry=ap.add_mutually_exclusive_group()
    entry.add_argument('--launcher',action='store_true',help='Exercise Tools/run-mac.sh with the same offscreen flags and guards')
    entry.add_argument('--packaged',action='store_true',help='Exercise the standalone Shipping Mac executable offscreen')
    ap.add_argument('directory',type=Path);ap.add_argument('--check',choices=('road-finishes','road-gallery','stills','car','tour','drive','items','film','race','camera','garage-switch','garage-portraits','garage-heroes','tracks-preview','scenic-gallery','travel','controls','cockpit-grip','setup','pause-graphics'),default='stills');ap.add_argument('--track',default='lake');ap.add_argument('--car',default='mclaren')
    ap.add_argument('--at',default='0.0015,0.333,0.764',help='Stills: lap fractions, each seen from the cockpit and from behind');ap.add_argument('--quality',choices=('balanced','maximum','cinematic'),default='maximum');ap.add_argument('--timeout',type=int,default=900);ap.add_argument('--exec',default='',help='Extra console commands, split by commas, such as "ShowFlag.SkyLighting 0"');ap.add_argument('--max-fps',type=int,help='Default 30, and no real limit for a drive, which measures speed')
    ap.add_argument('--size',default='1600x900',help='Viewport WIDTHxHEIGHT');ap.add_argument('--option',action='append',default=[],help='Any game option, e.g. mode=Pro or time=Dusk; OctaneHeroRoadOnly with garage-heroes captures only Mazda6, Polo2009 and Golf (existing catalog-index filenames)');args=ap.parse_args();width,height=map(int,args.size.split('x'))
    out=args.directory.resolve();out.mkdir(parents=True,exist_ok=True)
    if any(out.glob('*.png')):raise SystemExit('Use a fresh capture directory')
    if not args.packaged and not (ROOT/f'Content/Maps/{args.track.capitalize()}.umap').is_file():raise SystemExit(f'Import the course first: Tools/ue.py track {args.track}')
    expected={'road-finishes':0,'road-gallery':27,'stills':3*len(args.at.split(',')),'car':7,'tour':7,'drive':6,'items':17,'film':9,'race':7,'camera':9,'garage-switch':14,'garage-portraits':14,'garage-heroes':14,'tracks-preview':9,'scenic-gallery':9,'travel':1,'controls':6,'cockpit-grip':6,'setup':14,'pause-graphics':8}[args.check]
    if args.check=='cockpit-grip' and 'OctaneGripAll' in args.option:expected=78
    if args.check=='drive' and 'OctaneGripDrive' in args.option:expected=2
    if args.check=="garage-switch" and "OctaneGarageNoShots" in args.option:expected=0
    if args.check=="garage-heroes" and "OctaneHeroRoadOnly" in args.option:expected=3
    if args.check=="setup" and "OctaneHeroRoadOnly" in args.option:expected=9 if "OctaneIncludeRally" in args.option else 6
    if args.check=="setup" and "OctaneSetupMatrix" in args.option:expected=13 if "OctaneSingleCourse" in args.option else 117
    if args.check=='road-gallery':
        courses=('lake','cape','blossom','orbit','forest','city','mesa','alpine','neon')
        if 'OctaneNightPhotos' in args.option:courses=('orbit','city','neon')
        if args.track not in courses:raise SystemExit('Choose a starting track in '+', '.join(courses))
        if 'OctaneSingleCar' in args.option and args.car not in ('mazda6','polo2009','golf'):raise SystemExit('Choose one of the three road cars')
        count=1 if 'OctaneSingleCourse' in args.option else len(courses)-courses.index(args.track)
        expected=count if 'OctaneSingleCar' in args.option else 3*count
        args.option.append('OctaneFixedShot')
    pressure=PressureGuard();failure=pressure.check()
    if failure:raise SystemExit('Not starting: '+failure)
    ue=Path(os.environ.get('UE_ROOT','/Users/Shared/Epic Games/UE_5.9'))
    editor=ue/'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'
    with contextlib.ExitStack() as stack:
        temp=stack.enter_context(tempfile.TemporaryDirectory(prefix='octane-guard-'))
        game_out=out
        if args.packaged:
            app=ROOT/'Builds/Mac/OctaneNative-Mac-Shipping.app'
            with (app/'Contents/Info.plist').open('rb') as file:bundle=plistlib.load(file)['CFBundleIdentifier']
            sandbox=Path.home()/'Library/Containers'/bundle/'Data/tmp'
            if not sandbox.is_dir():raise SystemExit('The App sandbox is not initialized; run the packaged game once if needed.')
            game_out=Path(stack.enter_context(tempfile.TemporaryDirectory(prefix='octane-qa-',dir=sandbox)))
        guard=Path(temp)/'guard';subprocess.run(['nice','-n','10','swiftc',str(ROOT/'Tools/guard_windows.swift'),'-o',str(guard)],check=True)
        cmd=[str(editor),str(ROOT/'OctaneNative.uproject'),f'/Game/Maps/{args.track.capitalize()}','-NSAppSleepDisabled','YES','-game','-RenderOffScreen','-windowed',f'-ResX={width}',f'-ResY={height}','-ForceRes','-nosplash','-nosound','-unattended','-NoCrashDialog','-nocrashreports','-nop4','-DefaultViewportMouseCaptureMode=NoCapture',
            f'-graphics={args.quality}',f'-car={args.car}',*(f'-{o}' for o in args.option),f'-OctaneCheck={args.check}',f'-OctaneOut={game_out}',f'-OctaneAt={args.at}',f'-ExecCmds=t.IdleWhenNotForeground 0,t.MaxFPS {args.max_fps or (240 if args.check in('drive','race') else 30)}{","+args.exec if args.exec else ""}']
        if args.packaged:
            if args.check=='road-finishes':raise SystemExit('The packaged game cannot import materials')
            binary=ROOT/'Builds/Mac/OctaneNative-Mac-Shipping.app/Contents/MacOS/OctaneNative-Mac-Shipping'
            if not binary.is_file() or not (ROOT/'Builds/.shipping-ready').is_file():raise SystemExit('Run make package first')
            cmd=[str(binary),*cmd[2:]]
            cmd.remove('-game')
        if args.launcher:
            if args.check=='road-finishes':raise SystemExit('The game launcher cannot import materials')
            # run-mac.sh supplies the project and -game. Its exec keeps the guarded PID.
            cmd=['/bin/bash',str(ROOT/'Tools/run-mac.sh'),*cmd[2:]]
            cmd.remove('-game')
        if args.check=='road-finishes':
            cmd=[str(ue/'Engine/Binaries/Mac/UnrealEditor-Cmd'),str(ROOT/'OctaneNative.uproject'),'-silent','-run=pythonscript',f'-script={ROOT/"Tools/import_road_finishes.py"}',
                 '-RenderOffScreen','-AllowCommandletRendering','-NoSlate','-nosound','-unattended','-nosplash','-nop4','-NoCrashDialog',
                 '-nocrashreports','-stdout','-FullStdOutLogOutput',f'-abslog={out/"materials.log"}']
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
        if args.packaged:
            for file in game_out.iterdir():
                if file.is_file():shutil.copy2(file,out/file.name)
        shots=len(list(out.glob('*.png')));print(f'Window/focus checks: {checks}; exit code: {process.returncode}; screenshots: {shots}/{expected} in {time.monotonic()-started:.0f} s')
        errors=sorted({l.split(']',2)[-1].strip()[:260] for l in (out/'run.log').read_text(errors='replace').splitlines() if 'Error:' in l})
        for line in errors[:12]:print('  '+line)
        if args.check in('drive','race') and (out/'drive-report.json').is_file():print(json.dumps(json.loads((out/'drive-report.json').read_text()),indent=1))
        if args.check in ('garage-switch','garage-portraits','garage-heroes') and not (out/'garage-report.json').is_file():raise SystemExit('Missing garage report')
        if args.check=='road-finishes' and not failure:
            log=(out/'materials.log').read_text(errors='replace')
            if 'OCTANE_ROAD_FINISHES_OK' not in log or 'Failed to compile Material' in log:failure='Road material import failed'
        if failure or process.returncode or shots!=expected:raise SystemExit(failure or 'Incomplete capture')

if __name__=='__main__':main()
