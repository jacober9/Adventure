// Full-screen shell: the stage that scenes live in, and the smoke veil between them.

const stage = document.getElementById('stage');
const veil = document.getElementById('veil');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Veil timings come from CSS so prefers-reduced-motion shortens them in one place.
function cssMs(name) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (raw.endsWith('ms')) return parseFloat(raw);
  if (raw.endsWith('s')) return parseFloat(raw) * 1000;
  return 0;
}

let queue = Promise.resolve();

/**
 * Cover the screen in smoke, run `swap` while nothing is visible, then clear the smoke.
 * Calls are queued so two transitions never overlap.
 */
export function smokeTransition(swap) {
  const run = async () => {
    veil.classList.add('is-in');
    try {
      await sleep(cssMs('--veil-in'));
      await swap?.();
      await sleep(cssMs('--veil-hold'));
    } finally {
      // Never leave the player stuck behind smoke if a scene fails to load.
      veil.classList.remove('is-in');
    }
    await sleep(cssMs('--veil-out'));
  };
  queue = queue.then(run, run);
  return queue;
}

/** Replace whatever is on the stage with a new scene element. */
export function setStage(element) {
  stage.replaceChildren(element);
}

/** Build a scene container. `kind` is 'story' (centered column) or 'challenge' (full viewport). */
export function createScene(kind = 'story', id = '') {
  const el = document.createElement('section');
  el.className = `scene scene-${kind}`;
  if (id) el.dataset.scene = id;
  return el;
}

export { stage, sleep };
