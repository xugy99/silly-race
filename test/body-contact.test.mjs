import assert from 'node:assert/strict';
import test from 'node:test';
import { Quaternion, Vector3 } from '../three.module.js';
import { createSimcadeDriver } from '../src/race/simcade-driver.mjs';
import { createBodyContactProxy } from '../src/race/body-contact.mjs';
import { createAnalyticPlaneRaycaster } from '../src/simcade/index.js';

const raycast=createAnalyticPlaneRaycaster();
const cases=[
  ['upright',new Quaternion(),1.5,-7],
  ['roof',new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI),2.1,-2],
  ['side',new Quaternion().setFromAxisAngle(new Vector3(0,0,1),Math.PI/2),1.6,-2]
];
for(const [presetId,setupVariant,length,width,height] of [
  ['f1_2026',undefined,5.15,1.9,1.09],
  ['wrc_ford_puma_rally1','gravel',4.22,1.875,1.23]
]){
  for(const [label,quaternion,y,vy] of cases){
    test(`${presetId} ${label} body contact settles safely`,()=>{
      const errors=[];
      const driver=createSimcadeDriver({presetId,setupVariant,raycast,
        customSurfaces:{asphalt_dry:{roughnessAmplitude:0}},onAnomaly:error=>errors.push(error)});
      const proxy=createBodyContactProxy({length,width,height,raycast});
      driver.reset({position:{x:0,y,z:0},quaternion,linearVelocity:{x:0,y:vy,z:0}});
      let contacts=0;
      for(let i=0;i<8*120;i++){
        driver.step(1/120);
        if(proxy.resolve(driver))contacts++;
        const state=driver.getState();
        const minimum=Math.min(...proxy.worldPoints(state).map(p=>p[1]));
        assert.ok(minimum>=-.002,`Body penetration ${minimum} at step ${i}`);
        assert.ok(Math.abs(state.linearVelocity.y)<12);
      }
      assert.ok(contacts>0);
      assert.ok(driver.getTelemetry().chassis.speedMps<.1);
      assert.deepEqual(errors,[]);
    });
  }
}
