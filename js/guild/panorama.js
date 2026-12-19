// Panoramic Canvas2D viewport camera & pixel-synced accessible hotspot overlay.
// Runs a continuous 60fps render loop while mounted so fire, lanterns, Maren, and
// breeze-swaying signs stay alive even when the camera is resting.

const DRAG_THRESHOLD = 8;
const MAX_DT = 0.05;
const FLOAT_X = 6;
const FLOAT_Y = 3;

export function createPanorama(
  container,
  lc,
  { renderer, initialPercent = 0.5, onHotspotHover, onHotspotActivate } = {},
) {
  const worldW = renderer.worldWidth || 2000;
  const worldH = renderer.worldHeight || 750;

  const viewport = document.createElement('div');
  viewport.className = 'guild-viewport';

  const canvas = document.createElement('canvas');
  canvas.className = 'guild-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');

  const hotspotLayer = document.createElement('div');
  hotspotLayer.className = 'guild-hotspots-layer';

  const leftBtn = document.createElement('button');
  leftBtn.type = 'button';
  leftBtn.className = 'guild-pan-btn guild-pan-left';
  leftBtn.setAttribute('aria-label', 'Look left');
  leftBtn.innerHTML = '<span aria-hidden="true">‹</span>';

  const rightBtn = document.createElement('button');
  rightBtn.type = 'button';
  rightBtn.className = 'guild-pan-btn guild-pan-right';
  rightBtn.setAttribute('aria-label', 'Look right');
  rightBtn.innerHTML = '<span aria-hidden="true">›</span>';

  viewport.append(canvas, hotspotLayer, leftBtn, rightBtn);
  container.append(viewport);

  const local = new AbortController();
  lc.signal.addEventListener('abort', () => local.abort(), { once: true });
  const on = (target, type, handler, opts = {}) =>
    target.addEventListener(type, handler, { ...opts, signal: local.signal });

  let vw = 1280;
  let vh = 720;
  let scale = 1;
  let maxCamX = 0;
  let camX = 0;
  let targetCamX = 0;
  let velocity = 0; // in world units per frame
  let paused = false;
  let dragging = false;
  let dragged = false;
  let dragPointerId = null;
  let dragStartX = 0;
  let dragLastX = 0;
  let dragLastTime = 0;
  let edgeDir = 0;
  const heldKeys = new Set();

  let targetFloatX = 0;
  let targetFloatY = 0;
  let floatX = 0;
  let floatY = 0;
  let baseOffsetY = 0;

  let hoveredId = null;
  let guidedIds = new Set();
  let dimmedIds = new Set();

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  const isFinePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches ?? false;
  const useFloat = isFinePointer && !reducedMotion;
  const overscanX = useFloat ? FLOAT_X : 0;
  const overscanY = useFloat ? FLOAT_Y : 0;

  const clampCam = (val) => Math.max(0, Math.min(maxCamX, val));

  // Build transparent, keyboard-accessible hotspot buttons aligned with Canvas2D planes.
  const hotspotEntries = (renderer.hotspots || []).map((h) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = h.id;
    btn.className = 'guild-hotspot-btn';
    btn.setAttribute('aria-label', h.ariaLabel || h.label);
    hotspotLayer.append(btn);

    on(btn, 'click', (event) => {
      event.stopPropagation();
      if (paused || dragged || dimmedIds.has(h.id)) return;
      onHotspotActivate?.(h);
    });
    on(btn, 'pointerenter', () => {
      if (paused || dimmedIds.has(h.id)) return;
      hoveredId = h.id;
      onHotspotHover?.(h.label);
    });
    on(btn, 'pointerleave', () => {
      if (hoveredId === h.id) {
        hoveredId = null;
        onHotspotHover?.('');
      }
    });
    on(btn, 'focus', () => {
      if (paused || dimmedIds.has(h.id)) return;
      hoveredId = h.id;
      onHotspotHover?.(h.label);
    });
    on(btn, 'blur', () => {
      if (hoveredId === h.id) {
        hoveredId = null;
        onHotspotHover?.('');
      }
    });

    return { def: h, btn };
  });

  function syncHotspots() {
    const ox = -overscanX + floatX;
    const oy = baseOffsetY + floatY;
    for (const { def, btn } of hotspotEntries) {
      const sx = ox + (def.x - camX * (def.parallax ?? 1)) * scale;
      const sy = oy + def.y * scale;
      const sw = def.w * scale;
      const sh = def.h * scale;
      btn.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      btn.style.width = `${sw.toFixed(1)}px`;
      btn.style.height = `${sh.toFixed(1)}px`;
      btn.classList.toggle('is-dimmed', dimmedIds.has(def.id));
      btn.classList.toggle('is-guided', guidedIds.has(def.id));
      btn.tabIndex = dimmedIds.has(def.id) ? -1 : 0;
    }

    const showNav = !paused && maxCamX > 16;
    leftBtn.hidden = !showNav || camX <= 6;
    rightBtn.hidden = !showNav || camX >= maxCamX - 6;
  }

  function layout({ preserveRatio = false } = {}) {
    const ratio = preserveRatio && maxCamX > 0 ? camX / maxCamX : initialPercent;
    const rect = viewport.getBoundingClientRect();
    vw = Math.max(1, rect.width || window.innerWidth);
    vh = Math.max(1, rect.height || window.innerHeight);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(vw * dpr));
    canvas.height = Math.max(1, Math.round(vh * dpr));
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    scale = Math.max((vh + overscanY * 2) / worldH, (vw + overscanX * 2) / worldW);
    baseOffsetY = (vh - worldH * scale) * 0.5;
    maxCamX = Math.max(0, worldW - (vw + overscanX * 2) / scale);
    camX = clampCam(ratio * maxCamX);
    targetCamX = camX;
    velocity = 0;
    syncHotspots();
  }

  function panToPercent(fraction, { instant = false } = {}) {
    const clamped = Math.max(0, Math.min(1, fraction));
    targetCamX = clampCam(clamped * maxCamX);
    velocity = 0;
    if (instant || reducedMotion) {
      camX = targetCamX;
      syncHotspots();
    }
  }

  function panToWorldX(worldX, { instant = false } = {}) {
    const halfView = vw / scale / 2;
    targetCamX = clampCam(worldX - halfView);
    velocity = 0;
    if (instant || reducedMotion) {
      camX = targetCamX;
      syncHotspots();
    }
  }

  function setPaused(next) {
    paused = Boolean(next);
    if (paused) {
      edgeDir = 0;
      heldKeys.clear();
      velocity = 0;
      dragging = false;
      hoveredId = null;
      onHotspotHover?.('');
    }
    syncHotspots();
  }

  function setHotspotState({ guided = [], dimmed = [] } = {}) {
    guidedIds = new Set(guided);
    dimmedIds = new Set(dimmed);
    if (hoveredId && dimmedIds.has(hoveredId)) {
      hoveredId = null;
      onHotspotHover?.('');
    }
    syncHotspots();
  }

  // ---- Input: drag / swipe with inertia ----
  on(viewport, 'pointerdown', (event) => {
    if (paused || !event.isPrimary || event.button !== 0) return;
    if (event.target.closest('.guild-pan-btn, .guild-mute-btn, .guild-dialogue, .guild-modal-backdrop')) return;
    dragging = true;
    dragged = false;
    dragPointerId = event.pointerId;
    dragStartX = event.clientX;
    dragLastX = event.clientX;
    dragLastTime = performance.now();
    velocity = 0;
  });

  on(window, 'pointermove', (event) => {
    if (paused) return;

    if (dragging && event.pointerId === dragPointerId) {
      const dx = event.clientX - dragLastX;
      const total = Math.abs(event.clientX - dragStartX);
      if (total >= DRAG_THRESHOLD) dragged = true;

      const now = performance.now();
      const dtMs = Math.max(8, now - dragLastTime);
      const worldDelta = -dx / scale;
      targetCamX = clampCam(targetCamX + worldDelta);
      camX = targetCamX;
      velocity = (worldDelta / dtMs) * 14;
      dragLastX = event.clientX;
      dragLastTime = now;
      return;
    }

    if (isFinePointer && event.pointerType === 'mouse') {
      const rect = viewport.getBoundingClientRect();
      const relX = (event.clientX - rect.left) / Math.max(1, rect.width);
      const relY = (event.clientY - rect.top) / Math.max(1, rect.height);
      if (maxCamX > 16) {
        edgeDir = relX < 0.07 ? -1 : relX > 0.93 ? 1 : 0;
      }
      if (useFloat) {
        targetFloatX = (0.5 - relX) * 2 * FLOAT_X;
        targetFloatY = (0.5 - relY) * 2 * FLOAT_Y;
      }
    }
  });

  const endDrag = (event) => {
    if (!dragging || event.pointerId !== dragPointerId) return;
    dragging = false;
    dragPointerId = null;
    if (dragged) {
      lc.timeout(() => {
        dragged = false;
      }, 95);
    }
  };
  on(window, 'pointerup', endDrag);
  on(window, 'pointercancel', endDrag);
  on(viewport, 'pointerleave', () => {
    edgeDir = 0;
    targetFloatX = 0;
    targetFloatY = 0;
  });

  // ---- Input: arrow buttons ----
  on(leftBtn, 'click', (event) => {
    event.stopPropagation();
    if (paused) return;
    targetCamX = clampCam(targetCamX - Math.max(260, (vw / scale) * 0.48));
    velocity = 0;
  });
  on(rightBtn, 'click', (event) => {
    event.stopPropagation();
    if (paused) return;
    targetCamX = clampCam(targetCamX + Math.max(260, (vw / scale) * 0.48));
    velocity = 0;
  });

  // ---- Input: mouse wheel / trackpad ----
  on(
    viewport,
    'wheel',
    (event) => {
      if (paused || maxCamX <= 0) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (delta === 0) return;
      event.preventDefault();
      targetCamX = clampCam(targetCamX + (delta * 1.15) / scale);
      velocity = 0;
    },
    { passive: false },
  );

  // ---- Input: keyboard ----
  on(window, 'keydown', (event) => {
    if (paused) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const key = event.key.toLowerCase();
    if (key === 'arrowleft' || key === 'a') heldKeys.add('left');
    else if (key === 'arrowright' || key === 'd') heldKeys.add('right');
  });
  on(window, 'keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'arrowleft' || key === 'a') heldKeys.delete('left');
    else if (key === 'arrowright' || key === 'd') heldKeys.delete('right');
  });

  // ---- Resize ----
  const onResize = () => layout({ preserveRatio: true });
  on(window, 'resize', onResize);
  if (window.visualViewport) on(window.visualViewport, 'resize', onResize);

  layout({ preserveRatio: false });

  // ---- Continuous Living Render Loop ----
  let rafId = null;
  let clock = 0;
  let lastNow = performance.now();

  function tick(now) {
    rafId = null;
    if (lc.disposed || local.signal.aborted) return;

    const dt = Math.min(MAX_DT, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    clock += dt;

    if (!paused) {
      let drive = 0;
      if (heldKeys.has('left')) drive -= 1;
      if (heldKeys.has('right')) drive += 1;
      if (drive === 0 && !dragging && isFinePointer && edgeDir !== 0) {
        drive = edgeDir * 0.65;
      }

      if (drive !== 0) {
        targetCamX = clampCam(targetCamX + drive * 640 * dt);
        velocity = 0;
      } else if (!dragging && Math.abs(velocity) > 0.25) {
        targetCamX = clampCam(targetCamX + velocity);
        velocity *= Math.pow(0.9, dt * 60);
        if (targetCamX <= 0 || targetCamX >= maxCamX) velocity = 0;
      }
    }

    const diff = targetCamX - camX;
    if (Math.abs(diff) > 0.15) {
      camX = reducedMotion ? targetCamX : camX + diff * (1 - Math.exp(-10 * dt));
      if (Math.abs(targetCamX - camX) <= 0.2) camX = targetCamX;
    }

    const ease = 1 - Math.exp(-6 * dt);
    floatX += (targetFloatX - floatX) * ease;
    floatY += (targetFloatY - floatY) * ease;

    if (ctx) {
      renderer.render(ctx, {
        time: clock,
        dt,
        camX,
        offsetX: -overscanX + floatX,
        offsetY: baseOffsetY + floatY,
        vw,
        vh,
        scale,
        maxCamX,
        hoveredId,
        guidedIds,
        reducedMotion,
      });
    }
    syncHotspots();

    rafId = lc.frame(tick);
  }

  rafId = lc.frame((now) => {
    lastNow = now;
    tick(now);
  });

  return {
    viewport,
    panToPercent,
    panToWorldX,
    panToSvgX: panToWorldX,
    setPaused,
    setHotspotState,
    wasDragging: () => dragged,
    resize: onResize,
    destroy() {
      local.abort();
      if (rafId !== null) lc.cancelFrame(rafId);
      renderer.dispose?.();
      viewport.remove();
    },
  };
}
