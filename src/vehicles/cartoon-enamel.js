// Shape the light in the model's own space. The pig bodies use X towards
// the nose and Z across the car. Road cars use X across and Z lengthwise.
// These are paint coordinates only. They never move a vertex.
const accents = {
  comet: [.99,.46,.012], manta: [.015,.75,1], rose: [1,.60,.012],
  ember: [1,.16,.008], abyss: [.55,.05,.94], star: [.01,.83,.91],
};

// Side offset, height and outside radius of each paired exhaust.
const pipes = {
  comet:[.135,.50,.07], manta:[.105,.49,.052], ember:[.15,.266,.066],
};

// Centre and half-height of the bright inset inside each red lens.
const tail = {
  comet:[.518,.039], manta:[.496,.026], ember:[.337,.034],
  abyss:[.33,.046], star:[.336,.04], polo2009:[.86,.077], mazda6:[.875,.054],
};

export function enamelDetails(kind, name, role) {
  const road = kind === 'polo2009' || kind === 'mazda6';
  const wing = /Season5WingBlack|RoseV13CyanWing|V14SplitterCarbon|V30StarSideDark|V15DarkGraphite/.test(name);
  const spoiler = {comet:1.05, rose:1.22, ember:1.23, star:1.24}[kind] ?? 0;
  const beam = /^(Lamp|Light|Polo headlamp faceted|Polo optical bright|Polo real halogen)/.test(name);
  const outlet = /^(Steel|V23DarkMetal)$/.test(name) && pipes[kind];
  const light = /^(TailLamp|V23RubyTail|Rear red prismatic material|Stop)$/.test(name);
  const inset = light && tail[kind];
  return {
    spoiler: {value: spoiler},
    pipe: {value: outlet || [0,0,0]},
    optics: {value: [kind === 'mazda6' ? 1 : 0, beam ? 1 : 0]},
    accent: {value: accents[kind] || [1,1,1]},
    lens: {value: inset || [0,0]},
    panel: {value: [road ? 1 : 0, wing ? 1 : 0,
      role === 'paint' || role === 'silver' ? 1 : 0,
      role === 'rubber' ? 1 : 0]},
  };
}

export const declarations = /* glsl */ `
  varying vec3 modelPoint;
  uniform vec3 accent;
  uniform float spoiler;
  uniform vec3 pipe;
  uniform vec2 optics; // Mazda, front reflector
  uniform vec2 lens;
  uniform vec4 panel; // road car, wing, body paint, rubber
  float stroke(float d, float width, float blur) {
    return 1. - smoothstep(width, width + blur, abs(d));
  }
`;

export const enamel = /* glsl */ `
  vec3 V = normalize(vViewPosition);
  vec3 L = directionalLights[0].direction;
  vec3 N = inverseTransformDirection(normal, viewMatrix);
  vec3 ray = reflect(-V, normal);
  float up = N.y;
  float edge = 1. - saturate(dot(normal,V));
  float sun = getShadowMask();
  float facing = dot(normal,L);
  float key = smoothstep(-.18,.44,facing) * sun;
  float crown = smoothstep(.12,.86,up);
  float sky = smoothstep(-.45,.48,up);
  float height = smoothstep(.07,.64,shellHeight);
  float along = mix(modelPoint.x,modelPoint.z,panel.x);
  float side = abs(mix(modelPoint.z,modelPoint.x,panel.x));

  // The light wraps over each wheel housing, then sinks into the channel
  // beside the cockpit. Keep this broad enough to read on a small rival.
  float arch = stroke(side-.84,.035,.26) * stroke(abs(along)-1.05,.21,.60);
  float hollow = stroke(side-.47,.025,.19)*stroke(along,.48,.88);

  float shape = panel.z * (1.-panel.x);
  float form = (.18*arch - .35*hollow)*shape;
  float band = smoothstep(.29,.42,up + .15*facing + form);
  float shoulder = smoothstep(.62,.76,up + .12*facing + form);

  // Three connected colour masses: berry/violet undersides, a saturated
  // midtone and a lighter sun-facing cap. Keep whites warm on the cap.
  vec3 paint = diffuseColor.rgb;
  float white = smoothstep(.24,.75,min(paint.r,min(paint.g,paint.b)));
  float colorWeight = smoothstep(.05,.25,max3(paint) - min(paint.r,min(paint.g,paint.b)));
  vec3 pigment = paint * finish.y * mix(1.,.67,white);
  vec3 shade = pigment*vec3(.23,.14,.34) + vec3(.009,.004,.016);
  vec3 mid = pigment*vec3(.68,.72,.99) + vec3(.008,.008,.020);
  vec3 cap = pigment*vec3(1.29,1.17,1.21) + vec3(.025,.017,.045);
  vec3 lit = mix(shade,mid,saturate(.36*sky+.34*key+.21*height+form));
  lit = mix(lit,cap,(.29*band+.39*crown+.32*shoulder)*(.38+.62*sun));
  lit += vec3(.13,.07,.021)*key*crown*white*panel.z;
  lit *= mix(vec3(.35,.32,.47),vec3(1.),.12+.88*height);
  // Soft local occlusion under the spoiler and around the driver pod.
  // Unlike the track shadow, this follows the chassis on every quality tier.
  float pocket = stroke(along+spoiler,.09,.34) * stroke(side,.53,.33);
  pocket *= step(.5,spoiler)*(1.-smoothstep(.75,.99,modelPoint.y));
  float pod = stroke(along,.35,.56)*stroke(side-.33,.07,.19);
  float haunch = stroke(along+1.05,.13,.46)*stroke(side,.24,.35);
  float occlusion = max(.72*pocket,shape*max(.46*pod+.18*haunch,.47*hollow));
  // Catch a curved stroke of sky across the crowns of the fenders. The
  // reflected angle slides the highlight as the car rounds a bend.
  float arc = side-.82+.18*pow2(abs(along)-1.03)+.08*ray.x;
  float crest = stroke(arc,.014,.058) + .62*stroke(arc+.047,.004,.013);
  lit += vec3(.24,.28,.45)*crest*arch*shape*crown*(.32+.68*key);
  lit *= 1.-.35*edge*edge;
  // The silver cars carry a blue reflected horizon, with a warm lower
  // return. This keeps the doors separate from the windows and sills.
  float horizon = inverseTransformDirection(ray,viewMatrix).y;
  float belt = smoothstep(.54,.58,modelPoint.y+.15*up+.022*along*along);
  float shoulderLine = stroke(modelPoint.y+.15*up+.022*along*along-.58,.002,.04);
  lit *= mix(vec3(1.),mix(vec3(.52,.42,.66),vec3(.91,.97,1.10),belt),panel.x*panel.z);
  lit += vec3(.11,.19,.28)*shoulderLine*panel.x*panel.z;

  // A clean edge of reflected sky and a tapered warm key. Break the
  // highlight into a broad wash and a bright painted stroke on its crest.
  float gloss = saturate(dot(ray,L));
  float flash = smoothstep(.954,.989,gloss);
  float window = stroke(horizon-.50,.028,.128);
  float pencil = stroke(horizon-.60,.008,.025);
  float rim = smoothstep(.59,.85,edge)*(.26+.74*sky);
  float lip = stroke(up-.74-.09*facing,.012,.065)*sky;
  vec3 warm = vec3(1.,.76,.40) * (smoothstep(.64,1.,gloss)*.17 + flash*.90 + lip*.16) * sun;
  vec3 cool = vec3(.36,.63,1.) * ((window*.14+pencil*.24)*(.42+edge)+rim*.65);
  vec3 coat = warm*finish.x + cool*finish.z;
  coat *= mix(vec3(.31)+.69*min(pigment,vec3(1.)),vec3(1.),flash);
  coat += vec3(1.,.73,.32)*smoothstep(.72,.91,edge)*key*.62*finish.x;
  lit += coat*(.32+.68*height);
  lit *= vec3(1.) - vec3(1.,.97,.72)*occlusion;
  // Keep reflected light coloured on saturated candy shells.
  lit = mix(lit, lit*(.67+.52*paint/max(.01,max3(paint))),colorWeight*panel.z*.84);

  // Restrict the accent to the moulded wing edge and its two ends.
  if (panel.y>.5 && modelPoint.y>.97 && along<-.92) {
    float tip = smoothstep(.67,.70,side);
    float piping = .28*smoothstep(.42,.77,up);
    float cuff = stroke(side-.635,.008,.010);
    lit = mix(lit,accent*(.43+.75*sky)+warm,.94*max(max(tip,cuff),piping));
  }
  if (pipe.z>0. && side<.32 && along< -1.30) {
    // Warm machined lips and dark bores on the small exhausts.
    float lipLight = smoothstep(.67,.84,length(vec2(side,modelPoint.y)-pipe.xy)/pipe.z);
    lit = mix(vec3(.021,.011,.045),accent*(.45+.62*sky)+warm,lipLight);
  }
  if (panel.x>.5 && panel.z>.5) {
    // Broad painted wheel arch shading on the road cars.
    float radius = length(vec2(abs(along)-mix(1.23,1.34,optics.x),modelPoint.y-.30));
    float archMask = smoothstep(.60,.77,side);
    lit *= 1.-.52*archMask*(1.-smoothstep(.31,.43,radius));
    lit += vec3(.22,.23,.28)*archMask*stroke(radius-.40,.004,.028);
    float hood = smoothstep(.94,1.48,abs(along)) * crown;
    float sweep = side+.10*pow2(abs(along)-1.57)+.055*ray.x;
    lit += hood*(vec3(.19,.19,.22)*stroke(sweep-.49,.018,.15)
               + vec3(.28,.29,.37)*stroke(sweep-.59,.003,.018));
    lit *= 1.-.19*stroke(side-.65,.025,.13)*hood;
    // Repeat the raised sill colour as a narrow reflected line down the doors.
    float lower = stroke(modelPoint.y-.355-.062*along*along,.017,.018);
    lit = mix(lit,vec3(.03,.12,.46),.61*lower*archMask*(1.-smoothstep(.76,1.03,abs(along))));
  }
  if (panel.w>.5) {
    float tread = smoothstep(-.23,.21,shellHeight-axleHeight);
    lit = mix(vec3(.011,.009,.021),vec3(.044,.040,.067),tread);
    lit += vec3(.048,.054,.092)*rim + vec3(.014,.009,.012)*key;
    if(panel.x<.5) {
      float rail=abs(modelPoint.z);
      float groove=stroke(rail-.042,.001,.003);
      float roll=stroke(rail-.081,.006,.036);
      float softbox=stroke(up-.68,.03,.45);
      lit += (.115*roll+.044)*softbox*vec3(.65,.66,1.);
      lit *= 1.-.55*groove;
      float bead = stroke(length(modelPoint.xy)/axleHeight-.715,.028,.018);
      lit = mix(lit,accent*(.31+.68*sky)+warm*.4,bead*step(.096,rail));
    }
    lit *= .26+.74*tread;
  }
  outgoingLight = lit + totalEmissiveRadiance;
  if (optics.y>.5) {
    // Twin warm reflectors nested in an indigo housing. Use the centres
    // of the actual lamp bowls, without changing the outline of the lens.
    vec2 q = vec2(side, modelPoint.y);
    vec2 big = mix(vec2(.629,.704),vec2(.565,.68),optics.x);
    vec2 small = mix(vec2(.469,.669),vec2(.69,.69),optics.x);
    float d = min(length((q-big)/vec2(.064,.057)),length((q-small)/vec2(.042,.040)));
    float ring = stroke(d-.92,.09,.14);
    vec3 bowl = mix(vec3(.026,.039,.10),vec3(.16,.25,.49),sky);
    outgoingLight = mix(bowl,vec3(1.55,.65,.11),ring)+coat*.36;
    outgoingLight += vec3(1.6,1.1,.55)*(1.-smoothstep(.38,.74,d));
  }
  if (lens.y>0.) {
    // A translucent ruby border around a honey-coloured light bar.
    float level = (modelPoint.y-lens.x)/lens.y;
    if (optics.x>.5 && abs(modelPoint.z)<1.1) level=modelPoint.y;
    float hot = stroke(level,.20,.46);
    if (panel.x>.5) {
      float d = optics.x>.5 ? (abs(modelPoint.z)<1.1 ? length(modelPoint.xy)
          : length(vec2(side-.465,modelPoint.y-.878))/.063)
          : length(vec2(side-.612,modelPoint.y-.86))/.092;
      hot = .34*hot + .85*stroke(d-.62,.064,.16);
    }
    // Polo's deep red lens peaks at .23 in linear light. The other
    // models idle at up to .50 and exceed 1.1 under braking.
    float brake = panel.x>.5 && optics.x<.5
        ? smoothstep(.055,.20,totalEmissiveRadiance.r)
        : smoothstep(.55,1.1,totalEmissiveRadiance.r);
    outgoingLight = mix(vec3(.81,.004,.016),vec3(2.5,.44,.045),hot)
                  + vec3(.86,.45,.26)*brake + coat*.34;
  }
  vec3 peak = max(outgoingLight-.76,vec3(0.));
  outgoingLight = min(outgoingLight,vec3(.76)) + peak/(1.+4.2*peak);
`;
