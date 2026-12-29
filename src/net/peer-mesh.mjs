import {decodePeerPose,encodePose,interpolatePose} from './protocol.mjs';

const now=()=>performance.now();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const SEQ=(a,b)=>((a-b)>>>0);
export function peerQuality({rtt,loss,jitter,received,samples,rttAt},serverRTT,time) {
  return samples>=3&&time-received<220&&time-(rttAt??time)<3500&&Number.isFinite(rtt)&&rtt<Math.min(250,(Number.isFinite(serverRTT)?serverRTT:180)+5)
    &&loss<=.08&&jitter<=45;
}
export function mergePeerPose(authority,peer,elapsed,serverRTT=0) {
  if(!authority||!peer||(authority.flags&6))return authority;
  // This is a visual prediction only; ranking/checkpoints and collisions
  // remain based on the server. A forged peer packet cannot teleport a car.
  const ageAllowance=.20+clamp(Number.isFinite(serverRTT)?serverRTT:0,0,400)/2000;
  const maxError=clamp(Math.abs(authority.speed)*ageAllowance+3,4,36);
  if(Math.hypot(peer.x-authority.x,peer.z-authority.z)>maxError||Math.abs(peer.y-authority.y)>4||
      Math.abs(peer.speed-authority.speed)>25)return authority;
  // Do not extrapolate stale packets; blend server and fresh direct inputs.
  const t=clamp(1-elapsed/250,.1,1);
  return interpolatePose(authority,{...authority,x:peer.x,y:peer.y,z:peer.z,yaw:peer.yaw,speed:peer.speed,steer:peer.steer},.8*t);
}
function control(type,value){const b=new ArrayBuffer(9),v=new DataView(b);v.setUint8(0,type);v.setFloat64(1,value,true);return b;}
export function createPeerMesh({send,enabled=true,rtc=globalThis.RTCPeerConnection,clock=now,onStatus=()=>{}}) {
 const peers=new Map();let localID=null,iceServers=[],room=null,seq=0,lastPump=0,closed=false,authoritativeRTT=0;
 const sendData=(dc,b)=>{try{if(dc?.readyState==='open'&&dc.bufferedAmount<8192)dc.send(b);}catch{/* WSS is independent. */}};
 const supports=()=>enabled&&typeof rtc==='function'&&!closed;
 const canRelay=()=>iceServers.some(s=>s.urls&&[s.urls].flat().some(u=>/^turns?:/.test(u)));
 const status=()=>onStatus([...peers.values()].map(p=>({id:p.id,path:p.path??'WSS',rtt:Number.isFinite(p.rtt)?Math.round(p.rtt):null,loss:Math.round((p.loss||0)*1000)/10,jitter:Math.round(p.jitter||0)})));
 function closePeer(p){p.dead=true;p.pc?.close();p.dc?.close();}
 function clear(){for(const p of peers.values())closePeer(p);peers.clear();status();}
 function setEnabled(value){enabled=!!value;if(!enabled)clear();}
 function init(id,servers){clear();closed=false;localID=id;iceServers=Array.isArray(servers)?servers:[];}
 function record(id){let p=peers.get(id);if(!p){p={id,offerer:localID<id,path:'WSS',rtt:Infinity,loss:0,jitter:0,samples:0,received:-Infinity,created:clock(),pending:[],tries:0};peers.set(id,p);}return p;}
 function signal(p,kind,content){if(!p.dead&&p.generation)send({type:'peer',peerTarget:p.id,signal:{kind,generation:p.generation,...content}});}
 function setupChannel(p,dc){
  if(dc.label!=='race-pose'||dc.ordered||dc.maxRetransmits!==0){dc.close();return;}
  p.dc=dc;dc.binaryType='arraybuffer';dc.bufferedAmountLowThreshold=4096;
  dc.onopen=()=>{p.opened=clock();status();};
  dc.onclose=()=>{p.path='WSS';status();};
  dc.onmessage=e=>{
   if(p.dead||!(e.data instanceof ArrayBuffer))return;
   const b=e.data;if(b.byteLength===9){
    const v=new DataView(b),type=v.getUint8(0),stamp=v.getFloat64(1,true);
    if(type===3)sendData(dc,control(4,stamp));
    if(type===4&&stamp===p.pingAt){const r=clock()-stamp;if(r>=0&&r<3000){p.rtt=Number.isFinite(p.rtt)?p.rtt*.7+r*.3:r;p.rttAt=clock();p.pingAt=null;}}
    return;
   }
   const sample=decodePeerPose(b);if(!sample)return;
   const time=clock(),delta=p.lastSeq===undefined?1:SEQ(sample.seq,p.lastSeq);
   if(delta===0||delta>0x7fffffff)return;
   if(p.lastSeq!==undefined){
    p.loss=.94*p.loss+.06*(delta-1)/delta;
    p.jitter=.9*p.jitter+.1*Math.abs((time-p.received)-50*delta);
   }
   p.lastSeq=sample.seq;p.prev=p.latest;p.latest=sample.pose;p.received=time;p.samples++;
  };
 }
 function makePC(p,relay,generation){
  const old=p.pc;p.dc?.close();if(old)old.close();
  Object.assign(p,{generation,relay,created:clock(),path:'WSS',rtt:Infinity,loss:0,jitter:0,samples:0,received:-Infinity,lastSeq:undefined,latest:null,prev:null,pending:[],candidatePath:null,rttAt:-Infinity,opened:0,remoteSet:false,retryAt:0,dead:false,dc:null,pingAt:null});
  const pc=p.pc=new rtc({iceServers,iceTransportPolicy:relay?'relay':'all'});
  pc.onicecandidate=e=>{if(p.pc===pc&&e.candidate){p.sentCandidates=(p.sentCandidates??0)+1;signal(p,'candidate',{candidate:e.candidate.toJSON()});}};
  pc.ondatachannel=e=>{if(p.pc===pc)setupChannel(p,e.channel);else e.channel.close();};
  pc.onconnectionstatechange=()=>{if(p.pc!==pc)return;if(['failed','closed','disconnected'].includes(pc.connectionState)){p.path='WSS';status();}};
  return pc;
 }
 async function offer(p,relay=false){
  if(!supports()||p.dead)return;
  p.tries++;const generation=globalThis.crypto?.randomUUID?.()??String(Date.now())+Math.random().toString(16);
  let pc;try{
   pc=makePC(p,relay,generation);
   setupChannel(p,pc.createDataChannel('race-pose',{ordered:false,maxRetransmits:0}));
   const desc=await pc.createOffer();if(p.pc!==pc||p.dead)return;
   await pc.setLocalDescription(desc);if(p.pc===pc&&!p.dead)signal(p,'offer',{sdp:pc.localDescription.sdp,relay});
  }catch(e){if(p.pc===pc){p.retryAt=clock()+1500;p.error=e.message;}}
 }
 async function receive(message){
  if(!supports()||!room)return;
  const id=message.source,s=message.signal;
  if(!room.members?.some(m=>m.id===id&&m.role==='player'&&m.p2p&&m.online)||!s)return;
  const p=record(id);
  try{
   if(s.kind==='offer'&&!p.offerer){
    const queued=(p.early??[]).filter(c=>c.generation===s.generation);p.early=[];
    const pc=makePC(p,!!s.relay,s.generation);
    await pc.setRemoteDescription({type:'offer',sdp:s.sdp});if(p.pc!==pc||p.dead)return;p.remoteSet=true;
    for(const c of [...queued,...p.pending])await pc.addIceCandidate(c.candidate);p.pending=[];
    const answer=await pc.createAnswer();if(p.pc!==pc||p.dead)return;
    await pc.setLocalDescription(answer);if(p.pc===pc&&!p.dead)signal(p,'answer',{sdp:pc.localDescription.sdp,relay:p.relay});
   }else if(s.kind==='answer'&&p.offerer&&p.generation===s.generation&&p.pc){
    const pc=p.pc;await pc.setRemoteDescription({type:'answer',sdp:s.sdp});if(p.pc!==pc||p.dead)return;p.remoteSet=true;
    for(const c of p.pending)await pc.addIceCandidate(c.candidate);p.pending=[];
   }else if(s.kind==='candidate'){
    p.receivedCandidates=(p.receivedCandidates??0)+1;
    if(s.generation!==p.generation){if(!p.offerer){p.early??=[];if(p.early.length<64)p.early.push(s);}return;}
    if(p.remoteSet&&p.pc)await p.pc.addIceCandidate(s.candidate);
    else if(p.pending.length<64)p.pending.push(s);
   }
  }catch(e){p.path='WSS';p.retryAt=clock()+1500;p.error=e.message;status();}
 }
 function reconcile(next){
  room=next;const me=next?.members?.find(m=>m.id===localID);
  if(!supports()||!me?.p2p||me.role!=='player'||next.phase==='results'){clear();return;}
  const roster=next.members.filter(m=>m.id!==localID&&m.role==='player'&&m.p2p&&m.online);
  for(const [id,p] of peers)if(!roster.some(m=>m.id===id)){closePeer(p);peers.delete(id);}
  for(const m of roster){const p=record(m.id);if(p.offerer&&!p.pc&&!p.tries)void offer(p);}
 }
 async function getPath(p){
  try{
   const pc=p.pc,stats=await pc.getStats();if(p.pc!==pc||p.dead)return;
   let pair;for(const s of stats.values())if(s.type==='transport'&&s.selectedCandidatePairId)pair=stats.get(s.selectedCandidatePairId);
   if(!pair)for(const s of stats.values())if(s.type==='candidate-pair'&&s.nominated&&s.state==='succeeded')pair=s;
   const a=pair&&stats.get(pair.localCandidateId),b=pair&&stats.get(pair.remoteCandidateId);
   if(a&&b)p.candidatePath=a.candidateType==='relay'||b.candidateType==='relay'?'Relay':'Direct';
  }catch{}
 }
 function pump(serverRTT,time=clock()){
  authoritativeRTT=serverRTT;if(time-lastPump<500)return;lastPump=time;
  for(const p of peers.values()){
   if(p.dc?.readyState==='open'){
    if(p.pingAt==null||time-p.pingAt>2000){p.pingAt=time;sendData(p.dc,control(3,time));}
    if(!p.lastStats||time-p.lastStats>2000){p.lastStats=time;void getPath(p);}
   }
   const fresh=p.dc?.readyState==='open'&&peerQuality(p,serverRTT,time);
   p.path=fresh&&p.candidatePath?p.candidatePath:'WSS';
   if(p.samples>=3&&!fresh)p.poorSince??=time;else p.poorSince=null;
   // One relay-only retry if direct negotiation/media quality is bad;
   // no infinite renegotiations and always keep WSS running.
   if(p.offerer&&p.tries===1&&!p.relay&&canRelay()&&((time-p.created>10000&&p.dc?.readyState!=='open')||(p.poorSince&&time-p.poorSince>5000)))void offer(p,true);
  }
  status();
 }
 function publish(pose){const b=encodePose(++seq,pose);for(const p of peers.values())sendData(p.dc,b);}
 function visual(authority,time=clock()){
  const p=peers.get(authority.id);if(!p||p.path==='WSS'||!p.latest||time-p.received>220)return authority;
  const pose=interpolatePose(p.prev,p.latest,clamp((time-p.received)/50+.5,0,1));
  return mergePeerPose(authority,pose,time-p.received,authoritativeRTT);
 }
 return {init,reconcile,receive,pump,publish,visual,setEnabled,clear,close(){closed=true;clear();},get status(){return [...peers.values()].map(p=>({id:p.id,path:p.path,rtt:Number.isFinite(p.rtt)?Math.round(p.rtt):null,loss:Math.round((p.loss||0)*1000)/10,jitter:Math.round(p.jitter||0),samples:p.samples,state:p.pc?.connectionState??'new',ice:p.pc?.iceConnectionState??'new',signaling:p.pc?.signalingState??'new',channel:p.dc?.readyState??'none',local:!!p.pc?.localDescription,remote:!!p.pc?.remoteDescription,sentCandidates:p.sentCandidates??0,receivedCandidates:p.receivedCandidates??0,error:p.error??null}));}};
}
