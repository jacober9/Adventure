import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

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

export function publicAdventurer(row) {
  if (!row) return null;
  return {
    name: row.name,
    xp: row.xp,
    normalCleared: Boolean(row.normal_cleared_at),
    hardCleared: Boolean(row.hard_cleared_at),
    recoveryEmail: row.recovery_email || null,
    recoveryEmailVerified: Boolean(row.recovery_email_verified_at),
  };
}
