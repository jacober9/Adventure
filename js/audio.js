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
const LEVEL_IDLE = 0.1;
const LEVEL_PEAK = 0.25;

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

/**
 * One laugh: a low, breathy, drawn-out "ha... ha... ha-ha-ha" with a lilt in it. Each "ha" is its
 * own breath, a puff of air and a short voiced sigh that falls, with silence between. It starts
 * slow and deliberate, quickens, then lets go in a long dark exhale that growls at the bottom.
 */
function cackle(a, room, volume) {
  const { context } = a;
  const t = context.currentTime + 0.05;

  const tonic = rand(200, 240); // low and smoky
  const hz = (semis) => tonic * 2 ** (semis / 12);

  // The "ha"s. Slow at first, then they tumble over one another; a lilt rides over the run,
  // rising toward the middle and sinking toward the end.
  const count = Math.floor(rand(6, 9));
  const spacings = [];
  for (let i = 0; i < count; i += 1) {
    const slow = 0.34 - 0.16 * Math.min(1, i / (count * 0.6)); // 0.34s apart, closing to 0.18s
    spacings.push(slow * rand(0.88, 1.12));
  }
  const syllables = [];
  let at = t;
  for (let i = 0; i < count; i += 1) {
    const progress = i / (count - 1);
    const lilt = 5 * Math.sin(progress * Math.PI * 0.9) - 2.5 * progress + (i % 2 === 0 ? 0.8 : -0.4);
    syllables.push({
      start: at,
      semis: lilt + rand(-0.4, 0.4),
      strength: 0.55 + 0.45 * Math.sin(Math.min(1, progress * 1.2 + 0.1) * Math.PI * 0.85),
      open: i < 2 ? 0.7 : 1, // the first couple are held back, almost chuckled
    });
    at += spacings[i];
  }
  const finalStart = at + 0.06;
  const finalDur = rand(1.1, 1.5);
  const lastSemis = syllables[count - 1].semis;
  const length = finalStart + finalDur - t;

  const out = context.createGain();
  out.gain.value = volume;

  // Near, and off to one side.
  const panner = context.createStereoPanner();
  panner.pan.value = rand(-0.5, 0.5);
  out.connect(panner);
  const distance = context.createBiquadFilter();
  distance.type = 'lowpass';
  distance.frequency.value = 3200;
  panner.connect(distance);

  const dry = context.createGain();
  dry.gain.value = 0.8;
  distance.connect(dry);
  dry.connect(a.master);
  const send = context.createGain();
  send.gain.value = 0.8;
  distance.connect(send);
  send.connect(room);

  const drive = context.createWaveShaper();
  drive.curve = distortionCurve(1.8);
  drive.oversample = '2x';
  const body = context.createBiquadFilter();
  body.type = 'highpass';
  body.frequency.value = 150;
  body.connect(drive);
  drive.connect(out);

  // The mouth: an open "ah" ("ha"), darkening toward "oh" on the last long breath.
  const AH = [720, 1180, 2650];
  const OH = [450, 820, 2500];
  const formants = [0, 1, 2].map((index) => {
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = [4, 5, 7][index];
    const level = context.createGain();
    level.gain.value = [1, 0.7, 0.3][index];
    filter.connect(level);
    level.connect(body);
    filter.frequency.setValueAtTime(AH[index], t);
    filter.frequency.setValueAtTime(AH[index], finalStart);
    filter.frequency.linearRampToValueAtTime(OH[index], finalStart + finalDur);
    return filter;
  });

  const voice = context.createGain();
  voice.gain.setValueAtTime(0.0001, t);
  const throat = context.createGain();
  throat.gain.value = 0.9;
  throat.connect(voice);
  for (const filter of formants) voice.connect(filter);

  // Two voices, a hair apart: she sounds like more than one of her.
  const oscillators = [-16, 19].map((cents) => {
    const osc = context.createOscillator();
    osc.type = 'sawtooth';
    osc.detune.value = cents;
    osc.connect(throat);
    osc.start(t);
    osc.stop(t + length + 0.6);
    return osc;
  });
  for (const osc of oscillators) osc.frequency.setValueAtTime(hz(syllables[0].semis), t);

  // A low growl, only under the last breath, where the sweetness turns.
  const growlOsc = context.createOscillator();
  growlOsc.type = 'sawtooth';
  const growl = context.createGain();
  growl.gain.setValueAtTime(0.0001, t);
  growlOsc.connect(growl);
  growl.connect(voice);
  growlOsc.start(t);
  growlOsc.stop(t + length + 0.6);
  const growlShake = context.createOscillator();
  growlShake.frequency.value = 36;
  const growlShakeDepth = context.createGain();
  growlShakeDepth.gain.value = 0.35;
  growlShake.connect(growlShakeDepth);
  growlShakeDepth.connect(growl.gain);
  growlShake.start(t);
  growlShake.stop(t + length + 0.6);

  // Breath: a puff of air at the front of every "ha". This is most of what makes it a laugh.
  const breath = context.createGain();
  breath.gain.setValueAtTime(0.0001, t);
  const hiss = context.createBufferSource();
  hiss.buffer = getLongNoise(context);
  hiss.loop = true;
  const hissTone = context.createBiquadFilter();
  hissTone.type = 'bandpass';
  hissTone.frequency.value = 1700;
  hissTone.Q.value = 0.7;
  hiss.connect(hissTone);
  hissTone.connect(breath);
  for (const filter of formants) breath.connect(filter);
  hiss.start(t, Math.random() * 5);
  hiss.stop(t + length + 0.6);

  // Only the last breath wavers.
  const vibrato = context.createOscillator();
  vibrato.frequency.value = rand(4.6, 5.6);
  const vibratoDepth = context.createGain();
  vibratoDepth.gain.setValueAtTime(0, t);
  vibratoDepth.gain.setValueAtTime(0, finalStart);
  vibratoDepth.gain.linearRampToValueAtTime(30, finalStart + finalDur * 0.6);
  vibrato.connect(vibratoDepth);
  for (const osc of oscillators) vibratoDepth.connect(osc.frequency);
  vibrato.start(t);
  vibrato.stop(t + length + 0.6);

  // Each "ha": air, then a short voiced sigh that starts a little high and falls. Then nothing.
  for (const syllable of syllables) {
    const { start, semis, strength, open } = syllable;
    const top = hz(semis + 2.2);
    const bottom = hz(semis - 1.8);
    for (const osc of oscillators) {
      osc.frequency.setValueAtTime(top, start);
      osc.frequency.exponentialRampToValueAtTime(bottom, start + 0.13);
    }
    breath.gain.setValueAtTime(0.0001, start - 0.015);
    breath.gain.linearRampToValueAtTime(0.75 * strength, start + 0.012);
    breath.gain.setTargetAtTime(0.0001, start + 0.02, 0.028);
    voice.gain.setValueAtTime(0.0001, start + 0.02);
    voice.gain.linearRampToValueAtTime(strength * open, start + 0.05);
    voice.gain.setTargetAtTime(0.0001, start + 0.06, 0.035);
  }

  // The last breath: a long, falling "haaah". The air stays, the voice sinks, the growl rises.
  const sunk = hz(lastSemis - 10);
  for (const osc of oscillators) {
    osc.frequency.setValueAtTime(hz(lastSemis + 1), finalStart);
    osc.frequency.setTargetAtTime(sunk, finalStart + 0.1, finalDur * 0.3);
  }
  breath.gain.setValueAtTime(0.0001, finalStart - 0.015);
  breath.gain.linearRampToValueAtTime(0.85, finalStart + 0.015);
  breath.gain.setTargetAtTime(0.28, finalStart + 0.05, 0.12);
  breath.gain.setTargetAtTime(0.0001, finalStart + finalDur * 0.78, finalDur * 0.12);
  voice.gain.setValueAtTime(0.0001, finalStart + 0.02);
  voice.gain.linearRampToValueAtTime(0.9, finalStart + 0.08);
  voice.gain.setTargetAtTime(0.0001, finalStart + finalDur * 0.75, finalDur * 0.12);
  growlOsc.frequency.setValueAtTime(hz(lastSemis - 8) / 2, t);
  growlOsc.frequency.setTargetAtTime(hz(lastSemis - 13) / 2, finalStart + finalDur * 0.3, finalDur * 0.3);
  growl.gain.setTargetAtTime(0.55, finalStart + finalDur * 0.35, finalDur * 0.15);
  growl.gain.setTargetAtTime(0.0001, finalStart + finalDur * 0.78, finalDur * 0.1);

  window.setTimeout(() => {
    out.disconnect();
    dry.disconnect();
    send.disconnect();
  }, (length + 7) * 1000);
}
/**
 * Starts the witch's intermittent laughter. Returns { stop() }, or null if audio is unavailable.
 * `volume` (about 0.05 to 0.3) is how loud each laugh is.
 */
export function startWitchLaughter({ volume = 0.2, firstInMs = 5000 } = {}) {
  const a = getAudio();
  if (!a) return null;
  resumeIfNeeded(a);

  const room = a.context.createConvolver();
  room.buffer = makeRoom(a.context, 3);
  const roomLevel = a.context.createGain();
  roomLevel.gain.value = 0.7;
  room.connect(roomLevel);
  roomLevel.connect(a.master);

  let timer = null;
  let stopped = false;

  function later(ms) {
    timer = window.setTimeout(() => {
      if (stopped) return;
      cackle(a, room, volume * rand(0.75, 1.1));
      later(rand(9000, 19000)); // never constant: she laughs, and then the dark is quiet
    }, ms);
  }
  later(firstInMs);

  return {
    stop() {
      stopped = true;
      window.clearTimeout(timer);
      window.setTimeout(() => roomLevel.disconnect(), 8000);
    },
  };
}
