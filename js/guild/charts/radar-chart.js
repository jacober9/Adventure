// Inline SVG Radar / Spider Chart for the Identify Orb.
// Plots calibrated stats ONLY (never plots uncalibrated ??? as 0).
// Features dashed antique-gold PB polygon, Combat Readiness overlay, amber weak-spot glow,
// non-color-only badges (▲ / ● / ▼), r="20" touch hit circles, and hover/focus tooltip.

import { el } from '../../scene-kit.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

export function statusBadgeFor(score, meanScore, benchmark) {
  const weak = score <= meanScore - 15 || (benchmark !== null && benchmark !== undefined && score < benchmark);
  if (weak) return { glyph: '▼', label: 'Focus Area', cls: 'is-weak' };
  if (score >= meanScore + 10 || score >= 80) return { glyph: '▲', label: 'Strong', cls: 'is-strong' };
  return { glyph: '●', label: 'Steady', cls: 'is-steady' };
}

function formatMetric(metric) {
  if (!metric || metric.value === null || metric.value === undefined) return '';
  return `${metric.label}: ${metric.value}${metric.unit === '%' ? '%' : ` ${metric.unit}`}`;
}

export function renderRadarChart({
  stats = [],
  readinessScores = {},
  mode = 'raw',
  nextRankBenchmark = null,
  selectedKey = null,
  scope = 'baseline', // 'baseline' | 'expansion' when >8 calibrated
  onScopeChange,
  onSelect,
} = {}) {
  const wrap = el('div', 'stat-radar-wrap');
  const calibratedAll = stats.filter((s) => s.is_calibrated && Number.isFinite(Number(s.current_score)));

  if (calibratedAll.length < 3) {
    wrap.append(
      el(
        'p',
        'stat-empty',
        calibratedAll.length === 0
          ? 'Touch the crystal after completing a contract to plot your first cognitive polygon.'
          : `${calibratedAll.length} faculty calibrated so far. Clear a few more stages to reveal the full radar polygon (switch to Ranked Bars to inspect now).`,
      ),
    );
    return wrap;
  }

  let activeStats = calibratedAll;
  if (calibratedAll.length > 8) {
    const switcher = el('div', 'stat-subtoggle');
    for (const opt of [
      { id: 'baseline', label: 'Baseline 5' },
      { id: 'expansion', label: 'Expansion' },
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `stat-pill-btn${scope === opt.id ? ' is-active' : ''}`;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => onScopeChange?.(opt.id));
      switcher.append(btn);
    }
    wrap.append(switcher);
    const filtered = calibratedAll.filter((s) => (scope === 'baseline' ? s.is_baseline : !s.is_baseline));
    if (filtered.length >= 3) activeStats = filtered;
  }

  const meanScore =
    activeStats.reduce((sum, s) => sum + Number(s.current_score), 0) / activeStats.length;

  const cx = 190;
  const cy = 170;
  const maxR = 104;
  const n = activeStats.length;

  const pointAt = (index, score) => {
    const theta = (Math.PI * 2 * index) / n - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, score)) / 100) * maxR;
    return [cx + Math.cos(theta) * r, cy + Math.sin(theta) * r];
  };
  const toPointsStr = (scores) =>
    scores.map((val, i) => pointAt(i, val).map((c) => c.toFixed(1)).join(',')).join(' ');

  const svg = svgEl('svg', {
    viewBox: '0 0 380 340',
    class: 'stat-radar-svg',
    role: 'img',
    'aria-label': `Cognitive profile radar chart showing ${n} calibrated stats`,
  });

  // Concentric 25/50/75/100 grid rings
  for (const ring of [25, 50, 75, 100]) {
    svg.append(
      svgEl('polygon', {
        points: toPointsStr(activeStats.map(() => ring)),
        class: 'radar-grid-ring',
      }),
    );
  }

  // Radial spokes
  for (let i = 0; i < n; i += 1) {
    const [x, y] = pointAt(i, 100);
    svg.append(svgEl('line', { x1: cx, y1: cy, x2: x.toFixed(1), y2: y.toFixed(1), class: 'radar-spoke' }));
  }

  // Next Rank-Up Benchmark ring
  if (Number.isFinite(Number(nextRankBenchmark))) {
    svg.append(
      svgEl('polygon', {
        points: toPointsStr(activeStats.map(() => Number(nextRankBenchmark))),
        class: 'radar-benchmark-ring',
      }),
    );
  }

  // Personal Best dashed antique-gold polygon
  svg.append(
    svgEl('polygon', {
      points: toPointsStr(activeStats.map((s) => Number(s.personal_best_score ?? s.current_score))),
      class: 'radar-pb-poly',
    }),
  );

  // Raw Skill polygon (faded slightly when Combat Readiness overlay is active)
  svg.append(
    svgEl('polygon', {
      points: toPointsStr(activeStats.map((s) => Number(s.current_score))),
      class: `radar-raw-poly${mode === 'readiness' ? ' is-underlay' : ''}`,
    }),
  );

  // Combat Readiness overlay polygon
  if (mode === 'readiness') {
    svg.append(
      svgEl('polygon', {
        points: toPointsStr(
          activeStats.map((s) => Number(readinessScores[s.stat_key] ?? s.current_score)),
        ),
        class: 'radar-readiness-poly',
      }),
    );
  }

  const tooltip = el('div', 'stat-radar-tooltip');
  tooltip.hidden = true;
  const showTip = (stat, badge, scoreShown) => {
    const metricText = formatMetric(stat.personal_best_metric);
    tooltip.textContent = `${stat.display_label} (${stat.guild_alias}) · ${Math.round(scoreShown)} (${stat.letter_grade || '—'}) ${badge.glyph} ${badge.label}${metricText ? ` · PB ${metricText}` : ''}`;
    tooltip.hidden = false;
  };
  const hideTip = () => {
    tooltip.hidden = true;
  };

  // Interactive vertices, accessible r="20" touch hit targets & labels
  activeStats.forEach((stat, i) => {
    const rawScore = Number(stat.current_score);
    const displayScore =
      mode === 'readiness' ? Number(readinessScores[stat.stat_key] ?? rawScore) : rawScore;
    const badge = statusBadgeFor(rawScore, meanScore, nextRankBenchmark);
    const isSelected = selectedKey === stat.stat_key;
    const [vx, vy] = pointAt(i, displayScore);

    // Axis label outside outer ring
    const theta = (Math.PI * 2 * i) / n - Math.PI / 2;
    const labelDist = maxR + 30;
    const lx = cx + Math.cos(theta) * labelDist;
    const ly = cy + Math.sin(theta) * labelDist;
    const anchor = Math.abs(Math.cos(theta)) < 0.25 ? 'middle' : Math.cos(theta) > 0 ? 'start' : 'end';

    const label = svgEl('text', {
      x: lx.toFixed(1),
      y: (ly - 2).toFixed(1),
      'text-anchor': anchor,
      class: `radar-label ${badge.cls}${isSelected ? ' is-selected' : ''}`,
    });
    label.textContent = `${badge.glyph} ${stat.guild_alias}`;
    const subLabel = svgEl('text', {
      x: lx.toFixed(1),
      y: (ly + 12).toFixed(1),
      'text-anchor': anchor,
      class: 'radar-sublabel',
    });
    subLabel.textContent = `${Math.round(displayScore)} ${stat.letter_grade || ''}`;
    svg.append(label, subLabel);

    // Ambient halo for weak-spot or selected vertices
    if (badge.cls === 'is-weak' || isSelected) {
      svg.append(
        svgEl('circle', {
          cx: vx.toFixed(1),
          cy: vy.toFixed(1),
          r: isSelected ? '13' : '11',
          class: `radar-vertex-halo ${isSelected ? 'is-selected' : 'is-weak'}`,
        }),
      );
    }

    // Visible dot
    svg.append(
      svgEl('circle', {
        cx: vx.toFixed(1),
        cy: vy.toFixed(1),
        r: isSelected ? '6.5' : '5',
        class: `radar-vertex ${badge.cls}${isSelected ? ' is-selected' : ''}`,
      }),
    );

    // Invisible r="20" touch/keyboard hit target
    const hit = svgEl('circle', {
      cx: vx.toFixed(1),
      cy: vy.toFixed(1),
      r: '20',
      class: 'radar-hit',
      tabindex: '0',
      role: 'button',
      'aria-label': `Inspect ${stat.display_label} (${stat.guild_alias}), score ${Math.round(displayScore)}, ${badge.label}`,
    });
    hit.addEventListener('pointerenter', () => showTip(stat, badge, displayScore));
    hit.addEventListener('pointerleave', hideTip);
    hit.addEventListener('focus', () => showTip(stat, badge, displayScore));
    hit.addEventListener('blur', hideTip);
    hit.addEventListener('click', () => onSelect?.(stat.stat_key));
    hit.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect?.(stat.stat_key);
      }
    });
    svg.append(hit);
  });

  // Compact legend
  const legend = el('div', 'stat-radar-legend');
  legend.innerHTML = `
    <span><i class="leg-raw"></i> Raw Skill</span>
    ${mode === 'readiness' ? '<span><i class="leg-ready"></i> Combat Readiness</span>' : ''}
    <span><i class="leg-pb"></i> Personal Best</span>
    ${nextRankBenchmark ? `<span><i class="leg-bench"></i> Next Rank (${nextRankBenchmark})</span>` : ''}
    <span><i class="leg-weak"></i> ▼ Focus Area</span>
  `;

  wrap.append(svg, tooltip, legend);
  return wrap;
}
