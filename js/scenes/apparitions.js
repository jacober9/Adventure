import { apparitions as apparitionsCopy } from '../copy.js';
import { afterPaint, createLifecycle, el, failWith, readPages, showLine } from '../scene-kit.js';
import { shuffle } from '../util.js';
import { createFogFigures } from '../fog-figures.js';
import { startCaveWhispers } from '../audio.js';
import { pickWords } from '../words.js';

export const kind = 'challenge';

let lc = null;
let whispers = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx, apparitionsCopy(ctx.difficulty.apparitions, ctx.inputMode));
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
  // Pale shapes forming and fading at the edge of the dark, and the wind that whispers
  // louder as they take shape and falls back to plain wind as they fade.
  whispers = startCaveWhispers();
  createFogFigures(arena, lc, { onPresence: (presence) => whispers?.setPresence(presence) });

  const used = new Set();
  const rounds = cfg.words.length;
  const roundAccuracies = [];
  let totalMistakes = 0;
  let totalWordsRecalled = 0;
  let totalMemorizeMs = 0;
  let totalRecallMs = 0;
  ctx.telemetry?.startStage('apparitions');

  const buildSummary = (heartsRemaining) => ({
    round_accuracies: roundAccuracies,
    total_mistakes: totalMistakes,
    total_words_recalled: totalWordsRecalled,
    memorize_time_ms: totalMemorizeMs,
    recall_time_ms: totalRecallMs,
    hearts_remaining: heartsRemaining,
  });

  /** One attempt at a round: show the words, hide them, let the player click them back in order. */
  async function attempt(wordCount, roundNum) {
    const showMs = cfg.showMsPerWord * wordCount;
    const words = pickWords(wordCount, { maxLength: 8, exclude: used });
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
    const dense = words.length >= 9 ? ' is-dense' : '';
    column.className = `ghost-column is-showing${dense}`;
    hold.style.setProperty('--hold', `${showMs}ms`);
    hold.classList.remove('is-running');
    void hold.getBoundingClientRect();
    hold.classList.add('is-running');
    totalMemorizeMs += showMs;
    await lc.wait(showMs);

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
    column.className = `ghost-column is-returning${dense}`;

    let recallStart = performance.now();
    afterPaint(lc, () => {
      recallStart = performance.now();
    });

    return new Promise((resolve) => {
      const local = new AbortController(); // this attempt's clicks only
      lc.signal.addEventListener('abort', () => local.abort(), { once: true });
      let next = 0;

      // Use click rather than pointerdown so touch-scrolling a tall word list never triggers a wrong pick.
      column.addEventListener(
        'click',
        (event) => {
          const button = event.target.closest('.ghost-choice');
          if (!button || button.classList.contains('is-found') || next >= words.length) return;
          ctx.telemetry?.noteInputDevice(ctx.inputMode === 'touch' ? 'touch' : 'mouse');
          const elapsedMs = Math.max(0, Math.round(performance.now() - recallStart));

          if (button.textContent === words[next]) {
            button.classList.add('is-found');
            ctx.telemetry?.recordEvent({
              round: roundNum,
              expected_pos: next,
              clicked_word: button.textContent,
              elapsed_ms: elapsedMs,
              correct: true,
              memorize_duration_ms: showMs,
            });
            ctx.recordMetric?.('apparitions', { inc_correctPicks: 1 });
            next += 1;
            totalWordsRecalled += 1;
            if (next === words.length) {
              totalRecallMs += elapsedMs;
              roundAccuracies.push(1);
              local.abort();
              resolve(true);
            }
          } else {
            button.classList.add('is-wrong');
            totalMistakes += 1;
            totalRecallMs += elapsedMs;
            roundAccuracies.push(next / Math.max(1, words.length));
            ctx.telemetry?.recordEvent({
              round: roundNum,
              expected_pos: next,
              clicked_word: button.textContent,
              elapsed_ms: elapsedMs,
              correct: false,
              memorize_duration_ms: showMs,
            });
            ctx.recordMetric?.('apparitions', { inc_wrongPicks: 1 });
            column.classList.add('is-locked');
            local.abort();
            resolve(false);
          }
        },
        { signal: local.signal },
      );
    });
  }

  await lc.wait(700);

  let passed = 0;

  for (let round = 1; round <= rounds; round += 1) {
    roundLabel.textContent = `${round} of ${rounds}`;

    const cleared = await attempt(cfg.words[round - 1], round);
    ctx.recordMetric?.('apparitions', {
      inc_rounds: 1,
      inc_cleared: cleared ? 1 : 0,
    });

    if (cleared) {
      passed += 1;
      await lc.wait(900);
      continue;
    }

    // A wrong word means you brushed an apparition: it costs a heart, and you push on.
    const left = ctx.damage(1, { defer: true });
    if (left === 0) {
      ctx.telemetry?.endStage(false, buildSummary(0));
      failWith(root, lc, copy.death, () => ctx.die());
      return;
    }
    root.classList.remove('is-struck');
    void root.getBoundingClientRect();
    root.classList.add('is-struck');
    await showLine(root, lc, copy.hurt, 2200);
    column.replaceChildren();
    await lc.wait(400);
  }

  ctx.telemetry?.endStage(true, buildSummary(ctx.health));
  ctx.clear(passed / rounds);
}

export function unmount() {
  whispers?.stop();
  whispers = null;
  lc?.dispose();
  lc = null;
}
