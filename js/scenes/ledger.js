import { login, signup } from '../api.js';
import { ledger as copy } from '../copy.js';
import { finishAuth, pendingXp } from '../game.js';
import { createLifecycle, el } from '../scene-kit.js';

export const kind = 'story';
export const hud = false;

const NAME_RE = /^[A-Za-z]{3,24}$/;
const PASSCODE_MIN = 8;

let lc = null;

export function mount(root, ctx) {
  lc = createLifecycle();
  run(root, ctx);
}

async function run(root, ctx) {
  await ctx.ready;

  let mode = ctx.pendingSignup ? 'create' : 'login';

  const wrap = el('div', 'story ledger');
  wrap.append(el('h2', 'page-heading small-caps quiet', copy.heading));

  const invite = el('p', '', '');
  wrap.append(invite);

  const form = el('form', 'ledger-form');
  form.noValidate = true;

  const nameField = field(copy.nameLabel, 'text', 'name', {
    autocomplete: 'username',
    maxlength: 24,
    spellcheck: false,
  });
  const passField = field(copy.passcodeLabel, 'password', 'passcode', {
    autocomplete: mode === 'create' ? 'new-password' : 'current-password',
    minlength: PASSCODE_MIN,
  });

  const error = el('p', 'ledger-error quiet');
  error.hidden = true;
  error.setAttribute('role', 'alert');

  const submit = el('button', 'link-button ledger-submit', '');
  submit.type = 'submit';

  const switcher = el('button', 'link-button ledger-switch quiet', '');
  switcher.type = 'button';

  form.append(nameField.row, passField.row, error, submit);
  wrap.append(form);
  wrap.append(switcher);
  wrap.append(el('p', 'ledger-aside quiet', copy.nameHint));
  wrap.append(el('p', 'ledger-aside quiet', copy.passcodeHint));
  root.append(wrap);

  const paintMode = () => {
    invite.textContent = mode === 'create' ? copy.inviteCreate : copy.inviteLogin;
    submit.textContent = mode === 'create' ? copy.submitCreate : copy.submitLogin;
    switcher.textContent = mode === 'create' ? copy.switchToLogin : copy.switchToCreate;
    passField.input.autocomplete = mode === 'create' ? 'new-password' : 'current-password';
    error.hidden = true;
  };
  paintMode();

  nameField.input.focus({ preventScroll: true });

  lc.on(switcher, 'click', () => {
    if (submit.disabled) return;
    mode = mode === 'create' ? 'login' : 'create';
    paintMode();
    nameField.input.focus({ preventScroll: true });
  });

  // Hold here until signup or login succeeds.
  const adventurer = await new Promise((resolve) => {
    lc.on(form, 'submit', async (event) => {
      event.preventDefault();
      if (lc.disposed || submit.disabled) return;

      const name = nameField.input.value.trim();
      const passcode = passField.input.value;

      if (!NAME_RE.test(name)) {
        showError(error, copy.errors.name);
        nameField.input.focus({ preventScroll: true });
        return;
      }
      if (passcode.length < PASSCODE_MIN) {
        showError(error, copy.errors.passcode);
        passField.input.focus({ preventScroll: true });
        return;
      }

      error.hidden = true;
      submit.disabled = true;
      switcher.disabled = true;

      try {
        const result =
          mode === 'create'
            ? await signup({ name, passcode, xp: pendingXp() })
            : await login({ name, passcode });
        resolve(finishAuth(result));
      } catch (err) {
        showError(error, err.status ? err.message : copy.errors.network);
        submit.disabled = false;
        switcher.disabled = false;
        passField.input.focus({ preventScroll: true });
      }
    });
  });

  if (lc.disposed) return;

  wrap.classList.add('is-leaving');
  await lc.wait(420);
  wrap.remove();

  const welcome = el('div', 'story ledger ledger-welcome');
  welcome.append(el('h2', 'page-heading small-caps quiet', copy.heading));
  const line = el('p', '');
  if (mode === 'create') {
    line.append(copy.welcomeBefore);
    line.append(el('em', '', adventurer.name));
    line.append(copy.welcomeAfter);
  } else {
    line.append(copy.welcomeBackBefore);
    line.append(el('em', '', adventurer.name));
    line.append(copy.welcomeBackAfter);
  }
  welcome.append(line);
  welcome.append(el('p', 'quiet', copy.hold));
  root.append(welcome);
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
    input.setAttribute(key, String(value));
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
