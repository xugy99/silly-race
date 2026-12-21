import test from 'node:test';
import assert from 'node:assert/strict';
import {nextPaint} from '../src/ui/garage.js';

test('loading does not wait indefinitely when animation frames are suspended',async()=>{
  const oldRAF=globalThis.requestAnimationFrame,oldCancel=globalThis.cancelAnimationFrame;
  const callbacks=new Map();let id=0;
  globalThis.requestAnimationFrame=fn=>{callbacks.set(++id,fn);return id;};
  globalThis.cancelAnimationFrame=key=>callbacks.delete(key);
  try{
    assert.equal(callbacks.size,0);
    const first=nextPaint();
    callbacks.get(id)();
    callbacks.get(id)();
    await first;
    assert.equal(callbacks.size,0);
    const suspended=nextPaint();
    assert.equal(callbacks.size,1);
    await suspended;
    assert.equal(callbacks.size,0);
  }finally{
    if(oldRAF===undefined)delete globalThis.requestAnimationFrame;else globalThis.requestAnimationFrame=oldRAF;
    if(oldCancel===undefined)delete globalThis.cancelAnimationFrame;else globalThis.cancelAnimationFrame=oldCancel;
  }
});
