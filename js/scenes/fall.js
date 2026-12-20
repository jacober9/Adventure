import { fall as fallCopy } from '../copy.js';
import { createLifecycle, el, failWith, readPages } from '../scene-kit.js';
import { createFallBackdrop } from '../fall-backdrop.js';

export const kind = 'challenge';

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx, fallCopy(ctx.difficulty.fall, ctx.inputMode));
}

async function run(root, ctx, copy) {
  const cfg = ctx.difficulty.fall;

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

  const arena = el('div', 'fall-arena');
  const countdown = el('div', 'fall-count huge', '100');
  const delta = el('p', 'fall-delta');
  const speed = el('div', 'fall-speed');
  const speedValue = el('span', 'fall-speed-value huge');
  speed.append(speedValue, el('span', 'fall-speed-unit small-caps quiet', 'ft/s'));
  const pips = el('div', 'fall-pips');
  const pipEls = Array.from({ length: cfg.branches }, () => el('span', 'fall-pip'));
  pips.append(...pipEls);
  const middle = el('div', 'fall-middle');
  middle.append(countdown, delta);
  // Keyboard shows "Spacebar"; touch uses the Grab button in the control band instead.
  if (ctx.inputMode !== 'touch') {
    middle.append(el('p', 'fall-note quiet', 'Spacebar'));
  }
  arena.append(middle, speed, pips);
  root.append(arena);

  let velocity = cfg.startSpeed;
  // The wall rushes past at the player's fall speed: it speeds up and slows down with it.
  createFallBackdrop(arena, lc, () => velocity, 0);
  const paintSpeed = () => {
    speedValue.textContent = String(Math.round(velocity));
    speed.classList.toggle('is-deadly', velocity > cfg.safeSpeed);
  };
  paintSpeed();

  let active = null; // the branch currently counting down
  const branchDeltas = [];
  let branchesHit = 0;
  let missedBranches = 0;
  ctx.telemetry?.startStage('fall');

  lc.on(window, 'keydown', (event) => {
    if (event.code !== 'Space') return;
    event.preventDefault();
    if (event.repeat) return;
    ctx.telemetry?.noteInputDevice('keyboard');
    active?.press(performance.now());
  });

  if (ctx.inputMode === 'touch') {
    const grab = el('button', 'touch-grab', 'Grab');
    grab.type = 'button';
    arena.append(grab);
    const unpress = () => grab.classList.remove('is-pressed');
    // pointerdown only — a click handler would count the same tap twice.
    lc.on(grab, 'pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      ctx.telemetry?.noteInputDevice('touch');
      grab.classList.add('is-pressed');
      active?.press(performance.now());
    });
    lc.on(grab, 'pointerup', unpress);
    lc.on(grab, 'pointercancel', unpress);
    lc.on(grab, 'pointerleave', unpress);
  }

  /** One branch: the number runs 100 -> 0. Resolves with how much speed changed. */
  function branch() {
    return new Promise((resolve) => {
      let startedAt = 0;
      let alarm = null;
      let loop = null;

      const settle = (change, label, missed) => {
        if (!active) return;
        active = null;
        lc.clearTimeout(alarm);
        lc.cancelFrame(loop);
        countdown.classList.toggle('is-missed', missed);
        resolve({ change, label, missed });
      };

      const paint = () => {
        const left = Math.max(0, 100 * (1 - (performance.now() - startedAt) / cfg.countdownMs));
        countdown.textContent = String(Math.round(left));
        loop = lc.frame(paint);
      };

      // Start the clock on the frame where the number first shows.
      lc.frame(() => {
        startedAt = performance.now();
        countdown.classList.remove('is-missed');
        countdown.textContent = '100';
        active = {
          press: (now) => {
            const left = 100 * (1 - (now - startedAt) / cfg.countdownMs);
            if (left <= 0) {
              settle(cfg.missPenalty, `+${cfg.missPenalty}`, true);
              return;
            }
            countdown.textContent = String(Math.round(left));
            const brake = cfg.bestBrake * (1 - left / 100);
            settle(-brake, `−${Math.round(brake)}`, false);
          },
        };
        alarm = lc.timeout(() => {
          countdown.textContent = '0';
          settle(cfg.missPenalty, `+${cfg.missPenalty}`, true);
        }, cfg.countdownMs);
        loop = lc.frame(paint);
      });
    });
  }

  await lc.wait(900);

  for (let index = 0; index < cfg.branches; index += 1) {
    const velocityBefore = velocity;
    const { change, label, missed } = await branch();
    const deltaVal = missed ? 100 : Math.max(0, Math.round(Number(countdown.textContent) || 0));
    branchDeltas.push(deltaVal);
    if (missed) missedBranches += 1;
    else branchesHit += 1;
    ctx.recordMetric?.('fall', {
      inc_branches: 1,
      inc_caught: missed ? 0 : 1,
      error: missed ? undefined : deltaVal,
      safeSpeed: cfg.safeSpeed,
    });
    velocity = Math.max(0, velocity + change);
    ctx.telemetry?.recordEvent({
      countdown_at_press: missed ? 0 : deltaVal,
      delta_from_zero: deltaVal,
      velocity_before: Math.round(velocityBefore),
      velocity_after: Math.round(velocity),
      missed,
    });
    paintSpeed();
    pipEls[index].classList.add(missed ? 'is-missed' : 'is-held');
    delta.textContent = label;
    delta.classList.toggle('is-missed', missed);
    delta.classList.remove('is-shown');
    void delta.getBoundingClientRect();
    delta.classList.add('is-shown');
    await lc.wait(1000);
  }

  // Judge the speed the player is shown, so 30 on the screen never costs a heart.
  const landing = Math.round(velocity);
  ctx.recordMetric?.('fall', { landingSpeed: landing, safeSpeed: cfg.safeSpeed });
  let cost = 0;
  if (landing > cfg.severeSpeed) cost = 2;
  else if (landing > cfg.safeSpeed) cost = 1;

  const summary = {
    branch_deltas_from_zero: branchDeltas,
    branches_hit: branchesHit,
    missed_branches: missedBranches,
    final_velocity_fps: landing,
    safe_speed_fps: cfg.safeSpeed,
  };

  if (cost === 0) {
    ctx.telemetry?.endStage(true, { ...summary, hearts_remaining: ctx.health });
    failWith(root, lc, copy.survived(landing), () => ctx.clear(), 2000, 'note-line');
    return;
  }

  const left = ctx.damage(cost, { defer: true });
  ctx.telemetry?.endStage(left > 0, { ...summary, hearts_remaining: left });
  if (left === 0) {
    failWith(root, lc, copy.death(landing), () => ctx.die());
  } else {
    failWith(root, lc, copy.hurt(landing, cost), () => ctx.clear(), 2400, 'note-line');
  }
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
