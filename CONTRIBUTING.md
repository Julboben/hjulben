# Contributing to Hjulben

Notes for working on the game: setting up, testing, the code layout, conventions, the online backend and releasing. What the game is and how to play it are in the [README](README.md).

## Setup

Development needs Node.js 26 (the version CI uses) and npm. The game itself has no build step; npm packages are only used by the scripts and the Netlify functions. Run `npm ci`, then `npm run dev` to play and edit trails locally (see [Running locally](README.md#running-locally)).

## Project structure

```text
.
├── index.html          # Game markup and module entry point
├── css/
│   ├── tokens.css      # Shared design tokens and the pixel font
│   ├── game/           # The game and its menu, a stylesheet for each screen
│   ├── editor.css      # Visual trail editor presentation
│   ├── loader.css      # The start-up screen of the game and the editor
│   └── icons.css       # Generated pixel icons (from icons/pixel-icons.mjs)
├── icons/
│   └── pixel-icons.mjs # Every UI icon and the logo, drawn as ASCII pixel art
├── design/             # Design drafts and the README screenshot (not deployed)
├── social-preview.png  # The picture a shared link to the game shows
├── trails/
│   ├── official/       # Shipped career trails
│   ├── bonus/          # Shipped extra trails outside the career, unlocked by progress
│   ├── custom/         # Locally authored standalone trails (git-ignored)
│   ├── thumbnails/     # Generated thumbnails of the official and bonus trails, and what they were drawn from
│   ├── catalog.json    # Generated index of official and bonus trails, with their hashes and thumbnails
│   └── custom-catalog.json # Generated local index of custom trails (git-ignored)
├── netlify/            # Serverless API: passkey accounts, cloud saves, verified leaderboard
├── scripts/            # Catalog generator, dev server, tests, and replay recorder
├── tests/replays/      # One recorded replay per official trail, named by its id (regression fixtures)
│   └── human/          # Human runs for trails the bot can't finish by itself
├── js/
│   ├── main.js         # Entry point and service worker registration
│   ├── game.js         # State machine, fixed-step loop, and event handling
│   ├── game-display.js # Fullscreen, orientation and wake locks
│   ├── ride-playback.js # Replays, ghost races and challenge links
│   ├── replay-run.js   # The run a replay shows, kept to go to any moment of it; ui/replay-controls.js works it
│   ├── ride-recovery.js # Retry transitions and going back mid-ride
│   ├── ride-rewards.js # Achievements, gear, bonus unlocks and nisse finds
│   ├── ride.js         # DOM-free ride simulation: rider probes, spikes, apples, goal, crash
│   ├── rewind.js       # Keeps a run to rewind on restart, and its speed
│   ├── ragdoll.js      # Jointed post-crash rider ragdoll
│   ├── wreck.js        # What a hard crash breaks off the bike, up to its wheels
│   ├── det-math.js     # Deterministic sin/cos/atan2/exp/log, identical in every JS engine
│   ├── render.js       # Canvas rendering of the world, bike, ghost, and effects
│   ├── prop-index.js   # Scenery layers, culling bounds, shadows and glow sources
│   ├── scenery.js      # Prop reactions and rider interactions for each run
│   ├── weather-render.js # Rain, snow, ash, gusts, fog haze and lightning
│   ├── lighting.js     # Light map: baked ambient light plus moving lights, multiplied over the scene
│   ├── water.js        # Water bodies: their level, how they slow and wipe out a rider, and the drawn surface
│   ├── waterfall.js    # Where water and lava pour, and the falls and streams they make
│   ├── lava.js         # What lava and its fireballs do to a rider
│   ├── lava-art.js     # How lava looks, and the light it gives off
│   ├── fireballs.js    # The beat of the fireballs lava throws, and how they fly
│   ├── fireball-art.js # How a fireball looks, from the swell to the splash
│   ├── reflections.js  # Lights mirrored in water after dark
│   ├── light-field.js  # DOM-free ambient light bake from the terrain
│   ├── camera.js       # Camera follow and screen shake
│   ├── effects.js      # Particles, skid marks, and weather
│   ├── fps-meter.js    # Frame-rate readout for ?debug=1
│   ├── debug-hud.js    # On-screen ride readout for ?debug=1
│   ├── input.js        # Keyboard, touch and gamepad input; ui/key-bindings.js handles remapping
│   ├── state.js        # Shared session state and preferences
│   ├── unlocks.js      # Every unlock rule for bonus trails and rider items (a rule can ask for an achievement)
│   ├── easter-eggs.js  # Easter eggs for riders who open their dev tools (spoilers)
│   ├── holidays.js     # The holidays the title dresses up for (Christmas time, New Year, Easter, Grundlovsdag), Easter's looks on the trails, and when a finish wins the nissehue or the eggshell
│   ├── ui/             # Dashboard menu and in-game overlay/results
│   ├── vehicle-physics.js # Wheel, suspension, and chassis simulation
│   ├── physics.js      # Reusable bike-constraint physics helpers
│   ├── physics-debug.js # Opt-in physics tracing and console export
│   ├── editor/         # Trail editor modules (main.js is the entry, state.js the shared state)
│   │   ├── input.js        # Canvas gestures; drag.js moves and snaps selections, shortcuts.js handles commands
│   │   ├── follow-ride.js  # Playtest route and timeline; preview.js edits the trail list thumbnail
│   │   ├── inspector.js    # Selection fields and validation; trail-fields.js handles trail settings
│   │   ├── history.js      # editTrail for one undoable change, snapshots for multi-step gestures
│   │   └── render.js       # Canvas drawing; overlays.js draws highlights, frames and guides
│   ├── trail-schema.js # Trail defaults, normalization, and validation
│   ├── audio.js        # Procedural Web Audio effects
│   ├── music.js        # Procedural chiptune music, a mood per world and a tune per trail
│   ├── config.js       # Shared constants and math helpers
│   ├── drawing-tools.js # Canvas primitives, pixel lettering and colour helpers
│   ├── drawing.js      # The art shared by the game and the editor: apples, the finish, spikes, water and the backdrop
│   ├── prop-art.js     # How each prop is drawn (PROP_ART), and its lights after dark
│   ├── scene-palette.js # Sky, backdrop, fog and sunlight
│   ├── prop-rules.js   # Prop categories, rotation and sign layout
│   ├── prop-placement.js # Terrain fitting, movement paths and spans
│   ├── prop-sprites.js # Sprite definitions and caches
│   ├── painted-props.js # Paint clipped to terrain and back walls
│   ├── bike-art.js     # Bikes, riders and loose parts during crashes
│   ├── rider-head.js   # Faces, hair, helmets and headwear
│   ├── rider-outfits.js # Outfit styles shared by riding and crashed riders
│   ├── backdrop-layers.js # Distant landscape silhouettes and scenery for each backdrop
│   ├── trails.js       # Terrain materials and generated-catalog loader
│   ├── storage.js      # Preferences, progression, and best times
│   ├── cosmetics.js    # DOM-free catalog of rider looks (gender, skin, hair, helmet, outfit, bike, and their colours)
│   ├── account.js      # Passkey sign-up/login and cloud save sync
│   ├── notifications.js # The log behind the dashboard's bell
│   ├── online-leaderboard.js # World leaderboard client
│   ├── trail-of-the-day.js # The trail of the day, as the server tells it
│   ├── challenge-link.js # Links that dare a friend to race a rider's best as a ghost
│   └── terrain.js      # Heightfield and collision sampling
├── editor.html         # Standalone visual trail editor
├── CHANGELOG.md        # Player-facing release notes (What's new screen and GitHub Releases)
├── EDITOR.md           # The trail editor, from drawing terrain to publishing and share links
├── TRAIL_FORMAT.md     # trail schema and authoring guide
├── PHYSICS.md          # Physics status, validation and profiling notes
├── CONTRIBUTING.md     # Development, conventions and releasing (this file)
└── README.md           # The game, its features and how to play it
```

The game itself intentionally has no runtime dependencies. Only the Netlify functions use npm packages.

## Development notes

The game's most important asset is its handling, tuned over many iterations: throttle response, braking, rider lean, suspension, momentum, and camera feel. Treat changes to it with care (see the checklist at the end of this section).

`npm run dev` generates `trails/catalog.json` (official and bonus) and `trails/custom-catalog.json` (custom), regenerates them when a trail file changes, and lets the editor write trail files. It never reloads the page on its own, so a running game is not interrupted: refresh after changing code. The "Update ready" prompt a release shows players is left out on `localhost`, where every reload already gets the latest code; use a non-local address to see it.

The published game and editor preload `trails/shipped.json` alongside their scripts. `scripts/lib/site-files.mjs` builds this compact copy of the catalog with each trail in its entry and adds the preload link to both pages. The build checks each trail's hash so the game can use it without hashing every trail at startup. The service worker caches that file rather than a second copy of each trail. The leaderboard functions still read the small `trails/catalog.json` and individual trail files.

When served from the repo, the pages have no preload link and `loadTrailEntries` in `js/trails.js` reads and hashes the individual official and bonus files so edits take effect even before the catalog is regenerated.

`js/version.js` (from `package.json`), `js/changelog.js` (from `CHANGELOG.md`), `css/icons.css`, the app icons and `TRAILS.md` (the career's overview, from the trail files and `trails/worlds.json`, written by `npm run trails` and the dev server), `TRAIL_AUTHORING_CONTEXT.md` (the trail spec, schema, materials and example trails bundled for trail authors), `trails/catalog.json` and the trail thumbnails are generated: run `npm run release:files`, `npm run icons`, `npm run context` and `npm run trails` after changing their sources. `npm test` fails while any of them is out of date.

To test as a brand-new player on `localhost`, open the game or editor with `?sandbox`. All data then lives in that tab's `sessionStorage`: your real saves are never read or changed, online submits are skipped, and a SANDBOX badge shows at the bottom. The sandbox survives reloads, the editor, and playtests. Use `?sandbox=reset` to start fresh again and `?sandbox=off` to go back to your real data.

To check performance or investigate physics, open the game with `?debug=1`. It only works on your own machine (`localhost`) or a private network address, such as a phone testing over Wi-Fi; on any public address, the live site included, it does nothing. It also opens every official trail and every piece of gear, so any of them can be tried while the career is being put together; nothing counts as finished or won. Open the editor with it and its playtest gets it too. Debug mode shows a frame-rate meter (frames per second, the average time each frame's work takes, and the slowest frame gap, refreshed twice a second) and a readout of the ride: speed, pitch, the controls and how much of the lean reaches the bike, the engine's revs and clutch, each wheel's surface, compression, load and spin, and how far the rider's head, shoulder and hip probes are from the ground. The overlay shows particles, constraints, contact normals, center of mass, and the crash probes, red when the head touches. `hjulbenGame.dumpRun()` copies the whole attempt (trail, seed and inputs) so it can be replayed outside the browser, and `hjulbenGame.celebrate()` sets off the fireworks for a new world record over the results, which the dev server's empty board never sets off. `hjulbenPhysicsDebug.dump()` or `copy()` gives the last 120 steps in detail; the traces include wheel velocities, angular/contact state, torque components, suspension lengths, chassis area, constraints, traction, and collision responses.

`npm test` also runs the DOM-independent vehicle harness in `scripts/test-vehicle-physics.mjs`. It exercises flat acceleration, braking versus coasting, stationary wheel lift, air rotation, mirrored hills, valley settling, and one-wheel landing through the exact `js/vehicle-physics.js` code used by the game.

`scripts/test-replays.mjs` replays one recorded run per official trail through `js/ride.js` and checks that the finish time, apples, and crash outcome are unchanged, with no NaN values and no terrain tunnelling. After an intentional handling change, re-record the fixtures with `npm run replays`. It keeps every replay that still finishes and records the rest, several trails at once (`REPLAY_JOBS` sets how many, `REPLAY_BUDGET` the search budget per trail in millions of simulation steps, default 40). The budget counts the bot's work rather than time, so a trail records the same however busy the machine is; keep it awake anyway so it finishes (`caffeinate -i npm run replays` on macOS). The bot lives in `scripts/lib/replay-bot.mjs`:

- A greedy search drives easy trails.
- When that doesn't finish, an explorer takes over (`npm run replays -- --explore` skips straight to it). It strings together moves that human runs are made of: short held inputs, gas held for seconds while pumping the lean, coasting to a stop and turning around, and turning around in mid-air with a brake tap to flip. It favours places closest to the next apple through open space.
- A replay that used to finish but broke after a physics or trail change is repaired where it breaks rather than re-recorded from scratch. The recorder plays it until it crashes, searches a few seconds before that for a patch that takes the next apple, and carries on with the rest of the run. `--force` skips this and records from scratch.

For a trail the bot can't finish, add a human run. With the game running from `npm run dev`, finish the trail, or a playtest of it in the editor, and press **Bot Reference** on the results screen. The dev server replays the run against every saved official trail and stores it as `tests/replays/human/<trail name>.json` (the trail's file name without its number, so the run stays with the trail when it moves) for the one it finishes, replacing any earlier run. On a long or hard trail you don't have to ride it all in one go: on the dev server, hold **Backspace** (or the left bumper on a gamepad), mid-ride or after a crash, and the run plays backwards, faster the longer you hold it; a tap goes half a second back. Let go, and the ride stands still until you press a ride control. What you end up with is one ordinary run, so it can be saved as a bot reference, but a run that went back earns no best time, medal or achievement and is never sent to the world board. A playtest of unsaved edits finishes none, so save the trail first. Without the dev server, copy your ghost from the browser console (`copy(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('hjulben-ghost-v1:official:the-shaft'))))` for The Shaft) and save it there yourself. A human run that finishes becomes the replay as it is. One that stopped finishing is repaired like an old replay. To see which part of a trail the bot struggles with, `node scripts/probe-replay-bot.mjs the-shaft` plays the human run up to each apple and gives the bot a search budget (`PROBE_BUDGET`, in millions of simulation steps) to reach the next one from there. To try a trail while building it, `node scripts/playtest.mjs <trail file>` has the bot solve it one apple at a time and reports the jumps, turns, hangs, tight spots and time of each stretch, and with `--optimise` (`scripts/lib/optimiser.mjs`) makes a finished run as fast as it can, a floor to set gold against; see [Playtesting from the command line](TRAIL_FORMAT.md#playtesting-from-the-command-line). `node scripts/render-trail.mjs <trail file>` draws it to PNG images with the game's renderer in headless Chrome, and with `--film` films a run on it (see [Seeing a trail from the command line](TRAIL_FORMAT.md#seeing-a-trail-from-the-command-line)). `node scripts/measure-limits.mjs` (`npm run limits`) measures what the bike can do, how far kickers throw it, how steep it climbs and how tall a step it gets up, on small test pieces of terrain, and writes the table in "What the bike can do" in `TRAIL_FORMAT.md`; `npm test` fails while that table is out of date, so run it after changing the physics. `scripts/test-playtest.mjs` (`npm run test:slow`) runs both on a small inline trail, so a change that breaks them is caught; its render half needs Chrome and is skipped without it. The bot's searches count simulation steps rather than time, so the check gives the same result on any machine, but they take a while: it is left out of `npm test`, and CI runs it (`.github/workflows/slow-tests.yml`) only when something it uses changes. The simulation only uses `js/det-math.js` for transcendental functions, so a replay recorded in Node plays back bit-for-bit in the browser. Don't use `Math.sin`, `Math.atan2`, `Math.exp`, and similar functions in simulation code, because their last-digit results differ between JavaScript engines.

Runs that don't finish are kept too, but only the latest: the dev server saves every playtest in the editor to `.playtest/last-ride/` as you leave it, with the trail as it was ridden, so a crash or a jump that felt wrong can be replayed and filmed exactly (see [Seeing a trail from the command line](TRAIL_FORMAT.md#seeing-a-trail-from-the-command-line)).

A run on the world leaderboard can be used the same way as a human run, with no database access: the public API serves every verified run's inputs. This saves the fastest run on Underground Spirals:

```sh
mkdir -p .playtest
curl -sf 'https://h.julben.dk/api/leaderboard?trail=official:underground-spirals@2efa2329&ghost=1' | jq -e .ghost.replay > .playtest/underground-spirals.leaderboard.json
```

`trail` is the trail's `id` and `hash` from `trails/catalog.json`, joined by `@`, and `&name=<rider>` asks for that rider's best instead of the record. Without `ghost=1` the API lists the top of the board. The hash is that of the released trail, so a trail whose terrain has changed since has no runs under its new one, and `ghost` is `null` when there is no run to send. Give the file to `node scripts/playtest.mjs <trail file> --optimise --reference <run file>` to see how much faster that rider's line can go, which says more about a gold time than the bot's own line when a rider has found a better one. The replay must have been ridden with the current `RIDE_VERSION` (its `physics`) to be sure to finish.

`scripts/test-groups.mjs` puts every block and prop of each official and bonus trail into editor groups (the `group` names the editor's Cmd+G gives them), renames them, and checks that the trail's hash, and so its leaderboard, ghosts and best times, stays the same, and that its recorded run rides exactly as before.

Run `npm run check` (syntax), `npm run typecheck` (JSDoc types and unused names in `// @ts-check` files), and `npm test` before pushing. `npm test` (`scripts/run-tests.mjs`) runs every check but the slow ones side by side, one per core, and shows a check's output only when it fails (`--verbose` shows all of it); `npm run test:all` adds the slow ones, and the release workflows run that. After `npm ci`, `npm run test:online` tests the online API against an in-memory Postgres (PGlite) using a software passkey. It covers sign-up, unique names, login, cloud saves, rejection of tampered runs, and the notice a rider gets when their world record is taken. CI runs all of these.

`scripts/test-console.mjs` (part of `npm test`) opens the game and the editor in headless Chrome, served from the files a deploy publishes like static hosting, and fails on any failed request, uncaught exception, or console warning or error from the page or its service worker: in production the console should show nothing but the easter-egg hints. The pages load from a non-local hostname, as in production, and the test checks that a return visit is served from that cache. It needs Chrome (`CHROME_PATH` if it is somewhere unusual) and is skipped without one; CI has it. The dev server marks what it serves with the header in `js/dev-server.js`, which is how the game and the editor know they may ask for the custom trail catalog and save trail files; a request that only the dev server can answer must be behind that mark, or this test fails.

Restarting a run long enough (`SHORTEST_REWIND`) with no ride control down (`down` in `js/input.js`, which counts a key pressed while the rider is down too) rewinds it to the start first (`js/rewind.js`, its speed in `REWIND_SECONDS`); with one down, the quick retries trials are made of, the run starts again at once under a flourish of the same tape look, the timer spinning down (`FLOURISH_SECONDS`): the game keeps every step's input and a copy of the ride every so often (`cloneRide` in `js/ride.js`), and each frame of the rewind rides again from the copy before the moment it shows, as a replay does, so what it shows is the run exactly as it was. A long run keeps no more than `MOST_COPIES`, the spacing between them doubling as needed, so memory stays at a few megabytes and a frame costs a few milliseconds at worst. Before a crash a copy is ridden with a fresh stream of the run's random numbers, as only a crash draws them. It goes back to where the bike set off, not through a wait at the line, and `SHORTEST_REWIND` counts the riding too. Tyre tracks and skid marks note the step they were laid at, so the rewind takes them back as it passes; the weather and the scene carry on, as the renderer keeps the scene with the run (`run` in its `draw`) rather than with each copy the rewind draws. A ride control pressed, or restart again, skips to the run under the flourish, and the menu, opened during a rewind, opens over the new run. `scripts/test-rewind.mjs` checks that the recorder brings back every moment exactly, through a crash and over a long run, and `scripts/test-menu-rides.mjs` rewinds one in the game, skips one, and restarts at once with gas held.

A replay's timeline goes to any moment the same way: `js/replay-run.js` rides the recording through ahead of the picture, a few milliseconds each frame, keeping copies with the rewind's recorder and noting where the apples are picked up. Its controls (`js/ui/replay-controls.js`, `css/game/replay.css`) take the place of the bike's, and icons over the picture show what the recording's rider holds. Every phone has the same controls, with the picture filling the rest of the screen, and wider screens have their own layout. A paused replay is drawn once for each moment gone to, so what the renderer eases from frame to frame (a turn, the rider's posture and hair) is stepped through the half second before it first, by `follow` in `js/render.js`, as the tyres are by the one in `js/effects.js`. How wet the rider is takes longer to change, so it is worked out for every step as the run is read. The scene stays with the replay as it is moved about, and going back takes back what the ride set off since (`rewindTo` in `js/scenery.js`): animals that fled, flags passed, coconuts and beach balls. Jumping past any of them doesn't set it off.

The menu (`js/ui/menu.js`) shows one screen at a time and names it in `data-view` on `#menu-screen` (`home`, `trails`, `settings` and so on). The other screens are hidden with the `hidden` attribute, but home's buttons are not: the stylesheet hides them by `data-view`, because on a wide window (the `(min-width: 1080px) and (min-height: 760px)` layout, which the stylesheet announces to the script as `--menu-layout: column`) they stay in a column beside the open screen, while narrower windows and phones swap them for it and shrink the title into a bar at the top. Each screen is a `.menu-view` with a `.menu-view-head` (title and Back, shown as ✕ beside the column) and a `.menu-view-body`, which scrolls on its own beside the column. Buttons for a whole screen, the Garage's and the rider creator's (Random, Undo, Redo and Save, or Next on the creator's first step), How to play's Let's Ride and Settings' Reset and Credits, move into the head beside the column (`placeHeadButtons`), joining the ✕ in its `.menu-head-end` group, which drops under the title when it doesn't fit beside it. On narrower windows they stay where the page has them, where an action bar pins the lead button to the bottom. Trails (`js/ui/trails-screen.js`), Riders (`js/ui/riders-screen.js`, with the new rider's screen in `js/ui/rider-creator.js`), the Leaderboard (`js/ui/leaderboard.js`, with the riders ranking in `js/ui/riders-ranking.js` and the rows both are made of in `js/ui/board-rows.js`), the Garage (`js/ui/garage.js`, around the customizer in `js/ui/customizer.js`), Achievements (`js/ui/achievements-screen.js`), Settings (`js/ui/settings-screen.js`), the credits (`js/ui/credits.js`) and the bell with its panel and the server's news (`js/ui/notification-bell.js`) are modules of their own; the menu decides when they show and where they lead. Behind it all, `js/ui/menu-scene.js` draws a trail live with the game's renderer while the camera glides along it: the trail of a ride not yet set off on, which Continue leads back to, or else, after the page loads, the career's next trail not yet finished. Over a ride that can be resumed (one the rider has set off on), it draws that ride as it was left, with the game's own effects and ghost, held still as a paused ride is, and the camera resting on the rider; it is drawn at full resolution only when it is the view itself, on home beside the column. Starting the trail it shows (Continue, usually), or going back to the ride it shows (Resume ride, Escape), flies into the ride instead of cutting to it: `flyIn` in `js/game.js` draws the ride behind the menu, which sets the camera's view to land on, and `flyInto` in `js/ui/menu.js` fades the menu while the backdrop's camera flies and zooms there, narrowing to the ride's canvas so the sky lands where the ride draws it, before the ride takes over, carrying on the backdrop's scene and weather clocks so the clouds, animals and rain don't jump. Opening the menu over a ride flies the other way (`flyOutOf`), behind the menu, which shows and can be used at once: from the ride's view, widening to the backdrop resting on the rider. Keys still held when the menu opens stay held, and gas, brake and lean keys pressed in the menu are held too (`holdKey` in `js/input.js`), so the ride carries on as if it had never stopped. With reduced motion it cuts. When the page opens on home, the logo's wheel rolls in from the left edge and brakes beside the title (`js/ui/logo-roll.js`), once a page load. The official and bonus trails' cards show thumbnails drawn ahead, below. Other previews (custom trails' cards, avatars, How to play pictures) paint one a frame (`js/ui/menu-previews.js`), only on the open screen and as they scroll near, once it has slid in: the first preview of a trail takes a good part of a second, so painting them ahead, even a few at a time, makes the backdrop stutter.

The official and bonus trails' thumbnails are images in `trails/thumbnails/`, drawn by the game's own renderer in headless Chrome (`scripts/lib/thumbnails.mjs`), so the Trails screen opens with them all in place, on phones too. `npm run trails` draws them all again (a few seconds) and lists each in the catalog, so a change to how trails are drawn shows the next time it runs. An image is named by a hash of its pixels, so it keeps its name until what it shows changes, and drawing the same pixels again changes nothing. `trails/thumbnails/drawn.json` records the hash of the trail file each was drawn from, so changing a trail makes `npm test` fail until `npm run trails` has drawn it again. A change to the drawing code doesn't: a picture a little behind it is harmless, and the check would otherwise fail on most changes to the game, which the renderer reaches. The dev server rebuilds the catalog without drawing, so a save doesn't wait for Chrome: a trail whose image is out of date is listed without one, and the menu draws it, until `npm run trails` runs. The service worker precaches the images with the trails, so the Trails screen is whole offline and a page only ever shows the trails of its own release, and `_headers` lets browsers keep them for good, since a changed one has a new name. Custom trails, saved in the browser or shared, are still drawn in the menu, and the editor's Edit preview always draws live. `scripts/test-menu.mjs` (part of `npm test`, skipped without Chrome) opens and closes screens in both layouts in headless Chrome. Riding from the menu and back, the controls, Trails, Riders, the Leaderboard, the Garage, Achievements and Settings have tests of their own beside it, Riders and the Leaderboard against a stand-in server, and all share their set-up in `scripts/lib/menu-page.mjs`.

The editor's drafts and autosaves (`js/editor/draft-store.js`) and the trails saved in the browser (`js/trails.js`) are kept in IndexedDB, gzip-compressed, through `js/text-store.js`: localStorage holds only about 5 MB per site, which one large trail with a few drafts fills. They are read into memory when the page opens, so reading them stays synchronous, and written in the background. `scripts/test-editor-storage.mjs` (part of `npm test`, skipped without Chrome) checks this in headless Chrome, along with the move of older drafts and trails from localStorage and the playtest, which takes its trail from the editor's window rather than from storage.

When changing physics values, validate at least these cases:

1. Starting from rest on a moderate hill
2. Building enough speed to clear a crest
3. Countering an uphill wheelie by leaning forward
4. Braking hard on flat and downhill terrain
5. Landing on one wheel and then both wheels
6. Reversing direction and riding back through a trail
7. Crossing the gap in Skybound

A change to how the bike rides needs `RIDE_VERSION` in `js/ride.js` bumped, which starts fresh leaderboards, ghosts and best times on every trail, every replay re-recorded, and `npm run trails` to write the trails' new hashes into the catalog. So changes that need one wait here, to go in together with the next one that does:

- Drop `mode` from the points in trail files. It never changes the ride, only how the editor drags a point's curve handles, and the editor can tell it from the handles: none is a corner, two in a straight line is smooth, anything else is a curved corner (the editor's name for what files call `independent`). It is part of the trail hash, so taking it out changes every trail's hash, which costs nothing when a bump starts fresh boards anyway.
- Hash only what decides a run. `trailHash` in `js/trail-hash.js` hashes the terrain blocks as the file writes them, so things the ride never uses change a trail's hash and start fresh boards: the ids of blocks and points, each point's `mode`, and every block's material, which only changes how the ground looks. Hashing the ground's shape instead (each solid block's outline and caves, as the points and curve handles draw them, and whether it is glass, the one material that changes the ride, since it breaks), with the start, finish, apples, spikes and water, would let a trail be given new materials, or be changed in the editor in ways like these, and keep its boards. Back walls and props must stay out of it, as they are today: adding, deleting or editing one, its material included, never changes a trail's hash. It changes every trail's hash once, so it belongs with a bump.

### Filming the game

`node scripts/film.mjs <run file>` films a run for a trailer or a clip, as an MP4 with sound. It rides the run in the real game page in headless Chrome, so a film shows the effects, the weather and the camera as players see them. The page's clock, its sound and its controls are in the script's hands (`scripts/lib/studio.mjs` and `scripts/lib/studio-page.js`), so a film is smooth however long each frame takes to draw, and comes out the same every time. `--size 1080x1920` films for a phone, `--slow` in slow motion, `--music` with the trail's tune, `--hud` with the apples and the timer, and `--rewind` ends on the rewind after a crash. `--stills` takes pictures along the run instead, to find the moments worth filming; the top of the script lists every option. AAC sound can't be encoded by Chrome on Linux, where films are silent.

It takes any saved run: a bot or human run from `tests/replays/`, one from the leaderboard (with `--trail`), or a crash from `node scripts/cast-crashes.mjs`. That one makes the riders of the saved replays clumsy at random moments, and keeps the most spectacular crashes of several kinds, such as the wheel that rolls farthest and the rider thrown highest. Name trails to search only those. A cast crash knows when it happens to the last step, and `film.mjs` stops if the ride goes another way, as it does after the physics or the trail has changed. `--from` and `--to` keep the clumsiness to one stretch of the replay, which gives many different crashes at the same jump.

`node scripts/cut-film.mjs <edit file>` cuts a whole trailer. The edit file lists the shots, which are stretches of runs or screens of the game and the editor, with their captions, how close the picture is on the rider or on a spot on the trail, a speaker's recorded lines, and where the tune of a trail plays; the top of the script describes it. The shots are filmed the same way and kept in `shots/` beside the film, so only new or changed ones are filmed when it is cut again. `--fresh` films them all, after a change to the game.

All three write to `.playtest/`, which git ignores. The trailers worth keeping are in `trailers/`, each with its edit file and what it is cut from; `trailers/README.md` tells how to change one.

## Stylesheets

The CSS is plain CSS served as written, with no preprocessor or build step. Each page loads its stylesheets in this order:

| Page          | Stylesheets                                                                    |
| ------------- | ------------------------------------------------------------------------------ |
| `index.html`  | `css/tokens.css`, `css/icons.css`, `css/loader.css`, then those in `css/game/` |
| `editor.html` | `css/tokens.css`, `css/icons.css`, `css/loader.css`, `css/editor.css`          |

`tokens.css` holds the design tokens (see [Design tokens](#design-tokens)), `icons.css` is generated from the pixel icons, `loader.css` is the start-up screen both pages show while they load, and the page's own stylesheets hold everything else.

### How the game's stylesheets are organised

The game's own styles are in `css/game/`, a file for each screen, as in `js/ui/`. `index.html` loads them in this order, the shared ones first:

- `base.css`: box sizing, the global `[hidden]` rule, `html`/`body`, buttons, focus rings, keys, reduced motion, and the small effects several screens share
- `medals.css`: the medals' colours, the turning coin and the medal ladder
- `ride.css`: `.game` (including its fullscreen and menu-open states), the viewport, HUD, scene labels, toasts, and the corners `.pixel-ui` gives everything inside it
- `controls.css`: the handheld controls: `.control-area`, `.controls`, then each pad button and switch
- `replay.css`: a replay's controls, which take the handheld's place, and the icons for what its rider holds
- `dialogs.css`: `.overlay`/`.menu-confirm`, `.modal`, the pause screen and the turn-upright screen
- `results.css`: the results card
- `settings.css`: ranges, key bindings, the controller diagram, setting groups and switches
- `menu.css`: the menu's screen, column and title, home's buttons, and what every screen in it shares: its head, tabs and action bar
- `riders.css` (with the rider creator's name, account and save fields), `trails.css`, `leaderboard.css`, `garage.css`, `how-to-play.css`, `notifications.css`, `credits.css`, `changelog.css` and `achievements.css`: a screen or panel each

A rule used by several screens belongs in one of the shared files.

### Nesting conventions

The game's stylesheets use native CSS nesting, so each component keeps its states, pseudo-elements, children and responsive overrides in one block:

```css
.toast {
    opacity: 0;
    transition: opacity 0.2s;
    &.visible {
        opacity: 1;
    }
    @media (max-width: 760px) {
        overflow-wrap: anywhere;
        line-height: 1.35;
    }
}
```

Keep these rules when editing it:

- **Start every nested selector with `&`** (`& strong`, `&:hover`, `& > div`). Safari before 17.2 ignores nested selectors that start with a letter.
- **Put declarations before nested rules** in a block. Browsers released before late 2024 move declarations that follow a nested rule up above it, which changes their order.
- **Only nest selectors that extend the parent** (`.results-time strong`, `.toast.visible`). Don't nest a separate component like `.results-time` inside `.results`: that turns it into `.results .results-time` and raises its specificity.
- **Only nest under a selector list whose selectors have the same specificity**, such as `.overlay, .menu-confirm` or the pad button ids. A nested rule takes the highest specificity in its parent list.
- **Watch the order when moving a rule**, within a file or to another. A later rule beats an earlier one of equal specificity, and a later file every file before it, so a few responsive overrides stay outside their component, after the rules they must beat, with a comment saying so. Examples are the phone heights for `.menu-action` and its modifiers, and the phone grid for `.look-options`, which also has to override `.look-skins`.

Don't add `.foo[hidden] { display: none; }` rules. The global `[hidden] { display: none !important; }` near the top already hides any element with the `hidden` attribute, even when its component sets `display: flex` or `grid`.

`editor.css` is a separate, flat stylesheet and doesn't use nesting. The editor needs newer browsers than the game (see the table in the README), so its menus are popovers placed with CSS anchor positioning, which the game can't use yet: many phones that play it can't get a new enough Safari. A new menu goes right after its button, inside a `.menu-anchor`, and is bound with `bindPopupMenu` (`js/editor/popup-menu.js`).

TODO: once less than 10% of iPhone browsing is on Safari older than 26 (add up the iOS Safari versions in [caniuse's usage table](https://caniuse.com/usage-table)), raise the game to the editor's minimums in the README. CSS anchor positioning can then replace the measuring in `placeMenu` (`js/ui/share-run.js`), `open` (`js/ui/notification-bell.js`), `pinToGame` (`js/ui/overlay.js`) and the record names' `show` (`js/ui/riders-ranking.js`).

### Breakpoints

Phones are played upright with the touch controls, or sideways with a controller. A phone or handheld turned sideways gets the "Turn your phone upright" screen (`.turn-upright`, opened by `js/ui/turn-upright.js`) until a controller button is pressed; the device remembers the controller until it disconnects or the touch controls are used. Sideways, the trail fills the screen and the touch controls are hidden. Fullscreen locks the orientation to portrait only without a controller. Design and check phone layouts upright, and the ride sideways.

| Media query                                   | Used for                                                          |
| --------------------------------------------- | ----------------------------------------------------------------- |
| `(min-width: 1080px) and (min-height: 760px)` | Wide windows: the menu's buttons stay in a column beside the open screen; `not all and` it for the narrower layout |
| `(max-width: 760px)`                          | Tablets and phones: stacked handheld controls, full-width shell   |
| `(max-width: 520px)`                          | Phones: edge-to-edge game, single-column menus, controls fill the space below the game |
| `(max-width: 370px)`                          | Narrow phones: the round pad buttons go back to the small shape   |
| `(max-width: 350px)`                          | Smallest phones: tighter modal padding and headings               |
| `(max-width: 520px) and (min-height: 600px)`  | Portrait phones: home buttons pinned to the bottom of the menu    |
| `(max-height: 500px)`                         | Short landscape phones: shorter menu rows                         |
| `(orientation: landscape) and (pointer: coarse) and (max-height: 500px)` | Phones and handhelds held sideways: the game fills the screen with no touch controls, or the turn-upright screen without a controller |
| `(hover: none)`, `(hover: none) and (pointer: coarse)` | Touch screens: no selection ring or keyboard hints        |

### Handheld controls

The pad buttons are cut to pixel shapes with `clip-path` polygons on the 3px grid of their icons. `.controls` defines the small shapes as `--shape-round-small` and `--shape-flip-small`; its nested `@media (max-width: 760px)` swaps in the larger phone shapes, and `@media (max-width: 370px)` points back to the small ones. Each button's `::before` is its shadow and `::after` its face, both clipped to that shape.

## Design tokens

Shared interface colors, spacing, corner radii, typography, and pixel-shadow values are defined as CSS custom properties in `css/tokens.css`, shared by the game and the editor. Page stylesheets use `var()` references instead of new literals: `npm run tokens:check` (part of `npm test`) fails when a colour, font size or weight is written out although a token has that value, when a `var()` has no definition, or when a token is unused. One-off values with no token are fine; give them a token once they repeat.

Colours that follow the theme are written as `light-dark(light, dark)`. `:root` takes the device's `color-scheme`, or the one picked in the settings, which `js/theme.js` sets as `data-theme` on `<html>` and shares between the game and the editor. The game sets `color-scheme: dark` on `.game`, so it keeps its dark look in both and only the page around it changes; the editor follows the theme everywhere. A `light-dark()` token becomes one colour only where it is used, so script that draws with one reads it from the element it draws for (see `readColours` in `js/editor/minimap.js`), not from `<html>`. Trail-specific canvas colors live under `trails/official/` and `trails/custom/`, shared terrain materials and catalog loading live in `js/trails.js`, and simulation constants live in `js/config.js`.

UI icons are drawn as ASCII grids in `icons/pixel-icons.mjs` (`#` takes the text colour; other letters map to the icon's own palette). Run `npm run icons` to regenerate `css/icons.css`, then use one with `<span data-icon="clock"></span>`, or add one to a label with `data-icon-before`/`data-icon-after`. Set `--px` to scale it (keep it a whole number). The `logo` icon also generates the favicon and app icons (`icons/icon.svg`, `icons/icon-maskable.svg`, `icons/apple-touch-icon.png`).

## Online backend

Online riders sign up with a passkey and nothing else. Deleting a slot with × only frees it on that device: the online rider, their cloud save and their world times stay, and logging in brings them back. **Delete Online** in Riders removes the rider from the server for good (name, cloud save, passkeys and world-board runs), after confirming with their passkey. Names are unique regardless of case, accents, spaces, `_`, `.` and `-`, and offensive or reserved names are refused.

The world board doesn't trust times sent by the browser. A finished run is sent as its recorded inputs, and the server replays them through the same deterministic simulation (`js/ride.js`) against the official or bonus trail, checks that it finishes, and uses its own time. It keeps each rider's best run per trail, and that replay becomes the ghost when a save is restored. A run that can't be posted (offline, or the server didn't answer) is kept in `hjulben-pending-runs-v1` and sent the next time the dashboard opens, the browser comes back online, or the rider logs in. A run ridden in slow motion, because the device couldn't keep up with the physics, is kept on the device but not posted. `netlify/lib/rate-limit.mjs` limits how many runs a rider may post and how many passkey ceremonies an address may start each minute.

The Leaderboard's Riders tab ranks every online rider over the official and bonus trails as they are now. On each trail a rider has a time on, the world record scores 100 points and a slower time `100 × record ÷ time`; a rider's points are the sum, and their records the trails they hold the record on. It can be sorted by points or by records. The server knows which board is a trail's current one from the hashes `npm run trails` writes into `trails/catalog.json`, which it fetches from the deployed site (`netlify/lib/shipped-trails.mjs`), so times on an older version of a trail stop counting when the new one ships. A run that betters a rider's best on such a trail comes back with how it moved them in the ranking by points, which the results show under the ladder; the server ranks everyone before and after the run for it, in the run's transaction and in turn with other new bests, so only new bests pay for that.

The trail of the day is one official trail, the same for everyone, that home shows in a card and the Leaderboard marks. `netlify/lib/trail-of-the-day.mjs` works it out from the date in Copenhagen and the career's order, so nothing is stored: the days go round the career's first, middle and last third, each in a shuffled order that never changes, so an easy trail comes up every third day and none comes back before the rest of its third. Adding, removing or moving an official trail changes which one is on, also in the middle of a day. A device asks once a day and keeps the answer until the day is over. A trail the rider hasn't unlocked shows as locked: its board can be looked at, but not ridden or watched. `npm run dev` tells the same trail as production, but has no world boards, so the card shows no place there.

The Bonny Tyler's world record holder rides with glimmering curls, as if held by hairspray, when they wear the big curls (`RECORD_LOOK` and `recordLook` in `js/cosmetics.js`). The record is the time nobody has beaten, set first if others tie it. The glimmering curls are a hidden hair item that is never picked or saved, only shown. The game learns which records a rider holds from their standings and the runs they post, and keeps that on the device, so the holder glimmers offline too. Other riders see what the server shows, and it puts the glimmering curls only on the holder now (`shownLook` in `netlify/lib/looks.mjs`), whatever look anyone saved or rode in.

Some gear is held rather than won: a title (`TITLES` in `js/unlocks.js`) unlocks it only while its rider holds the title, and the Garage marks it with a gold corner. The crown is the one title so far, held by the rider at the top of the ranking by records (`crownHolder` in `netlify/lib/looks.mjs`). The game hears whether its rider holds it with their standings and the runs they post, and keeps that on the device beside their records. A save keeps the crown in its look when the title is lost, so it comes back if the title does; until then the rider wears their starter helmet, and the server shows every other rider the same way.

When another rider takes an online rider's world record, or pushes them out of a trail's top ten or out of the ranking's top ten, the server keeps a notice for them for 60 days, which the dashboard's bell shows the next time they open the game. A record lost again on the same trail before they come back is one notice, with the latest time, and so is being pushed out of the ranking's top ten again. A rider's own run into the ranking's top ten, or to first place, goes in the bell's log on their device.

The cloud save is merged on the server rather than replaced: best times keep the faster, progress and lifetime stats the higher, achievements and nisse finds the union, so a device that uploads a stale copy never wipes out another device's progress. Sessions last 180 days; one used in its last 30 days gets a fresh token with the reply, so a rider who keeps playing is never signed out.

Server code lives in `netlify/functions/` (`account.mjs`, `leaderboard.mjs`, `trail-of-the-day.mjs`) and `netlify/lib/`. It uses Neon Postgres and keeps no server-side sessions: logins and passkey challenges are HMAC-signed tokens. `_headers` sets the content security policy and the other security headers for every page.

Setup on Netlify:

- `DATABASE_URL`: the Neon connection string.
- `AUTH_SECRET`: a random secret of at least 32 characters, e.g. `openssl rand -base64 48`. Changing it signs everyone out, but they can log back in with their passkey.
- `RP_ID` (optional, default `julben.dk`): the domain passkeys belong to. They work on that domain and every subdomain, such as `h.julben.dk`. Changing it makes existing passkeys unusable.
- `SLACK_WEBHOOK_URL` (optional): a Slack incoming webhook. Every morning at 8:00 Copenhagen time, `netlify/functions/record-digest.mjs` posts the new world records on the official and bonus trails as they are now, if there are any: one line per trail, against the record the last digest saw, so a record taken back and forth in a day is one line. A digest rather than a post per record, because records on new trails change often enough to flood the channel. The first digest after setting it only remembers the records. Set it for the production context only; scheduled functions only run there anyway. Anyone with the URL can post to the channel, so keep it secret.

Tables are created automatically on first use. A rider without a passkey (for example, one imported by hand from an older board) is unclaimed: the first person to create an online rider with that name takes it over, times included. Runs without a replay show on the board but can't be a ghost. Passkeys don't work on `*.netlify.app` deploy previews of the production domain (each preview host has its own), nor in `npm run dev`, which has no functions.

If the game outgrows the free Netlify and Neon plans, the function calls run out first: a player makes a few hundred an hour, mostly cloud saves, then board fetches and posted runs. Past the limit the game keeps working offline, and finished runs wait to be posted. Before that, cut calls per player rather than paying for more:

- Let Netlify's cache answer board fetches: every player on a trail gets the same top 10, so a `Netlify-CDN-Cache-Control` header of a few seconds on the `GET` in `leaderboard.mjs` makes the function run a few times a minute per trail, however many people ride it. Check in Netlify's docs that cached answers don't count as calls.
- Upload the save less often: after a new best or a finished trail, and when the tab is hidden, rather than shortly after every change (`SAVE_SYNC_DELAY_MS` in `js/account.js`).

## Releasing

All work goes to `main` through pull requests. Only merging a release PR deploys: other merges to `main` don't change the version, so nothing happens. Netlify skips its own builds of `main` (see `netlify.toml`), and pull requests still get deploy previews.

A deploy publishes only what players load: `scripts/build-site.mjs` copies the pages, their scripts, styles, fonts and icons (the service worker's precache list), the shipped trails, their thumbnails and their catalog, `sw.js`, `_headers`, `robots.txt` and `social-preview.png` (the picture a shared link shows) into `dist/`, and fills in the cache name and precache list in that copy of `sw.js`, so the docs, scripts and tests stay off the web. A new file served on its own, outside that list, goes in `SITE_ONLY` in `scripts/lib/site-files.mjs`. `scripts/test-console.mjs` builds the site the same way and fails on any file the game asks for that it leaves out.

1. **Actions → Prepare release → Run workflow**, choosing `patch`, `minor` or `major`. It bumps the version, writes player-facing notes for everything since the last `v*` tag into `CHANGELOG.md`, regenerates `js/version.js` and `js/changelog.js`, runs every check, and opens (or updates) a **Release vX.Y.Z** pull request from `release/next`.
2. Read the notes in the PR and edit `CHANGELOG.md` on that branch if needed, then run `npm run release:files` and commit `js/changelog.js` with it, as the game shows the notes from there (the checks fail until you do). If something fails, push a fix to the branch, or fix it on `main` and run Prepare release again (this rebuilds the branch from `main`).
3. Merge the PR. The **Release** workflow (`release.yml`) sees a version with no tag yet, runs the checks again, deploys that commit to Netlify (`deploy.yml`), and then publishes the GitHub Release `vX.Y.Z` (creating the tag) and, when the repository has a `SLACK_WEBHOOK_URL` secret, announces it on Slack with its notes (`node scripts/release.mjs slack`). If the deploy fails, nothing is published: fix it and re-run the failed jobs. To redeploy or roll back, run **Actions → Deploy** from a release tag: under **Use workflow from**, pick **Tags** and the release. Each release then deploys with its own copy of the workflow, the way it was built to.
4. `git pull` to get the version bump locally.

The release PR is opened by GitHub Actions, so its CI run waits for a maintainer's approval. That's optional: Prepare release already ran every check.

The notes are written by Copilot CLI from the merged pull requests and commits. To write a note yourself, add lines to a PR description (or commit message); the PR's commits are then not summarised. Copilot keeps what every pinned line says, but merges the lines about the same feature into one note and leaves out details nobody would miss, so a feature built over many commits still gets one note:

```text
Changelog: Added a desert trail.
Changelog: fixed: The camera no longer jumps at the start.
Changelog: heads up: The leaderboard has been reset.
Changelog: none
```

A long note may wrap over several lines; it ends at a blank line, the next `Changelog:` line or a list item, heading or trailer such as `Signed-off-by:`. `none` leaves the PR out of the notes. Use it, too, for a fix or improvement to something that is not released yet (added since the last `v*` tag): players never saw the earlier version, so reword that feature's `new:` line instead if it changed. Preview the notes for the next release locally with `npm run release:notes` (uses your Copilot CLI login).

In the game, clicking the version number (`v0.1.2 · CHANGELOG`) under the logo opens **What's new**, which lists every release from `CHANGELOG.md`. After an update, returning players see a NEW badge next to it until they open it.

One-time setup:

- Repository secrets (Settings → Secrets and variables → Actions → Secrets): `NETLIFY_AUTH_TOKEN` (Netlify → User settings → Applications → Personal access tokens) and `COPILOT_GITHUB_TOKEN` (a fine-grained personal access token with the **Copilot Requests** permission). Without the Copilot token, the release PR lists the raw commit subjects instead, for you to rewrite.
- Repository variable (same page → Variables): `NETLIFY_SITE_ID` (Netlify → Project configuration → General → Project ID).
- Settings → Actions → General → **Allow GitHub Actions to create and approve pull requests**.
