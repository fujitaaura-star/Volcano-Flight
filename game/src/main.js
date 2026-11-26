// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over.
//
// ?seed=N fixes the island. ?shot=start|play|land|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createPlane, EVENT_CRASHED, EVENT_DELIVERED, EVENT_LANDED, EVENT_RING } from './plane.js';
import { createMissions } from './missions.js';
import { ACTION_BRAKES, ACTION_CONFIRM, ACTION_FLAPS, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_VIEW, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const VIEWS = ['chase', 'cockpit', 'cinematic'];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const plane = createPlane(world.groundHeight);
const missions = createMissions(world);
const renderer = createRenderer(canvas, world);
const hud = createHud();
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}
function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();

function runShot(name) {
  const scene = stageShot(name, plane, missions, world);
  if (scene.screen === 'title') hud.showTitle(readBest());
  else if (scene.screen === 'over') {
    const lines = endLines();
    hud.showOver(plane.state.crashed ? 'Crashed' : 'Run Complete', lines);
  } else {
    hud.showHud();
  }
  hud.update(plane.state, missions, 0, plane.state.time, 'chase');
  // The first draw uses dt=1, which snaps the chase camera to the
  // aeroplane in one step: the chase view eases toward its position a
  // little each frame, and two painted frames are not enough for it to
  // travel from where it starts (the origin) — without this the
  // screenshots show the hillside, not the aeroplane. The landed shots
  // (land, end) use chase: it puts the plane large on the runway with
  // the volcano behind it, now that landCtl touches down in the first
  // third of the strip instead of rolling to the far north end.
  renderer.draw(plane.state, missions, name === 'start' ? 'cinematic' : 'chase', plane.state.time, 1);
  let painted = 0;
  function paint() {
    renderer.draw(plane.state, missions, name === 'start' ? 'cinematic' : 'chase', plane.state.time, 1 / 60);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** The score breakdown for the end screen, as plain lines. */
function endLines() {
  const m = missions.state;
  const lines = [
    `Score ${m.score} — rings ${m.ringsHit}/${m.ringsTotal}, deliveries ${m.deliveries}/3.`,
  ];
  if (m.landingScore !== null) lines.push(`Landing ${m.landingScore}/100 — sink, bank, heading and centreline.`);
  if (plane.state.crashed) lines.push('The aeroplane is a write-off. The volcano keeps its postcards.');
  else if (m.deliveries >= 3) lines.push('All three postcards delivered, and the landing stuck. The island salutes you.');
  else if (m.deliveries > 0) lines.push(`Landed with ${m.deliveries}/3 postcards delivered — the rest are still waiting.`);
  else lines.push('Landed safe — but the postcards never left the island.');
  lines.push(`Best run: ${Math.max(readBest(), m.score)} pts.`);
  return lines;
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'title';
  let best = readBest();
  let view = 0;
  let throttle = 0;
  let flaps = 0;
  let brakes = false;
  let accumulator = 0;
  let last = performance.now();
  let prevY = plane.state.y;
  let vspeed = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startRun() {
    plane.reset();
    missions.reset();
    throttle = 0;
    flaps = 0;
    brakes = false;
    accumulator = 0;
    prevY = plane.state.y;
    vspeed = 0;
    screen = 'play';
    hud.showHud();
    audio.ensure();
    announce('Flying. Deliver three postcards, then land on Runway 36.');
  }

  function endRun(crashed) {
    screen = 'over';
    if (missions.state.score > best) {
      best = missions.state.score;
      saveBest(best);
    }
    hud.showOver(crashed ? 'Crashed' : 'Run Complete', endLines());
    announce(crashed ? `Crashed. Score ${missions.state.score}.` : `Run complete. Score ${missions.state.score}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.toggleMute();
    if (actions & ACTION_VIEW && screen === 'play') view = (view + 1) % VIEWS.length;
    if (actions & ACTION_FLAPS && screen === 'play') flaps = (flaps + 1) % 3;
    if (actions & ACTION_BRAKES && screen === 'play') brakes = !brakes;
    if (actions & ACTION_CONFIRM && (screen === 'title' || screen === 'over')) startRun();
    else if (actions & ACTION_RESTART && screen === 'over') startRun();
    else if (actions & ACTION_PAUSE && screen === 'play') {
      screen = 'paused';
      hud.showPause();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'paused') {
      screen = 'play';
      hud.hidePause();
      announce('Flying.');
    }
  }

  function step() {
    if (screen === 'title') {
      // The island idles behind the title: the camera orbits the parked plane.
      return;
    }
    throttle = Math.max(0, Math.min(1, throttle + input.throttleDelta(STEP)));
    const stick = input.stick();
    const events = plane.step(
      STEP,
      { pitch: stick.pitch, roll: stick.roll, throttle, flaps, brakes },
      missions.courses,
    );
    vspeed = (plane.state.y - prevY) / STEP;
    prevY = plane.state.y;
    if (events & EVENT_RING) {
      missions.onRing();
      audio.ring();
      const course = missions.currentCourse();
      hud.message(
        course ? `Ring! +100 — ${course.next}/${course.rings.length} on ${course.name}` : 'Ring! +100',
        '#ffb020',
      );
    }
    if (events & EVENT_DELIVERED) {
      missions.onDelivery();
      audio.fanfare();
      hud.message(
        missions.state.returning ? 'All deliveries done — land on Runway 36!' : `${missions.currentCourse().delivery} next. +500`,
        '#58d68d',
      );
    }
    if (events & EVENT_LANDED) {
      missions.onLanding(plane.state.landingScore);
      audio.thud(false);
      endRun(false);
    } else if (events & EVENT_CRASHED) {
      audio.thud(true);
      endRun(true);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    accumulator += frameDt;
    last = now;
    handleActions();
    if (screen === 'title' || screen === 'play') {
      while (accumulator >= STEP && (screen === 'title' || screen === 'play')) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.update(throttle, plane.state.speed, plane.state.onGround);
    const viewName = screen === 'title' ? 'cinematic' : VIEWS[view];
    renderer.draw(plane.state, missions, viewName, plane.state.time, Math.min(frameDt, 0.05));
    if (screen === 'play') hud.update(plane.state, missions, vspeed, plane.state.time, viewName);
  }

  // Leaving the tab pauses a running game rather than letting it fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      hud.showPause();
      announce('Paused.');
    }
  });

  hud.showTitle(best);
  announce('Volcano Run. Press Enter or click to fly.');
  requestAnimationFrame(frame);
}

// A small handle for the play-test: the screen, the score and the plane.
window.__game = {
  state() {
    return {
      x: plane.state.x,
      y: plane.state.y,
      z: plane.state.z,
      heading: plane.state.heading,
      speed: plane.state.speed,
      throttle: plane.state.throttle,
      onGround: plane.state.onGround,
      crashed: plane.state.crashed,
      landed: plane.state.landed,
      score: missions.state.score,
      ringsHit: missions.state.ringsHit,
      deliveries: missions.state.deliveries,
      returning: missions.state.returning,
    };
  },
};

if (shot) runShot(shot);
else runGame();
