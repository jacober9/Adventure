// Pure, deterministic, versioned cognitive scoring & dynamic Combat Readiness engine.
// Shared identically between server/src/stats-engine.js and client UI previews.

import { ITEM_BY_ID } from './catalog.js';

export const SCORING_VERSION = 1;

export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function clamp01(value) {
  return clamp(value, 0, 1);
}

export function round1(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
}

export function round2(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

export function mean(values) {
  if (!Array.isArray(values)) return null;
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (!nums.length) return null;
  return nums.reduce((sum, v) => sum + v, 0) / nums.length;
}

/** Trimmed median: drops the single highest outlier when length >= 4 to protect against lag spikes. */
export function trimmedMedian(values) {
  if (!Array.isArray(values)) return null;
  const nums = values
    .map((v) => (v === null || v === undefined ? NaN : Number(v)))
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (!nums.length) return null;
  const trimmed = nums.length >= 4 ? nums.slice(0, nums.length - 1) : nums;
  const mid = Math.floor(trimmed.length / 2);
  if (trimmed.length % 2 === 1) return trimmed[mid];
  return (trimmed[mid - 1] + trimmed[mid]) / 2;
}

export function stdDev(values) {
  if (!Array.isArray(values)) return 0;
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (nums.length < 2) return 0;
  const avg = nums.reduce((sum, v) => sum + v, 0) / nums.length;
  const variance = nums.reduce((sum, v) => sum + (v - avg) ** 2, 0) / nums.length;
  return round2(Math.sqrt(variance));
}

export function difficultyCeiling(difficulty = 'normal', isRankExam = false) {
  if (isRankExam || difficulty === 'nightmare') return 100;
  if (difficulty === 'hard') return 90;
  return 75;
}

export function letterGrade(score) {
  const s = Number(score);
  if (!Number.isFinite(s)) return null;
  if (s >= 93) return 'S';
  if (s >= 82) return 'A';
  if (s >= 70) return 'B';
  if (s >= 56) return 'C';
  if (s >= 42) return 'D';
  return 'F';
}

function finalizeScore(rawRatio, ceiling) {
  return round2(clamp(rawRatio * ceiling, 5, ceiling));
}

/**
 * Compute normalized 0-100 primary/secondary scores and a headline metric from raw stage telemetry.
 * Reads actual logged target windows / countdown limits so keyboard, touch, and balance tweaks score fairly.
 * Includes a standardized generic fallback scorer for future plug-and-play expansion minigames.
 */
export function computeStageScore(stageKey, rawMetrics = {}, difficulty = 'normal', isRankExam = false) {
  const m = rawMetrics && typeof rawMetrics === 'object' ? rawMetrics : {};
  const ceiling = difficultyCeiling(difficulty, Boolean(isRankExam));

  switch (stageKey) {
    case 'cliff': {
      const totalShots = Math.max(1, Number(m.total_shots) || (Array.isArray(m.target_windows_ms) ? m.target_windows_ms.length : 1));
      const correctCount = Number(m.correct_direction_count) || 0;
      const hitRate = clamp01(correctCount / totalShots);
      const rawFallback = Number(m.median_reaction_ms);
      const medianMs = trimmedMedian(m.reaction_times_ms) ?? (Number.isFinite(rawFallback) && rawFallback > 0 ? rawFallback : null);
      const avgWindowMs = mean(m.target_windows_ms) ?? 400;
      const speedRatio =
        medianMs !== null && medianMs > 0
          ? clamp01(1 - (medianMs - 140) / Math.max(120, avgWindowMs - 140))
          : 0;
      const earlyPenalty = Math.min(0.15, (Number(m.early_inputs) || 0) * 0.03);
      const rawRatio = clamp01(hitRate * 0.62 + speedRatio * 0.38 - earlyPenalty);
      return {
        primaryScore: finalizeScore(rawRatio, ceiling),
        secondaryScore: null,
        headlineMetric: {
          label: 'Median Reaction',
          value: medianMs !== null && medianMs > 0 ? Math.round(medianMs) : null,
          unit: 'ms',
          lowerIsBetter: true,
        },
      };
    }

    case 'fall': {
      const hits = Number(m.branches_hit) || 0;
      const misses = Number(m.missed_branches) || 0;
      const total = Math.max(1, hits + misses);
      const catchRate = clamp01(hits / total);
      const avgDelta = mean(m.branch_deltas_from_zero);
      const deltaVal = avgDelta !== null ? avgDelta : 100;
      const precisionRatio = clamp01(1 - deltaVal / 45);
      const safeSpeed = Number(m.safe_speed_fps) || 15;
      const finalVel = Number.isFinite(Number(m.final_velocity_fps)) ? Number(m.final_velocity_fps) : safeSpeed + 40;
      const landingBonus = finalVel <= safeSpeed ? 1 : clamp01(1 - (finalVel - safeSpeed) / 40);
      const rawRatio = clamp01(catchRate * 0.45 + precisionRatio * 0.35 + landingBonus * 0.2);
      return {
        primaryScore: finalizeScore(rawRatio, ceiling),
        secondaryScore: null,
        headlineMetric: {
          label: 'Avg Stop Delta',
          value: avgDelta !== null ? round1(avgDelta) : null,
          unit: 'pts',
          lowerIsBetter: true,
        },
      };
    }

    case 'gather': {
      const targetCount = Math.max(1, Number(m.target_count) || 1);
      const completed = Number(m.completed_count) || 0;
      const wrongClicks = Number(m.wrong_clicks) || 0;
      const limitMs = Math.max(1000, Number(m.limit_ms) || 45000);
      const completionRate = clamp01(completed / targetCount);
      const medianScanMs = trimmedMedian(m.time_to_each_target_ms);
      const paceBudgetMs = limitMs / targetCount;
      const speedRatio =
        medianScanMs !== null && medianScanMs > 0
          ? clamp01(1 - (medianScanMs - paceBudgetMs * 0.35) / (paceBudgetMs * 0.95))
          : 0;
      const accuracyRatio = completed > 0 ? clamp01(completed / Math.max(1, completed + wrongClicks)) : 0;
      return {
        primaryScore: finalizeScore(
          clamp01(completionRate * 0.4 + speedRatio * 0.45 + accuracyRatio * 0.15),
          ceiling,
        ),
        secondaryScore: finalizeScore(clamp01(speedRatio * 0.6 + accuracyRatio * 0.4), ceiling),
        headlineMetric: {
          label: 'Median Scan',
          value: medianScanMs !== null && medianScanMs > 0 ? Math.round(medianScanMs) : null,
          unit: 'ms',
          lowerIsBetter: true,
        },
      };
    }

    case 'apparitions': {
      const acc = mean(m.round_accuracies);
      const accuracy = acc !== null ? clamp01(acc) : 0;
      const mistakes = Number(m.total_mistakes) || 0;
      const mistakePenalty = Math.min(0.35, mistakes * 0.12);
      const recalled = Number(m.total_words_recalled) || 0;
      const recallMs = Number(m.recall_time_ms) || 0;
      const recallPaceMs = recalled > 0 && recallMs > 0 ? recallMs / recalled : 2600;
      const scanRatio = recalled > 0 ? clamp01(1 - (recallPaceMs - 550) / 2000) : 0;
      return {
        primaryScore: finalizeScore(
          clamp01(accuracy * 0.85 + scanRatio * 0.15 - mistakePenalty * 0.5),
          ceiling,
        ),
        secondaryScore: finalizeScore(clamp01(scanRatio * 0.7 + accuracy * 0.3), ceiling),
        headlineMetric: {
          label: 'Recall Accuracy',
          value: Math.round(accuracy * 100),
          unit: '%',
          lowerIsBetter: false,
        },
      };
    }

    case 'maze': {
      const targetWords = Math.max(1, Number(m.target_words) || 1);
      const correctCount = Number(m.correct_count) || 0;
      const wrongCount = Number(m.wrong_count) || 0;
      const limitMs = Math.max(1000, Number(m.limit_ms) || 60000);
      const completionRate = clamp01(correctCount / targetWords);
      const medianWordMs = trimmedMedian(m.time_per_word_ms);
      const paceBudgetMs = limitMs / targetWords;
      const speedRatio =
        medianWordMs !== null && medianWordMs > 0
          ? clamp01(1 - (medianWordMs - paceBudgetMs * 0.3) / (paceBudgetMs * 0.95))
          : 0;
      const accuracyRatio = correctCount > 0 ? clamp01(correctCount / Math.max(1, correctCount + wrongCount)) : 0;
      return {
        primaryScore: finalizeScore(
          clamp01(completionRate * 0.35 + speedRatio * 0.45 + accuracyRatio * 0.2),
          ceiling,
        ),
        secondaryScore: null,
        headlineMetric: {
          label: 'Median Word Time',
          value: medianWordMs !== null && medianWordMs > 0 ? Math.round(medianWordMs) : null,
          unit: 'ms',
          lowerIsBetter: true,
        },
      };
    }

    case 'regain': {
      const maxSet = Math.max(1, Number(m.max_set_size) || 7);
      const highestCleared = Number(m.highest_set_cleared) || 0;
      const setProgress = clamp01(highestCleared / maxSet);
      const accuracy = Number.isFinite(Number(m.overall_accuracy)) ? clamp01(Number(m.overall_accuracy)) : 0;
      const totalTargets = Math.max(1, Number(m.total_targets) || 1);
      const recallMs = Number(m.recall_time_ms) || 0;
      const paceRatio = recallMs > 0 ? clamp01(1 - (recallMs / totalTargets - 700) / 2500) : 0.3;
      return {
        primaryScore: finalizeScore(clamp01(accuracy * 0.65 + setProgress * 0.35), ceiling),
        secondaryScore: finalizeScore(clamp01(accuracy * 0.55 + paceRatio * 0.45), ceiling),
        headlineMetric: {
          label: 'Recognition Accuracy',
          value: Math.round(accuracy * 100),
          unit: '%',
          lowerIsBetter: false,
        },
      };
    }

    case 'strike': {
      const totalAttacks = Math.max(
        1,
        Number(m.total_attacks) || (Array.isArray(m.window_ms_list) ? m.window_ms_list.length : 1),
      );
      const hits = Number(m.hits) || 0;
      const hitRate = clamp01(hits / totalAttacks);
      const medianMs = trimmedMedian(m.strike_times_ms);
      const avgWindowMs = mean(m.window_ms_list) ?? 280;
      const speedRatio =
        medianMs !== null && medianMs > 0
          ? clamp01(1 - (medianMs - 110) / Math.max(80, avgWindowMs - 110))
          : 0;
      const earlyPenalty = Math.min(0.25, (Number(m.early_clicks) || 0) * 0.12);
      return {
        primaryScore: finalizeScore(clamp01(hitRate * 0.6 + speedRatio * 0.4 - earlyPenalty), ceiling),
        secondaryScore: finalizeScore(clamp01(hitRate * 0.55 + speedRatio * 0.45 - earlyPenalty), ceiling),
        headlineMetric: {
          label: 'Median Strike',
          value: medianMs !== null && medianMs > 0 ? Math.round(medianMs) : null,
          unit: 'ms',
          lowerIsBetter: true,
        },
      };
    }

    case 'slimes': {
      const isMobile = m.input_profile === 'mobile_touch';
      const totalSlimes = 10;
      const killed = clamp(Number(m.slimes_killed) || 0, 0, totalSlimes);
      const killProgress = clamp01(killed / totalSlimes);

      const greenWindowMs = Math.max(120, Number(m.green_window_ms) || (isMobile ? 400 : 600));
      const intactMs = Math.max(60, Number(m.intact_threshold_ms) || (isMobile ? 250 : 400));
      const dodgeCleanMs = Math.max(80, Number(m.dodge_clean_ms) || 400);
      const paceTargetMs = isMobile ? 13500 : 16000;
      const paceMaxMs = isMobile ? 41000 : 46000;

      const spitsAttempted = Math.max(0, Number(m.spit_dodges_attempted) || 0);
      const spitsClean = Math.max(0, Number(m.spit_clean_dodges) || 0);
      const spitsGrazed = Math.max(0, Number(m.spit_grazes) || 0);
      const dodgeRatio =
        spitsAttempted > 0
          ? clamp01((spitsClean + spitsGrazed * 0.45) / spitsAttempted)
          : killed > 0
            ? 0.5
            : 0;

      const missedFlashes = Math.max(0, Number(m.missed_green_flashes) || 0);
      const greenEfficiency =
        killed + missedFlashes > 0 ? clamp01(killed / (killed + missedFlashes)) : 0;

      const activeMs = Number(m.active_combat_ms);
      const paceRatio =
        killed === totalSlimes && Number.isFinite(activeMs) && activeMs > 0
          ? clamp01(1 - (activeMs - paceTargetMs) / Math.max(1000, paceMaxMs - paceTargetMs))
          : killed > 0
            ? killProgress * 0.35
            : 0;

      const redClicks = Math.max(0, Number(m.red_core_clicks) || 0);
      const earlyInputs = Math.max(0, Number(m.early_inputs) || 0);
      const spamPenalty = Math.min(0.22, redClicks * 0.025 + earlyInputs * 0.02);

      const dualTaskAcc = clamp01(
        (killProgress * 0.45 + dodgeRatio * 0.55) * (killed > 0 || spitsAttempted > 0 ? 1 : 0),
      );
      const primaryRatio = clamp01(
        killProgress * 0.25 +
          dodgeRatio * 0.35 +
          greenEfficiency * 0.22 +
          paceRatio * 0.18 -
          spamPenalty,
      );

      // Secondary: reaction_speed — combine core kill median vs intact..green and spit dodge median vs clean window
      const coreReactions = Array.isArray(m.core_kills)
        ? m.core_kills
            .map((k) => Number(k?.reaction_ms))
            .filter((n) => Number.isFinite(n) && n > 0)
        : [];
      const coreMedian = trimmedMedian(coreReactions);
      const coreSpeedRatio =
        coreMedian !== null && coreMedian > 0
          ? clamp01(
              1 -
                (coreMedian - intactMs * 0.65) /
                  Math.max(80, greenWindowMs - intactMs * 0.65),
            )
          : null;

      const rawDodgeMedian = Number(m.spit_median_dodge_ms);
      const dodgeMedian =
        Number.isFinite(rawDodgeMedian) && rawDodgeMedian > 0 ? rawDodgeMedian : null;
      const dodgeSpeedRatio =
        dodgeMedian !== null
          ? clamp01(1 - (dodgeMedian - dodgeCleanMs * 0.4) / Math.max(100, dodgeCleanMs * 0.85))
          : null;

      let secondaryRatio = 0;
      if (coreSpeedRatio !== null && dodgeSpeedRatio !== null) {
        secondaryRatio = coreSpeedRatio * 0.55 + dodgeSpeedRatio * 0.45;
      } else if (coreSpeedRatio !== null) {
        secondaryRatio = coreSpeedRatio;
      } else if (dodgeSpeedRatio !== null) {
        secondaryRatio = dodgeSpeedRatio;
      }

      return {
        primaryScore: finalizeScore(primaryRatio, ceiling),
        secondaryScore: finalizeScore(clamp01(secondaryRatio), ceiling),
        headlineMetric: {
          label: 'Dual-Task Accuracy',
          value: Math.round(dualTaskAcc * 100),
          unit: '%',
          lowerIsBetter: false,
        },
      };
    }

    default: {
      // Standardized fallback scorer for future expansion minigames.
      const accuracy = Number.isFinite(Number(m.accuracy)) ? clamp01(Number(m.accuracy)) : 0.5;
      const speedRatio = Number.isFinite(Number(m.speed_ratio)) ? clamp01(Number(m.speed_ratio)) : accuracy;
      const primaryRatio = Number.isFinite(Number(m.primary_ratio))
        ? clamp01(Number(m.primary_ratio))
        : clamp01(accuracy * 0.65 + speedRatio * 0.35);
      const secondaryRatio = Number.isFinite(Number(m.secondary_ratio))
        ? clamp01(Number(m.secondary_ratio))
        : null;
      const headline =
        m.headline_metric && typeof m.headline_metric === 'object'
          ? {
              label: String(m.headline_metric.label || 'Accuracy'),
              value:
                m.headline_metric.value !== null && m.headline_metric.value !== undefined
                  ? Number(m.headline_metric.value)
                  : Math.round(accuracy * 100),
              unit: String(m.headline_metric.unit ?? '%'),
              lowerIsBetter: Boolean(m.headline_metric.lowerIsBetter),
            }
          : {
              label: 'Accuracy',
              value: Math.round(accuracy * 100),
              unit: '%',
              lowerIsBetter: false,
            };
      return {
        primaryScore: finalizeScore(primaryRatio, ceiling),
        secondaryScore: secondaryRatio !== null ? finalizeScore(secondaryRatio, ceiling) : null,
        headlineMetric: headline,
      };
    }
  }
}

/**
 * Dynamically layer equipped gear onto calibrated raw stat summaries without mutating raw stats.
 */
export function computeCombatReadiness(statSummaries = [], equippedGear = {}) {
  const weapon = equippedGear?.weapon ? ITEM_BY_ID[equippedGear.weapon] : null;
  const armor = equippedGear?.armor ? ITEM_BY_ID[equippedGear.armor] : null;
  const ench = equippedGear?.enchantment ? ITEM_BY_ID[equippedGear.enchantment] : null;

  const weaponBonus = weapon?.effect?.cycleReduction ? weapon.effect.cycleReduction * 3 : 0;
  const armorBonus =
    typeof armor?.effect?.damageScale === 'number' ? Math.round((1 - armor.effect.damageScale) * 14) : 0;
  const reactionCharm = ench?.effect?.reactionBonusMs ? Math.round(ench.effect.reactionBonusMs / 6) : 0;
  const memoryCharm = ench?.effect?.memoryTimeScale
    ? Math.round((ench.effect.memoryTimeScale - 1) * 40)
    : 0;
  const countdownCharm = ench?.effect?.countdownBonusSec
    ? Math.round(ench.effect.countdownBonusSec * 1.4)
    : 0;
  const heartCharm = ench?.effect?.bonusHearts ? 6 * ench.effect.bonusHearts : 0;

  const scores = {};
  const deltas = {};
  let deltaSum = 0;
  let count = 0;

  for (const stat of statSummaries) {
    if (!stat?.is_calibrated || !Number.isFinite(Number(stat.current_score))) continue;
    const base = Number(stat.current_score);
    let boost = armorBonus + heartCharm;

    if (
      [
        'reaction_speed',
        'timing_precision',
        'visual_scanning',
        'processing_speed',
        'divided_attention',
      ].includes(stat.stat_key)
    ) {
      boost += weaponBonus;
    }
    if (stat.stat_key === 'reaction_speed') boost += reactionCharm;
    if (stat.stat_key === 'working_memory') boost += memoryCharm;
    if (stat.stat_key === 'visual_scanning' || stat.stat_key === 'processing_speed') {
      boost += countdownCharm;
    }

    const boosted = round2(clamp(base + boost, 0, 100));
    const delta = round1(boosted - base);
    scores[stat.stat_key] = boosted;
    deltas[stat.stat_key] = delta;
    deltaSum += delta;
    count += 1;
  }

  return {
    scores,
    deltas,
    averageDelta: count > 0 ? round1(deltaSum / count) : 0,
  };
}
