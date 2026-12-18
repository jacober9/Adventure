import { el } from './scene-kit.js';

// A crossroads in the dark: a few shadowy openings in the cave wall ahead, each one a way on,
// each one darker than the rock around it. A pale mist creeps out of them along the floor, and
// now and then something faint stirs far inside one. You have to choose.

const between = (min, max) => min + Math.random() * (max - min);

/** Where the openings are: an arc facing the player, the nearer ones to the sides and larger. */
function layoutOpenings(width, height) {
  const count = Math.random() < 0.5 ? 4 : 5;
  const angles = {
    4: [-64, -23, 23, 64],
    5: [-68, -34, 0, 34, 68],
  }[count];

  return angles.map((degrees) => {
    const a = ((degrees + between(-4, 4)) * Math.PI) / 180;
    const near = Math.abs(Math.sin(a)); // 0 straight ahead (far), 1 off to the side (close)
    const refH = Math.min(height, width * 1.35);
    const h = refH * (0.27 + near * 0.2) * between(0.92, 1.08);
    return {
      x: width * (0.5 + 0.4 * Math.sin(a)),
      baseY: height * (0.7 - (1 - near) * 0.09) + between(-6, 6),
      h,
      w: Math.min(h * between(0.36, 0.5), width * 0.23),
      near,
      lean: between(-0.06, 0.06),
    };
  });
}

/** The ragged outline of a tunnel mouth: straight-ish walls, a rough rounded roof. */
function outline(opening, scale = 1) {
  const { x, baseY, h, w, lean } = opening;
  const halfW = (w / 2) * scale;
  const height = h * scale;
  const shoulder = baseY - height * 0.6;
  const points = [[x - halfW, baseY]];
  points.push([x - halfW * between(0.94, 1.02), baseY - height * 0.3]);
  points.push([x - halfW * between(0.92, 1.04), shoulder]);
  const steps = 8;
  for (let i = 1; i < steps; i += 1) {
    const angle = Math.PI - (i / steps) * Math.PI;
    points.push([
      x + Math.cos(angle) * halfW * between(0.93, 1.06) + lean * height * (i / steps) * 0.4,
      shoulder - Math.sin(angle) * height * 0.4 * between(0.9, 1.07),
    ]);
  }
  points.push([x + halfW * between(0.92, 1.04), shoulder]);
  points.push([x + halfW * between(0.94, 1.02), baseY - height * 0.3]);
  points.push([x + halfW, baseY]);
  return points;
}

/** Draws a closed shape through the points, smoothed so the rock has no straight lines. */
function smoothShape(g, points) {
  g.beginPath();
  const last = points[points.length - 1];
  const first = points[0];
  g.moveTo((last[0] + first[0]) / 2, (last[1] + first[1]) / 2);
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    const next = points[(i + 1) % points.length];
    g.quadraticCurveTo(point[0], point[1], (point[0] + next[0]) / 2, (point[1] + next[1]) / 2);
  }
  g.closePath();
}

/** The wall: a pool of dim torchlight on rough rock, brightest in the middle, gone at the edges. */
function drawWall(g, width, height) {
  g.clearRect(0, 0, width, height);
  const glow = g.createRadialGradient(width / 2, height * 0.46, 0, width / 2, height * 0.46, width * 0.62);
  glow.addColorStop(0, 'rgba(118, 96, 76, 0.11)');
  glow.addColorStop(0.55, 'rgba(92, 72, 58, 0.06)');
  glow.addColorStop(1, 'rgba(70, 52, 42, 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, width, height);

  // Grain and cracks in the rock, so the wall is not a smooth wash.
  for (let i = 0; i < 900; i += 1) {
    const x = Math.random() * width;
    const y = Math.random() * height * 0.78;
    const light = Math.random() < 0.5;
    g.fillStyle = light ? `rgba(190, 165, 140, ${between(0.008, 0.026)})` : `rgba(0, 0, 0, ${between(0.05, 0.14)})`;
    g.beginPath();
    g.ellipse(x, y, between(1, 7), between(1, 4), Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.lineCap = 'round';
  for (let i = 0; i < 40; i += 1) {
    let x = Math.random() * width;
    let y = Math.random() * height * 0.6;
    g.strokeStyle = `rgba(0, 0, 0, ${between(0.08, 0.2)})`;
    g.lineWidth = between(1, 2.5);
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 4; s += 1) {
      x += between(-14, 14);
      y += between(8, 28);
      g.lineTo(x, y);
    }
    g.stroke();
  }
}

/** The openings themselves, and the faint worn ways across the floor that lead to them. */
function drawOpenings(g, width, height, openings) {
  g.clearRect(0, 0, width, height);

  // Floor: a dim fan of worn ground running from where you stand to each mouth.
  for (const o of openings) {
    const wedge = g.createLinearGradient(0, o.baseY, 0, height * 0.9);
    wedge.addColorStop(0, `rgba(120, 98, 78, ${0.008 + o.near * 0.006})`);
    wedge.addColorStop(1, 'rgba(120, 98, 78, 0)');
    g.fillStyle = wedge;
    g.beginPath();
    g.moveTo(o.x - o.w * 0.4, o.baseY);
    g.lineTo(o.x + o.w * 0.4, o.baseY);
    g.lineTo(width / 2 + 60, height * 0.9);
    g.lineTo(width / 2 - 60, height * 0.9);
    g.closePath();
    g.fill();
  }

  for (const o of openings) {
    // A soft shadow cast on the rock around the mouth.
    g.save();
    g.filter = `blur(${8 + o.h * 0.02}px)`;
    g.fillStyle = 'rgba(0, 0, 0, 0.1)';
    smoothShape(g, outline(o, 1.12));
    g.fill();
    g.restore();

    // The mouth, darkest in the middle. Each step inward is a little darker and smaller:
    // the tunnel running back into the rock.
    const depth = g.createRadialGradient(o.x, o.baseY - o.h * 0.4, 0, o.x, o.baseY - o.h * 0.4, o.h * 0.6);
    depth.addColorStop(0, 'rgba(0, 0, 0, 0.32)');
    depth.addColorStop(0.6, 'rgba(0, 0, 0, 0.26)');
    depth.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
    g.fillStyle = depth;
    smoothShape(g, outline(o));
    g.fill();
    for (const scale of [0.78, 0.55]) {
      g.fillStyle = `rgba(0, 0, 0, ${0.04 + (1 - scale) * 0.12})`;
      smoothShape(g, outline({ ...o, baseY: o.baseY - o.h * (1 - scale) * 0.12 }, scale));
      g.fill();
    }

    // Light catching the lip of the rock on the side nearest the middle of the room.
    const side = o.x < width / 2 ? 1 : -1;
    const lip = g.createLinearGradient(o.x - o.w / 2, 0, o.x + o.w / 2, 0);
    const lit = 'rgba(170, 140, 112, 0.04)';
    const dark = 'rgba(170, 140, 112, 0)';
    lip.addColorStop(0, side === -1 ? dark : lit);
    lip.addColorStop(1, side === -1 ? lit : dark);
    g.strokeStyle = lip;
    g.lineWidth = 2.2;
    smoothShape(g, outline(o));
    g.stroke();
  }
}

function makeSprite(color) {
  const size = 96;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const g = sprite.getContext('2d');
  const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, `rgba(${color}, 1)`);
  gradient.addColorStop(0.4, `rgba(${color}, 0.4)`);
  gradient.addColorStop(1, `rgba(${color}, 0)`);
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  return sprite;
}

/** Adds the crossroads to `arena` and animates it until the scene is disposed. */
export function createMazeBackdrop(arena, lc) {
  const canvas = el('canvas', 'maze-backdrop');
  canvas.setAttribute('aria-hidden', 'true');
  arena.prepend(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motion = reduceMotion ? 0.3 : 1;

  const wallLayer = document.createElement('canvas');
  const openLayer = document.createElement('canvas');
  const mistSprite = makeSprite('150, 158, 162');
  const stirSprite = makeSprite('215, 200, 180');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let openings = [];
  let mist = [];

  function build() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = arena.clientWidth;
    height = arena.clientHeight;
    if (!width || !height) return false;
    for (const layer of [canvas, wallLayer, openLayer]) {
      layer.width = Math.round(width * dpr);
      layer.height = Math.round(height * dpr);
    }
    for (const layer of [wallLayer, openLayer]) layer.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);

    openings = layoutOpenings(width, height);
    drawWall(wallLayer.getContext('2d'), width, height);
    drawOpenings(openLayer.getContext('2d'), width, height, openings);

    // Mist creeping out of each opening, along the floor toward you.
    mist = [];
    for (const o of openings) {
      const count = Math.round(7 + o.h * 0.03);
      for (let i = 0; i < count; i += 1) {
        mist.push({
          x: o.x + between(-0.45, 0.45) * o.w,
          y: o.baseY - between(0, 0.12) * o.h,
          size: o.w * between(0.9, 1.7),
          alpha: between(0.006, 0.014),
          cycle: Math.random(),
          speed: between(0.03, 0.07),
          driftX: between(-0.5, 0.5) * o.w + (width / 2 - o.x) * 0.12,
          driftY: between(0.1, 0.45) * o.h,
        });
      }
    }
    return true;
  }

  let ready = build();
  let dirty = false;
  lc.on(window, 'resize', () => {
    dirty = true;
  });

  // Something stirs, far back in one of the openings.
  let stir = null; // { opening, age, length, dx }
  let stirWait = between(5, 9);

  let clock = 0;
  let last = performance.now();
  const born = performance.now();

  function draw(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt * motion;

    if (dirty || !ready || arena.clientWidth !== width || arena.clientHeight !== height) {
      dirty = false;
      ready = build();
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (ready) {
      const fadeIn = Math.min(1, (now - born) / 3000); // the room comes out of the dark

      // The torchlight on the wall gutters a little.
      const flicker = 0.88 + 0.07 * Math.sin(clock * 2.3) + 0.05 * Math.sin(clock * 5.9 + 1.7) * Math.sin(clock * 0.7);
      ctx.globalAlpha = Math.min(1, flicker) * fadeIn;
      ctx.drawImage(wallLayer, 0, 0);

      ctx.globalAlpha = fadeIn;
      ctx.drawImage(openLayer, 0, 0);

      // Mist, curling out of the dark and thinning away across the floor.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const puff of mist) {
        const c = (puff.cycle + clock * puff.speed) % 1;
        const x = puff.x + puff.driftX * c + Math.sin(clock * 0.4 + puff.cycle * 9) * 6;
        const y = puff.y + puff.driftY * c;
        ctx.globalAlpha = puff.alpha * Math.sin(c * Math.PI) * fadeIn;
        const size = puff.size * (0.7 + c * 0.6);
        ctx.drawImage(mistSprite, x - size / 2, y - size / 3, size, size * 0.66);
      }

      // The stirring: a faint pale shape that shows, wavers, and is gone.
      if (!stir) {
        stirWait -= dt;
        if (stirWait <= 0) {
          stir = {
            opening: openings[Math.floor(Math.random() * openings.length)],
            age: 0,
            length: between(2.5, 4),
            dx: between(-0.12, 0.12),
          };
        }
      } else {
        stir.age += dt;
        const p = stir.age / stir.length;
        if (p >= 1) {
          stir = null;
          stirWait = between(9, 16);
        } else {
          const o = stir.opening;
          const x = o.x + o.w * (stir.dx + Math.sin(clock * 1.3) * 0.05) * (1 + p);
          const y = o.baseY - o.h * (0.34 + Math.sin(clock * 0.9) * 0.02);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.16 * Math.sin(p * Math.PI) * fadeIn;
          const r = Math.max(10, o.w * 0.1);
          ctx.drawImage(stirSprite, x - r, y - r * 2, r * 2, r * 4);
          ctx.globalCompositeOperation = 'source-over';
        }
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
