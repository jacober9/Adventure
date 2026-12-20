// Cross-quest Meta Stats strip (Consistency, Growth Rate, Grit, Clutch Rating)
// and global Deaths-by-Stage horizontal bottleneck chart.

import { el } from '../../scene-kit.js';

function metaCard(label, value, subtitle) {
  const card = el('div', 'stat-meta-card');
  card.innerHTML = `
    <span class="small-caps quiet stat-meta-label">${label}</span>
    <strong class="numerals stat-meta-value">${value}</strong>
    <span class="stat-meta-sub quiet">${subtitle}</span>
  `;
  return card;
}

export function renderMetaView({ meta = {}, deathsByStage = [] } = {}) {
  const wrap = el('div', 'stat-meta-wrap');

  const grid = el('div', 'stat-meta-grid');
  const growth = Number(meta.growth_rate) || 0;
  const growthText = growth > 0 ? `+${growth.toFixed(1)}` : growth.toFixed(1);

  grid.append(
    metaCard(
      'Consistency',
      meta.consistency_index !== null && meta.consistency_index !== undefined
        ? Math.round(meta.consistency_index)
        : '—',
      'Low score variance across runs',
    ),
    metaCard(
      'Growth Rate',
      meta.total_attempts > 1 ? growthText : '—',
      'Average shift from early runs',
    ),
    metaCard(
      'Grit',
      Math.round(meta.grit_score ?? 0),
      `${meta.total_deaths ?? 0} falls endured across ${meta.total_attempts ?? 0} runs`,
    ),
    metaCard(
      'Clutch Rating',
      meta.clutch_rating !== null && meta.clutch_rating !== undefined
        ? Math.round(meta.clutch_rating)
        : '—',
      'Final & low-heart moments',
    ),
  );
  wrap.append(grid);

  const deathSection = el('div', 'stat-deaths-section');
  deathSection.append(el('h4', 'small-caps quiet', 'Deaths by Stage (Bottlenecks)'));

  if (!deathsByStage.length) {
    deathSection.append(
      el('p', 'stat-empty', 'No recorded falls yet. Every future defeat is mapped here automatically.'),
    );
  } else {
    const maxDeaths = Math.max(1, ...deathsByStage.map((d) => d.deaths));
    const list = el('div', 'stat-deaths-list');
    for (const d of deathsByStage) {
      const row = el('div', 'stat-death-row');
      const track = el('div', 'stat-death-track');
      const fill = el('div', 'stat-death-fill');
      fill.style.width = `${Math.max(8, Math.round((d.deaths / maxDeaths) * 100))}%`;
      track.append(fill);
      row.append(
        el('span', 'stat-death-label', d.label),
        track,
        el('b', 'numerals stat-death-count', String(d.deaths)),
      );
      list.append(row);
    }
    deathSection.append(list);
  }

  wrap.append(deathSection);
  return wrap;
}
