import { el } from './scene-kit.js';

// Pale fog that slowly gathers into a vaguely human shape at the edge of the dark,
// holds for a moment, then comes apart again. A new figure forms every few seconds.

const PUFFS = 560;
const GATHER_S = 2.6;
const DISPERSE_S = 2.8;
const SPRITE_SIZE = 128;

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const smooth = (value) => value * value * (3 - 2 * value);
const between = (min, max) => min + Math.random() * (max - min);

function makeSprite() {
  const sprite = document.createElement('canvas');
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const g = sprite.getContext('2d');
  const middle = SPRITE_SIZE / 2;
  const gradient = g.createRadialGradient(middle, middle, 0, middle, middle, middle);
  gradient.addColorStop(0, 'rgba(190, 208, 214, 1)');
  gradient.addColorStop(0.35, 'rgba(160, 184, 192, 0.45)');
  gradient.addColorStop(1, 'rgba(140, 165, 175, 0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  return sprite;
}

/**
 * One point of a thin, wrong-looking person, in units of the figure's height
 * (x across, y from -0.5 at the crown to +0.5 at the feet).
 * The arms hang too long and the head sits a little crooked, on purpose.
 */
function humanoidPoint(lean) {
  const roll = Math.random();
  let x;
  let y;
  let weight = 1;

  if (roll < 0.13) {
    // Head: a long oval, tilted off to one side.
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random());
    x = 0.022 + Math.cos(angle) * 0.04 * r;
    y = -0.43 + Math.sin(angle) * 0.062 * r;
    weight = 1.15;
  } else if (roll < 0.16) {
    // Neck.
    x = between(-0.014, 0.014);
    y = between(-0.37, -0.345);
  } else if (roll < 0.46) {
    // Shoulders and torso, narrowing to the waist.
    const t = Math.random();
    const half = 0.09 - t * 0.035;
    x = between(-half, half);
    y = -0.35 + t * 0.32;
  } else if (roll < 0.68) {
    // Two arms, far too long, bent a little at the elbow.
    const side = Math.random() < 0.5 ? -1 : 1;
    const t = Math.random();
    x = side * (0.09 + t * 0.025 + Math.sin(t * Math.PI) * 0.02) + between(-0.01, 0.01);
    y = -0.34 + t * 0.54 + between(-0.01, 0.01);
    weight = 0.85;
  } else {
    // A ragged robe that trails off into the floor and never quite reaches it.
    const t = Math.random();
    const half = 0.06 + Math.pow(t, 0.8) * 0.07;
    x = between(-half, half) + between(-0.015, 0.015) * t;
    y = -0.03 + t * 0.53;
    weight = 1 - t * 0.85;
  }

  return { x: x + lean * (y + 0.5), y, weight };
}

/**
 * Adds the fog figures to `arena` and animates them until the scene is disposed.
 * `onPresence(p)` is called every frame with how formed the figure is: 0 for none, 1 for fully there.
 */
export function createFogFigures(arena, lc, { onPresence } = {}) {
  const canvas = el('canvas', 'fog-backdrop');
  canvas.setAttribute('aria-hidden', 'true');
  arena.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shiver = reduceMotion ? 0.2 : 1;
  const sprite = makeSprite();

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

  let lastSide = Math.random() < 0.5 ? -1 : 1;

  /** A new figure, standing to one side so it never covers the words in the middle. */
  function summon() {
    lastSide = -lastSide;
    const far = Math.random() < 0.3; // now and then, a smaller one far off
    const lean = between(-0.06, 0.06);
    const puffs = Array.from({ length: PUFFS }, () => {
      const point = humanoidPoint(lean);
      const angle = Math.random() * Math.PI * 2;
      return {
        ...point,
        // Where this puff drifts in from, and goes back out to.
        ox: Math.cos(angle) * between(0.12, 0.45),
        oy: Math.sin(angle) * between(0.1, 0.35),
        delay: Math.random(),
        size: between(0.04, 0.085),
        alpha: between(0.035, 0.075),
        phase: Math.random() * Math.PI * 2,
        rate: between(0.8, 2),
      };
    });

    const holdS = between(1.6, 2.6);
    return {
      x: (0.5 + lastSide * between(0.26, 0.4)) * width,
      feet: height * (far ? between(0.78, 0.86) : between(0.95, 1.05)),
      scale: height * (far ? between(0.45, 0.58) : between(0.72, 0.92)),
      holdS,
      total: GATHER_S + holdS + DISPERSE_S,
      age: 0,
      puffs,
    };
  }

  /** How formed the figure is right now, 0 to 1. */
  function presenceOf({ age, holdS }) {
    if (age < GATHER_S) return smooth(age / GATHER_S);
    if (age < GATHER_S + holdS) return 1;
    return 1 - smooth(clamp01((age - GATHER_S - holdS) / DISPERSE_S));
  }

  let figure = null;
  let wait = 1.6; // quiet before the first one
  let clock = 0;
  let last = performance.now();

  function paint(current) {
    const { age, puffs, scale, x: baseX, feet } = current;
    const centerY = feet - scale * 0.5;
    const dispersing = age > GATHER_S + current.holdS;
    const disperseP = clamp01((age - GATHER_S - current.holdS) / DISPERSE_S);

    for (const puff of puffs) {
      let s;
      if (age < GATHER_S) {
        s = smooth(clamp01((age / GATHER_S - puff.delay * 0.5) / 0.5));
      } else if (!dispersing) {
        s = 1;
      } else {
        s = 1 - smooth(clamp01((disperseP - puff.delay * 0.4) / 0.6));
      }
      if (s <= 0.001) continue;

      const away = 1 - s;
      // On the way out the fog rises and thins, like breath on a cold night.
      const rise = dispersing ? away * 0.3 : 0;
      const wobble = Math.sin(clock * puff.rate + puff.phase) * 0.006 * shiver;
      const px = baseX + (puff.x + puff.ox * away + wobble) * scale;
      const py = centerY + (puff.y + puff.oy * away - rise + wobble * 0.6) * scale;

      const size = puff.size * scale * (1 + away * 0.8);
      const shimmer = 0.85 + 0.15 * Math.sin(clock * 1.7 + puff.phase);
      ctx.globalAlpha = puff.alpha * puff.weight * Math.pow(s, 1.4) * shimmer;
      ctx.drawImage(sprite, px - size / 2, py - size / 2, size, size);
    }
  }

  function draw(now) {
    if (arena.clientWidth !== width || arena.clientHeight !== height) resize();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;

    ctx.clearRect(0, 0, width, height);

    if (!figure) {
      onPresence?.(0);
      wait -= dt;
      if (wait <= 0) figure = summon();
    } else {
      figure.age += dt;
      paint(figure);
      onPresence?.(presenceOf(figure));
      if (figure.age >= figure.total) {
        figure = null;
        wait = between(1.2, 2.8);
      }
    }
    ctx.globalAlpha = 1;

    lc.frame(draw);
  }

  lc.frame((now) => {
    last = now;
    draw(now);
  });
}
