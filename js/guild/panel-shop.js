// Merchant shop modal for Blacksmith, Apothecary, and Enchantment Workshop.

import { ITEMS, SHOP_META, rankIndex } from '../../shared/catalog.js';
import { buyItem, equipItem, sellItem } from '../api.js';
import { setGuildState } from '../game.js';
import { el } from '../scene-kit.js';
import { openModal } from './modal-shell.js';

export function openShopPanel(root, lc, { shopId, guild: initialGuild, onGuildChange, onClose } = {}) {
  const meta = SHOP_META[shopId] || SHOP_META.blacksmith;
  let guild = initialGuild;
  let tab = 'buy';
  let feedbackMsg = '';
  let feedbackErr = false;

  const modal = openModal(root, lc, {
    title: meta.title,
    subtitle: meta.subtitle,
    size: 'wide',
    onClose,
  });

  function updateGuild(next) {
    guild = setGuildState(next);
    onGuildChange?.(guild);
  }

  function ownedMap() {
    const map = new Map();
    for (const item of guild?.inventory ?? []) map.set(item.id, item.quantity);
    return map;
  }

  async function doBuy(item) {
    feedbackMsg = '';
    feedbackErr = false;
    try {
      const res = await buyItem(item.id, 1);
      updateGuild(res.guild);
      feedbackMsg = `Purchased ${item.name}.`;
    } catch (err) {
      feedbackMsg = err?.message || 'Purchase failed.';
      feedbackErr = true;
    }
    render();
  }

  async function doEquip(item) {
    feedbackMsg = '';
    feedbackErr = false;
    try {
      const res = await equipItem(item.category, item.id);
      updateGuild(res.guild);
      feedbackMsg = `Equipped ${item.name}.`;
    } catch (err) {
      feedbackMsg = err?.message || 'Could not equip item.';
      feedbackErr = true;
    }
    render();
  }

  async function doSell(item, qty) {
    feedbackMsg = '';
    feedbackErr = false;
    try {
      const res = await sellItem(item.id, qty);
      updateGuild(res.guild);
      feedbackMsg = `Sold ${item.name} ×${qty} for ${res.earned}g.`;
    } catch (err) {
      feedbackMsg = err?.message || 'Sale failed.';
      feedbackErr = true;
    }
    render();
  }

  function render() {
    modal.body.replaceChildren();
    const adv = guild?.adventurer;
    const gold = adv?.gold ?? 0;
    const rank = adv?.rank ?? 'F';
    const equipped = adv?.equipped ?? {};
    const owned = ownedMap();

    const purseRow = el('div', 'shop-purse');
    purseRow.innerHTML = `<span class="quiet">Your Purse</span><span class="gp-gold" style="font-size:1.3rem">${gold}g</span>`;
    modal.body.append(purseRow, el('p', 'shop-greeting', `“${meta.greeting}”`));

    const tabs = el('div', 'gp-tabs');
    const buyTab = document.createElement('button');
    buyTab.type = 'button';
    buyTab.className = `gp-tab${tab === 'buy' ? ' is-active' : ''}`;
    buyTab.textContent = 'Buy Wares';
    buyTab.addEventListener('click', () => {
      tab = 'buy';
      feedbackMsg = '';
      render();
    });

    const sellTab = document.createElement('button');
    sellTab.type = 'button';
    sellTab.className = `gp-tab${tab === 'sell' ? ' is-active' : ''}`;
    sellTab.textContent = 'Sell Materials';
    sellTab.addEventListener('click', () => {
      tab = 'sell';
      feedbackMsg = '';
      render();
    });

    tabs.append(buyTab, sellTab);
    modal.body.append(tabs);

    if (feedbackMsg) {
      modal.body.append(el('p', `gp-feedback${feedbackErr ? ' is-error' : ''}`, feedbackMsg));
    }

    const list = el('div', 'inv-list');
    if (tab === 'buy') {
      const wares = ITEMS.filter((item) => item.shop === shopId);
      for (const item of wares) {
        const qty = owned.get(item.id) ?? 0;
        const locked = rankIndex(rank) < rankIndex(item.minRank);
        const alreadyOwned = !item.stackable && qty > 0;
        const isEquipped = equipped[item.category] === item.id;
        const canAfford = gold >= item.buyPrice;

        const row = el('div', 'inv-row');
        const info = el('div', 'inv-row-meta');
        info.innerHTML = `
          <div class="inv-row-name">${item.name} ${locked ? `<span class="gp-badge small-caps">Requires Rank ${item.minRank}</span>` : qty > 0 ? `<span class="gp-badge small-caps">${item.stackable ? `Owned ×${qty}` : 'Owned'}</span>` : ''}</div>
          <div class="inv-row-effect">${item.effectSummary}</div>
          <p class="inv-row-desc">${item.description}</p>
        `;

        const actions = el('div', 'shop-actions');
        if (alreadyOwned) {
          if (['weapon', 'armor', 'enchantment'].includes(item.category)) {
            const eqBtn = document.createElement('button');
            eqBtn.type = 'button';
            eqBtn.className = `gp-btn${isEquipped ? ' gp-btn-quiet' : ' gp-btn-primary'}`;
            eqBtn.disabled = isEquipped;
            eqBtn.textContent = isEquipped ? 'Equipped' : 'Equip';
            eqBtn.addEventListener('click', () => doEquip(item));
            actions.append(eqBtn);
          } else {
            actions.append(el('span', 'quiet', 'Owned'));
          }
        } else {
          const buyBtn = document.createElement('button');
          buyBtn.type = 'button';
          buyBtn.className = 'gp-btn gp-btn-primary';
          buyBtn.disabled = locked || !canAfford;
          buyBtn.textContent = locked ? `Rank ${item.minRank}` : `Buy · ${item.buyPrice}g`;
          buyBtn.addEventListener('click', () => doBuy(item));
          actions.append(buyBtn);
        }

        row.append(info, actions);
        list.append(row);
      }
    } else {
      const sellables = (guild?.inventory ?? []).filter((item) => item.category === 'material' && item.sellPrice > 0);
      if (!sellables.length) {
        modal.body.append(el('p', 'gp-empty', 'You have no materials to sell. Clear contracts to gather salvage.'));
        return modal;
      }
      for (const item of sellables) {
        const row = el('div', 'inv-row');
        const info = el('div', 'inv-row-meta');
        info.innerHTML = `<div class="inv-row-name">${item.name} <b class="numerals">×${item.quantity}</b></div><p class="inv-row-desc">${item.sellPrice}g each</p>`;

        const actions = el('div', 'shop-actions');
        const oneBtn = document.createElement('button');
        oneBtn.type = 'button';
        oneBtn.className = 'gp-btn';
        oneBtn.textContent = `Sell 1 (+${item.sellPrice}g)`;
        oneBtn.addEventListener('click', () => doSell(item, 1));
        actions.append(oneBtn);

        if (item.quantity > 1) {
          const allBtn = document.createElement('button');
          allBtn.type = 'button';
          allBtn.className = 'gp-btn gp-btn-primary';
          allBtn.textContent = `Sell All (+${item.sellPrice * item.quantity}g)`;
          allBtn.addEventListener('click', () => doSell(item, item.quantity));
          actions.append(allBtn);
        }

        row.append(info, actions);
        list.append(row);
      }
    }

    modal.body.append(list);
  }

  render();
  return modal;
}
