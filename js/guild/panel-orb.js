// Full Identify Orb Stat Screen modal:
// - Guild Identity Header + Rank Crest + GP progress bar + unassisted Rank Trial CTA
// - Raw Skill | Combat Readiness segmented toggle (never mutates raw stats)
// - 3 views: Radar (default) | Ranked Bars | Meta & History
// - Compact dimmed ??? Uncalibrated Expansion Faculties strip
// - Expandable Bottom Trend Drawer with Sparkline & Deaths-by-Stage mini chart

import { getStatHistory, getStatProfile } from '../api.js';
import { startQuest } from '../game.js';
import { el } from '../scene-kit.js';
import { renderMetaView } from './charts/meta-strip.js';
import { renderRadarChart } from './charts/radar-chart.js';
import { renderRankedBars } from './charts/ranked-bars.js';
import { renderTrendDrawer } from './charts/trend-drawer.js';
import { openModal } from './modal-shell.js';

export function openOrbPanel(
  root,
  lc,
  { guild, onOpenQuestBoard, onManageAccount, onClose } = {},
) {
  const adv = guild?.adventurer;
  const rankInfo = guild?.rankInfo || { id: 'F', label: 'Initiate' };
  const nextRank = guild?.nextRank;
  const nextExam = guild?.nextExam;
  const examUnlocked = Boolean(guild?.examUnlocked && nextRank && nextExam);

  const modal = openModal(root, lc, {
    title: 'Identify Orb',
    subtitle: 'Reading crystal resonance…',
    size: 'wide',
    onClose,
  });

  let profile = null;
  let loadingProfile = true;
  let loadError = null;
  let view = 'radar'; // 'radar' | 'bars' | 'meta'
  let mode = 'raw'; // 'raw' | 'readiness'
  let radarScope = 'baseline';
  let sortMode = 'weakness';
  let selectedKey = null;
  let historyCache = new Map();
  let loadingHistory = false;
  let showAllLocked = false;
  let lockedHint = '';
  let alive = true;

  const origClose = modal.close;
  modal.close = (opts) => {
    alive = false;
    origClose(opts);
  };

  async function selectStat(statKey) {
    if (selectedKey === statKey) {
      selectedKey = null;
      render();
      return;
    }
    selectedKey = statKey;
    if (historyCache.has(statKey)) {
      loadingHistory = false;
      render();
      return;
    }
    loadingHistory = true;
    render();
    try {
      const hist = await getStatHistory(statKey, 20);
      historyCache.set(statKey, hist);
    } catch {
      historyCache.set(statKey, { statKey, points: [], stageBreakdowns: [], useRawSeries: false });
    } finally {
      loadingHistory = false;
      if (alive) render();
    }
  }

  function renderLockedStrip(stats) {
    const locked = stats.filter((s) => !s.is_calibrated);
    if (!locked.length) return null;

    const strip = el('section', 'stat-locked-strip');
    const head = el('div', 'stat-locked-head');
    head.append(el('span', 'small-caps quiet', `Uncalibrated Faculties (${locked.length})`));
    if (locked.length > 6) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'link-button quiet';
      toggle.textContent = showAllLocked ? 'Show fewer' : `Show all ${locked.length} locked`;
      toggle.addEventListener('click', () => {
        showAllLocked = !showAllLocked;
        render();
      });
      head.append(toggle);
    }
    strip.append(head);

    const chips = el('div', 'stat-locked-chips');
    const shown = showAllLocked ? locked : locked.slice(0, 6);
    for (const s of shown) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'stat-locked-chip';
      chip.textContent = `??? ${s.display_label} · ${s.guild_alias}`;
      chip.addEventListener('click', () => {
        lockedHint = `${s.display_label} (${s.guild_alias}): ${s.lore_hint} Watch the Quest Board for future contracts.`;
        render();
      });
      chips.append(chip);
    }
    strip.append(chips);

    if (lockedHint) {
      strip.append(el('p', 'stat-locked-hint', lockedHint));
    }
    return strip;
  }

  function render() {
    if (!alive) return;
    modal.body.replaceChildren();

    const stats = profile?.stats ?? [];
    const calibratedCount = stats.filter((s) => s.is_calibrated).length;
    modal.setTitle(
      'Identify Orb',
      loadingProfile
        ? 'Reading crystal resonance…'
        : calibratedCount > 0
          ? `${calibratedCount} of ${stats.length} cognitive faculties calibrated`
          : 'Complete a quest stage to calibrate your crystal reading',
    );

    // ---- Top Card: Guild Identity Header + Raw/Readiness Toggle ----
    const topBar = el('div', 'orb-top-bar');
    const rankBlock = el('div', 'orb-rank-block');
    rankBlock.append(el('div', 'orb-rank-crest', rankInfo.id));
    const rankText = el('div', '');
    rankText.innerHTML = `<div><strong>${adv?.name || 'Adventurer'}</strong></div>
      <div class="quiet">${rankInfo.id}-Rank · ${rankInfo.label} · <span class="gp-gold">${adv?.gold ?? 0}g</span> · <span class="numerals">${adv?.xp ?? 0}</span> XP</div>`;
    rankBlock.append(rankText);

    const modeToggle = el('div', 'orb-mode-toggle');
    modeToggle.setAttribute('role', 'group');
    modeToggle.setAttribute('aria-label', 'Score display mode');
    const avgDelta = profile?.combatReadiness?.averageDelta ?? 0;
    for (const opt of [
      { id: 'raw', label: 'Raw Skill' },
      { id: 'readiness', label: avgDelta > 0 ? `Combat Readiness (+${avgDelta})` : 'Combat Readiness' },
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `stat-pill-btn${mode === opt.id ? ' is-active' : ''}`;
      btn.setAttribute('aria-pressed', mode === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        mode = opt.id;
        render();
      });
      modeToggle.append(btn);
    }
    topBar.append(rankBlock, modeToggle);
    modal.body.append(topBar);

    // ---- Guild Points Progress Bar ----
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

    // ---- Rank-Up Exam Callout ----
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

    if (loadingProfile) {
      modal.body.append(el('p', 'stat-empty', 'Reading crystal resonance…'));
      return;
    }

    if (loadError) {
      modal.body.append(el('p', 'gp-feedback is-error', loadError));
      return;
    }

    // ---- View Switcher Tabs ----
    const tabs = el('div', 'gp-tabs');
    for (const opt of [
      { id: 'radar', label: 'Radar' },
      { id: 'bars', label: 'Ranked Bars' },
      { id: 'meta', label: 'Meta & History' },
    ]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `gp-tab${view === opt.id ? ' is-active' : ''}`;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        view = opt.id;
        render();
      });
      tabs.append(btn);
    }
    modal.body.append(tabs);

    const handleTrain = onOpenQuestBoard
      ? (statKey) => {
          modal.close({ silent: true });
          onOpenQuestBoard(statKey);
        }
      : null;

    const readinessScores = profile?.combatReadiness?.scores ?? {};
    const benchmark = profile?.nextRankBenchmark ?? null;

    // ---- Middle: Active Chart View ----
    if (view === 'radar') {
      modal.body.append(
        renderRadarChart({
          stats,
          readinessScores,
          mode,
          nextRankBenchmark: benchmark,
          selectedKey,
          scope: radarScope,
          onScopeChange: (next) => {
            radarScope = next;
            render();
          },
          onSelect: selectStat,
        }),
      );
    } else if (view === 'bars') {
      modal.body.append(
        renderRankedBars({
          stats,
          readinessScores,
          mode,
          nextRankBenchmark: benchmark,
          sortMode,
          selectedKey,
          onSortChange: (next) => {
            sortMode = next;
            render();
          },
          onSelect: selectStat,
          onTrain: handleTrain,
        }),
      );
    } else {
      modal.body.append(
        renderMetaView({
          meta: profile?.meta,
          deathsByStage: profile?.deathsByStage ?? [],
        }),
      );
    }

    // ---- Uncalibrated (???) Expansion Faculties Strip ----
    const lockedStrip = renderLockedStrip(stats);
    if (lockedStrip) modal.body.append(lockedStrip);

    // ---- Bottom Trend Drawer ----
    if (selectedKey) {
      const stat = stats.find((s) => s.stat_key === selectedKey);
      if (stat) {
        modal.body.append(
          renderTrendDrawer({
            stat,
            history: historyCache.get(selectedKey),
            loading: loadingHistory && !historyCache.has(selectedKey),
            onTrain: handleTrain,
            onClose: () => {
              selectedKey = null;
              render();
            },
          }),
        );
      }
    }

    // ---- Footer ----
    const footer = el('div', 'orb-footer');
    footer.append(
      el(
        'span',
        'quiet',
        'Normal caps ~75 · Hard ~90 · Nightmare & Rank Trials reach 100. Raw metrics stay untouched by gear.',
      ),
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
  }

  render();

  (async () => {
    try {
      profile = await getStatProfile();
    } catch (err) {
      loadError = err?.message || 'Could not reach the Identify Orb ledger.';
    } finally {
      loadingProfile = false;
      if (alive) render();
    }
  })();

  return modal;
}
