import * as T from 'three';
import {canvasTexture} from '../shared/textures.js';
import {POLO_PBR} from './polo2009-assets.js';

let grain,leatherMaps,carpetMaps,cabinSpecular,driverFabric;

export function cabinGrain(){return grain??=new T.TextureLoader().loadAsync('./assets/mazda/dash-grain.webp').then(t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t;});}

// Photographic CC0 0.3m Poly Haven leather scan, sourced on the separate
// cloud computer and materialized through Library. Private car only.
export async function loadPoloLeather(){
  return leatherMaps??=Promise.all(['diff','nor_gl','rough'].map(k=>new T.TextureLoader().loadAsync(`${POLO_PBR}/leather_white_${k}_1k.jpg`))).then(([diff,normal,rough])=>{
    for(const t of [diff,normal,rough]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;}diff.colorSpace=T.SRGBColorSpace;normal.colorSpace=rough.colorSpace=T.NoColorSpace;
    // The raw scanned white hide has a cool gray-green calibration patch.
    // Preserve its photographed microstructure while setting physical OEM
    // light ivory albedo (not shade/exposure correction of the screenshot).
    const albedo=canvasTexture(1024,1024,c=>{c.drawImage(diff.image,0,0,1024,1024);const im=c.getImageData(0,0,1024,1024);let mean=0;for(let k=0;k<im.data.length;k+=4)mean+=.2126*im.data[k]+.7152*im.data[k+1]+.0722*im.data[k+2];mean/=im.data.length/4;for(let k=0;k<im.data.length;k+=4){const v=(.2126*im.data[k]+.7152*im.data[k+1]+.0722*im.data[k+2]-mean)*1.12;im.data[k]=197+v;im.data[k+1]=185+v;im.data[k+2]=163+v;}c.putImageData(im,0,0);},1,1);
    const holes=canvasTexture(1024,1024,c=>{c.drawImage(albedo.image,0,0,1024,1024);for(let y=4,row=0;y<1024;y+=9,row++)for(let x=4+(row%2)*4.5;x<1024;x+=9){c.fillStyle='rgba(54,47,35,.50)';c.beginPath();c.arc(x,y,1.85,0,2*Math.PI);c.fill();}},1,1);
    // Add the authentic regularly spaced tiny leather perforations to the
    // photographic micro-normal (rather than using a checkerboard diffuse).
    const punched=canvasTexture(1024,1024,c=>{c.drawImage(normal.image,0,0,1024,1024);const im=c.getImageData(0,0,1024,1024);for(let row=0,y=4;y<1024;y+=9,row++)for(let x=4+(row%2)*4.5;x<1024;x+=9){for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const xx=Math.round(x+i),yy=y+j;if(xx<0||yy<0||xx>=1024||yy>=1024)continue;const r=Math.hypot(i,j);if(r<.3||r>2.75)continue;const k=(yy*1024+xx)*4,nx=im.data[k]/127.5-1,ny=im.data[k+1]/127.5-1,nz=im.data[k+2]/127.5-1,g=.53*Math.exp(-Math.pow((r-1.6)/.72,2));const v=new T.Vector3(nx-i/r*g,ny+j/r*g,nz).normalize();im.data[k]=Math.round((v.x+1)*127.5);im.data[k+1]=Math.round((v.y+1)*127.5);im.data[k+2]=Math.round((v.z+1)*127.5);}}c.putImageData(im,0,0);},1,1);punched.colorSpace=T.NoColorSpace;
    // Black automotive wheel leather uses the same real scanned grain, not
    // a flat black texture. Remove broad calibration patches and retain
    // actual short-frequency albedo variation at the photographed 0.3m tile.
    const black=canvasTexture(1024,1024,c=>{
      c.drawImage(diff.image,0,0,1024,1024);const im=c.getImageData(0,0,1024,1024),N=1024,stride=N+1,integral=new Float64Array(stride*stride);
      for(let y=0;y<N;y++){let row=0;for(let x=0;x<N;x++){const i=(y*N+x)*4;row+=.2126*im.data[i]+.7152*im.data[i+1]+.0722*im.data[i+2];integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+row;}}
      for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=(y*N+x)*4,x0=Math.max(0,x-9),x1=Math.min(N,x+10),y0=Math.max(0,y-9),y1=Math.min(N,y+10),mean=(integral[y1*stride+x1]-integral[y0*stride+x1]-integral[y1*stride+x0]+integral[y0*stride+x0])/((x1-x0)*(y1-y0)),l=.2126*im.data[i]+.7152*im.data[i+1]+.0722*im.data[i+2],v=Math.max(40,Math.min(85,61+(l-mean)*2.25));im.data[i]=v;im.data[i+1]=v+1;im.data[i+2]=v+1;}
      c.putImageData(im,0,0);
    },1,1);black.colorSpace=T.SRGBColorSpace;
    // The highline upper dash/door are dark fine-grained vinyl rather
    // than leather: reuse only the scan's microstructure at attenuated
    // contrast, preserving a separate warm-neutral graphite calibration.
    const softTrim=canvasTexture(1024,1024,c=>{c.drawImage(black.image,0,0,1024,1024);const im=c.getImageData(0,0,1024,1024);
      for(let i=0;i<im.data.length;i+=4){const grain=(im.data[i]-61)*.82;im.data[i]=67+grain;im.data[i+1]=69+grain;im.data[i+2]=70+grain;}
      c.putImageData(im,0,0);
    },1,1);softTrim.colorSpace=T.SRGBColorSpace;
    return {diff:albedo,normal,rough,holes,punched,black,softTrim};
  }).catch(()=>null);
}

// Real CC0 Poly Haven flattened short-pile carpet scan (0.6m tile). Remove
// broad stains/striping from the diffuse while retaining measured fiber texture.
export async function loadPoloCarpet(){
  return carpetMaps??=Promise.all(['diff','nor_gl','rough'].map(k=>new T.TextureLoader().loadAsync(`${POLO_PBR}/dirty_carpet_${k}_1k.jpg`))).then(([diff,normal,rough])=>{
    for(const t of [diff,normal,rough]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;}normal.colorSpace=rough.colorSpace=T.NoColorSpace;
    const albedo=canvasTexture(1024,1024,c=>{c.drawImage(diff.image,0,0,1024,1024);const im=c.getImageData(0,0,1024,1024),N=1024,stride=N+1,integral=new Float64Array(stride*stride);for(let y=0;y<N;y++){let row=0;for(let x=0;x<N;x++){const i=(y*N+x)*4;row+=.2126*im.data[i]+.7152*im.data[i+1]+.0722*im.data[i+2];integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+row;}}
      for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=(y*N+x)*4,loX=Math.max(0,x-28),hiX=Math.min(N,x+29),loY=Math.max(0,y-28),hiY=Math.min(N,y+29);const avg=(integral[hiY*stride+hiX]-integral[loY*stride+hiX]-integral[hiY*stride+loX]+integral[loY*stride+loX])/((hiX-loX)*(hiY-loY));const contrast=(.2126*im.data[i]+.7152*im.data[i+1]+.0722*im.data[i+2]-avg)*.70;im.data[i]=101+contrast;im.data[i+1]=96+contrast;im.data[i+2]=87+contrast;}c.putImageData(im,0,0);},1,1);return {diff:albedo,normal,rough};
  }).catch(()=>null);
}

// A compact interior reflection environment for polished cabin hardware.
// Unlike the external track sky, the real indoor surroundings are charcoal
// dash and warm ivory doors/headliner. No user photographs are used as maps.
export function cabinSpecularEnvironment(){
  if(cabinSpecular)return cabinSpecular;
  const palettes=[['#25272a','#928578'],['#28292b','#9c907e'],['#9c9588','#5f5c56'],['#38352e','#6d6557'],['#35383b','#292a29'],['#7d7464','#4f4d47']];
  const faces=palettes.map(([top,bottom],i)=>{const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,0,64);g.addColorStop(0,top);g.addColorStop(1,bottom);ctx.fillStyle=g;ctx.fillRect(0,0,64,64);if(i===0||i===1||i===2){const h=ctx.createRadialGradient(40,15,2,40,15,26);h.addColorStop(0,'rgba(230,226,216,.50)');h.addColorStop(1,'rgba(230,226,216,0)');ctx.fillStyle=h;ctx.fillRect(0,0,64,64);}return c;});
  cabinSpecular=new T.CubeTexture(faces);cabinSpecular.colorSpace=T.SRGBColorSpace;cabinSpecular.needsUpdate=true;return cabinSpecular;
}

export function poloDriverFabric(){return driverFabric??=new T.TextureLoader().loadAsync('./assets/mazda/driver-fabric.webp').then(t=>{t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t;});}
