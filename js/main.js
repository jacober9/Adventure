import { boot, go, startRun, getState, SCENE_ORDER } from './game.js';

boot();

// Dev-only handle for poking the game from the console.
// Also: /?scene=gather&difficulty=hard jumps straight to a scene.
if (import.meta.env.DEV) {
  window.__game = { go, startRun, getState, SCENE_ORDER };
  // Temporary: a "Skip stage" button for testing. Loaded only in dev, so it is not in builds.
  import('./dev/skip-button.js').then((module) => module.addSkipButton());
}
