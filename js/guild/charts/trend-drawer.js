// Click-to-drill-down Bottom Trend Drawer with inline SVG Trend Sparkline,
// shaded min-max consistency band, shape+color difficulty dots, stage clear badges,
// and mini Deaths-by-Stage bottleneck bars.

import { el } from '../../scene-kit.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

function makeShapePoint(x, y, difficulty, isRankExam, blurred) {
  const cls = `spark-dot${blurred ? ' is-blurred' : ''} is-${isRankExam ? 'exam' : difficulty}`;
  if (difficulty === 'hard') {
    const r = 4.8;
    return svgEl('polygon', {
      points: `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`,
      class: cls,
    });
  }
  if (difficulty === 'nightmare' || isRankExam) {
    const r = 5.2;
    return svgEl('polygon', {
      points: `${x},${y - r} ${x + r},${y + r * 0.85} ${x - r},${y + r * 0.85}`,
      class: cls,
    });
  }
  return svgEl('circle', { cx: x, cy: y, r: 4.2, class: cls });
}

function buildSparkline(history) {
  const wrap = el('div', 'stat-spark-wrap');
  const points = history?.points ?? [];
  if (!points.length) {
    wrap.append(el('p', 'stat-empty', 'No recorded stage engagements yet for this faculty.'));
    return wrap;
  }

  const useRaw = Boolean(history.useRawSeries);
  const series = points
    .map((p, idx) => ({
      ...p,
      idx,
      yVal: useRaw && p.isPrimary && p.rawValue !== null ? p.rawValue : p.score,
    }))
    .filter((p) => p.yVal !== null && Number.isFinite(p.yVal));

  if (!series.length) {
    wrap.append(el('p', 'stat-empty', 'Insufficient numeric samples for a trend line.'));
    return wrap;
  }

  const lowerIsBetter = useRaw && Boolean(history.stat?.lower_is_better);
  const unit = useRaw ? history.stat?.metric_unit || '' : 'pts';
  const dirLabel = useRaw
    ? lowerIsBetter
      ? `Faster ↑ (lower ${unit})`
      : `Higher ${unit} ↑`
    : 'Score (0–100) ↑';

  const vals = series.filter((p) => !p.windowBlurred).map((p) => p.yVal);
  const fallbackVals = series.map((p) => p.yVal);
  const vMin = Math.min(...(vals.length ? vals : fallbackVals));
  const vMax = Math.max(...(vals.length ? vals : fallbackVals));
  const pad = vMax === vMin ? Math.max(5, Math.abs(vMax) * 0.12) : (vMax - vMin) * 0.18;
  const lo = Math.max(0, vMin - pad);
  const hi = vMax + pad;

  const W = 420;
  const H = 148;
  const left = 46;
  const right = 18;
  const top = 24;
  const bottom = 24;
  const plotW = W - left - right;
  const plotH = H - top - bottom;

  const xAt = (i) =>
    series.length === 1 ? left + plotW * 0.5 : left + (i / (series.length - 1)) * plotW;
  const yAt = (val) => {
    const ratio = (val - lo) / Math.max(0.001, hi - lo);
    return lowerIsBetter ? top + ratio * plotH : top + (1 - ratio) * plotH;
  };

  const svg = svgEl('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'stat-spark-svg',
    role: 'img',
    'aria-label': `Trend sparkline for ${history.stat?.display_label || history.statKey}`,
  });

  // Shaded min-max consistency band
  const bandTop = yAt(lowerIsBetter ? vMin : vMax);
  const bandBottom = yAt(lowerIsBetter ? vMax : vMin);
  svg.append(
    svgEl('rect', {
      x: left,
      y: Math.min(bandTop, bandBottom).toFixed(1),
      width: plotW,
      height: Math.max(2, Math.abs(bandBottom - bandTop)).toFixed(1),
      class: 'spark-band',
    }),
  );

  // Direction label & min/max ticks
  const dirText = svgEl('text', { x: left, y: 14, class: 'spark-dir' });
  dirText.textContent = dirLabel;
  svg.append(dirText);

  const topTick = svgEl('text', { x: left - 6, y: top + 4, 'text-anchor': 'end', class: 'spark-tick' });
  topTick.textContent = String(Math.round(lowerIsBetter ? lo : hi));
  const botTick = svgEl('text', { x: left - 6, y: top + plotH + 3, 'text-anchor': 'end', class: 'spark-tick' });
  botTick.textContent = String(Math.round(lowerIsBetter ? hi : lo));
  svg.append(topTick, botTick);

  // Connecting polyline across non-blurred runs
  const cleanPoints = series
    .map((p, i) => (p.windowBlurred ? null : `${xAt(i).toFixed(1)},${yAt(p.yVal).toFixed(1)}`))
    .filter(Boolean);
  if (cleanPoints.length >= 2) {
    svg.append(svgEl('polyline', { points: cleanPoints.join(' '), class: 'spark-line' }));
  }

  const readout = el('div', 'spark-readout quiet', 'Hover or tap a point to inspect run telemetry.');

  // Difficulty shape+color points
  series.forEach((p, i) => {
    const px = xAt(i);
    const py = yAt(p.yVal);
    const dot = makeShapePoint(px, py, p.difficulty, p.isRankExam, p.windowBlurred);
    dot.setAttribute('tabindex', '0');
    dot.setAttribute('role', 'button');
    const dateStr = p.completedAt ? new Date(p.completedAt).toLocaleDateString() : '—';
    const valStr = useRaw && p.isPrimary && p.rawValue !== null ? `${p.rawValue}${unit === '%' ? '%' : ` ${unit}`}` : `Score ${p.score}`;
    const desc = `${dateStr} · ${p.stageLabel} · ${p.isRankExam ? 'Rank Exam' : p.difficulty} · ${valStr} · ${p.passed ? 'Cleared' : 'Failed'}${p.windowBlurred ? ' (Blurred — excluded from rolling avg)' : ''}`;
    dot.setAttribute('aria-label', desc);
    const show = () => {
      readout.textContent = desc;
    };
    dot.addEventListener('pointerenter', show);
    dot.addEventListener('focus', show);
    dot.addEventListener('click', show);
    svg.append(dot);
  });

  const legend = el('div', 'spark-legend');
  legend.innerHTML = `
    <span>● Normal</span>
    <span>◆ Hard</span>
    <span>▲ Nightmare / Exam</span>
    <span>○ Blurred (excluded)</span>
  `;

  wrap.append(svg, legend, readout);
  return wrap;
}

export function renderTrendDrawer({ stat, history, loading = false, onTrain, onClose } = {}) {
  const drawer = el('section', 'stat-drawer');
  drawer.setAttribute('aria-label', `${stat.display_label} trend drawer`);

  const head = el('div', 'stat-drawer-head');
  const titleBlock = el('div', '');
  const pbStr =
    stat.personal_best_metric && stat.personal_best_metric.value !== null
      ? `PB: ${stat.personal_best_metric.label} ${stat.personal_best_metric.value}${stat.personal_best_metric.unit === '%' ? '%' : ` ${stat.personal_best_metric.unit}`}`
      : 'PB: —';
  titleBlock.innerHTML = `
    <h3 class="stat-drawer-title">${stat.display_label} <span class="quiet">(${stat.guild_alias})</span></h3>
    <p class="stat-drawer-sub quiet">
      Grade <b class="numerals">${stat.letter_grade || '—'}</b> (${stat.current_score !== null ? Math.round(stat.current_score) : '—'}) · ${pbStr} · <span class="numerals">${stat.sample_count}</span> samples
    </p>
  `;

  const actions = el('div', 'stat-drawer-actions');
  if (onTrain) {
    const trainBtn = document.createElement('button');
    trainBtn.type = 'button';
    trainBtn.className = 'gp-btn gp-btn-primary';
    trainBtn.textContent = 'Train This →';
    trainBtn.addEventListener('click', () => onTrain(stat.stat_key));
    actions.append(trainBtn);
  }
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'gp-btn gp-btn-quiet';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => onClose?.());
  actions.append(closeBtn);

  head.append(titleBlock, actions);
  drawer.append(head);

  if (loading) {
    drawer.append(el('p', 'stat-empty', 'Reading crystal resonance…'));
    return drawer;
  }

  drawer.append(buildSparkline(history));

  // Contributing Stages & Mini Deaths-by-Stage chart
  const breakdowns = history?.stageBreakdowns ?? [];
  if (breakdowns.length) {
    const sec = el('div', 'stat-drawer-stages');
    sec.append(el('h4', 'small-caps quiet', 'Contributing Stages & Bottlenecks'));
    const maxDeaths = Math.max(1, ...breakdowns.map((b) => b.deaths || 0));

    for (const b of breakdowns) {
      const row = el('div', 'stat-stage-row');
      const info = el('div', 'stat-stage-info');
      info.innerHTML = `<span>${b.label}</span> <span class="gp-badge small-caps">${b.role}</span>`;

      const clears = el('div', 'stat-stage-clears');
      clears.innerHTML = `
        <span class="${b.clears.normal ? 'is-ok' : 'quiet'}">N ${b.clears.normal ? '✓' : '—'}</span>
        <span class="${b.clears.hard ? 'is-ok' : 'quiet'}">H ${b.clears.hard ? '✓' : '—'}</span>
        <span class="${b.clears.nightmare ? 'is-ok' : 'quiet'}">NM ${b.clears.nightmare ? '✓' : '—'}</span>
      `;

      const deaths = el('div', 'stat-mini-death');
      const bar = el('div', 'stat-mini-death-fill');
      bar.style.width = `${b.deaths > 0 ? Math.max(10, Math.round((b.deaths / maxDeaths) * 100)) : 0}%`;
      const track = el('div', 'stat-mini-death-track');
      track.append(bar);
      deaths.append(track, el('span', 'quiet numerals', `${b.deaths} ${b.deaths === 1 ? 'fall' : 'falls'}`));

      row.append(info, clears, deaths);
      sec.append(row);
    }
    drawer.append(sec);
  }

  return drawer;
}
