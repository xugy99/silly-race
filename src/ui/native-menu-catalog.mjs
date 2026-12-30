import {arcade,modern,modernCars,realCars} from '../edition.mjs';
// UE OctaneCatalog.cpp reference labels. Checked by native-menu-contract.test.mjs.
import {cartoonRacerNames} from '../vehicles/cartoon-names.mjs';
const allCars={
  "mclaren": {
    "maker": "McLaren",
    "name": "F1 Concept",
    "class": "Formula",
    "drive": "Rear wheel drive",
    "story": "Hybrid single seater with straight-line aero.",
    "gears": 8
  },
  "f1": {
    "maker": "Octane",
    "name": "F1 Prototype",
    "class": "Formula",
    "drive": "Rear wheel drive",
    "story": "The house test car, built for downforce.",
    "gears": 8
  },
  "ferrari": {
    "maker": "Ferrari",
    "name": "GT",
    "class": "Supercar",
    "drive": "Rear wheel drive",
    "story": "A mid-engined road car with race-track manners.",
    "gears": 8
  },
  "puma": {
    "maker": "Ford",
    "name": "Puma Rally1",
    "class": "Rally",
    "drive": "Four wheel drive",
    "story": "A works rally car with long-travel suspension.",
    "gears": 5
  },
  "skoda": {
    "maker": "Škoda",
    "name": "Fabia R5",
    "class": "Rally",
    "drive": "Four wheel drive",
    "story": "A customer rally car that is easy to trust.",
    "gears": 5
  },
  "polo": {
    "maker": "Volkswagen",
    "name": "Polo WRC",
    "class": "Rally",
    "drive": "Four wheel drive",
    "story": "A short, sharp championship car.",
    "gears": 6
  },
  "mazda6": {
    "maker": "Mazda",
    "name": "Mazda6 2.3 5AT",
    "class": "Road",
    "drive": "Front wheel drive",
    "story": "A 2008 family saloon with an automatic gearbox.",
    "gears": 5
  },
  "polo2009": {
    "maker": "Volkswagen",
    "name": "Polo 1.4 Highline",
    "class": "Road",
    "drive": "Front wheel drive",
    "story": "A 2009 city car. Momentum is everything.",
    "gears": 6
  },
  "golf": {
    "maker": "Volkswagen",
    "name": "Golf GTI",
    "class": "Road",
    "drive": "Front wheel drive",
    "story": "The hot hatch that does everything.",
    "gears": 7
  },
  "comet": {
    "maker": "Pig Racers",
    "name": arcade ? cartoonRacerNames.comet : "Comet 36",
    "class": "Hero",
    "drive": "Rear wheel drive",
    "story": "The red racer of the pig team.",
    "gears": 6
  },
  "manta": {
    "maker": "Pig Racers",
    "name": arcade ? cartoonRacerNames.manta : "Manta 82",
    "class": "Hero",
    "drive": "Rear wheel drive",
    "story": "The blue jet of the pig team.",
    "gears": 7
  },
  ...(arcade ? {
    "rose": {"maker":"Pig Racers","name":cartoonRacerNames.rose,"class":"Hero","drive":"Rear wheel drive","story":"Quick and graceful, a bright star on the circuit.","gears":6},
    "ember": {"maker":"Pig Racers","name":cartoonRacerNames.ember,"class":"Hero","drive":"Rear wheel drive","story":"A fiery racer, built for bold moves.","gears":6},
    "abyss": {"maker":"Pig Racers","name":cartoonRacerNames.abyss,"class":"Hero","drive":"Rear wheel drive","story":"Sharp fins and a mysterious purple glow.","gears":6},
    "star": {"maker":"Pig Racers","name":cartoonRacerNames.star,"class":"Hero","drive":"Rear wheel drive","story":"Six wheels and a striking white silhouette.","gears":6},
  } : {}),
  "duck": {
    "maker": "Octane",
    "name": "Duck Kart",
    "class": "Silly",
    "drive": "Rear wheel drive",
    "story": "Formula speed in a rubber duck.",
    "gears": 8
  },
  "pelican": {
    "maker": "Octane",
    "name": "Pelican Sprint",
    "class": "Silly",
    "drive": "Pedal power",
    "story": arcade ? "A feathered speedster with a tailwind." : "A racing bicycle and a very fit bird.",
    "gears": 8
  }
};
export const nativeCars=modern?Object.fromEntries(modernCars.map(id=>[id,allCars[id]])):arcade?allCars:Object.fromEntries(
  realCars.filter(id=>Object.hasOwn(allCars,id)).map(id=>[id,allCars[id]])
);
export const nativeCourses={
  "lake": {
    "name": "Lakeside GP",
    "place": "Alpine lake",
    "surface": "Asphalt",
    "story": "Two cable-stayed bridges over clear water, below snow-topped mountains."
  },
  "cape": {
    "name": "Cape Zephyr",
    "place": "Atlantic coast",
    "surface": "Asphalt",
    "story": "Cliff roads, sea wind and a lighthouse on the point."
  },
  "blossom": {
    "name": "Blossom Pass",
    "place": "Spring hills",
    "surface": "Gravel",
    "story": "Four jumps through cherry trees in full bloom."
  },
  "orbit": {
    "name": "Orbital Run",
    "place": "Spaceport",
    "surface": "Asphalt",
    "story": "A night race between rockets and launch towers."
  },
  "forest": {
    "name": "Pine Ridge Rally",
    "place": "Pine forest",
    "surface": "Gravel",
    "story": "A narrow morning stage with three jumps."
  },
  "city": {
    "name": "Midnight Heights",
    "place": "Downtown",
    "surface": "Asphalt",
    "story": "Right-angle corners between glass towers."
  },
  "mesa": {
    "name": "Red Mesa Rally",
    "place": "Red desert",
    "surface": "Gravel",
    "story": "Five jumps in the last light of the canyon."
  },
  "alpine": {
    "name": "Alpine Pass",
    "place": "High mountains",
    "surface": "Snow",
    "story": "Nearly eight kilometres of packed snow, a viaduct and a village."
  },
  "neon": {
    "name": "Neon Loop",
    "place": "Neon district",
    "surface": "Asphalt",
    "story": "Three tunnels and a city that never turns off its lights."
  }
};
