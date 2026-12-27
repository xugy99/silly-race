// Read-only UI statistics derived with the exact UE one-metre station frame.
// This reproduces export_route.mjs, Circuit.__init__ geometry and Menus.cpp FactsOf;
// it does not touch the browser simulation or its existing race sampling.
const cache=new WeakMap();
const wrap=(i,n)=>(i%n+n)%n;
const six=v=>Number(v.toFixed(6));
const remainder=v=>Math.atan2(Math.sin(v),Math.cos(v));
export function nativeCircuitFacts(track){
 if(cache.has(track))return cache.get(track);
 const src=track.pos.map((p,i)=>[-p.z,p.x,p.y,track.cum[i]].map(six)),n=src.length;
 const first=src[0],last=src[n-1];
 const length=last[3]+Math.hypot(first[0]-last[0],first[1]-last[1],first[2]-last[2]);
 const count=Math.round(length),step=length/count,points=[];
 let i=0;
 for(let k=0;k<count;k++){
   const s=k*step;while(i+1<n&&src[i+1][3]<=s)i++;
   const t=(s-src[i][3])/((i+1<n?src[i+1][3]:length)-src[i][3]);
   const a=src[wrap(i-1,n)],b=src[i],c=src[wrap(i+1,n)],d=src[wrap(i+2,n)];
   points.push([0,1,2].map(j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)));
 }
 const heading=points.map((_,i)=>{const a=points[wrap(i-1,count)],b=points[wrap(i+1,count)];return Math.atan2(b[1]-a[1],b[0]-a[0]);});
 const turns=heading.map((_,i)=>remainder(heading[wrap(i+4,count)]-heading[wrap(i-4,count)])/(8*step));
 const curvature=turns.map((_,i)=>Math.fround(Array.from({length:13},(_,j)=>turns[wrap(i+j-6,count)]).reduce((a,b)=>a+b,0)/13));
 let clear=0,inside=false,corners=0,run=0,straight=0,climb=0,minZ=Infinity,maxZ=-Infinity;
 const stations=points.map(p=>p.map(Math.fround));
 for(let i=0;i<2*count;i++){
   const j=i%count,bend=Math.abs(curvature[j])>.006;
   if(i<count){
     const z=stations[j][2];minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);climb+=Math.max(0,stations[(j+1)%count][2]-z);
     if(bend){if(!inside&&clear>12)corners++;inside=true;clear=0;}else{inside=false;clear++;}
   }
   run=bend?0:run+step;straight=Math.max(straight,run);
 }
 const stride=Math.max(6,Math.floor(count/360));
 const map=stations.filter((_,i)=>i%stride===0).map(p=>[p[1],-p[0]]);
 const elevation=Array.from({length:201},(_,i)=>stations[Math.floor(i*(count-1)/200)][2]);
 const start=stations[15%count];
 const facts={length,corners,straight,climb,minZ,maxZ,map,elevation,start:[start[1],-start[0]]};
 cache.set(track,facts);return facts;
}
