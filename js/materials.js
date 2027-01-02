// @ts-check
/** Whether a material lets light and the scene behind it through. */
export const isSeeThrough = (name) => terrainMaterials[name]?.alpha !== undefined;

// `roost` is what the wheels throw up off the ground, each value against
// the plain spray: a back wheel spinning or braking throws `amount` times as
// much, `lift` times as high and `reach` times as far back, `chunks` of it in
// big bits, which fall at `fall` times the usual pull and last `hang` times
// as long, and a landing knocks up `landing` times as much. Loose ground
// throws a lot, hard ground hardly anything. It is only drawn: tyre grip is the
// same everywhere. On soft ground the tyres also press `tracks` into the
// surface: a groove, darker at each knob of the tread.
const HARD_ROOST = { amount: .1, lift: .5, reach: .7, chunks: 0, fall: 1, hang: .6, landing: .35 };

export const terrainMaterials = {
  grass: {
    fill: '#c5b496', layers: ['#d3c2a2', '#b7a687'], detail: '#ac9c806e',
    edge: '#375d4d', surface: '#6f8b59', vegetation: '#628455',
    spray: ['#6f8b59','#9c8b68','#c5b496'],
    roost: { amount: .9, lift: 1, reach: 1, chunks: .25, fall: 1, hang: 1, landing: 1 }
  },
  dirt: {
    fill: '#ad825e', layers: ['#c69a70', '#906b50'], detail: '#76543f66',
    edge: '#654735', surface: '#9c714f', vegetation: null,
    spray: ['#886044','#ad825e','#d0a47b'],
    roost: { amount: 1.4, lift: 1.2, reach: 1.2, chunks: .6, fall: 1.1, hang: 1.1, landing: 1.5 }
  },
  sand: {
    fill: '#d8c08e', layers: ['#e6d2a3', '#c2a674'], detail: '#a98e6166',
    edge: '#8f7550', surface: '#e9d8a8', vegetation: null,
    spray: ['#c9b07e','#dcc59a','#eddcb5'],
    roost: { amount: 3, lift: 1.7, reach: 1.4, chunks: .1, fall: 1, hang: 1.3, landing: 2.5 },
    tracks: { groove: '#e0cb9a', tread: '#c0ab80' }
  },
  concrete: {
    fill: '#727a78', layers: ['#89918d', '#606866'], detail: '#4d565466',
    edge: '#3f4d4b', surface: '#9aa49e', vegetation: null,
    spray: ['#626b69','#858e8a','#aeb5ad'],
    roost: HARD_ROOST
  },
  stone: {
    fill: '#8b8982', layers: ['#a7a49a', '#6b6964'], detail: '#3b3a37cc', pattern: 'stone',
    edge: '#403e3a', surface: '#b3afa3', vegetation: null,
    spray: ['#75736d','#9a978e','#bfbbb0'],
    roost: HARD_ROOST
  },
  sandstone: {
    fill: '#e3c799', layers: ['#f3dfb8', '#c8a673'], detail: '#8f6d4399', pattern: 'blocks',
    edge: '#76583a', surface: '#f0dcb2', vegetation: null,
    spray: ['#b8935f','#d6b685','#f0dcb2'],
    roost: HARD_ROOST
  },
  redrock: {
    fill: '#c7744a', layers: ['#d98c62', '#a95d3b'], detail: '#7a3c2499',
    edge: '#6a3324', surface: '#e3a273', vegetation: null,
    spray: ['#a95d3b','#c7744a','#e3a273'],
    roost: HARD_ROOST
  },
  rock: {
    fill: '#777a7c', layers: ['#a3a5a2', '#53575d'], detail: '#363a40dd', pattern: 'rock',
    edge: '#33373c', surface: '#b0b1ab', vegetation: null,
    spray: ['#53575d','#777a7c','#a3a5a2'],
    roost: HARD_ROOST
  },
  snow: {
    fill: '#aebbc0', layers: ['#cbd5d6', '#929fa5'], detail: '#74838a55',
    edge: '#687a7e', surface: '#eef3ed', vegetation: null,
    spray: ['#d8e2df','#edf2eb','#aebcc0'],
    roost: { amount: 2.6, lift: 1.3, reach: 1.1, chunks: .5, fall: .33, hang: 2, landing: 2.5 },
    tracks: { groove: '#cbd4d4', tread: '#b2bdbb' }
  },
  brick: {
    fill: '#8d493d', layers: ['#a65a49', '#71392f'], detail: '#492b29aa', pattern: 'brick', mortar: '#4e2e2a99',
    edge: '#433534', surface: '#bd7961', vegetation: null,
    spray: ['#754239','#9a5748','#bd7961'],
    roost: HARD_ROOST
  },
  yellowbrick: {
    fill: '#c39264', layers: ['#d8ab7c', '#a27448'], detail: '#77512f99', pattern: 'brick', mortar: '#77512f99',
    edge: '#5a3d28', surface: '#ecca9c', vegetation: null,
    spray: ['#a27448','#c39264','#d8ab7c'],
    roost: HARD_ROOST
  },
  glazed: {
    fill: '#3c80e0', layers: ['#72b0f5', '#2c62b4'], detail: '#1c3f80bb', pattern: 'tiles',
    edge: '#1a2f57', surface: '#dca945', vegetation: null,
    spray: ['#2c62b4','#3c80e0','#72b0f5'],
    roost: HARD_ROOST
  },
  wood: {
    fill: '#9a6a40', layers: ['#b4824f', '#78502f'], detail: '#3e261699', pattern: 'wood',
    edge: '#4a2f1d', surface: '#c39360', vegetation: null,
    spray: ['#7c5434','#a87a4b','#d2ad7c'],
    roost: HARD_ROOST
  },
  bark: {
    fill: '#6f5140', layers: ['#8d6a52', '#4f3930'], detail: '#241713dd', pattern: 'bark',
    edge: '#33241d', surface: '#d0a26c', vegetation: null,
    spray: ['#4f3930','#8d6a52','#d2ad7c'],
    roost: HARD_ROOST
  },
  hay: {
    fill: '#dcae58', layers: ['#f2cf80', '#b58539'], detail: '#8a602acc', pattern: 'straw',
    edge: '#6e4c25', surface: '#f7dd97', vegetation: '#e3b962',
    spray: ['#b58539','#dcae58','#f7dd97'],
    roost: { amount: 1.6, lift: 1.3, reach: 1, chunks: .3, fall: .5, hang: 1.8, landing: 2 }
  },
  copper: {
    fill: '#4f9a7c', layers: ['#7cc2a0', '#36735f'], detail: '#2b5d4ecc', pattern: 'sheet',
    edge: '#234a40', surface: '#93d1b0', vegetation: null,
    spray: ['#36735f','#4f9a7c','#93d1b0'],
    roost: HARD_ROOST
  },
  steel: {
    fill: '#6d8590', layers: ['#9db3ba', '#4a606c'], detail: '#2c3d47dd', pattern: 'plates',
    rust: '#925e42a6',
    edge: '#263640', surface: '#b4c6ca', vegetation: null,
    spray: ['#4a606c','#6d8590','#b4c6ca'],
    roost: HARD_ROOST
  },
  rooftile: {
    fill: '#b9583a', layers: ['#d98058', '#8a3d2a'], detail: '#5a2419dd', pattern: 'pantile',
    edge: '#4d2219', surface: '#e39a6e', vegetation: null,
    spray: ['#8a3d2a','#b9583a','#d98058'],
    roost: HARD_ROOST
  },
  plaster: {
    fill: '#e2ae62', layers: ['#eec383', '#c98f49'], detail: '#a8733888', pattern: 'plaster',
    edge: '#7d5530', surface: '#f3d6a0', vegetation: null,
    spray: ['#c98f49','#e2ae62','#f3d6a0'],
    roost: HARD_ROOST
  },
  'plaster-white': {
    fill: '#ded8c8', layers: ['#efeadd', '#beb7a5'], detail: '#968f7e77', pattern: 'plaster',
    edge: '#6f6a5e', surface: '#fbf8ee', vegetation: null,
    spray: ['#beb7a5','#ded8c8','#efeadd'],
    roost: HARD_ROOST
  },
  'plaster-red': {
    fill: '#c4473a', layers: ['#d9695a', '#9c342c'], detail: '#7a282488', pattern: 'plaster',
    edge: '#5c221e', surface: '#ec9a86', vegetation: null,
    spray: ['#9c342c','#c4473a','#d9695a'],
    roost: HARD_ROOST
  },
  'plaster-blue': {
    fill: '#5b8fb0', layers: ['#82b0ca', '#437391'], detail: '#2f587088', pattern: 'plaster',
    edge: '#2b4c60', surface: '#b5d6e4', vegetation: null,
    spray: ['#437391','#5b8fb0','#82b0ca'],
    roost: HARD_ROOST
  },
  timber: {
    fill: '#ded8c8', layers: ['#efeadd', '#beb7a5'], detail: '#968f7e77', pattern: 'timber',
    // The frame's beams, from their shaded side to their lit one.
    beams: ['#4a2f1d', '#7a4f2d', '#a06c41'],
    edge: '#4a2f1d', surface: '#c39360', vegetation: null,
    spray: ['#beb7a5','#ded8c8','#efeadd'],
    roost: HARD_ROOST
  },
  basalt: {
    fill: '#54525e', layers: ['#7b7986', '#383641'], detail: '#1d1b24e6', pattern: 'columns',
    edge: '#24222b', surface: '#a3a0aa', vegetation: null,
    spray: ['#383641','#54525e','#7b7986'],
    roost: HARD_ROOST
  },
  ash: {
    fill: '#4d464c', layers: ['#665d62', '#393338'], detail: '#2b262b77',
    edge: '#2a252a', surface: '#7f757a', vegetation: null,
    spray: ['#4d464c','#665d62','#8b8085'],
    roost: { amount: 3, lift: 1.7, reach: 1.4, chunks: .1, fall: .9, hang: 1.5, landing: 2.5 },
    tracks: { groove: '#6c6368', tread: '#575056' }
  },
  glass: {
    fill: '#9fcfd3', layers: ['#c4e6e6', '#82b6bd'], detail: '#ffffff99', pattern: 'glass',
    edge: '#4f8790', surface: '#d9f1ee', vegetation: null,
    // See-through: the body lets this much of itself show, its rims and glints more.
    alpha: .35, rimAlpha: .85,
    spray: ['#d9f1ee','#b4dcdc','#ffffff'],
    roost: HARD_ROOST
  }
};
