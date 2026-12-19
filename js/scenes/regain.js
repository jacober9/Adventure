import { regain as regainCopy } from '../copy.js';
import { createLifecycle, el, failWith, readPages } from '../scene-kit.js';
import { createRegainBackdrop } from '../regain-backdrop.js';
import { startWitchLaughter } from '../audio.js';
import { shuffle } from '../util.js';
import { pickWords } from '../words.js';

export const kind = 'challenge';

let lc = null;
let laughter = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx, regainCopy(ctx.difficulty.regain, ctx.inputMode));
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
  createRegainBackdrop(arena, lc); // swirling murky darkness pulling inward
  laughter = startWitchLaughter(); // her laughter, somewhere behind you, now and then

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
      const local = new AbortController(); // this round's clicks only
      lc.signal.addEventListener('abort', () => local.abort(), { once: true });
      // Use click rather than pointerdown so touch-scrolling the grid never triggers a wrong pick.
      grid.addEventListener(
        'click',
        (event) => {
          const button = event.target.closest('.regain-choice');
          if (!button || found >= count) return;
          if (button.classList.contains('is-found') || button.classList.contains('is-wrong')) return;

          if (targetSet.has(button.textContent)) {
            button.classList.add('is-found');
            ctx.recordMetric?.('regain', { inc_correctPicks: 1 });
            found += 1;
            prompt.textContent = `Select the ${count} you memorized: ${found} of ${count}`;
            if (found === count) {
              local.abort();
              resolve(true);
            }
            return;
          }

          // A wrong word costs a heart. The round carries on, unless that was your last heart.
          button.classList.add('is-wrong');
          ctx.recordMetric?.('regain', { inc_wrongPicks: 1 });
          const left = ctx.damage(1, { defer: true });
          if (left === 0) {
            grid.classList.add('is-locked');
            local.abort();
            resolve(false);
            return;
          }
          root.classList.remove('is-struck');
          void root.getBoundingClientRect();
          root.classList.add('is-struck');
        },
        { signal: local.signal },
      );
    });

    ctx.recordMetric?.('regain', {
      inc_rounds: 1,
      inc_cleared: cleared ? 1 : 0,
    });
    if (!cleared) {
      laughter?.stop();
      failWith(root, lc, copy.death, () => ctx.die());
      return;
    }
    await lc.wait(800);
  }

  // Your eyes begin to clear.
  laughter?.stop();
  arena.remove();
  if (ctx.questId === 'witch' && !ctx.isRankExam) {
    await readPages(root, lc, [{ paragraphs: copy.outro }], { cta: 'Continue' });
  }
  ctx.clear();
}

export function unmount() {
  laughter?.stop();
  laughter = null;
  lc?.dispose();
  lc = null;
}
