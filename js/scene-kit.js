// Shared helpers for scene modules: cleanup, story pages, countdowns, closing lines.

/**
 * Everything a scene starts (listeners, timers, animation frames) goes through here,
 * so `dispose()` in unmount() stops all of it. Async flows that `await lc.wait()` simply
 * never continue once disposed.
 */
export function createLifecycle() {
  const controller = new AbortController();
  const timers = new Set();
  const frames = new Set();
  const intervals = new Set();
  let disposed = false;

  return {
    signal: controller.signal,

    get disposed() {
      return disposed;
    },

    on(target, type, handler, options = {}) {
      target.addEventListener(type, handler, { ...options, signal: controller.signal });
    },

    timeout(fn, ms) {
      const id = setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
      return id;
    },

    clearTimeout(id) {
      clearTimeout(id);
      timers.delete(id);
    },

    interval(fn, ms) {
      const id = setInterval(fn, ms);
      intervals.add(id);
      return id;
    },

    clearInterval(id) {
      clearInterval(id);
      intervals.delete(id);
    },

    frame(fn) {
      const id = requestAnimationFrame((t) => {
        frames.delete(id);
        fn(t);
      });
      frames.add(id);
      return id;
    },

    cancelFrame(id) {
      cancelAnimationFrame(id);
      frames.delete(id);
    },

    /** Resolves after `ms`. Never resolves if the scene is disposed first. */
    wait(ms) {
      return new Promise((resolve) => {
        this.timeout(resolve, ms);
      });
    },

    dispose() {
      disposed = true;
      controller.abort();
      timers.forEach(clearTimeout);
      intervals.forEach(clearInterval);
      frames.forEach(cancelAnimationFrame);
      timers.clear();
      intervals.clear();
      frames.clear();
    },
  };
}

/** Wait for the next paint, then run `fn`. Returns the time to measure reactions from. */
export function afterPaint(lc, fn) {
  return new Promise((resolve) => {
    lc.frame(() => {
      fn();
      resolve(performance.now());
    });
  });
}

function el(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

/**
 * Show pages of story, one at a time, each ending with Continue (click or Enter).
 * A page is { heading?, paragraphs?, rules?, spirits? } of trusted HTML strings.
 * Resolves after the last page has faded out.
 */
export async function readPages(root, lc, pages, { cta = 'Continue', onPage } = {}) {
  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index];
    const isLast = index === pages.length - 1;

    const wrap = el('div', 'story page');
    if (page.heading) wrap.append(el('h2', 'page-heading small-caps quiet', page.heading));
    for (const text of page.paragraphs ?? []) wrap.append(el('p', '', text));
    for (const text of page.rules ?? []) wrap.append(el('p', 'rules', text));

    const button = el('button', 'link-button page-cta', typeof cta === 'function' ? cta(isLast) : cta);
    button.type = 'button';
    const hint = el('span', 'page-hint quiet', 'or press Enter');
    const actions = el('p', 'page-actions');
    actions.append(button, hint);
    wrap.append(actions);

    root.append(wrap);
    onPage?.(page, index, wrap);
    button.focus({ preventScroll: true });

    await new Promise((resolve) => {
      const local = new AbortController();
      const options = { signal: local.signal };
      lc.signal.addEventListener('abort', () => local.abort(), { once: true });

      const armedAt = performance.now() + 450; // ignore a key still held from the last page
      const proceed = () => {
        if (performance.now() < armedAt) return;
        local.abort();
        resolve();
      };
      button.addEventListener('click', proceed, options);
      window.addEventListener(
        'keydown',
        (event) => {
          if (event.key === 'Enter' && !event.repeat) {
            event.preventDefault();
            proceed();
          }
        },
        options,
      );
    });

    wrap.classList.add('is-leaving');
    await lc.wait(420);
    wrap.remove();
  }
}

/**
 * A countdown shown in `target` (whole seconds) with an alarm at the deadline.
 * The display is cosmetic; the alarm is a single setTimeout.
 */
export function startCountdown(lc, seconds, target, onExpire) {
  let deadline = performance.now() + seconds * 1000;
  let stopped = false;
  let tick = null;
  let alarm = null;

  const remainingMs = () => Math.max(0, deadline - performance.now());

  const paint = () => {
    const left = Math.max(0, Math.ceil(remainingMs() / 1000));
    target.textContent = String(left);
    target.classList.toggle('is-low', left <= 10);
  };

  const expire = () => {
    if (stopped) return;
    stopped = true;
    lc.clearInterval(tick);
    lc.clearTimeout(alarm);
    target.textContent = '0';
    onExpire();
  };

  const armAlarm = () => {
    lc.clearTimeout(alarm);
    const left = remainingMs();
    if (left <= 0) {
      expire();
      return;
    }
    alarm = lc.timeout(expire, left);
  };

  paint();
  tick = lc.interval(paint, 200);
  armAlarm();

  return {
    stop() {
      stopped = true;
      lc.clearInterval(tick);
      lc.clearTimeout(alarm);
    },
    /** Cut `seconds` from the time left. Returns the seconds remaining after the cut. */
    shave(amount) {
      if (stopped) return 0;
      deadline -= amount * 1000;
      paint();
      armAlarm();
      return Math.ceil(remainingMs() / 1000);
    },
    /** Add `seconds` to the time left (e.g. from a Focus potion). */
    add(amount) {
      if (stopped) return 0;
      deadline += amount * 1000;
      paint();
      armAlarm();
      return Math.ceil(remainingMs() / 1000);
    },
    /** Milliseconds remaining on the countdown. */
    remainingMs,
  };
}

/**
 * Show a closing line over the scene, hold it, then call `then`.
 * `className` is 'fail-line' (red, for deaths) or 'note-line' (parchment, for survival).
 */
export async function failWith(root, lc, text, then, holdMs = 2200, className = 'fail-line') {
  const line = el('p', className, text);
  root.append(line);
  await lc.wait(holdMs);
  then();
}

/** Show a line over the scene for `ms`, then take it away. Resolves when it is gone. */
export async function showLine(root, lc, text, ms = 2000, className = 'note-line') {
  const line = el('p', className, text);
  root.append(line);
  await lc.wait(ms);
  line.remove();
}

/** A shake-and-darken for wrong answers. Decorative only. */
export function flinch(node) {
  node.classList.remove('is-flinch');
  void node.getBoundingClientRect();
  node.classList.add('is-flinch');
}

/**
 * Live millisecond reaction stopwatch anchored inside a challenge arena.
 * Starts on the exact paint frame a threat cues and freezes on player input/timeout.
 */
export function createReactionTimer(parent, lc, extraClass = '') {
  const wrap = el('div', `reaction-timer is-idle${extraClass ? ` ${extraClass}` : ''}`);
  wrap.setAttribute('aria-live', 'off');
  const valueEl = el('span', 'reaction-timer-value');
  const capEl = el('span', 'reaction-timer-cap');
  wrap.append(valueEl, capEl);
  parent.append(wrap);

  let rafId = null;
  let running = false;
  let startedAt = 0;
  let capMs = 0;

  const stopLoop = () => {
    running = false;
    if (rafId !== null) {
      lc.cancelFrame(rafId);
      rafId = null;
    }
  };

  const paint = () => {
    if (!running || lc.disposed) return;
    const elapsed = Math.max(0, Math.round(performance.now() - startedAt));
    valueEl.textContent = `${elapsed} ms`;
    rafId = lc.frame(paint);
  };

  return {
    start(now, windowMs) {
      stopLoop();
      startedAt = now;
      capMs = Math.round(windowMs);
      running = true;
      wrap.classList.remove('is-idle', 'is-good', 'is-missed');
      wrap.classList.add('is-running');
      valueEl.textContent = '0 ms';
      capEl.textContent = `/ ${capMs} ms`;
      rafId = lc.frame(paint);
    },
    stop(elapsedMs, status, detail = '') {
      stopLoop();
      wrap.classList.remove('is-running', 'is-idle', 'is-good', 'is-missed');
      wrap.classList.add(status === 'hit' ? 'is-good' : 'is-missed');
      if (status === 'early') {
        valueEl.textContent = 'Too early';
        capEl.textContent = '';
        return;
      }
      const rounded = Math.max(0, Math.round(Number(elapsedMs) || 0));
      if (detail === 'timeout') {
        valueEl.textContent = `> ${rounded} ms`;
        capEl.textContent = `/ ${capMs} ms`;
        return;
      }
      if (detail === 'wrong') {
        valueEl.textContent = `${rounded} ms`;
        capEl.textContent = '· wrong key';
        return;
      }
      valueEl.textContent = `${rounded} ms`;
      capEl.textContent = capMs > 0 ? `/ ${capMs} ms` : '';
    },
    clear() {
      stopLoop();
      wrap.classList.remove('is-running', 'is-good', 'is-missed');
      wrap.classList.add('is-idle');
      valueEl.textContent = '';
      capEl.textContent = '';
    },
  };
}

export { el };
