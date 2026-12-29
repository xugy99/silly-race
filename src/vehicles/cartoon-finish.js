import {enamel, declarations, enamelDetails} from './cartoon-enamel.js';
import {sculptVehicle} from './cartoon-sculpt.js';

// The full rigs and rival LODs share finish names. Never infer paint from
// colour alone: a red tail light, helmet and fender have different jobs.
function surface(kind, mesh, m) {
  const name = m.name;
  if (name==='Road trim') return 'satin';
  if (name==='Inset light bars') return 'lamp';
  if (/^(Rubber|Tyre|Tire rubber\b)/.test(name) || mesh.name === 'Polo 195mm low-detail tire') return 'rubber';
  if (m.transparent && /Canopy|LongEmberGlass|^Window$|neutral tinted windows/.test(name)) return 'glass';
  if (m.transparent || m.transmission > 0) return;
  if (kind === 'polo2009' || kind === 'mazda6') {
    if (/^(Polo China 2009 OEM silver metallic|25H Silver Contrail Metallic)$/.test(name)) return 'silver';
    if (/^(Rear red prismatic material|Stop|Amber|Light|Lamp)$/.test(name)) return 'lamp';
    if (/^(Chrome|Polished metallic chrome|Steel disc|Polo .*optical|Polo .*reflector|Polo real halogen)/.test(name)
        || /cast alloy|^wheel_.._Chrome|^FAW .*exhaust/.test(mesh.name)) return 'satin';
    return;
  }
  if (/^(Yoke|Readout|Dash|PilotBelt|PilotBuckle|PilotOnly|Pig|Suit|Glove|Leather|MirrorGlass)/.test(name)
      || /Helmet|Muzzle|Jiajia|Yunyun|Aixing|Liner|Iris|Pupil|Catchlight|Brow|EyeIvory|RoseBlush/.test(name)) return;
  if (/Lamp|Optic|RubyTail|Glow|LensCore|GoldenLens$/.test(name)) return 'lamp';
  if (/Carbon|Intake|Black|Void|Trim|PanelGap|Seal|Graphite|DuctMatte|Interior|SplitterSupport|SideDark/.test(name)) return 'trim';
  if (/Band|Livery|Stripe|Graphic|Insignia|Contour|Lightning|Curl|Bolt|Chevron|Flame|TireRing|RacingIvory/.test(name)) return 'ink';
  if (/Steel|BrakeDisc|Silver|DarkMetal|Wheel/.test(name)) return 'satin';
  return 'paint';
}

// One shader for all opaque finishes. Coat strength, pigment gain and
// shoulder light are independent, so stripes stay legible under the gloss.
const response = {
  paint:  [1, 1.45, 1],
  silver: [1.12, 1.08, 1.32],
  ink:    [.36, 1.60, .45],
  rubber: [.075, 1.46, .25],
  satin:  [.52, 1.10, .75],
  trim:   [.13, .85, .32],
  lamp:   [.64, 1.05, .58],
};

function shadeShell(shader, profile, axle, cabin, details, deck) {
  Object.assign(shader.uniforms, details);
  shader.uniforms.finish = {value: profile};
  // Body coordinates start at the road. Wheel coordinates rotate about the
  // axle, so use vertical displacement in world space for rolling parts.
  shader.uniforms.axleHeight = {value: axle};
  shader.vertexShader = 'uniform float axleHeight; varying vec3 modelPoint; varying float shellHeight;\n' + shader.vertexShader.replace(
    '#include <project_vertex>', `#include <project_vertex>
    modelPoint = ${deck ? 'vec3(-transformed.z,transformed.y,transformed.x)' : 'transformed'};
    shellHeight = (modelMatrix * vec4(transformed,0.)).y + axleHeight;`);

  // Keep Three's actual maps, vertex colours, normals, shadow coordinates,
  // fog and output conversion. Replace the PBR lighting stage only.
  const src = shader.fragmentShader;
  const start = src.indexOf('#include <lights_physical_fragment>');
  const end = src.indexOf('#include <opaque_fragment>');
  // Comet and Manta reuse a few body materials on their steering wheel.
  // For those only, keep Three's original lighting in the cockpit.
  let lighting = 'vec3 outgoingLight;\n' + enamel;
  if (cabin) {
    shader.uniforms.cabinView = cabin;
    lighting = src.slice(start, end) + '\nif (!cabinView) {\n' + enamel + '}\n';
  }
  shader.fragmentShader = declarations + 'uniform float axleHeight; uniform bool cabinView; uniform vec3 finish; varying float shellHeight;\n' + src.slice(0, start)
    .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
    + lighting + src.slice(end);
}

function shadeGlass(m, inside, canopy) {
  // Retain the real inside view, including Polo's cabin alpha control.
  const previous = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    previous.call(m, shader, renderer);
    shader.uniforms.cabinView = inside;
    shader.uniforms.canopy = {value:canopy};
    shader.vertexShader = 'varying vec3 glassPoint;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', '#include <project_vertex>\nglassPoint = transformed;');
    shader.fragmentShader = 'varying vec3 glassPoint; uniform bool canopy; uniform bool cabinView;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (!cabinView && gl_FrontFacing) {
        vec3 V = normalize(vViewPosition);
        vec3 R = reflect(-V, normal);
        float sky = inverseTransformDirection(R, viewMatrix).y;
        float edge = 1.-saturate(dot(normal,V));
        float band = smoothstep(.12,.22,sky) * (1.-smoothstep(.26,.54,sky));
        float line = 1.-smoothstep(.016,.065,abs(sky-.25));
        float glint = smoothstep(.984,.999,dot(R,directionalLights[0].direction));
        float rim = smoothstep(.48,.85,edge);
        outgoingLight = mix(vec3(.003,.004,.031),vec3(.024,.11,.36),smoothstep(.15,.92,sky));
        outgoingLight += vec3(.24,.55,1.)*(.11*band+.16*line+.79*rim) + vec3(.9,.84,.70)*glint;
        // The lower front of the bubble is clear around the driver's
        // face. Roll to a deeper blue at the crown and along the back.
        float reveal = canopy ? smoothstep(.015,.40,glassPoint.x) : 0.;
        float depth = canopy ? mix(.58,.115,reveal) : .59;
        diffuseColor.a = min(.94,depth+.38*edge+.28*glint);
        outgoingLight += vec3(.30,.48,.62)*line*rim;
        outgoingLight *= 1.-.52*reveal;
        if (!canopy) {
          float crown = smoothstep(.94,1.38,glassPoint.y);
          float swipe = glassPoint.x+.58*(glassPoint.y-1.20)+.26*R.x;
          float streak = 1.-smoothstep(.055,.11,abs(swipe-.31));
          streak += .67*(1.-smoothstep(.008,.022,abs(swipe-.46)));
          outgoingLight = mix(vec3(.006,.014,.055),vec3(.049,.19,.49),crown)
                        + vec3(.11,.19,.27)*streak*(.35+.65*crown)
                        + vec3(.12,.28,.55)*rim + vec3(.64,.55,.35)*glint;
          diffuseColor.a = .75+.16*edge;
        }
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'cartoon-glass-' + key;
}

// Preserve the existing cockpit, cloth, driver and instrument treatment.
function baseFinish(m) {
  m.metalness = m.transparent ? 0 : Math.min(.10, m.metalness);
  m.roughness = Math.max(m.transparent ? .19 : .42, m.roughness);
  m.envMapIntensity = m.transparent ? .18 : .30;
  if (!m.transparent) {
    if (!/leather|trim|seat|cloth|interior|carpet/i.test(m.name)) {
      m.normalMap = m.bumpMap = m.roughnessMap = m.metalnessMap = null;
    }
    if (m.color.getHSL({}).s > .18) m.color.offsetHSL(0,.055,.025);
  }
  if (m.isMeshPhysicalMaterial) m.clearcoat = m.transmission = m.sheen = m.iridescence = 0;
}

export function cartoonizeVehicle(car) {
  if (car.group.userData.cartoonArt) return car;
  const setCockpitShape = sculptVehicle(car);
  const inside = {value: false};
  const faceFill = [];
  const cabinGlass = car.setCabinGlass;
  car.setCabinGlass = on => {
    cabinGlass?.(on);
    if (inside.value === on) return;
    inside.value = on;
    setCockpitShape?.(on);
    // Some of the driver's face stays in frame in first person (Abyss).
    for (const m of faceFill) m.emissiveIntensity = on ? 0 : .42;
  };
  const cabinMeshes = new Set();
  const cabinMaterials = new Set();
  for (const root of car.interior) root.traverse(node => {
    cabinMeshes.add(node);
    if (node.isMesh) for (const m of [node.material].flat()) cabinMaterials.add(m);
  });
  const wheels = new Map();
  for (const spinner of car.spinners) spinner.traverse(node => wheels.set(node, spinner.userData.radius));
  const exterior = new Map();
  car.group.traverse(mesh => {
    if (!mesh.isMesh || cabinMeshes.has(mesh)) return;
    for (const m of [mesh.material].flat()) {
      if (m?.isMeshStandardMaterial && !exterior.has(m)) exterior.set(m, mesh);
    }
  });
  for (const m of cabinMaterials) {
    if (m?.isMeshStandardMaterial) baseFinish(m);
  }
  for (const [m, mesh] of exterior) {
    const role = surface(car.kind, mesh, m);
    const shared = cabinMaterials.has(m);
    if (role && role !== 'glass') {
      if (!shared) {
        m.metalness = 0;
        m.normalMap = m.bumpMap = m.roughnessMap = m.metalnessMap = null;
        if (m.isMeshPhysicalMaterial) m.clearcoat = m.transmission = m.sheen = m.iridescence = 0;
      }
      const axle = wheels.get(mesh) ?? 0;
      const details = enamelDetails(car.kind, m.name, role);
      const deck = m.name === 'Moulded deck';
      m.onBeforeCompile = shader => shadeShell(shader, response[role], axle, shared && inside, details, deck);
      m.customProgramCacheKey = () => deck ? 'cartoon-deck' : shared ? 'cartoon-enamel-cabin' : 'cartoon-enamel';
    } else if (!shared) {
      // Match Polo's chase covers. Simply turning off physical transmission
      // would leave opaque white lenses in the garage and close view.
      if (m.transmission > 0 && car.kind === 'polo2009') {
        const red = m.name.includes('red optical rear');
        m.transparent = true;
        m.depthWrite = false;
        m.opacity = red ? .20 : m.name.includes('main headlamp') ? .09 : .16;
        if (red) m.color.setHex(0xca1d2b);
      }
      // Comet and Manta have fully modelled faces behind visors
      // exported as opaque white. Keep the curved lens and the live eyes.
      if (m.name === 'HelmetVisor') {
        m.transparent = true;
        m.depthWrite = false;
        m.opacity = .075;
        mesh.castShadow = false;
      }
      baseFinish(m);
      if (role === 'glass') shadeGlass(m, inside, /Canopy|LongEmberGlass/.test(m.name));
      if (m.emissive.getHex() === 0 &&
          /PigSkin|PigEye|PigNose|PigGlint|EyeIvory|Catchlight|Fur|Complexion|RoseBlush|YunyunV12|Muzzle/.test(m.name)) {
        faceFill.push(m);
        m.emissive.copy(m.color);
        m.emissiveMap = m.map;
        m.emissiveIntensity = .42;
      }
    }
    m.needsUpdate = true;
  }
  for (const pad of car.pads) {
    const body = pad.parent === car.group;
    pad.material.color.setHex(body ? 0x1b1b38 : 0x0c1023);
    pad.material.opacity = 1;
    if (body) {
      pad.material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
          vec2 span = abs(vMapUv*2.-1.);
          float d = length(span*span);
          diffuseColor.a *= .91*(1.-smoothstep(.14,1.,d));
        `);
      };
    } else {
      // A short dense footprint fades into the wider chassis shadow.
      pad.material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
          vec2 footprint = abs(vMapUv*2.-1.);
          diffuseColor.a *= 1.-smoothstep(.41,1.,length(footprint*vec2(1.,1.04)));
        `);
      };
    }
  }
  car.trackReflections = car.updateLocalPaintEnvironment = undefined;
  car.group.userData.cartoonArt = true;
  return car;
}
