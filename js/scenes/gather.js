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
  run(root, ctx, gatherCopy(ctx.difficulty.gather));
}

/** 20 positions, one per cell of a 5x4 grid, each nudged so the cave looks scattered. */
function scatter() {
  const cells = [];
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLUMNS; col += 1) {
      const cellW = 84 / COLUMNS;
      const cellH = 62 / ROWS;
      cells.push({
        x: 8 + cellW * (col + 0.5) + rand(-0.3, 0.3) * cellW,
        y: 12 + cellH * (row + 0.5) + rand(-0.3, 0.3) * cellH,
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

  const reshuffle = () => {
    const spots = scatter();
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

  // Time is up: every number short costs a heart. With hearts left you walk on, bruised.
  const countdown = startCountdown(lc, cfg.seconds, timer, () => {
    over = true;
    const missing = cfg.count - found;
    const left = ctx.damage(missing, { defer: true });
    if (left === 0) {
      failWith(root, lc, copy.death, () => ctx.die());
    } else {
      failWith(root, lc, copy.short(missing), () => ctx.clear(found / cfg.count), 2600, 'note-line');
    }
  });

  lc.on(arena, 'pointerdown', (event) => {
    if (over || event.button !== 0) return;
    const button = event.target.closest('.gather-number');
    if (!button) return;

    if (Number(button.dataset.value) !== wanted) {
      flinch(button); // a wrong click does not count
      return;
    }

    found += 1;
    if (found >= cfg.count) {
      over = true;
      countdown.stop();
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
