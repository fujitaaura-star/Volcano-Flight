// Keyboard and mouse. The arrow keys pitch and roll; W/S or Shift/Ctrl work
// the throttle; F cycles the flaps; B holds the brakes; V changes the view;
// P pauses; M mutes; Enter confirms; R restarts after a crash or a landing.
// The mouse is a virtual stick: where the pointer sits off-centre, the
// aeroplane gently follows.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_VIEW = 4;
export const ACTION_FLAPS = 8;
export const ACTION_BRAKES = 16;
export const ACTION_MUTE = 32;
export const ACTION_RESTART = 64;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  /** Pointer offset from the centre, -1..1 on each axis; 0 when centred. */
  let mouseX = 0;
  let mouseY = 0;
  let mouseSeen = false;

  function keyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyV') actions |= ACTION_VIEW;
    if (event.code === 'KeyF') actions |= ACTION_FLAPS;
    if (event.code === 'KeyB') actions |= ACTION_BRAKES;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  }
  function keyUp(event) {
    keys.delete(event.code);
  }
  function mouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    mouseY = ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    mouseSeen = true;
  }
  function mouseLeave() {
    mouseX = 0;
    mouseY = 0;
    mouseSeen = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mouseleave', mouseLeave);

  /** Pitch and roll the stick asks for this frame, -1..1 on each axis. */
  function stick() {
    let pitch = 0;
    let roll = 0;
    // Arcade convention: Up climbs, Down descends, Left/Right bank.
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (keys.has('ArrowLeft')) roll -= 1;
    if (keys.has('ArrowRight')) roll += 1;
    if (mouseSeen) {
      // The mouse is a gentle virtual stick: off-centre pulls the nose.
      const dead = 0.08;
      const mx = Math.abs(mouseX) < dead ? 0 : mouseX - Math.sign(mouseX) * dead;
      const my = Math.abs(mouseY) < dead ? 0 : mouseY - Math.sign(mouseY) * dead;
      roll += mx * 0.7;
      pitch -= my * 0.7;
    }
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
    };
  }

  /** Throttle change this frame: W/Shift up, S/Ctrl down, in 1/s. */
  function throttleDelta(dt) {
    let d = 0;
    if (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight')) d += 0.9;
    if (keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight')) d -= 0.9;
    return d * dt;
  }

  /** Actions pressed since the last call, then cleared. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { stick, throttleDelta, takeActions };
}
