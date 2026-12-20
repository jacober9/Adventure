import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import {
  DIFFICULTY_ORDER,
  ITEM_BY_ID,
  QUESTS,
  RANK_BY_ID,
  RANK_EXAMS,
  isDifficultyUnlocked,
  nextRankOf,
  rankIndex,
} from '../../shared/catalog.js';
import { STAT_DEFINITIONS } from '../../shared/stat-catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../../data');
const dbPath = process.env.WITCH_DB ?? path.join(dataDir, 'witch.sqlite');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS adventurers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    passcode_hash TEXT NOT NULL,
    xp INTEGER NOT NULL DEFAULT 0,
    normal_cleared_at TEXT,
    hard_cleared_at TEXT,
    recovery_email TEXT,
    recovery_email_verified_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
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
`);

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (columns.some((col) => col.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

ensureColumn('adventurers', 'gold', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('adventurers', 'guild_points', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('adventurers', 'rank', "TEXT NOT NULL DEFAULT 'F'");
ensureColumn('adventurers', 'guild_intro_done', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('adventurers', 'equipped_weapon', 'TEXT');
ensureColumn('adventurers', 'equipped_armor', 'TEXT');
ensureColumn('adventurers', 'equipped_enchantment', 'TEXT');

db.exec(`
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

  -- Standardized multi-attempt cognitive telemetry schema (StatTrackingPlan.md)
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
`);

function seedStatDefinitions() {
  const upsert = db.prepare(`
    INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(stat_key) DO UPDATE SET
      display_label = excluded.display_label,
      guild_alias = excluded.guild_alias,
      cluster = excluded.cluster,
      is_baseline = excluded.is_baseline,
      sort_order = excluded.sort_order
  `);
  const tx = db.transaction((defs) => {
    for (const def of defs) {
      upsert.run(
        def.stat_key,
        def.display_label,
        def.guild_alias,
        def.cluster,
        def.is_baseline ? 1 : 0,
        def.sort_order,
      );
    }
  });
  tx(STAT_DEFINITIONS);
}

seedStatDefinitions();

export function publicAdventurer(row) {
  if (!row) return null;
  return {
    name: row.name,
    xp: row.xp,
    normalCleared: Boolean(row.normal_cleared_at),
    hardCleared: Boolean(row.hard_cleared_at),
    recoveryEmail: row.recovery_email || null,
    recoveryEmailVerified: Boolean(row.recovery_email_verified_at),
    gold: row.gold ?? 0,
    guildPoints: row.guild_points ?? 0,
    rank: row.rank || 'F',
    guildIntroDone: Boolean(row.guild_intro_done),
    equipped: {
      weapon: row.equipped_weapon || null,
      armor: row.equipped_armor || null,
      enchantment: row.equipped_enchantment || null,
    },
  };
}

export function buildGuildState(adventurerId) {
  const row = db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(adventurerId);
  if (!row) return null;

  const statsRow = db
    .prepare(`SELECT * FROM adventurer_stats WHERE adventurer_id = ?`)
    .get(adventurerId);

  const stats = statsRow
    ? {
        reaction: statsRow.reaction_score,
        timing: statsRow.timing_score,
        scanning: statsRow.scanning_score,
        memory: statsRow.memory_score,
        processing: statsRow.processing_score,
        bestReactionMs: statsRow.best_reaction_ms ?? null,
        bestStrikeMs: statsRow.best_strike_ms ?? null,
        bestFallSpeed: statsRow.best_fall_speed ?? null,
        calibrated: Boolean(statsRow.calibrated),
      }
    : {
        reaction: 50,
        timing: 50,
        scanning: 50,
        memory: 50,
        processing: 50,
        bestReactionMs: null,
        bestStrikeMs: null,
        bestFallSpeed: null,
        calibrated: false,
      };

  const inventoryRows = db
    .prepare(`SELECT item_id, quantity, acquired_at FROM inventory WHERE adventurer_id = ?`)
    .all(adventurerId);

  const inventory = inventoryRows
    .map((entry) => {
      const def = ITEM_BY_ID[entry.item_id];
      if (!def || entry.quantity <= 0) return null;
      return {
        ...def,
        quantity: entry.quantity,
        acquiredAt: entry.acquired_at,
      };
    })
    .filter(Boolean);

  const progress = db
    .prepare(
      `SELECT adventure_id AS adventureId, difficulty, cleared_at AS clearedAt
       FROM progress
       WHERE adventurer_id = ?`,
    )
    .all(adventurerId);

  const clearedSet = new Set(progress.map((p) => `${p.adventureId}:${p.difficulty}`));
  // Legacy rows may have normal_cleared_at / hard_cleared_at without a progress entry.
  if (row.normal_cleared_at) clearedSet.add('witch:normal');
  if (row.hard_cleared_at) clearedSet.add('witch:hard');

  const clearedExams = db
    .prepare(
      `SELECT target_rank AS targetRank, cleared_at AS clearedAt
       FROM rank_exams
       WHERE adventurer_id = ?`,
    )
    .all(adventurerId);

  const currentRank = row.rank || 'F';
  const nextRank = nextRankOf(currentRank);
  const examUnlocked = Boolean(nextRank && (row.guild_points ?? 0) >= nextRank.pointsRequired);
  const nextExam = nextRank ? RANK_EXAMS[nextRank.id] ?? null : null;

  const quests = QUESTS.map((quest) => {
    const rankUnlocked = rankIndex(currentRank) >= rankIndex(quest.minRank);
    const difficulties = {};
    for (const diff of DIFFICULTY_ORDER) {
      difficulties[diff] = {
        unlocked: isDifficultyUnlocked(quest.id, diff, clearedSet, currentRank),
        cleared: clearedSet.has(`${quest.id}:${diff}`),
        rewards: quest.rewards[diff],
      };
    }
    return {
      ...quest,
      rankUnlocked,
      difficulties,
    };
  });

  return {
    adventurer: publicAdventurer(row),
    rankInfo: RANK_BY_ID[currentRank] ?? RANK_BY_ID.F,
    stats,
    inventory,
    progress,
    clearedKeys: [...clearedSet],
    clearedExams,
    nextRank,
    nextExam,
    examUnlocked,
    quests,
  };
}
