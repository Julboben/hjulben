// @ts-check
// Menu art is drawn by the game's renderer from the trails themselves, a
// frame at a time, and kept until the rider or scenery changes; only the
// official and bonus trails' thumbnails come drawn ahead (see trailPreview in
// trails-screen.js).
import { lookKey } from '../cosmetics.js';
import { copyPreview } from '../scene-preview.js';
import { $, session, wornLook } from '../state.js';
import { drawLook } from './customizer.js';

// Room for the custom trails' cards plus a slot's worth of look swatches and avatars.
const PREVIEW_CACHE_SIZE = 96;

/** A cache key for a scene that shows the active rider. */
export function previewKey(...parts) {
  return sceneKey(...parts, lookKey(wornLook(session.look)));
}

/** A cache key for a scene, with the settings that change how it looks. */
export function sceneKey(...parts) {
  const { scenery, headlight } = session.preferences;
  return [...parts, scenery, headlight].join('|');
}

export function sceneOptions() {
  return {
    look: wornLook(session.look),
    full: session.preferences.scenery === 'full',
    headlights: session.preferences.headlight !== 'off'
  };
}

/**
 * @param {{ isOpen: () => boolean, openView: () => HTMLElement }} hooks
 *   whether the menu is on screen, and the screen it shows
 */
export function createMenuPreviews({ isOpen, openView }) {
  const previewCache = new Map();
  let previewQueue = [], previewFrame = 0;

  function renderPreview(key, render) {
    let image = previewCache.get(key);
    if (!image) {
      image = document.createElement('canvas');
      render(image);
      previewCache.set(key, image);
      if (previewCache.size > PREVIEW_CACHE_SIZE) previewCache.delete(previewCache.keys().next().value);
    }
    return image;
  }

  /** Paints a cached preview now, or queues it so menus open without a stall. */
  function paintPreview(target, key, render, { now = false } = {}) {
    previewQueue = previewQueue.filter(job => job.target !== target);
    if (now || previewCache.has(key)) { copyPreview(renderPreview(key, render), target); return; }
    previewQueue.push({ target, key, render });
    previewFrame ||= requestAnimationFrame(drainPreviews);
  }

  // A preview paints a frame, and only one shown on the open screen or about
  // to be scrolled into view. The first of a trail costs a good part of a
  // second, so previews nobody sees never hold up the frames of the moving
  // backdrop: they wait until their screen opens or scrolls near (see
  // paintShownPreviews and the scroll listener).
  const onScreen = job => {
    const box = job.target.getBoundingClientRect();
    return box.width > 0 && box.bottom > -innerHeight && box.top < 2 * innerHeight;
  };
  function discardDetachedPreviews() {
    previewQueue = previewQueue.filter(job => job.target.isConnected);
  }
  function drainPreviews() {
    previewFrame = 0;
    if (!isOpen()) { previewQueue = []; return; }
    discardDetachedPreviews();
    // A preview queued as the screen opens mustn't stall its slide. If the
    // slide is cancelled, check the screen that's open then instead.
    const slide = openView().getAnimations().find(animation =>
      animation instanceof CSSAnimation && animation.animationName === 'menu-view-in');
    if (slide) { slide.finished.then(paintShownPreviews, paintShownPreviews); return; }
    const job = previewQueue.find(onScreen);
    if (!job) return;
    previewQueue.splice(previewQueue.indexOf(job), 1);
    copyPreview(renderPreview(job.key, job.render), job.target);
    if (previewQueue.some(onScreen)) previewFrame = requestAnimationFrame(drainPreviews);
  }
  const paintShownPreviews = () => {
    if (previewQueue.length) previewFrame ||= requestAnimationFrame(drainPreviews);
  };

  /** A rider's head, as a round avatar for the rider list and leaderboard. */
  function riderAvatar(look) {
    const avatar = document.createElement('span');
    avatar.className = 'save-avatar';
    const portrait = document.createElement('canvas');
    portrait.setAttribute('aria-hidden', 'true');
    paintPreview(portrait, sceneKey('avatar', lookKey(look)), image => drawLook(image, look, 'head'));
    avatar.append(portrait);
    return avatar;
  }

  // Previews scrolled near paint (see drainPreviews); scrolling doesn't
  // bubble, so this listens on the way down for whatever scrolls the screen.
  $('menu-screen').addEventListener('scroll', paintShownPreviews, { capture: true, passive: true });

  return { paint: paintPreview, paintShown: paintShownPreviews, discardDetached: discardDetachedPreviews, riderAvatar };
}
