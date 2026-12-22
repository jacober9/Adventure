// Accessible dark-parchment modal shell for Adventurers' Guild panels.

import { el } from '../scene-kit.js';

export function openModal(
  root,
  lc,
  { title, subtitle = '', size = '', closeable = true, onClose } = {},
) {
  const previousFocus = document.activeElement;
  const backdrop = el('div', 'guild-modal-backdrop');
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const panel = el('div', `guild-modal${size ? ` is-${size}` : ''}`);
  const header = el('div', 'guild-modal-header');
  const titleWrap = el('div', '');
  const titleEl = el('h2', 'guild-modal-title', title || '');
  titleWrap.append(titleEl);
  if (subtitle) titleWrap.append(el('p', 'guild-modal-subtitle', subtitle));
  header.append(titleWrap);

  let closeBtn = null;
  if (closeable) {
    closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'guild-modal-close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.innerHTML = '&times;';
    header.append(closeBtn);
  }

  const body = el('div', 'guild-modal-body');
  panel.append(header, body);
  backdrop.append(panel);
  // Mount on #app so the overlay stacks above the HUD. Scene roots sit in a
  // stacking context created by the scene fade, which otherwise lets the HUD
  // paint over the form when the mobile keyboard shrinks the viewport.
  const host = document.getElementById('app') || root;
  host.append(backdrop);

  const local = new AbortController();
  lc.signal.addEventListener('abort', () => close({ silent: true }), { once: true });

  let closed = false;
  function close({ silent = false } = {}) {
    if (closed) return;
    closed = true;
    local.abort();
    backdrop.remove();
    if (previousFocus && typeof previousFocus.focus === 'function') {
      try {
        previousFocus.focus({ preventScroll: true });
      } catch {
        // ignore detached node
      }
    }
    if (!silent) onClose?.();
  }

  if (closeable) {
    closeBtn.addEventListener('click', () => close(), { signal: local.signal });
    backdrop.addEventListener(
      'click',
      (event) => {
        if (event.target === backdrop) close();
      },
      { signal: local.signal },
    );
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      },
      { signal: local.signal },
    );
  }

  return {
    backdrop,
    panel,
    body,
    titleEl,
    setTitle(nextTitle, nextSubtitle) {
      titleEl.textContent = nextTitle;
      const existingSub = titleWrap.querySelector('.guild-modal-subtitle');
      if (nextSubtitle) {
        if (existingSub) existingSub.textContent = nextSubtitle;
        else titleWrap.append(el('p', 'guild-modal-subtitle', nextSubtitle));
      } else if (existingSub) {
        existingSub.remove();
      }
    },
    close,
  };
}
