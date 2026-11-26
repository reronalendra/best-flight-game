// Emberwing: Island Run — every tunable number of the game in one place.
// Units are metres, metres per second and degrees unless a name says otherwise.
export const WORLD = {
  size: 4200,
  seaLevel: 0,
  terrainSegments: 150,
  maxHeight: 185,
};

export const PLANE = {
  // Flight envelope.
  maxSpeed: 95,
  cruiseSpeed: 62,
  stallSpeed: 26,
  minSpeed: 14,
  accel: 14,
  // Pitch / roll limits and rates.
  maxPitchDeg: 16,
  maxRollDeg: 55,
  pitchRateDeg: 38,
  rollRateDeg: 85,
  levelRateDeg: 22,
  // How much the nose falls when the wing stops flying.
  stallSink: 26,
  gravity: 9.81,
  // Fuel: full tank lasts about six minutes at full throttle.
  fuelCapacity: 100,
  fuelDrain: 0.30,
  // Landing: gentle enough, slow enough, lined up with the strip.
  landingMaxSink: 6.5,
  landingMaxSpeed: 58,
  landingAlignDeg: 22,
  // Wheels bottom out at local y = -1.74 (wheel centre -1.4, radius 0.34),
  // so the group origin must sit 1.74 m above the ground or the wheels
  // sink 0.34 m into the strip. (Half-width is read per runway from
  // runway.width / 2 in the landing check, not hardcoded here.)
  gearHeight: 1.74,
};

export const RUNWAYS = [
  {
    id: 'home',
    name: 'Coral Field',
    centre: { x: -1150, z: -150 },
    headingDeg: 90,
    length: 640,
    width: 30,
    elevation: 6,
  },
  {
    id: 'palm',
    name: 'Palm Strip',
    // Heading 90 (south): the plane arrives from ring 6 in the north and
    // lands heading south, and departs south over open sea. The old 270
    // forced a 180-degree reversal on short final — two different simple
    // autopilots and the live keyboard driver all failed to land there.
    centre: { x: 1250, z: 150 },
    headingDeg: 90,
    length: 560,
    width: 26,
    elevation: 6,
  },
];

// Rings of the sortie, in the order they are flown. y is altitude above the sea.
export const RINGS = [
  { x: -200, y: 130, z: 150 },
  { x: 280, y: 115, z: -260 },
  { x: 720, y: 95, z: 180 },
  { x: 980, y: 165, z: -420 },
  { x: 1550, y: 150, z: -150 },
  { x: 800, y: 160, z: -1100 },
  { x: 420, y: 150, z: -1150 },
  { x: -120, y: 115, z: -820 },
  { x: -620, y: 135, z: -220 },
  { x: -880, y: 140, z: 120 },
];

export const RING_RADIUS = 20;
export const RING_CATCH = 20;

// Mission chain: take off, fly the first six rings, land at Palm Strip,
// fly the last four rings, land back home.
export const MISSIONS = [
  { id: 'takeoff', title: 'Take off', detail: 'Throttle up and lift off Coral Field' },
  { id: 'rings1', title: 'Ring Run', detail: 'Fly through rings 1–6 over the lagoon' },
  { id: 'land-palm', title: 'Island Hop', detail: 'Land on Palm Strip and refuel' },
  { id: 'rings2', title: 'Sunset Loop', detail: 'Fly through rings 7–10' },
  { id: 'land-home', title: 'Come Home', detail: 'Land back on Coral Field before dark' },
];

export const SCORE = {
  ring: 100,
  landing: 250,
  takeoff: 50,
  timeBonusPerSecond: 2,
  fuelBonusPerUnit: 3,
  damagePenaltyPerPoint: 4,
};

// Golden-hour palette: one warm style for sky, sea, sand and paint.
export const PALETTE = {
  skyTop: 0x2e4d8f,
  skyHorizon: 0xff9a5c,
  skyLow: 0x4a2f3d,
  sun: 0xffd9a0,
  sea: 0x1e6f8f,
  seaDeep: 0x144a66,
  sand: 0xd9b380,
  grass: 0x5d8a4a,
  grassDry: 0x9a8a4a,
  rock: 0x7a6a58,
  runway: 0x3a3f46,
  runwayMark: 0xf2ead8,
  planeCream: 0xf2e3c6,
  planeOrange: 0xe86a2c,
  planeDark: 0x2e3438,
  ring: 0xffb020,
  ringDone: 0x37b268,
};
