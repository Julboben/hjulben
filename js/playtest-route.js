// @ts-check
// The editor reads the last run from its same-origin game frame before closing it.
import { STEP } from './config.js';
import { createCamera, gameViewport } from './camera.js';
import { ART_PIXEL } from './drawing-tools.js';

export const PLAYTEST_ROUTE_GLOBAL = 'hjulbenPlaytestRoute';

/** Sample at 30 Hz, keeping turns, contact changes and the final step. */
export function recordRoute(points, ride, rideFocus) {
  if (ride.elapsedSteps === 1) points.length = 0;
  const grounded = ride.rear.grounded || ride.front.grounded;
  const last = points.at(-1);
  if (last && ride.steps - last.step < Math.round(1 / (30 * STEP)) &&
      grounded === last.grounded && ride.facing === last.facing && ride.status === 'running') return;
  const focus = rideFocus(ride);
  points.push({
    step: ride.steps,
    time: ride.elapsed,
    facing: ride.facing,
    focus: { x: focus.x, y: focus.y },
    x: (ride.rear.x + ride.front.x) / 2,
    y: (ride.rear.y + ride.front.y) / 2,
    grounded,
    crashed: ride.status === 'crashed',
  });
}

// Follow in time order once per screen choice. Scrubbing backwards then has
// exactly the same camera lag through turns as moving forwards.
export function routeFrames(points, w, h, fallY) {
  const camera = createCamera();
  const { width, height, pixelScale } = gameViewport(w, h, 2);
  const scale = pixelScale / ART_PIXEL;
  return points.map(({ focus, facing, step }, index) => {
    const dt = index ? (step - points[index - 1].step) * STEP : 0;
    camera.follow(focus, { facing, loose: false, width, height, dt, fallY });
    return {
      left: Math.round(camera.x * scale) / scale,
      top: Math.round(camera.y * scale) / scale,
      width, height,
    };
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
