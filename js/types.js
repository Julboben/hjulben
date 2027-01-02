// Shared JSDoc types for `// @ts-check`. This module has no runtime exports.

/**
 * @typedef {object} Spike
 * @property {number} x
 * @property {number} y
 * @property {number} radius
 * @property {number} spin turns per second
 *
 * @typedef {object} Water a rectangle of water, or lava, filling the open air inside it
 * @property {number} x left edge
 * @property {number} y surface height, the top edge
 * @property {number} width
 * @property {number} depth height of the rectangle below the surface
 * @property {{ width: number, position: number }} [spill] the stretch of its front edge the water pours over: how wide, and where, from 0 at the left end to 100 at the right; only drawn (see waterfall.js)
 * @property {boolean} [pourLeft] the water pours over its left end, where nothing holds it in; only drawn
 * @property {boolean} [pourRight] the same over its right end
 * @property {boolean} [flowsOn] what it pours keeps flowing where it lands, until it reaches a pool or thick ground; only drawn
 * @property {'lava'} [kind] lava instead of water: it, and whatever it pours, ends the run at a touch (see lava.js)
 * @property {Fireball[]} [fireballs] the balls of melt that lava throws up
 * @property {{ height: number, speed: number, delay: number }} [rise] how far its surface climbs during a run, in units a second, and how many seconds after the timer starts
 * @property {{ y: number, depth: number }} [rest] on a ride's copy of a body that rises, where it starts from
 *
 * @typedef {object} Fireball a ball of melt that lava throws straight up, always on the same beat (see fireballs.js)
 * @property {number} position where along the body, from 0 at the left end to 100 at the right
 * @property {number} height how far up it goes
 * @property {number} every seconds from one throw to the next
 * @property {number} delay seconds after the timer starts that the first is thrown
 *
 * @typedef {object} Trail
 * @property {string} name
 * @property {string} [label]
 * @property {string} [author] who made the trail, credited in the menu and on the results screen
 * @property {string} [description] design notes; not shown during gameplay
 * @property {object[]} terrainBlocks terrain; see terrain-geometry.js. Blocks with `layer: "back"` are back walls: scenery that keeps caves dark and never collides
 * @property {{ x: number, y?: number | null, facing: 1 | -1 }} start
 * @property {{ x: number, y?: number | null }} finish where the finish flower stands, on either side of the start; a null y means on the surface below it
 * @property {{ x: number, y?: number | null }[]} apples
 * @property {{ x: number, y?: number | null }} [nisse] the optional hidden nisse, where its feet stand
 * @property {Array<Partial<Spike>>} [spikes]
 * @property {Array<Partial<Water>>} [water]
 * @property {object[]} [props]
 * @property {string} [terrain] material id
 * @property {{ sun?: number, clouds?: number, fog?: number, rain?: number, snow?: number, ash?: number, lightning?: number, wind?: number, windDirection?: 'left' | 'right' }} [weather]
 * @property {'hills' | 'mountains' | 'forest' | 'desert' | 'city' | 'town' | 'coast' | 'volcano' | 'babylon'} [backdrop] parallax background theme; omitted means hills
 * @property {number} [timeOfDay] the hour of the day, 0 (midnight) to 23, for the sky, light and grade; omitted means noon (12)
 * @property {{ gold: number, silver: number, bronze: number }} [medals] target times in seconds
 * @property {Trail} [terrainSource] on a ride's copy of a trail with glass, the trail it copies
 * @property {Map<string, GlassBreak>} [brokenBlocks] on a ride's copy, the panes broken so far, in order
 * @property {Map<string, { strength: number, before: number, until: number }>} [paneStrength] on a ride's copy, the strength each cracked pane has left; `before` is its strength before the landing settling until step `until`
 * @property {GlassCrack[]} [glassCracks] on a ride's copy, every crack so far, in order
 * @property {number} [glassClock] on a ride's copy, the ride's step count
 *
 * @typedef {object} GlassCrack
 * @property {string} blockId
 * @property {number} x where the pane was hit, inside its bounding box
 * @property {number} y
 * @property {number} speed px/s into the pane
 * @property {number} severity the hit as a share of the pane's full strength, 0 … 1
 *
 * @typedef {object} GlassBreak
 * @property {number} x where the pane was hit
 * @property {number} y
 * @property {number} speed px/s into the pane
 * @property {number} left the pane's bounding box
 * @property {number} right
 * @property {number} top
 * @property {number} bottom
 * @property {number[][][]} rings the pane's outline, outer ring first, then holes
 *
 * @typedef {object} Contact
 * @property {number} nx
 * @property {number} ny
 * @property {number} penetration
 * @property {number} [pointX]
 * @property {number} [pointY]
 * @property {number} [slope]
 * @property {boolean} [swept]
 *
 * @typedef {object} Wheel
 * @property {number} x
 * @property {number} y
 * @property {number} ox previous x (Verlet)
 * @property {number} oy previous y (Verlet)
 * @property {number} [px] x at the start of the latest step, for interpolation
 * @property {number} [py]
 * @property {number} inverseMass
 * @property {boolean} grounded
 * @property {Contact | null} contact
 * @property {string} material
 * @property {number} spin
 * @property {number} angularVelocity
 * @property {number} compression  suspension travel in px: positive compressed, negative stretched
 * @property {number} [pcompression] compression at the start of the latest step, for interpolation
 * @property {number} [groundLoad] normal impulse (px/s) the ground gave the wheel this step; tire grip is friction on it
 * @property {number} [pinLoad] part of groundLoad that only answers the push holding a lone grounded wheel under rider lean; it gives no grip
 * @property {number} impactSpeed
 * @property {number} [bounce] the share of its speed the ground gives back once the wheel has come off
 *
 * @typedef {object} Vehicle
 * @property {Wheel} rear
 * @property {Wheel} front
 * @property {{ rearMount: object, frontMount: object, top: object }} chassis
 * @property {object[]} constraints
 * @property {object[]} dampedConstraints
 * @property {object[]} chassisPoints
 * @property {object[]} crashedFrameProbes chassis-point blends on the drawn outline
 * @property {object[][]} frameLinks point pairs joined by the suspension and frame
 * @property {boolean} [framePassThrough] crashed frame straddles a ledge or is being moved out of terrain
 * @property {object[]} bikePoints
 * @property {number} restLength how far below its mount an axle sits with the spring at rest
 * @property {{ x: number, y: number, speed: number } | null} frameHit the hardest hit the crashed frame took this step
 * @property {Wheel[]} looseWheels wheels that have come off in the crash
 * @property {{ rev: number, clutchTorque?: number }} engine revs in rear-wheel terms, and the torque the clutch passed last step
 *
 * A part broken off the bike. `frontTrim`, `rearTrim` and `lamp` are what
 * each bike model has there: a fender, a muffler, a number plate.
 * @typedef {object} BikePart
 * @property {'frontTrim' | 'rearTrim' | 'lamp'} kind
 * @property {number} facing which way the bike faced when it came off
 * @property {number} x
 * @property {number} y
 * @property {number} px
 * @property {number} py
 * @property {number} ox
 * @property {number} oy
 * @property {number} radius
 * @property {number} spin
 * @property {number} angularVelocity
 * @property {boolean} grounded
 * @property {number} still steps it has been lying all but still
 *
 * @typedef {object} Wreck
 * @property {number} still consecutive quiet steps before the whole wreck sleeps
 * @property {boolean} asleep whether the whole crash has settled
 * @property {{ rear: number, front: number }} damage accumulated trim damage at each end
 * @property {Partial<Record<'rear' | 'front' | BikePart['kind'], boolean>>} lost
 * @property {BikePart[]} parts
 * @property {{ end: 'rear' | 'front', speed: number, step: number }[]} recent the last hard hits while riding
 * @property {number} underWater consecutive steps the crashed bike has been fully submerged
 * @property {number | null} diedAt the step the engine and the lights died at
 *
 * @typedef {object} RideInput
 * @property {number} [facing] 1 or -1; omitted keeps the current facing
 * @property {number} [leanInput] -1 left … 1 right, in screen direction
 * @property {boolean | number} [accelerating] Digital gas or trigger pressure from 0 to 1.
 * @property {boolean | number} [braking] Digital brake or trigger pressure from 0 to 1.
 *
 * @typedef {{ type: 'start' }
 *   | { type: 'airTurn', full: boolean }
 *   | { type: 'flip', count: number, direction: number }
 *   | { type: 'land', impact: number }
 *   | { type: 'suspension', end: 'bottom' | 'top', wheel: 'rear' | 'front', speed: number }
 *   | { type: 'crash', cause: 'spike' | 'head' | 'fall' | 'water' | 'lava', x: number, y: number }
 *   | { type: 'splash', x: number, y: number, speed: number, rider: boolean, lava?: boolean }
 *   | { type: 'fireball', end: 'up' | 'down', x: number, y: number }
 *   | { type: 'helmet', x: number, y: number, speed: number }
 *   | { type: 'scrape', x: number, y: number, speed: number }
 *   | { type: 'wheelBounce', x: number, y: number, speed: number }
 *   | { type: 'breakoff', part: 'wheel' | BikePart['kind'], x: number, y: number, speed: number }
 *   | { type: 'apple', apple: object, collected: number, total: number, split: number }
 *   | { type: 'nisse', x: number, y: number }
 *   | ({ type: 'shatter', blockId: string } & GlassBreak)
 *   | { type: 'crack', blockId: string, x: number, y: number, speed: number }
 *   | { type: 'goalLocked', missing: number }
 *   | { type: 'win', time: number, x: number, y: number }} RideEvent
 *
 * @typedef {object} Ride
 * @property {Trail} trail the ride's own copy when the trail has glass, so panes can break
 * @property {number} shattered panes already reported as shatter events
 * @property {number} cracked cracks already reported as crack events
 * @property {Wheel} rear
 * @property {Wheel} front
 * @property {Vehicle} vehicle
 * @property {{ x: number, y: number }} flower centre of the finish flower the bike has to touch
 * @property {{ x: number, y: number, taken: boolean }[]} apples
 * @property {{ x: number, y: number, taken: boolean } | null} nisse
 * @property {Spike[]} spikes
 * @property {Water[]} water its bodies of water and lava, each at the level it has risen to
 * @property {number} waterSteps steps since the timer started, crashed or not, which rising water keeps to
 * @property {'running' | 'crashed' | 'won'} status
 * @property {boolean} started whether the timer has started (on first input, or once the bike rolls or drops off its start by itself)
 * @property {number} time simulated seconds since spawn
 * @property {number} elapsed timer seconds
 * @property {number} elapsedSteps steps the timer has run, which `elapsed` is made from
 * @property {number} collected
 * @property {number} facing
 * @property {number} throttle
 * @property {number} brakePressure
 * @property {number} leanControl
 * @property {number} leanVisual -1 back … 1 forward, relative to facing
 * @property {any} ragdoll
 * @property {Wreck} wreck what the crash has done to the bike
 * @property {number[]} splits timer value at each apple pickup
 * @property {number} seed
 * @property {boolean} [helmet]  false for a rider without one; only changes the crash
 * @property {() => number} random
 * @property {number} steps
 * @property {number} spikeTime
 * @property {'spike' | 'head' | 'fall' | 'water' | 'lava' | null} crashCause
 * @property {number} airRotation
 * @property {number} airTurnMilestone
 * @property {number} previousAirAngle
 * @property {boolean} inJump airborne, or touched down but not yet settled
 * @property {number} landingSteps steps a wheel has been down since the jump
 * @property {number} lastGateNotice
 * @property {Record<string, { x: number, y: number, radius: number }> | null} previousRiderContacts
 *
 * @typedef {object} LeaderboardRun
 * @property {number} time
 * @property {string} rider
 * @property {number | null} slot
 * @property {number} [saveId]
 * @property {number} [date]
 */

export {};
