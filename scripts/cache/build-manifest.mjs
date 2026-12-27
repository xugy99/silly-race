import {createHash} from 'node:crypto';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,relative,join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const versioned=(path,hash)=>'./'+path.split('/').map(encodeURIComponent).join('/')+'?__octane_hash='+hash;
async function paths(root,dir=root){
 const all=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,entry.name);
  if(entry.isDirectory())all.push(...await paths(root,path));
  else if(entry.isFile())all.push(relative(root,path).split(sep).join('/'));
 }
 return all.sort();
}
export async function buildManifest(root){
 root=resolve(root);
 const index=await readFile(join(root,'index.html'),'utf8');
 const files={};
 for(const path of await paths(root)){
  if(path==='index.html'||path==='version.json'||path.startsWith('.'))continue;
  const bytes=await readFile(join(root,path));
  files[path]={hash:digest(bytes),size:bytes.length};
 }
 // The release includes HTML structure, worker, styles, modules and all distributed assets.
 const release=digest(JSON.stringify({index:digest(index),files})).slice(0,24);
 const manifest={schema:1,release,files};
 const imports={three:versioned('three.module.js',files['three.module.js'].hash)};
 for(const [path,info] of Object.entries(files))if(/\.(m?js)$/.test(path))imports['./'+path]=versioned(path,info.hash);
 const html=index
  .replace('</head>',`<meta name="octane-release" content="${release}">\n<script type="application/json" id="octane-build-manifest">${JSON.stringify(manifest).replace(/</g,"\\u003c")}</script>\n<style>html,body{margin:0;background:#10151c;color:#eee}#loading{padding:1rem}#loadStep{font:16px system-ui}</style>\n</head>`)
  .replace(/<link rel="stylesheet" href="\.\/([^"]+)">/g,(_,path)=>{
   if(!files[path])throw Error('Missing stylesheet '+path);
   return `<link rel="stylesheet" data-octane-style="${versioned(path,files[path].hash)}">`;
  })
  .replace(/<script type="importmap">[\s\S]*?<\/script>/,`<script type="importmap">\n${JSON.stringify({imports})}\n</script>`)
  .replace('<script type="module" src="./game.js"></script>',`<script type="module" src="${versioned('octane-cache-boot.mjs',files['octane-cache-boot.mjs'].hash)}"></script>`);
 if(html===index||!html.includes('octane-cache-boot.mjs')||!index.includes('<script type="module" src="./game.js"></script>'))throw Error('Unexpected game entry HTML');
 await writeFile(join(root,'version.json'),JSON.stringify(manifest));
 await writeFile(join(root,'index.html'),html);
 return manifest;
}
if(import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const manifest=await buildManifest(process.argv[2]);console.log('Octane release',manifest.release,Object.keys(manifest.files).length,'files');}
