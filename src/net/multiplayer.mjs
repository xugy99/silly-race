import {encodePose,decodeSnapshot,interpolatePose} from './protocol.mjs';
// Only same-device development can use cleartext. A HTTP test page must
// never send a room password or reconnect token to a remote ws:// endpoint.
const isLoopback = host => ['localhost','127.0.0.1','[::1]'].includes(host);
export function validateServerEndpoint(url,page){
 const u=new URL(url);
 if(!['ws:','wss:'].includes(u.protocol))throw Error('Use a wss:// server URL');
 if(u.username||u.password||u.hash)throw Error('Server URL must not contain credentials or a fragment');
 if(u.protocol==='ws:'&&(page.protocol!=='http:'||!isLoopback(page.hostname)||!isLoopback(u.hostname)))
  throw Error('Online races require encrypted WSS; ws:// is for local development only');
 return u.href;
}
export function createMultiplayer(onEvent){
 let socket,endpoint,member,room,seq=0,retry,lastSend=0,clockOffset=0,pingAt=0,prev,latest,received=0,closing=false,disconnectedAt=0;
 const send=q=>{if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify(q));};
 const ping=()=>{pingAt=Date.now();send({type:'ping'});};
 function connect(url,action){
  if(socket&&socket.readyState<2)throw Error('Already connected');
  endpoint=validateServerEndpoint(url,location);closing=false;socket=new WebSocket(endpoint);socket.binaryType='arraybuffer';
  socket.onopen=()=>{socket.onopen=null;send(action);action=null;ping();};
  socket.onmessage=e=>{
   if(typeof e.data!=='string'){const next=decodeSnapshot(e.data);if(next){prev=latest;latest=next;received=performance.now();}return;}
   const data=JSON.parse(e.data);
   if(data.type==='joined'){member=data;disconnectedAt=0;sessionStorage.setItem('octane.online',JSON.stringify({url:endpoint,room:data.room,token:data.token}));}
   if(data.type==='room')room=data;
   if(data.type==='pong'){clockOffset=data.time-(pingAt+Date.now())/2;}
   onEvent(data);
  };
  socket.onerror=()=>onEvent({type:'status',message:'Connection error'});
  socket.onclose=()=>{
   onEvent({type:'status',message:'Disconnected'});
   if(!closing&&member&&room?.phase!=='results'){
    disconnectedAt ||= Date.now();if(Date.now()-disconnectedAt<60000)retry=setTimeout(()=>connect(endpoint,{type:'resume',room:member.room,token:member.token}),1500);
   }
  };
 }
 function leave(){closing=true;clearTimeout(retry);send({type:'leave'});socket?.close();member=room=prev=latest=null;sessionStorage.removeItem('octane.online');}
 function poses(now=performance.now()){
  if(!latest)return [];
  const t=Math.max(0,Math.min(1,(now-received)/50));
  return latest.racers.map(p=>interpolatePose(prev?.racers.find(a=>a.id===p.id),p,t));
 }
 function publish(p,now=performance.now()){
  if(socket?.readyState!==WebSocket.OPEN||socket.bufferedAmount>65536||now-lastSend<50)return;
  lastSend=now;socket.send(encodePose(++seq,p));
 }
 return {connect,send,leave,publish,poses,ping,get endpoint(){return endpoint;},get room(){return room;},get id(){return member?.id;},get serverNow(){return Date.now()+clockOffset;},get connected(){return socket?.readyState===WebSocket.OPEN;}};
}
