import { el } from './scene-kit.js';

// Subtle swirling murky darkness for Regain Your Body: inky spirals and faint cold currents
// pulling slowly inward toward a black center, evoking the whirlpool described in the story.

const BANDS = 22;
const THREADS = 7;
const SPRITES = 4;
const SPRITE_SIZE = 256;

/** One soft, curved ribbon of murky ink, drawn once and reused for every swirling band. */
function makeSprite() {
  const sprite = document.createElement('canvas');
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const g = sprite.getContext('2d');

  const blobs = 14 + Math.floor(Math.random() * 6);
  const startAngle = Math.random() * Math.PI * 2;
  const span = Math.PI * (0.65 + Math.random() * 0.55);
  const baseRadius = SPRITE_SIZE * (0.28 + Math.random() * 0.1);

  for (let i = 0; i < blobs; i += 1) {
    const t = i / (blobs - 1);
    const body = Math.sin(t * Math.PI); // thin at both ends, fuller in the middle
    const angle = startAngle + t * span;
    const radius = baseRadius * (1 - t * 0.24) + (Math.random() - 0.5) * 10;
    const x = SPRITE_SIZE * 0.5 + Math.cos(angle) * radius;
    const y = SPRITE_SIZE * 0.5 + Math.sin(angle) * radius;
    const puff = SPRITE_SIZE * (0.045 + body * (0.085 + Math.random() * 0.06));
    const gradient = g.createRadialGradient(x, y, 0, x, y, puff);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${0.22 + body * 0.34})`);
    gradient.addColorStop(0.55, 'rgba(255, 255, 255, 0.08)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  }
  return sprite;
}

/** Tint a white sprite into a cold, murky abyssal color. */
function tint(sprite, color) {
  const out = document.createElement('canvas');
  out.width = sprite.width;
  out.height = sprite.height;
  const g = out.getContext('2d');
  g.drawImage(sprite, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, out.width, out.height);
  return out;
}

/** Adds the swirling murky darkness to `arena` and animates it until the scene is disposed. */
export function createRegainBackdrop(arena, lc) {
  const canvas = el('canvas', 'regain-backdrop');
  canvas.setAttribute('aria-hidden', 'true');
  arena.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motion = reduceMotion ? 0.18 : 1;

  // Cold murky ink tones: faint enough to keep parchment words crisp, deep enough to feel heavy.
  const palette = [
    'rgb(26, 40, 44)',  // cold pond teal-charcoal
    'rgb(32, 34, 48)',  // deep abyssal indigo
    'rgb(18, 22, 26)',  // heavy ink slate
    'rgb(46, 62, 68)',  // faint pale murky highlight
  ];
  const sprites = Array.from({ length: SPRITES }, (_, i) =>
    tint(makeSprite(), palette[i % palette.length]),
  );

  let width = 0;
  let height = 0;
  let maxRadius = 1;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = arena.clientWidth;
    height = arena.clientHeight;
    maxRadius = Math.hypot(width, height) * 0.56;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  lc.on(window, 'resize', resize);

  function spawnBand(scattered) {
    const progress = scattered ? Math.random() : 0;
    const isHighlight = Math.random() < 0.25;
    return {
      sprite: isHighlight ? sprites[3] : sprites[Math.floor(Math.random() * 3)],
      progress, // 0 at outer rim, 1 pulled into the void
      angle: Math.random() * Math.PI * 2,
      spin: (0.08 + Math.random() * 0.11) * (Math.random() < 0.12 ? 1.35 : 1),
      pull: 0.032 + Math.random() * 0.028,
      baseSize: 0.55 + Math.random() * 0.65, // fraction of viewport diagonal
      squash: 0.8 + Math.random() * 0.28,
      alpha: isHighlight ? 0.1 + Math.random() * 0.08 : 0.24 + Math.random() * 0.18,
      phase: Math.random() * Math.PI * 2,
    };
  }

  const bands = Array.from({ length: BANDS }, () => spawnBand(true));
  const threads = Array.from({ length: THREADS }, (_, i) => ({
    radius: 0.14 + (i / THREADS) * 0.68,
    angle: Math.random() * Math.PI * 2,
    speed: 0.06 + (1 - i / THREADS) * 0.14,
    span: 0.9 + Math.random() * 1.4,
    alpha: 0.04 + Math.random() * 0.045,
    width: 1.5 + Math.random() * 2.5,
  }));

  let clock = 0;
  let last = performance.now();

  function draw(now) {
    if (arena.clientWidth !== width || arena.clientHeight !== height) resize();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt * motion;

    const cx = width * 0.5;
    const cy = height * 0.53;

    ctx.clearRect(0, 0, width, height);

    // Subtle cold murky wash around the edges, deepening into an inky void at the center.
    const wash = ctx.createRadialGradient(cx, cy, maxRadius * 0.06, cx, cy, maxRadius);
    wash.addColorStop(0, 'rgba(2, 3, 5, 0.72)');
    wash.addColorStop(0.32, 'rgba(9, 14, 18, 0.36)');
    wash.addColorStop(0.68, 'rgba(14, 22, 26, 0.22)');
    wash.addColorStop(1, 'rgba(4, 5, 7, 0.5)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);

    // Faint concentric current threads drifting inward to sell the slow whirlpool pull.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineCap = 'round';
    for (const thread of threads) {
      thread.angle += thread.speed * motion * dt;
      thread.radius -= 0.016 * motion * dt;
      if (thread.radius < 0.08) thread.radius = 0.82;

      const fade = Math.sin(Math.min(1, Math.max(0, (thread.radius - 0.08) / 0.74)) * Math.PI);
      const r = thread.radius * maxRadius;
      ctx.beginPath();
      ctx.arc(0, 0, r, thread.angle, thread.angle + thread.span);
      ctx.strokeStyle = `rgba(92, 118, 126, ${(thread.alpha * fade).toFixed(3)})`;
      ctx.lineWidth = thread.width;
      ctx.stroke();
    }
    ctx.restore();

    // Swirling murky ink ribbons spiraling slowly toward the center.
    for (let i = 0; i < bands.length; i += 1) {
      const band = bands[i];
      band.progress += band.pull * motion * dt;
      // Rotate faster as a ribbon nears the center, like water draining into a whirlpool.
      band.angle += band.spin * (1 + band.progress * 1.45) * motion * dt;

      if (band.progress >= 1) {
        bands[i] = spawnBand(false);
        continue;
      }

      const easeIn = Math.pow(1 - band.progress, 1.15);
      const orbit = maxRadius * 0.28 * easeIn;
      const x = cx + Math.cos(band.angle) * orbit;
      const y = cy + Math.sin(band.angle) * orbit * 0.9;
      const size = maxRadius * band.baseSize * (0.42 + easeIn * 0.95);

      const envelope = Math.sin(band.progress * Math.PI);
      const breathe = 0.86 + 0.14 * Math.sin(clock * 0.65 + band.phase);

      ctx.save();
      ctx.globalAlpha = band.alpha * envelope * breathe;
      ctx.translate(x, y);
      ctx.rotate(band.angle * 0.85 + Math.sin(clock * 0.18 + band.phase) * 0.15);
      ctx.drawImage(band.sprite, -size / 2, (-size * band.squash) / 2, size, size * band.squash);
      ctx.restore();
    }

    // Soft cold core pulling the eye inward beneath the words.
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxRadius * 0.28);
    core.addColorStop(0, `rgba(1, 2, 4, ${(0.52 + 0.08 * Math.sin(clock * 0.7)).toFixed(3)})`);
    core.addColorStop(0.55, 'rgba(3, 6, 9, 0.2)');
    core.addColorStop(1, 'rgba(3, 6, 9, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, width, height);

    lc.frame(draw);
  }

  lc.frame((now) => {
    last = now;
    draw(now);
  });
}
