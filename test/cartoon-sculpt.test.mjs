import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BoxGeometry, Group, Mesh, MeshStandardMaterial, Box3} from '../three.module.js';
import {createVehicleCatalog} from '../src/vehicles/catalog.js';
import {cartoonVehicleKeys,vehicleModelURL} from '../assets/vehicles/catalog.mjs';
import {cartoonizeVehicle} from '../src/vehicles/cartoon-finish.js';

const cars=createVehicleCatalog();

function sample(kind,low) {
  const group=new Group(), chassis=new Group();
  group.add(chassis);
  group.userData.player=!low;
  group.userData.lod=low?'rival':'full';
  const body=new Group();
  body.name='Export_Body';
  chassis.add(body);
  const panel=new Mesh(new BoxGeometry(.32,.24,.18).translate(.72,.75,.65),
    new MeshStandardMaterial({name:'ShellPaint'}));
  body.add(panel);
  const interior=new Group();
  interior.add(new Mesh(new BoxGeometry(),new MeshStandardMaterial({name:'Dash'})));
  chassis.add(interior);
  const car={kind,group,chassis,v:cars[kind],interior:[interior],spinners:[],pads:[],
    setBrakeLights(on){ car.braking=on; }};
  return {car,panel};
}

function axle(car,x,y,z) {
  const pivot=new Group(), spinner=new Group();
  pivot.position.set(x,y,z);
  car.group.add(pivot);
  pivot.add(spinner);
  spinner.userData.radius=y;
  spinner.userData.front=z<0;
  car.spinners.push(spinner);
  return spinner;
}

for(const kind of cartoonVehicleKeys.filter(key=>key!=='pelican')) {
  test(kind+' restores player body positions in the cockpit and leaves the source untouched',()=>{
    const {car,panel}=sample(kind,false);
    const dash=car.interior[0].children[0].geometry;
    const source=panel.geometry, positions=source.attributes.position.array.slice();
    const wheel=axle(car,car.v.wheelX,.3,car.v.wheelRZ);
    const centre=wheel.parent.position.clone();
    cartoonizeVehicle(car);
    const styled=panel.geometry.attributes.position.array.slice();
    assert.notDeepEqual(styled,positions);
    for(const inside of [true,false,true,false]){
      car.setCabinGlass(inside);
      assert.deepEqual(panel.geometry.attributes.position.array,inside?positions:styled);
      assert.equal(car.interior[0].children[0].geometry,dash);
      assert.deepEqual(source.attributes.position.array,positions);
    }
    const count=car.chassis.children.length;
    cartoonizeVehicle(car);
    assert.equal(car.chassis.children.length,count);
    assert.deepEqual(wheel.parent.position,centre);
    assert.equal(wheel.userData.radius,.3);
    if(kind==='polo2009'||kind==='mazda6') {
      assert.ok(wheel.getObjectByName('Rim bead'));
      assert.ok(car.chassis.getObjectByName('Road trim'));
    } else {
      const bars=car.chassis.getObjectByName('Inset light bars').material;
      const idle=bars.emissive.r;
      car.setBrakeLights(true);
      assert.ok(car.braking && bars.emissive.r>idle);
      car.setBrakeLights(false);
      assert.equal(bars.emissive.r,idle);
    }
  });
}

// Use the source triangle counts and axle centres from each real LOD.
// All original triangles remain except the rubber replaced by the tread.
for(const kind of cartoonVehicleKeys.slice(0,6)) {
  test(kind+' keeps the complete sculpted rival within 75K triangles',t=>{
    const path=vehicleModelURL(kind).split('/').at(-1).replace('.glb','-lod.glb');
    const file=readFileSync(new URL('../assets/vehicle-previews/'+path,import.meta.url));
    const data=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
    const rig=data.scenes[data.scene].extras.pigRig;
    const {car}=sample(kind,true);
    let triangles=0;
    for(const mesh of data.meshes) for(const p of mesh.primitives){
      if(/^Wheel/.test(mesh.name)&&data.materials[p.material].name==='Rubber') continue;
      triangles+=data.accessors[p.indices??p.attributes.POSITION].count/3;
    }
    const treads=rig.wheels.map(({at:[forward,side,height],mesh})=>{
      const wheel=axle(car,side/100,height/100,-forward/100);
      const part=new Group();
      part.name='Export_'+mesh.split('/').at(-1);
      part.rotation.y=Math.PI/2;
      const rubber=new Mesh(new BoxGeometry(),new MeshStandardMaterial({name:'Rubber'}));
      part.add(rubber);
      wheel.add(part);
      return rubber;
    });
    cartoonizeVehicle(car);
    car.group.updateMatrixWorld(true);
    for(const tyre of treads){
      const box=new Box3().setFromObject(tyre);
      assert.ok(Math.abs(box.min.y)<1e-5);
      assert.ok(Math.max(Math.abs(box.min.x),Math.abs(box.max.x))<car.v.width/2+.001);
      triangles+=tyre.geometry.index.count/3;
    }
    for(const name of ['Moulded deck','Inset light bars']){
      const g=car.chassis.getObjectByName(name).geometry;
      assert.ok(g.attributes.position.array.every(Number.isFinite));
      assert.ok(g.attributes.normal.array.every(Number.isFinite));
      triangles+=g.index.count/3;
    }
    t.diagnostic(kind+' '+triangles+' triangles');
    assert.ok(triangles<=75000);
  });
}
