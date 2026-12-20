// Pre-signup guest attempt storage, post-signup bulk claiming, and offline retry queue.

import { claimAttempts, submitAttempt } from '../api.js';
import { CHECKPOINT_KEY, clearCheckpoint, readCheckpoint } from './run-recorder.js';

const GUEST_ID_KEY = 'witch.guest_session_id';
const GUEST_ATTEMPTS_KEY = 'witch_attempts';
const PENDING_ATTEMPTS_KEY = 'pending_attempts';
const MAX_STORED = 50;

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `guest-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function readList(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(-MAX_STORED)));
  } catch {
    // ignore storage errors
  }
}

export function getGuestSessionId() {
  try {
    let id = localStorage.getItem(GUEST_ID_KEY);
    if (!id) {
      id = makeId();
      localStorage.setItem(GUEST_ID_KEY, id);
    }
    return id;
  } catch {
    return makeId();
  }
}

export function peekGuestAttempts() {
  return readList(GUEST_ATTEMPTS_KEY);
}

export function clearGuestAttempts() {
  try {
    localStorage.removeItem(GUEST_ATTEMPTS_KEY);
  } catch {
    // ignore
  }
}

function enqueuePending(attempt) {
  const list = readList(PENDING_ATTEMPTS_KEY);
  if (list.some((item) => item?.attempt_id === attempt.attempt_id)) return;
  list.push(attempt);
  writeList(PENDING_ATTEMPTS_KEY, list);
}

/**
 * Route a sealed attempt to guest localStorage or POST /api/attempts (with offline retry queue).
 */
export async function recordCompletedAttempt(attempt, { isAuthenticated = false } = {}) {
  if (!attempt || !attempt.attempt_id) return false;

  if (!isAuthenticated) {
    const list = readList(GUEST_ATTEMPTS_KEY);
    if (!list.some((item) => item?.attempt_id === attempt.attempt_id)) {
      list.push(attempt);
      writeList(GUEST_ATTEMPTS_KEY, list);
    }
    return true;
  }

  try {
    await submitAttempt(attempt);
    return true;
  } catch {
    enqueuePending(attempt);
    return false;
  }
}

/** Upload guest witch_attempts to the authenticated account; clears ONLY on 200 OK. */
export async function claimGuestAttempts() {
  const list = peekGuestAttempts();
  if (!list.length) return { claimed: 0 };
  const result = await claimAttempts(list);
  clearGuestAttempts();
  return result;
}

/** Silently retry any queued offline attempts; safe because client_attempt_id is idempotent. */
export async function flushPendingAttempts() {
  const list = readList(PENDING_ATTEMPTS_KEY);
  if (!list.length) return { flushed: 0 };
  const remaining = [];
  let flushed = 0;

  for (const attempt of list) {
    try {
      await submitAttempt(attempt);
      flushed += 1;
    } catch {
      remaining.push(attempt);
    }
  }

  if (remaining.length) writeList(PENDING_ATTEMPTS_KEY, remaining);
  else {
    try {
      localStorage.removeItem(PENDING_ATTEMPTS_KEY);
    } catch {
      // ignore
    }
  }

  return { flushed, remaining: remaining.length };
}

/** Finalize an orphaned mid-run checkpoint left behind after closing a tab. */
export async function finalizeOrphanedCheckpoint({ isAuthenticated = false } = {}) {
  const ckpt = readCheckpoint();
  if (!ckpt || !ckpt.attempt_id) return null;
  clearCheckpoint();
  try {
    localStorage.removeItem(CHECKPOINT_KEY);
  } catch {
    // ignore
  }
  const hasStages = ckpt.stages && Object.keys(ckpt.stages).length > 0;
  if (!hasStages) return null;

  const sealed = {
    ...ckpt,
    outcome: 'abandoned',
    failed_stage_key: null,
    completed_at: ckpt.completed_at || new Date().toISOString(),
  };
  await recordCompletedAttempt(sealed, { isAuthenticated });
  return sealed;
}
