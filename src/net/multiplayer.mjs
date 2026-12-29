import {onlineKey,editions,edition} from '../edition.mjs';
import {createPeerMesh} from './peer-mesh.mjs';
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
export function createMultiplayer(onEvent,{p2p=true,rules=editions[edition].rules,acceptRoom=()=>true}={}){
 let socket,endpoint,member,room,seq=0,retry,lastSend=0,clockOffset=0,pingAt=0,prev,latest,received=0,closing=false,disconnectedAt=0,serverRTT=Infinity,lastPing=0,lastDirect=0;
 let networkMode=p2p?'auto':'wss';
 // Both manual and automatic resume use this same send path.
 function send(q){
  if(socket?.readyState!==WebSocket.OPEN)return;
  const handshake=['create','join','resume'].includes(q.type);
  if(handshake||q.type==='configure'){
   q={...q,config:{...q.config,edition:rules}};
   if(handshake)q.p2p=networkMode==='auto'&&typeof RTCPeerConnection==='function';
  }
  socket.send(JSON.stringify(q));
 }
 const ping=()=>{pingAt=Date.now();lastPing=pingAt;send({type:'ping'});};
 const mesh=createPeerMesh({send,enabled:p2p});
 function connect(url,action){
  if(socket&&socket.readyState<2)throw Error('Already connected');
  endpoint=validateServerEndpoint(url,location);closing=false;socket=new WebSocket(endpoint);socket.binaryType='arraybuffer';
  socket.onopen=()=>{socket.onopen=null;send({...action,p2p:networkMode==='auto'&&typeof RTCPeerConnection==='function'});action=null;ping();};
  socket.onmessage=e=>{
   if(closing || (e.target && e.target!==socket))return;
   if(typeof e.data!=='string'){const next=decodeSnapshot(e.data);if(next){prev=latest;latest=next;received=performance.now();}return;}
   const data=JSON.parse(e.data);
   if(data.type==='joined'){member=data;disconnectedAt=0;mesh.init(data.id,data.iceServers);sessionStorage.setItem(onlineKey,JSON.stringify({url:endpoint,room:data.room,token:data.token}));}
   if(data.type==='room'){
    // Validate each authoritative update before negotiating visual links.
    if(!acceptRoom(data)){
     leave();
     onEvent({type:'incompatible'});
     return;
    }
    room=data;mesh.reconcile(data);
   }
   if(data.type==='peer'){void mesh.receive(data);return;}
   if(data.type==='pong'){const rtt=Date.now()-pingAt;serverRTT=Number.isFinite(serverRTT)?serverRTT*.7+rtt*.3:rtt;clockOffset=data.time-(pingAt+Date.now())/2;}
   onEvent(data);
  };
  socket.onerror=()=>onEvent({type:'status',message:'Connection error'});
  socket.onclose=event=>{
   if(event?.target && event.target!==socket)return;
   mesh.clear();
   if(!closing)onEvent({type:'status',message:'Disconnected'});
   if(!closing&&member&&room?.phase!=='results'){
    disconnectedAt ||= Date.now();if(Date.now()-disconnectedAt<60000)retry=setTimeout(()=>connect(endpoint,{type:'resume',room:member.room,token:member.token}),1500);
   }
  };
 }
 function leave(){mesh.clear();closing=true;clearTimeout(retry);send({type:'leave'});socket?.close();member=room=prev=latest=null;sessionStorage.removeItem(onlineKey);}
 function poses(now=performance.now()){
  if(socket?.readyState===WebSocket.OPEN&&Date.now()-lastPing>4000)ping();
  mesh.pump(serverRTT,now);
  if(!latest)return [];
  const t=Math.max(0,Math.min(1,(now-received)/50));
  return latest.racers.map(p=>interpolatePose(prev?.racers.find(a=>a.id===p.id),p,t));
 }
 function publish(p,now=performance.now()){
  if(socket?.readyState!==WebSocket.OPEN)return;
  if(now-lastDirect>=50){lastDirect=now;mesh.publish(p);}
  if(socket.bufferedAmount>65536||now-lastSend<50)return;
  lastSend=now;socket.send(encodePose(++seq,p));
 }
 return {connect,send,leave,publish,poses,ping,visual:(p,t)=>mesh.visual(p,t),setNetworkMode(mode){if(socket&&socket.readyState<2&&member)return false;networkMode=mode==='wss'?'wss':'auto';mesh.setEnabled(networkMode==='auto');return true;},forceServerOnly(){networkMode='wss';mesh.setEnabled(false);},get networkStatus(){return {mode:networkMode,serverRTT:Number.isFinite(serverRTT)?Math.round(serverRTT):null,peers:mesh.status};},get endpoint(){return endpoint;},get room(){return room;},get id(){return member?.id;},get serverNow(){return Date.now()+clockOffset;},get connected(){return socket?.readyState===WebSocket.OPEN;}};
}
