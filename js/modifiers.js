// Applies equipped weapon, armor, and enchantment modifiers to a run config.
// During Rank-Up Exams (isRankExam: true), ALL gear and enchantment effects are disabled.

import { ITEM_BY_ID } from '../shared/catalog.js';

function cloneConfig(base) {
  return {
    hearts: base.hearts,
    damageScale: 1,
    isRankExam: false,
    cliff: { ...base.cliff, windows: [...base.cliff.windows] },
    fall: { ...base.fall },
    gather: { ...base.gather },
    apparitions: { ...base.apparitions, words: [...base.apparitions.words] },
    maze: { ...base.maze },
    regain: { ...base.regain, pairs: base.regain.pairs.map((p) => [...p]) },
    strike: { ...base.strike, windows: [...base.strike.windows] },
    slimes: {
      ...base.slimes,
      extractBands: [...base.slimes.extractBands],
      rawGreenWindowMs: base.slimes.greenWindowMs,
      rawDodgeCleanMs: base.slimes.dodgeCleanMs,
      rawDodgeGrazeMs: base.slimes.dodgeGrazeMs,
    },
  };
}

export function resolveRunConfig(baseConfig, equipped, { isRankExam = false } = {}) {
  const cfg = cloneConfig(baseConfig);

  if (isRankExam) {
    cfg.damageScale = 1;
    cfg.isRankExam = true;
    return cfg;
  }

  const weapon = equipped?.weapon ? ITEM_BY_ID[equipped.weapon] : null;
  const armor = equipped?.armor ? ITEM_BY_ID[equipped.armor] : null;
  const enchantment = equipped?.enchantment ? ITEM_BY_ID[equipped.enchantment] : null;

  const cycleReduction = weapon?.effect?.cycleReduction ?? 0;
  if (cycleReduction > 0) {
    const cliffDrop = Math.min(cycleReduction, Math.max(0, cfg.cliff.windows.length - 3));
    if (cliffDrop > 0) cfg.cliff.windows = cfg.cliff.windows.slice(0, cfg.cliff.windows.length - cliffDrop);

    const fallDrop = Math.min(cycleReduction, Math.max(0, cfg.fall.branches - 4));
    if (fallDrop > 0) {
      cfg.fall.branches -= fallDrop;
      cfg.fall.startSpeed = Math.max(55, Math.round(cfg.fall.startSpeed - fallDrop * 14));
    }

    cfg.gather.count = Math.max(6, cfg.gather.count - cycleReduction * 2);
    cfg.maze.words = Math.max(6, cfg.maze.words - cycleReduction * 2);
    cfg.slimes.greenWindowMs += Math.min(60, 20 + cycleReduction * 12);
    cfg.slimes.driftSpeed *= Math.max(0.76, 1 - cycleReduction * 0.06);
  }

  if (typeof armor?.effect?.damageScale === 'number') {
    cfg.damageScale = armor.effect.damageScale;
  }

  const ench = enchantment?.effect;
  if (ench) {
    if (ench.reactionBonusMs) {
      cfg.cliff.windows = cfg.cliff.windows.map((ms) => ms + ench.reactionBonusMs);
      cfg.strike.windows = cfg.strike.windows.map((ms) => ms + ench.reactionBonusMs);
      cfg.slimes.dodgeCleanMs += ench.reactionBonusMs;
      cfg.slimes.dodgeGrazeMs += ench.reactionBonusMs;
    }
    if (ench.memoryTimeScale) {
      cfg.apparitions.showMsPerWord = Math.round(cfg.apparitions.showMsPerWord * ench.memoryTimeScale);
      cfg.regain.showMsPerWord = Math.round(cfg.regain.showMsPerWord * ench.memoryTimeScale);
    }
    if (ench.countdownBonusSec) {
      cfg.gather.seconds += ench.countdownBonusSec;
      cfg.maze.seconds += ench.countdownBonusSec;
    }
    if (ench.bonusHearts) {
      cfg.hearts += ench.bonusHearts;
    }
  }

  return cfg;
}
