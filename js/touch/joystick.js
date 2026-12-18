// Four-direction flick stick for the cliff. One pointer. Leaving the dead zone
// fires once on the stronger axis; returning to the center arms the next shot.

import { el } from '../scene-kit.js';

const DEAD_ZONE = 0.28; // fraction of base radius

/**
 * Mount a dodge stick in `parent`. Calls `onFlick('up'|'down'|'left'|'right')`
 * once per flick. Listeners go through `lc.on` so unmount aborts them.
 */
export function mountJoystick(parent, lc, onFlick) {
  const root = el('div', 'touch-stick');
  root.setAttribute('role', 'presentation');
  const base = el('div', 'touch-stick-base');
  for (const dir of ['up', 'down', 'left', 'right']) {
    base.append(el('span', `touch-stick-mark touch-stick-mark-${dir}`));
  }
  const knob = el('div', 'touch-stick-knob');
  base.append(knob);
  root.append(base);
  parent.append(root);

  let pointerId = null;
  let originX = 0;
  let originY = 0;
  let armed = true;
  let radius = 1;
  let flashTimer = null;

  const setKnob = (dx, dy) => {
    const limit = radius * 0.85;
    const dist = Math.hypot(dx, dy);
    const scale = dist > limit ? limit / dist : 1;
    knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
  };

  const resetKnob = () => {
    knob.style.transform = '';
    root.classList.remove('is-active');
  };

  const pulseDirection = (direction) => {
    root.dataset.dir = direction;
    if (flashTimer !== null) lc.clearTimeout(flashTimer);
    flashTimer = lc.timeout(() => {
      delete root.dataset.dir;
      flashTimer = null;
    }, 220);
  };

  const maybeFlick = (dx, dy) => {
    const dist = Math.hypot(dx, dy);
    const threshold = radius * DEAD_ZONE;

    if (dist < threshold) {
      armed = true;
      return;
    }
    if (!armed) return;

    armed = false;
    const direction =
      Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    pulseDirection(direction);
    onFlick(direction);
  };

  const release = (event) => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    if (event.type === 'pointerup' && armed) {
      maybeFlick(event.clientX - originX, event.clientY - originY);
    }
    pointerId = null;
    armed = true;
    resetKnob();
    try {
      root.releasePointerCapture(event.pointerId);
    } catch {
      // Already released.
    }
  };

  lc.on(root, 'pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || pointerId !== null) return;
    event.preventDefault();
    pointerId = event.pointerId;
    armed = true;
    const rect = base.getBoundingClientRect();
    radius = Math.max(1, rect.width / 2);
    // Anchor the flick origin where the thumb lands so an off-center touch never fires the wrong way.
    originX = event.clientX;
    originY = event.clientY;
    root.classList.add('is-active');
    try {
      root.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events that cannot be captured.
    }
    setKnob(0, 0);
  });

  lc.on(root, 'pointermove', (event) => {
    if (event.pointerId !== pointerId) return;
    event.preventDefault();
    const dx = event.clientX - originX;
    const dy = event.clientY - originY;
    setKnob(dx, dy);
    maybeFlick(dx, dy);
  });

  lc.on(root, 'pointerup', release);
  lc.on(root, 'pointercancel', release);

  return root;
}
