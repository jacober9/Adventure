// Procedural rustic texture, organic noise, and painterly Canvas2D helpers.
// Zero external dependencies; deterministic PRNG so textures never shimmer across resizes.

export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let r = Math.imul(s ^ (s >>> 15), 1 | s);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Smooth multi-frequency organic signal in roughly [-1, 1]. */
export function organicNoise(t, seed = 0) {
  return (
    0.5 * Math.sin(t * 1.7 + seed) +
    0.3 * Math.sin(t * 4.3 + seed * 2.13) +
    0.2 * Math.sin(t * 9.7 + seed * 3.71)
  );
}

/** Create an offscreen canvas with a 2D context. */
export function makeOffscreen(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return { canvas, ctx: canvas.getContext('2d') };
}

/** Pre-rendered radial light glow sprite for fast additive ('lighter') passes. */
export function makeGlowSprite(r, g, b, size = 256) {
  const { canvas, ctx } = makeOffscreen(size, size);
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
  grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, 0.58)`);
  grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.16)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/** Pre-rendered subtle warm canvas/parchment grain tile to break digital flatness. */
export function makeGrainOverlay(size = 256, seed = 9001) {
  const { canvas, ctx } = makeOffscreen(size, size);
  const rng = makeRng(seed);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const v = 105 + Math.floor(rng() * 60);
    data[i] = v + 8;
    data[i + 1] = v;
    data[i + 2] = Math.max(0, v - 14);
    data[i + 3] = Math.floor(10 + rng() * 24);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Soft rounded rectangle path helper. */
export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** Aged plaster wall with damp blotches, soot darkening near ceiling, and fine cracks. */
export function drawAgedPlaster(
  ctx,
  x,
  y,
  w,
  h,
  rng,
  { base = '#443529', stain = '#241a13', highlight = '#614d3b', sootTop = 0.58 } = {},
) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, stain);
  grad.addColorStop(0.28, base);
  grad.addColorStop(0.82, base);
  grad.addColorStop(1, stain);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Soft trowel blotches & dampness
  const blotches = Math.max(12, Math.floor((w * h) / 14000));
  for (let i = 0; i < blotches; i += 1) {
    const bx = x + rng() * w;
    const by = y + rng() * h;
    const br = 28 + rng() * 95;
    const isLight = rng() > 0.55;
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    if (isLight) {
      g.addColorStop(0, 'rgba(130, 106, 82, 0.12)');
      g.addColorStop(1, 'rgba(130, 106, 82, 0)');
    } else {
      g.addColorStop(0, 'rgba(20, 13, 9, 0.18)');
      g.addColorStop(1, 'rgba(20, 13, 9, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle horizontal brushwork texture
  const strokes = Math.max(18, Math.floor((w * h) / 8500));
  ctx.save();
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < strokes; i += 1) {
    const sx = x + rng() * w;
    const sy = y + rng() * h;
    const sw = 18 + rng() * 56;
    ctx.strokeStyle = rng() > 0.5 ? highlight : stain;
    ctx.lineWidth = 1 + rng() * 2.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + sw * 0.5, sy + (rng() - 0.5) * 4, sx + sw, sy + (rng() - 0.5) * 3);
    ctx.stroke();
  }
  ctx.restore();

  // Hairline cracks
  const cracks = Math.max(2, Math.floor((w * h) / 85000));
  ctx.save();
  ctx.strokeStyle = 'rgba(20, 14, 10, 0.34)';
  ctx.lineWidth = 1;
  for (let i = 0; i < cracks; i += 1) {
    let cx = x + rng() * w;
    let cy = y + rng() * h;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const segs = 3 + Math.floor(rng() * 5);
    for (let s = 0; s < segs; s += 1) {
      cx += (rng() - 0.5) * 28;
      cy += 6 + rng() * 22;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Soot & ceiling shadow wash
  if (sootTop > 0) {
    const soot = ctx.createLinearGradient(x, y, x, y + h * 0.48);
    soot.addColorStop(0, `rgba(12, 8, 6, ${sootTop})`);
    soot.addColorStop(1, 'rgba(12, 8, 6, 0)');
    ctx.fillStyle = soot;
    ctx.fillRect(x, y, w, h * 0.48);
  }
}

/** Weathered oak/walnut wood plank or beam with grain fibers, knots, nails & bevels. */
export function drawWoodPlank(
  ctx,
  x,
  y,
  w,
  h,
  rng,
  {
    base = '#4f3523',
    dark = '#22150d',
    light = '#735035',
    vertical = false,
    knots = 1,
    nails = true,
  } = {},
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const grad = vertical
    ? ctx.createLinearGradient(x, y, x + w, y)
    : ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, light);
  grad.addColorStop(0.22, base);
  grad.addColorStop(0.78, base);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Subtle plank color variation wash
  ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 220, 170, 0.04)' : 'rgba(0, 0, 0, 0.08)';
  ctx.fillRect(x, y, w, h);

  // Wood grain fibers
  const grainCount = vertical ? Math.max(5, Math.floor(w / 5)) : Math.max(4, Math.floor(h / 5));
  for (let i = 0; i < grainCount; i += 1) {
    const t = (i + rng() * 0.8) / grainCount;
    ctx.strokeStyle = rng() > 0.35 ? dark : light;
    ctx.globalAlpha = rng() > 0.35 ? 0.14 + rng() * 0.18 : 0.07 + rng() * 0.09;
    ctx.lineWidth = 0.7 + rng() * 1.4;
    ctx.beginPath();
    if (vertical) {
      const gx = x + t * w;
      ctx.moveTo(gx, y);
      for (let py = y + 24; py <= y + h + 24; py += 28) {
        ctx.lineTo(gx + Math.sin(py * 0.03 + i) * 2.5 + (rng() - 0.5) * 1.5, py);
      }
    } else {
      const gy = y + t * h;
      ctx.moveTo(x, gy);
      for (let px = x + 28; px <= x + w + 28; px += 34) {
        ctx.lineTo(px, gy + Math.sin(px * 0.024 + i) * 2.2 + (rng() - 0.5) * 1.2);
      }
    }
    ctx.stroke();
  }

  // Organic wood knots
  ctx.globalAlpha = 0.32;
  for (let k = 0; k < knots; k += 1) {
    const kx = x + w * (0.15 + rng() * 0.7);
    const ky = y + h * (0.2 + rng() * 0.6);
    const rx = vertical ? 3 + rng() * 4 : 6 + rng() * 10;
    const ry = vertical ? 6 + rng() * 10 : 2.5 + rng() * 4;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(kx, ky, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(18, 10, 6, 0.42)';
    ctx.beginPath();
    ctx.ellipse(kx, ky, rx * 0.45, ry * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle plank edge highlight & seam shadow
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.globalAlpha = 0.18;
  ctx.fillStyle = light;
  if (vertical) ctx.fillRect(x + 1, y, 2, h);
  else ctx.fillRect(x, y + 1, w, 2);

  // Iron nail heads
  if (nails && Math.min(w, h) >= 12) {
    ctx.globalAlpha = 0.72;
    const positions = vertical
      ? [
          [x + w * 0.3, y + 10],
          [x + w * 0.7, y + 10],
          [x + w * 0.3, y + h - 10],
          [x + w * 0.7, y + h - 10],
        ]
      : [
          [x + 10, y + h * 0.32],
          [x + 10, y + h * 0.68],
          [x + w - 10, y + h * 0.32],
          [x + w - 10, y + h * 0.68],
        ];
    for (const [nx, ny] of positions) {
      ctx.fillStyle = '#181412';
      ctx.beginPath();
      ctx.arc(nx, ny, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(200, 185, 165, 0.25)';
      ctx.beginPath();
      ctx.arc(nx - 0.6, ny - 0.6, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Irregular staggered stone masonry or aged brick courses with recessed mortar & chips. */
export function drawStoneMasonry(
  ctx,
  x,
  y,
  w,
  h,
  rng,
  {
    rows = 12,
    cols = 6,
    palette = ['#51463e', '#443a33', '#5c4e44', '#3c332c', '#4a3d34'],
    mortar = '#1f1814',
    jitter = 0.24,
    moss = 0,
  } = {},
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.fillStyle = mortar;
  ctx.fillRect(x, y, w, h);

  const rowH = h / rows;
  const baseColW = w / cols;

  for (let r = 0; r < rows; r += 1) {
    const sy = y + r * rowH;
    const offset = r % 2 === 1 ? -baseColW * 0.5 : 0;
    let cx = x + offset;
    while (cx < x + w + baseColW * 0.2) {
      const cw = baseColW * (1 + (rng() - 0.5) * jitter * 1.4);
      const pad = 2 + rng() * 1.8;
      const sx = cx + pad * 0.5;
      const bw = Math.max(8, cw - pad);
      const bh = Math.max(6, rowH - pad);
      const by = sy + pad * 0.5;

      const color = palette[Math.floor(rng() * palette.length)];
      roundRectPath(ctx, sx, by, bw, bh, 2.5 + rng() * 2.5);
      ctx.fillStyle = color;
      ctx.fill();

      // Subtle bevel lighting (top-left warm catch, bottom-right recessed)
      const bg = ctx.createLinearGradient(sx, by, sx, by + bh);
      bg.addColorStop(0, 'rgba(255, 232, 198, 0.13)');
      bg.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      bg.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
      ctx.fillStyle = bg;
      ctx.fill();

      // Tiny pitted speckle texture
      ctx.fillStyle = 'rgba(18, 12, 8, 0.2)';
      for (let sp = 0; sp < 4; sp += 1) {
        ctx.fillRect(sx + rng() * bw, by + rng() * bh, 1.5 + rng() * 2, 1.5);
      }

      // Optional moss tucked into damp lower joints
      if (moss > 0 && rng() < moss) {
        ctx.fillStyle = 'rgba(54, 78, 46, 0.42)';
        ctx.beginPath();
        ctx.ellipse(sx + bw * rng(), by + bh - 1, 5 + rng() * 8, 2.2 + rng() * 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      cx += cw;
    }
  }

  ctx.restore();
}

/** Layered weathered slate/wood shingle roof clipped to a polygon. */
export function drawShingleRoof(
  ctx,
  points,
  rng,
  { rows = 10, basePalette = ['#312a29', '#292323', '#3b322f', '#242022'], moss = 0.25 } = {},
) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [px, py] of points) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = '#1b1616';
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY);

  const rowH = (maxY - minY) / rows;
  const tileW = 28;
  for (let r = 0; r <= rows; r += 1) {
    const ry = minY + r * rowH;
    const offset = r % 2 === 1 ? -tileW * 0.5 : 0;
    for (let tx = minX + offset; tx < maxX + tileW; tx += tileW) {
      const jitterH = rowH * (0.94 + rng() * 0.14);
      const color = basePalette[Math.floor(rng() * basePalette.length)];
      ctx.fillStyle = color;
      ctx.fillRect(tx + 1, ry, tileW - 1.5, jitterH);

      // Bottom overlap shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.fillRect(tx + 1, ry + jitterH - 3, tileW - 1.5, 3);

      // Subtle moonlight top bevel
      ctx.fillStyle = 'rgba(180, 175, 200, 0.08)';
      ctx.fillRect(tx + 1, ry + 1, tileW - 2, 2);

      if (rng() < moss * 0.4) {
        ctx.fillStyle = 'rgba(56, 78, 48, 0.34)';
        ctx.beginPath();
        ctx.ellipse(tx + tileW * rng(), ry + jitterH * 0.85, 6 + rng() * 7, 3 + rng() * 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Overall roof light falloff from ridge down to eaves
  const roofShade = ctx.createLinearGradient(0, minY, 0, maxY);
  roofShade.addColorStop(0, 'rgba(200, 185, 210, 0.09)');
  roofShade.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  roofShade.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  ctx.fillStyle = roofShade;
  ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
  ctx.restore();

  // Crisp overhanging ridge & edge outline
  ctx.save();
  ctx.strokeStyle = 'rgba(12, 9, 8, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

/** Curled, aged parchment sheet pinned with an iron tack and wax seal. */
export function drawCurledParchment(
  ctx,
  x,
  y,
  w,
  h,
  rng,
  { sealColor = '#8f1d2c', tilt = 0, tone = '#d7c5a0' } = {},
) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(tilt);

  // Soft cast shadow behind curled sheet
  ctx.fillStyle = 'rgba(12, 7, 4, 0.48)';
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 4, -h / 2 + 5);
  ctx.lineTo(w / 2 + 6, -h / 2 + 7);
  ctx.quadraticCurveTo(w / 2 + 9, h / 2 - 4, w / 2 + 2, h / 2 + 8);
  ctx.lineTo(-w / 2 + 5, h / 2 + 6);
  ctx.closePath();
  ctx.fill();

  // Deckled parchment fill with aged edge vignette
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, '#e3d4b4');
  g.addColorStop(0.55, tone);
  g.addColorStop(1, '#b59d74');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h / 2 + 1);
  ctx.quadraticCurveTo(w / 2 - 2, h * 0.1, w / 2 + 2, h / 2 - 2);
  ctx.quadraticCurveTo(w * 0.1, h / 2 + 2, -w / 2 + 1, h / 2);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(72, 52, 32, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Faux heading + handwritten ink lines
  ctx.fillStyle = 'rgba(56, 38, 22, 0.72)';
  ctx.fillRect(-w * 0.34, -h * 0.3, w * 0.68, 4);
  ctx.strokeStyle = 'rgba(66, 46, 28, 0.48)';
  ctx.lineWidth = 1.5;
  for (let ly = -h * 0.14; ly < h * 0.24; ly += 11) {
    const lineW = w * (0.48 + rng() * 0.22);
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, ly);
    ctx.quadraticCurveTo(-w * 0.05, ly + (rng() - 0.5) * 2.5, -w * 0.34 + lineW, ly + (rng() - 0.5) * 2);
    ctx.stroke();
  }

  // Wax seal
  if (sealColor) {
    const sx = w * 0.22;
    const sy = h * 0.3;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.arc(sx + 1, sy + 2, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = sealColor;
    ctx.beginPath();
    ctx.arc(sx, sy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 220, 190, 0.24)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(sx - 1, sy - 1, 5.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Iron tack at top center
  ctx.fillStyle = '#1f1916';
  ctx.beginPath();
  ctx.arc(0, -h / 2 + 8, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(220, 200, 175, 0.35)';
  ctx.beginPath();
  ctx.arc(-1, -h / 2 + 7, 1.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Soft grounded elliptical contact shadow. */
export function drawContactShadow(ctx, cx, cy, rx, ry, alpha = 0.55) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
  g.addColorStop(0, `rgba(10, 6, 4, ${alpha})`);
  g.addColorStop(0.65, `rgba(10, 6, 4, ${alpha * 0.45})`);
  g.addColorStop(1, 'rgba(10, 6, 4, 0)');
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / Math.max(1, rx));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
