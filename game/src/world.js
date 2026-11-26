// The island itself: one height function everything agrees on — the
// terrain mesh, the trees, the rings, the physics and the landing strip all
// read the same ground. Seeded, so the same seed builds the same island.
import { COURSES, RING, RUNWAY, VOLCANO, WORLD } from './config.js';
import { createRandom, makeNoise2D } from './random.js';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function smoothstep(a, b, v) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/**
 * Build the world for `seed`: the ground function, the three ring courses
 * with their heights, and the scatter (trees, clouds, balloons, buildings).
 */
export function createWorld(seed) {
  const rand = createRandom(seed);
  const hills = makeNoise2D(seed + 11);
  const rough = makeNoise2D(seed + 77);

  /** Height of the ground at (x, z), in metres above the sea. */
  function groundHeight(x, z) {
    const distCentre = Math.hypot(x, z);
    // The island rises out of the sea and falls away at the coast.
    const island = smoothstep(WORLD.islandRadius, WORLD.islandRadius * 0.45, distCentre);
    let h = 14 + 95 * island;
    h += hills(x * 0.0016, z * 0.0016) * 55 * island;
    h += rough(x * 0.006, z * 0.006) * 9 * island;
    // The volcano cone, with a crater scooped out of its top.
    const dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
    const cone = Math.max(0, 1 - dv / VOLCANO.radius);
    h += cone * cone * VOLCANO.height;
    const crater = smoothstep(VOLCANO.craterRadius, VOLCANO.craterRadius * 0.35, dv);
    h -= (1 - crater) * VOLCANO.craterDepth;
    // The runway strip is graded flat: fully flat across the strip plus a
    // 10 m shoulder, fading out by 40 m — a wheel on the shoulder must
    // still find flat ground, not the hillside the strip was cut into.
    const along = z - RUNWAY.z;
    const across = x - RUNWAY.x;
    const onStrip =
      smoothstep(RUNWAY.length / 2 + 60, RUNWAY.length / 2 - 40, Math.abs(along)) *
      smoothstep(RUNWAY.width / 2 + 40, RUNWAY.width / 2 + 10, Math.abs(across));
    h = h * (1 - onStrip) + RUNWAY.elevation * onStrip;
    // A departure valley north of the runway: without it the strip ends at
    // the foot of a 70 m wall and no takeoff — human or autopilot — can
    // climb out of it. The valley floor stays clear of the strip itself.
    const valley =
      smoothstep(90, 30, Math.abs(x)) *
      smoothstep(-300, -100, z) *
      smoothstep(640, 560, z) *
      (1 - onStrip);
    h = h * (1 - valley) + 26 * valley;
    return Math.max(h, -6);
  }

  /** Rough slope at (x, z), for placing trees only where it is gentle. */
  function slope(x, z) {
    const e = 4;
    const dx = groundHeight(x + e, z) - groundHeight(x - e, z);
    const dz = groundHeight(x, z + e) - groundHeight(x, z - e);
    return Math.hypot(dx, dz) / (2 * e);
  }

  /** The rings of every course, lifted above the ground they cross. A ring
   * sits above the HIGHEST ground within 120 m of it, not just the ground
   * underneath it — a ring that clears its own patch but not the hill on
   * the approach is a trap, not a target. */
  const rings = COURSES.map((course) => ({
    ...course,
    rings: course.points.map(([x, z], i) => {
      let top = -Infinity;
      for (let gx = -2; gx <= 2; gx += 1) {
        for (let gz = -2; gz <= 2; gz += 1) {
          top = Math.max(top, groundHeight(x + gx * 60, z + gz * 60));
        }
      }
      return {
        x,
        z,
        y: top + course.clear + Math.sin(i * 1.7) * 8,
        passed: false,
      };
    }),
  }));

  /** A tree only where the ground is grassy, gentle and dry. */
  const trees = [];
  for (let tries = 0; tries < 9000 && trees.length < 380; tries += 1) {
    const x = (rand() * 2 - 1) * WORLD.half * 0.96;
    const z = (rand() * 2 - 1) * WORLD.half * 0.96;
    const h = groundHeight(x, z);
    if (h < 4 || h > 150) continue;
    if (slope(x, z) > 0.55) continue;
    if (Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < VOLCANO.radius * 0.9) continue;
    if (Math.abs(x - RUNWAY.x) < 80 && z > -300 && z < RUNWAY.z + RUNWAY.length / 2 + 80) continue;
    trees.push({ x, z, y: h, s: 0.7 + rand() * 0.9, tint: rand() });
  }

  /** Puffy clouds drifting with the wind. */
  const clouds = [];
  for (let i = 0; i < 34; i += 1) {
    clouds.push({
      x: (rand() * 2 - 1) * WORLD.half * 1.15,
      z: (rand() * 2 - 1) * WORLD.half * 1.15,
      y: 210 + rand() * 170,
      s: 26 + rand() * 42,
      drift: 0.6 + rand() * 0.9,
    });
  }

  /** Hot-air balloons bobbing over the island. */
  const balloons = [
    { x: 420, z: -120, y: 190, hue: 0xd8402e },
    { x: -560, z: 320, y: 230, hue: 0x2e6fd8 },
    { x: 120, z: 620, y: 170, hue: 0xf2c94c },
  ];

  /** A little village by the runway, and the lighthouse at Beacon Point. */
  const buildings = [];
  for (let i = 0; i < 7; i += 1) {
    const x = -170 + (i % 4) * 46 + rand() * 14;
    const z = 660 + Math.floor(i / 4) * 52 + rand() * 12;
    buildings.push({ x, z, y: groundHeight(x, z), w: 14 + rand() * 8, h: 9 + rand() * 6, hue: [0xe8b04b, 0x7fae4e, 0xd8d3c4, 0xc96a4b][i % 4] });
  }
  const lighthouse = { x: -860, z: -220, y: groundHeight(-860, -220) };

  /** Where the volcano breathes: crater floor height, for smoke and lava. */
  const craterFloor = groundHeight(VOLCANO.x, VOLCANO.z);

  return {
    seed,
    groundHeight,
    rings,
    trees,
    clouds,
    balloons,
    buildings,
    lighthouse,
    craterFloor,
    ringRadius: RING.radius,
  };
}
