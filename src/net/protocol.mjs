export function encodePose(seq,p){
 const b=new ArrayBuffer(29),v=new DataView(b);v.setUint8(0,1);v.setUint32(1,seq,true);
 for(const [i,k] of ['x','y','z','yaw','speed','steer'].entries())v.setFloat32(5+i*4,p[k]??0,true);
 return b;
}
export function decodeSnapshot(b){
 const v=new DataView(b);if(v.byteLength<6||v.getUint8(0)!==2)return null;
 const count=v.getUint8(5);if(count>8||v.byteLength!==6+count*36)return null;
 const racers=[];
 for(let i=0;i<count;i++){
  const o=6+i*36,p={id:v.getUint8(o),flags:v.getUint8(o+1),lap:v.getUint8(o+2)};
  for(const [j,k] of ['x','y','z','yaw','speed','steer','s','lat'].entries())p[k]=v.getFloat32(o+4+j*4,true);
  if(Object.values(p).every(Number.isFinite))racers.push(p);
 }
 return {tick:v.getUint32(1,true),racers};
}
export function interpolatePose(a,b,t){
 if(!a)return b;const lerp=k=>a[k]+(b[k]-a[k])*t;
 return {...b,x:lerp('x'),y:lerp('y'),z:lerp('z'),yaw:a.yaw+Math.atan2(Math.sin(b.yaw-a.yaw),Math.cos(b.yaw-a.yaw))*t,speed:lerp('speed'),steer:lerp('steer')};
}
