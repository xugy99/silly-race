/**
 * @fileoverview Analytic ground raycaster helper for headless/greybox physics tests.
 */

export function createAnalyticPlaneRaycaster({
  groundY = 0,
  surfaceResolver = 'asphalt_dry'
} = {}) {
  return function analyticRaycast(origin, direction, maxDist) {
    if (Math.abs(direction.y) < 1e-6) return null;
    const t = (groundY - origin.y) / direction.y;
    if (t < 0 || t > maxDist) return null;

    const px = origin.x + direction.x * t;
    const pz = origin.z + direction.z * t;
    const surfaceId = typeof surfaceResolver === 'function'
      ? surfaceResolver(px, pz)
      : surfaceResolver;

    return {
      hit: true,
      distance: t,
      point: { x: px, y: groundY, z: pz },
      normal: { x: 0, y: 1, z: 0 },
      surfaceId
    };
  };
}
