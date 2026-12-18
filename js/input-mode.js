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
  document.documentElement.classList.toggle('input-touch', mode === 'touch');
}
