import {canvas,glove} from './cockpit-parts.js';
import {seeded} from '../shared/art.js';

// Unwrap the back of the glove from the little finger to the thumb.
// The two prints read in opposite directions when the hand is mirrored.
function glovePrint(side,m){
  const {ctx:c,map}=canvas(1024,768);
  c.translate(512,342);c.scale(4,4);
  c.fillStyle='#31457e';c.fillRect(-128,-86,256,192);
  function path(d,color,width){
    c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(d));
  }
  c.fillStyle='#131d3e';c.fill(new Path2D('M-128 -86H-32 Q-49 -22 -28 36 L-29 107H-128Z'));
  c.fillStyle='#1f2955';c.fill(new Path2D('M128 -86H41 Q25 -41 31 5 L20 33 28 107H128Z'));
  c.fillStyle='#233469';c.fill(new Path2D('M-35 -36 Q-11 -51 38 -41 L43 -24 Q22 -36 -35 -30Z'));
  c.fillStyle='#101932';c.fill(new Path2D('M-75 39 Q-8 31 46 37 L48 65 -78 78Z'));
  path('M36 -61 L26 -21 24 3 15 23 23 46 M-34 49 L-17 43 11 43 17 61','#dcdee0',3);
  path('M11 -37 L22 -20 20 -12 M6 9 L16 20 16 25','#c4cde2',1.2);
  const seams=['M-27 -64 Q-38 -12 -24 32 L-28 95','M40 -59 Q24 -26 32 1 L23 30 29 76',
    'M-65 30 Q-25 26 -11 31 T46 27','M-60 61 Q-37 67 57 60','M-50 -41 Q-19 -29 34 -43'];
  for(const d of seams){
    path(d,'#0d1734',2.4);c.setLineDash([1.65,.74]);path(d,'#7588ba',.85);c.setLineDash([]);
  }
  c.save();c.translate(-11,-5);c.rotate(-1.76);c.scale(-side,-1);
  c.fillStyle='#eeeee8';c.font='italic bold 16px Arial';c.fillText('sparco',0,0,50);
  path('M-25 8 H21 L25 4','#f4f5ed',1.15);
  c.restore();
  const random=seeded(41),image=c.getImageData(0,0,1024,768);
  for(let i=0;i<image.data.length;i+=4){
    const x=(i>>2)%1024,y=i>>12;
    const stitch=Math.sin((x+.7*y)*1.6)*Math.sin(y*1.3);
    const value=.93+stitch*.22+(random()-.5)*.47;
    for(let j=0;j<3;j++)image.data[i+j]*=value;
  }
  c.putImageData(image,0,0);
  const material=m.paint(0xffffff,.81,0);
  material.map=map;material.normalMap=m.cloth.normalMap.clone();
  material.normalMap.repeat.set(3,2);material.normalScale.setScalar(.64);
  return material;
}

export function rallyGlove(parent,side,m){
  return glove(parent,side,m,glovePrint(side,m),m.paint(0x394e93,.78,0,m.nap,.45));
}
