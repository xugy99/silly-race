// Read the one local export page in the temporary browser, never a user's tabs.
const ws=new WebSocket(process.argv[2]);
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
function invoke(method,params={}){return new Promise(resolve=>{const n=++id;pending.set(n,resolve);ws.send(JSON.stringify({id:n,method,params}));});}
try{
  for(let i=0;i<100;i++){
    const result=await invoke('Runtime.evaluate',{expression:'document.getElementById("output")?.textContent',returnByValue:true});
    const value=result.result?.result?.value;
    if(value&&value!=='WAITING'){process.stdout.write(value);break;}
    if(i===99)process.stdout.write('ERROR exporter did not finish');
    await new Promise(resolve=>setTimeout(resolve,500));
  }
}finally{ws.close();}
