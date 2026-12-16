import { altar } from '../copy.js';
import { createLifecycle, el, readPages } from '../scene-kit.js';

export const kind = 'story';

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx);
}

async function run(root, ctx) {
  // The one place the witch-green appears: her eyes, over the story.
  const eyes = el('div', 'witch-eyes');
  eyes.append(el('span', 'witch-eye'), el('span', 'witch-eye'));
  root.append(eyes);

  await ctx.ready;

  await readPages(root, lc, altar.pages, {
    onPage: (_page, index) => {
      if (index === 0) lc.timeout(() => eyes.classList.add('is-open'), 1800);
      if (index === 2) eyes.classList.add('is-wide'); // she hurtles toward you
      if (index === 3) eyes.classList.remove('is-wide');
    },
  });

  // A short hold, then the memory trial.
  await lc.wait(1600);
  ctx.next();
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
