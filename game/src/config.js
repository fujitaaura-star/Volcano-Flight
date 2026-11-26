// Volcano Run — every tuning number and colour in one place.
// Units are metres, seconds and radians inside the simulation; the HUD shows
// knots and feet. Headings are measured clockwise from north (-Z): a heading
// of 0 flies north, PI/2 flies east.

export const STEP = 1 / 60;

export const WORLD = {
  size: 2400,
  half: 1200,
  seaLevel: 0,
  /** Island radius: beyond this the heightfield falls away into the sea. */
  islandRadius: 1080,
};

export const VOLCANO = {
  x: -150,
  z: -450,
  radius: 430,
  height: 380,
  craterRadius: 95,
  craterDepth: 55,
  /** Smoke and lava live at the crater floor. */
  smokeRate: 0.5,
};

export const RUNWAY = {
  /** Centre of the strip, on the flat southern coast. */
  x: 0,
  z: 820,
  heading: 0,
  length: 500,
  width: 26,
  elevation: 8,
};

/** The three ring courses. Each ring sits above the terrain by `clear`.
 * The loops are wide, convex ovals with gentle turns: a ring course is a
 * road, and a road that doubles back on itself or threads a ridge is not
 * a road a human — or an autopilot — can fly. */
export const COURSES = [
  {
    id: 'crater',
    name: 'Crater Loop',
    delivery: 'Postcard 1 — Crater Overlook',
    detail: 'Eight rings around the smoking volcano.',
    clear: 70,
    points: [
      [-150, 20], [182, -118], [320, -450], [182, -782],
      [-150, -920], [-482, -782], [-620, -450], [-482, -118],
    ],
  },
  {
    id: 'lakeside',
    name: 'Lakeside Run',
    delivery: 'Parcel 2 — Lakeside Hut',
    detail: 'Low and fast over the lake and the river valley.',
    clear: 60,
    points: [
      [450, 370], [648, 306], [730, 150], [648, -6],
      [450, -70], [252, -6], [170, 150], [252, 306],
    ],
  },
  {
    id: 'coast',
    name: 'Coast Courier',
    delivery: 'Postcard 3 — Beacon Point',
    detail: 'Down the coast to the lighthouse, then home.',
    clear: 60,
    points: [
      [-420, 700], [-700, 420], [-860, 120], [-820, -220],
      [-700, -480], [-560, -680], [-350, -100], [-120, 180],
    ],
  },
];

export const PLANE = {
  /** Full-throttle acceleration at standstill, m/s^2. */
  thrust: 5.5,
  /** Speed where the propeller stops pulling, m/s. */
  maxSpeed: 95,
  /** Stall speed by flap setting (0, 1, 2), m/s. */
  stall: [28, 24, 20],
  /** Rotation speed on the runway, m/s. */
  rotateSpeed: 30,
  /** Drag coefficients (all multiply speed squared): base, per flap step, brakes, on the ground. */
  dragBase: 0.0005,
  dragFlap: 0.0004,
  dragBrake: 0.003,
  dragGround: 0.0005,
  /** How fast the nose follows the stick, 1/s. */
  pitchRate: 1.5,
  rollRate: 2.6,
  /** Largest bank the autopilot and the stick may ask for, radians. */
  maxBank: 1.05,
  /** Fuel: percent per second at full throttle. */
  fuelBurn: 0.14,
};

export const LANDING = {
  /** Touchdown is a landing when the sink rate is below this, m/s. */
  maxSink: 3.6,
  /** ...the bank is below this, degrees. */
  maxBankDeg: 9,
  /** ...the heading is within this of the runway heading, degrees. */
  maxHeadingDeg: 13,
  /** ...the touchdown is within this of the centreline, metres. */
  maxOffset: 16,
  /** ...and the speed is inside this window, m/s. */
  minSpeed: 21,
  maxSpeed: 48,
};

export const WIND = {
  /** Steady wind from the west, m/s. */
  speed: 6,
  direction: Math.PI / 2,
  /** Gust amplitude, m/s, and how fast gusts come and go, 1/s. */
  gust: 3.5,
  gustRate: 0.11,
};

export const RING = {
  radius: 22,
  tube: 1.7,
  points: 100,
};

export const SCORE = {
  ring: 100,
  delivery: 500,
  /** Landing score (0..100) is worth this many points per point. */
  landingPerPoint: 5,
};

export const PALETTE = {
  skyTop: '#2e4a7a',
  skyHorizon: '#ffb36b',
  sun: '#ffd9a0',
  sea: '#2e6f9e',
  sand: '#e8c98a',
  grass: '#7fae4e',
  grassDry: '#b5a44e',
  rock: '#6f6258',
  ash: '#4a4642',
  lava: '#ff6a1f',
  runway: '#33373d',
  runwayLine: '#f2f0e6',
  planeRed: '#d8402e',
  planeWhite: '#f5f1e6',
  planeCream: '#f2c94c',
  ring: '#ffb020',
  ringDone: '#58d68d',
  hudText: '#eef1f5',
  hudMuted: '#c8ccd4',
  hudAmber: '#ffb020',
  hudDanger: '#ff5a4e',
  panel: 'rgba(12, 16, 24, 0.62)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'volcano-run.best';
