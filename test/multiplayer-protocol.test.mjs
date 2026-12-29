import test from 'node:test';import assert from 'node:assert/strict';
import {encodePose,decodeSnapshot,interpolatePose} from '../src/net/protocol.mjs';
test('binary pose is identical to Go wire contract',()=>{
 const b=encodePose(9,{x:1,y:2,z:-3,yaw:.5,speed:30,steer:-.25}),v=new DataView(b);
 assert.equal(b.byteLength,29);assert.equal(v.getUint8(0),1);assert.equal(v.getUint32(1,true),9);
 assert.deepEqual(Array.from({length:6},(_,i)=>v.getFloat32(5+i*4,true)),[1,2,-3,.5,30,-.25]);
});
test('server snapshot decodes strictly',()=>{
 const b=new ArrayBuffer(42),v=new DataView(b);v.setUint8(0,2);v.setUint32(1,11,true);v.setUint8(5,1);v.setUint8(6,2);v.setUint8(7,1);v.setUint8(8,3);
 for(let i=0;i<8;i++)v.setFloat32(10+i*4,i,true);
 assert.deepEqual(decodeSnapshot(b),{tick:11,racers:[{id:2,flags:1,lap:3,x:0,y:1,z:2,yaw:3,speed:4,steer:5,s:6,lat:7}]});
 assert.equal(decodeSnapshot(b.slice(0,41)),null);
 v.setFloat32(10,NaN,true);assert.deepEqual(decodeSnapshot(b).racers,[]);
});
test('interpolated yaw takes shortest path across pi',()=>{
 const a={x:0,y:0,z:0,yaw:3.13,speed:10,steer:0},b={...a,x:2,yaw:-3.13,speed:20};
 const p=interpolatePose(a,b,.5);assert.equal(p.x,1);assert.equal(p.speed,15);assert.ok(Math.abs(p.yaw-Math.PI)<.01);
});

import {validateServerEndpoint} from '../src/net/multiplayer.mjs';
test('public multiplayer requires TLS even on an HTTP development page',()=>{
 const publicPage=new URL('https://xugy99.github.io/silly-race/'), local=new URL('http://127.0.0.1:8123/'), remoteHTTP=new URL('http://example.com/');
 assert.equal(validateServerEndpoint('wss://race.example/ws',publicPage),'wss://race.example/ws');
 assert.equal(validateServerEndpoint('wss://race.example/ws',local),'wss://race.example/ws');
 assert.equal(validateServerEndpoint('ws://127.0.0.1:8080/ws',local),'ws://127.0.0.1:8080/ws');
 assert.equal(validateServerEndpoint('ws://[::1]:8080/ws',new URL('http://[::1]:8123/')),'ws://[::1]:8080/ws');
 for(const [endpoint,page] of [['ws://race.example/ws',publicPage],['ws://race.example/ws',local],['ws://127.0.0.1:8080/ws',publicPage],['ws://localhost:8080/ws',remoteHTTP],['ws://192.168.1.3:8080/ws',local],['https://race.example/ws',publicPage],['wss://user:pass@race.example/ws',publicPage],['wss://race.example/ws#secret',publicPage]])assert.throws(()=>validateServerEndpoint(endpoint,page));
});

import {decodePeerPose} from '../src/net/protocol.mjs';
import {peerQuality,mergePeerPose} from '../src/net/peer-mesh.mjs';
test('direct pose validation rejects malformed, non-finite and out-of-range data',()=>{
 const b=encodePose(1,{x:1,y:2,z:3,yaw:.2,speed:30,steer:.2});
 assert.equal(decodePeerPose(b).seq,1);assert.equal(decodePeerPose(b.slice(0,28)),null);
 new DataView(b).setFloat32(5,NaN,true);assert.equal(decodePeerPose(b),null);
 assert.equal(decodePeerPose(encodePose(1,{x:999999})),null);
});
test('AUTO path selection requires fresh, low-loss, low-jitter and competitive RTT',()=>{
 const ok={rtt:18,loss:.01,jitter:5,received:1000,samples:5};
 assert.ok(peerQuality(ok,45,1050));assert.ok(!peerQuality({...ok,rtt:90},45,1050));
 for(const bad of [{loss:.21},{jitter:70},{samples:2},{received:500}])assert.ok(!peerQuality({...ok,...bad},45,1050));
});
test('P2P visual hints cannot change race authority, AI takeover or teleport',()=>{
 const a={id:2,flags:1,lap:1,s:22,lat:0,x:0,y:0,z:0,speed:32,yaw:0,steer:0};
 const hint={...a,x:4,lap:9,s:999,flags:4,speed:33};
 const p=mergePeerPose(a,hint,10);assert.ok(p.x>0&&p.x<4);assert.equal(p.lap,1);assert.equal(p.s,22);assert.equal(p.flags,1);
 assert.deepEqual(mergePeerPose(a,{...hint,x:900},10),a);
 assert.deepEqual(mergePeerPose({...a,flags:2},hint,10),{...a,flags:2});
});
