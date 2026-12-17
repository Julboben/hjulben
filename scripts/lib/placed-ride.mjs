// A ride that begins anywhere on a trail, already moving: how
// scripts/playtest.mjs probes one spot, and how scripts/render-trail.mjs, in
// Node and in the browser, rides such a probe again to show it.
import { STEP } from '../../js/config.js';
import { createRide } from '../../js/ride.js';

/** @param {{ seed?: number, start?: { x: number, y: number | null, facing: number }, speed?: number }} [from] the trail's own start unless given */
export function placedRide(trail, { seed = 1, start = trail.start, speed = 0 } = {}) {
  const ride = createRide(trail, { seed, start });
  // Verlet: a point's speed is where it is less where it was a step ago.
  if (speed) for (const point of ride.vehicle.bikePoints) point.ox = point.x - speed * start.facing * STEP;
  return ride;
}
