#!/usr/bin/env python3
"""One door to Unreal: build, import and silent captures. Jobs run in order of arrival, a few at a time. A build never waits for them.

  Tools/ue.py build
  Tools/ue.py kit                       shared plants, rocks and textures
  Tools/ue.py props                     people, fences and paddock gear, after Tools/blender.sh Tools/props/build.py
  Tools/ue.py effects                   items, powers, particles and weather, after Tools/blender.sh Tools/effects/build.py
  Tools/ue.py sounds                    engines, tyres, places and menu, after node Tools/make_sounds.mjs
  Tools/ue.py track lake [cape ...]     after Tools/bake_track.py
  Tools/ue.py car ferrari [golf ...]    after Tools/blender.sh Tools/cars/<key>.py
  Tools/ue.py shoot OUT --check stills|car|tour|drive|race|items|film|camera [--track lake] [--car mclaren] [--at 0.1,0.5] [--quality maximum] [--alone]
                                        --alone waits for a quiet machine, to measure speed
"""
import argparse,contextlib,fcntl,os,re,subprocess,sys,threading,time
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1];LOGS=ROOT/'GeneratedInput/logs'
UE=Path(os.environ.get('UE_ROOT','/Users/Shared/Epic Games/UE_5.9'))
EDITOR_CMD=UE/'Engine/Binaries/Mac/UnrealEditor-Cmd'
PROJECT=ROOT/'OctaneNative.uproject'
IMPORT_TIMEOUT=3600
QUEUE=LOGS/'queue';SLOTS=3
LOADED=30                                            # seconds after which a started editor has loaded the game module
SIZES={'track':2,'kit':2,'props':2}      # course imports need the most memory; other jobs take one slot
SHARED={'car','kit','props','effects'}  # any capture may show these

def _uses(ticket:Path)->tuple[str,frozenset[str]]:
    job,_,keys=ticket.read_text().partition(' ');return job,frozenset(keys.split())
def clashes(one:tuple[str,frozenset[str]],other:tuple[str,frozenset[str]])->bool:
    """A picture taken while its assets are being imported shows grey, unfinished surfaces. Two car imports write the same cockpit materials."""
    if one[0]==other[0]=='car':return True
    for (job,keys),(shoot,shown) in ((one,other),(other,one)):
        if shoot=='shoot' and (job in SHARED or job=='track' and keys&shown):return True
    return False

def _waiting()->list[tuple[int,int,int,Path]]:
    """(arrival, process, size, ticket) of every live job, oldest first. Tickets of dead processes are removed."""
    jobs=[]
    for ticket in QUEUE.glob('*.job'):
        arrival,process,size=map(int,ticket.stem.split('-'))
        try:os.kill(process,0);jobs.append((arrival,process,size,ticket))
        except ProcessLookupError:ticket.unlink(missing_ok=True)
    return sorted(jobs)

@contextlib.contextmanager
def turn(job,keys=(),alone=False):
    """First come, first served, a few at a time. A capture never runs beside an import of something it shows."""
    size=SLOTS if alone else SIZES.get(job,1);QUEUE.mkdir(parents=True,exist_ok=True);start=time.monotonic();ticket=QUEUE/f'{time.time_ns()}-{os.getpid()}-{size}.job';ticket.write_text(' '.join((job,*keys)));told=False;own=(job,frozenset(keys))
    try:
        while True:
            jobs=_waiting();ahead=jobs[:next(i for i,j in enumerate(jobs) if j[1]==os.getpid())]
            try:clear=not any(clashes(own,_uses(j[3])) for j in ahead)
            except FileNotFoundError:continue        # a job ahead just finished or moved
            if clear and sum(j[2] for j in ahead)+size<=SLOTS:break
            if not told:print(f'Waiting for {len(ahead)} Unreal jobs...',flush=True);told=True
            time.sleep(1)
        # A running job always counts as ahead, also for a job that was moved forward later.
        for own in QUEUE.glob(f'*-{os.getpid()}-*.job'):own.rename(QUEUE/f'{time.time_ns()//10}-{os.getpid()}-{size}.job')
        if time.monotonic()-start>5:print(f'Waited {time.monotonic()-start:.0f} s',flush=True)
        yield
    finally:
        for own in QUEUE.glob(f'*-{os.getpid()}-*.job'):own.unlink(missing_ok=True)      # its number changes when a job is moved forward

@contextlib.contextmanager
def module_lock(kind):
    """A build replaces the game module, so it only has to avoid editors that are just starting. Running ones keep the old file."""
    with (LOGS/'module.lock').open('w') as lock:fcntl.flock(lock,kind);yield lock
@contextlib.contextmanager
def starting():
    """Hold builds back while an editor loads the game module."""
    with module_lock(fcntl.LOCK_SH) as lock:
        timer=threading.Timer(LOADED,fcntl.flock,(lock,fcntl.LOCK_UN));timer.start()
        try:yield
        finally:timer.cancel();timer.join()

def run(command,log,env=None):
    with log.open('w') as out:return subprocess.run(list(map(str,command)),cwd=ROOT,stdout=out,stderr=subprocess.STDOUT,env=os.environ|(env or {})).returncode

def report(log,words):
    lines=[l.strip() for l in log.read_text(errors='replace').splitlines() if any(w in l for w in words)];seen=dict.fromkeys(l.split(']',2)[-1] for l in lines)
    for line in list(seen)[:40]:print(line[:320])

def build():
    log=LOGS/'build.log'
    with module_lock(fcntl.LOCK_EX):code=run([UE/'Engine/Build/BatchFiles/Mac/Build.sh','OctaneNativeEditor','Mac','Development',f'-Project={PROJECT}','-MaxParallelActions=8','-NoHotReload'],log)
    report(log,(' error:','error :','Result:'));return code

def script(file,done,env,name):
    """Run an editor Python script. Success needs its final marker, because the editor's exit code alone is not reliable."""
    log=LOGS/f'{name}.log';full=LOGS/f'{name}.editor.log';full.unlink(missing_ok=True);start=time.monotonic()  # ue.log() lines reach only the editor's own log, not stdout
    with starting():run([sys.executable,ROOT/'Tools/run-guarded-mac.py','--nice','0','--timeout',IMPORT_TIMEOUT,'--',EDITOR_CMD,PROJECT,'-run=pythonscript',f'-script={ROOT/"Tools"/file}','-AllowCommandletRendering','-RenderOffScreen','-unattended','-nop4','-silent','-nosplash','-nosound','-stdout','-FullStdOutLogOutput',f'-abslog={full}'],log,env);full=full if full.is_file() else log
    report(full,('OCTANE_','LogPython: Error','Not starting','Stopped this','Failed to compile Material','error X'));ok=re.search(re.escape(done)+r'(?!\w)',full.read_text(errors='replace')) is not None;print(f'{name}: {"ok" if ok else "FAILED"} in {time.monotonic()-start:.0f} s, log {full}');return 0 if ok else 1

def main():
    p=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter);sub=p.add_subparsers(dest='job',required=True)
    sub.add_parser('build');sub.add_parser('kit');sub.add_parser('props');sub.add_parser('sounds');sub.add_parser('effects');sub.add_parser('track').add_argument('keys',nargs='+');sub.add_parser('car').add_argument('keys',nargs='+');sub.add_parser('verify-shared').add_argument('keys',nargs='+')
    a,rest=p.parse_known_args()if len(sys.argv)<2 or sys.argv[1]!='shoot' else (argparse.Namespace(job='shoot'),sys.argv[2:])
    if a.job!='shoot' and rest:p.error(f'unknown arguments {rest}')
    if a.job=='build':raise SystemExit(build())
    if a.job=='shoot':
        q=argparse.ArgumentParser(add_help=False);q.add_argument('--track',default='lake');keys=[q.parse_known_args(rest)[0].track]
    else:keys=getattr(a,'keys',[])
    alone=a.job=='shoot' and '--alone' in rest;rest=[r for r in rest if r!='--alone']
    with turn(a.job,keys,alone):
        if a.job=='kit':code=script('import_kit.py','OCTANE_KIT_OK',{},'kit')
        elif a.job=='props':code=script('import_props.py','OCTANE_PROPS_OK',{},'props')
        elif a.job=='effects':code=script('import_effects.py','OCTANE_EFFECTS_OK',{},'effects')
        elif a.job=='sounds':code=script('import_sounds.py','OCTANE_SOUNDS_OK',{},'sounds')
        elif a.job=='track':code=max(script('import_track.py',f'OCTANE_TRACK_OK {k}',{'OCTANE_TRACK':k},f'track-{k}') for k in a.keys)
        elif a.job=='verify-shared':code=script('import_shared_validation.py','OCTANE_SHARED_MODELS_OK',{'OCTANE_SHARED_KEY_LIST':','.join(a.keys)},'shared-validation')
        elif a.job=='car':code=max(script('import_car.py',f'OCTANE_CAR_OK {k}',{'OCTANE_CARS':k},f'car-{k}') for k in a.keys)  # one editor per car, so each has the whole time limit
        else:
            with starting():code=subprocess.run([sys.executable,ROOT/'Tools/capture-mac.py',*rest]).returncode
    raise SystemExit(code)

if __name__=='__main__':main()
