import { landing } from '../copy.js';
import { setRecoveryIntent } from '../game.js';
import { createLifecycle, el } from '../scene-kit.js';
import { rand } from '../util.js';

export const kind = 'story';
export const hud = false;

const PASSWORD = 'accept';

let lc = null;

/** Replace every character of the story with its own span, so each one can drift away. */
function splitIntoGlyphs(node, out) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === Node.TEXT_NODE) {
      const fragment = document.createDocumentFragment();
      for (const char of child.textContent) {
        if (/\s/.test(char)) {
          fragment.append(char);
        } else {
          const glyph = el('span', 'glyph');
          glyph.textContent = char;
          out.push(glyph);
          fragment.append(glyph);
        }
      }
      child.replaceWith(fragment);
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      splitIntoGlyphs(child, out);
    }
  }
}

async function evaporate(story, root) {
  const glyphs = [];
  splitIntoGlyphs(story, glyphs);
  story.classList.add('is-evaporating');
  for (const glyph of glyphs) {
    glyph.style.setProperty('--delay', `${Math.round(rand(0, 1000))}ms`);
    glyph.style.setProperty('--drift', `${Math.round(rand(-14, 14))}px`);
    glyph.style.setProperty('--rise', `${Math.round(rand(40, 90))}px`);
  }
  await lc.wait(2900);
  story.remove();

  const smoke = el('div', 'story landing-smoke', `<p>${landing.smoke}</p>`);
  root.append(smoke);
}

export function mount(root, ctx) {
  lc = createLifecycle();

  const story = el('div', 'story landing');
  story.append(el('h1', 'landing-title', landing.title));
  for (const line of landing.lines) story.append(el('p', 'landing-line', line));

  const returnLink = el('button', 'link-button landing-return', landing.returnLink);
  returnLink.type = 'button';
  const forgotLink = el('button', 'link-button landing-return', landing.forgotLink);
  forgotLink.type = 'button';
  const returnWrap = el('p', 'landing-return-wrap');
  returnWrap.append(returnLink);
  const forgotWrap = el('p', 'landing-return-wrap landing-forgot-wrap');
  forgotWrap.append(forgotLink);
  story.append(returnWrap, forgotWrap);
  root.append(story);

  const letters = [...story.querySelectorAll('em')];
  let progress = 0;
  let finished = false;

  lc.on(returnLink, 'click', () => {
    if (finished) return;
    ctx.go('ledger');
  });
  lc.on(forgotLink, 'click', () => {
    if (finished) return;
    setRecoveryIntent({ purpose: 'forgot' });
    ctx.go('ledger');
  });

  for (const letter of letters) {
    letter.classList.add('letter');
    letter.tabIndex = 0;
    letter.setAttribute('role', 'button');
  }

  const reset = () => {
    progress = 0;
    for (const letter of letters) {
      letter.classList.remove('is-taken');
      letter.classList.remove('is-reset');
      void letter.getBoundingClientRect();
      letter.classList.add('is-reset');
    }
  };

  const choose = (letter) => {
    if (finished || letter.classList.contains('is-taken')) return;
    const typed = letter.textContent.trim().toLowerCase();
    if (typed !== PASSWORD[progress]) {
      reset();
      return;
    }
    letter.classList.add('is-taken');
    progress += 1;
    if (progress === PASSWORD.length) {
      finished = true;
      finish();
    }
  };

  const finish = async () => {
    await lc.wait(350);
    await evaporate(story, root);
    await lc.wait(4200); // "after a few seconds"
    ctx.next();
  };

  const findNearLetter = (clientX, clientY) => {
    const maxDist = 26;
    let best = null;
    let bestDist = maxDist;
    for (const candidate of letters) {
      if (candidate.classList.contains('is-taken')) continue;
      const rect = candidate.getBoundingClientRect();
      const dx = Math.max(rect.left - clientX, 0, clientX - rect.right);
      const dy = Math.max(rect.top - clientY, 0, clientY - rect.bottom);
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
    return best;
  };

  lc.on(story, 'click', (event) => {
    const letter = event.target.closest('.letter');
    if (letter) {
      choose(letter);
      return;
    }
    if (ctx.inputMode === 'touch' && event.target.closest('.landing-line')) {
      const near = findNearLetter(event.clientX, event.clientY);
      if (near) choose(near);
    }
  });
  lc.on(story, 'keydown', (event) => {
    const letter = event.target.closest?.('.letter');
    if (letter && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      choose(letter);
    }
  });
}

export function unmount() {
  lc?.dispose();
  lc = null;
}
