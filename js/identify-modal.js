// Small sign-in modal opened from the HUD name. It never leaves the current scene.

import { login } from './api.js';
import { identify as copy, ledger as ledgerCopy } from './copy.js';
import { finishAuth, refreshGuildState } from './game.js';
import { claimGuestAttempts, flushPendingAttempts } from './telemetry/attempt-store.js';
import { createLifecycle, el } from './scene-kit.js';
import { openModal } from './guild/modal-shell.js';

const NAME_RE = /^[A-Za-z]{3,24}$/;
const PASSCODE_MIN = 8;

let active = null;

function makeField(labelText, type, name, attrs = {}) {
  const row = el('label', 'ledger-field');
  row.append(el('span', 'ledger-label small-caps', labelText));
  const input = document.createElement('input');
  input.className = 'ledger-input';
  input.type = type;
  input.name = name;
  input.required = true;
  for (const [key, value] of Object.entries(attrs)) {
    input.setAttribute(key, String(value));
  }
  row.append(input);
  return { row, input };
}

export function closeIdentifyModal() {
  active?.close();
}

export function openIdentifyModal({ inputMode = 'keyboard' } = {}) {
  if (active) return active;

  const host = document.getElementById('app') || document.body;
  const lc = createLifecycle();
  const modal = openModal(host, lc, {
    title: copy.title,
    subtitle: copy.subtitle,
    size: 'narrow',
    closeable: true,
    onClose: () => {
      lc.dispose();
      if (active === handle) active = null;
    },
  });
  modal.backdrop.classList.add('identify-modal-backdrop');

  const invite = el('p', 'quiet', copy.invite);
  const gate = el('p', 'identify-gate quiet', copy.mustRegisterFirst);

  const form = el('form', 'ledger-form');
  form.noValidate = true;

  const nameField = makeField(ledgerCopy.nameLabel, 'text', 'name', {
    autocomplete: 'username',
    autocorrect: 'off',
    autocapitalize: 'none',
    maxlength: 24,
    spellcheck: false,
  });
  const passField = makeField(ledgerCopy.passcodeLabel, 'password', 'passcode', {
    autocomplete: 'current-password',
    minlength: PASSCODE_MIN,
  });

  const error = el('p', 'gp-feedback is-error');
  error.hidden = true;
  error.setAttribute('role', 'alert');

  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'gp-btn gp-btn-primary';
  submit.textContent = copy.submit;

  form.append(nameField.row, passField.row, error, submit);
  modal.body.replaceChildren(invite, gate, form);

  if (inputMode !== 'touch') nameField.input.focus({ preventScroll: true });

  form.addEventListener(
    'submit',
    async (event) => {
      event.preventDefault();
      if (lc.disposed || submit.disabled) return;

      const name = nameField.input.value.trim();
      const passcode = passField.input.value;

      if (!NAME_RE.test(name)) {
        error.textContent = ledgerCopy.errors.name;
        error.hidden = false;
        return;
      }
      if (passcode.length < PASSCODE_MIN) {
        error.textContent = ledgerCopy.errors.passcode;
        error.hidden = false;
        return;
      }

      error.hidden = true;
      submit.disabled = true;

      try {
        const result = await login({ name, passcode });
        claimGuestAttempts().catch(() => {});
        flushPendingAttempts().catch(() => {});
        finishAuth(result);
        try {
          await refreshGuildState();
        } catch {
          // Guild Hall will fetch state on entry.
        }
        modal.close();
      } catch (err) {
        error.textContent = err?.status ? err.message : ledgerCopy.errors.network;
        error.hidden = false;
        submit.disabled = false;
      }
    },
    { signal: lc.signal },
  );

  const handle = {
    close() {
      modal.close();
    },
  };
  active = handle;
  return handle;
}
