// Guild Hall Table modal: Inventory & Equipment management.

import { ITEM_BY_ID } from '../../shared/catalog.js';
import { equipItem } from '../api.js';
import { setGuildState } from '../game.js';
import { el } from '../scene-kit.js';
import { openModal } from './modal-shell.js';

const SLOTS = [
  { key: 'weapon', label: 'Weapon' },
  { key: 'armor', label: 'Armor' },
  { key: 'enchantment', label: 'Enchantment' },
];

export function openInventoryPanel(root, lc, { guild: initialGuild, onGuildChange, onClose } = {}) {
  let guild = initialGuild;

  const modal = openModal(root, lc, {
    title: 'Guild Hall Table',
    subtitle: 'Equipment, Potions, Loot & Relics',
    size: 'wide',
    onClose,
  });

  const feedback = el('p', 'gp-feedback');
  feedback.hidden = true;

  async function toggleEquip(slot, itemId) {
    feedback.hidden = true;
    try {
      const res = await equipItem(slot, itemId);
      guild = setGuildState(res.guild);
      onGuildChange?.(guild);
      render();
    } catch (err) {
      feedback.textContent = err?.message || 'Could not update equipment.';
      feedback.className = 'gp-feedback is-error';
      feedback.hidden = false;
    }
  }

  function render() {
    modal.body.replaceChildren();
    const equipped = guild?.adventurer?.equipped ?? {};
    const inventory = guild?.inventory ?? [];

    // Active Equipment Slots
    const slotsGrid = el('div', 'inv-slots');
    for (const slot of SLOTS) {
      const item = equipped[slot.key] ? ITEM_BY_ID[equipped[slot.key]] : null;
      const box = el('div', 'inv-slot');
      box.append(el('span', 'inv-slot-label small-caps', slot.label));
      box.append(el('div', 'inv-slot-name', item ? item.name : 'Empty'));
      box.append(el('div', 'inv-slot-effect', item ? item.effectSummary : 'No modifier'));
      if (item) {
        const unequipBtn = document.createElement('button');
        unequipBtn.type = 'button';
        unequipBtn.className = 'gp-btn gp-btn-quiet';
        unequipBtn.textContent = 'Unequip';
        unequipBtn.addEventListener('click', () => toggleEquip(slot.key, null));
        box.append(unequipBtn);
      }
      slotsGrid.append(box);
    }
    modal.body.append(slotsGrid, feedback);

    const gear = inventory.filter((i) =>
      ['weapon', 'shield', 'armor', 'enchantment'].includes(i.category),
    );
    const potions = inventory.filter((i) => i.category === 'potion');
    const materials = inventory.filter((i) => i.category === 'material');
    const relics = inventory.filter((i) => i.category === 'relic');

    // Gear & Enchantments
    const gearSection = el('section', 'inv-section');
    gearSection.append(el('h3', 'small-caps', 'Gear & Enchantments'));
    if (!gear.length) {
      gearSection.append(el('p', 'gp-empty', 'None owned yet. Step outside to Bosmere Street to visit the Blacksmith or Enchanter.'));
    } else {
      const list = el('div', 'inv-list');
      for (const item of gear) {
        const isEquipped = equipped[item.category] === item.id;
        const row = el('div', 'inv-row');
        const meta = el('div', 'inv-row-meta');
        meta.innerHTML = `<div class="inv-row-name">${item.name} <span class="gp-badge small-caps">${item.category}</span></div><div class="inv-row-effect">${item.effectSummary}</div><p class="inv-row-desc">${item.description}</p>`;
        if (item.category === 'shield') {
          const carried = el('span', 'gp-badge small-caps', 'Carried');
          row.append(meta, carried);
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `gp-btn${isEquipped ? ' gp-btn-quiet' : ' gp-btn-primary'}`;
          btn.textContent = isEquipped ? 'Equipped' : 'Equip';
          btn.addEventListener('click', () => toggleEquip(item.category, isEquipped ? null : item.id));
          row.append(meta, btn);
        }
        list.append(row);
      }
      gearSection.append(list);
    }
    modal.body.append(gearSection);

    // Potions
    const potSection = el('section', 'inv-section');
    potSection.append(el('h3', 'small-caps', 'Potions (usable mid-challenge; sealed in Rank Trials)'));
    if (!potions.length) {
      potSection.append(el('p', 'gp-empty', 'No draughts packed. Visit the Apothecary on Bosmere Street.'));
    } else {
      const list = el('div', 'inv-list');
      for (const item of potions) {
        const row = el('div', 'inv-row');
        const meta = el('div', 'inv-row-meta');
        meta.innerHTML = `<div class="inv-row-name">${item.name} <b class="numerals">×${item.quantity}</b></div><div class="inv-row-effect">${item.effectSummary}</div><p class="inv-row-desc">${item.description}</p>`;
        row.append(meta);
        list.append(row);
      }
      potSection.append(list);
    }
    modal.body.append(potSection);

    // Materials
    const matSection = el('section', 'inv-section');
    matSection.append(el('h3', 'small-caps', 'Materials (sell to any merchant on Bosmere Street)'));
    if (!materials.length) {
      matSection.append(el('p', 'gp-empty', 'No salvage materials in your pack.'));
    } else {
      const list = el('div', 'inv-list');
      for (const item of materials) {
        const row = el('div', 'inv-row');
        const meta = el('div', 'inv-row-meta');
        meta.innerHTML = `<div class="inv-row-name">${item.name} <b class="numerals">×${item.quantity}</b></div><p class="inv-row-desc">${item.description}</p>`;
        const val = el('span', 'gp-gold', `${item.sellPrice * item.quantity}g total`);
        row.append(meta, val);
        list.append(row);
      }
      matSection.append(list);
    }
    modal.body.append(matSection);

    // Relics
    if (relics.length) {
      const relicSection = el('section', 'inv-section');
      relicSection.append(el('h3', 'small-caps', 'Relics'));
      const list = el('div', 'inv-list');
      for (const item of relics) {
        const row = el('div', 'inv-row inv-relic-row');
        const meta = el('div', 'inv-row-meta');
        meta.innerHTML = `<div class="inv-row-name">${item.name}</div><p class="inv-row-desc">${item.description}</p>`;
        row.append(meta);
        list.append(row);
      }
      relicSection.append(list);
      modal.body.append(relicSection);
    }
  }

  render();
  return modal;
}
