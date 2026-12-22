// Keyboard vs touch for the whole run. Chosen once before the first scene paints.
// `?input=touch` / `?input=keyboard` forces the mode (including in production).
// Otherwise a saved run keeps its mode; otherwise `(pointer: coarse)` means touch.
// Viewport width does not choose the mode.

/** @returns {'keyboard' | 'touch' | null} */
export function readForcedInputMode() {
  const value = new URLSearchParams(location.search).get('input');
  if (value === 'touch' || value === 'keyboard') return value;
  return null;
}

/** Primary pointer: coarse means touch. A touchscreen laptop with a mouse stays keyboard. */
export function detectInputMode() {
  return matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard';
}

/**
 * Resolve the mode for this page load.
 * Forced query wins, then a saved snapshot, then detection.
 * @param {'keyboard' | 'touch' | null | undefined} savedMode
 * @returns {'keyboard' | 'touch'}
 */
export function chooseInputMode(savedMode) {
  const forced = readForcedInputMode();
  if (forced) return forced;
  if (savedMode === 'touch' || savedMode === 'keyboard') return savedMode;
  return detectInputMode();
}

/** Toggle `input-touch` on <html> so CSS can scope phone rules. */
export function applyInputClass(mode) {
  const isTouch = mode === 'touch';
  document.documentElement.classList.toggle('input-touch', isTouch);
  if (isTouch) syncVisualViewport();
}

let viewportBound = false;

/** Keep `--vvh` synced to the visual viewport so mobile URL bars and soft keyboards never cover the UI. */
function syncVisualViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const update = () => {
    const root = document.documentElement;
    root.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    root.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
    const keyboardOpen = window.innerHeight - vv.height > 80;
    root.classList.toggle('keyboard-open', keyboardOpen);
    keepFocusedFieldVisible();
  };
  update();
  if (viewportBound) return;
  viewportBound = true;
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  window.addEventListener('orientationchange', update);
  document.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLElement && event.target.matches('input, textarea, select')) {
      requestAnimationFrame(() => keepFocusedFieldVisible());
    }
  });
}

function keepFocusedFieldVisible() {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !active.matches('input, textarea, select')) return;
  active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
