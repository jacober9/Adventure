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

  const quests = guild?.quests ?? [];
  const equipped = guild?.adventurer?.equipped ?? {};
  const potions = (guild?.inventory ?? []).filter((i) => i.category === 'potion' && i.quantity > 0);

  const firstRecommended = quests.find((q) => recIds.has(q.id) && q.rankUnlocked);
  let selectedQuestId = firstRecommended?.id ?? quests[0]?.id ?? null;
  let selectedDiff = 'normal';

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
    for (const quest of quests) {
      const isRec = recStat && recIds.has(quest.id) && quest.rankUnlocked;
      const card = el(
        'article',
        `quest-card${quest.rankUnlocked ? '' : ' is-locked'}${isRec ? ' is-recommended' : ''}`,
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

      const tiers = el('div', 'quest-tiers');
      for (const diff of DIFFICULTY_ORDER) {
        const info = quest.difficulties[diff];
        const btn = document.createElement('button');
        btn.type = 'button';
        const isSel = selectedQuestId === quest.id && selectedDiff === diff;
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
          render();
        });
        tiers.append(btn);
      }
      card.append(tiers);

      if (selectedQuestId === quest.id && quest.difficulties[selectedDiff]?.unlocked) {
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
