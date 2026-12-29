import * as T from 'three';
import { seeded, paintTexture } from '../../shared/art.js';
import { shift, solid, sculpt } from './shapes.js';

// Two moving samples of the same small tile. The broad shapes tint the
// shallows, thin crests pick up moving glints.
export function waterSurface(ctx){
  const {scene,courseKey,box,span,mid}=ctx;
  const lake=courseKey==='lake';
  const width=lake?span.x+255:930;
  const centerX=lake?mid.x-127.5:box.min.x-465+6;
  const tile=paintTexture(256,(c,n)=>{
    const dice=seeded(119);
    c.fillStyle='#555';c.fillRect(0,0,n,n);
    for(let i=0;i<192;i++){
      const x=dice()*n,y=dice()*n,w=1+dice()**2*14,h=.3+dice()*.94;
      c.fillStyle=i%5?'rgba(220,250,255,.32)':'white';
      for(const dx of [-n,0,n]){
        c.beginPath();c.ellipse(x+dx,y,w,h,dice()*.32-.16,0,Math.PI*2);c.fill();
      }
    }
  });
  tile.wrapS=tile.wrapT=T.RepeatWrapping;
  tile.anisotropy=4;
  const water=new T.MeshBasicMaterial({map:tile,color:0x21c4e2});
  // One low-resolution plan of the island footprints. Project a broken
  // blue-green reflection towards the viewer without rendering a second scene.
  const {clock}=ctx;
  if(lake){
    // Red holds wooded banks, green holds the pale sails and bridge
    // piers. Both use the same samples as the ripples pass over them.
    const shade=paintTexture(ctx.LOWFX?256:512,(c,n)=>{
      c.fillStyle='black';c.fillRect(0,0,n,n);
      c.scale(n/width,n/(span.y+30));
      for(const [p,r,pale] of ctx.shore){
        const x=p.x-centerX+width/2,z=p.z-mid.y+(span.y+30)/2;
        const fade=c.createRadialGradient(x,z,r*.61,x,z,r*1.18);
        const color=pale?'#00ff00':'#ff0000';
        fade.addColorStop(0,color);fade.addColorStop(1,color+'00');
        c.fillStyle=fade;
        c.fillRect(x-1.2*r,z-1.2*r,r*2.4,r*2.4);
      }
    });
    shade.anisotropy=4;
    water.uniforms={islandShade:{value:shade}};
  }
  water.customProgramCacheKey=()=>'water:'+courseKey;
  water.onBeforeCompile=shader=>{
    shader.uniforms.lakeTime=clock;
    let reflection='';
    if(lake){
      shader.uniforms.islandShade=water.uniforms.islandShade;
      shader.fragmentShader='uniform sampler2D islandShade;\n'+shader.fragmentShader;
      reflection=`
        vec2 size=vec2(${width},${span.y+30});
        vec2 eye=(cameraPosition.xz-vec2(${centerX},${mid.y}))*vec2(1.,-1.);
        vec2 ray=normalize((p-.5)*size-eye)/size;
        float chop=sin(143.*wave.y+4.*a+lakeTime)+sin(wave.x*63.+b*10.);
        // Keep thin reflections at grazing angles. The displaced lookup
        // alone would pick a very blurry mip level at the horizon.
        vec2 du=dFdx(p),dv=dFdy(p);
        vec2 bank=textureGrad(islandShade,p+ray*(5.+3.*chop),du,dv).rg;
        vec2 reflected=textureGrad(islandShade,p+ray*(22.+8.*chop+18.*b),du,dv).rg;
        vec2 farBank=textureGrad(islandShade,p+ray*(48.+10.*chop+24.*a),du,dv).rg;
        float sky=sin(wave.x*34.+sin(wave.y*23.+lakeTime)+3.*a+chop);
        vec2 tint=bank*.45+reflected*.34+farBank*.21;
        surface=mix(surface,vec3(.015,.231,.38),tint.r);
        surface=mix(surface,vec3(.80,.91,1.),tint.g*(.85+.34*sky));
        surface+=vec3(.026,.063,.058)*sky*tint.r;
      `;
    }
    shader.fragmentShader='uniform float lakeTime;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=vMapUv;
      vec2 wave=p*vec2(23.,32.);
      float a=texture2D(map,wave+lakeTime*vec2(.039,.021)).r;
      float b=texture2D(map,wave*vec2(1.33,1.81)+vec2(a*.032,a*.025)-lakeTime*vec2(.015,.062)).r;
      // Thin crests lose contrast with distance as the texture filters.
      // Restore a few sharp sparkles between the broader bands.
      float shimmer=smoothstep(.144,.37,max(a,b));
      shimmer*=.72+.28*sin(wave.x*11.+wave.y*14.+lakeTime*2.);
      float nearBank=${lake?'smoothstep(.26,.49,length(p-.5))':'smoothstep(.88,.995,p.x)'};
      vec3 surface=mix(vec3(.011,.435,.72),vec3(.037,.755,.81),nearBank);
      surface+=vec3(.12,.42,.28)*(a+b-.16);
      surface+=vec3(.003,.058,.049)*sin(wave.x*3.7+b+sin(wave.y*4.+a));
      ${reflection}
      diffuseColor.rgb=mix(surface,vec3(1.,1.,.96),shimmer);
    `);
  };
  const geo=new T.PlaneGeometry(width,span.y+30).rotateX(-Math.PI/2);
  const plane=new T.Mesh(geo,water);
  plane.name='sunlit water';
  plane.position.set(centerX,-.28,mid.y);
  scene.add(plane);
}

function viaduct({batch,shore}){
  const outline=new T.Shape();
  outline.moveTo(-15,15);outline.lineTo(-15,-2);outline.lineTo(-12,-2);
  outline.lineTo(-12,1);outline.bezierCurveTo(-12,16,12,16,12,1);
  outline.lineTo(12,-2);outline.lineTo(15,-2);outline.lineTo(15,15);
  const stone=solid(0xe8edff);
  stone.emissive.set(0x4a5277);
  const arches=new T.ExtrudeGeometry(outline,{depth:5,bevelThickness:.27,bevelSize:.22,bevelSegments:2});
  const colors=[],normal=arches.attributes.normal;
  for(let i=0;i<normal.count;i++){
    const soffit=Math.abs(normal.getZ(i));
    const shade=.46+.52*soffit+.19*normal.getY(i);
    colors.push(shade,shade+.04,shade+.12);
  }
  arches.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const arch=batch('porcelain arches',arches,{material:stone});
  const trim=batch('viaduct trim',new T.BoxGeometry());
  for(const [x0,z0,angle,spans,scale] of [[-55,-167,.53,4,1],[-173,201,-.028,3,.68]]){
    const c=Math.cos(angle),s=Math.sin(angle);
    // Cross the western inlet between the two wooded abutments.
    for(let j=0;j<spans;j++){
      const at=(x,y,z)=>shift(new T.Vector3(x0,0,z0),scale*(c*(j*30+15+x)+s*z),y*scale,scale*(c*z-s*(j*30+15+x)));
      if(j>0)shore.push([at(-15,0,2.5),5*scale,true]);
      arch(at(0,0,0),scale,scale,scale,angle,0xffffff);
      trim(at(0,15.08,2.5),30*scale,.51,6.4*scale,angle,0xa997ae);
      trim(at(0,16.47,2.5),30*scale,.28,5.6*scale,angle,0xfff9ef);
      for(let k=-14;k<=14;k+=2)trim(at(k,15.8,0),.21,1.4*scale,.21,angle,0x5f638d);
    }
  }
}

export function waterfront(ctx){
  const {batch,courseKey,rand,track,hw,mid,box,span}=ctx;
  const lake=courseKey==='lake';
  if(lake)viaduct(ctx);
  const hull=batch('regatta',sculpt(16,[[-.6,0,0x242753],[-.27,.83,0x333a64],[.41,1,0xef4653],
    [.43,1,0xffffff],[.62,1,0xffffff],[.62,0,0xffdb94]]));
  const wake=batch('boat wakes',new T.RingGeometry(.87,1,32).rotateX(-Math.PI/2),
    {material:new T.MeshBasicMaterial({color:0xa7f4f7})});
  const mast=batch('masts',new T.CylinderGeometry(.75,1,1,8));
  const cloth=new T.PlaneGeometry(1,1,6,8);
  const p=cloth.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){
    const u=p.getX(i)+.5,v=p.getY(i)+.5;
    p.setXYZ(i,.04+u*(1-v),v+u*.06,Math.sin(Math.PI*u)*.24*(1-v));
    const color=new T.Color(v>=.25&&v<=.375?0xf43741:0xfff9f0);
    colors.push(color.r,color.g,color.b);
  }
  cloth.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  cloth.computeVertexNormals();
  const silk=solid();
  silk.emissive.set(0x49465a);
  const sail=batch('billowing sails',cloth,{material:silk});
  const moorings=lake?[[-74,-361],[-45,-288],[-54,-98],[-172,149],[-227,41],[86,146],[320,146],
    [371,-105],[302,-418],[115,-574],[-27,-510]]:
    Array.from({length:8},(_,i)=>[box.min.x-rand(52,214),mid.y+span.y*(i/8-.5)]);
  for(const [x,z] of moorings){
    if(!track.farFromTrack(x,z,hw+18))continue;
    const o=new T.Vector3(x,0,z),s=rand(.63,.92),a=rand(-1.18,1.18);
    if(lake)ctx.shore.push([o,4*s,true]);
    wake(shift(o,0,-.255,0),6*s,1,1.94*s,a);
    hull(o,5*s,1.26*s,1.48*s,a);
    mast(shift(o,0,6.7*s,0),.074*s,12*s,.074*s,a,0xfff5dd);
    sail(shift(o,0,1.38*s,0),4.5*s,11.2*s,4*s,a);
    sail(shift(o,0,1.2*s,0),3.73*s,8.2*s,2*s,a+Math.PI);
  }
}
