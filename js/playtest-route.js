// The editor reads the last run from its same-origin game frame before closing it.
import { STEP } from './config.js';

export const PLAYTEST_ROUTE_GLOBAL = 'hjulbenPlaytestRoute';

/** Sample the wheel midpoint at 30 Hz, keeping contact changes and the final step. */
export function recordRoute(points, ride) {
  if (!ride.started) return;
  if (ride.elapsedSteps === 1) points.length = 0;
  const grounded = ride.rear.grounded || ride.front.grounded;
  const last = points.at(-1);
  if (last && ride.steps - last.step < Math.round(1 / (30 * STEP)) &&
      grounded === last.grounded && ride.status === 'running') return;
  points.push({
    step: ride.steps,
    x: (ride.rear.x + ride.front.x) / 2,
    y: (ride.rear.y + ride.front.y) / 2,
    grounded,
    crashed: ride.status === 'crashed',
  });
}

/** Ignore brief losses of contact on rough ground and starts already in the air. */
export function routeMarkers(points) {
  const markers = [];
  let takeoff = null;
  for (const [index, point] of points.entries()) {
    if (point.grounded || point.crashed) {
      if (takeoff && (point.step - takeoff.step) * STEP >= 0.2) {
        markers.push({ x: takeoff.x, y: takeoff.y, label: 'Takeoff' });
        if (!point.crashed) markers.push({ x: point.x, y: point.y, label: 'Landing' });
      }
      if (point.crashed) markers.push({ x: point.x, y: point.y, label: 'Crash' });
      takeoff = null;
    } else if (points[index - 1]?.grounded) takeoff = point;
  }
  return markers;
}
