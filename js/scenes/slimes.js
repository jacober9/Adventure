// Eliminate the Slimes — The Butcher's Cellar
// Canvas 2D + CSS dual-task dodge & precision core-strike encounter across 4 escalating waves.

import {
  playAcidGraze,
  playAcidHit,
  playCellarVictory,
  playCoreArmoredClink,
  playCoreShatter,
  playCoreVulnerableCue,
  playShieldBlock,
  playSlimeSpit,
  playWaveSurge,
  startCellarAmbience,
} from '../audio.js';
import { slimes as slimesCopy } from '../copy.js';
import { createLifecycle, el, failWith, readPages } from '../scene-kit.js';
import { mountJoystick } from '../touch/joystick.js';
import { rand } from '../util.js';

export const kind = 'challenge';

// Shield-block bindings: raise your shield TOWARD the incoming purple acid bar.
// Top / Left / Right only (bottom removed). On mobile, flick up / left / right.
const BLOCK_BINDINGS = {
  top: ['w'],
  left: ['a'],
  right: ['d'],
};
const VALID_BLOCK_KEYS = new Set(['w', 'a', 'd']);
const KEY_LABEL = {
  top: 'W',
  left: 'A',
  right: 'D',
};
const DIRECTIONS = ['top', 'left', 'right'];
const FLICK_TO_KEY = { up: 'w', left: 'a', right: 'd' };

const TOTAL_WAVES = 4;
const TOTAL_SLIMES = 10;
const TRANSITION_DELAY_MS = 2000;
const OVERLAP_GUARD_MS = 190;
const MAX_DPR = 2;

const WAVE_WIDTH_FRAC = { 1: 0.34, 2: 0.58, 3: 0.8, 4: 0.94 };

let lc = null;
let ambience = null;

function median(values) {
  const sorted = values.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? Math.round(sorted[mid])
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function calcExtractBottles(activeMs, bands) {
  const list = Array.isArray(bands) && bands.length === 6
    ? bands
    : [16000, 21000, 26500, 32500, 39000, 46000];
  for (let i = 0; i < list.length; i += 1) {
    if (activeMs <= list[i]) return 6 - i;
  }
  return 0;
}

function formatTime(ms) {
  const s = Math.max(0, ms) / 1000;
  return `${s.toFixed(1)}s`;
}

export function mount(root, ctx) {
  lc = createLifecycle();
  const cfg = ctx.difficulty.slimes;
  const copy = slimesCopy(cfg, ctx.maxHealth, ctx.inputMode);
  run(root, ctx, cfg, copy);
}

async function run(root, ctx, cfg, copy) {
  await readPages(
    root,
    lc,
    [
      { heading: copy.heading, paragraphs: copy.story },
      { rules: copy.rules },
    ],
    { cta: (isLast) => (isLast ? 'Enter the Cellar' : 'Continue') },
  );
  await ctx.ready;
  if (lc.disposed) return;

  const isTouch = ctx.inputMode === 'touch';
  const inputProfile = isTouch ? 'mobile_touch' : 'desktop_mouse_kb';
  const rawGreenMs = cfg.rawGreenWindowMs ?? cfg.greenWindowMs;
  const rawCleanMs = cfg.rawDodgeCleanMs ?? cfg.dodgeCleanMs;
  const rawGrazeMs = cfg.rawDodgeGrazeMs ?? cfg.dodgeGrazeMs;

  ambience = startCellarAmbience();
  ambience?.setIntensity(0.25);

  // ---- DOM arena & diegetic overlays ----
  const arena = el('div', 'slime-arena');
  const canvas = document.createElement('canvas');
  canvas.className = 'slime-canvas';
  const vignette = el('div', 'slime-vignette');
  const splatter = el('div', 'slime-splatter');
  arena.append(canvas, vignette, splatter);

  const bars = {};
  for (const dir of DIRECTIONS) {
    const bar = el('div', `slime-bar slime-bar-${dir}`);
    bar.append(el('span', 'slime-bar-key', KEY_LABEL[dir]));
    bars[dir] = bar;
    arena.append(bar);
  }

  // Top telemetry bar
  const hud = el('div', 'slime-hud');
  const waveEl = el('span', 'slime-hud-wave', '1 / 4');
  const timerEl = el('span', 'slime-hud-timer', '0.0s');
  const vialEls = [];
  const vialsWrap = el('span', 'slime-vials');
  for (let i = 0; i < 6; i += 1) {
    const v = el('span', 'slime-vial is-full');
    vialEls.push(v);
    vialsWrap.append(v);
  }
  const intactEl = el('b', '', '0');
  const damagedEl = el('b', '', '0');

  const gWave = el('span', 'slime-hud-group');
  gWave.append(el('span', 'slime-hud-label', 'Wave'), waveEl);
  const gTime = el('span', 'slime-hud-group');
  gTime.append(el('span', 'slime-hud-label', 'Time'), timerEl);
  const gExt = el('span', 'slime-hud-group');
  gExt.append(el('span', 'slime-hud-label', 'Extract'), vialsWrap);
  const gCores = el('span', 'slime-hud-cores');
  const pIntact = el('span', 'slime-core-pill');
  pIntact.append(el('span', 'slime-core-dot is-intact'), intactEl);
  const pDamaged = el('span', 'slime-core-pill');
  pDamaged.append(el('span', 'slime-core-dot is-damaged'), damagedEl);
  gCores.append(pIntact, pDamaged);

  hud.append(
    gWave,
    el('span', 'slime-hud-sep'),
    gTime,
    el('span', 'slime-hud-sep'),
    gExt,
    el('span', 'slime-hud-sep'),
    gCores,
  );
  arena.append(hud);
  root.append(arena);

  const g2d = canvas.getContext('2d');
  let width = 1;
  let height = 1;
  let dpr = 1;
  let baseY = 1;
  let backdropCanvas = null;

  // Deterministic dust motes & hanging meat sway metadata
  const dust = Array.from({ length: 28 }, () => ({
    x: Math.random(),
    y: Math.random() * 0.78,
    r: rand(0.9, 2.2),
    speed: rand(0.004, 0.014),
    phase: rand(0, Math.PI * 2),
    alpha: rand(0.14, 0.42),
  }));

  const gelWisps = Array.from({ length: 78 }, () => ({
    xNorm: Math.random(),
    yOff: rand(12, 165),
    r: rand(18, 48),
    speed: rand(0.35, 0.95),
    sway: rand(8, 24),
    phase: rand(0, Math.PI * 2),
    alpha: rand(0.075, 0.18),
    isBubble: Math.random() < 0.22,
  }));

  // ---- Telemetry & run state ----
  ctx.telemetry?.startStage('slimes');
  let wave = 0;
  let wavesCleared = 0;
  let slimesKilled = 0;
  let missedGreenFlashes = 0;
  let redCoreClicks = 0;
  let earlyInputs = 0;
  const coreKills = [];
  let intactEarned = 0;
  let damagedEarned = 0;
  let spitDodgesAttempted = 0;
  let spitCleanDodges = 0;
  let spitGrazes = 0;
  let spitDirectHits = 0;
  const spitDodgeTimes = [];

  let activeCombatMs = 0;
  let transitionPauseMs = 0;
  let combatActive = false;
  let runEnded = false;
  let lastFrameAt = performance.now();
  let visualTime = 0;
  let lastGreenOnsetAt = 0;
  let lastSpitOnsetAt = 0;

  let slimes = [];
  let particles = [];
  let floaters = [];
  let deflRings = [];
  let activeSpit = null; // { direction, x0, y0, x1, y1, launchedAt, impactAt, travelMs, cleanLimit, grazeLimit, trail }
  let frozenBlockTimer = null; // { direction, x, y, text, textColor, borderColor, age, life }
  let nextSpitAt = 0;
  let pendingWaveTransition = false;
  let overlayEl = null;

  const buildSummary = (extractEarned = calcExtractBottles(activeCombatMs, cfg.extractBands)) => ({
    quest_id: 'eliminate_the_slimes',
    input_profile: inputProfile,
    green_window_ms: rawGreenMs,
    intact_threshold_ms: cfg.intactMs,
    damaged_threshold_ms: cfg.damagedMs,
    spit_travel_ms: cfg.spitTravelMs ?? 1500,
    dodge_clean_ms: rawCleanMs,
    dodge_graze_ms: rawGrazeMs,
    active_combat_ms: Math.round(activeCombatMs),
    transition_pause_ms: Math.round(transitionPauseMs),
    waves_cleared: wavesCleared,
    slimes_killed: slimesKilled,
    missed_green_flashes: missedGreenFlashes,
    red_core_clicks: redCoreClicks,
    early_inputs: earlyInputs,
    core_kills: coreKills,
    spit_dodges_attempted: spitDodgesAttempted,
    spit_clean_dodges: spitCleanDodges,
    spit_grazes: spitGrazes,
    spit_direct_hits: spitDirectHits,
    spit_median_dodge_ms: median(spitDodgeTimes),
    intact_cores_earned: intactEarned,
    damaged_cores_earned: damagedEarned,
    slime_extract_earned: extractEarned,
    hearts_remaining: ctx.health,
  });

  function updateHud() {
    waveEl.textContent = `${Math.max(1, wave)} / ${TOTAL_WAVES}`;
    timerEl.textContent = formatTime(activeCombatMs);
    intactEl.textContent = String(intactEarned);
    damagedEl.textContent = String(damagedEarned);
    const vials = calcExtractBottles(activeCombatMs, cfg.extractBands);
    for (let i = 0; i < 6; i += 1) {
      vialEls[i].classList.toggle('is-full', i < vials);
    }
  }

  function showWaveBanner(text) {
    const b = el('div', 'slime-wave-banner', text);
    arena.append(b);
    lc.timeout(() => b.remove(), 1700);
  }

  function flashArenaHit(kindCls) {
    arena.classList.remove('is-graze', 'is-struck');
    void arena.offsetWidth;
    arena.classList.add(kindCls);
    lc.timeout(() => arena.classList.remove(kindCls), kindCls === 'is-struck' ? 620 : 420);
  }

  function buildCellarBackdrop() {
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(width * dpr));
    off.height = Math.max(1, Math.round(height * dpr));
    const c = off.getContext('2d');
    c.scale(dpr, dpr);

    // 1. Stone wall base gradient
    const wallGrad = c.createLinearGradient(0, 0, 0, height);
    wallGrad.addColorStop(0, '#171210');
    wallGrad.addColorStop(0.55, '#211a16');
    wallGrad.addColorStop(0.84, '#1a1511');
    wallGrad.addColorStop(1, '#100e0b');
    c.fillStyle = wallGrad;
    c.fillRect(0, 0, width, height);

    // 2. Ashlar stone blocks
    const brickH = Math.max(26, Math.round(height * 0.055));
    const brickW = Math.max(54, Math.round(brickH * 2.15));
    for (let row = 0; row * brickH < height; row += 1) {
      const y = row * brickH;
      const offset = (row % 2) * (brickW * 0.5);
      for (let col = -1; col * brickW < width + brickW; col += 1) {
        const x = col * brickW + offset;
        const hash = Math.sin(row * 19.7 + col * 41.3) * 43758.5453;
        const v = hash - Math.floor(hash);
        const shade = Math.round(24 + v * 16);
        c.fillStyle = `rgba(${shade + 6}, ${shade}, ${shade - 4}, 0.52)`;
        c.fillRect(x + 2, y + 2, brickW - 4, brickH - 4);
        c.strokeStyle = 'rgba(8, 6, 5, 0.55)';
        c.lineWidth = 1.4;
        c.strokeRect(x + 1, y + 1, brickW - 2, brickH - 2);
        // Subtle damp highlight top lip
        if (v > 0.62) {
          c.fillStyle = 'rgba(130, 118, 98, 0.08)';
          c.fillRect(x + 3, y + 3, brickW - 6, 3);
        }
      }
    }

    // 3. Recessed central stone cellar arch
    const archW = Math.min(width * 0.42, 420);
    const archH = Math.min(height * 0.56, 380);
    const archX = width * 0.5;
    const archBot = baseY - 12;
    const archTop = archBot - archH;
    c.save();
    c.beginPath();
    c.moveTo(archX - archW * 0.5, archBot);
    c.lineTo(archX - archW * 0.5, archTop + archW * 0.42);
    c.quadraticCurveTo(archX - archW * 0.5, archTop, archX, archTop);
    c.quadraticCurveTo(archX + archW * 0.5, archTop, archX + archW * 0.5, archTop + archW * 0.42);
    c.lineTo(archX + archW * 0.5, archBot);
    c.closePath();
    const archGrad = c.createRadialGradient(archX, archBot - archH * 0.4, 20, archX, archBot - archH * 0.4, archW * 0.72);
    archGrad.addColorStop(0, 'rgba(16, 20, 16, 0.78)');
    archGrad.addColorStop(1, 'rgba(7, 6, 5, 0.92)');
    c.fillStyle = archGrad;
    c.fill();
    c.strokeStyle = 'rgba(78, 66, 54, 0.55)';
    c.lineWidth = 8;
    c.stroke();
    c.restore();

    // 4. Wet dissolved brine & bacon streaks on stone
    for (let i = 0; i < 6; i += 1) {
      const sx = width * (0.14 + i * 0.14 + Math.sin(i * 5.2) * 0.03);
      const sy = height * (0.18 + (i % 3) * 0.08);
      const len = height * rand(0.18, 0.34);
      const stGrad = c.createLinearGradient(sx, sy, sx, sy + len);
      stGrad.addColorStop(0, 'rgba(92, 130, 84, 0.22)');
      stGrad.addColorStop(0.55, 'rgba(116, 178, 102, 0.14)');
      stGrad.addColorStop(1, 'rgba(60, 100, 56, 0)');
      c.fillStyle = stGrad;
      c.beginPath();
      c.roundRect(sx - 3, sy, 6, len, 3);
      c.fill();
    }

    // 5. Heavy overhead oak ceiling beams
    const beamH = Math.max(22, height * 0.046);
    const beamGrad = c.createLinearGradient(0, 0, 0, beamH);
    beamGrad.addColorStop(0, '#2a1d14');
    beamGrad.addColorStop(0.7, '#1b120c');
    beamGrad.addColorStop(1, '#0e0906');
    c.fillStyle = beamGrad;
    c.fillRect(0, 0, width, beamH);
    // Vertical timber posts flanking edges
    const postW = Math.max(22, width * 0.032);
    for (const px of [0, width - postW]) {
      const pg = c.createLinearGradient(px, 0, px + postW, 0);
      pg.addColorStop(0, '#160f0a');
      pg.addColorStop(0.5, '#2b1e14');
      pg.addColorStop(1, '#120b07');
      c.fillStyle = pg;
      c.fillRect(px, 0, postW, height);
    }
    // Cross curing racks & hanging iron rail
    const railY = Math.max(beamH + 26, height * 0.16);
    c.strokeStyle = '#332d29';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(postW, railY);
    c.lineTo(width - postW, railY);
    c.stroke();

    // 6. Stacked iron-hooped salting barrels (framing left & right sides)
    const drawBarrel = (bx, by, bw, bh) => {
      c.save();
      c.beginPath();
      c.ellipse(bx, by, bw * 0.5, bh * 0.5, 0, 0, Math.PI * 2);
      c.clip();
      const bg = c.createLinearGradient(bx - bw * 0.5, by, bx + bw * 0.5, by);
      bg.addColorStop(0, '#1b120b');
      bg.addColorStop(0.32, '#4a311f');
      bg.addColorStop(0.55, '#593b25');
      bg.addColorStop(1, '#19100a');
      c.fillStyle = bg;
      c.fillRect(bx - bw * 0.5, by - bh * 0.5, bw, bh);
      // Stave lines
      c.strokeStyle = 'rgba(15, 9, 5, 0.45)';
      c.lineWidth = 1.3;
      for (let i = -2; i <= 2; i += 1) {
        c.beginPath();
        c.moveTo(bx + i * bw * 0.16, by - bh * 0.5);
        c.lineTo(bx + i * bw * 0.16, by + bh * 0.5);
        c.stroke();
      }
      // Iron hoops
      c.strokeStyle = '#2f2b29';
      c.lineWidth = Math.max(4, bh * 0.06);
      for (const hy of [-0.28, 0.28]) {
        c.beginPath();
        c.moveTo(bx - bw * 0.55, by + bh * hy);
        c.lineTo(bx + bw * 0.55, by + bh * hy);
        c.stroke();
      }
      c.restore();
      c.strokeStyle = 'rgba(10, 7, 5, 0.72)';
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(bx, by, bw * 0.5, bh * 0.5, 0, 0, Math.PI * 2);
      c.stroke();
    };

    const br = Math.min(82, width * 0.09);
    const bh = br * 1.38;
    drawBarrel(postW + br * 0.55, baseY - bh * 0.42, br, bh);
    drawBarrel(postW + br * 1.25, baseY - bh * 0.36, br * 0.86, bh * 0.86);
    drawBarrel(width - postW - br * 0.55, baseY - bh * 0.42, br, bh);
    drawBarrel(width - postW - br * 1.25, baseY - bh * 0.35, br * 0.84, bh * 0.84);

    // Burlap curing sacks
    const drawSack = (sx, sy, sw, sh) => {
      const sg = c.createRadialGradient(sx - sw * 0.15, sy - sh * 0.2, 6, sx, sy, sw * 0.75);
      sg.addColorStop(0, '#6a5841');
      sg.addColorStop(1, '#2f2419');
      c.fillStyle = sg;
      c.beginPath();
      c.moveTo(sx - sw * 0.28, sy - sh * 0.45);
      c.quadraticCurveTo(sx - sw * 0.58, sy + sh * 0.1, sx - sw * 0.42, sy + sh * 0.5);
      c.lineTo(sx + sw * 0.42, sy + sh * 0.5);
      c.quadraticCurveTo(sx + sw * 0.58, sy + sh * 0.1, sx + sw * 0.28, sy - sh * 0.45);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgba(18, 12, 8, 0.5)';
      c.lineWidth = 1.6;
      c.stroke();
    };
    drawSack(postW + br * 1.82, baseY - 22, 48, 56);
    drawSack(width - postW - br * 1.85, baseY - 20, 44, 50);

    // 7. Flagstone cellar floor
    const floorGrad = c.createLinearGradient(0, baseY - 12, 0, height);
    floorGrad.addColorStop(0, '#1e1a16');
    floorGrad.addColorStop(0.35, '#151310');
    floorGrad.addColorStop(1, '#0b0a08');
    c.fillStyle = floorGrad;
    c.fillRect(0, baseY - 12, width, height - (baseY - 12));
    c.strokeStyle = 'rgba(85, 78, 66, 0.22)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, baseY - 10);
    c.lineTo(width, baseY - 10);
    c.stroke();

    backdropCanvas = off;
  }

  function resize() {
    const rect = arena.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    baseY = isTouch ? height * 0.78 : height * 0.9;
    buildCellarBackdrop();
    layoutSlimes(true);
  }

  function layoutSlimes(snap = false) {
    const livingCount = slimes.length;
    if (!livingCount) return;
    const totalSpan = width * (WAVE_WIDTH_FRAC[Math.min(4, Math.max(1, wave))] ?? 0.5);
    const maxHeight = Math.min(isTouch ? height * 0.34 : height * 0.39, 290);
    const spread = Math.max(58, totalSpan / (livingCount * 1.48 + 0.7));
    const startX = width * 0.5 - totalSpan * 0.5;
    const stepX = livingCount === 1 ? 0 : totalSpan / (livingCount - 1);

    slimes.forEach((s, i) => {
      const targetX = livingCount === 1 ? width * 0.5 : startX + stepX * i;
      s.anchorX = targetX;
      s.spread = spread;
      s.targetHeight = s.alive ? maxHeight * s.heightScale : 0;
      if (snap) {
        s.x = targetX;
        s.height = s.targetHeight;
      }
    });
  }

  function spawnWave(waveNum) {
    wave = waveNum;
    ambience?.setIntensity(Math.min(1, 0.22 + waveNum * 0.2));
    const count = waveNum;
    const totalSpan = width * (WAVE_WIDTH_FRAC[waveNum] ?? 0.5);
    const maxHeight = Math.min(isTouch ? height * 0.34 : height * 0.39, 290);
    const spread = Math.max(58, totalSpan / (count * 1.48 + 0.7));
    const startX = width * 0.5 - totalSpan * 0.5;
    const stepX = count === 1 ? 0 : totalSpan / (count - 1);
    const coreRadius = isTouch ? Math.max(22, Math.min(30, width * 0.055)) : Math.max(20, Math.min(28, width * 0.025));

    slimes = Array.from({ length: count }, (_, i) => {
      const ax = count === 1 ? width * 0.5 : startX + stepX * i;
      const heightScale = rand(0.9, 1.06);
      const nextSwitch = performance.now() + rand(950, 1750) + i * 280;
      return {
        id: `${waveNum}-${i}`,
        index: i,
        alive: true,
        anchorX: ax,
        x: ax,
        spread,
        heightScale,
        height: 4, // swells smoothly up on spawn
        targetHeight: maxHeight * heightScale,
        recoil: 0,
        jostlePhase: rand(0, Math.PI * 2),
        jostleAmp: count > 1 ? rand(10, 22) : 6,
        jostleSpeed: rand(0.8, 1.25) * cfg.driftSpeed,
        coreRadius,
        coreX: ax,
        coreY: baseY - 60,
        corePhaseX: rand(0, Math.PI * 2),
        corePhaseY: rand(0, Math.PI * 2),
        coreDir: Math.random() < 0.5 ? 1 : -1,
        state: 'red', // 'red' | 'green'
        stateUntil: nextSwitch,
        greenShownAt: 0,
        pulseAge: 0,
        collapseElapsed: 0,
      };
    });

    updateHud();
    showWaveBanner(`Wave ${waveNum}`);
  }

  function scheduleNextSpit(now) {
    const aliveCount = slimes.filter((s) => s.alive).length;
    if (aliveCount <= 0) {
      nextSpitAt = now + 99999;
      return;
    }
    const baseInterval = Math.max(550, Math.round((cfg.spitCadenceMs - 500) / aliveCount));
    nextSpitAt = now + baseInterval + rand(-140, 200);
  }

  function surfaceYAt(xPos, t) {
    let lobeInfluence = 0;
    for (const s of slimes) {
      const h = Math.max(0, s.height - s.recoil * 26);
      if (h <= 0.5) continue;
      const dx = (xPos - s.x) / Math.max(12, s.spread);
      lobeInfluence += h * Math.exp(-dx * dx * 1.55);
    }
    const ripple =
      Math.sin(xPos * 0.022 + t * 2.15) * 6.5 +
      Math.sin(xPos * 0.052 - t * 3.35) * 3.2;
    return baseY - lobeInfluence + (lobeInfluence > 14 ? ripple : 0);
  }

  function buildSlimePath(c, t) {
    const steps = 84;
    c.beginPath();
    c.moveTo(0, height + 2);
    for (let i = 0; i <= steps; i += 1) {
      const x = (i / steps) * width;
      c.lineTo(x, surfaceYAt(x, t));
    }
    c.lineTo(width, height + 2);
    c.closePath();
  }

  function drawHangingMeats(c, t) {
    const railY = Math.max(Math.max(22, height * 0.046) + 26, height * 0.16);
    const items = [
      { frac: 0.16, kind: 'ham', len: 56 },
      { frac: 0.28, kind: 'sausage', len: 68 },
      { frac: 0.42, kind: 'hook', len: 36 },
      { frac: 0.58, kind: 'ham', len: 62 },
      { frac: 0.72, kind: 'sausage', len: 64 },
      { frac: 0.84, kind: 'ham', len: 50 },
    ];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const hx = width * item.frac;
      const sway = Math.sin(t * 0.7 + i * 1.3) * 0.045;
      c.save();
      c.translate(hx, railY);
      c.rotate(sway);
      // Iron hook
      c.strokeStyle = '#4e4843';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(0, -4);
      c.lineTo(0, 14);
      c.arc(0, 17, 3.5, -Math.PI * 0.5, Math.PI * 0.8);
      c.stroke();

      if (item.kind === 'ham') {
        const g = c.createRadialGradient(-4, 34, 4, 0, 36, 26);
        g.addColorStop(0, '#8d4c3e');
        g.addColorStop(0.6, '#5c2d25');
        g.addColorStop(1, '#2b1411');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, 17);
        c.bezierCurveTo(-18, 24, -22, 54, 0, item.len + 10);
        c.bezierCurveTo(22, 54, 18, 24, 0, 17);
        c.fill();
        // Butcher twine wrap
        c.strokeStyle = 'rgba(205, 184, 146, 0.45)';
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(-12, 36);
        c.lineTo(12, 36);
        c.moveTo(-13, 46);
        c.lineTo(13, 46);
        c.stroke();
      } else if (item.kind === 'sausage') {
        c.fillStyle = '#5c2f27';
        for (let k = 0; k < 3; k += 1) {
          c.beginPath();
          c.ellipse(Math.sin(k * 2.1) * 5, 25 + k * 16, 7.5, 10, k % 2 ? 0.2 : -0.2, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = 'rgba(18, 10, 8, 0.5)';
          c.lineWidth = 1;
          c.stroke();
        }
      }
      c.restore();
    }
  }

  function drawLanternsAndDust(c, t) {
    const spots = [
      { x: width * 0.13, y: height * 0.26 },
      { x: width * 0.87, y: height * 0.26 },
    ];
    for (let i = 0; i < spots.length; i += 1) {
      const s = spots[i];
      const flick = 0.86 + Math.sin(t * 7.3 + i * 2.7) * 0.08 + Math.sin(t * 17.1 + i) * 0.05;
      const poolR = Math.min(width, height) * 0.36 * flick;
      const glow = c.createRadialGradient(s.x, s.y, 4, s.x, s.y, poolR);
      glow.addColorStop(0, `rgba(255, 198, 112, ${0.28 * flick})`);
      glow.addColorStop(0.32, `rgba(224, 134, 52, ${0.12 * flick})`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(s.x, s.y, poolR, 0, Math.PI * 2);
      c.fill();

      // Lantern cage
      c.fillStyle = '#251d17';
      c.fillRect(s.x - 7, s.y - 10, 14, 20);
      c.fillStyle = `rgba(255, 224, 148, ${0.9 * flick})`;
      c.fillRect(s.x - 4.5, s.y - 6, 9, 12);
    }

    // Floating dust motes
    for (const m of dust) {
      const mx = (m.x + Math.sin(t * 0.35 + m.phase) * 0.015) * width;
      const my = ((m.y - t * m.speed * 0.2) % 0.82 + 0.82) % 0.82 * height;
      const pulse = 0.55 + Math.sin(t * 1.4 + m.phase) * 0.45;
      c.fillStyle = `rgba(228, 212, 180, ${m.alpha * pulse})`;
      c.beginPath();
      c.arc(mx, my, m.r, 0, Math.PI * 2);
      c.fill();
    }
  }

  function spawnCoreBurst(x, y, tier, reactionMs = null) {
    const color =
      tier === 'intact' ? '#a8ff9e' : tier === 'damaged' ? '#ffd080' : '#ff7b7b';
    const count = tier === 'intact' ? 22 : tier === 'damaged' ? 16 : 12;
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + rand(-0.2, 0.2);
      const spd = rand(85, tier === 'intact' ? 250 : 190);
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - rand(20, 70),
        size: rand(3, 7),
        life: rand(0.45, 0.78),
        age: 0,
        color,
        shard: Math.random() < 0.65,
      });
    }
    const baseLabel =
      tier === 'intact' ? 'INTACT' : tier === 'damaged' ? 'Damaged' : 'Shattered';
    const label = reactionMs !== null ? `${baseLabel} · ${reactionMs} ms` : baseLabel;
    floaters.push({ x, y: y - 16, text: label, color, age: 0, life: 1.05 });
  }

  function timerAnchorPoint(dir) {
    if (dir === 'left') return { x: 74, y: height * 0.46 };
    if (dir === 'right') return { x: width - 74, y: height * 0.46 };
    return { x: width * 0.5, y: (isTouch ? 64 : 84) + 34 };
  }

  function drawTimerPill(c, x, y, text, textColor, borderColor, alpha = 1) {
    c.save();
    c.globalAlpha = Math.max(0, Math.min(1, alpha));
    c.font = '600 13px ui-monospace, "Cascadia Mono", Consolas, monospace';
    const textW = c.measureText(text).width;
    const padX = 8;
    const pillW = Math.max(60, textW + padX * 2);
    const pillH = 22;
    const cx = Math.max(pillW * 0.5 + 8, Math.min(width - pillW * 0.5 - 8, x));
    const cy = Math.max(pillH * 0.5 + 8, Math.min(height - pillH * 0.5 - 8, y));

    c.fillStyle = 'rgba(12, 10, 14, 0.86)';
    c.strokeStyle = borderColor;
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(cx - pillW * 0.5, cy - pillH * 0.5, pillW, pillH, 999);
    c.fill();
    c.stroke();

    c.fillStyle = textColor;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, cx, cy + 0.5);
    c.restore();
  }

  function barTargetPoint(dir) {
    if (dir === 'left') return { x: 28, y: height * 0.46 };
    if (dir === 'right') return { x: width - 28, y: height * 0.46 };
    return { x: width * 0.5, y: isTouch ? 64 : 84 };
  }

  function fireSpit(now) {
    const alive = slimes.filter((s) => s.alive && s.height > 40);
    if (!alive.length || activeSpit) return;

    // Overlap Fairness Guard: avoid same-frame onset with green core snap
    if (now - lastGreenOnsetAt < OVERLAP_GUARD_MS) {
      nextSpitAt = Math.max(nextSpitAt, lastGreenOnsetAt + OVERLAP_GUARD_MS + 20);
      return;
    }

    const shooter = alive[Math.floor(Math.random() * alive.length)];
    const dir = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
    shooter.recoil = 1;
    playSlimeSpit();

    const target = barTargetPoint(dir);
    const x0 = shooter.x;
    const y0 = surfaceYAt(shooter.x, visualTime) + 4;
    const travelMs = Math.max(400, Number(cfg.spitTravelMs) || 1500);
    const cleanLimit = cfg.dodgeCleanMs + (ctx.focusBonusMs || 0);
    const grazeLimit = cfg.dodgeGrazeMs + (ctx.focusBonusMs || 0);
    const bar = bars[dir];

    lc.frame(() => {
      if (lc.disposed || runEnded || !combatActive || activeSpit) return;
      bar.classList.remove('is-blocked', 'is-dodged', 'is-graze', 'is-hit', 'is-lit');
      bar.classList.add('is-incoming');
      const launchedAt = performance.now();
      lastSpitOnsetAt = launchedAt;
      spitDodgesAttempted += 1;

      activeSpit = {
        direction: dir,
        x0,
        y0,
        x1: target.x,
        y1: target.y,
        launchedAt,
        impactAt: launchedAt + travelMs,
        travelMs,
        cleanLimit,
        grazeLimit,
        trail: [],
      };
    });
  }

  function spawnShieldDeflect(direction) {
    const { x: sx, y: sy } = barTargetPoint(direction);

    for (let i = 0; i < 14; i += 1) {
      const ang = rand(0, Math.PI * 2);
      const spd = rand(80, 210);
      particles.push({
        x: sx + rand(-18, 18),
        y: sy + rand(-18, 18),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: rand(2.5, 5.5),
        life: rand(0.28, 0.52),
        age: 0,
        color: i % 2 === 0 ? '#f0d78c' : '#d89bff',
        shard: i % 3 === 0,
      });
    }
    deflRings.push({ x: sx, y: sy, r: 16, age: 0, life: 0.3 });
    floaters.push({ x: sx, y: sy - 26, text: 'BLOCKED', color: '#f0d78c', age: 0, life: 0.68 });
  }

  function settleSpit(outcome, timeBeforeImpactMs, detail = '') {
    if (!activeSpit) return;
    const { direction } = activeSpit;
    const pt = barTargetPoint(direction);
    const anchor = timerAnchorPoint(direction);
    activeSpit = null;

    const bar = bars[direction];
    bar.classList.remove('is-incoming', 'is-lit');
    scheduleNextSpit(performance.now());

    const timerText =
      timeBeforeImpactMs !== null ? `${Math.max(0, Math.round(timeBeforeImpactMs))} ms` : '0 ms';
    frozenBlockTimer = {
      direction,
      x: anchor.x,
      y: anchor.y,
      text: timerText,
      textColor: outcome === 'clean' ? '#b7ffae' : outcome === 'graze' ? '#e2a6ff' : '#ff8a96',
      borderColor: outcome === 'clean' ? '#f0d78c' : outcome === 'graze' ? '#c978ff' : '#e04258',
      age: 0,
      life: 1.05,
    };

    if (outcome === 'clean') {
      spitCleanDodges += 1;
      if (timeBeforeImpactMs !== null) spitDodgeTimes.push(Math.round(timeBeforeImpactMs));
      bar.classList.add('is-blocked');
      lc.timeout(() => bar.classList.remove('is-blocked'), 360);
      playShieldBlock();
      spawnShieldDeflect(direction);
      ctx.telemetry?.recordEvent({
        type: 'spit_dodge',
        direction,
        reaction_ms: timeBeforeImpactMs !== null ? Math.round(timeBeforeImpactMs) : null,
        outcome: 'clean',
      });
      return;
    }

    if (outcome === 'graze') {
      spitGrazes += 1;
      if (timeBeforeImpactMs !== null) spitDodgeTimes.push(Math.round(timeBeforeImpactMs));
      bar.classList.add('is-graze');
      lc.timeout(() => bar.classList.remove('is-graze'), 420);
      playAcidGraze();
      floaters.push({ x: pt.x, y: pt.y - 26, text: 'GRAZED', color: '#e2a6ff', age: 0, life: 0.72 });
      flashArenaHit('is-graze');
      applyDamage(0.5);
      ctx.telemetry?.recordEvent({
        type: 'spit_dodge',
        direction,
        reaction_ms: timeBeforeImpactMs !== null ? Math.round(timeBeforeImpactMs) : null,
        outcome: 'graze',
      });
      return;
    }

    // Direct hit (missed, wrong side, or too early)
    spitDirectHits += 1;
    bar.classList.add('is-hit');
    lc.timeout(() => bar.classList.remove('is-hit'), 480);
    playAcidHit();
    const hitLabel =
      detail === 'early' ? 'TOO EARLY' : detail === 'wrong' ? 'WRONG SIDE' : 'HIT';
    floaters.push({ x: pt.x, y: pt.y - 26, text: hitLabel, color: '#ff8a96', age: 0, life: 0.78 });
    flashArenaHit('is-struck');
    applyDamage(1);
    ctx.telemetry?.recordEvent({
      type: 'spit_dodge',
      direction,
      reaction_ms: timeBeforeImpactMs !== null ? Math.round(timeBeforeImpactMs) : null,
      outcome: 'direct',
      detail: detail || 'missed',
    });
  }

  function applyDamage(amount) {
    const left = ctx.damage(amount, { defer: true });
    if (left === 0 && !runEnded) {
      runEnded = true;
      combatActive = false;
      ambience?.stop();
      ambience = null;
      ctx.telemetry?.endStage(false, buildSummary(0));
      failWith(root, lc, copy.death, () => ctx.die());
    }
  }

  function handleBlockKey(key, now) {
    if (runEnded || !combatActive) return;
    if (!activeSpit) {
      earlyInputs += 1;
      ctx.telemetry?.recordEvent({ type: 'early_input', input_key: key });
      return;
    }
    const remaining = Math.max(0, activeSpit.impactAt - now);
    const expectedKeys = BLOCK_BINDINGS[activeSpit.direction] ?? [];
    if (!expectedKeys.includes(key)) {
      settleSpit('direct', remaining, 'wrong');
      return;
    }
    if (remaining <= activeSpit.cleanLimit) {
      settleSpit('clean', remaining);
    } else if (remaining <= activeSpit.grazeLimit) {
      settleSpit('graze', remaining);
    } else {
      settleSpit('direct', remaining, 'early');
    }
  }

  function handleCanvasPointer(event) {
    if (runEnded || !combatActive) return;
    ctx.telemetry?.noteInputDevice(event.pointerType === 'touch' ? 'touch' : 'mouse');
    const rect = canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const pad = isTouch || event.pointerType === 'touch' ? 18 : 8;

    // Prefer green cores first when two overlap in crowded Wave 4.
    const ordered = [...slimes]
      .filter((s) => s.alive)
      .sort((a, b) => (a.state === 'green' ? -1 : b.state === 'green' ? 1 : 0));

    for (const s of ordered) {
      const dist = Math.hypot(px - s.coreX, py - s.coreY);
      if (dist > s.coreRadius + pad) continue;

      if (s.state === 'red') {
        redCoreClicks += 1;
        playCoreArmoredClink();
        deflRings.push({ x: s.coreX, y: s.coreY, r: s.coreRadius * 0.8, age: 0, life: 0.28 });
        ctx.telemetry?.recordEvent({ type: 'red_core_click', wave, slime_id: s.id });
        return;
      }

      // Vulnerable green core hit!
      const now = performance.now();
      const reactionMs = Math.max(0, Math.round(now - s.greenShownAt));
      s.alive = false;
      s.state = 'dead';
      s.targetHeight = 0;
      slimesKilled += 1;

      const tier =
        reactionMs <= cfg.intactMs
          ? 'intact'
          : reactionMs <= cfg.damagedMs
            ? 'damaged'
            : 'shattered';
      if (tier === 'intact') intactEarned += 1;
      else if (tier === 'damaged') damagedEarned += 1;

      coreKills.push({ wave, reaction_ms: reactionMs, tier });
      playCoreShatter(tier);
      spawnCoreBurst(s.coreX, s.coreY, tier, reactionMs);
      layoutSlimes(false);
      updateHud();

      ctx.telemetry?.recordEvent({
        type: 'core_kill',
        wave,
        reaction_ms: reactionMs,
        tier,
      });

      // Immediately ease spit pressure after each kill.
      scheduleNextSpit(now);

      if (slimes.every((sl) => !sl.alive) && !pendingWaveTransition) {
        onWaveCleared();
      }
      return;
    }
  }

  function showOverlay(htmlBuilder) {
    overlayEl?.remove();
    overlayEl = el('div', 'slime-overlay');
    const card = el('div', 'slime-card');
    htmlBuilder(card);
    overlayEl.append(card);
    arena.append(overlayEl);
    return card;
  }

  function waitForContinue(card, ctaLabel = 'Continue') {
    const actions = el('p', 'page-actions');
    const btn = el('button', 'link-button page-cta', ctaLabel);
    btn.type = 'button';
    actions.append(btn);
    if (!isTouch) actions.append(el('span', 'page-hint quiet', 'or press Enter'));
    card.append(actions);
    btn.focus({ preventScroll: true });

    return new Promise((resolve) => {
      const local = new AbortController();
      const opts = { signal: local.signal };
      lc.signal.addEventListener('abort', () => local.abort(), { once: true });
      const armedAt = performance.now() + 380;
      const done = () => {
        if (performance.now() < armedAt) return;
        local.abort();
        overlayEl?.remove();
        overlayEl = null;
        resolve();
      };
      btn.addEventListener('click', done, opts);
      window.addEventListener(
        'keydown',
        (event) => {
          if (event.key === 'Enter' && !event.repeat) {
            event.preventDefault();
            done();
          }
        },
        opts,
      );
    });
  }

  async function onWaveCleared() {
    pendingWaveTransition = true;
    combatActive = false;
    wavesCleared = wave;
    if (activeSpit) {
      bars[activeSpit.direction].classList.remove('is-incoming', 'is-lit');
      activeSpit = null;
    }
    frozenBlockTimer = null;

    if (wave >= TOTAL_WAVES) {
      await finishVictory();
      return;
    }

    const tStart = performance.now();
    await lc.wait(TRANSITION_DELAY_MS);
    if (runEnded || lc.disposed) return;

    const beat = copy.waveBeats[wave];
    const card = showOverlay((c) => {
      c.append(el('p', 'slime-card-kicker', `Wave ${wave} Cleared`));
      c.append(el('h2', 'slime-card-title', beat.title));
      const body = el('div', 'slime-card-body');
      body.append(el('p', '', beat.text));
      c.append(body);
    });
    await waitForContinue(card, `Face Wave ${wave + 1}`);
    if (runEnded || lc.disposed) return;

    playWaveSurge(wave + 1);
    spawnWave(wave + 1);
    await lc.wait(TRANSITION_DELAY_MS);
    if (runEnded || lc.disposed) return;

    transitionPauseMs += performance.now() - tStart;
    combatActive = true;
    pendingWaveTransition = false;
    const now = performance.now();
    // Stagger newly spawned cores slightly so the player isn't ambushed on frame 0.
    for (let i = 0; i < slimes.length; i += 1) {
      slimes[i].stateUntil = now + rand(900, 1650) + i * 260;
    }
    scheduleNextSpit(now + 450);
  }

  async function finishVictory() {
    const extractEarned = calcExtractBottles(activeCombatMs, cfg.extractBands);
    playCellarVictory();
    ambience?.stop();
    ambience = null;

    await lc.wait(1100);
    if (lc.disposed) return;

    const drops = [];
    if (intactEarned > 0) drops.push({ itemId: 'slime_core_intact', qty: intactEarned });
    if (damagedEarned > 0) drops.push({ itemId: 'slime_core_damaged', qty: damagedEarned });
    if (extractEarned > 0) drops.push({ itemId: 'slime_extract', qty: extractEarned });
    ctx.addBonusDrops?.(drops);

    const card = showOverlay((c) => {
      c.append(el('p', 'slime-card-kicker', 'Contract Complete'));
      c.append(el('h2', 'slime-card-title', copy.outro.title));
      const body = el('div', 'slime-card-body');
      for (const p of copy.outro.paragraphs) body.append(el('p', '', p));
      c.append(body);

      const grid = el('div', 'slime-salvage-grid');
      grid.append(
        el('div', 'slime-salvage-item', `<strong>${intactEarned}</strong><span>Intact Cores</span>`),
        el('div', 'slime-salvage-item', `<strong>${damagedEarned}</strong><span>Damaged Cores</span>`),
        el('div', 'slime-salvage-item', `<strong>${extractEarned}</strong><span>Extract Vials</span>`),
      );
      c.append(grid);

      const medBlock = median(spitDodgeTimes);
      const statsRow = el('div', 'slime-stats-row');
      statsRow.innerHTML = `
        <span>Active Time: <b>${formatTime(activeCombatMs)}</b></span>
        <span>Clean Blocks: <b>${spitCleanDodges}/${spitDodgesAttempted}</b></span>
        ${medBlock !== null ? `<span>Median Block: <b>${medBlock} ms</b></span>` : ''}
      `;
      c.append(statsRow);
    });

    await waitForContinue(card, 'Climb Out of the Cellar');
    if (lc.disposed) return;

    ctx.telemetry?.endStage(true, buildSummary(extractEarned));
    ctx.clear();
  }

  // ---- Input bindings ----
  lc.on(window, 'keydown', (event) => {
    if (event.repeat) return;
    const key = event.key === ' ' ? ' ' : event.key.toLowerCase();
    if (!VALID_BLOCK_KEYS.has(key)) return;
    event.preventDefault();
    ctx.telemetry?.noteInputDevice('keyboard');
    handleBlockKey(key, performance.now());
  });

  // Multi-touch friendly: never filter out !event.isPrimary so stick + core tap work together.
  lc.on(canvas, 'pointerdown', handleCanvasPointer);

  if (isTouch) {
    mountJoystick(arena, lc, (direction) => {
      const key = FLICK_TO_KEY[direction];
      ctx.telemetry?.noteInputDevice('touch');
      if (key) handleBlockKey(key, performance.now());
    });
  }

  lc.on(window, 'resize', resize);
  resize();

  // ---- Initial wave 1 spawn ----
  spawnWave(1);
  combatActive = true;
  lastFrameAt = performance.now();
  scheduleNextSpit(lastFrameAt + 700);

  // ---- Main 60fps animation & logic loop ----
  function tick(now) {
    if (lc.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameAt) / 1000));
    lastFrameAt = now;
    visualTime += dt;

    if (combatActive && !runEnded) {
      activeCombatMs += dt * 1000;
      if (activeSpit) {
        const remaining = activeSpit.impactAt - now;
        if (remaining <= 0) {
          settleSpit('direct', null, 'missed');
        } else if (remaining <= activeSpit.cleanLimit) {
          const bar = bars[activeSpit.direction];
          bar.classList.remove('is-incoming');
          bar.classList.add('is-lit');
        }
      } else if (now >= nextSpitAt) {
        fireSpit(now);
      }
      updateHud();
    }

    // Update slimes & core state machines
    for (const s of slimes) {
      s.x += (s.anchorX - s.x) * Math.min(1, dt * 4.5);
      const targetH = s.alive ? s.targetHeight : 0;
      const lerpRate = s.alive ? dt * 3.8 : dt * 5.8; // ~450ms collapse
      s.height += (targetH - s.height) * Math.min(1, lerpRate);
      s.recoil = Math.max(0, s.recoil - dt * 4.8);

      if (!s.alive) {
        s.collapseElapsed += dt;
        continue;
      }

      // Gentle jostling inside the shared tide
      const swayX = Math.sin(visualTime * s.jostleSpeed + s.jostlePhase) * s.jostleAmp;
      const boundX = Math.max(12, s.spread * 0.44);
      const driftX = Math.sin(visualTime * 1.15 * cfg.driftSpeed * s.coreDir + s.corePhaseX) * boundX;
      s.coreX = s.x + swayX * 0.35 + driftX;

      const surfY = surfaceYAt(s.coreX, visualTime);
      const minCoreY = surfY + s.coreRadius + 24;
      const maxCoreY = Math.max(minCoreY + 4, baseY - s.coreRadius - 12);
      const midY = (minCoreY + maxCoreY) * 0.5;
      const ampY = Math.max(4, (maxCoreY - minCoreY) * 0.34);
      s.coreY = midY + Math.cos(visualTime * 1.45 * cfg.driftSpeed + s.corePhaseY) * ampY;

      if (combatActive && !runEnded && now >= s.stateUntil) {
        if (s.state === 'red') {
          // Overlap Fairness Guard: avoid same-frame snap with active spit onset
          if (now - lastSpitOnsetAt < OVERLAP_GUARD_MS) {
            s.stateUntil = lastSpitOnsetAt + OVERLAP_GUARD_MS + 25;
          } else {
            s.state = 'green';
            s.pulseAge = 0;
            // Record exact post-paint timestamp on the frame green is drawn
            s.greenShownAt = now;
            lastGreenOnsetAt = now;
            s.stateUntil = now + cfg.greenWindowMs;
            playCoreVulnerableCue();
          }
        } else {
          // Missed green window -> back to armored red
          s.state = 'red';
          missedGreenFlashes += 1;
          s.stateUntil = now + rand(1500, 2000);
        }
      } else if (s.state === 'green') {
        s.pulseAge += dt;
      }
    }

    // ---- Draw frame ----
    g2d.save();
    g2d.scale(dpr, dpr);
    g2d.clearRect(0, 0, width, height);

    if (backdropCanvas) g2d.drawImage(backdropCanvas, 0, 0, width, height);
    drawHangingMeats(g2d, visualTime);
    drawLanternsAndDust(g2d, visualTime);

    // Subtle green reflection sheen on the damp flagstones
    const maxLobeH = slimes.reduce((m, s) => Math.max(m, s.height), 0);
    if (maxLobeH > 4) {
      const reflGrad = g2d.createLinearGradient(0, baseY - 24, 0, baseY + 40);
      reflGrad.addColorStop(0, `rgba(92, 215, 100, ${Math.min(0.24, maxLobeH / 760)})`);
      reflGrad.addColorStop(1, 'rgba(30, 80, 42, 0)');
      g2d.fillStyle = reflGrad;
      g2d.fillRect(0, baseY - 24, width, 64);
    }

    // Deep Gel Fill clipped strictly to the unified undulating shell
    g2d.save();
    buildSlimePath(g2d, visualTime);
    const gelGrad = g2d.createLinearGradient(0, baseY - 260, 0, height);
    gelGrad.addColorStop(0, 'rgba(74, 158, 86, 0.50)');
    gelGrad.addColorStop(0.55, 'rgba(38, 106, 54, 0.68)');
    gelGrad.addColorStop(1, 'rgba(22, 62, 34, 0.84)');
    g2d.fillStyle = gelGrad;
    g2d.fill();

    g2d.clip();

    // Misty particle cloud & rising micro-bubbles inside the gel mass
    for (const w of gelWisps) {
      const px = w.xNorm * width + Math.sin(visualTime * w.speed * 0.7 + w.phase) * w.sway;
      const cycle = ((visualTime * w.speed * 18 + w.phase * 30) % 190);
      const py = baseY + 12 - cycle;
      if (w.isBubble) {
        g2d.strokeStyle = `rgba(196, 255, 188, ${w.alpha * 1.4})`;
        g2d.lineWidth = 1.1;
        g2d.beginPath();
        g2d.arc(px, py, 2.5 + (w.r % 3.5), 0, Math.PI * 2);
        g2d.stroke();
      } else {
        const wg = g2d.createRadialGradient(px, py, 2, px, py, w.r);
        wg.addColorStop(0, `rgba(140, 235, 130, ${w.alpha})`);
        wg.addColorStop(1, 'rgba(90, 185, 95, 0)');
        g2d.fillStyle = wg;
        g2d.beginPath();
        g2d.arc(px, py, w.r, 0, Math.PI * 2);
        g2d.fill();
      }
    }

    // Internal "pressing" seams between overlapping neighboring lobes (Wave 2+)
    const livingOrdered = slimes.filter((s) => s.height > 20).sort((a, b) => a.x - b.x);
    if (livingOrdered.length >= 2) {
      g2d.strokeStyle = 'rgba(182, 255, 174, 0.22)';
      g2d.lineWidth = 1.6;
      for (let i = 0; i < livingOrdered.length - 1; i += 1) {
        const a = livingOrdered[i];
        const b = livingOrdered[i + 1];
        const seamX = (a.x + b.x) * 0.5;
        const seamTop = surfaceYAt(seamX, visualTime) + 4;
        const bow = Math.sin(visualTime * 1.8 + i * 2.1) * 14;
        g2d.beginPath();
        g2d.moveTo(seamX, seamTop);
        g2d.quadraticCurveTo(seamX + bow, (seamTop + baseY) * 0.52, seamX - bow * 0.35, baseY + 12);
        g2d.stroke();
      }
    }
    g2d.restore();

    // Crisp pale-green undulating surface shell + secondary wet inner highlight
    if (maxLobeH > 2) {
      g2d.save();
      buildSlimePath(g2d, visualTime);
      g2d.strokeStyle = '#a8ff9e';
      g2d.lineWidth = 2.5;
      g2d.shadowColor = '#6dff5c';
      g2d.shadowBlur = 12;
      g2d.stroke();
      g2d.restore();

      g2d.save();
      g2d.translate(0, 5);
      buildSlimePath(g2d, visualTime);
      g2d.strokeStyle = 'rgba(218, 255, 212, 0.32)';
      g2d.lineWidth = 1.1;
      g2d.stroke();
      g2d.restore();
    }

    // Round core crystals (interactive layer drawn on top for clarity)
    for (const s of slimes) {
      if (!s.alive) continue;
      const r = s.coreRadius;
      const beat = s.state === 'red' ? 1 + Math.sin(visualTime * 4.2 + s.index) * 0.045 : 1.07;
      const drawR = r * beat;

      if (s.state === 'green') {
        // Expanding concentric pulse ring for peripheral readability
        const ringT = (s.pulseAge * 1.9) % 1;
        const ringR = drawR + ringT * (drawR * 1.35);
        g2d.save();
        g2d.strokeStyle = `rgba(109, 255, 92, ${0.82 * (1 - ringT)})`;
        g2d.lineWidth = 2.8;
        g2d.beginPath();
        g2d.arc(s.coreX, s.coreY, ringR, 0, Math.PI * 2);
        g2d.stroke();
        g2d.restore();

        g2d.save();
        g2d.shadowColor = '#6dff5c';
        g2d.shadowBlur = 22;
        const gg = g2d.createRadialGradient(
          s.coreX - drawR * 0.28,
          s.coreY - drawR * 0.28,
          drawR * 0.1,
          s.coreX,
          s.coreY,
          drawR,
        );
        gg.addColorStop(0, '#e8ffe4');
        gg.addColorStop(0.45, '#6dff5c');
        gg.addColorStop(1, '#1d8a2e');
        g2d.fillStyle = gg;
        g2d.beginPath();
        g2d.arc(s.coreX, s.coreY, drawR, 0, Math.PI * 2);
        g2d.fill();
        g2d.strokeStyle = '#d8ffd2';
        g2d.lineWidth = 1.8;
        g2d.stroke();
        g2d.restore();
      } else {
        g2d.save();
        g2d.shadowColor = 'rgba(200, 32, 48, 0.55)';
        g2d.shadowBlur = 12;
        const rg = g2d.createRadialGradient(
          s.coreX - drawR * 0.3,
          s.coreY - drawR * 0.3,
          drawR * 0.08,
          s.coreX,
          s.coreY,
          drawR,
        );
        rg.addColorStop(0, '#ff9c9c');
        rg.addColorStop(0.35, '#d42638');
        rg.addColorStop(0.82, '#7d1122');
        rg.addColorStop(1, '#3b0711');
        g2d.fillStyle = rg;
        g2d.beginPath();
        g2d.arc(s.coreX, s.coreY, drawR, 0, Math.PI * 2);
        g2d.fill();
        g2d.strokeStyle = 'rgba(255, 168, 168, 0.45)';
        g2d.lineWidth = 1.4;
        g2d.stroke();
        g2d.restore();
      }

      // Crisp specular glint
      g2d.fillStyle = 'rgba(255, 255, 255, 0.72)';
      g2d.beginPath();
      g2d.ellipse(
        s.coreX - drawR * 0.32,
        s.coreY - drawR * 0.34,
        drawR * 0.24,
        drawR * 0.13,
        -0.55,
        0,
        Math.PI * 2,
      );
      g2d.fill();

      // Live millisecond timer on green vulnerable cores (vanishes when red)
      if (s.state === 'green') {
        const coreElapsed = Math.max(0, Math.round(now - s.greenShownAt));
        const coreColor =
          coreElapsed <= cfg.intactMs
            ? '#b7ffae'
            : coreElapsed <= cfg.damagedMs
              ? '#ffd080'
              : '#ff9a8b';
        drawTimerPill(g2d, s.coreX, s.coreY - drawR - 18, `${coreElapsed} ms`, coreColor, coreColor);
      }
    }

    // Armored deflection rings
    for (let i = deflRings.length - 1; i >= 0; i -= 1) {
      const dr = deflRings[i];
      dr.age += dt;
      if (dr.age >= dr.life) {
        deflRings.splice(i, 1);
        continue;
      }
      const p = dr.age / dr.life;
      g2d.strokeStyle = `rgba(255, 168, 152, ${0.7 * (1 - p)})`;
      g2d.lineWidth = 2;
      g2d.beginPath();
      g2d.arc(dr.x, dr.y, dr.r + p * 22, 0, Math.PI * 2);
      g2d.stroke();
    }

    // Active arcing purple acid globule + closing timing ring at target bar
    if (activeSpit) {
      const sp = activeSpit;
      const elapsed = Math.max(0, now - sp.launchedAt);
      const remaining = Math.max(0, sp.impactAt - now);
      const p = Math.max(0, Math.min(1, elapsed / sp.travelMs));
      const inClean = remaining <= sp.cleanLimit;
      const inGraze = !inClean && remaining <= sp.grazeLimit;

      const arcLift = sp.direction === 'top' ? 32 : 76;
      const x = sp.x0 + (sp.x1 - sp.x0) * p;
      const y = sp.y0 + (sp.y1 - sp.y0) * p - Math.sin(p * Math.PI) * arcLift;

      // Shrinking timing ring centered on the target edge bar
      const ringR = 16 + (1 - p) * 44;
      g2d.save();
      g2d.lineWidth = inClean ? 3.2 : 2.2;
      g2d.strokeStyle = inClean
        ? 'rgba(255, 232, 152, 0.96)'
        : inGraze
          ? 'rgba(232, 168, 255, 0.85)'
          : 'rgba(184, 77, 255, 0.62)';
      if (inClean) {
        g2d.shadowColor = '#f0d78c';
        g2d.shadowBlur = 14;
      }
      g2d.beginPath();
      g2d.arc(sp.x1, sp.y1, ringR, 0, Math.PI * 2);
      g2d.stroke();
      g2d.restore();

      // Target center mark
      g2d.save();
      g2d.fillStyle = inClean ? 'rgba(255, 232, 152, 0.9)' : 'rgba(216, 138, 255, 0.65)';
      g2d.beginPath();
      g2d.arc(sp.x1, sp.y1, 5, 0, Math.PI * 2);
      g2d.fill();
      g2d.restore();

      // Comet trail
      sp.trail.push({ x, y });
      if (sp.trail.length > 10) sp.trail.shift();
      for (let i = 0; i < sp.trail.length; i += 1) {
        const tp = sp.trail[i];
        const ratio = (i + 1) / sp.trail.length;
        g2d.save();
        g2d.globalAlpha = ratio * 0.52;
        g2d.fillStyle = inClean ? '#f0d78c' : '#b84dff';
        g2d.beginPath();
        g2d.arc(tp.x, tp.y, 4 + ratio * 7, 0, Math.PI * 2);
        g2d.fill();
        g2d.restore();
      }

      // Leading acid globule
      g2d.save();
      g2d.shadowColor = inClean ? '#f0d78c' : '#b84dff';
      g2d.shadowBlur = 20;
      const ag = g2d.createRadialGradient(x - 3, y - 3, 2, x, y, 13);
      ag.addColorStop(0, inClean ? '#fff8dc' : '#f4d2ff');
      ag.addColorStop(0.55, '#b84dff');
      ag.addColorStop(1, '#5815a0');
      g2d.fillStyle = ag;
      g2d.beginPath();
      g2d.arc(x, y, 11.5, 0, Math.PI * 2);
      g2d.fill();
      g2d.restore();

      // Millisecond countdown beside target bar starting from 1000 ms (1s) down to 0
      if (remaining <= 1000) {
        if (frozenBlockTimer?.direction === sp.direction) {
          frozenBlockTimer = null;
        }
        const anchor = timerAnchorPoint(sp.direction);
        const tColor = inClean ? '#f8e4a8' : inGraze ? '#e2a6ff' : '#d6b8ff';
        const bColor = inClean ? '#f0d78c' : inGraze ? '#c978ff' : '#a84dff';
        drawTimerPill(g2d, anchor.x, anchor.y, `${Math.round(remaining)} ms`, tColor, bColor);
      }
    }

    // Halted acid-block millisecond readout so the player sees exact timing
    if (frozenBlockTimer) {
      frozenBlockTimer.age += dt;
      if (frozenBlockTimer.age >= frozenBlockTimer.life) {
        frozenBlockTimer = null;
      } else {
        const left = frozenBlockTimer.life - frozenBlockTimer.age;
        const alpha = left < 0.25 ? Math.max(0, left / 0.25) : 1;
        drawTimerPill(
          g2d,
          frozenBlockTimer.x,
          frozenBlockTimer.y,
          frozenBlockTimer.text,
          frozenBlockTimer.textColor,
          frozenBlockTimer.borderColor,
          alpha,
        );
      }
    }

    // Core shatter shards & sparks
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) {
        particles.splice(i, 1);
        continue;
      }
      pt.vy += 380 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const alpha = 1 - pt.age / pt.life;
      g2d.save();
      g2d.globalAlpha = alpha;
      g2d.fillStyle = pt.color;
      if (pt.shard) {
        g2d.translate(pt.x, pt.y);
        g2d.rotate(pt.age * 7);
        g2d.beginPath();
        g2d.moveTo(0, -pt.size);
        g2d.lineTo(pt.size * 0.65, 0);
        g2d.lineTo(0, pt.size);
        g2d.lineTo(-pt.size * 0.65, 0);
        g2d.closePath();
        g2d.fill();
      } else {
        g2d.beginPath();
        g2d.arc(pt.x, pt.y, pt.size * 0.65, 0, Math.PI * 2);
        g2d.fill();
      }
      g2d.restore();
    }

    // Floating tier feedback callouts
    for (let i = floaters.length - 1; i >= 0; i -= 1) {
      const f = floaters[i];
      f.age += dt;
      if (f.age >= f.life) {
        floaters.splice(i, 1);
        continue;
      }
      const p = f.age / f.life;
      g2d.save();
      g2d.globalAlpha = Math.max(0, 1 - p * p);
      g2d.font = '600 16px "Cormorant Garamond", Georgia, serif';
      g2d.textAlign = 'center';
      g2d.fillStyle = '#0c0a09';
      g2d.fillText(f.text, f.x + 1, f.y - p * 44 + 1);
      g2d.fillStyle = f.color;
      g2d.fillText(f.text, f.x, f.y - p * 44);
      g2d.restore();
    }

    g2d.restore();
    lc.frame(tick);
  }

  lc.frame(tick);
}

export function unmount() {
  ambience?.stop();
  ambience = null;
  lc?.dispose();
  lc = null;
}
