// The instruments: a DOM read-out bar for the numbers and five analogue
// dials painted on a canvas — airspeed, altitude, attitude, heading and
// vertical speed — the way a real panel reads at a glance. The title,
// pause and end screens live here too, as DOM overlays over the 3D view.
import { PALETTE } from './config.js';

const KT = 1.94384;
const FT = 3.28084;
const DEG = Math.PI / 180;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function fmt(n, digits = 0) {
  return n.toFixed(digits);
}

export function createHud() {
  const el = (id) => document.getElementById(id);
  const hud = el('hud');
  const objectiveEl = el('objective');
  const scoreEl = el('score');
  const ringsEl = el('rings');
  const fuelEl = el('fuel');
  const windEl = el('wind');
  const timeEl = el('time');
  const iasEl = el('ias');
  const altEl = el('alt');
  const hdgEl = el('hdg');
  const thrEl = el('thr');
  const flapsEl = el('flaps');
  const brkEl = el('brk');
  const warnEl = el('warn');
  const msgEl = el('message');
  const gauges = el('gauges');
  const gtx = gauges.getContext('2d');
  const titleEl = el('title');
  const pauseEl = el('pause');
  const overEl = el('over');
  const overTitle = el('over-title');
  const overLines = el('over-lines');
  const bestEl = el('best');
  const cockpitFrame = el('cockpit-frame');

  let msgTimer = 0;

  /** Flash a line in the middle of the screen for a couple of seconds. */
  function message(text, colour) {
    msgEl.textContent = text;
    msgEl.style.color = colour || PALETTE.hudText;
    msgTimer = 2.4;
  }

  function showTitle(best) {
    titleEl.classList.remove('hidden');
    pauseEl.classList.add('hidden');
    overEl.classList.add('hidden');
    hud.classList.add('hidden');
    bestEl.textContent = best > 0 ? `Best run: ${best} pts` : 'First flight — make it count.';
  }
  function showPause() {
    pauseEl.classList.remove('hidden');
  }
  function hidePause() {
    pauseEl.classList.add('hidden');
  }
  function showOver(title, lines) {
    overTitle.textContent = title;
    overLines.innerHTML = lines.map((l) => `<div>${l}</div>`).join('');
    overEl.classList.remove('hidden');
    hud.classList.add('hidden');
    titleEl.classList.add('hidden');
    pauseEl.classList.add('hidden');
  }
  function showHud() {
    titleEl.classList.add('hidden');
    overEl.classList.add('hidden');
    pauseEl.classList.add('hidden');
    hud.classList.remove('hidden');
  }
  function setCockpit(on) {
    cockpitFrame.classList.toggle('hidden', !on);
  }

  /** One analogue dial: face, ticks, label and a needle at `value`. */
  function dial(cx, cy, r, label, min, max, value, unit, majorStep) {
    gtx.save();
    gtx.translate(cx, cy);
    gtx.beginPath();
    gtx.arc(0, 0, r, 0, Math.PI * 2);
    gtx.fillStyle = 'rgba(10, 14, 20, 0.78)';
    gtx.fill();
    gtx.lineWidth = 2;
    gtx.strokeStyle = '#8b93a3';
    gtx.stroke();
    gtx.fillStyle = '#eef1f5';
    gtx.font = '600 11px system-ui, sans-serif';
    gtx.textAlign = 'center';
    gtx.textBaseline = 'middle';
    for (let v = min; v <= max; v += majorStep) {
      const a = (-225 + ((v - min) / (max - min)) * 270) * DEG;
      const x1 = Math.sin(a) * (r - 8);
      const y1 = -Math.cos(a) * (r - 8);
      const x2 = Math.sin(a) * (r - 16);
      const y2 = -Math.cos(a) * (r - 16);
      gtx.beginPath();
      gtx.moveTo(x1, y1);
      gtx.lineTo(x2, y2);
      gtx.lineWidth = 2;
      gtx.strokeStyle = '#c8ccd4';
      gtx.stroke();
      gtx.fillText(String(v), Math.sin(a) * (r - 27), -Math.cos(a) * (r - 27));
    }
    const na = (-225 + (clamp(value, min, max) - min) / (max - min)) * 270 * DEG;
    gtx.beginPath();
    gtx.moveTo(0, 0);
    gtx.lineTo(Math.sin(na) * (r - 10), -Math.cos(na) * (r - 10));
    gtx.lineWidth = 3;
    gtx.strokeStyle = '#ffb020';
    gtx.stroke();
    gtx.beginPath();
    gtx.arc(0, 0, 4, 0, Math.PI * 2);
    gtx.fillStyle = '#ffb020';
    gtx.fill();
    gtx.fillStyle = '#8b93a3';
    gtx.font = '600 10px system-ui, sans-serif';
    gtx.fillText(label, 0, r - 30);
    gtx.fillStyle = '#eef1f5';
    gtx.font = '700 13px system-ui, sans-serif';
    gtx.fillText(`${fmt(value)}${unit}`, 0, r - 16);
    gtx.restore();
  }

  /** Artificial horizon: sky and earth tilt with the aeroplane. */
  function attitude(cx, cy, r, pitch, roll) {
    gtx.save();
    gtx.translate(cx, cy);
    gtx.beginPath();
    gtx.arc(0, 0, r, 0, Math.PI * 2);
    gtx.clip();
    gtx.rotate(-roll);
    const drop = clamp(pitch / 0.5, -1, 1) * r * 0.55;
    gtx.fillStyle = '#3a6ea8';
    gtx.fillRect(-r, -r + drop, r * 2, r);
    gtx.fillStyle = '#7a5a34';
    gtx.fillRect(-r, drop, r * 2, r);
    gtx.strokeStyle = '#eef1f5';
    gtx.lineWidth = 2;
    gtx.beginPath();
    gtx.moveTo(-r, drop);
    gtx.lineTo(r, drop);
    gtx.stroke();
    gtx.restore();
    gtx.save();
    gtx.translate(cx, cy);
    gtx.beginPath();
    gtx.arc(0, 0, r, 0, Math.PI * 2);
    gtx.lineWidth = 2;
    gtx.strokeStyle = '#8b93a3';
    gtx.stroke();
    // Fixed wings: the aeroplane symbol never moves, the world does.
    gtx.strokeStyle = '#ffb020';
    gtx.lineWidth = 3;
    gtx.beginPath();
    gtx.moveTo(-r + 8, 0);
    gtx.lineTo(-8, 0);
    gtx.moveTo(8, 0);
    gtx.lineTo(r - 8, 0);
    gtx.stroke();
    gtx.fillStyle = '#8b93a3';
    gtx.font = '600 10px system-ui, sans-serif';
    gtx.textAlign = 'center';
    gtx.fillText('ATT', 0, r - 30);
    gtx.restore();
  }

  /** Compass card: the heading tape turns under a fixed lubber line. */
  function compass(cx, cy, r, headingDeg) {
    gtx.save();
    gtx.translate(cx, cy);
    gtx.beginPath();
    gtx.arc(0, 0, r, 0, Math.PI * 2);
    gtx.fillStyle = 'rgba(10, 14, 20, 0.78)';
    gtx.fill();
    gtx.lineWidth = 2;
    gtx.strokeStyle = '#8b93a3';
    gtx.stroke();
    gtx.fillStyle = '#eef1f5';
    gtx.font = '600 11px system-ui, sans-serif';
    gtx.textAlign = 'center';
    gtx.textBaseline = 'middle';
    for (let d = 0; d < 360; d += 30) {
      const rel = ((d - headingDeg + 540) % 360) - 180;
      if (Math.abs(rel) > 75) continue;
      const a = (rel * DEG * 2.2);
      const x = Math.sin(a) * (r - 10);
      const y = -Math.cos(a) * (r - 10);
      gtx.fillText(d % 90 === 0 ? { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] || String(d / 10) : String(d / 10), x, y);
    }
    gtx.strokeStyle = '#ffb020';
    gtx.lineWidth = 3;
    gtx.beginPath();
    gtx.moveTo(0, -r + 4);
    gtx.lineTo(0, -r + 14);
    gtx.stroke();
    gtx.fillStyle = '#eef1f5';
    gtx.font = '700 13px system-ui, sans-serif';
    gtx.fillText(`${String(Math.round(headingDeg)).padStart(3, '0')}°`, 0, r - 16);
    gtx.fillStyle = '#8b93a3';
    gtx.font = '600 10px system-ui, sans-serif';
    gtx.fillText('HDG', 0, r - 30);
    gtx.restore();
  }

  function drawGauges(plane, vspeed) {
    const w = gauges.width;
    const h = gauges.height;
    gtx.clearRect(0, 0, w, h);
    const r = 46;
    const gap = 8;
    const cx = [r + 4, r * 3 + gap + 4, r * 5 + gap * 2 + 4, r * 7 + gap * 3 + 4, r * 9 + gap * 4 + 4];
    const cy = r + 4;
    dial(cx[0], cy, r, 'AIRSPEED', 0, 160, plane.speed * KT, ' kt', 40);
    dial(cx[1], cy, r, 'ALTITUDE', 0, 4000, Math.max(0, plane.y * FT), ' ft', 1000);
    attitude(cx[2], cy, r, plane.pitch, plane.roll);
    compass(cx[3], cy, r, ((plane.heading * 180) / Math.PI % 360 + 360) % 360);
    dial(cx[4], cy, r, 'VERT SPEED', -2000, 2000, clamp(vspeed * FT * 60, -2000, 2000), ' fpm', 1000);
  }

  /** Refresh every readout from the flight state, once a frame. */
  function update(plane, missions, vspeed, time, view) {
    objectiveEl.textContent = missions.objective();
    scoreEl.textContent = `Score ${missions.state.score}`;
    ringsEl.textContent = `Rings ${missions.state.ringsHit}/${missions.state.ringsTotal}`;
    fuelEl.textContent = `Fuel ${Math.round(plane.fuel)}%`;
    windEl.textContent = `Wind ${Math.round(6)} kt W`;
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    timeEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    iasEl.textContent = `${Math.round(plane.speed * KT)} kt`;
    altEl.textContent = `${Math.round(Math.max(0, plane.y * FT))} ft`;
    hdgEl.textContent = `${String(Math.round(((plane.heading * 180) / Math.PI % 360 + 360) % 360)).padStart(3, '0')}°`;
    thrEl.textContent = `${Math.round(plane.throttle * 100)}%`;
    flapsEl.textContent = `F${plane.flaps}`;
    brkEl.textContent = plane.brakes ? 'BRK' : '—';
    fuelEl.style.color = plane.fuel < 20 ? PALETTE.hudDanger : PALETTE.hudText;

    const stallSpeed = [28, 24, 20][plane.flaps] * KT;
    let warn = '';
    if (!plane.onGround && plane.speed * KT < stallSpeed) warn = 'STALL — LOWER THE NOSE';
    else if (!plane.onGround && plane.y < 60 && vspeed < -4) warn = 'PULL UP';
    else if (plane.fuel <= 0) warn = 'FUEL EMPTY — GLIDING';
    warnEl.textContent = warn;
    warnEl.style.visibility = warn ? 'visible' : 'hidden';

    if (msgTimer > 0) {
      msgTimer -= 1 / 60;
      if (msgTimer <= 0) msgEl.textContent = '';
    }
    drawGauges(plane, vspeed);
    setCockpit(view === 'cockpit');
  }

  return { update, message, showTitle, showPause, hidePause, showOver, showHud };
}
