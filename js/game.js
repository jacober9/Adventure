// Run state, the scene router, quest/rank-exam orchestration, and death.
//
// A scene is a module exporting `mount(root, ctx)` and `unmount()`, and optionally
// `kind` ('story' | 'challenge' | 'hub') and `hud` (false to hide the HUD). Modules live in
// js/scenes/<id>.js. A scene id with no module gets a placeholder.

import { ITEM_BY_ID, QUEST_BY_ID, RANK_EXAMS, getMissingQuestRequirements } from '../shared/catalog.js';
import {
  completeRun as completeRunApi,
  consumePotion as consumePotionApi,
  getGuildState as getGuildStateApi,
  hardClear as hardClearApi,
  logout as logoutApi,
  me,
} from './api.js';
import { difficulty, resolveDifficulty, XP_REWARD } from './difficulty.js';
import {
  computeCognitiveSummary,
  createEmptyMetrics,
  normalizeMetrics,
  recordStageMetric,
} from './metrics.js';
import { resolveRunConfig } from './modifiers.js';
import { createScene, setStage, smokeTransition } from './shell.js';
import {
  finalizeOrphanedCheckpoint,
  flushPendingAttempts,
  getGuestSessionId,
  recordCompletedAttempt,
} from './telemetry/attempt-store.js';
import { RunRecorder, clearCheckpoint, readCheckpoint } from './telemetry/run-recorder.js';
import {
  bindIdentityMenu,
  setExamMode,
  setGold,
  setHearts,
  setHudMode,
  setName,
  setPotions,
  setShieldCharges,
  setXp,
  showHud,
} from './hud.js';
import { createPlaceholder } from './dev/placeholder.js';
import { closeIdentifyModal, openIdentifyModal } from './identify-modal.js';

export const SCENE_ORDER = [
  'landing',
  'cliff',
  'fall',
  'gather',
  'apparitions',
  'maze',
  'altar',
  'regain',
  'strike',
  'guild-arrival',
  'guild',
  'quest-result',
  'epilogue',
  'ledger',
  'slimes',
];

// Where a death sends an anonymous player during the first Save the Princess run.
const DEATH_SCENE = 'cliff';

// Scenes that do not show the HUD unless the module says otherwise.
const HUD_HIDDEN = new Set(['ledger', 'quest-result']);

const STORAGE_KEY = 'witch.run';
const stageEl = document.getElementById('stage');

const loaders = import.meta.glob('./scenes/*.js');

const state = {
  difficultyName: 'normal',
  /** Fixed for the run: 'keyboard' | 'touch'. Set before boot paints the first scene. */
  inputMode: 'keyboard',
  questId: 'witch',
  questScenes: [...QUEST_BY_ID.witch.scenes],
  isRankExam: false,
  targetRank: null,
  shieldCharges: 0,
  stageFocusBonusMs: 0,
  health: resolveDifficulty('normal', 'keyboard').hearts,
  runXp: 0, // earned in this run; death clears it
  baseXp: 0, // saved with the adventurer, set after login
  gold: 0, // gold held by the signed-in adventurer
  name: 'You',
  sceneId: null,
  /** After a normal clear, the registration opens in create mode until signup finishes. */
  pendingSignup: false,
  hardCleared: false,
  recoveryEmail: null,
  recoveryEmailVerified: false,
  guild: null,
  runMetrics: createEmptyMetrics(),
  bonusDrops: [],
  damageTaken: 0,
  lastRunResult: null,
};

/** One-shot intent from a recovery email link (`?recover=verify|reset&token=`). */
let recoveryIntent = null;

/** Active scene focus potion callback (e.g. extend countdown on gather/maze). */
let focusListeners = [];

/** Active practice stage outcome popup state. */
let practicePopupEl = null;
let practicePopupAbort = null;

function isPracticeQuest() {
  return Boolean(QUEST_BY_ID[state.questId]?.practiceStage);
}

function closePracticePopup() {
  practicePopupAbort?.abort();
  practicePopupAbort = null;
  practicePopupEl?.remove();
  practicePopupEl = null;
}

function showPracticeOutcomePopup({
  outcome,
  questId,
  questTitle,
  difficultyName,
  rewards,
  damageTaken = 0,
  baseGold = 0,
}) {
  closePracticePopup();
  unmountCurrent();

  const passed = outcome === 'passed';
  const diffLabel = difficultyName
    ? `${difficultyName.charAt(0).toUpperCase()}${difficultyName.slice(1)}`
    : 'Normal';

  const backdrop = document.createElement('div');
  backdrop.className = 'practice-popup-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', `${questTitle} ${passed ? 'Cleared' : 'Failed'}`);

  const card = document.createElement('div');
  card.className = `practice-popup-card ${passed ? 'is-passed' : 'is-failed'}`;

  const kicker = document.createElement('p');
  kicker.className = 'practice-popup-kicker small-caps';
  kicker.textContent = `${diffLabel} · Practice Stage`;

  const heading = document.createElement('h2');
  heading.className = 'practice-popup-title';
  heading.textContent = questTitle;

  const statusLine = document.createElement('p');
  statusLine.className = 'practice-popup-status';
  statusLine.textContent = passed ? 'Stage Cleared' : 'Stage Failed';

  card.append(kicker, heading, statusLine);

  if (passed && rewards) {
    const reduced = damageTaken > 0 && rewards.gold < baseGold;
    const goldText =
      rewards.gold > 0
        ? `<span class="gp-gold">+${rewards.gold}g</span>${reduced ? ' (reduced by damage)' : ''}`
        : `<span>0g</span>${reduced ? ' (reduced by damage)' : ''}`;
    const rewardLine = document.createElement('p');
    rewardLine.className = 'practice-popup-rewards quiet';
    rewardLine.innerHTML = `${goldText} · <b class="numerals">+${rewards.guildPoints}</b> Guild Pts · <b class="numerals">+${rewards.xp}</b> XP`;
    card.append(rewardLine);
  } else if (!passed) {
    const rewardLine = document.createElement('p');
    rewardLine.className = 'practice-popup-rewards quiet';
    rewardLine.textContent = 'No reward earned.';
    card.append(rewardLine);
  }

  const actions = document.createElement('div');
  actions.className = 'practice-popup-actions';

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'gp-btn gp-btn-primary';
  retryBtn.textContent = 'Try Again';

  const guildBtn = document.createElement('button');
  guildBtn.type = 'button';
  guildBtn.className = 'gp-btn';
  guildBtn.textContent = 'Return to Guild';

  const onRetry = () => {
    closePracticePopup();
    startQuest({ questId, difficultyName });
  };
  const onReturn = () => {
    closePracticePopup();
    go('guild');
  };

  retryBtn.addEventListener('click', onRetry);
  guildBtn.addEventListener('click', onReturn);

  actions.append(retryBtn, guildBtn);
  card.append(actions);
  backdrop.append(card);
  stageEl?.append(backdrop);
  practicePopupEl = backdrop;

  const local = new AbortController();
  practicePopupAbort = local;
  const armedAt = performance.now() + 350;
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.repeat || performance.now() < armedAt) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        onRetry();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        onReturn();
      }
    },
    { signal: local.signal },
  );

  retryBtn.focus({ preventScroll: true });
}

/** Active RunRecorder capturing immutable per-stage telemetry across the current run. */
let activeRecorder = null;

function ensureRecorder() {
  if (activeRecorder && !activeRecorder.sealed) return activeRecorder;
  activeRecorder = new RunRecorder({
    questId: state.questId,
    difficulty: state.difficultyName,
    gearUsed: state.guild?.adventurer?.equipped ?? {},
    isRankExam: state.isRankExam,
    guestSessionId: state.name === 'You' ? getGuestSessionId() : null,
    inputMode: state.inputMode,
  });
  return activeRecorder;
}

function resetRecorder() {
  activeRecorder?.dispose();
  activeRecorder = new RunRecorder({
    questId: state.questId,
    difficulty: state.difficultyName,
    gearUsed: state.guild?.adventurer?.equipped ?? {},
    isRankExam: state.isRankExam,
    guestSessionId: state.name === 'You' ? getGuestSessionId() : null,
    inputMode: state.inputMode,
  });
  return activeRecorder;
}

function makeTelemetryContext(token) {
  const live = (fn) => (...args) => (token === generation ? fn(...args) : undefined);
  return {
    startStage: live((stageKey, primaryStat, secondaryStat) => {
      ensureRecorder().startStage(stageKey, primaryStat, secondaryStat);
    }),
    recordEvent: live((payload) => {
      activeRecorder?.recordEvent(payload);
    }),
    endStage: live((passed, summary) => {
      activeRecorder?.endStage(passed, summary);
    }),
    isStageActive: () => Boolean(activeRecorder?.isStageActive()),
    noteInputDevice: live((device) => {
      activeRecorder?.noteInputDevice(device);
    }),
  };
}

async function sealAndRecordRun(outcome, failedStageKey = null) {
  if (!activeRecorder) return null;
  if (!activeRecorder.hasEngagedStages() && !activeRecorder.isStageActive()) {
    activeRecorder.dispose();
    activeRecorder = null;
    clearCheckpoint();
    return null;
  }
  const sealed = activeRecorder.endRun(outcome, failedStageKey);
  activeRecorder = null;
  await recordCompletedAttempt(sealed, { isAuthenticated: state.name !== 'You' });
  return sealed;
}

export function takeRecoveryIntent() {
  const intent = recoveryIntent;
  recoveryIntent = null;
  return intent;
}

export function setRecoveryIntent(intent) {
  recoveryIntent = intent;
}

let current = null; // { id, module }
let generation = 0; // bumped on every scene change; stale contexts are ignored

const config = () =>
  resolveRunConfig(
    resolveDifficulty(state.difficultyName, state.inputMode),
    state.guild?.adventurer?.equipped,
    { isRankExam: state.isRankExam },
  );
const maxHealth = () => config().hearts;

// ---- persistence: a refresh resumes the current scene from its start ----

function save() {
  try {
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        difficulty: state.difficultyName,
        inputMode: state.inputMode,
        scene: state.sceneId,
        health: state.health,
        runXp: state.runXp,
        questId: state.questId,
        questScenes: state.questScenes,
        isRankExam: state.isRankExam,
        targetRank: state.targetRank,
        runMetrics: state.runMetrics,
        damageTaken: state.damageTaken,
        pendingSignup: state.pendingSignup,
      }),
    );
  } catch {
    // Storage can be blocked; the game still plays.
  }
}

function load() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    if (!saved || !difficulty[saved.difficulty] || !SCENE_ORDER.includes(saved.scene)) return null;
    const inputMode =
      saved.inputMode === 'touch' || saved.inputMode === 'keyboard' ? saved.inputMode : null;
    const questScenes =
      Array.isArray(saved.questScenes) &&
      saved.questScenes.length > 0 &&
      saved.questScenes.every((id) => SCENE_ORDER.includes(id))
        ? saved.questScenes
        : [...QUEST_BY_ID.witch.scenes];
    return {
      difficulty: saved.difficulty,
      inputMode,
      scene: saved.scene,
      health: Number(saved.health) || 0,
      runXp: Math.max(0, Number(saved.runXp) || 0),
      questId: typeof saved.questId === 'string' ? saved.questId : 'witch',
      questScenes,
      isRankExam: Boolean(saved.isRankExam),
      targetRank: typeof saved.targetRank === 'string' ? saved.targetRank : null,
      runMetrics: normalizeMetrics(saved.runMetrics),
      damageTaken: Math.max(0, Number(saved.damageTaken) || 0),
      pendingSignup: Boolean(saved.pendingSignup),
    };
  } catch {
    return null;
  }
}

/** Peek a saved run's input mode without adopting the snapshot. Used before boot. */
export function peekSavedInputMode() {
  return load()?.inputMode ?? null;
}

/** Lock the control scheme for this page load. Call before boot() paints. */
export function setInputMode(mode) {
  if (mode !== 'touch' && mode !== 'keyboard') return;
  state.inputMode = mode;
}

export function clearSavedRun() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

// ---- HUD & guild state sync ----

function ownedPotions() {
  return (state.guild?.inventory ?? []).filter((item) => item.category === 'potion' && item.quantity > 0);
}

function syncHud() {
  setName(state.name);
  setHearts(state.health, maxHealth());
  setXp(state.baseXp + state.runXp);
  setGold(state.name !== 'You' ? state.gold : null);
  setExamMode(state.isRankExam);
  setShieldCharges(state.shieldCharges);
  setPotions(ownedPotions(), (itemId) => usePotion(itemId));
}

export function setGuildState(guild) {
  state.guild = guild || null;
  if (guild?.adventurer) {
    setAdventurer(guild.adventurer);
  } else {
    syncHud();
  }
  return state.guild;
}

export function getGuildState() {
  return state.guild;
}

export async function refreshGuildState() {
  const guild = await getGuildStateApi();
  return setGuildState(guild);
}

export function getLastRunResult() {
  return state.lastRunResult;
}

export function getRunMetricsSummary() {
  return computeCognitiveSummary(state.runMetrics);
}

function clearLocalAdventurer() {
  state.name = 'You';
  state.baseXp = 0;
  state.runXp = 0;
  state.gold = 0;
  state.hardCleared = false;
  state.recoveryEmail = null;
  state.recoveryEmailVerified = false;
  state.pendingSignup = false;
  state.guild = null;
  state.questId = 'witch';
  state.questScenes = [...QUEST_BY_ID.witch.scenes];
  state.isRankExam = false;
  state.targetRank = null;
  state.shieldCharges = 0;
  state.stageFocusBonusMs = 0;
  state.runMetrics = createEmptyMetrics();
  state.bonusDrops = [];
  state.damageTaken = 0;
  state.lastRunResult = null;
  syncHud();
}

/** Leave the signed-in adventurer and return to the landing. */
export async function abandonAdventurer() {
  closePracticePopup();
  await sealAndRecordRun('abandoned', null);
  try {
    await logoutApi();
  } catch {
    // Session may already be gone; still clear the local identity.
  }
  clearLocalAdventurer();
  clearSavedRun();
  return go('landing');
}

bindIdentityMenu({
  onIdentify: () => openIdentifyModal({ inputMode: state.inputMode }),
  onAbandon: () => abandonAdventurer(),
  onGuild: () => {
    sealAndRecordRun('abandoned', null);
    state.isRankExam = false;
    state.targetRank = null;
    state.shieldCharges = 0;
    state.stageFocusBonusMs = 0;
    return go('guild');
  },
});

// ---- potions ----

export async function usePotion(itemId) {
  if (state.isRankExam) return false;
  const item = ITEM_BY_ID[itemId];
  if (!item || item.category !== 'potion') return false;
  const owned = ownedPotions().find((p) => p.id === itemId);
  if (!owned || owned.quantity < 1) return false;

  try {
    const res = await consumePotionApi(itemId);
    if (res?.guild) setGuildState(res.guild);
  } catch {
    return false;
  }

  if (item.effect.heal) {
    state.health = Math.min(maxHealth(), Math.round((state.health + item.effect.heal) * 100) / 100);
    setHearts(state.health, maxHealth());
  }
  if (item.effect.shieldCharges) {
    state.shieldCharges += item.effect.shieldCharges;
    setShieldCharges(state.shieldCharges);
  }
  if (item.effect.reactionGraceMs) {
    state.stageFocusBonusMs += item.effect.reactionGraceMs;
  }
  if (item.effect.timerBonusSec) {
    for (const listener of focusListeners) {
      try {
        listener(item.effect.timerBonusSec);
      } catch {
        // ignore listener failure
      }
    }
  }
  save();
  return true;
}

// ---- scene loading ----

async function loadModule(id) {
  const loader = loaders[`./scenes/${id}.js`];
  if (!loader) return createPlaceholder(id);
  return loader();
}

function makeContext(id, token, ready) {
  // Every method checks the token, so a timer left over from a scene that has
  // already been replaced cannot move the story.
  const live = (fn) => (...args) => (token === generation ? fn(...args) : undefined);

  return {
    sceneId: id,
    difficultyName: state.difficultyName,
    inputMode: state.inputMode,
    difficulty: config(),
    name: state.name,
    get questId() {
      return state.questId;
    },
    get isRankExam() {
      return state.isRankExam;
    },
    get targetRank() {
      return state.targetRank;
    },
    get focusBonusMs() {
      return state.stageFocusBonusMs;
    },
    get pendingSignup() {
      return state.pendingSignup;
    },
    get hardCleared() {
      return state.hardCleared;
    },
    /** Resolves when the smoke has cleared. Start timers after this. */
    ready,
    get health() {
      return state.health;
    },
    get maxHealth() {
      return maxHealth();
    },
    get xp() {
      return state.baseXp + state.runXp;
    },
    recordMetric: live((stage, patch) => {
      recordStageMetric(state.runMetrics, stage, patch);
      save();
    }),
    addBonusDrops: live((drops) => {
      if (!Array.isArray(drops)) return;
      for (const drop of drops) {
        if (!drop || typeof drop.itemId !== 'string') continue;
        const qty = Math.max(0, Math.floor(Number(drop.qty) || 0));
        if (qty <= 0) continue;
        const existing = state.bonusDrops.find((d) => d.itemId === drop.itemId);
        if (existing) existing.qty += qty;
        else state.bonusDrops.push({ itemId: drop.itemId, qty });
      }
      save();
    }),
    telemetry: makeTelemetryContext(token),
    onFocusPotion: live((fn) => {
      if (typeof fn === 'function') focusListeners.push(fn);
    }),
    usePotion: live((itemId) => usePotion(itemId)),
    go: live((sceneId) => go(sceneId)),
    /** Move to the next scene in quest or story order. */
    next: live(() => go(nextScene(id))),
    /** Award this scene's XP (all of it, or `fraction` of it), then advance or finish the quest. */
    clear: live((fraction = 1) => {
      awardXp(Math.round((XP_REWARD[id] ?? 0) * fraction));
      return finishOrAdvance(id);
    }),
    /**
     * Remove hearts. Returns the hearts left. At zero the run is lost right away,
     * unless `defer` is set: then the scene must call die() itself (after a closing line).
     */
    damage: live((amount = 1, options) => damage(amount, options)),
    die: live(() => die()),
  };
}

function nextScene(id) {
  const questIdx = state.questScenes.indexOf(id);
  if (questIdx !== -1 && questIdx < state.questScenes.length - 1) {
    return state.questScenes[questIdx + 1];
  }
  const index = SCENE_ORDER.indexOf(id);
  return SCENE_ORDER[Math.min(index + 1, SCENE_ORDER.length - 1)];
}

async function finishOrAdvance(id) {
  const questIdx = state.questScenes.indexOf(id);
  if (questIdx !== -1 && questIdx < state.questScenes.length - 1) {
    return go(state.questScenes[questIdx + 1]);
  }

  // Final stage of the current quest / rank exam.
  const isWitchRun = state.questId === 'witch' && !state.isRankExam;

  // Seal & record the completed run attempt (guest -> witch_attempts, authed -> POST /api/attempts).
  await sealAndRecordRun('passed', null);

  if (isPracticeQuest()) {
    const practiceQuestId = state.questId;
    const practiceDiff = state.difficultyName;
    const questDef = QUEST_BY_ID[practiceQuestId];
    const questTitle = questDef?.title ?? 'Practice Stage';
    const baseGold = questDef?.rewards?.[practiceDiff]?.gold ?? 0;
    const damageTaken = state.damageTaken;
    const summary = computeCognitiveSummary(state.runMetrics);
    let rewards = null;
    if (state.name !== 'You') {
      try {
        const result = await completeRunApi({
          questId: practiceQuestId,
          difficulty: practiceDiff,
          xp: state.runXp,
          metrics: summary,
          bonusDrops: state.bonusDrops,
          damageTaken,
          maxHearts: maxHealth(),
          isRankExam: false,
          targetRank: null,
        });
        if (result?.guild) setGuildState(result.guild);
        rewards = result?.rewards ?? null;
      } catch {
        rewards = null;
      }
    }
    state.isRankExam = false;
    state.targetRank = null;
    state.shieldCharges = 0;
    state.stageFocusBonusMs = 0;
    state.bonusDrops = [];
    state.damageTaken = 0;
    clearSavedRun();
    showPracticeOutcomePopup({
      outcome: 'passed',
      questId: practiceQuestId,
      questTitle,
      difficultyName: practiceDiff,
      rewards,
      damageTaken,
      baseGold,
    });
    return;
  }

  if (state.name === 'You') {
    // Registration is earned only by clearing Save the Princess on medium (normal).
    if (state.questId === 'witch' && !state.isRankExam && state.difficultyName === 'normal') {
      state.pendingSignup = true;
      save();
      return go('guild-arrival');
    }
    clearSavedRun();
    return go('landing');
  }

  if (isWitchRun && !state.guild?.adventurer?.guildIntroDone) {
    save();
    return go('guild-arrival');
  }

  const questTitle = state.isRankExam
    ? RANK_EXAMS[state.targetRank]?.title ?? `Rank ${state.targetRank} Trial`
    : QUEST_BY_ID[state.questId]?.title ?? 'Quest';

  const summary = computeCognitiveSummary(state.runMetrics);
  const payload = {
    questId: state.questId,
    difficulty: state.difficultyName,
    xp: state.runXp,
    metrics: summary,
    bonusDrops: state.bonusDrops,
    isRankExam: state.isRankExam,
    targetRank: state.targetRank,
  };

  try {
    const prevExamUnlocked = Boolean(state.guild?.examUnlocked);
    const result = await completeRunApi(payload);
    if (result?.guild) setGuildState(result.guild);
    state.lastRunResult = {
      ok: true,
      questTitle,
      difficultyName: state.difficultyName,
      isRankExam: state.isRankExam,
      targetRank: state.targetRank,
      rewards: result.rewards,
      metrics: summary,
      newlyUnlockedExam: !prevExamUnlocked && Boolean(result?.guild?.examUnlocked) ? result.guild.nextRank : null,
      payload,
    };
  } catch (err) {
    state.lastRunResult = {
      ok: false,
      error: err?.message || 'The Guild ledger could not record this clear.',
      questTitle,
      difficultyName: state.difficultyName,
      isRankExam: state.isRankExam,
      targetRank: state.targetRank,
      rewards: { xp: state.runXp, gold: 0, guildPoints: 0, drops: [], promotedTo: null },
      metrics: summary,
      payload,
    };
  }

  state.isRankExam = false;
  state.targetRank = null;
  state.shieldCharges = 0;
  state.stageFocusBonusMs = 0;
  state.bonusDrops = [];
  state.damageTaken = 0;
  clearSavedRun();
  return go('quest-result');
}

export async function retryLastRunReport() {
  const last = state.lastRunResult;
  if (!last || last.ok || !last.payload) return last;
  const result = await completeRunApi(last.payload);
  if (result?.guild) setGuildState(result.guild);
  state.lastRunResult = {
    ...last,
    ok: true,
    error: null,
    rewards: result.rewards,
    newlyUnlockedExam: result?.guild?.examUnlocked ? result.guild.nextRank : null,
  };
  return state.lastRunResult;
}

function awardXp(amount) {
  state.runXp += amount;
  setXp(state.baseXp + state.runXp);
}

function damage(amount, { defer = false } = {}) {
  if (state.shieldCharges > 0 && !state.isRankExam) {
    state.shieldCharges -= 1;
    setShieldCharges(state.shieldCharges);
    if (stageEl) {
      stageEl.classList.remove('is-warded');
      void stageEl.getBoundingClientRect();
      stageEl.classList.add('is-warded');
    }
    return state.health;
  }

  const scale = config().damageScale ?? 1;
  const scaled = Math.round(amount * scale * 100) / 100;
  if (scaled > 0) {
    state.damageTaken = Math.round((state.damageTaken + scaled) * 100) / 100;
  }
  const nextHealth = state.health - scaled;
  state.health = nextHealth <= 0.001 ? 0 : Math.round(nextHealth * 100) / 100;
  setHearts(state.health, maxHealth());
  if (state.health === 0 && !defer) {
    die();
    return 0;
  }
  return state.health;
}

/** Death: lose every heart and the run starts over on the cliff, facing the gunman. */
function die() {
  if (activeRecorder?.isStageActive()) {
    activeRecorder.endStage(false, { hearts_remaining: 0, died: true });
  }
  sealAndRecordRun('died', state.sceneId);
  if (isPracticeQuest()) {
    const practiceQuestId = state.questId;
    const practiceDiff = state.difficultyName;
    const questTitle = QUEST_BY_ID[practiceQuestId]?.title ?? 'Practice Stage';
    state.shieldCharges = 0;
    state.stageFocusBonusMs = 0;
    state.runXp = 0;
    state.runMetrics = createEmptyMetrics();
    state.bonusDrops = [];
    state.damageTaken = 0;
    state.health = maxHealth();
    clearSavedRun();
    showPracticeOutcomePopup({
      outcome: 'failed',
      questId: practiceQuestId,
      questTitle,
      difficultyName: practiceDiff,
      rewards: null,
    });
    return;
  }
  state.shieldCharges = 0;
  state.stageFocusBonusMs = 0;
  state.runXp = 0;
  state.runMetrics = createEmptyMetrics();
  state.bonusDrops = [];
  state.damageTaken = 0;
  const returnScene = state.questScenes.includes('cliff') ? DEATH_SCENE : state.questScenes[0] || DEATH_SCENE;
  state.health = maxHealth();
  clearSavedRun();
  resetRecorder();
  return go(returnScene);
}

function unmountCurrent() {
  focusListeners = [];
  if (!current) return;
  try {
    current.module.unmount?.();
  } finally {
    current = null;
  }
}

async function enter(id) {
  const module = await loadModule(id);
  const token = generation;
  const kind = module.kind ?? 'story';
  const scene = createScene(kind, id);

  if (kind === 'challenge') ensureRecorder();
  state.stageFocusBonusMs = 0;
  let release;
  const ready = new Promise((resolve) => {
    release = resolve;
  });

  state.sceneId = id;
  setHudMode(kind);
  syncHud();
  showHud(module.hud ?? !HUD_HIDDEN.has(id));
  setStage(scene);
  current = { id, module };
  save();
  module.mount(scene, makeContext(id, token, ready));
  return release;
}

/** Change scene behind the smoke. */
export function go(id) {
  if (!SCENE_ORDER.includes(id)) throw new Error(`Unknown scene: ${id}`);
  closePracticePopup();
  closeIdentifyModal();
  generation += 1; // old context is dead from this moment
  let release;
  const done = smokeTransition(async () => {
    unmountCurrent();
    release = await enter(id);
  });
  return done.then(() => release?.());
}

/** Begin a fresh run at the cliff (or another scene) on the given difficulty. */
export function startRun(difficultyName = 'normal', sceneId = DEATH_SCENE) {
  state.questId = 'witch';
  state.questScenes = [...QUEST_BY_ID.witch.scenes];
  state.isRankExam = false;
  state.targetRank = null;
  state.shieldCharges = 0;
  state.stageFocusBonusMs = 0;
  state.difficultyName = difficulty[difficultyName] ? difficultyName : 'normal';
  state.runMetrics = createEmptyMetrics();
  state.bonusDrops = [];
  state.damageTaken = 0;
  state.health = maxHealth();
  state.runXp = 0;
  resetRecorder();
  return go(sceneId);
}

/** Launch a quest contract, story quest rerun, or unassisted Rank-Up Exam. */
export function startQuest({ questId, difficultyName = 'normal', isRankExam = false, targetRank = null }) {
  if (isRankExam) {
    const exam = RANK_EXAMS[targetRank];
    if (!exam) throw new Error(`Unknown rank exam: ${targetRank}`);
    state.questId = 'rank_exam';
    state.questScenes = [...exam.scenes];
    state.difficultyName = difficulty[exam.difficultyName] ? exam.difficultyName : 'normal';
    state.isRankExam = true;
    state.targetRank = targetRank;
  } else {
    const quest = QUEST_BY_ID[questId];
    if (!quest) throw new Error(`Unknown quest: ${questId}`);
    if (
      state.guild?.inventory &&
      getMissingQuestRequirements(quest.id, state.guild.inventory).length > 0
    ) {
      return;
    }
    state.questId = quest.id;
    state.questScenes = [...quest.scenes];
    state.difficultyName = difficulty[difficultyName] ? difficultyName : 'normal';
    state.isRankExam = false;
    state.targetRank = null;
  }

  state.shieldCharges = 0;
  state.stageFocusBonusMs = 0;
  state.runMetrics = createEmptyMetrics();
  state.bonusDrops = [];
  state.damageTaken = 0;
  state.health = maxHealth();
  state.runXp = 0;
  state.lastRunResult = null;
  resetRecorder();
  return go(state.questScenes[0]);
}

/** Apply a server adventurer payload to the HUD and run state. */
export function setAdventurer({
  name,
  xp = 0,
  gold = 0,
  hardCleared = false,
  recoveryEmail = null,
  recoveryEmailVerified = false,
}) {
  state.name = name;
  state.baseXp = xp;
  state.gold = Math.max(0, Number(gold) || 0);
  state.runXp = 0;
  state.hardCleared = Boolean(hardCleared);
  state.recoveryEmail = recoveryEmail || null;
  state.recoveryEmailVerified = Boolean(recoveryEmailVerified);
  state.pendingSignup = false;
  syncHud();
}

/** XP earned in this run, ready to bank on signup. */
export function pendingXp() {
  return state.baseXp + state.runXp;
}

/** Mark that the player may create an adventurer (first clear). */
export function markPendingSignup() {
  state.pendingSignup = true;
}

/**
 * After signup or login: adopt the server adventurer and clear the mid-run save
 * so a refresh does not drop them back into the ledger.
 */
export function finishAuth(adventurer) {
  setAdventurer(adventurer);
  clearSavedRun();
  return adventurer;
}

/** Bank this hard run on the server and adopt the returned adventurer. */
export async function reportHardClear() {
  const adventurer = await hardClearApi({ xp: pendingXp() });
  setAdventurer(adventurer);
  clearSavedRun();
  return adventurer;
}

export function getState() {
  return { ...state };
}

/** Mount the first scene without smoke: the saved scene on refresh, otherwise landing or guild. */
export async function boot() {
  try {
    const session = await me();
    if (session) {
      setAdventurer(session);
      try {
        await refreshGuildState();
      } catch {
        // Guild state will retry when the Guild Hall opens.
      }
    }
  } catch {
    // API down: play without a session; signup will surface the error.
  }

  let id = 'landing';
  const saved = load();
  if (saved) {
    state.difficultyName = saved.difficulty;
    state.questId = saved.questId;
    state.questScenes = saved.questScenes;
    state.isRankExam = saved.isRankExam;
    state.targetRank = saved.targetRank;
    state.runMetrics = saved.runMetrics;
    state.damageTaken = saved.damageTaken;
    state.pendingSignup = saved.pendingSignup;
    const hearts = maxHealth();
    state.health = Math.min(hearts, Math.max(0.01, saved.health || hearts));
    state.runXp = saved.runXp;
    id = saved.scene;
  }

  const params = new URLSearchParams(location.search);
  const recover = params.get('recover');
  const token = params.get('token');
  if (recover && token && (recover === 'verify' || recover === 'reset')) {
    recoveryIntent = { purpose: recover, token };
    id = 'ledger';
    history.replaceState({}, '', `${location.pathname}${location.hash}`);
  } else if (params.get('forgot') === '1') {
    recoveryIntent = { purpose: 'forgot' };
    id = 'ledger';
    history.replaceState({}, '', `${location.pathname}${location.hash}`);
  }

  if (import.meta.env.DEV) {
    const scene = params.get('scene');
    const level = params.get('difficulty');
    if (level && difficulty[level]) {
      state.difficultyName = level;
      state.health = maxHealth();
    }
    if (scene && SCENE_ORDER.includes(scene) && !recoveryIntent) {
      id = scene;
      if (scene === 'slimes') {
        state.questId = 'eliminate_the_slimes';
        state.questScenes = ['slimes'];
      }
    }
  }

  // First-clear signup only when the player is still anonymous and reached the hall.
  if (
    (id === 'ledger' || id === 'epilogue' || id === 'guild-arrival' || id === 'guild') &&
    state.name === 'You'
  ) {
    state.pendingSignup = true;
  }

  // Signed-in adventurers skip the landing puzzle and open in the Guild Hall.
  // Mid-quest refreshes still resume the saved challenge.
  if (state.name !== 'You' && !recoveryIntent) {
    const devScene = import.meta.env.DEV && params.get('scene');
    if (!devScene && (id === 'landing' || id === 'ledger' || id === 'epilogue')) {
      id = 'guild';
      state.pendingSignup = false;
    }
  }

  // Resume checkpoint if mid-run, otherwise finalize any orphaned mid-run checkpoint.
  const isChallengeResume =
    Boolean(saved) &&
    ['cliff', 'fall', 'gather', 'apparitions', 'maze', 'regain', 'strike', 'slimes'].includes(id);
  if (isChallengeResume) {
    const ckpt = readCheckpoint();
    if (ckpt) activeRecorder = RunRecorder.fromCheckpoint(ckpt);
  } else {
    finalizeOrphanedCheckpoint({ isAuthenticated: state.name !== 'You' }).catch(() => {});
  }
  if (state.name !== 'You') {
    flushPendingAttempts().catch(() => {});
  }

  generation += 1;
  const release = await enter(id);
  release();
}
