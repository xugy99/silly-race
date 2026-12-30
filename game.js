import {edition,editions} from './src/edition.mjs';

// The Pages boot script pins the release before this module runs. Local
// development uses the same relative paths without a build manifest.
function resource(path){
  const url=new URL(path,document.baseURI);
  const manifest=document.getElementById('octane-build-manifest');
  if(manifest){
    const file=JSON.parse(manifest.textContent).files[path];
    url.searchParams.set('__octane_hash',file.hash);
  }
  return url;
}

async function applySimulationUI(){
  const response=await fetch(resource('src/ui/simulation.html'));
  if(!response.ok)throw Error('Could not load simulation controls');
  const fragments=new DOMParser().parseFromString(await response.text(),'text/html');
  const comments=document.createTreeWalker(document.body,NodeFilter.SHOW_COMMENT);
  const slots=new Map();
  while(comments.nextNode())slots.set(comments.currentNode.data,comments.currentNode);
  for(const template of fragments.querySelectorAll('template')){
    const range=new Range();
    range.setStartAfter(slots.get('simulation:'+template.id));
    range.setEndBefore(slots.get('end:'+template.id));
    range.deleteContents();
    range.insertNode(template.content);
  }
  document.getElementById('nativeMusic').closest('label').remove();
}

function loadStyle(path){
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href=resource(path);
  return new Promise((resolve,reject)=>{
    link.onload=resolve;
    link.onerror=()=>reject(Error('Cannot load '+path));
    document.head.append(link);
  });
}

const selected=editions[edition];
document.title=selected.title;
document.documentElement.dataset.edition=edition;
await Promise.all([...selected.styles.map(loadStyle),edition==='simulation'?applySimulationUI():null]);
await import('./src/app.js');
