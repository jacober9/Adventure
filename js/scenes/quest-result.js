import { getLastRunResult, retryLastRunReport } from '../game.js';
import { createLifecycle, el } from '../scene-kit.js';

export const kind = 'story';
export const hud = false;

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  render(root, ctx);
}

function formatDifficulty(name) {
  if (!name) return '';
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function render(root, ctx) {
  const result = getLastRunResult();
  const wrap = el('div', 'story quest-result');

  if (!result) {
    wrap.append(
      el('h2', 'page-heading small-caps quiet', 'Guild Ledger'),
      el('p', '', 'No recent contract is waiting to be stamped.'),
    );
    const back = el('button', 'link-button', 'Return to the Guild Hall');
    back.type = 'button';
    const actions = el('p', 'page-actions');
    actions.append(back);
    wrap.append(actions);
    root.append(wrap);
    lc.on(back, 'click', () => ctx.go('guild'));
    return;
  }

  const rewards = result.rewards || { xp: 0, gold: 0, guildPoints: 0, drops: [], promotedTo: null };

  const heading = result.isRankExam
    ? rewards.promotedTo
      ? `Rank Promoted — ${rewards.promotedTo}-Rank`
      : 'Rank Trial Completed'
    : result.questTitle;

  wrap.append(el('h2', 'page-heading small-caps quiet', result.isRankExam ? 'Skill Integrity Exam' : formatDifficulty(result.difficultyName)));
  wrap.append(el('h1', 'result-title', heading));

  if (!result.ok) {
    wrap.append(el('p', 'ledger-error', result.error || 'The ledger could not record this clear.'));
    const retry = el('button', 'link-button', 'Retry recording clear');
    retry.type = 'button';
    lc.on(retry, 'click', async () => {
      retry.disabled = true;
      try {
        await retryLastRunReport();
        root.replaceChildren();
        render(root, ctx);
      } catch {
        retry.disabled = false;
      }
    });
    const retryWrap = el('p', 'page-actions');
    retryWrap.append(retry);
    wrap.append(retryWrap);
  }

  const statsRow = el('div', 'result-stats');
  statsRow.append(
    statCard('Gold', `+${rewards.gold}g`),
    statCard('XP', `+${rewards.xp}`),
  );
  if (!result.isRankExam) {
    statsRow.append(statCard('Guild Pts', `+${rewards.guildPoints}`));
  }
  wrap.append(statsRow);

  if (Array.isArray(rewards.drops) && rewards.drops.length > 0) {
    const dropsBlock = el('div', 'result-section');
    dropsBlock.append(el('h3', 'small-caps quiet', 'Materials Recovered'));
    const list = el('ul', 'result-drops');
    for (const drop of rewards.drops) {
      list.append(el('li', '', `<span>${drop.name}</span> <b class="numerals">×${drop.qty}</b>`));
    }
    dropsBlock.append(list);
    wrap.append(dropsBlock);
  }

  if (result.newlyUnlockedExam) {
    wrap.append(
      el(
        'p',
        'result-callout',
        `Your Guild Points are sufficient! Visit the Identify Orb in the hall to undertake the ${result.newlyUnlockedExam.id}-Rank Trial.`,
      ),
    );
  }

  if (result.metrics?.calibrated) {
    const m = result.metrics;
    const cog = el('div', 'result-section');
    cog.append(el('h3', 'small-caps quiet', 'Identify Orb Reading'));
    const grid = el('div', 'result-metrics');
    grid.append(
      miniMetric('Reaction', m.reaction),
      miniMetric('Timing', m.timing),
      miniMetric('Scanning', m.scanning),
      miniMetric('Memory', m.memory),
      miniMetric('Processing', m.processing),
    );
    cog.append(grid);
    wrap.append(cog);
  }

  const button = el('button', 'link-button page-cta', 'Return to the Guild Hall');
  button.type = 'button';
  const actions = el('p', 'page-actions');
  actions.append(button);
  wrap.append(actions);
  root.append(wrap);
  button.focus({ preventScroll: true });

  const proceed = () => ctx.go('guild');
  lc.on(button, 'click', proceed);
  lc.on(window, 'keydown', (event) => {
    if (event.key === 'Enter' && !event.repeat) {
      event.preventDefault();
      proceed();
    }
  });
}

function statCard(label, value) {
  const card = el('div', 'result-stat');
  card.append(el('span', 'result-stat-label small-caps quiet', label));
  card.append(el('strong', 'result-stat-value numerals', value));
  return card;
}

function miniMetric(label, score) {
  const item = el('div', 'result-metric');
  item.append(el('span', 'quiet', label));
  item.append(el('b', 'numerals', String(score)));
  return item;
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
