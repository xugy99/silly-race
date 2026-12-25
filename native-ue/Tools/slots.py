#!/usr/bin/env python3
"""Run a command in one of N shared slots, so parallel builders do not overload the Mac. Usage: slots.py <name> <N> <command...>"""
import fcntl,subprocess,sys,time
from pathlib import Path

FOLDER=Path(__file__).resolve().parents[1]/'GeneratedInput/logs'

def main()->int:
    name,count,command=sys.argv[1],int(sys.argv[2]),sys.argv[3:];FOLDER.mkdir(parents=True,exist_ok=True)
    locks=[(FOLDER/f'{name}-{i}.lock').open('w') for i in range(count)]
    while True:
        for lock in locks:
            try:fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            except BlockingIOError:continue
            return subprocess.run(command).returncode
        time.sleep(.5)

if __name__=='__main__':raise SystemExit(main())
