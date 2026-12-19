import { guildArrival } from '../copy.js';
import { createLifecycle, el, readPages } from '../scene-kit.js';

export const kind = 'story';

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx);
}

async function run(root, ctx) {
  await ctx.ready;
  await readPages(root, lc, guildArrival.pages, {
    cta: (isLast) => (isLast ? 'Go downstairs' : 'Continue'),
    onPage: (page, _index, wrap) => {
      if (page.lootNote) {
        const actions = wrap.querySelector('.page-actions');
        const note = el('p', 'guild-loot-note quiet', page.lootNote);
        if (actions) wrap.insertBefore(note, actions);
        else wrap.append(note);
      }
    },
  });
  if (lc.disposed) return;
  ctx.go('guild');
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
