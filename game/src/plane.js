// The aeroplane: an arcade flight model that still feels weighty. Speed
// comes from the throttle, lift comes from speed, a bank turns the nose, and
// below the stall speed the nose drops and the controls go mushy. Flaps buy
// lift at the cost of drag; brakes only bite on the ground.
import { LANDING, PLANE, RUNWAY, WIND } from './config.js';

const DEG = Math.PI / 180;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
/** Smallest signed angle from `a` to `b`, in (-PI, PI]. */
function angleTo(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_LANDED = 2;
export const EVENT_CRASHED = 4;
export const EVENT_DELIVERED = 8;

/**
 * A fresh aeroplane, parked at the runway threshold, engine idling.
 * `groundHeight` is the world's ground function, passed in so this module
 * never imports the world.
 */
export function createPlane(groundHeight) {
  const state = {
    x: RUNWAY.x,
    y: RUNWAY.elevation + 1.6,
    z: RUNWAY.z + RUNWAY.length / 2 - 30,
    heading: RUNWAY.heading,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    flaps: 0,
    brakes: false,
    onGround: true,
    fuel: 100,
    crashed: false,
    landed: false,
    /** The landing verdict, once it touches down. */
    landingScore: null,
    /** Vertical speed at the last touchdown, m/s. */
    sinkRate: 0,
    time: 0,
    /** Gust phase, so the wind is the same every seeded run. */
    gustPhase: 0,
  };

  /** Wind at the aeroplane's position and time, as {x, z} in m/s. */
  function windAt(t) {
    const gust = Math.sin(t * WIND.gustRate * Math.PI * 2 + state.gustPhase) * WIND.gust;
    const speed = Math.max(0, WIND.speed + gust);
    return { x: Math.sin(WIND.direction) * speed, z: -Math.cos(WIND.direction) * speed };
  }

  function stallSpeed() {
    return PLANE.stall[state.flaps];
  }

  /**
   * One fixed step. `ctl` is { pitch, roll, throttle, flaps, brakes } with
   * pitch/roll in [-1, 1]; `groundHeight` is passed at construction.
   * Returns an event bitmask.
   */
  function step(dt, ctl, courses) {
    if (state.crashed || state.landed) return EVENT_NONE;
    state.time += dt;
    const stalled = state.speed < stallSpeed();

    // --- Controls ease toward what the stick asks for. ---
    const authority = state.onGround ? 1 : stalled ? 0.35 : 1;
    const targetPitch = clamp(ctl.pitch, -1, 1) * 0.42 * authority;
    const targetRoll = clamp(ctl.roll, -1, 1) * PLANE.maxBank * authority;
    state.pitch += (targetPitch - state.pitch) * Math.min(1, PLANE.pitchRate * dt * 2.4);
    state.roll += (targetRoll - state.roll) * Math.min(1, PLANE.rollRate * dt * 2.4);

    // --- Throttle, flaps, brakes. ---
    state.throttle = clamp(ctl.throttle, 0, 1);
    state.flaps = ctl.flaps | 0;
    state.brakes = !!ctl.brakes;
    if (state.throttle > 0.02) state.fuel = Math.max(0, state.fuel - PLANE.fuelBurn * state.throttle * dt);
    const thrust = state.fuel <= 0 ? 0 : state.throttle * PLANE.thrust * (1 - state.speed / (PLANE.maxSpeed * 1.15));

    // --- Drag, then speed along the flight path. ---
    let drag = PLANE.dragBase * state.speed * state.speed;
    drag += PLANE.dragFlap * state.flaps * state.speed * state.speed;
    if (state.brakes) drag += PLANE.dragBrake * state.speed * state.speed;
    if (state.onGround) drag += PLANE.dragGround * state.speed * state.speed;
    state.speed = Math.max(0, state.speed + (thrust - drag - 9.81 * Math.sin(state.pitch) * 0.14) * dt);

    // --- Turning: a bank turns the nose, faster when slow. A positive roll
    // (right wing down) turns right: the heading grows clockwise. ---
    const turnRate = state.speed > 4 ? (Math.tan(state.roll) * 9.81) / Math.max(state.speed, 12) : 0;
    state.heading += turnRate * dt;

    // --- Climb and sink: lift grows with speed squared. ---
    const lift = clamp((state.speed / 38) * (state.speed / 38), 0, 1.7);
    let vy = state.speed * Math.sin(state.pitch) * (0.25 + 0.75 * lift);
    if (!state.onGround) {
      vy -= (1 - lift) * 5;
      if (stalled) vy -= 4;
    }

    // --- Move, with the wind pushing the ground track. ---
    const wind = windAt(state.time);
    const fx = Math.sin(state.heading);
    const fz = -Math.cos(state.heading);
    state.x += (fx * state.speed * Math.cos(state.pitch) + wind.x * 0.25) * dt;
    state.z += (fz * state.speed * Math.cos(state.pitch) + wind.z * 0.25) * dt;
    state.y += vy * dt;

    // --- Ground: roll, rotate, touch down. ---
    const ground = groundHeight(state.x, state.z);
    let events = EVENT_NONE;
    if (state.onGround) {
      state.y = ground + 1.6;
      if (state.speed >= PLANE.rotateSpeed && state.pitch > 0.06 && state.fuel > 0) {
        state.onGround = false;
        state.y = ground + 1.8;
      }
    } else if (state.y <= ground + 1.6) {
      state.sinkRate = -vy;
      state.y = ground + 1.6;
      events |= touchDown(courses);
    }

    // --- Terrain and water. ---
    if (!state.onGround && !state.crashed && !state.landed) {
      const clearance = state.y - ground;
      if (clearance < 1.2) {
        // Soft kiss on the runway strip is a landing; anywhere else is a crash.
        if (onRunway(state.x, state.z) && state.sinkRate < 8) events |= touchDown(courses);
        else {
          state.crashed = true;
          events |= EVENT_CRASHED;
        }
      } else if (state.y < 0.6 && ground < 0.5) {
        state.crashed = true;
        events |= EVENT_CRASHED;
      }
    }

    // --- Rings: crossing the ring's plane inside its circle scores. ---
    if (!state.crashed && !state.landed && courses) {
      for (const course of courses) {
        if (!course.active) continue;
        const ring = course.rings[course.next];
        if (!ring) continue;
        const dx = state.x - ring.x;
        const dy = state.y - ring.y;
        const dz = state.z - ring.z;
        if (dx * dx + dy * dy + dz * dz < (ring.r + 4) * (ring.r + 4)) {
          ring.passed = true;
          course.next += 1;
          events |= EVENT_RING;
          if (course.next >= course.rings.length) {
            course.done = true;
            course.active = false;
            events |= EVENT_DELIVERED;
          }
        }
      }
    }
    return events;
  }

  /** Is (x, z) over the runway strip? */
  function onRunway(x, z) {
    return Math.abs(x - RUNWAY.x) < RUNWAY.width / 2 + 4 && Math.abs(z - RUNWAY.z) < RUNWAY.length / 2 + 10;
  }

  /** Grade a touchdown and either land or crash. Returns event bits. */
  function touchDown(courses) {
    void courses;
    const sinkScore = clamp(1 - Math.max(0, state.sinkRate - 0.8) / (LANDING.maxSink - 0.8), 0, 1);
    const bankScore = clamp(1 - Math.abs(state.roll) / (LANDING.maxBankDeg * DEG), 0, 1);
    const headErr = Math.abs(angleTo(RUNWAY.heading, state.heading));
    const headScore = clamp(1 - headErr / (LANDING.maxHeadingDeg * DEG), 0, 1);
    const offset = Math.abs(state.x - RUNWAY.x);
    const lineScore = clamp(1 - Math.max(0, offset - 4) / (LANDING.maxOffset - 4), 0, 1);
    const speedOk = state.speed >= LANDING.minSpeed && state.speed <= LANDING.maxSpeed;
    const onStrip = onRunway(state.x, state.z);
    const ok =
      onStrip && speedOk && state.sinkRate < LANDING.maxSink && Math.abs(state.roll) < LANDING.maxBankDeg * DEG && headErr < LANDING.maxHeadingDeg * DEG;
    if (ok) {
      state.landed = true;
      state.onGround = true;
      state.landingScore = Math.round((sinkScore * 0.4 + bankScore * 0.2 + headScore * 0.2 + lineScore * 0.2) * 100);
      state.speed = Math.max(0, state.speed - 6);
      return EVENT_LANDED;
    }
    state.crashed = true;
    return EVENT_CRASHED;
  }

  /** Reset to the runway threshold, keeping nothing from the last flight. */
  function reset() {
    state.x = RUNWAY.x;
    state.y = RUNWAY.elevation + 1.6;
    state.z = RUNWAY.z + RUNWAY.length / 2 - 30;
    state.heading = RUNWAY.heading;
    state.pitch = 0;
    state.roll = 0;
    state.speed = 0;
    state.throttle = 0;
    state.flaps = 0;
    state.brakes = false;
    state.onGround = true;
    state.fuel = 100;
    state.crashed = false;
    state.landed = false;
    state.landingScore = null;
    state.sinkRate = 0;
    state.time = 0;
  }

  return { state, step, reset, stallSpeed, windAt };
}
