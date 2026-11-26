// Synthesised sound: no audio files, everything is an oscillator.
// The engine hum follows the throttle, the wind follows the speed.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let windSrc = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;
  let started = false;
  let resumePending = false;

  function start() {
    if (started) return;
    started = true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
      return;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 70;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 35;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 500;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    windSrc.start();
  }

  function blip(freq, dur, type = 'sine', vol = 0.2, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  }

  function update(plane) {
    if (!ctx) return;
    // Resume at most once per suspension: the promise is async, and
    // calling resume() every frame while it is pending is pure churn.
    if (ctx.state === 'suspended' && !resumePending) {
      resumePending = true;
      ctx.resume().then(() => {
        resumePending = false;
      }).catch(() => {
        resumePending = false;
      });
    }
    // A dead engine is silent: no fuel or a wreck hums nothing, even at
    // full throttle. The wind still follows the speed while gliding.
    const engineOff = plane.crashed || plane.fuel <= 0;
    const target = muted || engineOff ? 0 : 0.05 + plane.throttle * 0.09;
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
    const rpm = 55 + plane.throttle * 75 + plane.speed * 0.25;
    engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.1);
    engineOsc2.frequency.setTargetAtTime(rpm / 2, ctx.currentTime, 0.1);
    const wind = muted || plane.crashed ? 0 : Math.min(0.12, (plane.speed / 95) * 0.12);
    windGain.gain.setTargetAtTime(wind, ctx.currentTime, 0.15);
    windFilter.frequency.setTargetAtTime(350 + plane.speed * 9, ctx.currentTime, 0.15);
  }

  // Ramp both gains to silence: called when the game pauses, crashes or
  // finishes, when update() no longer runs every frame to do it.
  function silence() {
    if (!ctx) return;
    engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  }

  function ring() {
    blip(880, 0.25, 'sine', 0.22);
    blip(1318, 0.35, 'sine', 0.18, 0.09);
  }

  function thud() {
    blip(90, 0.3, 'sine', 0.3);
  }

  function crash() {
    if (!ctx || muted) return;
    blip(60, 0.8, 'sawtooth', 0.3);
    blip(45, 1.0, 'square', 0.2);
  }

  function toggleMute() {
    muted = !muted;
    // Silence immediately: update() would ramp the gains down anyway,
    // but it stops running on the pause/crash/done screens.
    if (muted) silence();
    return muted;
  }

  return { start, update, silence, ring, thud, crash, toggleMute, isMuted: () => muted };
}
