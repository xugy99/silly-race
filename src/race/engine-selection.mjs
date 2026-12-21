/** The developer switch supports solo and mixed races on the two courses
 * with physical road, terrain and barrier geometry. */
export function selectPhysicsEngine(request, kind, courseKey) {
  const supportedCourse=courseKey==='lake'||courseKey==='alpine';
  return request === 'simcade' && supportedCourse && (kind === 'mclaren' || kind === 'puma') ? 'simcade' : 'arcade';
}
