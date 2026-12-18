import { db, publicAdventurer } from './db.js';
import {
  COOKIE_NAME,
  DEAD_LINE,
  adventurerFromSession,
  clearSessionCookie,
  createSession,
  destroySession,
  hashPasscode,
  parseCookies,
  sessionCookie,
  validateName,
  validatePasscode,
  verifyPasscode,
} from './auth.js';
import { readJson, sendError, sendJson } from './http.js';

function sessionToken(req) {
  return parseCookies(req.headers.cookie)[COOKIE_NAME] ?? null;
}

function withSession(adventurer, token, expiresAt) {
  return {
    status: 200,
    body: publicAdventurer(adventurer),
    headers: { 'Set-Cookie': sessionCookie(token, expiresAt) },
  };
}

async function createAdventurer(req) {
  const body = await readJson(req);
  const nameCheck = validateName(body.name);
  if (!nameCheck.ok) return { status: 400, body: { error: nameCheck.error } };
  const passCheck = validatePasscode(body.passcode);
  if (!passCheck.ok) return { status: 400, body: { error: passCheck.error } };

  const xp = Math.max(0, Math.min(10_000, Number.parseInt(body.xp, 10) || 0));
  const existing = db
    .prepare(`SELECT id FROM adventurers WHERE name = ? COLLATE NOCASE`)
    .get(nameCheck.name);
  if (existing) {
    return { status: 409, body: { error: 'That name is already written in the ledger.' } };
  }

  const passcodeHash = await hashPasscode(passCheck.passcode);
  const result = db
    .prepare(
      `INSERT INTO adventurers (name, passcode_hash, xp, normal_cleared_at)
       VALUES (?, ?, ?, datetime('now'))`,
    )
    .run(nameCheck.name, passcodeHash, xp);

  const adventurer = db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(result.lastInsertRowid);
  db.prepare(
    `INSERT INTO progress (adventurer_id, adventure_id, difficulty, cleared_at)
     VALUES (?, 'witch', 'normal', datetime('now'))
     ON CONFLICT(adventurer_id, adventure_id, difficulty) DO NOTHING`,
  ).run(adventurer.id);

  const session = createSession(adventurer.id);
  return withSession(adventurer, session.token, session.expiresAt);
}

async function login(req) {
  const body = await readJson(req);
  const nameCheck = validateName(body.name);
  const passCheck = validatePasscode(body.passcode);
  // Same dead line for bad shape, unknown name, or wrong passcode.
  if (!nameCheck.ok || !passCheck.ok) {
    return { status: 401, body: { error: DEAD_LINE } };
  }

  const adventurer = db
    .prepare(`SELECT * FROM adventurers WHERE name = ? COLLATE NOCASE`)
    .get(nameCheck.name);
  if (!adventurer || !(await verifyPasscode(adventurer.passcode_hash, passCheck.passcode))) {
    return { status: 401, body: { error: DEAD_LINE } };
  }

  const session = createSession(adventurer.id);
  return withSession(adventurer, session.token, session.expiresAt);
}

function me(req) {
  const adventurer = adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  return { status: 200, body: publicAdventurer(adventurer) };
}

function logout(req) {
  destroySession(sessionToken(req));
  return {
    status: 200,
    body: { ok: true },
    headers: { 'Set-Cookie': clearSessionCookie() },
  };
}

export async function handleApi(req, res, pathname) {
  try {
    if (req.method === 'POST' && pathname === '/api/adventurers') {
      const result = await createAdventurer(req);
      return sendJson(res, result.status, result.body, result.headers);
    }
    if (req.method === 'POST' && pathname === '/api/login') {
      const result = await login(req);
      return sendJson(res, result.status, result.body, result.headers);
    }
    if (req.method === 'GET' && pathname === '/api/me') {
      const result = me(req);
      return sendJson(res, result.status, result.body);
    }
    if (req.method === 'POST' && pathname === '/api/logout') {
      const result = logout(req);
      return sendJson(res, result.status, result.body, result.headers);
    }
    return sendError(res, 404, 'Not found.');
  } catch (err) {
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    return sendError(res, status, err.message || 'Server error.');
  }
}
