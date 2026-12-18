import { el } from './scene-kit.js';

// The gunman: a crooked figure made of dark fog, in a long duster and a wide-brimmed hat,
// standing in a pale haze at the middle of the arena. Nothing on him is lit except his eyes.
// His right arm (on the left of the screen) is lifted, holding the vague shape of a revolver.
// Unlike the cave apparitions he never fades away: he stays, and the fog keeps curling.
//
// The shape is laid out in a 340 x 460 box whose x runs from -40, so the raised arm has room.
// He is tall and thin: about three times as tall as he is wide, with arms that hang too long.
// The muzzle of the revolver is at (-30, 80), which is 2.9% across and 17.4% down the box;
// the flash is placed there with those percentages (see .gunman-flash in challenges.css).

const BOX_W = 340;
const BOX_X0 = -40;
const PAD = 0.25; // the canvas reaches this far past the box on every side, for loose fog

const HEAD_PIVOT = [150, 104];
const ARM_PIVOT = [124, 102];

const between = (min, max) => min + Math.random() * (max - min);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

// ---- the shape, as regions to scatter fog into ----

function inPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function polygon(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return () => {
    for (;;) {
      const x = between(x0, x1);
      const y = between(y0, y1);
      if (inPolygon(x, y, points)) return [x, y];
    }
  };
}

function ellipse(cx, cy, rx, ry, tilt = 0) {
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  return () => {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random());
    const x = Math.cos(angle) * rx * r;
    const y = Math.sin(angle) * ry * r;
    return [cx + x * cos - y * sin, cy + x * sin + y * cos];
  };
}

/**
 * Each part: how many puffs, where they go, how big and dark they are, which part of the
 * body moves them ('head', 'arm' or none), and what share of the fog streams loose.
 */
const PARTS = [
  {
    count: 130,
    where: polygon([[126, 62], [129, 24], [134, 16], [150, 17], [166, 16], [171, 24], [174, 62]]),
    size: [6, 10], alpha: [0.16, 0.28], group: 'head', loose: 0.15, // the crown of the hat
  },
  {
    count: 220,
    where: ellipse(150, 62, 52, 7, (-3 * Math.PI) / 180),
    size: [5, 8], alpha: [0.18, 0.3], group: 'head', loose: 0.12, // the wide brim
  },
  {
    count: 150,
    where: ellipse(150, 84, 14, 26),
    size: [7, 11], alpha: [0.18, 0.3], group: 'head', loose: 0.05, // the head, all shadow
  },
  {
    count: 1050,
    where: polygon([
      [124, 102], [150, 94], [176, 102], [186, 114], [190, 170], [194, 300], [202, 432], [194, 452],
      [150, 458], [106, 452], [98, 432], [106, 300], [110, 170], [114, 114],
    ]),
    size: [8, 16], alpha: [0.15, 0.25], group: null, loose: 0.3, // the long coat
  },
  {
    count: 200,
    where: polygon([
      [176, 104], [194, 112], [204, 150], [210, 230], [214, 330], [216, 392], [210, 412], [206, 392],
      [203, 330], [198, 240], [194, 170], [184, 130],
    ]),
    size: [5, 10], alpha: [0.17, 0.28], group: null, loose: 0.3, // the arm that hangs
  },
  {
    count: 190,
    where: polygon([
      [124, 100], [104, 92], [74, 87], [44, 82], [28, 80], [26, 94], [46, 98], [74, 104], [100, 114], [120, 124],
    ]),
    size: [5, 9], alpha: [0.18, 0.3], group: 'arm', loose: 0.1, // the raised arm
  },
  {
    count: 40,
    where: ellipse(22, 88, 9, 8),
    size: [4, 7], alpha: [0.2, 0.32], group: 'arm', loose: 0, // the hand
  },
  // The revolver: small, tight and darker, so it reads as a shape without being drawn.
  {
    count: 150,
    where: polygon([[-30, 77], [12, 76], [12, 85], [-30, 84]]),
    size: [2, 3.6], alpha: [0.35, 0.55], group: 'arm', loose: 0,
  },
  {
    count: 130,
    where: polygon([[8, 70], [34, 70], [34, 93], [8, 93]]),
    size: [2.4, 4.2], alpha: [0.35, 0.55], group: 'arm', loose: 0,
  },
  {
    count: 100,
    where: polygon([[24, 90], [40, 93], [34, 122], [19, 118]]),
    size: [2.4, 4.2], alpha: [0.35, 0.55], group: 'arm', loose: 0,
  },
  {
    count: 30,
    where: polygon([[33, 70], [42, 63], [41, 74]]),
    size: [2, 3.2], alpha: [0.35, 0.55], group: 'arm', loose: 0,
  },
];

function makePuffs() {
  const puffs = [];
  for (const part of PARTS) {
    for (let i = 0; i < part.count; i += 1) {
      const [x, y] = part.where();
      const loose = Math.random() < part.loose;
      const hem = loose && y > 400;
      puffs.push({
        // Home, nudged outward a little so the edges are soft and never clean.
        x: x + gauss() * 3,
        y: y + gauss() * 3,
        radius: between(...part.size),
        alpha: between(...part.alpha),
        group: part.group,
        // Every puff drifts in a small slow loop of its own.
        amp: between(0.8, 3.6),
        rateX: between(0.25, 0.7),
        rateY: between(0.2, 0.6),
        phaseX: Math.random() * Math.PI * 2,
        phaseY: Math.random() * Math.PI * 2,
        // Loose fog streams away and starts over: up from the hat and shoulders, down from the hem.
        loose,
        cycle: Math.random(),
        speed: between(0.05, 0.13),
        driftX: between(-16, 16),
        driftY: hem ? between(8, 30) : -between(10, 38),
      });
    }
  }
  return puffs;
}

function makeSprite(color) {
  const size = 96;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const g = sprite.getContext('2d');
  const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, `rgba(${color}, 1)`);
  gradient.addColorStop(0.45, `rgba(${color}, 0.55)`);
  gradient.addColorStop(1, `rgba(${color}, 0)`);
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  return sprite;
}

function rotateAround([x, y], [cx, cy], angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
}

/** Builds the gunman. `flash` is where the muzzle flash goes; `fire()` makes the fog flinch. */
export function createGunman(lc) {
  const root = el('div', 'gunman');
  root.innerHTML = '<div class="gunman-haze"></div><div class="gunman-body"></div>';
  const body = root.querySelector('.gunman-body');
  const canvas = el('canvas', 'gunman-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const flash = el('div', 'gunman-flash');
  body.append(canvas, flash);

  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motion = reduceMotion ? 0.25 : 1;

  const puffs = makePuffs();
  const smoke = makeSprite('3, 2, 2');
  const eyeGlow = makeSprite('255, 60, 40');

  let dirty = true;
  lc.on(window, 'resize', () => {
    dirty = true;
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const boxW = body.clientWidth;
    const boxH = body.clientHeight;
    if (!boxW || !boxH) return; // not on screen yet; try again next frame
    dirty = false;
    const unit = boxW / BOX_W;
    canvas.width = Math.max(1, Math.round(boxW * (1 + PAD * 2) * dpr));
    canvas.height = Math.max(1, Math.round(boxH * (1 + PAD * 2) * dpr));
    // From here on, draw in box units.
    ctx.setTransform(
      dpr * unit, 0, 0, dpr * unit,
      dpr * (boxW * PAD - BOX_X0 * unit),
      dpr * boxH * PAD,
    );
  }

  let clock = 0;
  let kick = 0; // 1 right after a shot, then fades
  let last = performance.now();

  function draw(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt * motion;
    kick *= Math.exp(-dt * 7);
    if (dirty) resize();

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    // The whole figure drifts a little; the head tilts and the arm wavers on their own.
    const shiftX = Math.sin(clock * 0.37) * 2.4;
    const shiftY = Math.sin(clock * 0.5 + 1) * 0.9;
    const headAngle = 0.07 + Math.sin(clock * 0.9) * 0.025;
    const armAngle = Math.sin(clock * 1.1) * 0.018 - kick * 0.05;
    const shock = 1 + kick * 3.5; // the fog shivers outward when he fires

    for (const puff of puffs) {
      let x = puff.x + Math.sin(clock * puff.rateX + puff.phaseX) * puff.amp * shock;
      let y = puff.y + Math.cos(clock * puff.rateY + puff.phaseY) * puff.amp * 0.8 * shock;
      let alpha = puff.alpha;

      if (puff.loose) {
        const c = (puff.cycle + clock * puff.speed) % 1;
        x += puff.driftX * c;
        y += puff.driftY * c;
        alpha *= Math.sin(c * Math.PI);
      }

      if (puff.group === 'head') [x, y] = rotateAround([x, y], HEAD_PIVOT, headAngle);
      else if (puff.group === 'arm') [x, y] = rotateAround([x, y], ARM_PIVOT, armAngle);
      x += shiftX;
      y += shiftY;

      if (alpha <= 0.004) continue;
      ctx.globalAlpha = alpha;
      const r = puff.radius * (1 + kick * 0.25);
      ctx.drawImage(smoke, x - r, y - r, r * 2, r * 2);
    }

    // The eyes: the only light in him. They burn through the fog beneath the brim, and flicker.
    const flicker = Math.sin(clock * 9.1) * Math.sin(clock * 4.3) > 0.82 ? 0.45 : 1;
    const eyeBoost = 1 + kick * 0.6;
    ctx.globalCompositeOperation = 'lighter';
    for (const eyeX of [144, 156]) {
      const [x, y] = rotateAround([eyeX, 77], HEAD_PIVOT, headAngle);
      ctx.globalAlpha = Math.min(1, 0.5 * flicker * eyeBoost);
      ctx.drawImage(eyeGlow, x + shiftX - 11, y + shiftY - 9, 22, 18);
      ctx.globalAlpha = Math.min(1, 0.95 * flicker);
      ctx.drawImage(eyeGlow, x + shiftX - 3.6, y + shiftY - 2.1, 7.2, 4.2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    lc.frame(draw);
  }

  lc.frame((now) => {
    last = now;
    draw(now);
  });

  return {
    root,
    flash,
    /** A flinch as he fires: the fog shivers outward and the arm kicks. */
    fire() {
      kick = 1;
    },
  };
}
