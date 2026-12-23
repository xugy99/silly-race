// The opening only waits briefly for the second reel. Slow or
// backgrounded browsers must not turn a ready opening into a black screen.
export const openingLoadTimeout=60000;
export const openingWarmupBudget=1500;
export function waitForOpeningWarmup(ready,started,now){
  return !ready&&now-started<openingWarmupBudget;
}
export function excludeHiddenTime(started,hiddenAt,now){
  return started+Math.max(0,now-Math.max(started,hiddenAt));
}
