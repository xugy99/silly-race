#!/usr/bin/env python3
"""Export one finished car of the web game (body, cabin, wheels, paint, badges) to one GLB, unchanged.

  python3 Tools/export_web_car.py ~/src/silly-race puma [skoda ...]

The page runs in an isolated headless Chrome and only reads the web repository. Output:
GeneratedInput/cars/<key>/web.glb with web axes (metres, nose -Z, up +Y) and the car's own numbers in extras.
Tools/cars/web_car.py turns that file into the parts, surfaces and rig of the Unreal car.
"""
import argparse,functools,http.server,json,os,subprocess,tempfile,threading,time,urllib.parse
from pathlib import Path
from prepare_car import read_glb

HERE=Path(__file__).resolve().parent
KEYS=None  # validated against the common catalog at invocation
WAIT_SECONDS=600
PAGE='''<!doctype html><meta charset="utf-8"><base href="/"><script type="importmap">{"imports":{"three":"/three.module.js"}}</script><script type="module">
const post=(path,body)=>fetch(path,{method:'POST',body});
try{const {exportWebCar}=await import('/@tools/export_web_car.mjs');await post('/@done',new Blob([await exportWebCar(%s)]));}
catch(e){await post('/@error',String(e.stack??e));}
</script>'''

class Site(http.server.SimpleHTTPRequestHandler):
    """The web game's files, the export page and one place to hand the result back. Only this machine can reach it."""
    def log_message(self,*_):pass
    def do_GET(self):
        path=urllib.parse.urlsplit(self.path).path
        if path=='/@page':return self.answer((PAGE%json.dumps(self.server.key)).encode(),'text/html')
        if path=='/@tools/export_web_car.mjs':return self.answer((HERE/'export_web_car.mjs').read_bytes(),'text/javascript')
        super().do_GET()
    def answer(self,body,kind):
        self.send_response(200);self.send_header('Content-Type',kind);self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    def do_POST(self):
        body=self.rfile.read(int(self.headers['Content-Length']));self.server.result=(self.path=='/@done',body);self.answer(b'ok','text/plain');self.server.finished.set()

def browse(repo,site,page,flags,**values):
    """Open one page of a private local server in a headless browser and return what the page hands back."""
    chrome=Path(os.environ.get('CHROME_BINARY','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    if not chrome.is_file():raise RuntimeError('Set CHROME_BINARY to an existing Chrome or Chromium binary')
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(site,directory=str(repo.expanduser().resolve())));server.result=None;server.finished=threading.Event();vars(server).update(values)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with tempfile.TemporaryDirectory(prefix='octane-web-car-',ignore_cleanup_errors=True) as temp:
        cmd=['nice','-n','15',str(chrome),'--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--disable-sync','--mute-audio',*flags,f'--user-data-dir={temp}/profile','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',f'http://127.0.0.1:{server.server_port}/{page}']
        with open(f'{temp}/chrome.log','w') as log:proc=subprocess.Popen(cmd,stdout=log,stderr=log)
        try:
            end=time.time()+WAIT_SECONDS
            while not server.finished.wait(1):
                if proc.poll() is not None:raise RuntimeError('Headless Chrome stopped early')
                if time.time()>end:raise RuntimeError(f'The page did not finish in {WAIT_SECONDS} s')
        finally:
            proc.terminate()
            try:proc.wait(timeout=8)
            except subprocess.TimeoutExpired:proc.kill();proc.wait()
            server.shutdown();server.server_close()
    ok,body=server.result
    if not ok:raise RuntimeError(body.decode(errors='replace')[:3000])
    return body

def export(repo,key):
    body=browse(repo,Site,'@page',('--disable-gpu',),key=key)
    target=HERE.parent/f'GeneratedInput/cars/{key}/web.glb';target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(body);d,_=read_glb(target)
    triangles=sum(d['accessors'][p['indices']]['count']//3 for m in d['meshes'] for p in m['primitives'])
    print(f"{key}: {triangles} triangles, {len(d['meshes'])} meshes, {len(d['materials'])} materials, {len(d.get('images',[]))} images, {target.stat().st_size/2**20:.1f} MiB -> {target}")
    for warning in d['extras']['warnings']:print('  note:',warning)

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter);p.add_argument('repo',type=Path);p.add_argument('keys',nargs='+');a=p.parse_args()
    catalog=a.repo.expanduser().resolve()/'assets/vehicles/catalog.mjs'
    keys=json.loads(subprocess.check_output(['node','--input-type=module','-e',f'import {{VEHICLE_ASSETS}} from {json.dumps(catalog.as_uri())}; console.log(JSON.stringify(Object.keys(VEHICLE_ASSETS)))'],text=True))
    for k in a.keys:
        if k not in keys:p.error('Unknown vehicle: '+k)
    for k in a.keys:export(a.repo,k)
