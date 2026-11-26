// The courier run: three deliveries, one per ring course, then home to land.
// The player always sees the next thing to do; the score is rings, the
// deliveries and the landing, in that order.
import { COURSES, RING, SCORE } from './config.js';

export function createMissions(world) {
  const courses = world.rings.map((course) => ({
    id: course.id,
    name: course.name,
    delivery: course.delivery,
    detail: course.detail,
    rings: course.rings.map((r) => ({ ...r, r: world.ringRadius })),
    next: 0,
    active: false,
    done: false,
  }));
  courses[0].active = true;

  const state = {
    score: 0,
    ringsHit: 0,
    ringsTotal: courses.reduce((n, c) => n + c.rings.length, 0),
    deliveries: 0,
    /** 0..2 while flying courses, 3 once every delivery is done. */
    courseIndex: 0,
    /** True once all three deliveries are done: the job is to land. */
    returning: false,
    /** True once the aeroplane is down and the run is scored. */
    complete: false,
    landingScore: null,
    startedAt: null,
    elapsed: 0,
  };

  /** The course being flown now, or null once every delivery is done. */
  function currentCourse() {
    return state.returning ? null : courses[state.courseIndex];
  }

  /** One line telling the player what to do next. */
  function objective() {
    if (state.complete) return 'Run complete — welcome home.';
    if (state.returning) return 'All deliveries done — land on Runway 36.';
    const course = currentCourse();
    return `${course.delivery} — rings ${course.next}/${course.rings.length}. Follow the amber rings.`;
  }

  /** Score one ring: points now, and the next ring lights up. */
  function onRing() {
    state.score += SCORE.ring;
    state.ringsHit += 1;
  }

  /** A course is finished: the delivery is made and the next course opens. */
  function onDelivery() {
    state.score += SCORE.delivery;
    state.deliveries += 1;
    state.courseIndex += 1;
    if (state.courseIndex >= courses.length) {
      state.returning = true;
    } else {
      courses[state.courseIndex].active = true;
    }
  }

  /** The landing is scored: touchdown quality joins the run total. */
  function onLanding(landingScore) {
    state.landingScore = landingScore;
    state.score += landingScore * SCORE.landingPerPoint;
    state.complete = true;
  }

  /** Reset every course and the score for a fresh run. */
  function reset() {
    for (const course of courses) {
      course.next = 0;
      course.active = false;
      course.done = false;
      for (const ring of course.rings) ring.passed = false;
    }
    courses[0].active = true;
    state.score = 0;
    state.ringsHit = 0;
    state.deliveries = 0;
    state.courseIndex = 0;
    state.returning = false;
    state.complete = false;
    state.landingScore = null;
    state.startedAt = null;
    state.elapsed = 0;
  }

  return { courses, state, currentCourse, objective, onRing, onDelivery, onLanding, reset };
}
