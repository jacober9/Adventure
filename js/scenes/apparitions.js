import { apparitions as apparitionsCopy } from '../copy.js';
import { createLifecycle, el, failWith, readPages } from '../scene-kit.js';
import { shuffle } from '../util.js';
import { pickWords } from '../words.js';

export const kind = 'challenge';

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx, apparitionsCopy(ctx.difficulty.apparitions));
}

async function run(root, ctx, copy) {
  const cfg = ctx.difficulty.apparitions;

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

  const arena = el('div', 'ghost-arena');
  const roundLabel = el('div', 'ghost-round quiet');
  const column = el('div', 'ghost-column');
  const hold = el('div', 'hold');
  hold.append(el('span', 'hold-bar'));
  arena.append(roundLabel, column, hold);
  root.append(arena);

  const used = new Set();

  await lc.wait(700);

  for (let round = 1; round <= cfg.rounds; round += 1) {
    roundLabel.textContent = `${round} of ${cfg.rounds}`;
    const words = pickWords(cfg.words, { maxLength: 8, exclude: used });
    words.forEach((word) => used.add(word));

    // 1. The apparitions wisp into existence, in order, top to bottom.
    column.replaceChildren(
      ...words.map((word, index) => {
        const item = el('div', 'ghost-word');
        item.textContent = word;
        item.style.setProperty('--appear', `${index * 90}ms`);
        return item;
      }),
    );
    column.className = 'ghost-column is-showing';
    hold.style.setProperty('--hold', `${cfg.showMs}ms`);
    hold.classList.remove('is-running');
    void hold.getBoundingClientRect();
    hold.classList.add('is-running');
    await lc.wait(cfg.showMs);

    // 2. They vanish.
    hold.classList.remove('is-running');
    column.className = 'ghost-column is-vanishing';
    await lc.wait(1100);
    column.replaceChildren();
    await lc.wait(500);

    // 3. They return in a different order. Click them as they first stood.
    let mixed = shuffle(words);
    if (mixed.every((word, index) => word === words[index])) mixed = shuffle(words);
    column.replaceChildren(
      ...mixed.map((word) => {
        const button = el('button', 'ghost-word ghost-choice');
        button.type = 'button';
        button.textContent = word;
        return button;
      }),
    );
    column.className = 'ghost-column is-returning';

    const cleared = await new Promise((resolve) => {
      let next = 0;
      lc.on(column, 'pointerdown', (event) => {
        if (event.button !== 0) return;
        const button = event.target.closest('.ghost-choice');
        if (!button || button.classList.contains('is-found') || next >= words.length) return;

        if (button.textContent === words[next]) {
          button.classList.add('is-found');
          next += 1;
          if (next === words.length) resolve(true);
        } else {
          button.classList.add('is-wrong');
          column.classList.add('is-locked');
          resolve(false);
        }
      });
    });

    if (!cleared) {
      failWith(root, lc, copy.death, () => ctx.die());
      return;
    }
    await lc.wait(900);
  }

  ctx.clear();
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
