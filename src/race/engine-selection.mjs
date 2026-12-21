/** The developer switch enables driving modes on the supported SDK cars and courses. */
export function supportsDrivingModes(request, kind, courseKey) {
  const supportedCourse=courseKey==='lake'||courseKey==='alpine';
  return request==='simcade'&&supportedCourse&&(kind==='mclaren'||kind==='puma');
}
export function selectPhysicsEngine(request, kind, courseKey, mode='sport') {
  return supportsDrivingModes(request,kind,courseKey)&&mode!=='fun'?'simcade':'arcade';
}
