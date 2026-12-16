// Every tunable number lives here. Scenes read their own block from ctx.difficulty.
// All times are in milliseconds unless the name says otherwise.

// [words to memorize, words to choose from]
const REGAIN_PAIRS = [
  [4, 10],
  [5, 12],
  [6, 14],
  [7, 16],
  [8, 18],
  [9, 20],
];

export const difficulty = {
  normal: {
    hearts: 3,
    cliff: { windows: [525, 475, 425, 390, 365, 350] },
    fall: {
      startSpeed: 90, // ft/s
      branches: 6,
      countdownMs: 765, // 100 -> 0 (was 900; 15% faster)
      safeSpeed: 30, // landing at or under this costs nothing
      severeSpeed: 40, // over safeSpeed costs 1 heart, over this costs 2
      bestBrake: 18, // ft/s removed by a press right at 0
      missPenalty: 15, // ft/s added when the number hits 0
    },
    gather: { count: 20, seconds: 50 },
    // One round per entry: how many words to memorize, in order.
    apparitions: { words: [5, 6, 7], showMsPerWord: 1000 },
    maze: { words: 12, seconds: 60 },
    regain: { pairs: REGAIN_PAIRS, showMsPerWord: 1500 },
    strike: { windows: [250, 200, 180] },
  },

  hard: {
    hearts: 1,
    cliff: { windows: [280, 240, 200, 170, 145, 130] },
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
    regain: { pairs: REGAIN_PAIRS, showMsPerWord: 1000 },
    strike: { windows: [180, 150, 120] },
  },
};

// XP is not in the design doc. Each cleared challenge awards a fixed amount.
export const XP_REWARD = {
  cliff: 10,
  fall: 10,
  gather: 15,
  apparitions: 15,
  maze: 15,
  regain: 20,
  strike: 25,
};
