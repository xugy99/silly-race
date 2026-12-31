// Canonical shared Simulation/UE menu metadata. Generate native declarations with make catalog.
export const sharedCars=Object.freeze({
  "mclaren": {"maker":"McLaren","name":"F1 Concept","class":"Formula","drive":"Rear wheel drive","story":"Hybrid single seater with straight-line aero.","powerKw":735,"massKg":798,"topKmh":346,"gears":8,"simcade":true},
  "f1": {"maker":"Octane","name":"F1 Prototype","class":"Formula","drive":"Rear wheel drive","story":"The house test car, built for downforce.","powerKw":735,"massKg":798,"topKmh":346,"gears":8,"simcade":false},
  "ferrari": {"maker":"Ferrari","name":"GT","class":"Supercar","drive":"Rear wheel drive","story":"A mid-engined road car with race-track manners.","powerKw":610,"massKg":1570,"topKmh":331,"gears":8,"simcade":false},
  "puma": {"maker":"Ford","name":"Puma Rally1","class":"Rally","drive":"Four wheel drive","story":"A works rally car with long-travel suspension.","powerKw":235,"massKg":1260,"topKmh":212,"gears":5,"simcade":true},
  "skoda": {"maker":"Škoda","name":"Fabia R5","class":"Rally","drive":"Four wheel drive","story":"A customer rally car that is easy to trust.","powerKw":210,"massKg":1310,"topKmh":198,"gears":5,"simcade":true},
  "polo": {"maker":"Volkswagen","name":"Polo WRC","class":"Rally","drive":"Four wheel drive","story":"A short, sharp championship car.","powerKw":234,"massKg":1280,"topKmh":200,"gears":6,"simcade":true},
  "mazda6": {"maker":"Mazda","name":"Mazda6 2.3 5AT","class":"Road","drive":"Front wheel drive","story":"A 2008 family saloon with an automatic gearbox.","powerKw":120,"massKg":1430,"topKmh":201,"gears":5,"simcade":true},
  "polo2009": {"maker":"Volkswagen","name":"Polo 1.4 Highline","class":"Road","drive":"Front wheel drive","story":"A 2009 city car. Momentum is everything.","powerKw":63,"massKg":1168,"topKmh":172,"gears":6,"simcade":true},
  "golf": {"maker":"Volkswagen","name":"Golf GTI","class":"Road","drive":"Front wheel drive","story":"The hot hatch that does everything.","powerKw":180,"massKg":1430,"topKmh":250,"gears":7,"simcade":false},
  "comet": {"maker":"Pig Racers","name":"Comet 36","class":"Hero","drive":"Rear wheel drive","story":"The red racer of the pig team.","powerKw":328,"massKg":690,"topKmh":295,"gears":6,"simcade":false},
  "manta": {"maker":"Pig Racers","name":"Manta 82","class":"Hero","drive":"Rear wheel drive","story":"The blue jet of the pig team.","powerKw":410,"massKg":810,"topKmh":317,"gears":7,"simcade":false},
  "duck": {"maker":"Octane","name":"Duck Kart","class":"Silly","drive":"Rear wheel drive","story":"Formula speed in a rubber duck.","powerKw":735,"massKg":798,"topKmh":346,"gears":8,"simcade":false},
  "pelican": {"maker":"Octane","name":"Pelican Sprint","class":"Silly","drive":"Pedal power","story":"A racing bicycle and a very fit bird.","powerKw":61,"massKg":157,"topKmh":331,"gears":8,"simcade":false},
});

export const sharedCourses=Object.freeze({
  "lake": {"name":"Lakeside GP","place":"Alpine lake","surface":"Asphalt","story":"Two cable-stayed bridges over clear water, below snow-topped mountains.","night":false},
  "cape": {"name":"Cape Zephyr","place":"Atlantic coast","surface":"Asphalt","story":"Cliff roads, sea wind and a lighthouse on the point.","night":false},
  "blossom": {"name":"Blossom Pass","place":"Spring hills","surface":"Gravel","story":"Four jumps through cherry trees in full bloom.","night":false},
  "orbit": {"name":"Orbital Run","place":"Spaceport","surface":"Asphalt","story":"A night race between rockets and launch towers.","night":true},
  "forest": {"name":"Pine Ridge Rally","place":"Pine forest","surface":"Gravel","story":"A narrow morning stage with three jumps.","night":false},
  "city": {"name":"Midnight Heights","place":"Downtown","surface":"Asphalt","story":"Right-angle corners between glass towers.","night":true},
  "mesa": {"name":"Red Mesa Rally","place":"Red desert","surface":"Gravel","story":"Five jumps in the last light of the canyon.","night":false},
  "alpine": {"name":"Alpine Pass","place":"High mountains","surface":"Snow","story":"Nearly eight kilometres of packed snow, a viaduct and a village.","night":false},
  "neon": {"name":"Neon Loop","place":"Neon district","surface":"Asphalt","story":"Three tunnels and a city that never turns off its lights.","night":true},
});
