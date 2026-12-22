import { db } from './store.js';
import { expiryIn, hashToken } from './auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email) {
  if (typeof email !== 'string') {
    return { ok: false, error: 'A recovery email is required.' };
  }
  const trimmed = email.trim().toLowerCase();
  if (!EMAIL_RE.test(trimmed) || trimmed.length > 254) {
    return { ok: false, error: 'That does not look like an email the ledger can keep.' };
  }
  return { ok: true, email: trimmed };
}

function randomToken() {
  let binary = '';
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/** Create a single-use recovery token; older unused tokens of the same purpose die. */
export async function createRecoveryToken(adventurerId, purpose, hours = 24) {
  await db
    .prepare(
      `UPDATE recovery_tokens
       SET used_at = datetime('now')
       WHERE adventurer_id = ? AND purpose = ? AND used_at IS NULL`,
    )
    .run(adventurerId, purpose);

  const token = randomToken();
  await db
    .prepare(
      `INSERT INTO recovery_tokens (adventurer_id, token_hash, purpose, expires_at)
       VALUES (?, ?, ?, ?)`,
    )
    .run(adventurerId, await hashToken(token), purpose, expiryIn(hours));
  return token;
}

/** Load a live token row, or null. Does not consume it. */
export async function findRecoveryToken(token, purpose) {
  if (!token || typeof token !== 'string') return null;
  return (
    (await db
      .prepare(
        `SELECT t.*, a.name AS adventurer_name, a.recovery_email
         FROM recovery_tokens t
         JOIN adventurers a ON a.id = t.adventurer_id
         WHERE t.token_hash = ?
           AND t.purpose = ?
           AND t.used_at IS NULL
           AND t.expires_at > datetime('now')`,
      )
      .get(await hashToken(token), purpose)) ?? null
  );
}

export async function consumeRecoveryToken(id) {
  await db.prepare(`UPDATE recovery_tokens SET used_at = datetime('now') WHERE id = ?`).run(id);
}
