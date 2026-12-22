import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA_STATEMENTS } from '../server/src/schema.js';
import { STAT_DEFINITIONS } from '../shared/stat-catalog.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sqlString(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

const seeds = STAT_DEFINITIONS.map((def) => {
  return `INSERT INTO stat_definitions (stat_key, display_label, guild_alias, cluster, is_baseline, sort_order)
VALUES (${sqlString(def.stat_key)}, ${sqlString(def.display_label)}, ${sqlString(def.guild_alias)}, ${sqlString(def.cluster)}, ${def.is_baseline ? 1 : 0}, ${def.sort_order})
ON CONFLICT(stat_key) DO UPDATE SET
  display_label = excluded.display_label,
  guild_alias = excluded.guild_alias,
  cluster = excluded.cluster,
  is_baseline = excluded.is_baseline,
  sort_order = excluded.sort_order;`;
});

const sql = [...SCHEMA_STATEMENTS.map((statement) => `${statement.trim()};`), '', ...seeds, ''].join('\n\n');
fs.writeFileSync(path.join(root, 'server', 'schema.sql'), sql);
console.log(`Wrote server/schema.sql (${SCHEMA_STATEMENTS.length} statements, ${seeds.length} seeds)`);
