// Standalone backfill CLI: recompute all historical stage_results & cached summaries
// using the latest SCORING_VERSION in shared/stat-scoring.js.
// Usage: node server/src/recompute-stats.js

import { recomputeAllHistoricalStats } from './stats-engine.js';

const result = recomputeAllHistoricalStats();
console.log(
  `[recompute-stats] v${result.scoringVersion}: recomputed ${result.stagesRecomputed} stage rows, ${result.summariesRebuilt} stat summaries across ${result.adventurersRebuilt} adventurers.`,
);
