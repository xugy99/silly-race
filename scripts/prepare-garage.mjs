// Offline tool only. See docs/game-guide.md for the optional dependencies.
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {simplifyPrimitive,prune,weld} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptSimplifier.ready;
const dir=process.argv[2]??'assets/vehicle-previews';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const cars=['ford-puma-rally1','mclaren-mcl39','mazda6'];
if(process.argv[3]&&!cars.includes(process.argv[3]))throw Error('Unknown vehicle');
for(const name of process.argv[3]?[process.argv[3]]:cars){
  const doc=await io.read(dir+'/'+name+'.glb');
  const root=doc.getRoot();
  for(const mesh of root.listMeshes())for(const prim of mesh.listPrimitives()){
    for(const attr of prim.listSemantics()){
      if(attr==='TEXCOORD_1' && prim.getMaterial()?.getName()==='suspensions')continue;
      if(/^TEXCOORD_[1-9]|^TANGENT/.test(attr))prim.setAttribute(attr,null);
    }
    const color=prim.getAttribute('COLOR_0');
    if(color && color.getArray() instanceof Float32Array){
      color.setArray(Uint8Array.from(color.getArray(),x=>Math.round(x*255))).setNormalized(true);
    }
  }
  const main=new Set(root.listMaterials().filter(m=>['dummy_material_2.001','main_body','rear_wing','front_wing'].includes(m.getName())).map(m=>m.getBaseColorTexture()));
  for(const mat of root.listMaterials()){
    mat.setNormalTexture(null).setOcclusionTexture(null);
  }
  await doc.transform(prune({keepLeaves:true}),weld());
  for(const mesh of root.listMeshes())for(const prim of mesh.listPrimitives()){
    const material=prim.getMaterial()?.getName();
    // Preserve the edges of the livery and the thin overlays on the doors.
    if(name==='mazda6'&&['Window','Lens','Tyre','Icons'].includes(material))continue;
    if(material==='dummy_material_2.001'||prim.getIndices().getCount()<3000)continue;
    const glass=['dummy_material_4.001','dummy_material_9.001','dummy_material_16'].includes(material);
    simplifyPrimitive(prim,{simplifier:MeshoptSimplifier,ratio:name==='mazda6'?.28:.12,error:material==='Paint'?.0008:glass?.0002:.004});
  }
  await doc.transform(prune({keepLeaves:true}));
  for(const tex of root.listTextures()){
    const limit=main.has(tex)?(name.startsWith('ford')?2048:1024):512;
    const im=sharp(tex.getImage()).resize(limit,limit,{fit:'inside',withoutEnlargement:true});
    const alpha=(await im.metadata()).hasAlpha;
    const img=await (alpha?im.png({palette:true,quality:95}):im.jpeg({quality:90,chromaSubsampling:'4:4:4'})).toBuffer();
    tex.setMimeType(alpha?'image/png':'image/jpeg').setImage(img);
  }
  console.log(name,root.listMeshes().flatMap(m=>m.listPrimitives()).reduce((s,p)=>s+p.getIndices().getCount()/3,0),root.listTextures().length);
  await io.write(dir+'/'+name+'-garage.glb',doc);
}
