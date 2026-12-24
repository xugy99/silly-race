#!/usr/bin/env python3
"""Export the project's own detailed web cockpit to lossless GLB via an isolated headless browser.
No web downloads or running game, and no graphics window.
"""
import argparse,base64,json,os,subprocess,tempfile,time,urllib.request
from pathlib import Path
from prepare_car import read_glb

HERE=Path(__file__).resolve().parent

def export(repo,out):
    chrome=Path(os.environ.get('CHROME_BINARY','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    if not chrome.is_file():raise RuntimeError('Set CHROME_BINARY to an existing Chrome or Chromium binary')
    repo=repo.resolve();out=out.resolve();out.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='octane-cockpit-') as temp:
        temp=Path(temp);page=temp/'export.html'
        page.write_text('''<!doctype html><meta charset="utf-8"><script type="importmap">'''+json.dumps({'imports':{'three':(repo/'three.module.js').as_uri()}})+'''</script><pre id="output">WAITING</pre><script type="module">
import { exportCockpit } from '''+json.dumps((HERE/'export_cockpit.mjs').as_uri())+''';
try { const result=await exportCockpit('''+json.dumps(repo.as_uri()+'/')+''');document.getElementById('output').textContent=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(new Blob([result],{type:'application/octet-stream'}));});}catch(e){document.getElementById('output').textContent='ERROR '+e.stack;}
</script>''')
        cmd=['nice','-n','15',str(chrome),'--headless','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','--disable-sync','--mute-audio','--allow-file-access-from-files','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1',f'--user-data-dir={temp/"profile"}',page.as_uri()]
        # Isolated, ephemeral browser. CDP is localhost-only and the signed-in profile is never opened.
        with (temp/'chrome.log').open('w') as log:
            proc=subprocess.Popen(cmd,stdout=log,stderr=log)
            try:
                portfile=temp/'profile'/'DevToolsActivePort'
                for _ in range(100):
                    if portfile.is_file():break
                    if proc.poll() is not None:raise RuntimeError('Headless Chrome exited')
                    time.sleep(.1)
                port=int(portfile.read_text().splitlines()[0]);opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
                targets=json.load(opener.open(f'http://127.0.0.1:{port}/json/list',timeout=5))
                endpoint=next(t['webSocketDebuggerUrl'] for t in targets if t['type']=='page')
                result=subprocess.run(['node',str(HERE/'read_export.mjs'),endpoint],capture_output=True,timeout=60,check=True)
                if result.stdout.startswith(b'ERROR'):raise RuntimeError(result.stdout[:2000].decode(errors='replace'))
                target=out/'McLarenCockpit.glb';target.write_bytes(base64.b64decode(result.stdout,validate=True))
            finally:
                if proc.poll() is None:
                    proc.terminate()
                    try:proc.wait(timeout=8)
                    except subprocess.TimeoutExpired:proc.kill();proc.wait()
    d,b=read_glb(target)
    assert {m['name'] for m in d['meshes']}=={'CockpitTrim','CockpitWheelRig'} and len(d['textures'])>=5
    print('Cockpit:',len(d['meshes']),'meshes,',len(d['materials']),'materials,',len(d['textures']),'textures,',round(target.stat().st_size/2**20,2),'MiB')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('repo',type=Path);p.add_argument('out',type=Path);a=p.parse_args();export(a.repo,a.out)
