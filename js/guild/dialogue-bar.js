// Lean bottom-anchored narrative dialogue strip for Maren's onboarding beats.

import { el } from '../scene-kit.js';

export function createDialogueBar(root) {
  const bar = el('div', 'guild-dialogue');
  bar.hidden = true;

  const speaker = el('p', 'guild-dialogue-speaker small-caps', '');
  const text = el('p', 'guild-dialogue-text', '');
  const actions = el('div', 'guild-dialogue-actions');

  bar.append(speaker, text, actions);
  root.append(bar);

  return {
    show({ speakerName, message, ctaLabel = '', hint = '', onAction } = {}) {
      speaker.textContent = speakerName || '';
      text.textContent = message || '';
      actions.replaceChildren();
      if (hint) actions.append(el('span', 'guild-dialogue-hint', hint));
      if (ctaLabel && onAction) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gp-btn gp-btn-primary';
        btn.textContent = ctaLabel;
        btn.addEventListener('click', (event) => {
          event.stopPropagation();
          onAction();
        });
        actions.append(btn);
      }
      bar.hidden = false;
    },
    hide() {
      bar.hidden = true;
    },
    destroy() {
      bar.remove();
    },
  };
}
