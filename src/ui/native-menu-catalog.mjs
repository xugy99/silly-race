import {arcade,modern,modernCars,realCars} from '../edition.mjs';
import {cartoonRacerNames} from '../vehicles/cartoon-names.mjs';
import {sharedCars,sharedCourses} from '../../assets/catalog/menu.mjs';

const allCars=Object.fromEntries(Object.entries(sharedCars).map(([id,{maker,name,class:category,drive,story,gears}])=>[id,{maker,name,class:category,drive,story,gears}]));
if(arcade){
  for(const id of ['comet','manta'])allCars[id].name=cartoonRacerNames[id];
  allCars.pelican.story='A feathered speedster with a tailwind.';
  Object.assign(allCars,{
    "rose": {"maker":"Pig Racers","name":cartoonRacerNames.rose,"class":"Hero","drive":"Rear wheel drive","story":"Quick and graceful, a bright star on the circuit.","gears":6},
    "ember": {"maker":"Pig Racers","name":cartoonRacerNames.ember,"class":"Hero","drive":"Rear wheel drive","story":"A fiery racer, built for bold moves.","gears":6},
    "abyss": {"maker":"Pig Racers","name":cartoonRacerNames.abyss,"class":"Hero","drive":"Rear wheel drive","story":"Sharp fins and a mysterious purple glow.","gears":6},
    "star": {"maker":"Pig Racers","name":cartoonRacerNames.star,"class":"Hero","drive":"Rear wheel drive","story":"Six wheels and a striking white silhouette.","gears":6},
  });
}
export const nativeCars=modern?Object.fromEntries(modernCars.map(id=>[id,allCars[id]])):arcade?allCars:Object.fromEntries(
  realCars.filter(id=>Object.hasOwn(allCars,id)).map(id=>[id,allCars[id]])
);
export const nativeCourses=Object.fromEntries(Object.entries(sharedCourses).map(([id,{name,place,surface,story}])=>[id,{name,place,surface,story}]));
