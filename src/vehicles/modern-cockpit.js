import * as T from 'three';

// The first pair have gloves on the yoke and sleeves in Export_Cockpit.
// The other four have both in Body. Move the original material groups as
// rigid parts around the tilted steering column, only in the driver's view.
export function bindModernGrip(car,parts,tilt,spin){
  const source=parts.Cockpit??parts.Body;
  const moving=[];
  source.updateMatrix();
  tilt.updateMatrix();
  const pivot=source.matrix.clone().invert().multiply(tilt.matrix);
  const inverse=pivot.clone().invert(),rotation=new T.Matrix4();
  source.traverse(m=>{
    if(!m.isMesh)return;
    if(/^(SuitMain|SuitSecond|GloveLeather|PilotBelt|SuitAccent|PilotBuckle)$/.test(m.material.name)){
      m.updateMatrix();
      moving.push({m,bind:m.matrix.clone()});
    }
  });
  // This export includes face details outside its cockpit hide list.
  if(car.kind==='abyss')parts.Body.traverse(m=>{
    if(m.isMesh&&/^(XiaoyuNose|XiaoyuMuzzle|V30XiaoyuEyeMask|V30XiaoyuRedChevron|HelmetVisor)$/.test(m.material.name)){
      car.driverParts.push(m);
    }
  });
  let inside=false,last=0;
  function follow(){
    const angle=inside?spin.rotation.z:0;
    if(angle===last)return;
    last=angle;
    rotation.makeRotationZ(angle).premultiply(pivot).multiply(inverse);
    for(const {m,bind} of moving){
      m.matrix.copy(bind);
      if(angle)m.matrix.premultiply(rotation);
      m.matrix.decompose(m.position,m.quaternion,m.scale);
    }
  }
  car.setDriverView=mode=>{inside=mode==='cockpit';follow();};
  car.turnWheel=angle=>{
    // A short-throw racing yoke keeps the rigid forearms below the eye.
    spin.rotation.z=T.MathUtils.clamp(angle,-.56,.56);
    follow();
  };
  car.resetHands=()=>car.turnWheel(0);
}
