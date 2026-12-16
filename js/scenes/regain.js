import { regain as regainCopy } from '../copy.js';
import { createLifecycle, el, failWith, readPages } from '../scene-kit.js';
import { shuffle } from '../util.js';
import { pickWords } from '../words.js';

export const kind = 'challenge';

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx, regainCopy(ctx.difficulty.regain));
}

async function run(root, ctx, copy) {
  const cfg = ctx.difficulty.regain;

  await readPages(root, lc, [{ heading: copy.heading, rules: copy.rules }], { cta: 'Begin' });
  await ctx.ready;

  const arena = el('div', 'regain-arena');
  const label = el('div', 'regain-label quiet');
  const prompt = el('div', 'regain-prompt');
  const grid = el('div', 'regain-grid');
  const hold = el('div', 'hold');
  hold.append(el('span', 'hold-bar'));
  arena.append(label, prompt, grid, hold);
  root.append(arena);

  const usedTargets = new Set();
  await lc.wait(700);

  for (let round = 0; round < cfg.pairs.length; round += 1) {
    const [count, total] = cfg.pairs[round];
    label.textContent = `${round + 1} of ${cfg.pairs.length}`;

    const targets = pickWords(count, { maxLength: 10, exclude: usedTargets });
    targets.forEach((word) => usedTargets.add(word));
    const decoys = pickWords(total - count, { maxLength: 10, exclude: new Set(targets) });

    // 1. Memorize.
    prompt.textContent = 'Memorize';
    grid.className = 'regain-grid is-showing';
    grid.replaceChildren(
      ...targets.map((word, index) => {
        const item = el('div', 'regain-word');
        item.textContent = word;
        item.style.setProperty('--appear', `${index * 60}ms`);
        return item;
      }),
    );
    const showMs = cfg.showMsPerWord * count;
    hold.style.setProperty('--hold', `${showMs}ms`);
    hold.classList.remove('is-running');
    void hold.getBoundingClientRect();
    hold.classList.add('is-running');
    await lc.wait(showMs);

    // 2. Gone.
    hold.classList.remove('is-running');
    grid.className = 'regain-grid is-vanishing';
    prompt.textContent = '';
    await lc.wait(900);
    grid.replaceChildren();
    await lc.wait(400);

    // 3. Pick them out. Order does not matter; the set does.
    const targetSet = new Set(targets);
    prompt.textContent = `Select the ${count} you memorized`;
    grid.className = 'regain-grid is-choosing';
    grid.replaceChildren(
      ...shuffle([...targets, ...decoys]).map((word) => {
        const button = el('button', 'regain-word regain-choice');
        button.type = 'button';
        button.textContent = word;
        return button;
      }),
    );

    const cleared = await new Promise((resolve) => {
      let found = 0;
      lc.on(grid, 'pointerdown', (event) => {
        if (event.button !== 0) return;
        const button = event.target.closest('.regain-choice');
        if (!button || button.classList.contains('is-found') || found >= count) return;

        if (targetSet.has(button.textContent)) {
          button.classList.add('is-found');
          found += 1;
          prompt.textContent = `Select the ${count} you memorized: ${found} of ${count}`;
          if (found === count) resolve(true);
        } else {
          button.classList.add('is-wrong');
          grid.classList.add('is-locked');
          resolve(false);
        }
      });
    });

    if (!cleared) {
      failWith(root, lc, copy.death, () => ctx.die());
      return;
    }
    await lc.wait(800);
  }

  // Your eyes begin to clear.
  arena.remove();
  await readPages(root, lc, [{ paragraphs: copy.outro }], { cta: 'Continue' });
  ctx.clear();
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
