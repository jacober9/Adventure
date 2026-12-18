import { el } from './scene-kit.js';

// The gunman: a crooked figure of dark fog — solid shadow at the core, dissolving into
// unclear wisps at the outline. Long duster, wide-brimmed hat, raised right arm with the
// vague shape of a revolver. Only the eyes are lit. He never fades away; the fringe keeps curling.
//
// The shape is laid out in a 340 x 460 box whose x runs from -40, so the raised arm has room.
// The muzzle is at (-30, 80) → 2.9% across, 17.4% down (see .gunman-flash in challenges.css).
//
// Drawing: three pre-baked soft silhouettes (body / head / arm) give a continuous dark core.
// Fine edge particles alone make the outline wispy. No large blotches through the middle.

const BOX_W = 340;
const BOX_H = 460;
const BOX_X0 = -40;
const BOX_X1 = 300;
const PAD = 0.36;

const HEAD_PIVOT = [150, 104];
const ARM_PIVOT = [124, 102];

const between = (min, max) => min + Math.random() * (max - min);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

function inPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function pathPolygon(g, points) {
  g.beginPath();
  g.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) g.lineTo(points[i][0], points[i][1]);
  g.closePath();
}

function pathEllipse(g, cx, cy, rx, ry, tilt = 0) {
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, tilt, 0, Math.PI * 2);
}

function polygonBounds(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
}

function samplePolygon(points) {
  const [x0, x1, y0, y1] = polygonBounds(points);
  for (;;) {
    const x = between(x0, x1);
    const y = between(y0, y1);
    if (inPolygon(x, y, points)) return [x, y];
  }
}

function sampleEllipse(cx, cy, rx, ry, tilt = 0) {
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const angle = Math.random() * Math.PI * 2;
  // Bias toward the rim so wisps live on the outline, not the solid middle.
  const r = 0.55 + Math.sqrt(Math.random()) * 0.55;
  const x = Math.cos(angle) * rx * Math.min(r, 1.05);
  const y = Math.sin(angle) * ry * Math.min(r, 1.05);
  return [cx + x * cos - y * sin, cy + x * sin + y * cos];
}

function centroid(points) {
  return [
    points.reduce((a, p) => a + p[0], 0) / points.length,
    points.reduce((a, p) => a + p[1], 0) / points.length,
  ];
}

// ---- body parts (solid fill + edge sampling) ----

const CROWN = [[126, 62], [129, 24], [134, 16], [150, 17], [166, 16], [171, 24], [174, 62]];
const COAT = [
  [124, 102], [150, 94], [176, 102], [186, 114], [190, 170], [194, 300], [202, 432], [194, 452],
  [150, 458], [106, 452], [98, 432], [106, 300], [110, 170], [114, 114],
];
const HANGING = [
  [176, 104], [194, 112], [204, 150], [210, 230], [214, 330], [216, 392], [210, 412], [206, 392],
  [203, 330], [198, 240], [194, 170], [184, 130],
];
const RAISED = [
  [124, 100], [104, 92], [74, 87], [44, 82], [28, 80], [26, 94], [46, 98], [74, 104], [100, 114], [120, 124],
];
const BARREL = [[-30, 77], [12, 76], [12, 85], [-30, 84]];
const CYLINDER = [[8, 70], [34, 70], [34, 93], [8, 93]];
const GRIP = [[24, 90], [40, 93], [34, 122], [19, 118]];
const HAMMER = [[33, 70], [42, 63], [41, 74]];

/**
 * Bake a silhouette with a solid dark core and a dissolving edge.
 * Outer pass is heavily blurred (unclear outline). Inset pass restores opaque shadow inside.
 */
function bakeSilhouette(drawShapes, { blurPx = 18, coreScale = 0.82, pivot = [150, 240] } = {}) {
  const margin = Math.ceil(blurPx * 3.5);
  const w = BOX_X1 - BOX_X0 + margin * 2;
  const h = BOX_H + margin * 2;

  const paint = (scale, alpha, blur) => {
    const layer = document.createElement('canvas');
    layer.width = w;
    layer.height = h;
    const g = layer.getContext('2d');
    g.translate(margin - BOX_X0, margin);
    if (scale !== 1) {
      g.translate(pivot[0], pivot[1]);
      g.scale(scale, scale);
      g.translate(-pivot[0], -pivot[1]);
    }
    g.fillStyle = `rgba(3, 2, 2, ${alpha})`;
    drawShapes(g);
    if (blur > 0) {
      const soft = document.createElement('canvas');
      soft.width = w;
      soft.height = h;
      const s = soft.getContext('2d');
      s.filter = `blur(${blur}px)`;
      s.drawImage(layer, 0, 0);
      return soft;
    }
    return layer;
  };

  // Wide soft halo — this is what makes the outline unclear.
  const halo = paint(1.06, 0.55, blurPx);
  // Mid body, still soft.
  const mid = paint(0.96, 0.85, blurPx * 0.55);
  // Tight opaque core — continuous solid shadow, no particles.
  const core = paint(coreScale, 1, Math.max(2, blurPx * 0.18));

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const o = out.getContext('2d');
  o.drawImage(halo, 0, 0);
  o.drawImage(mid, 0, 0);
  o.drawImage(core, 0, 0);

  return {
    canvas: out,
    ox: BOX_X0 - margin,
    oy: -margin,
  };
}

function bakeBody() {
  return bakeSilhouette((g) => {
    pathPolygon(g, COAT);
    g.fill();
    pathPolygon(g, HANGING);
    g.fill();
  }, { blurPx: 20, coreScale: 0.78, pivot: [150, 280] });
}

function bakeHead() {
  return bakeSilhouette((g) => {
    pathPolygon(g, CROWN);
    g.fill();
    pathEllipse(g, 150, 62, 52, 7, (-3 * Math.PI) / 180);
    g.fill();
    pathEllipse(g, 150, 84, 14, 26);
    g.fill();
  }, { blurPx: 14, coreScale: 0.8, pivot: [150, 70] });
}

function bakeArm() {
  return bakeSilhouette((g) => {
    pathPolygon(g, RAISED);
    g.fill();
    pathEllipse(g, 22, 88, 9, 8);
    g.fill();
    pathPolygon(g, BARREL);
    g.fill();
    pathPolygon(g, CYLINDER);
    g.fill();
    pathPolygon(g, GRIP);
    g.fill();
    pathPolygon(g, HAMMER);
    g.fill();
  }, { blurPx: 11, coreScale: 0.84, pivot: [70, 95] });
}

/** Edge-only wisps: small, faint, biased to the rim, some streaming loose. */
function makeWisps() {
  const regions = [
    { sample: () => samplePolygon(CROWN), center: centroid(CROWN), group: 'head', count: 140 },
    { sample: () => sampleEllipse(150, 62, 54, 9, (-3 * Math.PI) / 180), center: [150, 62], group: 'head', count: 180 },
    { sample: () => sampleEllipse(150, 84, 16, 28), center: [150, 84], group: 'head', count: 100 },
    { sample: () => samplePolygon(COAT), center: centroid(COAT), group: null, count: 420 },
    { sample: () => samplePolygon(HANGING), center: centroid(HANGING), group: null, count: 150 },
    { sample: () => samplePolygon(RAISED), center: centroid(RAISED), group: 'arm', count: 130 },
    { sample: () => sampleEllipse(22, 88, 11, 10), center: [22, 88], group: 'arm', count: 40 },
    { sample: () => samplePolygon(BARREL), center: centroid(BARREL), group: 'arm', count: 50 },
    { sample: () => samplePolygon(CYLINDER), center: centroid(CYLINDER), group: 'arm', count: 45 },
  ];

  const wisps = [];
  for (const region of regions) {
    const [cx, cy] = region.center;
    for (let i = 0; i < region.count; i += 1) {
      let [x, y] = region.sample();
      const len = Math.hypot(x - cx, y - cy) || 1;
      // Push past the outline so the fringe hangs outside the solid core and breaks the hard edge.
      const push = between(6, 18);
      x += ((x - cx) / len) * push + gauss() * 4;
      y += ((y - cy) / len) * push + gauss() * 4;

      const loose = Math.random() < 0.7;
      const hem = loose && y > 400;
      wisps.push({
        x,
        y,
        radius: between(2.5, 7),
        alpha: between(0.05, 0.14),
        group: region.group,
        amp: between(1.5, 5.5),
        rateX: between(0.25, 0.7),
        rateY: between(0.2, 0.6),
        phaseX: Math.random() * Math.PI * 2,
        phaseY: Math.random() * Math.PI * 2,
        loose,
        cycle: Math.random(),
        speed: between(0.05, 0.14),
        driftX: between(-22, 22) + (x - cx) * 0.25,
        driftY: hem ? between(12, 40) : -between(16, 50),
      });
    }
  }
  return wisps;
}

function makeWispSprite() {
  const size = 64;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const g = sprite.getContext('2d');
  const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(3, 2, 2, 0.9)');
  gradient.addColorStop(0.4, 'rgba(3, 2, 2, 0.35)');
  gradient.addColorStop(1, 'rgba(3, 2, 2, 0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  return sprite;
}

function makeEyeSprite() {
  const size = 96;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const g = sprite.getContext('2d');
  const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 60, 40, 1)');
  gradient.addColorStop(0.45, 'rgba(255, 60, 40, 0.55)');
  gradient.addColorStop(1, 'rgba(255, 60, 40, 0)');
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

  const bodyLayer = bakeBody();
  const headLayer = bakeHead();
  const armLayer = bakeArm();
  const wisps = makeWisps();
  const wispSprite = makeWispSprite();
  const eyeGlow = makeEyeSprite();

  let dirty = true;
  lc.on(window, 'resize', () => {
    dirty = true;
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const boxW = body.clientWidth;
    const boxH = body.clientHeight;
    if (!boxW || !boxH) return;
    dirty = false;
    const unit = boxW / BOX_W;
    canvas.width = Math.max(1, Math.round(boxW * (1 + PAD * 2) * dpr));
    canvas.height = Math.max(1, Math.round(boxH * (1 + PAD * 2) * dpr));
    ctx.setTransform(
      dpr * unit, 0, 0, dpr * unit,
      dpr * (boxW * PAD - BOX_X0 * unit),
      dpr * boxH * PAD,
    );
  }

  let clock = 0;
  let kick = 0;
  let last = performance.now();

  function drawLayer(layer, pivot, angle, shiftX, shiftY) {
    ctx.save();
    ctx.translate(shiftX, shiftY);
    if (pivot && angle) {
      ctx.translate(pivot[0], pivot[1]);
      ctx.rotate(angle);
      ctx.translate(-pivot[0], -pivot[1]);
    }
    ctx.globalAlpha = 0.88;
    ctx.drawImage(layer.canvas, layer.ox, layer.oy);
    ctx.restore();
  }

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

    const shiftX = Math.sin(clock * 0.37) * 2.4;
    const shiftY = Math.sin(clock * 0.5 + 1) * 0.9;
    const headAngle = 0.07 + Math.sin(clock * 0.9) * 0.025;
    const armAngle = Math.sin(clock * 1.1) * 0.018 - kick * 0.05;
    const shock = 1 + kick * 2.8;

    // Solid soft core first — continuous shadow, not blotches.
    drawLayer(bodyLayer, null, 0, shiftX, shiftY);
    drawLayer(headLayer, HEAD_PIVOT, headAngle, shiftX, shiftY);
    drawLayer(armLayer, ARM_PIVOT, armAngle, shiftX, shiftY);

    // Fine fringe only — the unclear outline.
    for (const puff of wisps) {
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
      const r = puff.radius * (1 + kick * 0.3);
      ctx.drawImage(wispSprite, x - r, y - r, r * 2, r * 2);
    }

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
    fire() {
      kick = 1;
    },
  };
}
