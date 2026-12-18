// Four-direction flick stick for the cliff. One pointer. Leaving the dead zone
// fires once on the stronger axis; returning to the center arms the next shot.

import { el } from '../scene-kit.js';

const DEAD_ZONE = 0.32; // fraction of base radius

/**
 * Mount a dodge stick in `parent`. Calls `onFlick('up'|'down'|'left'|'right')`
 * once per flick. Listeners go through `lc.on` so unmount aborts them.
 */
export function mountJoystick(parent, lc, onFlick) {
  const root = el('div', 'touch-stick');
  root.setAttribute('role', 'presentation');
  const base = el('div', 'touch-stick-base');
  const knob = el('div', 'touch-stick-knob');
  base.append(knob);
  root.append(base);
  parent.append(root);

  let pointerId = null;
  let originX = 0;
  let originY = 0;
  let armed = true;
  let radius = 1;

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

  const release = (event) => {
    if (pointerId === null || event.pointerId !== pointerId) return;
    pointerId = null;
    armed = true;
    resetKnob();
    try {
      base.releasePointerCapture(event.pointerId);
    } catch {
      // Already released.
    }
  };

  lc.on(base, 'pointerdown', (event) => {
    if (event.button !== 0 || pointerId !== null) return;
    event.preventDefault();
    pointerId = event.pointerId;
    armed = true;
    const rect = base.getBoundingClientRect();
    originX = rect.left + rect.width / 2;
    originY = rect.top + rect.height / 2;
    radius = Math.max(1, rect.width / 2);
    root.classList.add('is-active');
    base.setPointerCapture(event.pointerId);
    setKnob(event.clientX - originX, event.clientY - originY);
  });

  lc.on(base, 'pointermove', (event) => {
    if (event.pointerId !== pointerId) return;
    event.preventDefault();
    const dx = event.clientX - originX;
    const dy = event.clientY - originY;
    setKnob(dx, dy);

    const dist = Math.hypot(dx, dy);
    const threshold = radius * DEAD_ZONE;

    if (dist < threshold) {
      armed = true;
      return;
    }
    if (!armed) return;

    armed = false;
    const direction = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    onFlick(direction);
  });

  lc.on(base, 'pointerup', release);
  lc.on(base, 'pointercancel', release);

  return root;
}
