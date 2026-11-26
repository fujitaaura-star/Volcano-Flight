// Sound, synthesised and nothing else: no audio files are shipped, so the
// game stays offline and self-contained. Engine hum follows the throttle,
// wind follows the speed, rings chime, touchdowns thud and crashes rumble.
// Everything is guarded: a browser with no audio device must never break
// the game.
export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;
  let windSource = null;
  let windFilter = null;
  let windGain = null;
  let muted = false;
  let started = false;

  /** Build the graph on the first user gesture (browsers demand it). */
  function ensure() {
    if (started) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);

      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc1.frequency.value = 55;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 82;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc1.start();
      engineOsc2.start();

      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      windSource = ctx.createBufferSource();
      windSource.buffer = buffer;
      windSource.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 480;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start();

      started = true;
      return true;
    } catch {
      return false;
    }
  }

  /** Engine and wind follow the aeroplane, every frame. */
  function update(throttle, speed, onGround) {
    if (!started || !ctx) return;
    try {
      const t = ctx.currentTime;
      const rpm = 42 + throttle * 95 + speed * 0.55;
      engineOsc1.frequency.setTargetAtTime(rpm, t, 0.08);
      engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.08);
      engineFilter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
      engineGain.gain.setTargetAtTime(onGround ? 0.05 + throttle * 0.1 : 0.04 + throttle * 0.09, t, 0.1);
      windFilter.frequency.setTargetAtTime(320 + speed * 9, t, 0.12);
      windGain.gain.setTargetAtTime(Math.min(0.22, (speed * speed) / 26000), t, 0.12);
    } catch {
      // Sound must never break the flight.
    }
  }

  /** A short two-note chime, for flying a ring. */
  function ring() {
    if (!ensure()) return;
    try {
      const t = ctx.currentTime;
      [659.25, 987.77].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t + i * 0.09);
        gain.gain.linearRampToValueAtTime(0.22, t + i * 0.09 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.5);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t + i * 0.09);
        osc.stop(t + i * 0.09 + 0.55);
      });
    } catch {
      // Sound must never break the flight.
    }
  }

  /** A low thud for a touchdown, a rumble for a crash. */
  function thud(hard) {
    if (!ensure()) return;
    try {
      const t = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * (hard ? 0.5 : 0.18));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = hard ? 240 : 420;
      const gain = ctx.createGain();
      gain.gain.value = hard ? 0.5 : 0.3;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t);
    } catch {
      // Sound must never break the flight.
    }
  }

  /** A warm three-note phrase for a delivery. */
  function fanfare() {
    if (!ensure()) return;
    try {
      const t = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t + i * 0.12);
        gain.gain.linearRampToValueAtTime(0.2, t + i * 0.12 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.6);
        osc.connect(gain);
        gain.connect(master);
        osc.start(t + i * 0.12);
        osc.stop(t + i * 0.12 + 0.65);
      });
    } catch {
      // Sound must never break the flight.
    }
  }

  function toggleMute() {
    muted = !muted;
    try {
      if (master) master.gain.value = muted ? 0 : 0.5;
    } catch {
      // Sound must never break the flight.
    }
    return muted;
  }

  return { ensure, update, ring, thud, fanfare, toggleMute };
}
