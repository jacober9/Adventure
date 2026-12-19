// Living illustrated Canvas2D renderer for Bosmere Town Street Exterior.
// Uses the 2000x750 painted artwork (/assets/guild-exterior.jpg) as base and brings it to life:
// - 4 separate hanging shop signs, each chained to the underside of its iron bar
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

// Transparent sign PNGs. Each chain top is mapped onto a hang point on the
// underside of that building's iron bar so both chains stay seated.
const SIGN_DEFS = [
  {
    id: 'guild',
    url: '/assets/signs/guild.png',
    chainL: { x: 18.78, y: 8 },
    chainR: { x: 149.94, y: 1 },
    hangL: { x: 546, y: 398.8 },
    hangR: { x: 606, y: 396.6 },
    phase: 0.2,
    freq: 1.05,
    amp: 0.3,
    swingDir: -1, // faces left-front -> swings perpendicular (left/right)
    mass: 1.15,
    glow: false,
  },
  {
    id: 'blacksmith',
    url: '/assets/signs/blacksmith.png',
    chainL: { x: 22.18, y: 2 },
    chainR: { x: 139.36, y: 11 },
    hangL: { x: 656, y: 387.6 },
    hangR: { x: 708, y: 390.4 },
    phase: 1.5,
    freq: 0.92,
    amp: 0.26,
    swingDir: 1, // faces right-front
    mass: 1.3,
    glow: false,
  },
  {
    id: 'potions',
    url: '/assets/signs/potions.png',
    chainL: { x: 19.18, y: 8 },
    chainR: { x: 92.5, y: 0 },
    hangL: { x: 1455, y: 391.3 },
    hangR: { x: 1492, y: 388.3 },
    phase: 2.8,
    freq: 1.24,
    amp: 0.38,
    swingDir: -1, // faces left-front
    mass: 0.9,
    glow: false,
  },
  {
    id: 'enchantments',
    url: '/assets/signs/enchantments.png',
    chainL: { x: 31.81, y: 2 },
    chainR: { x: 120.0, y: 7 },
    hangL: { x: 1566, y: 362.1 },
    hangR: { x: 1610, y: 365.6 },
    phase: 3.9,
    freq: 1.12,
    amp: 0.34,
    swingDir: 1, // faces right-front
    mass: 1.0,
    glow: true,
  },
];

function signHangPose(def) {
  const cdx = def.chainR.x - def.chainL.x;
  const cdy = def.chainR.y - def.chainL.y;
  const hdx = def.hangR.x - def.hangL.x;
  const hdy = def.hangR.y - def.hangL.y;
  return {
    scale: Math.hypot(hdx, hdy) / Math.hypot(cdx, cdy),
    rot: Math.atan2(hdy, hdx) - Math.atan2(cdy, cdx),
    midX: (def.hangL.x + def.hangR.x) * 0.5,
    midY: (def.hangL.y + def.hangR.y) * 0.5,
  };
}

// Pixel-verified light & fire anchors
const FORGE = { left: 921, right: 990, top: 462, bottom: 530, cx: 955, fireCx: 944, fireY: 527 };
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

/** Pre-load the 4 dedicated transparent sign PNGs and notify once all settle. */
function loadSignImages(onReady) {
  let remaining = SIGN_DEFS.length;
  const loaded = SIGN_DEFS.map((def) => {
    const img = new Image();
    img.decoding = 'async';
    const done = () => {
      remaining -= 1;
      if (remaining === 0) onReady(loaded);
    };
    img.onload = done;
    img.onerror = done;
    img.src = def.url;
    return { def, img };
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
    forgeFg = buildForgeForeground(img);
    loaded = true;
  };
  img.src = ART_URL;

  loadSignImages((loadedSigns) => {
    if (disposed) return;
    signs = loadedSigns;
  });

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
    speed: 6 + rng() * 10,
    bobSpeed: 0.55 + rng() * 0.45,
    bobAmp: 6 + rng() * 6,
    phase: rng() * Math.PI * 2,
    size: 1.2 + rng() * 1.8,
    isEmber: rng() < 0.45,
  }));

  // Per-sign damped pendulum physics state driven by randomized gusty wind
  let lastTime = -1;
  let nextGustAt = 0.8;
  let gustStrength = 0.45;
  let gustEndAt = 2.6;
  const signPhysics = SIGN_DEFS.map((def) => ({
    angle: (rng() - 0.5) * 0.08,
    vel: 0,
    seed: def.phase * 3.7 + 1.3,
  }));

  function stepSignPhysics(time, motion) {
    if (lastTime < 0) {
      lastTime = time;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, time - lastTime));
    lastTime = time;

    // Occasionally trigger a new random wind gust of varying strength & duration
    if (time >= nextGustAt) {
      const calm = Math.random() < 0.25;
      gustStrength = calm ? 0.1 + Math.random() * 0.18 : 0.42 + Math.random() * 0.82;
      const dur = 1.2 + Math.random() * 2.4;
      gustEndAt = time + dur;
      nextGustAt = gustEndAt + 0.6 + Math.random() * 2.2;
    }
    const activeGust = time < gustEndAt ? gustStrength : 0.18;

    for (let i = 0; i < SIGN_DEFS.length; i += 1) {
      const def = SIGN_DEFS[i];
      const st = signPhysics[i];
      const localNoise = organicNoise(time * 0.9 + st.seed, st.seed * 0.6);
      const localBurst = organicNoise(time * 2.1 + st.seed * 1.4, st.seed * 1.9);
      const windTorque = (localNoise * 0.65 + localBurst * 0.35) * activeGust * def.amp * 7.8 * motion;

      const stiffness = (6.2 * def.freq * def.freq) / def.mass;
      const damping = 1.35 / def.mass;
      const accel = -stiffness * st.angle - damping * st.vel + windTorque;
      st.vel += accel * dt;
      st.angle += st.vel * dt;
      // Soft physical clamp so gusts feel lively without ever flipping the sign upside down
      if (st.angle > 0.42) {
        st.angle = 0.42;
        st.vel *= -0.35;
      } else if (st.angle < -0.42) {
        st.angle = -0.42;
        st.vel *= -0.35;
      }
    }
  }

  function render(ctx, { time, camX, offsetX = 0, offsetY = 0, vw, vh, scale, hoveredId, guidedIds, reducedMotion }) {
    const motion = reducedMotion ? 0.12 : 1;
    stepSignPhysics(time, motion);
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

    // 8. Separate hanging shop signs swinging like rigid hinged boards in gusty wind.
    // Both chains stay pinned on the bar line while the bottom shears along each sign's
    // perpendicular face axis with only subtle vertical arc foreshortening (no squishing).
    if (signs) {
      for (let i = 0; i < signs.length; i += 1) {
        const s = signs[i];
        const { def, img: signImg } = s;
        if (!signImg.complete || !signImg.naturalWidth) continue;

        const pose = signHangPose(def);
        const angle = signPhysics[i].angle * motion;
        const shearX = Math.sin(angle) * 0.34 * def.swingDir;
        const scaleY = 1 - (1 - Math.cos(angle)) * 0.22;
        const srcW = signImg.naturalWidth;
        const srcH = signImg.naturalHeight;
        const drawnW = srcW * pose.scale;
        const drawnH = srcH * pose.scale;
        const shadowShiftX = shearX * drawnH * 0.48;

        // Soft shadow shifting laterally with the swinging bottom of the sign
        ctx.save();
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = '#120b07';
        ctx.beginPath();
        ctx.ellipse(
          pose.midX + 4 + shadowShiftX,
          pose.midY + drawnH * 0.56 * scaleY,
          drawnW * 0.4,
          drawnH * 0.34 * scaleY,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();

        ctx.save();
        // Hinge on the hang line: shearX = 0 at the top bar so chains never slide off,
        // while the board swings smoothly perpendicular to its painted face
        ctx.translate(pose.midX, pose.midY);
        ctx.transform(1, 0, shearX, scaleY, 0, 0);
        ctx.translate(-pose.midX, -pose.midY);
        ctx.translate(def.hangL.x, def.hangL.y);
        ctx.rotate(pose.rot);
        ctx.scale(pose.scale, pose.scale);
        ctx.translate(-def.chainL.x, -def.chainL.y);
        ctx.drawImage(signImg, 0, 0);

        // Pulsing crystal shimmer swinging *with* the Enchantments sign
        if (def.glow) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.28 * vFlick;
          const gW = srcW * 0.92;
          const gH = srcH * 0.62;
          ctx.drawImage(arcaneGlow, srcW * 0.5 - gW * 0.5, srcH * 0.42 - gH * 0.5, gW, gH);
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // 9. Gentle drifting embers & evening motes floating across the cobbles
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of breezeMotes) {
      const mx = ((m.x + time * m.speed * motion) % (WORLD_W + 60)) - 30;
      const my = m.y + Math.sin(time * m.bobSpeed + m.phase) * m.bobAmp * motion;
      const twinkle = 0.72 + 0.28 * Math.sin(time * 1.3 + m.phase);
      ctx.fillStyle = m.isEmber
        ? `rgba(255, 168, 86, ${(0.52 * twinkle).toFixed(3)})`
        : `rgba(232, 214, 248, ${(0.3 * twinkle).toFixed(3)})`;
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
