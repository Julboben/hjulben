// @ts-check
// The editor reads the last ride from its same-origin game frame before closing it.
import { RADIUS, STEP } from './config.js';
import { createCamera, gameViewport } from './camera.js';
import { ART_PIXEL } from './drawing-tools.js';
import { bikeSpeed } from './ride.js';

/** Holds the route's `points`, and the `seed`, `startStep` and `inputs` that ride it again. */
export const PLAYTEST_RIDE_GLOBAL = 'hjulbenPlaytestRide';

/** Shorter losses of contact are bumps in the ground rather than jumps, in seconds. */
const SHORTEST_JUMP = 0.2;
/** Wheels that touch down within this of each other landed together, in seconds. */
const TOGETHER = 0.05;

const airborne = ({ rear, front }) => !rear.grounded && !front.grounded;

/** Sample at 30 Hz, keeping turns, either wheel's contact changes and the final step. */
export function recordRoute(points, ride, rideFocus) {
  if (ride.elapsedSteps === 1) points.length = 0;
  const rear = { x: ride.rear.x, y: ride.rear.y, grounded: ride.rear.grounded };
  const front = { x: ride.front.x, y: ride.front.y, grounded: ride.front.grounded };
  const last = points.at(-1);
  if (last && ride.steps - last.step < Math.round(1 / (30 * STEP)) &&
      rear.grounded === last.rear.grounded && front.grounded === last.front.grounded &&
      ride.facing === last.facing && ride.status === 'running') return;
  const focus = rideFocus(ride);
  points.push({
    step: ride.steps,
    time: ride.elapsed,
    facing: ride.facing,
    focus: { x: focus.x, y: focus.y },
    x: (rear.x + front.x) / 2,
    y: (rear.y + front.y) / 2,
    rear,
    front,
    speed: Math.round(Math.abs(bikeSpeed(ride))),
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

/** Which wheel the landing at `index` was on. */
function landedOn(points, index) {
  let rear = false, front = false;
  for (const point of points.slice(index)) {
    if ((point.step - points[index].step) * STEP > TOGETHER) break;
    rear ||= point.rear.grounded;
    front ||= point.front.grounded;
  }
  return rear && front ? 'both wheels' : front ? 'front wheel' : 'rear wheel';
}

/**
 * The jumps' takeoffs, peaks and landings, and the crash, each at a point of
 * the route. `detail` belongs beside the label, and `size` on a line of its own.
 * Brief losses of contact on rough ground and starts already in the air are ignored.
 */
export function routeMarkers(points) {
  const markers = [];
  let takeoff = null;
  for (const [index, point] of points.entries()) {
    if (!airborne(point) || point.crashed) {
      const seconds = takeoff === null ? 0 : (point.step - points[takeoff].step) * STEP;
      if (seconds >= SHORTEST_JUMP) {
        const from = points[takeoff];
        markers.push({ point: from, label: 'Takeoff', detail: `speed ${from.speed}` });
        const peak = points.slice(takeoff, index).reduce((best, other) => other.y < best.y ? other : best);
        // A drop has no peak, and one this low would only sit on top of the takeoff.
        if (from.y - peak.y > RADIUS) markers.push({ point: peak, label: 'Peak', detail: `${Math.round(from.y - peak.y)} up` });
        if (!point.crashed) {
          const across = Math.round(Math.abs(point.x - from.x));
          markers.push({ point, label: 'Landing', detail: landedOn(points, index), size: `${across} across · ${seconds.toFixed(1)} s` });
        }
      }
      if (point.crashed) markers.push({ point, label: 'Crash' });
      takeoff = null;
    } else if (index && !airborne(points[index - 1])) takeoff = index;
  }
  return markers;
}
