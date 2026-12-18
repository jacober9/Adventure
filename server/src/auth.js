import crypto from 'node:crypto';
import argon2 from 'argon2';
import { db } from './db.js';

export const COOKIE_NAME = 'witch_session';
export const SESSION_DAYS = 30;

const NAME_RE = /^[A-Za-z]{3,24}$/;
const PASSCODE_MIN = 8;

export function validateName(name) {
  if (typeof name !== 'string' || !NAME_RE.test(name.trim())) {
    return { ok: false, error: 'A name needs three to twenty-four letters, and nothing else.' };
  }
  return { ok: true, name: name.trim() };
}

export function validatePasscode(passcode) {
  if (typeof passcode !== 'string' || passcode.length < PASSCODE_MIN) {
    return { ok: false, error: 'A passcode needs at least eight characters.' };
  }
  return { ok: true, passcode };
}

export async function hashPasscode(passcode) {
  return argon2.hash(passcode, { type: argon2.argon2id });
}

export async function verifyPasscode(hash, passcode) {
  try {
    return await argon2.verify(hash, passcode);
  } catch {
    return false;
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** SQLite-friendly UTC datetime (`YYYY-MM-DD HH:MM:SS`), matches datetime('now'). */
function expirySql(days = SESSION_DAYS) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .replace('T', ' ')
    .replace(/\.\d{3}Z$/, '');
}

export function createSession(adventurerId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const expiresAt = expirySql();
  db.prepare(
    `INSERT INTO sessions (adventurer_id, token_hash, expires_at) VALUES (?, ?, ?)`,
  ).run(adventurerId, tokenHash, expiresAt);
  return { token, expiresAt };
}

export function destroySession(token) {
  if (!token) return;
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(hashToken(token));
}

export function adventurerFromSession(token) {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT a.*
       FROM sessions s
       JOIN adventurers a ON a.id = s.adventurer_id
       WHERE s.token_hash = ?
         AND s.expires_at > datetime('now')`,
    )
    .get(hashToken(token));
  return row ?? null;
}

export function parseCookies(header) {
  const out = Object.create(null);
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    out[key] = decodeURIComponent(value);
  }
  return out;
}

export function sessionCookie(token, expiresAt) {
  const expiresMs = Date.parse(expiresAt.includes('T') ? expiresAt : `${expiresAt.replace(' ', 'T')}Z`);
  const maxAge = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie() {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  return parts.join('; ');
}

/** Same line for unknown names and wrong passcodes. */
export const DEAD_LINE = 'That adventurer is dead.';
