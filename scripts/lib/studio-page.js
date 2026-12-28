// The browser half of scripts/lib/studio.mjs, run in the game's page before any
// of the game's own code. It takes over everything the page tells time by, so
// time only passes when the studio says so: a frame can take as long as it
// needs to be captured, and the film still runs smoothly. Sound is made the
// same way, into an offline audio context that is rendered exactly as far as
// the clock has come. It also holds the controls, through a gamepad only the
// page can see, so a saved run is ridden step by step as it was.
(() => {
  // `hjulbenStudioSetup` is set by the studio: the date to pretend it is, the
  // seed for Math.random, and how much sound there can be, in seconds.
  const { date, seed, soundSeconds } = window.hjulbenStudioSetup;
  const SAMPLE_RATE = 48000;
  const RealDate = Date;
  const realTimeout = window.setTimeout.bind(window);
  let now = 0;

  // --- The clock -------------------------------------------------------------

  performance.now = () => now;
  window.Date = class extends RealDate {
    constructor(...args) {
      if (args.length) super(...args);
      else super(date + now);
    }
    static now() { return date + now; }
  };

  let nextId = 1;
  /** @type {Map<number, { at: number, every: number | null, run: () => void }>} */
  const timers = new Map();
  const addTimer = (callback, delay, every, args) => {
    const id = nextId++;
    timers.set(id, { at: now + Math.max(0, Number(delay) || 0), every, run: () => callback(...args) });
    return id;
  };
  window.setTimeout = (callback, delay, ...args) => addTimer(callback, delay, null, args);
  window.setInterval = (callback, delay, ...args) => addTimer(callback, delay, Math.max(1, Number(delay) || 0), args);
  window.clearTimeout = window.clearInterval = id => { timers.delete(id); };

  /** @type {Map<number, (now: number) => void>} */
  let frames = new Map();
  window.requestAnimationFrame = callback => {
    const id = nextId++;
    frames.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = id => { frames.delete(id); };

  function runTimers() {
    // Only those that were waiting: one set by another waits for the next frame.
    const due = [...timers].filter(([, timer]) => timer.at <= now).sort(([, a], [, b]) => a.at - b.at);
    for (const [id, timer] of due) {
      if (!timers.has(id)) continue;
      if (timer.every === null) timers.delete(id);
      else timer.at = now + timer.every;
      timer.run();
    }
  }

  // CSS animations and transitions keep the browser's own time, so each is
  // paused as it appears and moved along by hand.
  /** @type {WeakMap<Animation, number>} */
  const animations = new WeakMap();
  function moveAnimations() {
    for (const animation of document.getAnimations()) {
      if (animation.timeline !== document.timeline) continue;
      if (!animations.has(animation)) {
        animation.pause();
        animations.set(animation, now - Number(animation.currentTime ?? 0));
      }
      const time = now - animations.get(animation);
      if (time >= Number(animation.effect.getComputedTiming().endTime)) animation.finish();
      else animation.currentTime = time;
    }
  }

  // --- Chance ----------------------------------------------------------------

  // The same film every time (mulberry32). While a ride is loaded, `fixed`
  // answers instead, which gives the ride the seed of the run to be ridden.
  let random = seed, fixed = null;
  Math.random = () => {
    if (fixed !== null) return fixed;
    random = (random + 0x6d2b79f5) | 0;
    let t = Math.imul(random ^ (random >>> 15), 1 | random);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // --- Sound -----------------------------------------------------------------

  /** The page's one audio context, and when it was made. */
  let sound = null;
  window.AudioContext = function () {
    const context = new OfflineAudioContext(2, soundSeconds * SAMPLE_RATE, SAMPLE_RATE);
    const suspend = context.suspend.bind(context), resume = context.resume.bind(context);
    // To the game it is an ordinary context that is always playing.
    Object.defineProperty(context, 'state', { get: () => 'running' });
    context.suspend = context.resume = async () => {};
    sound = { context, resume, suspend, from: now, held: suspend(0), rendered: null };
    sound.rendered = context.startRendering();
    return context;
  };

  /** Renders the sound up to the clock, where the game is heard again. */
  async function moveSound() {
    if (!sound) return;
    const until = (now - sound.from) / 1000;
    await sound.held;
    // A context only stops between blocks of samples, so a very short step may not move it.
    if (until * SAMPLE_RATE - sound.context.currentTime * SAMPLE_RATE < 128) return;
    sound.held = sound.suspend(until);
    sound.resume();
    await sound.held;
  }

  // --- The controls ------------------------------------------------------------

  // The game's own dead zones, undone, so it reads exactly the run's lean and
  // pressures (see pollGamepad and buttonPressure in js/input.js).
  const STICK_DEADZONE = 0.25, GAS_DEADZONE = 0.05, BRAKE_DEADZONE = 0.15;
  const GAS = 7, BRAKE = 6, TURN = 1;
  const stickFor = lean => (lean ? Math.sign(lean) * (STICK_DEADZONE + Math.abs(lean) * (1 - STICK_DEADZONE)) : 0);
  const gasFor = pressure => (pressure ? GAS_DEADZONE + pressure ** (1 / 1.5) * (1 - GAS_DEADZONE) : 0);
  const brakeFor = pressure => (pressure ? BRAKE_DEADZONE + pressure * (1 - BRAKE_DEADZONE) : 0);
  const pad = { id: 'Studio', index: 0, connected: true, mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
  /** The run being ridden, one input per step, the game's session, which holds the ride, and the most steps a frame takes. */
  let run = null, session = null, stepsAFrame = 1;
  navigator.getGamepads = () => {
    if (!run) return [];
    const input = run[session.ride.steps];
    const set = (index, value) => { pad.buttons[index] = { pressed: value > 0, value }; };
    pad.axes[0] = stickFor(input?.leanInput ?? 0);
    set(GAS, gasFor(input?.accelerating ?? 0));
    set(BRAKE, brakeFor(input?.braking ?? 0));
    set(TURN, input && session.ride.status === 'running' && input.facing !== session.ride.facing ? 1 : 0);
    return [pad];
  };

  // --- What the studio calls -----------------------------------------------------

  window.hjulbenStudio = {
    /** Lets `ms` pass, in one frame of the page. */
    async tick(ms) {
      now += ms;
      runTimers();
      const due = frames;
      frames = new Map();
      for (const callback of due.values()) callback(now);
      moveAnimations();
      await moveSound();
    },
    /** Lets `ms` pass in frames of `each`. */
    async pass(ms, each) {
      const count = Math.round(ms / each);
      for (let frame = 0; frame < count; frame++) await this.tick(each);
    },
    /** Lets the browser finish what doesn't go by the clock: modules, images and workers. */
    settle: () => new Promise(resolve => { realTimeout(resolve, 0); }),
    fixRandom(value) { fixed = value; },
    /** Rides `inputs`, as decodeInputs gives them, from the ride's first step on, or gives up the controls with null. */
    async ride(inputs) {
      ({ session } = await import('/js/state.js'));
      stepsAFrame = (await import('/js/config.js')).MAX_STEPS_PER_FRAME;
      run = inputs;
    },
    /**
     * Rides on to `step` without a film, in as few frames as will do: the game
     * takes a frame's steps with one input, so a frame ends where the run's changes.
     * A ride that is won takes no more steps, so it ends there.
     */
    async rideTo(step, stepMs) {
      while (session.ride.steps < step && session.state !== 'won') {
        const from = session.ride.steps;
        let count = 1;
        while (count < stepsAFrame && from + count < step && run[from + count] === run[from]) count++;
        await this.tick(count * stepMs);
      }
    },
    /** How far the sound has come, in seconds, to find a moment in it again. */
    get soundTime() { return sound ? sound.context.currentTime : null; },
    /**
     * The sound of a film, as interleaved 16-bit samples in base64. Each of
     * `spans` is a stretch of the sound and how long it lasts in the film: in
     * slow motion it is stretched out, and sounds as deep as it is slow.
     * @param {{ from: number, to: number, seconds: number }[]} spans
     */
    async takeSound(spans) {
      await sound.held;
      sound.resume();
      const buffer = await sound.rendered;
      const sides = [buffer.getChannelData(0), buffer.getChannelData(1)];
      const total = Math.round(spans.reduce((sum, span) => sum + span.seconds, 0) * SAMPLE_RATE);
      const samples = new Int16Array(total * 2);
      let begun = 0;
      for (const { from, to, seconds } of spans) {
        const first = Math.round(begun * SAMPLE_RATE), end = Math.min(total, Math.round((begun + seconds) * SAMPLE_RATE));
        begun += seconds;
        for (let index = first; index < end; index++) {
          const at = (from + (to - from) * (index - first) / (end - first)) * SAMPLE_RATE, whole = Math.floor(at);
          sides.forEach((side, channel) => {
            const value = (side[whole] ?? 0) * (1 - at + whole) + (side[whole + 1] ?? 0) * (at - whole);
            samples[index * 2 + channel] = Math.max(-1, Math.min(1, value)) * 32767;
          });
        }
      }
      return new Uint8Array(samples.buffer).toBase64();
    },
  };
})();
