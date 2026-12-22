import { cliff as cliffCopy } from '../copy.js';
import { createLifecycle, createReactionTimer, el, failWith, readPages } from '../scene-kit.js';
import { pick, randInt } from '../util.js';
import { playGunshot } from '../audio.js';
import { createGunman } from '../gunman-figure.js';
import { mountJoystick } from '../touch/joystick.js';

export const kind = 'challenge';

// The flashing box is where the bullet is coming toward, so press the opposite key:
// top (head) → Space (duck), bottom (feet) → W (jump), left → D (right), right → A (left).
const KEY_FOR = { top: ' ', bottom: 'w', left: 'd', right: 'a' };
// Labels sit on the side you dodge *toward* (opposite the incoming flash).
const KEY_LABEL = { top: 'W', bottom: 'SPACE', left: 'A', right: 'D' };
const DIRECTIONS = Object.keys(KEY_FOR);

// Stick flick → the same keys the keydown path already uses.
const KEY_FROM_FLICK = { up: 'w', down: ' ', left: 'a', right: 'd' };

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  const copy = cliffCopy(ctx.difficulty.cliff, ctx.maxHealth, ctx.inputMode);

  run(root, ctx, copy);
}

async function run(root, ctx, copy) {
  await readPages(
    root,
    lc,
    [
      { heading: copy.heading, paragraphs: copy.story },
      { rules: copy.rules },
    ],
    { cta: (isLast) => (isLast ? 'Begin' : 'Continue') },
  );
  await ctx.ready;

  // The arena: four faint stone boxes and the gunman's line in the middle.
  const arena = el('div', 'cliff-arena');
  const boxes = {};
  for (const direction of DIRECTIONS) {
    const box = el('div', `cliff-box cliff-${direction}`);
    box.append(el('span', 'cliff-key', KEY_LABEL[direction]));
    boxes[direction] = box;
    arena.append(box);
  }
  // The shadow of the gunman stands behind everything else; his flash comes from his raised arm.
  const gunman = createGunman(lc);
  arena.prepend(gunman.root);
  const reactionTimer = createReactionTimer(arena, lc, 'cliff-timer');
  arena.append(el('p', 'cliff-gunman', copy.gunman));
  root.append(arena);

  // A momentary muzzle flash, with the crack of the revolver.
  function muzzleFlash() {
    const { flash } = gunman;
    flash.classList.remove('is-firing');
    void flash.offsetWidth; // restart the animation if shots come close together
    flash.classList.add('is-firing');
    gunman.fire();
    playGunshot();
  }

  let active = null; // the shot waiting for an answer
  const targetWindows = [];
  const reactionTimes = [];
  let correctDirectionCount = 0;
  let hitsTaken = 0;
  let earlyInputs = 0;
  let totalShots = 0;
  ctx.telemetry?.startStage('cliff');

  const calcMedian = (list) => {
    const sorted = [...list].filter((n) => n > 0).sort((a, b) => a - b);
    if (!sorted.length) return null;
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? Math.round(sorted[mid]) : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  };

  const buildSummary = () => ({
    target_windows_ms: targetWindows,
    reaction_times_ms: reactionTimes,
    correct_direction_count: correctDirectionCount,
    hits_taken: hitsTaken,
    total_shots: totalShots,
    early_inputs: earlyInputs,
    median_reaction_ms: calcMedian(reactionTimes),
    hearts_remaining: ctx.health,
  });

  lc.on(window, 'keydown', (event) => {
    if (event.repeat) return;
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase();
    if (!['w', 'a', 'd', ' '].includes(key)) return;
    if (key === ' ') event.preventDefault();
    ctx.telemetry?.noteInputDevice('keyboard');
    if (!active) {
      earlyInputs += 1;
      ctx.telemetry?.recordEvent({ early_input: true, input_key: key });
      return;
    }
    active.press(key, performance.now());
  });

  if (ctx.inputMode === 'touch') {
    mountJoystick(arena, lc, (direction) => {
      const key = KEY_FROM_FLICK[direction];
      ctx.telemetry?.noteInputDevice('touch');
      if (!key) return;
      if (!active) {
        earlyInputs += 1;
        ctx.telemetry?.recordEvent({ early_input: true, input_key: key });
        return;
      }
      active.press(key, performance.now());
    });
  }

  function fire(direction, windowMs) {
    return new Promise((resolve) => {
      const box = boxes[direction];
      let startedAt = 0;
      let alarm = null;

      const settle = (outcome, elapsedMs = null, detail = '') => {
        if (!active) return;
        active = null;
        lc.clearTimeout(alarm);
        reactionTimer.stop(elapsedMs, outcome === 'dodged' ? 'hit' : 'missed', detail);
        box.classList.remove('is-lit');
        const mark = outcome === 'dodged' ? 'is-dodged' : 'is-hit';
        box.classList.add(mark);
        lc.timeout(() => box.classList.remove(mark), 450);
        resolve(outcome);
      };

      // Start the clock on the frame where the box actually lights.
      lc.frame(() => {
        const effectiveWindow = windowMs + (ctx.focusBonusMs || 0);
        box.classList.add('is-lit');
        muzzleFlash();
        startedAt = performance.now();
        reactionTimer.start(startedAt, effectiveWindow);
        targetWindows.push(windowMs);
        totalShots += 1;
        active = {
          press: (key, now) => {
            const elapsed = now - startedAt;
            const wrongKey = key !== KEY_FOR[direction];
            const outcome = !wrongKey && elapsed <= effectiveWindow ? 'dodged' : 'missed';
            if (outcome === 'dodged') {
              correctDirectionCount += 1;
              reactionTimes.push(Math.round(elapsed));
            } else {
              hitsTaken += 1;
            }
            ctx.telemetry?.recordEvent({
              target_window_ms: windowMs,
              direction,
              input_key: key,
              reaction_ms: Math.round(elapsed),
              hit: outcome === 'dodged',
              early_input: false,
            });
            ctx.recordMetric?.('cliff', {
              inc_attempts: 1,
              inc_dodged: outcome === 'dodged' ? 1 : 0,
              reactionMs: outcome === 'dodged' ? elapsed : undefined,
              windowMs: windowMs,
            });
            settle(outcome, elapsed, wrongKey ? 'wrong' : '');
          },
        };
        alarm = lc.timeout(() => {
          hitsTaken += 1;
          ctx.telemetry?.recordEvent({
            target_window_ms: windowMs,
            direction,
            reaction_ms: null,
            hit: false,
            early_input: false,
          });
          ctx.recordMetric?.('cliff', { inc_attempts: 1, windowMs });
          settle('missed', effectiveWindow, 'timeout');
        }, effectiveWindow);
      });
    });
  }

  for (const windowMs of ctx.difficulty.cliff.windows) {
    await lc.wait(randInt(1500, 2000));
    const outcome = await fire(pick(DIRECTIONS), windowMs);

    if (outcome === 'missed') {
      root.classList.remove('is-struck');
      void root.getBoundingClientRect();
      root.classList.add('is-struck');
      const left = ctx.damage(1, { defer: true });
      if (left === 0) {
        ctx.telemetry?.endStage(false, buildSummary());
        failWith(root, lc, copy.death, () => ctx.die());
        return;
      }
    }
  }

  ctx.telemetry?.endStage(true, buildSummary());
  await lc.wait(700);
  ctx.clear();
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
