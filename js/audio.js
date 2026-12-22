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

  audio = { context, bus, master };
  return audio;
}

// Browsers only allow sound after the player has interacted with the page.
// Mobile Safari also uses 'interrupted' after app switches and unlocks reliably on touchend/click.
function resumeIfNeeded(a) {
  if (a && a.context.state !== 'running') {
    a.context.resume().catch(() => {});
  }
}

function unlock() {
  resumeIfNeeded(getAudio());
}
window.addEventListener('pointerdown', unlock, { passive: true });
window.addEventListener('touchend', unlock, { passive: true });
window.addEventListener('click', unlock, { passive: true });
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
  resumeIfNeeded(a);

  const t = a.context.currentTime;

  // The crack: bright and sharp, the sound of the bullet leaving the barrel.
  noiseBurst(a, { start: t, type: 'highpass', frequency: 1200, peak: 1, decay: 0.09 });
  noiseBurst(a, { start: t, type: 'bandpass', frequency: 3200, peak: 0.8, decay: 0.04 });

  // The blast: a short punch of noise that goes dark as it dies.
  noiseBurst(a, { start: t, type: 'lowpass', frequency: 5000, endFrequency: 400, peak: 1.4, decay: 0.16 });

  // The punch in the chest, cut off cleanly.
  boom(a, { start: t, from: 150, to: 45, sweep: 0.1, peak: 1.5, decay: 0.16 });
}

// ---------------------------------------------------------------------------------------
// Cave whispers: a hollow wind that, as the apparitions form, takes on voices, and goes
// back to plain wind as they fade. Drive it with setPresence(0..1).
// ---------------------------------------------------------------------------------------

// Rough vowel formants (F1, F2 in Hz). Whispered through them, noise starts to sound like speech.
const VOWELS = [
  [730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [660, 1720], [400, 1000],
];

// Overall loudness of the cave sound: quiet with no apparition, a little louder at the peak.
const LEVEL_IDLE = 0.05;
const LEVEL_PEAK = 0.125;

const rand = (min, max) => min + Math.random() * (max - min);
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

let longNoise = null;
function getLongNoise(context) {
  if (longNoise) return longNoise;
  longNoise = context.createBuffer(1, context.sampleRate * 6, context.sampleRate);
  const data = longNoise.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return longNoise;
}

function loopingNoise(context) {
  const source = context.createBufferSource();
  source.buffer = getLongNoise(context);
  source.loop = true;
  source.loopStart = 0;
  source.loopEnd = 6;
  source.start(context.currentTime, Math.random() * 5);
  return source;
}

/** An impulse response for a large, dark, empty room: noise that fades and loses its highs. */
function makeRoom(context, seconds) {
  const length = Math.floor(context.sampleRate * seconds);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i += 1) {
      const progress = i / length;
      // Later reflections get duller, as if the walls soak up the bright sound.
      const dull = 0.9 - progress * 0.75;
      smooth = smooth * dull + (Math.random() * 2 - 1) * (1 - dull);
      data[i] = smooth * Math.pow(1 - progress, 2.4) * 3;
    }
  }
  return impulse;
}

/** Starts the wind. Returns { setPresence(p), stop() }, or null if audio is unavailable. */
export function startCaveWhispers() {
  const a = getAudio();
  if (!a) return null;
  const { context } = a;
  resumeIfNeeded(a);

  const now = context.currentTime;
  const nodes = []; // everything with a start(), so stop() can end it
  const track = (node) => {
    nodes.push(node);
    return node;
  };

  // `level` follows the apparitions (quiet when there are none, louder as they form);
  // `out` only handles fading the whole thing in and out with the scene.
  const level = context.createGain();
  level.gain.value = LEVEL_IDLE;
  level.connect(a.master);
  const out = context.createGain();
  out.gain.setValueAtTime(0.0001, now);
  out.gain.linearRampToValueAtTime(1, now + 2.5); // the wind rises out of the silence
  out.connect(level);

  // ---- Wind: hollow, slowly breathing noise ----
  const wind = track(loopingNoise(context));
  const windHigh = context.createBiquadFilter();
  windHigh.type = 'highpass';
  windHigh.frequency.value = 110;
  const windBand = context.createBiquadFilter();
  windBand.type = 'bandpass';
  windBand.frequency.value = 430;
  windBand.Q.value = 0.8;
  const windGain = context.createGain();
  windGain.gain.value = 0.5;
  wind.connect(windHigh);
  windHigh.connect(windBand);
  windBand.connect(windGain);
  windGain.connect(out);

  // The wind's pitch wanders and its strength swells and falls.
  const sweep = track(context.createOscillator());
  sweep.frequency.value = 0.09;
  const sweepDepth = context.createGain();
  sweepDepth.gain.value = 230;
  sweep.connect(sweepDepth);
  sweepDepth.connect(windBand.frequency);
  const swell = track(context.createOscillator());
  swell.frequency.value = 0.055;
  const swellDepth = context.createGain();
  swellDepth.gain.value = 0.16;
  swell.connect(swellDepth);
  swellDepth.connect(windGain.gain);
  sweep.start(now);
  swell.start(now);

  // ---- Whispers: three breathy voices that drift between vowel shapes ----
  const whisperBus = context.createGain();
  whisperBus.gain.value = 0;
  const whisperTone = context.createBiquadFilter();
  whisperTone.type = 'lowpass';
  whisperTone.frequency.value = 5200;
  whisperBus.connect(whisperTone);
  whisperTone.connect(out); // the dry whisper
  // A big, dark room around the whispers, so they seem to come from somewhere far away.
  const room = context.createConvolver();
  room.buffer = makeRoom(context, 2.4);
  const roomLevel = context.createGain();
  roomLevel.gain.value = 0.7;
  whisperTone.connect(room);
  room.connect(roomLevel);
  roomLevel.connect(out);

  const voices = [-0.7, 0.55, 0.05].map((pan, index) => {
    const source = track(loopingNoise(context));
    const panner = context.createStereoPanner();
    panner.pan.value = pan;
    // The voice slowly circles the listener, never staying in one place.
    const circle = track(context.createOscillator());
    circle.frequency.value = rand(0.04, 0.1);
    const circleDepth = context.createGain();
    circleDepth.gain.value = rand(0.5, 0.9);
    circle.connect(circleDepth);
    circleDepth.connect(panner.pan);
    circle.start(now + rand(0, 4));
    const voiceGain = context.createGain();
    voiceGain.gain.value = 0;
    const formants = [0, 1].map(() => {
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1;
      const level = context.createGain();
      level.gain.value = 1;
      source.connect(filter);
      filter.connect(level);
      level.connect(voiceGain);
      return filter;
    });

    // A little "s" breath on top of the vowels.
    const breath = context.createBiquadFilter();
    breath.type = 'bandpass';
    breath.frequency.value = 5200;
    breath.Q.value = 1.2;
    const breathGain = context.createGain();
    breathGain.gain.value = 0;
    source.connect(breath);
    breath.connect(breathGain);
    breathGain.connect(panner);

    voiceGain.connect(panner);
    panner.connect(whisperBus);
    return { formants, voiceGain, breathGain, rests: index * 0.4 };
  });

  // ---- Dread: a low drone and a faint, sour pair of notes that only exist near an apparition ----
  const dread = context.createGain();
  dread.gain.value = 0;
  dread.connect(out);
  // Two sines a few Hz apart beat against each other, a slow unsettling throb.
  for (const [frequency, gain] of [[55, 0.5], [58.3, 0.5], [110.5, 0.25], [115.9, 0.25]]) {
    const tone = track(context.createOscillator());
    const toneGain = context.createGain();
    tone.type = 'sine';
    tone.frequency.value = frequency;
    toneGain.gain.value = gain;
    tone.connect(toneGain);
    toneGain.connect(dread);
    tone.start(now);
  }
  // A semitone apart: the sound of something slightly wrong, wavering like a distant voice.
  const sour = context.createGain(); // follows the apparition
  sour.gain.value = 0;
  const sourWaver = context.createGain(); // slowly fades the notes in and out by itself
  sourWaver.gain.value = 0.6;
  sourWaver.connect(sour);
  const sourTremolo = track(context.createOscillator());
  sourTremolo.frequency.value = 0.35;
  const sourTremoloDepth = context.createGain();
  sourTremoloDepth.gain.value = 0.4;
  sourTremolo.connect(sourTremoloDepth);
  sourTremoloDepth.connect(sourWaver.gain);
  sourTremolo.start(now);
  const sourTone = context.createBiquadFilter();
  sourTone.type = 'lowpass';
  sourTone.frequency.value = 1500;
  sour.connect(sourTone);
  sourTone.connect(room);
  sourTone.connect(out);
  for (const frequency of [311.1, 329.6]) {
    const tone = track(context.createOscillator());
    tone.type = 'triangle';
    tone.frequency.value = frequency;
    const wobble = track(context.createOscillator());
    wobble.frequency.value = rand(3.5, 5.5);
    const wobbleDepth = context.createGain();
    wobbleDepth.gain.value = 2.5;
    wobble.connect(wobbleDepth);
    wobbleDepth.connect(tone.frequency);
    tone.connect(sourWaver);
    tone.start(now);
    wobble.start(now);
  }

  let presence = 0;
  let stopped = false;

  /** One whispered syllable on one voice. */
  function syllable(voice) {
    const t = context.currentTime;
    const [f1, f2] = pickOne(VOWELS);
    const glide = rand(0.05, 0.16);
    voice.formants[0].frequency.setTargetAtTime(f1 * rand(0.9, 1.1), t, glide);
    voice.formants[1].frequency.setTargetAtTime(f2 * rand(0.9, 1.1), t, glide);

    const length = rand(0.16, 0.5);
    const peak = rand(0.35, 1);
    voice.voiceGain.gain.cancelScheduledValues(t);
    if (Math.random() < 0.3) {
      // Swelling up slowly, then cut off short, like a recording played backward.
      const swell = length + 0.25;
      voice.voiceGain.gain.setTargetAtTime(peak, t, swell * 0.4);
      voice.voiceGain.gain.setTargetAtTime(0.0001, t + swell, 0.025);
    } else {
      voice.voiceGain.gain.setTargetAtTime(peak, t, 0.05);
      voice.voiceGain.gain.setTargetAtTime(0.0001, t + length, 0.09);
    }

    if (Math.random() < 0.4) {
      voice.breathGain.gain.cancelScheduledValues(t);
      voice.breathGain.gain.setTargetAtTime(rand(0.06, 0.16), t, 0.02);
      voice.breathGain.gain.setTargetAtTime(0.0001, t + 0.1, 0.06);
    }
  }

  // Phrases: bursts of syllables, then a silence, each voice on its own rhythm.
  const timers = voices.map((voice) => {
    const step = () => {
      if (stopped) return;
      if (voice.rests > 0) {
        voice.rests -= 0.2;
      } else if (Math.random() < 0.18) {
        voice.rests = rand(0.6, 2.2); // a pause between phrases
      } else if (presence > 0.02) {
        syllable(voice);
      }
    };
    return setInterval(step, rand(190, 300));
  });

  let lastSetAt = -1;
  let lastSet = -1;

  function setPresence(next) {
    presence = Math.min(1, Math.max(0, next));
    const t = context.currentTime;
    // Called every animation frame; only touch the audio graph when it matters.
    if (Math.abs(presence - lastSet) < 0.015 || t - lastSetAt < 0.08) return;
    lastSet = presence;
    lastSetAt = t;
    const p = presence;

    // Whispers sharpen from breathy wind into voices as they grow more present.
    whisperBus.gain.setTargetAtTime(Math.pow(p, 1.6) * 2.4, t, 0.35);
    for (const voice of voices) {
      voice.formants[0].Q.setTargetAtTime(1 + p * 8, t, 0.4);
      voice.formants[1].Q.setTargetAtTime(1.2 + p * 10, t, 0.4);
    }
    // ...while the wind makes room for them, and never quite goes away.
    windGain.gain.setTargetAtTime(0.5 - p * 0.18, t, 0.5);
    // The whole sound swells as an apparition forms and sinks away as it fades.
    level.gain.setTargetAtTime(LEVEL_IDLE + (LEVEL_PEAK - LEVEL_IDLE) * p, t, 0.5);
    // The dread rises faster than the rest, so it is only there when something is.
    dread.gain.setTargetAtTime(Math.pow(p, 2) * 0.1, t, 0.6);
    sour.gain.setTargetAtTime(Math.pow(p, 2.5) * 0.045, t, 0.6);
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    timers.forEach(clearInterval);
    const t = context.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setTargetAtTime(0.0001, t, 0.25);
    setTimeout(() => {
      for (const node of nodes) {
        try {
          node.stop();
        } catch {
          // already stopped
        }
      }
      out.disconnect();
    }, 1500);
  }

  return { setPresence, stop };
}

// ---------------------------------------------------------------------------------------
// Maze screams: now and then, far off in the passages, a woman screams, and the cave
// throws it back. Quiet, and never constant.
// ---------------------------------------------------------------------------------------

/** One distant scream. `volume` is how loud it is, before the cave swallows it. */
function scream(a, room, volume) {
  const { context } = a;
  const t = context.currentTime + 0.05;
  const length = rand(1.0, 1.7);
  const pitch = rand(0.9, 1.12); // each scream is a slightly different voice

  const out = context.createGain();
  out.gain.value = volume;

  // Where in the dark it comes from.
  const panner = context.createStereoPanner();
  panner.pan.value = rand(-0.75, 0.75);
  out.connect(panner);

  // It sounds far away: dull, with the sharpest highs gone.
  const distance = context.createBiquadFilter();
  distance.type = 'lowpass';
  distance.frequency.value = 2600;
  panner.connect(distance);

  // Dry (barely), a big dark room, and a slow echo coming back.
  const dry = context.createGain();
  dry.gain.value = 0.35;
  distance.connect(dry);
  dry.connect(a.master);
  const send = context.createGain();
  send.gain.value = 1.2;
  distance.connect(send);
  send.connect(room);

  const echo = context.createDelay(2);
  const echoTone = context.createBiquadFilter();
  const echoFeedback = context.createGain();
  const echoLevel = context.createGain();
  echo.delayTime.value = rand(0.38, 0.52);
  echoTone.type = 'lowpass';
  echoTone.frequency.value = 1700;
  echoFeedback.gain.value = 0.42;
  echoLevel.gain.value = 0.55;
  distance.connect(echo);
  echo.connect(echoTone);
  echoTone.connect(echoFeedback);
  echoFeedback.connect(echo);
  echoTone.connect(echoLevel);
  echoLevel.connect(a.master);
  echoTone.connect(room);

  // The voice: a rough buzz (the throat) with a breathy hiss, shaped by the mouth.
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, t);
  envelope.gain.linearRampToValueAtTime(1, t + 0.07); // it begins sharply
  envelope.gain.setTargetAtTime(0.78, t + 0.12, 0.25);
  envelope.gain.setTargetAtTime(0.0001, t + length * 0.7, length * 0.14); // and gives out
  envelope.connect(out);

  const drive = context.createWaveShaper();
  drive.curve = distortionCurve(3.2); // a scream is overdriven: raw and cracked
  drive.oversample = '2x';
  const body = context.createBiquadFilter();
  body.type = 'highpass';
  body.frequency.value = 260;
  body.connect(drive);
  drive.connect(envelope);

  // The mouth: three resonances that open from a wide "ah" and close toward an "oh".
  const formants = [
    { from: 880, to: 640, q: 5, gain: 1 },
    { from: 1450, to: 1000, q: 6, gain: 0.75 },
    { from: 2900, to: 2500, q: 8, gain: 0.4 },
  ].map(({ from, to, q, gain }) => {
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.linearRampToValueAtTime(to, t + length);
    const level = context.createGain();
    level.gain.value = gain;
    filter.connect(level);
    level.connect(body);
    return filter;
  });

  const throat = context.createGain();
  throat.gain.value = 0.9;
  for (const filter of formants) throat.connect(filter);

  // Pitch: leaps up, holds high and wavering, then falls away.
  const voices = [0, 9].map((cents) => {
    const osc = context.createOscillator();
    osc.type = 'sawtooth';
    osc.detune.value = cents;
    osc.frequency.setValueAtTime(430 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(880 * pitch, t + 0.18);
    osc.frequency.setTargetAtTime(800 * pitch, t + 0.3, 0.4);
    osc.frequency.setTargetAtTime(560 * pitch, t + length * 0.7, 0.3);
    osc.connect(throat);
    osc.start(t);
    osc.stop(t + length + 0.6);
    return osc;
  });
  const vibrato = context.createOscillator();
  vibrato.frequency.value = rand(5.5, 7.5);
  const vibratoDepth = context.createGain();
  vibratoDepth.gain.setValueAtTime(0, t);
  vibratoDepth.gain.linearRampToValueAtTime(28, t + 0.5);
  vibrato.connect(vibratoDepth);
  for (const osc of voices) vibratoDepth.connect(osc.frequency);
  vibrato.start(t);
  vibrato.stop(t + length + 0.6);

  // Breath torn through the voice.
  const hiss = context.createBufferSource();
  hiss.buffer = getLongNoise(context);
  hiss.loop = true;
  const hissTone = context.createBiquadFilter();
  hissTone.type = 'bandpass';
  hissTone.frequency.value = 2400;
  hissTone.Q.value = 0.9;
  const hissLevel = context.createGain();
  hissLevel.gain.value = 0.3;
  hiss.connect(hissTone);
  hissTone.connect(hissLevel);
  for (const filter of formants) hissLevel.connect(filter);
  hiss.start(t, Math.random() * 5);
  hiss.stop(t + length + 0.6);

  // Let go of everything once the last echo has died.
  window.setTimeout(() => {
    out.disconnect();
    dry.disconnect();
    send.disconnect();
    echoLevel.disconnect();
    echoTone.disconnect();
  }, (length + 9) * 1000);
}

/**
 * Starts the intermittent screams. Returns { stop() }, or null if audio is unavailable.
 * `volume` (about 0.05 to 0.3) is how loud each scream is.
 */
export function startMazeScreams({ volume = 0.18, firstInMs = 7000 } = {}) {
  const a = getAudio();
  if (!a) return null;
  resumeIfNeeded(a);

  const room = a.context.createConvolver();
  room.buffer = makeRoom(a.context, 4);
  const roomLevel = a.context.createGain();
  roomLevel.gain.value = 0.8;
  room.connect(roomLevel);
  roomLevel.connect(a.master);

  let timer = null;
  let stopped = false;

  function later(ms) {
    timer = window.setTimeout(() => {
      if (stopped) return;
      scream(a, room, volume * rand(0.7, 1.15));
      later(rand(14000, 28000)); // never constant: a long silence between screams
    }, ms);
  }
  later(firstInMs);

  return {
    stop() {
      stopped = true;
      window.clearTimeout(timer);
      // A scream already in flight is left to echo away on its own; only the room is let go after.
      window.setTimeout(() => roomLevel.disconnect(), 12000);
    },
  };
}

// ---------------------------------------------------------------------------------------
// The witch's laughter: now and then, somewhere behind you in the dark, a cackle.
// ---------------------------------------------------------------------------------------

// Simple deterministic PRNG so each laugh can be varied cleanly (and reproduced if seeded).
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// 4-band female vocal tract formants (F1, F2, F3, F4 in Hz).
// F4 adds the crisp vocal presence that keeps it from sounding hollow or bird-like.
const WITCH_VOWELS = {
  // Bright grinning "he/ae" — playful and cruel
  eh: { f: [720, 1950, 2950, 3650], q: [6.5, 8, 9, 10] },
  // Open "ha" — clear, mocking, theatrical
  ah: { f: [860, 1460, 2850, 3550], q: [6, 7.5, 9, 10] },
  // Darker sultry "uh/oh" — warm trailing exhale
  oh: { f: [540, 960, 2600, 3350], q: [5.5, 7, 8.5, 9.5] },
};

// Distinct laugh temperaments rotated/chosen with the seeded PRNG so no two laughs feel copied.
const LAUGH_STYLES = [
  'tease',   // slow, low, knowing "ha... ha... ha-ha..."
  'cascade', // accelerating wicked "ha-ha-ha-ha-ha!"
  'giggle',  // nimble, brighter, cruel "he-he-he... ha-ha..."
  'scoff',   // contemptuous "ha... ha-ha-haaa..."
];

/**
 * One synthesized laugh from a young, malevolent witch.
 * Uses a harmonic-rich glottal carrier routed strictly through 4 vocal-tract formants (no bare
 * sine/triangle hoot) with restrained pitch drop per syllable so it reads as human laughter rather
 * than a bird call, echoed through a dark cavern reverb.
 */
function cackle(a, room, volume, seed, lastStyleIndex) {
  const { context } = a;
  const r = makeRng(seed);
  const between = (min, max) => min + r() * (max - min);
  const t = context.currentTime + 0.05;

  // Never repeat the exact same temperament back-to-back.
  let styleIndex = Math.floor(r() * LAUGH_STYLES.length);
  if (styleIndex === lastStyleIndex) styleIndex = (styleIndex + 1) % LAUGH_STYLES.length;
  const style = LAUGH_STYLES[styleIndex];

  // Young woman's alto/mezzo register: grounded and seductive when low, sharp when lifted.
  const tonic = between(250, 310);
  const hz = (semis) => tonic * 2 ** (semis / 12);
  // Subtle vocal-tract size variation per laugh (0.94–1.07).
  const tract = between(0.94, 1.07);

  const syllables = [];
  let at = t;
  const pushSyllable = ({ dur, gap, semis, drop, strength, vowel, breath }) => {
    syllables.push({
      start: at,
      dur,
      semis: semis + between(-0.35, 0.35),
      drop,
      strength,
      vowel,
      breath,
    });
    at += dur + gap;
  };

  if (style === 'tease') {
    const count = 4 + Math.floor(r() * 2);
    const contour = [0, 1.2, 2.8, 1.5, -0.4];
    for (let i = 0; i < count; i += 1) {
      pushSyllable({
        dur: between(0.11, 0.145),
        gap: i < 2 ? between(0.18, 0.25) : between(0.08, 0.12),
        semis: contour[i % contour.length],
        drop: between(-1.2, -0.6),
        strength: 0.72 + (i / count) * 0.22,
        vowel: i < 2 ? 'ah' : 'eh',
        breath: 0.14,
      });
    }
  } else if (style === 'cascade') {
    const count = 5 + Math.floor(r() * 3);
    const arc = [0.5, 2.5, 4.5, 5.5, 4.2, 2.8, 1.2, -0.2];
    for (let i = 0; i < count; i += 1) {
      const p = i / Math.max(1, count - 1);
      pushSyllable({
        dur: between(0.085, 0.115),
        gap: (0.14 - 0.055 * Math.sin(p * Math.PI)) * between(0.9, 1.15),
        semis: arc[i % arc.length],
        drop: between(-1.6, -0.9),
        strength: 0.8 + 0.2 * Math.sin(p * Math.PI),
        vowel: p > 0.25 && p < 0.75 ? 'eh' : 'ah',
        breath: 0.11,
      });
    }
  } else if (style === 'giggle') {
    const count = 5 + Math.floor(r() * 2);
    const arc = [3, 4.2, 3.4, 5, 2.8, 1.5];
    for (let i = 0; i < count; i += 1) {
      pushSyllable({
        dur: between(0.075, 0.105),
        gap: i === 2 ? between(0.14, 0.19) : between(0.065, 0.095),
        semis: arc[i % arc.length],
        drop: between(-1.3, -0.7),
        strength: 0.76 + (i % 2 === 0 ? 0.14 : 0),
        vowel: i < 3 ? 'eh' : 'ah',
        breath: 0.13,
      });
    }
  } else {
    // scoff: deliberate opening, quick mocking flick, lingering exhale
    const arc = [0.8, 3.2, 2.4, 1.0];
    for (let i = 0; i < arc.length; i += 1) {
      pushSyllable({
        dur: between(0.095, 0.13),
        gap: i === 0 ? between(0.18, 0.24) : between(0.07, 0.1),
        semis: arc[i],
        drop: between(-1.5, -0.8),
        strength: 0.78 + i * 0.06,
        vowel: i === 1 ? 'eh' : 'ah',
        breath: 0.15,
      });
    }
  }

  // Final knowing exhale: short, velvety, slightly seductive fall into her low register.
  const finalStart = at + between(0.08, 0.14);
  const finalDur = style === 'scoff' ? between(0.55, 0.72) : between(0.36, 0.52);
  const length = finalStart + finalDur - t;

  const out = context.createGain();
  out.gain.value = volume;

  // Close behind you, shifting across the room each time.
  const panner = context.createStereoPanner();
  panner.pan.value = between(-0.5, 0.5);
  out.connect(panner);

  const presence = context.createBiquadFilter();
  presence.type = 'lowpass';
  presence.frequency.value = between(3800, 4400);
  panner.connect(presence);

  // Dry voice close enough to feel intimate, heavy dark cave reverb trailing behind.
  const dry = context.createGain();
  dry.gain.value = 0.85;
  presence.connect(dry);
  dry.connect(a.master);

  const send = context.createGain();
  send.gain.value = between(1.05, 1.35);
  presence.connect(send);
  send.connect(room);

  // Ominous dark wall bounce feeding into the cavern reverb.
  const echo = context.createDelay(1.5);
  echo.delayTime.value = between(0.28, 0.42);
  const echoTone = context.createBiquadFilter();
  echoTone.type = 'lowpass';
  echoTone.frequency.value = 1850;
  const echoFeedback = context.createGain();
  echoFeedback.gain.value = 0.34;
  const echoLevel = context.createGain();
  echoLevel.gain.value = 0.44;
  presence.connect(echo);
  echo.connect(echoTone);
  echoTone.connect(echoFeedback);
  echoFeedback.connect(echo);
  echoTone.connect(echoLevel);
  echoLevel.connect(a.master);
  echoTone.connect(room);

  // Subtle vocal bite/warmth *after* the formants.
  const warmth = context.createWaveShaper();
  warmth.curve = distortionCurve(1.4);
  warmth.oversample = '2x';
  const body = context.createBiquadFilter();
  body.type = 'highpass';
  body.frequency.value = 180;
  body.connect(warmth);
  warmth.connect(out);

  // Parallel 4-band formant filter bank. Everything voiced flows through here (no hollow sine bleed).
  const startVowel = WITCH_VOWELS[syllables[0].vowel];
  const formants = [0, 1, 2, 3].map((index) => {
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = startVowel.q[index];
    filter.frequency.setValueAtTime(startVowel.f[index] * tract, t);
    const level = context.createGain();
    level.gain.value = [1.1, 0.9, 0.55, 0.32][index];
    filter.connect(level);
    level.connect(body);
    return filter;
  });

  // Gentle breath filter for the short "h" attack on each syllable.
  const breathBus = context.createBiquadFilter();
  breathBus.type = 'bandpass';
  breathBus.frequency.value = 2200 * tract;
  breathBus.Q.value = 0.9;
  breathBus.connect(body);

  const hiss = context.createBufferSource();
  hiss.buffer = getLongNoise(context);
  hiss.loop = true;
  hiss.start(t, r() * 5);
  hiss.stop(t + length + 0.3);

  const shiftFormants = (vowelKey, when, ramp = 0.025) => {
    const v = WITCH_VOWELS[vowelKey];
    for (let i = 0; i < formants.length; i += 1) {
      formants[i].frequency.setTargetAtTime(v.f[i] * tract, when, ramp);
      formants[i].Q.setTargetAtTime(v.q[i], when, ramp);
    }
  };

  /** One crisp, harmonic-rich "ha" / "he" syllable (no steep bird-like pitch sweep). */
  const playSyllable = ({ start, dur, semis, drop, strength, vowel, breath }) => {
    shiftFormants(vowel, Math.max(t, start - 0.01), 0.02);

    // Subtle aspirated "h" onset — explicitly zeroed so it never blasts before `start`.
    const bGain = context.createGain();
    bGain.gain.value = 0;
    const bStart = Math.max(t, start - 0.018);
    bGain.gain.setValueAtTime(0.0001, bStart);
    bGain.gain.linearRampToValueAtTime(breath * strength, start + 0.01);
    bGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.05);
    hiss.connect(bGain);
    bGain.connect(breathBus);

    // Voiced core: punchy onset, brief steady vowel, clean release.
    const vGain = context.createGain();
    vGain.gain.value = 0;
    vGain.gain.setValueAtTime(0.0001, start);
    vGain.gain.linearRampToValueAtTime(strength, start + 0.014);
    vGain.gain.setTargetAtTime(strength * 0.72, start + dur * 0.4, dur * 0.2);
    vGain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    for (const filter of formants) vGain.connect(filter);

    const fStart = hz(semis);
    const fEnd = hz(semis + drop);

    // Subtle fast vocal flutter (tiny micro-vibrato) so it feels alive, not flat synth.
    const flutter = context.createOscillator();
    flutter.frequency.value = between(7, 9);
    const flutterDepth = context.createGain();
    flutterDepth.gain.value = between(2, 4);
    flutter.connect(flutterDepth);
    flutter.start(start);
    flutter.stop(start + dur + 0.04);

    // Harmonic-rich glottal pair: two slightly detuned sawtooth waves (zero bare sine/triangle hoot).
    for (const [detune, gain] of [[-5, 0.55], [5.5, 0.55]]) {
      const osc = context.createOscillator();
      const oscGain = context.createGain();
      osc.type = 'sawtooth';
      osc.detune.value = detune;
      oscGain.gain.value = gain;
      osc.frequency.setValueAtTime(fStart, start);
      osc.frequency.exponentialRampToValueAtTime(fEnd, start + dur);
      flutterDepth.connect(osc.frequency);
      osc.connect(oscGain);
      oscGain.connect(vGain);
      osc.start(start);
      osc.stop(start + dur + 0.04);
    }
  };

  for (const syllable of syllables) playSyllable(syllable);

  // Final velvety exhale sliding from "ah" toward "oh" with subtle vibrato.
  shiftFormants('ah', finalStart, 0.025);
  shiftFormants('oh', finalStart + finalDur * 0.25, finalDur * 0.35);

  const finalBreath = context.createGain();
  finalBreath.gain.value = 0;
  finalBreath.gain.setValueAtTime(0.0001, Math.max(t, finalStart - 0.015));
  finalBreath.gain.linearRampToValueAtTime(0.16, finalStart + 0.02);
  finalBreath.gain.exponentialRampToValueAtTime(0.0001, finalStart + finalDur * 0.85);
  hiss.connect(finalBreath);
  finalBreath.connect(breathBus);

  const finalVoice = context.createGain();
  finalVoice.gain.value = 0;
  finalVoice.gain.setValueAtTime(0.0001, finalStart);
  finalVoice.gain.linearRampToValueAtTime(0.75, finalStart + 0.025);
  finalVoice.gain.setTargetAtTime(0.45, finalStart + finalDur * 0.3, finalDur * 0.25);
  finalVoice.gain.exponentialRampToValueAtTime(0.0001, finalStart + finalDur);
  for (const filter of formants) finalVoice.connect(filter);

  const vibrato = context.createOscillator();
  vibrato.frequency.value = between(5.0, 6.2);
  const vibratoDepth = context.createGain();
  vibratoDepth.gain.setValueAtTime(0, finalStart);
  vibratoDepth.gain.linearRampToValueAtTime(7, finalStart + finalDur * 0.5);
  vibratoDepth.gain.linearRampToValueAtTime(2.5, finalStart + finalDur);
  vibrato.connect(vibratoDepth);
  vibrato.start(finalStart);
  vibrato.stop(finalStart + finalDur + 0.05);

  const exhaleStart = hz(1.2);
  const exhaleEnd = hz(-3.5);
  for (const [detune, gain] of [[-4.5, 0.52], [4.5, 0.52]]) {
    const osc = context.createOscillator();
    const oscGain = context.createGain();
    osc.type = 'sawtooth';
    osc.detune.value = detune;
    oscGain.gain.value = gain;
    osc.frequency.setValueAtTime(exhaleStart, finalStart);
    osc.frequency.exponentialRampToValueAtTime(exhaleEnd, finalStart + finalDur);
    vibratoDepth.connect(osc.frequency);
    osc.connect(oscGain);
    oscGain.connect(finalVoice);
    osc.start(finalStart);
    osc.stop(finalStart + finalDur + 0.05);
  }

  window.setTimeout(() => {
    out.disconnect();
    dry.disconnect();
    send.disconnect();
    echoLevel.disconnect();
    echoTone.disconnect();
  }, (length + 10) * 1000);

  return styleIndex;
}

/**
 * Starts the witch's intermittent laughter. Returns { stop() }, or null if audio is unavailable.
 * `volume` (about 0.05 to 0.3) is how loud each laugh is.
 * `seed` optionally seeds the per-laugh variation sequence.
 */
export function startWitchLaughter({
  volume = 0.2,
  firstInMs = 5000,
  seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0,
} = {}) {
  const a = getAudio();
  if (!a) return null;
  resumeIfNeeded(a);

  const room = a.context.createConvolver();
  room.buffer = makeRoom(a.context, 4.5);
  const roomLevel = a.context.createGain();
  roomLevel.gain.value = 0.95;
  room.connect(roomLevel);
  roomLevel.connect(a.master);

  let timer = null;
  let stopped = false;
  let laughIndex = 0;
  let lastStyleIndex = -1;
  const rng = makeRng(seed);

  function later(ms) {
    timer = window.setTimeout(() => {
      if (stopped) return;
      const laughSeed = (seed + Math.imul(++laughIndex, 0x9e3779b1)) >>> 0;
      const volMod = 0.8 + rng() * 0.3;
      lastStyleIndex = cackle(a, room, volume * volMod, laughSeed, lastStyleIndex);
      later(9000 + rng() * 10000); // never constant: she laughs, and then the dark is quiet
    }, ms);
  }
  later(firstInMs);

  return {
    stop() {
      stopped = true;
      window.clearTimeout(timer);
      window.setTimeout(() => roomLevel.disconnect(), 12000);
    },
  };
}

// ---------------------------------------------------------------------------------------
// Adventurers' Guild ambience: gentle Dorian plucked lute loop + soft indoor hearth crackle.
// ---------------------------------------------------------------------------------------

const GUILD_MUTE_KEY = 'witch.guildMute';

function readGuildMute() {
  try {
    return localStorage.getItem(GUILD_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveGuildMute(muted) {
  try {
    localStorage.setItem(GUILD_MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

// Warm D Dorian progression (frequencies in Hz): Dm -> C -> G -> Am
const LUTE_CHORDS = [
  [146.83, 220.0, 261.63, 349.23, 293.66, 220.0],
  [130.81, 196.0, 246.94, 329.63, 261.63, 196.0],
  [196.0, 246.94, 293.66, 392.0, 293.66, 246.94],
  [110.0, 164.81, 220.0, 293.66, 261.63, 196.0],
];

function pluckLute(a, dest, freq, time, volume) {
  const { context } = a;
  const osc = context.createOscillator();
  const sub = context.createOscillator();
  osc.type = 'triangle';
  sub.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, time);
  sub.frequency.setValueAtTime(freq, time);

  const subGain = context.createGain();
  subGain.gain.value = 0.22;

  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(2600, freq * 6.5), time);
  filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.6), time + 0.9);

  const env = context.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(volume, time + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, time + 1.55);

  osc.connect(filter);
  sub.connect(subGain);
  subGain.connect(filter);
  filter.connect(env);
  env.connect(dest);

  osc.start(time);
  sub.start(time);
  osc.stop(time + 1.65);
  sub.stop(time + 1.65);
}

/**
 * Starts calm tavern lute music and indoor hearth crackle for the Guild Hall.
 * Returns { setOutdoor(bool), setMuted(bool), isMuted(), stop() }.
 */
export function startGuildAmbience({ outdoor = false } = {}) {
  const a = getAudio();
  if (!a) return null;
  const { context } = a;
  resumeIfNeeded(a);

  let muted = readGuildMute();
  let isOutdoor = Boolean(outdoor);
  let stopped = false;

  const now = context.currentTime;
  const master = context.createGain();
  master.gain.setValueAtTime(muted ? 0.0001 : 0.12, now);
  master.connect(a.master);

  const room = context.createConvolver();
  room.buffer = makeRoom(context, 1.9);
  const roomWet = context.createGain();
  roomWet.gain.value = 0.38;
  room.connect(roomWet);
  roomWet.connect(master);

  const luteBus = context.createGain();
  luteBus.gain.setValueAtTime(isOutdoor ? 0.55 : 1, now);
  luteBus.connect(master);
  luteBus.connect(room);

  // Hearth crackle: soft warm low-mid rumble + occasional crisp pop impulses.
  const hearthBus = context.createGain();
  hearthBus.gain.setValueAtTime(isOutdoor ? 0.0001 : 0.35, now);
  hearthBus.connect(master);

  const rumble = loopingNoise(context);
  const rumbleFilter = context.createBiquadFilter();
  rumbleFilter.type = 'lowpass';
  rumbleFilter.frequency.value = 260;
  const rumbleGain = context.createGain();
  rumbleGain.gain.value = 0.45;
  rumble.connect(rumbleFilter);
  rumbleFilter.connect(rumbleGain);
  rumbleGain.connect(hearthBus);

  let chordIdx = 0;
  let noteIdx = 0;
  const luteTimer = window.setInterval(() => {
    if (stopped || muted || context.state !== 'running') return;
    const chord = LUTE_CHORDS[chordIdx];
    const freq = chord[noteIdx];
    const t = context.currentTime + 0.03;
    pluckLute(a, luteBus, freq, t, noteIdx === 0 ? 0.52 : 0.34);
    noteIdx += 1;
    if (noteIdx >= chord.length) {
      noteIdx = 0;
      chordIdx = (chordIdx + 1) % LUTE_CHORDS.length;
    }
  }, 680);

  const crackleTimer = window.setInterval(() => {
    if (stopped || muted || isOutdoor || context.state !== 'running') return;
    if (Math.random() > 0.42) return;
    const t = context.currentTime + 0.02;
    const pop = context.createBufferSource();
    pop.buffer = noise;
    const bp = context.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = rand(1400, 3800);
    bp.Q.value = 2.5;
    const g = context.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(rand(0.08, 0.22), t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + rand(0.015, 0.04));
    pop.connect(bp);
    bp.connect(g);
    g.connect(hearthBus);
    pop.start(t, Math.random() * 1.2, 0.06);
  }, 320);

  function setOutdoor(next) {
    isOutdoor = Boolean(next);
    const t = context.currentTime;
    luteBus.gain.setTargetAtTime(isOutdoor ? 0.5 : 1, t, 0.35);
    hearthBus.gain.setTargetAtTime(isOutdoor ? 0.0001 : 0.35, t, 0.35);
  }

  function setMuted(next) {
    muted = Boolean(next);
    saveGuildMute(muted);
    const t = context.currentTime;
    master.gain.setTargetAtTime(muted ? 0.0001 : 0.12, t, 0.15);
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    window.clearInterval(luteTimer);
    window.clearInterval(crackleTimer);
    const t = context.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(0.0001, t, 0.18);
    window.setTimeout(() => {
      try {
        rumble.stop();
      } catch {
        // already stopped
      }
      master.disconnect();
      room.disconnect();
    }, 900);
  }

  return {
    setOutdoor,
    setMuted,
    isMuted: () => muted,
    stop,
  };
}

// ---------------------------------------------------------------------------------------
// The Butcher's Cellar (Eliminate the Slimes): damp stone room ambience, echoing water
// drips, wet squelches, purple acid spit/fizz, armored clinks, green core cue, tiered
// shatter splashes, wave surge, and cellar victory chime.
// ---------------------------------------------------------------------------------------

function slimeSquelch(a, dest, startTime, { baseFreq = 140, endFreq = 320, duration = 0.22, gainPeak = 0.16 } = {}) {
  const { context } = a;
  const osc = context.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(baseFreq, startTime);
  osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration * 0.42);
  osc.frequency.exponentialRampToValueAtTime(Math.max(55, baseFreq * 0.65), startTime + duration);

  const lpf = context.createBiquadFilter();
  lpf.type = 'bandpass';
  lpf.frequency.setValueAtTime(baseFreq * 2.2, startTime);
  lpf.frequency.exponentialRampToValueAtTime(endFreq * 1.9, startTime + duration * 0.5);
  lpf.Q.value = 3.2;

  const g = context.createGain();
  g.gain.setValueAtTime(0.0001, startTime);
  g.gain.linearRampToValueAtTime(gainPeak, startTime + 0.025);
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(lpf);
  lpf.connect(g);
  g.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.04);
}

/**
 * Starts damp cellar ambience with echoing water drips and living slime churn.
 * Returns { setIntensity(0..1), stop() } or null if Web Audio is unavailable.
 */
export function startCellarAmbience() {
  const a = getAudio();
  if (!a) return null;
  const { context } = a;
  resumeIfNeeded(a);

  let intensity = 0.25;
  let stopped = false;
  const now = context.currentTime;

  const out = context.createGain();
  out.gain.setValueAtTime(0.0001, now);
  out.gain.linearRampToValueAtTime(0.18, now + 1.4);
  out.connect(a.master);

  const room = context.createConvolver();
  room.buffer = makeRoom(context, 1.8);
  const wet = context.createGain();
  wet.gain.value = 0.42;
  room.connect(wet);
  wet.connect(out);

  // Damp stone air drone
  const air = loopingNoise(context);
  const airFilter = context.createBiquadFilter();
  airFilter.type = 'lowpass';
  airFilter.frequency.value = 210;
  const airGain = context.createGain();
  airGain.gain.value = 0.26;
  air.connect(airFilter);
  airFilter.connect(airGain);
  airGain.connect(out);

  // Periodic echoing water drips & wet slime bubbles
  const dripTimer = window.setInterval(() => {
    if (stopped || context.state !== 'running') return;
    const t = context.currentTime + 0.02;

    if (Math.random() < 0.34) {
      const f = rand(980, 1520);
      const osc = context.createOscillator();
      const g = context.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.72, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.45, t + 0.048);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(rand(0.08, 0.14), t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(room);
      osc.start(t);
      osc.stop(t + 0.14);
    }

    if (Math.random() < 0.28 + intensity * 0.5) {
      slimeSquelch(a, out, t, {
        baseFreq: rand(95, 165),
        endFreq: rand(220, 420),
        duration: rand(0.14, 0.26),
        gainPeak: rand(0.08, 0.16) * (0.65 + intensity * 0.65),
      });
    }
  }, 540);

  return {
    setIntensity(value) {
      intensity = Math.max(0, Math.min(1, Number(value) || 0));
      const t = context.currentTime;
      airFilter.frequency.setTargetAtTime(190 + intensity * 140, t, 0.4);
      airGain.gain.setTargetAtTime(0.22 + intensity * 0.16, t, 0.4);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      window.clearInterval(dripTimer);
      const t = context.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setTargetAtTime(0.0001, t, 0.18);
      window.setTimeout(() => {
        try {
          air.stop();
        } catch {
          // already stopped
        }
        out.disconnect();
        room.disconnect();
      }, 750);
    },
  };
}

/** Pressurized wet squirt + purple acid air-fizz when a slime launches acid spit. */
export function playSlimeSpit() {
  const a = getAudio();
  if (!a) return;
  resumeIfNeeded(a);
  const t = a.context.currentTime;

  slimeSquelch(a, a.master, t, { baseFreq: 210, endFreq: 520, duration: 0.14, gainPeak: 0.24 });
  noiseBurst(a, {
    start: t + 0.015,
    type: 'bandpass',
    frequency: 2600,
    endFrequency: 1100,
    peak: 0.34,
    decay: 0.18,
  });
  noiseBurst(a, {
    start: t,
    type: 'highpass',
    frequency: 4200,
    endFrequency: 2100,
    peak: 0.18,
    decay: 0.12,
  });
}

/** Solid oak-and-iron shield thump + metallic clank + deflective acid sizzle. */
export function playShieldBlock() {
  const a = getAudio();
  if (!a) return;
  resumeIfNeeded(a);
  const t = a.context.currentTime;

  // Heavy shield impact thump
  boom(a, { start: t, from: 210, to: 68, sweep: 0.1, peak: 0.62, decay: 0.14 });

  // Metallic rim clank
  const osc = a.context.createOscillator();
  const overtone = a.context.createOscillator();
  const g = a.context.createGain();
  osc.type = 'triangle';
  overtone.type = 'square';
  osc.frequency.setValueAtTime(520, t);
  osc.frequency.exponentialRampToValueAtTime(340, t + 0.085);
  overtone.frequency.setValueAtTime(1180, t);
  overtone.frequency.exponentialRampToValueAtTime(860, t + 0.06);

  const bp = a.context.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1150;
  bp.Q.value = 2.6;

  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.18, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

  osc.connect(bp);
  overtone.connect(bp);
  bp.connect(g);
  g.connect(a.master);
  osc.start(t);
  overtone.start(t);
  osc.stop(t + 0.16);
  overtone.stop(t + 0.16);

  // Brief acid sizzle sliding off the iron face
  noiseBurst(a, {
    start: t + 0.015,
    type: 'highpass',
    frequency: 3100,
    endFrequency: 1800,
    peak: 0.22,
    decay: 0.14,
  });
}

/** Backwards-compatible alias now routed to the shield block sound. */
export function playSlimeDodge() {
  playShieldBlock();
}

/** Brief sharp acid hiss and stinging contact on a half-heart graze. */
export function playAcidGraze() {
  const a = getAudio();
  if (!a) return;
  resumeIfNeeded(a);
  const t = a.context.currentTime;

  noiseBurst(a, {
    start: t,
    type: 'highpass',
    frequency: 2800,
    endFrequency: 900,
    peak: 0.52,
    decay: 0.28,
  });
  boom(a, { start: t, from: 170, to: 68, sweep: 0.11, peak: 0.5, decay: 0.15 });
}

/** Heavy wet splat + corrosive fizz + low chest thud on a direct acid hit. */
export function playAcidHit() {
  const a = getAudio();
  if (!a) return;
  resumeIfNeeded(a);
  const t = a.context.currentTime;

  boom(a, { start: t, from: 145, to: 42, sweep: 0.18, peak: 1.05, decay: 0.28 });
  noiseBurst(a, {
    start: t,
    type: 'lowpass',
    frequency: 3600,
    endFrequency: 320,
    peak: 0.72,
    decay: 0.34,
  });
  noiseBurst(a, {
    start: t + 0.02,
    type: 'highpass',
    frequency: 2400,
    endFrequency: 1200,
    peak: 0.52,
    decay: 0.44,
  });
  slimeSquelch(a, a.master, t, { baseFreq: 240, endFreq: 90, duration: 0.25, gainPeak: 0.25 });
}

/** Dull metallic deflection clink when clicking an armored red core. */
export function playCoreArmoredClink() {
  const a = getAudio();
  if (!a) return;
  resumeIfNeeded(a);
  const t = a.context.currentTime;

  const osc1 = a.context.createOscillator();
  const osc2 = a.context.createOscillator();
  const g = a.context.createGain();
  osc1.type = 'triangle';
  osc2.type = 'square';
  osc1.frequency.setValueAtTime(310, t);
  osc1.frequency.exponentialRampToValueAtTime(220, t + 0.09);
  osc2.frequency.setValueAtTime(487, t);
  osc2.frequency.exponentialRampToValueAtTime(360, t + 0.07);

  const bp = a.context.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 620;
  bp.Q.value = 2.4;

  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.18, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

  osc1.connect(bp);
  osc2.connect(bp);
  bp.connect(g);
  g.connect(a.master);
  osc1.start(t);
  osc2.start(t);
  osc1.stop(t + 0.14);
  osc2.stop(t + 0.14);
}

/** Crisp high crystal ping when a core snaps from armored red to vulnerable green. */
export function playCoreVulnerableCue() {
  const a = getAudio();
  if (!a) return;
  resumeIfNeeded(a);
  const t = a.context.currentTime;

  const osc = a.context.createOscillator();
  const overtone = a.context.createOscillator();
  const g = a.context.createGain();
  osc.type = 'sine';
  overtone.type = 'triangle';
  osc.frequency.setValueAtTime(1046.5, t); // C6
  overtone.frequency.setValueAtTime(1567.98, t); // G6
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.09, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
  osc.connect(g);
  overtone.connect(g);
  g.connect(a.master);
  osc.start(t);
  overtone.start(t);
  osc.stop(t + 0.2);
  overtone.stop(t + 0.2);
}

/**
 * Tiered core shatter & wet gel collapse splash.
 * tier: 'intact' (clean luminous chime) | 'damaged' (cracked mid-chord) | 'shattered' (brittle dust pop)
 */
export function playCoreShatter(tier = 'intact') {
  const a = getAudio();
  if (!a) return;
  resumeIfNeeded(a);
  const t = a.context.currentTime;

  // Collapsing gel splash common to all kills
  slimeSquelch(a, a.master, t + 0.02, {
    baseFreq: 190,
    endFreq: 75,
    duration: 0.34,
    gainPeak: 0.26,
  });
  noiseBurst(a, {
    start: t + 0.01,
    type: 'bandpass',
    frequency: tier === 'shattered' ? 3800 : 2800,
    endFrequency: 900,
    peak: tier === 'shattered' ? 0.56 : 0.34,
    decay: tier === 'shattered' ? 0.24 : 0.18,
  });

  const freqs =
    tier === 'intact'
      ? [783.99, 1046.5, 1318.51, 1567.98]
      : tier === 'damaged'
        ? [587.33, 830.61, 1108.73]
        : [420, 610];

  freqs.forEach((f, i) => {
    const osc = a.context.createOscillator();
    const g = a.context.createGain();
    osc.type = tier === 'shattered' ? 'triangle' : 'sine';
    const start = t + i * 0.032;
    osc.frequency.setValueAtTime(f, start);
    if (tier === 'shattered') {
      osc.frequency.exponentialRampToValueAtTime(f * 0.62, start + 0.14);
    }
    const peak = tier === 'intact' ? 0.13 : tier === 'damaged' ? 0.1 : 0.09;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, start + (tier === 'intact' ? 0.36 : 0.2));
    osc.connect(g);
    g.connect(a.master);
    osc.start(start);
    osc.stop(start + 0.42);
  });
}

/** Heavy wet drop thud and swelling gel churn as a new wave spills into the cellar. */
export function playWaveSurge(waveNum = 2) {
  const a = getAudio();
  if (!a) return;
  resumeIfNeeded(a);
  const t = a.context.currentTime;
  const count = Math.min(4, Math.max(1, waveNum));

  for (let i = 0; i < count; i += 1) {
    const at = t + i * 0.13;
    boom(a, { start: at, from: 118 + i * 8, to: 38, sweep: 0.2, peak: 0.65, decay: 0.32 });
    slimeSquelch(a, a.master, at + 0.02, {
      baseFreq: 95 + i * 18,
      endFreq: 250 + i * 24,
      duration: 0.32,
      gainPeak: 0.18,
    });
  }
}

/** Evaporating steam hiss and warm crystalline chord as the cellar clears. */
export function playCellarVictory() {
  const a = getAudio();
  if (!a) return;
  resumeIfNeeded(a);
  const t = a.context.currentTime;

  noiseBurst(a, {
    start: t,
    type: 'highpass',
    frequency: 1900,
    endFrequency: 4800,
    peak: 0.22,
    decay: 1.05,
  });

  const chord = [392.0, 493.88, 587.33, 783.99, 987.77]; // G major crystalline resolve
  chord.forEach((f, idx) => {
    const start = t + idx * 0.095;
    const osc = a.context.createOscillator();
    const g = a.context.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.11, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 1.25);
    osc.connect(g);
    g.connect(a.master);
    osc.start(start);
    osc.stop(start + 1.35);
  });
}
