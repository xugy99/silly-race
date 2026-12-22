import * as T from 'three';
import {NAV_WIDTH,NAV_HEIGHT} from './navigation-route.mjs';

const colors={
  alpine:[0x536a79,0x172f3c],lake:[0x48634d,0x203b37],forest:[0x354b40,0x203b30],
  blossom:[0x4c5342,0x373b33],mesa:[0x684b43,0x54382e],cape:[0x455e4c,0x2c473d],
  city:[0x38424f,0x536878],neon:[0x303849,0x62556c],orbit:[0x303a51,0x526580]
};
function terrainGeometry(grid,base) {
  const p=[],col=[],idx=[];
  const stride=Math.max(1,Math.ceil(17/grid.spacing)),x=[],z=[];
  for(let i=0;i<grid.columns-1;i+=stride)x.push(i);
  x.push(grid.columns-1);
  for(let i=0;i<grid.rows-1;i+=stride)z.push(i);
  z.push(grid.rows-1);
  const c=new T.Color(base);
  for(let j=0;j<z.length;j++)for(let i=0;i<x.length;i++){
    const k=(z[j]*grid.columns+x[i])*3;
    const y=grid.positions[k+1];
    p.push(grid.positions[k],y,grid.positions[k+2]);
    const shade=.85+.15*Math.sin(x[i]*.67+z[j]*.41)*Math.cos(z[j]*.53);
    col.push(c.r*shade,c.g*shade,c.b*shade);
    if(i&&j){
      const k=j*x.length+i;
      idx.push(k-x.length-1,k-1,k-x.length,k-1,k,k-x.length);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  g.setIndex(idx);g.computeVertexNormals();
  return g;
}
function sceneryProxies(world,course) {
  const trees=new Map(),buildings=new Map(),cliffs=[],crowns=new Map(),pads=[];
  const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();
  world.traverse(o=>{
    if(!o.isMesh || Array.isArray(o.material))return;
    const kind=o.geometry.type;
    if(!o.isInstancedMesh){
      if(course==='orbit'&&kind==='CylinderGeometry'){
        o.matrixWorld.decompose(p,q,s);
        // Fixed launch-pad platforms, not the animated rockets or saucers.
        if(s.x>=14&&s.x<=25&&s.z>=14&&s.y<=3&&p.y<3)pads.push([p.clone(),q.clone(),s.clone()]);
      }
      return;
    }
    const tree=kind==='PlaneGeometry'&&o.material.alphaTest>.2;
    const building=kind==='BoxGeometry'&&['city','neon','orbit'].includes(course);
    const cliff=course==='mesa'&&kind==='CylinderGeometry';
    const palm=course==='cape'&&kind==='CylinderGeometry';
    const blossom=course==='blossom'&&kind==='DodecahedronGeometry';
    const bush=course==='cape'&&kind==='IcosahedronGeometry';
    if(!tree&&!building&&!cliff&&!palm&&!blossom&&!bush)return;
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,m);m.premultiply(o.matrixWorld).decompose(p,q,s);
      if(tree&&s.y>=5&&s.x>=1.5&&s.x<s.y*1.5){
        const key=Math.floor(p.x/8)+':'+Math.floor(p.z/8);
        if(!trees.has(key))trees.set(key,[p.x,p.y,p.z,s.x,s.y]);
      }else if(building&&s.y>=9&&s.x>=5&&s.z>=5){
        const key=Math.round(p.x/3)+':'+Math.round(p.z/3);
        if(!buildings.has(key))buildings.set(key,[p.clone(),q.clone(),s.clone()]);
      }else if(cliff&&s.x>=8&&s.y>=10&&s.z>=7){
        cliffs.push([p.clone(),q.clone(),s.clone()]);
      }else if(palm&&s.x<.7&&s.z<.7&&s.y>=6&&s.y<=20){
        const position=p.clone();position.y+=s.y*.48;
        crowns.set(Math.round(p.x/5)+':'+Math.round(p.z/5),[position,new T.Quaternion(),new T.Vector3(4,1.7,4)]);
      }else if(blossom&&s.x>=1.8&&s.z>=1.8&&p.y>=5 || bush&&s.x>=1.4){
        const key=Math.round(p.x/4)+':'+Math.round(p.z/4);
        if(!crowns.has(key))crowns.set(key,[p.clone(),q.clone(),s.clone()]);
      }
    }
  });
  return {trees:[...trees.values()],buildings:[...buildings.values()],cliffs,crowns:[...crowns.values()],pads};
}
function addProxies(scene,source,course,color) {
  const {trees,buildings,cliffs,crowns,pads}=sceneryProxies(source,course);
  const obj=new T.Object3D();
  if(trees.length){
    const skip=Math.max(1,Math.ceil(trees.length/6000));
    const mesh=new T.InstancedMesh(new T.ConeGeometry(1,1,5),new T.MeshLambertMaterial({color}),Math.ceil(trees.length/skip));
    const tint=new T.Color();
    for(let i=0,j=0;i<trees.length;i+=skip,j++){
      const [x,y,z,w,h]=trees[i];
      obj.position.set(x,y,z);obj.scale.set(w*.56,h,w*.56);obj.rotation.set(0,i*.77,0);obj.updateMatrix();
      mesh.setMatrixAt(j,obj.matrix);mesh.setColorAt(j,tint.setScalar(.78+.22*Math.sin(i*4.1)**2));
    }
    scene.add(mesh);
  }
  function batch(items,geometry,tint){
    if(!items.length){geometry.dispose();return;}
    const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial({color:tint}),items.length);
    items.forEach(([p,q,s],i)=>{obj.position.copy(p);obj.quaternion.copy(q);obj.scale.copy(s);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);});
    scene.add(mesh);
  }
  batch(buildings,new T.BoxGeometry(),color);
  batch(cliffs,new T.CylinderGeometry(.72,1,1,8),0x805a49);
  batch(crowns,new T.IcosahedronGeometry(1,0),course==='blossom'?0x906a82:0x354e43);
  batch(pads,new T.CylinderGeometry(1,1,1,12),0x47647e);
}
export function createNavigationTerrain(course,grid,source) {
  let renderer;
  try {renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});}
  catch{return null;}
  renderer.setSize(NAV_WIDTH,NAV_HEIGHT,false);
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x16232e);
  renderer.domElement.id='navigationTerrain';
  renderer.domElement.setAttribute('aria-hidden','true');
  const scene=new T.Scene(),[ground,details]=colors[course]||colors.cape;
  scene.background=new T.Color(0x16232e);
  scene.fog=new T.FogExp2(0x16232e,.003);
  const geo=grid?terrainGeometry(grid,ground):new T.PlaneGeometry(9000,9000).rotateX(-Math.PI/2);
  const mat=new T.MeshLambertMaterial(grid?{vertexColors:true,color:0xffffff}:{color:ground});
  scene.add(new T.Mesh(geo,mat));
  if(course==='lake'||course==='alpine'){
    const water=new T.Mesh(new T.PlaneGeometry(3000,3000).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:course==='alpine'?0x344d60:0x203e58}));
    water.position.set(grid.minX+grid.spacing*(grid.columns-1)/2,0,grid.minZ+grid.spacing*(grid.rows-1)/2);scene.add(water);
  }
  source.updateMatrixWorld(true);
  if(course==='cape')source.traverse(o=>{
    if(o.isMesh&&!o.isInstancedMesh&&o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width===1300&&o.geometry.parameters.height===2000){
      const water=new T.Mesh(o.geometry.clone(),new T.MeshBasicMaterial({color:0x294b60}));
      water.matrixAutoUpdate=false;water.matrix.copy(o.matrixWorld);scene.add(water);
    }
  });
  addProxies(scene,source,course,details);
  scene.add(new T.HemisphereLight(0xd4e5ff,0x53616e,1.2));
  const light=new T.DirectionalLight(0xcde2f0,1.4);light.position.set(-300,500,-150);scene.add(light);
  let lost=false;
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;renderer.domElement.style.visibility='hidden';});
  renderer.domElement.addEventListener('webglcontextrestored',()=>{lost=false;renderer.domElement.style.visibility='';});
  return {
    canvas:renderer.domElement,
    draw(camera){if(!lost)renderer.render(scene,camera);},
    get lost(){return lost;},
    dispose(){scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});renderer.dispose();renderer.domElement.remove();}
  };
}
