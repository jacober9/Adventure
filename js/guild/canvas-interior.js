// Living illustrated Canvas2D renderer for the Adventurers' Guild Hall Interior.
// Uses the 2000x750 painted artwork (/assets/guild-interior.jpg) as base and brings it to life:
// - Seamless blinking, gently breathing & slightly swaying Maren
// - Undulating fireplace flames, pulsing ember bed, rising sparks, and flickering firelight wash
// - 4 independently flickering warm lanterns + dormer sunbeam dust motes
// - Swirling milky-blue/opalescent Identify Orb energy + desk bounce light
// - Atmospheric diegetic hover / onboarding rim glows (zero flat UI boxes)

import { makeGlowSprite, makeOffscreen, makeRng, organicNoise } from './textures.js';

const WORLD_W = 2000;
const WORLD_H = 750;
const ART_URL = '/assets/guild-interior.jpg';

export const INTERIOR_HOTSPOTS = [
  {
    id: 'layer-quest-board',
    label: 'Quest Board',
    ariaLabel: 'Quest Board — View active contracts',
    x: 135,
    y: 115,
    w: 365,
    h: 455,
    parallax: 1,
    focusX: 318,
  },
  {
    id: 'layer-registrar-counter',
    label: 'Maren — Registrar Ledger',
    ariaLabel: 'Maren — Guild Registrar Ledger',
    x: 625,
    y: 270,
    w: 465,
    h: 470,
    parallax: 1,
    focusX: 945,
  },
  {
    id: 'layer-identify-orb',
    label: 'Identify Orb',
    ariaLabel: 'Identify Orb — View stats, rank, and trials',
    x: 1094,
    y: 390,
    w: 88,
    h: 108,
    parallax: 1,
    focusX: 1138,
  },
  {
    id: 'layer-tables-bar',
    label: 'Guild Hall Table — Inventory & Gear',
    ariaLabel: 'Guild Hall Tables — Inventory and Equipment',
    x: 1245,
    y: 450,
    w: 452,
    h: 245,
    parallax: 1,
    focusX: 1475,
  },
  {
    id: 'layer-exit-door',
    label: 'Front Door — Bosmere Street',
    ariaLabel: 'Front Door — Step outside to Bosmere Street',
    x: 1705,
    y: 125,
    w: 265,
    h: 475,
    parallax: 1,
    focusX: 1840,
  },
];

// Pixel-verified anchor coordinates in 2000x750 artwork space
const ORB = { cx: 1138, cy: 433, r: 32.5 };
const HEARTH = {
  left: 1216,
  right: 1308,
  top: 372,
  bottom: 468,
  cx: 1262,
  fireCx: 1257,
  fireY: 462,
  tableX: 1294,
  tableY: 456,
};
const HEARTH_FG_BOX = { x: 1222, y: 440, w: 73, h: 32 };
const LANTERNS = [
  { x: 162, y: 196, r: 195, innerR: 46, phase: 0.4, weight: 1.0 }, // large foreground left
  { x: 576, y: 294, r: 130, innerR: 28, phase: 1.9, weight: 0.78 }, // stairway wall
  { x: 1128, y: 178, r: 165, innerR: 34, phase: 3.1, weight: 0.9 }, // hanging ceiling
  { x: 1634, y: 304, r: 125, innerR: 26, phase: 4.5, weight: 0.75 }, // right doorway wall
];

const MAREN_BOX = { x: 868, y: 282, w: 186, h: 222 };
const MAREN_EYES = [
  { cx: 942.3, cy: 330.65, rx: 6.8, ry: 3.55, tilt: 0.02 }, // viewer's left eye
  { cx: 963.6, cy: 330.95, rx: 5.5, ry: 3.4, tilt: 0.03 }, // viewer's right eye
];

// Soft feathered silhouette path of Maren (in local MAREN_BOX coords) for natural breathing & sway.
function traceMarenSilhouette(ctx) {
  ctx.beginPath();
  ctx.moveTo(46, 222); // left hip/desk edge
  ctx.quadraticCurveTo(8, 210, 4, 178); // left elbow/sleeve
  ctx.quadraticCurveTo(2, 134, 24, 106); // left shoulder
  ctx.quadraticCurveTo(38, 92, 54, 86); // left collarbone
  ctx.quadraticCurveTo(40, 68, 42, 42); // bun / left hair
  ctx.quadraticCurveTo(44, 6, 84, 4); // crown of hair
  ctx.quadraticCurveTo(118, 8, 120, 46); // right hair
  ctx.quadraticCurveTo(116, 70, 106, 88); // right jaw/neck
  ctx.quadraticCurveTo(126, 98, 144, 124); // right shoulder
  ctx.quadraticCurveTo(164, 162, 184, 198); // right forearm reaching to ledger
  ctx.lineTo(186, 222);
  ctx.closePath();
}

/** Pre-extract Maren's feathered cutout sprite and a subtle backdrop patch behind her outline. */
function buildMarenAssets(img) {
  const { x, y, w, h } = MAREN_BOX;

  // 1. Feathered foreground sprite of Maren
  const sprite = makeOffscreen(w, h);
  sprite.ctx.save();
  traceMarenSilhouette(sprite.ctx);
  sprite.ctx.filter = 'blur(2.2px)';
  sprite.ctx.fillStyle = '#000';
  sprite.ctx.fill();
  sprite.ctx.filter = 'none';
  sprite.ctx.globalCompositeOperation = 'source-in';
  sprite.ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
  sprite.ctx.restore();

  // 2. Soft clean backdrop patch behind her head & shoulders (sampled from adjacent stairwell/timber)
  const patch = makeOffscreen(w, h);
  const pCtx = patch.ctx;
  pCtx.save();
  traceMarenSilhouette(pCtx);
  pCtx.filter = 'blur(5px)';
  pCtx.fillStyle = '#000';
  pCtx.fill();
  pCtx.filter = 'none';
  pCtx.globalCompositeOperation = 'source-in';
  pCtx.drawImage(img, x, y, w, h, 0, 0, w, h);
  pCtx.drawImage(img, x + 12, y, 22, 140, 34, 0, 38, 140);
  pCtx.drawImage(img, x + 128, y, 28, 140, 96, 0, 40, 140);
  const blend = pCtx.createLinearGradient(34, 0, 134, 0);
  blend.addColorStop(0, 'rgba(66, 52, 42, 0.48)');
  blend.addColorStop(0.5, 'rgba(72, 57, 46, 0.65)');
  blend.addColorStop(1, 'rgba(66, 52, 42, 0.48)');
  pCtx.fillStyle = blend;
  pCtx.fillRect(36, 4, 96, 136);
  pCtx.restore();

  return { sprite: sprite.canvas, patch: patch.canvas };
}

/** Paint hand-inked blinking eyelids matching Maren's warm storybook skin palette. */
function drawMarenBlink(ctx, blink) {
  if (blink <= 0.02) return;

  for (const eye of MAREN_EYES) {
    const { rx, ry } = eye;
    ctx.save();
    ctx.translate(eye.cx - MAREN_BOX.x, eye.cy - MAREN_BOX.y);
    ctx.rotate(eye.tilt);

    // 1. Fill closing eyelid skin clipped to Maren's natural almond eye opening
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-rx, 0.25);
    ctx.bezierCurveTo(-rx * 0.45, -ry * 1.4, rx * 0.45, -ry * 1.4, rx, 0.25);
    ctx.bezierCurveTo(rx * 0.45, ry * 1.18, -rx * 0.45, ry * 1.18, -rx, 0.25);
    ctx.closePath();
    ctx.clip();

    const lidEdgeY = -ry * 0.85 + blink * (ry * 1.55);
    const coverY = Math.max(lidEdgeY + 0.5, -ry + blink * (ry * 2.18));
    const skin = ctx.createLinearGradient(0, -ry, 0, Math.max(-ry + 0.5, coverY));
    skin.addColorStop(0, '#c29278'); // soft upper crease
    skin.addColorStop(0.5, '#dfb396'); // mid lid matched to artwork
    skin.addColorStop(1, '#e6b99c'); // warm lower rim matching cheek

    ctx.fillStyle = skin;
    ctx.fillRect(-rx - 1.5, -ry - 2.0, rx * 2 + 3, Math.max(1, coverY + ry + 3));

    // Faint upper lid crease fading in as the eyelid stretches closed
    if (blink > 0.2) {
      ctx.strokeStyle = `rgba(128, 86, 64, ${(0.22 * blink).toFixed(3)})`;
      ctx.lineWidth = 0.85;
      ctx.lineCap = 'round';
      const cyTop = -ry * 0.72;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.72, cyTop + 0.55);
      ctx.bezierCurveTo(-rx * 0.25, cyTop - 0.3, rx * 0.25, cyTop - 0.3, rx * 0.72, cyTop + 0.55);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Sweep dark sepia upper lash line outside the clip so it stays crisp when closed
    const archOffset = (1.0 - blink * 2.0) * 1.15;
    ctx.strokeStyle = `rgba(42, 24, 15, ${(0.84 + 0.12 * blink).toFixed(3)})`;
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-rx + 0.4, lidEdgeY - 0.35);
    ctx.bezierCurveTo(
      -rx * 0.35,
      lidEdgeY - archOffset,
      rx * 0.35,
      lidEdgeY - archOffset,
      rx - 0.4,
      lidEdgeY - 0.25,
    );
    ctx.stroke();

    ctx.restore();
  }
}

/** Pre-extract the dark iron grate & crossed firewood logs so flames burn behind them. */
function buildHearthForeground(img) {
  const { x, y, w, h } = HEARTH_FG_BOX;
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

/** Undulating layered flames, pulsing embers, and rising sparks inside the stone hearth. */
function drawHearthFlames(ctx, time, embers, hearthFg, fireGlow, warmGlow, motion) {
  const { left, right, top, bottom, cx, fireCx, fireY, tableX, tableY } = HEARTH;
  const flick = 0.78 + 0.22 * organicNoise(time * 5.2, 1.3) * motion;
  const flick2 = 0.8 + 0.2 * organicNoise(time * 8.1, 4.2) * motion;

  // Clip strictly inside the stone firebox arch, excluding the foreground table corner
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left, bottom);
  ctx.lineTo(left, top + 33);
  ctx.bezierCurveTo(left + 16, top, right - 14, top, right, top + 33);
  ctx.lineTo(right, tableY);
  ctx.lineTo(tableX, tableY);
  ctx.lineTo(tableX, bottom);
  ctx.closePath();
  ctx.clip();

  // Warm breathing ember underlay deep behind logs
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.28 * flick;
  ctx.drawImage(fireGlow, fireCx - 64, fireY - 72, 128, 102);
  ctx.restore();

  // 7 undulating flame tongues rising organically behind the painted grate & logs
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 7; i += 1) {
    const spread = (i / 6) * 2 - 1;
    const fx = fireCx + spread * 19;
    const n1 = organicNoise(time * 4.4 + i * 0.85, i * 1.7) * motion;
    const n2 = organicNoise(time * 7.6 + i * 1.4, i * 3.1) * motion;
    const fh = (48 - Math.abs(spread) * 20) * (0.82 + n1 * 0.3);
    const fw = (11 - Math.abs(spread) * 2) * (0.88 + n2 * 0.16);
    const sway = n1 * 9;

    const grad = ctx.createLinearGradient(fx, fireY, fx + sway, fireY - fh);
    grad.addColorStop(0, 'rgba(255, 232, 152, 0.72)');
    grad.addColorStop(0.28, 'rgba(255, 174, 54, 0.8)');
    grad.addColorStop(0.68, 'rgba(222, 72, 22, 0.58)');
    grad.addColorStop(1, 'rgba(140, 22, 8, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(fx - fw, fireY);
    ctx.quadraticCurveTo(fx - fw * 0.72 + sway * 0.35, fireY - fh * 0.56, fx + sway, fireY - fh);
    ctx.quadraticCurveTo(fx + fw * 0.72 + sway * 0.35, fireY - fh * 0.56, fx + fw, fireY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Rising glowing sparks into the flue
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const e of embers) {
    const life = (time * e.speed + e.phase) % 1;
    const ex = fireCx + e.offsetX * 0.82 + Math.sin(life * 9 + e.phase * 12) * 11 * motion;
    const ey = fireY - 10 - life * 78;
    const alpha = Math.sin(life * Math.PI) * 0.82;
    ctx.fillStyle = `rgba(255, ${Math.round(145 + (1 - life) * 95)}, 68, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(ex, ey, e.size * (1 - life * 0.45), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Re-draw the dark foreground iron grate & crossed logs over the flames so fire sits inside
  if (hearthFg) {
    ctx.drawImage(hearthFg, HEARTH_FG_BOX.x, HEARTH_FG_BOX.y);
  }

  ctx.restore(); // end firebox clip

  // Real-time flickering ambient firelight wash over hearthstone, floor planks & nearby tables
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.18 * flick;
  ctx.drawImage(fireGlow, cx - 220, 310, 440, 310);
  ctx.globalAlpha = 0.1 * flick2;
  ctx.drawImage(warmGlow, cx - 150, 445, 340, 145);
  ctx.restore();
}

/** Swirling translucent milky-blue/opalescent energy inside the Identify Orb. */
function drawIdentifyOrbFx(ctx, time, blueGlow, warmGlow, motion) {
  const { cx, cy, r } = ORB;
  const pulse = 0.82 + 0.18 * Math.sin(time * 2.15) * motion;

  // Soft outer luminous halo & warm/cool desk bounce spill
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.28 * pulse;
  ctx.drawImage(blueGlow, cx - r * 3.1, cy - r * 3.1, r * 6.2, r * 6.2);
  ctx.globalAlpha = 0.18 * pulse;
  ctx.drawImage(warmGlow, cx - r * 2.1, cy - r * 1.4, r * 4.2, r * 3.2);
  ctx.restore();

  // Internal swirling mist ribbons clipped to crystal sphere
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
  ctx.clip();

  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i += 1) {
    const angle = time * (i % 2 === 0 ? 0.72 : -0.5) * motion + i * 2.09;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const g = ctx.createRadialGradient(r * 0.28, 0, 2, 0, 0, r * 0.95);
    g.addColorStop(0, i === 2 ? 'rgba(255, 240, 200, 0.36)' : 'rgba(182, 236, 255, 0.44)');
    g.addColorStop(0.55, 'rgba(92, 188, 240, 0.2)');
    g.addColorStop(1, 'rgba(40, 110, 170, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.85, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (let s = 0; s < 7; s += 1) {
    const sa = time * (0.75 + s * 0.1) * motion + s * 1.05;
    const sr = r * (0.16 + ((s * 0.12) % 0.56));
    const sx = cx + Math.cos(sa) * sr;
    const sy = cy + Math.sin(sa * 1.25) * sr * 0.7;
    ctx.fillStyle = 'rgba(236, 252, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.3 + (s % 2) * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Subtle glass rim shimmer
  ctx.strokeStyle = `rgba(210, 244, 255, ${(0.32 * pulse).toFixed(3)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

export function createInteriorRenderer() {
  const warmGlow = makeGlowSprite(255, 190, 96, 256);
  const fireGlow = makeGlowSprite(255, 118, 42, 256);
  const blueGlow = makeGlowSprite(118, 210, 252, 256);

  let art = null;
  let marenAssets = null;
  let hearthFg = null;
  let loaded = false;
  let loadTime = -1;
  let disposed = false;

  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    if (disposed) return;
    art = img;
    marenAssets = buildMarenAssets(img);
    hearthFg = buildHearthForeground(img);
    loaded = true;
  };
  img.src = ART_URL;

  const rng = makeRng(77312);
  const embers = Array.from({ length: 18 }, () => ({
    offsetX: (rng() - 0.5) * 58,
    speed: 0.34 + rng() * 0.48,
    phase: rng(),
    size: 1.2 + rng() * 1.8,
  }));

  // Warm dust motes drifting across the dormer sunbeams & lantern zones
  const motes = Array.from({ length: 38 }, (_, i) => {
    const inBeam = i < 20;
    return {
      x: inBeam ? 1280 + rng() * 340 : 120 + rng() * 1760,
      y: inBeam ? 60 + rng() * 340 : 120 + rng() * 540,
      speed: 5 + rng() * 11,
      phase: rng() * Math.PI * 2,
      size: 1.0 + rng() * 1.7,
      alpha: inBeam ? 0.32 + rng() * 0.4 : 0.14 + rng() * 0.24,
    };
  });

  // Blinking state machine (occasional natural double blinks)
  let nextBlinkAt = 2.2;
  let blinkElapsed = -1;
  let doublePending = false;

  function updateBlink(time, dt, motion) {
    if (motion <= 0.15) return 0;
    if (blinkElapsed >= 0) {
      blinkElapsed += dt;
      const dur = 0.15;
      if (blinkElapsed >= dur) {
        blinkElapsed = -1;
        if (doublePending) {
          doublePending = false;
          nextBlinkAt = time + 0.14;
        } else {
          nextBlinkAt = time + 2.6 + Math.random() * 3.2;
          doublePending = Math.random() < 0.22;
        }
        return 0;
      }
      return Math.sin((blinkElapsed / dur) * Math.PI);
    }
    if (time >= nextBlinkAt) {
      blinkElapsed = 0;
      return 0;
    }
    return 0;
  }

  function render(ctx, { time, dt, camX, offsetX = 0, offsetY = 0, vw, vh, scale, hoveredId, guidedIds, reducedMotion }) {
    const motion = reducedMotion ? 0.12 : 1;
    const blink = updateBlink(time, dt, motion);

    ctx.clearRect(0, 0, vw, vh);
    ctx.fillStyle = '#140e0a';
    ctx.fillRect(0, 0, vw, vh);

    if (!loaded || !art) {
      const g = ctx.createRadialGradient(vw * 0.5, vh * 0.5, 20, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.7);
      g.addColorStop(0, '#2a1d14');
      g.addColorStop(1, '#100b08');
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

    // 1. Base hand-illustrated Guild Hall artwork
    ctx.drawImage(art, 0, 0, WORLD_W, WORLD_H);

    // 2. Living Maren (soft backdrop patch + subtly breathing/swaying cutout + blinking eyes)
    if (marenAssets) {
      const breathe = Math.sin(time * 1.4) * 1.1 * motion;
      const sway = (Math.sin(time * 0.5) * 1.2 + Math.sin(time * 0.24 + 1.1) * 0.55) * motion;
      const tilt = Math.sin(time * 0.42 + 0.5) * 0.009 * motion;

      // Tiny patch only needed when swaying noticeably so edges stay crisp
      if (Math.abs(sway) > 0.35 || Math.abs(breathe) > 0.35) {
        ctx.save();
        ctx.globalAlpha = 0.78;
        ctx.drawImage(marenAssets.patch, MAREN_BOX.x, MAREN_BOX.y);
        ctx.restore();
      }

      ctx.save();
      ctx.translate(MAREN_BOX.x + 86 + sway, MAREN_BOX.y + MAREN_BOX.h - breathe * 0.5);
      ctx.rotate(tilt);
      ctx.translate(-(MAREN_BOX.x + 86), -(MAREN_BOX.y + MAREN_BOX.h));
      ctx.drawImage(marenAssets.sprite, MAREN_BOX.x, MAREN_BOX.y);

      ctx.save();
      ctx.translate(MAREN_BOX.x, MAREN_BOX.y);
      drawMarenBlink(ctx, blink);
      ctx.restore();
      ctx.restore();
    }

    // 3. Undulating hearth fire & warm flickering firelight wash
    drawHearthFlames(ctx, time, embers, hearthFg, fireGlow, warmGlow, motion);

    // 4. 4 Independently flickering lanterns
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of LANTERNS) {
      const n1 = organicNoise(time * 5.8, l.phase * 2.1) * motion;
      const n2 = organicNoise(time * 10.4, l.phase * 3.7) * motion;
      const flick = Math.max(0.58, 0.86 + n1 * 0.16 + n2 * 0.08);
      ctx.globalAlpha = 0.26 * l.weight * flick;
      ctx.drawImage(warmGlow, l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
      ctx.globalAlpha = 0.34 * l.weight * flick;
      ctx.drawImage(warmGlow, l.x - l.innerR, l.y - l.innerR, l.innerR * 2, l.innerR * 2);
    }
    ctx.restore();

    // 5. Swirling glowing Identify Orb
    drawIdentifyOrbFx(ctx, time, blueGlow, warmGlow, motion);

    // 6. Sunbeam & ambient floating dust motes
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of motes) {
      const my = ((m.y - time * m.speed * motion) % 520 + 520) % 520 + 50;
      const mx = m.x + Math.sin(time * 0.5 + m.phase) * 18 * motion;
      const alpha = m.alpha * (0.55 + 0.45 * Math.sin(time * 1.7 + m.phase));
      ctx.fillStyle = `rgba(255, 228, 172, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(mx, my, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 7. Subtle diegetic hover / onboarding guided glow
    for (const h of INTERIOR_HOTSPOTS) {
      const isHovered = hoveredId === h.id;
      const isGuided = guidedIds?.has(h.id);
      if (!isHovered && !isGuided) continue;

      const isOrb = h.id === 'layer-identify-orb';
      const pulse = isGuided ? 0.55 + 0.45 * Math.sin(time * 3.4) : 1;
      const hcx = h.x + h.w * 0.5;
      const hcy = h.y + h.h * 0.5;
      const size = Math.max(h.w, h.h) * (isOrb ? 2.1 : 1.15);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (isGuided ? 0.36 : 0.16) * pulse;
      ctx.drawImage(isOrb ? blueGlow : warmGlow, hcx - size * 0.5, hcy - size * 0.5, size, size);
      ctx.restore();
    }

    ctx.restore(); // end world transform

    // Soft moody vignette anchoring edges
    const vig = ctx.createRadialGradient(
      vw * 0.5,
      vh * 0.48,
      Math.min(vw, vh) * 0.32,
      vw * 0.5,
      vh * 0.5,
      Math.max(vw, vh) * 0.78,
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(8, 5, 3, 0.36)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, vw, vh);
  }

  return {
    worldWidth: WORLD_W,
    worldHeight: WORLD_H,
    hotspots: INTERIOR_HOTSPOTS,
    render,
    dispose() {
      disposed = true;
      art = null;
      marenAssets = null;
      hearthFg = null;
    },
  };
}
