#!/usr/bin/env python3
"""Pictures of a car in the real web game, from the same seven places as `Tools/ue.py shoot OUT --check car`.

  python3 Tools/shoot_web_car.py ~/src/silly-race puma OUT [--time day] [--track lake]

Isolated headless Chrome, no window, and the web repository is only read.
"""
import argparse,json,urllib.parse
from pathlib import Path
import export_web_car as web

# Eye, target (Unreal cm: nose, right, up) and horizontal field of view; keep equal to PlanCar in OctaneQA.cpp.
VIEWS={'00-front':((610,-420,92),(0,0,50),34),'01-side':((0,-900,80),(0,0,50),36),'02-rear':((-600,-430,130),(0,0,50),34),'03-top':((260,-330,470),(0,0,40),42),'04-wheel':((270,-230,55),(170,-80,36),30),'05-nose':((520,40,60),(120,0,45),38),'06-cockpit':None}
SCRIPT='''<script>{const own=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,o){return own.call(this,kind,kind.startsWith('webgl')?{...o,preserveDrawingBuffer:true}:o);};}</script>
<script type="module">
const views=%s,post=(p,b)=>fetch('/@'+p,{method:'POST',body:b}),sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
  const T=await import('three'),own=T.PerspectiveCamera.prototype.updateMatrixWorld;let view=null;
  T.PerspectiveCamera.prototype.updateMatrixWorld=function(...a){
    if(view&&!this.parent&&Math.abs(this.aspect-16/9)<.02&&this.near<1&&this.fov>20){
      const car=__game.vehicleGroup;car.updateMatrixWorld(true);
      const at=([x,y,z])=>new T.Vector3(y,z,-x).multiplyScalar(view.k/100).applyMatrix4(car.matrixWorld.clone().scale(new T.Vector3(1/car.scale.x,1,1)));
      this.position.copy(at(view.eye));this.up.set(0,1,0);this.lookAt(at(view.target));this.fov=2*Math.atan(Math.tan(view.fov*Math.PI/360)*9/16)*180/Math.PI;this.updateProjectionMatrix();
    }
    return own.apply(this,a);
  };
  const until=async test=>{for(let i=0;i<600;i++){if(test())return;await sleep(250);}throw Error('Timeout waiting for '+test);};
  await until(()=>window.__game?.mode==='menu'&&!document.querySelector('#startbtn').disabled&&__game.vehicleArt!=='procedural');
  document.querySelector('#startbtn').click();await until(()=>__game.mode==='racing');__game.autopilot?.(false);
  const canvas=[...document.querySelectorAll('canvas')].sort((a,b)=>b.width*b.height-a.width*a.height)[0];
  for(const [name,v] of Object.entries(views)){
    __game.setCamera(v?'close':'cockpit');view=v&&{eye:v[0],target:v[1],fov:v[2],k:%s};await sleep(2500);
    await post('shot/'+name,await new Promise(r=>canvas.toBlob(r,'image/png')));
  }
  await post('done','ok');
}catch(e){await post('error',String(e.stack??e));}
</script>'''

class Game(web.Site):
    def do_GET(self):
        if urllib.parse.urlsplit(self.path).path=='/shoot.html':
            page=(Path(self.directory)/'index.html').read_text().replace('</body>',SCRIPT%(json.dumps(VIEWS),self.server.scale)+'</body>');return self.answer(page.encode(),'text/html')
        super().do_GET()
    def do_POST(self):
        if not self.path.startswith('/@shot/'):return super().do_POST()
        (self.server.out/(Path(self.path).name+'.png')).write_bytes(self.rfile.read(int(self.headers['Content-Length'])));self.answer(b'ok','text/plain')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter);p.add_argument('repo',type=Path);p.add_argument('key',choices=web.KEYS);p.add_argument('out',type=Path);p.add_argument('--time',default='day');p.add_argument('--track',default='lake');a=p.parse_args();a.out.mkdir(parents=True,exist_ok=True)
    size=json.loads((web.HERE.parent/f'GeneratedInput/cars/{a.key}/rig.json').read_text())['size']
    query=urllib.parse.urlencode({'full':1,'car':a.key,'track':a.track,'time':a.time,'weather':'clear','mute':1,'demo':0,'items':0,'laps':1,'engine':'simcade','mode':'sport'})
    web.browse(a.repo,Game,f'shoot.html?{query}',('--window-size=1600,900','--force-device-scale-factor=1','--disable-background-timer-throttling','--disable-renderer-backgrounding'),out=a.out,scale=max(size[0]/550,size[2]/175));print('Wrote',a.out)
