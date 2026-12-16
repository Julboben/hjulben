# Hjulben – Trails

The career as it stands: every official trail in its place, grouped by world, with what it teaches, what is new to look at, its description, its gold time and the replay bot's time. How the career is designed, and the rules every trail follows, are in [TRAILS_GUIDE.md](TRAILS_GUIDE.md).

Written by `scripts/generate-trails-overview.mjs` from the trail files, so don't edit it by hand: what a trail teaches, what is new in it and its world are its `lesson`, `alsoNew` and `world` (see "Other fields" in TRAIL_FORMAT.md), and each world's line is in `trails/worlds.json`. `npm run trails` and the dev server write it again when a trail changes.

## First Rides

*Grass, `hills` backdrop, the orchard and the farm around it, noon, clear skies. Teaches the controls.*

- **01. The Orchard:** Gas, lean and gentle rollers. *Also new:* Farm props, collecting apples. (gold 8 s, bot 11.8 s)

  > Learn the rhythm: build speed on gentle rollers, lean forward on climbs, and settle the bike before each landing.

- **02. Apple Valley:** Momentum. Rollers grow from small to large, then a deep dip in front of a big hill shows that a run-up carries you up. The flower hangs over the dip past a small kicker, so the trail ends with a first little hop. *Also new:* The scarecrow, beehive, ladder and tyre. (gold 12 s, bot 13.5 s)

  > Let the hills do the work: roll into each dip with speed and it carries you up the next rise. The big hill goes easily with a run-up, and slowly without one. The flower hangs over the dip past the last kicker, so arrive with speed and hop to it.

- **03. Windfall:** Turning around. Ride up, roll back, turn and drive down to reach an apple you passed. *Also new:* Windfall apples in the grass, hay bales. (gold 20 s, bot 24.9 s)

  > Turn around (Space) to go the other way. The first apple floats too high to reach from the slope below it: ride down into the bowl and up the long ramp, turn, and come back down fast enough for the kicker to throw you up to it. The last apple waits at the hay bales, and the flower hangs over the dip behind the kicker you passed, so turn once more and hop to it.

- **04. Hay Lane:** Braking. A downhill run to a fence, with a `SLOW` sign before a drop. *Also new:* Signs, tyre barriers. (gold 12 s, bot 21.9 s)

  > Brake (hold back) before the drops. The SLOW signs mark each descent and the ! marks the lip. The small step on the first hill is a warm-up with a long, flat runout. The apple waiting at the foot of each drop is only caught by rolling off it slowly, so a rider who flies off sails over it. The last descent is long and fast: brake hard before the lip, roll down onto the landing for the apple, and stop before the tyre wall at the end of the lane.

- **05. Windmill Hills:** Big air. A row of tall, thin hills: carry speed up each steep face and the peak throws you high over the crest onto its landing shoulder, with time in the air to level the bike, or to flip it. *Also new:* A farmland hillside of tall, narrow hills with a patch of nature on each, skylarks that take off from the peaks, and the mill turning on its own hill. (gold 29 s, bot 70.5 s)

  > The one with the row of tall, thin hills you fly over. Each hill is a steep face up to a narrow peak with a long landing shoulder behind it: hit the face fast and the peak throws you high over the crest, with time in the air for a flip, down onto the shoulder. The hills grow taller along the route, and every valley climbs gently back up to the field, so the trail stays level and the next hill can be taken at speed. Route and apples, in order: 1. Start field under a steep bank, then the smallest hill. Apple 1 sits just past its crest: ride over it and you touch it. Teaches that the peaks throw you. 2. Second hill: apple 2 floats above the far side of the crest. Needs speed carried up the face. 3. Third hill, with a beehive and a skylark on its shoulder: apple 3 higher still. 4. Mill hill: the mill turns on the crest, and apple 4 hangs beyond its sails. Full throttle up the face. 5. Flip hill, the tallest, a pine on the peak: apple 5 at the top of the arc. The longest air of the trail, enough for a backflip. 6. Finish: a last, smaller hill with the flower floating high above its crest. Hit it with speed to hop up to it, or roll back down the face for a longer run-up. Skill: carrying speed into a steep face (momentum). Leaning to keep the front down on a face and to level the bike in the air helps, but the bot finishes without either, so they are not required. Flips are optional: the flip hill gives about 1.9 s of air, and a backflip lands. After a miss: nothing on the trail ends a run except a bad landing. Every valley is an open bowl. Too slow up a face, roll back and take a longer run-up. Past an apple without it, turn, ride back over the hill and up the previous landing shoulder, turn again and use the shoulder as a run-up: it costs about ten seconds, not the run. Each comeback was measured with the bot from a standstill in the valley beyond.

- **06. Sky Ladder:** Floating islands. Hop up from one island onto the next, and drop onto lower ones, climbing into the sky over a meadow that catches every miss. *Also new:* Floating meadows stacked into the sky with roots hanging beneath them, and a potato stall on the highest island. (gold 22 s, bot 43.3 s)

  > SKY LADDER. The one with the islands stacked into the sky: a short, easy climb from the meadow to the highest island, hopping from island to island, then turning back and hopping on up above the islands you came by. The career's first floating islands, with the meadow under every one of them. ROUTE AND APPLES: 1) A grassy kicker on the meadow throws you up onto island 0; apple 1 hangs over its near edge. 2) Island 0's curved lip throws you up onto island 1, and island 1's lip over the lip of the hill island. 3) The hill island: a ramp up to a crest with an apple tree, and behind the crest a hollow you can't see from below. Apple 2 floats in it: the one you go looking for. The rim beyond is steep: ride up it, roll back, turn (Space) and ride back over the crest. 4) Down the ramp at speed, the hill island's lip throws you high and back west, up onto the first upper island above island 1; apple 3 floats over its edge. 5) Two more hops up, each lip throwing you onto the next island's landing shoulder; apple 4 floats over the top island's edge by the potato stall. 6) The finish: a steep bank up to the summit, with the flower floating by the old apple tree and the rock. SKILLS: momentum (every lip wants a run-up, and the ramp gives the big hop its speed), small hops off kickers, turning around (once, on the hill island), big air (level the bike before each landing). New: taking off from one island and landing on another, higher or lower. No turning in the air. RECOVERY: there is ground under every island. Miss on the lower row and you land on the meadow: ride back to the start kicker, or to the west-facing kicker under the hill island, which throws you back onto island 1. Miss on the upper row and you drop onto a lower island and ride up again. Fly off the rim and you land on the meadow. The summit rock stops a rider who reaches the top still short of an apple. ENDS: the bank behind the start, the overhanging bank in the east, and the summit rock.

- **07. Windmill Hill:** Steep climbs. Lean forward to keep the front down, and if you stall, roll back, turn and try again with a run-up. Combines momentum, turning and braking. *Also new:* Morning light, more clouds, the farmhouse. (gold 34 s, bot 57.8 s)

  > The steep hill has to be climbed three times. Lean forward so the front wheel stays down, and if you stall, roll back for a longer run-up. Beyond it, take the apple in the valley, turn (Space) and ride back over: the bump at the foot of the hill throws you up onto the ledge for the high apple. Turn once more and climb it again, then splash through the pond to the gate.

- **08. Floating Fields:** Floating islands, tested: launch up to one off a kicker, drop from one onto the next, turn for a run-up to a high one, and keep your height down under a sod roof. A miss lands in the valley and costs a loop, not the run. *Also new:* Fields floating high above the farm, a crow's nest and an island with a sod roof. (gold 55 s, bot 99.2 s)

  > FLOATING FIELDS. A morning ride out over the farm's floating fields and home again. Medium-hard. ROUTE: farmyard start -> kicker A up to Island A (orchard) -> drop onto lower Island B (beehives) -> over kicker 2, up the mesa ramp, turn, roll back and launch west onto high Island C -> keep the speed across C, off its lip into the crow's nest -> turn, drop onto C and climb to the mesa -> mesa kicker onto Island D, under its sod roof -> kicker 4 and three rising islands -> far hill, turn, ride home under every island -> up the steep wall behind the start to the flower floating over the hilltop. Banks with fields beyond close both ends. APPLES (order 1,2,3,5,4,6,7): 1 on A: kicker launch to a higher island. 2 over B: drop from one island onto the next. 3 on C: turn around and use the ramp as a run-up (unreachable without turning). 5 in the nest: the hidden, Elasto-style apple. 4 under D's roof: height control, since a too-high line hits the roof. 6 past the last chain island: three hops, taken in the air as you ride off. 7 low between A and B: picked up on the ride home. The finish wall needs the speed you bring home. RECOVERY: miss A or B and you're in the valley; climb back over kicker A and go again. Miss C or the nest and the mesa ramp is your run-up again. Miss D and you land on the slope below it; ride back up. Miss a chain island and you ride back west for another run at kicker 4. Fall off the finish wall and you take another run across the farmyard. A miss costs a loop, never the run. NISSE: on D's roof. Only a full-speed run from behind kicker 2 lands on it, and then you have to come back round for apple 4.

- **09. High Orchard:** The First Rides finale, raced as a trials event in eight sections: rollers, momentum, a hop, a braking drop, big air off a tall hill, floating islands, the climb to the crag and a tunnel into The Woods. *Also new:* A whole harvest trials day from the cider farm to a finish arena in the next world, reached through a tunnel under the mountain. (gold 46 s, bot 110.4 s)

  > HIGH ORCHARD. The First Rides finale, raced as a trials day in eight numbered sections (boards S1-S8): from the cider farm, through the orchard and up the dirt mountain, then through a tunnel into the next world, The Woods, where the crowd waits at the finish. A race: every apple and the flower lie ahead, nothing sends you back. Medium, about 45 s for a good rider. APPLES in the order you meet them. S1 rollers past the beehive: gas and lean. S2 a deep dip and a big hill: momentum carries you up, then a small kicker hops you through apple 1 onto a downslope. S3 the hollow: the lip throws you through apple 2 floating over it. S4 the braking descent: apple 3 hides at the foot of a drop and is only caught rolling off slowly; full gas flies over it. S5 the tall hill: carry speed up the face and the crest throws you through apple 4. Halfway flag. S6 the islands: a kicker throws you onto island A (apple 5), its lip up onto island B, and B's lip drops you onto lower island C (apple 6). S7 the climb: five slopes, each taller and steeper, then the dirt crag to apple 7 at the lookout. S8 the tunnel: a lantern-lit cut through the mountain with a step-down and a roller, out into the light over the Woods. FINISH: down into the pines, through the arena and up a steep bank to the flower on the plateau. RECOVERY: a miss costs time, never the run. Fly over the braking apple and ride back to the drop's foot. Fall off an island into the meadow hollow and ride back west over the kicker. A stall on any slope rolls back to the terrace below; a stall on the last bank rolls back into the arena. SKILLS: rollers, momentum, hops, braking, big air, floating islands, steep climbs, climbing for height. ENDS: the cider farm (barn and apple shed) and the outcrop leaning over the finish plateau.

## The Woods

*Dirt, `forest` backdrop, cut wood, morning to evening. Teaches balance.*

- **10. Splinter Ridge:** Steeper rollers and sharper crests. Ease off over the top, and lean forward when the front wheel gets light. *Also new:* Dirt, the forest backdrop, pines, cut stumps, roots and moss. (gold 16.5 s, bot 30.3 s)

  > Momentum is your friend. Carry speed through valleys, ease over crests, and lean forward when the front wheel gets light.

- **11. Kickback:** Wheelies. Steep faces lift the front wheel, and leaning controls it. *Also new:* Evening light. (gold 15 s, bot 27.9 s)

  > Steep faces kick the front wheel up. Lean forward to keep it down, or ease off and let it rise into a wheelie and ride it up. The faces get steeper as the evening draws in: 47°, then 52°, a two-step at 50° and 58°, and the last at 60°. If you stall, roll back, take a longer run-up and try again.

- **12. Stoppie Slope:** Steep descents of 45° or more, leaning back so you don't go over the bars. *Also new:* Vines over cliffs. (gold 9 s, bot 7.8 s)

  > Every drop-in is steeper than the last: 40°, 45°, 50° and a long 55° chute. Roll in slowly, lean back (hold the brake and lean away from the slope) so the rear wheel stays planted and you don't go over the bars, then ride it out at the bottom. Speed is the enemy here; the apples at the foot of each slope wait for a rider who arrives in one piece.

- **13. Stump Drops:** Small drops and step-downs, landing rear wheel first. *Also new:* The squirrel, stone dike props. (gold 10 s, bot 14.2 s)

  > Drops and step-downs, from a 40 unit stump ledge to a 90 unit stone dike. Come to each lip slowly, lean back as the front wheel goes over so the bike lands rear wheel first, then let the front come down and ride away down the landing. The steps in the middle are a staircase: roll them one by one. Watch the squirrel at the start.

- **14. Switchback:** Turn around again and again to climb to a tree house, zig-zagging up between ramps. Combines wheelies, steep descents, drops and turning around. *Also new:* Light rain, a tree house at the top. (gold 10 s, bot 35.5 s)

  > Drop in, then climb to the tree house the only way there is: back and forth across the hollow. Each ledge on the west wall is higher than the last, and the faces between them are too steep to climb from a standstill. Ride up the east ramp as high as you can, let the bike roll back, turn (Space) and drive down into the hollow; the speed carries you up and over the next lip. Lean forward on the faces so the wheelie doesn't flip you, and lean back when you ride down them again. Up top, ride the plank onto the tree house.

- **15. Wildwood:** The Woods finale, a long trial through everything so far: sharp rollers, momentum and big air, braking off step-downs, a steep drop-in, steep faces, floating islands, and a turn-around throw up to an island you rode past. *Also new:* Dawn, islands of rock and earth floating among the pines with roots hanging under them, a log start deck and a sawmill at the finish. (gold 48 s, bot 46.6 s)

  > WILDWOOD. The Woods finale: a dawn trial from the log start deck, up among the floating islands, to the sawmill. Long and hard. The one with the floating forest: islands of earth and rock hanging among the pines, and one you only reach by riding past it and coming back. APPLES, in order 1-7. 1) Rollers: two sharp crests and a flat-topped third. Apple 1 floats past the third: carry your speed over the top and it lifts you through. 2) The big hill: a dip and a long face. Carry the speed up and the crest throws you through apple 2, high over the landing. 3) Stump steps: two log step-downs. Apple 3 waits tight under the second, caught only by rolling off slowly: brake. 4) The chute: a 52 degree drop-in. Roll in slowly and lean back. 5) The faces: 48 and 56 degrees up to the ridge. Apple 4 at the lip of the second: lean forward or wheelie. 6) The islands: the ridge kicker throws you onto island A (apple 5), A's lip onto higher B, and B drops you onto lower C through apple 6. 7) The turn: off C and past island D, out of reach. Ride up the east ramp, roll back, turn (Space) and drive down: the hump at its foot throws you back west onto D, for apple 7 under the old oak. Or race the forest floor from the ridge, duck under C and its mound throws you on D. Turn again and roll off D's east end onto the downslope. FINISH: up the ramp, along the ridge, off the last log step and up the steep face to the sawmill, the flower floating at its door. The face needs the speed you bring off the step. EXPERT LINES: fly the chute from its lip; turn at the top of the east ramp for the cleanest throw to D. RECOVERY: overshoot apple 3 and you go down the chute: turn and ride back up it. Stall on a face and you roll back to the terrace. Miss an island and you land on the forest floor: ride back up to the ridge and take the kicker again. A short throw lands you in the valley: back up the ramp. A miss costs time, not the run. ENDS: the rock bank behind the start and the cliff behind the sawmill.

## The Desert

*Sand, `desert` backdrop, bright noon with sun glare. Teaches air.*

- **16. Dune Sea:** Distance control: hopping from crest to crest. Carry the right speed to land on the next dune, not in the hollow. *Also new:* Sun glare, cacti, a dune sea and a ship stranded in it. (gold 22 s, bot 23.6 s)

  > A dune sea at noon, and the first trail where distance matters: hop from crest to crest. Real dunes have a long, gentle slope on the side the wind comes from, a sharp crest, and a steep slip face beyond, so every crest throws you forward onto a downhill landing. First the edge of the sand: stony flats and two single dunes to ride over, with an apple past the first crest. Then the doubles: two dunes close together. Carry speed from the first crest over the hollow onto the second dune's slip face; too slow and you land in the hollow, which only costs time. The apples float over the hollows, so a clean double takes them. The ripples: small waves of sand to skim or take crest to crest, with an apple low in a hollow. The stranded ship: a wooden ship listing in a hollow, half buried by the next dune. Its apple waits deep in the hollow by the wreck, so here the skill is the other way round: ease off and land short, or you fly over it. Last, the great dune: a long climb that needs the speed you bring, with the flower floating over its crest and a rock outcrop beyond. Every miss lands on sand: nothing here ends the run. Intended apple order 1 to 6.

- **17. Kicker Canyon:** Kickers, ramps that throw you up, onto downhill landings. *Also new:* Boulders, crystals. (gold 14.5 s, bot 42.0 s)

  > Commit to the jumps. Build speed before each lip, stay calm in the air, and line both wheels up with the far-side slope.

- **18. The Sandpits:** Pits with a floor, each a puzzle of its own: kick out of one, turn around in one, ease off for one. A miss costs time, not the run. *Also new:* Pebbles, the skull and car wreck props, a sandstone arch and late afternoon light. (gold 30 s, bot 50.1 s)

  > Seven apples and six sand pits along a dry wash in the late afternoon. Every pit has a floor, and each asks something different. Pit 1 (150 wide) is the meeting: a low kicker clears it at any speed, with the apple floating over it. The kicker pit: ride down into it. Its apple floats at lip height, and only the kicker on its floor throws you up to it. The turn pit: its west rim is a kicker facing back the way you came, with the apple high over the lip, out of reach going east. Ride down and up the long east ramp, let the bike roll back, turn and drive west off the kicker, land on the slope behind it, then turn again and ride on. The twin pits ask for measured speed: at full gas you overshoot the short table between them onto the second kicker. Ease off and land on the table. The big pit under the sandstone arch is the opposite: full gas off the tallest kicker, and level the bike for the apple under the arch and the far lip, 270 units away. Then the terraces: a shelf, and a steep face into the dig. The apple waits at the foot of the face: roll down it slowly, leaning back, or you fly over it. Last, the dig: carry what speed you can across its floor and up the long climb to the mesa, where the flower floats over the crest. Intended apple order 1 to 7. Every miss lands on a floor with a way out; only a crash ends the run.

- **19. Hoodoo Crossing:** The first open gaps, across a canyon: climbs, a jump up, sandstone hoodoos to hop between and a big drop. Falling in ends the run. *Also new:* Red sandstone under the sand, sandstone hoodoos, a broken rope bridge, and morning light. (gold 21 s, bot 25.1 s)

  > A canyon crossing in the morning, and the first open gaps: fall in and the run is over. Gap 1 (90) is the meeting: a long run, a low kicker and a lower landing, so speed is enough, with the apple floating over it. The first climb ends on a crest and a 90 gap. Then the double: a short table between a 90 gap and a 100 gap, with an apple over the table. Land on its downslope and take the second kicker from there. The jump up: the tallest kicker throws you across onto a ledge higher than the lip. Lean forward in the air, or you land nose-up. The second climb takes you to the canyon rim and the hoodoos: five sandstone pillars over a bottomless canyon, 90 apart, at different heights. Two of the hops are up, the fourth pillar is narrow, and the apples float over the tops. The big drop: off the last pillar, across 100, to a mesa far below. Keep the bike level all the way down. Then the shelves: two narrow ledges on the canyon wall, each lower than the last, with 100 gaps and no room to gather speed in between, and the last gap onto the finish mesa. A climb takes you to the flower, floating over the mesa's lip. Intended apple order 1 to 9.

- **20. Mirage:** The desert finale: ride out from the castle to both sides and back, for apples spread over dunes, a pit, gaps and floating cradles, in any order. *Also new:* Heat haze, cradles of rock over the canyon, and an oasis out of reach. (gold 60 s, bot 92.4 s)

  > The desert finale, an open map in the Elasto Mania way. You start in the middle, beside a small castle half buried in the sand, and the apples lie out on both sides: ride out to each end and back, in any order, and come home to the castle, where the flower floats at its door. West: down from the hub to a pit with a floor and an apple, ridden in and out from either side. Then a cradle, a floating bowl of rock over the canyon with a lip at each end, so it throws you across both ways; its apple waits in the bowl. Then the big west dune, with an apple high over its crest for a fast pass, and the cliff that closes the west, with an apple tucked in the cave under its overhang. East: dunes to hop going out and to roll coming back, with an apple over the middle one; a kicker each side of an open gap, with an apple high above it; a second cradle; and the big east dune, with an apple high over its crest. Past it lies the dead end under the eastern cliff, with the last apple. Up on the cliff top an oasis shimmers, palms over a pool, and nobody ever reaches it: a mirage. The gaps are open to the canyon floor far below: fall in and the run is over.

## Lakeland

*Grass and dirt, `hills` and `mountains` backdrops, morning, rain. Teaches water, and turning around in the air.*

- **21. Wet Feet:** Shallow fords that drag on the bike and slow it down: carry speed through them, hop across them, and build your run-up on dry ground. *Also new:* Reeds, lilies, a watermill on its millpond. (gold 15 s, bot 14.4 s)

  > Shallow fords, and what their drag does to a ride. Water never wipes you out here, so every miss costs time, not the run. 1. Two lily ponds to meet the water: carry speed in, keep the gas on. Apples 1 and 2 float over them. 2. The stepping stones: three grassy islands in a wide ford. Wade the dips, or hop from stone to stone and keep your speed. Apple 3 hangs high over the dip after the middle stone, out of reach from the water: pop off that stone, easiest with speed carried over the first one. Miss it, ride back out onto the meadow and try again. 3. The millpond: a kicker on its near bank, the mill's stone wall on the far side, too tall to ride up out of the water. Apple 4 hangs high over the pond, where only a jump that clears it goes: build speed on the meadow and jump the pond onto the far bank. Too slow and you land in the pond: turn around, ride out up the near bank, turn again with room for a run-up and try again. 4. Past the mill, down into the last ford and straight up the bank out of it to the flower on the knoll. Hit the ford fast and keep the gas on, or lean forward and grind up from the water. Order: 1, 2, 3, 4. Expert line: hop all three stones without touching the water and carry that speed straight into the millpond kicker. Lessons: drag eats your run-up, so build speed on dry ground; a ford is a soft place to land short.

- **22. Deep End:** Deep water wipes you out. Hop a narrow pool, drop off a diving board onto floating islands, and dive from a high board onto an islet in the middle of a lake. *Also new:* Ducks, fish, the floating rider after a crash. Floating islands over a lake, a diving board on the cliff, a high board with a flag, and a broken bridge over the pond. (gold 29 s, bot 28.7 s)

  > Deep water wipes you out, and every pool on this lake is deep. 1. The stone arch over the first pool: ride up and over it, through apple 1 above its top. 2. The narrow pool: hop it off the little kicker, through apple 2. 3. The hill: climb it with speed and keep the gas on. Apple 3 hangs high over the crest, and the crest lifts you through it. 4. The diving board on the cliff over the lake: ride off its end with speed, through apple 4 in the gap, and land on the first floating island below. Too slow and you drop into the lake short of it. 5. The islands climb from there: hop each one off the lip at its end up onto the next, then ease off on the top island. The dive off the high board has to land on the islet in the middle of the lake, with apple 5. Too slow and you fall short, too fast and you fly over it. Hop from the islet to the beach. 6. Past the flower on the knoll, down its steep side and up the headland's steep face to apple 6. Stop on the small top, with the cove below it, turn, ride back and climb the knoll's steep face to the flower. Order: 1 to 6. Expert line: carry your speed off the diving board far up the first island, hop all four islands without braking, and dive straight off the high board. Misses: a short drop off the diving board, a short hop, a fall from the islands or a bad dive ends in deep water, and the run. A dive over the islet onto the beach loses apple 5, and the run with it. A miss on the hill only costs time. Nisse: across the pond behind the start, in a hollow in the bluff. Don't brake on the bank: carry its speed off the edge, hop the two piers of the broken bridge, and pop off the last one's tipped capstone up onto the ledge.

- **23. Jetty Jump:** Jumping over wide deep water. *Also new:* Moderate rain, jetty and rowing boat props. (gold 12 s, bot 11.2 s)

  > Wide, deep water and three jetties to launch from. The open water grows from 150 to 190 and then 230 units, and each far bank sits a little lower than the jetty. Build speed on the bank, stay on the throttle to the end of the planks, and keep the bike level in the air so you land on both wheels on the far bank. Coming up short means a swim.

- **24. Boomerang:** Turning around in the air. Jump off a kicker, turn while airborne, and land facing back onto a ledge above where you took off. *Also new:* A frog on a lily pad. (gold 19.5 s, bot 21.9 s)

  > Turning around in the air, four times, up a tower of ledges. Each kicker curls past vertical, so it throws you straight up and slightly back. Hold the gas all the way in, level the bike as it rises, press turn (Space) near the top and land facing back on the ledge above the run-up. The grass kicker lands you on the dirt ledge, the dirt kicker on the boardwalk, the boardwalk kicker on the stone ledge, and the stone kicker on the summit with the finish. Apples hang in three of the throws, so a full-speed run collects them on the way. A short throw drops you back onto the run-up below.

- **25. Out and Back:** Ride out, collect, turn around, and finish behind where you started. Combines fords, deep water and turning around. *Also new:* Distant thunder. (gold 20 s, bot 23.6 s)

  > The Lakeland finale. Ride out through the ford, hop the deep pool off its lip and splash through the wide ford to the far end. Collect the apple high on the bank, turn around (Space) and ride all the way back: through the ford, over the pool from the other side and past the start to the finish behind it. Thunder rolls in the distance; keep moving.

## Underground

*Rock, back walls, darkness. Teaches tight spaces.*

- **26. Low Bridge:** Overhangs and low ceilings. Keep your head down and don't bounce. *Also new:* Hanging roots, stalactites. (gold 8 s, bot 9.3 s)

  > Into the hillside. The ceiling drops lower the further in you ride: a hanging overhang, a run of rollers under a low roof, a step down with the rock right above the landing, and a long crawl at the end. Keep your head down, don't wheelie, and don't bounce: ride smoothly and lean forward under the low parts. Hit the rock with your head and the run is over.

- **27. Lantern Mine:** The first dark cave, closed off by a back wall. Ride by the headlight and lanterns. *Also new:* The headlight, minecarts, beams, drips. (gold 8 s, bot 6.4 s)

  > The first dark cave. Past the mine mouth the back wall shuts out the daylight, and you ride by your headlight and the lanterns. Take the ramp down, roll off the ledge, ride past the minecarts and climb into the lit chamber at the end. Slow down where it's dark: you can't see what's coming.

- **28. Sinkhole:** Drop from the surface into a cave and climb out of a second exit. The trail has two levels. *Also new:* Bats, glowing mushrooms. (gold 11 s, bot 12.3 s)

  > Two levels. Ride off the edge of the sinkhole and drop into the cave below: land rear wheel first on the slope and roll away under the roof. Ride through the dark past the bats and the glowing mushrooms, then climb the long ramp up through the second opening and back into daylight. The finish is on the surface.

- **29. The Shaft:** Start at the bottom of a cave shaft and climb out by switchbacking between ledges on alternate sides, up to a finish that floats high above. *Also new:* A start below ground, a floating finish. (gold 22 s, bot 61.9 s)

  > You start at the bottom of a mine shaft, and the only way out is up. Kick off the little ramp onto the first ledge, turn around (Space) and jump to the ledge on the other side, a little higher each time. Seven ledges take you to the rim, which juts out over the shaft. Ride left along the top and fly off the last kicker: the finish floats in the air above it.

- **30. The Ring:** The first loop. Combines ceilings, darkness and climbing. *Also new:* A large cavern lit by lanterns. (gold 17 s, bot 40.0 s)

  > Crawl through the dark, low tunnel with your head down, then drop down the steep slope into the great lantern-lit cavern. Carry that speed into the loop: hold the throttle, keep the wheels on the rock and ride all the way round to collect the apple at the top. Then climb the rock steps on the far side, leaning forward on each face, and ride out through the exit tunnel.

- **31. Underground Spirals:** Spirals. Carry speed round a coil to its heart, then get out again: over the tip of the open ones, and by turning round under the shelf in the Ring and its mirror image. *Also new:* A cave system under a valley: limestone columns, rimstone terraces, an underground lake, glowing crystals, goblin's gold, shafts of daylight and a car blocking the road out. (gold 77 s, bot 74.0 s)

  > The Underground finale: a whole cave system of spirals, grown out of The Ring. You start in a valley at dusk, with a car parked across the road behind you, and ride into the mountain. Every chamber is a spiral of rock: hold the gas to ride up the wall, over the roof and down into its heart, where an apple waits. Then find the way out again. The first spiral is small and teaches the way in, and the hop over the tip that gets you out. The second is the old Ring itself, with its arm to jump onto and the shelf that curls back over its heart: you have to turn round under it, climb the far wall and ride out over the top. Then come a wide spiral, a mirrored one you leap onto, and the spiders' den, which is the Ring the other way round, with deep pools, rimstone terraces and a lake hall between them. At the bottom the great coil takes you straight in to the flower in its heart. Design brief: the one with the spirals. Speed carries you in and calm gets you out. It is a dark cave with the way through it lit: daylight through two cracks in the roof, then amber and goblin's gold along the line, mushrooms on the lips and blue crystals in the deep. The only lanterns are where people have been: by the way in and at the old gold diggings. A jump that falls short over a pool ends the run; a missed spiral puts you back at its foot.

## The City

*Brick, `city` backdrop, any time from a sunny afternoon to night. Teaches hazards.*

- **32. Kerbside:** Step-ups. Pop the front wheel up brick stairs and kerbs with near-vertical faces and crisp corners. *Also new:* Cones, barriers, graffiti. (gold 15 s, bot 45.1 s)

  > Step-ups. Every kerb and stair has a vertical face, so you can't just roll up it: just before the face, lean back and give it a burst of throttle to pop the front wheel up, then lean forward as the rear wheel hits so it climbs over. The kerbs come first, then a flight of three 24 unit stairs, a drop back to the street, and finally four 30 unit stairs up to the plaza.

- **33. Killer Street:** Spikes. First a still spike well off the route, then still spikes on the route with plenty of room. *Also new:* Dumpsters, pigeons. (gold 13 s, bot 12.8 s)

  > Spikes: touch one and the run is over. The first one hangs well above the street, out of your way, so take a look at it. Further on they sit on the route with plenty of room between them: pop the kerb, keep your speed steady, and hop or roll through the gaps. Don't rush.

- **34. Spin Cycle:** Spinning spikes, and spikes hanging under ledges, so you must control how high you go. *Also new:* Scaffolding in front of the rider. (gold 15 s, bot 13.2 s)

  > Spinning spikes and spikes hanging under ledges: this time it's how high you go that matters. Under the ledges, stay low: no wheelies and no big hops. Pop the kerbs gently. Off the ramp, the spinning spikes hang above the landing, so jump long and flat, not high. Time your run past the spinners.

- **35. Night Shift:** The first full night. Street lamps light the route, and apples can only be seen where light reaches them. *Also new:* Lit windows, crane lights. (gold 15 s, bot 27.2 s)

  > The first full night. The street lamps light the route, and between them your headlight is all you have. Apples can only be seen where light reaches them, so some are hiding in the dark between the lamps: ride slowly enough for your headlight to find them. Watch for the spike under the dark stretch after the ramp.

- **36. Brake Point:** Braking under pressure. Brake before steep drops, lean back to resist stoppies, and accelerate cleanly out of bowls. (gold 18 s, bot 37.7 s)

  > Speed alone will not solve this trail. Brake before steep drops, lean back to resist stoppies, and accelerate cleanly out of bowls.

- **37. Rooftops:** Gaps between buildings, with spikes and night. *Also new:* Sponsor banners, the halfway flag. (gold 18 s, bot 20.4 s)

  > The City finale, at night across the rooftops. Fly the gaps between buildings off the low parapets: 90, 100, 100 and 100 units across. Pop up the box on the third roof, mind the spikes and keep away from the spinner above the last gap: jump long, not high. The flag halfway along saves your progress.

- **38. Copenhagen Rooftops:** The City, all at once: kerbs and steps, a scaffold to climb, hops and gaps across the roofs, and a glass roof that breaks under you. A long run where only the gaps between roofs end it. *Also new:* A sunny Copenhagen street drawn from terrain, the spire of Vor Frelsers Kirke and a glass courtyard roof. (gold 56 s, bot 60.8 s)

  > The one where you climb a scaffold off a sunny Copenhagen street, ride the roofs past the spire of Vor Frelsers Kirke and break through a glass courtyard roof to get back down. Route: 1 Street: the kerbs of a side street, a cafe terrace with two steps up and a ramp down. 2 Scaffold: plank ramps up a house under renovation, a pallet of bricks to hop, a missing plank to jump, a long top lift for speed and a kicker to the first roof's gutter (come up short and you hang from it by the front wheel). 3 Roofs: two chimneys to hop, the slate kicker over the gap in front of the church tower, a dormer over a tall chimney, a second dormer up to a balcony, the steep slate above it, a gap down to a roof terrace, and a tall tiled roof to climb on momentum. 4 Courtyard: roll off its gutter onto the glass roof; it breaks and drops you on the loft, and galleries step down to the yard. 5 Out through the carriage arch and up three steps to the flower above the terrace. Apples in order: 1 under the cafe awning (pop the steps). 2 over the missing plank (jump, don't drop in). 3 on the tall chimney (launch off the dormer). 4 on the balcony (a short, precise hop: too long hits the wall, too short lands back on the roof). 5 high over the terrace pergola: ride up the tiled roof, roll back, turn and launch left off the hump (needs the turn; checked with --without turn). 6 in the courtyard under the loft: only reached from above, so turn back for it once down. Recovery: a fall off the scaffold lands on the street, ride up again. Missing the balcony or apple 5 costs time on the roof, not the run. Only the gaps between roofs end it. Look: the street is back walls with glass windows cut in, shops, awnings, balconies and flower boxes; the houses you ride are terrain facades; a second row and the spire rise behind.

## The Coast

*Sand and sea, `coast` backdrop, a sunny afternoon with beach toys and bunting. Brings the career together in one long climb before the mountains.*

- **39. Sandcastle:** A long climb through a sandcastle that strings the career together: kicker jumps over holes, an air turn up a quarter pipe, a ledge hang, hops, steps and a momentum climb to the finish. Most misses drop you a floor and cost time rather than the run. *Also new:* The coast backdrop and palms, and the beach: crabs, bunting, pennants, shells pressed into the walls and a beach ball to push around. A castle drawn with terrain, open to the sky through its arches, with a portcullis, a flooded cistern and a keep on arches over the sea. (gold 92 s, bot 88.3 s)

  > The one with a whole sandcastle to climb, from the beach outside its gate to the flag on its keep, inside, outside and over the roof. 1 Beach: hop the dunes (apple 1 over the second), then kick off the bank over the moat to the gate (2); short, you land in the ford and ride back out. 2 Gate hall, east: hop the rubble heap (3), ride down into the flooded cistern (4). 3 Tower: ride up the quarter pipe, which throws you back onto the great hall's ledge (5), and turn, in the air or on the ledge. 4 Great hall, west: kick over the hole above the cistern (6) and the hole above the rubble; a miss drops you to the gate hall to ride round again. Climb the dais (7). 5 Bridge: kick up, hang from the bastion's lip and pull up (8), turn, roll down and kick across to the gallery balcony; short, you land on the bridge and try again. 6 Gallery, east: kick over two holes, holding speed for 9 high over the second. Hop the pillows (10) and climb the stairs, lifting the front at each step. 7 Ride up the keep (11 beside the flower, which isn't open yet). Roll back down for speed and the kicker on the landing throws you over the stairwell onto the roof (12); too slow, you fall onto the stairs. Ride the battlements west, kicking over the hole in the roof (13; a miss drops you onto the pillows), to the west tower (14). Turn, ride back and drop into the stairwell to climb the stairs again, or come fast off the last hump and fly it back to the landing. 8 Over the keep, brake down its curled side to the terrace on the arches (15 at the far end), turn, and use the whole terrace as a run-up: only real speed carries you up the curl to the flower. Experts: reach the first pillow at about 450 units/s and it throws you over the second onto the third. The stairwell jump needs about 400. A miss inside drops you a floor and costs time rather than the run.

## The Mountains

*Snow and rock, `mountains` backdrop, worsening weather. The final tests.*

- **40. Long Way Up:** Endurance. An 800+ unit climb where you must not lose momentum. *Also new:* Light snow (`snow` ≈ 0.3), cairns. (gold 20 s, bot 28.2 s)

  > Link everything together across a long climb: preserve momentum, control wheelies, and recover your balance without losing speed.

- **41. Whiteout:** Fog limits how far ahead you can see, so signs and props mark the route. *Also new:* Heavier snow, the ski lift. (gold 15 s, bot 41.4 s)

  > The fog closes in and you can't see far ahead. Trust the markers: the ski lift pylons run along the route, cairns mark the safe line, and the signs warn of what's coming before you can see it. A drop, a gully, a kicker and a step-up are hidden in the white. Ride at a speed that lets you react.

- **42. Big Air:** Big kickers and gaps of 120–160 units. Air flips are optional, for gold times. *Also new:* A clear high-altitude sky. (gold 10 s, bot 10.0 s)

  > Big kickers and big gaps: 120, 140 and 160 units across, under a clear sky high up the mountain. Roll down the start slope to build speed, keep the throttle on up every kicker and level the bike in the air to land on the downslope. Want gold? Throw an air flip off a kicker: lean hard and come round in time to land on both wheels.

- **43. Thunderhead:** A night storm where lightning lights up the route between flashes. *Also new:* Lightning, heavy rain. (gold 11 s, bot 13.2 s)

  > A night storm on the ridge. It's pitch dark between the lightning flashes: each flash lights up the whole route for a moment, so watch what's ahead and remember it. Pop the rock step, hit the kicker over the 100 unit gap with speed, climb the ridge and roll off the ledge on the far side. The rain makes the rock slippery: go easy on the throttle on the climbs.

- **44. Elastic Summit:** The final exam, with something from every world. *Also new:* The summit flag and a full storm. (gold 30 s, bot 34.9 s)

  > The final exam: rolling speed, precise braking, steep climbs, controlled airtime, and enough patience to finish in one piece.

## Not in a world yet

- **45. High Hopes:** Steeper faces that lift the front and throw bigger air. Shift your weight early, then match the landing slope with small leans. (gold 18.5 s, bot 36.5 s)

  > Steeper faces create wheelies and bigger airtime. Shift your weight early, then use small lean inputs to match the landing slope.

## Bonus trails

- **B01. THE BONNY TYLER:** *What it teaches isn't written yet (`lesson`).*

- **B02. The Mining Cave:** *What it teaches isn't written yet (`lesson`).*

  > Technical rock climbing

- **B03. Proving Ground I:** *What it teaches isn't written yet (`lesson`).*

- **B04. World 1-1:** Controlling a fall. The way underground is a straight pipe: roll in gently, then lean back in the air to land on both wheels. *Also new:* Tall pipes standing in a pond, rows of bricks and ? blocks, brick staircases, a brick underground and a castle. (gold 35 s)

  > The one where you headbutt a block and fall down a pipe. ROUTE: bump under the glass ? block -> grass hill, jump to the top of pipe 1 -> pipe to pipe across the pond -> bank -> staircase A, off its lip onto the low row, up its wedge to the high row -> last row -> turn back under the high row -> staircase B, straight down pipe 4 -> cave -> out of pipe 5 -> staircase C -> jump to the flower on the flagpole, with the castle closing the end. APPLES (in order): 1 in the glass ? block: at 340+ units/s the head breaks it, slower the front wheel does. 2 over the gap between pipes 2 and 3: shows the jump. 3 on the high row. 4 under the high row: turn back for it, head below the bricks. 5 in the cave, west of where you land: turn around. RECOVERY: short of pipe 1 you land by the hill and can ride back over it. Between the pipes the pond ends the run. Fall off the rows and the slope behind staircase A takes you back up for another go. Too fast into pipe 4 hits its far wall. Miss the flower and the slope behind staircase C takes you back. LOOK: grass over bricks, with a mound, a pyramid or a giant mushroom per screen and open sky between. The mounds, the pyramid, the giant mushrooms, the single ? blocks high up and the cave's pillars are back walls, so they never touch the bike. DETAILS: step edges are bevelled by 14 to 22, since square steps stop the bike. Bricks are 32 thick or more, since the bike can straddle a thinner slab. Pipe 4 is 160 wide and the fall about 350.
