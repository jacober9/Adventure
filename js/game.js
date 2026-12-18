// Run state, the scene router, and death.
//
// A scene is a module exporting `mount(root, ctx)` and `unmount()`, and optionally
// `kind` ('story' | 'challenge') and `hud` (false to hide the HUD). Modules live in
// js/scenes/<id>.js. A scene id with no module gets a placeholder.

import { hardClear as hardClearApi, logout as logoutApi, me } from './api.js';
import { difficulty, resolveDifficulty, XP_REWARD } from './difficulty.js';
import { createScene, setStage, smokeTransition } from './shell.js';
import { bindIdentityMenu, setHearts, setName, setXp, showHud } from './hud.js';
import { createPlaceholder } from './dev/placeholder.js';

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
  'epilogue',
  'ledger',
];

// Where a death sends the player.
const DEATH_SCENE = 'cliff';

// Scenes that do not show the HUD unless the module says otherwise.
const HUD_HIDDEN = new Set(['landing', 'ledger']);

const STORAGE_KEY = 'witch.run';

const loaders = import.meta.glob('./scenes/*.js');

const state = {
  difficultyName: 'normal',
  /** Fixed for the run: 'keyboard' | 'touch'. Set before boot paints the first scene. */
  inputMode: 'keyboard',
  health: resolveDifficulty('normal', 'keyboard').hearts,
  runXp: 0, // earned in this run; death clears it
  baseXp: 0, // saved with the adventurer, set after login
  name: 'You',
  sceneId: null,
  /** After a normal clear, the ledger opens in create mode until signup finishes. */
  pendingSignup: false,
  hardCleared: false,
  recoveryEmail: null,
  recoveryEmailVerified: false,
};

/** One-shot intent from a recovery email link (`?recover=verify|reset&token=`). */
let recoveryIntent = null;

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

const config = () => resolveDifficulty(state.difficultyName, state.inputMode);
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
    return {
      difficulty: saved.difficulty,
      inputMode,
      scene: saved.scene,
      health: Number(saved.health) || 0,
      runXp: Math.max(0, Number(saved.runXp) || 0),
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

// ---- HUD ----

function syncHud() {
  setName(state.name);
  setHearts(state.health, maxHealth());
  setXp(state.baseXp + state.runXp);
}

function clearLocalAdventurer() {
  state.name = 'You';
  state.baseXp = 0;
  state.runXp = 0;
  state.hardCleared = false;
  state.recoveryEmail = null;
  state.recoveryEmailVerified = false;
  state.pendingSignup = false;
  syncHud();
}

/** Leave the signed-in adventurer and return to the landing. */
export async function abandonAdventurer() {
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
  onIdentify: () => go('ledger'),
  onAbandon: () => abandonAdventurer(),
  onGuild: () => go('ledger'),
});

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
    go: live((sceneId) => go(sceneId)),
    /** Move to the next scene in story order. */
    next: live(() => go(nextScene(id))),
    /** Award this scene's XP (all of it, or `fraction` of it), then move on. */
    clear: live((fraction = 1) => {
      awardXp(Math.round((XP_REWARD[id] ?? 0) * fraction));
      return go(nextScene(id));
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
  const index = SCENE_ORDER.indexOf(id);
  return SCENE_ORDER[Math.min(index + 1, SCENE_ORDER.length - 1)];
}

function awardXp(amount) {
  state.runXp += amount;
  setXp(state.baseXp + state.runXp);
}

function damage(amount, { defer = false } = {}) {
  state.health = Math.max(0, state.health - amount);
  setHearts(state.health, maxHealth());
  if (state.health === 0 && !defer) {
    die();
    return 0;
  }
  return state.health;
}

/** Death: back to the top of the cliff with full health. The run's XP is lost. */
function die() {
  state.health = maxHealth();
  state.runXp = 0;
  return go(DEATH_SCENE);
}

function unmountCurrent() {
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
  const scene = createScene(module.kind ?? 'story', id);

  let release;
  const ready = new Promise((resolve) => {
    release = resolve;
  });

  state.sceneId = id;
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
  state.difficultyName = difficultyName;
  state.health = maxHealth();
  state.runXp = 0;
  return go(sceneId);
}

/** Apply a server adventurer payload to the HUD and run state. */
export function setAdventurer({
  name,
  xp = 0,
  hardCleared = false,
  recoveryEmail = null,
  recoveryEmailVerified = false,
}) {
  state.name = name;
  state.baseXp = xp;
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

/** Mount the first scene without smoke: the saved scene on refresh, otherwise the landing. */
export async function boot() {
  try {
    const session = await me();
    if (session) setAdventurer(session);
  } catch {
    // API down: play without a session; signup will surface the error.
  }

  let id = 'landing';
  const saved = load();
  if (saved) {
    state.difficultyName = saved.difficulty;
    const hearts = maxHealth();
    state.health = Math.min(hearts, Math.max(1, saved.health || hearts));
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
    }
  }

  // First-clear signup only when the player is still anonymous.
  if ((id === 'ledger' || id === 'epilogue') && state.name === 'You') {
    state.pendingSignup = true;
  }

  // Returning adventurers who already cleared hard land in the hub.
  if (state.hardCleared && state.name !== 'You' && !recoveryIntent) {
    if (id === 'landing' || id === 'ledger' || id === 'epilogue') id = 'ledger';
    state.pendingSignup = false;
  }

  generation += 1;
  const release = await enter(id);
  release();
}
