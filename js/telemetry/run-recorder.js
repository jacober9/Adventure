// Decoupled RunRecorder for standardized, anti-skew cognitive telemetry.
// Individual mini-games never write directly to localStorage or the database;
// they call startStage / recordEvent / endStage through ctx.telemetry.

import { getStageMapping } from '../../shared/stat-catalog.js';

export const CHECKPOINT_KEY = 'active_attempt_checkpoint';

function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `att-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export class RunRecorder {
  constructor({
    questId = 'witch',
    difficulty = 'normal',
    gearUsed = {},
    isRankExam = false,
    guestSessionId = null,
    inputMode = 'keyboard',
  } = {}) {
    this.attempt = {
      attempt_id: uuid(),
      guest_session_id: guestSessionId || null,
      quest_id: questId,
      difficulty,
      is_rank_exam: Boolean(isRankExam),
      gear_used: { ...(gearUsed || {}) },
      window_blurred: false,
      input_device: inputMode === 'touch' ? 'touch' : 'unknown',
      viewport_width: typeof window !== 'undefined' ? window.innerWidth : null,
      started_at: new Date().toISOString(),
      completed_at: null,
      outcome: null,
      failed_stage_key: null,
      stages: {},
    };
    this.activeStageKey = null;
    this.stageStartPerf = 0;
    this.blurAbort = null;
    this.sealed = false;
  }

  noteInputDevice(device) {
    if (!device || device === 'unknown') return;
    const cur = this.attempt.input_device;
    if (cur === 'unknown') {
      this.attempt.input_device = device;
    } else if (cur !== device && cur !== 'mixed') {
      this.attempt.input_device = 'mixed';
    }
  }

  markBlur() {
    this.attempt.window_blurred = true;
  }

  attachBlurListeners() {
    this.detachBlurListeners();
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const ac = new AbortController();
    this.blurAbort = ac;
    const opts = { signal: ac.signal };

    window.addEventListener('blur', () => this.markBlur(), opts);
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.markBlur();
      },
      opts,
    );
  }

  detachBlurListeners() {
    this.blurAbort?.abort();
    this.blurAbort = null;
  }

  isStageActive() {
    return this.activeStageKey !== null;
  }

  hasEngagedStages() {
    return Object.keys(this.attempt.stages).length > 0;
  }

  startStage(stageKey, primaryStat = null, secondaryStat = undefined) {
    if (this.sealed || !stageKey) return;
    // Close any previous open stage defensively without zero-filling later ones.
    if (this.activeStageKey && this.activeStageKey !== stageKey) {
      this.endStage(false, { interrupted: true });
    }
    const mapping = getStageMapping(stageKey, {
      primaryStat: primaryStat || undefined,
      secondaryStat: secondaryStat !== undefined ? secondaryStat : undefined,
    });
    this.activeStageKey = stageKey;
    this.stageStartPerf = typeof performance !== 'undefined' ? performance.now() : 0;
    this.attempt.stages[stageKey] = {
      primary_stat: mapping.primaryStat,
      secondary_stat: mapping.secondaryStat,
      passed: false,
      duration_ms: 0,
      events: [],
      summary: {},
    };
    this.attachBlurListeners();
  }

  recordEvent(payload) {
    if (this.sealed || !this.activeStageKey || !payload) return;
    const stage = this.attempt.stages[this.activeStageKey];
    if (!stage) return;
    stage.events.push(payload);
  }

  endStage(passed, summary = {}) {
    if (this.sealed || !this.activeStageKey) return;
    const stage = this.attempt.stages[this.activeStageKey];
    if (stage) {
      const now = typeof performance !== 'undefined' ? performance.now() : 0;
      stage.passed = Boolean(passed);
      stage.duration_ms = Math.max(0, Math.round(now - this.stageStartPerf));
      stage.summary = { ...(summary || {}) };
    }
    this.activeStageKey = null;
    this.detachBlurListeners();
    this.checkpointLocal();
  }

  endRun(outcome = 'abandoned', failedStageKey = null) {
    if (this.sealed) return this.attempt;
    if (this.activeStageKey) {
      this.endStage(false, { abandoned: outcome === 'abandoned' });
    }
    this.sealed = true;
    this.detachBlurListeners();
    this.attempt.outcome = outcome;
    this.attempt.failed_stage_key = outcome === 'died' ? failedStageKey : null;
    this.attempt.completed_at = new Date().toISOString();
    clearCheckpoint();
    return this.attempt;
  }

  checkpointLocal() {
    try {
      localStorage.setItem(CHECKPOINT_KEY, JSON.stringify(this.attempt));
    } catch {
      // Storage may be unavailable; continue cleanly.
    }
  }

  dispose() {
    this.detachBlurListeners();
  }

  static fromCheckpoint(raw) {
    if (!raw || typeof raw !== 'object' || !raw.attempt_id) return null;
    const rec = new RunRecorder({
      questId: raw.quest_id,
      difficulty: raw.difficulty,
      gearUsed: raw.gear_used,
      isRankExam: raw.is_rank_exam,
      guestSessionId: raw.guest_session_id,
    });
    rec.attempt = {
      ...rec.attempt,
      ...raw,
      stages: raw.stages && typeof raw.stages === 'object' ? { ...raw.stages } : {},
    };
    return rec;
  }
}

export function clearCheckpoint() {
  try {
    localStorage.removeItem(CHECKPOINT_KEY);
  } catch {
    // ignore
  }
}

export function readCheckpoint() {
  try {
    const raw = localStorage.getItem(CHECKPOINT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
