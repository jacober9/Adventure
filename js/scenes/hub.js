import {
  listAdventures,
  me,
  setRecoveryEmail,
} from '../api.js';
import { ledger as copy } from '../copy.js';
import { finishAuth, startRun } from '../game.js';
import { el } from '../scene-kit.js';

/**
 * Adventure hub after a hard clear: catalog, recovery email, and a way back into the witch run.
 * Keeps the player on the ledger scene; does not navigate away except via startRun.
 */
export async function showHub(root, lc, { adventurer: initial } = {}) {
  const wrap = el('div', 'story ledger ledger-hub');
  wrap.append(el('h2', 'page-heading small-caps quiet', copy.hub.heading));
  wrap.append(el('p', '', copy.hub.intro));
  root.append(wrap);

  let adventurer = initial ?? (await me());
  if (!adventurer?.hardCleared) {
    wrap.append(el('p', 'ledger-error', copy.hub.locked));
    return;
  }

  const status = el('p', 'quiet ledger-hub-status', '');
  const paintStatus = () => {
    if (adventurer.recoveryEmailVerified) {
      status.textContent = copy.hub.emailVerified(adventurer.recoveryEmail);
    } else if (adventurer.recoveryEmail) {
      status.textContent = copy.hub.emailPending(adventurer.recoveryEmail);
    } else {
      status.textContent = copy.hub.emailNone;
    }
  };
  paintStatus();
  wrap.append(status);

  // ---- adventures ----
  const listWrap = el('div', 'hub-adventures');
  listWrap.append(el('h3', 'hub-subhead small-caps quiet', copy.hub.adventuresHeading));
  const list = el('ul', 'hub-list');
  listWrap.append(list);
  wrap.append(listWrap);

  try {
    const { adventures } = await listAdventures();
    for (const adventure of adventures ?? []) {
      const item = el('li', `hub-item${adventure.open ? '' : ' is-closed'}`);
      item.append(el('span', 'hub-item-title', adventure.title));
      item.append(el('p', 'quiet hub-item-blurb', adventure.blurb));
      if (adventure.open && adventure.id === 'witch') {
        const play = el('button', 'link-button', copy.hub.playWitch);
        play.type = 'button';
        item.append(play);
        lc.on(play, 'click', () => startRun('hard', 'cliff'));
      }
      list.append(item);
    }
  } catch (err) {
    list.append(el('li', 'ledger-error', err.message || copy.errors.network));
  }

  // ---- recovery email ----
  const emailSection = el('div', 'hub-email');
  emailSection.append(el('h3', 'hub-subhead small-caps quiet', copy.hub.emailHeading));
  emailSection.append(el('p', 'quiet', copy.hub.emailInvite));

  const form = el('form', 'ledger-form hub-email-form');
  form.noValidate = true;
  const emailField = field(copy.hub.emailLabel, 'email', 'email', {
    autocomplete: 'email',
    autocorrect: 'off',
    autocapitalize: 'none',
    enterkeyhint: 'send',
    value: adventurer.recoveryEmail || '',
  });
  const error = el('p', 'ledger-error quiet');
  error.hidden = true;
  error.setAttribute('role', 'alert');
  const note = el('p', 'ledger-aside quiet');
  note.hidden = true;
  const submit = el('button', 'link-button ledger-submit', copy.hub.emailSubmit);
  submit.type = 'submit';
  form.append(emailField.row, error, note, submit);
  emailSection.append(form);
  wrap.append(emailSection);

  lc.on(form, 'submit', async (event) => {
    event.preventDefault();
    if (lc.disposed || submit.disabled) return;
    const email = emailField.input.value.trim();
    if (!email) {
      showError(error, copy.hub.errors.email);
      note.hidden = true;
      return;
    }
    error.hidden = true;
    note.hidden = true;
    submit.disabled = true;
    try {
      const updated = await setRecoveryEmail(email);
      adventurer = finishAuth(updated);
      paintStatus();
      note.textContent = copy.hub.emailSent;
      note.hidden = false;
    } catch (err) {
      showError(error, err.status ? err.message : copy.errors.network);
    } finally {
      submit.disabled = false;
    }
  });
}

function field(labelText, type, name, attrs = {}) {
  const row = el('label', 'ledger-field');
  row.append(el('span', 'ledger-label small-caps', labelText));
  const input = document.createElement('input');
  input.className = 'ledger-input';
  input.type = type;
  input.name = name;
  input.required = true;
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'value') input.value = value;
    else input.setAttribute(key, String(value));
  }
  row.append(input);
  return { row, input };
}

function showError(node, message) {
  node.textContent = message;
  node.hidden = false;
}
