// Ranked Horizontal Bars view: "Weaknesses First" (default) or "By Cluster".
// Includes Personal Best gold tick, grade badge, trend chip, non-color-only badge,
// Combat Readiness extension bar, and direct "Train This ->" action.

import { STAT_CLUSTERS, STAT_CLUSTER_ORDER } from '../../../shared/stat-catalog.js';
import { el } from '../../scene-kit.js';
import { statusBadgeFor } from './radar-chart.js';

function trendChip(dir, delta) {
  const num = Number(delta) || 0;
  if (dir === 'up') return { text: `↑ +${Math.abs(num).toFixed(1).replace(/\.0$/, '')}`, cls: 'is-up' };
  if (dir === 'down') return { text: `↓ -${Math.abs(num).toFixed(1).replace(/\.0$/, '')}`, cls: 'is-down' };
  return { text: '→ 0', cls: 'is-flat' };
}

export function renderRankedBars({
  stats = [],
  readinessScores = {},
  mode = 'raw',
  nextRankBenchmark = null,
  sortMode = 'weakness', // 'weakness' | 'cluster'
  selectedKey = null,
  onSortChange,
  onSelect,
  onTrain,
} = {}) {
  const wrap = el('div', 'stat-bars-wrap');
  const calibrated = stats.filter((s) => s.is_calibrated && Number.isFinite(Number(s.current_score)));

  if (!calibrated.length) {
    wrap.append(el('p', 'stat-empty', 'No calibrated stats yet. Complete a stage to populate your ledger.'));
    return wrap;
  }

  const controls = el('div', 'stat-bars-controls');
  for (const opt of [
    { id: 'weakness', label: 'Weaknesses First' },
    { id: 'cluster', label: 'By Cluster' },
  ]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `stat-pill-btn${sortMode === opt.id ? ' is-active' : ''}`;
    btn.textContent = opt.label;
    btn.addEventListener('click', () => onSortChange?.(opt.id));
    controls.append(btn);
  }
  wrap.append(controls);

  const meanScore =
    calibrated.reduce((sum, s) => sum + Number(s.current_score), 0) / calibrated.length;
  const lowestTwoKeys = new Set(
    [...calibrated]
      .sort((a, b) => Number(a.current_score) - Number(b.current_score))
      .slice(0, 2)
      .map((s) => s.stat_key),
  );

  function buildRow(stat) {
    const rawScore = Number(stat.current_score);
    const readyScore = Number(readinessScores[stat.stat_key] ?? rawScore);
    const pbScore = Number(stat.personal_best_score ?? rawScore);
    const badge = statusBadgeFor(rawScore, meanScore, nextRankBenchmark);
    const trend = trendChip(stat.trend_direction, stat.trend_delta);
    const showTrain = badge.cls === 'is-weak' || lowestTwoKeys.has(stat.stat_key);

    const row = el(
      'div',
      `stat-bar-row ${badge.cls}${selectedKey === stat.stat_key ? ' is-selected' : ''}`,
    );
    row.setAttribute('role', 'button');
    row.tabIndex = 0;

    const head = el('div', 'stat-bar-head');
    head.innerHTML = `<span class="stat-bar-badge ${badge.cls}" title="${badge.label}">${badge.glyph}</span>
      <span class="stat-bar-name">${stat.display_label}</span>
      <span class="stat-bar-alias quiet">· ${stat.guild_alias}</span>`;

    const trackWrap = el('div', 'stat-bar-track');
    const fill = el('div', `stat-bar-fill ${badge.cls}`);
    fill.style.width = `${Math.max(0, Math.min(100, rawScore))}%`;
    trackWrap.append(fill);

    if (mode === 'readiness' && readyScore > rawScore) {
      const ext = el('div', 'stat-bar-ext');
      ext.style.left = `${Math.max(0, Math.min(100, rawScore))}%`;
      ext.style.width = `${Math.max(0, Math.min(100 - rawScore, readyScore - rawScore))}%`;
      trackWrap.append(ext);
    }

    if (Number.isFinite(Number(nextRankBenchmark))) {
      const bench = el('span', 'stat-bar-bench');
      bench.style.left = `${Math.max(0, Math.min(100, Number(nextRankBenchmark)))}%`;
      bench.title = `Next rank target: ${nextRankBenchmark}`;
      trackWrap.append(bench);
    }

    const pbTick = el('span', 'stat-bar-pb');
    pbTick.style.left = `${Math.max(0, Math.min(100, pbScore))}%`;
    pbTick.title = `Personal Best: ${Math.round(pbScore)}`;
    trackWrap.append(pbTick);

    const tail = el('div', 'stat-bar-tail');
    const scoreShown = mode === 'readiness' ? Math.round(readyScore) : Math.round(rawScore);
    tail.innerHTML = `<b class="numerals stat-bar-score">${scoreShown}</b>
      <span class="stat-grade">${stat.letter_grade || '—'}</span>
      <span class="stat-trend ${trend.cls}">${trend.text}</span>`;

    if (showTrain && onTrain) {
      const trainBtn = document.createElement('button');
      trainBtn.type = 'button';
      trainBtn.className = 'stat-train-btn';
      trainBtn.textContent = 'Train This →';
      trainBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        onTrain(stat.stat_key);
      });
      tail.append(trainBtn);
    }

    row.append(head, trackWrap, tail);
    row.addEventListener('click', () => onSelect?.(stat.stat_key));
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect?.(stat.stat_key);
      }
    });
    return row;
  }

  if (sortMode === 'cluster') {
    for (const clusterKey of STAT_CLUSTER_ORDER) {
      const group = calibrated.filter((s) => s.cluster === clusterKey);
      if (!group.length) continue;
      const section = el('div', 'stat-cluster-group');
      section.append(el('h4', 'small-caps quiet stat-cluster-head', STAT_CLUSTERS[clusterKey] || clusterKey));
      for (const s of group) section.append(buildRow(s));
      wrap.append(section);
    }
  } else {
    const sorted = [...calibrated].sort((a, b) => Number(a.current_score) - Number(b.current_score));
    const list = el('div', 'stat-bar-list');
    for (const s of sorted) list.append(buildRow(s));
    wrap.append(list);
  }

  return wrap;
}
