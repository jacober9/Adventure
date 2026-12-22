/**
 * Create/bind the remote D1 database and apply the ledger schema.
 * Requires: npx wrangler login
 *
 * Usage: npm run d1:setup
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wranglerPath = path.join(root, 'wrangler.jsonc');
const DB_NAME = 'witch-adventure';

function run(command, { allowFail = false } = {}) {
  try {
    return execSync(command, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    if (allowFail) return `${err.stdout ?? ''}${err.stderr ?? ''}`;
    const detail = `${err.stdout ?? ''}${err.stderr ?? ''}`.trim() || err.message;
    throw new Error(`${command}\n${detail}`);
  }
}

function parseJson(text) {
  const start = text.indexOf('{') === -1 ? text.indexOf('[') : Math.min(
    ...[text.indexOf('{'), text.indexOf('[')].filter((i) => i >= 0),
  );
  if (start < 0) throw new Error(`Expected JSON from Wrangler:\n${text}`);
  return JSON.parse(text.slice(start));
}

function whoami() {
  const out = run('npx wrangler whoami', { allowFail: true });
  if (/not authenticated/i.test(out)) {
    throw new Error('Wrangler is not logged in. Run `npx wrangler login`, then `npm run d1:setup`.');
  }
  return out;
}

function listDatabases() {
  const out = run('npx wrangler d1 list --json');
  const data = parseJson(out);
  return Array.isArray(data) ? data : data.result ?? data.databases ?? [];
}

function createDatabase() {
  const out = run(`npx wrangler d1 create ${DB_NAME} --json`, { allowFail: true });
  if (/already exists/i.test(out)) return null;
  try {
    return parseJson(out);
  } catch {
    // Older Wrangler prints a table instead of JSON.
    const match = out.match(/database_id\s*[:=]\s*([0-9a-f-]{36})/i) || out.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    if (!match) throw new Error(`Could not read database id from:\n${out}`);
    return { uuid: match[1], database_id: match[1] };
  }
}

function databaseId(entry) {
  return entry?.uuid || entry?.database_id || entry?.id || null;
}

function writeDatabaseId(id) {
  const current = fs.readFileSync(wranglerPath, 'utf8');
  const next = current.replace(
    /"database_id":\s*"[^"]+"/,
    `"database_id": "${id}"`,
  );
  if (next === current && !current.includes(id)) {
    throw new Error('Could not update database_id in wrangler.jsonc');
  }
  fs.writeFileSync(wranglerPath, next);
}

whoami();

let entry = listDatabases().find((db) => db.name === DB_NAME);
if (!entry) {
  const created = createDatabase();
  entry = created ?? listDatabases().find((db) => db.name === DB_NAME);
}
const id = databaseId(entry);
if (!id) {
  throw new Error(`D1 database ${DB_NAME} was not found after create/list.`);
}

writeDatabaseId(id);
console.log(`Bound D1 ${DB_NAME} (${id}) in wrangler.jsonc`);

run(`npx wrangler d1 execute ${DB_NAME} --remote --file=./server/schema.sql --yes`);
console.log('Applied server/schema.sql to the remote D1 database.');
console.log('Next: npm run build && npx wrangler deploy');
