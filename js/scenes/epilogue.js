import { epilogue } from '../copy.js';
import { markPendingSignup, reportHardClear } from '../game.js';
import { createLifecycle, el, readPages } from '../scene-kit.js';

export const kind = 'story';

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx);
}

async function run(root, ctx) {
  await ctx.ready;

  // Hard clear: record it, then open the ledger hub.
  if (ctx.difficultyName === 'hard') {
    await readPages(root, lc, epilogue.hard.pages, { cta: 'Continue' });
    if (lc.disposed) return;

    const hold = el('div', 'story');
    try {
      await reportHardClear();
      hold.append(el('p', 'quiet', epilogue.hard.hold));
      const open = el('button', 'link-button', epilogue.hard.openLedger);
      open.type = 'button';
      const actions = el('p', 'page-actions');
      actions.append(open);
      hold.append(actions);
      root.append(hold);
      open.focus({ preventScroll: true });

      await new Promise((resolve) => {
        lc.on(open, 'click', () => resolve());
        lc.on(window, 'keydown', (event) => {
          if (event.key === 'Enter' && !event.repeat) {
            event.preventDefault();
            resolve();
          }
        });
      });
      if (!lc.disposed) ctx.go('ledger');
    } catch {
      hold.append(el('p', 'ledger-error', epilogue.hard.error));
      root.append(hold);
    }
    return;
  }

  markPendingSignup();
  await readPages(root, lc, epilogue.pages, { cta: 'Open the ledger' });
  ctx.next();
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
