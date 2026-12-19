// Living illustrated Canvas2D renderer for Bosmere Town Street Exterior.
// Uses the 2000x750 painted artwork (/assets/guild-exterior.jpg) as base and brings it to life:
// - 4 extracted hand-inked shop signs swinging cleanly from their iron bars
// - Undulating Blacksmith forge flames, rising sparks, and flickering orange bounce light
// - Volumetric chimney smoke drifting with the wind
// - 5 flickering outdoor lanterns, cobblestone reflections, glowing Apothecary vials & Enchantment crystal shimmer
// - Drifting dusk clouds, wind-blown embers/petals, and diegetic hover rim glow

import { makeGlowSprite, makeOffscreen, makeRng, organicNoise } from './textures.js';

const WORLD_W = 2000;
const WORLD_H = 750;
const ART_URL = '/assets/guild-exterior.jpg';

export const EXTERIOR_HOTSPOTS = [
  {
    id: 'layer-shop-guild-entrance',
    label: 'Adventurers’ Guild Hall — Enter',
    ariaLabel: "Adventurers' Guild Hall — Return inside",
    x: 110,
    y: 140,
    w: 505,
    h: 490,
    parallax: 1,
    focusX: 360,
  },
  {
    id: 'layer-shop-blacksmith',
    label: 'Blacksmith — Weapons & Armor',
    ariaLabel: 'Blacksmith — Weapons and Armor',
    x: 615,
    y: 175,
    w: 525,
    h: 465,
    parallax: 1,
    focusX: 895,
  },
  {
    id: 'layer-shop-potions',
    label: 'Apothecary — Potions & Draughts',
    ariaLabel: 'Apothecary — Potions and Draughts',
    x: 1140,
    y: 190,
    w: 380,
    h: 425,
    parallax: 1,
    focusX: 1330,
  },
  {
    id: 'layer-shop-enchantments',
    label: 'Enchantment Workshop — Runes',
    ariaLabel: 'Enchantment Workshop — Passive Runes',
    x: 1550,
    y: 75,
    w: 435,
    h: 585,
    parallax: 1,
    focusX: 1775,
  },
];

// Pixel-verified sign cutouts in 2000x750 artwork space.
// `poly` traces the wooden board; `hangers` cover the rings that swing with it.
// Iron brackets stay in the static painting. `amp` is hinge pitch in radians.
const SIGN_DEFS = [
  {
    id: 'guild',
    pivotX: 571,
    pivotY: 387,
    box: { x: 512, y: 384, w: 120, h: 100 },
    poly: [
      [520, 422], [523, 414], [534, 409], [548, 406], [560, 404], [571, 403],
      [584, 404], [598, 407], [610, 411], [620, 417], [624, 426], [625, 446],
      [622, 458], [612, 467], [598, 473], [584, 477], [570, 478], [554, 475],
      [538, 470], [526, 463], [520, 453], [517, 440], [517, 428],
    ],
    hangers: [
      { x: 540, y: 385, w: 17, h: 36 },
      { x: 585, y: 385, w: 18, h: 36 },
    ],
    phase: 0.2,
    freq: 1.05,
    amp: 0.24,
    glow: false,
  },
  {
    id: 'blacksmith',
    pivotX: 686,
    pivotY: 378,
    box: { x: 636, y: 374, w: 98, h: 118 },
    poly: [
      [646, 416], [650, 408], [662, 403], [674, 399], [686, 398], [700, 400],
      [712, 405], [722, 412], [726, 422], [727, 448], [725, 462], [716, 472],
      [702, 479], [686, 484], [670, 481], [656, 474], [647, 464], [643, 450],
      [643, 430],
    ],
    hangers: [
      { x: 660, y: 376, w: 17, h: 38 },
      { x: 696, y: 376, w: 18, h: 38 },
    ],
    phase: 1.5,
    freq: 0.92,
    amp: 0.22,
    glow: false,
  },
  {
    id: 'potions',
    pivotX: 1473,
    pivotY: 376,
    box: { x: 1436, y: 372, w: 74, h: 106 },
    poly: [
      [1443, 410], [1447, 403], [1456, 398], [1466, 395], [1474, 394], [1484, 396],
      [1494, 401], [1502, 408], [1505, 418], [1505, 440], [1502, 454], [1492, 463],
      [1478, 469], [1466, 470], [1454, 465], [1445, 456], [1441, 444], [1441, 422],
    ],
    hangers: [
      { x: 1451, y: 374, w: 16, h: 36 },
      { x: 1479, y: 374, w: 16, h: 36 },
    ],
    phase: 2.8,
    freq: 1.24,
    amp: 0.28,
    glow: false,
  },
  {
    id: 'enchantments',
    pivotX: 1590,
    pivotY: 346,
    box: { x: 1540, y: 342, w: 100, h: 148 },
    poly: [
      [1549, 390], [1553, 382], [1564, 376], [1576, 372], [1590, 370], [1604, 373],
      [1616, 378], [1626, 385], [1631, 394], [1632, 428], [1631, 452], [1624, 464],
      [1610, 474], [1594, 481], [1580, 480], [1566, 474], [1554, 464], [1548, 452],
      [1546, 424], [1546, 402],
    ],
    hangers: [
      { x: 1561, y: 344, w: 18, h: 42 },
      { x: 1601, y: 344, w: 18, h: 42 },
    ],
    phase: 3.9,
    freq: 1.12,
    amp: 0.26,
    glow: true,
  },
];

// Pixel-verified light & fire anchors
const FORGE = { left: 921, right: 990, top: 460, bottom: 530, cx: 955, fireCx: 947, fireY: 527 };
const FORGE_FG_BOX = { x: 921, y: 516, w: 69, h: 15 };
const LANTERNS = [
  { x: 262, y: 478, r: 108, phase: 0.5, weight: 0.92 },
  { x: 466, y: 478, r: 108, phase: 1.8, weight: 0.92 },
  { x: 1538, y: 434, r: 82, phase: 2.9, weight: 0.72 },
  { x: 1646, y: 488, r: 92, phase: 4.1, weight: 0.85 },
  { x: 1696, y: 488, r: 92, phase: 5.2, weight: 0.85 },
];
const CHIMNEYS = [
  { x: 784, y: 124, count: 10, scale: 1.0, alpha: 0.24 }, // Blacksmith heavy smoke
  { x: 1144, y: 190, count: 5, scale: 0.55, alpha: 0.14 }, // Apothecary faint wisp
];

function tracePolyPath(ctx, poly, ox = 0, oy = 0) {
  ctx.beginPath();
  for (let i = 0; i < poly.length; i += 1) {
    const px = poly[i][0] + ox;
    const py = poly[i][1] + oy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function paintSignMask(ctx, def, ox, oy, dilate = 0) {
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  tracePolyPath(ctx, def.poly, ox, oy);
  ctx.fill();
  if (dilate > 0) {
    ctx.lineWidth = dilate * 2;
    ctx.stroke();
  }
  for (const h of def.hangers) {
    const x = h.x + ox;
    const y = h.y + oy;
    if (dilate > 0) {
      // Grow sideways and down; keep the top tight so the iron bar stays intact.
      ctx.fillRect(x - dilate, y - Math.min(1.5, dilate * 0.35), h.w + dilate * 2, h.h + dilate * 1.15);
    } else {
      ctx.fillRect(x, y, h.w, h.h);
    }
  }
  ctx.restore();
}

/**
 * Cover the rest-pose sign with nearby background pixels so a swing never
 * leaves a ghost of the original board or hanging rings.
 */
function buildSignPatch(img, def, pad = 12) {
  const { box } = def;
  const sx = Math.max(0, box.x - pad);
  const sy = Math.max(0, box.y - pad);
  const pw = Math.min(img.width - sx, box.w + pad * 2);
  const ph = Math.min(img.height - sy, box.h + pad * 2);

  const src = makeOffscreen(pw, ph);
  src.ctx.drawImage(img, sx, sy, pw, ph, 0, 0, pw, ph);
  const pixels = src.ctx.getImageData(0, 0, pw, ph);
  const data = pixels.data;

  const maskCanvas = makeOffscreen(pw, ph);
  paintSignMask(maskCanvas.ctx, def, -sx, -sy, 3.2);
  const mask = maskCanvas.ctx.getImageData(0, 0, pw, ph).data;
  const hole = new Uint8Array(pw * ph);
  for (let i = 0; i < hole.length; i += 1) hole[i] = mask[i * 4 + 3] > 24 ? 1 : 0;

  // Fill each hole run from the real background pixels on either side of that row.
  // The swing only uncovers a thin rim, so matching the local edge color matters
  // more than inventing texture in the middle of the hidden board.
  const filled = new Uint8ClampedArray(data);
  const sampleAt = (x, y) => {
    const i = (y * pw + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };
  for (let y = 0; y < ph; y += 1) {
    let x = 0;
    while (x < pw) {
      if (!hole[y * pw + x]) {
        x += 1;
        continue;
      }
      const x0 = x;
      while (x < pw && hole[y * pw + x]) x += 1;
      const x1 = x - 1;
      let left = null;
      let right = null;
      if (x0 > 0) left = sampleAt(x0 - 1, y);
      if (x1 < pw - 1) right = sampleAt(x1 + 1, y);
      if (!left && !right) {
        for (let yy = y - 1; yy >= 0 && !left; yy -= 1) {
          if (!hole[yy * pw + x0]) left = sampleAt(x0, yy);
        }
        for (let yy = y + 1; yy < ph && !right; yy += 1) {
          if (!hole[yy * pw + x0]) right = sampleAt(x0, yy);
        }
      }
      const a = left || right || [90, 78, 68];
      const b = right || left || a;
      const span = Math.max(1, x1 - x0 + 1);
      for (let xx = x0; xx <= x1; xx += 1) {
        const t = (xx - x0 + 0.5) / span;
        const di = (y * pw + xx) * 4;
        filled[di] = Math.round(a[0] * (1 - t) + b[0] * t);
        filled[di + 1] = Math.round(a[1] * (1 - t) + b[1] * t);
        filled[di + 2] = Math.round(a[2] * (1 - t) + b[2] * t);
        filled[di + 3] = 255;
      }
    }
  }

  // The lower rim is the part a swing most often reveals. Pull those pixels
  // toward the wall directly beneath the board so a left-right blend cannot
  // leave a muddy underline.
  for (let y = 0; y < ph; y += 1) {
    for (let x = 0; x < pw; x += 1) {
      const idx = y * pw + x;
      if (!hole[idx]) continue;
      let belowY = -1;
      for (let yy = y + 1; yy < Math.min(ph, y + 7); yy += 1) {
        if (!hole[yy * pw + x]) {
          belowY = yy;
          break;
        }
      }
      if (belowY < 0) continue;
      const dist = belowY - y;
      const wgt = Math.max(0, 1 - (dist - 1) / 5);
      if (wgt <= 0) continue;
      const di = idx * 4;
      const si = (belowY * pw + x) * 4;
      filled[di] = Math.round(filled[di] * (1 - wgt) + data[si] * wgt);
      filled[di + 1] = Math.round(filled[di + 1] * (1 - wgt) + data[si + 1] * wgt);
      filled[di + 2] = Math.round(filled[di + 2] * (1 - wgt) + data[si + 2] * wgt);
    }
  }

  const raw = makeOffscreen(pw, ph);
  const out = raw.ctx.createImageData(pw, ph);
  out.data.set(filled);
  raw.ctx.putImageData(out, 0, 0);

  const patch = makeOffscreen(pw, ph);
  patch.ctx.filter = 'blur(0.7px)';
  patch.ctx.drawImage(maskCanvas.canvas, 0, 0);
  patch.ctx.filter = 'none';
  patch.ctx.globalCompositeOperation = 'source-in';
  patch.ctx.drawImage(raw.canvas, 0, 0);

  return { canvas: patch.canvas, x: sx, y: sy };
}

function buildSignAssets(img) {
  return SIGN_DEFS.map((def) => {
    const { x, y, w, h } = def.box;

    const alphaMask = makeOffscreen(w, h);
    alphaMask.ctx.filter = 'blur(0.55px)';
    paintSignMask(alphaMask.ctx, def, -x, -y, 1.1);
    alphaMask.ctx.filter = 'none';

    const sprite = makeOffscreen(w, h);
    sprite.ctx.drawImage(alphaMask.canvas, 0, 0);
    sprite.ctx.globalCompositeOperation = 'source-in';
    sprite.ctx.drawImage(img, x, y, w, h, 0, 0, w, h);

    const patch = buildSignPatch(img, def);

    return {
      def,
      sprite: sprite.canvas,
      spriteX: x,
      spriteY: y,
      patch: patch.canvas,
      patchX: patch.x,
      patchY: patch.y,
    };
  });
}

/** Pre-extract the dark charred logs & stone sill so the forge flames burn inside. */
function buildForgeForeground(img) {
  const { x, y, w, h } = FORGE_FG_BOX;
  const fg = makeOffscreen(w, h);
  fg.ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
  const data = fg.ctx.getImageData(0, 0, w, h);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const isFire = lum > 135 || (r > 175 && g > 105 && r - b > 75);
    if (isFire || lum >= 122) {
      d[i + 3] = 0;
    } else {
      d[i + 3] = Math.min(255, Math.max(0, Math.round((122 - lum) * 7.5)));
    }
  }
  fg.ctx.putImageData(data, 0, 0);
  return fg.canvas;
}

function drawForgeFlames(ctx, time, sparks, forgeFg, forgeGlow, warmGlow, motion) {
  const { left, right, top, bottom, cx, fireCx, fireY } = FORGE;
  const flick = 0.78 + 0.22 * organicNoise(time * 5.6, 2.2) * motion;

  // Clipped strictly inside the true stone forge arch opening
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left, bottom);
  ctx.lineTo(left, top + 34);
  ctx.bezierCurveTo(left + 12, top, right - 12, top, right, top + 34);
  ctx.lineTo(right, bottom);
  ctx.closePath();
  ctx.clip();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.3 * flick;
  ctx.drawImage(forgeGlow, fireCx - 54, fireY - 68, 108, 96);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 6; i += 1) {
    const spread = (i / 5) * 2 - 1;
    const fx = fireCx + spread * 16;
    const n1 = organicNoise(time * 4.8 + i * 0.9, i * 2.1) * motion;
    const fh = (44 - Math.abs(spread) * 16) * (0.8 + n1 * 0.32);
    const fw = (10 - Math.abs(spread) * 2) * (0.9 + n1 * 0.14);
    const sway = n1 * 8;

    const grad = ctx.createLinearGradient(fx, fireY, fx + sway, fireY - fh);
    grad.addColorStop(0, 'rgba(255, 238, 162, 0.76)');
    grad.addColorStop(0.35, 'rgba(255, 168, 48, 0.82)');
    grad.addColorStop(0.75, 'rgba(220, 68, 18, 0.58)');
    grad.addColorStop(1, 'rgba(120, 18, 8, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(fx - fw, fireY);
    ctx.quadraticCurveTo(fx - fw * 0.7 + sway * 0.35, fireY - fh * 0.55, fx + sway, fireY - fh);
    ctx.quadraticCurveTo(fx + fw * 0.7 + sway * 0.35, fireY - fh * 0.55, fx + fw, fireY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of sparks) {
    const life = (time * s.speed + s.phase) % 1;
    const sx = fireCx + s.offsetX * 0.78 + Math.sin(life * 8 + s.phase * 11) * 11 * motion;
    const sy = fireY - 8 - life * 68;
    const alpha = Math.sin(life * Math.PI) * 0.84;
    ctx.fillStyle = `rgba(255, ${Math.round(150 + (1 - life) * 90)}, 66, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, s.size * (1 - life * 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Re-composite dark charred logs & stone sill over the flames so fire sits inside
  if (forgeFg) {
    ctx.drawImage(forgeFg, FORGE_FG_BOX.x, FORGE_FG_BOX.y);
  }

  ctx.restore(); // end forge clip

  // Soft warm flickering bounce light onto stone arch, anvil, awning & cobblestone street
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.18 * flick;
  ctx.drawImage(forgeGlow, cx - 195, 345, 390, 290);
  ctx.globalAlpha = 0.09 * flick;
  ctx.drawImage(warmGlow, cx - 140, 520, 290, 110);
  ctx.restore();
}

export function createExteriorRenderer() {
  const warmGlow = makeGlowSprite(255, 190, 96, 256);
  const forgeGlow = makeGlowSprite(255, 116, 40, 256);
  const tealGlow = makeGlowSprite(92, 218, 186, 256);
  const arcaneGlow = makeGlowSprite(166, 134, 248, 256);

  let art = null;
  let signs = null;
  let forgeFg = null;
  let loaded = false;
  let loadTime = -1;
  let disposed = false;

  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    if (disposed) return;
    art = img;
    signs = buildSignAssets(img);
    forgeFg = buildForgeForeground(img);
    loaded = true;
  };
  img.src = ART_URL;

  const rng = makeRng(91234);
  const sparks = Array.from({ length: 14 }, () => ({
    offsetX: (rng() - 0.5) * 48,
    speed: 0.42 + rng() * 0.52,
    phase: rng(),
    size: 1.2 + rng() * 1.6,
  }));
  const smokeSeeds = CHIMNEYS.map((ch) =>
    Array.from({ length: ch.count }, (_, i) => ({
      phase: i / ch.count,
      drift: 0.8 + rng() * 0.45,
      size: (18 + rng() * 16) * ch.scale,
    })),
  );
  const clouds = Array.from({ length: 5 }, (_, i) => ({
    x: i * 420 + rng() * 120,
    y: 42 + rng() * 115,
    w: 220 + rng() * 190,
    h: 32 + rng() * 20,
    speed: 5 + rng() * 7,
    alpha: 0.06 + rng() * 0.06,
  }));
  const breezeMotes = Array.from({ length: 24 }, () => ({
    x: rng() * WORLD_W,
    y: 350 + rng() * 340,
    speed: 18 + rng() * 26,
    phase: rng() * Math.PI * 2,
    size: 1.2 + rng() * 1.8,
    isEmber: rng() < 0.45,
  }));

  function render(ctx, { time, camX, offsetX = 0, offsetY = 0, vw, vh, scale, hoveredId, guidedIds, reducedMotion }) {
    const motion = reducedMotion ? 0.12 : 1;
    // Unified evening breeze wave with gentle gusts
    const gust = Math.max(0, Math.sin(time * 0.42 + 0.6)) * 0.72;
    const breeze = (Math.sin(time * 1.15) * 0.58 + Math.sin(time * 2.55) * 0.24 + gust) * motion;

    ctx.clearRect(0, 0, vw, vh);
    ctx.fillStyle = '#18141a';
    ctx.fillRect(0, 0, vw, vh);

    if (!loaded || !art) {
      const g = ctx.createLinearGradient(0, 0, 0, vh);
      g.addColorStop(0, '#1e1a28');
      g.addColorStop(1, '#3b2c25');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, vw, vh);
      return;
    }

    if (loadTime < 0) loadTime = time;
    const fadeIn = Math.min(1, (time - loadTime) / 0.28);

    ctx.save();
    ctx.globalAlpha = fadeIn;
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    ctx.translate(-camX, 0);

    // 1. Base hand-illustrated Bosmere street artwork
    ctx.drawImage(art, 0, 0, WORLD_W, WORLD_H);

    // 2. Subtle slow-drifting dusk clouds high across the twilight sky
    for (const c of clouds) {
      const cx = ((c.x + time * c.speed * motion) % (WORLD_W + 460)) - 230;
      ctx.fillStyle = `rgba(235, 192, 168, ${c.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Billowing volumetric chimney smoke drifting right in the breeze
    CHIMNEYS.forEach((ch, ci) => {
      for (const p of smokeSeeds[ci]) {
        const life = (time * 0.16 * p.drift + p.phase) % 1;
        const sx = ch.x + life * (110 + breeze * 42) * ch.scale;
        const sy = ch.y - life * 125 * ch.scale;
        const sr = p.size * (0.65 + life * 1.9);
        const sa = Math.sin(life * Math.PI) * ch.alpha;
        ctx.fillStyle = `rgba(182, 166, 158, ${sa.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 4. Undulating Blacksmith forge fire & warm bounce light
    drawForgeFlames(ctx, time, sparks, forgeFg, forgeGlow, warmGlow, motion);

    // 5. 5 Independently flickering outdoor lanterns + cobblestone reflections
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of LANTERNS) {
      const flick = Math.max(0.6, 0.86 + organicNoise(time * 5.8, l.phase * 2.3) * 0.18 * motion);
      ctx.globalAlpha = 0.28 * l.weight * flick;
      ctx.drawImage(warmGlow, l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
      // Warm cobblestone pool beneath doorway/post lanterns
      ctx.globalAlpha = 0.11 * l.weight * flick;
      ctx.drawImage(warmGlow, l.x - 85, 585, 170, 56);
    }
    ctx.restore();

    // 6. Living Apothecary teal bay window shimmer
    const tFlick = 0.82 + 0.18 * Math.sin(time * 1.9 + 1.1) * motion;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22 * tFlick;
    ctx.drawImage(tealGlow, 1226, 405, 178, 162);
    ctx.globalAlpha = 0.1 * tFlick;
    ctx.drawImage(tealGlow, 1245, 565, 140, 52);
    ctx.restore();

    // 7. Living Enchantment Workshop arcane glow (windows + glowing blue flower planters)
    const vFlick = 0.78 + 0.22 * Math.sin(time * 2.3 + 0.5) * motion;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.24 * vFlick;
    ctx.drawImage(arcaneGlow, 1665, 200, 175, 210);
    ctx.globalAlpha = 0.18 * vFlick;
    ctx.drawImage(arcaneGlow, 1815, 435, 100, 140);
    ctx.globalAlpha = 0.26 * vFlick;
    ctx.drawImage(arcaneGlow, 1632, 536, 84, 84);
    ctx.drawImage(arcaneGlow, 1814, 568, 84, 84);
    ctx.restore();

    // 8. Shop signs hinging back and forth on their horizontal bars.
    // Two rings on a bar can tip toward and away from the wall; they cannot
    // rotate sideways in the picture plane.
    if (signs) {
      for (const s of signs) {
        const { def, sprite, spriteX, spriteY, patch, patchX, patchY } = s;
        const pitch =
          (breeze * def.amp * 0.5 + Math.sin(time * def.freq + def.phase) * def.amp) * motion;
        const scaleY = Math.cos(pitch);

        ctx.drawImage(patch, patchX, patchY);

        ctx.save();
        ctx.translate(def.pivotX, def.pivotY);
        ctx.scale(1, scaleY);
        ctx.drawImage(sprite, spriteX - def.pivotX, spriteY - def.pivotY);

        if (Math.abs(pitch) > 0.012) {
          ctx.beginPath();
          for (let i = 0; i < def.poly.length; i += 1) {
            const dx = def.poly[i][0] - def.pivotX;
            const dy = def.poly[i][1] - def.pivotY;
            if (i === 0) ctx.moveTo(dx, dy);
            else ctx.lineTo(dx, dy);
          }
          ctx.closePath();
          const tip = Math.sin(pitch);
          ctx.fillStyle =
            tip < 0
              ? `rgba(14, 10, 8, ${Math.min(0.14, -tip * 0.42).toFixed(3)})`
              : `rgba(255, 224, 182, ${Math.min(0.09, tip * 0.26).toFixed(3)})`;
          ctx.fill();
        }

        if (def.glow) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.28 * vFlick;
          ctx.drawImage(arcaneGlow, -42, 22, 84, 92);
        }
        ctx.restore();
      }
    }

    // 9. Wind-blown embers & evening motes skimming across the cobbles
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of breezeMotes) {
      const mx = ((m.x + time * m.speed * (1 + Math.max(0, breeze * 0.45)) * motion) % (WORLD_W + 60)) - 30;
      const my = m.y + Math.sin(time * 1.8 + m.phase) * 14 * motion;
      ctx.fillStyle = m.isEmber ? 'rgba(255, 168, 86, 0.56)' : 'rgba(232, 214, 248, 0.32)';
      ctx.beginPath();
      ctx.arc(mx, my, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 10. Subtle diegetic hover rim glow on hovered storefront
    for (const h of EXTERIOR_HOTSPOTS) {
      if (hoveredId !== h.id && !guidedIds?.has(h.id)) continue;
      const sprite =
        h.id === 'layer-shop-potions'
          ? tealGlow
          : h.id === 'layer-shop-enchantments'
            ? arcaneGlow
            : h.id === 'layer-shop-blacksmith'
              ? forgeGlow
              : warmGlow;
      const hcx = h.x + h.w * 0.5;
      const hcy = h.y + h.h * 0.56;
      const size = Math.max(h.w, h.h) * 1.05;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.16;
      ctx.drawImage(sprite, hcx - size * 0.5, hcy - size * 0.5, size, size);
      ctx.restore();
    }

    ctx.restore(); // end world transform

    // Gentle twilight edge vignette
    const vig = ctx.createRadialGradient(
      vw * 0.5,
      vh * 0.48,
      Math.min(vw, vh) * 0.32,
      vw * 0.5,
      vh * 0.5,
      Math.max(vw, vh) * 0.78,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(10, 7, 10, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, vw, vh);
  }

  return {
    worldWidth: WORLD_W,
    worldHeight: WORLD_H,
    hotspots: EXTERIOR_HOTSPOTS,
    render,
    dispose() {
      disposed = true;
      art = null;
      signs = null;
    },
  };
}
