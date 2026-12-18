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

/** Create an adventurer after the first clear. Sets the session cookie. */
export function signup({ name, passcode, xp }) {
  return request('/api/adventurers', {
    method: 'POST',
    body: { name, passcode, xp },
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
