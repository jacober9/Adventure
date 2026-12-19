# Stat Screen & Cognitive Telemetry — Detailed Implementation Plan

> **Source Guide:** `docs/Stat Screen.md`  
> **Companion Plan:** `docs/AdventurersGuildImplementationPlan.md` (this plan deepens and supersedes the lightweight `adventurer_stats` / `js/metrics.js` / `panel-orb.js` sketches in the Guild plan so both plans share one unified, future-proof architecture)  
> **Target Codebase:** `witch_adventure` (Vanilla ES Modules + Vite 8 + Node/`better-sqlite3` API in `server/`)  
> **Audience:** Implementing coding agents (Helium, Cursor Grok 4.7, Composer, etc.)

---

## 0. Architectural Principles & Codebase Fit

Follow these non-negotiable guardrails throughout implementation:

1. **Zero external frontend dependencies.** Render the Radar Chart, Ranked Horizontal Bars, Trend Sparklines, and Deaths-by-Stage chart as **direct inline SVG + semantic HTML/CSS** (matching the Guild Hall inline SVG architecture, adding 0 KB of charting libraries).
2. **SQLite-native relational schema (`better-sqlite3`).** `docs/Stat Screen.md` Part 6 illustrates PostgreSQL DDL; this repo runs SQLite in `server/src/db.js` with `adventurers(id INTEGER PRIMARY KEY AUTOINCREMENT)`. Use `INTEGER` FK references to `adventurers(id)`, `TEXT` for UUIDs / JSON payloads / ISO-8601 UTC timestamps, `INTEGER` (`0`/`1`) for booleans, and `REAL` for normalized scores. Every migration MUST be idempotent (`CREATE TABLE IF NOT EXISTS` + safe `PRAGMA table_info` checks).
3. **Raw telemetry is immutable; scores are versioned and recomputable.** Never store only derived 0–100 numbers. Always store per-stage `raw_metrics` JSON alongside `quest_id`, `difficulty`, `is_rank_exam`, `gear_snapshot`, `input_device`, and `window_blurred`. Score computation lives in one pure, shared ESM module (`shared/stat-scoring.js`) with `SCORING_VERSION = 1`.
4. **Compute scores relative to actual logged windows/targets.** Do NOT hard-code Normal difficulty numbers from prose docs into scoring formulas; read the actual `target_windows_ms`, `countdown_ms`, `seconds`, and `set_size` logged in `raw_metrics` so keyboard, mobile touch (`difficulty.js` touch overrides), and future balance tweaks all score fairly.
5. **Null-safe incomplete runs & strict gear separation.**
   - Only insert `stage_results` rows for stages the player actually reached and engaged with. Never zero-fill unreached stages after an early death.
   - Ignore weapon cycle reductions and armor fractional-heart mitigation when calculating **Raw Skill** stats; evaluate per-action raw telemetry directly.
   - Compute **Combat Readiness** dynamically on read—never store duplicate gear-inflated telemetry rows.
6. **Desktop + Mobile (`html.input-touch`) parity & accessibility.**
   - Every interactive SVG vertex uses an invisible `r="20"` touch hit target behind the visible dot.
   - Never rely on color alone: pair fills with explicit glyph/text badges (`▲ Strong`, `● Steady`, `▼ Focus Area`, `??? Uncalibrated`) and shape-coded trend points.
   - Honor `@media (prefers-reduced-motion: reduce)` and `createLifecycle()` cleanup on every listener/RAF.

---

## 1. Master Stat Registry & Stage Mapping (`shared/stat-catalog.js`)

Create **`shared/stat-catalog.js`** as the single source of truth imported by both `server/src/` (to seed `stat_definitions` on boot) and `js/` (to render labels, aliases, clusters, metric units, and "Train This →" quest links).

### 1.1 Stat Definitions (18 Total: 5 Baseline + 12 Expansion + 1 Bonus)

| `stat_key` | `display_label` | `guild_alias` | `cluster` | `is_baseline` | `sort_order` | Primary Raw Metric Label & Direction |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `reaction_speed` | Reaction Speed | Reflexes | `baseline` | `true` | 1 | `Median Reaction` (`ms`, **lower is faster**) |
| `timing_precision` | Timing & Precision | Agility | `baseline` | `true` | 2 | `Avg Stop Delta` (`pts`, **lower is sharper**) |
| `visual_scanning` | Visual Scanning | Perception | `baseline` | `true` | 3 | `Avg Scan Time` (`ms/item`, **lower is faster**) |
| `working_memory` | Working Memory | Willpower | `baseline` | `true` | 4 | `Recall Accuracy` (`%`, **higher is better**) |
| `processing_speed` | Processing Speed | Focus | `baseline` | `true` | 5 | `Avg Word Time` (`ms/word`, **lower is faster**) |
| `impulse_control` | Impulse Control | Composure | `control_dexterity` | `false` | 10 | `Inhibition Accuracy` (`%`, higher is better) |
| `visuomotor_precision` | Visuomotor Precision | Finesse | `control_dexterity` | `false` | 11 | `Path Accuracy` (`%`, higher is better) |
| `sustained_attention` | Sustained Attention | Resolve | `control_dexterity` | `false` | 12 | `Vigilance Stability` (`%`, higher is better) |
| `object_tracking` | Object Tracking | Hunter's Eye | `perception_spatial` | `false` | 20 | `Track Accuracy` (`%`, higher is better) |
| `peripheral_awareness` | Peripheral Awareness | Sixth Sense | `perception_spatial` | `false` | 21 | `Flank Reaction` (`ms`, lower is faster) |
| `spatial_reasoning` | Spatial Reasoning | Navigation | `perception_spatial` | `false` | 22 | `Solve Speed` (`ms`, lower is faster) |
| `cognitive_flexibility` | Cognitive Flexibility | Tactics | `logic_flexibility` | `false` | 30 | `Switch Cost` (`ms`, lower is faster) |
| `divided_attention` | Divided Attention | Alertness | `logic_flexibility` | `false` | 31 | `Dual-Task Accuracy` (`%`, higher is better) |
| `pattern_recognition` | Pattern Recognition | Insight | `logic_flexibility` | `false` | 32 | `Pattern Speed` (`ms`, lower is faster) |
| `lexical_speed` | Verbal / Lexical Speed | Arcana | `logic_flexibility` | `false` | 33 | `Decode Speed` (`ms`, lower is faster) |
| `numeric_estimation` | Numeric Estimation | Appraisal | `logic_flexibility` | `false` | 34 | `Estimation Accuracy` (`%`, higher is better) |
| `risk_calibration` | Risk Calibration | Judgment | `logic_flexibility` | `false` | 35 | `Calibration Index` (`%`, higher is better) |
| `rhythm_timing` | Rhythm & Audio Timing | Cadence | `bonus` | `false` | 40 | `Beat Offset` (`ms`, lower is sharper) |

### 1.2 Save the Princess Stage Tagging (`STAGE_STAT_MAP` in `shared/stat-catalog.js`)

Use the codebase's canonical scene IDs (`cliff`, `fall`, `gather`, `apparitions`, `maze`, `regain`, `strike`) as `stage_key` so telemetry plugs directly into `js/scenes/<id>.js` without translation bugs:

```js
export const STAGE_STAT_MAP = {
  cliff: {
    label: 'Top of the Cliff',
    primaryStat: 'reaction_speed',
    secondaryStat: null,
    secondaryWeight: 0,
    isClutchStage: false,
  },
  fall: {
    label: 'Down the Cliff',
    primaryStat: 'timing_precision',
    secondaryStat: null,
    secondaryWeight: 0,
    isClutchStage: false,
  },
  gather: {
    label: 'The Cave Entrance',
    primaryStat: 'visual_scanning',
    secondaryStat: 'processing_speed',
    secondaryWeight: 0.35,
    isClutchStage: false,
  },
  apparitions: {
    label: 'Inside the Cave',
    primaryStat: 'working_memory',
    secondaryStat: 'visual_scanning',
    secondaryWeight: 0.3,
    isClutchStage: false,
  },
  maze: {
    label: 'The Maze in the Cave Depths',
    primaryStat: 'processing_speed',
    secondaryStat: null,
    secondaryWeight: 0,
    isClutchStage: false,
  },
  regain: {
    label: 'Regain Your Body',
    primaryStat: 'working_memory',
    secondaryStat: 'processing_speed',
    secondaryWeight: 0.25,
    isClutchStage: false,
  },
  strike: {
    label: 'Kill the Witch',
    primaryStat: 'reaction_speed',
    secondaryStat: 'timing_precision',
    secondaryWeight: 0.35,
    isClutchStage: true, // primary contributor to Clutch Rating
  },
};
```

> **Plug-and-Play Future Quests:** Any future mini-game simply adds an entry to `STAGE_STAT_MAP` (or passes `{ primaryStat, secondaryStat }` into `startStage()`). As soon as the player completes a run containing that stage, the server automatically marks that expansion `stat_key` as `is_calibrated = 1`, unlocking it from the dimmed `???` strip onto the Identify Orb graphs!

---

## 2. Database Schema & Server Telemetry Engine (SQLite)

### 2.1 SQLite DDL (`server/src/db.js`)

Add these tables idempotently in `server/src/db.js` alongside the existing `adventurers`, `sessions`, `recovery_tokens`, and `progress` tables:

```sql
-- 1. Master Stat Catalog (upserted on server boot from shared/stat-catalog.js)
CREATE TABLE IF NOT EXISTS stat_definitions (
  stat_key        TEXT PRIMARY KEY,
  display_label   TEXT NOT NULL,
  guild_alias     TEXT NOT NULL,
  cluster         TEXT NOT NULL,
  is_baseline     INTEGER NOT NULL DEFAULT 0,
  sort_order      INTEGER NOT NULL DEFAULT 0
);

-- 2. Quest Attempts (every single run: passed, died, or abandoned; includes pre-signup claims)
CREATE TABLE IF NOT EXISTS quest_attempts (
  id                TEXT PRIMARY KEY,          -- server UUID (crypto.randomUUID())
  adventurer_id     INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
  client_attempt_id TEXT NOT NULL UNIQUE,      -- client UUID idempotency key for batch/retry uploads
  guest_session_id  TEXT,                      -- origin UUID for pre-signup runs
  quest_id          TEXT NOT NULL,             -- e.g. 'witch', 'bosmere_woods', 'rank_exam'
  difficulty        TEXT NOT NULL CHECK (difficulty IN ('normal', 'hard', 'nightmare')),
  is_rank_exam      INTEGER NOT NULL DEFAULT 0,
  gear_snapshot     TEXT NOT NULL DEFAULT '{}', -- JSON snapshot: { weapon, armor, enchantment }
  outcome           TEXT NOT NULL CHECK (outcome IN ('passed', 'died', 'abandoned')),
  failed_stage_key  TEXT,                      -- NULL when passed
  window_blurred    INTEGER NOT NULL DEFAULT 0,
  input_device      TEXT NOT NULL DEFAULT 'unknown', -- 'keyboard' | 'mouse' | 'touch' | 'mixed' | 'unknown'
  viewport_width    INTEGER,
  started_at        TEXT NOT NULL,
  completed_at      TEXT NOT NULL
);

-- 3. Stage Results (created ONLY for stages actually reached — null-safe by omission)
CREATE TABLE IF NOT EXISTS stage_results (
  id                  TEXT PRIMARY KEY,
  attempt_id          TEXT NOT NULL REFERENCES quest_attempts(id) ON DELETE CASCADE,
  stage_key           TEXT NOT NULL,
  primary_stat_key    TEXT NOT NULL REFERENCES stat_definitions(stat_key),
  secondary_stat_key  TEXT REFERENCES stat_definitions(stat_key),
  passed              INTEGER NOT NULL,
  duration_ms         INTEGER NOT NULL CHECK (duration_ms >= 0),
  raw_metrics         TEXT NOT NULL,           -- JSON payload (stage-specific arrays & summaries)
  primary_score_raw   REAL,                    -- normalized 0-100 score (recomputable)
  secondary_score_raw REAL,
  scoring_version     INTEGER NOT NULL DEFAULT 1,
  recorded_at         TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (attempt_id, stage_key)
);

-- 4. Cached Per-Stat Profile (powers instant Identify Orb rendering)
CREATE TABLE IF NOT EXISTS user_stat_summaries (
  adventurer_id        INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
  stat_key             TEXT NOT NULL REFERENCES stat_definitions(stat_key),
  is_calibrated        INTEGER NOT NULL DEFAULT 0,  -- 0 displays as '???'
  current_score        REAL,                        -- rolling ~5-run non-blurred score (0-100)
  personal_best_score  REAL,
  personal_best_metric TEXT,                        -- JSON: {"label":"Median Reaction","value":198,"unit":"ms","lowerIsBetter":true}
  first_score          REAL,                        -- baseline anchor for Growth Rate
  consistency_std_dev  REAL,                        -- lower = tighter clustering
  sample_count         INTEGER NOT NULL DEFAULT 0,
  letter_grade         TEXT,                        -- 'S','A','B','C','D','F'
  trend_direction      TEXT NOT NULL DEFAULT 'flat' CHECK (trend_direction IN ('up', 'down', 'flat')),
  trend_delta          REAL NOT NULL DEFAULT 0,     -- e.g., +6.2 or -3.1 vs previous rolling window
  updated_at           TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (adventurer_id, stat_key)
);

-- 5. Cross-Quest Derived Meta Stats
CREATE TABLE IF NOT EXISTS user_meta_stats (
  adventurer_id        INTEGER PRIMARY KEY REFERENCES adventurers(id) ON DELETE CASCADE,
  total_attempts       INTEGER NOT NULL DEFAULT 0,
  total_clears         INTEGER NOT NULL DEFAULT 0,
  total_deaths         INTEGER NOT NULL DEFAULT 0,
  most_fatal_stage_key TEXT,
  grit_score           REAL NOT NULL DEFAULT 0,
  growth_rate          REAL NOT NULL DEFAULT 0,
  clutch_rating        REAL,
  consistency_index    REAL,
  updated_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_quest_attempts_adv_quest_time
  ON quest_attempts (adventurer_id, quest_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_stage_results_attempt
  ON stage_results (attempt_id);
CREATE INDEX IF NOT EXISTS idx_stage_results_stat_time
  ON stage_results (primary_stat_key, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_stage_results_sec_stat_time
  ON stage_results (secondary_stat_key, recorded_at DESC);
```

- On server startup in `server/src/db.js`, run `seedStatDefinitions()` using `INSERT INTO stat_definitions ... ON CONFLICT(stat_key) DO UPDATE SET ...` from `shared/stat-catalog.js`.

### 2.2 Scoring & Aggregation Engine (`shared/stat-scoring.js` + `server/src/stats-engine.js`)

Create **`shared/stat-scoring.js`** containing pure, deterministic scoring functions (`SCORING_VERSION = 1`):

#### A. Difficulty Ceilings & Letter Grades
- `difficultyCeiling(difficulty, isRankExam)`:
  - `isRankExam === true` or `difficulty === 'nightmare'` → `100`
  - `difficulty === 'hard'` → `90`
  - `difficulty === 'normal'` → `75`
- `letterGrade(score)` (on 0–100 scale):
  - `>= 93` → `'S'`
  - `>= 82` → `'A'`
  - `>= 70` → `'B'`
  - `>= 56` → `'C'`
  - `>= 42` → `'D'`
  - `< 42` → `'F'`
- `trimmedMedian(values)`: filters finite numbers `> 0`; if `length >= 4`, drops the single highest outlier (protects against a sneeze or OS GC lag spike) before returning the median.

#### B. Per-Stage Pure Scoring (`computeStageScore(stageKey, rawMetrics, difficulty, isRankExam)`)
Returns `{ primaryScore, secondaryScore, headlineMetric }` where `headlineMetric` is `{ label, value, unit, lowerIsBetter }` (used for Personal Best display and Trend Sparklines). All final scores are clamped to `[5, ceiling]` (scaled cleanly by `ceiling / 100` where `rawRatio` is in `0..1`):

1. **`cliff`** (`primary: reaction_speed`):
   - Computes `hitRate = correct_direction_count / Math.max(1, total_shots)`.
   - Computes `medianMs = trimmedMedian(reaction_times_ms)` and `avgWindowMs = mean(target_windows_ms)`.
   - Speed efficiency: `speedRatio = clamp01(1 - (medianMs - 140) / Math.max(120, avgWindowMs - 140))`.
   - Early-input penalty: `earlyPenalty = Math.min(0.15, (early_inputs || 0) * 0.03)`.
   - `rawRatio = clamp01(hitRate * 0.62 + speedRatio * 0.38 - earlyPenalty)`.
   - `primaryScore = round2(rawRatio * ceiling)`.
   - `headlineMetric = { label: 'Median Reaction', value: Math.round(medianMs), unit: 'ms', lowerIsBetter: true }`.
2. **`fall`** (`primary: timing_precision`):
   - `catchRate = branches_hit / Math.max(1, branches_hit + missed_branches)`.
   - `avgDelta = mean(branch_deltas_from_zero)` (0 is perfect; 100 is worst).
   - `precisionRatio = clamp01(1 - avgDelta / 45)`.
   - `landingBonus = final_velocity_fps <= safe_speed_fps ? 1 : clamp01(1 - (final_velocity_fps - safe_speed_fps) / 40)`.
   - `rawRatio = clamp01(catchRate * 0.45 + precisionRatio * 0.35 + landingBonus * 0.20)`.
   - `primaryScore = round2(rawRatio * ceiling)`.
   - `headlineMetric = { label: 'Avg Stop Delta', value: round1(avgDelta), unit: 'pts', lowerIsBetter: true }`.
3. **`gather`** (`primary: visual_scanning`, `secondary: processing_speed`):
   - `completionRate = completed_count / Math.max(1, target_count)`.
   - `medianScanMs = trimmedMedian(time_to_each_target_ms)` (target benchmark scales from `limit_ms / target_count`).
   - `paceBudgetMs = (limit_ms || 45000) / Math.max(1, target_count)`.
   - `speedRatio = clamp01(1 - (medianScanMs - paceBudgetMs * 0.35) / (paceBudgetMs * 0.95))`.
   - `accuracyRatio = completed_count / Math.max(1, completed_count + wrong_clicks)`.
   - `primaryScore = round2(clamp01(completionRate * 0.40 + speedRatio * 0.45 + accuracyRatio * 0.15) * ceiling)`.
   - `secondaryScore = round2(clamp01(speedRatio * 0.6 + accuracyRatio * 0.4) * ceiling)`.
   - `headlineMetric = { label: 'Median Scan', value: Math.round(medianScanMs), unit: 'ms', lowerIsBetter: true }`.
4. **`apparitions`** (`primary: working_memory`, `secondary: visual_scanning`):
   - `accuracy = mean(round_accuracies)` (0..1 across rounds reached).
   - `mistakePenalty = Math.min(0.35, total_mistakes * 0.12)`.
   - `recallPaceMs = recall_time_ms / Math.max(1, total_words_recalled)`.
   - `scanRatio = clamp01(1 - (recallPaceMs - 550) / 2000)`.
   - `primaryScore = round2(clamp01(accuracy * 0.85 + scanRatio * 0.15 - mistakePenalty * 0.5) * ceiling)`.
   - `secondaryScore = round2(clamp01(scanRatio * 0.7 + accuracy * 0.3) * ceiling)`.
   - `headlineMetric = { label: 'Recall Accuracy', value: Math.round(accuracy * 100), unit: '%', lowerIsBetter: false }`.
5. **`maze`** (`primary: processing_speed`):
   - `completionRate = correct_count / Math.max(1, target_words)`.
   - `medianWordMs = trimmedMedian(time_per_word_ms)`.
   - `paceBudgetMs = (limit_ms || 60000) / Math.max(1, target_words)`.
   - `speedRatio = clamp01(1 - (medianWordMs - paceBudgetMs * 0.30) / (paceBudgetMs * 0.95))`.
   - `accuracyRatio = correct_count / Math.max(1, correct_count + wrong_count)`.
   - `primaryScore = round2(clamp01(completionRate * 0.35 + speedRatio * 0.45 + accuracyRatio * 0.20) * ceiling)`.
   - `headlineMetric = { label: 'Median Word Time', value: Math.round(medianWordMs), unit: 'ms', lowerIsBetter: true }`.
6. **`regain`** (`primary: working_memory`, `secondary: processing_speed`):
   - `setProgress = highest_set_cleared / Math.max(1, max_set_size)`.
   - `accuracy = overall_accuracy` (`totalHits / Math.max(1, totalHits + false_positives + missed_targets)`).
   - `primaryScore = round2(clamp01(accuracy * 0.65 + setProgress * 0.35) * ceiling)`.
   - `secondaryScore = round2(clamp01(accuracy * 0.55 + clamp01(1 - (recall_time_ms / Math.max(1, total_targets) - 700) / 2500) * 0.45) * ceiling)`.
   - `headlineMetric = { label: 'Recognition Accuracy', value: Math.round(accuracy * 100), unit: '%', lowerIsBetter: false }`.
7. **`strike`** (`primary: reaction_speed`, `secondary: timing_precision`):
   - `hitRate = hits / Math.max(1, total_attacks)`.
   - `medianMs = trimmedMedian(strike_times_ms)` vs `avgWindowMs = mean(window_ms_list)`.
   - `speedRatio = clamp01(1 - (medianMs - 110) / Math.max(80, avgWindowMs - 110))`.
   - `earlyPenalty = Math.min(0.25, (early_clicks || 0) * 0.12)`.
   - `primaryScore = round2(clamp01(hitRate * 0.60 + speedRatio * 0.40 - earlyPenalty) * ceiling)`.
   - `secondaryScore = round2(clamp01(hitRate * 0.55 + speedRatio * 0.45 - earlyPenalty) * ceiling)`.
   - `headlineMetric = { label: 'Median Strike', value: Math.round(medianMs), unit: 'ms', lowerIsBetter: true }`.

#### C. Rolling Summaries & Cross-Quest Meta Stats (`server/src/stats-engine.js`)
Inside a single SQLite transaction after inserting `quest_attempts` + `stage_results`:
1. **Per-stat rolling summary (`recomputeStatSummary(adventurerId, statKey)`)**:
   - Query all `stage_results sr JOIN quest_attempts qa ON qa.id = sr.attempt_id` for `adventurer_id` where `(sr.primary_stat_key = ? OR sr.secondary_stat_key = ?)` ordered by `qa.completed_at ASC`.
   - Exclude `qa.window_blurred = 1` rows from the rolling score & std dev (still count total attempt history in `user_meta_stats`).
   - Weight contributions: primary stat entries get weight `1.0`; secondary stat entries get `STAGE_STAT_MAP[stage_key].secondaryWeight` (default `0.3`).
   - Take the **last 5 non-blurred engagements** (weighted average) for `current_score`.
   - Compare last 5 vs. previous 5 (or first score when `< 6` samples) for `trend_delta` and `trend_direction`: `delta >= +2` → `'up'`, `delta <= -2` → `'down'`, else `'flat'`.
   - `personal_best_score` = max score across all non-blurred samples; `personal_best_metric` = `headlineMetric` from the best primary sample (or lowest ms / highest % primary metric).
   - `first_score` = earliest non-blurred sample score (anchor for Growth Rate).
   - `consistency_std_dev` = population standard deviation of up to the last 10 non-blurred scores.
   - `is_calibrated = 1`, `letter_grade = letterGrade(current_score)`.
2. **Cross-quest derived meta stats (`recomputeMetaStats(adventurerId)`)**:
   - `total_attempts`, `total_clears`, `total_deaths` from `quest_attempts`.
   - `most_fatal_stage_key`: `SELECT failed_stage_key, COUNT(*) AS c FROM quest_attempts WHERE adventurer_id = ? AND outcome = 'died' AND failed_stage_key IS NOT NULL GROUP BY failed_stage_key ORDER BY c DESC LIMIT 1`.
   - **Consistency Index (`0–100`)**: `clamp(0, 100, round(100 - avg(consistency_std_dev) * 4.5))` across calibrated stats (low std dev = high consistency).
   - **Growth Rate (`-50..+100`)**: mean of `(current_score - first_score)` across calibrated stats with `sample_count >= 2` (positive = improving over time).
   - **Grit Score (`0–100`)**: measures perseverance—rewards players who keep retrying after deaths and eventually earn clears (`deathsBeforeClears`, hard/nightmare clears after fails, total completed efforts): `clamp(0, 100, Math.round(Math.min(60, total_deaths * 4.5) + Math.min(40, total_clears * 12) * (total_deaths > 0 ? 1 : 0.65)))`.
   - **Clutch Rating (`0–100` or `NULL`)**: weighted average of `stage_results.primary_score_raw` specifically on clutch stages (`stage_key = 'strike'`) PLUS stages cleared while at `<= 1` heart remaining (`json_extract(raw_metrics, '$.hearts_remaining') <= 1`).
3. **Dynamic Combat Readiness (`computeCombatReadiness(statSummaries, equippedGear)`)** — pure function in `shared/stat-scoring.js`:
   - Never mutates raw stats. Returns an adjusted score map `{ [stat_key]: boostedScore }` and overall `readinessDelta` by layering equipped items:
     - Weapon `cycleReduction`: boosts effective survivability on `reaction_speed`, `timing_precision`, `visual_scanning`, `processing_speed` (`+3 * cycleReduction`, capped at 100).
     - Armor `damageScale`: boosts effective survivability across all calibrated stats (`+(1 - damageScale) * 14`, capped at 100).
     - Enchantment `reactionBonusMs` → `+Math.round(ms / 6)` on `reaction_speed`; `memoryTimeScale` → `+Math.round((scale - 1) * 40)` on `working_memory`; `countdownBonusSec` → `+Math.round(sec * 1.4)` on `visual_scanning` & `processing_speed`; `bonusHearts` → `+6` overall.
4. **Backfill Script (`server/src/recompute-stats.js`)**:
   - Standalone runnable script (`node server/src/recompute-stats.js`) that iterates all `stage_results`, recomputes `primary_score_raw` / `secondary_score_raw` with the latest `SCORING_VERSION`, and rebuilds `user_stat_summaries` + `user_meta_stats` inside a transaction.

### 2.3 Server API Endpoints (`server/src/routes.js` + `js/api.js`)

| Method & Path | Auth | Payload / Response | Purpose |
| :--- | :---: | :--- | :--- |
| `POST /api/attempts` | Session | Body: single `attempt` object from `RunRecorder`. Returns `{ ok: true, attemptId, stats, meta }`. | Persist an authenticated run (pass, death, or abandon) idempotently via `client_attempt_id`. |
| `POST /api/attempts/claim` | Session | Body: `{ attempts: [...] }` (max 50). Returns `{ claimed: N, stats, meta }`. | Bulk-upload guest `witch_attempts` right after Maren registration (also accepted directly inside `POST /api/adventurers` as `attempts: [...]`). |
| `GET /api/stats/profile` | Session | Returns `{ stats: [...all 18 defs merged with user_stat_summaries], meta, combatReadiness, deathsByStage: [{ stageKey, label, deaths }], stageClears: { [questId]: { normal, hard, nightmare } }, nextRankBenchmark }` | Single fast query powering the Identify Orb top card, Radar Chart, Ranked Bars, Meta Strip, and Locked `???` chips! |
| `GET /api/stats/history?statKey=<key>&limit=20` | Session | Returns `{ statKey, points: [{ attemptId, completedAt, questId, difficulty, isRankExam, stageKey, score, rawValue, unit, lowerIsBetter, passed, windowBlurred, inputDevice }], minVal, maxVal, stageBreakdowns: [...] }` | Powers the click-to-drill-down Trend Sparkline & Stage Bottleneck Drawer for any selected stat! |

---

## 3. Client-Side Decoupled Telemetry Architecture (`js/telemetry/`)

### 3.1 `js/telemetry/run-recorder.js`
Implement `RunRecorder` following `docs/Stat Screen.md` Part 5:
- Constructor accepts `{ questId, difficulty, gearUsed, isRankExam = false, guestSessionId = null, inputMode = 'keyboard' }`.
- Tracks `attempt_id: crypto.randomUUID()`, `viewport_width: window.innerWidth`, `input_device` (initialized to `'touch'` if `inputMode === 'touch'`, otherwise dynamically upgraded to `'keyboard'`, `'mouse'`, or `'mixed'` as events arrive), `window_blurred: false`, `stages: {}`.
- **Anti-Skew Safeguards**:
  - Automatically attaches `visibilitychange` (`document.hidden`) and `window.blur` listeners ONLY while `activeStageKey !== null` (calls `markBlur()`, cleans up on `endStage()` / `dispose()`).
  - Never uses `Date.now()` for reaction durations; every stage measures `t1 - t0` using `performance.now()` anchored inside `afterPaint()` / `requestAnimationFrame`.
  - Records `hearts_remaining` in each stage's `summary` (enables accurate **Clutch Rating** calculation).
- **Checkpointing**:
  - `endStage(passed, summary)` saves `localStorage.setItem('active_attempt_checkpoint', JSON.stringify(this.attempt))`.
  - `endRun(outcome, failedStageKey)` seals `outcome` (`'passed' | 'died' | 'abandoned'`), removes `active_attempt_checkpoint`, and returns the sealed attempt.
  - On app `boot()`, if an orphaned `active_attempt_checkpoint` exists (tab closed mid-run and not resuming via `sessionStorage['witch.run']`), seal it as `outcome: 'abandoned'` (only if at least 1 stage was started) and route it through `attempt-store.js`.

### 3.2 `js/telemetry/attempt-store.js`
Handles pre-signup guest storage, post-signup claiming, and offline retry queue:
- `getGuestSessionId()`: reads or creates UUID in `localStorage['witch.guest_session_id']`.
- `recordCompletedAttempt(attempt, { isAuthenticated })`:
  - If `!isAuthenticated`: appends to `localStorage['witch_attempts']` (trimming oldest beyond 50 entries).
  - If `isAuthenticated`: calls `POST /api/attempts`; on network failure pushes onto `localStorage['pending_attempts']`.
- `claimGuestAttempts()`: reads `localStorage['witch_attempts']`; if non-empty, calls `POST /api/attempts/claim`; clears `localStorage['witch_attempts']` ONLY on `200 OK`.
- `flushPendingAttempts()`: silently retries `localStorage['pending_attempts']` on `boot()` and whenever entering the `guild` scene, removing each item only on `200 OK` (safe because `client_attempt_id` is unique/idempotent!).

### 3.3 Exact Instrumentation Hooks Across All 7 Save the Princess Stages

Wire `ctx.telemetry` (exposing `startStage`, `recordEvent`, `endStage`, `isStageActive`) from `js/game.js` into all 7 challenge scenes. **Do NOT alter gameplay rules, difficulty windows, or controls.**

| File | `startStage(...)` Point | `t0` (Post-Paint Cue) | `recordEvent(...)` Payload | `endStage(passed, summary)` |
| :--- | :--- | :--- | :--- | :--- |
| `js/scenes/cliff.js` | After `readPages` & `ctx.ready`, before shot loop | Inside `lc.frame` right after `box.classList.add('is-lit')` (`startedAt = performance.now()`) | On valid key/flick: `{ target_window_ms, direction, input_key, reaction_ms, hit, early_input: false }`. On key/flick while `active === null`: `{ early_input: true, input_key }`. On timeout: `{ target_window_ms, direction, reaction_ms: null, hit: false, early_input: false }`. | `{ target_windows_ms, reaction_times_ms, correct_direction_count, hits_taken, total_shots, early_inputs, median_reaction_ms, hearts_remaining }` |
| `js/scenes/fall.js` | After `readPages` & `ctx.ready`, before branch loop | Inside `lc.frame` when countdown resets to `100` | On press or timeout: `{ countdown_at_press, delta_from_zero, velocity_before, velocity_after, missed }`. | `{ branch_deltas_from_zero, branches_hit, missed_branches, final_velocity_fps, safe_speed_fps, hearts_remaining }` |
| `js/scenes/gather.js` | After `readPages` & `ctx.ready` | Inside `afterPaint` after initial `reshuffle()` + `chooseTarget()`, and after every subsequent `reshuffle()` | On every tap/click of `.gather-number`: `{ target_number, clicked_number, elapsed_ms, correct }`. | `{ time_to_each_target_ms, total_time_ms, limit_ms, target_count, completed_count, wrong_clicks, hearts_remaining }` |
| `js/scenes/apparitions.js` | After `readPages` & `ctx.ready` | `memorizeStart` on `is-showing`; `recallStart` inside `afterPaint` when `is-returning` renders | On every `.ghost-choice` click: `{ round, expected_pos, clicked_word, elapsed_ms, correct, memorize_duration_ms }`. | `{ round_accuracies, total_mistakes, total_words_recalled, memorize_time_ms, recall_time_ms, hearts_remaining }` |
| `js/scenes/maze.js` | After `readPages` & `ctx.ready` | Inside `afterPaint` after each `nextWord()` paint | On every `.maze-number` tap/click: `{ word_length, selected_length, elapsed_ms, correct }`. | `{ time_per_word_ms, correct_count, wrong_count, target_words, total_time_ms, limit_ms, hearts_remaining }` |
| `js/scenes/regain.js` | After `readPages` & `ctx.ready` | Inside `afterPaint` when `is-choosing` pool renders | On round end (clear or death): `{ set_size, pool_size, hits, false_positives, missed_targets, recall_duration_ms }`. | `{ highest_set_cleared, max_set_size, sets, total_targets, overall_accuracy, false_positives, recall_time_ms, hearts_remaining }` |
| `js/scenes/strike.js` | After `readPages` & `ctx.ready` | Inside `afterPaint` right after `flash.classList.add('is-on')` (`litAt = performance.now()`) | On click/timeout: `{ attack_index, window_ms, reaction_ms, hit, early_click }`. Also log `{ attack_index, early_click: true }` if player taps during the `waiting` pause! | `{ window_ms_list, strike_times_ms, hits, missed_flashes, early_clicks, total_attacks, cleared, hearts_remaining }` |

> **Important `game.js` lifecycle detail:** When a player dies (`die()`) or clicks `"Return to the guild"` mid-quest, `game.js` MUST call `recorder.endStage(false, partialSummary)` (if a stage is open) and `recorder.endRun('died', currentSceneId)` (or `'abandoned'`) and pass the sealed attempt to `recordCompletedAttempt(...)` BEFORE resetting `runRecorder` for the retry! That way every single death is preserved for **Grit** and the **Deaths-by-Stage** bottleneck chart!

---

## 4. Identify Orb Stat Screen UI Design (`js/guild/panel-orb.js` + `js/guild/charts/`)

Styled inside `modal-shell.js` as projected milky-blue arcane crystal light over dark walnut & dusty parchment (`css/stat-screen.css`).

### 4.1 Layout Architecture (Top → Middle → Bottom)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ TOP CARD: GUILD IDENTITY HEADER                                    [ × ]│
│  [Rank Crest: F]  AdventurerName          [Raw Skill | Combat Readiness]│
│  Guild Points: 25 / 100  [████░░░░░░░░░░░░]  Next: E-Rank Trial         │
│  (If unlocked: [★ Begin E-Rank Trial — Unassisted] CTA banner)          │
├─────────────────────────────────────────────────────────────────────────┤
│ VIEW BAR:  [ Radar ]  [ Ranked Bars ]  [ Meta & History ]               │
│            (Sub-toggle if >8 calibrated: [ Baseline 5 | Expansion ])    │
├─────────────────────────────────────────────────────────────────────────┤
│ MIDDLE: PRIMARY VISUALIZATION                                           │
│  • View 1 (Default): Inline SVG Radar / Spider Chart (calibrated only!) │
│      - Filled milky-blue polygon = Current Rolling Score (or Readiness) │
│      - Dashed antique-gold polygon = Personal Best                      │
│      - Faint slate dashed ring = Next Rank-Up Target Benchmark          │
│      - Warm amber glowing vertices + ▼ badge on Weak Spots (≥15 below   │
│        mean or below rank target)                                       │
│      - Interactive tooltip on hover/tap; click vertex -> Drill-Down     │
│  • View 2: Ranked Horizontal Bars ("Weaknesses First" / "By Cluster")   │
│      - Sorted lowest-to-highest so Weak Spots float to the top          │
│      - 0-100 bar, Grade (F-S), gold PB tick, Trend chip (↑ +6 / ↓ -3),  │
│        accessibility icon (▲ / ● / ▼), and direct [ Train This → ] CTA  │
│  • View 3: Cross-Quest Meta Stats (Consistency, Growth, Grit, Clutch)   │
│        + Global Deaths-by-Stage horizontal bottleneck bar chart         │
├─────────────────────────────────────────────────────────────────────────┤
│ UNCALIBRATED FACULTIES STRIP (Collapsed/compact chips beneath chart)    │
│  [ ??? Impulse Control ] [ ??? Object Tracking ] [ ??? Tactics ] ...    │
│  (Dimmed rune chips; never plotted as 0 on the radar!)                  │
├─────────────────────────────────────────────────────────────────────────┤
│ BOTTOM DRAWER (Expands when any Stat Vertex or Bar is selected)         │
│  Reaction Speed (Reflexes) — Grade B (72)  •  PB: 198 ms (↑ +5)         │
│  • Inline SVG Trend Sparkline across last 20 attempts (Normal/Hard/NM   │
│    shape+color dots, shaded min-max band, explicit Y-axis direction)    │
│  • Contributing Stages breakdown + Normal / Hard / Nightmare badges     │
│  • Mini Deaths-by-Stage bar for contributing stages + [ Train This → ]  │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Detailed Module Specs

#### 1. `js/guild/charts/radar-chart.js`
- `renderRadarChart({ stats, mode, nextRankBenchmark, selectedKey, onSelect })`
- Filters to **calibrated stats ONLY** (`s.is_calibrated === true`). If `> 8` stats are calibrated, renders a compact `[ Baseline 5 | Expansion ]` pill switch so the polygon never gets overcrowded.
- Inline SVG (`viewBox="0 0 380 340"`, `cx = 190`, `cy = 170`, `R = 108`):
  - **Concentric grid rings** at `25`, `50`, `75`, `100` (`stroke: rgba(231, 220, 196, 0.14)`, `stroke-width: 1`) + radial spokes.
  - **Next Rank Benchmark ring** (e.g., `60` for E-Rank, `70` for D, `78` for C, `84` for B, `90` for A, `95` for S): subtle dashed slate ring (`stroke: rgba(140, 175, 200, 0.35)`, `stroke-dasharray: 3 4`).
  - **Vertex angle formula**: `theta = (2 * Math.PI * i) / N - Math.PI / 2` (starts at 12 o'clock).
  - **Personal Best polygon**: `fill: none`, `stroke: #d8b46a` (antique gold), `stroke-dasharray: 5 4`, `stroke-width: 1.5`.
  - **Current Score polygon**:
    - In **Raw Skill** mode: `fill: rgba(126, 200, 240, 0.24)`, `stroke: #8fd3ff`, `stroke-width: 2`.
    - In **Combat Readiness** mode: keep Raw Skill polygon faintly visible (`opacity: 0.35`), overlay Combat Readiness polygon in warm arcane gold-cyan (`fill: rgba(216, 180, 106, 0.22)`, `stroke: #e7c578`, `stroke-width: 2`) so the player visually sees how gear extends their polygon without hiding their true raw baseline!
  - **Weak-Spot detection**: Calculate `meanScore` of calibrated stats. Any stat where `current_score <= meanScore - 15` OR `current_score < nextRankBenchmark` is flagged `isWeakSpot = true`:
    - Vertex `<circle>` gets warm amber/crimson halo (`#e08b46` / `#c94a4a`) + pulsing CSS glow.
    - Axis label pairs score with non-color-only badge: `▼` (Focus Area / Weak Spot), `▲` (Strong, `>= mean + 10` or `>= 80`), or `●` (Steady).
  - **Interactive Vertices & Tooltip**:
    - Each vertex renders a visible `<circle r="5.5">` PLUS a transparent `<circle r="20" class="radar-hit" tabindex="0" role="button">` for effortless mouse & finger targeting.
    - Hover/focus shows a floating diegetic tooltip (`Reaction Speed (Reflexes) • 72 (B) • Median: 239 ms`).
    - Click/tap/Enter selects that stat (`onSelect(statKey)`) and opens/updates the Bottom Trend Drawer!

#### 2. `js/guild/charts/ranked-bars.js`
- `renderRankedBars({ stats, mode, nextRankBenchmark, sortMode, selectedKey, onSelect, onTrain })`
- Sort toggle: **`Weaknesses First`** (ascending by `current_score`, default — floats weak spots to the top) vs. **`By Cluster`** (grouped under Baseline, Control & Dexterity, Perception & Spatial, Logic & Flexibility, Bonus).
- Each calibrated row renders:
  - Left: Status icon badge (`▼` amber / `●` parchment / `▲` cyan) + Stat Display Label + Guild Alias (`Reaction Speed · Reflexes`).
  - Center: Horizontal 0–100 progress track with:
    - Filled bar (Raw Skill fill + optional translucent Combat Readiness extension bar in Readiness mode).
    - Vertical antique-gold tick mark (`left: ${personal_best_score}%`) for Personal Best.
    - Optional subtle vertical hairline at `nextRankBenchmark%`.
  - Right: Numeric score (`Cormorant Garamond`), Letter Grade badge (`S`–`F`), Trend chip (`↑ +6`, `↓ -3`, `→ 0`), and when flagged as a weak spot (or on the lowest 2 stats), a compact **`Train This →`** button (`onTrain(statKey)` → closes orb, opens Quest Board, and scrolls/highlights a quest whose stages target `statKey`!).
- Clicking anywhere on the row (except `Train This →`) opens the Bottom Trend Drawer for that stat.

#### 3. `js/guild/charts/trend-drawer.js`
- `renderTrendDrawer({ stat, history, deathsByStage, stageClears, onTrain, onClose })`
- Fetches `GET /api/stats/history?statKey=<key>&limit=20` (with lightweight inline loading text `"Reading crystal resonance…"`).
- **Header**: Stat Label + Guild Alias, Grade, Current Rolling Score, Personal Best metric (`e.g. Median Reaction: 198 ms`), Sample count, and `[ Train This → ]` CTA.
- **Inline SVG Trend Sparkline** (`viewBox="0 0 420 150"`):
  - **Clear Y-Axis Direction Label**:
    - If `lowerIsBetter === true` (e.g., `ms`, `stop delta`): invert the Y-axis so **higher on the chart ALWAYS means better performance**, AND print `"Faster ↑ (lower ms)"` cleanly along the top-left Y-axis with exact min/max numeric tick labels!
    - If `lowerIsBetter === false` (`%` accuracy): standard Y-axis with `"Higher % ↑"`.
  - **Shaded Min–Max Range Band**: subtle translucent polygon/rect between recent min and max values so erratic variance vs. tight consistency is visually obvious at a glance.
  - **Connecting Line**: smooth thin milky-blue `<polyline>` across non-blurred attempts (blurred runs shown as hollow muted dots so players see them without skewing the trend line).
  - **Difficulty-Coded Points (Color + Shape for accessibility)**:
    - Normal: filled parchment/cyan **circle**
    - Hard: filled amber **diamond**
    - Nightmare / Rank Exam: filled crimson/gold **triangle**
    - Include compact inline legend (`● Normal  ◆ Hard  ▲ Nightmare`).
  - Tap/hover any point to read exact date, quest, difficulty, raw metric value, and pass/death status.
- **Stage Breakdown & Deaths-by-Stage Mini Chart**:
  - Lists every contributing stage for the selected stat (e.g., for `reaction_speed`: *Top of the Cliff* and *Kill the Witch*) with Normal / Hard / Nightmare clear badges (`✓` / `—`).
  - Horizontal **Deaths-by-Stage** mini bar chart highlighting where deaths cluster (sourced from `quest_attempts.failed_stage_key`).

#### 4. `js/guild/charts/meta-strip.js`
- Renders the 4 cross-quest derived metrics from `user_meta_stats`:
  - **Consistency** (`0–100`, subtitle: `"Low score variance across runs"`)
  - **Growth Rate** (`+X.X` / `-X.X`, subtitle: `"Average shift from early runs"`)
  - **Grit** (`0–100`, subtitle: `"${total_deaths} falls endured across ${total_attempts} runs"`)
  - **Clutch Rating** (`0–100` or `"—"`, subtitle: `"Performance in final & low-heart moments"`)
- Also displays the global **Deaths-by-Stage** bottleneck breakdown in the `Meta & History` view so players can instantly spot which encounter kills them most often!

#### 5. Uncalibrated (`???`) Expansion Faculties Strip
- Rendered cleanly below the main chart whenever any of the 13 expansion stats have `is_calibrated === false`.
- Displays compact dimmed rune chips (`??? Impulse Control · Composure`, `??? Object Tracking · Hunter's Eye`, etc.), expandable (`Show all 13 locked faculties`) so the modal stays scannable and uncluttered.
- Hovering/tapping a `???` chip displays a 1-line lore hint of what that faculty tests and invites the player to watch the Quest Board for future contracts!

---

## 5. Phased Implementation Plan

Execute sequentially from **Phase 1 to Phase 6**. Each phase leaves the app buildable (`npm run build` passes) and testable independently.

---

### Phase 1: Master Stat Catalog & Pure Scoring Engine (`shared/`)

**Files to create:**
- **Create** `shared/stat-catalog.js`
- **Create** `shared/stat-scoring.js`

**Checklist:**
1. Define all 18 `STAT_DEFINITIONS`, `STAT_BY_KEY`, `BASELINE_STAT_KEYS`, `STAGE_STAT_MAP`, `RANK_BENCHMARKS` (`E: 58, D: 68, C: 76, B: 83, A: 89, S: 95`), and `QUEST_TRAINING_MAP` (maps each `stat_key` to recommended quest IDs for `"Train This →"`).
2. Implement `SCORING_VERSION = 1`, `trimmedMedian`, `mean`, `stdDev`, `letterGrade`, `difficultyCeiling`, `computeStageScore(stageKey, rawMetrics, difficulty, isRankExam)` for all 7 stages (plus a generic fallback scorer for future expansion stages passing `{ accuracy, speedRatio }`), and `computeCombatReadiness(statSummaries, equippedGear)`.
3. Verify edge cases: empty arrays, 0 hits, `null` reaction times, 100% misses, single-sample runs, and blurred runs never produce `NaN` or `Infinity`.

**Verification:** Run a quick Node test command (`node -e "..."`) passing sample Normal, Hard, Nightmare, and failed-stage payloads into `computeStageScore` and `computeCombatReadiness`, verifying Normal caps `<= 75`, Hard caps `<= 90`, Nightmare/Exam reaches `100`, and no `NaN` values occur.

---

### Phase 2: SQLite Schema, Server Stats Engine & API Routes (`server/`)

**Files to create / modify:**
- **Modify** `server/src/db.js`
- **Create** `server/src/stats-engine.js`
- **Create** `server/src/recompute-stats.js`
- **Modify** `server/src/routes.js`
- **Modify** `js/api.js`

**Checklist:**
1. Add the 5 tables (`stat_definitions`, `quest_attempts`, `stage_results`, `user_stat_summaries`, `user_meta_stats`) and 4 indexes to `server/src/db.js`, plus `seedStatDefinitions()` on startup.
2. Build `server/src/stats-engine.js`:
   - `ingestAttempts(adventurerId, attemptsArray)` inside a single `db.transaction`:
     - Validates attempt shape, skips duplicates via `INSERT OR IGNORE` / `ON CONFLICT(client_attempt_id) DO NOTHING`.
     - Inserts `stage_results` ONLY for stages present in `attempt.stages` (computes `primary_score_raw` & `secondary_score_raw` via `shared/stat-scoring.js`).
     - Tracks set of touched `stat_key`s and calls `recomputeStatSummary(adventurerId, statKey)` for each, then `recomputeMetaStats(adventurerId)`.
   - `getStatProfile(adventurerId)`: queries `stat_definitions LEFT JOIN user_stat_summaries`, `user_meta_stats`, `deathsByStage`, `progress` clears per quest/difficulty, and computes `combatReadiness` dynamically using the adventurer's equipped gear.
   - `getStatHistory(adventurerId, statKey, limit = 20)`: returns ordered time-series points + stage breakdowns for the Trend Drawer.
3. Build `server/src/recompute-stats.js` backfill script.
4. Wire routes in `server/src/routes.js`:
   - `POST /api/attempts`
   - `POST /api/attempts/claim`
   - `GET /api/stats/profile`
   - `GET /api/stats/history`
   - Update `POST /api/adventurers` to accept optional `attempts: [...]` and call `ingestAttempts(adventurer.id, body.attempts)` right inside account creation!
5. Add matching client methods in `js/api.js`: `submitAttempt(attempt)`, `claimAttempts(attempts)`, `getStatProfile()`, `getStatHistory(statKey, limit)`.

**Verification:** Start `npm run dev:server`; verify existing `data/witch.sqlite` migrates cleanly and seeds 18 rows in `stat_definitions`. Test `POST /api/attempts`, duplicate retry idempotency (`client_attempt_id`), `POST /api/attempts/claim`, `GET /api/stats/profile`, and `GET /api/stats/history`.

---

### Phase 3: Decoupled `RunRecorder`, Guest Store & Challenge Instrumentation (`js/`)

**Files to create / modify:**
- **Create** `js/telemetry/run-recorder.js`
- **Create** `js/telemetry/attempt-store.js`
- **Modify** `js/game.js`
- **Modify** `js/scenes/cliff.js`, `fall.js`, `gather.js`, `apparitions.js`, `maze.js`, `regain.js`, `strike.js`
- **Modify** `js/scenes/ledger.js` (and `js/guild/panel-register.js` when present) to pass `peekGuestAttempts()` on signup and clear on `200 OK`

**Checklist:**
1. Implement `RunRecorder` (`js/telemetry/run-recorder.js`) with `startStage`, `recordEvent`, `endStage`, `endRun`, `markBlur`, `checkpointLocal`, automatic `visibilitychange`/`blur` tracking during active stages, and `input_device` + `viewport_width` tagging.
2. Implement `attempt-store.js` with `getGuestSessionId`, `recordCompletedAttempt`, `peekGuestAttempts`, `clearGuestAttempts`, `claimGuestAttempts`, and `flushPendingAttempts`.
3. Integrate `RunRecorder` lifecycle into `js/game.js`:
   - Initialize recorder on `startRun` / `startQuest` (and lazily when entering `cliff` from `landing`).
   - Expose `ctx.telemetry` to every scene.
   - On `die()`: close active stage as failed (`passed: false`), seal run (`outcome: 'died'`, `failedStageKey: state.sceneId`), persist via `recordCompletedAttempt(...)`, then spawn fresh recorder for the retry!
   - On final stage clear (end of `strike` / quest end): seal run (`outcome: 'passed'`), persist via `recordCompletedAttempt(...)`.
   - On `abandonAdventurer()` / mid-run exit to guild: seal run (`outcome: 'abandoned'`) if any stage was engaged.
   - On `boot()`: finalize any orphaned `active_attempt_checkpoint` and call `flushPendingAttempts()` if authenticated.
4. Instrument all 7 challenge scenes per Section 3.3 (using `performance.now()` anchored post-paint via `afterPaint` / `lc.frame`, tracking `early_inputs` / `early_clicks`, ignoring `event.repeat`, and never altering existing gameplay timers or touch handling).

**Verification:**
- Play in incognito (unauthenticated): intentionally die on `cliff` once, then beat `cliff` and `fall` → verify `localStorage['witch_attempts']` holds the failed attempt (with ONLY `cliff` in `stages`, no zero-filled later stages!) and `active_attempt_checkpoint` updates after each cleared stage.
- Switch tabs mid-stage → confirm `window_blurred: true` gets recorded.
- Register an adventurer → confirm `witch_attempts` uploads and clears from `localStorage` only after `200 OK`, and SQLite contains all pre-signup attempts with `guest_session_id` preserved!

---

### Phase 4: Identify Orb Inline SVG Charts & Trend Drawer (`js/guild/charts/` + `css/stat-screen.css`)

**Files to create / modify:**
- **Create** `js/guild/charts/radar-chart.js`
- **Create** `js/guild/charts/ranked-bars.js`
- **Create** `js/guild/charts/trend-drawer.js`
- **Create** `js/guild/charts/meta-strip.js`
- **Create** `css/stat-screen.css`
- **Modify** `index.html` (link `/css/stat-screen.css` before `/css/touch.css`)

**Checklist:**
1. Implement `radar-chart.js` with concentric grid rings, Next Rank benchmark ring, milky-blue Current polygon, dashed gold Personal Best polygon, Combat Readiness overlay mode, amber Weak-Spot glow + `▲ / ● / ▼` non-color-only badges, `r="20"` touch hit circles, interactive hover/tap tooltip, and `Baseline 5 | Expansion` toggle when `> 8` stats are calibrated.
2. Implement `ranked-bars.js` with `Weaknesses First` / `By Cluster` sorting, 0–100 bar, Personal Best vertical gold tick, Letter Grade (`S`–`F`), Trend chip (`↑ / ↓ / →`), non-color-only badge, and `"Train This →"` action callback.
3. Implement `trend-drawer.js` with inline SVG Trend Sparkline (inverted Y-axis + clear `"Faster ↑ (lower ms)"` label for time metrics, shaded min–max consistency band, shape+color difficulty dots for Normal/Hard/Nightmare, hollow dots for blurred runs), stage breakdown table with Normal/Hard/Nightmare clear checkmarks, and mini Deaths-by-Stage horizontal bar chart.
4. Implement `meta-strip.js` for Consistency, Growth Rate, Grit, and Clutch Rating + full Deaths-by-Stage chart.
5. Style everything in `css/stat-screen.css` matching `css/theme.css` (`IM Fell English`, `Cormorant Garamond`, dark stone/parchment, milky-blue arcane energy, antique gold, ember amber) with full `html.input-touch` mobile rules (single-column stacked header, 44px touch targets, horizontally centered responsive SVG viewBoxes, zero horizontal scroll overflow).

**Verification:** Render all 3 views (`Radar`, `Ranked Bars`, `Meta & History`) plus the `Trend Drawer` with mock/real profiles containing (a) fresh 5-stat F-Rank player, (b) player with 1 obvious weak spot, (c) player with 10+ calibrated stats, and (d) player with 0 deaths vs. 15 deaths.

---

### Phase 5: Assemble Identify Orb Panel & Wire Cross-Hub Navigation (`js/guild/panel-orb.js`)

**Files to create / modify:**
- **Create / Update** `js/guild/panel-orb.js`
- **Modify** `js/scenes/guild.js` (pass `onOpenQuestBoard(highlightStatKey)`, `onStartRankExam`, `onOpenAccountSettings`)
- **Modify** `js/guild/panel-quests.js` (support optional `highlightStatKey` filter/badge so `"Train This →"` spotlights matching contracts immediately)

**Checklist:**
1. Assemble `panel-orb.js` inside `modal-shell.js`:
   - Fetch `getStatProfile()` on open (plus refresh after any quest clear or gear equip).
   - **Top Card**: Adventurer Name, Rank Crest (`F`–`S`), Guild Points bar toward next Rank-Up Exam, unassisted **Rank-Up Exam** CTA when unlocked, and the **`Raw Skill | Combat Readiness`** segmented toggle (defaults to `Raw Skill`).
   - **View Switcher**: `Radar` (default) | `Ranked Bars` | `Meta & History`.
   - **Uncalibrated (`???`) Strip**: Compact dimmed rune chips beneath the active view for all uncalibrated expansion stats, with lore tooltip on tap/hover.
   - **Bottom Drawer**: Opens smoothly on vertex or bar click, fetches `getStatHistory(statKey)`, and wires `"Train This →"` directly into `onOpenQuestBoard(statKey)`.
2. Ensure standalone dev preview works even before or alongside the Guild Hall: support `/?scene=guild&panel=orb` in dev mode so the Stat Screen can be opened and inspected in 1 click!

**Verification:** Click `#layer-identify-orb` on desktop and mobile (`?input=touch`):
- Toggle `Raw Skill ↔ Combat Readiness` and watch the overlay polygon and bar extensions animate smoothly without mutating raw scores.
- Click a weak-spot vertex → verify Trend Drawer opens with real raw metrics (e.g., median ms) and Deaths-by-Stage.
- Click `"Train This →"` → verify Orb closes and Quest Board opens highlighting a matching quest.

---

### Phase 6: End-to-End QA, Accessibility & Build Verification

Run the full verification checklist across **Desktop (1440×900)**, **Narrow Desktop (850×700)**, **Mobile Portrait (390×844 `?input=touch`)**, and **Mobile Landscape (844×390 `?input=touch`)**:

1. **Multi-Attempt Pre-Signup Capture**: Die twice on `cliff`/`gather` as a guest, then complete *Save the Princess*, register with Maren, and open the Identify Orb → confirm Grit reflects the 2 deaths, Deaths-by-Stage shows those fatal stages, unreached stages from the failed runs did NOT drag down later stage scores, and `localStorage['witch_attempts']` is empty after claim.
2. **Offline / Retry Idempotency**: Simulate a failed `POST /api/attempts` (stop API briefly), confirm attempt queues in `localStorage['pending_attempts']`, restart API, reload Guild Hub → confirm single clean row inserted with zero duplicates.
3. **Anti-Skew Guardrails**:
   - Trigger `visibilitychange` (tab switch) during `maze` → confirm `window_blurred = 1` in DB and run appears as hollow dot on sparkline without corrupting rolling average.
   - Spam keys between gunman shots on `cliff` → confirm `early_inputs` increments instead of recording `0 ms` reactions.
4. **Gear Isolation & Difficulty Ceilings**:
   - Equip Sword + Armor, complete a Normal run → verify Raw Skill stats stay capped `<= 75` and evaluate raw `reaction_ms` / `delta_from_zero` cleanly; toggling **Combat Readiness** displays the gear boost overlay.
   - Clear Hard and Nightmare runs → confirm scores scale up to 90 and 100 respectively, and Trend Sparkline plots distinct shapes/colors per difficulty.
5. **Uncalibrated Expansion Safety**: Confirm none of the 13 uncalibrated `???` stats appear as `0` vertices on the Radar Chart; manually insert 1 mock `impulse_control` stage result to confirm it automatically moves from the `???` strip onto the Radar Chart and Ranked Bars!
6. **Accessibility & Mobile Ergonomics**:
   - Navigate the entire Identify Orb using keyboard only (`Tab`, `Enter`, `Escape`).
   - Verify color-blind clarity (every weak spot, trend, and difficulty dot has a non-color symbol/text label).
   - Verify tapping radar vertices on mobile (`390×844`) is reliable via `r="20"` hit targets and scrolling inside the modal never triggers accidental background panorama pans.
7. **Build & Backfill**:
   - Run `node server/src/recompute-stats.js` and confirm clean recalculation with 0 errors.
   - Run `npm run build` and confirm clean production bundle with 0 errors.

---

## 6. File Inventory Summary (Quick Reference for Implementers)

| Action | Path | Purpose |
| :--- | :--- | :--- |
| **Create** | `shared/stat-catalog.js` | Master catalog of 18 stats (5 baseline + 13 expansion), `STAGE_STAT_MAP`, rank benchmarks, and stat-to-quest training links |
| **Create** | `shared/stat-scoring.js` | Versioned (`SCORING_VERSION = 1`) pure scoring formulas for all 7 stages, trimmed median, letter grades, difficulty ceilings, and dynamic Combat Readiness |
| **Create** | `server/src/stats-engine.js` | Transactional attempt ingestion, idempotent claiming, rolling ~5-run summary recomputation, Meta Stats (`Consistency`, `Growth Rate`, `Grit`, `Clutch Rating`), and history queries |
| **Create** | `server/src/recompute-stats.js` | CLI backfill script to recompute historical scores when `SCORING_VERSION` changes |
| **Create** | `js/telemetry/run-recorder.js` | Decoupled `RunRecorder` class with `performance.now()`, tab-blur detection, input-device tagging, and crash checkpointing |
| **Create** | `js/telemetry/attempt-store.js` | Guest `localStorage['witch_attempts']` storage, post-signup claim flow, and `pending_attempts` offline retry queue |
| **Create** | `js/guild/charts/radar-chart.js` | Inline SVG Radar/Spider Chart (calibrated stats only, PB dashed gold overlay, Combat Readiness overlay, amber weak-spot glow, `r="20"` touch targets) |
| **Create** | `js/guild/charts/ranked-bars.js` | Ranked Horizontal Bars (`Weaknesses First` / `By Cluster`) with PB ticks, grade/trend chips, accessibility badges, and `"Train This →"` links |
| **Create** | `js/guild/charts/trend-drawer.js` | Click-to-drill-down inline SVG Trend Sparkline (inverted ms axis, shaded variance band, difficulty shapes) + Deaths-by-Stage mini chart |
| **Create** | `js/guild/charts/meta-strip.js` | Cross-quest Meta Stats strip (`Consistency`, `Growth Rate`, `Grit`, `Clutch Rating`) & global Deaths-by-Stage chart |
| **Create** | `js/guild/panel-orb.js` | Complete Identify Orb modal uniting Header, `Raw Skill / Combat Readiness` toggle, 3 chart views, `???` Locked Faculties strip, and Trend Drawer |
| **Create** | `css/stat-screen.css` | Arcane crystal-on-parchment styling for all Identify Orb views, tooltips, drawers, and `html.input-touch` mobile layouts |
| **Modify** | `server/src/db.js`, `server/src/routes.js`, `js/api.js` | SQLite DDL migrations, `stat_definitions` seed, and `/api/attempts`, `/api/attempts/claim`, `/api/stats/profile`, `/api/stats/history` endpoints |
| **Modify** | `js/game.js`, `index.html`, `js/scenes/ledger.js` | Wire `RunRecorder` into run/death/clear/boot lifecycle, claim guest attempts on registration, link `stat-screen.css` |
| **Modify** | `js/scenes/{cliff,fall,gather,apparitions,maze,regain,strike}.js` | Add post-paint `ctx.telemetry` event & stage hooks without modifying gameplay rules or controls |
