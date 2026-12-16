// Sound effects, synthesized with the Web Audio API (no audio files to load).

let audio = null;
let noise = null;

// A soft-clipping curve: it crunches loud peaks so a blast sounds hot and violent.
function distortionCurve(amount) {
  const samples = 1024;
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i += 1) {
    const x = (i / (samples - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount);
  }
  return curve;
}

function getAudio() {
  if (audio) return audio;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;

  const context = new Ctx();

  // Everything passes a compressor so big sounds hit hard without clipping.
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.knee.value = 8;
  compressor.ratio.value = 10;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.25;
  const master = context.createGain();
  master.gain.value = 0.9;
  master.connect(compressor);
  compressor.connect(context.destination);

  // The dry shot: saturated, then to the speakers.
  const bus = context.createGain();
  const shaper = context.createWaveShaper();
  shaper.curve = distortionCurve(2.2);
  shaper.oversample = '2x';
  bus.connect(shaper);
  shaper.connect(master);

  // Two seconds of white noise, reused for every shot.
  noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;

  audio = { context, bus };
  return audio;
}

// Browsers only allow sound after the player has interacted with the page.
function unlock() {
  const a = getAudio();
  if (a && a.context.state === 'suspended') a.context.resume();
}
window.addEventListener('pointerdown', unlock, { passive: true });
window.addEventListener('keydown', unlock, { passive: true });

// A burst of filtered noise. The filter can sweep from `frequency` to `endFrequency`.
function noiseBurst(a, { start, type, frequency, endFrequency, peak, decay }) {
  const source = a.context.createBufferSource();
  source.buffer = noise;
  source.playbackRate.value = 0.85 + Math.random() * 0.3;

  const filter = a.context.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(frequency, start);
  if (endFrequency) filter.frequency.exponentialRampToValueAtTime(endFrequency, start + decay);

  const gain = a.context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peak, start + 0.0015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(a.bus);
  source.start(start, Math.random() * 0.5, decay + 0.05);
}

// A falling sine: the pressure wave you feel in your chest.
function boom(a, { start, from, to, sweep, peak, decay }) {
  const osc = a.context.createOscillator();
  const gain = a.context.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + sweep);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peak, start + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
  osc.connect(gain);
  gain.connect(a.bus);
  osc.start(start);
  osc.stop(start + decay + 0.05);
}

/** A revolver shot: a sharp, punchy retort that stops dead, with no echo or tail. */
export function playGunshot() {
  const a = getAudio();
  if (!a) return;
  if (a.context.state === 'suspended') a.context.resume();

  const t = a.context.currentTime;

  // The crack: bright and sharp, the sound of the bullet leaving the barrel.
  noiseBurst(a, { start: t, type: 'highpass', frequency: 1200, peak: 1, decay: 0.09 });
  noiseBurst(a, { start: t, type: 'bandpass', frequency: 3200, peak: 0.8, decay: 0.04 });

  // The blast: a short punch of noise that goes dark as it dies.
  noiseBurst(a, { start: t, type: 'lowpass', frequency: 5000, endFrequency: 400, peak: 1.4, decay: 0.16 });

  // The punch in the chest, cut off cleanly.
  boom(a, { start: t, from: 150, to: 45, sweep: 0.1, peak: 1.5, decay: 0.16 });
}
