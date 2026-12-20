import { maze as mazeCopy } from '../copy.js';
import { afterPaint, createLifecycle, el, failWith, flinch, readPages, startCountdown } from '../scene-kit.js';
import { randInt } from '../util.js';
import { wordOfLength } from '../words.js';
import { createMazeBackdrop } from '../maze-backdrop.js';
import { startMazeScreams } from '../audio.js';

export const kind = 'challenge';

const LENGTHS = [5, 6, 7, 8, 9, 10, 11, 12];

let lc = null;
let screams = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx, mazeCopy(ctx.difficulty.maze, ctx.inputMode));
}

async function run(root, ctx, copy) {
  const cfg = ctx.difficulty.maze;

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

  const arena = el('div', 'maze-arena');
  const timer = el('div', 'maze-timer quiet');
  const tally = el('div', 'maze-tally quiet');
  const word = el('div', 'maze-word');
  const row = el('div', 'maze-numbers');
  for (const length of LENGTHS) {
    const button = el('button', 'maze-number', String(length));
    button.type = 'button';
    button.dataset.value = String(length);
    row.append(button);
  }
  arena.append(timer, tally, word, row);
  root.append(arena);
  createMazeBackdrop(arena, lc); // the faint outline of forking passages
  screams = startMazeScreams(); // a woman, far off, now and then

  let answer = 0;
  let solved = 0;
  let wrongCount = 0;
  let over = false;
  let wordShownAt = performance.now();
  const timePerWord = [];
  const seen = new Set();
  ctx.telemetry?.startStage('maze');

  const nextWord = () => {
    let length = answer;
    while (length === answer) length = randInt(5, 12);
    answer = length;
    const text = wordOfLength(length, seen);
    seen.add(text);
    word.textContent = text;
    tally.textContent = `${solved} of ${cfg.words}`;
    afterPaint(lc, () => {
      wordShownAt = performance.now();
    });
  };
  nextWord();

  const startedAt = performance.now();
  ctx.recordMetric?.('maze', { targetWords: cfg.words, limitMs: cfg.seconds * 1000 });

  const buildSummary = (heartsRemaining) => ({
    time_per_word_ms: timePerWord,
    correct_count: solved,
    wrong_count: wrongCount,
    target_words: cfg.words,
    total_time_ms: Math.round(performance.now() - startedAt),
    limit_ms: cfg.seconds * 1000,
    hearts_remaining: heartsRemaining,
  });

  // Time is up: every unfinished word costs a heart. With hearts left you walk on, bruised.
  const countdown = startCountdown(lc, cfg.seconds, timer, () => {
    over = true;
    ctx.recordMetric?.('maze', {
      solved,
      elapsedMs: Math.round(performance.now() - startedAt),
    });
    const missing = cfg.words - solved;
    const left = ctx.damage(missing, { defer: true });
    ctx.telemetry?.endStage(left > 0, buildSummary(left));
    if (left === 0) {
      failWith(root, lc, copy.death, () => ctx.die());
    } else {
      failWith(root, lc, copy.short(missing), () => ctx.clear(solved / cfg.words), 2600, 'note-line');
    }
  });
  ctx.onFocusPotion?.((sec) => countdown.add(sec));

  lc.on(row, 'pointerdown', (event) => {
    if (over || !event.isPrimary || event.button !== 0) return;
    const button = event.target.closest('.maze-number');
    if (!button) return;
    if (ctx.inputMode === 'touch') event.preventDefault();
    ctx.telemetry?.noteInputDevice(ctx.inputMode === 'touch' ? 'touch' : 'mouse');

    const selected = Number(button.dataset.value);
    const elapsedMs = Math.max(0, Math.round(performance.now() - wordShownAt));
    if (selected !== answer) {
      wrongCount += 1;
      ctx.telemetry?.recordEvent({
        word_length: answer,
        selected_length: selected,
        elapsed_ms: elapsedMs,
        correct: false,
      });
      ctx.recordMetric?.('maze', { inc_wrongClicks: 1 });
      flinch(button);
      flinch(word);
      countdown.shave(5); // a wrong length costs five seconds
      timer.classList.remove('is-penalty');
      void timer.getBoundingClientRect();
      timer.classList.add('is-penalty'); // the number flashes red as the seconds fall away
      return;
    }

    timePerWord.push(elapsedMs);
    ctx.telemetry?.recordEvent({
      word_length: answer,
      selected_length: selected,
      elapsed_ms: elapsedMs,
      correct: true,
    });
    solved += 1;
    if (solved >= cfg.words) {
      over = true;
      countdown.stop();
      ctx.telemetry?.endStage(true, buildSummary(ctx.health));
      ctx.recordMetric?.('maze', {
        solved,
        elapsedMs: Math.round(performance.now() - startedAt),
      });
      tally.textContent = `${solved} of ${cfg.words}`;
      lc.wait(700).then(() => ctx.clear());
      return;
    }
    nextWord();
  });
}

export function unmount() {
  screams?.stop();
  screams = null;
  lc?.dispose();
  lc = null;
}
