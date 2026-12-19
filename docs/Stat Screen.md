# **Stat Screen — Identify Orb Specification**

Cognitive Stat Mapping, Future Quest Expansion Faculties, and Telemetry Rules

# **Part 1: Save the Princess — Stage-by-Stage Stat Mapping**

The Save the Princess entrance gauntlet establishes the player's initial Adventurer profile the first time they touch the Identify Orb in Bosmere.

*Note: Millisecond windows, countdown pacing, and word-set sizes reflect baseline tuning for Normal difficulty to preserve headroom for Hard and Nightmare tiers.*

## **Baseline 5 Core Stats**

| Cognitive Stat Label | Guild Alias | What It Tests | Contributing Stages |
| :---- | :---- | :---- | :---- |
| Reaction Speed | Reflexes | How rapidly the player responds to sudden visual threats or cues. | Top of Cliff, Kill The Witch |
| Timing & Precision | Agility | How accurately the player executes inputs under moving countdown pressure. | Down the Cliff, Kill The Witch (secondary) |
| Visual Scanning | Perception | How quickly the player locates target items inside shifting visual clutter. | Cave Entrance, Inside the Cave (secondary) |
| Working Memory | Willpower / Mind | How reliably the player holds, orders, and recognizes sequences under interference. | Inside the Cave, Regain Your Body |
| Processing Speed | Focus | How quickly and accurately the player evaluates symbols, text, and counts. | Maze in the Cave Depths, Cave Entrance (secondary) |

## **Stage-by-Stage Breakdown**

| Stage | Challenge Mechanic | Primary Stat | Secondary Stat | Raw Metrics to Capture |
| :---- | :---- | :---- | :---- | :---- |
| Top of Cliff | Dodge incoming gunman shots (A/W/S/D mapped to right, feet, head, left) as reaction windows tighten from 400 ms down to 175 ms. Two misses end run. | Reaction Speed (Reflexes) | — | per-shot reaction\_times\_ms, target\_window\_ms, correct\_direction\_count, hits\_taken, total\_shots |
| Down the Cliff | Rapid countdown from 100 toward 0; press Spacebar near 0 to brake descent velocity using branches and land at 30 ft/s or less without hitting 0\. | Timing & Precision (Agility) | — | stop\_deltas\_from\_zero, final\_velocity\_fps, branches\_hit, missed\_branches |
| Cave Entrance | Numbers 1–20 appear randomly; click 8 target numbers shown in red script within 60s. Positions reshuffle after every click. | Visual Scanning (Perception) | Processing Speed (Focus) | time\_to\_each\_target\_ms, total\_time\_ms, wrong\_clicks, completed\_count |
| Inside the Cave | Memorize the exact top-to-bottom order of 10 words, then click them in original order after reshuffling. Repeated 3 times. | Working Memory (Willpower / Mind) | Visual Scanning (Perception) | round\_accuracies, total\_mistakes, memorize\_time\_ms, recall\_time\_ms |
| Maze in the Cave Depths | Words ranging from 5 to 12 characters appear; count characters and click the matching number (5–12). 60s to clear 12 words. | Processing Speed (Focus) | — | time\_per\_word\_ms, correct\_count, wrong\_count, total\_time\_ms |
| Regain Your Body | Memorize escalating word sets (5 from 20 up to 15 from 36\) and pick them out from the larger distractor pool. | Working Memory (Willpower / Mind) | Focus / Endurance | highest\_set\_cleared, per\_set\_accuracy, false\_positives, recall\_time\_ms |
| Kill The Witch | Screen flashes red 3 times; click within 0.25 s (attack 1), 0.20 s (attack 2), and 0.18 s (attack 3). | Reaction Speed (Reflexes) | Timing & Precision (Agility) | strike\_times\_ms (3 values), missed\_flashes, cleared |

Pairing overlapping stages keeps any single lucky or laggy click from distorting the player's profile: Reaction Speed blends sustained multi-directional dodging (Top of Cliff) with peak clutch bursts (Kill The Witch), while Working Memory combines ordered sequential recall (Inside the Cave) with recognition recall under distractor interference (Regain Your Body).

# **Part 2: Expansion Stat Pool for Future Quests**

To expand the Identify Orb without overlapping the 5 baseline stats, future quest contracts can target any of the following cognitive faculties. Each slot starts dimmed as Uncalibrated (???) on the stat screen and unlocks automatically the first time the player clears a quest tagged with that stat.

*Design tip: Roughly 9 to 12 total active stats (5 baseline plus 4 to 7 selected below) keeps the Identify Orb radar chart or two-column layout balanced and readable.*

## **1\. Control, Pacing & Dexterity**

Focuses on restraint, continuous cursor control, and endurance rather than discrete click speed.

| Cognitive Stat Label | Guild Alias | What It Tests | Example Mini-Game Concept |
| :---- | :---- | :---- | :---- |
| Impulse Control (Inhibition) | Composure | Holding back a response on fakes, decoys, or conflicting cues (Go/No-Go and Stroop-style tests). | Dueling a goblin lord who telegraphs feints alongside real strikes; or blocking only glowing runes whose word matches rather than the ink color. |
| Visuomotor Precision | Finesse | Continuous hand-eye cursor control rather than single discrete clicks or key taps. | Tracing a lockpick path or enchanting sigil through a narrow channel without brushing walls; tracking and clicking small darting wisps. |
| Sustained Attention | Resolve | Holding steady accuracy across a longer sequence without late-run fatigue or drift. | Keeping watch over a campsite through waves of rare, irregular shadow cues while ignoring quiet false alarms. |

## **2\. Perception & Spatial Awareness**

Expands beyond static scanning into motion tracking, peripheral awareness, and spatial reasoning.

| Cognitive Stat Label | Guild Alias | What It Tests | Example Mini-Game Concept |
| :---- | :---- | :---- | :---- |
| Object Tracking | Hunter's Eye | Following multiple moving targets simultaneously through clutter (Multiple Object Tracking). | Watching 3 marked bandits or cursed wraiths shuffle rapidly among 8–10 identical decoys, then picking out the originals. |
| Peripheral Awareness | Sixth Sense | Detecting brief visual cues outside the center of gaze while keeping attention anchored mid-screen. | Disarming a central trap glyph while reacting to arrows flashing from flanks (anchored inside a scaled central play zone for monitor fairness). |
| Spatial Reasoning | Navigation | Mental rotation, map orientation, and judging geometric fit. | Rotating shattered rune tiles to unlock a vault door; selecting the correctly rotated trail map during the escort road to Lithenia. |

## **3\. Logic, Flexibility & Applied Skills**

Gives non-reflex players distinct strengths to build and pairs naturally with alchemy, puzzles, and boss mechanics.

| Cognitive Stat Label | Guild Alias | What It Tests | Example Mini-Game Concept |
| :---- | :---- | :---- | :---- |
| Cognitive Flexibility (Task Switching) | Tactics | Shifting cleanly between changing rules mid-encounter with minimal switch-cost lag. | An encounter where odd rounds ask you to match color and even rounds ask you to match shape or elemental weakness. |
| Divided Attention | Alertness | Splitting focus across two active tasks simultaneously. | Guarding the Lithenia carriage: balancing a road meter with keys while flagging ambush signs or loot targets with the mouse. |
| Pattern Recognition | Insight | Spotting sequences, anomalies, and underlying rules quickly (inductive logic). | Cracking alchemical rune sequences, completing missing glyph matrices, or picking the odd mimic chest out of a subtle visual pattern. |
| Verbal / Lexical Speed | Arcana | Rapid word processing, spelling accuracy, and anagram decoding under pressure. | Unscrambling incantations before a ritual finishes; separating real spell words from corrupted ones in rapid sequence. |
| Numeric Estimation | Appraisal | Quick mental math, ratio comparison, and quantity estimation. | Rapidly balancing potion reagent ratios, choosing which chest bundle yields higher gold-to-weight value, or matching target damage sums. |
| Risk Calibration | Judgment | Speed-accuracy trade-offs and push-your-luck decision timing. | Pulling treasure from a collapsing chamber where each extra second multiplies reward value while increasing collapse risk. |

## **Optional Bonus Stat**

| Cognitive Stat Label | Guild Alias | What It Tests | Example Mini-Game Concept |
| :---- | :---- | :---- | :---- |
| Rhythm & Audio Timing | Cadence | Matching rhythmic audio cues or parry beats accurately. | Parrying rhythmic forge strikes or enchanted bell pulses (with a clear visual pulse fallback for muted browsers). |

# **Part 3: Derived Meta Stats (Cross-Quest)**

These metrics require no dedicated mini-games; they compute automatically from logged multi-attempt history across all contracts:

* **Consistency:** Evaluates how tightly clustered scores are across comparable runs (low variance vs. wide swings).  
* **Growth Rate:** Measures average improvement delta from early attempts to recent personal bests (e.g., reaction speed reductions across retries).  
* **Grit:** Quantifies total failed attempts completed prior to earning clears (vital telemetry for high-tier and Nightmare completions).  
* **Clutch Rating:** Isolates accuracy and reaction performance specifically during final, low-heart, or high-pressure windows (e.g., final strikes of Kill The Witch).

# **Part 4: Identify Orb UI Layout & Data Storage Rules**

## **Identify Orb Display Structure**

* **Top Card — Guild Identity Header:** Displays Adventurer Name, Current Rank badge (F through S), Adventurer Points progress bar toward next Rank-Up Exam, and an active toggle between Raw Skill (unbuffed baseline) and Combat Readiness (augmented by equipped Sword, Armor, and Enchantments).  
* **Middle — Stat Bars / Radar Chart:** Renders a 0–100 scale with assigned letter grades for all unlocked stats, accompanied by dimmed Uncalibrated (???) slots for undiscovered expansion faculties.  
* **Bottom — Per-Stage Breakdown & History Tab:** Selecting any individual stat displays underlying telemetry metrics (mean reaction times, descent velocity, memory tier heights), directional run trends, and clear badges across Normal, Hard, and Nightmare tiers.

## **Multi-Attempt Telemetry & Scoring Rules**

* **Capture Every Attempt (Pre- and Post-Signup):** Store pre-registration attempts under a temporary `guest_session_id` in `localStorage` as a `witch_attempts` array. When the player registers with Maren, upload and bind the entire history (passes and fails) to their new account so early struggle and improvement deltas are preserved.  
* **Store Raw Data, Not Just Final Scores:** Persist raw per-stage metrics alongside `quest_id`, `difficulty`, `gear_used`, `is_rank_exam`, and `completed_at` so balancing curves can be updated later without losing player history.  
* **Null-Safe Incomplete Runs:** Only score a stage metric from attempts where the player actually reached and engaged with that stage. Unreached stages after an early death stay null so they do not unfairly drag down averages (while overall deaths-per-stage and attempt counts still update Grit).  
* **Rolling Average \+ All-Time Peak:** Calculate each 0–100 stat from the player's last \~5 comparable unbuffed runs while displaying their personal best underneath.  
* **Strict Gear Separation:** Ignore sword cycle reductions and armor heart mitigation when calculating raw cognitive stats; evaluate the actual per-action metrics (`reaction_ms`, `accuracy`, `time_per_word_ms`).  
* **Difficulty Scaling Ceiling:** A clean 0–100 curve can cap Normal-only mastery around \~75, Hard around \~90, and reserve 91–100 for Nightmare clears and pure-skill Rank-Up Exams.  
* **Plug-and-Play Stage Tagging:** Attach `primary_stat` and optional `secondary_stat` metadata to every new quest stage so new contracts roll directly into the Identify Orb automatically.

# **Part 5: In-Game Stat Tracking Implementation**

How each mini-game captures accurate, tamper-resistant, multi-attempt cognitive telemetry without bloating game logic or penalizing players for browser frame lag.

## **1\. Decoupled Telemetry Recorder Architecture**

Keep stat collection separate from rendering and combat rules by introducing a single shared tracker module (e.g., `RunRecorder` / `StatTracker`). Individual mini-games never write directly to localStorage or the database; they emit standardized lifecycle calls:

* `startRun(config)` — initializes a run attempt with a fresh UUID (`attempt_id`), `quest_id`, `difficulty`, `is_rank_exam`, snapshot of equipped `gear_used`, `guest_session_id` (when unauthenticated), and `input_device`.  
* `startStage(stageKey, primaryStat, secondaryStat)` — opens a stage record, timestamps start, and initializes an empty `events` array.  
* `recordEvent(payload)` — appends one raw observation (per shot, branch press, target click, memory round, or word count).  
* `endStage(passed, summaryMetrics)` — closes the stage, computes lightweight aggregates, and immediately checkpoints the in-progress attempt to localStorage so tab crashes or retries preserve completed stage data.  
* `endRun(outcome, failedStageKey)` — seals the attempt (`passed`, `died`, or `abandoned`), leaves unreached stages omitted/null rather than zero-filled, and routes the payload to local guest storage or the backend API.

## **2\. Measurement Accuracy & Anti-Skew Safeguards**

Because browser mini-games measure sub-second human performance, a few guardrails keep stats fair and meaningful:

* **Monotonic High-Resolution Clocks:** Use `performance.now()` rather than `Date.now()` for all reaction windows and durations so system clock adjustments cannot distort measurements.  
* **Post-Paint Stimulus Timestamps:** Capture `cue_shown_at = performance.now()` inside `requestAnimationFrame` right after applying the visual flash/class change so frame rendering time is not charged against the player's reaction speed.  
* **Anticipation / Spam Filtering:** Track clicks or keypresses fired before a cue appears as `early_inputs` / `false_starts` instead of clamping them to `0 ms`, and ignore keyboard auto-repeat events (`if (event.repeat) return;`).  
* **Tab-Blur / Focus Detection:** Listen to `visibilitychange` and `window.blur` during active stages; if focus leaves the tab, flag `window_blurred: true` so distracted runs can be excluded from rolling averages (while still counting attempt history).  
* **Input Context Tagging:** Record `input_device` (`mouse`, `keyboard`, `touch`, or `mixed`) and optional `viewport_width` so mobile tap latency or trackpad drag differences can be interpreted fairly later.

## **3\. Save the Princess — Instrumentation Hooks**

| Stage | Cue Start (t0) | Player Stop (t1) | Key Events Logged per Action |
| :---- | :---- | :---- | :---- |
| Top of Cliff | Frame where directional warning box flashes | Valid A/W/S/D press or window expiry | target\_window\_ms, direction, input\_key, reaction\_ms, hit, early\_input |
| Down the Cliff | Branch countdown initialization (100 → 0\) | Spacebar press or countdown reaching 0 | countdown\_at\_press, delta\_from\_zero, velocity\_before, velocity\_after, missed |
| Cave Entrance | Board render showing target number (and after each reshuffle) | Click on target number or wrong number | target\_number, clicked\_number, elapsed\_ms, correct |
| Inside the Cave | Recall phase start (after words reshuffle) | Each word click until 10 selected | round (1–3), expected\_pos, clicked\_word, elapsed\_ms, correct, memorize\_duration\_ms |
| Maze in the Cave Depths | Word displayed on screen | Click on count button (5–12) | word\_length, selected\_length, elapsed\_ms, correct |
| Regain Your Body | Distractor pool rendered for current set size | Toggle/confirm selections for the set | set\_size, pool\_size, hits, false\_positives, missed\_targets, recall\_duration\_ms |
| Kill The Witch | Frame where red attack flash appears (attacks 1–3) | Mouse click or window expiry (0.25s, 0.20s, 0.18s) | attack\_index, window\_ms, reaction\_ms, hit, early\_click |

## **4\. Pre-Signup Persistence & Post-Signup Sync**

* **Guest Phase (Before Registration):** Store every run (pass or fail) inside a `witch_attempts` array in localStorage tied to a generated `guest_session_id`.  
* **Claiming History on Registration:** When the player submits Adventurer Name and Password to Maren, send `witch_attempts` in the registration request (or an immediate `POST /api/attempts/claim` call). Clear the local array only after receiving a `200 OK` server confirmation.  
* **Authenticated Offline Fallback:** After signup, `POST /api/attempts` at the end of every run. If a network error occurs, queue failed payloads in localStorage (`pending_attempts`) and retry silently on the next Guild Hub load. Using a client-generated `attempt_id` as an idempotency key prevents duplicate rows on retry.

## **5\. Minimal RunRecorder Reference Skeleton (JS/TS)**

```js
class RunRecorder {
  constructor({ questId, difficulty, gearUsed, isRankExam = false, guestSessionId = null }) {
    this.attempt = {
      attempt_id: crypto.randomUUID(),
      guest_session_id: guestSessionId,
      quest_id: questId,
      difficulty,
      is_rank_exam: isRankExam,
      gear_used: { ...gearUsed },
      window_blurred: false,
      input_device: 'unknown',
      started_at: new Date().toISOString(),
      completed_at: null,
      outcome: null,
      failed_stage_key: null,
      stages: {}
    };
    this.activeStageKey = null;
    this.stageStartPerf = 0;
  }

  markBlur() { this.attempt.window_blurred = true; }

  startStage(stageKey, primaryStat, secondaryStat = null) {
    this.activeStageKey = stageKey;
    this.stageStartPerf = performance.now();
    this.attempt.stages[stageKey] = {
      primary_stat: primaryStat,
      secondary_stat: secondaryStat,
      passed: false,
      duration_ms: 0,
      events: [],
      summary: {}
    };
  }

  recordEvent(eventPayload) {
    if (!this.activeStageKey) return;
    this.attempt.stages[this.activeStageKey].events.push(eventPayload);
  }

  endStage(passed, summary = {}) {
    if (!this.activeStageKey) return;
    const stage = this.attempt.stages[this.activeStageKey];
    stage.passed = passed;
    stage.duration_ms = Math.round(performance.now() - this.stageStartPerf);
    stage.summary = summary;
    this.activeStageKey = null;
    this.checkpointLocal();
  }

  endRun(outcome, failedStageKey = null) {
    this.attempt.outcome = outcome; // 'passed' | 'died' | 'abandoned'
    this.attempt.failed_stage_key = failedStageKey;
    this.attempt.completed_at = new Date().toISOString();
    return this.attempt;
  }

  checkpointLocal() {
    localStorage.setItem('active_attempt_checkpoint', JSON.stringify(this.attempt));
  }
}
```

## **6\. Computing Normalized 0–100 Scores from Raw Metrics**

Keep raw telemetry untouched and run a versioned pure function (`computeStageScore(stageKey, rawMetrics, difficulty)`) to translate metrics into normalized 0–100 stat values:

* Use the **median** or trimmed mean for reaction metrics so a single momentary sneeze or OS lag spike does not unfairly drag down a player's score.  
* Apply a **rolling window** (typically the last \~5 non-blurred, comparable engagements) for `current_score`, while retaining all-time peaks separately.  
* **Difficulty Ceilings:** A balanced curve generally caps Normal-only mastery around \~75, Hard around \~90, and reserves 91–100 for Nightmare clears and unassisted Rank-Up Exams.  
* **Gear Isolation:** Ignore weapon cycle reductions and armor heart mitigation during calculation; evaluate per-action performance directly (`reaction_ms`, `delta_from_zero`, accuracy, `time_per_word_ms`).

# **Part 6: Database Schema Design (Relational SQL / PostgreSQL)**

A normalized relational schema paired with `JSONB` payloads for variable per-stage raw metrics provides fast indexed queries for the Identify Orb, clean expansion to future quests without constant migrations, and full audit history across retries. *(Shown in PostgreSQL dialect; adaptable to SQLite/MySQL by swapping UUID/JSONB/TIMESTAMPTZ for TEXT/JSON/DATETIME.)*

## **1\. Schema Overview**

| Table | Purpose | Cardinality |
| :---- | :---- | :---- |
| users | Adventurer accounts, active rank, and guild points. | 1 row per registered player |
| stat\_definitions | Master catalog of the 5 baseline stats and all future expansion stats. | \~15–20 static rows |
| quest\_attempts | Every single quest run (pass, death, or abandon) including pre-signup claims. | Many rows per user |
| stage\_results | Per-stage telemetry ONLY for stages actually reached (null-safe by omission). | 1–N rows per attempt |
| user\_stat\_summaries | Precomputed cached stat profile so the Identify Orb opens in one fast query. | 1 row per user per stat |
| user\_meta\_stats | Precomputed cross-quest meta metrics (Grit, Growth Rate, Clutch, Consistency). | 1 row per user |

*(Note: Combat Readiness does not require duplicate telemetry tables—calculate it dynamically on read by layering currently equipped weapon, armor, and enchantment modifiers on top of user\_stat\_summaries.)*

## **2\. Core Table Definitions (SQL DDL)**

```sql
-- 1. Adventurer Accounts
CREATE TABLE users (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    adventurer_name   VARCHAR(40) UNIQUE NOT NULL,
    password_hash     TEXT NOT NULL,
    current_rank      VARCHAR(2) NOT NULL DEFAULT 'F'
                      CHECK (current_rank IN ('F','E','D','C','B','A','S')),
    adventurer_points INTEGER NOT NULL DEFAULT 0,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Master Stat Catalog (enables plug-and-play expansion quests)
CREATE TABLE stat_definitions (
    stat_key          VARCHAR(40) PRIMARY KEY, -- e.g. 'reaction_speed', 'impulse_control'
    display_label     VARCHAR(60) NOT NULL,    -- e.g. 'Reaction Speed'
    guild_alias       VARCHAR(40) NOT NULL,    -- e.g. 'Reflexes'
    cluster           VARCHAR(40) NOT NULL,    -- 'baseline' | 'control_dexterity' | 'perception_spatial' | 'logic_flexibility' | 'bonus'
    is_baseline       BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order        SMALLINT NOT NULL DEFAULT 0
);

-- 3. Quest Attempts (one row per run — pass, died, or abandoned)
CREATE TABLE quest_attempts (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_attempt_id UUID UNIQUE NOT NULL,    -- idempotency key for batch/retry uploads
    guest_session_id  UUID,                    -- preserves origin of pre-signup runs
    quest_id          VARCHAR(60) NOT NULL,    -- e.g. 'save_the_princess'
    difficulty        VARCHAR(12) NOT NULL
                      CHECK (difficulty IN ('normal', 'hard', 'nightmare')),
    is_rank_exam      BOOLEAN NOT NULL DEFAULT FALSE,
    gear_snapshot     JSONB NOT NULL DEFAULT '{}'::jsonb,
    outcome           VARCHAR(12) NOT NULL
                      CHECK (outcome IN ('passed', 'died', 'abandoned')),
    failed_stage_key  VARCHAR(60),             -- NULL when passed
    window_blurred    BOOLEAN NOT NULL DEFAULT FALSE,
    input_device      VARCHAR(16) DEFAULT 'unknown',
    started_at        TIMESTAMPTZ NOT NULL,
    completed_at      TIMESTAMPTZ NOT NULL
);

-- 4. Stage Results (only created for stages actually reached — prevents zero-bias)
CREATE TABLE stage_results (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id          UUID NOT NULL REFERENCES quest_attempts(id) ON DELETE CASCADE,
    stage_key           VARCHAR(60) NOT NULL,  -- e.g. 'top_of_cliff', 'kill_the_witch'
    primary_stat_key    VARCHAR(40) NOT NULL REFERENCES stat_definitions(stat_key),
    secondary_stat_key  VARCHAR(40) REFERENCES stat_definitions(stat_key),
    passed              BOOLEAN NOT NULL,
    duration_ms         INTEGER NOT NULL CHECK (duration_ms >= 0),
    raw_metrics         JSONB NOT NULL,        -- stage-specific arrays & summary metrics
    primary_score_raw   NUMERIC(5,2),          -- normalized 0-100 score (recomputable)
    secondary_score_raw NUMERIC(5,2),
    scoring_version     SMALLINT NOT NULL DEFAULT 1,
    recorded_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (attempt_id, stage_key)
);

-- 5. Cached Per-Stat Profile (powers fast Identify Orb rendering)
CREATE TABLE user_stat_summaries (
    user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stat_key              VARCHAR(40) NOT NULL REFERENCES stat_definitions(stat_key),
    is_calibrated         BOOLEAN NOT NULL DEFAULT FALSE, -- FALSE displays as '???'
    current_score         NUMERIC(5,2),                   -- rolling ~5-run score (0-100)
    personal_best_score   NUMERIC(5,2),
    personal_best_metric  JSONB,          -- e.g. {"label":"Avg Reaction","value":198,"unit":"ms"}
    first_score           NUMERIC(5,2),   -- baseline anchor for Growth Rate
    consistency_std_dev   NUMERIC(5,2),   -- lower = more consistent
    sample_count          INTEGER NOT NULL DEFAULT 0,
    letter_grade          VARCHAR(2),     -- 'S','A','B','C','D','F'
    trend_direction       VARCHAR(6) NOT NULL DEFAULT 'flat'
                          CHECK (trend_direction IN ('up', 'down', 'flat')),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, stat_key)
);

-- 6. Cross-Quest Derived Meta Stats
CREATE TABLE user_meta_stats (
    user_id               UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    total_attempts        INTEGER NOT NULL DEFAULT 0,
    total_clears          INTEGER NOT NULL DEFAULT 0,
    total_deaths          INTEGER NOT NULL DEFAULT 0,
    most_fatal_stage_key  VARCHAR(60),
    grit_score            NUMERIC(5,2) NOT NULL DEFAULT 0,
    growth_rate           NUMERIC(5,2) NOT NULL DEFAULT 0,
    clutch_rating         NUMERIC(5,2),
    consistency_index     NUMERIC(5,2),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Recommended Indexes
CREATE INDEX idx_quest_attempts_user_quest_time
    ON quest_attempts (user_id, quest_id, completed_at DESC);
CREATE INDEX idx_stage_results_attempt
    ON stage_results (attempt_id);
CREATE INDEX idx_stage_results_stat_time
    ON stage_results (primary_stat_key, recorded_at DESC);
```

## **3\. Example raw\_metrics JSONB Payloads**

Storing exact arrays inside `stage_results.raw_metrics` supports different mini-game mechanics in one table while enabling score recalculation whenever tuning curves change:

```json
// top_of_cliff
{
  "target_windows_ms": [400, 350, 300, 250, 200, 185, 175],
  "reaction_times_ms": [291, 268, 252, 239, 194, 182, 169],
  "correct_direction_count": 7,
  "hits_taken": 0,
  "early_inputs": 0,
  "median_reaction_ms": 239
}

// down_the_cliff
{
  "branch_deltas_from_zero": [14, 9, 4, 11],
  "branches_hit": 4,
  "missed_branches": 0,
  "final_velocity_fps": 18.4
}

// regain_your_body
{
  "highest_set_cleared": 15,
  "sets": [
    { "set_size": 5, "pool_size": 20, "hits": 5, "false_positives": 0, "recall_ms": 4800 },
    { "set_size": 7, "pool_size": 22, "hits": 7, "false_positives": 1, "recall_ms": 7900 }
  ],
  "overall_accuracy": 0.94
}
```

## **4\. Transactional Write & Recalculation Flow**

* 1\. On run submission, open a single database transaction: insert the row into `quest_attempts` (using `ON CONFLICT (client_attempt_id) DO NOTHING` for idempotency) and bulk-insert all reached `stage_results`.  
* 2\. Recompute only the `user_stat_summaries` rows touched by `primary_stat_key` / `secondary_stat_key` in that run, plus `user_meta_stats`.  
* 3\. Whenever scoring formulas are updated (for example, rebalancing Normal difficulty curves), bump `scoring_version` and run a one-time backfill script over `stage_results` to regenerate `primary_score_raw`, `secondary_score_raw`, and `user_stat_summaries` without losing historical player runs.

# **Part 7: Visual Graph Views & Weakness Identification UI**

A multi-view visualization layer inside the Identify Orb modal so players can read their cognitive profile in two seconds, spot bottlenecks instantly, and click straight into training quests.

## **1\. Matching the Rustic / Arcane Inline SVG Aesthetic**

To stay cohesive with the Bosmere Guild Hall SVG architecture (Parts 1–4 of the Adventurers Guild document), render graphs in **direct inline SVG** styled like projected crystal energy over parchment/dark wood rather than stark corporate analytics dashboards:

* **Background Grid:** Thin dusty-parchment / faint cyan concentric rings and axis lines.  
* **Primary Data Fill:** Translucent milky-blue / cyan polygon with crisp vector edges.  
* **Peak / Target Overlays:** Soft dashed antique gold for Personal Best and optional muted slate for Next Rank Benchmark.  
* **Weak-Spot Accent:** Warm ember amber / muted crimson glow on stats lagging meaningfully below the player's own average or rank threshold.

## **2\. Three Complementary Graph Views**

| View | Best For | Axes / Data Plotted | Weakness Spotlight Cue |
| :---- | :---- | :---- | :---- |
| **1\. Radar / Spider Chart** (Default At-a-Glance View) | Spotting overall shape balance immediately (ideal for 5–8 active stats). | Concentric 0–100 rings; filled polygon \= Current Rolling Score; dashed gold ring \= Personal Best; optional faint ring \= Next Rank-Up Target. | Vertices dipping \~15+ points below the player's mean (or inside the Rank Target ring) glow warm amber with clickable vertex tooltips showing exact raw values (e.g., Median: 312 ms). |
| **2\. Ranked Horizontal Bars** (List / "Weaknesses First" Mode) | Clean readability once 9–12+ expansion stats unlock (radar polygons get crowded past \~8 axes). | Bars sorted lowest-to-highest (or grouped by cluster) showing 0–100 score, letter grade (F–S), vertical tick for Personal Best, and trend chip (↑ \+6, ↓ \-3, →). | Lowest bars float to the top with a subtle Weak Spot marker and a direct "Train This →" link highlighting a matching quest contract on the Quest Board. |
| **3\. Trend Sparkline & Stage Bottleneck Drawer** (Click-to-Drill-Down) | Diagnosing why a stat is low (consistent gap vs. erratic spikes vs. one killer stage). | Line graph of raw metric across attempts (color-coded dots for Normal / Hard / Nightmare) with a shaded min–max range band, plus a mini Deaths-by-Stage bar chart from quest\_attempts.failed\_stage\_key. | Visually highlights whether the player is steadily improving (steep slope), inconsistent (wide shaded band), or stuck on one fatal encounter (tall spike on the Deaths-by-Stage bar). |

## **3\. Handling Uncalibrated (???) Expansion Stats**

Do **not** include uncalibrated expansion stats as 0 values on the Radar Chart—doing so artificially collapses the polygon shape and looks like a weakness when the player simply has not played that quest yet. Instead:

* Keep the Radar Chart focused exclusively on **calibrated stats** (starting with the 5 baseline axes from Save the Princess, expanding smoothly as new quest types unlock—or switching automatically to a **Baseline 5 vs. Expansion** toggle once more than 8 stats are unlocked).  
* Display uncalibrated (???) stats as compact dimmed rune chips beneath the chart or in a secondary "Locked Faculties" strip that invites players to visit the Quest Board.

## **4\. Inline SVG Geometry Pattern (Radar Chart)**

A custom inline SVG radar chart takes roughly \~40–60 lines of plain JS/TS and adds zero external bundle weight:

* 1\. Define center `(cx, cy)` and outer radius `R` (e.g., `viewBox="0 0 360 360"`, `cx = 180`, `cy = 180`, `R = 120`).  
* 2\. For `N` calibrated stats at index `i`, compute angle `theta = (2 * Math.PI * i / N) - Math.PI / 2` (starting straight up at 12 o'clock).  
* 3\. Map any score `0–100` to SVG coordinates: x \= cx \+ (score / 100\) \* R \* Math.cos(theta), y \= cy \+ (score / 100\) \* R \* Math.sin(theta).  
* 4\. Join all (x, y) pairs into one \<polygon points="..." /\> element for `current_score` and a second dashed \<polygon\> for `personal_best_score`. Place clickable \<circle\> nodes on each vertex so hovering or clicking highlights the exact stat and opens its Trend Sparkline drawer.  
* **5\. Library Alternative:** If rapid prototyping with built-in animations/responsive tooltips is preferred over hand-rolled SVG (for instance, inside a React build), a lightweight library such as Chart.js or Recharts can render the same Radar \+ Bar \+ Line views—just strip default grid styling and apply the parchment/amber/milky-blue palette so it stays diegetic inside the Identify Orb.

## **5\. Accessibility & Clarity Rules**

* **Never Rely on Color Alone:** Pair amber/emerald/cyan fills with explicit icon/text badges (▲ Strong, ● Steady, ▼ Focus Area, ??? Uncalibrated) so color-blind players spot weak points just as easily.  
* **Label Metric Direction Clearly:** On Trend Sparklines for time-based metrics (like `reaction_ms` or `time_per_word_ms`), explicitly label "Lower is faster" or invert the Y-axis with raw units visible so upward trends consistently signal improvement.  
* **Raw Skill vs. Combat Readiness Toggle:** Keep the radar polygon anchored to unbuffed **Raw Skill** by default so gear upgrades never disguise real cognitive weak spots; let players toggle **Combat Readiness** to preview how equipped Swords, Armor, and Enchantments lift effective quest survivability.