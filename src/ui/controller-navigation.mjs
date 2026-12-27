// Navigate actual visible DOM controls without synthetic keyboard defaults.
export function focusable(root) {
  return [...root.querySelectorAll('button,select,input:not([type=hidden]):not([type=color]),summary')]
    .filter(el=>!el.disabled&&!el.closest('[inert],[hidden],.hidden')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
}
export function navigateControls(root,code) {
  const controls=focusable(root);
  if(!controls.length)return false;
  let index=controls.indexOf(document.activeElement);
  if(code==='ArrowUp'||code==='ArrowDown'){
    const d=code==='ArrowUp'?-1:1;
    controls[index<0?0:(index+d+controls.length)%controls.length].focus();
    return true;
  }
  if(index<0){index=0;controls[index].focus();}
  const el=controls[index];
  if(code==='Enter'){
    if(el.matches('button,summary,input[type=checkbox],input[type=radio]'))el.click();
    else if(el.matches('select'))return navigateControls(root,'ArrowRight');
    return true;
  }
  if(code!=='ArrowLeft'&&code!=='ArrowRight')return false;
  const d=code==='ArrowLeft'?-1:1;
  if(el.matches('select')){
    const options=[...el.options].map((o,i)=>({o,i})).filter(({o})=>!o.disabled);
    const at=options.findIndex(({i})=>i===el.selectedIndex);
    el.selectedIndex=options[(at+d+options.length)%options.length].i;
    el.dispatchEvent(new Event('change',{bubbles:true}));
  }else if(el.matches('input[type=range]')){
    d>0?el.stepUp():el.stepDown();
    el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
  }else if(el.matches('input[type=checkbox],input[type=radio]'))el.click();
  else controls[(index+d+controls.length)%controls.length].focus();
  return true;
}
