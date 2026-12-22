import { applyInputClass, chooseInputMode } from './input-mode.js';
import { boot, go, startRun, getState, peekSavedInputMode, setInputMode, SCENE_ORDER } from './game.js';

// Input mode must be fixed before boot() reaches recovery replaceState (which wipes ?input=)
// and before the first scene paints, so css/touch.css can scope under html.input-touch.
const inputMode = chooseInputMode(peekSavedInputMode());
setInputMode(inputMode);
applyInputClass(inputMode);

boot();

// Dev-only handle for poking the game from the console.
// Also: /?scene=gather&difficulty=hard jumps straight to a scene.
if (import.meta.env.DEV) {
  window.__game = { go, startRun, getState, SCENE_ORDER };
}

// Stage skip buttons for testing, including Cloudflare production builds.
import('./dev/skip-button.js').then((module) => module.addSkipButton());
