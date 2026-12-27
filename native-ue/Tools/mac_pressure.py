"""Guards for low-impact QA on a shared Mac; don't terminate unrelated processes."""
import re,subprocess,time

def pressure_level():
    result=subprocess.check_output(['sysctl','-n','kern.memorystatus_vm_pressure_level'],text=True).strip()
    return int(result)

def swapouts():
    text=subprocess.check_output(['vm_stat'],text=True)
    m=re.search(r'^Swapouts:\s+(\d+)\.',text,re.M)
    if not m:raise RuntimeError('Cannot read swap-out counter')
    return int(m[1])

PATIENCE=45.      # seconds of 'warning' pressure that a heavy import may cause; 'critical' stops it at once
SWAP_ROUNDS=4      # checks in a row, about 3 s apart, that must see heavy swapping

class PressureGuard:
    def __init__(self):
        self.last_time=time.monotonic();self.last_swap=swapouts();self.high_since=None;self.swapping=0
    def check(self):
        level=pressure_level();now=time.monotonic()
        if level==1:self.high_since=None
        elif self.high_since is None:self.high_since=now
        if level>=4 or self.high_since is not None and now-self.high_since>PATIENCE:return f'macOS memory pressure level {level}, not normal'
        if now-self.last_time>=3:
            count=swapouts();delta=count-self.last_swap;elapsed=now-self.last_time
            self.last_swap=count;self.last_time=now
            # One burst happens when several imports start together; it is harmless unless it goes on.
            self.swapping=self.swapping+1 if delta/elapsed>1024 else 0
            if self.swapping>=SWAP_ROUNDS:return f'active swapping: {delta} pages in {elapsed:.1f}s'
        return None
