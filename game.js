import {edition,editions,cartoon} from './src/edition.mjs';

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

function comingSoon(){
  const main=document.createElement('main');
  main.className='editionNotice';
  const heading=document.createElement('h1');
  heading.textContent='Modern is coming soon';
  main.append(heading);
  for(const id of ['cartoon','simulation']){
    const link=document.createElement('a');
    const url=new URL(location.href);
    url.searchParams.set('edition',id);
    link.href=url.href;
    link.textContent='Play '+editions[id].title;
    main.append(link);
  }
  document.body.replaceChildren(main);
}

const selected=editions[edition];
document.title=selected.title;
document.documentElement.dataset.edition=edition;
if(selected.comingSoon){
  comingSoon();
}else{
  await Promise.all([...selected.styles.map(loadStyle),cartoon?null:applySimulationUI()]);
  await import('./src/app.js');
}
