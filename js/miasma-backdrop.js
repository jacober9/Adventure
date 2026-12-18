import { el } from './scene-kit.js';

// Wisps of poisonous green miasma curling slowly across the background of a scene.

const WISPS = 26;
const SPRITES = 4;
const SPRITE_SIZE = 256;

/** One soft, irregular puff of smoke, drawn once and reused for every wisp. */
function makeSprite() {
  const sprite = document.createElement('canvas');
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const g = sprite.getContext('2d');

  // A curling ribbon of small, soft blobs: thick in the middle, trailing off thin at both ends.
  const blobs = 16 + Math.floor(Math.random() * 8);
  const curl = 0.08 + Math.random() * 0.12;
  const turns = 1 + Math.random() * 1.5;
  const offset = Math.random() * Math.PI * 2;
  for (let i = 0; i < blobs; i += 1) {
    const t = (i + Math.random() * 0.6) / blobs;
    const body = Math.sin(t * Math.PI); // 0 at the tips, 1 in the middle
    const x = SPRITE_SIZE * (0.06 + t * 0.88);
    const y = SPRITE_SIZE * (0.5 + Math.sin(t * Math.PI * 2 * turns + offset) * curl + (Math.random() - 0.5) * 0.08);
    const radius = SPRITE_SIZE * (0.04 + body * (0.06 + Math.random() * 0.1));
    const gradient = g.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${0.25 + body * 0.35})`);
    gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.1)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  }
  return sprite;
}

/** Tint a white sprite green. */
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

/** Adds the drifting miasma to `arena` and animates it until the scene is disposed. */
export function createMiasmaBackdrop(arena, lc) {
  const canvas = el('canvas', 'miasma-backdrop');
  canvas.setAttribute('aria-hidden', 'true');
  arena.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motion = reduceMotion ? 0.2 : 1;

  const sprites = Array.from({ length: SPRITES }, (_, i) =>
    tint(makeSprite(), i % 2 ? 'rgb(70, 150, 100)' : 'rgb(48, 118, 80)'),
  );

  let width = 0;
  let height = 0;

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

  function spawn(scattered) {
    const depth = 0.4 + Math.random() * 0.6; // near wisps are bigger, faster and fainter
    const size = 420 + Math.random() * 700 * depth;
    return {
      sprite: sprites[Math.floor(Math.random() * sprites.length)],
      x: scattered ? Math.random() * (width + size) - size / 2 : -size / 2,
      base: Math.random() * height,
      size,
      squash: 0.3 + Math.random() * 0.35,
      speed: (14 + Math.random() * 26) * depth,
      swayAmp: 30 + Math.random() * 70,
      swayRate: 0.12 + Math.random() * 0.2,
      phase: Math.random() * Math.PI * 2,
      tilt: (Math.random() - 0.5) * 0.7,
      spin: (Math.random() - 0.5) * 0.04,
      alpha: 0.12 + Math.random() * 0.2,
    };
  }

  const wisps = Array.from({ length: WISPS }, () => spawn(true));
  let clock = 0;
  let last = performance.now();

  function draw(now) {
    if (arena.clientWidth !== width || arena.clientHeight !== height) resize();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt * motion;

    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < wisps.length; i += 1) {
      const wisp = wisps[i];
      wisp.x += wisp.speed * motion * dt;
      wisp.tilt += wisp.spin * motion * dt;
      if (wisp.x - wisp.size / 2 > width) {
        wisps[i] = spawn(false);
        continue;
      }

      // Fade in at the left edge and out at the right, and breathe a little in between.
      const progress = (wisp.x + wisp.size / 2) / (width + wisp.size);
      const edge = Math.sin(Math.min(1, Math.max(0, progress)) * Math.PI);
      const breathe = 0.8 + 0.2 * Math.sin(clock * 0.9 + wisp.phase);
      const y = wisp.base + Math.sin(clock * wisp.swayRate + wisp.phase) * wisp.swayAmp;

      ctx.save();
      ctx.globalAlpha = wisp.alpha * edge * breathe;
      ctx.translate(wisp.x, y);
      ctx.rotate(wisp.tilt + Math.sin(clock * 0.2 + wisp.phase) * 0.12);
      ctx.drawImage(wisp.sprite, -wisp.size / 2, (-wisp.size * wisp.squash) / 2, wisp.size, wisp.size * wisp.squash);
      ctx.restore();
    }

    lc.frame(draw);
  }

  lc.frame((now) => {
    last = now;
    draw(now);
  });
}
