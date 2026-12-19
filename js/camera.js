// @ts-check
import { clamp, lerp } from './config.js';
import { ART_PIXEL } from './drawing-tools.js';

/** Size the game's view in whole art pixels, including for the editor's screen presets. */
export function gameViewport(width, height, dpr) {
  const worldScale = clamp(width / 760, 1, 1.45);
  const targetWidth = Math.max(320, width / worldScale);
  const targetHeight = Math.max(340, height / worldScale);
  const deviceWidth = Math.round(width * dpr);
  const deviceHeight = Math.round(height * dpr);
  const pixelScale = Math.max(1, Math.min(
    Math.floor(deviceWidth / (targetWidth / ART_PIXEL)),
    Math.floor(deviceHeight / (targetHeight / ART_PIXEL)),
  ));
  return {
    deviceWidth, deviceHeight, pixelScale,
    width: Math.ceil(deviceWidth / pixelScale) * ART_PIXEL,
    height: Math.ceil(deviceHeight / pixelScale) * ART_PIXEL,
  };
}

export function createCamera() {
  const camera = {
    x: 0, y: 0,
    shake: 0, shakeTime: 0, snap: true,
    reset() { camera.x = 0; camera.y = 0; camera.shake = 0; camera.snap = true; },
    /** Adds screen shake in world units; it decays on its own. */
    kick(amount) { camera.shake = Math.min(10, Math.max(camera.shake, amount)); },
    /**
     * @param {{ x: number, y: number }} focus
     * Trails have no height limit: the view rises as far as the rider climbs,
     * and only stops sinking a little below `fallY`, where the bike is lost.
     * Sideways it follows the rider both ways, since a finish may be on either side.
     * @param {{ facing: number, loose: boolean, width: number, height: number, dt: number, fallY: number }} options
     */
    follow(focus, { facing, loose, width, height, dt, fallY }) {
      const lead = clamp(width * .3, 95, width / 2);
      const targetX = loose ? focus.x - width / 2 : focus.x - (facing > 0 ? lead : width - lead);
      const targetY = Math.min(focus.y - height * .67, fallY + (loose ? 440 : 40) - height);
      const smoothing = camera.snap ? 1 : 1 - Math.exp(-8 * dt);
      camera.snap = false;
      camera.x = lerp(camera.x, targetX, smoothing);
      camera.y = lerp(camera.y, targetY, smoothing);
      camera.shakeTime += dt;
      camera.shake = Math.max(0, camera.shake - dt * 28);
    },
    /** The camera position with shake applied. */
    view() {
      let x = camera.x, y = camera.y;
      if (camera.shake > .5) {
        x += Math.sin(camera.shakeTime * 71) * camera.shake;
        y += Math.cos(camera.shakeTime * 53) * camera.shake * .7;
      }
      return { x, y };
    }
  };
  return camera;
}
