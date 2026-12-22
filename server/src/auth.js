import { db } from './store.js';

export const COOKIE_NAME = 'witch_session';
export const SESSION_DAYS = 30;

const NAME_RE = /^[A-Za-z]{3,24}$/;
const PASSCODE_MIN = 8;
const PBKDF2_ITERATIONS = 100_000;
const PBKDF2_KEY_BYTES = 32;

let nodePasscode = null;

/** Local Node keeps argon2 so existing sqlite accounts still log in. */
export function setNodePasscode(impl) {
  nodePasscode = impl;
}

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

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function derivePbkdf2(passcode, salt, iterations) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passcode),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    PBKDF2_KEY_BYTES * 8,
  );
  return new Uint8Array(bits);
}

async function hashPbkdf2(passcode) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePbkdf2(passcode, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(hash)}`;
}

async function verifyPbkdf2(stored, passcode) {
  const parts = String(stored).split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_ITERATIONS) return false;
  try {
    const salt = base64ToBytes(parts[2]);
    const expected = base64ToBytes(parts[3]);
    const actual = await derivePbkdf2(passcode, salt, iterations);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function hashPasscode(passcode) {
  if (nodePasscode?.hash) return nodePasscode.hash(passcode);
  return hashPbkdf2(passcode);
}

export async function verifyPasscode(hash, passcode) {
  if (typeof hash !== 'string' || !hash) return false;
  if (hash.startsWith('pbkdf2$')) return verifyPbkdf2(hash, passcode);
  if (hash.startsWith('$argon2') && nodePasscode?.verify) {
    try {
      return await nodePasscode.verify(hash, passcode);
    } catch {
      return false;
    }
  }
  return false;
}

export async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** SQLite-friendly UTC datetime for a duration from now. */
export function expiryIn(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000)
    .toISOString()
    .replace('T', ' ')
    .replace(/\.\d{3}Z$/, '');
}

export async function createSession(adventurerId) {
  const token = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await hashToken(token);
  const expiresAt = expiryIn(SESSION_DAYS * 24);
  await db
    .prepare(`INSERT INTO sessions (adventurer_id, token_hash, expires_at) VALUES (?, ?, ?)`)
    .run(adventurerId, tokenHash, expiresAt);
  return { token, expiresAt };
}

export async function destroySession(token) {
  if (!token) return;
  await db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(await hashToken(token));
}

export async function adventurerFromSession(token) {
  if (!token) return null;
  const row = await db
    .prepare(
      `SELECT a.*
       FROM sessions s
       JOIN adventurers a ON a.id = s.adventurer_id
       WHERE s.token_hash = ?
         AND s.expires_at > datetime('now')`,
    )
    .get(await hashToken(token));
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

function cookieSecure(req) {
  if (req?.secure) return true;
  return typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
}

export function sessionCookie(token, expiresAt, req) {
  const expiresMs = Date.parse(expiresAt.includes('T') ? expiresAt : `${expiresAt.replace(' ', 'T')}Z`);
  const maxAge = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (cookieSecure(req)) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie(req) {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (cookieSecure(req)) parts.push('Secure');
  return parts.join('; ');
}

/** Same line for unknown names and wrong passcodes. */
export const DEAD_LINE = 'That adventurer is dead.';
