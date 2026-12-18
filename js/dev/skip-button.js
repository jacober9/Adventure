// TEMPORARY, dev only: "previous stage" (top left) and "skip stage" (top right) buttons.
// They are only added when running `npm run dev`, so they never ship in a build.
// To remove them: delete this file and the import in js/main.js.

import { go, startRun, getState, SCENE_ORDER } from '../game.js';

function makeButton(label, title, side, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `dev-skip dev-skip-${side}`;
  button.textContent = label;
  button.title = title;
  button.tabIndex = -1; // keep Space and Enter free for the game
  button.style.cssText = [
    'position: fixed',
    'top: 0.3rem',
    `${side}: 0.3rem`,
    'z-index: 90',
    'padding: 0.15rem 0.6rem',
    'font: 0.75rem/1.2 system-ui, sans-serif',
    'color: #e7dcc4',
    'background: rgba(26, 20, 16, 0.85)',
    'border: 1px solid #5a4d3c',
    'border-radius: 3px',
    'opacity: 0.6',
    'cursor: pointer',
  ].join(';');
  button.addEventListener('pointerenter', () => (button.style.opacity = '1'));
  button.addEventListener('pointerleave', () => (button.style.opacity = '0.6'));

  // Never take focus, so Space/Enter in a challenge cannot click these by accident.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', onClick);
  return button;
}

export function addSkipButton() {
  const previous = makeButton('‹ Previous stage', 'Dev only: go back one stage', 'left', () => {
    const { sceneId } = getState();
    const before = SCENE_ORDER[SCENE_ORDER.indexOf(sceneId) - 1];
    if (before) go(before);
  });

  const next = makeButton('Skip stage ›', 'Dev only: skip to the next stage', 'right', () => {
    const { sceneId, difficultyName } = getState();
    if (sceneId === 'landing') {
      startRun(difficultyName);
      return;
    }
    const after = SCENE_ORDER[SCENE_ORDER.indexOf(sceneId) + 1];
    if (after) go(after);
  });

  document.getElementById('app').append(previous, next);
}
