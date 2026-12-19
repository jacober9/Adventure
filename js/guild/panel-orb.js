// Identify Orb panel: cognitive stat profile, F -> S rank progress bar,
// and strict no-mitigation Rank-Up Exam launcher.

import { startQuest } from '../game.js';
import { el } from '../scene-kit.js';
import { openModal } from './modal-shell.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function buildRadarChart(stats) {
  const values = [
    { label: 'React', val: stats.reaction ?? 50 },
    { label: 'Time', val: stats.timing ?? 50 },
    { label: 'Scan', val: stats.scanning ?? 50 },
    { label: 'Mem', val: stats.memory ?? 50 },
    { label: 'Proc', val: stats.processing ?? 50 },
  ];

  const cx = 110;
  const cy = 110;
  const maxR = 72;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 220 220');
  svg.setAttribute('class', 'orb-radar');
  svg.setAttribute('aria-label', 'Cognitive profile radar chart');

  const pointAt = (idx, ratio) => {
    const angle = -Math.PI / 2 + (idx * Math.PI * 2) / values.length;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio];
  };

  for (const ring of [0.33, 0.66, 1]) {
    const poly = document.createElementNS(SVG_NS, 'polygon');
    poly.setAttribute(
      'points',
      values.map((_, i) => pointAt(i, ring).map((n) => n.toFixed(1)).join(',')).join(' '),
    );
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', 'rgba(138, 126, 106, 0.28)');
    poly.setAttribute('stroke-width', '1');
    svg.append(poly);
  }

  for (let i = 0; i < values.length; i += 1) {
    const [x, y] = pointAt(i, 1);
    const axis = document.createElementNS(SVG_NS, 'line');
    axis.setAttribute('x1', String(cx));
    axis.setAttribute('y1', String(cy));
    axis.setAttribute('x2', x.toFixed(1));
    axis.setAttribute('y2', y.toFixed(1));
    axis.setAttribute('stroke', 'rgba(138, 126, 106, 0.24)');
    svg.append(axis);

    const [lx, ly] = pointAt(i, 1.24);
    const text = document.createElementNS(SVG_NS, 'text');
    text.setAttribute('x', lx.toFixed(1));
    text.setAttribute('y', (ly + 4).toFixed(1));
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('fill', '#b7a98d');
    text.setAttribute('font-size', '11');
    text.setAttribute('font-family', 'IM Fell English, Georgia, serif');
    text.textContent = values[i].label;
    svg.append(text);
  }

  const dataPoly = document.createElementNS(SVG_NS, 'polygon');
  dataPoly.setAttribute(
    'points',
    values
      .map((item, i) => pointAt(i, Math.max(0.1, Math.min(1, item.val / 100))).map((n) => n.toFixed(1)).join(','))
      .join(' '),
  );
  dataPoly.setAttribute('fill', 'rgba(126, 200, 239, 0.26)');
  dataPoly.setAttribute('stroke', '#8cd3f5');
  dataPoly.setAttribute('stroke-width', '2');
  svg.append(dataPoly);

  for (let i = 0; i < values.length; i += 1) {
    const [x, y] = pointAt(i, Math.max(0.1, Math.min(1, values[i].val / 100)));
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', x.toFixed(1));
    dot.setAttribute('cy', y.toFixed(1));
    dot.setAttribute('r', '3');
    dot.setAttribute('fill', '#d7f3ff');
    svg.append(dot);
  }

  return svg;
}

export function openOrbPanel(root, lc, { guild, onManageAccount, onClose } = {}) {
  const adv = guild?.adventurer;
  const rankInfo = guild?.rankInfo || { id: 'F', label: 'Initiate' };
  const stats = guild?.stats || {
    reaction: 50,
    timing: 50,
    scanning: 50,
    memory: 50,
    processing: 50,
    calibrated: false,
  };
  const nextRank = guild?.nextRank;
  const nextExam = guild?.nextExam;
  const examUnlocked = Boolean(guild?.examUnlocked && nextRank && nextExam);

  const modal = openModal(root, lc, {
    title: 'Identify Orb',
    subtitle: stats.calibrated
      ? 'Cognitive Assessment & Adventurer Rank'
      : 'Uncalibrated — complete a contract to refine your reading',
    size: 'wide',
    onClose,
  });

  // Header
  const header = el('div', 'orb-header');
  const rankBlock = el('div', 'orb-rank-block');
  rankBlock.append(el('div', 'orb-rank-crest', rankInfo.id));
  const rankText = el('div', '');
  rankText.append(
    el('div', '', `<strong>${adv?.name || 'Adventurer'}</strong>`),
    el('div', 'quiet', `${rankInfo.id}-Rank · ${rankInfo.label}`),
  );
  rankBlock.append(rankText);

  const purse = el('div', '');
  purse.innerHTML = `<span class="gp-gold">${adv?.gold ?? 0}g</span> &nbsp;·&nbsp; <span class="numerals">${adv?.xp ?? 0}</span> XP`;
  header.append(rankBlock, purse);
  modal.body.append(header);

  // Rank progress bar
  const progWrap = el('div', 'orb-progress-wrap');
  const gp = adv?.guildPoints ?? 0;
  if (nextRank) {
    const pct = Math.max(0, Math.min(100, Math.round((gp / nextRank.pointsRequired) * 100)));
    const labelRow = el('div', 'orb-progress-label');
    labelRow.innerHTML = `<span class="small-caps quiet">Guild Points toward ${nextRank.id}-Rank (${nextRank.label})</span><span class="numerals">${gp} / ${nextRank.pointsRequired}</span>`;
    const track = el('div', 'orb-progress-track');
    const fill = el('div', 'orb-progress-fill');
    fill.style.width = `${pct}%`;
    track.append(fill);
    progWrap.append(labelRow, track);
  } else {
    progWrap.append(el('p', 'quiet', 'Mythic Rank Attained — you stand at the pinnacle of the Guild.'));
  }
  modal.body.append(progWrap);

  // Rank-Up Exam callout
  if (nextRank && nextExam) {
    const examBox = el('div', `orb-exam-box${examUnlocked ? ' is-unlocked' : ''}`);
    const info = el('div', '');
    if (examUnlocked) {
      info.innerHTML = `
        <div><span class="gp-badge is-exam small-caps">${nextRank.id}-Rank Trial Ready</span> <strong>${nextExam.title}</strong></div>
        <p class="orb-exam-oath">Strict No-Mitigation Oath: All weapons, armor, enchantments, and potions are sealed during Rank Trials. Only your skill counts.</p>
      `;
      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'gp-btn gp-btn-orb';
      startBtn.textContent = `Begin ${nextRank.id}-Rank Trial`;
      startBtn.addEventListener('click', () => {
        modal.close({ silent: true });
        startQuest({
          questId: 'rank_exam',
          difficultyName: nextExam.difficultyName,
          isRankExam: true,
          targetRank: nextRank.id,
        });
      });
      examBox.append(info, startBtn);
    } else {
      const remaining = Math.max(0, nextRank.pointsRequired - gp);
      info.innerHTML = `
        <div class="quiet">Earn <b class="numerals">${remaining}</b> more Guild Points to unlock the <strong>${nextRank.id}-Rank Trial</strong>.</div>
        <p class="orb-exam-oath">Unlocks: ${nextRank.unlocks}</p>
      `;
      examBox.append(info);
    }
    modal.body.append(examBox);
  }

  // Cognitive Stat Profile (Radar + horizontal meters)
  const statsGrid = el('div', 'orb-stats-grid');
  statsGrid.append(buildRadarChart(stats));

  const meters = el('div', 'orb-meter-list');
  const rows = [
    {
      label: 'Reaction Speed',
      value: stats.reaction ?? 50,
      best:
        stats.bestReactionMs || stats.bestStrikeMs
          ? [
              stats.bestReactionMs ? `Best Cliff: ${stats.bestReactionMs} ms` : '',
              stats.bestStrikeMs ? `Best Strike: ${stats.bestStrikeMs} ms` : '',
            ]
              .filter(Boolean)
              .join(' · ')
          : null,
    },
    {
      label: 'Timing',
      value: stats.timing ?? 50,
      best: stats.bestFallSpeed !== null && stats.bestFallSpeed !== undefined ? `Best landing: ${stats.bestFallSpeed} ft/s` : null,
    },
    { label: 'Visual Scanning', value: stats.scanning ?? 50, best: null },
    { label: 'Memory', value: stats.memory ?? 50, best: null },
    { label: 'Processing Speed', value: stats.processing ?? 50, best: null },
  ];

  for (const row of rows) {
    const item = el('div', '');
    const head = el('div', 'orb-meter-head');
    head.innerHTML = `<span>${row.label}</span><b class="numerals">${row.value} / 100</b>`;
    const track = el('div', 'orb-meter-track');
    const fill = el('div', 'orb-meter-fill');
    fill.style.width = `${Math.max(10, Math.min(100, row.value))}%`;
    track.append(fill);
    item.append(head, track);
    if (row.best) item.append(el('div', 'orb-meter-best', row.best));
    meters.append(item);
  }
  statsGrid.append(meters);
  modal.body.append(statsGrid);

  // Footer
  const footer = el('div', 'orb-footer');
  footer.append(
    el('span', 'quiet', stats.calibrated ? 'Stats improve as you clear faster & sharper runs.' : 'Complete a contract to calibrate your orb reading.'),
  );
  if (onManageAccount) {
    const manageBtn = document.createElement('button');
    manageBtn.type = 'button';
    manageBtn.className = 'link-button quiet';
    manageBtn.textContent = 'Manage Recovery Email';
    manageBtn.addEventListener('click', () => {
      modal.close({ silent: true });
      onManageAccount();
    });
    footer.append(manageBtn);
  }
  modal.body.append(footer);

  return modal;
}
