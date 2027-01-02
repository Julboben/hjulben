# Hjulben trail format

All trails use the same JSON schema. Shipped career trails live in `trails/official/`, shipped bonus trails in `trails/bonus/`, and locally authored standalone trails in `trails/custom/`. The editor's JSON export can be placed directly in `trails/custom/`.

`npm run dev` watches all three folders and regenerates `trails/catalog.json` (official and bonus) and the local, git-ignored `trails/custom-catalog.json` whenever a JSON file changes. The browser loads both catalogs through `js/trails.js`, so new files appear after the next page refresh. Trails saved or imported in the browser outside dev mode are kept in the browser (IndexedDB) and listed alongside the file-based custom trails.

A trail cannot declare itself official inside its JSON. The generated catalog assigns source from the containing folder: official trails participate in career progression and official best times; bonus trails are handpicked extras, often made by another rider, that keep save best times, medals and the online board but sit outside career progression; custom trails are clearly labeled, stay on the device and never alter career progress. Promoting a custom trail to a bonus trail is a matter of moving its file to `trails/bonus/`. Its times start over under the new `bonus:<file>` id, and the file name must then stay put, because the online board knows the trail by it.

The world uses Canvas coordinates:

- `x` increases to the right.
- `y` increases downward.
- A smaller `y` value therefore means higher terrain.
- Distances are expressed in world-space pixels.
- There is no height limit. `y` may go as far negative as you like, and the camera follows the rider all the way up. Downward, the camera stops a little below the fall line (see below).
- With the default start at `x = 90`, the bike's wheels begin near `x = 65` and `x = 115`.

## Complete example

```js
{
  name: 'Example Trail',
  start: { x: 90, y: null, facing: 1 },
  finish: { x: 1800, y: null },

  terrainBlocks: [
    {
      id: 'ground',
      material: 'grass',
      outer: { nodes: [
        { x: 0, y: 320 },
        { x: 180, y: 320, out: [260, 320] },
        { x: 340, y: 260, in: [280, 260], out: [400, 260], mode: 'smooth' },
        { x: 520, y: 330, in: [460, 330] },
        { x: 780, y: 280 },
        { x: 780, y: 700 },
        { x: 0, y: 700 }
      ] },
      inner: []
    },
    {
      id: 'far-side',
      material: 'grass',
      outer: { nodes: [{ x: 900, y: 290 }, { x: 1950, y: 290 }, { x: 1950, y: 700 }, { x: 900, y: 700 }] },
      inner: [
        { nodes: [{ x: 1300, y: 400 }, { x: 1600, y: 400 }, { x: 1600, y: 520 }, { x: 1300, y: 520 }] }
      ]
    },
    {
      id: 'ledge',
      material: 'brick',
      outer: { nodes: [{ x: 1050, y: 200 }, { x: 1380, y: 200 }, { x: 1360, y: 240 }, { x: 1070, y: 240 }] },
      inner: []
    }
  ],

  apples: [
    { x: 300, y: null },
    { x: 840, y: 190 },
    { x: 1200, y: null },
    { x: 1450, y: 470 },
    { x: 1700, y: null }
  ],

  props: [
    { x: 250, y: null, type: 'tree', layer: 'back' },
    { x: 650, y: null, type: 'rock', layer: 'front' }
  ],

  spikes: [
    { x: 1250, y: 150, radius: 18, spin: 1 }
  ],

  weather: {
    sun: 0.25,
    clouds: 0.9,
    fog: 0,
    rain: 0.5,
    snow: 0,
    lightning: 0.35,
    wind: 0.6,
    windDirection: 'left'
  }
}
```

The example has rolling ground, a gap between x 780 and 900, a far side with a cave in it, and a brick ledge floating above the far side.

## Terrain: `terrainBlocks`

`terrainBlocks` is the trail's terrain: a list of blocks. Each block is one connected piece of solid: a material, a closed outer boundary, and any number of caves.

```js
terrainBlocks: [
  {
    id: 'ground',
    material: 'sand',
    outer: boundary,
    inner: [cave, ...]
  }
]
```

- `id`: the block's identity, used for invalidation. Any stable string.
- `material`: one of the terrain materials. It drives the fill, strata, edge, surface and spray.
- `outer`: the boundary around the solid.
- `inner`: the caves inside it, each a boundary. Use `[]` for none.

Separate pieces of solid are separate blocks, even when they share a material. Cutting a block in two in the editor leaves two blocks.

A **boundary** is a ring of nodes. Do not repeat the first node at the end. Each node has:

- `id`, `x`, `y`.
- `mode`: `corner`, `smooth`, or `independent`. A `smooth` node keeps its two handles in line, so the surface bends through it; a `corner` keeps it angular.
- `in` and `out`: the curve handles for the edges either side, as absolute `[x, y]` world positions, or `null` for straight ones. An edge is curved when the node before it has an `out` handle or the node after it has an `in` handle.
- `edge`: `straight` or `curve`, describing the edge leaving the node. Normalization reconciles it with the handles.

Node and boundary ids only need to be unique within the trail, and hand-written coordinates are fine. Normalization fills in anything missing, so a minimal block only needs its `outer` nodes. A trail needs at least one block.

Blocks are drawn and collide in list order, and later blocks win where they overlap. Every edge collides: tops, undersides, walls, and corners, so blocks can be any shape, including overhangs, vertical faces, and loops.

Authoring guidelines:

- **Ground**: one wide block whose top edge is the route and whose bottom sits well below it. Keep the opening section relatively flat so both wheels spawn safely, and keep terrain beyond the finish.
- **Ends**: close each end with terrain that fits the setting, such as a bank, a rock wall or a rise in the fields, so the rider can't ride out. Then let the ground carry on well beyond it, further than the camera can see from anywhere the rider can reach. An edge where the terrain stops looks unfinished unless it's meant, like a cliff or a floating island.
- **Slopes**: broad curved edges ride well. Spans of `140–190` units per hill are forgiving; short spans with large height changes create abrupt geometry.
- **Few points**: use as few points as the shape needs, since every point adds to the trail's size and to its share link. A straight run, level or sloped, is just its two ends; validation warns about points on a straight line. A bend is a `smooth` point with `in` and `out` handles, not a chain of short straight pieces sampled along a curve; an arch or a round window takes only a few curved points too, and is easier to reshape in the editor that way. This is about how a shape is drawn, not how much there is of it: a trail can be as richly detailed as it needs to be, with every point doing something you can see or ride.
- **Gaps**: a break between two blocks. The walls either side are solid, so a rider who falls in can hit the cliff face. Start around `80–100` units wide for introductory jumps; wider gaps need a clear launch ramp and a landing below the takeoff height.
- **Ledges and islands**: a separate block above the ground. Leave at least one wheel diameter between it and the ground, and more when the rider is expected to pass underneath.
- **Caves**: an `inner` boundary inside a block. The cave is open space with a solid roof and floor.
- **Loops**: a block with a cave, ridden around its inside. Leave generous room in tight bends; very tight radii are hard to ride cleanly.

### Back walls: `layer: "back"`

A block with `"layer": "back"` is a back wall. It sits in `terrainBlocks` in the same format as any other block, but it is scenery: nothing collides with it, it is drawn in shade behind the props and the terrain, it doesn't count as the trail's terrain and it doesn't change the trail's hash or medals. Back walls decide what is a cave. Air with no back wall behind it looks through to the sky at the back of the scene, so the hollow of a ring, the space under a ledge or a window in a building is lit like open air. Air in front of a back wall only gets the light that reaches in from open air, so give an enclosed cave a back wall to keep it dark:

```json
{ "id": "cave-back", "material": "concrete", "layer": "back", "outer": { "id": "cave-back-boundary", "nodes": [
  { "x": 470, "y": 205 }, { "x": 1265, "y": 205 }, { "x": 1265, "y": 325 }, { "x": 470, "y": 325 }
] }, "inner": [] }
```

Let a back wall reach into the rock around the cave, so no gap shows at its edges, and stop it short of the cave mouth for daylight to fade in. Back walls never block lights, so lanterns and the headlight light them up. A trail needs at least one block that is not a back wall.

In the editor, pick **Back wall** as the **Layer** of the Block tool to draw back walls, and of the Cut tool to cut into back walls without touching the terrain. The inspector's **Layer** switches a selected block between terrain and back wall, and **Fill caves with back walls** adds a back wall in the exact shape of each cave (`inner` boundary) in the selection. Caves formed by separate blocks have no `inner` boundary, so draw their back wall with the Block tool. Back walls show with a dashed outline, and clicking a cave picks its back wall before the terrain around it.

#### Building scenery from terrain

Back walls aren't only for caves. Anything the rider should pass in front of can be a back wall: a row of apartment buildings behind a street, a barn, a bridge, a church, a factory. Back walls are drawn in shade, darker than the terrain, which sets them behind the riding line. Where daylight reaches them, as in a street or a hall with windows, the shade keeps their material's colour; where it doesn't, as in a cave or deep in a narrow gap, it is darker and cooler. The shade is the same at every time of day, with the time of day's light falling on them as on everything else. Build them like the terrain, out of blocks of the materials:

- **A building:** a `brick`, `plaster`, `timber`, `stone` or `concrete` back wall for the facade, with a roof of `rooftile`, `copper` or `hay` (thatch), a roof edge, chimneys and an upper storey as further back-wall blocks on top.
- **Windows:** set a window prop into the facade, `window`, `window-casement`, `window-small` and so on (see Props), with its sill's height as its `y`. For a window of another size or shape, cut it out of the facade as a cave (an `inner` boundary, or the Cut tool), then fill the hole with a `glass` back wall of the same shape. That glass shows what lies behind it, the sky and the city in the backdrop. Don't lay glass over a facade without cutting the hole first, or the wall shows through the pane.
- **Details:** sills, balconies, cornices, awnings, shopfronts, doors and flower boxes are small blocks too (`wood`, `stone`, `concrete`), and props such as `flowers` can stand on them. Detail drawn this way can be as rich as the setting calls for. A detail laid over a wall shows because it is drawn after the wall in a material of its own: one in the wall's own material, a `stone` sill on a `stone` facade, is invisible, and validation says so.
- **Rideable buildings** are ordinary terrain: the rider rides on their roofs and against their walls. In this side view the whole block is the building's front, so give it windows and details the same way. A window cut into terrain and filled with `glass` terrain is solid glass the rider can land on and break (see Terrain materials).

Draw what you need with terrain rather than looking for a prop that doesn't exist, as long as it makes sense in the setting. `scripts/render-trail.mjs` shows how it looks.

##### Natural ground and rock

Terrain drawn as plain shapes looks built: straight walls, even spacing and the same shape repeated. These make it look natural (rule 15 in `TRAILS_GUIDE.md`), and none of them changes the riding line:

- **A crust over rock:** draw each piece of ground twice, in its surface material (`sand`, `grass`, `snow`) and again just after it in the rock under it (`dirt` or `rock` under grass, `rock` under snow, `redrock` under desert sand), with the same outline but the top moved down. Only move the top: moving the sides down too makes the rock stick out of a side that leans in. Sink the rock's top only a little at rims and lips, so the crust is thin there, and further in the hollows.
- **Walls that wander:** give the sides of a gap or a pillar smooth points with their handles running up and down along the wall, a few at different heights, each a little further in or out. Handles laid sideways, as on a slope, make the outline cross itself.
- **Depth:** a dark back wall behind each gap, its top just below the lips, shows a far wall in shade where the backdrop would otherwise show through. Keep its top below both lips, or it shows above the ground beside the gap.
- **Floors:** a gap's floor is a block of its own that reaches into the walls either side and down to the bottom of the world. Put the floors first in `terrainBlocks`, so the walls drawn after them cover the parts inside the walls. A rider who lands on a floor survives unless something ends the fall: probe each gap by dropping the bike in, at rest and moving (`--probe X,Y,1,0 --script "coast 5"` with `Y` above the gap), and keep a floor the rider walks away from only on purpose. Water over a floor deeper than a ford ends the fall cleanly.
- **Formations:** a hoodoo is a pillar with a wide caprock over a pinched neck, bulges at different heights where harder layers stand out, a lean, and a foot that spreads out. A chockstone is a boulder wedged in a crack where its walls narrow.

The game draws a material's rock layers parallel to the surface above them, so on a slope they tilt with it, where real rock layers lie level.

Give the blocks and props of one thing the same `"group"` name, such as `"group": "Church"`, so the editor selects, moves and copies them as one (Cmd+G groups a selection there, and Cmd+Shift+G ungroups it, or takes the parts selected inside a group out of it). Group one object, not one kind of object: with every water tank in a group called `"Water"`, moving one moves them all, so name them `"Water tank, west"` and `"Water tank, east"`. Water bodies can't be in a group, so move the water along with the tank that holds it. The game ignores it, and it doesn't change the trail's hash.


Validation reports blocks that enclose no area, cross themselves, or are buried under other blocks so that they have no effect, and objects that are left over open air. A block inside others still shows where it is drawn last in a material different from the one under it, so it is only reported when it is never seen either: inside terrain of its own material, or covered by blocks drawn after it.

## Start: `start`

`start` controls the bike's initial midpoint and riding direction:

```js
start: { x: 90, y: null, facing: 1 }
```

- `x` is the horizontal midpoint between the wheels.
- `y` is the wheel-axle height. Use `null` to place both wheels automatically on the topmost surface at `x`, or a number for an explicit airborne, ledge, or cave start.
- `facing` is `1` for right and `-1` for left.

Put the start on level ground, unless the clock is meant to start at once: `y: null` on the top surface, or, on a ledge or in a cave, the floor's height minus 12 (the wheel's radius). A bike standing on the ground there settles onto its suspension before the run and starts at rest; the clock starts on the rider's first input, or as soon as the bike moves by itself. Level means the ground under both wheels, 25 units either side of `x`, is at the same height: on a slope the bike rolls away, or on a gentle one creeps off its spot, and a start even a unit above the ground drops the bike, which starts the clock at once. A start in the air, or on a steep slope, is fine when it's meant: the clock starts as the bike drops or rolls away, so it's part of everyone's time.

The editor's **Start** tool places the start where you click, and snaps it onto the ground under its wheels when you click close to it; further away, it stays in the air. Select the start marker to move it (dragging snaps the same way) or change its facing in the inspector. A trail always has one start, so it cannot be deleted.

## Finish: `finish`

```js
finish: { x: 1800, y: null }
```

Like the start, the finish is a point. It is a flower at (`x`, `y`), floating 22 units above that point; `y: null` means it stands on the surface below. The flower floats, so don't leave it sitting on the ground: give `y` a number that lifts it clear, about 40 units above the surface, so the flower hangs about 60 up like a ground-anchored apple. It can also hang higher in the air, like any apple, where reaching it is part of the challenge. Place it with the editor's **Finish** tool, or select it and drag it. The run ends when the bike or rider touches the flower, from any side, once every apple is collected. The finish may be left or right of the start.

## Terrain materials

Each block sets its own material with its `material` property. Available presets are:

| Material | Intended character                       |
| -------- | ---------------------------------------- |
| `grass`  | Green surface with soil underneath       |
| `dirt`   | Warm loose-earth trail                   |
| `sand`   | Pale warm sand, bare by default          |
| `concrete` | Grey, hard terrain                     |
| `stone`  | Cobbled stone wall with a pale capstone edge |
| `sandstone` | Large cut blocks of warm sandstone, for temples and terraces |
| `redrock` | Natural red desert rock, for cliffs, canyons, hoodoos and arches |
| `rock` | Natural grey rock, cracked into angular blocks, for mountains, cliffs, caves and the underside of islands |
| `basalt` | Dark volcanic rock in upright, many-sided columns, for cliffs, sea stacks, lava tubes and the inside of a volcano |
| `ash` | Dark, loose volcanic ash and sand, for a cone's slopes, a black beach or a crust over basalt |
| `snow`   | Pale surface and cool subsurface         |
| `brick`  | Red brick with a lighter rideable edge   |
| `yellowbrick` | The same in pale yellow brick |
| `glazed` | Small glossy blue tiles with a gold edge, for gates and palaces |
| `wood`   | Staggered wooden planks with grain and knots |
| `bark`   | Rough upright bark under a pale cut edge, for giant stumps, hollow logs and the trunks of big trees |
| `hay` | Golden straw in loose layers, for haystacks and thatched roofs; a round block is a rolled bale |
| `copper` | Weathered green sheet metal with upright seams, for roofs and pipes |
| `steel` | Riveted blue-grey plates with a little rust, for ships, tanks, containers, girders and ramps |
| `rooftile` | Red clay roof tiles in overlapping rows |
| `plaster` | Smooth yellow-painted wall with worn patches and a few cracks, for houses |
| `plaster-white`, `plaster-red`, `plaster-blue` | The same wall painted white, red or blue, for a row of houses |
| `timber` | Half-timbered wall: dark beams over white plaster, fitted to the block |
| `glass`  | See-through panes that let light in; can break |

Material definitions live in `terrainMaterials` at the top of `js/materials.js`. Each preset controls fill, internal layers or pattern, edge colors, vegetation, and the wheel spray: its colors and how much the wheels throw up (`roost`), plenty on sand and snow, hardly any on hard ground, and on sand and snow the `tracks` the tyres press into the surface. Tyre grip is the same on every material. After a crash the rider slides farther on snow and stops sooner on sand.
Every material collides the same way except `glass`, which is judged by the block's shape. Its thickness and span are the short and long sides of the rectangle with the same area and perimeter as the block. That's exact for a rectangle at any angle, so a flat pane, an upright wall and a tilted plank all measure the same way. A bent or curved strip measures about as thick and as long as the strip itself, and a round or square blob measures as thick as it is wide:

- **Thick** (16 units or more): never breaks, like any other terrain.
- **Thin** (thinner than 16): has a strength, the speed at which a wheel, the frame or the rider must hit it (straight into the pane) to shatter it. Strength is `280 × (thickness / 8) × √(96 / span)` units/s, so thinner and longer panes are weaker. Riding along a pane barely pushes into it, so driving across thin glass is safe; slamming the wheels down or landing from high up is what breaks it. Resting weight counts as a 40 units/s hit, so only a pane weaker than that cannot carry the bike at all.

| Pane (thickness × span) | Strength (units/s) | Breaks on a landing from about |
| --- | --- | --- |
| 12 × 96 | 420 | 230 units up |
| 8 × 96 | 280 | 100 units up |
| 8 × 200 | 194 | 50 units up |
| 8 × 300 | 158 | 33 units up |
| 4 × 96 | 140 | 26 units up |
| 4 × 200 | 97 | 12 units up |
| 2 × 400 | 34 | cannot carry the bike |

A hit that doesn't break a pane but is harder than half the strength it has left cracks it, and the pane loses half the hit's speed from its strength. So landings at under half a pane's strength leave no mark, a landing at 60 % cracks it and the third one breaks it, and a landing at 90 % leaves deep cracks and the next one breaks it. Every hit within a quarter of a second of a crack belongs to the same landing: both wheels coming down count once, by the harder hit. Resting weight never cracks glass, but a pane cracked below 40 units/s gives way under the bike. Cracks show on the pane, and they and the lost strength last until the next attempt.

The same pane always breaks at the same hit, so replays and ghosts stay exact. Upright panes work the same way: riding into an 8 × 300 wall breaks it from about 160 units/s.

A pane that breaks is gone for the rest of the attempt, and the bike loses about a third of its speed into the pane going through. Retrying puts it back. The rider's head breaks thin glass rather than crashing on it. The thresholds are `GLASS_*` in `js/config.js`.

## Apples

Each apple has a horizontal and optional vertical position:

```js
apples: [
  { x: 300, y: null },
  { x: 700, y: 190 },
];
```

A numeric `y` is the apple's center and allows it to be placed freely in the world, including over gaps, on ledges, or in caves. `y: null` anchors the apple 60 units above the topmost surface at `x`; do not put a ground-anchored apple over a gap. The editor's **Apple** tool always places an apple at the exact clicked position.

An apple is collected the moment the player's hitbox touches the apple as drawn: the wheels' tyres, the frame between the axles, or the rider's head and body. A tyre overlapping the apple by a single pixel is enough, but riding close by is not, so place an apple where the route actually touches it. A ground-anchored apple is collected by riding underneath it; anything higher needs a hop or a wheelie.


## Nisse

A trail can hide one nisse, a small Danish gnome, as an optional collectible:

```js
nisse: { x: 1840, y: null },
```

`x` and `y` are where its feet stand; `y: null` stands it on the topmost surface at `x`. A trail without a nisse leaves the field out. The rider takes it by touching it, like an apple, but it never counts towards the apples: the finish opens without it, nothing points to it, and it doesn't change the trail's hash, so adding, moving or removing it keeps best times, ghosts and leaderboards. Finding it is remembered per trail in the rider's save, shown on the trail's card, and earns achievements. Put it off the main line, either truly hidden or where reaching it is a challenge in itself, with a skill the player already has (see `TRAILS_GUIDE.md`). Most trails don't have one: it is a collectible with achievements, so keep it a find. Don't add one by default, only when the trail has such a place. In the editor, set the Apple tool's **Place** to **Nisse**; placing it again moves it.

## Props

```js
props: [
  { x: 250, y: null, type: "tree", layer: "back" },
  { x: 650, y: 245, type: "rock", layer: "front" },
  { x: 900, y: null, type: "sign", layer: "front", text: "SLOW →" },
];
```

Available prop types are `tree`, `pine`, `sapling`, `pine-small`, `bush`, `fence`, `rock`, `boulder`, `pebbles`, `flowers`, `stump`, `cactus`, `cactus-small`, the desert props `palm`, `palm-small`, `skull`, `tumbleweed`, `car-wreck`, `water-tower`, `windmill`, `heat-haze`, `vulture`, `scrub`, `scrub-dry`, `dead-tree`, `charred-tree`, `wheel-eye`, `agave`, `agave-bloom`, `prickly-pear` and `lizard`, the coast props `shells`, `driftwood`, `crab`, `bunting`, `shipwreck`, `pail`, `pennant`, `shell-decor`, `beach-ball`, `parasol`, `parasol-blue`, `parasol-yellow`, `bathing-hut`, `bathing-hut-blue`, `bathing-hut-yellow`, `lobster-pots`, `bollard`, `fish-rack`, `anchor`, `lighthouse` and `lyme-grass`, the mountain props `cairn`, `cairn-bare`, `ski-lift`, `icicles`, `snow-pine`, `snow-pine-small`, `snow-rock`, `snow-crag`, `snowdrift`, `snowdrift-small`, `bent-tree`, `bent-tree-leafy`, `piste-pole`, `goat`, `hut` and `snowman`, `crystal`, `sign`, `smoke`, `steam-vent`, the woodland props `birch`, `fern`, `toadstools`, `fallen-log`, `log-pile`, `deer`, `squirrel`, `tent`, `fireplace` and `grass`, `corgi` (Coda), `rabbit`, the birds `flock`, `geese`, `gull`, `pigeon`, `crow` and `heron`, `peacock`, the farm animals `cow`, `cow-black`, `sheep` and `lamb`, the wall props `vines`, `roots`, `moss` and `ivy`, the farm props `oak-barrel`, `oak-barrel-apples`, `oak-barrels`, `crates`, `apple` (a small decorative apple to hang in trees or fill crates and the wheelbarrow; it is not collected), `ladder`, `wheelbarrow`, `scarecrow`, `beehive`, `sheaves`, `timber-railing`, `loft-hoist` and `tyre`, the street props `cone`, `barrier`, `dumpster`, `lamp`, `bird`, `bench` (a Copenhagen bench), `christiania-bike`, `bicycles`, `railing`, `post-iron`, `post-timber`, `pergola`, `pergola-wisteria`, `fountain`, `statue-andersen`, `statue-lur-blowers`, `traffic-light`, `bus-stop`, `cafe-table`, `hot-dog-cart` (a pølsevogn), `clothesline-wall`, `neon-wheel`, `neon-apple`, `neon-bar`, `sign-frame`, `globe-lamp`, `wall-lamp`, `strip-light`, `metro-train`, `metro-car`, `ferris-wheel` and `cat`, the rooftop props `chimney`, `chimney-small`, `roof-fan`, `air-conditioner`, `vent-pipes`, `aerial` and `satellite-dish`, the graffiti `graffiti`, `graffiti-hjul`, `graffiti-kbh`, `graffiti-apple`, `graffiti-wheelie` and `graffiti-coda`, the building-site props `crane`, `scaffolding`, `scaffolding-timber`, `trestle` and `trestle-heavy`, the cave props `hanging-roots`, `stalactites`, `long-stalactites`, `glow-worms`, `amber-crystal`, `goblins-gold`, `light-shaft`, `stalagmites`, `rock-column`, `rubble`, `gold-vein`, `mine-lamp`, `barrel`, `barrels`, `winch`, `winding-tower`, `lift-cage`, `drip`, `falling-dirt`, `floating-clods`, `lantern`, `lantern-hook`, `bats`, `mushrooms`, `minecart`, `mine-track`, `beams`, `pickaxe`, `shovel` and `bucket`, the water props `lily`, `reeds`, `seaweed`, `fish`, `duck`, `frog`, `boat`, `bubbles`, `dragonfly`, `mooring-posts`, `buoy` and `buoy-green`, the ships `galease`, `schooner`, `lightship`, `harbour-bus` and `narrowboat` with their parts `ship-mast`, `ship-mast-small`, `ship-bowsprit`, `ship-wheelhouse` and `lifeboat`, the `rainbow` in a waterfall's spray, the waterside props `bulrushes`, `bulrushes-small`, `fishing-rod` and `upturned-boat`, the trials-event props `tyre-wall`, `hay-bales`, `course-tape`, `banner`, `spectators`, `pit-board`, `petrol-can`, `marshal-start`, `marshal-finish` and `camera-tower`, the trail hints `warning-triangle`, `warning-bang`, `warning-skull`, `arrow-sign` and `halfway-flag`, the prison props `prison-fence`, `watchtower`, `jail-cell`, `escape-tunnel`, `ball-and-chain`, `wanted-poster` and `tally-marks`, the spider props `spiderweb`, `cobweb`, `spider` and `cocoon`, the dungeon props `dungeon-bars`, `portcullis`, `torch`, `hanging-chains`, `gibbet` and `skeleton`, the Danish props `flagpole` (Dannebrog), `mill` (a windmill), `farmhouse`, `mailbox`, `stall` (a self-serve roadside stall), `wind-turbine`, `water-wheel`, `water-screw` and `lookout-tower`, the doors `door`, `door-blue`, `door-wood`, `door-glazed`, `double-doors`, `double-doors-green`, `street-door`, `street-door-blue`, `street-door-red` and `nisse-door`, `graffiti`, the palace-garden props `hanging-flowers`, `hanging-flowers-purple`, `hanging-flowers-white`, `cypress`, `cypress-small`, `column`, `rosette`, `glazed-lion` and `wall-torch`, `clothesline`, the potted plants `pot-lemon`, `pot-box` and `pot-geranium`, the earthenware `jars`, the furniture `chair`, `table`, `bed`, `wing-chair`, `dresser`, `bornholm-clock` and `painting`, the windows `window`, `window-casement`, `window-shutters`, `window-small`, `window-arched`, `window-round`, `shop-window`, `shop-awning`, `shop-awning-green`, `dormer` and `dormer-copper`, the clocks `tower-clock`, `tower-clock-blue` and `street-clock`, the low mountain plants `heather` and `alpine-flowers`, the insects `butterflies` and `fireflies`, and the sprayed tutorial drawings `tutorial-gas`, `tutorial-brake`, `tutorial-lean`, `tutorial-lean-forward`, `tutorial-rotate`, `tutorial-flip`, `tutorial-light`, `tutorial-restart` and `tutorial-ledge`. `y: null` anchors a prop to the topmost surface at `x`; a numeric `y` places its ground/contact origin explicitly. `layer` may be `back` or `front`: `back`-layer props are drawn behind the terrain as well as the gameplay, while `front`-layer props are drawn in front of the gameplay.

Dress nature generously and set pieces sparingly. Trees, bushes, grass, flowers and rocks can fill a trail as much as the setting calls for, so it doesn't look bare, as long as they stay clear of the riding line. Pick only a few landmarks and characters (`farmhouse`, `mill`, `wind-turbine`, `flagpole`, `hut`, `scarecrow` and the like) to make the trail its own; each belongs to one trail, or a few at most. Coda (`corgi`) is an easter egg who already has his trail. See rules 10 and 11 in `TRAILS_GUIDE.md`.

A `rock` and a `boulder` take their colour from the ground they lie on: sandstone on `sand` and `sandstone`, red on `redrock`, grey with a little moss on `grass`, and plain grey on anything else. The `x` of a `tree`, `sapling`, `bush`, `cactus`, `rock` or `boulder` picks its shape, and that of `spectators` who turns up, so moving one a little may change it.

A `sign` prop carries an optional `text` string that is drawn on its board with the game's pixel font. Use signs sparingly, if at all: the player should work out what to do from the trail itself. Text wraps onto up to 4 lines of 10 characters; supported characters are `A`–`Z`, `0`–`9`, space, and `→` `←` `↑` `↓` `/` `.` `!` `+` `-` `:` `×` `'`. Lowercase is drawn as uppercase, anything else draws as `#`, and text that doesn't fit is cut off. In the editor's text field, typing `>`, `<` or `^` enters `→`, `←` or `↑`.

A `banner` and a `pit-board` take `text` too. A blank banner shows one of the made-up sponsors (Knobbly Tyres, Äpple Oil or Hjulben Racing), picked by its position; typing a sponsor's name shows that sponsor's banner, and any other text (up to 16 characters) is printed on a plain blue banner. A pit board shows its text (up to 4 characters) or, when blank, a position from `P1` to `P9`. Neither can be flipped, nor can the `halfway-flag`, so their text always reads the right way round. A `stall` takes `text` for its hand-painted sign, up to 2 lines of 9 characters with the banner's characters; blank, it reads `KARTOFLER 20 KR`.

Some event props react to the ride. `spectators` turn their heads to follow the rider, each from where they stand, and look up at a rider jumping over them; they cheer while the rider is close, duck when the rider crashes nearby and then wince until the restart. The marshals watch the rider the same way and wave their flag while the rider is close: `marshal-start` a green flag, `marshal-finish` the checkered one. The `camera-tower`'s camera and its operator turn to follow the rider, tipping down at a rider below, and its red tally light blinks. A crash nearby makes the marshals drop their flag and the camera operator duck, then wince like the spectators, while the camera keeps rolling. The `course-tape` flutters in the wind, its loose end blowing downwind. A `halfway-flag` is pale until the rider rides past it or jumps over it (going by on a level above or below, with terrain in between, doesn't count), when its beacon lights up and its timing board shows the ride time it was passed at, in the same format as the timer. `arrow-sign` points right; flip it to point left or rotate it to point up or down. The tutorial drawings are painted onto the rock like `graffiti`. All of this is decoration and never changes the ride.

The prison props react too. The guard in a `watchtower`'s window leans to watch the rider, and its searchlight sweeps slowly to and fro and swings round to lock on to the rider once they are below it and close; after dark it throws a beam and a bright spot where the beam meets the ground. The prisoner in a `jail-cell` lounges on the bunk until the rider comes by, then grips the bars and rattles them, watching the rider go, up or down too. In an `escape-tunnel` a prisoner peeks out and looks about, eyeing the rider and sinking back into the hole as the rider comes close. `tally-marks` are scratched into the rock like `graffiti`, and the `wanted-poster` can't be flipped, like the banner.

The dungeon props set the scene underground. `dungeon-bars` are iron bars that run from the roof down to the floor under each bar, like the support `beams`; out in the open they stand on their own with spear points. Set side by side every 60 units they make one long wall of bars, and now and then two of them are bent apart where someone squeezed through. A `portcullis` hangs from the roof down to the floor and grinds up into the roof as the rider comes, dropping again behind them. A `torch` burns on an iron stand, flickering and lighting the rock around it like a `lantern`. `hanging-chains` and a `gibbet` cage hang from the roof like the cave props, swaying in the draught and swinging after a hard landing nearby. A shackled `skeleton` turns its skull to watch the rider, its empty sockets looking up or down at them too, and its jaw chatters after a hard landing nearby. The bars and the hanging props can't be flipped or rotated.

Dannebrog flies from the `flagpole`, streaming downwind and rippling in the wind. The `mill` is a Danish windmill, a whitewashed base, a gallery and a dark shingled tower under a tarred cap, whose four sails turn slowly anticlockwise, faster in a stronger wind (about a turn every four seconds in a gale); it is a different thing from the desert's `windmill` pump. The `farmhouse` is a Danish half-timbered farmhouse seen long side on, a background landmark about 256 units wide: dark timber framing, limewashed white or yellow-ochre walls (picked by its x, so the editor shows what the game will), five white windows, a green door, hollyhocks against the ends and a thick hipped thatched roof with a smoking chimney. Its plinth follows the ground, its smoke blows downwind like the hut's, and after dark lamps are lit in most of its windows, never fewer than two, the same ones every night. The `mailbox` is a Danish post-red box with a post horn on a wooden post; its yellow flag hangs down until the rider rides past it (like passing a `halfway-flag`), then flips up for the rest of the ride. The `stall` is a self-serve roadside stand under a tarred roof with potatoes and strawberries on the counter and an honesty box: when the rider is close, the interact key (as with Coda) drops a coin into the box with a clink. A `wind-turbine` stands slim and hazy as though on the horizon, best on the `back` layer, its three blades turning slowly clockwise, faster in a stronger wind; after dark the red light on its nacelle blinks, in step with every other turbine's, like a real wind farm. A `water-wheel` is a mill's undershot wheel about 104 units across, turning slowly clockwise (flip it to turn the other way) with water running off its paddles as they rise out of the stream. Its `y` is the middle of its hub, and it turns in the highest water within reach of its paddles; with `y: null` it stands in the water at its `x` with its lowest paddles dipped in. Build the mill house it belongs to from terrain, with the wheel on the `back` layer beside it. The `lookout-tower` is a wooden lookout tower about 260 units tall, the kind at the edge of a Danish field or wood: splayed legs that stand on the ground under each one, cross braces, a ladder, a deck 164 above the ground behind a boarded parapet, and a shingled roof. `spectators` can stand on its deck. Both are landmarks, so keep each to a trail or two. With reduced motion the flag is simply up once passed, no coin is seen to drop, and the blades and the water wheel stand still. In the woods, a tuft of `grass` sways downwind and is pushed flat as the rider brushes through it, a `tent` glows from the lantern inside it after dark, like the `hut`'s window, and a `fireplace` is a ring of stones round burning logs: its flames flicker and throw sparks, its smoke blows downwind like the hut's, and it lights the ground round it like a `lantern`. On the street, the Copenhagen `bench` and the `christiania-bike` stand still. The tutorial drawings are sprayed on the rock, each a bike and the keys to press: `tutorial-gas` a bike pulling away with speed lines behind it (↑), `tutorial-brake` a bike pitched onto its front wheel with its rear lifting, the rider leaning back against it and an arrow tipping it back (↓ + ←), `tutorial-lean` a wheelie tipping back (←), `tutorial-lean-forward` a bike nosing down a drop (→), `tutorial-rotate` a bike spinning in mid-air inside a loop (←), `tutorial-flip` a bike turned to face back the way it came beside a U-turn (Space), `tutorial-light` a headlight beam (L), `tutorial-restart` a bike flipped over onto its rider's helmet (R), and `tutorial-ledge` a bike hanging from a ledge by its front wheel, with an arrow up over the lip (↑ + →).

`smoke` is a plume on its own, rising from its anchor and blown downwind like the hut's chimney smoke. Put it on top of a chimney built from terrain blocks: with `y: null` it sits on the topmost surface at its x. It can't be rotated. A `steam-vent` is a dark crack in the ground, about 16 wide, with pale steam rolling out of it up to about 130 units and leaning downwind: for a volcano, a hot spring or a street in the cold. A `wheel-eye` is a burning motorcycle wheel about 76 across with an eye for a hub, whose pupil follows the rider. It stands on its anchor, so give it a `y` to set it on top of a tower; it lights what is round it and can't be rotated. It is a landmark for a single trail.

The spider props hang from the rock above them like the cave props (or from their own anchor, under a branch say, when there is no roof), and fit themselves to the room under a low roof. A `spiderweb` trembles as the rider passes and its spider scurries up its anchor thread out of the way. A `cobweb` sags from the roof, its tatters stirring in the wind. A dangling `spider` lets itself down on a thread and climbs back up as the rider comes close, and a `cocoon` sways and twitches now and then.

Use the editor's **Prop** tool to place a prop. Select it to drag it, edit its type and layer in the inspector — plus its text, for signs, banners and pit boards — or remove it with **Delete Selection**, `Delete`, or `Backspace`.

## Spikes

Spikes are spinning spiked balls, similar to the killers in Elasto Mania. Touching the spike as drawn with the player's hitbox (the tyres, the frame between the axles, or the rider's head and body) ends the run. The tips are lethal, the gaps between them are not.

```js
spikes: [
  { x: 820, y: 240, radius: 18, spin: 1 },
  { x: 1300, y: 150, radius: 30, spin: -0.5 },
];
```

- `x` and `y` are the center of the spike in world space. A missing or `null` `y` rests the spike on the topmost surface at `x`.
- `radius` is the distance from the center to the spike tips, between `8` and `64` (default `18`). The drawn star's dark outline reaches 2 units past the radius, and its valleys sit at 56% of the radius around a solid round core.
- `spin` is rotations per second. Positive values spin clockwise, negative values spin counter-clockwise, and `0` keeps the spike still. The spin is part of the hit area: a rider can pass close to a gap that a tip is about to sweep through, or not.

Spikes float freely and do not collide with terrain. Use the editor's **Spike** tool to place one at the clicked position; the inspector edits its radius and spin, and the selected spike shows the reach of its tips as a dashed circle. Leave at least one bike length of clearance around the start position.

## Water

Water bodies are rectangles of water that the bike rides through. Water fills the open air inside the rectangle; terrain inside it stays solid, so a body drawn over a pit fills the pit up to its surface.

```js
water: [
  { x: 600, y: 330, width: 400, depth: 110 }
]
```

- `x` and `y` are the top-left corner in world space, so `y` is the water's surface.
- `width` and `depth` are the size, at least `16` and `8` (defaults `240` and `32`).
- Water up to `40` deep is a ford: the bike can ride through it, however hard it lands in it, but the water drags on it and slows it down. In deeper water the rider wipes out once a wheel is more than `40` under (measured from the surface to the wheel's bottom or the body's floor) and the water is over the rider's chest, so a wheel dipping into a hole or landing short at a bank is no wipe-out while the rider stays above it. The rider's head going under wipes them out in any water.
- After a crash the rider goes well under, then comes back up over a second or two and floats upright with the legs hanging below: a helmet just out of the water, a bare head lower with the chin at it. A rider and a knocked-off helmet floating at the surface bob on the drawn waves. The bike sinks.
- Riding or falling in splashes, and moving through water leaves a wake. Going into deep water lets go of bubbles, more the harder it hits: a rush off the rider, then a thinning trail, and burps from the sinking bike for a few seconds.
- The surface is drawn with waves from the trail's `wind`, as big as the stretch of open water allows: a pond only ripples, while a wide lake or a sea gets swell, with whitecaps in a gale. Shallow water stays low, and the water lies still against its banks. The bike, the rider, splashes and rain send ripples along it that bounce off the banks. All of this is drawn only: the bike and rider always meet a flat surface at the body's `y`, so tall waves on a sea are scenery rather than something to ride.
- After dark, whatever shines above the water shows in it as broken streaks swaying with the waves: neon, lamps, lit windows, a buoy. There is nothing to place for this, so a light on the bank or over the water is enough. Lights further up show deeper down, and by day, or in performance mode, nothing does.

### Lava

`kind: 'lava'` makes a body lava. It fills its rectangle as water does, but any touch of it ends the run, however shallow it is, and so does a touch of what it pours, falling or running along the ground. If it glows, it kills.

```js
water: [
  { x: 600, y: 390, width: 400, depth: 90, kind: 'lava' }
]
```

- It lies flat in any wind, with plates of crust drifting along its surface and sparks rising from it. It needs no lights placed near it: it shines by itself and lights the rock and the air around it, so a dark cave can be lit by lava alone.
- A body deeper than it is wide is drawn as a vent, its swirls climbing and its heat reaching further down: the throat of a volcano. There is no volcano piece to place. Build the cone from two blocks with a gap between them, `basalt` under a crust of `ash`, and set the lava in the gap. Draw a throat and the chamber under it as one body, as a second surface shows where two overlap, and keep the lava's rectangle inside the cone at the height of its surface.
- Lava in the air of a pit the rider falls into is a clean end to a miss. Leave its surface in view from the takeoff, and give the first one on a trail plenty of room.

### Water and lava that rise

`rise` makes the surface of a body climb during a run, whether it is water or lava:

```js
water: [
  { x: 0, y: 900, width: 2400, depth: 200, kind: 'lava', rise: { height: 1400, speed: 45, delay: 3 } }
]
```

- `height` is how far the surface climbs, `speed` how fast, in units a second from `1` to `1000` (default `40`), and `delay` how long it waits after the timer starts, in seconds (default `2`). It stops at the top. The bed stays where it is, so the body grows deeper.
- The level is the same at the same time in every run, so it can be raced, and a replay or a rewind shows it where it was. It waits with the timer at the start, and goes on rising after a crash.
- The rectangle has to be as wide as the space it will fill further up. What is open to the sky at a higher level is flooded as soon as the surface gets there, so build walls to hold it in where the ground beside the climb is lower.
- Start it below the rider and time it from a real run: `node scripts/playtest.mjs` reports the bot's time at each apple, and `(time − delay) × speed` is how far the surface has come by then. A good rider should feel it behind them and a slow one should be caught.
- What floats on rising water, such as a `boat` or a `lily`, goes up with it.

### Fireballs

`fireballs` makes lava throw balls of melt straight up, each on a beat of its own. A touch of one ends the run like the rest of the lava; the flames behind it do no harm.

```js
water: [
  { x: 600, y: 390, width: 400, depth: 90, kind: 'lava', fireballs: [{ position: 50, height: 220, every: 3.2, delay: 1 }] }
]
```

- `position` is where along the surface it comes up, from `0` at the left end to `100` at the right (default `50`), and `height` how far up it goes, from `40` to `2000` (default `240`).
- `every` is how many seconds there are from one throw to the next, up to `60` (default `3.2`), and `delay` when the first one comes, in seconds after the timer starts (at least `0.8`, default `1`). Nothing about it is random: the ball is at the same place at the same time in every run.
- A ball is in the air for `2 × √(height ÷ 350)` seconds, about `1.6` for one that goes `220` up. The lava swells into a pale dome for `0.8` seconds before each throw, so `every` is at least both together; validation says how soon a ball can come again.
- It flies through rock, so give it open air all the way up. Validation warns when there is ground in its way. From lava that rises, it starts at the level the lava has come to.
- Set the beat from a real run: `node scripts/playtest.mjs` lists each fireball and the bot's time at each apple. Pick a `delay` that has the ball down as a rider who never stops comes by, and put the gap where the swelling lava is in view from the run-up, so everyone else can time it.

### Waterfalls

Water stays in its rectangle unless you tell it to pour: over its left side, its right side or down its front. Wider falls and longer drops sound louder up close. Falling water throws spray and leaves the rider and bike dripping, but never pushes the bike. Drops landing in a pool make small ripples. None of the settings below change the trail's hash, except on lava, where what it pours ends a run.

- **Over a side:** `pourLeft: true` and `pourRight: true` make the water pour over that end and fall to the first ground or water below, at least `16` units down. Let the rectangle reach exactly to the edge of the ledge that holds it, with open water at the surface there: terrain or other water beyond the end holds it in, though not a back wall. An end held in by a pane of glass starts to pour when the glass breaks. Validation warns when the drop is too small or there is nothing to land on.
- **Down the front:** `spill: { width: 80, position: 50 }` makes the water pour over the front of the pool in a curtain `width` wide (at least `8`). `position` is where along the front: `0` at the left end, `50` in the middle (the default) and `100` at the right end. It runs down the front of the ground that holds the pool and on to the first ground or water below that, behind the rider, so it can fall across the route without hiding them. The ground under the pool has to end somewhere below, as a terrace, a bridge or an aqueduct does, or there is nowhere for it to land; validation warns about that.
- **Flowing on:** water stops where it first lands unless the pool has `flowsOn: true`. Then it finds its own way down from there. On a slope it runs downhill in a thin stream, into a pool or over an edge. On level ground it spreads into a puddle, and in a dip it gathers, and from there it pours on over the front if that is a deck, up to `80` thick; thicker ground keeps it. It stops for good in the first pool it reaches, which pours on only if it is set to itself. The streams and puddles are only drawn as well. Widen a pool's own fall to match the water that comes into it.

```js
water: [
  // A basin on a terrace, spilling down its front into the pool below.
  { x: 600, y: 97, width: 150, depth: 10, spill: { width: 70, position: 50 } },
  { x: 560, y: 320, width: 300, depth: 36 },
  // A trough that runs off its right end, over the edge of the ledge under it.
  { x: 900, y: 120, width: 200, depth: 12, pourRight: true }
]
```

A shallow basin sunk into a ledge, about `10` deep with sloping ends, is enough to feed a fall, and the bike rides through it easily. Stack them, each spilling into the next, for a cascade.

Use the editor's **Water** tool (`W`): drag a rectangle. Drag a body by the middle of its surface, or click open water to select it. The inspector edits width (keeping the body centred) and depth (keeping the surface), and says whether the body is a ford or deep. **Kind** makes it lava, and **Rise during a run** sets how far, how fast and when its surface climbs; a dashed line on the canvas shows the top of the climb. Lava has **Fireballs** as well: **Add** makes one, which the canvas shows at the top of its flight, and the settings under it say where it comes up, how high it goes, how often and when the first one comes. Under **Waterfalls** a checkbox each makes it pour over the left side, the right side and down the front. A side that is set to pour says how far it falls, or why it doesn't; the front has a width and a slider for its position. **Keep flowing where it lands** sets `flowsOn`, and says where the water ends up. Clicking a waterfall selects the water it comes from. The editor warns when water covers the start, or lies entirely inside terrain.

Trails without water may leave the field out. Water is part of the trail hash only when a trail has some.

## Weather

Weather settings are independent. All but `windDirection` range from `0` to `1`:

```js
weather: {
  sun: 0.8,
  clouds: 0.25,
  fog: 0.3,
  rain: 0.4,
  snow: 0,
  ash: 0,
  lightning: 0.2,
  wind: 0.5,
  windDirection: 'left'
}
```

- `sun`: sun size and strength. A bright daytime sun glares, with a halo and slow rays across the view that stay out of caves: faintly from about `sun: 0.65` at `noon`, fully from `sun: 0.9`; lower in the sky it glares less, but its rays stay longer and warmer. Rain, snow and lightning put the glare out, and fog dims it, though light haze shows the rays best. Terrain, a back wall or a cloud in front of the sun hides it, and its glare fades with it, so a city's buildings shade the street; glass lets it through. While something cuts across the sun its rays are strongest. The editor shows the glare beside the sun's level.
- `clouds`: sky cover, `0`–`1`. Low values are a few cumulus, round puffs on flattish bases, mostly small with the odd big one, which grow bigger and more numerous as the value rises, joined from about `0.25` by smaller, hazier ones far off above the hills. From about `0.55` a hazier deck of lumpy cloud fills in behind them, and from about `0.8` the cumulus melt into it until at `1` the sky is fully overcast: grey, with faint long rolls, the sunset's colours shut out and the sun only a faint glow through it, fainter still in rain. Every cloud is shaded alike, so its look stays steady as it drifts past the sun: a lit top, brightest on the sun's side of the sky, and shaded undersides, or warm ones when the sun is low; rain or lightning darkens them for a storm. Clouds only dim the sun, its glare and its shadows while one is in front of it.
- `fog`: mist. Each backdrop layer further back fades more into it and the sky pales. In play fog lies over the whole level and thickens as the value rises, thinning softly near the rider (a little more ahead than behind) so the ground close by can still be read; a lighter veil covers the rider too. Around `0.5` it is a light haze, and at `1` nothing more than about 5 m (roughly three bike lengths) from the bike can be seen. The editor shows only the backdrop fog.
- `rain`: how much rain falls: the number of drops, the screen tint, and the ambient rain volume. Low values are just a few drops; from about `0.6` it builds to a downpour at `1`. The wind sets its slant: straight down in a calm, about 10° at `wind: 0.25`, 45° at `0.6`, and driven nearly flat (about 72°) at `1`. Drops land on the first terrain or water they reach, splashing on the ground and rippling on water, so caves and overhangs stay dry.
- `snow`: how much snow falls. Low values are a few drifting flakes; from about `0.6` it builds to a blizzard at `1`. Flakes are light, so the wind drives them flatter than rain: a breeze tilts them a little, `wind: 0.5` about 50°, and a gale drives them nearly sideways (about 77°). Flakes sway as they fall, are nearer or further away, and settle briefly on the first terrain they reach; on water they melt. Caves and overhangs stay clear. Pair it with `clouds` for a grey winter sky, and with `wind` for a whiteout. Rain and snow can fall together for sleet, both blown by the same wind.
- `ash`: how much volcanic ash falls: soft grey flakes that tumble down slowly, with a few embers still glowing among them. Around `0.3` it is a steady drift and at `1` the air is thick with it. Even a breeze carries it along, and it lands like snow, on the first terrain or water it reaches. Pair it with `clouds` and a little `fog` for a darkened sky.
- `lightning`: strike frequency, flash strength, and thunder strength. Thunder follows the flash after a delay that grows with distance and comes from its side of the view: a close strike tears and bangs before rolling, a distant one is a long, muffled rumble.
- `wind`: how hard the wind blows, from still air at `0` to a gale at `1`. It sets the slant of rain and snow and moves every prop that stirs in the wind: flags (the `flagpole` and the `halfway-flag` droop in still air and stream straight out in a gale), the `course-tape`, chimney and fire smoke, the fire's flames and sparks, `grass`, `flowers`, `fern`, `reeds`, `ivy`, `vines`, hanging flowers, the `ski-lift` chair, a `banner`'s cloth, the little flags of `bunting`, the washing on a `clothesline` or `clothesline-wall`, a `pennant`, the snow streaming off a `snowdrift`, the load on a `crane`'s cable the bucket on a `scaffolding-timber`'s hoist and the sacks on a `loft-hoist`, the `scarecrow`'s straw, a `tent`'s loose door flaps, how fast a `windmill` turns and a `tumbleweed` rolls, and, more gently, cobwebs, cocoons, spiderwebs, hanging chains and a `lantern` on its chain. Trees bend in it: the crowns of the `tree`, `birch`, `cypress`, `cypress-small`, `sapling`, `pine`, `pine-small`, `snow-pine` and `snow-pine-small` lean and sway downwind, with gusts passing through a stand one tree after another, and a `bush` stirs half as much. In a light breeze only the treetops tip now and then; in a gale they lean and sway by up to two art pixels. The fronds of a `palm` or `palm-small` each flutter in their own time and lean further downwind as the wind rises, until a gale streams the whole crown out one way. Above about `0.25` the gusts also show as pale swirls of air blowing through the trail, more and faster as the wind rises. Most skim the ground and follow it over hills; the rest fly high. They only blow through open air, never through the terrain, a cave or the space under an overhang, the same places rain and snow can't reach. They are fewer and fainter in rain, which already shows the wind, and broken into whirling flakes in snow. With reduced motion the trees hold still and there are no swirls. It also sets the wind's sound. A light breeze (up to about `0.2`) is near silent; a strong wind roars, and whistles as it nears a gale.
- `windDirection`: which way the wind blows, `'left'` or `'right'`. Everything blows the same way, flipped props included: flipping a crane or a ski lift only mirrors its art.

The defaults, which a new trail starts with, are a sunny day with some glare, a few clouds and a light breeze blowing left: `sun: 0.65`, `clouds: 0.2`, `wind: 0.25`, `windDirection: 'left'` and everything else `0`. Any setting may be omitted and takes its default, but trails should spell them out, as the editor does; only `ash` may be left out of a trail that has none. Unknown settings are dropped. Weather is decoration only: it never changes the ride, and it is not part of the trail hash.

The editor groups the settings into **Sky**, **Precipitation** and **Wind**, after **Time of day** (an hour slider with **Morning**, **Noon**, **Evening** and **Night** buttons for the classic times) and **Scenery** (the backdrop), with a windsock beside the wind's direction that shows how hard it blows. The **Weather** presets (Clear, Breezy, Overcast, Drizzle, Storm, Sleet, Blizzard, Gale and Ashfall) set every setting except the wind's direction at once, as a starting point to adjust.

## Time of day and backdrop

```js
timeOfDay: 19,
backdrop: 'desert'
```

Both are optional, and each is independent of the other.

`timeOfDay` is the hour of the day, a whole number from `0` (midnight) to `23`, and sets the sky, sun, hill and light colours, and how the scene is lit. No value means noon (`12`); other numbers are rounded and wrapped round the clock, and anything else is noon. The day is blended from a few looks on the clock, and every hour between two is a mix of them:

| Hour | Look |
| --- | --- |
| `0`–`4`, `22`–`23` | Night: a dark blue sky with the moon and stars |
| `6` | Dawn: a pink horizon, the sun low, the last stars going out |
| `7` | Morning: soft, warm light, the sun still low |
| `10`–`16` | Noon: full daylight, the sun high |
| `19` | Evening: a golden sky and a large, low, orange sun |
| `20` | Dusk: the blue hour, the sun's last glow on the horizon and the first stars |

So `5` is halfway from night to dawn, `8` and `9` warm into noon, `17` and `18` turn golden, and at `21` the moon rises. The classic times are `7` (morning), `12` (noon), `19` (evening) and `0` (night), the editor's help points. From about dusk until after dawn (`18` to `6`), the finish, the city windows, lamps and crane lights are lit. The *Night Rider* and *Night Owl* achievements count `21` to `4` as night.

On a clear night (`21` to `4`, `clouds` up to `0.4`, hardly any rain or fog and no snow or lightning) about one ride in ten sees a shooting star.

Lighting comes from the terrain and its back walls (see below). Air open to the sky, above the terrain or with no back wall behind it, gets the time of day's light, which fades in through cave mouths and in from the edges of back walls, so a cave closed off by a back wall is dark at any time of day. Air in front of a back wall that sees enough of the sky, such as under a wide overhang, stays lit, with only a soft shade right beneath it. Rock takes the light at its surface and darkens with depth: hardly at all at noon, a little in the morning, more in the evening, and quickly at night. Thin slits under ledges, and small sealed hollows in front of a back wall, are lit like the rock around them. Lanterns, lift cages, glowing mushrooms, glow-worms, blue and amber crystals, goblin's gold, light shafts, mine lamps, traffic lights, lamps, bus stops, hot dog carts, neon signs and crane lights and the bike's headlight and tail light cast light of their own, which only reaches the surface of the rock. Apples, spikes and the finish get no light of their own, so in the dark they are only seen where some light reaches them; it is up to the trail to light what the rider should see. Rain softens the light, and lightning lights up the whole scene.

`backdrop` picks the shapes of the two parallax layers behind the terrain. Valid values are `hills`, `mountains`, `forest`, `desert`, `city`, `town`, `coast`, `volcano` and `babylon`; anything else, or no value, means `hills`, and `hills` is not stored. `town` is an old town of low gabled houses with a church spire or a dome here and there, where `city` has towers. `coast` is for tropical islands: the open sea out to a level horizon with an island on it now and then, and a beach with palms on a low green bank in front. `volcano` has a smoking, erupting cone on the horizon among lower ones, and dark ground in front with charred trees and cracks that glow. `babylon` is an old city over a river: a stepped temple tower and a blue gate above flat roofs and a wall, with date palms and barley fields on this side. It suits sandstone and glazed brick.

The theme sets the shapes and the time of day sets the colours, so all combinations work.

## Props: `flip`, `rotation` and wall props

Props sit under `props`, alongside the `terrainBlocks` terrain.

A prop that faces a way may carry `flip: true`, which mirrors it left to right, so it faces left. It is omitted when the prop is not flipped. Those props are the animals (`fish`, `duck`, `frog`, `dragonfly`, `squirrel`, `corgi`, `rabbit`, `cat`, `deer`, `goat`, `cow`, `cow-black`, `sheep`, `lamb`, `lizard`, `bird`, `gull`, `pigeon`, `crow`, `heron`, `peacock` and `vulture`), the figures (`scarecrow`, `snowman`, `statue-andersen`, `skeleton`, `spectators`, `marshal-start`, `marshal-finish` and `camera-tower`), the vehicles (`boat`, `upturned-boat`, `wheelbarrow`, `car-wreck`, `shipwreck`, `christiania-bike`, `crane` and `metro-train`), the ships (`galease`, `schooner`, `lightship`, `harbour-bus`, `narrowboat`, `ship-mast`, `ship-mast-small` and `ship-bowsprit`), the `ski-lift`, the `ladder`, a `chair` and a `bed`, the `fishing-rod`, the `anchor`, the `pickaxe`, the `arrow-sign`, the `winch`, the `winding-tower`, the `lantern-hook`, the `water-wheel`, the `water-screw`, the `glazed-lion`, the `bent-tree` and the `bent-tree-leafy`. Every other prop is lit from the right like the terrain, so mirrored it would be lit from the left; `flip` on one of them is dropped when the trail is loaded.

A prop may also carry `rotation`, in degrees clockwise about its anchor, from -180 to 180 (other values wrap into that range, and it is rounded to 0.1°). It is omitted when the prop is not rotated. Unrotated props tilt with the slope they stand on and sink a little into it; a rotated prop does neither, so its `rotation` is its whole angle. It turns after any `flip`. The wall props `vines` and `roots` still find their wall and then turn about their anchor, and `graffiti`, a `gold-vein`, a `rosette` and a `glazed-lion` turn about their anchor before they are clipped to the rock. A `light-shaft` turns its beam about the crack in the roof. Props that move about, hang from a ceiling, spread along the rock or sit in water ignore it: `moss`, `goblins-gold`, `tumbleweed`, `heat-haze`, `vulture`, `ski-lift`, `squirrel`, `corgi`, `rabbit`, `cat`, `deer`, `goat`, `cow`, `cow-black`, `sheep`, `lamb`, `lizard`, `crab`, `beach-ball`, `bird`, `gull`, `pigeon`, `crow`, `heron`, `peacock`, `flock`, `geese`, `fishing-rod`, `loft-hoist`, `water-wheel`, `water-screw`, `hanging-roots`, `stalactites`, `long-stalactites`, `glow-worms`, `drip`, `falling-dirt`, `floating-clods`, `icicles`, `lantern`, `lantern-hook`, `bats`, `minecart`, `mine-track`, `lift-cage`, `winding-tower`, `beams`, `trestle`, `trestle-heavy`, `post-iron`, `post-timber`, `pergola`, `pergola-wisteria`, `scaffolding`, `scaffolding-timber`, `stalagmites`, `rock-column`, `column`, `rubble`, `mine-lamp`, `wall-torch`, `wall-lamp`, `strip-light`, `hanging-flowers`, `hanging-flowers-purple`, `hanging-flowers-white`, `clothesline`, `clothesline-wall`, `neon-wheel`, `neon-apple`, `neon-bar`, `heather`, `alpine-flowers`, `butterflies`, `fireflies`, `rainbow`, `lily`, `reeds`, `seaweed`, `fish`, `duck`, `mooring-posts`, `buoy` and `buoy-green`. Rotation is decoration only and does not change the trail's hash.

```js
{ x: 640, y: 300, type: "rock", layer: "front", rotation: 30 }
```

Four props attach to a wall rather than standing on the ground, and grow toward the open air:

| Prop | Place it | It draws |
| --- | --- | --- |
| `vines` | Just past the top corner of a cliff | Leafy strands hanging down the face, as far as the drop to the floor below allows, swaying in the wind and swinging after a hard landing nearby |
| `roots` | On a wall face | Twisted roots growing out of the rock and drooping down |
| `moss` | On any surface: a wall face, a slope, a top or the underside of an overhang | Cushions of moss lying along the surface whichever way it faces, lit from the upper right, with spore capsules standing up off it and drips hanging under it where there's room. It finds its own angle, so it can't be rotated |
| `ivy` | At the foot of a wall, or on its face | A mat of ivy climbing the face from its anchor, as high as the face goes (up to 120), its outer leaves stirring in the wind |

They find the rock by sampling up to 22 units either side, so they can be clicked slightly into the rock or slightly into the air. They are decoration only — nothing collides with them.

The farm props are decoration as well. The `ladder` leans to the right, so put it just left of a tree trunk, or flip it to lean the other way. The `scarecrow` turns its head to watch the rider go past and glances up or down at them, and the bees around the `beehive` buzz in place; both are visual only and stay still with reduced motion. `sheaves` are three sheaves of wheat leaning on each other to dry, 58 tall and about 70 wide: dot them over a harvested field or stand them in a barn. The `tyre` is half-buried and sits a little below its anchor, so its dirt blends into the ground.

The desert props are decoration as well. A `tumbleweed` is blown along the ground downwind, faster the stronger the `wind`, bouncing a little and fading out after up to 360 units or where it reaches a wall or a drop, then rolls in again; where it has no room, or in still air (`wind` under `0.1`), it just rocks where it lies. The `windmill` pump's blades barely turn in still air and spin to a blur in a gale. `heat-haze` makes the scene shimmer for about 80 units each way and 44 units up from its anchor; on the `front` layer it shimmers the rider too. It is left out with reduced motion and with simple scenery. A `vulture` circles its anchor, or 170 units above the ground with `y: null`. When the rider crashes within about 640 units of it, with no terrain in between, it glides down a moment later and lands on the ground beside them, where it stands watching until the next attempt. The `car-wreck` is half-buried and sits a little below its anchor, so its sand drifts blend into the ground. A `palm` is a coconut palm about 210 units tall, its trunk bowing out to the right and its crown about 180 units wide in still air, and a `palm-small` a young one about 85 tall and 100 wide, with no coconuts yet. A hard landing within 160 units of a `palm` knocks one of its three coconuts down, which bounces, rolls a little way away from the landing and lies there for the rest of the ride. Once all three are down, the palm is bare until the next attempt. With reduced motion, the tumbleweed, windmill, vulture and palm fronds stay still, the vulture does not come down and no coconuts fall. All of them are visual only.

The coast props are decoration too. `shells` are a small scatter of seashells, a mussel and a starfish, each lying on the ground under it, in one of three layouts picked by the prop's x. `driftwood` is a sun-bleached log about 2 m long, half sunk in the sand, and the `shipwreck` a wooden fishing boat about 7 m long sunk in the sand to its waterline, broken open amidships with its mast snapped, best on the `back` layer; both tilt with the slope they lie on, like the `car-wreck`, and the shipwreck also lies on a seabed under water or on a dried-up lake. A `crab`, red or the green-brown of a shore crab (picked by its x), scuttles sideways about its anchor and now and then waves its claws. When the rider comes close it raises them and digs itself into the ground; a wheel that reaches it first bowls it over, and it lies on its back kicking its legs before it rights itself and digs in after all. `bunting` is a line of party pennants sagging between two poles 192 units apart, each pole standing on the ground under it; the flags hang straight in still air and flutter and lean downwind in a wind. The beach toys go with them. A `pail` is a plastic bucket with a spade stuck in the sand beside it, red, yellow or blue, picked by its x. A `pennant` is a triangular flag on a stick about 2.4 m tall, red, yellow, teal or white with a red stripe (picked by its x), flying out downwind and rippling like the flagpole's flag; it looks good along battlements. `shell-decor` is shells, sea glass and pebbles pressed into a wall, a rosette round a starfish, a frieze or a scatter, picked by its x: give it a `y` to hang it on a back wall, as without one it sits on the ground. A `beach-ball` rests on the ground at its anchor until a wheel or the rider touches it, and from then on goes wherever the wheels and the rider, riding or thrown, push it for the rest of the ride: it bounces off the ground and off walls, rolls to a stop, and floats on water. With reduced motion the crab sits still, and is simply gone once startled, and the flags hang straight, but the beach ball still goes where the rider pushes it. All of them are visual only.

More coast props furnish the beach. A `parasol` (red, with `parasol-blue` and `parasol-yellow`) is about 120 units tall and leans to the left over a towel with a bottle of sun lotion and a straw hat; its hem flutters downwind. A `bathing-hut` (red, with `bathing-hut-blue` and `bathing-hut-yellow`) is about 112 tall and stands upright on piles that reach up to 40 units down a slope; in a row they go 80 units apart. `lobster-pots` are three pots and a heap of net, about 130 units wide, that tilt with the ground. `lyme-grass` is a blue-green tuft of dune grass about 90 tall: it bends in the wind and parts for the rider like `grass`. All of them are visual only.

A harbour has its own. A `bollard` is a cast-iron one 26 tall with a rope made fast to it, and a `fish-rack` is 140 wide and 76 tall, with split fish hung up to dry; both stand upright on a slope. An `anchor` is a ship's anchor put ashore, 120 wide and about 100 tall, leaning on its wooden stock, for a quay or a beach. A `timber-railing` is a panel 36 tall that follows the ground or deck under it: put panels 84 units apart to share a post, on a pier, a bridge or a balcony. A `loft-hoist` is the beam over a warehouse's or a mill's loft door: its `y` is where the beam comes out of the wall, and from it three sacks hang about 120 units down, 52 out to the right (or, with `flip`, to the left), swinging in the wind.

A `lighthouse` is a red and white tower 300 tall on a stone foot about 100 wide, for a breakwater, an island or a headland. It stands upright on a slope. After dark its lamp and windows are lit, and two beams turn slowly round it, reaching about 420 units out on either side 240 above the ground, so leave open sky beside it and check that the camera shows its top.

The dry country has its own plants. A `scrub` is a low grey-green bush with yellow flowers and a `scrub-dry` a dead one. A `dead-tree` is bleached and bare, about 124 units tall, and a `charred-tree` is what lava leaves of one: black, about 118 tall, with embers still alight in its bark, which glow after dark but light nothing. An `agave` is a rosette of spiked leaves, and an `agave-bloom` the same with its flower stalk, about 132 tall; an agave flowers once in its life, so one in bloom is a landmark among several that are not. A `prickly-pear` is a cactus about 94 tall with red fruit. A `lizard` basks in the sun, doing a few push-ups now and then, until the rider comes within 90 units (and 80 above or below), then darts off along the ground, up to 260 units, and is gone; with reduced motion it simply disappears. All of them are visual only.

The mountain props are decoration too. `icicles` hang from the rock above them like the cave's ceiling props, up to 40 units long and shorter where the floor is close, and meltwater drips off the longest one. A `ski-lift` pylon carries a stretch of rope with a chair riding slowly along it, swinging further and pushed downwind in a stronger wind. The rope runs 160 units each way and climbs to the right (to the left when flipped), so the pylon can stand at the foot of or on a hill. A `snow-pine` is a big pine under snow; a hard landing within 180 units of it shakes its crown and knocks puffs of snow off its boughs. The `hut`'s chimney smoke blows downwind, like the snow and rain, and leans further in stronger wind; after dark its window glows with firelight. The `snowman` watches the rider go by, like the `scarecrow`, and glances up or down at them. With reduced motion, the chair, smoke and drips stay still and landings do not shake the pines. All of them are visual only.

More mountain props dress the snow. A `snow-pine-small` is the small pine under snow. A `snow-rock` is a low outcrop about 3 m across and a `snow-crag` a split rock about 3 m tall; both tilt with the slope. A `snowdrift` is about 5.5 m long and 1 m high, and a `snowdrift-small` about two thirds of that. They follow the ground, lie the way the trail's wind blows, and from a `wind` of `0.15` snow streams off their crests. They are only decoration, so keep them off the riding line and away from landings, where they can look like a bump. A `bent-tree` is a bare, snowy tree that a lifetime of wind has bent to the right, or to the left with `flip`: make it lean the way the wind blows. A `bent-tree-leafy` is the same tree in leaf, without the snow, for a cliff or a hilltop in summer; it stirs in the wind. In the same way, a `cairn` has snow on its stones and a `cairn-bare` has none. A `piste-pole` is an orange pole about 3 m tall; a row of them, evenly spaced, shows where the ground goes in fog. All of them are visual only.

The `goat` is an alpine ibex. It stands where it was placed, looking over its shoulder now and then, and turns its head to a rider within 340 units (and 240 above or below). When the rider comes within 170 units (and 150 above or below), it freezes for a moment, then leaps away from them along the ground, up to 360 units from its anchor and over steps up to 40 high, stopping at walls and drops, and fades out. `flip` sets which way it faces. With reduced motion it stands still, and simply disappears when startled. Like the deer, give it to one trail rather than many. It is visual only.

The `squirrel` is woodland decoration. It sits on the ground nibbling a nut until the rider comes close, then runs along the ground to the nearest `tree`, `pine`, `snow-pine`, `snow-pine-small`, `birch`, `sapling` or `pine-small` within 240 units, climbs the trunk and hides in the crown. It only runs to a tree standing on the ground it can run along, without walls or drops in the way; with no such tree it dashes off away from the rider and fades out. With reduced motion it simply disappears. Put it in the same `layer` as its tree, so it climbs up the front of the trunk.

The `corgi` is Coda, a tri-colour Pembroke Welsh Corgi. He potters about within 80 units of his anchor, sitting, sniffing the ground, standing about and woofing now and then. When the rider comes within 160 units (and 90 above or below), he woofs, runs over and stops a little short of them, wagging and woofing, until they are 300 units away; then he trots home. He only goes along the ground either side of his anchor, up to 220 units, and stops at walls and drops. His woof can be heard when he is on screen. When the rider is close to him (within 64 units either side and 72 above or below), the interact key (`E` by default, shown over his head; d-pad down on a gamepad; a tap on touch screens) tells him to sit: he sits and pants with a wagging tail for 12 seconds, or until the rider leaves. The key only shows, and only works, while the rider is that close. `flip` sets which way he first faces. With reduced motion he sits still at his anchor.

The other woodland props dress a forest floor. A `birch` is about as tall as the big pine, with a white trunk and an airy crown. A `fern` comes in three sizes, picked by its x, and parts as the rider brushes through it. `toadstools` are three red fly agarics or three brown ceps, picked by their x; unlike the cave's `mushrooms` they don't glow. A `fallen-log` is a mossy trunk about 4 m long and a `log-pile` sawn logs stacked between two stakes; both tilt with the slope they lie on, so they look best on gentle ground. All of them are visual only.

The `deer` is a red deer stag. It grazes where it was placed, looking up now and then, and for as long as a rider is within 360 units (and 240 above or below). When the rider comes within 190 units (and 150 above or below), it freezes for a moment, then bounds away from them along the ground, up to 420 units from its anchor, stopping at walls and drops, and fades out. `flip` sets which way it faces. With reduced motion it stands still with its head up, and simply disappears when startled. It is a character to remember, so give it to one trail rather than many. It is visual only.

The `rabbit` is a grey-brown wild rabbit, or a mountain hare in its white winter coat when it stands on `snow`. It hops about within 60 units of its anchor, a few short hops at a time, and between hops sits, nibbles the grass or sits up to look about. When the rider comes within 130 units (and 110 above or below), it freezes for a moment, then bounds away from them in long leaps along the ground, up to 200 units from its anchor, stopping at walls and drops, and fades out. `flip` sets which way it first faces. With reduced motion it sits still at its anchor, and simply disappears when startled. It is visual only.

The street and building-site props are decoration too. A `lamp` comes on from dusk until after dawn (from `18` to `6`) and wherever else it is dark, such as in a cave, shining a beam down from its head, and a `crane` shows blinking warning lights at the same times. A `bird` takes off and flies away when the rider comes close; with reduced motion it simply disappears. The `crane` is tall and meant for the `back` layer. The two scaffolds fit themselves to where they stand. `scaffolding` is steel tube scaffolding two bays (208) wide, and `scaffolding-timber` is old timber scaffolding, poles lashed with rope, 128 wide, with a ladder to its first lift and a hoist whose bucket swings in the wind, at home in any age before steel. Copies of one placed side by side a frame apart (208 or 128) on the same ground make one scaffold whose lifts line up. Give it a numeric `y` on the ground, since with `y: null` it stands on the topmost surface, which may be a plank laid across it. To have the rider climb one, put it on the `back` layer and lay level terrain planks across it: its lifts sit at the planks' heights, the highest plank sets how tall it stands, with a guard rail above it, and it adds lifts of its own boards between planks that are far apart. With no planks it rises to the top of the back wall behind it, and out in the open the steel one stands a lift tall and the timber one two. The lifts it adds carry its own boards and loads, and a steel one of three lifts or more has debris netting over the top one. A `trestle` holds up a ramp or a walkway: an 80-wide bay from its anchor to the right, with a timber post at each end that stands on the ground nearest its anchor with something built over it, and reaches up to the underside of that (up to 560 up), with ties lashed across and braces between. A `trestle-heavy` is the same bay in squared timber, with beams bolted across every 72 up from the ground and crossed braces, for a railway bridge, a pier or a wooden coaster. Put bays of either 80 apart to share their posts. Place it anywhere under the ramp, or on the ramp with `y: null`, and a row of them 80 apart along it. A prop is drawn in front of back walls, so a scaffold the rider passes behind a facade or a statue stands in front of it. On the `front` layer the rider shows through a scaffold as a silhouette.

More props fill the city's streets and roofs. A `traffic-light` (about 120 tall) changes from red to red and yellow, green and yellow, each at its own point in the cycle by its `x`, and its lamps glow after dark; the small signal under it is the bicycles'. It is scenery, not an instruction: nothing happens to a rider who crosses on red. A `bus-stop` is a glass shelter with a bench, and its sign stands to the left of it, about 180 units in all; its poster is lit from behind after dark. A `cafe-table` is a table and two chairs under a parasol about 100 wide, whose hem flutters downwind. A `chimney` has three clay pots and a `chimney-small` one; both stand upright on a pitched roof, their bricks cut to it, up to 48 units down. That goes for a roof built from back walls too: give the chimney a `y` within 24 units of the roof's surface at its `x`. Put `smoke` on a chimney with its `y` at the top of a pot: 80 above the roof for the tallest on a `chimney`, 60 for a `chimney-small`. A `roof-fan` turns with the wind, an `air-conditioner`'s fan at one steady speed, and `vent-pipes`, an `aerial` (about 110 tall) and a `satellite-dish` stand still. The `cat` is ginger. It strolls up to 56 units either side of its anchor, and in between sits, washes a paw or naps. When the rider comes within 180 units (and 130 above or below), it arches its back at them, then runs off the other way, up to 440 units along the ground until a wall or a drop, and is gone; with reduced motion it simply disappears. Like the deer and the goat it is a treat, so keep it to one trail.

Night life and washing suit the city too. A `hot-dog-cart` is a red pølsevogn about 135 long and 110 tall with a hot dog on its roof; it tilts with the ground, and after dark its hatch and a row of bulbs light up and throw light on the wall behind it. It is a landmark, so keep it to one trail. The neon signs `neon-wheel` (64 across), `neon-apple` (48 wide) and `neon-bar` (88 wide) hang on a wall, their `y` the middle of the sign (with `y: null`, 130 above the ground). They are off by day; after dark they light the wall round them aqua, red or pink, up to about 130 units away, so put one where colour helps the rider see. A `clothesline-wall` is washing on a line between two walls: put it anywhere in the gap, its `y` the height of the line (with `y: null`, 120 above the ground), and it reaches to the nearest terrain or back wall within 160 units each way. On a side with no wall it ends in the air 110 away. In front of a back wall it looks only for terrain. The washing hangs up to about 60 below it. A `clothesline` is the same between two wooden posts 184 apart and 62 tall, each standing on the ground under it, for a farm or a garden. What hangs on either depends on its `x` and on how much room there is.

A `sign-frame` is the steel lattice a neon sign stands on, 124 wide and 92 tall. Its posts run down to the surface under them, so it stands on a pitched roof; give a sign a `y` so that it sits on the top rail or hangs in front of the lattice, and put two frames 120 apart under a wide one. A `globe-lamp` is a red cast-iron lamp about 130 tall with a glass globe in a copper cage, for a bridge, a quay or a square; after dark it lights everything round it, where a `lamp` shines a beam down. A `wall-lamp` is a small iron lantern under a copper cap, 42 tall, on a bracket fixed to a back wall, for a hall, a gateway, a church or the pier of a bridge: give it a `y`, the middle of its glass (with `y: null` it hangs 84 above the ground). It too is lit only after dark. A `strip-light` is a white tube 80 wide under the roof over its anchor, for a metro station, a tunnel, a garage or a market hall, and is always on. It follows a sloping roof; placed more than 24 below the roof, as in a tall hall, it hangs level on two rods. One every 200 or so lights a tunnel from end to end. A `metro-train` is the leading carriage of a driverless train, its nose to the right, or to the left with `flip`, and a `metro-car` the carriage behind it. Each is 280 long and about 120 tall, so place them 280 apart, with a flipped `metro-train` at the other end. After dark, and in a tunnel, the light from their windows falls on the platform. A `ferris-wheel` turns slowly, once a minute, its twelve cabins hanging level. It is about 320 across and 344 tall, and its bulbs and tubes light up after dark. It is a landmark, so keep it to one trail. With reduced motion it stands still. All of these are scenery: the rider can't board them.

An `oak-barrel` (28 wide and 34 tall) has its lid on, an `oak-barrel-apples` is heaped with apples, and `oak-barrels` are three stacked 78 tall, the top one full of apples. The apples are not collected. All stand upright on a slope, for an orchard, a farm or a mill; the `barrel` and `barrels` of a mine are darker.

Furniture is for a room in the back wall, or what is left of one. A `chair` is a kitchen chair 36 tall, seen from its side and facing right; a `table` is 64 wide and 26 tall, a `bed` 76 long with its head on the left, and a `wing-chair` an armchair 40 wide. A `dresser` holds plates and cups, 48 wide and 72 tall, and a `bornholm-clock` is a red longcase clock 76 tall. They stand on the ground and tilt with it; rotate one that has been thrown about. A `painting`, 34 wide, hangs on a wall: give it a `y`, the bottom of its frame, and a `rotation` if it should hang crooked. None of it moves.

Doors stand against a back wall, on a step whose footing reaches down to the ground on a slope. A `door` is a plank door in a timber frame, 44 wide and 62 tall, for a mill, a barn or a cottage: green, blue (`door-blue`) or bare wood (`door-wood`). A `door-glazed` is a blue-grey house door in the same frame, four panes over two panels; like a window's, its glass is lit in about half of them after dark, so give it a `y`. `double-doors` are a pair of boarded doors in a stone surround, 116 wide and 82 tall, for a warehouse, a barn or a boathouse, and `double-doors-green` a green pair with panes in the top that light up in the same way. A `street-door` is a Copenhagen town house's double door under a fanlight, 60 wide and 92 tall: green, blue (`street-door-blue`) or red (`street-door-red`). A `nisse-door` is a nisse's own front door, only 42 tall, with firelight in the heart cut in it and its clogs outside. It tells riders a nisse lives nearby, so leave it out where the nisse is meant to be a surprise, and keep it to one trail. Doors are scenery and never open.

A `pot-lemon` (about 80 tall), a `pot-box` (a clipped ball, about 55) and a `pot-geranium` (about 40) are terracotta pots for a garden, a café or a doorstep; give a `pot-geranium` a `y` to stand it on a window sill. `jars` are three earthenware jars standing together, about 60 wide and 30 tall, for a storeroom, a market, a rooftop or a tomb: tall storage jars, round water jars and small jugs in red-brown Nile clay or buff clay, some with a painted band. Which three, and how they stand, is picked by their x. Give them a `y` to stand them on a shelf. The windows are set into a building's wall and stand on their sills, so give each a `y`, the top of its sill: a `window` is a white-framed town window 28 wide and 44 tall, two casements under a transom; a `window-casement` the same size without the transom, each casement three panes high; a `window-shutters` the same with green shutters folded open either side; a `window-small` an attic or dormer window 24 wide and 30 tall; a `window-arched` a tall window with a round top in a stone surround, for a church or a hall; a `window-round` a round window in a stone ring; and a `shop-window` a green-painted shopfront about 100 wide, three big panes over a panelled riser, standing on the pavement. A `shop-awning` is a blue shopfront the same size under a red-striped cloth awning whose valance stirs in the wind, and `shop-awning-green` a wine-red one under a green-striped awning. A `dormer` is a small window in a white front under its own slate gable, about 40 wide and 50 tall, to stand on a sloping roof; `dormer-copper` has a copper gable, for a copper roof. By day the glass is dark with the sky caught in it; after dark a lamp is lit behind about half of them, a different few on every floor, the same ones every night. Like every `back` prop, a window is drawn over all the back walls, so leave out the ones a roof, a dormer or a building in front would hide. Back props are drawn in the order they come in the file: put a window before the flowers on its sill and before a `chimney` or `chimney-small` standing in front of it. The clocks show the trail's own time: a ride starts on the hour of its `timeOfDay`, and the hands move on with the ride's timer. A `tower-clock` is a pale dial in a gilded ring, 88 across, to set into a tower, a gable or a station's wall like the windows, so give it a `y`, the height of its lower edge; `tower-clock-blue` is the same with a dark blue dial and gilded hands. A `street-clock` is a smaller one on a green iron post, about 165 tall, for a square, a quay or a platform; it reads best with open sky behind it. After dark their dials are lit from behind. A `railing` is a panel of black iron railing 36 tall, for a balcony, a bridge or a platform: place panels exactly 64 apart and they share their posts, and on a slope they follow the ground. A `post-iron` and a `post-timber` hold up an awning, a roof or a deck: one post, which stands on the ground nearest its anchor with solid terrain over it and reaches up to the underside of that (up to 560 up), or stands 120 tall with nothing over it. They are drawn in front of back walls and the windows on them, unlike a post built from a back-wall block. A `pergola` is 88 tall and 176 wide, its three posts each running down to their own ground, for a roof terrace, a garden or a courtyard; `pergola-wisteria` is the same overgrown with leaves and purple blossom. `bicycles` are three town bicycles parked in a row, about 115 wide; their colours, and which way each faces, are picked by their x. A `fountain` is a round stone basin about 125 wide with a bowl on a pillar and a jet, about 100 tall in all, its water running. A `statue-andersen` is Hans Christian Andersen in green bronze on a stone plinth, about 145 tall, sitting with a book on his knee and a hand raised as he tells a story. A `statue-lur-blowers` is two Bronze Age men blowing their curved horns on top of a tall tiled column, about 335 tall, for a big square; it is a landmark, so keep it to one trail. `heather` and `alpine-flowers` (edelweiss, blue gentian and globeflowers) are low patches about 70 wide that follow the ground, for a mountainside below the snow. `butterflies` are three, fluttering up to about 75 units either side of their anchor and up to 80 above it; `fireflies` are nine points of light over about the same space, and show only after dark. They don't light up the ground. Both stay in when it rains or snows and in a gale, and hold still with reduced motion.

The birds are decoration as well. A `flock` is a handful of sparrows pecking and hopping about on the ground, about 100 units wide; when the rider comes close they go up one after another, the nearest first, and fly off together away from the rider. `geese` are seen only once the rider comes within about 260 units of their `x`: then a V of seven geese flies in from just outside the view ahead of the rider, towards and over them, and on out of sight, once a ride. They fly along their anchor's height, or 240 units above the ground with `y: null`; the editor shows the V over its anchor. With reduced motion the sparrows stay still and are simply gone when startled, and the geese don't fly.

More birds stand about on their own: a `gull` (about 34 units tall) that throws back its head to call, a `pigeon` that pecks and struts up to 14 units from its anchor, a hooded `crow` that caws, and a `heron` (about 90 tall) that watches the water, strikes at it now and then and rests on one leg in between. None of them makes a sound. When the rider comes close they take off and fly away from them, the heron from furthest off (190 units, and 160 above or below); with reduced motion they simply disappear. A heron is at its best alone, on the edge of the water. A `peacock` (about 68 tall, with a train of 74 behind it) stays where it is: it opens its tail into a fan, 108 wide, the closer the rider comes, from 260 units away to 130, and now and then for nobody in particular. Leave room for the fan, and a plain wall or the sky behind it.

The farm animals graze, look up now and then and, where the ground is level, lie down to rest. A `cow` is red and a `cow-black` black and white, both about 110 units long; they raise their heads to a rider within 320 units (and 240 above or below), swing their tails and stay where they are. `sheep` do the same until the rider comes within 150 units (and 130 above or below), then trot off along the ground, up to 380 units from their anchor, stopping at walls and drops, and fade out. A `lamb` skips on the spot now and then and runs a little sooner. With reduced motion they stand still, and the sheep and lambs simply disappear when startled. `flip` sets which way they face. Set them behind the riding line in small groups, some of them flipped.

The cave props are decoration as well. `hanging-roots`, `stalactites`, `long-stalactites`, `drip`, `lantern`, `glow-worms` and `bats` hang from a cave ceiling: each looks up to 160 units above its anchor for the nearest roof, so place it anywhere under the ceiling (with `y: null` it uses the roof of the first cave below the surface). Where the roof slopes, they follow it. A `drip` lets a drop swell, fall one pixel at a time and splash into a puddle on the floor below. A `lantern` hangs on a chain from the roof down to its anchor, swaying in the draught and swinging after a hard landing nearby, or stands on the ground where there is no roof above it; it always glows and lights up the cave around it. `mushrooms` stand on the floor and glow too, and a `crystal` casts a wider, steady blue light. `glow-worms` are a colony about 60 units wide along a cave roof: small blue-green stars that dim and brighten in their own time, with short threads of silk below them. They light little more than the rock around them, so set a few side by side for a starry roof, where no lantern drowns them out. `bats` scatter away from the rider when the rider comes close; with reduced motion they simply disappear. `beams` are a timber support set that reaches from the floor up to the roof, packed with boards where the roof is uneven, and a `minecart` sits on rails that run along the floor until they reach a wall or a drop, up to 120 units each way. The digging tools are small enough for a nisse: a `pickaxe` leaning on its handle (flip it to lean the other way), a `shovel` stood on its blade and a wooden `bucket` heaped with rubble, to show who dug a cave. The ceiling props and `beams` cannot be flipped.

Two props show earth coming loose, under a cave roof or a floating island. `falling-dirt` lets a few crumbs trickle down every few seconds, and a hard landing nearby, on the island, over the cave or just under it, shakes a shower loose; each crumb puffs where it lands. Like the other ceiling props it looks up to 160 units above its anchor for the roof and follows it where it slopes, about 48 units across. `floating-clods` are two lumps that hover and slowly bob around their anchor, for the space just below an island. Both take the colours of the ground above them, so they suit rock and ice as well as dirt, and neither can be flipped. Keep them clear of `hanging-roots`, and to one or two of each per island.

Three more lights suit a cave nobody has been in, where a hanging lantern would look out of place. An `amber-crystal` is a cluster of warm yellow crystals that lights as much of the cave as a lantern does. Its `x` picks one of five clusters, from two small shards to one almost 60 units tall, and the bigger it is the further it lights. Set its anchor on the rock and turn it with `rotation` to grow it from a wall or, at 180, from the roof. `goblins-gold` is a thin moss that shines back what little light there is, in patches about 90 units long with glints in it. Like `moss` it finds the surface nearest its anchor, up to 32 units off, and then follows it round its bends, so it needs no `rotation`. Its light is faint, so use it to join up brighter ones. A `light-shaft` is a beam of daylight from a crack in the roof: like the ceiling props it looks up to 160 units above its anchor for the roof, then falls down and to the left, 3 units across for every 10 down, to the first rock within 480, and rock beside it, such as the walls of a well, keeps the light between them. Its `rotation` turns the beam from there, up to 45 degrees either side of straight down: -16.7 lets it fall straight, as down a well, and less than that to the right. It takes the colour of the sky, so it is white at noon, violet at dusk and faint blue at night. Keep it to one or two on a trail, near the surface, and let it fall on something that matters, such as an apple. None of the three can be flipped.

More props show what grew in a cave and who dug it. `stalagmites` are a cluster about 80 units wide, the tallest around 60, each standing on the ground under it; put them under `long-stalactites`, a cluster about 80 units wide that follows the roof as it slopes, the longest around 65 and all of them shorter under a low roof. Those suit a tall cave: where the rider passes close below they look like something to hit, so use the small `stalactites`, about 36 wide and 30 long, there. A `rock-column` is a stalactite and a stalagmite grown together: it reaches from the floor up to a roof within 300 units (with none, it stands 150 tall), about 70 wide at its ends and 20 at its waist. `rubble` is a fall of rock about 150 units wide and 70 tall with snapped pit props sticking out, for a blocked side tunnel or the foot of a collapse. The stalagmites, column and rubble take the colours of the ground they stand on, the stalactites those of the roof. A `gold-vein` runs about 140 units through the rock: like graffiti its `y` is its middle (with `y: null` it sits 40 units below the surface) and what would land in the open air is left off, but in the `back` layer it shows in a back wall as well. Which way it runs depends on its `x`, and while riding the gold glints now and then. A `mine-lamp` is an electric lamp fixed to a back wall, its `y` the middle of the bulb (with `y: null` it hangs 80 units above the ground). It always glows, steadily and a little wider than a lantern; its cable runs 48 units either side, so lamps 96 apart and at the same height share one. It lights a working mine, so use it sparingly where the dark is the challenge. A `barrel` stands about 34 units tall, and `barrels` are three stacked on their sides with one stood beside them. A `winch` is a timber hoist about 116 units tall and 110 wide, its bucket of ore swaying in the draught and swinging after a hard landing nearby. It is a set piece, so it belongs on one or two trails rather than in every mine. Only the winch can be flipped.

Some are what takes the miners down. A `winding-tower` is the timber headframe over a shaft, about 216 units tall: its legs stand 80 apart round its anchor, its two stays lean out 130 to the right, and its cable runs on to 190, where an engine house about 75 tall can take it. Its wheel turns all the time, and its rope hangs in the middle: stand it over an open shaft and the rope runs down to the first solid ground under it, up to 560 below, between two guide rails 98 apart with ties across. There it stands on a timber collar 148 wide, so keep the mouth of the shaft narrower than that and its walls at least 110 apart. None of this shows when it stands on solid ground. `flip` turns it round. A `lift-cage` is the iron cage on that rope, 84 wide and 94 tall with its floor at its anchor, lit by a lamp of its own. Its rope goes up to the nearest roof above it, up to 560 away, so it can hang in any shaft, and guide rails like the tower's run from that roof down to the floor under it; with no roof there the rope is cut short at 60 and there are no rails. Both are set pieces. `mine-track` is the cart's rails without the cart: it runs along the floor up to 120 units each way until it meets a wall, and where it stops at a drop its rails are torn off and hang over the edge. Lengths set every 240 units run on as one. A `lantern-hook` is a lantern on an iron hook, for a place with no roof to hang one from: its `y` is the hook's arm, and its plate goes on a post or a wall at its anchor (with `y: null` it is 84 units above the ground), with the lantern 16 units out to the right and 50 down; flip it to hang it to the left. None of them can be ridden on or hit.

The water props are decoration that belongs with [water](#water). `lily` (lily pads with a flower) and `duck` float on the surface of the body under them: each looks up to 160 units above its anchor, or 24 below it, for a surface and rides its ripples. `seaweed` grows from the bed up to just under the surface, swaying in the current, and `reeds` stand on the bed and reach about 28 units out of the water, bent downwind and swaying harder the stronger the wind; place either anywhere in the water and it grows from the bed below (with `y: null`, from the ground at `x`). Reeds also stand on dry ground, for a bank. A `fish` swims to and fro at its anchor's depth, up to 96 units each way through open water, heading first the way it faces; with `y: null` it swims halfway down to the bed. A `fish` darts off and the `duck` takes off when the rider comes close; with reduced motion they simply disappear, and everything else stays still. A `frog` sits on its own small lily pad, riding the ripples and blinking now and then; when the rider comes close it leaps away from them into the water, leaving rings and its empty pad (with reduced motion it is simply gone from the pad). A rowing `boat` floats moored, its rope down into the water, bobbing with the ripples. `bubbles` rise now and then from the bed in a short string, wobbling, and pop at the surface; place them anywhere in the water and they rise from the bed below. A pair of `dragonfly`s hover over the surface, darting from spot to spot up to 56 units either side of the anchor and 10 to 46 above the water, on warm days only: never in rain, snow or a gale. `mooring-posts` are two posts with a rope between them, about 70 units across and 46 out of the water, each reaching down to the bed under it, up to 240 units deep. A `buoy` is red and a `buoy-green` green, about 82 tall; they ride the ripples, rock harder the stronger the wind, and after dark flash in their own colour every three seconds, lighting up what is around them. In the `front` layer, water props are drawn under the water, so their submerged parts look wet. The editor warns about any water prop but reeds that is not in, on or over any water.

The ships are moored, their bow to the right, or to the left with `flip`, and their waterline on the surface like the other floating props, though they lie still. A `galease` (350 long, with a bowsprit reaching 70 further) has two masts and a wheelhouse, a `schooner` (456 long, the bowsprit again 70 more) has two tall masts and a tent over her deck, a `lightship` (348 long) carries a lantern high on its mast, and a `harbour-bus` (464 long) is a small ferry under a long row of windows. A `narrowboat` (290 long, 102 high with its chimney) lies in a canal or any other shallow water, with a painted cabin and flowers on its roof; a `smoke` prop 55 left of its middle (right, when flipped) and 98 above the water rises from the chimney. The hulls reach about 60 below the water, the bus 24 and the narrowboat 12, and the masts up to 390 above it. After dark their windows and the lantern light up. Put them behind the rider as scenery. To let the rider cross one, build ground in the shape of its hull and add the same ship again in the `front` layer: there only the hull is drawn, over the ground.

To rig a ship built from terrain, stand its parts on the deck. A `ship-mast` is 290 tall with its rigging, a sail bundled on its boom 118 aft and stays down to the bow 150 ahead of it, and a `ship-mast-small` 200 tall with a boom of 78. Both fly a pennant downwind. A `ship-bowsprit` sticks out 76 from the stem it crosses, a `ship-wheelhouse` is 72 wide and 84 tall and is lit after dark, and a `lifeboat` hangs from its davits, 88 long.

A `rainbow` stands in the spray where a waterfall lands. It is a faint bow about 310 units wide and 156 tall, fading towards its feet: put its `y` at the surface of the pool, or on the ground, with its `x` near the middle of the fall. It is drawn in front of the terrain and its waterfalls and behind the rider, whatever its `layer`. It needs the sun, so it is fainter the lower the `sun` is set or the later the hour, fades while a cloud passes over the sun and is not there at night. Keep it to one on a trail.

The waterside props stand on the bank, not in the water. `bulrushes` are a stand about 120 units tall and 110 wide and `bulrushes-small` a narrow one; they bend in the wind and part for the rider like `grass`. An `upturned-boat` is a rowing boat about 130 units long, laid keel up on two trestles, that tilts with the ground. A `fishing-rod` stands propped up beside a stool and a bucket, its tip 96 units to the right of its anchor (to the left with `flip`) and 88 above it: place it so the tip is over water, and the line falls to the surface, up to 200 units below the anchor, where its float bobs and dips. With no water there the line hangs loose. All of them are visual only.

The palace-garden props suit `sandstone` and `glazed` walls. `hanging-flowers` (pink, with `hanging-flowers-purple` and `hanging-flowers-white`) spill over an edge: place them on the surface or at the top of a ledge, and about 120 units of it grows leaves and blossom, with strands hanging up to about 75 below. They follow the edge as it slopes, stop where it ends, and leave off whatever would hang over the next ground down. They are drawn in front of the terrain but behind the rider whatever their `layer`, and the surface stays bare but for three tufts up to 15 tall, so they never hide the line. With a numeric `y` away from any surface they hang level, for a ledge in a back wall. Like vines they sway in the wind and swing after a hard landing nearby, and how they grow depends on their `x`. A `cypress` is 124 units tall and a `cypress-small` 94, both about 28 wide. A `column` is fluted sandstone, 26 wide at its slab and foot and 18 at its shaft: it stands on the ground and reaches up to a roof or platform within 320 units (with none, it stands 170 tall), and is a little darker than the sandstone to ride on. A `rosette` is a cream and gold tile 18 across, its `y` the middle of it, painted on a wall and cut off where the wall ends. In the `back` layer it goes on the back wall behind it, and so passes behind any platform; with no back wall there, or in the `front` layer, it goes on the rock itself, like graffiti. A `glazed-lion` is laid in a wall the same way: a striding lion in moulded brick, 114 wide and 62 tall, at its best on `glazed`, and facing another across a gate (`flip` turns it). A `wall-torch` burns in a bronze bowl on a wall bracket, with the same flame and light as the standing `torch`: its `y` is the middle of the bracket, and the flame starts 14 units above it (with `y: null` it hangs 80 units above the ground). It suits the pillars of a cellar, clear of the ground to ride on, and needs a back wall to hang on. A `water-screw` lifts a river up to a garden: a bronze blade turning in an open timber trough, which climbs 214 units up and as far to the right from its foot and empties into a small stone cistern. Place its `y` at the surface of the water; its posts reach up to 80 units below that for the ground.

`graffiti` is painted onto the rock itself rather than placed in front of or behind it, so its `layer` doesn't matter. Place it inside a block, ideally a `brick` one: its `y` is the middle of the piece (with `y: null` it sits 40 units below the surface), and any paint that would land in the open air or on the surface lip is left off. It cannot be flipped. `graffiti` reads "ROLL"; the other pieces are `graffiti-hjul` (HJUL, Danish for wheel, in chrome under a crown), `graffiti-kbh` (KBH, short for Copenhagen, with a heart), `graffiti-apple` (an apple with wings and goggles), `graffiti-wheelie` (a stencil of a rider on the back wheel) and `graffiti-coda` (a quick tag with a paw print). Each is up to 128 units wide and 96 tall, so keep their middles about 130 apart.

Sign text wraps at word boundaries onto up to 4 lines of 10 characters, and the board grows taller to fit, staying on its post. Anything longer is cut off, and the editor warns.

## Other fields

- The fall line, where the bike is considered lost, is not set by the trail: it is worked out as 200 units below the lowest solid terrain, so it follows the trail however deep it goes. It also sets how low the camera can look.
- `description`: design notes for the trail, up to 2000 characters; anything longer is cut off when the trail loads. It is not shown during gameplay; the editor lists it as **Notes**.
- `lesson`, `alsoNew` and `world`: optional notes for the career's overview, `TRAILS.md`, which is generated from them: what the trail teaches (one or two sentences, such as "Braking. A downhill run to a fence, with a `SLOW` sign before a drop."), what is new to look at in it, and the world it belongs to, one of those in `trails/worlds.json`. Up to 400 characters each, not shown in the game and not part of the trail's hash, so changing them keeps its leaderboard.
- `author`: optional credit for whoever made the trail, up to 40 characters on one line. The trail menu, the Hall of Fame and the results screen show it as "BY …" / "TRAIL BY …". It does not change the trail's hash, so adding or editing credit keeps its times. The editor remembers the last author you typed and fills it in on new trails.
- `preview`: optional `{ x, y }`, the middle of the trail's thumbnail in the trail list, in whole world units. The thumbnail shows 576 × 192 world units around it, at the same zoom on every trail. The editor sets it with **Edit preview** in the trail settings, shown in the right-hand panel when nothing is selected. Without it the game picks the trail's most eventful stretch between the start and the finish. Like `author`, it does not change the trail's hash, so framing the thumbnail keeps its times.

## Medals

```js
medals: { gold: 11, silver: 14.5, bronze: 19 }
```

These optional target times are in seconds. The results screen and trail cards award the best medal whose time the run beats or matches. Times must be positive and ordered `gold ≤ silver ≤ bronze`. Any medal can be left out, and an invalid `medals` object is dropped during normalization. The official trails' gold times are based on the finishing times in `tests/replays/`: the replay bot's, or a rider's on a trail the bot can't finish.

## Unlocking bonus trails

What opens a locked bonus trail is not part of the trail file. Every unlock rule, for bonus trails and rider items alike, is in `js/unlocks.js`, keyed by the trail's catalog id (for example `'trail:bonus:the-bonny-tyler': { golds: 2 }`). A rule can ask for official trails finished (`trails`), gold medals won on official trails (`golds`), a finished trail (`trail`), a gold medal on one trail (`gold`) or an earned achievement (`achievement`), and every part given must be met. A bonus trail without a rule is open to everyone, even without a savegame, while a locked one is shown with a hint such as "WIN 2 GOLD MEDALS TO UNLOCK". An `unlock` field left in an older trail file is dropped during normalization.

## Recommended authoring workflow

1. Build the base route as one ground block, with no gaps.
2. Ride it in both directions and check where a rider who stalls or falls short ends up.
3. Cut gaps one at a time, beginning around `80–100` units wide.
4. Add ledges, caves, and loops; test tops, undersides, walls, and corners in both directions.
5. Place apples only after the route is stable.
6. Make reaching the finish take some effort where it suits the trail, such as a climb, a last jump or a ledge, rather than ending on easy ground.
7. Add props, materials, and weather last so they do not hide gameplay problems. Dress nature generously, use only a few distinctive set pieces, and keep the terrain's edges out of sight.
8. Test at low speed, full speed, and after imperfect landings—not only with an ideal run.

Each step can be checked with the playtest script below as you go: probe a jump while you shape it, solve the trail once the apples are in, and use `--without` to prove each apple needs the skill it is meant to test. Render it as you go too, and look at the images: see [Seeing a trail from the command line](#seeing-a-trail-from-the-command-line).

## Playtesting from the command line

`scripts/playtest.mjs` (also `npm run playtest --`) rides a trail with the replay bot, so a trail can be tried without opening the game. It is how an AI writing trails can find out whether a jump clears, a ledge can be reached, or an apple needs the skill it was meant to teach, instead of guessing and keeping everything conservative. It runs the same simulation as the game, so what it finds holds in the game.

```sh
node scripts/playtest.mjs trails/custom/my-trail.json            # check, then solve the whole trail
node scripts/playtest.mjs trails/custom/my-trail.json --check    # validation and a survey only, instantly
node scripts/playtest.mjs trails/custom/my-trail.json --without turn
node scripts/playtest.mjs trails/custom/my-trail.json --probe 1200,ground,1,300 --script "gas 1; gas back 0.3; coast fwd 0.8"
node scripts/playtest.mjs trails/custom/my-trail.json --probe 1200,ground,1,0 --goal apple:3
```

A trail can also be named by part of its catalog id or file name, such as `12` or `kicker`. Progress goes to stderr and the report to stdout.

**Solving the trail.** It validates the trail (the same message about several blocks or other items is one line, listing them), gives its size in blocks and kilobytes next to the largest official or bonus trail (and says when it is too large to share as a link), lists the apples with their height above the surface below, then solves it one stretch at a time: from the start to whichever apple the bot takes first, from there to the next, and so on to the finish. For each stretch it reports:

- the time, and whether the greedy bot or the explorer (which plans turn-arounds and run-ups) solved it
- the jumps (the longest with its takeoff, landing and height), flips, turns on the ground and in the air, time spent hanging from one wheel under a ledge, top speed, time crawling, and the hardest landing
- the route, as the bike's position once a second
- **forgiveness:** the share of reruns that still reach the goal when the timing of one second of the run is off by up to 50 ms, and the tight spots, where few did and what went wrong. The bot rides with perfect timing; this shows where a person would struggle. A spot where nothing survives needs frame-perfect riding.
- **traps:** places where a miss leaves the rider with no way back to the line and no crash, so a player can only restart by hand, such as a pit between two buildings with a floor. Besides the jittered reruns, each jump's run-up is ridden again a moment before takeoff at 60% and 80% of the bot's speed, as a player who comes in too slowly would. Wherever a miss leaves the bike at rest off the line, the bot gets a short search to get back to any point of the line ridden so far, this stretch's or an earlier one's, ahead or behind (a miss that drops the rider back onto an earlier stretch costs time, but isn't a trap); where it can't, that's a trap, listed with the stretch and summed up at the end. A trap isn't a fault: it can be just what the trail wants, and the short search can miss a way out. The list is there so you can see any you didn't mean (see "Decide what a miss costs" in `TRAILS_GUIDE.md`).
- **escapes:** ends of the trail the rider can ride out of. From the line's outermost point at each end, facing outwards, the bot looks for a way to the last 150 units of the terrain there, past the closing: out along the ground beyond it, or up the wall that ends the terrain. On a trail that climbs in levels it also looks from the top level, with a run-up to the outermost place the line stands on there, as that is where open ground runs on. Each search gets up to a million simulation steps (a quarter of `--budget` when that is less), enough for a hard climb up a steep bank, and its answer is saved with the trail's ground: it only searches again after the terrain, start, finish or apples change. Where it gets there, the playtest looks at what lies out there. Onto plain ground and nature it reports an ESCAPE, which is probably a mistake: close that end with terrain nobody gets over. Onto the nisse, or onto other props, it reports an OPEN END instead, which is fine when it's the way to something hidden there.

The bot takes the apples nearest first. When a trail is meant to be ridden in another order, give it with `--order 2,1,3` (apples left out are taken nearest first afterwards), or the bot may ride past an apple it can't come back for. A stretch the bot can't solve is reported with the apples still to take, where the greedy bot got stuck and how close the explorer got. That means the trail may be impossible there, or need a longer search (`--budget`, in millions of simulation steps per stretch, default 4, which takes a minute or two). The budget counts the bot's work, not time, so the same trail and options give the same result on any machine, however busy, and a rerun gives the same report. At the end it gives the bot's total time, which is not optimised: treat it as an upper bound for gold, and set gold at most about 5% above it. The official trails' silver is about 1.3× gold and bronze about 1.75×.

Each stretch starts where the bike took the last apple, moving as it was then. An apple taken in mid-air, such as one over a gap, starts the next search with the bike in flight, which can send the bot on long detours or make it fail a stretch it would solve from the ground. If a stretch after an apple in the air fails or takes far longer than riding it should, that is the likely reason. When an apple is there mainly to split a long climb or other hard stretch into shorter searches, put it where the bike is on the ground.

The run is saved in `.playtest/` (git-ignored) and tried first next time, so after an edit only the stretches it broke are searched again; `--fresh` searches from scratch. The saved file's `inputs` can be given to `scripts/record-replays.mjs` as a human run.

**Finding the fastest run.** `--optimise` starts from a run that finishes the trail, the bot's from the last playtest (it solves the trail first if none is saved) or one given with `--reference FILE`, such as a human run from `tests/replays/human/`, and makes it as fast as it can: a beam search rides the trail again along that run's route, keeping the riders furthest along it, and a hill climb then nudges the best run's input timing, lean and gas. It reports the fastest time found and how the trail's gold compares to it, and saves the run as `.playtest/<trail>.optimised.json`, which the next `--optimise` carries on from unless it is given a `--reference` (`--fresh` starts over from the bot's run). With `--without`, the optimised run keeps that skill away too. Its `--budget` is the whole search, default 20 million steps, about a quarter of an hour on one core. The time is the fastest found, not a proven best: the search is sensitive to small differences, so a good human run as the reference, or running it again to carry on, often finds a faster one. Its run changes inputs far more often than a person can, so its time is a floor to set gold against, not one to expect from players. It follows the reference's route, so it won't find a different line; give a run that takes one with `--reference` to time it.

**Proving a skill is needed.** `--without SKILL` solves the trail with a skill taken away: `turn` (no turning around), `air-turn` (no turning in the air), `lean-back`, `lean-forward`, `brake` or `ease-off` (the gas held all the way, never coasting or braking), or several separated by commas. If an apple meant to teach turning around is still reached `--without turn`, the trail has a way round the lesson. Searching for a route that doesn't exist uses up the whole budget, so this takes a while.

**Checking an expert line.** The bot rides the main line and never looks for a faster one, so a shortcut for experts (rule 16 in `TRAILS_GUIDE.md`) has to be measured by hand: probe the takeoff at a few speeds with `--probe X,ground,1,SPEED --script "..."` and see where the bike lands at each. Shape the landing so the speed it needs takes a clean run-up but stays within reach, and say in the design brief which speed that is.

**Probing one spot.** `--probe X,Y,FACING,SPEED` places the bike at `X`, at height `Y` (`ground` to stand on the surface), facing `1` (right) or `-1` (left), already moving at `SPEED` units per second. Then either:

- `--script "..."` rides a fixed set of inputs and prints a trace (time, position, velocity, angle, whether the bike is on the ground, in a wheelie, hanging or in the air, and events such as landings, apples and crashes) every `--every` seconds (default 0.1). Each part of the script is what to hold and for how long: `gas`, `brake` or neither (`coast`), plus a lean of `fwd` or `back` (optionally `half`) relative to the way the bike faces, then the seconds. `turn` turns around. This is the way to measure a jump: how far and high a kicker throws the bike at a given speed, whether it clears a gap, how it lands. The line after the trace gives the highest point the bike reached and its angle there, which shows how far the lip pitched it.
- `--goal apple:N`, `--goal reach:X,Y` or `--goal finish` lets the bot find its own way there, and prints the inputs it used in the script format. The goal counts as reached the moment the bike touches it, even hanging upside down with no way on, so check how it got there.

Either way the run is saved as `.playtest/<trail>.probe.json`, and `node scripts/render-trail.mjs <trail file> --run .playtest/<trail>.probe.json --film` films it (see [Seeing a trail from the command line](#seeing-a-trail-from-the-command-line)).

Write the output to a file, or read it straight from the terminal: piped through `sed` or similar, it is held back until the command ends, and lost if the command is stopped first. Two things worth knowing when writing scripts: lean turns the bike hard, so hold it in taps of 0.1–0.2 s as the bot does (held for most of a second it flips the bike over), and gas from a standstill lifts the front, so tap `fwd` now and then to keep it down. How fast the bike gets going on flat ground, and its top speed, are in the table below.

`--json FILE` also writes the whole report as JSON.

### What the bike can do

Measured on small test pieces with the game's own simulation by `scripts/measure-limits.mjs`, so a trail can be designed near the limits from the start; then measure each jump of your own with `--probe`. The rider holds the gas and keeps the bike in line with the ground under it (level in the air), as a steady player would; a skilled one gets a little more out of it. Distances are in world units, with `y` growing downward.

<!-- limits:start (written by scripts/measure-limits.mjs) -->
**Speed on flat ground**, from a standstill with the gas held:

| Reaches 200 | Reaches 300 | Reaches 400 | After 2 s | Top speed |
|---|---|---|---|---|
| 0.8 s | 1.5 s | 2.3 s | 368 units/s, 417 units on | 778 units/s |

**Kickers:** a 40-unit kicker, its lip at the end of flat ground that carries on level beyond it. Each cell is how far past the lip the bike lands, and how high it rises above the lip, at that approach speed:

| Kicker | 200 units/s | 300 units/s | 400 units/s | 500 units/s |
|---|---|---|---|---|
| 15° | 228 on, 0 up | 263 on, 0 up | 315 on, 1 up | 399 on, 7 up |
| 25° | 196 on, 0 up | 246 on, 5 up | 334 on, 17 up | 452 on, 33 up |
| 35° | 172 on, 5 up | 220 on, 16 up | 307 on, 36 up | 424 on, 64 up |

**Climbs:** a 300-unit-tall slope is climbed up to 45° from a standstill at its foot, and up to 50° with a run-up at 400 units/s (tried in steps of 5°). Steeper, the bike flips over backwards or stalls.

**Steps:** a sheer step is ridden up to 20 units tall from a crawl, 20 units tall at 200 units/s, 20 units tall at 400 units/s, lifting the front just before it (tried in steps of 10). Taller than that, the rider's head hits the step: give it a ramp or a kicker.
<!-- limits:end -->

The steps above are single steps. A flight of them is harder, since the bike has to get going again on every tread. As measured with the bot on flights of six: 10-unit steps are ridden at speed even with treads as short as 25 units, but 20-unit steps need treads longer than the wheelbase (50 units). With treads of 40 the bike can't get up them at all, and with treads of 60 to 160 it gets up them only slowly, one step at a time, over 13 to 18 s for the six. For a flight that keeps the rider moving, use 10-unit steps, or a short ramp up to each step.

Over a run of jumps, height turns into speed: where each hill, valley and the next hill end up level overall, the speed only changes with the difference in hill heights, but a run that falls overall speeds up from jump to jump until the bike runs at its top speed. Keep a row of jumps roughly level, and give each landing slope the room the flight needs: with gravity at 380, a fast jump carries the bike several hundred units before it comes down. Islands too: a jump onto a flat-topped island lands as on flat ground, so give its near edge a slope that falls away.

The bike leaves a kicker pitched about as steeply as the lip's last stretch, and further where the kicker curves tightly. With the gas held and no lean, a curved 60-unit kicker 240 units long, ending at about 28°, has the bike at about −25° (nose up) at the top of the jump; one 120 units long, ending at about 53°, throws it higher but at −80° to −100°, close to standing on its tail, which few players save. To throw the bike high and keep it landable, make the kicker taller and longer rather than shorter and steeper, and check the angle with `--probe --script`.

### A ledge to hang from

Hanging is the trick the `tutorial-ledge` prop shows: the front wheel hooks over the lip of a wall too tall to ride up or jump onto, the bike hangs below it, and gas with a lean forward pulls it up and over. It only happens where nothing easier works, so build for it:

- **A wall too tall to jump onto.** Below about 120 units a kicker throws the bike straight on top, with no hang. A sheer wall over about 20 units can't be ridden up (see the table above).
- **A kicker that brings the front wheel to the lip** at the top of its arc. As measured with the bot: a 160-unit wall with a 50-unit kicker (80 units long) 160 units before it gets a hang of about 0.4 s at the lip and then over; the same wall with a 40-unit kicker 120 before it can't be reached at all, and a 120-unit wall is jumped straight onto. How tall a wall gets jumped onto grows with the speed coming in: with the same 50-unit kicker, a 140-unit wall was jumped straight onto at about 550 units/s, while a 160-unit one still needed the hang. Shape your own with `--probe` and the bot.
- **No way round,** or the bot (and the player) takes it.

Prove it with the playtest: the stretch reports `hanging from one wheel: N s (at X,Y)` for every hang of 0.2 s or more. A hang at the lip that the stretch can't do without means the trail asks for it; `hanging from one wheel: 0.00 s` means it doesn't, whatever the brief says.

## Seeing a trail from the command line

`scripts/render-trail.mjs` (also `npm run render --`) draws a trail to PNG images with the game's own renderer, in headless Chrome, so a trail can be looked at without opening the game. An AI that can read images can use it to judge what it has built: whether the islands read as islands, the dressing fills the scene without blocking the line, the finish stands out, and no edge of the terrain shows.

```sh
node scripts/render-trail.mjs trails/custom/my-trail.json            # an overview and the sections
node scripts/render-trail.mjs trails/custom/my-trail.json --route    # the sections marked up too
node scripts/render-trail.mjs trails/custom/my-trail.json --props    # every prop labelled
node scripts/render-trail.mjs trails/custom/my-trail.json --view 1200,100,900,500
node scripts/render-trail.mjs trails/custom/my-trail.json --camera   # what the player sees, every 3 s
node scripts/render-trail.mjs trails/custom/my-trail.json --film 12-18   # a film of the run from 12 to 18 s
```

The images go to `.playtest/renders/<trail>/` (git-ignored, `--out` to change it), and the script lists each one with the area it shows and the apples, start, finish and tight spots in it, so you can open just the one you need.

- `overview.png` is the whole trail, marked up: a coordinate ruler and grid, the apples by number, the start (`S`, with its direction), the finish (`F`) and the nisse (`N`). After `scripts/playtest.mjs`, it also shows the bot's route from the last playtest, coloured from blue (slow) to red (fast) and dashed in the air, with its turns (`T`) and tight spots: `!` where jittered reruns started, with how many of them got through, and `×` with the cause where most of them failed, and the playtest's traps (`TRAP`). Whatever the game's camera never shows along the route is darker, so scenery no player will see, such as the top of a tall tower, stands out. If the trail has changed since, so that the saved run crashes, the script says so: playtest again.
- `section-NN_xLEFT-RIGHT.png` are views of about the size the game shows on a desktop screen (880 × 500 units, taller where the route climbs), following the route from left to right, or the terrain's top before there is a playtest. They are drawn clean, as the game draws them, with only a ruler around them, so you can judge the look. `--route` marks them up like the overview.
- `--props` labels every prop in the sections with its index in the trail's `props` list and its type (purple for the front layer), so a tree in a jump's path or a bush hiding an apple can be found in the file and moved.
- `--view X,Y,WIDTH,HEIGHT` draws a single view with its top left at `X,Y`, for a close look at one spot.
- `--camera` draws what the player sees instead: `camera-NN_tSECONDSs.png`, framed by the game's own camera following the last playtest's route, every 3 seconds (`--camera-every S` to change it), for a laptop-sized window of about 1000 × 620 units, with the bike where the run has it then, its lights on as in the game. The sections show everything near the route; the game keeps the rider about two thirds of the way down the screen, so it shows only about 400 units above them (a phone in landscape about 230). Look at these to check that the landmarks and set pieces are seen as you meant.
- `--film FROM-TO` shows how the last playtest's run gets through a stretch, between two times in seconds (leave them out for the whole run): `film_tFROM-TOs.mp4`, with the controls held under the picture, and a `.png` of the same name with twelve stills from it, for an AI that can't play a video. It plays at half speed (`--slow N` to change it), and the camera follows the bike closely, or stays on the area given with `--view`.
- `--run FILE` shows another run than the last playtest's: a bot or human run in `tests/replays/`, one from the world leaderboard, or a probe's, which `scripts/playtest.mjs --probe` saves as `.playtest/<trail>.probe.json`. It works for the route, `--camera` and `--film`.
- **The last ride in the editor:** with the dev server running, every playtest in the editor is saved as you leave it, whether you finished, crashed or just stopped. `.playtest/last-ride/trail.json` is the trail as it was ridden, unsaved edits included, with its start where you set off, and `.playtest/last-ride/run.json` is the ride. `node scripts/render-trail.mjs .playtest/last-ride/trail.json --run .playtest/last-ride/run.json --film` films it. To try the same ride on a changed trail, give that trail the same start.

`--scale` sets the sections' sharpness in device pixels per art pixel (default 3, which makes a section about 1300 pixels wide). The bike is only in the `--camera` frames and films: elsewhere dark caves and night scenes look as dark as they are without its headlight, and those show what its light reaches. It needs Chrome, at `CHROME_PATH` or where macOS or Linux installs it.

## Visual editor

Open `editor.html` or choose **Trail Editor** from the game dashboard. The **Block** tool draws a new block, and the **Cut** tool carves caves, entrances, and gaps out of existing blocks. Drag a block's points and curve handles to reshape it, or drag inside its filled body to move it whole. Its edges can be dragged once it is selected, and the point or edge a press would take is highlighted. Double-click an edge to add a point. The inspector edits a block's material, whether an edge is straight or curved, and whether a point is a corner or smooth.

The **Apple**, **Start**, and **Prop** tools place those objects at the exact clicked world position, and the **Water** tool draws a water body as a rectangle. Select an object to move it numerically or by dragging; the inspector also changes start direction and prop type/layer. Apples and props can be removed, while the required start and finish markers can only be moved.

To rotate, drag the round handle above a selection, or press `R` to turn it 15° clockwise and `Shift+R` to turn it back; hold `Shift` while dragging to snap to 15°. Blocks have no rotation field: turning one moves its points and curve handles, so it changes the trail's hash like any other reshaping. A lone prop turns about its anchor, its handle shows its angle, and the inspector has a **Rotation** field for it; for anything else the inspector has 90° buttons. In a mixed selection, blocks, points and props turn about the middle of the selection, while apples, spikes, water and the start and finish only move around it, keeping their own shape and direction. Water alone cannot be rotated. With the **Prop** tool active, `R` and the tool's **Rotation** setting choose the angle for the next prop.

## Suggested future format improvement

Blocks already have stable ids, so objects could eventually attach to a block's surface:

```js
apples: [
  { x: 1200, surface: 'ledge', offset: 60 }
]
```

That would let apples and props follow a block automatically after its shape changes. Explicit world-space placement already works, but it intentionally remains fixed when nearby terrain is edited.
