import test from 'node:test';
import assert from 'node:assert/strict';
import {Group, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial,
  Texture, ShaderLib} from '../three.module.js';
import {cartoonizeVehicle} from '../src/vehicles/cartoon-finish.js';
import {cartoonVehicleKeys} from '../assets/vehicles/catalog.mjs';

function sample(kind) {
  const group = new Group(), interior = new Group(), spinner = new Group();
  spinner.userData.radius = .32;
  group.add(interior, spinner);
  const pad = new Mesh(undefined, new MeshBasicMaterial({map:new Texture()}));
  group.add(pad);
  return {kind, group, interior:[interior], spinners:[spinner], pads:[pad],
    trackReflections(){}, updateLocalPaintEnvironment(){}};
}

function add(parent, name, props = {}) {
  const material = new MeshStandardMaterial({name, ...props});
  parent.add(new Mesh(undefined, material));
  return material;
}

function compile(m) {
  const shader = {...ShaderLib.standard, uniforms:{}};
  m.onBeforeCompile(shader);
  return shader;
}

const paints = {
  comet:'Red', manta:'Blue', rose:'ShellPaint', ember:'ShellPaint',
  abyss:'ShellPaint', star:'ShellPaint.001',
  polo2009:'Polo China 2009 OEM silver metallic', mazda6:'25H Silver Contrail Metallic',
};

for (const kind of cartoonVehicleKeys.filter(key=>key!=='pelican')) {
  test(kind+' keeps its rig, original paint and maps under the Web finish', () => {
    const car = sample(kind);
    const map = new Texture();
    const paint = add(car.group, paints[kind], {map, color:0xd62331});
    const rubber = add(car.spinners[0], kind==='mazda6'?'Tyre':kind==='polo2009'?'Tire rubber.001':'Rubber');
    const parts = () => {
      const values = [];
      car.group.traverse(o => values.push([o.uuid, o.parent?.uuid, o.geometry?.uuid,
        o.position.toArray(), o.quaternion.toArray(), o.scale.toArray()]));
      return values;
    };
    const original = parts();
    cartoonizeVehicle(car);
    assert.deepEqual(parts(), original);
    assert.equal(paint.color.getHex(), 0xd62331);
    assert.equal(paint.map, map);
    assert.equal(car.trackReflections, undefined);
    assert.equal(car.updateLocalPaintEnvironment, undefined);
    const shell = compile(paint), tire = compile(rubber);
    assert.match(shell.fragmentShader, /getShadowMask\(\)/);
    assert.match(shell.fragmentShader, /#include <map_fragment>/);
    assert.match(shell.fragmentShader, /#include <fog_fragment>/);
    assert.equal(shell.vertexShader.match(/#include <project_vertex>/g)?.length, 1);
    assert.doesNotMatch(shell.vertexShader, /\b(?:transformed|gl_Position)\s*[-+*/]?=/);
    assert.equal(shell.uniforms.panel.value[2], 1);
    assert.equal(tire.uniforms.panel.value[3], 1);
    assert.doesNotMatch(shell.fragmentShader, /#include <lights_physical_fragment>/);
    assert.equal(tire.uniforms.axleHeight.value, .32);
    assert.ok(tire.uniforms.finish.value[0] < shell.uniforms.finish.value[0]);
    assert.equal(rubber.customProgramCacheKey(), paint.customProgramCacheKey());
  });
}

test('shared trim and glass keep the cockpit path when switching cameras', () => {
  const car = sample('comet');
  const trim = add(car.group, 'Carbon');
  car.interior[0].add(new Mesh(undefined, trim));
  const glass = add(car.group, 'V28CometCanopyGlass', {transparent:true,opacity:.26});
  const dash = add(car.interior[0], 'DashRed');
  const original = dash.onBeforeCompile;
  const paint = add(car.group, 'Red'), ink = add(car.group, 'FlameOrange');
  const brake = add(car.group, 'TailLamp', {emissive:0xff2200,emissiveIntensity:.2});
  let inside;
  car.setCabinGlass = value => { inside = value; };
  cartoonizeVehicle(car);
  assert.equal(dash.onBeforeCompile, original);
  assert.ok(compile(ink).uniforms.finish.value[0] < compile(paint).uniforms.finish.value[0]);
  assert.equal(brake.emissiveIntensity, .2);
  assert.match(compile(brake).fragmentShader, /totalEmissiveRadiance/);
  assert.notEqual(trim.customProgramCacheKey(), paint.customProgramCacheKey());
  const cabin = compile(trim), canopy = compile(glass);
  assert.match(cabin.fragmentShader, /#include <lights_physical_fragment>/);
  for (const on of [true, false]) {
    car.setCabinGlass(on);
    assert.equal(inside, on);
    assert.equal(canopy.uniforms.cabinView.value, on);
    assert.equal(cabin.uniforms.cabinView.value, on);
  }
});

test('Comet and Manta expose the original eyes through the outer visor only', () => {
  for (const kind of ['comet','manta']) {
    const car = sample(kind);
    const visor = add(car.group, 'HelmetVisor');
    const lens = car.group.children.at(-1);
    lens.castShadow = true;
    const eye = add(car.group, 'PigEye', {map:new Texture()});
    const cabin = add(car.interior[0], 'HelmetVisor');
    cartoonizeVehicle(car);
    assert.ok(visor.transparent && visor.opacity > 0 && visor.opacity < .15);
    assert.equal(visor.depthWrite, false);
    assert.equal(lens.castShadow, false);
    assert.equal(eye.emissiveMap, eye.map);
    const fill = eye.emissiveIntensity;
    car.setCabinGlass(true);
    assert.equal(eye.emissiveIntensity, 0);
    car.setCabinGlass(false);
    assert.equal(eye.emissiveIntensity, fill);
    assert.equal(cabin.transparent, false);
  }
});

test('accent masks stay on the matching parts of each car', () => {
  for (const [kind, light, headlamp] of [
    ['comet','TailLamp'], ['ember','V23RubyTail'],
    ['polo2009','Rear red prismatic material','Polo real halogen'],
    ['mazda6','Stop','Light'],
  ]) {
    const car = sample(kind);
    const stop = add(car.group, light);
    const body = add(car.group, paints[kind]);
    const detail = add(car.group, headlamp || (kind === 'comet' ? 'Steel' : 'V23DarkMetal'));
    cartoonizeVehicle(car);
    const a = compile(body).uniforms, b = compile(stop).uniforms, c = compile(detail).uniforms;
    assert.equal(a.lens.value[1], 0);
    assert.ok(b.lens.value[1] > 0);
    assert.equal(a.pipe.value[2], 0);
    assert.equal(a.optics.value[1], 0);
    if (headlamp) assert.equal(c.optics.value[1], 1);
    else assert.ok(c.pipe.value[2] > 0);
  }
});

test('Polo clear lenses keep alpha without a transmission pass', () => {
  const car = sample('polo2009');
  const lens = new MeshPhysicalMaterial({name:'Polo OEM clear main headlamp polycarbonate lens',transmission:.98});
  car.group.add(new Mesh(undefined, lens));
  cartoonizeVehicle(car);
  assert.equal(lens.transmission, 0);
  assert.ok(lens.transparent && lens.opacity < .2 && !lens.depthWrite);
});
