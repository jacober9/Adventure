// HUD, fixed bottom-left on every play scene: name, hearts (with fractional fill), XP,
// optional Rank Exam seal, shield badge, and potion quick-use pills.

const SVG_NS = 'http://www.w3.org/2000/svg';
const HEART_PATH =
  'M12 21.2S3.3 15.9 2 10.2C1.2 6.4 3.6 3.6 6.8 3.6c2 0 3.7 1 5.2 2.9 1.5-1.9 3.2-2.9 5.2-2.9 3.2 0 5.6 2.8 4.8 6.6C20.7 15.9 12 21.2 12 21.2Z';

const root = document.getElementById('hud');

const examBadge = document.createElement('div');
examBadge.className = 'hud-exam-badge small-caps';
examBadge.textContent = 'Rank Exam — Unassisted';
examBadge.hidden = true;

const identity = document.createElement('div');
identity.className = 'hud-identity';

const nameBtn = document.createElement('button');
nameBtn.type = 'button';
nameBtn.className = 'hud-name small-caps';
nameBtn.setAttribute('aria-haspopup', 'menu');
nameBtn.setAttribute('aria-expanded', 'false');

const menu = document.createElement('ul');
menu.className = 'hud-menu';
menu.setAttribute('role', 'menu');

identity.append(nameBtn, menu);

const heartsRow = document.createElement('div');
heartsRow.className = 'hud-hearts-row';

const heartsEl = document.createElement('div');
heartsEl.className = 'hud-hearts';
heartsEl.setAttribute('role', 'img');

const shieldBadge = document.createElement('span');
shieldBadge.className = 'hud-shield-badge small-caps';
shieldBadge.hidden = true;

heartsRow.append(heartsEl, shieldBadge);

const statsRow = document.createElement('div');
statsRow.className = 'hud-stats-row';

const xpEl = document.createElement('span');
xpEl.className = 'hud-xp';

const goldEl = document.createElement('span');
goldEl.className = 'hud-gold';
goldEl.hidden = true;

statsRow.append(xpEl, goldEl);

const potionsEl = document.createElement('div');
potionsEl.className = 'hud-potions';
potionsEl.hidden = true;

root.append(examBadge, identity, heartsRow, statsRow, potionsEl);

let maxHearts = 0;
let health = 0;
let currentName = 'You';
let currentKind = 'story';
let examActive = false;
let currentPotions = [];
let potionHandler = null;
let handlers = {
  onIdentify: null,
  onAbandon: null,
  onGuild: null,
};

const SHORT_POTION_LABEL = {
  potion_mending: 'Mend',
  potion_focus: 'Focus',
  potion_aegis: 'Aegis',
};

function makeHeart(index) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'heart');
  svg.setAttribute('aria-hidden', 'true');

  const clipId = `hud-heart-clip-${index}`;
  const defs = document.createElementNS(SVG_NS, 'defs');
  const clipPath = document.createElementNS(SVG_NS, 'clipPath');
  clipPath.setAttribute('id', clipId);
  const rect = document.createElementNS(SVG_NS, 'rect');
  rect.setAttribute('x', '0');
  rect.setAttribute('y', '0');
  rect.setAttribute('width', '24');
  rect.setAttribute('height', '24');
  clipPath.append(rect);
  defs.append(clipPath);

  const outline = document.createElementNS(SVG_NS, 'path');
  outline.setAttribute('d', HEART_PATH);
  outline.setAttribute('class', 'heart-outline');

  const fill = document.createElementNS(SVG_NS, 'path');
  fill.setAttribute('d', HEART_PATH);
  fill.setAttribute('class', 'heart-fill');
  fill.setAttribute('clip-path', `url(#${clipId})`);

  svg.append(defs, outline, fill);
  return svg;
}

function formatHealth(value) {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, '');
}

function paintHearts(animateLoss, previousHealth) {
  const hearts = heartsEl.children;
  for (let i = 0; i < hearts.length; i += 1) {
    const heart = hearts[i];
    const ratio = Math.max(0, Math.min(1, health - i));
    const prevRatio = Math.max(0, Math.min(1, previousHealth - i));
    const empty = ratio <= 0.001;
    const partial = ratio > 0.001 && ratio < 0.999;

    const clipRect = heart.querySelector('clipPath rect');
    if (clipRect) clipRect.setAttribute('width', (ratio * 24).toFixed(2));

    if (animateLoss && ratio < prevRatio - 0.001) {
      heart.classList.remove('is-lost');
      void heart.getBoundingClientRect();
      heart.classList.add('is-lost');
    }
    heart.classList.toggle('is-empty', empty);
    heart.classList.toggle('is-partial', partial);
  }
  heartsEl.setAttribute('aria-label', `${formatHealth(health)} of ${maxHearts} hearts`);
}

function paintPotions() {
  const show = currentKind === 'challenge' && !examActive && currentPotions.length > 0;
  potionsEl.hidden = !show;
  potionsEl.replaceChildren();
  if (!show) return;

  for (const potion of currentPotions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hud-potion-btn';
    btn.title = `${potion.name}: ${potion.effectSummary}`;
    btn.setAttribute('aria-label', `Use ${potion.name} (${potion.quantity} left)`);
    const label = SHORT_POTION_LABEL[potion.id] || potion.name;
    btn.innerHTML = `<span class="hud-potion-name">${label}</span> <b class="numerals">${potion.quantity}</b>`;
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      potionHandler?.(potion.id);
    });
    potionsEl.append(btn);
  }
}

function menuItem(label, onClick) {
  const item = document.createElement('li');
  item.setAttribute('role', 'none');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'hud-menu-item';
  button.setAttribute('role', 'menuitem');
  button.textContent = label;
  button.addEventListener('click', (event) => {
    event.preventDefault();
    closeMenu();
    onClick?.();
  });
  item.append(button);
  return item;
}

function paintMenu() {
  const signedIn = currentName !== 'You';
  menu.replaceChildren();
  if (signedIn) {
    menu.append(
      menuItem('Abandon', () => handlers.onAbandon?.()),
      menuItem('Return to the guild', () => handlers.onGuild?.()),
    );
  } else {
    menu.append(menuItem('Identify yourself', () => handlers.onIdentify?.()));
  }
}

let closeTimer = 0;

function isTouchMode() {
  return document.documentElement.classList.contains('input-touch');
}

function openMenu() {
  window.clearTimeout(closeTimer);
  nameBtn.setAttribute('aria-expanded', 'true');
  identity.classList.add('is-open');
}

function closeMenu() {
  window.clearTimeout(closeTimer);
  nameBtn.setAttribute('aria-expanded', 'false');
  identity.classList.remove('is-open');
}

function scheduleClose() {
  window.clearTimeout(closeTimer);
  closeTimer = window.setTimeout(closeMenu, 120);
}

// Hover opens on keyboard; a tap synthesizes enter+leave and would slam the menu shut.
identity.addEventListener('mouseenter', () => {
  if (isTouchMode()) return;
  openMenu();
});
identity.addEventListener('mouseleave', () => {
  if (isTouchMode()) return;
  scheduleClose();
});
nameBtn.addEventListener('focus', () => {
  if (isTouchMode()) return;
  openMenu();
});
identity.addEventListener('focusout', (event) => {
  if (!identity.contains(event.relatedTarget)) scheduleClose();
});
nameBtn.addEventListener('click', (event) => {
  if (!isTouchMode()) return;
  event.stopPropagation();
  if (identity.classList.contains('is-open')) closeMenu();
  else openMenu();
});
document.addEventListener('pointerdown', (event) => {
  if (!identity.classList.contains('is-open')) return;
  if (!identity.contains(event.target)) closeMenu();
});
nameBtn.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeMenu();
    nameBtn.blur();
  }
  if (event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    openMenu();
    menu.querySelector('button')?.focus();
  }
});

/** Wire Identify / Abandon / Return to the guild. */
export function bindIdentityMenu(next) {
  handlers = { ...handlers, ...next };
  paintMenu();
}

/** Set how many hearts exist and how many are full (supports fractional health). */
export function setHearts(current, max = maxHearts) {
  const safeMax = Math.max(1, Math.round(max));
  if (safeMax !== maxHearts) {
    maxHearts = safeMax;
    heartsEl.replaceChildren(...Array.from({ length: safeMax }, (_, i) => makeHeart(i)));
  }
  const previousHealth = health;
  const lost = current < previousHealth - 0.001;
  health = Math.max(0, Math.min(current, maxHearts));
  paintHearts(lost, previousHealth);
}

export function setName(name) {
  currentName = name || 'You';
  nameBtn.textContent = currentName;
  paintMenu();
}

export function setXp(xp) {
  xpEl.innerHTML = `<b class="numerals">${xp}</b> XP`;
}

export function setGold(gold) {
  if (gold === null || gold === undefined) {
    goldEl.hidden = true;
    goldEl.textContent = '';
    return;
  }
  const safe = Math.max(0, Math.round(Number(gold) || 0));
  goldEl.hidden = false;
  goldEl.innerHTML = `<b class="numerals">${safe}</b>g`;
}

export function setExamMode(active) {
  examActive = Boolean(active);
  examBadge.hidden = !examActive;
  paintPotions();
}

export function setShieldCharges(count) {
  const n = Math.max(0, Math.round(count || 0));
  shieldBadge.hidden = n === 0;
  shieldBadge.textContent = n === 1 ? 'Ward' : `Ward ×${n}`;
}

export function setHudMode(kind) {
  currentKind = kind || 'story';
  paintPotions();
}

export function setPotions(list, onUse) {
  currentPotions = Array.isArray(list) ? list.filter((p) => p && p.quantity > 0) : [];
  if (onUse !== undefined) potionHandler = onUse;
  paintPotions();
}

export function showHud(visible) {
  root.hidden = !visible;
  document.documentElement.classList.toggle('has-hud', Boolean(visible));
  if (!visible) closeMenu();
}

paintMenu();
