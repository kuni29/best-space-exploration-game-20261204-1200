// STARFALL CARTOGRAPHER — tiny WebAudio synth bleeps. No audio files:
// every sound is an oscillator shaped in code, so the game stays offline.
let ctx = null;
let muted = false;
let thrustNode = null;

export function setMuted(value) {
  muted = value;
  if (muted) stopThrustHum();
}

export function isMuted() {
  return muted;
}

function audio() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** A short shaped tone: frequency, seconds, wave, volume. */
export function blip(freq, dur, type, volume) {
  const ac = audio();
  if (!ac) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    gain.gain.setValueAtTime(volume ?? 0.08, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  } catch {
    // Sound is garnish; a blocked context must never break the game.
  }
}

export function scanTick(progress) {
  blip(620 + progress * 420, 0.07, 'sine', 0.05);
}

export function discoveryChime() {
  blip(523, 0.16, 'sine', 0.09);
  setTimeout(() => blip(784, 0.22, 'sine', 0.09), 110);
  setTimeout(() => blip(1046, 0.3, 'sine', 0.07), 230);
}

export function alarmSound() {
  blip(220, 0.18, 'square', 0.05);
  setTimeout(() => blip(180, 0.18, 'square', 0.05), 180);
}

export function dockSound() {
  blip(392, 0.12, 'triangle', 0.08);
  setTimeout(() => blip(523, 0.2, 'triangle', 0.08), 120);
}

export function completeFanfare() {
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'triangle', 0.09), i * 140));
}

export function startThrustHum() {
  const ac = audio();
  if (!ac || thrustNode) return;
  try {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, ac.currentTime);
    gain.gain.setValueAtTime(0.02, ac.currentTime);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    thrustNode = { osc, gain };
  } catch {
    thrustNode = null;
  }
}

export function stopThrustHum() {
  if (!thrustNode) return;
  try {
    thrustNode.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    thrustNode.osc.stop(ctx.currentTime + 0.08);
  } catch {
    // Already gone.
  }
  thrustNode = null;
}
