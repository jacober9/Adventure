// HUD, fixed bottom-left on every play scene: name, hearts, XP.
// Hover the name to open a short menu that rises above it.

const HEART_PATH =
  'M12 21.2S3.3 15.9 2 10.2C1.2 6.4 3.6 3.6 6.8 3.6c2 0 3.7 1 5.2 2.9 1.5-1.9 3.2-2.9 5.2-2.9 3.2 0 5.6 2.8 4.8 6.6C20.7 15.9 12 21.2 12 21.2Z';

const root = document.getElementById('hud');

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

const heartsEl = document.createElement('div');
heartsEl.className = 'hud-hearts';
heartsEl.setAttribute('role', 'img');

const xpEl = document.createElement('div');
xpEl.className = 'hud-xp';

root.append(identity, heartsEl, xpEl);

let maxHearts = 0;
let health = 0;
let currentName = 'You';
let handlers = {
  onIdentify: null,
  onAbandon: null,
  onGuild: null,
};

function makeHeart() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'heart');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', HEART_PATH);
  svg.append(path);
  return svg;
}

function paintHearts(animateLoss) {
  const hearts = heartsEl.children;
  for (let i = 0; i < hearts.length; i += 1) {
    const heart = hearts[i];
    const empty = i >= health;
    if (animateLoss && empty && !heart.classList.contains('is-empty')) {
      heart.classList.remove('is-lost');
      void heart.getBoundingClientRect(); // restart the animation
      heart.classList.add('is-lost');
    }
    heart.classList.toggle('is-empty', empty);
  }
  heartsEl.setAttribute('aria-label', `${health} of ${maxHearts} hearts`);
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
    menu.append(menuItem('Identify', () => handlers.onIdentify?.()));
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

/** Set how many hearts exist and how many are full. Used at the start of a run. */
export function setHearts(current, max = maxHearts) {
  if (max !== maxHearts) {
    maxHearts = max;
    heartsEl.replaceChildren(...Array.from({ length: max }, makeHeart));
  }
  const lost = current < health;
  health = Math.max(0, Math.min(current, maxHearts));
  paintHearts(lost);
}

export function setName(name) {
  currentName = name || 'You';
  nameBtn.textContent = currentName;
  paintMenu();
}

export function setXp(xp) {
  xpEl.innerHTML = `<b>${xp}</b> XP`;
}

export function showHud(visible) {
  root.hidden = !visible;
  document.documentElement.classList.toggle('has-hud', Boolean(visible));
  if (!visible) closeMenu();
}

paintMenu();
