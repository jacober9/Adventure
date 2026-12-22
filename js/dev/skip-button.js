// "Previous stage" (top left) and "skip stage" (top right) buttons for testing.
// They ship in production too, so Cloudflare deploys can still jump stages.
// Hidden until the corner is hovered, so they stay out of the way in play.
// To remove them: delete this file and the import in js/main.js.

import { go, startRun, getState, SCENE_ORDER } from '../game.js';

function makeButton(label, title, side, onClick) {
  const slot = document.createElement('div');
  slot.className = `dev-skip-slot dev-skip-slot-${side}`;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = `dev-skip dev-skip-${side}`;
  button.textContent = label;
  button.title = title;
  button.tabIndex = -1; // keep Space and Enter free for the game

  // Never take focus, so Space/Enter in a challenge cannot click these by accident.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', onClick);

  // Touch has no hover: first tap on the corner reveals the button, second tap uses it.
  slot.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    if (slot.classList.contains('is-open')) return;
    event.preventDefault();
    slot.classList.add('is-open');
  });

  slot.append(button);
  return slot;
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

  document.addEventListener('pointerdown', (event) => {
    if (event.target.closest('.dev-skip-slot')) return;
    document.querySelectorAll('.dev-skip-slot.is-open').forEach((slot) => slot.classList.remove('is-open'));
  });

  document.getElementById('app').append(previous, next);
}
