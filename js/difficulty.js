// Every tunable number lives here. Scenes read their own block from ctx.difficulty.
// All times are in milliseconds unless the name says otherwise.
//
// Top-level keys stay `normal` and `hard`. Each value is `{ keyboard, touch }`.
// `resolveDifficulty` returns the flat block scenes already read. Touch copies
// keyboard and replaces only the challenge entries listed under `touch`.

// [words to memorize, words to choose from]
// Normal: four rounds. Two sets of 4, then two sets of 5. The choice pool grows by one each round.
const REGAIN_PAIRS = [
  [4, 9],
  [4, 10],
  [5, 11],
  [5, 12],
];

const HARD_REGAIN_PAIRS = [
  [5, 11],
  [5, 12],
  [6, 13],
  [6, 14],
  [7, 15],
];

// Five flashes, in milliseconds: 0.34, 0.31, 0.28, 0.25, 0.235.
const STRIKE_WINDOWS = [340, 310, 280, 250, 235];

// Tapping is slower than a mouse click, so touch windows run 10% longer.
const touchStrikeWindows = (windows) => windows.map((ms) => Math.round(ms * 1.1));

const NORMAL_KEYBOARD = {
  hearts: 4,
  cliff: { windows: [525, 475, 425, 390, 365, 350] },
  fall: {
    startSpeed: 90, // ft/s
    branches: 6,
    countdownMs: 765, // 100 -> 0 (was 900; 15% faster)
    safeSpeed: 15, // landing at or under this costs nothing
    severeSpeed: 30, // over safeSpeed costs 1 heart, over this costs 2
    bestBrake: 18, // ft/s removed by a press right at 0
    missPenalty: 15, // ft/s added when the number hits 0
  },
  gather: { count: 20, seconds: 45 },
  // One round per entry: how many words to memorize, in order.
  apparitions: { words: [5, 6, 7], showMsPerWord: 1000 },
  maze: { words: 12, seconds: 60 },
  regain: { pairs: REGAIN_PAIRS, showMsPerWord: 1500 },
  strike: { windows: STRIKE_WINDOWS },
  slimes: {
    greenWindowMs: 600,
    intactMs: 400,
    damagedMs: 500,
    spitTravelMs: 1500,
    dodgeCleanMs: 300,
    dodgeGrazeMs: 400,
    spitCadenceMs: 2600,
    driftSpeed: 1.0,
    extractBands: [16000, 21000, 26500, 32500, 39000, 46000],
  },
};

const HARD_KEYBOARD = {
  hearts: 4,
  cliff: { windows: [280, 240, 200, 170, 145, 130, 120] },
  fall: {
    startSpeed: 110,
    branches: 6,
    countdownMs: 700,
    safeSpeed: 30,
    severeSpeed: 40,
    bestBrake: 18,
    missPenalty: 15,
  },
  gather: { count: 10, seconds: 45 },
  apparitions: { words: [9, 10, 11, 12], showMsPerWord: 700 },
  maze: { words: 16, seconds: 45 },
  regain: { pairs: HARD_REGAIN_PAIRS, showMsPerWord: 1000 },
  strike: { windows: STRIKE_WINDOWS },
  slimes: {
    greenWindowMs: 500,
    intactMs: 330,
    damagedMs: 420,
    spitTravelMs: 1200,
    dodgeCleanMs: 250,
    dodgeGrazeMs: 340,
    spitCadenceMs: 2000,
    driftSpeed: 1.32,
    extractBands: [16000, 21000, 26500, 32500, 39000, 46000],
  },
};

const NIGHTMARE_REGAIN_PAIRS = [
  [5, 12],
  [6, 14],
  [7, 16],
  [8, 18],
];

const NIGHTMARE_STRIKE_WINDOWS = [290, 265, 240, 220, 205, 190];

const NIGHTMARE_KEYBOARD = {
  hearts: 4,
  cliff: { windows: [230, 200, 175, 155, 140, 125, 115, 105] },
  fall: {
    startSpeed: 120,
    branches: 7,
    countdownMs: 630,
    safeSpeed: 32,
    severeSpeed: 42,
    bestBrake: 18,
    missPenalty: 16,
  },
  gather: { count: 14, seconds: 40 },
  apparitions: { words: [10, 11, 12, 13], showMsPerWord: 600 },
  maze: { words: 18, seconds: 42 },
  regain: { pairs: NIGHTMARE_REGAIN_PAIRS, showMsPerWord: 850 },
  strike: { windows: NIGHTMARE_STRIKE_WINDOWS },
  slimes: {
    greenWindowMs: 400,
    intactMs: 270,
    damagedMs: 340,
    spitTravelMs: 950,
    dodgeCleanMs: 200,
    dodgeGrazeMs: 280,
    spitCadenceMs: 1500,
    driftSpeed: 1.65,
    extractBands: [16000, 21000, 26500, 32500, 39000, 46000],
  },
};

export const difficulty = {
  normal: {
    keyboard: NORMAL_KEYBOARD,
    // Touch compensates for thumb travel on the flick stick and mobile touch latency.
    touch: {
      cliff: { windows: [660, 600, 540, 500, 470, 450] },
      fall: { ...NORMAL_KEYBOARD.fall, countdownMs: 840 },
      strike: { windows: touchStrikeWindows(STRIKE_WINDOWS) },
      slimes: {
        ...NORMAL_KEYBOARD.slimes,
        greenWindowMs: 535,
        intactMs: 335,
        damagedMs: 400,
        extractBands: [13500, 18000, 23000, 28500, 34500, 41000],
      },
    },
  },

  hard: {
    keyboard: HARD_KEYBOARD,
    touch: {
      cliff: { windows: [420, 380, 340, 310, 285, 270, 260] },
      fall: { ...HARD_KEYBOARD.fall, countdownMs: 770 },
      strike: { windows: touchStrikeWindows(STRIKE_WINDOWS) },
      slimes: {
        ...HARD_KEYBOARD.slimes,
        greenWindowMs: 440,
        intactMs: 295,
        damagedMs: 360,
        extractBands: [13500, 18000, 23000, 28500, 34500, 41000],
      },
    },
  },

  nightmare: {
    keyboard: NIGHTMARE_KEYBOARD,
    touch: {
      cliff: { windows: [360, 330, 305, 285, 270, 255, 245, 235] },
      fall: { ...NIGHTMARE_KEYBOARD.fall, countdownMs: 700 },
      strike: { windows: touchStrikeWindows([320, 295, 270, 250, 235, 220]) },
      slimes: {
        ...NIGHTMARE_KEYBOARD.slimes,
        greenWindowMs: 350,
        intactMs: 255,
        damagedMs: 310,
        extractBands: [13500, 18000, 23000, 28500, 34500, 41000],
      },
    },
  },
};

/**
 * Flat challenge block for a difficulty name and input mode.
 * Touch starts from keyboard and replaces only keys listed under `touch`.
 */
export function resolveDifficulty(name, inputMode) {
  const level = difficulty[name];
  if (!level) return null;
  const base = { ...level.keyboard };
  if (inputMode !== 'touch') return base;
  for (const [key, value] of Object.entries(level.touch ?? {})) {
    base[key] = value;
  }
  return base;
}

// XP is not in the design doc. Each cleared challenge awards a fixed amount.
export const XP_REWARD = {
  cliff: 10,
  fall: 10,
  gather: 15,
  apparitions: 15,
  maze: 15,
  regain: 20,
  strike: 25,
  slimes: 45,
};
