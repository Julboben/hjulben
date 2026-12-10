// A temporary readout for the black band under the menu in the iPhone's
// home-screen app: it shows what the browser reports for the window, the
// screen, the viewport units and the safe-area insets, and outlines a fixed,
// full-window box in red, so a screenshot tells which of them stops short.
// It shows only in the installed app. Remove it once the band is fixed.

const installed = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
  || navigator.standalone === true;

if (installed) {
  // Each box measures one length the stylesheet can use.
  const lengths = {
    '100vh': 'height: 100vh',
    '100dvh': 'height: 100dvh',
    '100svh': 'height: 100svh',
    '100lvh': 'height: 100lvh',
    'inset top': 'height: env(safe-area-inset-top, 0px)',
    'inset bottom': 'height: env(safe-area-inset-bottom, 0px)',
  };
  const probes = Object.entries(lengths).map(([name, css]) => {
    const box = document.createElement('div');
    box.style.cssText = `position: absolute; top: 0; left: -10px; width: 1px; visibility: hidden; ${css}`;
    document.body.append(box);
    return [name, box];
  });

  const frame = document.createElement('div');
  frame.style.cssText = 'position: fixed; inset: 0; z-index: 2147483646; border: 3px solid red; pointer-events: none;';
  const panel = document.createElement('pre');
  panel.style.cssText = 'position: fixed; z-index: 2147483647; top: 40%; left: 12px; right: 12px; margin: 0; padding: 8px;'
    + ' background: rgba(0, 0, 0, 0.85); color: #0f0; font: 12px/1.35 ui-monospace, monospace; pointer-events: none; white-space: pre-wrap;';
  document.body.append(frame, panel);

  const px = value => `${Math.round(value * 10) / 10}`;
  const rect = selector => {
    const element = document.querySelector(selector);
    if (!element) return 'none';
    const box = element.getBoundingClientRect();
    return `top ${px(box.top)} bottom ${px(box.bottom)} h ${px(box.height)}`;
  };

  const update = () => {
    const viewport = window.visualViewport;
    panel.textContent = [
      `display-mode standalone ${matchMedia('(display-mode: standalone)').matches}, fullscreen ${matchMedia('(display-mode: fullscreen)').matches}`,
      `screen ${screen.width} x ${screen.height}, dpr ${devicePixelRatio}`,
      `inner ${innerWidth} x ${innerHeight}`,
      `html client ${document.documentElement.clientWidth} x ${document.documentElement.clientHeight}`,
      `visualViewport ${viewport ? `${px(viewport.width)} x ${px(viewport.height)}, top ${px(viewport.offsetTop)}` : 'none'}`,
      ...probes.map(([name, box]) => `${name} ${px(box.getBoundingClientRect().height)}`),
      `red frame ${rect('body > div[style*="red"]')}`,
      `body ${rect('body')}`,
      `.game ${rect('.game')}`,
      `menu ${rect('#menu-screen')}`,
      `scroll y ${px(scrollY)}, page height ${document.documentElement.scrollHeight}`,
      navigator.userAgent.replace(/^.*?\(/, '(').replace(/\).*$/, ')'),
    ].join('\n');
  };
  update();
  for (const event of ['resize', 'scroll', 'orientationchange']) addEventListener(event, update);
  window.visualViewport?.addEventListener('resize', update);
  // The menu settles after the trails load, so read again for a few seconds.
  let reads = 0;
  const timer = setInterval(() => {
    update();
    if (++reads >= 10) clearInterval(timer);
  }, 500);
}
