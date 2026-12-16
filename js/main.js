import { boot, go, startRun, getState, SCENE_ORDER } from './game.js';

boot();

// Dev-only handle for poking the game from the console.
// Also: /?scene=gather&difficulty=hard jumps straight to a scene.
if (import.meta.env.DEV) {
  window.__game = { go, startRun, getState, SCENE_ORDER };
}
