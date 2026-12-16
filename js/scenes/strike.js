import { strike as strikeCopy } from '../copy.js';
import { afterPaint, createLifecycle, el, failWith, readPages } from '../scene-kit.js';
import { rand, randInt } from '../util.js';

export const kind = 'challenge';

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx, strikeCopy(ctx.difficulty.strike));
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
  const pips = el('div', 'strike-pips');
  const pipEls = cfg.windows.map(() => el('span', 'strike-pip'));
  pips.append(...pipEls);
  arena.append(flash, pips);
  root.append(arena);

  // 'idle' ignores clicks, 'waiting' means a click is too soon, 'lit' is the window.
  let phase = 'idle';
  let litAt = 0;
  let windowMs = 0;
  let alarm = null;
  let onHit = null;
  let over = false;

  const lose = (text) => {
    if (over) return;
    over = true;
    phase = 'idle';
    lc.clearTimeout(alarm);
    flash.classList.remove('is-on');
    failWith(root, lc, text, () => ctx.die());
  };

  lc.on(window, 'pointerdown', (event) => {
    if (over || event.button !== 0) return;
    if (phase === 'waiting') {
      lose(copy.early);
    } else if (phase === 'lit') {
      const late = performance.now() - litAt > windowMs;
      if (late) lose(copy.death);
      else onHit();
    }
  });

  await lc.wait(1000);

  for (let attack = 0; attack < cfg.windows.length; attack += 1) {
    phase = 'waiting';
    await lc.wait(randInt(1300, 2800));
    if (over) return;

    windowMs = cfg.windows[attack];
    const hit = new Promise((resolve) => {
      onHit = () => {
        phase = 'idle';
        lc.clearTimeout(alarm);
        resolve();
      };
    });

    // The clock starts on the frame where the red actually lands.
    await afterPaint(lc, () => {
      litAt = performance.now();
      phase = 'lit';
      flash.classList.add('is-on');
      alarm = lc.timeout(() => lose(copy.death), windowMs);
    });

    await hit;
    flash.classList.remove('is-on');
    pipEls[attack].classList.add('is-struck');
    await lc.wait(900); // clicks during this beat are ignored
  }

  // The witch falls.
  await lc.wait(500);
  arena.remove();

  let motes = null;
  await readPages(root, lc, copy.victory, {
    onPage: (page) => {
      if (page.spirits && !motes) {
        motes = makeMotes(36);
        root.append(motes);
      }
    },
  });
  ctx.clear();
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
