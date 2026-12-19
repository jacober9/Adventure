// Collects per-stage cognitive telemetry during runs and computes 0-100 ratings.

export function createEmptyMetrics() {
  return {
    cliff: { attempts: 0, dodged: 0, reactionSamplesMs: [], windowSamplesMs: [] },
    fall: { branches: 0, caught: 0, errorSamples: [], landingSpeed: null, safeSpeed: 15 },
    gather: { targetCount: 0, found: 0, wrongClicks: 0, elapsedMs: 0, limitMs: 45000 },
    apparitions: { rounds: 0, cleared: 0, correctPicks: 0, wrongPicks: 0 },
    maze: { targetWords: 0, solved: 0, wrongClicks: 0, elapsedMs: 0, limitMs: 60000 },
    regain: { rounds: 0, cleared: 0, correctPicks: 0, wrongPicks: 0 },
    strike: { attempts: 0, hits: 0, reactionSamplesMs: [], windowSamplesMs: [] },
  };
}

export function normalizeMetrics(raw) {
  const base = createEmptyMetrics();
  if (!raw || typeof raw !== 'object') return base;
  for (const key of Object.keys(base)) {
    const incoming = raw[key];
    if (!incoming || typeof incoming !== 'object') continue;
    for (const field of Object.keys(base[key])) {
      if (Array.isArray(base[key][field])) {
        base[key][field] = Array.isArray(incoming[field])
          ? incoming[field].filter((n) => Number.isFinite(Number(n))).map(Number)
          : [];
      } else if (base[key][field] === null) {
        base[key][field] = Number.isFinite(Number(incoming[field]))
          ? Number(incoming[field])
          : null;
      } else {
        base[key][field] = Number.isFinite(Number(incoming[field]))
          ? Number(incoming[field])
          : base[key][field];
      }
    }
  }
  return base;
}

export function recordStageMetric(metrics, stage, patch) {
  if (!metrics || !patch || !metrics[stage]) return;
  const bucket = metrics[stage];

  for (const [key, value] of Object.entries(patch)) {
    if (key === 'reactionMs' && Array.isArray(bucket.reactionSamplesMs)) {
      if (Number.isFinite(value) && value >= 0) bucket.reactionSamplesMs.push(Math.round(value));
    } else if (key === 'windowMs' && Array.isArray(bucket.windowSamplesMs)) {
      if (Number.isFinite(value) && value > 0) bucket.windowSamplesMs.push(Math.round(value));
    } else if (key === 'error' && Array.isArray(bucket.errorSamples)) {
      if (Number.isFinite(value) && value >= 0) bucket.errorSamples.push(Math.round(value));
    } else if (key.startsWith('inc_') && typeof bucket[key.slice(4)] === 'number') {
      const target = key.slice(4);
      bucket[target] += Number(value) || 0;
    } else if (key in bucket) {
      bucket[key] = value;
    }
  }
}

const clampScore = (n) => Math.max(10, Math.min(100, Math.round(n)));
const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

export function computeCognitiveSummary(raw) {
  const m = normalizeMetrics(raw);
  let calibrated = false;

  // 1. Reaction Speed (cliff + strike)
  const rAttempts = m.cliff.attempts + m.strike.attempts;
  const rHits = m.cliff.dodged + m.strike.hits;
  const rSamples = [...m.cliff.reactionSamplesMs, ...m.strike.reactionSamplesMs];
  const wSamples = [...m.cliff.windowSamplesMs, ...m.strike.windowSamplesMs];
  let reaction = 50;
  if (rAttempts > 0) {
    calibrated = true;
    const accuracy = rHits / rAttempts;
    const meanR = avg(rSamples);
    const meanW = avg(wSamples);
    const speedRatio =
      meanR !== null && meanW !== null && meanW > 0
        ? Math.max(0, Math.min(1, 1 - meanR / meanW))
        : 0.45;
    reaction = clampScore(accuracy * 65 + speedRatio * 35);
  }
  const bestReactionMs = m.cliff.reactionSamplesMs.length
    ? Math.min(...m.cliff.reactionSamplesMs)
    : null;
  const bestStrikeMs = m.strike.reactionSamplesMs.length
    ? Math.min(...m.strike.reactionSamplesMs)
    : null;

  // 2. Timing (fall)
  let timing = 50;
  let bestFallSpeed = null;
  if (m.fall.branches > 0 || m.fall.landingSpeed !== null) {
    calibrated = true;
    const catchRate = m.fall.branches > 0 ? m.fall.caught / m.fall.branches : 0;
    const meanErr = avg(m.fall.errorSamples);
    const closeness = meanErr !== null ? Math.max(0, Math.min(1, 1 - meanErr / 100)) : 0.4;
    const safeSpeed = m.fall.safeSpeed || 15;
    const landingMargin =
      m.fall.landingSpeed !== null
        ? Math.max(0, Math.min(1, 1 - Math.max(0, m.fall.landingSpeed - safeSpeed) / 45))
        : 0.5;
    timing = clampScore(catchRate * 40 + closeness * 30 + landingMargin * 30);
    if (m.fall.landingSpeed !== null) bestFallSpeed = Math.round(m.fall.landingSpeed);
  }

  // 3. Visual Scanning (gather)
  let scanning = 50;
  if (m.gather.targetCount > 0) {
    calibrated = true;
    const sec = Math.max(1, (m.gather.elapsedMs || m.gather.limitMs) / 1000);
    const completion = m.gather.found / m.gather.targetCount;
    const pace = m.gather.found / sec;
    const targetPace = m.gather.targetCount / Math.max(1, m.gather.limitMs / 1000);
    const paceScore = Math.max(0, Math.min(1, pace / Math.max(0.1, targetPace * 1.15)));
    const penalty = Math.min(25, m.gather.wrongClicks * 3);
    scanning = clampScore(completion * 50 + paceScore * 50 - penalty);
  }

  // 4. Memory (apparitions + regain)
  const memRounds = m.apparitions.rounds + m.regain.rounds;
  const memCleared = m.apparitions.cleared + m.regain.cleared;
  const memCorrect = m.apparitions.correctPicks + m.regain.correctPicks;
  const memTotalPicks = memCorrect + m.apparitions.wrongPicks + m.regain.wrongPicks;
  let memory = 50;
  if (memRounds > 0 || memTotalPicks > 0) {
    calibrated = true;
    const clearRate = memRounds > 0 ? memCleared / memRounds : 0.5;
    const precision = memTotalPicks > 0 ? memCorrect / memTotalPicks : 0.5;
    memory = clampScore(clearRate * 55 + precision * 45);
  }

  // 5. Processing Speed (maze)
  let processing = 50;
  if (m.maze.targetWords > 0) {
    calibrated = true;
    const sec = Math.max(1, (m.maze.elapsedMs || m.maze.limitMs) / 1000);
    const completion = m.maze.solved / m.maze.targetWords;
    const pace = m.maze.solved / sec;
    const targetPace = m.maze.targetWords / Math.max(1, m.maze.limitMs / 1000);
    const paceScore = Math.max(0, Math.min(1, pace / Math.max(0.08, targetPace * 1.15)));
    const penalty = Math.min(25, m.maze.wrongClicks * 4);
    processing = clampScore(completion * 50 + paceScore * 50 - penalty);
  }

  return {
    reaction,
    timing,
    scanning,
    memory,
    processing,
    bestReactionMs,
    bestStrikeMs,
    bestFallSpeed,
    calibrated,
  };
}
