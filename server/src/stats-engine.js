// Transactional multi-attempt cognitive telemetry ingestion, rolling summary computation,
// cross-quest Meta Stats, Combat Readiness, history queries, and historical backfill.

import { DIFFICULTY_ORDER, nextRankOf } from '../../shared/catalog.js';
import {
  RANK_BENCHMARKS,
  STAGE_STAT_MAP,
  STAT_BY_KEY,
  STAT_DEFINITIONS,
  getStageMapping,
} from '../../shared/stat-catalog.js';
import {
  SCORING_VERSION,
  clamp,
  computeCombatReadiness,
  computeStageScore,
  letterGrade,
  round1,
  round2,
  stdDev,
} from '../../shared/stat-scoring.js';
import { db } from './store.js';

const VALID_OUTCOMES = new Set(['passed', 'died', 'abandoned']);
const VALID_DEVICES = new Set(['keyboard', 'mouse', 'touch', 'mixed', 'unknown']);
const MAX_BATCH = 50;

function safeJsonParse(raw, fallback = null) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function isoOrNow(value) {
  if (typeof value === 'string' && value.trim()) return value.trim();
  return new Date().toISOString();
}

function isBetterMetric(candidate, best) {
  if (!candidate || candidate.value === null || candidate.value === undefined) return false;
  if (!best || best.value === null || best.value === undefined) return true;
  if (candidate.lowerIsBetter) return candidate.value < best.value;
  return candidate.value > best.value;
}

function weightedAverage(entries) {
  if (!entries.length) return null;
  let weightedSum = 0;
  let weightTotal = 0;
  for (const e of entries) {
    const w = e.weight > 0 ? e.weight : 1;
    weightedSum += e.score * w;
    weightTotal += w;
  }
  return weightTotal > 0 ? round2(weightedSum / weightTotal) : null;
}

export async function recomputeStatSummary(adventurerId, statKey) {
  if (!STAT_BY_KEY[statKey]) return null;

  const rows = await db
    .prepare(
      `SELECT
         sr.stage_key,
         sr.primary_stat_key,
         sr.secondary_stat_key,
         sr.primary_score_raw,
         sr.secondary_score_raw,
         sr.raw_metrics,
         sr.passed,
         qa.window_blurred,
         qa.difficulty,
         qa.is_rank_exam,
         qa.completed_at
       FROM stage_results sr
       JOIN quest_attempts qa ON qa.id = sr.attempt_id
       WHERE qa.adventurer_id = ?
         AND (sr.primary_stat_key = ? OR sr.secondary_stat_key = ?)
       ORDER BY qa.completed_at ASC, sr.recorded_at ASC`,
    )
    .all(adventurerId, statKey, statKey);

  const valid = [];
  for (const row of rows) {
    if (row.window_blurred) continue;
    const isPrimary = row.primary_stat_key === statKey;
    const score = isPrimary ? Number(row.primary_score_raw) : Number(row.secondary_score_raw);
    if (!Number.isFinite(score)) continue;
    const mapping = getStageMapping(row.stage_key);
    const weight = isPrimary ? 1.0 : mapping.secondaryWeight || 0.3;
    const parsedRaw = safeJsonParse(row.raw_metrics, {});
    valid.push({
      score,
      weight,
      isPrimary,
      headlineMetric: parsedRaw?.headline_metric ?? null,
    });
  }

  if (!valid.length) {
    await db.prepare(`DELETE FROM user_stat_summaries WHERE adventurer_id = ? AND stat_key = ?`).run(
      adventurerId,
      statKey,
    );
    return null;
  }

  const last5 = valid.slice(-5);
  const prev5 = valid.length > 5 ? valid.slice(Math.max(0, valid.length - 10), valid.length - 5) : [];
  const last10 = valid.slice(-10);

  const currentScore = weightedAverage(last5);
  const firstScore = round2(valid[0].score);
  const prevAvg = prev5.length ? weightedAverage(prev5) : firstScore;
  const trendDelta = round1(currentScore - prevAvg);
  const trendDirection = trendDelta >= 2 ? 'up' : trendDelta <= -2 ? 'down' : 'flat';

  let personalBestScore = -Infinity;
  let personalBestMetric = null;
  for (const entry of valid) {
    if (entry.score > personalBestScore) personalBestScore = entry.score;
    if (entry.isPrimary && isBetterMetric(entry.headlineMetric, personalBestMetric)) {
      personalBestMetric = entry.headlineMetric;
    }
  }
  if (!personalBestMetric) {
    for (const entry of valid) {
      if (isBetterMetric(entry.headlineMetric, personalBestMetric)) {
        personalBestMetric = entry.headlineMetric;
      }
    }
  }

  const consistencyStdDev = stdDev(last10.map((e) => e.score));
  const grade = letterGrade(currentScore);

  await db
    .prepare(
      `INSERT INTO user_stat_summaries (
         adventurer_id, stat_key, is_calibrated, current_score, personal_best_score,
         personal_best_metric, first_score, consistency_std_dev, sample_count,
         letter_grade, trend_direction, trend_delta, updated_at
       ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(adventurer_id, stat_key) DO UPDATE SET
         is_calibrated = 1,
         current_score = excluded.current_score,
         personal_best_score = excluded.personal_best_score,
         personal_best_metric = excluded.personal_best_metric,
         first_score = excluded.first_score,
         consistency_std_dev = excluded.consistency_std_dev,
         sample_count = excluded.sample_count,
         letter_grade = excluded.letter_grade,
         trend_direction = excluded.trend_direction,
         trend_delta = excluded.trend_delta,
         updated_at = datetime('now')`,
    )
    .run(
      adventurerId,
      statKey,
      currentScore,
      round2(personalBestScore),
      personalBestMetric ? JSON.stringify(personalBestMetric) : null,
      firstScore,
      consistencyStdDev,
      valid.length,
      grade,
      trendDirection,
      trendDelta,
    );

  return { statKey, currentScore, grade, trendDirection, trendDelta, sampleCount: valid.length };
}

export async function recomputeMetaStats(adventurerId) {
  const counts = await db
    .prepare(
      `SELECT
         COUNT(*) AS total_attempts,
         SUM(CASE WHEN outcome = 'passed' THEN 1 ELSE 0 END) AS total_clears,
         SUM(CASE WHEN outcome = 'died' THEN 1 ELSE 0 END) AS total_deaths
       FROM quest_attempts
       WHERE adventurer_id = ?`,
    )
    .get(adventurerId);

  const totalAttempts = counts?.total_attempts ?? 0;
  const totalClears = counts?.total_clears ?? 0;
  const totalDeaths = counts?.total_deaths ?? 0;

  const fatal = await db
    .prepare(
      `SELECT failed_stage_key, COUNT(*) AS c
       FROM quest_attempts
       WHERE adventurer_id = ? AND outcome = 'died' AND failed_stage_key IS NOT NULL
       GROUP BY failed_stage_key
       ORDER BY c DESC
       LIMIT 1`,
    )
    .get(adventurerId);

  const summaries = await db
    .prepare(
      `SELECT current_score, first_score, consistency_std_dev, sample_count
       FROM user_stat_summaries
       WHERE adventurer_id = ? AND is_calibrated = 1`,
    )
    .all(adventurerId);

  const consistencyIndex = summaries.length
    ? round1(
        clamp(
          100 -
            (summaries.reduce((sum, s) => sum + (Number(s.consistency_std_dev) || 0), 0) /
              summaries.length) *
              4.5,
          0,
          100,
        ),
      )
    : null;

  const growthRows = summaries.filter((s) => (s.sample_count ?? 0) >= 2);
  const growthRate = growthRows.length
    ? round1(
        growthRows.reduce((sum, s) => sum + (Number(s.current_score) - Number(s.first_score)), 0) /
          growthRows.length,
      )
    : 0;

  const gritScore = round1(
    clamp(
      Math.min(60, totalDeaths * 4.5) +
        Math.min(40, totalClears * 12) * (totalDeaths > 0 ? 1 : 0.65),
      0,
      100,
    ),
  );

  const clutchRows = await db
    .prepare(
      `SELECT sr.stage_key, sr.primary_score_raw, sr.raw_metrics
       FROM stage_results sr
       JOIN quest_attempts qa ON qa.id = sr.attempt_id
       WHERE qa.adventurer_id = ?
         AND qa.window_blurred = 0
         AND sr.primary_score_raw IS NOT NULL
         AND (
           sr.stage_key = 'strike'
           OR (
             json_extract(sr.raw_metrics, '$.hearts_remaining') IS NOT NULL
             AND json_extract(sr.raw_metrics, '$.hearts_remaining') <= 1
           )
         )`,
    )
    .all(adventurerId);

  const clutchRating = clutchRows.length
    ? weightedAverage(
        clutchRows.map((r) => ({
          score: Number(r.primary_score_raw),
          weight: r.stage_key === 'strike' ? 1.3 : 1.0,
        })),
      )
    : null;

  await db
    .prepare(
      `INSERT INTO user_meta_stats (
         adventurer_id, total_attempts, total_clears, total_deaths,
         most_fatal_stage_key, grit_score, growth_rate, clutch_rating,
         consistency_index, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(adventurer_id) DO UPDATE SET
         total_attempts = excluded.total_attempts,
         total_clears = excluded.total_clears,
         total_deaths = excluded.total_deaths,
         most_fatal_stage_key = excluded.most_fatal_stage_key,
         grit_score = excluded.grit_score,
         growth_rate = excluded.growth_rate,
         clutch_rating = excluded.clutch_rating,
         consistency_index = excluded.consistency_index,
         updated_at = datetime('now')`,
    )
    .run(
      adventurerId,
      totalAttempts,
      totalClears,
      totalDeaths,
      fatal?.failed_stage_key ?? null,
      gritScore,
      growthRate,
      clutchRating,
      consistencyIndex,
    );
}

export async function ingestAttempts(adventurerId, attemptsArray) {
  if (!Array.isArray(attemptsArray) || attemptsArray.length === 0) {
    return { insertedCount: 0, attemptIds: [], touchedStats: [] };
  }

  const touchedStats = new Set();
  const attemptIds = [];
  let insertedCount = 0;

  for (const raw of attemptsArray.slice(0, MAX_BATCH)) {
    if (!raw || typeof raw !== 'object') continue;
    const clientAttemptId = String(raw.client_attempt_id || raw.attempt_id || '').trim();
    if (!clientAttemptId) continue;

    const questId = typeof raw.quest_id === 'string' && raw.quest_id.trim() ? raw.quest_id.trim() : 'witch';
    const difficulty = DIFFICULTY_ORDER.includes(raw.difficulty) ? raw.difficulty : 'normal';
    const outcome = VALID_OUTCOMES.has(raw.outcome) ? raw.outcome : 'abandoned';
    const isRankExam = raw.is_rank_exam ? 1 : 0;
    const inputDevice = VALID_DEVICES.has(raw.input_device) ? raw.input_device : 'unknown';
    const gearSnapshot = JSON.stringify(raw.gear_used || raw.gear_snapshot || {});
    const failedStageKey =
      outcome === 'died' && typeof raw.failed_stage_key === 'string' ? raw.failed_stage_key : null;
    const viewportWidth = Number.isFinite(Number(raw.viewport_width))
      ? Math.max(100, Math.min(10000, Math.round(Number(raw.viewport_width))))
      : null;
    const startedAt = isoOrNow(raw.started_at);
    const completedAt = isoOrNow(raw.completed_at);
    const serverAttemptId = crypto.randomUUID();

    const info = await db
      .prepare(
        `INSERT INTO quest_attempts (
           id, adventurer_id, client_attempt_id, guest_session_id, quest_id,
           difficulty, is_rank_exam, gear_snapshot, outcome, failed_stage_key,
           window_blurred, input_device, viewport_width, started_at, completed_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(client_attempt_id) DO NOTHING`,
      )
      .run(
        serverAttemptId,
        adventurerId,
        clientAttemptId,
        raw.guest_session_id ? String(raw.guest_session_id) : null,
        questId,
        difficulty,
        isRankExam,
        gearSnapshot,
        outcome,
        failedStageKey,
        raw.window_blurred ? 1 : 0,
        inputDevice,
        viewportWidth,
        startedAt,
        completedAt,
      );

    if (info.changes === 0) continue; // Duplicate idempotent retry.
    insertedCount += 1;
    attemptIds.push(serverAttemptId);

    const stages = raw.stages && typeof raw.stages === 'object' ? raw.stages : {};
    for (const [stageKey, stage] of Object.entries(stages)) {
      if (!stage || typeof stage !== 'object') continue;

      const mapping = getStageMapping(stageKey, {
        primaryStat: stage.primary_stat || stage.primary_stat_key,
        secondaryStat:
          stage.secondary_stat !== undefined
            ? stage.secondary_stat
            : stage.secondary_stat_key !== undefined
              ? stage.secondary_stat_key
              : undefined,
      });

      const primaryKey = STAT_BY_KEY[mapping.primaryStat] ? mapping.primaryStat : 'processing_speed';
      const secondaryKey =
        mapping.secondaryStat && STAT_BY_KEY[mapping.secondaryStat] && mapping.secondaryStat !== primaryKey
          ? mapping.secondaryStat
          : null;

      const summary =
        stage.summary && typeof stage.summary === 'object'
          ? stage.summary
          : stage.raw_metrics && typeof stage.raw_metrics === 'object'
            ? stage.raw_metrics
            : {};

      const { primaryScore, secondaryScore, headlineMetric } = computeStageScore(
        stageKey,
        summary,
        difficulty,
        Boolean(isRankExam),
      );

      const storedMetrics = {
        ...summary,
        events: Array.isArray(stage.events) ? stage.events.slice(0, 120) : undefined,
        headline_metric: headlineMetric,
      };

      const durationMs = Math.max(0, Math.round(Number(stage.duration_ms) || 0));
      await db
        .prepare(
          `INSERT INTO stage_results (
             id, attempt_id, stage_key, primary_stat_key, secondary_stat_key,
             passed, duration_ms, raw_metrics, primary_score_raw, secondary_score_raw,
             scoring_version, recorded_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(attempt_id, stage_key) DO NOTHING`,
        )
        .run(
          crypto.randomUUID(),
          serverAttemptId,
          stageKey,
          primaryKey,
          secondaryKey,
          stage.passed ? 1 : 0,
          durationMs,
          JSON.stringify(storedMetrics),
          primaryScore,
          secondaryKey ? secondaryScore : null,
          SCORING_VERSION,
          completedAt,
        );

      touchedStats.add(primaryKey);
      if (secondaryKey) touchedStats.add(secondaryKey);
    }
  }

  if (insertedCount > 0) {
    for (const statKey of touchedStats) {
      await recomputeStatSummary(adventurerId, statKey);
    }
    await recomputeMetaStats(adventurerId);
  }

  return { insertedCount, attemptIds, touchedStats: [...touchedStats] };
}

export async function getStatProfile(adventurerId) {
  const adv = await db
    .prepare(
      `SELECT rank, equipped_weapon, equipped_armor, equipped_enchantment
       FROM adventurers
       WHERE id = ?`,
    )
    .get(adventurerId);

  const summaryRows = await db
    .prepare(`SELECT * FROM user_stat_summaries WHERE adventurer_id = ?`)
    .all(adventurerId);
  const byKey = Object.fromEntries(summaryRows.map((row) => [row.stat_key, row]));

  const stats = STAT_DEFINITIONS.map((def) => {
    const s = byKey[def.stat_key];
    return {
      ...def,
      is_calibrated: Boolean(s?.is_calibrated),
      current_score: s?.current_score ?? null,
      personal_best_score: s?.personal_best_score ?? null,
      personal_best_metric: safeJsonParse(s?.personal_best_metric, null),
      first_score: s?.first_score ?? null,
      consistency_std_dev: s?.consistency_std_dev ?? null,
      sample_count: s?.sample_count ?? 0,
      letter_grade: s?.letter_grade ?? null,
      trend_direction: s?.trend_direction ?? 'flat',
      trend_delta: s?.trend_delta ?? 0,
    };
  });

  const metaRow = await db
    .prepare(`SELECT * FROM user_meta_stats WHERE adventurer_id = ?`)
    .get(adventurerId);

  const meta = metaRow
    ? {
        total_attempts: metaRow.total_attempts,
        total_clears: metaRow.total_clears,
        total_deaths: metaRow.total_deaths,
        most_fatal_stage_key: metaRow.most_fatal_stage_key,
        most_fatal_stage_label: metaRow.most_fatal_stage_key
          ? getStageMapping(metaRow.most_fatal_stage_key).label
          : null,
        grit_score: metaRow.grit_score,
        growth_rate: metaRow.growth_rate,
        clutch_rating: metaRow.clutch_rating,
        consistency_index: metaRow.consistency_index,
      }
    : {
        total_attempts: 0,
        total_clears: 0,
        total_deaths: 0,
        most_fatal_stage_key: null,
        most_fatal_stage_label: null,
        grit_score: 0,
        growth_rate: 0,
        clutch_rating: null,
        consistency_index: null,
      };

  const deathsByStage = (
    await db
      .prepare(
        `SELECT failed_stage_key AS stageKey, COUNT(*) AS deaths
         FROM quest_attempts
         WHERE adventurer_id = ? AND outcome = 'died' AND failed_stage_key IS NOT NULL
         GROUP BY failed_stage_key
         ORDER BY deaths DESC`,
      )
      .all(adventurerId)
  ).map((row) => ({
    stageKey: row.stageKey,
    label: getStageMapping(row.stageKey).label,
    deaths: row.deaths,
  }));

  const progressRows = await db
    .prepare(`SELECT adventure_id, difficulty FROM progress WHERE adventurer_id = ?`)
    .all(adventurerId);
  const stageClears = {};
  for (const row of progressRows) {
    if (!stageClears[row.adventure_id]) {
      stageClears[row.adventure_id] = { normal: false, hard: false, nightmare: false };
    }
    if (row.difficulty in stageClears[row.adventure_id]) {
      stageClears[row.adventure_id][row.difficulty] = true;
    }
  }

  const equipped = {
    weapon: adv?.equipped_weapon || null,
    armor: adv?.equipped_armor || null,
    enchantment: adv?.equipped_enchantment || null,
  };
  const combatReadiness = computeCombatReadiness(stats, equipped);

  const nextRank = nextRankOf(adv?.rank || 'F');
  const nextRankBenchmark = nextRank ? RANK_BENCHMARKS[nextRank.id] ?? 58 : null;

  return {
    scoringVersion: SCORING_VERSION,
    stats,
    meta,
    combatReadiness,
    deathsByStage,
    stageClears,
    nextRank: nextRank?.id ?? null,
    nextRankBenchmark,
  };
}

export async function getStatHistory(adventurerId, statKey, limit = 20) {
  const def = STAT_BY_KEY[statKey];
  if (!def) return null;
  const safeLimit = Math.max(1, Math.min(50, Number.parseInt(limit, 10) || 20));

  const rows = (
    await db
      .prepare(
        `SELECT
           sr.attempt_id,
           sr.stage_key,
           sr.primary_stat_key,
           sr.secondary_stat_key,
           sr.primary_score_raw,
           sr.secondary_score_raw,
           sr.raw_metrics,
           sr.passed,
           qa.quest_id,
           qa.difficulty,
           qa.is_rank_exam,
           qa.window_blurred,
           qa.input_device,
           qa.completed_at
         FROM stage_results sr
         JOIN quest_attempts qa ON qa.id = sr.attempt_id
         WHERE qa.adventurer_id = ?
           AND (sr.primary_stat_key = ? OR sr.secondary_stat_key = ?)
         ORDER BY qa.completed_at DESC, sr.recorded_at DESC
         LIMIT ?`,
      )
      .all(adventurerId, statKey, statKey, safeLimit)
  ).reverse();

  const points = rows.map((row) => {
    const isPrimary = row.primary_stat_key === statKey;
    const rawMetrics = safeJsonParse(row.raw_metrics, {});
    const headline = rawMetrics?.headline_metric ?? null;
    const score = isPrimary ? Number(row.primary_score_raw) : Number(row.secondary_score_raw);
    return {
      attemptId: row.attempt_id,
      completedAt: row.completed_at,
      questId: row.quest_id,
      difficulty: row.difficulty,
      isRankExam: Boolean(row.is_rank_exam),
      stageKey: row.stage_key,
      stageLabel: getStageMapping(row.stage_key).label,
      isPrimary,
      score: Number.isFinite(score) ? round2(score) : null,
      rawValue:
        isPrimary && headline && headline.value !== null && headline.value !== undefined
          ? Number(headline.value)
          : null,
      unit: isPrimary && headline ? headline.unit : 'pts',
      lowerIsBetter: isPrimary && headline ? Boolean(headline.lowerIsBetter) : false,
      passed: Boolean(row.passed),
      windowBlurred: Boolean(row.window_blurred),
      inputDevice: row.input_device,
    };
  });

  // Use raw metric values when enough primary samples share the same unit; otherwise plot scores.
  const primaryValues = points
    .filter((p) => p.isPrimary && !p.windowBlurred && p.rawValue !== null && Number.isFinite(p.rawValue))
    .map((p) => p.rawValue);
  const useRawSeries = primaryValues.length >= 1;
  const values = useRawSeries
    ? primaryValues
    : points.filter((p) => !p.windowBlurred && p.score !== null).map((p) => p.score);

  const minVal = values.length ? Math.min(...values) : 0;
  const maxVal = values.length ? Math.max(...values) : 100;

  // Stage breakdowns for all stages mapped to this stat.
  const contributingKeys = Object.entries(STAGE_STAT_MAP)
    .filter(([, meta]) => meta.primaryStat === statKey || meta.secondaryStat === statKey)
    .map(([key]) => key);

  const deathsMap = Object.fromEntries(
    (
      await db
        .prepare(
          `SELECT failed_stage_key, COUNT(*) AS deaths
           FROM quest_attempts
           WHERE adventurer_id = ? AND outcome = 'died' AND failed_stage_key IS NOT NULL
           GROUP BY failed_stage_key`,
        )
        .all(adventurerId)
    ).map((r) => [r.failed_stage_key, r.deaths]),
  );

  const stageBreakdowns = [];
  for (const stageKey of contributingKeys) {
    const clears = await db
      .prepare(
        `SELECT qa.difficulty, MAX(sr.passed) AS cleared
         FROM stage_results sr
         JOIN quest_attempts qa ON qa.id = sr.attempt_id
         WHERE qa.adventurer_id = ? AND sr.stage_key = ?
         GROUP BY qa.difficulty`,
      )
      .all(adventurerId, stageKey);
    const tierMap = { normal: false, hard: false, nightmare: false };
    for (const c of clears) {
      if (c.difficulty in tierMap && c.cleared) tierMap[c.difficulty] = true;
    }
    const meta = STAGE_STAT_MAP[stageKey];
    stageBreakdowns.push({
      stageKey,
      label: meta.label,
      role: meta.primaryStat === statKey ? 'primary' : 'secondary',
      clears: tierMap,
      deaths: deathsMap[stageKey] ?? 0,
    });
  }

  return {
    statKey,
    stat: def,
    useRawSeries,
    points,
    minVal,
    maxVal,
    stageBreakdowns,
  };
}

/** Recompute all stage_results scores and rebuild user_stat_summaries + user_meta_stats. */
export async function recomputeAllHistoricalStats() {
  const stageRows = await db
    .prepare(
      `SELECT
         sr.id,
         sr.stage_key,
         sr.secondary_stat_key,
         sr.raw_metrics,
         qa.adventurer_id,
         qa.difficulty,
         qa.is_rank_exam
       FROM stage_results sr
       JOIN quest_attempts qa ON qa.id = sr.attempt_id`,
    )
    .all();

  const touchedByAdv = new Map();
  for (const row of stageRows) {
    const parsed = safeJsonParse(row.raw_metrics, {});
    const { primaryScore, secondaryScore, headlineMetric } = computeStageScore(
      row.stage_key,
      parsed,
      row.difficulty,
      Boolean(row.is_rank_exam),
    );
    const nextRaw = { ...parsed, headline_metric: headlineMetric };
    await db
      .prepare(
        `UPDATE stage_results
         SET primary_score_raw = ?,
             secondary_score_raw = ?,
             raw_metrics = ?,
             scoring_version = ?
         WHERE id = ?`,
      )
      .run(
        primaryScore,
        row.secondary_stat_key ? secondaryScore : null,
        JSON.stringify(nextRaw),
        SCORING_VERSION,
        row.id,
      );
    if (!touchedByAdv.has(row.adventurer_id)) touchedByAdv.set(row.adventurer_id, new Set());
    const set = touchedByAdv.get(row.adventurer_id);
    const mapping = getStageMapping(row.stage_key);
    set.add(mapping.primaryStat);
    if (row.secondary_stat_key) set.add(row.secondary_stat_key);
  }

  const advIds = (await db.prepare(`SELECT id FROM adventurers`).all()).map((r) => r.id);
  let summariesRebuilt = 0;
  for (const advId of advIds) {
    const statsToRebuild = touchedByAdv.get(advId) ?? new Set();
    for (const key of statsToRebuild) {
      await recomputeStatSummary(advId, key);
      summariesRebuilt += 1;
    }
    await recomputeMetaStats(advId);
  }

  return {
    scoringVersion: SCORING_VERSION,
    stagesRecomputed: stageRows.length,
    adventurersRebuilt: advIds.length,
    summariesRebuilt,
  };
}
