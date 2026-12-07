// Ember Kickoff sounds: every sound is synthesised with WebAudio, so the game
// ships no audio files and makes no network request. The context is created on
// the first user gesture (browsers forbid audio before one).

let context = null;
let muted = false;
let noiseBuffer = null;

function audioContext() {
  if (context) return context;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  context = new Ctor();
  const length = context.sampleRate;
  noiseBuffer = context.createBuffer(1, length, context.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return context;
}

/** Call from any user gesture so later sounds are allowed to play. */
export function unlockAudio() {
  const ctx = audioContext();
  if (ctx && ctx.state === 'suspended') void ctx.resume();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, duration, type, gainValue, slideTo) {
  if (muted) return;
  const ctx = audioContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
  gain.gain.setValueAtTime(gainValue, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration);
}

function noise(duration, gainValue, filterFreq) {
  if (muted) return;
  const ctx = audioContext();
  if (!ctx || !noiseBuffer) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
  src.stop(ctx.currentTime + duration);
}

/** A boot kicked the ball: a short low thump, louder for harder kicks. */
export function playKick(power) {
  tone(150 + 60 * power, 0.09, 'sine', 0.25 + 0.35 * power, 70);
  noise(0.05, 0.12 * power, 900);
}

/** The ball hit a board or a post: a wooden knock. */
export function playBounce() {
  tone(220, 0.07, 'triangle', 0.18, 130);
}

/** The referee's whistle: two blasts for a goal, one long one for full time. */
export function playWhistle(blasts) {
  const ctx = audioContext();
  if (!ctx || muted) return;
  for (let i = 0; i < blasts; i += 1) {
    const at = ctx.currentTime + i * 0.28;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2350, at);
    osc.frequency.setValueAtTime(2150, at + 0.1);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
    gain.gain.setValueAtTime(0.12, at + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.24);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.26);
  }
}

/** The crowd roars when the ball crosses the line. */
export function playCheer() {
  noise(1.6, 0.32, 700);
  noise(1.2, 0.2, 1400);
  tone(523, 0.5, 'sine', 0.05, 784);
}

/** A soft click for buttons and switching players. */
export function playClick() {
  tone(660, 0.05, 'sine', 0.12, 520);
}
