import { epilogue } from '../copy.js';
import { markPendingSignup } from '../game.js';
import { createLifecycle, readPages } from '../scene-kit.js';

export const kind = 'story';

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  markPendingSignup();
  run(root, ctx);
}

async function run(root, ctx) {
  await ctx.ready;
  await readPages(root, lc, epilogue.pages, { cta: 'Open the ledger' });
  ctx.next();
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
