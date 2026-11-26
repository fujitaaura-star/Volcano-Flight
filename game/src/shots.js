// The screenshot scenes behind ?shot=start|play|land|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot, so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { EVENT_CRASHED, EVENT_DELIVERED, EVENT_LANDED, EVENT_RING } from './plane.js';
import { RUNWAY, STEP, VOLCANO } from './config.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
/** Smallest signed angle from `a` to `b`, in (-PI, PI]. */
function angleTo(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Steer toward a point at a target speed: bank into the heading error,
 * pitch for the altitude error, throttle for the speed error.
 */
function steerTo(plane, tx, ty, tz, targetSpeed, flaps) {
  const s = plane.state;
  const wantHeading = Math.atan2(tx - s.x, -(tz - s.z));
  const headErr = angleTo(s.heading, wantHeading);
  const altErr = ty - s.y;
  // Climb hard when well below the target: the island rises fast north of
  // the runway, and a gentle climb flies straight into the hillside.
  let throttle = clamp(0.5 + (targetSpeed - s.speed) * 0.03, 0.15, 1);
  if (altErr > 30) throttle = Math.max(throttle, 0.9);
  // Slow down for a big heading change: a slower turn is a tighter turn,
  // and a wide arc around the volcano is what kills the autopilot.
  if (Math.abs(headErr) > 0.6) targetSpeed = Math.min(targetSpeed, 32);
  let pitch = clamp(altErr * 0.02, -0.6, 0.7);
  // Never dive while banked hard: a steep turn plus a dive over rising
  // ground is how the autopilot spiralled into the volcano's flank.
  const roll = clamp(headErr * 1.1, -1.0, 1.0);
  if (Math.abs(roll) > 0.7) pitch = Math.max(pitch, -0.1);
  return {
    pitch,
    roll,
    throttle,
    flaps,
    brakes: false,
    avoid: true,
  };
}

/**
 * Steer along a ring course by following the line into each ring, not by
 * chasing the ring's centre: a point-chaser falls into a steady orbit
 * around the ring at its own turn radius and never flies through it.
 * The target is a carrot 80 m past the ring on the course line, so the
 * aeroplane arrives along the line and through the middle of the ring.
 * Cruise at 40, slow to 32 with flap when the next leg turns sharply.
 */
function courseCtl(p, missions) {
  const course = missions.currentCourse();
  if (!course) return null;
  const ring = course.rings[course.next];
  if (!ring) return null;
  const st = p.state;
  // The first ring of a course starts a long transit from wherever the last
  // course ended. If that transit would cross the volcano's skirts, route
  // around them at a safe height first: the straight line from the end of
  // Crater Loop to Lakeside Run crosses ground that rises faster than the
  // aeroplane can climb, and the autopilot flew straight into it.
  if (course.next === 0) {
    const ax = st.x;
    const az = st.z;
    const bx = ring.x;
    const bz = ring.z;
    const abx = bx - ax;
    const abz = bz - az;
    const ab2 = abx * abx + abz * abz;
    const t = ab2 > 0 ? clamp(((VOLCANO.x - ax) * abx + (VOLCANO.z - az) * abz) / ab2, 0, 1) : 0;
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const dVolcano = Math.hypot(cx - VOLCANO.x, cz - VOLCANO.z);
    if (dVolcano < 380) {
      const away = Math.hypot(cx - VOLCANO.x, cz - VOLCANO.z) || 1;
      const wx = cx + ((cx - VOLCANO.x) / away) * (380 - dVolcano + 80);
      const wz = cz + ((cz - VOLCANO.z) / away) * (380 - dVolcano + 80);
      const wy = Math.max(ring.y, 240);
      if (Math.hypot(wx - st.x, wz - st.z) > 150) {
        return steerTo(p, wx, wy, wz, 40, 0);
      }
    }
  }
  const prev = course.next > 0 ? course.rings[course.next - 1] : { x: 0, y: ring.y, z: 1040 };
  const dx = ring.x - prev.x;
  const dy = ring.y - prev.y;
  const dz = ring.z - prev.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;
  // Closest point on the leg, then a carrot 80 m past the ring on the
  // course line, so the aeroplane arrives along the line and through the
  // middle of the ring. A carrot much further ahead converges too slowly
  // (the aeroplane flies off parallel to the leg); a carrot at the ring
  // itself is orbited at the turn radius and never flown through.
  let t = ((st.x - prev.x) * ux + (st.y - prev.y) * uy + (st.z - prev.z) * uz) / len;
  const tClamped = clamp(t, 0, 1);
  const cx = prev.x + ux * len * tClamped;
  const cy = prev.y + uy * len * tClamped;
  const cz = prev.z + uz * len * tClamped;
  const distToRing = Math.hypot(ring.x - st.x, ring.y - st.y, ring.z - st.z);
  // Go-around: if this ring has resisted for 25 s, or the aeroplane has
  // flown 200 m past it, stop chasing and re-approach head-on from 300 m
  // back along the leg, 40 m higher. Head-on approaches always work; the
  // orbit only ever starts from a bad angle.
  if (course._ring !== course.next) {
    course._ring = course.next;
    course._since = st.time;
    course._goAround = false;
  }
  if (!course._goAround && (st.time - course._since > 25 || (t >= 1 && distToRing > 200))) {
    course._goAround = true;
  }
  if (course._goAround) {
    const back = { x: ring.x - ux * 300, y: ring.y + 40, z: ring.z - uz * 300 };
    if (Math.hypot(back.x - st.x, back.y - st.y, back.z - st.z) < 90) {
      course._goAround = false;
      course._since = st.time;
    } else {
      return steerTo(p, back.x, back.y, back.z, 36, 0);
    }
  }
  const target = { x: cx + ux * 80, y: cy + uy * 80, z: cz + uz * 80 };
  let speed = 36;
  const next = course.rings[course.next + 1];
  if (next) {
    const turn = Math.acos(
      clamp((ux * (next.x - ring.x) + uz * (next.z - ring.z)) / (Math.hypot(next.x - ring.x, next.z - ring.z) || 1), -1, 1),
    );
    if (turn > 0.8 && distToRing < 250) speed = 32;
  }
  // Slow near the ring: a slower turn is a tighter turn, and the ring is
  // only 26 m wide to the aeroplane's nose.
  if (distToRing < 220) speed = Math.min(speed, 30);
  const headErr = angleTo(st.heading, Math.atan2(target.x - st.x, -(target.z - st.z)));
  if (Math.abs(headErr) > 0.6) speed = Math.min(speed, 32);
  const flaps = st.speed > speed + 6 ? 2 : speed < 34 ? 1 : 0;
  return steerTo(p, target.x, target.y, target.z, speed, flaps);
}

/**
 * Fly the final approach to Runway 36. The glide path reaches touchdown
 * height at the numbers (z = 950, in the first third of the strip), so the
 * aeroplane stops near the southern half and the chase camera behind it
 * looks north along the runway to the volcano — touching down at the old
 * aim (z = 720) rolled it to the far north end, where the camera faced
 * the green valley wall above the strip. The aim point is always 200 m
 * ahead on the extended centreline, so the cross-track error — the wind
 * pushes the aeroplane east the whole way down — is corrected hard and
 * early instead of at the threshold. Passing the numbers never turns the
 * aeroplane around: it keeps flying straight down the strip until the
 * wheels touch. The flare only fires when the ground is a few metres
 * below the wheels.
 */
function landCtl(p, groundHeight) {
  const st = p.state;
  if (st.landed || st.crashed) return null;
  // Reposition first: the glide path below only works from final — south
  // of the runway, near the centreline, heading north, at a sane
  // altitude. Coming home from the coast the aeroplane is NORTH of the
  // strip; flying the glide path from there dives it straight into the
  // hills north of the runway. So fly to the final-approach fix (1500 m
  // south of the threshold, at 180 m), turn onto the runway heading there,
  // and only then run the glide path. Two guards: the test is deliberately
  // loose, and once the aeroplane is low over the strip it is committed
  // to land — a go-around must never trigger from the flare.
  const headingErr = Math.abs(angleTo(RUNWAY.heading, st.heading));
  const committed =
    st.y < 40 && Math.abs(st.x - RUNWAY.x) < 100 && st.z > RUNWAY.z - 350 && st.z < RUNWAY.z + 400;
  const onFinal =
    committed ||
    (st.z > RUNWAY.z - 200 && Math.abs(st.x - RUNWAY.x) < 250 && st.y < 300 && headingErr < 1.0);
  if (!onFinal) {
    const fix = { x: RUNWAY.x, y: 180, z: RUNWAY.z + 1500 };
    const distToFix = Math.hypot(fix.x - st.x, fix.z - st.z);
    if (distToFix > 150) {
      const ctl = steerTo(p, fix.x, fix.y, fix.z, 40, 0);
      ctl.avoid = true;
      return ctl;
    }
    // Close to the fix but not yet heading north: turn onto the runway
    // heading here, instead of starting the descent while facing south.
    if (headingErr >= 1.0) {
      return steerTo(p, RUNWAY.x, fix.y, RUNWAY.z + 1200, 32, 0);
    }
  }
  const aimZ = st.z - 200;
  const targetAlt = RUNWAY.elevation + 1.6 + Math.max(0, st.z - 950) * 0.055;
  const ctl = steerTo(p, RUNWAY.x, targetAlt, aimZ, 32, 2);
  ctl.avoid = false;
  const clearance = st.y - groundHeight(st.x, st.z);
  if (clearance < 8) {
    // Hold speed through the flare: thrust near drag keeps lift up, so
    // the aeroplane settles instead of floating down the strip losing
    // speed until the lift fades and it drops in with a thump.
    ctl.pitch = 0.05;
    ctl.throttle = 0.3;
  }
  if (st.onGround) ctl.brakes = true;
  return ctl;
}

/** Run the simulation forward, steering with `pilot`, up to `maxSeconds`. */
function fly(plane, missions, maxSeconds, pilot, groundHeight) {
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    let ctl = pilot(plane, missions);
    if (ctl === null) break;
    // Terrain escape: it fires only when the ground is close AND rising
    // ahead — a low clearance alone is normal on this course (the rings
    // sit ~55 m above the ground), and a hard switch at 70 m made the
    // autopilot porpoise between climbing and diving while the roll kept
    // flipping sign. The escape blends in smoothly instead, and turns
    // toward the lower ground ahead.
    // Landing pilots opt out with avoid: false — they mean to be near it.
    if (groundHeight && ctl.avoid !== false && !plane.state.onGround) {
      const st = plane.state;
      const gNow = groundHeight(st.x, st.z);
      const clearance = st.y - gNow;
      if (clearance < 40) {
        const fx = Math.sin(st.heading);
        const fz = -Math.cos(st.heading);
        const gAhead = groundHeight(st.x + fx * 80, st.z + fz * 80);
        if (gAhead > gNow + 10) {
          const w = clamp((40 - clearance) / 25, 0, 1);
          const lx = fz;
          const lz = -fx;
          const gLeft = groundHeight(st.x + fx * 60 + lx * 50, st.z + fz * 60 + lz * 50);
          const gRight = groundHeight(st.x + fx * 60 - lx * 50, st.z + fz * 60 - lz * 50);
          const escapeRoll = gLeft < gRight ? -0.9 : 0.9;
          ctl = {
            ...ctl,
            pitch: Math.max(ctl.pitch, 0.6 * w + ctl.pitch * (1 - w)),
            throttle: Math.max(ctl.throttle, 0.95 * w + ctl.throttle * (1 - w)),
            roll: ctl.roll * (1 - w * 0.7) + escapeRoll * w * 0.7,
          };
        }
      }
    }
    const events = plane.step(STEP, ctl, missions.courses);
    // Debug hook, used by the Node play-test only: a function on the
    // global object, when set, sees every simulated step.
    if (typeof globalThis.__shotTrace === 'function') globalThis.__shotTrace(plane.state, missions.state, ctl, events);
    if (events & EVENT_RING) missions.onRing();
    if (events & EVENT_DELIVERED) missions.onDelivery();
    if (events & EVENT_LANDED) {
      missions.onLanding(plane.state.landingScore);
      break;
    }
    if (events & EVENT_CRASHED) break;
  }
}

/**
 * Set `plane` and `missions` to the named scene (start, play, land or end)
 * and return the screen to draw over it.
 */
export function stageShot(name, plane, missions, worldOrGround) {
  // The fourth argument is the world's ground function, or the world
  // itself (main.js passes the world; the Node test passes the function).
  const groundHeight =
    typeof worldOrGround === 'function' ? worldOrGround : worldOrGround && worldOrGround.groundHeight;
  const s = plane.state;
  if (name === 'play') {
    // Take off, then thread the first course's rings.
    missions.reset();
    plane.reset();
    let airborne = false;
    fly(plane, missions, 150, (p) => {
      const st = p.state;
      if (!airborne) {
        if (!st.onGround) airborne = true;
        return { pitch: st.speed > 28 ? 0.85 : 0, roll: 0, throttle: 1, flaps: 0, brakes: false };
      }
      return courseCtl(p, missions);
    }, groundHeight);
    return { screen: 'play' };
  }
  if (name === 'land') {
    // Fly the first course (Crater Loop: 8 rings, 1 delivery) and then
    // land, so the frame shows a run in progress — rings on the board —
    // instead of a bare landing with 0/24. Same controllers as the full
    // run, cut short after the first delivery; landCtl repositions to
    // the final-approach fix from wherever the course ends.
    missions.reset();
    plane.reset();
    let airborne = false;
    fly(plane, missions, 420, (p, m) => {
      const st = p.state;
      if (st.landed || st.crashed) return null;
      if (m.state.deliveries >= 1) return landCtl(p, groundHeight);
      if (!airborne) {
        if (!st.onGround) airborne = true;
        return { pitch: st.speed > 28 ? 0.85 : 0, roll: 0, throttle: 1, flaps: 0, brakes: false };
      }
      return courseCtl(p, m);
    }, groundHeight);
    return { screen: s.landed || s.crashed ? 'over' : 'play' };
  }
  if (name === 'end') {
    // The whole run: all three deliveries, then home to land.
    missions.reset();
    plane.reset();
    let airborne = false;
    let finalApproach = false;
    fly(plane, missions, 600, (p, m) => {
      const st = p.state;
      if (st.landed || st.crashed) return null;
      if (m.state.returning) {
        // Home first, land second: landCtl is a final-approach controller
        // and dives for the numbers from wherever it is called. From the
        // west end of Coast Courier that dive crosses the volcano's
        // northern hills at 9 m. So fly to the final gate first — 150 m
        // over the threshold extension, 1,500 m out — and only then hand
        // over to the approach. The handover latches: landCtl turns the
        // aeroplane north, which drops it below the gate line, and a
        // live re-check would yo-yo between the two controllers forever.
        if (!finalApproach && st.z > RUNWAY.z + 1100 && Math.abs(st.x) < 100) finalApproach = true;
        if (finalApproach) return landCtl(p, groundHeight);
        return steerTo(p, RUNWAY.x, 150, RUNWAY.z + 1500, 36, 0);
      }
      if (!airborne) {
        if (!st.onGround) airborne = true;
        return { pitch: st.speed > 28 ? 0.85 : 0, roll: 0, throttle: 1, flaps: 0, brakes: false };
      }
      return courseCtl(p, m);
    }, groundHeight);
    return { screen: 'over' };
  }
  // start: the title screen over the island at golden hour, the aeroplane
  // parked on the runway and the camera orbiting it.
  missions.reset();
  plane.reset();
  for (let i = 0; i < 5 / STEP; i += 1) plane.step(STEP, { pitch: 0, roll: 0, throttle: 0, flaps: 0, brakes: true }, missions.courses);
  return { screen: 'title' };
}
