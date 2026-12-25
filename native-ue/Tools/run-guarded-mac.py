#!/usr/bin/env python3
"""Run an explicitly requested UE build/import at low priority; stop only its process group if memory pressure rises."""
import argparse,os,signal,subprocess,time
from pathlib import Path
from mac_pressure import PressureGuard

def main():
    p=argparse.ArgumentParser();p.add_argument('--timeout',type=int,default=600);p.add_argument('--nice',type=int,default=15,choices=range(0,20));p.add_argument('command',nargs=argparse.REMAINDER);args=p.parse_args()
    cmd=args.command[1:] if args.command[:1]==['--'] else args.command
    if not cmd:raise SystemExit('Specify a local build/import command after --')
    guard=PressureGuard();reason=guard.check()
    if reason:raise SystemExit('Not starting: '+reason)
    if Path(cmd[0]).name=='UnrealEditor':cmd+=['-NSAppSleepDisabled','YES']        # macOS naps an app without a window and leaves it only the slow cores
    child=subprocess.Popen(['nice','-n',str(args.nice),*cmd],start_new_session=True);start=time.monotonic()
    try:
        while child.poll() is None:
            reason=guard.check()
            if not reason and time.monotonic()-start>args.timeout:reason=f'it took longer than {args.timeout} s'
            if reason:break
            time.sleep(.8)
    finally:
        if child.poll() is None:
            os.killpg(child.pid,signal.SIGTERM)
            try:child.wait(timeout=8)
            except subprocess.TimeoutExpired:os.killpg(child.pid,signal.SIGKILL);child.wait()
    if reason:raise SystemExit('Stopped this build/import: '+reason)
    raise SystemExit(child.returncode)
if __name__=='__main__':main()
