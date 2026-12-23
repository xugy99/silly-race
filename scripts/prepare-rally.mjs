// Offline only. Run with the versions and source filenames in docs/vehicle-art.md.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {compactPrimitive,dedup,joinPrimitives,prune,simplifyPrimitive,transformPrimitive,unweldPrimitive,weld,weldPrimitive,textureCompress} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
import {Matrix4} from '../three.module.js';

await MeshoptSimplifier.ready;
// Preserve the paint's seams. Allow collapses across split normals on
// untextured tread, fasteners and grilles.
const hardware={simplify:(i,p,stride,count,error)=>MeshoptSimplifier.simplify(i,p,stride,count,error,['Permissive'])};
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const [kind,input,out='assets/vehicle-previews']=process.argv.slice(2);
if(!['polo','skoda'].includes(kind))throw Error('Expected polo or skoda and a source GLB');
const polo=kind==='polo',doc=await io.read(input),rt=doc.getRoot(),buf=rt.listBuffers()[0];
const paint=rt.listMaterials().find(m=>m.getName()===(polo?'Procedural_Car_Paint.001':'Car_body'));
const length=polo?3.976:3.994,height=polo?1.356:1.43;
const ink=polo?'#081939':'#10191f',base=polo?'#103879':'#32b542',accent=polo?'#00bcff':'#bafa24';
const white='#f9fafc',no=polo?'24':'17';
function label(x,y,size,value,fill=white){
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" font-family="Arial" font-style="italic" font-weight="900">${value}</text>`;
}
function path(d,color){return `<path d="${d}" fill="${color}"/>`;}
function flank(reverse){
  const x=u=>reverse?2048-u:u;
  const bands=polo?
    path('M0 0H1200L1790 415L2048 490V768H0Z',accent)+
    path('M0 0H854L1710 526L2048 565V768H0Z',base)+
    path('M0 0H560L1470 552L2048 592V768H0Z',ink)+
    path('M0 207L791 405L1540 617L800 459L0 292Z',base):
    path('M0 0H2048V768H0Z',base)+path('M0 190L1830 0L1380 448L0 545Z',white)+
    path('M0 550L1200 453L1720 245L1320 522L0 600Z',accent)+
    path('M0 620L1370 528L2048 50V768H0Z',ink)+path('M1610 466L2048 215V768H1990Z',base);
  return `<svg width="2048" height="768"><rect width="2048" height="768" fill="${white}"/>
    <g transform="${reverse?'translate(2048 0) scale(-1 1)':''}">${bands}</g>
    <g transform="translate(${x(720)},300)"><rect x="-80" y="-16" width="160" height="163" rx="7" fill="${ink}"/>
    <rect x="-74" y="17" width="148" height="124" fill="white"/>${label(0,9,23,'STAGE  /  GP',accent)}${label(-3,122,114,no,ink)}</g>
    ${label(x(1055),407,77,'OCTANE',polo?white:ink)}${label(x(1055),448,31,'R A L L Y   /   G P',polo?accent:ink)}
    ${label(x(985),593,29,'VECTOR     /     APEX     /     RUSH',white)}
    ${label(x(354),343,26,'NOVA',polo?white:ink)}
    ${label(x(1510),315,26,'VOLT',ink)}</svg>`;
}
// Hood reads from the front. Use the same direction on the roof.
const top=`<rect width="2048" height="768" fill="${polo?ink:white}"/>
  ${path('M0 0H2048V118L0 315Z M0 768H2048V650L0 453Z',base)}
  ${path('M0 310L2048 113V137L0 342Z M0 458L2048 655V631L0 426Z',accent)}
  <g transform="translate(320 384) rotate(90)">${label(0,18,78,'OCTANE GP',polo?white:ink)}${label(0,75,32,'M O T O R S P O R T',polo?accent:ink)}</g>
  <g transform="translate(1210 384) rotate(90)">${label(0,69,216,no,polo?white:ink)}</g>`;
// Continue the skirt stripes around the Fabia's nose. Equal colours
// either side of the UV seam keep long bumper triangles clean.
const nose=polo?`<rect width="1024" height="768" fill="${ink}"/>`:
  `<rect width="1024" height="768" fill="${white}"/><rect y="537" width="1024" height="67" fill="${accent}"/>`;
const ends=`${nose}<rect x="1024" width="1024" height="768" fill="${polo?white:base}"/>
  ${path('M0 604H1024V524H2048V768H0Z',ink)}${path('M1024 511H2048V525H1024Z',accent)}
  ${label(1536,polo?406:457,46,'OCTANE GP',ink)}`;
const atlas=`<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="1536">${flank(false)}<g transform="translate(2048 0)">${flank(true)}</g><g transform="translate(0 768)">${top}</g><g transform="translate(2048 768)">${ends}</g></svg>`;
const texture=doc.createTexture(kind+' paint').setMimeType('image/png').setImage(await sharp(Buffer.from(atlas)).png().toBuffer());
paint.setName('Livery').setBaseColorTexture(texture).setBaseColorFactor([1,1,1,1]).setMetallicFactor(.24).setRoughnessFactor(.32);
function project(p){
  unweldPrimitive(p);
  const a=p.getAttribute('POSITION'),uv=new Float32Array(a.getCount()*2);
  const clamp=v=>Math.max(.004,Math.min(.996,v));
  for(let i=0;i<a.getCount();i+=3){
    const face=[0,1,2].map(j=>a.getElement(i+j,[]));
    const [x,y,z]=face[0];
    const panel=Math.abs(x)>.685&&y<1.18&&Math.abs(z)<1.84?0:y>(z<0?.74:1.18)?1:2;
    for(const [j,[X,Y,Z]] of face.entries()){
      const long=clamp(.5+Z/length),lat=clamp(.5+X/1.82),vert=clamp(1-Y/height);
      let u=x<0?long:2-long,v=vert;
      if(panel===1){u=long;v=2-lat;}
      if(panel===2){u=z<0?1.5-lat/2:1.5+lat/2;v=1+vert;}
      // Project all low Fabia bumper facets from the same direction.
      if(!polo&&z<-1.52&&y<.74){u=1.5-lat/2;v=1+vert;}
      uv.set([u/2,v/2],(i+j)*2);
    }
  }
  p.setAttribute('TEXCOORD_0',doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf));
  weldPrimitive(p);
}

// Bake source transforms once. The Polo was posed diagonally with steering
// lock. Its rear axle and badge centres give a straight reference line.
const align=polo?new Matrix4().makeScale(-1.82/11.0515,height/8.373,-length/23.34)
  .multiply(new Matrix4().makeTranslation(205.876,171.5477,342.83))
  .multiply(new Matrix4().makeRotationY(-Math.atan2(.90,.43)-2.6*Math.PI/180)):
  new Matrix4().makeScale(-1,1,-length/3.9912).multiply(new Matrix4().makeTranslation(6.8644,-.0011,-.3965));
const scene=rt.listScenes()[0],parts=new Map();
function add(name,p){
  if(!parts.has(name))parts.set(name,[]);
  parts.get(name).push(p);
}
await doc.transform(weld());
const source=rt.listNodes().filter(n=>n.getMesh());
for(const n of source){
  const matrix=align.clone().multiply(new Matrix4().fromArray(n.getWorldMatrix()));
  for(const original of n.getMesh().listPrimitives()){
    const mat=original.getMaterial(),id=mat.getName();
    const wheel=polo?['Toyo','Material.010','Caliper','Bolt','Disc','Wheel_hub'].includes(id):['mat_14','mat_15','TIRES.001'].includes(id);
    if(!polo&&['mat_13','mat_176','mat_177'].includes(id))continue; // static controls and readouts
    const p=original.clone();
    for(const key of p.listSemantics()){
      if(key==='POSITION'||key==='NORMAL'||(key==='TEXCOORD_0'&&mat.getBaseColorTexture()))p.setAttribute(key,p.getAttribute(key).clone());
      else p.setAttribute(key,null);
    }
    p.setIndices(p.getIndices().clone());
    if(id==='Toyo'||id==='TIRES.001'||id==='Material.010'||id==='Bolt'||id==='Iron_brushed'||id==='Black_Metal_Paint'||id==='Black_Plastic'||id==='Material.058'){
      const ratio=id==='Toyo'?.055:id==='TIRES.001'?.21:.48;
      simplifyPrimitive(p,{simplifier:p.getMaterial().getBaseColorTexture()?MeshoptSimplifier:hardware,ratio,error:ratio<.1?.02:.009});
    }
    transformPrimitive(p,matrix.elements);
    if(id==='mat_19'){
      // Trim the protruding fixed steering boss back to the new column.
      const a=p.getAttribute('POSITION'),faces=p.getIndices().getArray(),kept=[];
      for(let i=0;i<faces.length;i+=3){
        const [x,y,z]=a.getElement(faces[i],[]);
        if(x>-.46&&x<-.17&&y>.61&&y<.91&&z>-.38&&z<.02)continue;
        // Two fixed lever handles share the centre tunnel mesh.
        if(Math.abs(x)<.145&&z>-.25&&z<-.04&&y>.47&&y<.89)continue;
        kept.push(faces[i],faces[i+1],faces[i+2]);
      }
      p.getIndices().setArray(new Uint32Array(kept));compactPrimitive(p);
    }
    if(mat===paint)project(p);
    if(!wheel){add(id,p);continue;}
    const pos=p.getAttribute('POSITION'),indices=p.getIndices().getArray(),groups={};
    for(let i=0;i<indices.length;i+=3){
      const [x,,z]=pos.getElement(indices[i],[]);
      const key=(z<0?'F':'R')+(x<0?'L':'R');
      (groups[key]??=[]).push(indices[i],indices[i+1],indices[i+2]);
    }
    for(const [key,faces] of Object.entries(groups)){
      // The posed front tires have different toe and camber. Instance the
      // matching straight rear assemblies on independent front pivots.
      if(polo&&key[0]==='F')continue;
      const split=p.clone().setIndices(p.getIndices().clone().setArray(new Uint32Array(faces)));
      compactPrimitive(split);
      add('wheel_'+key+'_'+id,split);
    }
  }
}
for(const n of scene.listChildren())scene.removeChild(n);
for(const [name,prims] of parts){
  const p=prims.length>1?joinPrimitives(prims):prims[0],mesh=doc.createMesh(name).addPrimitive(p);
  if(!name.startsWith('wheel_')){scene.addChild(doc.createNode(name).setMesh(mesh));continue;}
  const left=name[7]==='L',side=left?-1:1,front=name[6]==='F';
  const center=polo?[side*.732,.292,1.332]:[side*.787,.3215,front?-1.149:1.332];
  const scale=polo?new Matrix4().makeScale(.74,.303/.292,.303/.307):new Matrix4().makeScale(.93,1,1);
  transformPrimitive(p,scale.multiply(new Matrix4().makeTranslation(...center.map(v=>-v))).elements);
  function mount(label,z){scene.addChild(doc.createNode(label).setMesh(mesh).setTranslation([side*(polo?.805:.786),polo?.303:.322,z]));}
  if(polo)mount(name.replace('wheel_R','wheel_F'),-1.10);
  mount(name,polo?1.38:front?-1.143:1.327);
}
for(const m of rt.listMaterials()){
  const id=m.getName();
  m.setExtension('KHR_materials_transmission',null);
  if(['Toyo','TIRES.001','Rubber_Black'].includes(id))m.setBaseColorFactor([.022,.023,.026,1]).setMetallicFactor(0).setRoughnessFactor(.86);
  if(['Carbon_Fiber_Procedural','Black_Plastic','Black_Metal_Paint','mat_9'].includes(id))m.setBaseColorFactor([.018,.021,.025,1]).setMetallicFactor(.15).setRoughnessFactor(.54);
  if(['Material.058','material_1','mat_25','mat_10'].includes(id))m.setAlphaMode('BLEND').setBaseColorFactor([.13,.18,.22,.22]).setMetallicFactor(0).setRoughnessFactor(.15);
  if(id==='Material.010')m.setBaseColorFactor([.54,.59,.67,1]).setMetallicFactor(.64).setRoughnessFactor(.34);
  if(id==='material_0'||id==='Material')m.setBaseColorFactor([.8,.82,.85,1]).setMetallicFactor(.66);
}
await doc.transform(prune(),prune(),dedup(),textureCompress({encoder:sharp,targetFormat:'jpeg',quality:96,resize:[4096,4096]}));
for(const suffix of ['','-garage']){
  if(suffix){
    for(const mesh of rt.listMeshes())for(const p of mesh.listPrimitives()){
      if(p.getIndices().getCount()>900)simplifyPrimitive(p,{simplifier:p.getMaterial().getBaseColorTexture()?MeshoptSimplifier:hardware,ratio:p.getMaterial()===paint?.54:.24,error:.014});
    }
    await doc.transform(textureCompress({encoder:sharp,targetFormat:'jpeg',resize:[2048,1024],quality:92}),prune());
  }
  console.log(kind,suffix,rt.listMeshes().reduce((sum,m)=>sum+m.listPrimitives()[0].getIndices().getCount()/3,0));
  await io.write(out+'/'+kind+suffix+'.glb',doc);
}
