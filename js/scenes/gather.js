import { gather as gatherCopy } from '../copy.js';
import { createLifecycle, el, failWith, flinch, readPages, startCountdown } from '../scene-kit.js';
import { rand, shuffle } from '../util.js';
import { createMiasmaBackdrop } from '../miasma-backdrop.js';

export const kind = 'challenge';

const COLUMNS = 5;
const ROWS = 4;

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx, gatherCopy(ctx.difficulty.gather, ctx.inputMode));
}

/** 20 positions, one per cell of a grid, nudged so the cave looks scattered without colliding. */
function scatter(arena, isTouch) {
  const portrait = arena.clientWidth < arena.clientHeight;
  const cols = isTouch && portrait ? ROWS : COLUMNS;
  const rows = isTouch && portrait ? COLUMNS : ROWS;
  const xMin = isTouch ? 10 : 8;
  const xSpan = isTouch ? 80 : 84;
  const yMin = isTouch ? (portrait ? 13 : 16) : 12;
  const ySpan = isTouch ? (portrait ? 60 : 54) : 62;
  const jitter = isTouch ? (portrait ? 0.14 : 0.18) : 0.3;

  const cells = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const cellW = xSpan / cols;
      const cellH = ySpan / rows;
      cells.push({
        x: xMin + cellW * (col + 0.5) + rand(-jitter, jitter) * cellW,
        y: yMin + cellH * (row + 0.5) + rand(-jitter, jitter) * cellH,
      });
    }
  }
  return shuffle(cells);
}

async function run(root, ctx, copy) {
  const cfg = ctx.difficulty.gather;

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

  const arena = el('div', 'gather-arena');
  const timer = el('div', 'gather-timer quiet');
  const tally = el('div', 'gather-tally quiet');
  const target = el('div', 'gather-target red-script huge');
  const buttons = Array.from({ length: 20 }, (_, index) => {
    const button = el('button', 'gather-number', String(index + 1));
    button.type = 'button';
    button.dataset.value = String(index + 1);
    return button;
  });
  arena.append(timer, tally, ...buttons, target);
  root.append(arena);
  createMiasmaBackdrop(arena, lc); // the pond's poison drifting across the scene

  let wanted = 0;
  let found = 0;
  let over = false;

  const isTouch = ctx.inputMode === 'touch';

  const reshuffle = () => {
    const spots = scatter(arena, isTouch);
    buttons.forEach((button, index) => {
      button.style.left = `${spots[index].x}%`;
      button.style.top = `${spots[index].y}%`;
    });
  };

  const chooseTarget = () => {
    let next = wanted;
    while (next === wanted) next = 1 + Math.floor(Math.random() * 20);
    wanted = next;
    target.textContent = String(wanted);
    tally.textContent = `${found} of ${cfg.count}`;
  };

  reshuffle();
  chooseTarget();

  const startedAt = performance.now();
  ctx.recordMetric?.('gather', { targetCount: cfg.count, limitMs: cfg.seconds * 1000 });

  // Time is up: every number short costs a heart. With hearts left you walk on, bruised.
  const countdown = startCountdown(lc, cfg.seconds, timer, () => {
    over = true;
    ctx.recordMetric?.('gather', {
      found,
      elapsedMs: Math.round(performance.now() - startedAt),
    });
    const missing = cfg.count - found;
    const left = ctx.damage(missing, { defer: true });
    if (left === 0) {
      failWith(root, lc, copy.death, () => ctx.die());
    } else {
      failWith(root, lc, copy.short(missing), () => ctx.clear(found / cfg.count), 2600, 'note-line');
    }
  });
  ctx.onFocusPotion?.((sec) => countdown.add(sec));

  lc.on(arena, 'pointerdown', (event) => {
    if (over || !event.isPrimary || event.button !== 0) return;
    const button = event.target.closest('.gather-number');
    if (!button) return;
    if (isTouch) event.preventDefault();

    if (Number(button.dataset.value) !== wanted) {
      ctx.recordMetric?.('gather', { inc_wrongClicks: 1 });
      flinch(button); // a wrong click does not count
      return;
    }

    found += 1;
    if (found >= cfg.count) {
      over = true;
      countdown.stop();
      ctx.recordMetric?.('gather', {
        found,
        elapsedMs: Math.round(performance.now() - startedAt),
      });
      tally.textContent = `${found} of ${cfg.count}`;
      lc.wait(700).then(() => ctx.clear());
      return;
    }
    reshuffle();
    chooseTarget();
  });
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
