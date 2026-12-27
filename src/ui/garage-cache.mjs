// Retain the expensive, already fitted Polo preview between course visits.
// No prefetch and no extra cache slot; all entries are released at race start.
export function trimGarageCache(cache,current,owns,release){
  for(const [key,car] of cache){
    if(cache.size<=3)break;
    if(car.ready||car===current||owns(car)||key==='polo2009')continue;
    cache.delete(key);release(car);
  }
}
