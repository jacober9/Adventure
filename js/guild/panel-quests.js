// Quest Board modal: pinned parchment notices with strict sequential Normal -> Hard -> Nightmare unlocks.

import { DIFFICULTY_ORDER, ITEM_BY_ID } from '../../shared/catalog.js';
import { QUEST_TRAINING_MAP, STAT_BY_KEY } from '../../shared/stat-catalog.js';
import { startQuest } from '../game.js';
import { el } from '../scene-kit.js';
import { openModal } from './modal-shell.js';

const DIFF_LABEL = { normal: 'Normal', hard: 'Hard', nightmare: 'Nightmare' };

export function openQuestsPanel(root, lc, { guild, highlightStatKey = null, onClose } = {}) {
  const recStat = highlightStatKey ? STAT_BY_KEY[highlightStatKey] : null;
  const recIds = new Set(highlightStatKey ? QUEST_TRAINING_MAP[highlightStatKey] ?? [] : []);

  const modal = openModal(root, lc, {
    title: 'Quest Board',
    subtitle: recStat
      ? `Spotlighting contracts to train ${recStat.display_label} (${recStat.guild_alias})`
      : 'Clear Normal to unlock Hard; clear Hard to unlock Nightmare',
    size: 'wide',
    onClose,
  });

  const allQuests = guild?.quests ?? [];
  const mainQuests = allQuests.filter((q) => !q.parentQuestId);
  const practiceByParent = new Map();
  for (const q of allQuests) {
    if (!q.parentQuestId) continue;
    if (!practiceByParent.has(q.parentQuestId)) practiceByParent.set(q.parentQuestId, []);
    practiceByParent.get(q.parentQuestId).push(q);
  }

  const equipped = guild?.adventurer?.equipped ?? {};
  const potions = (guild?.inventory ?? []).filter((i) => i.category === 'potion' && i.quantity > 0);

  const firstRecommended = mainQuests.find(
    (q) => recIds.has(q.id) && q.rankUnlocked && (q.missingRequirements?.length ?? 0) === 0,
  );
  let selectedQuestId = firstRecommended?.id ?? mainQuests[0]?.id ?? null;
  let selectedDiff = 'normal';
  let practiceExpandedFor = null;
  let selectedPracticeId = null;
  let selectedPracticeDiff = 'normal';

  const list = el('div', 'quest-list');
  modal.body.append(list);

  const loadoutSummary = [
    `Weapon: ${equipped.weapon ? ITEM_BY_ID[equipped.weapon]?.name : 'None'}`,
    `Armor: ${equipped.armor ? ITEM_BY_ID[equipped.armor]?.name : 'None'}`,
    `Charm: ${equipped.enchantment ? ITEM_BY_ID[equipped.enchantment]?.name : 'None'}`,
    `Potions: ${potions.reduce((sum, p) => sum + p.quantity, 0)}`,
  ].join(' &nbsp;·&nbsp; ');
  const loadoutBar = el('div', 'quest-loadout-bar', loadoutSummary);
  modal.body.append(loadoutBar);

  function render() {
    list.replaceChildren();
    let scrollTarget = null;
    for (const quest of mainQuests) {
      const missingReqs = quest.missingRequirements ?? [];
      const gearLocked = missingReqs.length > 0;
      const isRec = recStat && recIds.has(quest.id) && quest.rankUnlocked && !gearLocked;
      const practiceStages = practiceByParent.get(quest.id) ?? [];
      const isPracticeOpen = practiceExpandedFor === quest.id && practiceStages.length > 0;

      const card = el(
        'article',
        `quest-card${quest.rankUnlocked && !gearLocked ? '' : ' is-locked'}${isRec ? ' is-recommended' : ''}`,
      );
      if (isRec && !scrollTarget) scrollTarget = card;
      if (isRec) {
        card.append(
          el('p', 'quest-rec-banner small-caps', `Recommended for ${recStat.display_label} (${recStat.guild_alias})`),
        );
      }
      const top = el('div', 'quest-card-top');
      top.append(el('h3', 'quest-card-title', quest.title));

      const badges = el('div', '');
      badges.innerHTML = `<span class="gp-badge small-caps${quest.type === 'story' ? ' is-story' : ''}">${quest.type}</span> <span class="gp-badge small-caps">Rank ${quest.minRank}+</span>`;
      top.append(badges);

      card.append(top, el('p', 'quest-card-blurb', quest.blurb));

      if (!quest.rankUnlocked) {
        card.append(el('p', 'quiet', `Sealed — requires Adventurer Rank ${quest.minRank}.`));
        list.append(card);
        continue;
      }

      if (gearLocked) {
        const needed = missingReqs.map((m) => m.label).join(' and ');
        card.append(
          el(
            'p',
            'quiet',
            `Requires ${needed} in your inventory — visit Bram’s Forge on Bosmere Street.`,
          ),
        );
        list.append(card);
        continue;
      }

      const tiers = el('div', 'quest-tiers');
      for (const diff of DIFFICULTY_ORDER) {
        const info = quest.difficulties[diff];
        const btn = document.createElement('button');
        btn.type = 'button';
        const isSel = !isPracticeOpen && selectedQuestId === quest.id && selectedDiff === diff;
        btn.className = `quest-tier-btn${isSel ? ' is-selected' : ''}`;
        btn.disabled = !info.unlocked;

        let suffix = '';
        if (info.cleared) suffix = ' ✓';
        else if (!info.unlocked) suffix = ' 🔒';
        btn.textContent = `${DIFF_LABEL[diff]}${suffix}`;
        if (!info.unlocked) {
          btn.title = diff === 'hard' ? 'Clear Normal first' : 'Clear Hard first';
        }

        btn.addEventListener('click', () => {
          selectedQuestId = quest.id;
          selectedDiff = diff;
          if (practiceExpandedFor === quest.id) practiceExpandedFor = null;
          render();
        });
        tiers.append(btn);
      }

      if (practiceStages.length > 0) {
        const practiceBtn = document.createElement('button');
        practiceBtn.type = 'button';
        practiceBtn.className = `quest-tier-btn quest-practice-toggle${isPracticeOpen ? ' is-open is-selected' : ''}`;
        practiceBtn.setAttribute('aria-expanded', String(isPracticeOpen));
        practiceBtn.innerHTML = `Practice <span class="quest-practice-chevron" aria-hidden="true">▾</span>`;
        practiceBtn.addEventListener('click', () => {
          if (practiceExpandedFor === quest.id) {
            practiceExpandedFor = null;
          } else {
            practiceExpandedFor = quest.id;
            if (!practiceStages.some((s) => s.id === selectedPracticeId)) {
              selectedPracticeId = practiceStages[0].id;
            }
          }
          render();
        });
        tiers.append(practiceBtn);
      }

      card.append(tiers);

      if (isPracticeOpen) {
        const accordion = el('div', 'quest-practice-accordion');
        const head = el('div', 'quest-practice-header');
        head.append(el('span', 'small-caps quiet', 'Individual Stage Practice'));

        const diffRow = el('div', 'quest-practice-diffs');
        for (const diff of DIFFICULTY_ORDER) {
          const dBtn = document.createElement('button');
          dBtn.type = 'button';
          dBtn.className = `quest-practice-diff-btn${selectedPracticeDiff === diff ? ' is-selected' : ''}`;
          dBtn.textContent = DIFF_LABEL[diff];
          dBtn.addEventListener('click', () => {
            selectedPracticeDiff = diff;
            render();
          });
          diffRow.append(dBtn);
        }
        head.append(diffRow);
        accordion.append(head);

        const stageList = el('div', 'quest-practice-list');
        practiceStages.forEach((stageQuest, idx) => {
          const isSel = stageQuest.id === selectedPracticeId;
          const cleared = Boolean(stageQuest.difficulties?.[selectedPracticeDiff]?.cleared);
          const row = document.createElement('button');
          row.type = 'button';
          row.className = `quest-practice-row${isSel ? ' is-selected' : ''}`;
          row.innerHTML = `
            <span class="quest-practice-num numerals">${idx + 1}</span>
            <span class="quest-practice-name">${stageQuest.title}</span>
            <span class="quest-practice-meta quiet">${stageQuest.stageStatHint ?? ''}${cleared ? ' <b class="quest-practice-clear">✓</b>' : ''}</span>
          `;
          row.addEventListener('click', () => {
            selectedPracticeId = stageQuest.id;
            render();
          });
          stageList.append(row);
        });
        accordion.append(stageList);

        const activeStage = practiceStages.find((s) => s.id === selectedPracticeId) ?? practiceStages[0];
        if (activeStage) {
          const pRewards = activeStage.difficulties?.[selectedPracticeDiff]?.rewards ?? {
            gold: 0,
            guildPoints: 0,
            xp: 0,
          };
          const footer = el('div', 'quest-practice-footer');
          const pInfo = el('div', 'quest-rewards');
          pInfo.innerHTML = `<b>${activeStage.title}</b> (${DIFF_LABEL[selectedPracticeDiff]})<br><span class="quiet">Up to <span class="gp-gold">${pRewards.gold}g</span> · <b class="numerals">${pRewards.guildPoints}</b> Guild Pts · <b class="numerals">${pRewards.xp}</b> XP</span><br><span class="quiet">Taking damage lowers gold; failing awards nothing.</span>`;
          const pEmbark = document.createElement('button');
          pEmbark.type = 'button';
          pEmbark.className = 'gp-btn gp-btn-primary';
          pEmbark.textContent = `Embark (${DIFF_LABEL[selectedPracticeDiff]})`;
          pEmbark.addEventListener('click', () => {
            modal.close({ silent: true });
            startQuest({ questId: activeStage.id, difficultyName: selectedPracticeDiff });
          });
          footer.append(pInfo, pEmbark);
          accordion.append(footer);
        }

        card.append(accordion);
      } else if (selectedQuestId === quest.id && quest.difficulties[selectedDiff]?.unlocked) {
        const rewards = quest.difficulties[selectedDiff].rewards;
        const dropText = (rewards.drops ?? [])
          .map((d) => `${ITEM_BY_ID[d.itemId]?.name ?? d.itemId} ×${d.qty}`)
          .join(', ');
        const salvageLine = dropText || quest.dynamicDropsNote || '';
        const preview = el('div', 'quest-preview');
        const info = el('div', 'quest-rewards');
        info.innerHTML = `Rewards: <span class="gp-gold">${rewards.gold}g</span> · <b class="numerals">${rewards.guildPoints}</b> Guild Pts · <b class="numerals">${rewards.xp}</b> XP${salvageLine ? `<br><span class="quiet">${dropText ? `Drops: ${dropText}` : salvageLine}</span>` : ''}`;

        const embark = document.createElement('button');
        embark.type = 'button';
        embark.className = 'gp-btn gp-btn-primary';
        embark.textContent = `Embark (${DIFF_LABEL[selectedDiff]})`;
        embark.addEventListener('click', () => {
          modal.close({ silent: true });
          startQuest({ questId: quest.id, difficultyName: selectedDiff });
        });

        preview.append(info, embark);
        card.append(preview);
      }

      list.append(card);
    }
    if (scrollTarget) {
      requestAnimationFrame(() => scrollTarget.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    }
  }

  render();
  return modal;
}
