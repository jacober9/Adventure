// Every tunable number lives here. Scenes read their own block from ctx.difficulty.
// All times are in milliseconds unless the name says otherwise.

const REGAIN_PAIRS = [
  [5, 20],
  [7, 22],
  [9, 24],
  [11, 28],
  [13, 32],
  [15, 36],
];

export const difficulty = {
  normal: {
    hearts: 2,
    cliff: { windows: [525, 475, 425, 375, 350, 325] },
    fall: {
      startSpeed: 90, // ft/s
      branches: 6,
      countdownMs: 900, // 100 -> 0
      deadlySpeed: 30, // landing faster than this kills
      bestBrake: 18, // ft/s removed by a press right at 0
      missPenalty: 15, // ft/s added when the number hits 0
    },
    gather: { count: 8, seconds: 60 },
    apparitions: { words: 10, rounds: 3, showMs: 8000 },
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
      deadlySpeed: 30,
      bestBrake: 18,
      missPenalty: 15,
    },
    gather: { count: 10, seconds: 45 },
    apparitions: { words: 12, rounds: 4, showMs: 7000 },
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
