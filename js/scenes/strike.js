import { strike as strikeCopy } from '../copy.js';
import { afterPaint, createLifecycle, createReactionTimer, el, failWith, readPages, showLine } from '../scene-kit.js';
import { rand, randInt } from '../util.js';

export const kind = 'challenge';

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx, strikeCopy(ctx.difficulty.strike, ctx.inputMode));
}

function makeMotes(count) {
  const field = el('div', 'motes');
  for (let i = 0; i < count; i += 1) {
    const mote = el('span', 'mote');
    mote.style.left = `${rand(4, 96)}%`;
    mote.style.setProperty('--size', `${rand(2, 6).toFixed(1)}px`);
    mote.style.setProperty('--dur', `${Math.round(rand(6000, 11000))}ms`);
    mote.style.setProperty('--delay', `${Math.round(rand(0, 6000))}ms`);
    mote.style.setProperty('--sway', `${Math.round(rand(-40, 40))}px`);
    field.append(mote);
  }
  return field;
}

async function run(root, ctx, copy) {
  const cfg = ctx.difficulty.strike;

  await readPages(root, lc, [{ heading: copy.heading, rules: copy.rules }], { cta: 'Begin' });
  await ctx.ready;

  const arena = el('div', 'strike-arena');
  const flash = el('div', 'strike-flash');
  const reactionTimer = createReactionTimer(arena, lc, 'strike-timer');
  const pips = el('div', 'strike-pips');
  const pipEls = cfg.windows.map(() => el('span', 'strike-pip'));
  pips.append(...pipEls);
  arena.append(flash, pips);
  root.append(arena);

  // 'idle' ignores clicks, 'waiting' means a click is too soon, 'lit' is the window.
  let phase = 'idle';
  let litAt = 0;
  let windowMs = 0;
  let attackIndex = 0;
  let alarm = null;
  let settle = null;
  let over = false;
  const strikeTimes = [];
  const windowMsList = [...cfg.windows];
  let hits = 0;
  let missedFlashes = 0;
  let earlyClicks = 0;
  ctx.telemetry?.startStage('strike');

  const buildSummary = (cleared, heartsRemaining) => ({
    window_ms_list: windowMsList,
    strike_times_ms: strikeTimes,
    hits,
    missed_flashes: missedFlashes,
    early_clicks: earlyClicks,
    total_attacks: windowMsList.length,
    cleared,
    hearts_remaining: heartsRemaining,
  });

  lc.on(window, 'pointerdown', (event) => {
    if (over || !event.isPrimary || event.button !== 0 || !settle) return;
    if (event.target?.closest?.('#hud, .dev-skip, .dev-skip-slot')) return;
    if (ctx.inputMode === 'touch') event.preventDefault();
    ctx.telemetry?.noteInputDevice(ctx.inputMode === 'touch' ? 'touch' : 'mouse');
    if (phase === 'waiting') {
      earlyClicks += 1;
      reactionTimer.stop(null, 'early');
      ctx.telemetry?.recordEvent({
        attack_index: attackIndex,
        window_ms: windowMs,
        reaction_ms: null,
        hit: false,
        early_click: true,
      });
      ctx.recordMetric?.('strike', { inc_attempts: 1 });
      settle('early');
    } else if (phase === 'lit') {
      const elapsed = performance.now() - litAt;
      const effectiveWindow = windowMs + (ctx.focusBonusMs || 0);
      const late = elapsed > effectiveWindow;
      reactionTimer.stop(elapsed, late ? 'missed' : 'hit');
      if (late) {
        missedFlashes += 1;
      } else {
        hits += 1;
        strikeTimes.push(Math.round(elapsed));
      }
      ctx.telemetry?.recordEvent({
        attack_index: attackIndex,
        window_ms: windowMs,
        reaction_ms: Math.round(elapsed),
        hit: !late,
        early_click: false,
      });
      ctx.recordMetric?.('strike', {
        inc_attempts: 1,
        inc_hits: late ? 0 : 1,
        reactionMs: late ? undefined : elapsed,
        windowMs,
      });
      settle(late ? 'missed' : 'hit');
    }
  });

  for (let attack = 0; attack < cfg.windows.length; attack += 1) {
    attackIndex = attack;
    windowMs = cfg.windows[attack];
    phase = 'waiting';

    const outcome = await new Promise((resolve) => {
      let waitTimer = null;
      settle = (result) => {
        phase = 'idle';
        lc.clearTimeout(alarm);
        if (waitTimer) lc.clearTimeout(waitTimer);
        flash.classList.remove('is-on');
        settle = null;
        resolve(result);
      };

      const startFlash = () => {
        waitTimer = null;
        if (!settle || over) return;
        // The clock starts on the frame where the red actually lands.
        afterPaint(lc, () => {
          if (!settle) return;
          const effectiveWindow = windowMs + (ctx.focusBonusMs || 0);
          litAt = performance.now();
          phase = 'lit';
          flash.classList.add('is-on');
          reactionTimer.start(litAt, effectiveWindow);
          alarm = lc.timeout(() => {
            missedFlashes += 1;
            reactionTimer.stop(effectiveWindow, 'missed', 'timeout');
            ctx.telemetry?.recordEvent({
              attack_index: attackIndex,
              window_ms: windowMs,
              reaction_ms: null,
              hit: false,
              early_click: false,
            });
            ctx.recordMetric?.('strike', { inc_attempts: 1, windowMs });
            settle?.('missed');
          }, effectiveWindow);
        });
      };

      // Listen through the whole pause. A click now is early, not a free miss.
      // The first attack keeps the old opening beat inside this wait.
      const pauseMs = randInt(1300, 2800) + (attack === 0 ? 1000 : 0);
      waitTimer = lc.timeout(startFlash, pauseMs);
    });

    if (outcome === 'hit') {
      pipEls[attack].classList.add('is-struck');
      await lc.wait(900); // clicks during this beat are ignored
      continue;
    }

    // A missed flash costs one heart. With hearts left, the next flash still comes.
    root.classList.remove('is-struck');
    void root.getBoundingClientRect();
    root.classList.add('is-struck');
    const left = ctx.damage(1, { defer: true });
    if (left === 0) {
      over = true;
      ctx.telemetry?.endStage(false, buildSummary(false, 0));
      failWith(root, lc, copy.death, () => ctx.die(), 5200);
      return;
    }
    await showLine(root, lc, copy.hurt, 2200);
    await lc.wait(500);
  }

  ctx.telemetry?.endStage(true, buildSummary(true, ctx.health));
  // The witch falls.
  await lc.wait(500);
  arena.remove();

  if (ctx.questId === 'witch' && !ctx.isRankExam) {
    let motes = null;
    await readPages(root, lc, copy.victory, {
      onPage: (page) => {
        if (page.spirits && !motes) {
          motes = makeMotes(36);
          root.append(motes);
        }
      },
    });
  }
  ctx.clear();
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
