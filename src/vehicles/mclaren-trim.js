import * as T from 'three';
import { glove, part, surface, tube } from './cockpit-parts.js';
import { reflectCoat } from './vehicle-finish.js';
import { carbonWeave, suede } from './fabric.js';

function textured(color,roughness,metal,tiles,x,y,bump){
  const m=surface(color,roughness,metal,tiles.map.clone());
  m.normalMap=tiles.normalMap.clone();
  for(const map of [m.map,m.normalMap])map.repeat.set(x,y);
  m.normalScale.setScalar(bump);
  return m;
}

// Loft the cockpit edge around the wheel. The lacquer, carbon lining
// and black rubber edging follow the same curved cross sections.
function coaming(root,paint,carbon,rubber){
  const sections=[
    [0,884,-854],[116,875,-803],[196,866,-734],[266,861,-642],
    [305,855,-552],[337,858,-435],[358,846,-226]
  ];
  const path=new T.CatmullRomCurve3([
    ...sections.slice(1).reverse().map(([x,y,z])=>new T.Vector3(-x,y,z)),
    ...sections.map(v=>new T.Vector3(...v))
  ]);
  const pos=[],uv=[],faces=[],n=88;
  const profile=[[-50,-118],[-50,-33],[-42,-13],[-31,-4],[-24,-3],
    [-20,0],[-10,3],[0,5],[21,3],[52,-9],[75,-29],[98,-78]];
  const geo=new T.BufferGeometry();
  const points=path.getSpacedPoints(n);
  const right=points.map((p,i)=>path.getTangentAt(i/n).cross(new T.Vector3(0,1,0)).normalize().negate());
  for(const [row,[offset,y]] of profile.entries()){
    for(let i=0;i<=n;i++){
      const p=points[i].clone().addScaledVector(right[i],offset);
      pos.push(p.x,p.y+y,p.z);
      uv.push(i/n,row/11);
      const a=pos.length/3-1;
      if(i&&row)faces.push(a-n-2,a-n-1,a,a-n-2,a,a-1);
    }
    if(row)geo.addGroup((row-1)*n*6,n*6,row<4?0:row<6?1:2);
  }
  geo.setIndex(faces);
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  part(root,geo,[carbon,rubber,paint]);
}

// Rounded fairing below the post. The crown curves in both directions
// so the sky highlight sweeps across it as the car changes heading.
function brow(root,paint,carbon){
  const rows=[
    [-1190,49,745],[-1104,96,816],[-1030,128,854],[-957,155,874],
    [-925,172,874],[-909,176,865],[-890,178,838]
  ];
  const geo=new T.PlaneGeometry(1,1,40,rows.length-1);
  const {position}=geo.attributes;
  for(const [i,[z,w,y]] of rows.entries()){
    for(let j=0;j<=40;j++){
      const x=j/20-1;
      position.setXYZ(i*41+j,x*w,y-18*x*x-68*x**6,z+67*x*x);
    }
  }
  geo.computeVertexNormals();
  part(root,geo,paint);
  const mount=part(root,new T.CylinderGeometry(22,30,13,32),carbon,0,888,-854);
  mount.scale.z=1.62;
}

// Cockpit-only tubing keeps the driver's line of sight under the halo.
// The original exterior mesh remains visible in the other camera views.
function halo(root,carbon,alloy){
  const height=1316;
  const path=new T.CatmullRomCurve3([
    [-448,934,52],[-449,height-101,-305],[-372,height-37,-565],
    [-204,height-16,-698],[0,height-21,-735],[204,height-16,-698],
    [372,height-37,-565],[449,height-101,-305],[448,934,52]
  ].map(p=>new T.Vector3(...p)));
  const satin=carbon.clone();
  satin.color.multiplyScalar(.58);
  satin.normalScale.setScalar(.18);
  satin.roughness=.62;
  const bar=part(root,new T.TubeGeometry(path,112,36,24),satin);
  bar.name='Cockpit halo';
  const rows=[[885,14,31],[891,12,30],[908,8,29],
    [1112,8,25],[height-128,10,25],[height-92,14,27],[height-74,27,32],
    [height-60,44,34],[height-49,79,35],[height-38,144,37],[height-18,169,27]];
  const pos=[],uv=[],indices=[];
  for(const [i,[y,width,depth]] of rows.entries()){
    const z=-845+110*(y-850)/(height-850);
    for(let j=0;j<=32;j++){
      const a=j/32*Math.PI*2;
      pos.push(Math.sin(a)*width,y,z+depth*Math.cos(a));
      uv.push(j/32,(y-679)/340);
      const k=i*33+j;
      if(j&&i)indices.push(k-34,k-33,k,k-34,k,k-1);
    }
  }
  const stem=new T.BufferGeometry();
  stem.setIndex(indices);
  stem.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  stem.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  stem.computeVertexNormals();
  part(root,stem,satin);
  for(const side of [-1,1])part(root,new T.CylinderGeometry(5,5,6,6),alloy,side*15,893,-833);
}

export function mclarenTrim(car,root,gloves){
  const color=0xe16509;
  const nap=suede(),weave=carbonWeave();
  const carbon=textured(0x41444a,.41,.26,weave,24,3,.41);
  const trim=textured(0x323133,.89,.01,nap,2,1,.41);
  const cloth=textured(0x28292c,.79,0,nap,3,2,.53);
  const paint=new T.MeshPhysicalMaterial({color,metalness:.18,roughness:.26,
    clearcoat:1,clearcoatRoughness:.089,envMapIntensity:.93});
  halo(root,carbon,surface(0x858380,.28,.76));
  coaming(root,paint,carbon,trim);
  brow(root,paint,carbon);
  const glass=mirrors(car,root,carbon);
  const back=surface(0xffffff,.75,0,gloves);
  back.normalMap=nap.normalMap.clone();
  back.normalMap.repeat.set(3,2);
  back.normalScale.setScalar(.43);
  back.color.multiplyScalar(1.54);
  function hands(wheel,side){
    const rig=glove(wheel,side,{trim,cloth},back,textured(0x49464a,.73,0,nap,2,1,.53));
    const {grip,sleeve}=rig;
    grip.position.x=151*side;
    grip.scale.set(1,.85,.96);
    const uv=rig.skin.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,.5+2.58*(uv.getX(i)-.5),1.41*uv.getY(i)-.087);
    }
    root.add(sleeve);
    return rig;
  }
  // Use the same live light probe as the body, at a sharper mip for
  // the cockpit rim. Keep the glass reflective with the rear HUD off.
  function reflections(lighting){
    paint.onBeforeCompile=shader=>{
      reflectCoat(shader,lighting,'.36');
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float fresnel=pow(1.-clamp(dot(geometryViewDir,geometryClearcoatNormal),0.,1.),3.);
        outgoingLight+=min(radianceCar,vec3(3.))*vec3(1.,.93,.85)*(.028+.22*fresnel);
        #include <opaque_fragment>`);
    };
    glass.onBeforeCompile=shader=>{
      shader.uniforms.surroundings=lighting.trackEnv;
      shader.fragmentShader='uniform samplerCube surroundings;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',`
          vec3 ray=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
          vec3 reflected=textureLod(surroundings,ray,1.2).rgb;
          outgoingLight=outgoingLight*.32+reflected*vec3(.56,.45,.36);
          #include <opaque_fragment>`);
    };
    paint.needsUpdate=glass.needsUpdate=true;
  }
  return {hands,paint,trim,weave,reflections};
}

// Each mirror samples its own edge of the live rear camera. With the
// mirror off, the glass still reflects the local sky and track lights.
function mirrors(car,root,carbon){
  const glass=new T.MeshStandardMaterial({color:0x483a34,metalness:.44,roughness:.27,envMapIntensity:.43});
  const screen=new T.MeshBasicMaterial({color:0x9a8679});
  const panels=[];
  for(const side of [-1,1]){
    const housing=new T.Group();
    housing.position.set(side*588,821,-806);
    housing.rotation.set(.07,-side*.24,side*.054);
    root.add(housing);
    tube(root,[[284,848,-628],[383,782,-723],[487,757,-827],[534,798,-843]]
      .map(([x,y,z])=>[side*x,y,z]),12,carbon);
    const outline=new T.Shape();
    outline.moveTo(-92,-29);
    outline.lineTo(92,-29);outline.quadraticCurveTo(108,-29,106,0);
    outline.quadraticCurveTo(104,31,87,31);
    outline.lineTo(-87,31);outline.quadraticCurveTo(-104,31,-106,0);
    outline.quadraticCurveTo(-108,-29,-92,-29);
    const shell=new T.ExtrudeGeometry(outline,{bevelSegments:5,bevelSize:6,bevelThickness:7,depth:39});
    part(housing,shell,carbon,0,0,-44);
    const lens=new T.ShapeGeometry(outline);
    const uv=lens.attributes.uv;
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,.5-side*.314-uv.getX(i)*.00114,.5+uv.getY(i)*.0077);
    }
    panels.push(part(housing,lens,glass,0,0,3));
  }
  car.sideMirrors=texture=>{
    if(texture===screen.map)return;
    screen.map=texture;
    for(const panel of panels)panel.material=texture?screen:glass;
  };
  return glass;
}

// The yellow sidewall ink follows the fitted front wheel under steering,
// camber and spin. Only the cockpit uses this close-up detail.
export function sidewallBands(car){
  const material=surface(0xcd9f31,.76,.015);
  const bands=[];
  for(const wheel of car.spinners.filter(w=>w.userData.front)){
    const side=Math.sign(wheel.parent.position.x);
    const blade=wheel.parent.children.find(c=>c.getObjectByName('front_wheel_windlet'));
    if(blade)car.driverParts.push(blade);
    const profile=[[.329,.1435],[.321,.1468],[.313,.1495]];
    const ring=new T.LatheGeometry(profile.map(([r,x])=>new T.Vector2(r,x)),128);
    ring.rotateZ(side*Math.PI/2);
    const band=part(wheel,ring,material);
    band.name='Cockpit sidewall stripe';
    band.visible=false;
    bands.push(band);
  }
  return bands;
}
