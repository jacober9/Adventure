// Client for the adventurer API. Cookies carry the session; credentials always included.

async function request(path, { method = 'GET', body } = {}) {
  const response = await fetch(path, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    const error = new Error(data?.error || 'The ledger will not open.');
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

/** Create an adventurer after the first clear. Sets the session cookie and claims guest attempts. */
export function signup({ name, passcode, xp, metrics, attempts }) {
  return request('/api/adventurers', {
    method: 'POST',
    body: { name, passcode, xp, metrics, attempts },
  });
}

/** Return to an existing adventurer. */
export function login({ name, passcode }) {
  return request('/api/login', {
    method: 'POST',
    body: { name, passcode },
  });
}

/** Current session, or null when there is none. */
export async function me() {
  try {
    return await request('/api/me');
  } catch (err) {
    if (err.status === 401) return null;
    throw err;
  }
}

export function logout() {
  return request('/api/logout', { method: 'POST' });
}

/** Record a hard-mode clear and bank XP. Requires a session. */
export function hardClear({ xp }) {
  return request('/api/runs/hard-clear', {
    method: 'POST',
    body: { xp },
  });
}

/** Further adventures, only after a hard clear. */
export function listAdventures() {
  return request('/api/adventures');
}

/** Set or change the recovery email; sends a verify letter. */
export function setRecoveryEmail(email) {
  return request('/api/recovery/email', {
    method: 'POST',
    body: { email },
  });
}

export function verifyRecoveryEmail(token) {
  return request('/api/recovery/verify', {
    method: 'POST',
    body: { token },
  });
}

export function forgotPasscode(name) {
  return request('/api/recovery/forgot', {
    method: 'POST',
    body: { name },
  });
}

export function resetPasscode({ token, passcode }) {
  return request('/api/recovery/reset', {
    method: 'POST',
    body: { token, passcode },
  });
}

/** Full guild state: adventurer, stats, inventory, quests, rank exam eligibility. */
export function getGuildState() {
  return request('/api/guild/state');
}

/** Mark Maren's first-visit onboarding complete. */
export function completeGuildIntro() {
  return request('/api/guild/intro-complete', { method: 'POST' });
}

/** Complete a quest run or rank-up exam and bank rewards/stats. */
export function completeRun(payload) {
  return request('/api/runs/complete', {
    method: 'POST',
    body: payload,
  });
}

/** Equip or unequip an item in a gear slot ('weapon' | 'armor' | 'enchantment'). */
export function equipItem(slot, itemId) {
  return request('/api/inventory/equip', {
    method: 'POST',
    body: { slot, itemId },
  });
}

/** Buy an item from its shop. */
export function buyItem(itemId, quantity = 1) {
  return request('/api/shop/buy', {
    method: 'POST',
    body: { itemId, quantity },
  });
}

/** Sell an owned material or unequipped item for gold. */
export function sellItem(itemId, quantity = 1) {
  return request('/api/shop/sell', {
    method: 'POST',
    body: { itemId, quantity },
  });
}

/** Consume one potion during an active challenge. */
export function consumePotion(itemId) {
  return request('/api/potions/consume', {
    method: 'POST',
    body: { itemId },
  });
}

/** Submit a single completed run attempt (idempotent via client_attempt_id). */
export function submitAttempt(attempt) {
  return request('/api/attempts', {
    method: 'POST',
    body: { attempt },
  });
}

/** Bulk-claim guest attempts stored in localStorage prior to signup/login. */
export function claimAttempts(attempts) {
  return request('/api/attempts/claim', {
    method: 'POST',
    body: { attempts },
  });
}

/** Full Identify Orb cognitive profile: 18 stats, meta stats, Combat Readiness, deathsByStage. */
export function getStatProfile() {
  return request('/api/stats/profile');
}

/** Time-series history & stage breakdowns for a selected stat key. */
export function getStatHistory(statKey, limit = 20) {
  const qs = new URLSearchParams({ statKey, limit: String(limit) });
  return request(`/api/stats/history?${qs.toString()}`);
}
