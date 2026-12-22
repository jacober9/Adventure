CREATE TABLE IF NOT EXISTS adventurers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    passcode_hash TEXT NOT NULL,
    xp INTEGER NOT NULL DEFAULT 0,
    normal_cleared_at TEXT,
    hard_cleared_at TEXT,
    recovery_email TEXT,
    recovery_email_verified_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    gold INTEGER NOT NULL DEFAULT 0,
    guild_points INTEGER NOT NULL DEFAULT 0,
    rank TEXT NOT NULL DEFAULT 'F',
    guild_intro_done INTEGER NOT NULL DEFAULT 0,
    equipped_weapon TEXT,
    equipped_armor TEXT,
    equipped_enchantment TEXT
  );

CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    adventurer_id INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

CREATE TABLE IF NOT EXISTS recovery_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    adventurer_id INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    purpose TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

CREATE TABLE IF NOT EXISTS progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    adventurer_id INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
    adventure_id TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    cleared_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (adventurer_id, adventure_id, difficulty)
  );

CREATE TABLE IF NOT EXISTS adventurer_stats (
    adventurer_id INTEGER PRIMARY KEY REFERENCES adventurers(id) ON DELETE CASCADE,
    reaction_score INTEGER NOT NULL DEFAULT 50,
    timing_score INTEGER NOT NULL DEFAULT 50,
    scanning_score INTEGER NOT NULL DEFAULT 50,
    memory_score INTEGER NOT NULL DEFAULT 50,
    processing_score INTEGER NOT NULL DEFAULT 50,
    best_reaction_ms INTEGER,
    best_strike_ms INTEGER,
    best_fall_speed INTEGER,
    calibrated INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

CREATE TABLE IF NOT EXISTS inventory (
    adventurer_id INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    acquired_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (adventurer_id, item_id)
  );

CREATE TABLE IF NOT EXISTS rank_exams (
    adventurer_id INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
    target_rank TEXT NOT NULL,
    cleared_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (adventurer_id, target_rank)
  );

CREATE TABLE IF NOT EXISTS stat_definitions (
    stat_key        TEXT PRIMARY KEY,
    display_label   TEXT NOT NULL,
    guild_alias     TEXT NOT NULL,
    cluster         TEXT NOT NULL,
    is_baseline     INTEGER NOT NULL DEFAULT 0,
    sort_order      INTEGER NOT NULL DEFAULT 0
  );

CREATE TABLE IF NOT EXISTS quest_attempts (
    id                TEXT PRIMARY KEY,
    adventurer_id     INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
    client_attempt_id TEXT NOT NULL UNIQUE,
    guest_session_id  TEXT,
    quest_id          TEXT NOT NULL,
    difficulty        TEXT NOT NULL CHECK (difficulty IN ('normal', 'hard', 'nightmare')),
    is_rank_exam      INTEGER NOT NULL DEFAULT 0,
    gear_snapshot     TEXT NOT NULL DEFAULT '{}',
    outcome           TEXT NOT NULL CHECK (outcome IN ('passed', 'died', 'abandoned')),
    failed_stage_key  TEXT,
    window_blurred    INTEGER NOT NULL DEFAULT 0,
    input_device      TEXT NOT NULL DEFAULT 'unknown',
    viewport_width    INTEGER,
    started_at        TEXT NOT NULL,
    completed_at      TEXT NOT NULL
  );

CREATE TABLE IF NOT EXISTS stage_results (
    id                  TEXT PRIMARY KEY,
    attempt_id          TEXT NOT NULL REFERENCES quest_attempts(id) ON DELETE CASCADE,
    stage_key           TEXT NOT NULL,
    primary_stat_key    TEXT NOT NULL REFERENCES stat_definitions(stat_key),
    secondary_stat_key  TEXT REFERENCES stat_definitions(stat_key),
    passed              INTEGER NOT NULL,
    duration_ms         INTEGER NOT NULL CHECK (duration_ms >= 0),
    raw_metrics         TEXT NOT NULL,
    primary_score_raw   REAL,
    secondary_score_raw REAL,
    scoring_version     INTEGER NOT NULL DEFAULT 1,
    recorded_at         TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (attempt_id, stage_key)
  );

CREATE TABLE IF NOT EXISTS user_stat_summaries (
    adventurer_id        INTEGER NOT NULL REFERENCES adventurers(id) ON DELETE CASCADE,
    stat_key             TEXT NOT NULL REFERENCES stat_definitions(stat_key),
    is_calibrated        INTEGER NOT NULL DEFAULT 0,
    current_score        REAL,
    personal_best_score  REAL,
    personal_best_metric TEXT,
    first_score          REAL,
    consistency_std_dev  REAL,
    sample_count         INTEGER NOT NULL DEFAULT 0,
    letter_grade         TEXT,
    trend_direction      TEXT NOT NULL DEFAULT 'flat' CHECK (trend_direction IN ('up', 'down', 'flat')),
    trend_delta          REAL NOT NULL DEFAULT 0,
    updated_at           TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (adventurer_id, stat_key)
  );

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



INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('reaction_speed', 'Reaction Speed', 'Reflexes', 'baseline', 1, 1)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('timing_precision', 'Timing & Precision', 'Agility', 'baseline', 1, 2)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('visual_scanning', 'Visual Scanning', 'Perception', 'baseline', 1, 3)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('working_memory', 'Working Memory', 'Willpower', 'baseline', 1, 4)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('processing_speed', 'Processing Speed', 'Focus', 'baseline', 1, 5)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('impulse_control', 'Impulse Control', 'Composure', 'control_dexterity', 0, 10)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('visuomotor_precision', 'Visuomotor Precision', 'Finesse', 'control_dexterity', 0, 11)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('sustained_attention', 'Sustained Attention', 'Resolve', 'control_dexterity', 0, 12)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('object_tracking', 'Object Tracking', 'Hunter''s Eye', 'perception_spatial', 0, 20)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('peripheral_awareness', 'Peripheral Awareness', 'Sixth Sense', 'perception_spatial', 0, 21)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('spatial_reasoning', 'Spatial Reasoning', 'Navigation', 'perception_spatial', 0, 22)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('cognitive_flexibility', 'Cognitive Flexibility', 'Tactics', 'logic_flexibility', 0, 30)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('divided_attention', 'Divided Attention', 'Alertness', 'logic_flexibility', 0, 31)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('pattern_recognition', 'Pattern Recognition', 'Insight', 'logic_flexibility', 0, 32)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('lexical_speed', 'Verbal / Lexical Speed', 'Arcana', 'logic_flexibility', 0, 33)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('numeric_estimation', 'Numeric Estimation', 'Appraisal', 'logic_flexibility', 0, 34)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('risk_calibration', 'Risk Calibration', 'Judgment', 'logic_flexibility', 0, 35)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES ('rhythm_timing', 'Rhythm & Audio Timing', 'Cadence', 'bonus', 0, 40)
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;

