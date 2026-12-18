import { ADVENTURE_CATALOG } from './adventures.js';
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
import { clientOrigin, sendMail } from './mail.js';
import {
  consumeRecoveryToken,
  createRecoveryToken,
  findRecoveryToken,
  validateEmail,
} from './recovery.js';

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

async function hardClear(req) {
  const adventurer = adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };

  const body = await readJson(req);
  const xp = Math.max(
    adventurer.xp,
    Math.max(0, Math.min(10_000, Number.parseInt(body.xp, 10) || 0)),
  );

  db.prepare(
    `UPDATE adventurers
     SET xp = ?,
         hard_cleared_at = COALESCE(hard_cleared_at, datetime('now'))
     WHERE id = ?`,
  ).run(xp, adventurer.id);

  db.prepare(
    `INSERT INTO progress (adventurer_id, adventure_id, difficulty, cleared_at)
     VALUES (?, 'witch', 'hard', datetime('now'))
     ON CONFLICT(adventurer_id, adventure_id, difficulty) DO NOTHING`,
  ).run(adventurer.id);

  const updated = db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(adventurer.id);
  return { status: 200, body: publicAdventurer(updated) };
}

function listAdventures(req) {
  const adventurer = adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  if (!adventurer.hard_cleared_at) {
    return { status: 403, body: { error: 'The harder path must be cleared first.' } };
  }
  return { status: 200, body: { adventures: ADVENTURE_CATALOG } };
}

async function setRecoveryEmail(req) {
  const adventurer = adventurerFromSession(sessionToken(req));
  if (!adventurer) return { status: 401, body: { error: 'No session.' } };
  if (!adventurer.hard_cleared_at) {
    return { status: 403, body: { error: 'The harder path must be cleared first.' } };
  }

  const body = await readJson(req);
  const emailCheck = validateEmail(body.email);
  if (!emailCheck.ok) return { status: 400, body: { error: emailCheck.error } };

  const same =
    adventurer.recovery_email === emailCheck.email && Boolean(adventurer.recovery_email_verified_at);
  if (same) {
    return { status: 200, body: publicAdventurer(adventurer) };
  }

  db.prepare(
    `UPDATE adventurers
     SET recovery_email = ?, recovery_email_verified_at = NULL
     WHERE id = ?`,
  ).run(emailCheck.email, adventurer.id);

  const token = createRecoveryToken(adventurer.id, 'verify', 24);
  const link = `${clientOrigin()}/?recover=verify&token=${encodeURIComponent(token)}`;
  await sendMail({
    to: emailCheck.email,
    subject: 'Verify your recovery email',
    text: `Adventurer ${adventurer.name},\n\nOpen this link to seal your recovery email in the ledger:\n\n${link}\n\nIf you did not ask for this, let the letter burn.`,
  });

  const updated = db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(adventurer.id);
  return { status: 200, body: { ...publicAdventurer(updated), sent: true } };
}

async function verifyRecoveryEmail(req) {
  const body = await readJson(req);
  const row = findRecoveryToken(body.token, 'verify');
  if (!row) return { status: 400, body: { error: 'That seal has faded.' } };

  db.prepare(
    `UPDATE adventurers
     SET recovery_email_verified_at = datetime('now')
     WHERE id = ?`,
  ).run(row.adventurer_id);
  consumeRecoveryToken(row.id);

  const updated = db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(row.adventurer_id);
  const existing = adventurerFromSession(sessionToken(req));
  if (existing?.id === updated.id) {
    return { status: 200, body: publicAdventurer(updated) };
  }
  const session = createSession(updated.id);
  return withSession(updated, session.token, session.expiresAt);
}

async function forgotPasscode(req) {
  const body = await readJson(req);
  const nameCheck = validateName(body.name);
  if (!nameCheck.ok) return { status: 401, body: { error: DEAD_LINE } };

  const adventurer = db
    .prepare(`SELECT * FROM adventurers WHERE name = ? COLLATE NOCASE`)
    .get(nameCheck.name);

  if (!adventurer?.recovery_email || !adventurer.recovery_email_verified_at) {
    return { status: 401, body: { error: DEAD_LINE } };
  }

  const token = createRecoveryToken(adventurer.id, 'reset', 2);
  const link = `${clientOrigin()}/?recover=reset&token=${encodeURIComponent(token)}`;
  await sendMail({
    to: adventurer.recovery_email,
    subject: 'Reset your adventurer passcode',
    text: `Adventurer ${adventurer.name},\n\nOpen this link to choose a new passcode:\n\n${link}\n\nIf you did not ask for this, let the letter burn.`,
  });

  return { status: 200, body: { ok: true } };
}

async function resetPasscode(req) {
  const body = await readJson(req);
  const row = findRecoveryToken(body.token, 'reset');
  if (!row) return { status: 400, body: { error: 'That seal has faded.' } };

  const passCheck = validatePasscode(body.passcode);
  if (!passCheck.ok) return { status: 400, body: { error: passCheck.error } };

  const passcodeHash = await hashPasscode(passCheck.passcode);
  db.prepare(`UPDATE adventurers SET passcode_hash = ? WHERE id = ?`).run(
    passcodeHash,
    row.adventurer_id,
  );
  consumeRecoveryToken(row.id);
  // Old sessions die with the old passcode.
  db.prepare(`DELETE FROM sessions WHERE adventurer_id = ?`).run(row.adventurer_id);

  const adventurer = db.prepare(`SELECT * FROM adventurers WHERE id = ?`).get(row.adventurer_id);
  const session = createSession(adventurer.id);
  return withSession(adventurer, session.token, session.expiresAt);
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
    if (req.method === 'POST' && pathname === '/api/runs/hard-clear') {
      const result = await hardClear(req);
      return sendJson(res, result.status, result.body);
    }
    if (req.method === 'GET' && pathname === '/api/adventures') {
      const result = listAdventures(req);
      return sendJson(res, result.status, result.body);
    }
    if (req.method === 'POST' && pathname === '/api/recovery/email') {
      const result = await setRecoveryEmail(req);
      return sendJson(res, result.status, result.body);
    }
    if (req.method === 'POST' && pathname === '/api/recovery/verify') {
      const result = await verifyRecoveryEmail(req);
      return sendJson(res, result.status, result.body, result.headers);
    }
    if (req.method === 'POST' && pathname === '/api/recovery/forgot') {
      const result = await forgotPasscode(req);
      return sendJson(res, result.status, result.body);
    }
    if (req.method === 'POST' && pathname === '/api/recovery/reset') {
      const result = await resetPasscode(req);
      return sendJson(res, result.status, result.body, result.headers);
    }
    return sendError(res, 404, 'Not found.');
  } catch (err) {
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    return sendError(res, status, err.message || 'Server error.');
  }
}
