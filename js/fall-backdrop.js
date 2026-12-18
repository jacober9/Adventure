import { el } from './scene-kit.js';

// A rushing cliff face behind the fall challenge. The wall streams upward past the player,
// faster the faster they fall, and settles as they brake.

const PX_PER_FOOT_SECOND = 22; // how quickly the wall scrolls per ft/s of fall speed
const EASE_PER_SECOND = 2.2; // how quickly the picture catches up when the speed changes
const MAX_DT = 0.05;

const STREAKS = 110; // dust and flecks of stone, drawn as streaks
const LEDGES = 60; // bands of rock strata

function seed(count, make) {
  return Array.from({ length: count }, make);
}

/**
 * Adds the backdrop to `arena` and animates it until the scene is disposed.
 * `getSpeed()` returns the current fall speed in ft/s; `initial` is the speed it starts from.
 */
export function createFallBackdrop(arena, lc, getSpeed, initial = 0) {
  const canvas = el('canvas', 'fall-backdrop');
  canvas.setAttribute('aria-hidden', 'true');
  arena.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motion = reduceMotion ? 0.12 : 1;

  let width = 0;
  let height = 0;

  // Depth runs from 0.25 (far, slow, faint) to 1 (near, fast, bright).
  const streaks = seed(STREAKS, () => ({
    x: Math.random(),
    y: Math.random(),
    depth: 0.25 + Math.random() * 0.75,
    size: 0.6 + Math.random() * 1.4,
  }));
  const ledges = seed(LEDGES, () => ({
    x: Math.random(),
    y: Math.random(),
    depth: 0.2 + Math.random() * 0.8,
    span: 0.04 + Math.random() * 0.2,
    thick: 1 + Math.random() * 2,
    // Ledges bunch toward the cliff walls on either side.
    edge: Math.random() < 0.6,
  }));

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = arena.clientWidth;
    height = arena.clientHeight;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  lc.on(window, 'resize', resize);

  let shown = initial; // the speed the picture is currently showing
  let last = performance.now();

  function advance(item, pxPerSecond, dt) {
    // y is a 0..1 fraction of the height (plus a margin so things leave the screen cleanly).
    item.y -= (pxPerSecond * item.depth * dt) / (height || 1);
    if (item.y < -0.1) {
      item.y += 1.2;
      item.x = Math.random();
    }
  }

  function draw(now) {
    if (arena.clientWidth !== width || arena.clientHeight !== height) resize();
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;

    // Ease toward the true speed so a brake (or a bad miss) is felt, not snapped to.
    shown += (getSpeed() - shown) * (1 - Math.exp(-EASE_PER_SECOND * dt));
    const pxPerSecond = shown * PX_PER_FOOT_SECOND * motion + 2;
    const rush = Math.min(1, shown / 120); // 0 when still, ~1 in a headlong plunge

    ctx.clearRect(0, 0, width, height);

    // Rock strata: faint horizontal bands sliding up past you.
    for (const ledge of ledges) {
      advance(ledge, pxPerSecond, dt);
      const spanPx = ledge.span * width;
      const x = ledge.edge
        ? (ledge.x < 0.5 ? ledge.x * 0.3 : 1 - (1 - ledge.x) * 0.3) * width
        : ledge.x * width;
      const y = ledge.y * height;
      const alpha = (0.06 + ledge.depth * 0.16) * (ledge.edge ? 1.4 : 0.8);
      ctx.fillStyle = `rgba(138, 126, 106, ${alpha})`;
      // Motion stretches the band a little so fast falls smear.
      const smear = ledge.thick + pxPerSecond * ledge.depth * 0.0025;
      ctx.fillRect(x - spanPx / 2, y, spanPx, smear);
    }

    // Dust and stone flecks: streaks that lengthen with speed.
    for (const streak of streaks) {
      advance(streak, pxPerSecond, dt);
      const x = streak.x * width;
      const y = streak.y * height;
      const length = 3 + pxPerSecond * streak.depth * 0.03; // streaks stretch with speed
      const alpha = (0.1 + streak.depth * 0.45) * (0.35 + rush * 0.65);
      ctx.fillStyle = `rgba(231, 220, 196, ${alpha})`;
      ctx.fillRect(x, y, streak.size * streak.depth, length);
    }

    // The walls close in on both sides, darker the harder you plunge.
    const dark = 0.55 + rush * 0.25;
    const left = ctx.createLinearGradient(0, 0, width * 0.28, 0);
    left.addColorStop(0, `rgba(12, 10, 9, ${dark})`);
    left.addColorStop(1, 'rgba(12, 10, 9, 0)');
    ctx.fillStyle = left;
    ctx.fillRect(0, 0, width * 0.28, height);
    const right = ctx.createLinearGradient(width, 0, width * 0.72, 0);
    right.addColorStop(0, `rgba(12, 10, 9, ${dark})`);
    right.addColorStop(1, 'rgba(12, 10, 9, 0)');
    ctx.fillStyle = right;
    ctx.fillRect(width * 0.72, 0, width * 0.28, height);

    lc.frame(draw);
  }

  lc.frame((now) => {
    last = now;
    draw(now);
  });
}
