// Registration, returning login, passcode recovery, and recovery email management modal.

import { forgotPasscode, login, setRecoveryEmail, signup } from '../api.js';
import { ledger as copy } from '../copy.js';
import { finishAuth, getRunMetricsSummary, getState, pendingXp, refreshGuildState } from '../game.js';
import {
  claimGuestAttempts,
  clearGuestAttempts,
  flushPendingAttempts,
  peekGuestAttempts,
} from '../telemetry/attempt-store.js';
import { el } from '../scene-kit.js';
import { openModal } from './modal-shell.js';

const NAME_RE = /^[A-Za-z]{3,24}$/;
const PASSCODE_MIN = 8;

function makeField(labelText, type, name, attrs = {}) {
  const row = el('label', 'ledger-field');
  row.append(el('span', 'ledger-label small-caps', labelText));
  const input = document.createElement('input');
  input.className = 'ledger-input';
  input.type = type;
  input.name = name;
  input.required = true;
  for (const [k, v] of Object.entries(attrs)) {
    input.setAttribute(k, String(v));
  }
  row.append(input);
  return { row, input };
}

export function openRegisterPanel(
  root,
  lc,
  {
    initialMode = 'create',
    closeable = true,
    inputMode = 'keyboard',
    allowCreate = initialMode === 'create',
    onSuccess,
    onClose,
  } = {},
) {
  let mode = initialMode === 'create' && !allowCreate ? 'login' : initialMode;

  const modal = openModal(root, lc, {
    title: mode === 'account' ? 'Guild Registrar Ledger' : 'Adventurer Registration',
    subtitle: mode === 'account' ? 'Recovery Email & Account Seal' : 'Sign Maren’s ledger to join Bosmere Guild',
    size: 'narrow',
    closeable,
    onClose,
  });

  function renderAccount() {
    modal.setTitle('Guild Registrar Ledger', 'Recovery Email & Account Seal');
    const st = getState();
    const wrap = el('div', '');

    let statusText = copy.hub.emailNone;
    if (st.recoveryEmail && st.recoveryEmailVerified) {
      statusText = copy.hub.emailVerified(st.recoveryEmail);
    } else if (st.recoveryEmail) {
      statusText = copy.hub.emailPending(st.recoveryEmail);
    }

    wrap.append(el('p', 'ledger-hub-status quiet', statusText));
    wrap.append(el('p', '', copy.hub.emailInvite));

    const form = el('form', 'ledger-form hub-email-form');
    form.noValidate = true;
    const emailField = makeField(copy.hub.emailLabel, 'email', 'email', {
      autocomplete: 'email',
      placeholder: 'you@example.com',
    });
    if (st.recoveryEmail) emailField.input.value = st.recoveryEmail;

    const feedback = el('p', 'gp-feedback');
    feedback.hidden = true;
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'gp-btn gp-btn-primary';
    submit.textContent = copy.hub.emailSubmit;

    form.append(emailField.row, feedback, submit);
    wrap.append(form);
    modal.body.replaceChildren(wrap);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = emailField.input.value.trim();
      if (!email) {
        feedback.textContent = copy.hub.errors.email;
        feedback.className = 'gp-feedback is-error';
        feedback.hidden = false;
        return;
      }
      submit.disabled = true;
      feedback.hidden = true;
      try {
        const updated = await setRecoveryEmail(email);
        finishAuth(updated);
        try {
          await refreshGuildState();
        } catch {
          // ignore
        }
        feedback.textContent = updated.sent ? copy.hub.emailSent : copy.hub.emailVerified(updated.recoveryEmail);
        feedback.className = 'gp-feedback';
        feedback.hidden = false;
      } catch (err) {
        feedback.textContent = err?.message || copy.errors.network;
        feedback.className = 'gp-feedback is-error';
        feedback.hidden = false;
      } finally {
        submit.disabled = false;
      }
    });
  }

  function renderAuth() {
    modal.setTitle(
      mode === 'create' ? 'Register as an Adventurer' : mode === 'forgot' ? 'Passcode Recovery' : 'Returning Adventurer',
      'Maren’s Ledger — Bosmere Guild Hall',
    );

    const form = el('form', 'ledger-form');
    form.noValidate = true;

    const invite = el(
      'p',
      'quiet',
      mode === 'create' ? copy.inviteCreate : mode === 'forgot' ? copy.inviteForgot : copy.inviteLogin,
    );
    const gate =
      mode === 'login' || mode === 'forgot' ? el('p', 'identify-gate quiet', copy.mustRegisterFirst) : null;

    const nameField = makeField(copy.nameLabel, 'text', 'name', {
      autocomplete: 'username',
      autocorrect: 'off',
      autocapitalize: 'none',
      maxlength: 24,
      spellcheck: false,
    });
    const passField = makeField(copy.passcodeLabel, 'password', 'passcode', {
      autocomplete: mode === 'create' ? 'new-password' : 'current-password',
      minlength: PASSCODE_MIN,
    });

    const error = el('p', 'gp-feedback is-error');
    error.hidden = true;
    error.setAttribute('role', 'alert');
    const note = el('p', 'gp-feedback');
    note.hidden = true;

    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'gp-btn gp-btn-primary';
    submit.textContent =
      mode === 'create' ? copy.submitCreate : mode === 'forgot' ? copy.submitForgot : copy.submitLogin;

    const switches = el('div', 'ledger-switches');
    const switchBtn = document.createElement('button');
    switchBtn.type = 'button';
    switchBtn.className = 'link-button ledger-switch quiet';
    switchBtn.textContent =
      mode === 'forgot' ? copy.switchFromForgot : mode === 'create' ? copy.switchToLogin : copy.switchToCreate;
    if (mode === 'create' || mode === 'forgot' || allowCreate) switches.append(switchBtn);

    let forgotBtn = null;
    if (mode === 'login') {
      forgotBtn = document.createElement('button');
      forgotBtn.type = 'button';
      forgotBtn.className = 'link-button ledger-switch quiet';
      forgotBtn.textContent = copy.switchToForgot;
      switches.append(forgotBtn);
    }

    form.append(nameField.row);
    if (mode !== 'forgot') form.append(passField.row);
    form.append(error, note, submit);

    const hints = el('div', '');
    hints.append(el('p', 'ledger-aside quiet', copy.nameHint));
    if (mode !== 'forgot') hints.append(el('p', 'ledger-aside quiet', copy.passcodeHint));

    modal.body.replaceChildren(...[invite, gate, form, switches, hints].filter(Boolean));

    if (inputMode !== 'touch') nameField.input.focus({ preventScroll: true });

    switchBtn.addEventListener('click', () => {
      if (mode === 'forgot') mode = 'login';
      else if (mode === 'create') mode = 'login';
      else if (allowCreate) mode = 'create';
      renderAuth();
    });
    forgotBtn?.addEventListener('click', () => {
      mode = 'forgot';
      renderAuth();
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const name = nameField.input.value.trim();
      const passcode = passField.input.value;

      if (!NAME_RE.test(name)) {
        error.textContent = copy.errors.name;
        error.hidden = false;
        return;
      }
      if (mode !== 'forgot' && passcode.length < PASSCODE_MIN) {
        error.textContent = copy.errors.passcode;
        error.hidden = false;
        return;
      }

      error.hidden = true;
      note.hidden = true;
      submit.disabled = true;

      try {
        if (mode === 'forgot') {
          await forgotPasscode(name);
          note.textContent = copy.forgotSent;
          note.hidden = false;
          submit.disabled = false;
          return;
        }

        if (mode === 'create' && !getState().pendingSignup) {
          error.textContent = copy.mustRegisterFirst;
          error.hidden = false;
          submit.disabled = false;
          return;
        }

        const guestAttempts = mode === 'create' ? peekGuestAttempts() : [];
        const result =
          mode === 'create'
            ? await signup({
                name,
                passcode,
                xp: pendingXp(),
                metrics: getRunMetricsSummary(),
                attempts: guestAttempts,
              })
            : await login({ name, passcode });

        if (mode === 'create' && guestAttempts.length > 0) {
          clearGuestAttempts();
        } else if (mode === 'login') {
          claimGuestAttempts().catch(() => {});
        }
        flushPendingAttempts().catch(() => {});

        const adventurer = finishAuth(result);
        let guild = null;
        try {
          guild = await refreshGuildState();
        } catch {
          // ignore
        }
        modal.close({ silent: true });
        onSuccess?.({ mode, adventurer, guild });
      } catch (err) {
        error.textContent = err?.status ? err.message : copy.errors.network;
        error.hidden = false;
        submit.disabled = false;
      }
    });
  }

  if (mode === 'account') renderAccount();
  else renderAuth();

  return modal;
}
