import {
  forgotPasscode,
  login,
  resetPasscode,
  signup,
  verifyRecoveryEmail,
} from '../api.js';
import { ledger as copy } from '../copy.js';
import {
  finishAuth,
  getState,
  pendingXp,
  startRun,
  takeRecoveryIntent,
} from '../game.js';
import { createLifecycle, el } from '../scene-kit.js';
import { showHub } from './hub.js';

export const kind = 'story';
export const hud = false;

const NAME_RE = /^[A-Za-z]{3,24}$/;
const PASSCODE_MIN = 8;

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx);
}

function focusField(node, inputMode, { onError = false } = {}) {
  if (inputMode === 'touch') {
    // Avoid popping the soft keyboard on initial scene mount; scroll to the field on validation error.
    if (!onError) return;
    node.focus({ preventScroll: false });
    node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }
  node.focus({ preventScroll: true });
}

async function run(root, ctx) {
  await ctx.ready;

  const intent = takeRecoveryIntent();
  if (intent?.purpose === 'verify' && intent.token) {
    await handleVerify(root, intent.token);
    if (lc.disposed) return;
  }
  if (intent?.purpose === 'reset' && intent.token) {
    await handleReset(root, intent.token, ctx.inputMode);
    if (lc.disposed) return;
    // After reset they have a session; fall through to hub or hard invite.
  }

  const state = getState();
  if (state.name !== 'You' && state.hardCleared && !ctx.pendingSignup) {
    await showHub(root, lc, { adventurer: stateToAdventurer(state) });
    return;
  }

  let mode = ctx.pendingSignup ? 'create' : intent?.purpose === 'forgot' ? 'forgot' : 'login';

  const wrap = el('div', 'story ledger');
  wrap.append(el('h2', 'page-heading small-caps quiet', copy.heading));

  const invite = el('p', '', '');
  wrap.append(invite);

  const form = el('form', 'ledger-form');
  form.noValidate = true;

  const nameField = field(copy.nameLabel, 'text', 'name', {
    autocomplete: 'username',
    autocorrect: 'off',
    autocapitalize: 'none',
    enterkeyhint: 'next',
    maxlength: 24,
    spellcheck: false,
  });
  const passField = field(copy.passcodeLabel, 'password', 'passcode', {
    autocomplete: 'current-password',
    enterkeyhint: 'go',
    minlength: PASSCODE_MIN,
  });

  const error = el('p', 'ledger-error quiet');
  error.hidden = true;
  error.setAttribute('role', 'alert');
  const note = el('p', 'ledger-aside quiet');
  note.hidden = true;

  const submit = el('button', 'link-button ledger-submit', '');
  submit.type = 'submit';

  const switcher = el('button', 'link-button ledger-switch quiet', '');
  switcher.type = 'button';
  const forgotSwitch = el('button', 'link-button ledger-switch quiet', copy.switchToForgot);
  forgotSwitch.type = 'button';

  const switches = el('div', 'ledger-switches');
  switches.append(switcher, forgotSwitch);

  form.append(nameField.row, passField.row, error, note, submit);
  wrap.append(form);
  wrap.append(switches);
  wrap.append(el('p', 'ledger-aside quiet', copy.nameHint));
  const passHint = el('p', 'ledger-aside quiet', copy.passcodeHint);
  wrap.append(passHint);
  root.append(wrap);

  const paintMode = () => {
    invite.textContent =
      mode === 'create'
        ? copy.inviteCreate
        : mode === 'forgot'
          ? copy.inviteForgot
          : copy.inviteLogin;
    submit.textContent =
      mode === 'create'
        ? copy.submitCreate
        : mode === 'forgot'
          ? copy.submitForgot
          : copy.submitLogin;
    switcher.textContent =
      mode === 'forgot'
        ? copy.switchFromForgot
        : mode === 'create'
          ? copy.switchToLogin
          : copy.switchToCreate;
    forgotSwitch.hidden = mode === 'forgot' || mode === 'create';
    passField.row.hidden = mode === 'forgot';
    passHint.hidden = mode === 'forgot';
    passField.input.required = mode !== 'forgot';
    passField.input.autocomplete =
      mode === 'create' ? 'new-password' : 'current-password';
    error.hidden = true;
    note.hidden = true;
  };
  paintMode();

  focusField(nameField.input, ctx.inputMode);

  lc.on(switcher, 'click', () => {
    if (submit.disabled) return;
    if (mode === 'forgot') mode = 'login';
    else mode = mode === 'create' ? 'login' : 'create';
    paintMode();
    focusField(nameField.input, ctx.inputMode);
  });

  lc.on(forgotSwitch, 'click', () => {
    if (submit.disabled) return;
    mode = 'forgot';
    paintMode();
    focusField(nameField.input, ctx.inputMode);
  });

  const submitted = await new Promise((resolveMode) => {
    lc.on(form, 'submit', async (event) => {
      event.preventDefault();
      if (lc.disposed || submit.disabled) return;

      const name = nameField.input.value.trim();
      const passcode = passField.input.value;

      if (!NAME_RE.test(name)) {
        showError(error, copy.errors.name);
        focusField(nameField.input, ctx.inputMode, { onError: true });
        return;
      }
      if (mode !== 'forgot' && passcode.length < PASSCODE_MIN) {
        showError(error, copy.errors.passcode);
        focusField(passField.input, ctx.inputMode, { onError: true });
        return;
      }

      error.hidden = true;
      note.hidden = true;
      submit.disabled = true;
      switcher.disabled = true;
      forgotSwitch.disabled = true;

      try {
        if (mode === 'forgot') {
          await forgotPasscode(name);
          note.textContent = copy.forgotSent;
          note.hidden = false;
          submit.disabled = false;
          switcher.disabled = false;
          forgotSwitch.disabled = false;
          return;
        }

        const result =
          mode === 'create'
            ? await signup({ name, passcode, xp: pendingXp() })
            : await login({ name, passcode });
        resolveMode({ mode, adventurer: finishAuth(result) });
      } catch (err) {
        showError(error, err.status ? err.message : copy.errors.network);
        submit.disabled = false;
        switcher.disabled = false;
        forgotSwitch.disabled = false;
        focusField((mode === 'forgot' ? nameField : passField).input, ctx.inputMode, { onError: true });
      }
    });
  });

  if (lc.disposed) return;

  const { mode: authMode, adventurer } = submitted;

  wrap.classList.add('is-leaving');
  await lc.wait(420);
  wrap.remove();

  if (adventurer.hardCleared) {
    await showHub(root, lc, { adventurer });
    return;
  }

  const welcome = el('div', 'story ledger ledger-welcome');
  welcome.append(el('h2', 'page-heading small-caps quiet', copy.heading));
  const line = el('p', '');
  if (authMode === 'create') {
    line.append(copy.welcomeBefore);
    line.append(el('em', '', adventurer.name));
    line.append(copy.welcomeAfter);
  } else {
    line.append(copy.welcomeBackBefore);
    line.append(el('em', '', adventurer.name));
    line.append(copy.welcomeBackAfter);
  }
  welcome.append(line);
  welcome.append(el('p', '', copy.hardInvite));
  const cta = el('button', 'link-button', copy.hardCta);
  cta.type = 'button';
  const actions = el('p', 'page-actions');
  actions.append(cta);
  welcome.append(actions);
  root.append(welcome);
  focusField(cta, ctx.inputMode);

  await new Promise((resolve) => {
    lc.on(cta, 'click', () => resolve());
    lc.on(window, 'keydown', (event) => {
      if (event.key === 'Enter' && !event.repeat) {
        event.preventDefault();
        resolve();
      }
    });
  });

  if (lc.disposed) return;
  startRun('hard', 'cliff');
}

async function handleVerify(root, token) {
  const wrap = el('div', 'story ledger');
  wrap.append(el('h2', 'page-heading small-caps quiet', copy.heading));
  root.append(wrap);
  try {
    const adventurer = await verifyRecoveryEmail(token);
    finishAuth(adventurer);
    wrap.append(el('p', '', copy.verifyOk));
  } catch {
    wrap.append(el('p', 'ledger-error', copy.verifyFail));
  }
  await lc.wait(2200);
  if (!lc.disposed) wrap.remove();
}

async function handleReset(root, token, inputMode = 'keyboard') {
  const wrap = el('div', 'story ledger');
  wrap.append(el('h2', 'page-heading small-caps quiet', copy.heading));
  wrap.append(el('p', '', copy.resetInvite));

  const form = el('form', 'ledger-form');
  form.noValidate = true;
  const passField = field(copy.passcodeLabel, 'password', 'passcode', {
    autocomplete: 'new-password',
    minlength: PASSCODE_MIN,
  });
  const error = el('p', 'ledger-error quiet');
  error.hidden = true;
  const submit = el('button', 'link-button ledger-submit', copy.resetSubmit);
  submit.type = 'submit';
  form.append(passField.row, error, submit);
  wrap.append(form);
  wrap.append(el('p', 'ledger-aside quiet', copy.passcodeHint));
  root.append(wrap);
  focusField(passField.input, inputMode);

  await new Promise((resolve) => {
    lc.on(form, 'submit', async (event) => {
      event.preventDefault();
      if (lc.disposed || submit.disabled) return;
      const passcode = passField.input.value;
      if (passcode.length < PASSCODE_MIN) {
        showError(error, copy.errors.passcode);
        return;
      }
      error.hidden = true;
      submit.disabled = true;
      try {
        const adventurer = await resetPasscode({ token, passcode });
        finishAuth(adventurer);
        wrap.replaceChildren(
          el('h2', 'page-heading small-caps quiet', copy.heading),
          el('p', '', copy.resetOk),
        );
        await lc.wait(1600);
        resolve();
      } catch (err) {
        showError(error, err.status ? err.message : copy.errors.network);
        submit.disabled = false;
      }
    });
  });

  if (!lc.disposed) wrap.remove();
}

function stateToAdventurer(state) {
  return {
    name: state.name,
    xp: state.baseXp + state.runXp,
    hardCleared: state.hardCleared,
    recoveryEmail: state.recoveryEmail,
    recoveryEmailVerified: state.recoveryEmailVerified,
  };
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

export function unmount() {
  lc?.dispose();
  lc = null;
}
